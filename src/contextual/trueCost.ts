import { moneyAdd, moneyMulScalar, prorateMonth } from '@/contextual/money';
import type {
  CostLine,
  DocumentContext,
  TrueCostAlternative,
  TrueCostAssumption,
  TrueCostBreakdownLine,
  TrueCostResult,
} from '@/contextual/types';

const moneyPattern = /(£|\$|€)\s*([\d,]+(?:\.\d{2})?)/gi;

function parseCurrencyAmount(raw: string): { currency: string; amount: string } | null {
  const match = /(£|\$|€)\s*([\d,]+(?:\.\d{2})?)/.exec(raw);
  if (!match?.[1] || !match[2]) {
    return null;
  }
  return { currency: match[1], amount: match[2].replace(/,/g, '') };
}

function scanLines(text: string): CostLine[] {
  const lines: CostLine[] = [];
  const rows = text.split('\n');
  for (const row of rows) {
    const parsed = parseCurrencyAmount(row);
    if (!parsed && !/variable|estimated|pro-rated|pro rata|not shown|without a figure|amount not/i.test(row)) {
      continue;
    }
    let kind: CostLine['kind'] = 'recurring';
    if (/one-off|activation|administration fee|setup fee/i.test(row)) {
      kind = 'one-off';
    } else if (/introductory/i.test(row)) {
      kind = 'introductory';
    } else if (/thereafter|standard price|renewal/i.test(row)) {
      kind = 'price-change';
    }

    const period = /per month|monthly|per calendar month/i.test(row)
      ? 'month'
      : /per day/i.test(row)
        ? 'day'
        : null;

    lines.push({
      id: `line-${lines.length}`,
      label: row.split(':')[0]?.trim() || row.trim().slice(0, 48),
      kind,
      amount: parsed?.amount ?? null,
      currency: parsed?.currency ?? null,
      period,
      sourceExcerpt: row.trim(),
      userSupplied: false,
      uncertain: /estimated|variable|apportioned|per landlord discretion|pro-rated/i.test(row),
    });
  }

  moneyPattern.lastIndex = 0;
  return lines;
}

export function applyUserCostValue(lines: CostLine[], lineId: string, amount: string, currency?: string): CostLine[] {
  return lines.map((line) =>
    line.id === lineId
      ? {
          ...line,
          amount: amount.trim() || line.amount,
          currency: currency?.trim() || line.currency,
          userSupplied: true,
          uncertain: false,
        }
      : line,
  );
}

function currencies(lines: CostLine[]): { primary: string | null; conflict: boolean } {
  const set = new Set(lines.map((line) => line.currency).filter((value): value is string => !!value));
  if (set.size === 0) {
    return { primary: null, conflict: false };
  }
  if (set.size === 1) {
    return { primary: [...set][0] ?? null, conflict: false };
  }
  return { primary: [...set][0] ?? null, conflict: true };
}

function breakdownFor(lines: CostLine[], assumptions: TrueCostAssumption[]): TrueCostBreakdownLine[] {
  const breakdown: TrueCostBreakdownLine[] = [];
  const recurring = lines.filter((line) => line.kind === 'recurring' || line.kind === 'introductory' || line.kind === 'price-change');
  const oneOff = lines.filter((line) => line.kind === 'one-off');

  let committed = '0';
  for (const line of recurring) {
    if (!line.amount) {
      continue;
    }
    const committedFlag = line.kind !== 'price-change' || !line.uncertain;
    if (committedFlag && line.kind !== 'introductory') {
      committed = moneyAdd(committed, line.amount);
    }
    breakdown.push({
      id: `b-${line.id}`,
      label: line.label,
      expression: `${line.currency ?? ''}${line.amount} × 1 ${line.period ?? 'period'}`,
      result: `${line.currency ?? ''}${line.amount}`,
      committed: committedFlag && !line.uncertain,
    });
  }

  for (const line of oneOff) {
    if (!line.amount) {
      continue;
    }
    breakdown.push({
      id: `b-${line.id}`,
      label: line.label,
      expression: `${line.currency ?? ''}${line.amount} (one-off)`,
      result: `${line.currency ?? ''}${line.amount}`,
      committed: true,
    });
    committed = moneyAdd(committed, line.amount);
  }

  const partialAssumption = assumptions.find((item) => item.id === 'partial-month');
  if (partialAssumption) {
    const monthly = lines.find((line) => /monthly plan|monthly rent|per month/i.test(line.label))?.amount;
    if (monthly) {
      const prorated = prorateMonth(monthly, 14, 31);
      breakdown.push({
        id: 'b-prorate',
        label: 'Pro-rated partial month',
        expression: `${monthly} × (14 ÷ 31)`,
        result: prorated,
        committed: true,
      });
      committed = moneyAdd(committed, prorated);
    }
  }

  return breakdown;
}

