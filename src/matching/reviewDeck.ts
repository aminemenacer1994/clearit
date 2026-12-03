import type { ChangeReport, Opportunity } from '@/matching/types';
import type { DeckCard } from '@/swipe/types';

export function reviewDeck(report: ChangeReport, actions: Opportunity[]): DeckCard[] {
  const cards = report.changes
    .filter((change) => change.material)
    .map((change) => {
      const previous = change.previousText ?? 'Not recorded';
      const current = change.currentText ?? 'Not recorded';
      const explanation = `${change.reason} Previous: ${previous}. Current: ${current}.`;
      return {
        id: `change-${change.key}`,
        category: categoryFor(change.role),
        heading: headingFor(change),
        explanation,
        simplifyVariants: [explanation, `${headingFor(change)}. ${change.reason}`] as [string, string],
        facts: [`Previous: ${previous}`, `Current: ${current}`],
        evidence: [
          { id: `${change.key}-previous`, label: 'Previous record', detail: previous },
          { id: `${change.key}-current`, label: 'Current record', detail: current },
        ],
        warnings: change.userCorrected ? ['This current value was corrected on this device.'] : [],
      };
    });

  if (actions.length > 0) {
    const lines = actions.map((action) => action.text);
    cards.push({
      id: 'change-actions',
      category: 'Next check',
      heading: 'What you can check',
      explanation: lines.join(' '),
      simplifyVariants: [lines.join(' '), lines[0] ?? 'Check the records yourself.'] as [string, string],
      facts: lines,
      evidence: [],
      warnings: ['These are checks for you to make from the recorded values.'],
    });
  }

  return cards;
}

function headingFor(change: ChangeReport['changes'][number]): string {
  if (change.kind === 'missing') {
    return 'Previous detail is missing';
  }
  if (change.kind === 'added') {
    return 'New recorded detail';
  }
  if (change.role === 'fee') {
    return 'Fee differs';
  }
  if (change.role === 'renewal') {
    return 'Renewal date differs';
  }
  if (change.role === 'period-total') {
    return 'Amount differs';
  }
  if (change.role === 'obligation' || change.role === 'condition') {
    return 'Terms differ';
  }
  return 'Recorded detail differs';
}

function categoryFor(role: ChangeReport['changes'][number]['role']): string {
  if (role === 'fee' || role === 'period-total' || role === 'rate') {
    return 'Amount';
  }
  if (role === 'renewal' || role === 'other-date') {
    return 'Date';
  }
  return 'Terms';
}
