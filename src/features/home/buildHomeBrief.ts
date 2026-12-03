import type { DailyClearPlan } from '@/dailyClear/buildDailyClear';
import type { LibraryRecord } from '@/knowledge/PersonalKnowledge';
import type { PendingReview } from '@/knowledge/recordMatching';

export type HomeBrief = {
  showExample: boolean;
  continueId?: string;
  continueTitle?: string;
  moreOpen: number;
  showLibrary: boolean;
  savedCount: number;
  daily: boolean;
  dailyHint?: string;
  changeReview?: PendingReview;
};

function unfinishedRecords(records: LibraryRecord[]): LibraryRecord[] {
  return records.filter((record) => record.reviewStatus === 'unreviewed' || record.reviewStatus === 'mixed');
}

function hasSavedRecords(records: LibraryRecord[]): boolean {
  return records.some(
    (record) => record.reviewStatus === 'reviewed' || record.reviewStatus === 'mixed',
  );
}

export function buildHomeBrief(
  records: LibraryRecord[],
  daily: DailyClearPlan,
  pendingChanges: PendingReview[],
): HomeBrief {
  const open = unfinishedRecords(records);
  const first = open[0];
  return {
    showExample: records.length === 0,
    continueId: first?.documentId,
    continueTitle: first?.title,
    moreOpen: Math.max(0, open.length - 1),
    showLibrary: hasSavedRecords(records),
    savedCount: records.length,
    daily: daily.sections.length > 0,
    dailyHint: daily.sections[0]?.title,
    changeReview: pendingChanges[0],
  };
}