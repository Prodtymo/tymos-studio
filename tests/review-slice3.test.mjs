import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approvalOf, approvalsOf, isStage, isStatus, stageLabel } from '../functions/_lib/stages.ts';
import { approvalMessage, feedbackMessage } from '../functions/_lib/telegram.ts';
import { colorMap, noteMarkers, NOTE_COLORS } from '../src/lib/note-colors.ts';

const project = {
  mix_approved_at: '2026-12-03T10:00:00Z', mix_approved_by: 'Maty', mix_approved_version: 2,
  master_approved_at: null, master_approved_by: null, master_approved_version: null,
};

test('stage and status guards only accept the known values', () => {
  assert.ok(isStage('mix') && isStage('master'));
  for (const bad of ['', 'Mix', 'banana', null, undefined, 3]) assert.equal(isStage(bad), false);
  assert.ok(isStatus('mixing') && isStatus('mastering') && isStatus('finished'));
  for (const bad of ['done', 'MIXING', null, 1]) assert.equal(isStatus(bad), false);
});

test('stageLabel: Mix v2 / Master v1', () => {
  assert.equal(stageLabel('mix', 2), 'Mix v2');
  assert.equal(stageLabel('master', 1), 'Master v1');
  assert.equal(stageLabel('weird', 3), 'Mix v3');
});

test('approvals are read per stage and null until approved', () => {
  assert.deepEqual(approvalOf(project, 'mix'), { at: '2026-12-03T10:00:00Z', by: 'Maty', version: 2 });
  assert.equal(approvalOf(project, 'master'), null);
  assert.deepEqual(Object.keys(approvalsOf(project)), ['mix', 'master']);
});

test('approval ping says what was approved, which version, by whom, and links to admin', () => {
  const mix = approvalMessage({ stage: 'mix', artist: 'Maty Drion', title: 'Song', label: 'Mix v2', by: 'Maty D', link: 'https://x.test/admin?project=1' });
  assert.match(mix, /^MIX APPROVED: "Song" by Maty Drion\nMix v2, approved by Maty D/);
  assert.ok(mix.endsWith('Open: https://x.test/admin?project=1'));
  assert.match(approvalMessage({ stage: 'master', artist: 'A', title: 'B', label: 'Master v1', by: 'C', link: 'l' }), /^FINAL MASTER APPROVED/);
});

test('feedback ping names the stage and the version label', () => {
  const base = { artist: 'A', title: 'B', versionNumber: 3, included: 2, link: 'l', notes: [{ time_sec: 1, body: 'x' }] };
  const master = feedbackMessage({ ...base, stage: 'master', versionLabel: 'Master v1', round: 1, extra: false });
  assert.match(master, /\(Master v1\)\nMaster revision 1 of 2/);
  assert.match(feedbackMessage({ ...base, stage: 'master', versionLabel: 'Master v1', round: 3, extra: true }), /EXTRA master revision/);
  assert.match(feedbackMessage({ ...base, round: 1, extra: false }), /\(v3\)\nMix revision 1 of 2/);
});

const notes = [
  { id: 'b', time: 20, body: 'later', createdAt: '2026-01-01T00:00:02Z' },
  { id: 'a', time: 5, body: 'first written', createdAt: '2026-01-01T00:00:01Z' },
  { id: 'o', time: null, body: 'overall', createdAt: '2026-01-01T00:00:03Z' },
];

test('note colours follow writing order, skip overall notes, and are distinct', () => {
  const colors = colorMap(notes);
  assert.equal(colors.get('a'), NOTE_COLORS[0]);
  assert.equal(colors.get('b'), NOTE_COLORS[1]);
  assert.equal(colors.has('o'), false);
  assert.equal(new Set(NOTE_COLORS).size, NOTE_COLORS.length);
});

test('adding a newer note never recolours the older ones', () => {
  const before = colorMap(notes);
  const after = colorMap([...notes, { id: 'c', time: 1, body: 'newest, earliest time', createdAt: '2026-01-01T00:00:09Z' }]);
  assert.equal(after.get('a'), before.get('a'));
  assert.equal(after.get('b'), before.get('b'));
  assert.equal(after.get('c'), NOTE_COLORS[2]);
});

test('markers carry time, colour and text, and colours cycle past the palette size', () => {
  const marks = noteMarkers(notes);
  assert.deepEqual(marks.map((m) => [m.id, m.time, m.text]), [['b', 20, 'later'], ['a', 5, 'first written']]);
  const many = Array.from({ length: NOTE_COLORS.length + 2 }, (_, i) => ({ id: 'n' + String(i).padStart(2, '0'), time: i, body: 'x', createdAt: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z` }));
  assert.equal(colorMap(many).get('n' + String(NOTE_COLORS.length).padStart(2, '0')), NOTE_COLORS[0]);
});
