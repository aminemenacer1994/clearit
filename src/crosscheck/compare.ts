import { CROSSCHECK_BOUNDARY } from '@/crosscheck/boundary';
import { extractRecord } from '@/crosscheck/extract';
import type {
  ComparedValue,
  CrosscheckReport,
  DifferenceField,
  DifferenceKind,
  ExtractedRecord,
  MaterialDifference,
  RecordRole,
  SelectedRecord,
} from '@/crosscheck/types';

type Slot = ComparedValue & { normalised: string | null };

const REASONS = {
  quantity: 'The quantities on this line are different. A later record can cover a partial quantity, a revision, or a different unit.',
  quantityMissing:
    'A quantity is absent from at least one record that contains this line. That absence is missing information.',
  priceMissing: 'A price is absent from at least one record that contains this line. That absence is missing information.',
  price:
    'The prices recorded here are different. A price can change between an estimate and a final charge, after a variation, or when tax or a discount appears on only one record.',
  currency: 'The currencies are different, so the amounts were not treated as the same figure.',
  lineMissing:
    'This line is absent from at least one selected record. It may have been renamed, split, combined, or left out. That absence is missing information.',
  fee: 'The fee amounts differ. A fee can be added, waived, changed, or folded into a line price on one record.',
  feeMissing: 'This fee is absent from at least one selected record. That absence is missing information.',
  date: 'The dates differ. They can refer to different events, such as issue, due, or completion, or the schedule may have changed.',
  dateMissing: 'This date is absent from at least one selected record. That absence is missing information.',
  dateUnparsed: 'At least one date is ambiguous, so it was left uncompared and was not called a contradiction.',
  condition:
    'These records use different wording for the same condition. A later record can restate or narrow a condition. ClearIt does not decide which wording applies.',
  conditionMissing: 'This condition is absent from at least one selected record. That absence is missing information.',
  unparsed: 'A recorded value could not be read as a quantity or price, so it was left uncompared.',
  issued: 'The issue dates differ. One record can be a later version of the other.',
  issuedMissing: 'An issue date is absent from at least one selected record. That absence is missing information.',
} as const;

export function hasComparableFields(records: ExtractedRecord[]): boolean {
  return records.some(
    (record) =>
      record.issuedText !== null ||
      record.items.length > 0 ||
      record.fees.length > 0 ||
      record.dates.length > 0 ||
      record.conditions.length > 0,
  );
}

export function crosscheck(records: SelectedRecord[]): CrosscheckReport {
  const extracted = records.map((record) => extractRecord(record)).sort(byIssued);
  const differences = [
    ...compareIssued(extracted),
    ...compareItems(extracted),
    ...compareFees(extracted),
    ...compareDates(extracted),
    ...compareConditions(extracted),
  ].sort(bySeverity);

  return {
    pairLabel: pairLabel(extracted.map((record) => record.role)),
    boundary: CROSSCHECK_BOUNDARY,
    records: extracted,
    differences,
  };
}

export function pairLabel(roles: RecordRole[]): string {
  const present = new Set(roles);
  if (present.has('quote') && present.has('invoice')) {
    return 'Quote versus invoice';
  }
  if (present.has('contract') && present.has('bill')) {
    return 'Contract versus bill';
  }
  if (present.has('estimate') && present.has('charge')) {
    return 'Estimate versus final charge';
  }
  if (roles.length >= 2 && roles.every((role) => role === 'terms')) {
    return 'Old versus new terms';
  }
  return 'Selected records';
}

export function fieldLabel(field: DifferenceField): string {
  switch (field) {
    case 'quantity':
      return 'Quantity';
    case 'price':
      return 'Price';
    case 'line-item':
      return 'Line item';
    case 'fee':
      return 'Fee';
    case 'date':
      return 'Date';
    case 'condition':
      return 'Condition';
  }
}

export function kindLabel(kind: DifferenceKind): string {
  switch (kind) {
    case 'contradiction':
      return 'Contradiction';
    case 'missing':
      return 'Missing information';
    case 'not-compared':
      return 'Not compared';
  }
}

