import { KnowledgeError, type FactType, type SqlPort, type SqlValue } from '@/knowledge/types';
import { countKeyFor, prepareOutcome, settleLedger, type PreparedOutcome } from '@/records/ledger';
import { composeRecall, excerptAround } from '@/records/recall';
import {
  outcomeKindLabel,
  type ActionState,
  type CaseOverview,
  type CaseRecord,
  type CaseStatus,
  type CaseView,
  type ConnectedLink,
  type DraftState,
  type LedgerEntry,
  type LedgerHistory,
  type OutcomeInput,
  type OutcomeKind,
  type RecallAnswer,
  type RecallHit,
  type RecallLink,
  type RecallQuery,
  type TimelineItem,
  type TimelineKind,
  type ValueStage,
} from '@/records/types';

type EventDraft = {
  caseId: string;
  kind: TimelineKind;
  title: string;
  detail: string;
  occurredAt: number;
  documentId: string | null;
  draftState: DraftState | null;
  actionState: ActionState | null;
  ledgerEntryId: string | null;
};

type DocumentRow = {
  id: string;
  title: string;
  version_id: string;
  extracted_text: string;
};

type FactRow = {
  id: string;
  fact_type: string;
  value_text: string;
};

type LedgerRow = {
  id: string;
  case_id: string | null;
  document_id: string | null;
  source_missing: number;
  kind: string;
  stage: string;
  amount: string | null;
  currency: string | null;
  coverage: string | null;
  original_amount: string | null;
  recurrence: string | null;
  periods_in_window: number | null;
  period_unit: string | null;
  baseline_label: string | null;
  baseline_start: number | null;
  baseline_end: number | null;
  comparison_label: string | null;
  comparison_start: number | null;
  comparison_end: number | null;
  evidence_excerpt: string | null;
  evidence_fact_id: string | null;
  user_confirmed: number;
  note: string;
  fingerprint: string;
  created_at: number;
  updated_at: number;
};

