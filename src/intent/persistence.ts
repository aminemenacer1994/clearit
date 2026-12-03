import * as SecureStore from 'expo-secure-store';

import { parseUserIntentionId } from '@/intent/parse';
import type { UserIntentionId } from '@/intent/types';

const SESSION_KEY = 'clearit.intent.session';
const documentKey = (documentId: string) => `clearit.intent.document.${documentId}`;

export async function readSessionIntention(): Promise<UserIntentionId | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  return parseUserIntentionId(raw ?? undefined);
}

export async function writeSessionIntention(intention: UserIntentionId | null): Promise<void> {
  if (!intention) {
    await SecureStore.deleteItemAsync(SESSION_KEY);
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, intention);
}

export async function readDocumentIntention(documentId: string): Promise<UserIntentionId | null> {
  const raw = await SecureStore.getItemAsync(documentKey(documentId));
  return parseUserIntentionId(raw ?? undefined);
}

export async function writeDocumentIntention(documentId: string, intention: UserIntentionId | null): Promise<void> {
  if (!intention) {
    await SecureStore.deleteItemAsync(documentKey(documentId));
    return;
  }
  await SecureStore.setItemAsync(documentKey(documentId), intention);
}