function compareIssued(records: ExtractedRecord[]): MaterialDifference[] {
  return classify(
    'date',
    'issued',
    'Issued',
    records.map((record) => ({
      recordId: record.id,
      recordTitle: record.title,
      display: record.issuedText,
      excerpt: record.issuedExcerpt,
      normalised: record.issued,
    })),
    { contradiction: REASONS.issued, missing: REASONS.issuedMissing, unparsed: REASONS.dateUnparsed },
  );
}

function compareItems(records: ExtractedRecord[]): MaterialDifference[] {
  const differences: MaterialDifference[] = [];
  for (const key of union(records.flatMap((record) => record.items.map((item) => item.key)))) {
    const slots = records.map((record) => {
      const item = record.items.find((candidate) => candidate.key === key);
      return {
        recordId: record.id,
        recordTitle: record.title,
        display: item?.label ?? null,
        excerpt: item?.excerpt ?? null,
        normalised: item ? item.key : null,
      };
    });
    const label = slots.find((slot) => slot.display)?.display ?? key;
    differences.push(
      ...classify('line-item', key, label, slots, {
        contradiction: REASONS.lineMissing,
        missing: REASONS.lineMissing,
        unparsed: REASONS.unparsed,
      }),
    );

    const holders = records.filter((record) => record.items.some((item) => item.key === key));
    if (holders.length < 2) {
      continue;
    }
    differences.push(
      ...classify(
        'quantity',
        key,
        label,
        holders.map((record) => {
          const item = record.items.find((candidate) => candidate.key === key);
          return {
            recordId: record.id,
            recordTitle: record.title,
            display: item?.quantityText ?? null,
            excerpt: item?.excerpt ?? null,
            normalised: item?.quantity === null || item?.quantity === undefined ? null : canonicalNumber(item.quantity),
          };
        }),
        { contradiction: REASONS.quantity, missing: REASONS.quantityMissing, unparsed: REASONS.unparsed },
      ),
    );
    differences.push(...priceRows(holders, key, label, 'unit'));
    differences.push(...priceRows(holders, key, label, 'line'));
    differences.push(
      ...classify(
        'condition',
        `${key}:condition`,
        `${label} condition`,
        holders.map((record) => {
          const item = record.items.find((candidate) => candidate.key === key);
          const text = item?.condition ?? null;
          return {
            recordId: record.id,
            recordTitle: record.title,
            display: text,
            excerpt: item?.excerpt ?? null,
            normalised: text ? text.toLowerCase().replace(/\s+/g, ' ').trim() : null,
          };
        }),
        { contradiction: REASONS.condition, missing: REASONS.conditionMissing, unparsed: REASONS.unparsed },
      ),
    );
  }
  return differences;
}

function priceRows(
  records: ExtractedRecord[],
  key: string,
  label: string,
  which: 'unit' | 'line',
): MaterialDifference[] {
  const slots = records.map((record) => {
    const item = record.items.find((candidate) => candidate.key === key);
    const text = which === 'unit' ? item?.unitText ?? null : item?.lineText ?? null;
    const normalised = which === 'unit' ? item?.unitNormalised ?? null : item?.lineNormalised ?? null;
    return {
      recordId: record.id,
      recordTitle: record.title,
      display: text,
      excerpt: item?.excerpt ?? null,
      normalised: text ? normalised : null,
    };
  });
  const currencies = slots
    .map((slot) => slot.normalised?.split(':')[0])
    .filter((code): code is string => !!code);
  const currencyMismatch = new Set(currencies).size > 1;
  return classify('price', `${key}:${which}`, which === 'unit' ? `${label} unit price` : `${label} line total`, slots, {
    contradiction: currencyMismatch ? REASONS.currency : REASONS.price,
    missing: REASONS.priceMissing,
    unparsed: REASONS.unparsed,
  });
}

function compareFees(records: ExtractedRecord[]): MaterialDifference[] {
  const differences: MaterialDifference[] = [];
  for (const key of union(records.flatMap((record) => record.fees.map((fee) => fee.key)))) {
    const slots = records.map((record) => {
      const fee = record.fees.find((candidate) => candidate.key === key);
      return {
        recordId: record.id,
        recordTitle: record.title,
        display: fee ? fee.text ?? fee.label : null,
        excerpt: fee?.excerpt ?? null,
        normalised: fee?.normalised ?? null,
      };
    });
    const label = records.flatMap((record) => record.fees).find((fee) => fee.key === key)?.label ?? key;
    const currencies = slots
      .map((slot) => slot.normalised?.split(':')[0])
      .filter((code): code is string => !!code);
    differences.push(
      ...classify('fee', key, label, slots, {
        contradiction: new Set(currencies).size > 1 ? REASONS.currency : REASONS.fee,
        missing: REASONS.feeMissing,
        unparsed: REASONS.unparsed,
      }),
    );
  }
  return differences;
}

