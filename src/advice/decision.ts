import { ADVICE_BOUNDARY } from '@/advice/boundary';
import type {
  ComparisonCell,
  DecisionAxis,
  DecisionComparison,
  DecisionOption,
  DecisionTradeoff,
  PrioritySelection,
} from '@/advice/types';
import { DECISION_AXES } from '@/advice/types';
import type { DocumentContext } from '@/contextual/types';

const AXIS_LINE: Record<DecisionAxis, RegExp> = {
  cost: /^cost\s*:\s*(.+)$/i,
  commitment: /^commitment\s*:\s*(.+)$/i,
  convenience: /^convenience\s*:\s*(.+)$/i,
  constraints: /^constraints?\s*:\s*(.+)$/i,
};

const AXIS_LABEL: Record<DecisionAxis, string> = {
  cost: 'Cost',
  commitment: 'Commitment',
  convenience: 'Convenience',
  constraints: 'Constraints',
};

const UNKNOWN = /^(unknown|not stated|n\/a|tbc|—|-|not shown)$/i;

export function defaultPriorities(): PrioritySelection {
  return {
    cost: true,
    commitment: true,
    convenience: true,
    constraints: true,
  };
}

export function axisLabel(axis: DecisionAxis): string {
  return AXIS_LABEL[axis];
}

function slug(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.slice(0, 48) || 'option';
}

function splitOptions(text: string): string[] {
  const blocks: string[][] = [];
  let current: string[] | null = null;
  for (const line of text.split('\n')) {
    if (/^(?:OPTION|PLAN|OFFER)\s+\S+/i.test(line.trim())) {
      if (current) {
        blocks.push(current);
      }
      current = [line];
    } else if (current) {
      current.push(line);
    }
  }
  if (current) {
    blocks.push(current);
  }
  return blocks.map((block) => block.join('\n'));
}

function cellFor(block: string, axis: DecisionAxis): ComparisonCell {
  const lines = block.split('\n');
  const matchLine = lines.find((line) => AXIS_LINE[axis].test(line.trim()));
  if (!matchLine) {
    return { axis, display: 'Unknown', known: false, assumption: null, excerpt: null };
  }
  const raw = AXIS_LINE[axis].exec(matchLine.trim())?.[1]?.trim() ?? '';
  if (!raw || UNKNOWN.test(raw)) {
    return { axis, display: 'Unknown', known: false, assumption: null, excerpt: matchLine.trim() };
  }
  const assumption = /assuming|approx|about|estimated/i.test(raw) ? raw : null;
  return { axis, display: raw, known: true, assumption, excerpt: matchLine.trim() };
}

function optionsEqual(options: DecisionOption[]): boolean {
  if (options.length < 2) {
    return false;
  }
  let comparable = 0;
  for (const axis of DECISION_AXES) {
    const cells = options.map((option) => option.cells.find((cell) => cell.axis === axis));
    if (cells.some((cell) => !cell)) {
      return false;
    }
    const known = cells.filter((cell): cell is ComparisonCell => !!cell && cell.known);
    if (known.length === 0) {
      continue;
    }
    if (known.length !== cells.length) {
      return false;
    }
    const normalised = new Set(known.map((cell) => cell.display.toLowerCase().replace(/\s+/g, ' ')));
    if (normalised.size !== 1) {
      return false;
    }
    comparable += 1;
  }
  return comparable > 0;
}

function priorityPhrase(priorities: PrioritySelection): string {
  const selected = DECISION_AXES.filter((axis) => priorities[axis]).map((axis) => AXIS_LABEL[axis]);
  if (selected.length === 0) {
    return 'No priorities are selected, so none is emphasised.';
  }
  return `Selected priorities: ${selected.join(', ')}.`;
}

