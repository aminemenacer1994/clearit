import type { TextStyle } from 'react-native';

/**
 * Native system fonts only. Omit fontFamily so iOS uses San Francisco
 * and Android uses Roboto.
 * Body is 16–18. Card headings are 26–30.
 * Text may scale up to twice the system size.
 */
export const textScaling = {
  maxFontSizeMultiplier: 2,
} as const;

export const typography = {
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
  },
  bodyLarge: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '400',
  },
  caption: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  label: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
  },
  screenTitle: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '600',
  },
  numeral: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  cardTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
