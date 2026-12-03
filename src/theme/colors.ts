/**
 * ClearIt colour tokens — forest green, sage, and warm neutrals.
 * Functional colours are used sparingly for semantic states only.
 */

export const palette = {
  deepForest: '#183D30',
  primary: '#245C48',
  emerald: '#347D62',
  eucalyptus: '#568C72',
  softMint: '#9AC9AD',
  paleSage: '#C5DDCC',
  lightSage: '#E4EDE1',
  frostedGreen: '#EDF4EE',
  mist: '#F5F8F4',

  background: '#FAFCF9',
  surface: '#FFFFFF',
  text: '#20392C',
  muted: '#52685B',
  border: '#DCE4DA',
  neutralSurface: '#F0F2ED',

  warningSurface: '#F7ECD4',
  warning: '#765310',
  errorSurface: '#F4E2DE',
  error: '#91432E',
  infoSurface: '#F0F2ED',
  info: '#52685B',

  darkBackground: '#101B16',
  darkSurface: '#182820',
  darkElevatedSurface: '#203329',
  darkAccentSurface: '#254235',
  darkText: '#F1F6EF',
  darkMuted: '#B5C7BB',
  darkAccent: '#9AC9AD',
  darkBorder: '#35463B',

  darkWarningSurface: '#2A2418',
  darkWarning: '#E5C78A',
  darkErrorSurface: '#2E201C',
  darkError: '#E5B5A8',
  darkInfoSurface: '#203329',
  darkInfo: '#B5C7BB',
} as const;

export type ThemeColors = {
  background: string;
  surface: string;
  primary: string;
  onPrimary: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  sage: string;
  neutralSurface: string;
  frostedGreen: string;
  mist: string;
  warning: string;
  warningSurface: string;
  error: string;
  errorSurface: string;
  info: string;
  infoSurface: string;
  overlay: string;
};

export const lightColors: ThemeColors = {
  background: palette.background,
  surface: palette.surface,
  primary: palette.primary,
  onPrimary: palette.surface,
  text: palette.text,
  muted: palette.muted,
  border: palette.border,
  accent: palette.primary,
  sage: palette.lightSage,
  neutralSurface: palette.neutralSurface,
  frostedGreen: palette.frostedGreen,
  mist: palette.mist,
  warning: palette.warning,
  warningSurface: palette.warningSurface,
  error: palette.error,
  errorSurface: palette.errorSurface,
  info: palette.info,
  infoSurface: palette.infoSurface,
  overlay: 'rgba(16, 27, 22, 0.45)',
};

export const darkColors: ThemeColors = {
  background: palette.darkBackground,
  surface: palette.darkSurface,
  primary: palette.darkAccent,
  onPrimary: palette.darkBackground,
  text: palette.darkText,
  muted: palette.darkMuted,
  border: palette.darkBorder,
  accent: palette.darkAccent,
  sage: palette.darkAccentSurface,
  neutralSurface: palette.darkElevatedSurface,
  frostedGreen: palette.darkElevatedSurface,
  mist: palette.darkBackground,
  warning: palette.darkWarning,
  warningSurface: palette.darkWarningSurface,
  error: palette.darkError,
  errorSurface: palette.darkErrorSurface,
  info: palette.darkInfo,
  infoSurface: palette.darkInfoSurface,
  overlay: 'rgba(0, 0, 0, 0.55)',
};