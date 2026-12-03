import { normaliseFactValue } from '@/matching/normalise';
import type { ChangeReport, MatchKind, Opportunity, RecordSnapshot } from '@/matching/types';

export function opportunities(input: {
  kind: MatchKind | 'version-lineage';
  previous: RecordSnapshot;
  current: RecordSnapshot;
  report: ChangeReport;
}): Opportunity[] {
  const actions: Opportunity[] = [];
  if (input.current.facts.some((fact) => fact.role === 'renewal' && normaliseFactValue('renewal', fact.valueText))) {
    actions.push({
      id: 'check-renewal',
      text: 'Check this renewal date against the earlier document before you act on it.',
    });
  }

  if (input.kind === 'exact-duplicate') {
    actions.push({
      id: 'check-saved-copy',
      text: 'Check whether you already saved this document.',
    });
  } else if (input.report.period === 'same' && sameMoney(input.previous, input.current)) {
    actions.push({
      id: 'check-duplicate-charge',
      text: 'Check whether this charge was recorded twice before you pay it.',
    });
  }

  if (input.report.changes.some((change) => change.material && change.role === 'fee')) {
    actions.push({
      id: 'check-fee',
      text: 'Check the fee against the previous version before you agree to it.',
    });
  }

  if (
    input.report.changes.some(
      (change) => change.material && (change.role === 'condition' || change.role === 'obligation'),
    )
  ) {
    actions.push({
      id: 'compare-terms',
      text: 'Compare these conditions with the previous version before you rely on them.',
    });
  }

  return actions;
}

function sameMoney(previous: RecordSnapshot, current: RecordSnapshot): boolean {
  const before = previous.facts.find((fact) => fact.role === 'period-total');
  const after = current.facts.find((fact) => fact.role === 'period-total');
  if (!before || !after) {
    return false;
  }
  const left = normaliseFactValue('period-total', before.valueText);
  const right = normaliseFactValue('period-total', after.valueText);
  return left !== null && left === right;
}
