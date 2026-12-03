import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { readApiBaseUrl } from '@/auth/apiBaseUrl';

describe('readApiBaseUrl', () => {
  it('rejects localhost and non-https hosts', () => {
    const previous = process.env.EXPO_PUBLIC_CLEARIT_API_URL;
    process.env.EXPO_PUBLIC_CLEARIT_API_URL = 'http://127.0.0.1:8000';
    assert.equal(readApiBaseUrl(), undefined);
    process.env.EXPO_PUBLIC_CLEARIT_API_URL = 'https://api.example.com';
    assert.equal(readApiBaseUrl(), 'https://api.example.com');
    if (previous) {
      process.env.EXPO_PUBLIC_CLEARIT_API_URL = previous;
    } else {
      delete process.env.EXPO_PUBLIC_CLEARIT_API_URL;
    }
  });
});