import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hasProfessionalClaim } from '@/advice/boundary';
import type { DocumentContext } from '@/contextual/types';
import {
  CONTRADICTORY_CONTRACT_DOC,
  INCOMPLETE_CONTRACT_DOC,
  SUBSCRIPTION_DOC,
  EQUAL_OPTIONS_DOC,
} from '@/fixtures/contextualDocuments';

import { buildExitAssessment, exitAssessmentSummary } from '@/journeys/exit';
import { buildWorthAssessment, worthAssessmentSummary } from '@/journeys/worth';

function ctx(fixture: { id: string; title: string; text: string }): DocumentContext {
  return {
    documentId: fixture.id,
    title: fixture.title,
    text: fixture.text,
    facts: [],
    evidence: [],
  };
}

describe('exit journey', () => {
  it('documents a cancellation route on a complete subscription letter', () => {
    const assessment = buildExitAssessment(ctx(SUBSCRIPTION_DOC));
    assert.equal(assessment.exitRouteStatus, 'documented');
    assert.ok(assessment.sections.some((section) => section.id === 'notice'));
    assert.match(assessment.disclaimer, /does not guarantee/i);
    assert.equal(hasProfessionalClaim(exitAssessmentSummary(assessment)), false);
  });

  it('marks exit route unclear on contradictory copies', () => {
    const assessment = buildExitAssessment(ctx(CONTRADICTORY_CONTRACT_DOC));
    assert.equal(assessment.exitRouteStatus, 'unclear');
    assert.ok(assessment.contradictions.length > 0);
    assert.match(assessment.contractualNote, /legal rights/i);
  });

  it('flags missing information on incomplete contracts', () => {
    const assessment = buildExitAssessment(ctx(INCOMPLETE_CONTRACT_DOC));
    assert.ok(assessment.sections.some((section) => section.id === 'missing'));
  });
});

describe('worth journey', () => {
  it('uses deterministic cost totals and labels effort as an estimate', () => {
    const assessment = buildWorthAssessment(ctx(SUBSCRIPTION_DOC));
    assert.ok(assessment.financialBenefit?.includes('Committed total'));
    assert.match(assessment.effortEstimate, /Estimate/i);
    assert.equal(hasProfessionalClaim(worthAssessmentSummary(assessment)), false);
  });

  it('reports insufficient information when amounts and options are missing', () => {
    const assessment = buildWorthAssessment(ctx(INCOMPLETE_CONTRACT_DOC));
    assert.equal(assessment.verdict, 'insufficient-information');
  });

  it('does not invent a probability of success', () => {
    const summary = worthAssessmentSummary(buildWorthAssessment(ctx(EQUAL_OPTIONS_DOC)));
    assert.doesNotMatch(summary, /%\s*(success|chance)|probability/i);
  });
});