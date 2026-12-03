import type { StuckBarrierSpec } from '@/stuck/types';

export const STUCK_BARRIER_SPECS: StuckBarrierSpec[] = [
  {
    id: 'understand',
    label: "I don't understand this.",
    shortHint: 'Plain wording, facts, or source lines — not a repeat of the same paraphrase.',
  },
  {
    id: 'missing-info',
    label: "I don't know what information I need.",
    shortHint: 'Checklists and gaps already spotted in your copy.',
  },
  {
    id: 'what-to-say',
    label: "I don't know what to say.",
    shortHint: 'Editable reply drafts grounded in the record.',
  },
  {
    id: 'where-to-start',
    label: "I don't know where to start.",
    shortHint: 'One next step using what is already open.',
  },
  {
    id: 'technical',
    label: "Something isn't working.",
    shortHint: 'Retry or return — separate from confusing content.',
  },
];

export function stuckBarrierLabel(id: StuckBarrierSpec['id']): string {
  return STUCK_BARRIER_SPECS.find((item) => item.id === id)?.label ?? id;
}