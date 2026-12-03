import { detectChanges } from '@/matching/detectChanges';
import { suggestMatches } from '@/matching/matchRecords';
import { buildSnapshot } from '@/matching/normalise';
import { opportunities } from '@/matching/opportunities';
import type {
  ChangeReport,
  DocumentType,
  MatchKind,
  Opportunity,
  RecordSnapshot,
} from '@/matching/types';
import { KnowledgeError, type FactType, type SqlPort } from '@/knowledge/types';

export type RelationshipStatus = 'suggested' | 'confirmed' | 'rejected' | 'unlinked';

export type StoredRelationship = {
  id: string;
  leftDocumentId: string;
  rightDocumentId: string;
  leftTitle: string;
  rightTitle: string;
  status: RelationshipStatus;
  kind: MatchKind;
  reasons: string[];
};

export type StoredComparison = {
  scope: string;
  subjectId: string;
  kind: MatchKind | 'version-lineage';
  previous: RecordSnapshot;
  current: RecordSnapshot;
  report: ChangeReport;
  actions: Opportunity[];
  acknowledged: boolean;
};

export type PendingReview = {
  scope: 'relationship' | 'document';
  id: string;
  title: string;
  fingerprint: string;
};

type VersionRow = {
  document_id: string;
  title: string;
  version_id: string;
  version_number: number;
  content_hash: string;
  extracted_text: string;
  created_at: number;
};

type RelationshipRow = {
  id: string;
  left_document_id: string;
  right_document_id: string;
  left_title: string;
  right_title: string;
  status: string;
  kind: string;
  reasons_json: string;
};

export class RecordMatching {
  constructor(private readonly db: SqlPort) {}

  async rememberProfile(
    versionId: string,
    profile: { documentType: DocumentType; accountReference: string | null; billingPeriod: string | null },
  ): Promise<void> {
    const version = await this.db.get<{ id: string }>('SELECT id FROM document_versions WHERE id = ?', [versionId]);
    if (!version) {
      throw new KnowledgeError('Version not found', 'not-found');
    }
    await this.db.run(
      `INSERT INTO document_profiles (
         document_version_id, document_type, account_reference, billing_period, created_at
       ) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(document_version_id) DO UPDATE SET
         document_type = excluded.document_type,
         account_reference = excluded.account_reference,
         billing_period = excluded.billing_period`,
      [versionId, profile.documentType, profile.accountReference, profile.billingPeriod, Date.now()],
    );
  }

  async sync(): Promise<void> {
    const snapshots = await this.loadLatest();
    const suggestions = suggestMatches(snapshots);
    const existing = await this.relationshipRows();
    const byPair = new Map(existing.map((row) => [pairKey(row.left_document_id, row.right_document_id), row]));
    const seen = new Set<string>();

    for (const suggestion of suggestions) {
      const [left, right] = canonical(suggestion.documentId, suggestion.otherDocumentId);
      const key = pairKey(left, right);
      seen.add(key);
      const current = byPair.get(key);
      const reasons = JSON.stringify(suggestion.reasons);
      const now = Date.now();
      if (!current) {
        await this.db.run(
          `INSERT INTO record_relationships (
             id, left_document_id, right_document_id, status, kind, reasons_json, created_at, updated_at
           ) VALUES (?, ?, ?, 'suggested', ?, ?, ?, ?)`,
          [createId(), left, right, suggestion.kind, reasons, now, now],
        );
        continue;
      }
      if (current.status === 'rejected' || current.status === 'unlinked') {
        continue;
      }
      if (current.kind !== suggestion.kind || current.reasons_json !== reasons) {
        await this.db.run(
          `UPDATE record_relationships
           SET kind = ?, reasons_json = ?, updated_at = ?
           WHERE id = ?`,
          [suggestion.kind, reasons, now, current.id],
        );
      }
    }

    for (const row of existing) {
      if (row.status === 'suggested' && !seen.has(pairKey(row.left_document_id, row.right_document_id))) {
        await this.db.run('DELETE FROM record_relationships WHERE id = ?', [row.id]);
      }
    }
  }

  async relationships(): Promise<StoredRelationship[]> {
    return (await this.relationshipRows()).map(toRelationship);
  }

  async confirm(id: string): Promise<boolean> {
    const row = await this.requireRow(id);
    if (row.status === 'confirmed') {
      return true;
    }
    if (row.status !== 'suggested') {
      return false;
    }
    await this.setStatus(id, 'confirmed');
    return true;
  }

  async reject(id: string): Promise<boolean> {
    const row = await this.requireRow(id);
    if (row.status === 'rejected') {
      return true;
    }
    if (row.status !== 'suggested') {
      return false;
    }
    await this.setStatus(id, 'rejected');
    return true;
  }

  async unlink(id: string): Promise<boolean> {
    const row = await this.requireRow(id);
    if (row.status === 'unlinked') {
      return true;
    }
    if (row.status !== 'confirmed') {
      return false;
    }
    await this.setStatus(id, 'unlinked');
    return true;
  }

