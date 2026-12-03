import type { FormsAnalysis, ProtectAnalysis } from '@/advice/types';
import type { DeckCard } from '@/swipe/types';

const READING_AID = 'Reading aid only. Not a legal conclusion.';

export function protectCards(analysis: ProtectAnalysis): DeckCard[] {
  return analysis.findings.map((finding) => ({
    id: finding.id,
    category: finding.heading,
    heading: finding.heading,
    explanation: finding.meaning,
    simplifyVariants: [
      finding.meaning,
      'Read the excerpt and the questions. This is not a legal conclusion.',
    ],
    facts: [
      `Source excerpt: ${finding.excerpt}`,
      `Possible impact: ${finding.personalImpact}`,
      ...finding.questions.map((question) => `Question: ${question}`),
    ],
    evidence: [{ id: `${finding.id}-source`, label: 'Source excerpt', detail: finding.excerpt }],
    warnings: [
      finding.incomplete ? 'Incomplete — the source does not finish this point.' : '',
      finding.contradictory ? 'Conflicting instructions appear in this record.' : '',
      READING_AID,
    ].filter((item) => item.length > 0),
  }));
}

export function formCards(analysis: FormsAnalysis): DeckCard[] {
  return analysis.fields.map((field) => ({
    id: field.id,
    category: field.sensitivity === 'sensitive' ? 'Sensitive field' : 'Form field',
    heading: field.label,
    explanation: field.requested,
    simplifyVariants: [
      field.whyItMayBeRequired,
      'ClearIt does not fill, sign, or submit this form.',
    ],
    facts: [
      `Why it may be required: ${field.whyItMayBeRequired}`,
      `Information needed: ${field.informationNeeded}`,
      `Source instructions: ${field.sourceInstructions}`,
    ],
    evidence: [{ id: `${field.id}-source`, label: 'Source instructions', detail: field.sourceInstructions }],
    warnings: [
      field.sensitivity === 'sensitive' ? 'Sensitive field. The value is not saved in ClearIt.' : '',
      field.missing ? 'Missing from the copy you have.' : '',
      field.contradictory ? 'The form gives conflicting instructions for this field.' : '',
      READING_AID,
    ].filter((item) => item.length > 0),
  }));
}
