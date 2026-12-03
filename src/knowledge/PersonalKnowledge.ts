import { migrate } from '@/knowledge/migrate';
import { RecordMatching } from '@/knowledge/recordMatching';
import { LocalRecords } from '@/records/store';
import type { DeckCard } from '@/swipe/types';
import {
  KnowledgeError,
  type EncryptionReport,
  type FactType,
  type ResolutionStatus,
  type ReviewStatus,
  type SessionStatus,
  type SqlPort,
  type SqlValue,
} from '@/knowledge/types';

export type Hasher = (text: string) => Promise<string>;

export type ImportDocumentInput = {
  title: string;
  extractedText: string;
  isSynthetic: boolean;
  sourceLabel?: string;
  sourceUri?: string;
  facts?: { factType: FactType; valueText: string; cardStableKey?: string; valueJson?: string }[];
};

export type LibraryFilter = {
  query?: string;
  bookmarked?: boolean;
  reviewStatus?: ReviewStatus;
  resolutionStatus?: ResolutionStatus;
  organisationId?: string;
};

export type LibraryRecord = {
  documentId: string;
  title: string;
  versionNumber: number;
  bookmarked: boolean;
  reviewStatus: ReviewStatus | 'mixed' | 'none';
  resolutionStatus: ResolutionStatus | 'mixed' | 'none';
  organisationName: string | null;
};

export type StoredFact = {
  id: string;
  factType: FactType;
  valueText: string;
  previousValueText: string | null;
  userCorrected: boolean;
  corrupt: boolean;
  cardStableKey: string | null;
};

export type PersonalExport = {
  exportedAt: number;
  encryption: EncryptionReport;
  documents: Record<string, SqlValue>[];
  versions: Record<string, SqlValue>[];
  cards: Record<string, SqlValue>[];
  facts: Record<string, SqlValue>[];
  bookmarks: Record<string, SqlValue>[];
  evidence: Record<string, SqlValue>[];
  sessions: Record<string, SqlValue>[];
  organisations: Record<string, SqlValue>[];
  links: Record<string, SqlValue>[];
  reminders: Record<string, SqlValue>[];
  decisions: Record<string, SqlValue>[];
  outcomes: Record<string, SqlValue>[];
  profiles: Record<string, SqlValue>[];
  relationships: Record<string, SqlValue>[];
  acknowledgements: Record<string, SqlValue>[];
  cases: Record<string, SqlValue>[];
  caseLinks: Record<string, SqlValue>[];
  caseEvents: Record<string, SqlValue>[];
  ledger: Record<string, SqlValue>[];
};

type CardSeed = {
  stableKey: string;
  category: string;
  heading: string;
  explanation: string;
  simplify1: string;
  simplify2: string;
  warnings: string[];
  evidence: { label: string; detail: string }[];
};

