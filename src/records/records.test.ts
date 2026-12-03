import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { compareMoney } from '@/contextual/money';
import { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { decideStorageMode, KnowledgeError, type SqlPort, type SqlValue } from '@/knowledge/types';
import type { DatedPeriod } from '@/records/types';

const hasher = async (text: string) => createHash('sha256').update(text).digest('hex');

function createPort(database = new DatabaseSync(':memory:')): SqlPort {
  database.exec('PRAGMA foreign_keys = ON');
  let inTransaction = false;
  return {
    async exec(sql: string) {
      database.exec(sql);
    },
    async run(sql: string, params: SqlValue[] = []) {
      database.prepare(sql).run(...params);
    },
    async all<T extends Record<string, SqlValue>>(sql: string, params: SqlValue[] = []) {
      return database.prepare(sql).all(...params) as T[];
    },
    async get<T extends Record<string, SqlValue>>(sql: string, params: SqlValue[] = []) {
      const row = database.prepare(sql).get(...params) as T | undefined;
      return row ?? null;
    },
    async transaction<T>(work: () => Promise<T>) {
      if (inTransaction) {
        return work();
      }
      inTransaction = true;
      database.exec('BEGIN');
      try {
        const result = await work();
        database.exec('COMMIT');
        return result;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      } finally {
        inTransaction = false;
      }
    },
    async close() {
      database.close();
    },
  };
}

async function openRecords() {
  const db = createPort();
  const knowledge = new PersonalKnowledge(
    db,
    hasher,
    decideStorageMode({ cipherVersion: null, plaintextDatabaseExists: false, verificationPassed: false }),
  );
  await knowledge.prepare();
  return { db, knowledge, records: knowledge.records() };
}

function period(label: string, start: string, end: string): DatedPeriod {
  return {
    label,
    start: Date.parse(`${start}T00:00:00.000Z`),
    end: Date.parse(`${end}T00:00:00.000Z`),
  };
}

function strip(source: string, part: string | null): string {
  return part ? source.split(part).join('') : source;
}

describe('recall', () => {
  it('answers from stored excerpts and facts, and stays silent when nothing matches', async () => {
    const { knowledge, records } = await openRecords();
    const energy = await knowledge.importDocument({
      title: 'Energy letter',
      extractedText: 'Your meter point 99881 is billed at the standard rate.',
      isSynthetic: true,
      facts: [{ factType: 'price', valueText: '£40 a month' }],
    });
    const other = await knowledge.importDocument({
      title: 'Water letter',
      extractedText: 'Account 220 stays on a fixed plan.',
      isSynthetic: true,
    });
    const caseId = await records.createCase('Utilities');
    await records.linkDocument(caseId, energy.documentId);
    await records.linkDocument(caseId, other.documentId);

    const keyword = await records.recall({ text: 'meter point' });
    assert.equal(keyword.kind, 'grounded');
    assert.equal(keyword.hits.length, 1);
    assert.match(keyword.hits[0]?.excerpt ?? '', /99881/);
    assert.deepEqual(
      keyword.hits[0]?.linked.map((link) => link.documentId),
      [other.documentId],
    );
    let remainder = keyword.text;
    for (const hit of keyword.hits) {
      remainder = strip(remainder, hit.excerpt);
      remainder = strip(remainder, hit.factValue);
      remainder = strip(remainder, hit.title);
      remainder = strip(remainder, hit.factType);
    }
    assert.doesNotMatch(remainder, /[A-Za-z0-9]/);

    const priced = await records.recall({ factType: 'price', factValue: '£40' });
    assert.equal(priced.kind, 'grounded');
    assert.equal(priced.hits[0]?.factValue, '£40 a month');

    const invented = await records.recall({ text: 'born in 1984 in Lyon' });
    assert.equal(invented.kind, 'not-found');
    assert.equal(invented.text, 'Not found in your records.');
    assert.equal(invented.hits.length, 0);

    const factId = priced.hits[0]?.factId ?? '';
    await knowledge.correctFact(factId, '£42 a month');
    const corrected = await records.recall({ factType: 'price', factValue: '£42' });
    assert.equal(corrected.hits[0]?.factValue, '£42 a month');
    const stale = await records.recall({ factType: 'price', factValue: '£40' });
    assert.equal(stale.kind, 'not-found');
    await records.deleteFact(factId);
    const removed = await records.recall({ factType: 'price', factValue: '£42' });
    assert.equal(removed.kind, 'not-found');
  });

  it('ignores rejected, suggested, and unlinked records', async () => {
    const { db, knowledge, records } = await openRecords();
    const left = await knowledge.importDocument({
      title: 'Left bill',
      extractedText: 'Left bill mentions tariff cedar.',
      isSynthetic: true,
    });
    const right = await knowledge.importDocument({
      title: 'Right bill',
      extractedText: 'Right bill mentions tariff cedar.',
      isSynthetic: true,
    });
    const now = Date.now();
    await db.run(
      `INSERT INTO record_relationships (
         id, left_document_id, right_document_id, status, kind, reasons_json, created_at, updated_at
       ) VALUES ('rel-1', ?, ?, 'suggested', 'possible-related', '[]', ?, ?)`,
      [left.documentId, right.documentId, now, now],
    );
    const suggested = await records.recall({ text: 'tariff cedar' });
    assert.equal(suggested.hits[0]?.linked.length, 0);
    await db.run(`UPDATE record_relationships SET status = 'rejected' WHERE id = 'rel-1'`);
    const rejected = await records.recall({ text: 'Left bill' });
    assert.equal(rejected.hits.find((hit) => hit.documentId === left.documentId)?.linked.length, 0);
    await db.run(`UPDATE record_relationships SET status = 'confirmed' WHERE id = 'rel-1'`);
    const confirmed = await records.recall({ text: 'Left bill' });
    assert.deepEqual(
      confirmed.hits.find((hit) => hit.documentId === left.documentId)?.linked.map((link) => link.title),
      ['Right bill'],
    );
    await db.run(`UPDATE record_relationships SET status = 'unlinked' WHERE id = 'rel-1'`);
    const unlinked = await records.recall({ text: 'Left bill' });
    assert.equal(unlinked.hits.find((hit) => hit.documentId === left.documentId)?.linked.length, 0);
  });
});

describe('cases', () => {
  it('keeps a chronological timeline and does not send drafts or complete actions on its own', async () => {
    const { knowledge, records } = await openRecords();
    const first = await knowledge.importDocument({
      title: 'Broadband offer',
      extractedText: 'Introductory price applies until June.',
      isSynthetic: true,
    });
    const wrong = await knowledge.importDocument({
      title: 'Unrelated parking fine',
      extractedText: 'Pay the parking charge.',
      isSynthetic: true,
    });
    await knowledge.addVersion(first.documentId, 'Introductory price applies until July.', 'July copy');
    await knowledge.addReminder(first.documentId, 'Read the July copy', Date.parse('2026-07-02T00:00:00.000Z'));
    const caseId = await records.createCase('Broadband');
    await records.linkDocument(caseId, first.documentId);
    await records.linkDocument(caseId, wrong.documentId);
    await records.unlinkDocument(caseId, wrong.documentId);

    const draftId = await records.addDraft(caseId, {
      title: 'Reply to the provider',
      detail: 'Ask when the introductory price ends.',
      occurredAt: Date.parse('2026-07-03T00:00:00.000Z'),
    });
    const actionId = await records.addAction(caseId, {
      title: 'Compare the July price',
      occurredAt: Date.parse('2026-07-04T00:00:00.000Z'),
    });
    await records.recordOutcome({
      caseId,
      documentId: first.documentId,
      kind: 'resolved-issue',
      note: 'Asked for the end date.',
      evidenceExcerpt: 'Introductory price applies until July.',
      userConfirmed: true,
    });
    await records.setCaseStatus(caseId, 'waiting');
    await records.setCaseStatus(caseId, 'resolved');
    await records.setCaseStatus(caseId, 'open');

    const view = await records.loadCase(caseId);
    assert.equal(view?.overview.records.length, 1);
    assert.equal(view?.overview.records[0]?.title, 'Broadband offer');
    assert.equal(view?.overview.status, 'open');
    const titles = view?.timeline.map((item) => item.title) ?? [];
    assert.equal(titles.includes('Unrelated parking fine'), false);
    assert.ok(titles.includes('Broadband offer'));
    assert.ok(titles.some((title) => title.includes('version 2')));
    assert.ok(view?.timeline.some((item) => item.kind === 'reminder' && item.detail === 'Read the July copy'));
    assert.ok(view?.timeline.some((item) => item.kind === 'draft' && item.id === draftId));
    assert.ok(view?.timeline.some((item) => item.kind === 'action' && item.id === actionId));
    assert.ok(view?.timeline.some((item) => item.kind === 'outcome'));
    assert.equal(view?.timeline.find((item) => item.id === draftId)?.draftState, 'draft');
    assert.equal(view?.timeline.find((item) => item.id === actionId)?.actionState, 'open');
    assert.equal(
      view?.timeline.some((item) => item.draftState === 'sent' || item.actionState === 'completed'),
      false,
    );
    const reopen = view?.timeline.find((item) => item.title === 'Case reopened');
    assert.equal(reopen?.actionState, 'open');
    const ordered = view?.timeline.map((item) => item.occurredAt) ?? [];
    assert.deepEqual(ordered, [...ordered].sort((a, b) => a - b));

    await records.markDraftSent(draftId);
    await records.completeAction(actionId);
    const after = await records.timeline(caseId);
    assert.equal(after.find((item) => item.id === draftId)?.draftState, 'sent');
    assert.equal(after.find((item) => item.id === actionId)?.actionState, 'completed');
    assert.equal(after.find((item) => item.title === 'Case reopened')?.actionState, 'open');
  });

  it('drops deleted sources from recall and from counted outcomes', async () => {
    const { knowledge, records } = await openRecords();
    const stored = await knowledge.importDocument({
      title: 'Energy letter',
      extractedText: 'Your meter point 99881 is billed at the standard rate.',
      isSynthetic: true,
      facts: [{ factType: 'price', valueText: '£40 a month' }],
    });
    const caseId = await records.createCase('Energy');
    await records.linkDocument(caseId, stored.documentId);
    const baseline = period('March 2026 bill', '2026-03-01', '2026-03-31');
    const comparison = period('April 2026 bill', '2026-04-01', '2026-04-30');
    await records.recordOutcome({
      caseId,
      documentId: stored.documentId,
      kind: 'realised-saving',
      amount: '5',
      currency: 'GBP',
      baseline,
      comparison,
      evidenceExcerpt: 'meter point 99881',
    });
    await records.recordOutcome({
      caseId,
      documentId: stored.documentId,
      kind: 'realised-saving',
      amount: '2',
      currency: 'GBP',
      baseline,
      comparison: period('May 2026 bill', '2026-05-01', '2026-05-31'),
      evidenceExcerpt: 'agreed saving',
      userConfirmed: true,
    });

    await records.deleteDocument(stored.documentId);
    const recalled = await records.recall({ text: '99881' });
    assert.equal(recalled.kind, 'not-found');
    assert.equal(recalled.text.includes('99881'), false);

    const view = await records.loadCase(caseId);
    const removed = view?.timeline.find((item) => item.kind === 'document');
    assert.equal(removed?.sourceMissing, true);
    assert.equal(removed?.detail.includes('99881'), false);
    const dropped = view?.history.lines.find((line) => line.windowAmount === '5');
    const kept = view?.history.lines.find((line) => line.windowAmount === '2');
    assert.equal(dropped?.included, false);
    assert.match(dropped?.exclusionReason ?? '', /deleted/);
    assert.equal(dropped?.calculation.includes('99881'), false);
    assert.equal(kept?.included, true);
    assert.equal(kept?.sourceMissing, true);
    assert.match(kept?.calculation ?? '', /deleted/);
    assert.equal(view?.overview.records.length, 0);
  });
});

describe('outcome ledger', () => {
  it('keeps partial refunds, recurring windows, and duplicate amounts apart', async () => {
    const { db, knowledge, records } = await openRecords();
    const stored = await knowledge.importDocument({
      title: 'Subscription',
      extractedText: 'The plan was £40 and a partial credit was later applied.',
      isSynthetic: true,
    });
    const caseId = await records.createCase('Subscription');
    await records.linkDocument(caseId, stored.documentId);
    const baseline = period('January 2026', '2026-01-01', '2026-01-31');
    const comparison = period('April to June 2026', '2026-04-01', '2026-06-30');

    await records.recordOutcome({
      caseId,
      documentId: stored.documentId,
      kind: 'realised-refund',
      amount: '12.50',
      currency: 'GBP',
      coverage: 'partial',
      originalAmount: '40',
      baseline,
      comparison,
      evidenceExcerpt: 'a partial credit was later applied',
    });
    const recurring = await records.recordOutcome({
      caseId,
      documentId: stored.documentId,
      kind: 'realised-saving',
      amount: '4',
      currency: 'GBP',
      recurrence: 'recurring',
      periodsInWindow: 3,
      periodUnit: 'month',
      baseline,
      comparison: period('July to September 2026', '2026-07-01', '2026-09-30'),
      evidenceExcerpt: 'The plan was £40',
    });
    await records.recordOutcome({
      caseId,
      documentId: stored.documentId,
      kind: 'potential-reduction',
      amount: '4',
      currency: 'GBP',
      recurrence: 'recurring',
      periodsInWindow: 3,
      periodUnit: 'month',
      baseline,
      comparison: period('July to September 2026', '2026-07-01', '2026-09-30'),
      userConfirmed: true,
    });

    await assert.rejects(
      () =>
        records.recordOutcome({
          caseId,
          documentId: stored.documentId,
          kind: 'realised-saving',
          amount: '12',
          currency: 'GBP',
          baseline,
          comparison: period('July to September 2026', '2026-07-01', '2026-09-30'),
          userConfirmed: true,
        }),
      (error: unknown) => error instanceof KnowledgeError && error.code === 'duplicate',
    );

    const row = await db.get<{
      document_id: string;
      comparison_start: number;
      comparison_end: number;
      comparison_label: string;
      baseline_start: number;
      baseline_end: number;
      baseline_label: string;
    }>('SELECT * FROM ledger_entries WHERE id = ?', [recurring.id]);
    await db.run(
      `INSERT INTO ledger_entries (
         id, case_id, document_id, source_missing, kind, stage, amount, currency, coverage, original_amount,
         recurrence, periods_in_window, period_unit, baseline_label, baseline_start, baseline_end,
         comparison_label, comparison_start, comparison_end, evidence_excerpt, evidence_fact_id,
         user_confirmed, note, fingerprint, created_at, updated_at
       ) VALUES (
         'manual-dup', ?, ?, 0, 'realised-saving', 'realised', '12', 'GBP', 'full', NULL,
         'one-off', NULL, NULL, ?, ?, ?,
         ?, ?, ?, 'The plan was £40', NULL,
         1, '', 'manual-dup', ?, ?
       )`,
      [
        caseId,
        row?.document_id ?? stored.documentId,
        row?.baseline_label ?? 'January 2026',
        row?.baseline_start ?? baseline.start,
        row?.baseline_end ?? baseline.end,
        row?.comparison_label ?? 'July to September 2026',
        row?.comparison_start ?? 0,
        row?.comparison_end ?? 0,
        Date.now() + 10,
        Date.now() + 10,
      ],
    );

    const history = await records.history(caseId);
    assert.deepEqual(Object.keys(history), ['lines', 'windows']);
    const partial = history.lines.find((line) => line.kind === 'realised-refund');
    assert.match(partial?.calculation ?? '', /Partial refund of 12.5 GBP/);
    assert.match(partial?.calculation ?? '', /original charge was 40 GBP/);
    assert.match(partial?.calculation ?? '', /Only 12.5 GBP is realised/);
    const partialWindow = history.windows.find((window) => window.comparisonLabel === 'April to June 2026');
    assert.equal(compareMoney(partialWindow?.total ?? '0', '12.50'), 0);
    assert.equal(compareMoney(partialWindow?.total ?? '0', '40'), -1);

    const recurringLine = history.lines.find((line) => line.entryId === recurring.id);
    assert.match(recurringLine?.calculation ?? '', /4 GBP each month × 3/);
    assert.match(recurringLine?.calculation ?? '', /not a lifetime total/);
    const recurringWindow = history.windows.find(
      (window) => window.stage === 'realised' && window.comparisonLabel === 'July to September 2026',
    );
    assert.equal(compareMoney(recurringWindow?.total ?? '0', '12'), 0);
    assert.match(recurringWindow?.expression ?? '', /comparison window only/);
    const duplicate = history.lines.find((line) => line.entryId === 'manual-dup');
    assert.equal(duplicate?.included, false);
    assert.match(duplicate?.exclusionReason ?? '', /already counted/);
    assert.equal(
      history.windows.some((window) => compareMoney(window.total, '24') === 0),
      false,
    );

    const estimated = history.windows.find((window) => window.stage === 'estimated');
    assert.equal(compareMoney(estimated?.total ?? '0', '12'), 0);
    assert.equal(estimated?.comparisonLabel, recurringWindow?.comparisonLabel);
    assert.notEqual(estimated?.stage, recurringWindow?.stage);
    assert.equal(
      history.windows.filter(
        (window) => window.comparisonLabel === 'July to September 2026' && window.currency === 'GBP',
      ).length,
      2,
    );

    const unconfirmed = await records.recordOutcome({
      caseId,
      documentId: stored.documentId,
      kind: 'confirmed-change',
      amount: '3',
      currency: 'GBP',
      baseline,
      comparison: period('October 2026', '2026-10-01', '2026-10-31'),
    });
    const hidden = (await records.history(caseId)).lines.find((line) => line.entryId === unconfirmed.id);
    assert.equal(hidden?.included, false);
    assert.match(hidden?.exclusionReason ?? '', /confirmation/);
    await records.confirmOutcome(unconfirmed.id);
    const shown = (await records.history(caseId)).lines.find((line) => line.entryId === unconfirmed.id);
    assert.equal(shown?.included, true);
    assert.equal(shown?.stage, 'confirmed');
  });
});
