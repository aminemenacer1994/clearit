import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveStuckRecoveries, suggestBarrierForSurface } from '@/stuck/resolve';
import type { StuckContext } from '@/stuck/types';

describe('resolveStuckRecoveries', () => {
  it('offers facts and evidence instead of another simplify when already simplest', () => {
    const ctx: StuckContext = {
      surface: 'deck',
      documentId: 'doc-1',
      cardId: 'card-1',
      explanationLevel: 2,
    };
    const actions = resolveStuckRecoveries('understand', ctx);
    assert.ok(actions.some((a) => a.deckIntent === 'details' && a.alternateApproach));
    assert.ok(actions.some((a) => a.deckIntent === 'evidence'));
    assert.equal(actions.some((a) => a.deckIntent === 'simplify'), false);
  });

  it('routes technical barriers to retry and resume, not content tools', () => {
    const ctx: StuckContext = { surface: 'error', errorKind: 'load' };
    const actions = resolveStuckRecoveries('technical', ctx);
    assert.ok(actions.some((a) => a.kind === 'retry'));
    assert.equal(actions.some((a) => a.pathname?.includes('/tools/ask')), false);
  });

  it('suggests forms and ask for missing information with a document', () => {
    const ctx: StuckContext = {
      surface: 'forms',
      documentId: 'doc-1',
      textHint: 'Please complete all form fields.',
    };
    const actions = resolveStuckRecoveries('missing-info', ctx);
    assert.ok(actions.some((a) => a.pathname === '/tools/forms'));
    assert.ok(actions.some((a) => a.pathname === '/tools/ask'));
  });

  it('suggests technical barrier on error surfaces', () => {
    assert.equal(suggestBarrierForSurface({ surface: 'error', errorKind: 'unavailable' }), 'technical');
    assert.equal(suggestBarrierForSurface({ surface: 'deck' }), null);
  });
});