import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { decideStorageMode, KnowledgeError, type SqlPort, type SqlValue } from '@/knowledge/types';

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

async function engine() {
  const db = createPort();
  const knowledge = new PersonalKnowledge(
    db,
    hasher,
    decideStorageMode({ cipherVersion: null, plaintextDatabaseExists: false, verificationPassed: false }),
  );
  await knowledge.prepare();
  return { db, knowledge };
}

async function invoice(
  knowledge: PersonalKnowledge,
  input: { title: string; account: string; period: string; total: string; fee: string; organisation: string },
) {
  const imported = await knowledge.importDocument({
    title: input.title,
    extractedText: [
      'Invoice',
      input.organisation,
      `Account ${input.account}`,
      `Billing period ${input.period}`,
      input.total,
      input.fee,
    ].join('\n'),
    isSynthetic: true,
    facts: [
      { factType: 'price', valueText: input.total },
      { factType: 'price', valueText: input.fee },
    ],
  });
  await knowledge.linkOrganisation(input.organisation, imported.documentId);
  const version = (await knowledge.versionHistory(imported.documentId)).at(-1);
  if (!version) {
    throw new Error('missing version');
  }
  await knowledge.matching().rememberProfile(version.id, {
    documentType: 'invoice',
    accountReference: input.account,
    billingPeriod: input.period,
  });
  return imported.documentId;
}