function compareDates(records: ExtractedRecord[]): MaterialDifference[] {
  const differences: MaterialDifference[] = [];
  for (const key of union(records.flatMap((record) => record.dates.map((date) => date.key)))) {
    const slots = records.map((record) => {
      const date = record.dates.find((candidate) => candidate.key === key);
      return {
        recordId: record.id,
        recordTitle: record.title,
        display: date?.text ?? null,
        excerpt: date?.excerpt ?? null,
        normalised: date?.normalised ?? null,
      };
    });
    const label = slots.find((slot) => slot.display)?.display ?? key;
    const named = records.flatMap((record) => record.dates).find((date) => date.key === key)?.label ?? label;
    differences.push(
      ...classify('date', key, named, slots, {
        contradiction: REASONS.date,
        missing: REASONS.dateMissing,
        unparsed: REASONS.dateUnparsed,
      }),
    );
  }
  return differences;
}

function compareConditions(records: ExtractedRecord[]): MaterialDifference[] {
  const differences: MaterialDifference[] = [];
  for (const key of union(records.flatMap((record) => record.conditions.map((condition) => condition.key)))) {
    const slots = records.map((record) => {
      const condition = record.conditions.find((candidate) => candidate.key === key);
      return {
        recordId: record.id,
        recordTitle: record.title,
        display: condition?.text ?? null,
        excerpt: condition?.excerpt ?? null,
        normalised: condition?.normalised ?? null,
      };
    });
    const label = records.flatMap((record) => record.conditions).find((condition) => condition.key === key)?.label ?? key;
    differences.push(
      ...classify('condition', key, label, slots, {
        contradiction: REASONS.condition,
        missing: REASONS.conditionMissing,
        unparsed: REASONS.unparsed,
      }),
    );
  }
  return differences;
}

function classify(
  field: DifferenceField,
  key: string,
  label: string,
  slots: Slot[],
  reasons: { contradiction: string; missing: string; unparsed: string },
): MaterialDifference[] {
  const stated = slots.filter((slot) => slot.display !== null);
  if (stated.length === 0) {
    return [];
  }
  const rows: MaterialDifference[] = [];
  if (stated.length < slots.length) {
    rows.push(row(field, key, 'missing', label, slots, reasons.missing));
  }
  const parsed = stated.filter((slot) => slot.normalised !== null);
  const unique = new Set(parsed.map((slot) => slot.normalised));
  if (parsed.length >= 2 && unique.size > 1) {
    rows.push(row(field, key, 'contradiction', label, slots, reasons.contradiction));
  }
  if (stated.some((slot) => slot.normalised === null)) {
    rows.push(row(field, key, 'not-compared', label, slots, reasons.unparsed));
  }
  return rows;
}

function row(
  field: DifferenceField,
  key: string,
  kind: DifferenceKind,
  label: string,
  slots: Slot[],
  reason: string,
): MaterialDifference {
  return {
    id: `${field}:${key}:${kind}`,
    field,
    kind,
    label,
    material: kind !== 'not-compared',
    values: slots.map((slot) => ({
      recordId: slot.recordId,
      recordTitle: slot.recordTitle,
      display: slot.display,
      excerpt: slot.excerpt,
    })),
    reason,
  };
}

function union(keys: string[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const key of keys) {
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    ordered.push(key);
  }
  return ordered;
}

function canonicalNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

function byIssued(left: ExtractedRecord, right: ExtractedRecord): number {
  if (left.issued && right.issued && left.issued !== right.issued) {
    return left.issued < right.issued ? -1 : 1;
  }
  return left.title.localeCompare(right.title);
}

function bySeverity(left: MaterialDifference, right: MaterialDifference): number {
  const rank = { contradiction: 0, missing: 1, 'not-compared': 2 };
  return rank[left.kind] - rank[right.kind] || left.label.localeCompare(right.label);
}
