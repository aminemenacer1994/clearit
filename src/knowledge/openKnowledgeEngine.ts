import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

import { AnalyticsLog } from '@/knowledge/AnalyticsLog';
import { readCipherVersion, verifySqlCipher } from '@/knowledge/encryption';
import { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { decideStorageMode, type EncryptionReport, type SqlPort } from '@/knowledge/types';

const KEY_ACCOUNT = 'clearit.personal.db.key';
const PLAINTEXT_DB = 'clearit-personal.db';
const ENCRYPTED_DB = 'clearit-personal-enc.db';
const CHECK_DB = 'clearit-cipher-check.db';
const ANALYTICS_DB = 'clearit-analytics.db';

export type OpenedKnowledge = {
  knowledge: PersonalKnowledge;
  analytics: AnalyticsLog;
  encryption: EncryptionReport;
  close: () => Promise<void>;
};

export function createExpoSqlPort(database: SQLite.SQLiteDatabase): SqlPort {
  return {
    exec: (sql) => database.execAsync(sql),
    run: async (sql, params = []) => {
      await database.runAsync(sql, ...params);
    },
    all: (sql, params = []) => database.getAllAsync(sql, ...params),
    get: async (sql, params = []) => (await database.getFirstAsync(sql, ...params)) ?? null,
    transaction: async (work) => {
      let result!: Awaited<ReturnType<typeof work>>;
      await database.withTransactionAsync(async () => {
        result = await work();
      });
      return result;
    },
    close: () => database.closeAsync(),
  };
}

async function sha256(text: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
}

async function getOrCreateDatabaseKey(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY_ACCOUNT);
  if (existing && /^[0-9a-f]{64}$/.test(existing)) {
    return existing;
  }
  const bytes = await Crypto.getRandomBytesAsync(32);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_ACCOUNT, hex);
  return hex;
}

async function plaintextHasRecords(port: SqlPort): Promise<boolean> {
  const table = await port.get<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'documents'`,
  );
  if (!table) {
    return false;
  }
  const count = await port.get<{ n: number }>('SELECT COUNT(*) AS n FROM documents');
  return (count?.n ?? 0) > 0;
}

/**
 * SQLCipher ignores PRAGMA key when the binary has no cipher, and it does not throw.
 * A key in SecureStore therefore does not mean the database file is encrypted.
 */
export async function openKnowledgeEngine(): Promise<OpenedKnowledge> {
  const key = await getOrCreateDatabaseKey();
  const probe = createExpoSqlPort(await SQLite.openDatabaseAsync(CHECK_DB));
  const version = await readCipherVersion(probe);
  await probe.close();

  const plain = createExpoSqlPort(await SQLite.openDatabaseAsync(PLAINTEXT_DB));
  const plaintextDatabaseExists = await plaintextHasRecords(plain);

  let verificationPassed = false;
  if (version && !plaintextDatabaseExists) {
    verificationPassed = await verifySqlCipher((name) => openNamed(name), key);
  }

  const encryption = decideStorageMode({
    cipherVersion: version,
    plaintextDatabaseExists,
    verificationPassed,
  });

  let personal = plain;
  if (encryption.databaseEncrypted) {
    await plain.close();
    personal = createExpoSqlPort(await SQLite.openDatabaseAsync(ENCRYPTED_DB));
    await personal.exec(`PRAGMA key = '${key}'`);
  }

  const knowledge = new PersonalKnowledge(personal, sha256, encryption);
  await knowledge.prepare();
  if (encryption.databaseEncrypted) {
    await personal.run(
      `INSERT INTO storage_meta (key, value) VALUES ('encryption_applied', '1')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    );
  }

  const analyticsPort = createExpoSqlPort(await SQLite.openDatabaseAsync(ANALYTICS_DB));
  const analytics = new AnalyticsLog(analyticsPort);
  await analytics.prepare();

  return {
    knowledge,
    analytics,
    encryption,
    close: async () => {
      await personal.close();
      await analyticsPort.close();
    },
  };
}

async function openNamed(name: string): Promise<SqlPort> {
  return createExpoSqlPort(await SQLite.openDatabaseAsync(name));
}

export type { EncryptionReport };
