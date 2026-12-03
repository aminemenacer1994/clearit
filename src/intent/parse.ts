import type { UserIntentionId } from '@/intent/types';

const VALID: UserIntentionId[] = ['exit', 'worth', 'unstuck', 'next'];

export function parseUserIntentionId(raw: string | string[] | undefined): UserIntentionId | null {
  const value = typeof raw === 'string' ? raw : raw?.[0];
  if (!value) {
    return null;
  }
  const normalized = value === 'stuck' ? 'unstuck' : value;
  return VALID.includes(normalized as UserIntentionId) ? (normalized as UserIntentionId) : null;
}