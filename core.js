'use strict';

const MinuteMap = (() => {
  const kinds = ['none', 'action', 'decision', 'note'];
  const timePattern = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/;
  function seconds(stamp) {
    const m = timePattern.exec(stamp);
    if (!m || +m[2] > 59 || +m[3] > 59) throw Error('Invalid timestamp / 时间码有误');
    return +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +(m[4] || '').padEnd(3, '0') / 1000;
  }

  function clock(value) {
    if (value == null) return '—';
    const h = Math.floor(value / 3600);
    const parts = [Math.floor(value / 60) % 60, Math.floor(value) % 60];
    if (h) parts.unshift(h);
    return parts.map((v) => String(v).padStart(2, '0')).join(':');
  }

  const lastMs = 3600000000 - 1; // 999:59:59.999
  function millis(seconds) {
    const ms = Math.round(seconds * 1000);
    if (!Number.isFinite(seconds) || seconds < 0 || ms > lastMs)
      throw Error('Invalid timestamp / 时间码有误');
    return ms;
  }

  // Keep source indices stable even if a pasted transcript is out of order.
  function ranges(items) {
    const timed = [];
    items.forEach(({ start, end }, index) => {
      if (start === null && end === null) return;
      const a = millis(start);
      const b = end === null ? null : millis(end);
      if ((b !== null && b <= a) || a === lastMs)
        throw Error('End must follow start by at least 1 ms / 字幕至少持续 1 毫秒');
      timed.push({ start: a, end: b, index });
    });
    timed.sort((a, b) => a.start - b.start);
    let next = lastMs;
    for (let i = timed.length - 1; i >= 0; i--) {
      const row = timed[i];
      if (timed[i + 1]?.start > row.start) next = timed[i + 1].start;
      if (row.end === null) row.end = Math.min(next, row.start + 6000);
    }
    return timed;
  }

  function currentLine(timed, seconds) {
    const ms = Math.floor(seconds * 1000 + 1e-7);
    let low = 0, high = timed.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (timed[middle].start <= ms) low = middle + 1;
      else high = middle;
    }
    for (let i = low - 1; i >= 0; i--)
      if (ms < timed[i].end) return timed[i].index;
    return -1;
  }

  function subtitles(items, format) {
    if (format !== 'srt' && format !== 'vtt') throw Error('Unknown subtitle format');
    const srt = format === 'srt';
    const timed = ranges(items);
    if (!timed.length) throw Error('No timestamps to export / 没有可导出的时间码');
    const stamp = ms => {
      const parts = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60];
      return parts.map(n => String(n).padStart(2, '0')).join(':') +
        (srt ? ',' : '.') + String(ms % 1000).padStart(3, '0');
    };
    const lines = [];
    const edges = [];
    for (const { start, end, index } of timed) {
      const { speaker, text } = items[index];
      if (!text.trim()) throw Error('Missing cue text / 片段缺少内容');
      lines[index] = (speaker ? speaker + ': ' + text : text)
        .replace(/[\r\n\0]+/g, ' ').trim()
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      edges.push({ time: start, index, enter: true }, { time: end, index, enter: false });
    }
    edges.sort((a, b) => a.time - b.time);
    // Split at starts and ends so simultaneous speakers share a subtitle.
    // Bound expanded text before joining heavily overlapping inputs.
    const active = new Set();
    const blocks = srt ? [] : ['WEBVTT'];
    let cursor = 0, count = 0, length = 0, visible = 0;
    for (const { time, index, enter } of edges) {
      if (time > cursor && active.size) {
        length += visible + 48;
        if (++count > 3000 || length > 2000000)
          throw Error('Too many overlapping subtitles. Split the transcript / 字幕重叠过多，请分段导出');
        const heading = (srt ? count + '\n' : '') + stamp(cursor) + ' --> ' + stamp(time);
        blocks.push([heading, ...Array.from(active, i => lines[i])].join('\n'));
      }
      if (enter) active.add(index);
      else active.delete(index);
      visible += (enter ? 1 : -1) * (lines[index].length + 1);
      cursor = time;
    }
    return { text: blocks.join('\n\n') + '\n', skipped: items.length - timed.length };
  }

  function validDate(s) {
    if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().startsWith(s);
  }

  function cue(raw, start = null, end = null) {
    const voice = raw.match(/^<v(?:\.[^\s>]+)?\s+([^>]+)>/i);
    const plain = raw
      .replace(/<\/?(?:v|b|i|u|c|ruby|rt)(?:\.[^ >]+)?(?: [^>]*)?>/gi, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .trim();
    const name = /^([^:：\n]{1,40})[:：]\s*(.+)$/u.exec(plain);
    const action = /^(?:action(?: item)?|todo|to-do|待办|行动项|任务)\s*[:：-]\s*/i;
    const decision = /^(?:decision|decided|决定|决议|结论)\s*[:：-]\s*/i;
    const hasSpeaker = !voice && name && !action.test(plain) && !decision.test(plain);
    const speaker = (voice ? voice[1] : hasSpeaker ? name[1] : '').trim();
    const text = hasSpeaker ? name[2] : plain;
    if (!text.trim()) throw Error('Missing cue text / 片段缺少内容');
    const kind = action.test(text) ? 'action' : decision.test(text) ? 'decision' : 'none';
    const owner = text.match(/(?:^|\s)@([\p{L}\p{N}_.-]+)/u)?.[1] || '';
    const date = text.match(/\b[1-9]\d{3}-\d{2}-\d{2}\b/)?.[0] || '';
    const body = text.replace(action, '').replace(decision, '');
    return {
      start,
      end,
      speaker,
      text,
      kind,
      body: body || text,
      owner: kind === 'action' ? owner : '',
      due: kind === 'action' && validDate(date) ? date : '',
      done: false,
    };
  }

  function parse(raw) {
    const text = raw
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    if (!text) throw Error('Paste transcript lines first / 请先粘贴文字稿');
    if (text.length > 2000000) throw Error('Text exceeds 2M characters / 内容超过 200 万字符');
    const items = [];
    if (/^WEBVTT\b/.test(text) || /^\s*\d+:[\d:.,]+\s+-->/m.test(text)) {
      for (let block of text.split(/\n[ \t]*\n/)) {
        block = block.trim();
        if (/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
        const lines = block.split('\n');
        if (!lines[0].includes('-->')) lines.shift();
        const times = (lines.shift() || '').match(/^(\S+)\s+-->\s+(\S+)/);
        if (!times) throw Error('Malformed cue / 字幕段落格式有误');
        const a = seconds(times[1]),
          b = seconds(times[2]);
        if (b <= a) throw Error('End must follow start / 字幕结束时间应晚于开始时间');
        items.push(cue(lines.join(' '), a, b));
      }
    } else {
      for (const line of text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)) {
        const match = line.match(/^\[([\d:.,]+)\]\s*(.*)$/) ||
          line.match(/^(\d{1,3}:\d{1,2}(?::\d{2})?(?:[.,]\d+)?)\s+(.+)$/);
        items.push(match ? cue(match[2], seconds(match[1])) : cue(line));
      }
    }
    if (items.length < 1 || items.length > 3000) throw Error('Expected 1–3000 cues / 需有 1 到 3000 个片段');
    ranges(items);
    return items;
  }

  function restore(raw) {
    const obj = JSON.parse(raw);
    const validTime = (n) => n === null || (typeof n === 'number' && Number.isFinite(n) && n >= 0);
    if (
      !obj ||
      obj.version !== 1 ||
      typeof obj.title !== 'string' ||
      typeof obj.id !== 'string' ||
      !/^[\w-]{1,80}$/.test(obj.id) ||
      !Array.isArray(obj.items) ||
      !obj.items.length ||
      obj.items.length > 3000 ||
      !obj.items.every(
        (c) =>
          c &&
          kinds.includes(c.kind) &&
          typeof c.done === 'boolean' &&
          [c.speaker, c.text, c.body, c.owner, c.due].every((v) => typeof v === 'string') &&
          validTime(c.start) &&
          validTime(c.end) &&
          (c.end === null || (c.start !== null && c.end > c.start)) &&
          (!c.due || validDate(c.due))
      )
    )
      throw Error('Invalid MinuteMap session / 项目文件格式有误');
    ranges(obj.items);
    return obj;
  }

  function md(s) {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\s+/g, ' ')
      .replace(/([\\`*_[\]#|~!])/g, '\\$1');
  }

  function markdown(session, zh = false) {
    const lines = ['# ' + md(session.title || 'MinuteMap')];
    for (const [kind, name] of [
      ['decision', zh ? '决定' : 'Decisions'],
      ['action', zh ? '待办' : 'Actions'],
      ['note', zh ? '笔记' : 'Notes'],
    ]) {
      const items = session.items.filter((c) => c.kind === kind);
      if (!items.length) continue;
      lines.push('', '## ' + name, '');
      for (const c of items) {
        const todo = kind === 'action';
        const prefix = todo ? (c.done ? '[x] ' : '[ ] ') : '';
        const meta = [todo && c.owner && '@' + c.owner, todo && c.due, c.speaker, clock(c.start)].filter(
          Boolean
        );
        lines.push('- ' + prefix + md(c.body) + '  (' + meta.map(md).join(' · ') + ')');
      }
    }
    return lines.join('\n') + '\n';
  }

  function calendar(session, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MinuteMap//Action items//EN'];
    const text = (s) => s.replace(/([\\;,])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
    session.items.forEach((c, i) => {
      if (c.kind !== 'action' || c.done || !c.due) return;
      if (!validDate(c.due)) throw Error('Invalid deadline / 日期有误');
      const tomorrow = new Date(c.due + 'T00:00:00Z');
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + session.id + '-' + i + '@minutemap.local',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + c.due.replaceAll('-', ''),
        'DTEND;VALUE=DATE:' + tomorrow.toISOString().slice(0, 10).replaceAll('-', ''),
        'SUMMARY:' + text(c.body),
        'DESCRIPTION:' + text([session.title, c.owner, clock(c.start)].filter(Boolean).join(' · ')),
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    const encoder = new TextEncoder();
    return (
      lines
        .map((line) => {
          let out = '',
            length = 0;
          for (const ch of line) {
            const n = encoder.encode(ch).length;
            if (length + n > 75) {
              out += '\r\n ';
              length = 1;
            }
            out += ch;
            length += n;
          }
          return out;
        })
        .join('\r\n') + '\r\n'
    );
  }

  return { parse, clock, validDate, kinds, restore, markdown, calendar, ranges, currentLine, subtitles };
})();
if (typeof module !== 'undefined') module.exports = MinuteMap;
