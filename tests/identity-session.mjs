import {test} from 'node:test';
import assert from 'node:assert/strict';
import {persistentIdentityCookieWrites} from '../identity-session.js';

test('Identity cookies are promoted from tab-only to persistent first-party cookies', () => {
  const writes = persistentIdentityCookieWrites('other=x; nf_jwt=abc.def; nf_refresh=refresh-token', 3600);
  assert.deepEqual(writes, [
    'nf_jwt=abc.def; path=/; secure; samesite=lax; max-age=3600',
    'nf_refresh=refresh-token; path=/; secure; samesite=lax; max-age=3600'
  ]);
});

test('unrelated cookies are never rewritten', () => {
  assert.deepEqual(persistentIdentityCookieWrites('analytics=example'), []);
});
