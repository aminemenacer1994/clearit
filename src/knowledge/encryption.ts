import type { SqlPort } from '@/knowledge/types';

export async function readCipherVersion(port: SqlPort): Promise<string | null> {
  const row = await port.get<{ cipher_version: string | null }>('PRAGMA cipher_version');
  const version = row?.cipher_version;
  return typeof version === 'string' && version.length > 0 ? version : null;
}

/**
 * Confirms SQLCipher actually hides rows until PRAGMA key is set.
 * SecureStore holding a key is not evidence that the database file is encrypted.
 * PRAGMA key is ignored, and does not throw, when the binary has no SQLCipher.
 */
export async function verifySqlCipher(
  open: (name: string) => Promise<SqlPort>,
  key: string,
  databaseName = 'clearit-cipher-check.db',
): Promise<boolean> {
  if (!/^[0-9a-f]+$/i.test(key)) {
    return false;
  }
  const created = await open(databaseName);
  try {
    const version = await readCipherVersion(created);
    if (!version) {
      return false;
    }
    await created.exec(`PRAGMA key = '${key}'`);
    await created.exec('CREATE TABLE IF NOT EXISTS cipher_canary (id INTEGER PRIMARY KEY, token TEXT NOT NULL)');
    await created.run('DELETE FROM cipher_canary');
    await created.run(`INSERT INTO cipher_canary (id, token) VALUES (1, 'clearit-canary')`);
  } finally {
    await created.close();
  }

  const locked = await open(databaseName);
  try {
    await locked.exec(`PRAGMA key = '${key}'`);
    const row = await locked.get<{ token: string }>(`SELECT token FROM cipher_canary WHERE id = 1`);
    if (row?.token !== 'clearit-canary') {
      return false;
    }
  } catch {
    return false;
  } finally {
    await locked.close();
  }

  const unlocked = await open(databaseName);
  try {
    const row = await unlocked.get<{ token: string }>(`SELECT token FROM cipher_canary WHERE id = 1`);
    return row?.token !== 'clearit-canary';
  } catch {
    return true;
  } finally {
    await unlocked.close();
  }
}
