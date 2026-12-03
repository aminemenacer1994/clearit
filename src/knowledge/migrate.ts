import { personalMigrations, type Migration } from '@/knowledge/migrations';
import { KnowledgeError, type SqlPort } from '@/knowledge/types';

export async function migrate(db: SqlPort, migrations: Migration[] = personalMigrations): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );
  `);

  const applied = await db.all<{ version: number }>('SELECT version FROM schema_migrations');
  const seen = new Set(applied.map((row) => row.version));

  for (const migration of migrations) {
    if (seen.has(migration.version)) {
      continue;
    }
    try {
      await db.transaction(async () => {
        await migration.up(db);
        await db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
          migration.version,
          migration.name,
          Date.now(),
        ]);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Migration failed';
      throw new KnowledgeError(message, 'migration');
    }
  }
}
