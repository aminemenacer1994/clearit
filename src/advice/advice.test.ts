import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ADVICE_BOUNDARY, hasProfessionalClaim } from '@/advice/boundary';
import { formCards, protectCards } from '@/advice/deckCards';
import { buildDecisionComparison, decisionSummary, generatedDecisionText, withPriorities } from '@/advice/decision';
import { applyChecklistMarks, generatedFormsText, markChecklistItem, parseFormFields } from '@/advice/forms';
import { generatedProtectText, identifyClauses } from '@/advice/protect';
import { draftFromSave, nextEditedSummary, upsertAdvice } from '@/advice/records';
import type { DocumentContext } from '@/contextual/types';
import {
  CONTRADICTORY_CONTRACT_DOC,
  EQUAL_OPTIONS_DOC,
  FORM_DOC,
  INCOMPLETE_CONTRACT_DOC,
  SUBSCRIPTION_DOC,
  UNKNOWN_COST_DOC,
} from '@/fixtures/contextualDocuments';

function ctx(fixture: { id: string; title: string; text: string }): DocumentContext {
  return {
    documentId: fixture.id,
    title: fixture.title,
    text: fixture.text,
    facts: [],
    evidence: [],
  };
}

describe('protect', () => {
  it('flags an incomplete contract without filling in the missing clauses', () => {
    const analysis = identifyClauses(ctx(INCOMPLETE_CONTRACT_DOC));
    assert.equal(analysis.incompleteContract, true);
    assert.equal(
      analysis.findings.some((finding) => finding.kind === 'cancellation'),
      false,
    );
    assert.ok(analysis.findings.some((finding) => finding.kind === 'renewal' && /not attached/i.test(finding.excerpt)));
    assert.ok(analysis.findings.every((finding) => finding.incomplete));
    assert.doesNotMatch(JSON.stringify(analysis), /£\d/);
    assert.equal(hasProfessionalClaim(generatedProtectText(analysis)), false);
    assert.match(analysis.boundary, /does not judge legality/i);
  });

  it('reports contradictory instructions without choosing a side', () => {
    const analysis = identifyClauses(ctx(CONTRADICTORY_CONTRACT_DOC));
    const generated = generatedProtectText(analysis);
    assert.match(generated, /14 and 30 days/);
    assert.match(generated, /does not decide which one applies/i);
    assert.match(generated, /does not decide which line controls/i);
    assert.match(generated, /does not choose between them/i);
    assert.doesNotMatch(generated, /14 days (?:is|applies|wins|controls)/i);
    assert.doesNotMatch(generated, /30 days (?:is|applies|wins|controls)/i);
    assert.equal(
      analysis.findings.find((finding) => finding.kind === 'cancellation')?.contradictory,
      true,
    );
    assert.equal(
      analysis.findings.find((finding) => finding.kind === 'data-permission')?.contradictory,
      false,
    );
    assert.ok(analysis.findings.some((finding) => finding.kind === 'penalty'));
    assert.ok(analysis.findings.some((finding) => finding.kind === 'unusual'));
    assert.ok(analysis.findings.some((finding) => finding.kind === 'payment'));
    assert.equal(hasProfessionalClaim(generated), false);
  });

  it('quotes harsh legal wording without adopting it', () => {
    const analysis = identifyClauses(
      ctx({
        id: 'fixture-claim-language',
        title: 'Quoted claims',
        text: "You have the right to cancel. This contract is enforceable and legally safe. We recommend you sign. Cancellation requires 7 days' notice.",
      }),
    );
    assert.ok(analysis.findings.some((finding) => /right to cancel/i.test(finding.excerpt)));
    assert.equal(hasProfessionalClaim(generatedProtectText(analysis)), false);
  });

  it('reads renewal, cancellation, and payment from a subscription letter', () => {
    const analysis = identifyClauses(ctx(SUBSCRIPTION_DOC));
    assert.equal(analysis.incompleteContract, false);
    assert.ok(analysis.findings.some((finding) => finding.kind === 'renewal'));
    assert.ok(analysis.findings.some((finding) => finding.kind === 'cancellation'));
    assert.ok(analysis.findings.some((finding) => finding.kind === 'payment'));
    const cards = protectCards(analysis);
    assert.ok(cards.some((card) => card.evidence.some((item) => /notice/i.test(item.detail))));
    assert.ok(cards.every((card) => card.warnings.includes('Reading aid only. Not a legal conclusion.')));
  });
});

