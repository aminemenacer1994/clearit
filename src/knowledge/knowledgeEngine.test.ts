import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { verifySqlCipher } from '@/knowledge/encryption';
import { migrate } from '@/knowledge/migrate';
import { personalMigrations } from '@/knowledge/migrations';
import { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { AnalyticsLog } from '@/knowledge/AnalyticsLog';
import { decideStorageMode, KnowledgeError, type SqlPort, type SqlValue } from '@/knowledge/types';

const hasher = async (text: string) => createHash('sha256').update(text).digest('hex');

const unavailable = decideStorageMode({
  cipherVersion: null,
  plaintextDatabaseExists: false,
  verificationPassed: false,
});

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
  const knowledge = new PersonalKnowledge(db, hasher, unavailable);
  await knowledge.prepare();
  return { db, knowledge };
}

describe('storage mode', () => {
  it('does not treat a stored key as database encryption', () => {
    const report = decideStorageMode({
      cipherVersion: null,
      plaintextDatabaseExists: false,
      verificationPassed: false,
    });
    assert.equal(report.databaseEncrypted, false);
    assert.equal(report.syntheticOnly, true);
    assert.equal(report.state, 'unavailable');
  });

  it('keeps an existing plaintext database unencrypted', () => {
    const report = decideStorageMode({
      cipherVersion: '4.6.1',
      plaintextDatabaseExists: true,
      verificationPassed: true,
    });
    assert.equal(report.state, 'blocked');
    assert.equal(report.databaseEncrypted, false);
  });

  it('reports verified only after a cipher check passes', () => {
    const report = decideStorageMode({
      cipherVersion: '4.6.1',
      plaintextDatabaseExists: false,
      verificationPassed: true,
    });
    assert.equal(report.databaseEncrypted, true);
    assert.equal(report.syntheticOnly, false);
  });
});

describe('sqlcipher probe', () => {
  it('fails closed when the binary has no cipher', async () => {
    const passed = await verifySqlCipher(async () => createPort(), 'ab');
    assert.equal(passed, false);
  });

  it('passes only when rows are hidden without the key', async () => {
    const passed = await verifySqlCipher(fakeCipherOpen(), 'abc');
    assert.equal(passed, true);
    const ignored = await verifySqlCipher(fakeCipherOpen({ hideWithoutKey: false }), 'abc');
    assert.equal(ignored, false);
  });
});

