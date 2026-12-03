import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { DailyClearPlan } from '@/dailyClear/buildDailyClear';
import type { LibraryRecord } from '@/knowledge/PersonalKnowledge';
import type { PendingReview } from '@/knowledge/recordMatching';

import { buildHomeBrief } from './buildHomeBrief';

const emptyDaily: DailyClearPlan = { generatedAt: 0, sections: [], nextActions: [] };

function record(partial: Partial<LibraryRecord> & Pick<LibraryRecord, 'documentId' | 'title'>): LibraryRecord {
  return {
    versionNumber: 1,
    bookmarked: false,
    resolutionStatus: 'none',
    reviewStatus: 'none',
    organisationName: null,
    ...partial,
  };
}

describe('buildHomeBrief', () => {
  it('keeps the first-time home minimal', () => {
    const brief = buildHomeBrief([], emptyDaily, []);
    assert.equal(brief.showExample, true);
    assert.equal(brief.showLibrary, false);
    assert.equal(brief.daily, false);
    assert.equal(brief.continueId, undefined);
    assert.equal(brief.changeReview, undefined);
  });

  it('surfaces unfinished reviews after capture', () => {
    const brief = buildHomeBrief(
      [record({ documentId: 'a', title: 'Bill', reviewStatus: 'unreviewed' })],
      emptyDaily,
      [],
    );
    assert.equal(brief.showExample, false);
    assert.equal(brief.continueId, 'a');
    assert.equal(brief.showLibrary, false);
  });

  it('opens the library after at least one reviewed record exists', () => {
    const brief = buildHomeBrief(
      [record({ documentId: 'a', title: 'Lease', reviewStatus: 'reviewed' })],
      emptyDaily,
      [],
    );
    assert.equal(brief.showLibrary, true);
    assert.equal(brief.savedCount, 1);
    assert.equal(brief.continueId, undefined);
  });

  it('activates Daily Clear only when there is content', () => {
    const daily: DailyClearPlan = {
      generatedAt: 1,
      sections: [{ title: 'Change reviews', items: [{ id: '1', label: 'Rent letter' }] }],
      nextActions: [],
    };
    const brief = buildHomeBrief(
      [record({ documentId: 'a', title: 'Rent', reviewStatus: 'mixed' })],
      daily,
      [],
    );
    assert.equal(brief.daily, true);
    assert.equal(brief.dailyHint, 'Change reviews');
    assert.equal(brief.showLibrary, true);
    assert.equal(brief.continueId, 'a');
  });

  it('links to meaningful changes when reviews are pending', () => {
    const pending: PendingReview = {
      scope: 'document',
      id: 'v1',
      title: 'February bill',
      fingerprint: 'fp',
    };
    const brief = buildHomeBrief(
      [record({ documentId: 'a', title: 'February bill', reviewStatus: 'reviewed' })],
      emptyDaily,
      [pending],
    );
    assert.deepEqual(brief.changeReview, pending);
  });
});