describe('record matching persistence', () => {
  it('keeps a comparison hidden until the relationship is confirmed', async () => {
    const { knowledge } = await engine();
    await invoice(knowledge, {
      title: 'Northwind Power invoice March 2026',
      account: 'NW-100',
      period: '2026-03',
      total: 'Total GBP 40.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Northwind Power',
    });
    await invoice(knowledge, {
      title: 'Northwind Power invoice April 2026',
      account: 'NW-100',
      period: '2026-04',
      total: 'Total GBP 55.00',
      fee: 'Service fee GBP 8.00',
      organisation: 'Northwind Power',
    });
    const matching = knowledge.matching();
    await matching.sync();
    const [suggestion] = await matching.relationships();
    assert.equal(suggestion?.status, 'suggested');
    assert.equal(await matching.comparison('relationship', suggestion.id), null);

    assert.equal(await matching.confirm(suggestion.id), true);
    const comparison = await matching.comparison('relationship', suggestion.id);
    assert.ok(comparison);
    assert.equal(comparison.report.period, 'different');
    const total = comparison.report.changes.find((change) => change.role === 'period-total');
    const fee = comparison.report.changes.find((change) => change.role === 'fee');
    assert.equal(total?.material, false);
    assert.equal(fee?.material, true);
    assert.equal((await matching.pendingReviews()).length, 1);

    await matching.acknowledge(
      comparison.scope,
      comparison.report.fingerprint,
      comparison.previous.versionId,
      comparison.current.versionId,
    );
    await matching.acknowledge(
      comparison.scope,
      comparison.report.fingerprint,
      comparison.previous.versionId,
      comparison.current.versionId,
    );
    assert.equal((await matching.pendingReviews()).length, 0);
    const stored = await knowledge.exportPersonalData();
    assert.equal(stored.acknowledgements.length, 1);
    assert.equal(stored.relationships.length, 1);
  });

  it('does not suggest the same pair again after a rejection or an unlink', async () => {
    const { knowledge } = await engine();
    await invoice(knowledge, {
      title: 'March invoice',
      account: 'NW-100',
      period: '2026-03',
      total: 'Total GBP 40.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Northwind Power',
    });
    await invoice(knowledge, {
      title: 'April invoice',
      account: 'NW-100',
      period: '2026-04',
      total: 'Total GBP 55.00',
      fee: 'Service fee GBP 8.00',
      organisation: 'Northwind Power',
    });
    const matching = knowledge.matching();
    await matching.sync();
    const [suggestion] = await matching.relationships();
    assert.equal(await matching.reject(suggestion.id), true);
    await matching.sync();
    const rejected = await matching.relationships();
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0]?.status, 'rejected');
    assert.equal(rejected.some((row) => row.status === 'suggested'), false);

    const again = await engine();
    await invoice(again.knowledge, {
      title: 'March invoice',
      account: 'AB-100',
      period: '2026-03',
      total: 'Total GBP 10.00',
      fee: 'Service fee GBP 1.00',
      organisation: 'Harbour Mutual',
    });
    await invoice(again.knowledge, {
      title: 'April invoice',
      account: 'AB-100',
      period: '2026-04',
      total: 'Total GBP 12.00',
      fee: 'Service fee GBP 2.00',
      organisation: 'Harbour Mutual',
    });
    await again.knowledge.matching().sync();
    const [linked] = await again.knowledge.matching().relationships();
    await again.knowledge.matching().confirm(linked.id);
    assert.equal(await again.knowledge.matching().unlink(linked.id), true);
    await again.knowledge.matching().sync();
    const unlinked = await again.knowledge.matching().relationships();
    assert.equal(unlinked[0]?.status, 'unlinked');
    assert.equal(await again.knowledge.matching().comparison('relationship', linked.id), null);
  });

  it('does not relate same-organisation documents with different accounts', async () => {
    const { knowledge } = await engine();
    await invoice(knowledge, {
      title: 'Power invoice',
      account: 'NW-100',
      period: '2026-03',
      total: 'Total GBP 40.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Northwind Power',
    });
    await invoice(knowledge, {
      title: 'Broadband invoice',
      account: 'NW-200',
      period: '2026-03',
      total: 'Total GBP 40.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Northwind Power',
    });
    await knowledge.matching().sync();
    assert.equal((await knowledge.matching().relationships()).length, 0);
  });

  it('reports a corrected value on the next version and can be acknowledged', async () => {
    const { knowledge } = await engine();
    const documentId = await invoice(knowledge, {
      title: 'Harbour renewal invoice',
      account: 'HM-9',
      period: '2026-03',
      total: 'Total GBP 20.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Harbour Mutual',
    });
    const added = await knowledge.addVersion(
      documentId,
      'Invoice\nAccount HM-9\nBilling period March 2026\nTotal GBP 20.00\nService fee GBP 6.00',
      'Corrected copy',
      [
        { factType: 'price', valueText: 'Total GBP 20.00' },
        { factType: 'price', valueText: 'Service fee GBP 6.00' },
      ],
    );
    const version = (await knowledge.versionHistory(documentId)).at(-1);
    await knowledge.matching().rememberProfile(version?.id ?? '', {
      documentType: 'invoice',
      accountReference: 'HM-9',
      billingPeriod: '2026-03',
    });
    const facts = await knowledge.listFacts(documentId);
    const fee = facts.find((fact) => fact.valueText.includes('6.00'));
    await knowledge.correctFact(fee?.id ?? '', 'Service fee GBP 7.00');

    const comparison = await knowledge.matching().comparison('document', documentId);
    assert.equal(added.duplicate, false);
    assert.equal(comparison?.kind, 'version-lineage');
    const change = comparison?.report.changes.find((item) => item.role === 'fee');
    assert.equal(change?.currentText, 'Service fee GBP 7.00');
    assert.equal(change?.userCorrected, true);
    assert.equal((await knowledge.matching().pendingReviews()).some((item) => item.scope === 'document'), true);
  });

  it('suggests an exact hash duplicate without merging the two documents', async () => {
    const { db, knowledge } = await engine();
    const first = await invoice(knowledge, {
      title: 'Original invoice',
      account: 'NW-100',
      period: '2026-03',
      total: 'Total GBP 40.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Northwind Power',
    });
    const second = await invoice(knowledge, {
      title: 'Forwarded invoice',
      account: 'ZZ-1',
      period: '2026-05',
      total: 'Total GBP 1.00',
      fee: 'Service fee GBP 1.00',
      organisation: 'Other Power',
    });
    const hash = 'shared-content-hash';
    await db.run('UPDATE document_versions SET content_hash = ?', [hash]);
    await knowledge.matching().sync();
    const [suggestion] = await knowledge.matching().relationships();
    assert.equal(suggestion?.kind, 'exact-duplicate');
    assert.equal(await knowledge.matching().confirm(suggestion.id), true);
    const documents = await db.all<{ id: string }>('SELECT id FROM documents');
    assert.deepEqual(
      documents.map((row) => row.id).sort(),
      [first, second].sort(),
    );
  });

  it('removes relationships when local records are deleted', async () => {
    const { knowledge } = await engine();
    await invoice(knowledge, {
      title: 'March invoice',
      account: 'NW-100',
      period: '2026-03',
      total: 'Total GBP 40.00',
      fee: 'Service fee GBP 5.00',
      organisation: 'Northwind Power',
    });
    await invoice(knowledge, {
      title: 'April invoice',
      account: 'NW-100',
      period: '2026-04',
      total: 'Total GBP 55.00',
      fee: 'Service fee GBP 8.00',
      organisation: 'Northwind Power',
    });
    await knowledge.matching().sync();
    await knowledge.deleteAllPersonalData();
    const exported = await knowledge.exportPersonalData();
    assert.equal(exported.relationships.length, 0);
    assert.equal(exported.profiles.length, 0);
    assert.equal(exported.documents.length, 0);
  });

  it('rejects an unknown relationship', async () => {
    const { knowledge } = await engine();
    await assert.rejects(() => knowledge.matching().confirm('missing'), (error: unknown) => {
      return error instanceof KnowledgeError && error.code === 'not-found';
    });
  });
});
