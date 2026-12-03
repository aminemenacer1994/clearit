import type { ContentLocale } from '@/preferences/locale';

import type { ExplanationClientResult } from '@/explanation/client';

export type ExplanationDispatchInput = {
  title: string;
  text: string;
  synthetic: boolean;
  locale: ContentLocale;
  detail?: 'simple' | 'detailed';
};

export async function dispatchExplanationRequest(
  baseUrl: string | undefined,
  bearerToken: string | null,
  input: ExplanationDispatchInput,
): Promise<ExplanationClientResult> {
  if (!baseUrl) {
    return {
      status: 'unconfigured',
      message:
        'Set EXPO_PUBLIC_CLEARIT_API_URL for your API host. Sign in from Settings to store a bearer token on this device.',
    };
  }

  if (!bearerToken) {
    return {
      status: 'unauthenticated',
      message: 'Sign in from Settings before explanations can leave this device.',
    };
  }

  try {
    const response = await fetch(`${baseUrl}/api/v1/explanations`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        title: input.title,
        text: input.text,
        synthetic: input.synthetic,
        locale: input.locale,
        detail: input.detail ?? 'simple',
        consent: { transmitToProvider: true },
      }),
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      return {
        status: 'rejected',
        message:
          typeof body === 'object' && body && 'message' in body
            ? String((body as { message: string }).message)
            : 'The API refused this request.',
        httpStatus: response.status,
      };
    }
    return { status: 'ok', body, httpStatus: response.status };
  } catch {
    return {
      status: 'network-error',
      message: 'Could not reach the API. Local tools on this device still work offline.',
    };
  }
}