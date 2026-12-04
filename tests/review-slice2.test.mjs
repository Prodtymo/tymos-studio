import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNoteInput, fmtTime, MAX_NOTE_BODY } from '../functions/_lib/notes.ts';
import { feedbackMessage } from '../functions/_lib/telegram.ts';

test('parseNoteInput: timed, overall, trimmed, rounded', () => {
  assert.deepEqual(parseNoteInput({ time: 83.456, body: '  vocal loud ' }), { ok: true, value: { timeSec: 83.5, body: 'vocal loud' } });
  assert.deepEqual(parseNoteInput({ time: null, body: 'warmer' }), { ok: true, value: { timeSec: null, body: 'warmer' } });
  assert.deepEqual(parseNoteInput({ body: 'warmer' }), { ok: true, value: { timeSec: null, body: 'warmer' } });
});

test('parseNoteInput rejects empty, too long and nonsense times', () => {
  assert.equal(parseNoteInput({ body: '   ' }).error, 'empty_note');
  assert.equal(parseNoteInput({ body: 'x'.repeat(MAX_NOTE_BODY + 1) }).error, 'note_too_long');
  for (const time of [-1, '5', NaN, Infinity, 99999999]) assert.equal(parseNoteInput({ time, body: 'a' }).error, 'invalid_time');
});

test('fmtTime', () => {
  assert.equal(fmtTime(0), '0:00');
  assert.equal(fmtTime(83.9), '1:23');
  assert.equal(fmtTime(-3), '0:00');
});

const base = { artist: 'Maty', title: 'Song', versionNumber: 3, round: 1, included: 2, extra: false, link: 'https://x.test/admin?project=1' };

test('feedbackMessage: overall note last, times sorted, link included', () => {
  const text = feedbackMessage({ ...base, notes: [{ time_sec: null, body: 'warmer' }, { time_sec: 65, body: 'late' }, { time_sec: 5, body: 'early' }] });
  assert.ok(text.includes('Mix revision 1 of 2'));
  assert.ok(text.indexOf('0:05: early') < text.indexOf('1:05: late'));
  assert.ok(text.indexOf('1:05: late') < text.indexOf('Overall: warmer'));
  assert.ok(text.endsWith('Open: https://x.test/admin?project=1'));
});

test('feedbackMessage flags extra revisions', () => {
  assert.ok(feedbackMessage({ ...base, round: 3, extra: true, notes: [{ time_sec: 1, body: 'a' }] }).includes('EXTRA mix revision (round 3, 2 included)'));
});

test('feedbackMessage stays under Telegram limit with a pile of notes', () => {
  const notes = Array.from({ length: 200 }, (_, i) => ({ time_sec: i, body: 'x'.repeat(1000) }));
  const text = feedbackMessage({ ...base, notes });
  assert.ok(text.length < 4096, String(text.length));
  assert.ok(/\+ \d+ more on the website/.test(text));
  assert.ok(text.endsWith('Open: https://x.test/admin?project=1'));
});
