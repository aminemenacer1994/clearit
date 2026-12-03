import * as SecureStore from 'expo-secure-store';

const LAST_CLEAR_KEY = 'clearit.dailyClear.lastCompletedAt';

export async function readLastDailyClearAt(): Promise<number | null> {
  const raw = await SecureStore.getItemAsync(LAST_CLEAR_KEY);
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function writeLastDailyClearAt(at: number): Promise<void> {
  await SecureStore.setItemAsync(LAST_CLEAR_KEY, String(at));
}