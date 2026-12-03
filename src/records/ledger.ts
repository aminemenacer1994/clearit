import { compareMoney, moneyAdd, moneyMulScalar } from '@/contextual/money';
import { KnowledgeError } from '@/knowledge/types';
import { formatDay } from '@/records/dates';
import {
  isMonetaryKind,
  outcomeKindLabel,
  stageForKind,
  type DatedPeriod,
  type LedgerEntry,
  type LedgerHistory,
  type LedgerLine,
  type OutcomeInput,
  type OutcomeKind,
  type StageWindowTotal,
  type ValueStage,
} from '@/records/types';

export type PreparedOutcome = Omit<LedgerEntry, 'id' | 'sourceMissing' | 'factMissing' | 'createdAt' | 'updatedAt'>;

function clean(value: string | null | undefined): string {
  return value?.trim() ?? '';
}

function requirePeriod(period: DatedPeriod | null | undefined, name: string): DatedPeriod {
  if (!period || !period.label.trim()) {
    throw new KnowledgeError(`Add a ${name} period with a name and both dates.`, 'invalid');
  }
  if (!(period.end > period.start)) {
    throw new KnowledgeError(`The ${name} period needs an end date after its start date.`, 'invalid');
  }
  return {
    label: period.label.trim(),
    start: period.start,
    end: period.end,
  };
}

function normalizeAmount(raw: string): string {
  return moneyAdd(raw, '0');
}

export function windowAmountOf(entry: {
  amount: string | null;
  recurrence: LedgerEntry['recurrence'];
  periodsInWindow: number | null;
}): string | null {
  if (!entry.amount) {
    return null;
  }
  if (entry.recurrence === 'recurring') {
    return moneyMulScalar(entry.amount, entry.periodsInWindow ?? 0);
  }
  return entry.amount;
}

export function prepareOutcome(input: OutcomeInput): PreparedOutcome {
  const kind = input.kind;
  const stage = stageForKind(kind);
  const monetary = isMonetaryKind(kind);
  const note = clean(input.note);
  const evidenceExcerpt = clean(input.evidenceExcerpt) || null;
  const evidenceFactId = clean(input.evidenceFactId) || null;
  const userConfirmed = input.userConfirmed === true;
  const documentId = clean(input.documentId) || null;
  const caseId = clean(input.caseId) || null;

  if (!monetary) {
    if (clean(input.amount)) {
      throw new KnowledgeError('Resolved issues and completed actions do not take an amount.', 'invalid');
    }
    const fingerprint = [kind, stage, caseId ?? '', documentId ?? '', note].join('|');
    return {
      caseId,
      documentId,
      kind,
      stage,
      amount: null,
      currency: null,
      coverage: null,
      originalAmount: null,
      recurrence: null,
      periodsInWindow: null,
      periodUnit: null,
      baseline: null,
      comparison: null,
      evidenceExcerpt,
      evidenceFactId,
      userConfirmed,
      note,
      fingerprint,
    };
  }

  const amountRaw = clean(input.amount);
  if (!amountRaw) {
    throw new KnowledgeError('Enter the amount for this comparison window.', 'invalid');
  }
  const amount = normalizeAmount(amountRaw);
  if (compareMoney(amount, '0') <= 0) {
    throw new KnowledgeError('Amount has to be greater than zero.', 'invalid');
  }
  const currency = clean(input.currency).toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new KnowledgeError('Currency needs a three-letter code such as GBP.', 'invalid');
  }
  const baseline = requirePeriod(input.baseline, 'baseline');
  const comparison = requirePeriod(input.comparison, 'comparison');
  const recurrence = input.recurrence === 'recurring' ? 'recurring' : 'one-off';
  let periodsInWindow: number | null = null;
  let periodUnit: string | null = null;
  if (recurrence === 'recurring') {
    const periods = input.periodsInWindow ?? 0;
    if (!Number.isInteger(periods) || periods < 1) {
      throw new KnowledgeError('Say how many periods fall inside the comparison window.', 'invalid');
    }
    periodUnit = clean(input.periodUnit);
    if (!periodUnit) {
      throw new KnowledgeError('Name the recurring period, such as month.', 'invalid');
    }
    periodsInWindow = periods;
  }
  const coverage = input.coverage === 'partial' ? 'partial' : 'full';
  let originalAmount: string | null = null;
  if (coverage === 'partial') {
    const originalRaw = clean(input.originalAmount);
    if (!originalRaw) {
      throw new KnowledgeError('A partial refund needs the original amount.', 'invalid');
    }
    originalAmount = normalizeAmount(originalRaw);
    if (compareMoney(amount, originalAmount) >= 0) {
      throw new KnowledgeError('A partial amount has to be less than the original amount.', 'invalid');
    }
  }

  const fingerprint = [
    kind,
    stage,
    caseId ?? '',
    documentId ?? '',
    amount,
    currency,
    coverage,
    recurrence,
    periodsInWindow ?? '',
    periodUnit ?? '',
    baseline.start,
    baseline.end,
    comparison.start,
    comparison.end,
  ].join('|');

  return {
    caseId,
    documentId,
    kind,
    stage,
    amount,
    currency,
    coverage,
    originalAmount,
    recurrence,
    periodsInWindow,
    periodUnit,
    baseline,
    comparison,
    evidenceExcerpt,
    evidenceFactId,
    userConfirmed,
    note,
    fingerprint,
  };
}

