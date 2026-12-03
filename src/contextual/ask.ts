import type { AskAnswer, AskQuestion, DocumentContext } from '@/contextual/types';

function excerptAround(text: string, index: number, radius = 80): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

export function buildAskQuestions(context: DocumentContext): AskQuestion[] {
  const text = context.text;
  const questions: AskQuestion[] = [];

  if (/variable|estimated|per landlord discretion|see website/i.test(text)) {
    questions.push({
      id: 'q-variable',
      prompt: 'Which charges are fixed versus subject to change later?',
      reason: 'The document uses variable or estimated language.',
      evidence: context.evidence.filter((item) => /variable|estimated|website/i.test(item.excerpt)),
      uncertain: true,
    });
  }

  if (/\d+\s+days?'?\s+notice/i.test(text)) {
    const match = /\d+\s+days?'?\s+notice[\s\S]{0,60}/i.exec(text);
    questions.push({
      id: 'q-notice',
      prompt: 'How much notice is required, and from which date does it count?',
      reason: 'A notice period is mentioned.',
      evidence: match
        ? [{ id: 'notice', label: 'Notice clause', excerpt: match[0].trim() }]
        : [],
      uncertain: !match,
    });
  }

  if (/(introductory|thereafter|standard price)/i.test(text)) {
    questions.push({
      id: 'q-intro',
      prompt: 'When does the introductory rate end and what happens next?',
      reason: 'Introductory and follow-on pricing appear in the text.',
      evidence: context.evidence,
      uncertain: false,
    });
  }

  if (/not stated|not shown|not available/i.test(text)) {
    questions.push({
      id: 'q-gaps',
      prompt: 'What specific values are missing that I need from the sender?',
      reason: 'The document explicitly omits details.',
      evidence: [
        {
          id: 'gap',
          label: 'Missing detail flag',
          excerpt: text.match(/not stated|not shown|not available/i)?.[0] ?? 'not stated',
        },
      ],
      uncertain: true,
    });
  }

  if (questions.length === 0) {
    questions.push({
      id: 'q-deadlines',
      prompt: 'What deadlines or obligations apply to me under this record?',
      reason: 'No obvious gaps were flagged; checking obligations.',
      evidence: context.evidence.slice(0, 1),
      uncertain: true,
    });
  }

  return questions;
}

export function answerSourceQuestion(context: DocumentContext, question: string): AskAnswer {
  const trimmed = question.trim();
  if (!trimmed) {
    return { kind: 'not-found', text: 'not found in the document' };
  }

  const words = trimmed
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 3);
  const index = words
    .map((word) => context.text.toLowerCase().indexOf(word))
    .filter((value) => value >= 0)
    .sort((a, b) => a - b)[0];

  if (index === undefined) {
    return { kind: 'not-found', text: 'not found in the document' };
  }

  const excerpt = excerptAround(context.text, index);
  const uncertain = /estimated|variable|discretion|may/i.test(excerpt);
  return {
    kind: 'found',
    text: excerpt,
    uncertain,
    evidence: [
      {
        id: 'answer',
        label: 'Matched excerpt',
        excerpt,
        uncertain,
      },
    ],
  };
}