/** Bounds for on-device capture. Larger files are refused before OCR starts. */
export const CAPTURE_LIMITS = {
  maxFileBytes: 20 * 1024 * 1024,
  maxPages: 30,
  maxCharacters: 200_000,
  shortTextCharacters: 12,
} as const;
