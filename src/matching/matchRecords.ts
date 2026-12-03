import { normaliseAccount, normaliseName, normalisePeriod } from '@/matching/normalise';
import type { MatchSuggestion, RecordSnapshot } from '@/matching/types';

export function suggestMatches(records: RecordSnapshot[]): MatchSuggestion[] {
  const suggestions: MatchSuggestion[] = [];
  for (let index = 0; index < records.length; index += 1) {
    for (let other = index + 1; other < records.length; other += 1) {
      const left = records[index];
      const right = records[other];
      if (!left || !right) {
        continue;
      }
      const suggestion = suggestMatch(left, right);
      if (suggestion) {
        suggestions.push(suggestion);
      }
    }
  }
  return suggestions;
}

export function suggestMatch(left: RecordSnapshot, right: RecordSnapshot): MatchSuggestion | null {
  if (left.documentId === right.documentId) {
    return null;
  }
  if (left.contentHash !== '' && left.contentHash === right.contentHash) {
    return {
      documentId: left.documentId,
      otherDocumentId: right.documentId,
      kind: 'exact-duplicate',
      reasons: ['The content hash is the same.'],
    };
  }

  const leftOrg = normaliseName(left.organisationName);
  const rightOrg = normaliseName(right.organisationName);
  if (leftOrg && rightOrg && leftOrg !== rightOrg) {
    return null;
  }
  if (left.documentType !== 'unknown' && right.documentType !== 'unknown' && left.documentType !== right.documentType) {
    return null;
  }

  const leftAccount = normaliseAccount(left.accountReference);
  const rightAccount = normaliseAccount(right.accountReference);
  if (leftAccount && rightAccount && leftAccount !== rightAccount) {
    return null;
  }
  if (!leftOrg || !rightOrg || !leftAccount || !rightAccount || leftAccount !== rightAccount) {
    return null;
  }
  if (left.documentType === 'unknown' || right.documentType === 'unknown') {
    return null;
  }

  const reasons = [
    `Both are linked to ${left.organisationName}.`,
    `Both use account ${leftAccount}.`,
    `Both are ${left.documentType} records.`,
  ];
  const leftPeriod = normalisePeriod(left.billingPeriod);
  const rightPeriod = normalisePeriod(right.billingPeriod);
  if (leftPeriod && rightPeriod) {
    reasons.push(
      leftPeriod === rightPeriod
        ? `Both use billing period ${leftPeriod}.`
        : `The billing periods are ${leftPeriod} and ${rightPeriod}.`,
    );
  }

  return {
    documentId: left.documentId,
    otherDocumentId: right.documentId,
    kind: 'possible-related',
    reasons,
  };
}
