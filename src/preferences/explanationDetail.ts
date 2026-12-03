import * as SecureStore from 'expo-secure-store';

export type ExplanationDetail = 'simple' | 'detailed';

const KEY = 'clearit.preferences.explanationDetail';

export async function readExplanationDetail(): Promise<ExplanationDetail> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw === 'detailed' ? 'detailed' : 'simple';
}

export async function writeExplanationDetail(detail: ExplanationDetail): Promise<void> {
  await SecureStore.setItemAsync(KEY, detail);
}