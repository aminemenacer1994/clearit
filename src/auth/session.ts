import * as SecureStore from 'expo-secure-store';

export { readApiBaseUrl } from '@/auth/apiBaseUrl';

const TOKEN_KEY = 'clearit.auth.apiToken';

/** Session bearer tokens belong in SecureStore, never in EXPO_PUBLIC_* build constants. */
export async function readApiSessionToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function writeApiSessionToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearApiSessionToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
