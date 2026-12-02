import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSessionToken, verifySessionToken, safeEqual, readCookie, sessionCookie, passwordConfigured } from '../functions/_lib/auth.ts';
import { parseRange, extensionOf, cleanFilename, AUDIO_TYPES } from '../functions/_lib/audio.ts';
import { newSlug, SLUG_RE } from '../functions/_lib/ids.ts';

const secret = 'correct-horse-battery';

test('session tokens verify, expire and resist tampering', async () => {
  const now = Date.UTC(2026, 11, 1);
  const token = await createSessionToken(secret, now);
  assert.equal(await verifySessionToken(secret, token, now + 1000), true);
  assert.equal(await verifySessionToken(secret, token, now + 8 * 24 * 3600 * 1000), false, 'expired after 7 days');
  assert.equal(await verifySessionToken('another-secret-123', token, now), false, 'wrong secret');
  const [exp, sig] = token.split('.');
  assert.equal(await verifySessionToken(secret, `${Number(exp) + 999999}.${sig}`, now), false, 'extended expiry');
  for (const bad of ['', 'abc', '1.2.3', `${exp}.`, `.${sig}`, null, undefined]) assert.equal(await verifySessionToken(secret, bad, now), false);
});

test('safeEqual compares correctly', async () => {
  assert.equal(await safeEqual('abc', 'abc'), true);
  assert.equal(await safeEqual('abc', 'abd'), false);
  assert.equal(await safeEqual('abc', 'abcd'), false);
});

test('cookie helpers', () => {
  assert.equal(readCookie('a=1; admin_session=tok.en; b=2', 'admin_session'), 'tok.en');
  assert.equal(readCookie('a=1', 'admin_session'), null);
  assert.equal(readCookie(null, 'admin_session'), null);
  const secure = sessionCookie('t', true);
  assert.match(secure, /HttpOnly/); assert.match(secure, /SameSite=Strict/); assert.match(secure, /Secure/);
  assert.doesNotMatch(sessionCookie('t', false), /Secure/);
});

test('password must be configured and 12+ characters', () => {
  assert.equal(passwordConfigured({}), false);
  assert.equal(passwordConfigured({ ADMIN_PASSWORD: 'short' }), false);
  assert.equal(passwordConfigured({ ADMIN_PASSWORD: 'twelve-chars' }), true);
});

test('range parsing for audio seeking', () => {
  assert.equal(parseRange(null, 1000), null);
  assert.deepEqual(parseRange('bytes=0-99', 1000), { offset: 0, length: 100 });
  assert.deepEqual(parseRange('bytes=900-', 1000), { offset: 900, length: 100 });
  assert.deepEqual(parseRange('bytes=900-5000', 1000), { offset: 900, length: 100 }, 'end clamped to file size');
  assert.deepEqual(parseRange('bytes=-100', 1000), { offset: 900, length: 100 });
  assert.deepEqual(parseRange('bytes=-5000', 1000), { offset: 0, length: 1000 });
  assert.equal(parseRange('bytes=1000-', 1000), 'unsatisfiable');
  assert.equal(parseRange('bytes=50-10', 1000), 'unsatisfiable');
  assert.equal(parseRange('bytes=-0', 1000), 'unsatisfiable');
  assert.equal(parseRange('bytes=0-1', 0), 'unsatisfiable');
  for (const ignored of ['bytes=0-1,5-9', 'items=0-1', 'bytes=-', 'garbage']) assert.equal(parseRange(ignored, 1000), null);
});

test('filename helpers', () => {
  assert.equal(extensionOf('Song v3.MP3'), 'mp3');
  assert.equal(extensionOf('noext'), '');
  assert.equal(AUDIO_TYPES[extensionOf('mix.exe')], undefined);
  assert.equal(cleanFilename('../../etc/passwd\u0000.mp3'), '....etcpasswd.mp3');
  assert.equal(cleanFilename('a'.repeat(300)).length, 200);
});

test('slugs are 22 url-safe characters and unique', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) { const slug = newSlug(); assert.match(slug, SLUG_RE); seen.add(slug); }
  assert.equal(seen.size, 200);
});
