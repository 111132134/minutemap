const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('./core.js');

const overlap = `WEBVTT

00:00:01.125 --> 00:00:04.200
<v Echo>Decision: Open the east door.</v>

00:00:02.010 --> 00:00:03.050
<v Tao>I'll bring the key.</v>`;

test('overlapping voices share the middle interval, then the earlier voice resumes', () => {
  const items = M.parse(overlap);
  const timed = M.ranges(items);
  assert.deepEqual([0, 1.125, 2.01, 3.05, 4.2].map(t => M.currentLine(timed, t)), [-1, 0, 1, 0, -1]);
  const srt = M.subtitles(items, 'srt');
  assert.equal(srt.skipped, 0);
  assert.deepEqual(M.parse(srt.text).map(c => [c.start, c.end]), [[1.125, 2.01], [2.01, 3.05], [3.05, 4.2]]);
  assert.ok(srt.text.includes("2\n00:00:02,010 --> 00:00:03,050\nEcho: Decision: Open the east door.\nTao: I'll bring the key."));
});

test('sorts timestamps without changing project order or using edited notes', () => {
  const items = M.parse('00:00:20.7 Sam: Later\nNo timestamp\n[00:02.1] A: Hello\n00:04 B: Action: Go');
  items[3].body = 'Confidential note';
  const result = M.subtitles(items, 'vtt');
  assert.equal(result.skipped, 1);
  assert.ok(result.text.startsWith('WEBVTT\n\n00:00:02.100 --> 00:00:04.000'));
  assert.ok(result.text.includes('B: Action: Go'));
  assert.ok(!result.text.includes('Confidential'));
  assert.equal(items[0].start, 20.7);
  const parsed = M.parse(result.text);
  assert.deepEqual(parsed.map(c => c.end), [4, 10, 26.7]);
  assert.equal(M.currentLine(M.ranges(items), 2.1), 2);
});

test('simultaneous starts are stable and exact ties do not create zero-length subtitles', () => {
  const cues = M.parse('[00:03] First\n[00:03] Second\n[00:04] Third');
  assert.deepEqual(M.ranges(cues).map(c => c.end), [4000, 4000, 10000]);
  assert.equal(M.currentLine(M.ranges(cues), 3), 1);
  const { text } = M.subtitles(cues, 'vtt');
  assert.ok(text.includes('First\nSecond'));
  assert.equal(M.parse(text).length, 2);
});

test('escape cue text and preserve literal characters in a round trip', () => {
  const cues = M.parse('[01:01:03.009] A: 2 < 3 & 4 > 1 --> done');
  for (const format of ['vtt', 'srt']) {
    const { text } = M.subtitles(cues, format);
    assert.ok(text.includes('2 &lt; 3 &amp; 4 &gt; 1 --&gt; done'));
    assert.equal(M.parse(text)[0].text, cues[0].text);
  }
});

test('reject missing, invalid or unrepresentable times and bound overlapping output', () => {
  assert.throws(() => M.subtitles(M.parse('No time'), 'srt'));
  assert.throws(() => M.parse('00:72 Mira: No'));
  assert.throws(() => M.parse('[00:00.0001] No'));
  for (const [start,end] of [[1,1.0001], [-1,4], [NaN,2], [null,2], [3600000, null]]) {
    assert.throws(() => M.ranges([{start, end}]));
  }
  const many = Array.from({ length: 100 }, (_, i) =>
    ({ start: i, end: 200, speaker: '', text: 'x'.repeat(500) }));
  assert.throws(() => M.subtitles(many, 'vtt'), /overlapping/);
});
