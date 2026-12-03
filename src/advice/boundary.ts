/** Reading-aid wording. ClearIt does not judge legality or tell someone what to sign. */
export const ADVICE_BOUNDARY =
  'ClearIt restates the wording and lists questions to check. It does not judge legality, safety, or enforceability, and it does not create rights.';

const CLAIMS = [
  /\bis legally safe\b/i,
  /\bare legally safe\b/i,
  /\bis enforceable\b/i,
  /\bare enforceable\b/i,
  /\byou are entitled\b/i,
  /\byou have (?:a |the )?right\b/i,
  /\bwe recommend\b/i,
  /\bclearit recommends\b/i,
  /\bbest option\b/i,
  /\bwinning option\b/i,
  /\boption score\b/i,
  /\bscored?\s*[:=]\s*\d/i,
  /\byou should (?:sign|choose|accept|reject)\b/i,
];

/** True when ClearIt's own sentences adopt a professional conclusion. Source quotes are out of scope. */
export function hasProfessionalClaim(text: string): boolean {
  return CLAIMS.some((pattern) => pattern.test(text));
}

export function withBoundary(text: string, boundary: string = ADVICE_BOUNDARY): string {
  if (text.includes(boundary)) {
    return text;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return boundary;
  }
  return `${trimmed}\n\n${boundary}`;
}
