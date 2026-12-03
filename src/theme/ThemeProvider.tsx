import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { readContentLocale, writeContentLocale, type ContentLocale } from '@/preferences/locale';
import { darkColors, lightColors, type ThemeColors } from '@/theme/colors';

export type ColorSchemeName = 'light' | 'dark';
export type LayoutDirection = 'ltr' | 'rtl';

export type AppTheme = {
  scheme: ColorSchemeName;
  colors: ThemeColors;
  locale: ContentLocale;
  direction: LayoutDirection;
  setLocale: (locale: ContentLocale) => Promise<void>;
};

const ThemeContext = createContext<AppTheme | null>(null);

type AppThemeProviderProps = {
  children: ReactNode;
};

export function AppThemeProvider({ children }: AppThemeProviderProps) {
  const systemScheme = useColorScheme();
  const scheme: ColorSchemeName = systemScheme === 'dark' ? 'dark' : 'light';
  const [locale, setLocaleState] = useState<ContentLocale>('en');

  useEffect(() => {
    let cancelled = false;
    readContentLocale().then((saved) => {
      if (!cancelled) {
        setLocaleState(saved);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback(async (next: ContentLocale) => {
    await writeContentLocale(next);
    setLocaleState(next);
  }, []);

  const theme = useMemo<AppTheme>(
    () => ({
      scheme,
      colors: scheme === 'dark' ? darkColors : lightColors,
      locale,
      direction: locale === 'ar' ? 'rtl' : 'ltr',
      setLocale,
    }),
    [locale, scheme, setLocale],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): AppTheme {
  const theme = useContext(ThemeContext);
  if (!theme) {
    throw new Error('useTheme must be used within AppThemeProvider');
  }
  return theme;
}
