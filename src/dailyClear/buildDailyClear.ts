import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { LocalRecords } from '@/records/store';

export type DailyClearSection = {
  title: string;
  items: { id: string; label: string; detail?: string }[];
};

export type DailyClearPlan = {
  generatedAt: number;
  sections: DailyClearSection[];
  nextActions: string[];
};

function startOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function endOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export async function buildDailyClear(knowledge: PersonalKnowledge, records: LocalRecords): Promise<DailyClearPlan> {
  const now = Date.now();
  const pendingChanges = await knowledge.matching().pendingReviews();
  const unresolved = await knowledge.listUnresolvedCards();
  const reminders = await knowledge.listReminders(endOfDay(now));
  const dueToday = reminders.filter((item) => item.dueAt >= startOfDay(now));
  const cases = await records.listCases();

  const openCases = cases.filter((item) => item.status === 'open' || item.status === 'waiting');
  const openActions: { id: string; label: string; detail?: string }[] = [];
  for (const overview of openCases.slice(0, 8)) {
    const view = await records.loadCase(overview.id);
    if (!view) {
      continue;
    }
    for (const item of view.timeline) {
      if (item.kind === 'action' && item.actionState === 'open') {
        openActions.push({
          id: item.id,
          label: item.title,
          detail: overview.title,
        });
      }
    }
  }

  const sections: DailyClearSection[] = [];
  if (pendingChanges.length > 0) {
    sections.push({
      title: 'Change reviews',
      items: pendingChanges.slice(0, 12).map((item) => ({
        id: `${item.scope}:${item.id}`,
        label: item.title,
        detail: 'Confirm or reject a detected change',
      })),
    });
  }
  if (unresolved.length > 0) {
    sections.push({
      title: 'Unresolved points',
      items: unresolved.slice(0, 12).map((card) => ({
        id: `${card.documentId}:${card.stableKey}`,
        label: card.heading,
        detail: card.documentTitle,
      })),
    });
  }
  if (dueToday.length > 0) {
    sections.push({
      title: 'Reminders due today',
      items: dueToday.map((item) => ({
        id: item.id,
        label: item.note,
        detail: item.documentId ? 'Linked record' : undefined,
      })),
    });
  }
  if (openActions.length > 0) {
    sections.push({
      title: 'Open actions',
      items: openActions.slice(0, 8),
    });
  }

  const nextActions: string[] = [];
  if (pendingChanges.length > 0) {
    nextActions.push('Open change review for any comparison you still need to confirm.');
  }
  if (unresolved.length > 0) {
    nextActions.push('Swipe or mark reviewed points resolved when you have acted on them.');
  }
  if (dueToday.length > 0) {
    nextActions.push('Open Cases or Library to follow up on today’s reminders.');
  }
  if (openCases.length > 0) {
    nextActions.push(`${openCases.length} case(s) still open or waiting.`);
  }
  if (nextActions.length === 0) {
    nextActions.push('Nothing urgent on this device. Capture new material when you need to.');
  }

  return {
    generatedAt: now,
    sections,
    nextActions,
  };
}