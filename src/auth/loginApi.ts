import { clearApiSessionToken, readApiBaseUrl, writeApiSessionToken } from '@/auth/session';

export type LoginResult =
  | { status: 'unconfigured'; message: string }
  | { status: 'invalid'; message: string }
  | { status: 'ok' };

export async function signInWithEmail(email: string, password: string): Promise<LoginResult> {
  const baseUrl = readApiBaseUrl();
  if (!baseUrl) {
    return {
      status: 'unconfigured',
      message: 'EXPO_PUBLIC_CLEARIT_API_URL is not set in this build.',
    };
  }
  try {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const body = (await response.json()) as { token?: string; message?: string };
    if (!response.ok || !body.token) {
      return {
        status: 'invalid',
        message: body.message ?? 'Email or password was not accepted.',
      };
    }
    await writeApiSessionToken(body.token);
    return { status: 'ok' };
  } catch {
    return { status: 'invalid', message: 'Could not reach the API.' };
  }
}

export async function signOut(): Promise<void> {
  await clearApiSessionToken();
}