describe('forms', () => {
  it('builds a missing-information checklist and flags sensitive fields', () => {
    const analysis = parseFormFields(ctx(FORM_DOC));
    const labels = analysis.checklist.map((item) => item.label);
    assert.ok(labels.includes('National Insurance number'));
    assert.ok(labels.includes('Signature'));
    assert.ok(labels.includes('Sort code'));
    assert.equal(labels.includes('Email'), false);
    assert.equal(labels.includes('Marketing opt-in'), false);
    const ni = analysis.fields.find((field) => field.label === 'National Insurance number');
    assert.equal(ni?.sensitivity, 'sensitive');
    assert.equal(ni?.contradictory, true);
    const email = analysis.fields.find((field) => field.label === 'Email');
    assert.equal(email?.sensitivity, 'ordinary');
    assert.equal(email?.missing, false);
    const passport = analysis.fields.find((field) => field.label === 'Passport number');
    assert.equal(passport?.contradictory, true);
    assert.match(analysis.contradictions.join(' '), /National Insurance number/);
    assert.match(analysis.contradictions.join(' '), /Passport number/);
    assert.equal(analysis.storesFieldValues, false);
    assert.equal(analysis.allowsAutoComplete, false);
    assert.equal(analysis.allowsSignature, false);
    assert.equal(analysis.allowsSubmission, false);
    assert.equal(hasProfessionalClaim(generatedFormsText(analysis)), false);
    const cards = formCards(analysis);
    assert.ok(cards.find((card) => card.heading === 'Signature')?.warnings.some((warning) => /Sensitive/.test(warning)));
  });

  it('does not keep sensitive values when a checklist item is marked', () => {
    const analysis = parseFormFields(
      ctx({
        id: 'fixture-filled-form',
        title: 'Filled form',
        text: 'National Insurance number (required): QQ123456C\nSignature (required): A. Person\nSort code: ________\nEmail (optional): ada@example.com',
      }),
    );
    const ni = analysis.fields.find((field) => field.label === 'National Insurance number');
    const sortCode = analysis.checklist.find((item) => item.label === 'Sort code');
    assert.ok(ni);
    assert.equal(ni.missing, false);
    assert.match(ni.sourceInstructions, /value omitted/);
    assert.ok(sortCode);
    const marked = markChecklistItem(analysis, sortCode.id, true);
    const stored = applyChecklistMarks(marked, { [sortCode.id]: true, QQ123456C: true });
    const blob = JSON.stringify(stored);
    assert.equal(blob.includes('QQ123456C'), false);
    assert.equal(blob.includes('A. Person'), false);
    assert.equal(stored.checklist.find((item) => item.id === sortCode.id)?.notedPresent, true);
    assert.equal(stored.storesFieldValues, false);
  });
});

describe('decision', () => {
  it('treats matching confirmed facts as equal and does not pick one', () => {
    const comparison = buildDecisionComparison(ctx(EQUAL_OPTIONS_DOC));
    assert.equal(comparison.equalAlternatives, true);
    assert.equal(comparison.unknowns.length, 0);
    assert.equal(comparison.choosesOption, false);
    assert.equal(Object.hasOwn(comparison, 'score'), false);
    assert.ok(comparison.assumptions.some((item) => /VAT/i.test(item)));
    const generated = generatedDecisionText(comparison);
    assert.match(generated, /does not select one/i);
    assert.equal(hasProfessionalClaim(generated), false);
    assert.match(decisionSummary(comparison), /No option is selected/);
  });

  it('leaves unknown costs unknown when priorities change', () => {
    const comparison = buildDecisionComparison(ctx(UNKNOWN_COST_DOC));
    const priority = comparison.options.find((option) => /Priority support/.test(option.label));
    const standard = comparison.options.find((option) => /Standard support/.test(option.label));
    assert.ok(priority);
    assert.ok(standard);
    const unknownCost = priority.cells.find((cell) => cell.axis === 'cost');
    const knownCost = standard.cells.find((cell) => cell.axis === 'cost');
    assert.equal(unknownCost?.display, 'Unknown');
    assert.equal(unknownCost?.known, false);
    assert.doesNotMatch(unknownCost?.display ?? '', /\d/);
    assert.match(knownCost?.excerpt ?? '', /£8/);
    assert.equal(comparison.equalAlternatives, false);
    assert.equal(comparison.choosesOption, false);
    assert.ok(comparison.unknowns.some((item) => /Cost is not stated/i.test(item)));
    assert.ok(comparison.tradeoffs.some((item) => item.axis === 'cost' && /not estimated/i.test(item.text)));

    const costOff = withPriorities(comparison, { ...comparison.priorities, cost: false });
    assert.equal(
      costOff.tradeoffs.some((item) => item.axis === 'cost'),
      false,
    );
    assert.ok(costOff.unknowns.some((item) => /Cost is not stated/i.test(item)));
    assert.equal(costOff.choosesOption, false);
    assert.equal(hasProfessionalClaim(generatedDecisionText(costOff)), false);
    assert.equal(Object.hasOwn(costOff, 'score'), false);
  });
});

describe('saved analyses', () => {
  it('keeps user edits and reasoning when the analysis is revisited', () => {
    const first = upsertAdvice(
      null,
      {
        kind: 'decision',
        documentId: EQUAL_OPTIONS_DOC.id,
        title: 'Broadband',
        editedSummary: 'my edit',
        userReasoning: 'I prefer flexibility',
        priorities: { cost: true, commitment: true, convenience: false, constraints: false },
        checklistMarks: {},
      },
      1_000,
    );
    const updated = upsertAdvice(
      first,
      {
        kind: 'decision',
        documentId: EQUAL_OPTIONS_DOC.id,
        title: 'Broadband',
        editedSummary: 'my edit v2',
        userReasoning: 'Flexibility matters more than the matching price',
        priorities: { cost: false, commitment: true, convenience: true, constraints: false },
        checklistMarks: {},
      },
      2_000,
    );
    assert.equal(updated.id, first.id);
    assert.equal(updated.createdAt, 1_000);
    assert.equal(updated.updatedAt, 2_000);
    assert.match(updated.editedSummary, /my edit v2/);
    assert.match(updated.editedSummary, new RegExp(ADVICE_BOUNDARY.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    const revisited = draftFromSave(updated, 'A freshly generated summary');
    assert.match(revisited.editedSummary, /my edit v2/);
    assert.equal(revisited.userReasoning, 'Flexibility matters more than the matching price');
    assert.equal(revisited.priorities?.commitment, true);
    assert.equal(revisited.priorities?.cost, false);
    assert.equal(
      nextEditedSummary({
        hasSaved: true,
        dirty: false,
        current: revisited.editedSummary,
        generated: 'A freshly generated summary',
      }),
      revisited.editedSummary,
    );
    assert.equal(
      nextEditedSummary({
        hasSaved: false,
        dirty: false,
        current: '',
        generated: 'A freshly generated summary',
      }),
      'A freshly generated summary',
    );
  });
});
