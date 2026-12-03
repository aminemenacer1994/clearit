import { collapse, normaliseFactValue, normalisePeriod } from '@/matching/normalise';
import type { ChangeReport, FactRole, MaterialChange, PeriodRelation, RecordSnapshot, SnapshotFact } from '@/matching/types';

const ROLES: FactRole[] = ['period-total', 'fee', 'rate', 'renewal', 'obligation', 'condition', 'other-date'];

export function detectChanges(previous: RecordSnapshot, current: RecordSnapshot): ChangeReport {
  const period = comparePeriods(previous.billingPeriod, current.billingPeriod);
  const changes: MaterialChange[] = [];

  for (const role of ROLES) {
    const before = previous.facts.filter((fact) => fact.role === role);
    const after = current.facts.filter((fact) => fact.role === role);
    if (role === 'period-total' && period === 'different') {
      if (before.length > 0 || after.length > 0) {
        changes.push({
          key: 'price:period-total',
          kind: 'not-compared',
          role,
          factType: 'price',
          previousText: before[0]?.valueText ?? null,
          currentText: after[0]?.valueText ?? null,
          previousNormalised: before[0] ? normaliseFactValue(role, before[0].valueText) : null,
          currentNormalised: after[0] ? normaliseFactValue(role, after[0].valueText) : null,
          material: false,
          reason: 'These totals belong to different billing periods, so they are not treated as a price change.',
          userCorrected: after.some((fact) => fact.userCorrected) || before.some((fact) => fact.userCorrected),
        });
      }
      continue;
    }
    alignRole(role, before, after, changes);
  }

  return {
    period,
    changes,
    fingerprint: fingerprint(changes),
  };
}

export function comparePeriods(previous: string | null, current: string | null): PeriodRelation {
  const left = normalisePeriod(previous);
  const right = normalisePeriod(current);
  if (!left || !right) {
    return 'unknown';
  }
  return left === right ? 'same' : 'different';
}

export function fingerprint(changes: MaterialChange[]): string {
  const body = changes
    .filter((change) => change.material)
    .map((change) =>
      [change.kind, change.key, change.previousNormalised ?? '', change.currentNormalised ?? ''].join('|'),
    )
    .sort()
    .join('\n');
  let hash = 2166136261;
  for (let index = 0; index < body.length; index += 1) {
    hash ^= body.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function alignRole(role: FactRole, before: SnapshotFact[], after: SnapshotFact[], changes: MaterialChange[]): void {
  const previousFact = before[0];
  const currentFact = after[0];
  if (before.length === 1 && after.length === 1 && previousFact && currentFact) {
    const change = comparePair(role, previousFact, currentFact);
    if (change) {
      changes.push(change);
    }
    return;
  }

  const remaining = [...after];
  for (const fact of before) {
    const normalised = normaliseFactValue(role, fact.valueText) ?? collapse(fact.valueText);
    const index = remaining.findIndex((candidate) => {
      const candidateNormalised = normaliseFactValue(role, candidate.valueText) ?? collapse(candidate.valueText);
      return candidateNormalised === normalised;
    });
    if (index >= 0) {
      remaining.splice(index, 1);
      continue;
    }
    changes.push(missingOrAdded('missing', role, fact, null));
  }
  for (const fact of remaining) {
    changes.push(missingOrAdded('added', role, null, fact));
  }
}

function comparePair(role: FactRole, previous: SnapshotFact, current: SnapshotFact): MaterialChange | null {
  const previousNormalised = normaliseFactValue(role, previous.valueText);
  const currentNormalised = normaliseFactValue(role, current.valueText);
  if ((role === 'renewal' || role === 'other-date') && (!previousNormalised || !currentNormalised)) {
    return {
      key: `${role}:pair`,
      kind: 'not-compared',
      role,
      factType: current.factType,
      previousText: previous.valueText,
      currentText: current.valueText,
      previousNormalised,
      currentNormalised,
      material: false,
      reason: 'One of the dates is ambiguous, so it was not converted to a different calendar day.',
      userCorrected: current.userCorrected,
    };
  }
  const previousKey = previousNormalised ?? collapse(previous.valueText);
  const currentKey = currentNormalised ?? collapse(current.valueText);
  if (previousKey === currentKey) {
    return null;
  }
  const currencyMismatch =
    (role === 'period-total' || role === 'fee' || role === 'rate') &&
    previousNormalised !== null &&
    currentNormalised !== null &&
    previousNormalised.split(':')[0] !== currentNormalised.split(':')[0];

  return {
    key: `${role}:pair`,
    kind: 'changed',
    role,
    factType: current.factType,
    previousText: previous.valueText,
    currentText: current.valueText,
    previousNormalised,
    currentNormalised,
    material: true,
    reason: current.userCorrected
      ? 'The current value includes a correction you saved on this device.'
      : currencyMismatch
        ? 'The currencies are different, so the amounts were not treated as the same.'
        : 'The recorded value differs from the previous version.',
    userCorrected: current.userCorrected,
  };
}

function missingOrAdded(
  kind: 'missing' | 'added',
  role: FactRole,
  previous: SnapshotFact | null,
  current: SnapshotFact | null,
): MaterialChange {
  const fact = (current ?? previous) as SnapshotFact;
  return {
    key: `${role}:${kind}:${collapse(fact.valueText)}`,
    kind,
    role,
    factType: fact.factType,
    previousText: previous?.valueText ?? null,
    currentText: current?.valueText ?? null,
    previousNormalised: previous ? normaliseFactValue(role, previous.valueText) : null,
    currentNormalised: current ? normaliseFactValue(role, current.valueText) : null,
    material: true,
    reason:
      kind === 'missing'
        ? 'This was recorded on the previous version and is absent from the current one. No replacement value was invented.'
        : 'This is recorded on the current version and was absent before.',
    userCorrected: current?.userCorrected === true,
  };
}