  async comparison(scope: 'relationship' | 'document', id: string): Promise<StoredComparison | null> {
    if (scope === 'relationship') {
      const row = await this.db.get<{ id: string; status: string; kind: string; left_document_id: string; right_document_id: string }>(
        `SELECT id, status, kind, left_document_id, right_document_id FROM record_relationships WHERE id = ?`,
        [id],
      );
      if (!row || row.status !== 'confirmed') {
        return null;
      }
      const left = await this.latestVersion(row.left_document_id);
      const right = await this.latestVersion(row.right_document_id);
      if (!left || !right) {
        return null;
      }
      const previousRow = earlierVersion(left, right) ? left : right;
      const currentRow = previousRow === left ? right : left;
      const kind = row.kind === 'exact-duplicate' ? 'exact-duplicate' : 'possible-related';
      return this.reportPair(`relationship:${id}`, id, kind, previousRow, currentRow);
    }

    const versions = await this.db.all<VersionRow>(
      `SELECT d.id AS document_id, d.title, v.id AS version_id, v.version_number,
              v.content_hash, v.extracted_text, v.created_at
       FROM document_versions v
       JOIN documents d ON d.id = v.document_id
       WHERE v.document_id = ?
       ORDER BY v.version_number DESC
       LIMIT 2`,
      [id],
    );
    const currentRow = versions[0];
    const previousRow = versions[1];
    if (!currentRow || !previousRow) {
      return null;
    }
    return this.reportPair(`document:${id}`, id, 'version-lineage', previousRow, currentRow);
  }

  async acknowledge(
    scope: string,
    fingerprint: string,
    previousVersionId: string,
    currentVersionId: string,
  ): Promise<void> {
    await this.db.run(
      `INSERT INTO change_acknowledgements (
         id, scope, previous_version_id, current_version_id, fingerprint, acknowledged_at
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(scope, fingerprint) DO UPDATE SET
         acknowledged_at = excluded.acknowledged_at,
         previous_version_id = excluded.previous_version_id,
         current_version_id = excluded.current_version_id`,
      [createId(), scope, previousVersionId, currentVersionId, fingerprint, Date.now()],
    );
  }

  async pendingReviews(): Promise<PendingReview[]> {
    const pending: PendingReview[] = [];
    for (const relationship of await this.relationships()) {
      if (relationship.status !== 'confirmed') {
        continue;
      }
      const comparison = await this.comparison('relationship', relationship.id);
      if (!comparison || comparison.acknowledged || !hasMaterial(comparison.report)) {
        continue;
      }
      pending.push({
        scope: 'relationship',
        id: relationship.id,
        title: `${comparison.previous.title} · ${comparison.current.title}`,
        fingerprint: comparison.report.fingerprint,
      });
    }

    const documents = await this.db.all<{ id: string }>(
      `SELECT d.id FROM documents d
       WHERE (SELECT COUNT(*) FROM document_versions v WHERE v.document_id = d.id) >= 2`,
    );
    for (const document of documents) {
      const comparison = await this.comparison('document', document.id);
      if (!comparison || comparison.acknowledged || !hasMaterial(comparison.report)) {
        continue;
      }
      pending.push({
        scope: 'document',
        id: document.id,
        title: comparison.current.title,
        fingerprint: comparison.report.fingerprint,
      });
    }
    return pending;
  }

  private async reportPair(
    scope: string,
    subjectId: string,
    kind: StoredComparison['kind'],
    previousRow: VersionRow,
    currentRow: VersionRow,
  ): Promise<StoredComparison> {
    const previous = await this.toSnapshot(previousRow);
    const current = await this.toSnapshot(currentRow);
    const report = detectChanges(previous, current);
    const acknowledged = await this.isAcknowledged(scope, report.fingerprint);
    return {
      scope,
      subjectId,
      kind,
      previous,
      current,
      report,
      actions: opportunities({ kind, previous, current, report }),
      acknowledged,
    };
  }

  private async isAcknowledged(scope: string, fingerprint: string): Promise<boolean> {
    const row = await this.db.get<{ id: string }>(
      'SELECT id FROM change_acknowledgements WHERE scope = ? AND fingerprint = ?',
      [scope, fingerprint],
    );
    return row !== null;
  }

  private async loadLatest(): Promise<RecordSnapshot[]> {
    const rows = await this.db.all<VersionRow>(
      `SELECT d.id AS document_id, d.title, v.id AS version_id, v.version_number,
              v.content_hash, v.extracted_text, v.created_at
       FROM documents d
       JOIN document_versions v ON v.document_id = d.id
       WHERE v.version_number = (
         SELECT MAX(v2.version_number) FROM document_versions v2 WHERE v2.document_id = d.id
       )`,
    );
    const snapshots: RecordSnapshot[] = [];
    for (const row of rows) {
      snapshots.push(await this.toSnapshot(row));
    }
    return snapshots;
  }

