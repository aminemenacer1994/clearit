import * as SecureStore from 'expo-secure-store';

import type { AdviceKind, SavedAdvice } from '@/advice/types';

const STORE_KEY = 'clearit.advice.analyses';

async function readAll(): Promise<SavedAdvice[]> {
  const raw = await SecureStore.getItemAsync(STORE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as SavedAdvice[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(items: SavedAdvice[]): Promise<void> {
  await SecureStore.setItemAsync(STORE_KEY, JSON.stringify(items));
}

export async function listStoredAdvice(): Promise<SavedAdvice[]> {
  return readAll();
}

export async function deleteStoredAdvice(): Promise<void> {
  await SecureStore.deleteItemAsync(STORE_KEY);
}

export async function loadAdvice(documentId: string, kind: AdviceKind): Promise<SavedAdvice | null> {
  const items = await readAll();
  return items.find((item) => item.documentId === documentId && item.kind === kind) ?? null;
}

/** Replaces any previous analysis for the same document and tool. */
export async function writeAdvice(record: SavedAdvice): Promise<void> {
  const items = await readAll();
  const next = [
    record,
    ...items.filter((item) => !(item.documentId === record.documentId && item.kind === record.kind)),
  ];
  await writeAll(next.slice(0, 80));
}
