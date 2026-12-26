# MinuteMap

会上说“我去确认”，过两天再看记录，常常忘了这个“我”是谁。MinuteMap 把待办和原话放在一起，点右边的发言人就能回到那一句。

![逐字稿中选中了北码头的决定，右边可以编辑任务和截止日期](docs/preview.png)

下载仓库并解压，双击 `index.html`。示例里有两条决定和两件待办。点逐字稿里没有标记的一行，再选“待办”，就可以补上负责人和日期。手机宽度下点时间码能切回逐字稿。

## 从文字稿开始

点“导入文字稿”，选 [walk.vtt](examples/walk.vtt)，或粘贴下面几行。

```text
[00:04] 方晴：北码头几点开门？
[00:22] 阿朔：决定：先走北码头，趁渔船还没返港。
[00:41] 方晴：待办： @阿朔 2027-03-18 确认码头开放时间。
```

`决定：` 和 `待办：` 会触发标记。待办中的 `@名字` 和有效的 `YYYY-MM-DD` 日期会填入对应字段。普通对话要自己挑选。导入字幕请用 UTF-8 的 VTT 或 SRT，普通文本一行一句，可省略方括号中的时间。

- “保存项目”包含完整逐字稿和修改过的纪要。下次用同一个导入窗口读回 JSON。
- “导出纪要”生成 Markdown，只含已标记的内容。
- “日历”把尚未完成且有日期的待办写成全天事件，可以导入日历软件。

页面没有自动保存。离开、刷新或替换文字稿之前，先保存需要保留的修改。原始文本最多 200 万字符、3000 个片段。工具不录音，也不把音频转成文字。

## English

Open `index.html` after extracting the repository. The language button switches the controls without translating the meeting. Select any transcript line to make a note. Change its type in the notes pane. Clicking its timestamp takes you back to the source.

Import a UTF-8 WebVTT, SRT or plain text file. Use `Decision:`, `Action:` or `TODO:` at the beginning of a speaker's turn for automatic labels. The parser recognizes explicit markers only. It does not infer assignments from conversation.

Save a JSON session before leaving the page or importing another meeting. That file includes the full transcript. Markdown exports include marked lines only. Calendar exports include open actions with deadlines as all-day events. Files are processed in the tab. No server or account is required.

Run `node --test` with Node 20+ for the parser and exporters. [MIT](LICENSE) · #deClaude
