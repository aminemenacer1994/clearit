export type SqlValue = string | number | null;

export interface SqlPort {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T extends Record<string, SqlValue>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  get<T extends Record<string, SqlValue>>(sql: string, params?: SqlValue[]): Promise<T | null>;
  transaction<T>(work: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export type FactType = 'price' | 'date' | 'obligation' | 'condition';

export type ReviewStatus = 'unreviewed' | 'reviewed';

export type ResolutionStatus = 'unresolved' | 'resolved';

export type SessionStatus = 'active' | 'interrupted' | 'completed';

export type EncryptionReport =
  | {
      state: 'unavailable';
      reason: 'sqlcipher-not-in-binary';
      databaseEncrypted: false;
      syntheticOnly: true;
    }
  | {
      state: 'unverified';
      reason: 'cipher-check-failed';
      databaseEncrypted: false;
      syntheticOnly: true;
    }
  | {
      state: 'blocked';
      reason: 'plaintext-database-exists';
      databaseEncrypted: false;
      syntheticOnly: true;
    }
  | {
      state: 'verified';
      cipherVersion: string;
      databaseEncrypted: true;
      syntheticOnly: false;
    };

export function decideStorageMode(input: {
  cipherVersion: string | null;
  plaintextDatabaseExists: boolean;
  verificationPassed: boolean;
}): EncryptionReport {
  if (!input.cipherVersion) {
    return {
      state: 'unavailable',
      reason: 'sqlcipher-not-in-binary',
      databaseEncrypted: false,
      syntheticOnly: true,
    };
  }
  if (input.plaintextDatabaseExists) {
    return {
      state: 'blocked',
      reason: 'plaintext-database-exists',
      databaseEncrypted: false,
      syntheticOnly: true,
    };
  }
  if (!input.verificationPassed) {
    return {
      state: 'unverified',
      reason: 'cipher-check-failed',
      databaseEncrypted: false,
      syntheticOnly: true,
    };
  }
  return {
    state: 'verified',
    cipherVersion: input.cipherVersion,
    databaseEncrypted: true,
    syntheticOnly: false,
  };
}

export class KnowledgeError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'synthetic-only'
      | 'not-found'
      | 'migration'
      | 'corrupt'
      | 'duplicate'
      | 'invalid'
      | 'interrupted',
  ) {
    super(message);
    this.name = 'KnowledgeError';
  }
}
