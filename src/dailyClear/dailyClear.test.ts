import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { buildDailyClear } from '@/dailyClear/buildDailyClear';
import { migrate } from '@/knowledge/migrate';
import { personalMigrations } from '@/knowledge/migrations';
import { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { decideStorageMode, type SqlPort, type SqlValue } from '@/knowledge/types';

const hasher = async (text: string) => createHash('sha256').update(text).digest('hex');

const unavailable = decideStorageMode({
  cipherVersion: null,
  plaintextDatabaseExists: false,
  verificationPassed: false,
});

function createPort(database = new DatabaseSync(':memory:')): SqlPort {
  database.exec('PRAGMA foreign_keys = ON');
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
      return work();
    },
    async close() {},
  };
}

async function engine() {
  const db = createPort();
  await migrate(db, personalMigrations);
  const knowledge = new PersonalKnowledge(db, hasher, unavailable);
  return { db, knowledge, records: knowledge.records() };
}

describe('daily clear', () => {
  it('lists unresolved cards and due reminders', async () => {
    const { knowledge, records } = await engine();
    const imported = await knowledge.importDocument({
      title: 'Letter',
      extractedText: 'A point to settle',
      isSynthetic: true,
    });
    await knowledge.ensureSession(imported.documentId, [
      {
        stableKey: 'point-1',
        category: 'Tax',
        heading: 'Estimate due',
        explanation: 'Long',
        simplify1: 'Short',
        simplify2: 'Shorter',
        warnings: [],
        evidence: [],
      },
    ]);
    const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
    await knowledge.addReminder(imported.documentId, 'Follow up', tomorrow);
    const plan = await buildDailyClear(knowledge, records);
    assert.ok(plan.sections.some((section) => section.title === 'Unresolved points'));
    assert.ok(plan.nextActions.length > 0);
  });
});