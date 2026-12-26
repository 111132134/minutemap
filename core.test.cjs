const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const M = require('./core.js');
const data = (raw) => ({ id: 'case1', version: 1, title: 'Review', items: M.parse(raw) });

test('VTT voices, cue count and milliseconds', () => {
  const items = M.parse(readFileSync(__dirname + '/examples/walk.vtt', 'utf8'));
  assert.equal(items.length, 6);
  assert.equal(items[2].start, 41.3);
  assert.equal(items[2].speaker, 'Ari');
  assert.equal(items[1].kind, 'decision');
});
test('numbered SRT with CRLF and multiline text', () => {
  const [item] = M.parse('1\r\n01:02:03,010 --> 01:02:04,500\r\nRi: Hello\r\nthere.');
  assert.equal(item.start, 3723.01);
  assert.equal(M.clock(item.start), '01:02:03');
  assert.equal(item.text, 'Hello there.');
});
test('markers and dates without guessing a speaker', () => {
  const [a, d, n] = M.parse(
    '[01:20] 青禾：待办： @小安 2028-02-29 确认时间\nDecision: Go\nAn ordinary sentence'
  );
  assert.deepEqual([a.owner, a.due, a.start], ['小安', '2028-02-29', 80]);
  assert.equal(d.kind, 'decision');
  assert.equal(d.speaker, '');
  assert.equal(n.kind, 'none');
  assert.equal(M.validDate('2027-02-29'), false);
});
test('notes never run HTML', () => {
  const s = data('Action: <img src=x>');
  s.items[0].done = true;
  const text = M.markdown(s);
  assert.match(text, /\[x\] &lt;img/);
  assert.ok(!text.includes('<img'));
});
test('calendar includes open dated actions only with folded UTF-8 lines', () => {
  const s = data('Action: 2028-02-29 ' + '耳机'.repeat(40) + ',东区\nAction: 2027-04-01 skip\nTODO: undated');
  s.items[1].done = true;
  const cal = M.calendar(s, new Date('2027-01-01T00:00Z'));
  assert.equal(cal.match(/BEGIN:VEVENT/g).length, 1);
  assert.ok(cal.includes('DTEND;VALUE=DATE:20280301'));
  assert.ok(cal.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  assert.ok(cal.replace(/\r\n /g, '').includes('耳机'.repeat(40) + '\\,东区'));
});
test('session round trip and rejection', () => {
  const s = data('A: Decision: Wait');
  assert.deepEqual(M.restore(JSON.stringify(s)), s);
  s.items[0].kind = 'invalid';
  assert.throws(() => M.restore(JSON.stringify(s)));
});
test('invalid transcript and backwards time fail', () => {
  for (const raw of ['', 'WEBVTT\n\n', '[00:61] Bad', '00:00:03,000 --> 00:00:02,999\nNo']) {
    assert.throws(() => M.parse(raw));
  }
});
