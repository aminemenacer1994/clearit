import * as SecureStore from 'expo-secure-store';

import type { ContextualToolId, SavedContextualResult } from '@/contextual/types';

const STORE_KEY = 'clearit.contextual.saves';

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function readAll(): Promise<SavedContextualResult[]> {
  const raw = await SecureStore.getItemAsync(STORE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as SavedContextualResult[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAll(items: SavedContextualResult[]): Promise<void> {
  await SecureStore.setItemAsync(STORE_KEY, JSON.stringify(items));
}

export async function saveContextualResult(input: {
  tool: ContextualToolId;
  documentId: string;
  title: string;
  body: string;
}): Promise<SavedContextualResult> {
  const item: SavedContextualResult = {
    id: createId(),
    tool: input.tool,
    documentId: input.documentId,
    title: input.title,
    body: input.body,
    savedAt: Date.now(),
  };
  const items = await readAll();
  await writeAll([item, ...items].slice(0, 40));
  return item;
}

export async function listSavedResults(filter?: {
  tool?: ContextualToolId;
  documentId?: string;
}): Promise<SavedContextualResult[]> {
  const items = await readAll();
  return items.filter((item) => {
    if (filter?.tool && item.tool !== filter.tool) {
      return false;
    }
    if (filter?.documentId && item.documentId !== filter.documentId) {
      return false;
    }
    return true;
  });
}