describe('personal knowledge', () => {
  it('applies migrations once and retries after a failed migration', async () => {
    const db = createPort();
    await migrate(db, personalMigrations);
    await migrate(db, personalMigrations);
    const once = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM schema_migrations');
    assert.equal(once?.n, personalMigrations.length);

    const failing = [
      ...personalMigrations,
      {
        version: 2,
        name: 'broken',
        up: async (port: SqlPort) => {
          await port.exec('CREATE TABLE should_rollback (id INTEGER)');
          throw new Error('disk full');
        },
      },
    ];
    await assert.rejects(() => migrate(db, failing), (error: unknown) => {
      return error instanceof KnowledgeError && error.code === 'migration';
    });
    const ghost = await db.get<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE name = 'should_rollback'`,
    );
    assert.equal(ghost, null);
    const missing = await db.get<{ version: number }>(
      'SELECT version FROM schema_migrations WHERE version = 2',
    );
    assert.equal(missing, null);

    await migrate(db, [
      ...personalMigrations,
      {
        version: 2,
        name: 'recovered',
        up: async (port) => {
          await port.exec('CREATE TABLE recovered (id INTEGER)');
        },
      },
    ]);
    const recovered = await db.get<{ name: string }>(`SELECT name FROM sqlite_master WHERE name = 'recovered'`);
    assert.equal(recovered?.name, 'recovered');
  });

  it('rolls back an interrupted import', async () => {
    const base = createPort();
    let interrupt = false;
    const flaky: SqlPort = {
      ...base,
      async run(sql, params) {
        if (interrupt) {
          throw new Error('interrupted write');
        }
        await base.run(sql, params);
      },
    };
    const knowledge = new PersonalKnowledge(flaky, hasher, unavailable);
    await knowledge.prepare();
    interrupt = true;
    await assert.rejects(() =>
      knowledge.importDocument({ title: 'Note', extractedText: 'alpha', isSynthetic: true }),
    );
    const count = await base.get<{ n: number }>('SELECT COUNT(*) AS n FROM documents');
    assert.equal(count?.n, 0);
  });

  it('detects duplicate imports and keeps version history', async () => {
    const { knowledge } = await engine();
    const first = await knowledge.importDocument({
      title: 'Lease',
      extractedText: 'sixty days notice',
      isSynthetic: true,
    });
    const duplicate = await knowledge.importDocument({
      title: 'Lease copy',
      extractedText: 'sixty days notice',
      isSynthetic: true,
    });
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.documentId, first.documentId);
    const added = await knowledge.addVersion(first.documentId, 'sixty days notice, revised');
    assert.equal(added.duplicate, false);
    assert.equal(added.versionNumber, 2);
    const history = await knowledge.versionHistory(first.documentId);
    assert.deepEqual(
      history.map((item) => item.versionNumber),
      [1, 2],
    );
  });

  it('rejects private documents until encryption is verified', async () => {
    const { knowledge } = await engine();
    await assert.rejects(
      () => knowledge.importDocument({ title: 'Real', extractedText: 'private', isSynthetic: false }),
      (error: unknown) => error instanceof KnowledgeError && error.code === 'synthetic-only',
    );
  });

  it('corrects facts and flags corrupted values', async () => {
    const { db, knowledge } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Bill',
      extractedText: 'estimated meter',
      isSynthetic: true,
      facts: [{ factType: 'price', valueText: 'estimated charge' }],
    });
    const [fact] = await knowledge.listFacts(imported.documentId);
    assert.ok(fact);
    await knowledge.correctFact(fact.id, 'user entered 42');
    const [corrected] = await knowledge.listFacts(imported.documentId);
    assert.equal(corrected?.valueText, 'user entered 42');
    assert.equal(corrected?.userCorrected, true);
    assert.equal(corrected?.previousValueText, 'estimated charge');
    await db.run('UPDATE facts SET value_json = ? WHERE id = ?', ['{', fact.id]);
    const [corrupt] = await knowledge.listFacts(imported.documentId);
    assert.equal(corrupt?.corrupt, true);
    assert.equal(corrupt?.valueText, 'user entered 42');
  });

  it('resumes an interrupted session without treating review as resolution', async () => {
    const { db, knowledge } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Session',
      extractedText: 'point one',
      isSynthetic: true,
    });
    await knowledge.ensureSession(imported.documentId, [
      {
        stableKey: 'card-a',
        category: 'Tax',
        heading: 'Estimate',
        explanation: 'Long form',
        simplify1: 'Shorter',
        simplify2: 'Shortest',
        warnings: ['Keep the warning'],
        evidence: [{ label: 'Form', detail: '1040-ES' }],
      },
    ]);
    await knowledge.saveProgress(imported.documentId, {
      cardIndex: 0,
      detailsOpen: false,
      evidenceOpen: false,
      status: 'interrupted',
      levels: { 'card-a': 2 },
      bookmarks: { 'card-a': true },
      reviewed: { 'card-a': true },
    });
    const resumed = await knowledge.ensureSession(imported.documentId, []);
    assert.equal(resumed.status, 'active');
    assert.equal(resumed.cardIndex, 0);
    assert.equal(resumed.levels['card-a'], 2);
    assert.equal(resumed.bookmarks['card-a'], true);
    assert.equal(resumed.reviewed['card-a'], true);
    const card = await db.get<{ resolution_status: string }>(
      `SELECT resolution_status FROM cards WHERE stable_key = 'card-a'`,
    );
    assert.equal(card?.resolution_status, 'unresolved');
  });

  it('loads deck cards from a stored session', async () => {
    const { knowledge } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Bill',
      extractedText: 'Total due is £40.',
      isSynthetic: true,
    });
    await knowledge.ensureSessionWhenEmpty(imported.documentId, [
      {
        stableKey: 'line-1',
        category: 'Document',
        heading: 'Amount',
        explanation: 'Total due is £40.',
        simplify1: '£40 due',
        simplify2: '£40',
        warnings: [],
        evidence: [{ label: 'Line', detail: 'Total due is £40.' }],
      },
    ]);
    const cards = await knowledge.loadDeckCards(imported.documentId);
    assert.equal(cards.length, 1);
    assert.equal(cards[0]?.id, 'line-1');
    assert.equal(cards[0]?.evidence[0]?.detail, 'Total due is £40.');
  });

  it('marks a document resolved only through an explicit call', async () => {
    const { db, knowledge } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Notice',
      extractedText: 'card body',
      isSynthetic: true,
    });
    await knowledge.ensureSession(imported.documentId, [
      {
        stableKey: 'card-r',
        category: 'Housing',
        heading: 'Deadline',
        explanation: 'Long',
        simplify1: 'Mid',
        simplify2: 'Short',
        warnings: [],
        evidence: [],
      },
    ]);
    await knowledge.saveProgress(imported.documentId, {
      cardIndex: 0,
      detailsOpen: false,
      evidenceOpen: false,
      status: 'active',
      levels: {},
      bookmarks: {},
      reviewed: { 'card-r': true },
    });
    const before = await db.get<{ resolution_status: string }>(
      `SELECT resolution_status FROM cards WHERE stable_key = 'card-r'`,
    );
    assert.equal(before?.resolution_status, 'unresolved');
    await knowledge.markDocumentResolved(imported.documentId);
    const after = await db.get<{ resolution_status: string }>(
      `SELECT resolution_status FROM cards WHERE stable_key = 'card-r'`,
    );
    assert.equal(after?.resolution_status, 'resolved');
  });

  it('marks bookmarks and evidence stale when a source version is deleted', async () => {
    const { db, knowledge } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Source',
      extractedText: 'original',
      isSynthetic: true,
    });
    await knowledge.ensureSession(imported.documentId, [
      {
        stableKey: 'card-b',
        category: 'Housing',
        heading: 'Notice',
        explanation: 'Original',
        simplify1: 'Short',
        simplify2: 'Shorter',
        warnings: [],
        evidence: [{ label: 'Clause', detail: '60 days' }],
      },
    ]);
    await knowledge.saveProgress(imported.documentId, {
      cardIndex: 0,
      detailsOpen: false,
      evidenceOpen: true,
      status: 'active',
      levels: {},
      bookmarks: { 'card-b': true },
      reviewed: {},
    });
    const version = await db.get<{ id: string }>('SELECT id FROM document_versions');
    assert.ok(version);
    await knowledge.detachVersion(version.id);
    const bookmark = await db.get<{ stale: number }>('SELECT stale FROM bookmarks');
    const evidence = await db.get<{ source_missing: number; document_version_id: string | null }>(
      'SELECT source_missing, document_version_id FROM evidence_references',
    );
    assert.equal(bookmark?.stale, 1);
    assert.equal(evidence?.source_missing, 1);
    assert.equal(evidence?.document_version_id, null);
    const history = await knowledge.versionHistory(imported.documentId);
    assert.equal(history.length, 0);
  });

  it('searches and filters library records', async () => {
    const { knowledge } = await engine();
    const lease = await knowledge.importDocument({
      title: 'Rental agreement',
      extractedText: 'notice period',
      isSynthetic: true,
    });
    await knowledge.importDocument({
      title: 'Energy bill',
      extractedText: 'estimated read',
      isSynthetic: true,
    });
    const organisationId = await knowledge.linkOrganisation('Northwind Lettings', lease.documentId);
    await knowledge.ensureSession(lease.documentId, [
      {
        stableKey: 'lease',
        category: 'Housing',
        heading: 'Notice',
        explanation: 'Long',
        simplify1: 'Short',
        simplify2: 'Shorter',
        warnings: [],
        evidence: [],
      },
    ]);
    await knowledge.saveProgress(lease.documentId, {
      cardIndex: 0,
      detailsOpen: false,
      evidenceOpen: false,
      status: 'active',
      levels: {},
      bookmarks: { lease: true },
      reviewed: { lease: true },
    });
    const searched = await knowledge.searchLibrary({ query: 'energy' });
    assert.equal(searched.length, 1);
    assert.equal(searched[0]?.title, 'Energy bill');
    const bookmarked = await knowledge.searchLibrary({ bookmarked: true });
    assert.equal(bookmarked.length, 1);
    assert.equal(bookmarked[0]?.documentId, lease.documentId);
    const linked = await knowledge.searchLibrary({ organisationId });
    assert.equal(linked[0]?.organisationName, 'Northwind Lettings');
  });

  it('keeps resolution separate from review until the user resolves', async () => {
    const { knowledge } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Resolve me',
      extractedText: 'point',
      isSynthetic: true,
    });
    await knowledge.ensureSession(imported.documentId, [
      {
        stableKey: 'card-z',
        category: 'Housing',
        heading: 'Notice',
        explanation: 'Long',
        simplify1: 'Short',
        simplify2: 'Shorter',
        warnings: [],
        evidence: [],
      },
    ]);
    await knowledge.saveProgress(imported.documentId, {
      cardIndex: 0,
      detailsOpen: false,
      evidenceOpen: false,
      status: 'completed',
      levels: {},
      bookmarks: {},
      reviewed: { 'card-z': true },
    });
    const unresolved = await knowledge.searchLibrary({ resolutionStatus: 'unresolved' });
    assert.equal(unresolved.length, 1);
    const marked = await knowledge.markReviewedCardsResolved(imported.documentId);
    assert.equal(marked, 1);
    const resolved = await knowledge.searchLibrary({ resolutionStatus: 'resolved' });
    assert.equal(resolved.length, 1);
    await knowledge.markDocumentResolved(imported.documentId);
    const stillResolved = await knowledge.searchLibrary({ resolutionStatus: 'resolved' });
    assert.equal(stillResolved.length, 1);
  });

  it('exports personal records without secrets and deletes them without touching analytics', async () => {
    const { db, knowledge } = await engine();
    const analyticsDb = createPort();
    const analytics = new AnalyticsLog(analyticsDb);
    await analytics.prepare();
    const secret = 'not-a-database-key-sentinel';
    await knowledge.importDocument({
      title: 'Sample',
      extractedText: 'synthetic body',
      isSynthetic: true,
    });
    await knowledge.addReminder(
      (await knowledge.searchLibrary())[0]?.documentId ?? '',
      'Read again',
      Date.now(),
    );
    const decisionId = await knowledge.addDecision(
      (await knowledge.searchLibrary())[0]?.documentId ?? '',
      'Wait for the notice',
    );
    await knowledge.addOutcome(decisionId, 'Still waiting');
    await analytics.record('library_opened');
    const exported = await knowledge.exportPersonalData();
    const serialised = JSON.stringify(exported);
    assert.equal(serialised.includes(secret), false);
    assert.equal(exported.encryption.databaseEncrypted, false);
    assert.equal(exported.documents.length, 1);
    assert.equal(exported.reminders.length, 1);
    assert.equal(exported.outcomes.length, 1);
    await knowledge.deleteAllPersonalData();
    const remaining = await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM documents');
    assert.equal(remaining?.n, 0);
    assert.deepEqual(await analytics.names(), ['library_opened']);
  });
});

function fakeCipherOpen(options: { hideWithoutKey?: boolean } = {}) {
  const hideWithoutKey = options.hideWithoutKey ?? true;
  let token: string | null = null;
  return async () => {
    let keyApplied = false;
    const port: SqlPort = {
      async exec(sql: string) {
        if (sql.includes('PRAGMA key')) {
          keyApplied = true;
        }
      },
      async run(sql: string) {
        if (sql.includes('DELETE')) {
          token = null;
        }
        if (sql.includes('INSERT')) {
          token = 'clearit-canary';
        }
      },
      async all() {
        return [];
      },
      async get(sql: string) {
        if (sql.includes('cipher_version')) {
          return { cipher_version: '4.6.1' };
        }
        if (sql.includes('cipher_canary')) {
          if (hideWithoutKey && !keyApplied) {
            throw new Error('file is not a database');
          }
          return token ? { token } : null;
        }
        return null;
      },
      async transaction(work) {
        return work();
      },
      async close() {
        return undefined;
      },
    };
    return port;
  };
}
