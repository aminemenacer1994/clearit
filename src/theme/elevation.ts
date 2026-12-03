import { palette } from '@/theme/colors';

/** Restrained elevation for cards and elevated surfaces. */
export const elevation = {
  card: {
    shadowColor: palette.text,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
} as const;

export const iconMetrics = {
  size: 22,
  strokeWidth: 2,
} as const;