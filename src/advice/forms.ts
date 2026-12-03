import { ADVICE_BOUNDARY } from '@/advice/boundary';
import type { DocumentContext } from '@/contextual/types';
import type { FieldRequirement, FormFieldCard, FormsAnalysis, MissingChecklistItem } from '@/advice/types';

const SENSITIVE =
  /maiden name|password|signature|national insurance|\bnino\b|passport|date of birth|bank|sort code|account number|medical|tax id|social security/i;

const SKIP_LABEL = /^(instructions|note|assumption|option|plan|offer|form instructions)$/i;

function clip(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 280) {
    return trimmed;
  }
  return `${trimmed.slice(0, 279).trim()}…`;
}

function slug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.slice(0, 48) || 'field';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return true;
  }
  return /^(?:_{2,}|\[?\s*\]?|tbc|n\/a|not provided|—|-|\?+)$/i.test(trimmed);
}

function requirementFrom(label: string): FieldRequirement {
  const saysRequired = /\brequired\b|\*/i.test(label);
  const saysOptional = /\boptional\b/i.test(label);
  if (saysRequired && saysOptional) {
    return 'conflicting';
  }
  if (saysRequired) {
    return 'required';
  }
  if (saysOptional) {
    return 'optional';
  }
  return 'unspecified';
}

function cleanLabel(label: string): string {
  return label
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function labelConflict(text: string, label: string): boolean {
  const needle = label.toLowerCase();
  if (!needle) {
    return false;
  }
  return text.split(/[\n.]/).some((sentence) => {
    const hay = sentence.toLowerCase();
    return hay.includes(needle) && /\brequired\b/.test(hay) && /\boptional\b/.test(hay);
  });
}

function documentForbids(text: string, label: string): boolean {
  const name = escapeRegExp(label);
  const pattern = new RegExp(`do not (?:provide|include) your ${name}|do not (?:provide|include) ${name}`, 'i');
  return pattern.test(text.replace(/\n/g, ' '));
}

function whyFor(requirement: FieldRequirement, contradictory: boolean): string {
  if (contradictory || requirement === 'conflicting') {
    return 'The form both asks for this and conflicts with itself, or marks it required and optional. ClearIt does not decide which instruction to follow.';
  }
  if (requirement === 'required') {
    return 'The form marks this as required. It does not explain a legal basis for that mark.';
  }
  if (requirement === 'optional') {
    return 'The form marks this as optional.';
  }
  return 'The form does not say whether this is required.';
}

export function parseFormFields(context: DocumentContext): FormsAnalysis {
  const text = context.text;
  const formInstructions = /^(?:form )?instructions:\s*(.+)$/im.exec(text)?.[1]?.trim() ?? '';
  const fields: FormFieldCard[] = [];
  const contradictions: string[] = [];

  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const labeled = /^([^:]{2,70}):\s*(.*)$/.exec(trimmed);
    if (!labeled?.[1]) {
      continue;
    }
    const rawLabel = labeled[1].trim();
    const rawValue = labeled[2] ?? '';
    const label = cleanLabel(rawLabel);
    if (!label || SKIP_LABEL.test(label)) {
      continue;
    }
    const sensitive = SENSITIVE.test(label);
    let requirement = requirementFrom(rawLabel);
    let contradictory = requirement === 'conflicting';
    if (labelConflict(text, label)) {
      contradictory = true;
      requirement = 'conflicting';
    }
    if (documentForbids(text, label)) {
      contradictory = true;
      if (requirement === 'required' || requirement === 'unspecified') {
        requirement = 'conflicting';
      }
    }
    const omitted = sensitive && !isPlaceholder(rawValue);
    const sourceValue = omitted ? '[value omitted]' : rawValue.trim() || '[blank]';
    const sourceInstructions = clip(
      `${label}: ${sourceValue}${formInstructions ? ` Form instructions: ${formInstructions}` : ''}`,
    );
    const missing = isPlaceholder(rawValue) && (requirement === 'required' || requirement === 'conflicting' || sensitive);
    fields.push({
      id: `field-${fields.length}-${slug(label)}`,
      label,
      requested: `The form asks for ${label}.`,
      whyItMayBeRequired: whyFor(requirement, contradictory),
      informationNeeded: sensitive
        ? `${label} is needed only if you decide to complete the original form. ClearIt does not keep this value.`
        : `The label asks for ${label}. ClearIt does not fill it in for you.`,
      sourceInstructions,
      sensitivity: sensitive ? 'sensitive' : 'ordinary',
      requirement,
      missing,
      contradictory,
    });
    if (contradictory && !contradictions.some((item) => item.startsWith(label))) {
      contradictions.push(
        `${label} has conflicting instructions in the form. ClearIt does not decide which instruction applies.`,
      );
    }
  }

  const checklist: MissingChecklistItem[] = fields
    .filter((field) => field.missing)
    .map((field) => ({
      id: field.id,
      label: field.label,
      sensitive: field.sensitivity === 'sensitive',
      notedPresent: false,
    }));

  return {
    fields,
    checklist,
    contradictions,
    storesFieldValues: false,
    allowsAutoComplete: false,
    allowsSignature: false,
    allowsSubmission: false,
    boundary: ADVICE_BOUNDARY,
  };
}

export function markChecklistItem(analysis: FormsAnalysis, itemId: string, notedPresent: boolean): FormsAnalysis {
  return {
    ...analysis,
    checklist: analysis.checklist.map((item) => (item.id === itemId ? { ...item, notedPresent } : item)),
  };
}

export function applyChecklistMarks(analysis: FormsAnalysis, marks: Record<string, boolean>): FormsAnalysis {
  let next = analysis;
  for (const [id, present] of Object.entries(marks)) {
    if (typeof present === 'boolean' && next.checklist.some((item) => item.id === id)) {
      next = markChecklistItem(next, id, present);
    }
  }
  return next;
}

export function formsSummary(analysis: FormsAnalysis): string {
  const lines = [
    'Form fields read from this record. Values are not stored here.',
    ...analysis.fields.map(
      (field) =>
        `${field.label} (${field.sensitivity}, ${field.missing ? 'missing' : 'present in the source'}): ${field.requested} ${field.whyItMayBeRequired}`,
    ),
    analysis.checklist.length
      ? `Still to gather: ${analysis.checklist.map((item) => item.label).join(', ')}.`
      : 'No missing required fields were detected.',
    ...analysis.contradictions,
    'ClearIt will not complete, sign, or submit this form.',
    analysis.boundary,
  ];
  return lines.join('\n');
}

export function generatedFormsText(analysis: FormsAnalysis): string {
  return [
    analysis.boundary,
    ...analysis.contradictions,
    ...analysis.fields.flatMap((field) => [field.requested, field.whyItMayBeRequired, field.informationNeeded]),
  ].join('\n');
}