function defaultAssumptions(context: DocumentContext, lines: CostLine[]): TrueCostAssumption[] {
  const assumptions: TrueCostAssumption[] = [
    { id: 'basis', label: 'Calculation basis', value: 'Amounts taken from selected record text and any values you enter.' },
  ];
  if (/pro-rated|pro rata/i.test(context.text)) {
    assumptions.push({ id: 'partial-month', label: 'Partial month', value: '14 of 31 days when document states pro-rata first period.' });
  }
  const intro = lines.find((line) => line.kind === 'introductory' && line.amount);
  const standard = lines.find((line) => line.kind === 'price-change' && line.amount);
  if (intro && standard) {
    assumptions.push({
      id: 'intro-cycles',
      label: 'Introductory cycles',
      value: '3 cycles at introductory rate, then standard rate (estimated future).',
    });
  }
  return assumptions;
}

function computeEstimatedFuture(lines: CostLine[], assumptions: TrueCostAssumption[]): string {
  const standard = lines.find((line) => line.kind === 'price-change' && line.amount)?.amount ?? '0';
  const intro = lines.find((line) => line.kind === 'introductory' && line.amount)?.amount ?? '0';
  const introAssumption = assumptions.some((item) => item.id === 'intro-cycles');
  if (introAssumption) {
    const introTotal = moneyMulScalar(intro, 3);
    const yearStandard = moneyMulScalar(standard, 9);
    return moneyAdd(introTotal, yearStandard);
  }
  const recurring = lines.filter((line) => line.amount && (line.kind === 'recurring' || line.kind === 'price-change'));
  return recurring.reduce((sum, line) => moneyAdd(sum, moneyMulScalar(line.amount ?? '0', 12)), '0');
}

function buildAlternatives(currency: string | null, enabled: boolean): TrueCostAlternative[] {
  if (!enabled || !currency || process.env.CLEARIT_RELEASE_PROFILE === 'production') {
    return [];
  }
  return [
    {
      id: 'alt-basic',
      label: 'Basic plan (fixture)',
      monthlyCommitted: '9.99',
      monthlyEstimated: '9.99',
      currency,
      note: 'Fixture comparison only — verify against your actual offers.',
    },
    {
      id: 'alt-plus',
      label: 'Plus plan (fixture)',
      monthlyCommitted: '12.99',
      monthlyEstimated: '14.99',
      currency,
      note: 'Estimated future includes a hypothetical £2 rise after year one.',
    },
  ];
}

export function computeTrueCost(
  context: DocumentContext,
  options?: { compareAlternatives?: boolean; userLines?: CostLine[] },
): TrueCostResult {
  const lines = options?.userLines ?? scanLines(context.text);
  const { primary, conflict } = currencies(lines);
  const assumptions = defaultAssumptions(context, lines);
  const breakdown = breakdownFor(lines, assumptions);
  const committed = breakdown
    .filter((line) => line.committed)
    .reduce((sum, line) => moneyAdd(sum, line.result.replace(/^[^\d.-]+/, '')), '0');
  const estimatedFuture = computeEstimatedFuture(lines, assumptions);
  const warnings: string[] = [];
  if (conflict) {
    warnings.push('Multiple currencies appear. Totals use the first currency symbol only — verify before deciding.');
  }
  if (lines.some((line) => line.amount === null)) {
    warnings.push('Some price lines are missing amounts. Enter values or confirm with the sender.');
  }
  if (lines.some((line) => line.uncertain)) {
    warnings.push('Estimated or variable charges are separated from committed totals where possible.');
  }

  return {
    currency: primary,
    currencyConflict: conflict,
    lines,
    breakdown,
    assumptions,
    committedTotal: primary ? `${primary}${committed}` : committed,
    estimatedFutureTotal: primary ? `${primary}${estimatedFuture}` : estimatedFuture,
    alternatives: buildAlternatives(primary, options?.compareAlternatives === true),
    warnings,
  };
}