import { readApiBaseUrl } from '@/auth/apiBaseUrl';
import { readApiSessionToken } from '@/auth/session';
import { dispatchExplanationRequest } from '@/explanation/dispatch';
import type { ContentLocale } from '@/preferences/locale';

export type ExplanationRequest = {
  title: string;
  text: string;
  synthetic: boolean;
  locale: ContentLocale;
  detail?: 'simple' | 'detailed';
};

export type ExplanationClientResult =
  | { status: 'unconfigured'; message: string }
  | { status: 'unauthenticated'; message: string }
  | { status: 'network-error'; message: string }
  | { status: 'rejected'; message: string; httpStatus: number }
  | { status: 'ok'; body: unknown; httpStatus: number };

export async function requestExplanation(input: ExplanationRequest): Promise<ExplanationClientResult> {
  return dispatchExplanationRequest(readApiBaseUrl(), await readApiSessionToken(), input);
}