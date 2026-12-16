import assert from 'node:assert/strict';
import test from 'node:test';
import { googleReturn, readGoogleReturn } from '../../../packages/contracts/google-return.ts';

test('Google returns only to EduShare and only for the active request', () => {
  const challenge = 'a'.repeat(64);
  const grant = 'b'.repeat(64);
  const url = googleReturn + '#google=' + challenge + '.' + grant;
  assert.equal(readGoogleReturn(url, challenge), grant);
  assert.equal(readGoogleReturn(url, grant), null);
  assert.equal(readGoogleReturn(url.replace(googleReturn, 'https://example.org/'), challenge), null);
  assert.equal(readGoogleReturn(url.slice(0,-1), challenge), null);
  assert.equal(readGoogleReturn(url + '&redirect=other', challenge), null);
});
