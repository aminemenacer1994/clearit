import { ADVICE_BOUNDARY } from '@/advice/boundary';
import { buildDecisionComparison, defaultPriorities } from '@/advice/decision';
import { identifyClauses, isIncompleteContract } from '@/advice/protect';
import type { PrioritySelection } from '@/advice/types';
import { computeTrueCost } from '@/contextual/trueCost';
import type { DocumentContext } from '@/contextual/types';

import type { WorthAssessment, WorthVerdictId } from '@/journeys/types';

const VERDICT_COPY: Record<WorthVerdictId, { title: string; summary: string }> = {
  'worth-considering': {
    title: 'Worth considering',
    summary: 'There are documented amounts or differences that may reward a closer look. This is not a recommendation to act.',
  },
  'limited-benefit': {
    title: 'Limited apparent benefit',
    summary: 'The written figures or options do not show a large gap on what is confirmed. Effort may outweigh what is visible.',
  },
  'insufficient-information': {
    title: 'Insufficient information',
    summary: 'Key amounts or options are missing from this copy. ClearIt does not estimate success or fill the gaps.',
  },
};

function parseAmountTotal(total: string): number | null {
  const match = /[\d,]+(?:\.\d{2})?/.exec(total.replace(/,/g, ''));
  if (!match) {
    return null;
  }
  const value = Number.parseFloat(match[0]);
  return Number.isFinite(value) ? value : null;
}

function buildEffortEstimate(context: DocumentContext, noticeCount: number, optionCount: number): string {
  const parts: string[] = ['Estimate — not a prediction of success.'];
  if (noticeCount > 0) {
    parts.push('Planning around a notice period may take several days of coordination.');
  }
  if (optionCount >= 2) {
    parts.push('Comparing written options means reading each block and any missing fields.');
  }
  if (/\bform\b|fields|signature/i.test(context.text)) {
    parts.push('Forms or paperwork may add time beyond reading.');
  }
  if (parts.length === 1) {
    parts.push('A short review of the confirmed lines may be enough unless you contact the sender.');
  }
  return parts.join(' ');
}

function buildActionCosts(costWarnings: string[], contradictions: string[]): string[] {
  const items = [...costWarnings];
  if (contradictions.length > 0) {
    items.push('Conflicting instructions may need clarification before acting.');
  }
  if (items.length === 0) {
    items.push('No extra charges are spelled out beyond what the cost lines show.');
  }
  return items;
}

function buildUncertainty(costMissing: boolean, decisionUnknowns: number, incomplete: boolean): string[] {
  const notes: string[] = [];
  if (incomplete) {
    notes.push('The contract copy is incomplete.');
  }
  if (costMissing) {
    notes.push('Some cost lines have no amount in the text.');
  }
  if (decisionUnknowns > 0) {
    notes.push(`${decisionUnknowns} comparison cell${decisionUnknowns === 1 ? '' : 's'} are not stated.`);
  }
  if (notes.length === 0) {
    notes.push('Figures shown are taken from the text only — verify against the original.');
  }
  return notes;
}

function pickVerdict(input: {
  incomplete: boolean;
  costMissing: boolean;
  committed: number | null;
  equalOptions: boolean;
  optionCount: number;
  noticeConflicts: boolean;
}): WorthVerdictId {
  if (input.incomplete || (input.costMissing && input.optionCount < 2)) {
    return 'insufficient-information';
  }
  if (input.equalOptions) {
    return 'limited-benefit';
  }
  if (input.committed !== null && input.committed < 40 && !input.noticeConflicts) {
    return 'limited-benefit';
  }
  if (input.optionCount >= 2 || input.committed !== null) {
    return 'worth-considering';
  }
  return 'insufficient-information';
}

function buildNextActions(verdict: WorthVerdictId, hasCrosscheck: boolean): string[] {
  const actions = ['Open TrueCost to confirm committed amounts.', 'Open Decision if multiple options are written down.'];
  if (hasCrosscheck) {
    actions.push('Crosscheck against another document on this device when you have a quote and bill.');
  }
  if (verdict === 'insufficient-information') {
    actions.unshift('Ask the sender for missing amounts before weighing effort.');
  }
  return actions;
}

export function buildWorthAssessment(
  context: DocumentContext,
  priorities: PrioritySelection = defaultPriorities(),
): WorthAssessment {
  const cost = computeTrueCost(context);
  const decision = buildDecisionComparison(context, priorities);
  const protect = identifyClauses(context);
  const incomplete = isIncompleteContract(context.text);
  const costMissing = cost.lines.some((line) => line.amount === null);
  const noticeCount = (context.text.match(/\d+\s+days?'?\s+notice/gi) ?? []).length;
  const committed = parseAmountTotal(cost.committedTotal);
  const verdict = pickVerdict({
    incomplete,
    costMissing,
    committed,
    equalOptions: decision.equalAlternatives,
    optionCount: decision.options.length,
    noticeConflicts: protect.contradictions.some((item) => /notice/i.test(item)),
  });
  const copy = VERDICT_COPY[verdict];

  const financialBenefit =
    committed !== null
      ? `Committed total (deterministic): ${cost.committedTotal}. Estimated 12-month: ${cost.estimatedFutureTotal}.`
      : cost.lines.some((line) => line.amount)
        ? `Partial totals: committed ${cost.committedTotal}; estimated 12-month ${cost.estimatedFutureTotal}.`
        : null;

  const alternatives = [
    ...cost.alternatives.map((item) => `${item.label}: ${item.currency ?? ''}${item.monthlyCommitted}/month (fixture).`),
    ...decision.options.map((option) => `Written option: ${option.label}`),
  ].slice(0, 6);

  return {
    verdict,
    verdictTitle: copy.title,
    verdictSummary: copy.summary,
    financialBenefit,
    effortEstimate: buildEffortEstimate(context, noticeCount, decision.options.length),
    actionCosts: buildActionCosts(cost.warnings, protect.contradictions),
    uncertaintyNotes: buildUncertainty(costMissing, decision.unknowns.length, incomplete),
    alternatives,
    nextActions: buildNextActions(verdict, /\bquote\b|\binvoice\b/i.test(context.text)),
    boundary: ADVICE_BOUNDARY,
  };
}

export function worthAssessmentSummary(assessment: WorthAssessment): string {
  return [
    `${assessment.verdictTitle}: ${assessment.verdictSummary}`,
    assessment.financialBenefit,
    `Effort (estimate): ${assessment.effortEstimate}`,
    ...assessment.actionCosts.map((line) => `Cost: ${line}`),
    ...assessment.uncertaintyNotes.map((line) => `Uncertainty: ${line}`),
    ...assessment.alternatives.map((line) => `Alternative: ${line}`),
    ...assessment.nextActions.map((line) => `Next: ${line}`),
    assessment.boundary,
  ]
    .filter(Boolean)
    .join('\n');
}