  private async latestVersion(documentId: string): Promise<VersionRow | null> {
    return this.db.get<VersionRow>(
      `SELECT d.id AS document_id, d.title, v.id AS version_id, v.version_number,
              v.content_hash, v.extracted_text, v.created_at
       FROM documents d
       JOIN document_versions v ON v.document_id = d.id
       WHERE d.id = ?
       ORDER BY v.version_number DESC
       LIMIT 1`,
      [documentId],
    );
  }

  private async toSnapshot(row: VersionRow): Promise<RecordSnapshot> {
    const facts = await this.db.all<{ fact_type: string; value_text: string; user_corrected: number }>(
      'SELECT fact_type, value_text, user_corrected FROM facts WHERE document_version_id = ?',
      [row.version_id],
    );
    const profile = await this.db.get<{
      document_type: string;
      account_reference: string | null;
      billing_period: string | null;
    }>(
      'SELECT document_type, account_reference, billing_period FROM document_profiles WHERE document_version_id = ?',
      [row.version_id],
    );
    const organisation = await this.db.get<{ name: string }>(
      `SELECT o.name FROM organisations o
       JOIN record_links l ON l.organisation_id = o.id
       WHERE l.record_type = 'document' AND l.record_id = ?
       ORDER BY l.created_at ASC
       LIMIT 1`,
      [row.document_id],
    );
    const typedFacts = facts.flatMap((fact) => {
      const factType = asFactType(fact.fact_type);
      if (!factType) {
        return [];
      }
      return [{ factType, valueText: fact.value_text, userCorrected: fact.user_corrected === 1 }];
    });
    return buildSnapshot({
      documentId: row.document_id,
      versionId: row.version_id,
      versionNumber: row.version_number,
      title: row.title,
      contentHash: row.content_hash,
      text: row.extracted_text,
      organisationName: organisation?.name ?? null,
      documentType: profile ? (asDocumentType(profile.document_type) ?? 'unknown') : undefined,
      accountReference: profile ? profile.account_reference : undefined,
      billingPeriod: profile ? profile.billing_period : undefined,
      facts: typedFacts.length > 0 ? typedFacts : undefined,
    });
  }

  private async relationshipRows(): Promise<RelationshipRow[]> {
    return this.db.all<RelationshipRow>(
      `SELECT r.id, r.left_document_id, r.right_document_id, r.status, r.kind, r.reasons_json,
              dl.title AS left_title, dr.title AS right_title
       FROM record_relationships r
       JOIN documents dl ON dl.id = r.left_document_id
       JOIN documents dr ON dr.id = r.right_document_id
       ORDER BY r.updated_at DESC`,
    );
  }

  private async requireRow(id: string): Promise<RelationshipRow> {
    const row = await this.db.get<RelationshipRow>(
      `SELECT r.id, r.left_document_id, r.right_document_id, r.status, r.kind, r.reasons_json,
              dl.title AS left_title, dr.title AS right_title
       FROM record_relationships r
       JOIN documents dl ON dl.id = r.left_document_id
       JOIN documents dr ON dr.id = r.right_document_id
       WHERE r.id = ?`,
      [id],
    );
    if (!row) {
      throw new KnowledgeError('Relationship not found', 'not-found');
    }
    return row;
  }

  private async setStatus(id: string, status: RelationshipStatus): Promise<void> {
    await this.db.run('UPDATE record_relationships SET status = ?, updated_at = ? WHERE id = ?', [
      status,
      Date.now(),
      id,
    ]);
  }
}

function toRelationship(row: RelationshipRow): StoredRelationship {
  return {
    id: row.id,
    leftDocumentId: row.left_document_id,
    rightDocumentId: row.right_document_id,
    leftTitle: row.left_title,
    rightTitle: row.right_title,
    status: asStatus(row.status),
    kind: row.kind === 'exact-duplicate' ? 'exact-duplicate' : 'possible-related',
    reasons: readReasons(row.reasons_json),
  };
}

function hasMaterial(report: ChangeReport): boolean {
  return report.changes.some((change) => change.material);
}

function earlierVersion(left: VersionRow, right: VersionRow): boolean {
  if (left.created_at !== right.created_at) {
    return left.created_at < right.created_at;
  }
  return left.document_id < right.document_id;
}

function canonical(left: string, right: string): [string, string] {
  return left < right ? [left, right] : [right, left];
}

function pairKey(left: string, right: string): string {
  return `${left}|${right}`;
}

function readReasons(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== 'string')) {
      return [];
    }
    return parsed;
  } catch {
    return [];
  }
}

function asStatus(value: string): RelationshipStatus {
  if (value === 'confirmed' || value === 'rejected' || value === 'unlinked' || value === 'suggested') {
    return value;
  }
  return 'suggested';
}

function asDocumentType(value: string | null | undefined): DocumentType | null {
  if (value === 'invoice' || value === 'renewal' || value === 'notice' || value === 'statement' || value === 'unknown') {
    return value;
  }
  return null;
}

function asFactType(value: string): FactType | null {
  if (value === 'price' || value === 'date' || value === 'obligation' || value === 'condition') {
    return value;
  }
  return null;
}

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
