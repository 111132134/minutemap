'use strict';

const byId = (id) => document.getElementById(id);
const M = MinuteMap;
let zh = navigator.language.toLowerCase().startsWith('zh');
const l = (en, cn) => (zh ? cn : en);
const names = () => ({
  none: l('Unmark', '取消标记'),
  decision: l('Decision', '决定'),
  action: l('Action', '待办'),
  note: l('Note', '笔记'),
  all: l('All', '全部'),
});
const englishDemo = `[00:04] Mina: Which path should we take for our first public sound walk?
[00:22] Sol: Decision: Start at the quiet pier before the boats arrive.
[00:41] Ari: Action: Confirm the pier access window with the harbor team.
[01:08] Mina: Let’s leave enough time to listen without headphones.
[01:32] Sol: Action: Print twelve waterproof route cards.
[02:01] Ari: Decision: Keep the route under forty minutes.`;
function fresh(title, raw) {
  return { version: 1, id: crypto.randomUUID(), title, items: M.parse(raw) };
}
const chineseDemo = `[00:04] 小满：第一次带大家去听海，我们从哪儿出发？\n[00:22] 阿朔：决定：从北码头开始，赶在渔船回港前录下潮声。\n[00:41] 阿里：待办：和港口值班室确认清晨可以进入码头的时段。\n[01:08] 小满：中间留几分钟，大家摘下耳机，听听周围的声音。\n[01:32] 阿朔：待办：印好十二份防水路线卡。\n[02:01] 阿里：决定：整条路线控制在四十分钟以内。`;
let session = fresh(l('The harbor sound walk', '北码头听音散步'), l(englishDemo, chineseDemo));
session.items[2].owner = l('Ari', '阿里');
session.items[2].due = '2027-03-18';
session.items[4].owner = l('Sol', '阿朔');
session.items[4].due = '2027-03-20';
let sample = true,
  selected = 1,
  filter = 'all',
  notice;
