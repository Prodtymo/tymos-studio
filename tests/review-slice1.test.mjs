import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucketPeaks, encodePeaks, decodePeaks, PEAK_COUNT } from '../src/lib/peaks.ts';
import { validPeaks } from '../functions/_lib/peaks.ts';
import { downloadFilename, contentDisposition } from '../functions/_lib/audio.ts';

test('bucketPeaks keeps the loudest sample of each slice, scaled to the loudest of the song', () => {
  const samples = new Float32Array(1000);
  samples[100] = -0.5; // negative samples count: it's about size, not direction
  samples[900] = 1;
  const bars = bucketPeaks([samples], 10);
  assert.equal(bars.length, 10);
  assert.equal(bars[1], 128);
  assert.equal(bars[9], 255);
  assert.deepEqual([...bars].filter((v) => v === 0).length, 8);
});

test('bucketPeaks uses the loudest channel and survives silence and empty input', () => {
  const left = new Float32Array(100);
  const right = new Float32Array(100);
  right[10] = 0.25;
  left[90] = 0.5;
  const bars = bucketPeaks([left, right], 2);
  assert.deepEqual([...bars], [128, 255]); // 0.25 is half of the song's loudest sample (0.5)
  assert.deepEqual([...bucketPeaks([new Float32Array(100)], 4)], [0, 0, 0, 0]);
  assert.deepEqual([...bucketPeaks([], 4)], [0, 0, 0, 0]);
  assert.equal(bucketPeaks([new Float32Array(5)]).length, PEAK_COUNT);
});

test('peaks survive the trip: encode -> URL-safe string -> decode', () => {
  const bytes = Uint8Array.from({ length: PEAK_COUNT }, (_, i) => (i * 7) % 256);
  const text = encodePeaks(bytes);
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodePeaks(text), bytes);
  assert.equal(validPeaks(text), text);
});

test('bad waveforms are dropped instead of breaking anything', () => {
  for (const bad of [null, undefined, '', 'short', '!!!not-base64!!!!!!!!!!!!!!!', 'A'.repeat(701), encodePeaks(new Uint8Array(5)), encodePeaks(new Uint8Array(600))]) {
    assert.equal(decodePeaks(bad), null, `decode ${String(bad).slice(0, 12)}`);
    assert.equal(validPeaks(bad ?? null), null, `valid ${String(bad).slice(0, 12)}`);
  }
});

test('download names come from the project, with unsafe characters removed', () => {
  assert.equal(downloadFilename('Maty Drion', 'Nech To Tak', 2, 'mp3'), 'Maty Drion - Nech To Tak (v2).mp3');
  assert.equal(downloadFilename('AC/DC', 'Who: "Made" <Who>?', 1, 'wav'), 'ACDC - Who Made Who (v1).wav');
  assert.equal(downloadFilename('a'.repeat(400), 'b', 3, 'mp3').length <= 150 + 4, true);
});

test('content-disposition forces a download and keeps Slovak letters', () => {
  const plain = contentDisposition('Maty Drion - Nech To Tak (v2).mp3');
  assert.match(plain, /^attachment; filename="Maty Drion - Nech To Tak \(v2\)\.mp3"; filename\*=UTF-8''Maty%20Drion%20-%20Nech%20To%20Tak%20%28v2%29\.mp3$/);
  const slovak = contentDisposition('Žaneta - Ľúbim ťa (v1).mp3');
  assert.match(slovak, /filename="Zaneta - Lubim ta \(v1\)\.mp3"/);
  assert.match(slovak, /filename\*=UTF-8''%C5%BDaneta/);
  assert.doesNotMatch(contentDisposition('he said "hi"\\.mp3'), /filename="[^"]*"[^;]*"/, 'quotes cannot break out of the header value');
});

test('download names accept a stage label like "Master v1"', () => {
  assert.equal(downloadFilename('A', 'B', 'Master v1', 'wav'), 'A - B (Master v1).wav');
});