function createId(): string {
  const bytes = new Uint8Array(16);
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function includesText(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export class LocalRecords {
  constructor(private readonly db: SqlPort) {}

  async createCase(title: string): Promise<string> {
    const trimmed = title.trim();
    if (!trimmed) {
      throw new KnowledgeError('A case needs a title.', 'invalid');
    }
    const id = createId();
    const now = Date.now();
    await this.db.run(
      `INSERT INTO cases (id, title, status, created_at, updated_at) VALUES (?, ?, 'open', ?, ?)`,
      [id, trimmed, now, now],
    );
    return id;
  }

  async listCases(): Promise<CaseRecord[]> {
    const rows = await this.db.all<{
      id: string;
      title: string;
      status: string;
      created_at: number;
      updated_at: number;
    }>('SELECT id, title, status, created_at, updated_at FROM cases ORDER BY updated_at DESC');
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      status: row.status as CaseStatus,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async setCaseStatus(caseId: string, status: CaseStatus): Promise<void> {
    const current = await this.requireCase(caseId);
    if (current.status === status) {
      return;
    }
    const now = Date.now();
    const reopened =
      (current.status === 'resolved' || current.status === 'archived') &&
      (status === 'open' || status === 'waiting');
    await this.db.transaction(async () => {
      await this.db.run('UPDATE cases SET status = ?, updated_at = ? WHERE id = ?', [status, now, caseId]);
      await this.insertEvent({
        caseId,
        kind: 'action',
        title: reopened ? 'Case reopened' : `Status set to ${status}`,
        detail: `Status changed from ${current.status} to ${status}.`,
        occurredAt: now,
        documentId: null,
        draftState: null,
        actionState: 'open',
        ledgerEntryId: null,
      });
    });
  }

  async deleteCase(caseId: string): Promise<void> {
    await this.requireCase(caseId);
    await this.db.run('DELETE FROM cases WHERE id = ?', [caseId]);
  }

  async linkDocument(caseId: string, documentId: string): Promise<void> {
    await this.requireCase(caseId);
    const document = await this.requireDocument(documentId);
    const existing = await this.db.get<{ id: string }>(
      'SELECT id FROM case_links WHERE case_id = ? AND document_id = ?',
      [caseId, documentId],
    );
    if (existing) {
      throw new KnowledgeError('That record is already linked to this case.', 'duplicate');
    }
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.db.run(
        'INSERT INTO case_links (id, case_id, document_id, created_at) VALUES (?, ?, ?, ?)',
        [createId(), caseId, documentId, now],
      );
      await this.insertEvent({
        caseId,
        kind: 'document',
        title: document.title,
        detail: '',
        occurredAt: now,
        documentId,
        draftState: null,
        actionState: null,
        ledgerEntryId: null,
      });
    });
  }

  async unlinkDocument(caseId: string, documentId: string): Promise<void> {
    await this.requireCase(caseId);
    const link = await this.db.get<{ id: string }>(
      'SELECT id FROM case_links WHERE case_id = ? AND document_id = ?',
      [caseId, documentId],
    );
    if (!link) {
      throw new KnowledgeError('That record is not linked to this case.', 'not-found');
    }
    await this.db.transaction(async () => {
      await this.db.run('DELETE FROM case_links WHERE id = ?', [link.id]);
      await this.db.run(
        `DELETE FROM case_events WHERE case_id = ? AND document_id = ? AND kind = 'document'`,
        [caseId, documentId],
      );
    });
  }

  async addDraft(
    caseId: string,
    input: { title: string; detail?: string; documentId?: string | null; occurredAt?: number },
  ): Promise<string> {
    await this.requireCase(caseId);
    const title = input.title.trim();
    if (!title) {
      throw new KnowledgeError('A draft needs a title.', 'invalid');
    }
    if (input.documentId) {
      await this.requireDocument(input.documentId);
    }
    return this.insertEvent({
      caseId,
      kind: 'draft',
      title,
      detail: input.detail?.trim() ?? '',
      occurredAt: input.occurredAt ?? Date.now(),
      documentId: input.documentId ?? null,
      draftState: 'draft',
      actionState: null,
      ledgerEntryId: null,
    });
  }

  async markDraftSent(eventId: string): Promise<void> {
    const event = await this.requireEvent(eventId);
    if (event.kind !== 'draft' || event.draft_state !== 'draft') {
      throw new KnowledgeError('Only an unsent draft can be marked sent.', 'invalid');
    }
    await this.db.run(`UPDATE case_events SET draft_state = 'sent' WHERE id = ?`, [eventId]);
  }

  async addAction(
    caseId: string,
    input: { title: string; detail?: string; documentId?: string | null; occurredAt?: number },
  ): Promise<string> {
    await this.requireCase(caseId);
    const title = input.title.trim();
    if (!title) {
      throw new KnowledgeError('An action needs a title.', 'invalid');
    }
    if (input.documentId) {
      await this.requireDocument(input.documentId);
    }
    return this.insertEvent({
      caseId,
      kind: 'action',
      title,
      detail: input.detail?.trim() ?? '',
      occurredAt: input.occurredAt ?? Date.now(),
      documentId: input.documentId ?? null,
      draftState: null,
      actionState: 'open',
      ledgerEntryId: null,
    });
  }

  async completeAction(eventId: string): Promise<void> {
    const event = await this.requireEvent(eventId);
    if (event.kind !== 'action' || event.action_state !== 'open') {
      throw new KnowledgeError('Only an open action can be marked complete.', 'invalid');
    }
    await this.db.run(`UPDATE case_events SET action_state = 'completed' WHERE id = ?`, [eventId]);
  }

  async recordOutcome(input: OutcomeInput): Promise<LedgerEntry> {
    const prepared = prepareOutcome(input);
    if (prepared.caseId) {
      await this.requireCase(prepared.caseId);
    }
    if (prepared.documentId) {
      await this.requireDocument(prepared.documentId);
    }
    if (prepared.evidenceFactId) {
      const fact = await this.db.get<{ id: string }>('SELECT id FROM facts WHERE id = ?', [prepared.evidenceFactId]);
      if (!fact) {
        throw new KnowledgeError('Evidence fact not found.', 'not-found');
      }
    }
    const existing = await this.loadLedgerEntries();
    this.assertUnique(prepared, existing, null);
    const id = createId();
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.insertLedger(id, prepared, now);
      if (prepared.caseId) {
        await this.insertEvent({
          caseId: prepared.caseId,
          kind: 'outcome',
          title: outcomeKindLabel(prepared.kind),
          detail: prepared.note,
          occurredAt: now,
          documentId: prepared.documentId,
          draftState: null,
          actionState: null,
          ledgerEntryId: id,
        });
      }
    });
    const stored = await this.loadLedgerEntry(id);
    if (!stored) {
      throw new KnowledgeError('Outcome was not stored.', 'interrupted');
    }
    return stored;
  }

  async confirmOutcome(entryId: string): Promise<LedgerEntry> {
    const current = await this.loadLedgerEntry(entryId);
    if (!current) {
      throw new KnowledgeError('Outcome not found.', 'not-found');
    }
    await this.db.run('UPDATE ledger_entries SET user_confirmed = 1, updated_at = ? WHERE id = ?', [
      Date.now(),
      entryId,
    ]);
    const stored = await this.loadLedgerEntry(entryId);
    if (!stored) {
      throw new KnowledgeError('Outcome not found.', 'not-found');
    }
    return stored;
  }

  async correctOutcome(entryId: string, patch: Partial<OutcomeInput>): Promise<LedgerEntry> {
    const current = await this.loadLedgerEntry(entryId);
    if (!current) {
      throw new KnowledgeError('Outcome not found.', 'not-found');
    }
    const prepared = prepareOutcome({
      caseId: patch.caseId === undefined ? current.caseId : patch.caseId,
      documentId: patch.documentId === undefined ? current.documentId : patch.documentId,
      kind: patch.kind ?? current.kind,
      amount: patch.amount === undefined ? current.amount : patch.amount,
      currency: patch.currency === undefined ? current.currency : patch.currency,
      coverage: patch.coverage === undefined ? current.coverage : patch.coverage,
      originalAmount: patch.originalAmount === undefined ? current.originalAmount : patch.originalAmount,
      recurrence: patch.recurrence === undefined ? current.recurrence : patch.recurrence,
      periodsInWindow: patch.periodsInWindow === undefined ? current.periodsInWindow : patch.periodsInWindow,
      periodUnit: patch.periodUnit === undefined ? current.periodUnit : patch.periodUnit,
      baseline: patch.baseline === undefined ? current.baseline : patch.baseline,
      comparison: patch.comparison === undefined ? current.comparison : patch.comparison,
      evidenceExcerpt: patch.evidenceExcerpt === undefined ? current.evidenceExcerpt : patch.evidenceExcerpt,
      evidenceFactId: patch.evidenceFactId === undefined ? current.evidenceFactId : patch.evidenceFactId,
      userConfirmed: patch.userConfirmed === undefined ? current.userConfirmed : patch.userConfirmed,
      note: patch.note === undefined ? current.note : patch.note,
    });
    const existing = await this.loadLedgerEntries();
    this.assertUnique(prepared, existing, entryId);
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.updateLedger(entryId, prepared, now);
      await this.db.run('UPDATE case_events SET title = ?, detail = ?, document_id = ? WHERE ledger_entry_id = ?', [
        outcomeKindLabel(prepared.kind),
        prepared.note,
        prepared.documentId,
        entryId,
      ]);
    });
    const stored = await this.loadLedgerEntry(entryId);
    if (!stored) {
      throw new KnowledgeError('Outcome not found.', 'not-found');
    }
    return stored;
  }

  async deleteOutcome(entryId: string): Promise<void> {
    const current = await this.loadLedgerEntry(entryId);
    if (!current) {
      throw new KnowledgeError('Outcome not found.', 'not-found');
    }
    await this.db.run('DELETE FROM ledger_entries WHERE id = ?', [entryId]);
  }

  async history(caseId?: string): Promise<LedgerHistory> {
    return settleLedger(await this.loadLedgerEntries(caseId));
  }

  async timeline(caseId: string): Promise<TimelineItem[]> {
    await this.requireCase(caseId);
    const events = await this.db.all<{
      id: string;
      kind: string;
      title: string;
      detail: string;
      occurred_at: number;
      document_id: string | null;
      source_missing: number;
      draft_state: string | null;
      action_state: string | null;
    }>(
      `SELECT id, kind, title, detail, occurred_at, document_id, source_missing, draft_state, action_state
       FROM case_events WHERE case_id = ?`,
      [caseId],
    );
    const items: TimelineItem[] = events.map((event) => ({
      id: event.id,
      kind: event.kind as TimelineKind,
      title: event.title,
      detail: event.detail,
      occurredAt: event.occurred_at,
      documentId: event.document_id,
      sourceMissing: event.source_missing === 1,
      draftState: event.draft_state as DraftState | null,
      actionState: event.action_state as ActionState | null,
    }));

    const links = await this.linkedDocumentIds(caseId);
    if (links.length > 0) {
      const placeholders = links.map(() => '?').join(', ');
      const versions = await this.db.all<{
        id: string;
        document_id: string;
        version_number: number;
        source_label: string | null;
        created_at: number;
        title: string;
      }>(
        `SELECT v.id, v.document_id, v.version_number, v.source_label, v.created_at, d.title
         FROM document_versions v
         JOIN documents d ON d.id = v.document_id
         WHERE v.document_id IN (${placeholders}) AND v.version_number > 1`,
        links,
      );
      for (const version of versions) {
        items.push({
          id: `version:${version.id}`,
          kind: 'change',
          title: `${version.title} updated to version ${version.version_number}`,
          detail: version.source_label ?? 'A newer copy is stored.',
          occurredAt: version.created_at,
          documentId: version.document_id,
          sourceMissing: false,
          draftState: null,
          actionState: null,
        });
      }
      const reminders = await this.db.all<{
        id: string;
        document_id: string;
        due_at: number;
        note: string;
      }>(
        `SELECT id, document_id, due_at, note FROM reminders WHERE document_id IN (${placeholders})`,
        links,
      );
      for (const reminder of reminders) {
        items.push({
          id: `reminder:${reminder.id}`,
          kind: 'reminder',
          title: 'Reminder',
          detail: reminder.note,
          occurredAt: reminder.due_at,
          documentId: reminder.document_id,
          sourceMissing: false,
          draftState: null,
          actionState: null,
        });
      }
    }

    items.sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id));
    return items;
  }

  async overview(caseId: string): Promise<CaseOverview> {
    const current = await this.requireCase(caseId);
    const links = await this.db.all<{ document_id: string; title: string }>(
      `SELECT l.document_id, d.title
       FROM case_links l
       JOIN documents d ON d.id = l.document_id
       WHERE l.case_id = ?
       ORDER BY d.title ASC`,
      [caseId],
    );
    const records = [];
    for (const link of links) {
      const alsoLinked = await this.connectedRecords(link.document_id, link.document_id);
      records.push({
        documentId: link.document_id,
        title: link.title,
        alsoLinked,
      });
    }
    return {
      caseId,
      title: current.title,
      status: current.status,
      records,
    };
  }

  async loadCase(caseId: string): Promise<CaseView | null> {
    const current = await this.db.get<{ id: string }>('SELECT id FROM cases WHERE id = ?', [caseId]);
    if (!current) {
      return null;
    }
    return {
      overview: await this.overview(caseId),
      timeline: await this.timeline(caseId),
      history: await this.history(caseId),
    };
  }

  async recall(query: RecallQuery): Promise<RecallAnswer> {
    const text = query.text?.trim() ?? '';
    const factValue = query.factValue?.trim() ?? '';
    if (!text && !query.factType && !factValue) {
      return { kind: 'not-found', text: 'Enter a word or a fact to search your records.', hits: [] };
    }
    const documents = await this.db.all<DocumentRow>(
      `SELECT d.id, d.title, v.id AS version_id, v.extracted_text
       FROM documents d
       JOIN document_versions v ON v.document_id = d.id
       WHERE v.version_number = (
         SELECT MAX(version_number) FROM document_versions WHERE document_id = d.id
       )
       ORDER BY d.title ASC`,
    );
    const hits: RecallHit[] = [];
    for (const document of documents) {
      const facts = await this.db.all<FactRow>(
        'SELECT id, fact_type, value_text FROM facts WHERE document_version_id = ? ORDER BY created_at ASC',
        [document.version_id],
      );
      const factConstrained = Boolean(query.factType || factValue);
      const matchingFacts = facts.filter((fact) => this.factMatches(fact, query.factType, factValue, text, factConstrained));
      const textIndex = text ? document.extracted_text.toLowerCase().indexOf(text.toLowerCase()) : -1;
      const titleMatch = text ? includesText(document.title, text) : false;
      const textMatch = textIndex >= 0 || titleMatch;
      const factHasText = text ? matchingFacts.some((fact) => includesText(fact.value_text, text)) : false;
      if (factConstrained && matchingFacts.length === 0) {
        continue;
      }
      if (text && !textMatch && !factHasText) {
        continue;
      }
      if (!text && !factConstrained) {
        continue;
      }
      const factsToShow = matchingFacts.filter((fact) => !text || textMatch || includesText(fact.value_text, text));
      const linked = await this.linkedDocuments(document.id);
      if (factsToShow.length > 0 && (factConstrained || !textMatch)) {
        for (const fact of factsToShow) {
          hits.push(this.factHit(document, fact, textIndex, linked));
        }
        continue;
      }
      if (matchingFacts.length > 0) {
        const fact = matchingFacts[0];
        if (!fact) {
          continue;
        }
        hits.push({
          ...this.factHit(document, fact, textIndex, linked),
          excerpt: textIndex >= 0 ? excerptAround(document.extracted_text, textIndex) : document.title,
        });
        continue;
      }
      hits.push({
        documentId: document.id,
        title: document.title,
        excerpt: textIndex >= 0 ? excerptAround(document.extracted_text, textIndex) : document.title,
        factId: null,
        factType: null,
        factValue: null,
        linked,
      });
    }
    return composeRecall(hits);
  }

  async deleteFact(factId: string): Promise<void> {
    const fact = await this.db.get<{ id: string }>('SELECT id FROM facts WHERE id = ?', [factId]);
    if (!fact) {
      throw new KnowledgeError('Fact not found.', 'not-found');
    }
    await this.db.transaction(async () => {
      await this.db.run('UPDATE ledger_entries SET evidence_fact_id = NULL WHERE evidence_fact_id = ?', [factId]);
      await this.db.run('DELETE FROM facts WHERE id = ?', [factId]);
    });
  }

  async deleteDocument(documentId: string): Promise<void> {
    await this.requireDocument(documentId);
    await this.db.transaction(async () => {
      await this.db.run(
        `UPDATE evidence_references
         SET source_missing = 1, document_version_id = NULL
         WHERE document_version_id IN (SELECT id FROM document_versions WHERE document_id = ?)`,
        [documentId],
      );
      await this.db.run(
        `UPDATE bookmarks SET stale = 1
         WHERE card_id IN (
           SELECT c.id FROM cards c
           JOIN document_versions v ON v.id = c.document_version_id
           WHERE v.document_id = ?
         )`,
        [documentId],
      );
      await this.db.run(
        `UPDATE case_events SET source_missing = 1, detail = '' WHERE document_id = ?`,
        [documentId],
      );
      await this.db.run(
        `UPDATE ledger_entries
         SET source_missing = 1,
             evidence_fact_id = NULL,
             evidence_excerpt = CASE WHEN user_confirmed = 1 THEN evidence_excerpt ELSE NULL END
         WHERE document_id = ?`,
        [documentId],
      );
      await this.db.run('DELETE FROM documents WHERE id = ?', [documentId]);
    });
  }

  private factMatches(
    fact: FactRow,
    factType: FactType | undefined,
    factValue: string,
    text: string,
    factConstrained: boolean,
  ): boolean {
    if (factType && fact.fact_type !== factType) {
      return false;
    }
    if (factValue && !includesText(fact.value_text, factValue)) {
      return false;
    }
    if (factConstrained) {
      return true;
    }
    return text.length > 0 && includesText(fact.value_text, text);
  }

  private factHit(document: DocumentRow, fact: FactRow, textIndex: number, linked: RecallLink[]): RecallHit {
    const valueIndex = document.extracted_text.toLowerCase().indexOf(fact.value_text.toLowerCase());
    const excerpt =
      valueIndex >= 0
        ? excerptAround(document.extracted_text, valueIndex)
        : textIndex >= 0
          ? excerptAround(document.extracted_text, textIndex)
          : fact.value_text;
    return {
      documentId: document.id,
      title: document.title,
      excerpt,
      factId: fact.id,
      factType: fact.fact_type as FactType,
      factValue: fact.value_text,
      linked,
    };
  }

  private async linkedDocuments(documentId: string): Promise<RecallLink[]> {
    const links = await this.connectedRecords(documentId);
    return links.map((link) => ({ documentId: link.documentId, title: link.title }));
  }

  private async connectedRecords(documentId: string, skipId?: string): Promise<ConnectedLink[]> {
    const found = new Map<string, ConnectedLink>();
    const remember = (link: ConnectedLink) => {
      if (link.documentId === documentId || link.documentId === skipId) {
        return;
      }
      const current = found.get(link.documentId);
      const rank = { confirmed: 3, organisation: 2, case: 1 };
      if (!current || rank[link.via] > rank[current.via]) {
        found.set(link.documentId, link);
      }
    };

    const confirmed = await this.db.all<{ id: string; title: string }>(
      `SELECT d.id, d.title
       FROM record_relationships r
       JOIN documents d ON d.id = CASE
         WHEN r.left_document_id = ? THEN r.right_document_id
         ELSE r.left_document_id
       END
       WHERE r.status = 'confirmed' AND (r.left_document_id = ? OR r.right_document_id = ?)`,
      [documentId, documentId, documentId],
    );
    for (const row of confirmed) {
      remember({ documentId: row.id, title: row.title, via: 'confirmed' });
    }

    const organisations = await this.db.all<{ id: string; title: string }>(
      `SELECT d.id, d.title
       FROM record_links mine
       JOIN record_links other ON other.organisation_id = mine.organisation_id
       JOIN documents d ON d.id = other.record_id
       WHERE mine.record_type = 'document' AND mine.record_id = ?
         AND other.record_type = 'document' AND other.record_id != ?`,
      [documentId, documentId],
    );
    for (const row of organisations) {
      remember({ documentId: row.id, title: row.title, via: 'organisation' });
    }

    const cases = await this.db.all<{ id: string; title: string }>(
      `SELECT d.id, d.title
       FROM case_links mine
       JOIN case_links other ON other.case_id = mine.case_id
       JOIN documents d ON d.id = other.document_id
       WHERE mine.document_id = ? AND other.document_id != ?`,
      [documentId, documentId],
    );
    for (const row of cases) {
      remember({ documentId: row.id, title: row.title, via: 'case' });
    }

    return [...found.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  private assertUnique(prepared: PreparedOutcome, existing: LedgerEntry[], ignoreId: string | null): void {
    if (existing.some((entry) => entry.id !== ignoreId && entry.fingerprint === prepared.fingerprint)) {
      throw new KnowledgeError('This outcome is already recorded for the same record and period.', 'duplicate');
    }
    const key = countKeyFor({ ...prepared, kind: prepared.kind });
    if (!key) {
      return;
    }
    const clash = existing.some((entry) => entry.id !== ignoreId && countKeyFor(entry) === key);
    if (clash) {
      throw new KnowledgeError(
        'That amount is already counted for the same record and comparison window.',
        'duplicate',
      );
    }
  }

  private async insertLedger(id: string, prepared: PreparedOutcome, now: number): Promise<void> {
    await this.db.run(
      `INSERT INTO ledger_entries (
         id, case_id, document_id, source_missing, kind, stage, amount, currency, coverage, original_amount,
         recurrence, periods_in_window, period_unit, baseline_label, baseline_start, baseline_end,
         comparison_label, comparison_start, comparison_end, evidence_excerpt, evidence_fact_id,
         user_confirmed, note, fingerprint, created_at, updated_at
       ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      this.ledgerParams(id, prepared, now, now),
    );
  }

  private async updateLedger(id: string, prepared: PreparedOutcome, now: number): Promise<void> {
    await this.db.run(
      `UPDATE ledger_entries SET
         case_id = ?, document_id = ?, kind = ?, stage = ?, amount = ?, currency = ?, coverage = ?,
         original_amount = ?, recurrence = ?, periods_in_window = ?, period_unit = ?,
         baseline_label = ?, baseline_start = ?, baseline_end = ?,
         comparison_label = ?, comparison_start = ?, comparison_end = ?,
         evidence_excerpt = ?, evidence_fact_id = ?, user_confirmed = ?, note = ?, fingerprint = ?, updated_at = ?
       WHERE id = ?`,
      [
        prepared.caseId,
        prepared.documentId,
        prepared.kind,
        prepared.stage,
        prepared.amount,
        prepared.currency,
        prepared.coverage,
        prepared.originalAmount,
        prepared.recurrence,
        prepared.periodsInWindow,
        prepared.periodUnit,
        prepared.baseline?.label ?? null,
        prepared.baseline?.start ?? null,
        prepared.baseline?.end ?? null,
        prepared.comparison?.label ?? null,
        prepared.comparison?.start ?? null,
        prepared.comparison?.end ?? null,
        prepared.evidenceExcerpt,
        prepared.evidenceFactId,
        prepared.userConfirmed ? 1 : 0,
        prepared.note,
        prepared.fingerprint,
        now,
        id,
      ],
    );
  }

  private ledgerParams(id: string, prepared: PreparedOutcome, createdAt: number, updatedAt: number): SqlValue[] {
    return [
      id,
      prepared.caseId,
      prepared.documentId,
      prepared.kind,
      prepared.stage,
      prepared.amount,
      prepared.currency,
      prepared.coverage,
      prepared.originalAmount,
      prepared.recurrence,
      prepared.periodsInWindow,
      prepared.periodUnit,
      prepared.baseline?.label ?? null,
      prepared.baseline?.start ?? null,
      prepared.baseline?.end ?? null,
      prepared.comparison?.label ?? null,
      prepared.comparison?.start ?? null,
      prepared.comparison?.end ?? null,
      prepared.evidenceExcerpt,
      prepared.evidenceFactId,
      prepared.userConfirmed ? 1 : 0,
      prepared.note,
      prepared.fingerprint,
      createdAt,
      updatedAt,
    ];
  }

  private async loadLedgerEntries(caseId?: string): Promise<LedgerEntry[]> {
    const rows = caseId
      ? await this.db.all<LedgerRow>('SELECT * FROM ledger_entries WHERE case_id = ? ORDER BY created_at ASC', [caseId])
      : await this.db.all<LedgerRow>('SELECT * FROM ledger_entries ORDER BY created_at ASC');
    const factIds = rows.map((row) => row.evidence_fact_id).filter((id): id is string => Boolean(id));
    const present = new Set<string>();
    if (factIds.length > 0) {
      const placeholders = factIds.map(() => '?').join(', ');
      const facts = await this.db.all<{ id: string }>(`SELECT id FROM facts WHERE id IN (${placeholders})`, factIds);
      for (const fact of facts) {
        present.add(fact.id);
      }
    }
    return rows.map((row) => this.mapLedger(row, present));
  }

  private async loadLedgerEntry(id: string): Promise<LedgerEntry | null> {
    const row = await this.db.get<LedgerRow>('SELECT * FROM ledger_entries WHERE id = ?', [id]);
    if (!row) {
      return null;
    }
    const present = new Set<string>();
    if (row.evidence_fact_id) {
      const fact = await this.db.get<{ id: string }>('SELECT id FROM facts WHERE id = ?', [row.evidence_fact_id]);
      if (fact) {
        present.add(fact.id);
      }
    }
    return this.mapLedger(row, present);
  }

  private mapLedger(row: LedgerRow, presentFacts: Set<string>): LedgerEntry {
    const baseline =
      row.baseline_label && row.baseline_start !== null && row.baseline_end !== null
        ? { label: row.baseline_label, start: row.baseline_start, end: row.baseline_end }
        : null;
    const comparison =
      row.comparison_label && row.comparison_start !== null && row.comparison_end !== null
        ? { label: row.comparison_label, start: row.comparison_start, end: row.comparison_end }
        : null;
    return {
      id: row.id,
      caseId: row.case_id,
      documentId: row.document_id,
      sourceMissing: row.source_missing === 1,
      kind: row.kind as OutcomeKind,
      stage: row.stage as ValueStage,
      amount: row.amount,
      currency: row.currency,
      coverage: row.coverage === 'partial' || row.coverage === 'full' ? row.coverage : null,
      originalAmount: row.original_amount,
      recurrence: row.recurrence === 'recurring' || row.recurrence === 'one-off' ? row.recurrence : null,
      periodsInWindow: row.periods_in_window,
      periodUnit: row.period_unit,
      baseline,
      comparison,
      evidenceExcerpt: row.evidence_excerpt,
      evidenceFactId: row.evidence_fact_id,
      factMissing: row.evidence_fact_id !== null && !presentFacts.has(row.evidence_fact_id),
      userConfirmed: row.user_confirmed === 1,
      note: row.note,
      fingerprint: row.fingerprint,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private async linkedDocumentIds(caseId: string): Promise<string[]> {
    const rows = await this.db.all<{ document_id: string }>(
      'SELECT document_id FROM case_links WHERE case_id = ?',
      [caseId],
    );
    return rows.map((row) => row.document_id);
  }

  private async insertEvent(event: EventDraft): Promise<string> {
    const id = createId();
    await this.db.run(
      `INSERT INTO case_events (
         id, case_id, kind, title, detail, occurred_at, document_id, source_missing,
         draft_state, action_state, ledger_entry_id, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [
        id,
        event.caseId,
        event.kind,
        event.title,
        event.detail,
        event.occurredAt,
        event.documentId,
        event.draftState,
        event.actionState,
        event.ledgerEntryId,
        Date.now(),
      ],
    );
    return id;
  }

  private async requireCase(caseId: string): Promise<CaseRecord> {
    const row = await this.db.get<{ id: string; title: string; status: string; created_at: number; updated_at: number }>(
      'SELECT id, title, status, created_at, updated_at FROM cases WHERE id = ?',
      [caseId],
    );
    if (!row) {
      throw new KnowledgeError('Case not found.', 'not-found');
    }
    return {
      id: row.id,
      title: row.title,
      status: row.status as CaseStatus,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private async requireDocument(documentId: string): Promise<{ id: string; title: string }> {
    const document = await this.db.get<{ id: string; title: string }>(
      'SELECT id, title FROM documents WHERE id = ?',
      [documentId],
    );
    if (!document) {
      throw new KnowledgeError('Document not found.', 'not-found');
    }
    return document;
  }

  private async requireEvent(eventId: string): Promise<{ id: string; kind: string; draft_state: string | null; action_state: string | null }> {
    const event = await this.db.get<{ id: string; kind: string; draft_state: string | null; action_state: string | null }>(
      'SELECT id, kind, draft_state, action_state FROM case_events WHERE id = ?',
      [eventId],
    );
    if (!event) {
      throw new KnowledgeError('Timeline entry not found.', 'not-found');
    }
    return event;
  }
}
