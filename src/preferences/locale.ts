import * as SecureStore from 'expo-secure-store';

export const SUPPORTED_LOCALES = ['en', 'ar', 'fr', 'es', 'de'] as const;
export type ContentLocale = (typeof SUPPORTED_LOCALES)[number];

const KEY = 'clearit.preferences.locale';

export async function readContentLocale(): Promise<ContentLocale> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (raw && (SUPPORTED_LOCALES as readonly string[]).includes(raw)) {
    return raw as ContentLocale;
  }
  return 'en';
}

export async function writeContentLocale(locale: ContentLocale): Promise<void> {
  await SecureStore.setItemAsync(KEY, locale);
}