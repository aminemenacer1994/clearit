import type { AdviceInput, SavedAdvice } from '@/advice/types';
import { withBoundary } from '@/advice/boundary';

function createId(now: number): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** One saved analysis per document and tool. Later saves keep the original id. */
export function upsertAdvice(existing: SavedAdvice | null, input: AdviceInput, now = Date.now()): SavedAdvice {
  const editedSummary = withBoundary(input.editedSummary);
  if (!existing || existing.documentId !== input.documentId || existing.kind !== input.kind) {
    return {
      id: createId(now),
      ...input,
      editedSummary,
      createdAt: now,
      updatedAt: now,
    };
  }
  return {
    ...existing,
    title: input.title,
    editedSummary,
    userReasoning: input.userReasoning,
    priorities: input.priorities,
    checklistMarks: input.checklistMarks,
    updatedAt: now,
  };
}

export function draftFromSave(
  existing: SavedAdvice | null,
  generatedSummary: string,
): {
  editedSummary: string;
  userReasoning: string;
  checklistMarks: Record<string, boolean>;
  priorities: SavedAdvice['priorities'];
} {
  if (!existing) {
    return {
      editedSummary: generatedSummary,
      userReasoning: '',
      checklistMarks: {},
      priorities: null,
    };
  }
  return {
    editedSummary: existing.editedSummary,
    userReasoning: existing.userReasoning,
    checklistMarks: { ...existing.checklistMarks },
    priorities: existing.priorities,
  };
}

/** Keeps a summary the person has saved or typed. Fresh generations fill an untouched draft. */
export function nextEditedSummary(input: {
  hasSaved: boolean;
  dirty: boolean;
  current: string;
  generated: string;
}): string {
  if (input.hasSaved || input.dirty) {
    return input.current;
  }
  return input.generated;
}
