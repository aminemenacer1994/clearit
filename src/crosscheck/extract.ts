import { collapse, parseDate, parseMoney } from '@/matching/normalise';
import type {
  ExtractedCondition,
  ExtractedDate,
  ExtractedFee,
  ExtractedItem,
  ExtractedRecord,
  RecordRole,
  SelectedRecord,
} from '@/crosscheck/types';

const ROLES: RecordRole[] = ['quote', 'invoice', 'contract', 'bill', 'terms', 'estimate', 'charge'];

export function normaliseLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function extractRecord(record: SelectedRecord): ExtractedRecord {
  const extracted: ExtractedRecord = {
    id: record.id,
    title: record.title,
    role: 'unspecified',
    roleExcerpt: null,
    issued: null,
    issuedText: null,
    issuedExcerpt: null,
    items: [],
    fees: [],
    dates: [],
    conditions: [],
  };
  const itemKeys = new Map<string, number>();
  const feeKeys = new Map<string, number>();
  const dateKeys = new Map<string, number>();
  const conditionKeys = new Map<string, number>();

  for (const rawLine of record.text.split('\n')) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const role = line.match(/^(?:role|kind)\s*:\s*(.+)$/i);
    if (role?.[1]) {
      extracted.role = parseRole(role[1]);
      extracted.roleExcerpt = line;
      continue;
    }
    const issued = line.match(/^issued\s*:\s*(.+)$/i);
    if (issued?.[1]) {
      extracted.issuedText = issued[1].trim();
      extracted.issued = parseDate(issued[1]);
      extracted.issuedExcerpt = line;
      continue;
    }
    const item = line.match(/^item\s*:\s*(.+)$/i);
    if (item?.[1]) {
      const parsed = parseItem(item[1], line);
      if (parsed) {
        parsed.key = uniqueKey(itemKeys, parsed.key);
        extracted.items.push(parsed);
      }
      continue;
    }
    const fee = line.match(/^fee\s*:\s*(.+)$/i);
    if (fee?.[1]) {
      const parsed = parseFee(fee[1], line);
      if (parsed) {
        parsed.key = uniqueKey(feeKeys, parsed.key);
        extracted.fees.push(parsed);
      }
      continue;
    }
    const dated = line.match(/^date\s*:\s*(.+)$/i);
    if (dated?.[1]) {
      const parsed = parseDated(dated[1], line);
      if (parsed) {
        parsed.key = uniqueKey(dateKeys, parsed.key);
        extracted.dates.push(parsed);
      }
      continue;
    }
    const condition = line.match(/^condition\s*:\s*(.+)$/i);
    if (condition?.[1]) {
      const parsed = parseCondition(condition[1], line);
      if (parsed) {
        parsed.key = uniqueKey(conditionKeys, parsed.key);
        extracted.conditions.push(parsed);
      }
    }
  }

  return extracted;
}

function parseRole(value: string): RecordRole {
  const key = value.trim().toLowerCase();
  return ROLES.find((role) => role === key) ?? 'unspecified';
}

function uniqueKey(seen: Map<string, number>, key: string): string {
  const count = (seen.get(key) ?? 0) + 1;
  seen.set(key, count);
  return count === 1 ? key : `${key} ${count}`;
}

function parseItem(rest: string, line: string): ExtractedItem | null {
  const parts = splitParts(rest);
  const label = parts[0];
  if (!label) {
    return null;
  }
  let quantity: number | null = null;
  let quantityText: string | null = null;
  let unitText: string | null = null;
  let unitNormalised: string | null = null;
  let lineText: string | null = null;
  let lineNormalised: string | null = null;
  let condition: string | null = null;

  for (const part of parts.slice(1)) {
    const qty = part.match(/^(?:qty|quantity)\s*[:=]?\s*(\d+(?:\.\d+)?)$/i);
    if (qty?.[1]) {
      quantity = Number(qty[1]);
      quantityText = qty[1];
      continue;
    }
    const conditionMatch = part.match(/^condition\s*:\s*(.+)$/i);
    if (conditionMatch?.[1]) {
      condition = conditionMatch[1].trim();
      continue;
    }
    const unitMatch = part.match(/^unit\s+(.+)$/i);
    if (unitMatch?.[1]) {
      const money = parseMoney(unitMatch[1]);
      unitText = unitMatch[1].trim();
      unitNormalised = money ? `${money.currency}:${money.minor}` : null;
      continue;
    }
    const lineMatch = part.match(/^line\s+(.+)$/i);
    if (lineMatch?.[1]) {
      const money = parseMoney(lineMatch[1]);
      lineText = lineMatch[1].trim();
      lineNormalised = money ? `${money.currency}:${money.minor}` : null;
    }
  }

  return {
    key: normaliseLabel(label),
    label,
    quantity: quantity !== null && Number.isFinite(quantity) ? quantity : null,
    quantityText,
    unitText,
    unitNormalised,
    lineText,
    lineNormalised,
    condition,
    excerpt: line,
  };
}

function parseFee(rest: string, line: string): ExtractedFee | null {
  const parts = splitParts(rest);
  const rawLabel = parts[0];
  if (!rawLabel) {
    return null;
  }
  const amountSource = (parts[1] ?? rawLabel).trim();
  const money = parseMoney(amountSource);
  const label = stripMoney(rawLabel) || rawLabel;
  return {
    key: normaliseLabel(label),
    label,
    text: amountSource,
    normalised: money ? `${money.currency}:${money.minor}` : null,
    excerpt: line,
  };
}

function parseDated(rest: string, line: string): ExtractedDate | null {
  const parts = splitParts(rest);
  const hasValue = parts.length >= 2;
  const label = hasValue ? parts[0] : 'Date';
  const text = (hasValue ? parts.slice(1).join(' | ') : parts[0])?.trim() ?? '';
  if (!label || !text) {
    return null;
  }
  return {
    key: normaliseLabel(label),
    label,
    text,
    normalised: parseDate(text),
    excerpt: line,
  };
}

function parseCondition(rest: string, line: string): ExtractedCondition | null {
  const parts = splitParts(rest);
  const label = parts[0];
  const text = parts.length >= 2 ? parts.slice(1).join(' | ').trim() : label;
  if (!label || !text) {
    return null;
  }
  return {
    key: normaliseLabel(label),
    label,
    text,
    normalised: collapse(text),
    excerpt: line,
  };
}

function splitParts(value: string): string[] {
  return value
    .split('|')
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

function stripMoney(value: string): string {
  return value
    .replace(/(?:£|\$|€|\bGBP\b|\bUSD\b|\bEUR\b)\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?/gi, '')
    .replace(/[0-9][0-9,]*(?:\.[0-9]{1,2})?\s*(?:£|\$|€|\bGBP\b|\bUSD\b|\bEUR\b)/gi, '')
    .trim();
}