export function countKeyFor(entry: {
  kind: OutcomeKind;
  stage: ValueStage;
  caseId: string | null;
  documentId: string | null;
  amount: string | null;
  currency: string | null;
  recurrence: LedgerEntry['recurrence'];
  periodsInWindow: number | null;
  comparison: DatedPeriod | null;
}): string | null {
  if (!isMonetaryKind(entry.kind) || !entry.amount || !entry.currency || !entry.comparison) {
    return null;
  }
  const windowAmount = windowAmountOf(entry);
  if (!windowAmount) {
    return null;
  }
  const scope = entry.documentId ?? `case:${entry.caseId ?? ''}`;
  return [
    entry.stage,
    scope,
    entry.comparison.start,
    entry.comparison.end,
    entry.currency,
    windowAmount,
  ].join('|');
}

function periodPhrase(period: DatedPeriod): string {
  return `${period.label} (${formatDay(period.start)}–${formatDay(period.end)})`;
}

export function describeEntry(entry: LedgerEntry): string {
  if (!isMonetaryKind(entry.kind) || !entry.amount || !entry.currency) {
    const note = entry.note ? ` ${entry.note}` : '';
    const missing =
      entry.sourceMissing && entry.userConfirmed
        ? ' The source record has been deleted. Counted because you confirmed it.'
        : '';
    return `${outcomeKindLabel(entry.kind)}.${note}${missing}`.trim();
  }

  const money = `${entry.amount} ${entry.currency}`;
  const baseline = entry.baseline ? ` Baseline ${periodPhrase(entry.baseline)}.` : '';
  const comparison = entry.comparison ? ` Comparison ${periodPhrase(entry.comparison)}.` : '';
  let body: string;
  if (entry.coverage === 'partial' && entry.originalAmount) {
    body = `Partial refund of ${money}. The original charge was ${entry.originalAmount} ${entry.currency}. Only ${money} is realised.${baseline}${comparison}`;
  } else if (entry.recurrence === 'recurring' && entry.periodsInWindow && entry.periodUnit) {
    const window = windowAmountOf(entry);
    body = `${money} each ${entry.periodUnit} × ${entry.periodsInWindow} = ${window} ${entry.currency} for that comparison window. This is not a lifetime total.${baseline}${comparison}`;
  } else {
    body = `${outcomeKindLabel(entry.kind)} of ${money}.${baseline}${comparison}`;
  }
  if (entry.evidenceExcerpt) {
    body += ` Evidence: "${entry.evidenceExcerpt}".`;
  }
  if (entry.sourceMissing && entry.userConfirmed) {
    body += ' The source record has been deleted. Counted because you confirmed it.';
  }
  if (entry.note) {
    body += ` ${entry.note}`;
  }
  return body.trim();
}

function canCount(entry: LedgerEntry): { included: boolean; reason: string | null } {
  const hasExcerpt = Boolean(entry.evidenceExcerpt?.trim());
  const hasFact = Boolean(entry.evidenceFactId) && !entry.factMissing;
  if (entry.sourceMissing && !entry.userConfirmed) {
    return {
      included: false,
      reason: 'The source record was deleted and this outcome was not confirmed.',
    };
  }
  if (!hasExcerpt && !hasFact && !entry.userConfirmed) {
    return {
      included: false,
      reason: 'Needs a source excerpt, a stored fact, or your confirmation.',
    };
  }
  return { included: true, reason: null };
}

export function settleLedger(entries: LedgerEntry[]): LedgerHistory {
  const ordered = [...entries].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const lines: LedgerLine[] = [];

  for (const entry of ordered) {
    const base = canCount(entry);
    const key = countKeyFor(entry);
    let included = base.included;
    let exclusionReason = base.reason;
    if (included && key && seen.has(key)) {
      included = false;
      exclusionReason = 'Same amount for the same record and comparison window is already counted.';
    }
    if (included && key) {
      seen.add(key);
    }
    lines.push({
      entryId: entry.id,
      caseId: entry.caseId,
      kind: entry.kind,
      stage: entry.stage,
      monetary: isMonetaryKind(entry.kind),
      included,
      exclusionReason,
      calculation: describeEntry(entry),
      windowAmount: windowAmountOf(entry),
      currency: entry.currency,
      comparisonLabel: entry.comparison?.label ?? null,
      sourceMissing: entry.sourceMissing,
    });
  }

  const groups = new Map<string, { stage: ValueStage; currency: string; comparison: DatedPeriod; amounts: string[] }>();
  for (const entry of ordered) {
    const line = lines.find((item) => item.entryId === entry.id);
    if (!line?.included || !line.monetary || !line.windowAmount || !entry.currency || !entry.comparison) {
      continue;
    }
    const key = [entry.stage, entry.currency, entry.comparison.start, entry.comparison.end, entry.comparison.label].join(
      '|',
    );
    const group = groups.get(key);
    if (group) {
      group.amounts.push(line.windowAmount);
    } else {
      groups.set(key, {
        stage: entry.stage,
        currency: entry.currency,
        comparison: entry.comparison,
        amounts: [line.windowAmount],
      });
    }
  }

  const windows: StageWindowTotal[] = [];
  for (const group of groups.values()) {
    let total = '0';
    for (const amount of group.amounts) {
      total = moneyAdd(total, amount);
    }
    const expression = `${group.amounts.join(' + ')} = ${total} ${group.currency} for ${periodPhrase(group.comparison)}. This total covers that comparison window only.`;
    windows.push({
      stage: group.stage,
      currency: group.currency,
      comparisonLabel: group.comparison.label,
      comparisonStart: group.comparison.start,
      comparisonEnd: group.comparison.end,
      total,
      expression,
    });
  }

  return { lines, windows };
}
