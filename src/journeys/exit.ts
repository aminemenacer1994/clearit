import { ADVICE_BOUNDARY } from '@/advice/boundary';
import { identifyClauses, isIncompleteContract } from '@/advice/protect';
import type { ClauseFinding } from '@/advice/types';
import type { DocumentContext, GroundedEvidence } from '@/contextual/types';

import type { ExitAssessment, ExitRouteStatus, ExitSection } from '@/journeys/types';

export const EXIT_DISCLAIMER =
  'This restates wording from your copy. It does not guarantee you can exit, obtain a refund, or cancel. Nothing here creates rights beyond what is written.';

export const EXIT_CONTRACTUAL_NOTE =
  'Contractual wording is quoted from your document. Possible legal rights outside the text are not assessed here.';

function evidenceForExcerpt(context: DocumentContext, excerpt: string, label: string): GroundedEvidence[] {
  const hit = context.evidence.find((item) => excerpt.includes(item.excerpt) || item.excerpt.includes(excerpt.slice(0, 24)));
  if (hit) {
    return [hit];
  }
  return [{ id: `excerpt-${label}`, label, excerpt }];
}

function noticeLines(text: string): string[] {
  const matches = text.match(/[^\n]*\d+\s+days?'?\s+notice[^\n]*/gi) ?? [];
  return [...new Set(matches.map((line) => line.trim()))];
}

function deadlineLines(text: string): string[] {
  const matches =
    text.match(
      /[^\n]*(?:ends on|end date|due|deadline|by \d{1,2}[\/\-.]\d{1,2}|before the next)[^\n]*/gi,
    ) ?? [];
  return [...new Set(matches.map((line) => line.trim()).filter((line) => line.length > 8))].slice(0, 6);
}

function missingLines(text: string): string[] {
  const matches =
    text.match(/[^\n]*(?:not stated|not shown|not included|not attached|unknown|to be confirmed)[^\n]*/gi) ?? [];
  return [...new Set(matches.map((line) => line.trim()))].slice(0, 8);
}

function alternativeLines(text: string): string[] {
  const matches = text.match(/[^\n]*(?:alternative|instead of|or you may|opt out|downgrade)[^\n]*/gi) ?? [];
  return [...new Set(matches.map((line) => line.trim()))].slice(0, 5);
}

function feeFindings(findings: ClauseFinding[]): ClauseFinding[] {
  return findings.filter((item) => item.kind === 'penalty' || item.kind === 'payment');
}

function cancellationFindings(findings: ClauseFinding[]): ClauseFinding[] {
  return findings.filter((item) => item.kind === 'cancellation' || item.kind === 'renewal');
}

function commitmentSummary(findings: ClauseFinding[], text: string): string {
  const renewal = findings.filter((item) => item.kind === 'renewal');
  const payment = findings.filter((item) => item.kind === 'payment');
  const parts: string[] = [];
  if (renewal.length > 0) {
    parts.push(`Renewal or term: ${renewal[0]?.excerpt ?? 'mentioned in the text.'}`);
  }
  if (payment.length > 0) {
    parts.push(`Payment: ${payment[0]?.excerpt ?? 'amounts appear in the text.'}`);
  }
  if (parts.length === 0) {
    const head = text.split('\n').find((line) => line.trim().length > 12)?.trim();
    return head ? `The copy opens with: ${head}` : 'No clear commitment heading was found in this copy.';
  }
  return parts.join(' ');
}

function exitRouteStatus(findings: ClauseFinding[], incomplete: boolean): ExitRouteStatus {
  const cancel = findings.some((item) => item.kind === 'cancellation');
  if (!cancel) {
    return 'not-found';
  }
  if (incomplete) {
    return 'unclear';
  }
  const contradictory = findings.some((item) => item.kind === 'cancellation' && item.contradictory);
  return contradictory ? 'unclear' : 'documented';
}

function sectionFromFinding(
  context: DocumentContext,
  id: ExitSection['id'],
  title: string,
  finding: ClauseFinding,
): ExitSection {
  return {
    id,
    title,
    body: `${finding.meaning} ${finding.personalImpact}`,
    contractual: true,
    evidence: evidenceForExcerpt(context, finding.excerpt, finding.heading),
    uncertain: finding.incomplete || finding.contradictory,
  };
}

export function buildExitAssessment(context: DocumentContext): ExitAssessment {
  const protect = identifyClauses(context);
  const incomplete = isIncompleteContract(context.text);
  const status = exitRouteStatus(protect.findings, incomplete);
  const sections: ExitSection[] = [];

  sections.push({
    id: 'commitment',
    title: 'What you are committed to',
    body: commitmentSummary(protect.findings, context.text),
    contractual: true,
    evidence: protect.findings
      .filter((item) => item.kind === 'renewal' || item.kind === 'payment')
      .slice(0, 2)
      .map((item) => evidenceForExcerpt(context, item.excerpt, item.heading))
      .flat(),
    uncertain: incomplete,
  });

  const exitBody =
    status === 'documented'
      ? 'Cancellation or notice wording appears in this copy.'
      : status === 'unclear'
        ? 'Cancellation is mentioned but the copy is incomplete or contradictory.'
        : 'No cancellation or notice route was found in this copy.';
  sections.push({
    id: 'exit-route',
    title: 'Exit route in the text',
    body: exitBody,
    contractual: true,
    evidence: cancellationFindings(protect.findings)
      .slice(0, 3)
      .map((item) => evidenceForExcerpt(context, item.excerpt, item.heading))
      .flat(),
    uncertain: status !== 'documented',
  });

  for (const finding of cancellationFindings(protect.findings).slice(0, 3)) {
    sections.push(sectionFromFinding(context, 'cancellation', 'Cancellation conditions', finding));
  }

  const notices = noticeLines(context.text);
  if (notices.length > 0) {
    sections.push({
      id: 'notice',
      title: 'Notice periods',
      body: notices.join(' '),
      contractual: true,
      evidence: notices.map((line, index) => ({ id: `notice-${index}`, label: 'Notice', excerpt: line })),
      uncertain: protect.contradictions.some((item) => /notice/i.test(item)),
    });
  }

  const deadlines = deadlineLines(context.text);
  if (deadlines.length > 0) {
    sections.push({
      id: 'deadline',
      title: 'Deadlines and end dates',
      body: deadlines.join(' '),
      contractual: true,
      evidence: deadlines.map((line, index) => ({ id: `deadline-${index}`, label: 'Date', excerpt: line })),
      uncertain: /estimated|unless you renew/i.test(deadlines.join(' ')),
    });
  }

  for (const finding of feeFindings(protect.findings).slice(0, 4)) {
    sections.push(sectionFromFinding(context, 'fee', 'Potential fees', finding));
  }

  const alt = alternativeLines(context.text);
  if (alt.length > 0) {
    sections.push({
      id: 'alternative',
      title: 'Alternatives mentioned',
      body: alt.join(' '),
      contractual: true,
      evidence: alt.map((line, index) => ({ id: `alt-${index}`, label: 'Alternative', excerpt: line })),
      uncertain: false,
    });
  }

  const missing = missingLines(context.text);
  if (missing.length > 0 || incomplete) {
    sections.push({
      id: 'missing',
      title: 'Missing information',
      body: incomplete
        ? 'This copy looks incomplete. Missing clauses are not filled in.'
        : 'The text flags details that are not written here.',
      contractual: false,
      evidence: missing.map((line, index) => ({ id: `miss-${index}`, label: 'Gap', excerpt: line })),
      uncertain: true,
    });
  }

  return {
    commitmentSummary: commitmentSummary(protect.findings, context.text),
    exitRouteStatus: status,
    sections,
    contradictions: protect.contradictions,
    boundary: ADVICE_BOUNDARY,
    contractualNote: EXIT_CONTRACTUAL_NOTE,
    disclaimer: EXIT_DISCLAIMER,
  };
}

export function exitAssessmentSummary(assessment: ExitAssessment): string {
  const statusLabel =
    assessment.exitRouteStatus === 'documented'
      ? 'Exit route: documented in the text.'
      : assessment.exitRouteStatus === 'unclear'
        ? 'Exit route: unclear or conflicting in this copy.'
        : 'Exit route: not found in this copy.';
  return [
    statusLabel,
    assessment.commitmentSummary,
    ...assessment.sections.map((section) => `${section.title}: ${section.body}`),
    ...assessment.contradictions,
    assessment.contractualNote,
    assessment.disclaimer,
    assessment.boundary,
  ].join('\n');
}