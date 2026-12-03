import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { answerSourceQuestion, buildAskQuestions } from '@/contextual/ask';
import { moneyAdd, prorateMonth } from '@/contextual/money';
import { buildReplyDraft } from '@/contextual/reply';
import { applyUserCostValue, computeTrueCost } from '@/contextual/trueCost';
import type { DocumentContext } from '@/contextual/types';
import {
  CONFLICTING_UTILITY_DOC,
  LEASE_COST_DOC,
  PARTIAL_MONTH_DOC,
  SUBSCRIPTION_DOC,
} from '@/fixtures/contextualDocuments';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';

function ctx(fixture: { id: string; title: string; text: string }): DocumentContext {
  return {
    documentId: fixture.id,
    title: fixture.title,
    text: fixture.text,
    facts: [],
    evidence: [],
  };
}

describe('contextual money', () => {
  it('adds decimals without float drift', () => {
    assert.equal(moneyAdd('0.1', '0.2'), '0.3');
    assert.equal(moneyAdd('12.99', '7.99'), '20.98');
  });

  it('prorates partial months deterministically', () => {
    const value = prorateMonth('29.00', 14, 31);
    assert.ok(parseFloat(value) > 12 && parseFloat(value) < 14);
  });
});

describe('reply tool', () => {
  it('highlights missing information instead of inventing it', () => {
    const draft = buildReplyDraft(ctx(LEASE_COST_DOC), 'neutral', 'request-info');
    assert.match(draft.body, /not been sent/i);
    assert.ok(draft.missing.length > 0);
    assert.doesNotMatch(draft.body, /£999/);
  });
});

describe('ask tool', () => {
  it('returns not found for unrelated follow-ups', () => {
    const answer = answerSourceQuestion(ctx(SUBSCRIPTION_DOC), 'zeppelin maintenance schedule');
    assert.equal(answer.kind, 'not-found');
    assert.equal(answer.text, 'not found in the document');
  });

  it('surfaces questions for unclear or missing terms', () => {
    const questions = buildAskQuestions(ctx(CONFLICTING_UTILITY_DOC));
    assert.ok(questions.some((item) => /variable|missing/i.test(item.reason)));
  });
});

describe('truecost tool', () => {
  it('separates introductory, recurring, and one-off lines', () => {
    const result = computeTrueCost(ctx(SUBSCRIPTION_DOC));
    assert.ok(result.lines.some((line) => line.kind === 'introductory'));
    assert.ok(result.lines.some((line) => line.kind === 'one-off'));
  });

  it('flags currency conflicts', () => {
    const result = computeTrueCost(ctx(CONFLICTING_UTILITY_DOC));
    assert.equal(result.currencyConflict, true);
    assert.ok(result.warnings.length > 0);
  });

  it('accepts user-entered missing prices', () => {
    let lines = computeTrueCost(ctx(LEASE_COST_DOC)).lines;
    const target = lines.find((line) => line.amount === null);
    assert.ok(target);
    lines = applyUserCostValue(lines, target!.id, '62.50', '£');
    const updated = computeTrueCost(ctx(LEASE_COST_DOC), { userLines: lines });
    assert.ok(updated.lines.find((line) => line.id === target!.id && line.userSupplied));
  });

  it('includes partial-month breakdown when pro-rata appears', () => {
    const result = computeTrueCost(ctx(PARTIAL_MONTH_DOC));
    assert.ok(result.breakdown.some((line) => /pro-rated/i.test(line.label)));
  });

  it('lists alternatives only when compare entitlement is enabled', () => {
    const allowed = computeTrueCost(ctx(SUBSCRIPTION_DOC), { compareAlternatives: true });
    assert.ok(allowed.alternatives.length > 0);
    const snapshot = readEntitlementFixture('free');
    assert.equal(isFeatureEnabled(snapshot, 'truecost.compare'), false);
  });
});