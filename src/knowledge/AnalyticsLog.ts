import type { SqlPort } from '@/knowledge/types';

const ALLOWED = new Set(['library_opened', 'search_performed', 'export_completed', 'deletion_completed']);

export type AnalyticsEventName = 'library_opened' | 'search_performed' | 'export_completed' | 'deletion_completed';

/** Counts only. This database must never receive document text, facts, or keys. */
export class AnalyticsLog {
  constructor(private readonly db: SqlPort) {}

  async prepare(): Promise<void> {
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS analytics_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);
  }

  async record(name: AnalyticsEventName): Promise<void> {
    if (!ALLOWED.has(name)) {
      return;
    }
    await this.db.run('INSERT INTO analytics_events (name, created_at) VALUES (?, ?)', [name, Date.now()]);
  }

  async names(): Promise<string[]> {
    const rows = await this.db.all<{ name: string }>('SELECT name FROM analytics_events ORDER BY id ASC');
    return rows.map((row) => row.name);
  }
}
