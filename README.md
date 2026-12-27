# MinuteMap

把会议逐字稿和本地录音放在一起，点时间码回听，点原话记下决定和待办。录音和视频留在本机，页面不录音、不转写。

![MinuteMap 文字稿、字幕导出和可编辑的会议纪要](docs/preview.png)

## 整理一次会议

解压后双击 `index.html`。试试[两人同时说话的试音记录](examples/soundcheck.srt)，或点“导入文字稿”粘贴下面几行。

```text
[00:04] 方晴：北码头几点开门？
00:22 阿朔：决定：先走北码头，趁渔船还没返港。
[00:41.300] 方晴：待办： @阿朔 2027-03-18 确认码头开放时间。
```

- “决定：”“待办：”会自动标记。待办里的 `@名字` 和有效的 `YYYY-MM-DD` 日期会填到对应字段。点普通对话可补笔记或更改分类。
- 选择对应的音频或视频，用浏览器自带的播放器控制播放。点下划线时间码定位，点纪要里的来源回到原话。播放时高亮当前行。手动滚动逐字稿会暂停自动跟随。先清空搜索框，再点“跟随播放”恢复。
- “保存项目”生成 JSON，含原文和编辑过的纪要。下次导入 JSON 后重新选择媒体文件。“导出纪要”生成 Markdown。“日历”导出有日期的未完成待办。页面不自动保存，请在刷新、关闭或更换文字稿前保存项目。

## In English

Open `index.html` locally. Try [walk.vtt](examples/walk.vtt) or import a UTF-8 VTT, SRT or plain text transcript. Prefix a turn with `Decision:`, `Action:` or `TODO:` to label it. Click any turn to add or edit a note.

Choose a local recording your browser can play. Click an underlined timestamp to seek. Manual scrolling in the transcript suspends following. Clear the search field and click **Follow** to resume. Clicking a note's source takes you back to the quote.

Save the JSON session before closing or replacing the transcript. It includes the text and edits. Select your recording again after reopening. Markdown includes marked items only. Calendar files include open tasks with deadlines. The page does not record, transcribe or upload media.

## 字幕 · Subtitles

SRT 和 WebVTT 使用带时间码的原文，按开始时间排序。未标时间的行留在项目里。只写开始时间时，字幕显示到下个时间码，最长 6 秒。重叠部分会同时显示两人原话。原文和展开后的字幕各限 200 万字符、3000 个片段。

SRT and WebVTT exports use the original words, sorted by start time. Untimed turns stay in the session. A start-only cue lasts until the next timestamp or six seconds, whichever comes first. Overlapping voices share the screen. Both input and expanded subtitles are limited to two million characters and 3,000 cues.

Run `node --test` with Node 20+ to check parsing, playback timing and exports. 在项目目录运行同一命令可测试解析、时间定位和导出。

[MIT](LICENSE) · #deClaude