function buildTradeoffs(
  options: DecisionOption[],
  priorities: PrioritySelection,
  equalAlternatives: boolean,
): DecisionTradeoff[] {
  if (options.length === 0) {
    return [
      {
        id: 'none',
        axis: null,
        text: 'No options are written as comparable choices. ClearIt does not invent options.',
      },
    ];
  }
  if (options.length === 1) {
    return [
      {
        id: 'single',
        axis: null,
        text: `${priorityPhrase(priorities)} Only one option is written down, so there is no comparison to weigh.`,
      },
    ];
  }
  if (equalAlternatives) {
    return [
      {
        id: 'equal',
        axis: null,
        text: `${priorityPhrase(priorities)} Every confirmed point matches. Unknowns are not treated as a match. ClearIt does not select one.`,
      },
    ];
  }
  const tradeoffs: DecisionTradeoff[] = [
    {
      id: 'priorities',
      axis: null,
      text: `${priorityPhrase(priorities)} Differences are listed for you to weigh. ClearIt does not select one.`,
    },
  ];
  for (const axis of DECISION_AXES) {
    if (!priorities[axis]) {
      continue;
    }
    const parts = options.map((option) => {
      const cell = option.cells.find((item) => item.axis === axis);
      return `${option.label}: ${cell?.known ? cell.display : 'Unknown'}`;
    });
    const anyUnknown = options.some((option) => option.cells.find((item) => item.axis === axis)?.known === false);
    const unknownNote = anyUnknown ? ' Unknown figures are not estimated.' : '';
    tradeoffs.push({
      id: axis,
      axis,
      text: `${AXIS_LABEL[axis]} — ${parts.join('; ')}.${unknownNote} This is a difference to weigh, not a selection.`,
    });
  }
  return tradeoffs;
}

function collectUnknowns(options: DecisionOption[]): string[] {
  const unknowns: string[] = [];
  for (const option of options) {
    for (const cell of option.cells) {
      if (!cell.known) {
        unknowns.push(`${option.label} · ${AXIS_LABEL[cell.axis]} is not stated in the option.`);
      } else if (/unknown|not stated|not shown/i.test(cell.display)) {
        unknowns.push(`${option.label} · ${AXIS_LABEL[cell.axis]} still has an unstated part: ${cell.display}`);
      }
    }
  }
  return unknowns;
}

function collectAssumptions(text: string, options: DecisionOption[]): string[] {
  const assumptions = ['Only amounts and terms written under each option are compared. Other figures are not mixed in.'];
  for (const line of text.split('\n')) {
    const stated = /^assumption:\s*(.+)$/i.exec(line.trim());
    if (stated?.[1]) {
      assumptions.push(stated[1].trim());
    }
  }
  for (const option of options) {
    for (const cell of option.cells) {
      if (cell.assumption) {
        assumptions.push(`${option.label} · ${AXIS_LABEL[cell.axis]} is written as an estimate: ${cell.assumption}`);
      }
    }
  }
  if (collectUnknowns(options).length > 0) {
    assumptions.push('Unknown values are left unknown.');
  }
  return assumptions;
}

export function buildDecisionComparison(
  context: DocumentContext,
  priorities: PrioritySelection = defaultPriorities(),
): DecisionComparison {
  const blocks = splitOptions(context.text);
  const options: DecisionOption[] = blocks.map((block, index) => {
    const heading = block.split('\n')[0]?.trim() || `Option ${index + 1}`;
    const label = heading.replace(/^(?:OPTION|PLAN|OFFER)\s+/i, '').trim() || heading;
    return {
      id: `option-${slug(label)}-${index}`,
      label,
      cells: DECISION_AXES.map((axis) => cellFor(block, axis)),
    };
  });
  const equalAlternatives = optionsEqual(options);
  return {
    options,
    priorities,
    tradeoffs: buildTradeoffs(options, priorities, equalAlternatives),
    equalAlternatives,
    unknowns: collectUnknowns(options),
    assumptions: collectAssumptions(context.text, options),
    choosesOption: false,
    boundary: ADVICE_BOUNDARY,
  };
}

export function withPriorities(comparison: DecisionComparison, priorities: PrioritySelection): DecisionComparison {
  return {
    ...comparison,
    priorities,
    tradeoffs: buildTradeoffs(comparison.options, priorities, comparison.equalAlternatives),
  };
}

export function decisionSummary(comparison: DecisionComparison): string {
  const lines = [
    comparison.options.length < 2
      ? 'There is not a pair of options to compare.'
      : comparison.equalAlternatives
        ? 'Confirmed points match. No option is selected.'
        : 'Trade-offs are for you to weigh. No option is selected.',
    ...comparison.tradeoffs.map((item) => item.text),
    ...comparison.unknowns.map((item) => `Unknown: ${item}`),
    ...comparison.assumptions.map((item) => `Assumption: ${item}`),
    comparison.boundary,
  ];
  return lines.join('\n');
}

export function generatedDecisionText(comparison: DecisionComparison): string {
  return [comparison.boundary, ...comparison.tradeoffs.map((item) => item.text), ...comparison.assumptions].join('\n');
}
