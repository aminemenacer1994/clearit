import type { DocumentContext, ReplyDraft, ReplyIntent, ReplyTone } from '@/contextual/types';

const toneOpenings: Record<ReplyTone, string> = {
  concise: 'Hello,',
  neutral: 'Hello,',
  firm: 'To whom it may concern,',
};

const intentPhrases: Record<ReplyIntent, string> = {
  confirm: 'I am writing to confirm the following based on my records.',
  dispute: 'I am writing to dispute or clarify the following points.',
  'request-info': 'I am writing to request the missing information listed below.',
  acknowledge: 'I am writing to acknowledge receipt and note the following.',
};

function findMissing(context: DocumentContext): ReplyDraft['missing'] {
  const missing: ReplyDraft['missing'] = [];
  if (!/\b\d{1,2}\s+\w+\s+20\d{2}\b/.test(context.text) && !context.facts.some((f) => f.factType === 'date')) {
    missing.push({
      id: 'date-gap',
      label: 'Effective date',
      reason: 'No full calendar date appears in the selected record.',
    });
  }
  if (!/(£|\$|€)\s*\d/.test(context.text) && !context.facts.some((f) => f.factType === 'price')) {
    missing.push({
      id: 'amount-gap',
      label: 'Amount',
      reason: 'No currency amount is visible in the selected text.',
    });
  }
  if (/not stated|not shown|not available|see website/i.test(context.text)) {
    missing.push({
      id: 'omitted',
      label: 'Terms referenced elsewhere',
      reason: 'The document points to information that is not included here.',
    });
  }
  return missing;
}

export function buildReplyDraft(
  context: DocumentContext,
  tone: ReplyTone,
  intent: ReplyIntent,
): ReplyDraft {
  const missing = findMissing(context);
  const evidence = context.evidence.slice(0, 3);
  const focus = context.focusSummary
    ? `Regarding “${context.focusHeading ?? 'this point'}”: ${context.focusSummary}`
    : `Regarding “${context.title}”.`;

  const evidenceLines = evidence.length
    ? evidence.map((item) => `• ${item.label}: “${item.excerpt}”`).join('\n')
    : '• No linked evidence excerpts are attached to this selection.';

  const missingBlock = missing.length
    ? `\n\nInformation I could not verify in the document:\n${missing.map((item) => `• [${item.label}] — ${item.reason}`).join('\n')}`
    : '';

  const closing =
    tone === 'concise'
      ? 'Please reply in writing. I will not act until I receive your response.'
      : 'Please respond in writing at your earliest convenience. I am not authorising any payment or change until this is confirmed.';

  const body = `${toneOpenings[tone]}

${intentPhrases[intent]}

${focus}

Grounded points from my record:
${evidenceLines}${missingBlock}

${closing}

(This draft was prepared for my review. It has not been sent.)`;

  return {
    body,
    tone,
    intent,
    evidence,
    missing,
    assumptions: ['Message will only be sent when I choose to share it.'],
  };
}