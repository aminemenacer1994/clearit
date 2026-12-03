import { useEffect, useState } from 'react';

import { withBoundary } from '@/advice/boundary';
import { defaultPriorities } from '@/advice/decision';
import { loadAdvice, writeAdvice } from '@/advice/persistence';
import { nextEditedSummary, upsertAdvice } from '@/advice/records';
import type { AdviceKind, PrioritySelection, SavedAdvice } from '@/advice/types';

type LoadedAdvice = {
  key: string;
  record: SavedAdvice | null;
};

export function useAdviceDraft(documentId: string, kind: AdviceKind) {
  const key = `${documentId}:${kind}`;
  const [loaded, setLoaded] = useState<LoadedAdvice | null>(null);
  const [summaryOverride, setSummaryOverride] = useState<string | undefined>(undefined);
  const [reasoningOverride, setReasoningOverride] = useState<string | undefined>(undefined);
  const [marksOverride, setMarksOverride] = useState<Record<string, boolean> | undefined>(undefined);
  const [prioritiesOverride, setPrioritiesOverride] = useState<PrioritySelection | undefined>(undefined);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadAdvice(documentId, kind)
      .then((record) => {
        if (cancelled) {
          return;
        }
        setSummaryOverride(undefined);
        setReasoningOverride(undefined);
        setMarksOverride(undefined);
        setPrioritiesOverride(undefined);
        setSavedNote(null);
        setLoaded({ key, record });
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded({ key, record: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, key, kind]);

  const ready = loaded?.key === key;
  const record = ready ? loaded.record : null;
  const userReasoning = reasoningOverride ?? record?.userReasoning ?? '';
  const checklistMarks = marksOverride ?? record?.checklistMarks ?? {};
  const priorities: PrioritySelection | null =
    prioritiesOverride !== undefined
      ? prioritiesOverride
      : kind === 'decision' || kind === 'worth'
        ? (record?.priorities ?? defaultPriorities())
        : (record?.priorities ?? null);

  const summaryFor = (generated: string) =>
    nextEditedSummary({
      hasSaved: record !== null,
      dirty: summaryOverride !== undefined,
      current: summaryOverride ?? record?.editedSummary ?? '',
      generated,
    });

  const save = async (title: string, editedSummary: string) => {
    try {
      const next = upsertAdvice(record, {
        kind,
        documentId,
        title,
        editedSummary,
        userReasoning,
        priorities,
        checklistMarks,
      });
      await writeAdvice(next);
      setSummaryOverride(undefined);
      setLoaded({ key, record: next });
      setSavedNote('Saved on this device with this record. You can edit it and save again.');
    } catch {
      setSavedNote('Could not save on this device.');
    }
  };

  return {
    ready,
    summaryFor,
    setEditedSummary: (value: string) => setSummaryOverride(value),
    userReasoning,
    setUserReasoning: (value: string) => setReasoningOverride(value),
    checklistMarks,
    setChecklistMark: (id: string, notedPresent: boolean) => {
      setMarksOverride((current) => ({
        ...(current ?? record?.checklistMarks ?? {}),
        [id]: notedPresent,
      }));
    },
    priorities,
    setPriorities: (value: PrioritySelection) => setPrioritiesOverride(value),
    savedNote,
    replaceSummary: (value: string) => setSummaryOverride(withBoundary(value)),
    save,
  };
}
