'use strict';

function createPlayback({ l, notify, redraw }) {
  const el = id => document.getElementById(id);
  const list = el('cues');
  const open = el('openMedia');
  const input = el('mediaFile');
  let media = null;
  let fileName = '';
  let timed = [];
  let playing = -1;
  let follow = true;
  let expectedScroll = 0;

  function controls() {
    el('mediaName').textContent = open.disabled ? l('Opening…', '正在打开…') :
      fileName || l('Open a local file to seek by timestamp', '选择本机文件后，点时间码定位');
    el('mediaName').title = fileName;
    el('player').hidden = !media;
    el('follow').disabled = !timed.length;
    el('follow').setAttribute('aria-pressed', String(follow && timed.length > 0));
    list.classList.toggle('listening', !!media);
  }

  // The transcript is its own scroll region. Never scroll the page or move
  // focus on time updates, including while someone is typing in the notes.
  function reveal() {
    const line = el('row' + playing);
    if (!follow || !line || !list.clientHeight || el('search').value.trim()) return;
    const view = list.getBoundingClientRect();
    const box = line.getBoundingClientRect();
    if (box.top < view.top || box.bottom > view.bottom) {
      list.scrollTop += box.top - view.top - Math.max(0, (view.height - box.height) / 3);
      expectedScroll = list.scrollTop;
    }
  }

  function mark(i, on) {
    const row = el('row' + i);
    if (row) {
      if (on) row.setAttribute('aria-current', 'time');
      else row.removeAttribute('aria-current');
    }
    el('track').children[i]?.classList.toggle('playing', on);
  }
  function sync(force = false) {
    const i = media && !media.ended ? MinuteMap.currentLine(timed, media.currentTime) : -1;
    if (i !== playing || force) {
      if (playing !== -1) mark(playing, false);
      playing = i;
      if (i !== -1) mark(i, true);
      if (!force) reveal();
    }
  }
  function setFollow(value) {
    follow = value;
    controls();
    if (follow) reveal();
  }
  function manual() {
    if (media && follow && list.scrollHeight > list.clientHeight) setFollow(false);
  }
  list.addEventListener('wheel', manual, { passive: true });
  list.addEventListener('touchmove', manual, { passive: true });
  list.addEventListener('scroll', () => {
    if (Math.abs(list.scrollTop - expectedScroll) > 1) manual();
    expectedScroll = list.scrollTop;
  });
  el('follow').onclick = () => setFollow(!follow);

  function seek(seconds) {
    if (!media || seconds === null) return;
    if (seconds >= media.duration) {
      notify(l('This timestamp is outside the selected media.', '这个时间码超出了当前媒体的时长。'));
      return;
    }
    try {
      media.currentTime = seconds;
      sync();
    } catch {
      notify(l('Could not seek in this file.', '当前文件无法跳到这个位置。'));
    }
  }
  el('rewind').onclick = () => seek(Math.max(0, media.currentTime - 5));
  el('forward').onclick = () => seek(Math.max(0, Math.min(media.duration - 0.001, media.currentTime + 5)));

  function release(element) {
    const url = element.src;
    element.pause();
    element.removeAttribute('src');
    element.load();
    element.remove();
    URL.revokeObjectURL(url);
  }
  function detach() {
    if (!media) return;
    const old = media;
    media = null;
    fileName = '';
    release(old);
    controls();
    redraw();
  }
  el('detach').onclick = detach;
  open.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file || open.disabled) return;
    open.disabled = true;
    controls();
    const video = file.type.startsWith('video/') || (!file.type && /\.(mp4|webm|m4v|mov|mkv)$/i.test(file.name));
    const candidate = document.createElement(video ? 'video' : 'audio');
    candidate.preload = 'metadata';
    candidate.controls = true;
    candidate.playsInline = true;
    candidate.setAttribute('aria-label', file.name);
    let timer;
    try {
      // Keep the previous player intact until the new file has usable metadata.
      await new Promise((resolve, reject) => {
        timer = setTimeout(reject, 15000);
        candidate.onloadedmetadata = resolve;
        candidate.onerror = reject;
        candidate.src = URL.createObjectURL(file);
      });
      if (!Number.isFinite(candidate.duration) || candidate.duration <= 0) throw Error();
    } catch {
      release(candidate);
      notify(l('Cannot play this file. Try another local audio or video format.',
        '无法播放这个文件，请换一种本机支持的音视频格式。'));
      return;
    } finally {
      clearTimeout(timer);
      candidate.onloadedmetadata = candidate.onerror = null;
      open.disabled = false;
      controls();
    }
    if (media) release(media);
    media = candidate;
    fileName = file.name;
    el('native').replaceChildren(media);
    for (const event of ['timeupdate', 'seeking', 'seeked', 'play', 'ended']) {
      media.addEventListener(event, () => { if (media === candidate) sync(); });
    }
    media.onerror = () => {
      if (media !== candidate) return;
      detach();
      notify(l('Playback failed. The transcript is unchanged.', '播放失败，文字稿已保留。'));
    };
    setFollow(true);
    redraw();
    if (!timed.length) notify(l('Add timestamps to follow playback.', '当前文字稿没有时间码，无法跟随播放。'));
  };

  return {
    get attached() { return !!media; },
    seek,
    use(items) {
      timed = MinuteMap.ranges(items);
      media?.pause();
      follow = true;
      list.scrollTop = expectedScroll = 0;
    },
    refresh() {
      controls();
      sync(true);
    },
  };
}