const node = (tag, text, cls = '') => {
  const el = document.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
function notify(text) {
  clearTimeout(notice);
  byId('message').textContent = text;
  notice = setTimeout(() => {
    byId('message').textContent = '';
  }, 4500);
}
const playback = createPlayback({ l, notify, redraw: transcript });
playback.use(session.items);

function label(c, i) {
  return (c.start === null ? '#' + (i + 1) : M.clock(c.start)) + (c.speaker ? '  /  ' + c.speaker : '');
}
function view(notes) {
  byId('desk').dataset.view = notes ? 'notes' : 'transcript';
  byId('terms').setAttribute('aria-pressed', String(!notes));
  byId('minutes').setAttribute('aria-pressed', String(notes));
}
byId('terms').onclick = () => view(false);
byId('minutes').onclick = () => view(true);

function choose(i, toNotes) {
  selected = i;
  const item = session.items[i];
  if (toNotes) {
    if (item.kind === 'none') item.kind = 'note';
    filter = 'all';
  } else {
    byId('search').value = '';
    playback.seek(item.start);
  }
  draw();
  view(toNotes);
  const target = byId((toNotes ? 'card' : 'cue') + i);
  target.scrollIntoView({ block: 'nearest' });
  (toNotes ? target.querySelector('textarea') : target).focus({ preventScroll: true });
}
function transcript() {
  const cards = byId('cues'),
    track = byId('track');
  cards.replaceChildren();
  track.replaceChildren();
  track.style.gap = (session.items.length > 70 ? 0 : session.items.length > 30 ? 1 : 3) + 'px';
  const query = byId('search').value.trim().toLowerCase();
  session.items.forEach((c, i) => {
    const next = session.items[i + 1];
    const bar = node('button', '', c.kind + (selected === i ? ' chosen' : ''));
    bar.style.flexGrow = c.start == null ? 1 : Math.max(1, (c.end ?? next?.start ?? c.start + 14) - c.start);
    bar.title = label(c, i);
    bar.tabIndex = -1;
    bar.setAttribute('aria-label', bar.title);
    bar.onclick = () => choose(i, false);
    track.append(bar);
    if (query && !(c.speaker + ' ' + c.text).toLowerCase().includes(query)) return;
    const row = node('div', '', 'cueRow ' + c.kind + (i === selected ? ' active' : ''));
    row.id = 'row' + i;
    const seekable = playback.attached && c.start !== null;
    const stamp = node(seekable ? 'button' : 'span', c.start === null ? '#' + (i + 1) : M.clock(c.start), 'stamp');
    if (seekable) {
      stamp.title = l('Seek to ', '跳转至 ') + stamp.textContent;
      stamp.setAttribute('aria-label', stamp.title);
      stamp.onclick = () => playback.seek(c.start);
    }
    const btn = node('button', '', 'cue');
    btn.id = 'cue' + i;
    const quote = node('span', '', 'quote');
    if (c.speaker) quote.append(node('b', c.speaker));
    quote.append(document.createTextNode(c.text));
    btn.append(
      quote,
      node('span', c.kind === 'none' ? l('+ Note', '+ 笔记') : names()[c.kind], 'badge')
    );
    btn.onclick = () => choose(i, true);
    row.append(stamp, btn);
    cards.append(row);
  });
  if (!cards.children.length) cards.append(node('p', l('No matching cues.', '没有匹配的片段。'), 'empty'));
  playback.refresh();
}
function annotation(c, i) {
  const card = node('article', '', c.kind + (i === selected ? ' active' : ''));
  card.id = 'card' + i;
  const tag = node('div', '', 'tagline');
  const kind = node('select', '', 'badge');
  kind.setAttribute('aria-label', l('Classification', '分类'));
  for (const k of M.kinds) kind.add(new Option(names()[k], k, false, k === c.kind));
  kind.onchange = () => {
    c.kind = kind.value;
    draw();
  };
  const source = node('button', '↖ ' + label(c, i), 'source');
  source.onclick = () => choose(i, false);
  tag.append(kind, source);
  const body = node('textarea');
  body.rows = 2;
  body.value = c.body;
  body.setAttribute('aria-label', l('Edit note', '编辑内容'));
  body.oninput = () => {
    c.body = body.value;
  };
  card.append(tag, body);
  if (c.kind === 'action') {
    const meta = node('div', '', 'meta');
    for (const [field, type, hint] of [
      ['owner', 'text', l('Owner', '负责人')],
      ['due', 'date', l('Due date', '截止日期')],
    ]) {
      const input = node('input');
      input.type = type;
      input.value = c[field];
      input.placeholder = hint;
      input.setAttribute('aria-label', hint);
      input.oninput = () => {
        c[field] = input.value;
      };
      meta.append(input);
    }
    const done = node('input');
    done.type = 'checkbox';
    done.checked = c.done;
    done.onchange = () => {
      c.done = done.checked;
    };
    const wrap = node('label');
    wrap.append(done, l('Done', '完成'));
    meta.append(wrap);
    card.append(meta);
  }
  return card;
}
function draw() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  for (const el of document.querySelectorAll('[data-zh]')) {
    el.dataset.en ??= el.textContent;
    el.textContent = l(el.dataset.en, el.dataset.zh);
  }
  byId('language').textContent = l('中文', 'EN');
  byId('title').value = session.title;
  byId('search').placeholder = l('Find a line', '查找原话');
  byId('origin').textContent = sample ? l('Sample meeting', '示例会议') : l('Local transcript', '本地文字稿');
  const all = session.items;
  byId('length').textContent = all.length + l(' cues', ' 个片段');
  transcript();
  const filters = byId('filters'),
    cards = byId('cards');
  filters.replaceChildren();
  cards.replaceChildren();
  for (const k of ['all', 'action', 'decision', 'note']) {
    const count = all.filter((c) => c.kind !== 'none' && (c.kind === k || k === 'all')).length;
    const btn = node('button', names()[k] + ' ' + count);
    btn.setAttribute('aria-pressed', String(k === filter));
    btn.onclick = () => {
      filter = k;
      draw();
    };
    filters.append(btn);
  }
  all.forEach((c, i) => {
    if (c.kind !== 'none' && (filter === 'all' || c.kind === filter)) cards.append(annotation(c, i));
  });
  if (!cards.children.length)
    cards.append(
      node(
        'p',
        l(
          'Pick a transcript line to mark it. Change its label here.',
          '点选逐字稿中的一句话，再在这里选择分类。'
        ),
        'empty'
      )
    );
}
function download(file, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
  const link = node('a');
  link.href = url;
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
byId('language').onclick = () => {
  zh = !zh;
  draw();
};
byId('title').oninput = (e) => {
  session.title = e.target.value;
};
byId('search').oninput = transcript;
byId('load').onclick = () => byId('importer').showModal();
byId('close').onclick = () => byId('importer').close();
byId('save').onclick = () => download('minutemap.json', JSON.stringify(session, null, 2), 'application/json');
for (const format of ['srt', 'vtt']) {
  byId(format).onclick = () => {
    try {
      const { text, skipped } = M.subtitles(session.items, format);
      download('transcript.' + format, text, format === 'vtt' ? 'text/vtt' : 'application/x-subrip');
      if (skipped) notify(l('Skipped ' + skipped + ' lines without timestamps.', '已略过 ' + skipped + ' 条无时间码原文。'));
    } catch (err) {
      notify(err.message);
    }
  };
}
byId('export').onclick = () => {
  if (!session.items.some((c) => c.kind !== 'none'))
    return notify(l('Mark a line before exporting.', '请先标记需要导出的片段。'));
  download('minutes.md', M.markdown(session, zh), 'text/markdown');
};
byId('ics').onclick = () => {
  if (!session.items.some((c) => c.kind === 'action' && !c.done && c.due)) {
    return notify(l('Add a due date to an open action first.', '请给未完成的待办填入截止日期。'));
  }
  download('actions.ics', M.calendar(session), 'text/calendar');
};
byId('raw').oninput = () => {
  byId('file').value = '';
  byId('apply').disabled = false;
  byId('error').textContent = '';
};
byId('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  byId('apply').disabled = true;
  byId('raw').disabled = byId('file').disabled = true;
  byId('error').textContent = '';
  try {
    if (file.size > 24 * 1024 * 1024) throw Error('File exceeds 24 MiB / 文件超过 24 MiB');
    byId('raw').value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    byId('apply').disabled = false;
  } catch (error) {
    byId('error').textContent = error.message;
  } finally {
    byId('raw').disabled = byId('file').disabled = false;
  }
};
byId('apply').onclick = () => {
  const raw = byId('raw').value.trim();
  try {
    const loaded = raw.startsWith('{') ? M.restore(raw) : fresh(l('Untitled meeting', '未命名会议'), raw);
    playback.use(loaded.items);
    session = loaded;
    sample = false;
    selected = -1;
    filter = 'all';
    view(false);
    for (const field of ['search', 'raw', 'file']) byId(field).value = '';
    byId('error').textContent = '';
    byId('importer').close();
    draw();
  } catch (error) {
    byId('error').textContent = error.message;
  }
};
draw();
