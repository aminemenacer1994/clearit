import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dispatchExplanationRequest } from '@/explanation/dispatch';

describe('explanation client', () => {
  it('returns unconfigured when the API host is missing', async () => {
    const result = await dispatchExplanationRequest(undefined, null, {
      title: 'Probe',
      text: 'Sample',
      synthetic: true,
      locale: 'en',
    });
    assert.equal(result.status, 'unconfigured');
  });

  it('returns unauthenticated when the host is set but there is no token', async () => {
    const result = await dispatchExplanationRequest('https://api.example.com', null, {
      title: 'Probe',
      text: 'Sample',
      synthetic: true,
      locale: 'en',
    });
    assert.equal(result.status, 'unauthenticated');
  });
});