export type SessionProgress = {
  sessionId: string;
  documentId: string;
  status: SessionStatus;
  cardIndex: number;
  detailsOpen: boolean;
  evidenceOpen: boolean;
  levels: Record<string, 0 | 1 | 2>;
  bookmarks: Record<string, boolean>;
  reviewed: Record<string, boolean>;
  recovered: boolean;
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

function likeTerm(query: string): string {
  return `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function asLevel(value: unknown): 0 | 1 | 2 {
  return value === 1 || value === 2 ? value : 0;
}

export class PersonalKnowledge {
  constructor(
    private readonly db: SqlPort,
    private readonly hasher: Hasher,
    readonly encryption: EncryptionReport,
  ) {}

  get syntheticOnly(): boolean {
    return this.encryption.syntheticOnly;
  }

  async prepare(): Promise<void> {
    await this.db.exec('PRAGMA foreign_keys = ON');
    await migrate(this.db);
  }

  matching(): RecordMatching {
    return new RecordMatching(this.db);
  }

  records(): LocalRecords {
    return new LocalRecords(this.db);
  }

  async importDocument(input: ImportDocumentInput): Promise<{ documentId: string; duplicate: boolean }> {
    this.assertWritable(input.isSynthetic);
    const hash = await this.hasher(input.extractedText);
    const existing = await this.findDocumentByHash(hash);
    if (existing) {
      return { documentId: existing, duplicate: true };
    }

    const documentId = createId();
    const versionId = createId();
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO documents (id, title, content_hash, is_synthetic, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [documentId, input.title, hash, input.isSynthetic ? 1 : 0, now, now],
      );
      await this.db.run(
        `INSERT INTO document_versions (
           id, document_id, version_number, content_hash, extracted_text, source_label, source_uri, created_at
         ) VALUES (?, ?, 1, ?, ?, ?, ?, ?)`,
        [versionId, documentId, hash, input.extractedText, input.sourceLabel ?? null, input.sourceUri ?? null, now],
      );
      for (const fact of input.facts ?? []) {
        await this.insertFact(versionId, fact, now);
      }
    });
    return { documentId, duplicate: false };
  }

  async addVersion(
    documentId: string,
    extractedText: string,
    sourceLabel?: string,
    facts?: ImportDocumentInput['facts'],
  ): Promise<{ versionId: string; versionNumber: number; duplicate: boolean }> {
    const document = await this.db.get<{ id: string; is_synthetic: number }>(
      'SELECT id, is_synthetic FROM documents WHERE id = ?',
      [documentId],
    );
    if (!document) {
      throw new KnowledgeError('Document not found', 'not-found');
    }
    this.assertWritable(document.is_synthetic === 1);
    const hash = await this.hasher(extractedText);
    const same = await this.findDocumentByHash(hash);
    if (same) {
      const current = await this.latestVersion(documentId);
      return {
        versionId: current?.id ?? '',
        versionNumber: current?.version_number ?? 0,
        duplicate: true,
      };
    }
    const current = await this.latestVersion(documentId);
    const versionNumber = (current?.version_number ?? 0) + 1;
    const versionId = createId();
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO document_versions (
           id, document_id, version_number, content_hash, extracted_text, source_label, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [versionId, documentId, versionNumber, hash, extractedText, sourceLabel ?? null, now],
      );
      await this.db.run('UPDATE documents SET content_hash = ?, updated_at = ? WHERE id = ?', [
        hash,
        now,
        documentId,
      ]);
      for (const fact of facts ?? []) {
        await this.insertFact(versionId, fact, now);
      }
    });
    return { versionId, versionNumber, duplicate: false };
  }

  async correctFact(factId: string, valueText: string): Promise<void> {
    const fact = await this.db.get<{ id: string; value_text: string }>(
      'SELECT id, value_text FROM facts WHERE id = ?',
      [factId],
    );
    if (!fact) {
      throw new KnowledgeError('Fact not found', 'not-found');
    }
    await this.db.run(
      `UPDATE facts
       SET previous_value_text = value_text, value_text = ?, user_corrected = 1, updated_at = ?
       WHERE id = ?`,
      [valueText, Date.now(), factId],
    );
  }

  async hasNonSyntheticDocuments(): Promise<boolean> {
    const row = await this.db.get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM documents WHERE is_synthetic = 0',
    );
    return (row?.n ?? 0) > 0;
  }

  /** Reviewing a card is not resolution. Call this only after an explicit user choice. */
  async markDocumentResolved(documentId: string): Promise<void> {
    const document = await this.db.get<{ id: string }>('SELECT id FROM documents WHERE id = ?', [documentId]);
    if (!document) {
      throw new KnowledgeError('Document not found', 'not-found');
    }
    await this.db.run(
      `UPDATE cards
       SET resolution_status = 'resolved'
       WHERE session_id IN (SELECT id FROM explanation_sessions WHERE document_id = ?)`,
      [documentId],
    );
  }

  async readLatestExtractedText(documentId: string): Promise<string | null> {
    const version = await this.latestVersion(documentId);
    if (!version) {
      return null;
    }
    const row = await this.db.get<{ extracted_text: string }>(
      'SELECT extracted_text FROM document_versions WHERE id = ?',
      [version.id],
    );
    return row?.extracted_text ?? null;
  }

  async listFacts(documentId: string): Promise<StoredFact[]> {
    const version = await this.latestVersion(documentId);
    if (!version) {
      return [];
    }
    const rows = await this.db.all<{
      id: string;
      fact_type: string;
      value_text: string;
      previous_value_text: string | null;
      value_json: string | null;
      user_corrected: number;
      card_stable_key: string | null;
    }>(
      `SELECT id, fact_type, value_text, previous_value_text, value_json, user_corrected, card_stable_key
       FROM facts WHERE document_version_id = ? ORDER BY created_at ASC`,
      [version.id],
    );
    return rows.map((row) => {
      let corrupt = false;
      if (row.value_json) {
        try {
          JSON.parse(row.value_json);
        } catch {
          corrupt = true;
        }
      }
      return {
        id: row.id,
        factType: row.fact_type as FactType,
        valueText: row.value_text,
        previousValueText: row.previous_value_text,
        userCorrected: row.user_corrected === 1,
        corrupt,
        cardStableKey: row.card_stable_key,
      };
    });
  }

  async linkOrganisation(name: string, documentId: string): Promise<string> {
    const organisationId = createId();
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.db.run('INSERT INTO organisations (id, name, created_at) VALUES (?, ?, ?)', [
        organisationId,
        name,
        now,
      ]);
      await this.db.run(
        `INSERT INTO record_links (id, organisation_id, record_type, record_id, created_at)
         VALUES (?, ?, 'document', ?, ?)`,
        [createId(), organisationId, documentId, now],
      );
    });
    return organisationId;
  }

  async addReminder(documentId: string, note: string, dueAt: number): Promise<string> {
    const id = createId();
    await this.db.run(
      `INSERT INTO reminders (id, document_id, due_at, note, created_at) VALUES (?, ?, ?, ?, ?)`,
      [id, documentId, dueAt, note, Date.now()],
    );
    return id;
  }

  async hasStoredDocuments(): Promise<boolean> {
    const row = await this.db.get<{ total: number }>('SELECT COUNT(*) AS total FROM documents');
    return (row?.total ?? 0) > 0;
  }

  async listReminders(upTo?: number): Promise<{ id: string; documentId: string | null; dueAt: number; note: string }[]> {
    const cutoff = upTo ?? Date.now() + 365 * 24 * 60 * 60 * 1000;
    const rows = await this.db.all<{ id: string; document_id: string | null; due_at: number; note: string }>(
      `SELECT id, document_id, due_at, note FROM reminders WHERE due_at <= ? ORDER BY due_at ASC`,
      [cutoff],
    );
    return rows.map((row) => ({
      id: row.id,
      documentId: row.document_id,
      dueAt: row.due_at,
      note: row.note,
    }));
  }

  async loadDeckCards(documentId: string): Promise<DeckCard[]> {
    const session = await this.db.get<{ id: string }>(
      `SELECT id FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (!session) {
      return [];
    }
    const rows = await this.db.all<{
      id: string;
      stable_key: string;
      category: string;
      heading: string;
      explanation: string;
      simplify_1: string;
      simplify_2: string;
      warnings_json: string;
      sort_order: number;
    }>(
      `SELECT id, stable_key, category, heading, explanation, simplify_1, simplify_2, warnings_json, sort_order
       FROM cards WHERE session_id = ? ORDER BY sort_order ASC`,
      [session.id],
    );
    const cards: DeckCard[] = [];
    for (const row of rows) {
      let warnings: string[] = [];
      try {
        const parsed = JSON.parse(row.warnings_json);
        warnings = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
      } catch {
        warnings = [];
      }
      const evidenceRows = await this.db.all<{ id: string; label: string; detail: string }>(
        `SELECT id, label, detail FROM evidence_references WHERE card_id = ? ORDER BY label ASC`,
        [row.id],
      );
      cards.push({
        id: row.stable_key,
        category: row.category,
        heading: row.heading,
        explanation: row.explanation,
        simplifyVariants: [row.simplify_1, row.simplify_2],
        facts: [],
        evidence: evidenceRows.map((item) => ({ id: item.id, label: item.label, detail: item.detail })),
        warnings,
      });
    }
    return cards;
  }

  async listUnresolvedCards(): Promise<
    { documentId: string; documentTitle: string; stableKey: string; heading: string; category: string }[]
  > {
    const rows = await this.db.all<{
      document_id: string;
      document_title: string;
      stable_key: string;
      heading: string;
      category: string;
    }>(
      `SELECT d.id AS document_id, d.title AS document_title, c.stable_key, c.heading, c.category
       FROM cards c
       JOIN explanation_sessions s ON s.id = c.session_id
       JOIN documents d ON d.id = s.document_id
       WHERE c.resolution_status = 'unresolved'
       ORDER BY d.updated_at DESC, c.sort_order ASC`,
    );
    return rows.map((row) => ({
      documentId: row.document_id,
      documentTitle: row.document_title,
      stableKey: row.stable_key,
      heading: row.heading,
      category: row.category,
    }));
  }

  async setDocumentResolution(documentId: string, status: ResolutionStatus): Promise<void> {
    const session = await this.db.get<{ id: string }>(
      `SELECT id FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (!session) {
      throw new KnowledgeError('Session not found', 'not-found');
    }
    await this.db.run(`UPDATE cards SET resolution_status = ? WHERE session_id = ?`, [status, session.id]);
  }

  async setCardResolution(documentId: string, stableKey: string, status: ResolutionStatus): Promise<void> {
    const session = await this.db.get<{ id: string }>(
      `SELECT id FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (!session) {
      throw new KnowledgeError('Session not found', 'not-found');
    }
    await this.db.run(`UPDATE cards SET resolution_status = ? WHERE session_id = ? AND stable_key = ?`, [
      status,
      session.id,
      stableKey,
    ]);
  }

  async markReviewedCardsResolved(documentId: string): Promise<number> {
    const session = await this.db.get<{ id: string }>(
      `SELECT id FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (!session) {
      return 0;
    }
    const pending = await this.db.get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM cards
       WHERE session_id = ? AND review_status = 'reviewed' AND resolution_status = 'unresolved'`,
      [session.id],
    );
    await this.db.run(
      `UPDATE cards SET resolution_status = 'resolved'
       WHERE session_id = ? AND review_status = 'reviewed' AND resolution_status = 'unresolved'`,
      [session.id],
    );
    return pending?.n ?? 0;
  }

  async addDecision(documentId: string, statement: string): Promise<string> {
    const id = createId();
    await this.db.run(
      `INSERT INTO decisions (id, document_id, statement, created_at) VALUES (?, ?, ?, ?)`,
      [id, documentId, statement, Date.now()],
    );
    return id;
  }

  async addOutcome(decisionId: string, result: string): Promise<string> {
    const decision = await this.db.get<{ id: string }>('SELECT id FROM decisions WHERE id = ?', [decisionId]);
    if (!decision) {
      throw new KnowledgeError('Decision not found', 'not-found');
    }
    const id = createId();
    await this.db.run('INSERT INTO outcomes (id, decision_id, result, created_at) VALUES (?, ?, ?, ?)', [
      id,
      decisionId,
      result,
      Date.now(),
    ]);
    return id;
  }

  async searchLibrary(filter: LibraryFilter = {}): Promise<LibraryRecord[]> {
    const where: string[] = ['v.version_number = (SELECT MAX(version_number) FROM document_versions WHERE document_id = d.id)'];
    const params: SqlValue[] = [];
    const query = filter.query?.trim();
    if (query) {
      const pattern = likeTerm(query);
      where.push(
        `(d.title LIKE ? ESCAPE '\\' OR v.extracted_text LIKE ? ESCAPE '\\' OR EXISTS (
           SELECT 1 FROM cards c
           JOIN explanation_sessions s ON s.id = c.session_id
           WHERE s.document_id = d.id AND (c.heading LIKE ? ESCAPE '\\' OR c.category LIKE ? ESCAPE '\\')
         ))`,
      );
      params.push(pattern, pattern, pattern, pattern);
    }
    if (filter.bookmarked) {
      where.push(
        `EXISTS (
           SELECT 1 FROM bookmarks b
           JOIN cards c ON c.id = b.card_id
           JOIN explanation_sessions s ON s.id = c.session_id
           WHERE s.document_id = d.id AND b.stale = 0
         )`,
      );
    }
    if (filter.reviewStatus) {
      where.push(
        `EXISTS (
           SELECT 1 FROM cards c
           JOIN explanation_sessions s ON s.id = c.session_id
           WHERE s.document_id = d.id AND c.review_status = ?
         )`,
      );
      params.push(filter.reviewStatus);
    }
    if (filter.resolutionStatus) {
      where.push(
        `EXISTS (
           SELECT 1 FROM cards c
           JOIN explanation_sessions s ON s.id = c.session_id
           WHERE s.document_id = d.id AND c.resolution_status = ?
         )`,
      );
      params.push(filter.resolutionStatus);
    }
    if (filter.organisationId) {
      where.push(
        `EXISTS (
           SELECT 1 FROM record_links l
           WHERE l.organisation_id = ? AND l.record_type = 'document' AND l.record_id = d.id
         )`,
      );
      params.push(filter.organisationId);
    }

    const rows = await this.db.all<{
      id: string;
      title: string;
      version_number: number;
      organisation_name: string | null;
    }>(
      `SELECT d.id, d.title, v.version_number,
              (
                SELECT o.name FROM organisations o
                JOIN record_links l ON l.organisation_id = o.id
                WHERE l.record_type = 'document' AND l.record_id = d.id
                LIMIT 1
              ) AS organisation_name
       FROM documents d
       JOIN document_versions v ON v.document_id = d.id
       WHERE ${where.join(' AND ')}
       ORDER BY d.updated_at DESC`,
      params,
    );

    const records: LibraryRecord[] = [];
    for (const row of rows) {
      const cards = await this.db.all<{ review_status: string; resolution_status: string }>(
        `SELECT c.review_status, c.resolution_status
         FROM cards c
         JOIN explanation_sessions s ON s.id = c.session_id
         WHERE s.document_id = ?`,
        [row.id],
      );
      const bookmark = await this.db.get<{ n: number }>(
        `SELECT COUNT(*) AS n FROM bookmarks b
         JOIN cards c ON c.id = b.card_id
         JOIN explanation_sessions s ON s.id = c.session_id
         WHERE s.document_id = ? AND b.stale = 0`,
        [row.id],
      );
      records.push({
        documentId: row.id,
        title: row.title,
        versionNumber: row.version_number,
        bookmarked: (bookmark?.n ?? 0) > 0,
        reviewStatus: summarize(cards.map((card) => card.review_status), 'unreviewed', 'reviewed'),
        resolutionStatus: summarize(cards.map((card) => card.resolution_status), 'unresolved', 'resolved'),
        organisationName: row.organisation_name,
      });
    }
    return records;
  }

  /** Creates swipe cards when a stored record has no session yet. Does not replace an existing deck. */
  async ensureSessionWhenEmpty(documentId: string, cards: CardSeed[]): Promise<SessionProgress | null> {
    if (cards.length === 0) {
      return null;
    }
    if ((await this.loadDeckCards(documentId)).length > 0) {
      const current = await this.readSession(documentId);
      return current ?? (await this.ensureSession(documentId, []));
    }
    const orphan = await this.db.get<{ id: string }>(
      `SELECT id FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (orphan) {
      await this.db.run('DELETE FROM explanation_sessions WHERE id = ?', [orphan.id]);
    }
    return this.ensureSession(documentId, cards);
  }

  async ensureSession(
    documentId: string,
    cards: CardSeed[],
  ): Promise<SessionProgress> {
    const existing = await this.readSession(documentId);
    if (existing) {
      if (existing.status === 'interrupted') {
        await this.db.run(`UPDATE explanation_sessions SET status = 'active', updated_at = ? WHERE id = ?`, [
          Date.now(),
          existing.sessionId,
        ]);
        return { ...existing, status: 'active' };
      }
      return existing;
    }

    const version = await this.latestVersion(documentId);
    const sessionId = createId();
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.db.run(
        `INSERT INTO explanation_sessions (
           id, document_id, status, card_index, details_open, evidence_open, created_at, updated_at
         ) VALUES (?, ?, 'active', 0, 0, 0, ?, ?)`,
        [sessionId, documentId, now, now],
      );
      for (const [index, card] of cards.entries()) {
        const cardId = createId();
        await this.db.run(
          `INSERT INTO cards (
             id, session_id, document_version_id, stable_key, category, heading, explanation,
             simplify_1, simplify_2, explanation_level, review_status, resolution_status, sort_order, warnings_json
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'unreviewed', 'unresolved', ?, ?)`,
          [
            cardId,
            sessionId,
            version?.id ?? null,
            card.stableKey,
            card.category,
            card.heading,
            card.explanation,
            card.simplify1,
            card.simplify2,
            index,
            JSON.stringify(card.warnings),
          ],
        );
        for (const item of card.evidence) {
          await this.db.run(
            `INSERT INTO evidence_references (id, card_id, document_version_id, label, detail, source_missing)
             VALUES (?, ?, ?, ?, ?, 0)`,
            [createId(), cardId, version?.id ?? null, item.label, item.detail],
          );
        }
      }
    });
    const created = await this.readSession(documentId);
    if (!created) {
      throw new KnowledgeError('Session was not stored', 'interrupted');
    }
    return created;
  }

  async saveProgress(
    documentId: string,
    progress: {
      cardIndex: number;
      detailsOpen: boolean;
      evidenceOpen: boolean;
      status: SessionStatus;
      levels: Record<string, 0 | 1 | 2>;
      bookmarks: Record<string, boolean>;
      reviewed: Record<string, boolean>;
    },
  ): Promise<void> {
    const session = await this.db.get<{ id: string }>(
      `SELECT id FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (!session) {
      throw new KnowledgeError('Session not found', 'not-found');
    }
    const cards = await this.db.all<{ id: string; stable_key: string }>(
      'SELECT id, stable_key FROM cards WHERE session_id = ?',
      [session.id],
    );
    const now = Date.now();
    await this.db.transaction(async () => {
      await this.db.run(
        `UPDATE explanation_sessions
         SET status = ?, card_index = ?, details_open = ?, evidence_open = ?, updated_at = ?
         WHERE id = ?`,
        [
          progress.status,
          progress.cardIndex,
          progress.detailsOpen ? 1 : 0,
          progress.evidenceOpen ? 1 : 0,
          now,
          session.id,
        ],
      );
      for (const card of cards) {
        const level = progress.levels[card.stable_key] ?? 0;
        const reviewed = progress.reviewed[card.stable_key] === true;
        await this.db.run(
          `UPDATE cards SET explanation_level = ?, review_status = ? WHERE id = ?`,
          [level, reviewed ? 'reviewed' : 'unreviewed', card.id],
        );
        const marked = progress.bookmarks[card.stable_key] === true;
        const existing = await this.db.get<{ id: string }>('SELECT id FROM bookmarks WHERE card_id = ?', [card.id]);
        if (marked && !existing) {
          await this.db.run('INSERT INTO bookmarks (id, card_id, created_at, stale) VALUES (?, ?, ?, 0)', [
            createId(),
            card.id,
            now,
          ]);
        }
        if (!marked && existing) {
          await this.db.run('DELETE FROM bookmarks WHERE card_id = ?', [card.id]);
        }
      }
    });
  }

  async detachVersion(versionId: string): Promise<void> {
    const version = await this.db.get<{ id: string }>('SELECT id FROM document_versions WHERE id = ?', [versionId]);
    if (!version) {
      throw new KnowledgeError('Version not found', 'not-found');
    }
    await this.db.transaction(async () => {
      await this.db.run(
        `UPDATE evidence_references SET source_missing = 1, document_version_id = NULL WHERE document_version_id = ?`,
        [versionId],
      );
      await this.db.run(
        `UPDATE bookmarks SET stale = 1
         WHERE card_id IN (SELECT id FROM cards WHERE document_version_id = ?)`,
        [versionId],
      );
      await this.db.run('UPDATE cards SET document_version_id = NULL WHERE document_version_id = ?', [versionId]);
      await this.db.run('DELETE FROM document_versions WHERE id = ?', [versionId]);
    });
  }

  async versionHistory(documentId: string): Promise<{ id: string; versionNumber: number; contentHash: string }[]> {
    const rows = await this.db.all<{ id: string; version_number: number; content_hash: string }>(
      `SELECT id, version_number, content_hash FROM document_versions
       WHERE document_id = ? ORDER BY version_number ASC`,
      [documentId],
    );
    return rows.map((row) => ({
      id: row.id,
      versionNumber: row.version_number,
      contentHash: row.content_hash,
    }));
  }

  async exportPersonalData(): Promise<PersonalExport> {
    return {
      exportedAt: Date.now(),
      encryption: this.encryption,
      documents: await this.db.all('SELECT * FROM documents'),
      versions: await this.db.all('SELECT * FROM document_versions'),
      cards: await this.db.all('SELECT * FROM cards'),
      facts: await this.db.all('SELECT * FROM facts'),
      bookmarks: await this.db.all('SELECT * FROM bookmarks'),
      evidence: await this.db.all('SELECT * FROM evidence_references'),
      sessions: await this.db.all('SELECT * FROM explanation_sessions'),
      organisations: await this.db.all('SELECT * FROM organisations'),
      links: await this.db.all('SELECT * FROM record_links'),
      reminders: await this.db.all('SELECT * FROM reminders'),
      decisions: await this.db.all('SELECT * FROM decisions'),
      outcomes: await this.db.all('SELECT * FROM outcomes'),
      profiles: await this.db.all('SELECT * FROM document_profiles'),
      relationships: await this.db.all('SELECT * FROM record_relationships'),
      acknowledgements: await this.db.all('SELECT * FROM change_acknowledgements'),
      cases: await this.db.all('SELECT * FROM cases'),
      caseLinks: await this.db.all('SELECT * FROM case_links'),
      caseEvents: await this.db.all('SELECT * FROM case_events'),
      ledger: await this.db.all('SELECT * FROM ledger_entries'),
    };
  }

  async deleteAllPersonalData(): Promise<void> {
    await this.db.transaction(async () => {
      await this.db.exec(`
        DELETE FROM case_events;
        DELETE FROM ledger_entries;
        DELETE FROM case_links;
        DELETE FROM cases;
        DELETE FROM change_acknowledgements;
        DELETE FROM record_relationships;
        DELETE FROM document_profiles;
        DELETE FROM outcomes;
        DELETE FROM decisions;
        DELETE FROM reminders;
        DELETE FROM bookmarks;
        DELETE FROM evidence_references;
        DELETE FROM facts;
        DELETE FROM cards;
        DELETE FROM explanation_sessions;
        DELETE FROM record_links;
        DELETE FROM organisations;
        DELETE FROM document_versions;
        DELETE FROM documents;
      `);
    });
  }

  private assertWritable(isSynthetic: boolean): void {
    if (this.syntheticOnly && !isSynthetic) {
      throw new KnowledgeError('Only synthetic records can be stored until encryption is verified', 'synthetic-only');
    }
  }

  private async findDocumentByHash(hash: string): Promise<string | null> {
    const row = await this.db.get<{ id: string }>(
      `SELECT d.id FROM documents d
       WHERE d.content_hash = ?
          OR EXISTS (SELECT 1 FROM document_versions v WHERE v.document_id = d.id AND v.content_hash = ?)
       LIMIT 1`,
      [hash, hash],
    );
    return row?.id ?? null;
  }

  private async latestVersion(documentId: string): Promise<{ id: string; version_number: number } | null> {
    return this.db.get(
      `SELECT id, version_number FROM document_versions
       WHERE document_id = ? ORDER BY version_number DESC LIMIT 1`,
      [documentId],
    );
  }

  private async insertFact(
    versionId: string,
    fact: { factType: FactType; valueText: string; cardStableKey?: string; valueJson?: string },
    now: number,
  ): Promise<void> {
    await this.db.run(
      `INSERT INTO facts (
         id, document_version_id, card_stable_key, fact_type, value_text, value_json, user_corrected, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [createId(), versionId, fact.cardStableKey ?? null, fact.factType, fact.valueText, fact.valueJson ?? null, now, now],
    );
  }

  private async readSession(documentId: string): Promise<SessionProgress | null> {
    const session = await this.db.get<{
      id: string;
      status: string;
      card_index: number;
      details_open: number;
      evidence_open: number;
    }>(
      `SELECT id, status, card_index, details_open, evidence_open
       FROM explanation_sessions WHERE document_id = ? ORDER BY updated_at DESC LIMIT 1`,
      [documentId],
    );
    if (!session) {
      return null;
    }
    const cards = await this.db.all<{
      stable_key: string;
      explanation_level: number;
      review_status: string;
    }>('SELECT stable_key, explanation_level, review_status FROM cards WHERE session_id = ?', [session.id]);
    const bookmarks = await this.db.all<{ stable_key: string; stale: number }>(
      `SELECT c.stable_key, b.stale FROM bookmarks b JOIN cards c ON c.id = b.card_id WHERE c.session_id = ?`,
      [session.id],
    );
    let recovered = false;
    const levels: Record<string, 0 | 1 | 2> = {};
    const reviewed: Record<string, boolean> = {};
    for (const card of cards) {
      if (card.explanation_level !== 0 && card.explanation_level !== 1 && card.explanation_level !== 2) {
        recovered = true;
      }
      levels[card.stable_key] = asLevel(card.explanation_level);
      reviewed[card.stable_key] = card.review_status === 'reviewed';
    }
    const bookmarkMap: Record<string, boolean> = {};
    for (const bookmark of bookmarks) {
      if (bookmark.stale === 0) {
        bookmarkMap[bookmark.stable_key] = true;
      }
    }
    return {
      sessionId: session.id,
      documentId,
      status: session.status as SessionStatus,
      cardIndex: session.card_index,
      detailsOpen: session.details_open === 1,
      evidenceOpen: session.evidence_open === 1,
      levels,
      bookmarks: bookmarkMap,
      reviewed,
      recovered,
    };
  }
}

function summarize<T extends string>(values: string[], low: T, high: T): T | 'mixed' | 'none' {
  if (values.length === 0) {
    return 'none';
  }
  const unique = new Set(values);
  if (unique.size > 1) {
    return 'mixed';
  }
  const only = values[0];
  if (only === high) {
    return high;
  }
  if (only === low) {
    return low;
  }
  return 'none';
}
