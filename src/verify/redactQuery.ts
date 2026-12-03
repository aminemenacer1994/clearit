const PRIVATE_REFERENCE =
  /\b(account|sort code|national insurance|passport|invoice number|policy number|customer number)\b/i;

export type RedactedQuery = { ok: true; claim: string } | { ok: false; reason: string };

export function redactQuery(raw: string): RedactedQuery {
  if (/[\r\n]/.test(raw)) {
    return { ok: false, reason: 'Send one public claim. Document text stays on this device.' };
  }
  const claim = raw.replace(/\s+/g, ' ').trim();
  if (claim.length < 8) {
    return { ok: false, reason: 'Enter a short public claim of at least a few words.' };
  }
  if (claim.length > 160) {
    return { ok: false, reason: 'Use a shorter claim. A pasted document is not a query.' };
  }
  if (claim.includes('@')) {
    return { ok: false, reason: 'Remove email addresses before sending a query.' };
  }
  if (/\d{6,}/.test(claim)) {
    return { ok: false, reason: 'Remove long numbers. They can identify a private record.' };
  }
  if (PRIVATE_REFERENCE.test(claim)) {
    return { ok: false, reason: 'Remove private references before sending a query.' };
  }
  const tokens = claim
    .toLowerCase()
    .split(/[^a-z0-9%£$€]+/)
    .filter((token) => token.length >= 3);
  if (tokens.length < 2) {
    return { ok: false, reason: 'Add a few public words that describe the claim.' };
  }
  return { ok: true, claim };
}
