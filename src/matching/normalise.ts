import type { FactType } from '@/knowledge/types';
import type { DocumentType, FactRole, Money, RawRecord, RecordSnapshot, SnapshotFact } from '@/matching/types';

const MONTHS: Record<string, string> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

export function normaliseName(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const cleaned = value.trim().toLowerCase().replace(/\s+/g, ' ');
  return cleaned === '' ? null : cleaned;
}

export function normaliseAccount(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const cleaned = value.toUpperCase().replace(/[\s]/g, '');
  return cleaned === '' ? null : cleaned;
}

export function normalisePeriod(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  const iso = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2]}`;
  }
  const named = trimmed.match(/^([A-Za-z]+)\s+(\d{4})$/);
  const monthName = named?.[1];
  const year = named?.[2];
  if (!monthName || !year) {
    return null;
  }
  const month = MONTHS[monthName.toLowerCase()];
  return month ? `${year}-${month}` : null;
}

export function parseMoney(value: string): Money | null {
  const patterns = [
    /(£|\$|€|\bGBP\b|\bUSD\b|\bEUR\b)\s*([0-9][0-9,]*)(?:\.([0-9]{1,2}))?/i,
    /([0-9][0-9,]*)(?:\.([0-9]{1,2}))?\s*(£|\$|€|\bGBP\b|\bUSD\b|\bEUR\b)/i,
  ];
  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (!match) {
      continue;
    }
    const symbolFirst = /[£$€]|GBP|USD|EUR/i.test(match[1] ?? '');
    const symbol = symbolFirst ? match[1] : match[3];
    const whole = symbolFirst ? match[2] : match[1];
    const fraction = symbolFirst ? match[3] : match[2];
    const currency = currencyCode(symbol ?? '');
    if (!currency || !whole) {
      continue;
    }
    return { currency, minor: toMinor(whole, fraction) };
  }
  return null;
}

export function formatMoney(money: Money): string {
  const whole = Math.trunc(money.minor / 100);
  const fraction = String(Math.abs(money.minor % 100)).padStart(2, '0');
  return `${money.currency} ${whole}.${fraction}`;
}

/**
 * Returns YYYY-MM-DD only when the calendar day is unambiguous.
 * Numeric dates such as 03/04/2026 are left unparsed.
 */
export function parseDate(value: string): string | null {
  const iso = value.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso?.[1] && iso[2] && iso[3] && validDate(iso[1], iso[2], iso[3])) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }

  const named = value.match(
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i,
  );
  if (named?.[1] && named[2] && named[3]) {
    const month = MONTHS[named[2].toLowerCase()];
    const day = named[1].padStart(2, '0');
    if (month && validDate(named[3], month, day)) {
      return `${named[3]}-${month}-${day}`;
    }
  }

  const monthFirst = value.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i,
  );
  if (monthFirst?.[1] && monthFirst[2] && monthFirst[3]) {
    const month = MONTHS[monthFirst[1].toLowerCase()];
    const day = monthFirst[2].padStart(2, '0');
    if (month && validDate(monthFirst[3], month, day)) {
      return `${monthFirst[3]}-${month}-${day}`;
    }
  }

  const numeric = value.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/);
  if (!numeric) {
    return null;
  }
  const first = Number(numeric[1]);
  const second = Number(numeric[2]);
  const numericYear = numeric[3];
  const numericFirst = numeric[1];
  const numericSecond = numeric[2];
  if (!numericYear || !numericFirst || !numericSecond) {
    return null;
  }
  if (first > 12 && second <= 12) {
    const day = numericFirst.padStart(2, '0');
    const month = numericSecond.padStart(2, '0');
    return validDate(numericYear, month, day) ? `${numericYear}-${month}-${day}` : null;
  }
  if (second > 12 && first <= 12) {
    const month = numericFirst.padStart(2, '0');
    const day = numericSecond.padStart(2, '0');
    return validDate(numericYear, month, day) ? `${numericYear}-${month}-${day}` : null;
  }
  return null;
}

export function normaliseFactValue(role: FactRole, valueText: string): string | null {
  if (role === 'period-total' || role === 'fee' || role === 'rate') {
    const money = parseMoney(valueText);
    return money ? `${money.currency}:${money.minor}` : null;
  }
  if (role === 'renewal' || role === 'other-date') {
    return parseDate(valueText);
  }
  return collapse(valueText);
}

export function roleForFact(factType: FactType, valueText: string): FactRole {
  const text = valueText.toLowerCase();
  if (factType === 'price' && /\bfee\b|\bcharge\b/.test(text) && !/\btotal\b/.test(text)) {
    return 'fee';
  }
  if (factType === 'price' && /\brate\b|\bper\b/.test(text)) {
    return 'rate';
  }
  if (factType === 'price') {
    return 'period-total';
  }
  if (factType === 'date' && /renew/.test(text)) {
    return 'renewal';
  }
  if (factType === 'date') {
    return 'other-date';
  }
  if (factType === 'obligation') {
    return 'obligation';
  }
  return 'condition';
}

export function documentTypeFrom(title: string, text: string): DocumentType {
  const blob = `${title}\n${text}`;
  if (/\brenewal\b/i.test(blob)) {
    return 'renewal';
  }
  if (/\binvoice\b|\bbill\b/i.test(blob)) {
    return 'invoice';
  }
  if (/\bnotice\b/i.test(blob)) {
    return 'notice';
  }
  if (/\bstatement\b/i.test(blob)) {
    return 'statement';
  }
  return 'unknown';
}

export function accountFrom(text: string): string | null {
  const match = text.match(
    /\b(?:account|policy|customer|reference|ref)\b(?:\s+(?:no\.?|number|id|#))?[:\s-]*([A-Za-z0-9][A-Za-z0-9-]{2,})/i,
  );
  return normaliseAccount(match?.[1] ?? null);
}

export function periodFrom(text: string): string | null {
  const labeled = text.match(/\bbilling period\b[:\s]*([A-Za-z]+\s+\d{4}|\d{4}-\d{2})/i);
  const labeledPeriod = labeled?.[1];
  if (labeledPeriod) {
    return normalisePeriod(labeledPeriod);
  }
  const loose = text.match(
    /\b(?:for|period)\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i,
  );
  const monthName = loose?.[1];
  const year = loose?.[2];
  if (!monthName || !year) {
    return null;
  }
  return normalisePeriod(`${monthName} ${year}`);
}

export function factsFromText(text: string): SnapshotFact[] {
  const facts: SnapshotFact[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') {
      continue;
    }
    if (parseMoney(trimmed) && /\b(total|fee|charge|rate)\b/i.test(trimmed)) {
      const factType: FactType = 'price';
      facts.push({
        role: roleForFact(factType, trimmed),
        factType,
        valueText: trimmed,
        userCorrected: false,
      });
      continue;
    }
    if (/renew/i.test(trimmed) && parseDate(trimmed)) {
      facts.push({
        role: 'renewal',
        factType: 'date',
        valueText: trimmed,
        userCorrected: false,
      });
      continue;
    }
    if (/\b(must|shall|required)\b/i.test(trimmed)) {
      facts.push({
        role: 'obligation',
        factType: 'obligation',
        valueText: trimmed,
        userCorrected: false,
      });
      continue;
    }
    if (/\b(only if|unless|provided that)\b/i.test(trimmed)) {
      facts.push({
        role: 'condition',
        factType: 'condition',
        valueText: trimmed,
        userCorrected: false,
      });
    }
  }
  return facts;
}

export function buildSnapshot(raw: RawRecord): RecordSnapshot {
  const derivedFacts =
    raw.facts && raw.facts.length > 0
      ? raw.facts.map((fact) => ({
          role: roleForFact(fact.factType, fact.valueText),
          factType: fact.factType,
          valueText: fact.valueText,
          userCorrected: fact.userCorrected === true,
        }))
      : factsFromText(raw.text);

  return {
    documentId: raw.documentId,
    versionId: raw.versionId,
    versionNumber: raw.versionNumber,
    title: raw.title,
    contentHash: raw.contentHash,
    text: raw.text,
    organisationName: raw.organisationName ?? null,
    documentType: raw.documentType ?? documentTypeFrom(raw.title, raw.text),
    accountReference: normaliseAccount(raw.accountReference) ?? accountFrom(raw.text),
    billingPeriod: normalisePeriod(raw.billingPeriod) ?? periodFrom(raw.text),
    facts: derivedFacts,
  };
}

export function collapse(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function currencyCode(symbol: string): Money['currency'] | null {
  const token = symbol.trim().toUpperCase();
  if (token === '£' || token === 'GBP') {
    return 'GBP';
  }
  if (token === '$' || token === 'USD') {
    return 'USD';
  }
  if (token === '€' || token === 'EUR') {
    return 'EUR';
  }
  return null;
}

function toMinor(whole: string, fraction: string | undefined): number {
  const digits = whole.replace(/,/g, '');
  const frac = (fraction ?? '').padEnd(2, '0').slice(0, 2);
  return Number(digits) * 100 + Number(frac);
}

function validDate(year: string, month: string, day: string): boolean {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day)
  );
}
