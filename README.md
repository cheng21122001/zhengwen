# 征文

本月在征、Yuri 有资格投的中文和英文文学比赛。线上：https://cheng21122001.github.io/zhengwen/

## 数据怎么来

她 Mac 上的 Claude 本地定时任务「每月文学征文整理」（`~/.claude/scheduled-tasks/zhengwen-monthly`）每月 1 号 9:00 跑：
搜索、用 Chrome 读奖金猎人（JS 渲染，WebFetch 读不到）、核对资格，改 `data/contests.json` 和 `data/calendar.json`，
`tools/check-data.mjs` 通过后直接推 main，`publish.yml` 发布。电脑没开就等下次开 Claude 时补跑。

云端 routine 因为环境网络受限跑不通，已停用。`sync-data.yml`（从 `claude/` 分支取数据）留着备用，云端网络放开后可以再启用。

手动改数据：直接改 `data/contests.json`，跑 `node tools/check-data.mjs`，推 main。

## 页面

- 按截止日从近到远排；21 天内截止的标「即将截止」，已截止的默认隐藏。
- 想投 / 已投 / 不投 的标记存在各设备浏览器的 localStorage 里，按比赛 `id` 记，不同设备不互通。
- 改了页面文件（不含数据）要把 `sw.js` 顶部的 VERSION 加一。
- 本地预览：`python3 -m http.server 8821`。图标源稿是 `tools/icon.html`，改完跑 `tools/make-icons.sh`（无头 Chrome 截图，要本机有 Songti SC）。

## data/calendar.json（全年惯例）

每年固定举办、她有资格或可能有资格投的比赛，app 的「全年惯例」按 `close_month` 分组，从本月往后排。
字段：`id` `name` `organizer` `region` `open_month` `close_month`（1–12，不知道填 null，跨年如 10→1 也行）
`window`（往届征件期原话，如「2026 届 6 月 1 日至 8 月 2 日」）`last_seen`（最近核实的届次年份）
`status`（可投 / 待确认）`eligibility` `genres` `theme` `script` `ai` `essay_style` `notes`（可选）`link`。
`lang`、`fee` 可选，含义同 contests.json。限设籍、限本国国籍的比赛不收进来。

## data/contests.json 格式

```json
{
  "updated": "2026-12-01",            // 整理日期
  "month": "2026-12",
  "summary": "本月共找到 N 个……",     // 一句话
  "contests": [{
    "id": "lin-rong-san-2027",         // 稳定 id：拼音或英文短横线 + 届次年份；同一届比赛每月沿用同一个 id
    "name": "第二十三届林荣三文学奖",
    "organizer": "林荣三文化公益基金会",
    "region": "台湾",                   // 台湾 / 香港 / 新加坡 / 马来西亚 / 中国大陆 / 国际 / 其他
    "lang": "中文",                     // 可省略，省略按中文；英文比赛填「英文」，script 也填「英文」
    "deadline": "2027-03-31",           // YYYY-MM-DD，按主办方当地日期
    "deadline_tz": "台北时间 23:59，邮戳为凭",
    "status": "可投",                   // 可投 / 待确认
    "pending_reason": "",               // 待确认时必填：含糊在哪
    "eligibility": "不限国籍，须以中文写作",
    "genres": ["小说", "散文"],          // 小说 / 散文 / 新诗 / 剧本 / 评论 / 其他
    "length": "短篇小说 5000–10000 字；散文 3000–6000 字",
    "script": "繁体",                   // 繁体 / 简体 / 繁简皆可 / 未说明
    "submit": "网上",                   // 网上 / 邮寄 / 网上或邮寄
    "prize": "小说首奖新台币 50 万",
    "fee": "免费",                      // 可省略；英文比赛多数收报名费，写清币种
    "ai": "禁止",                       // 禁止 / 限制使用 / 未提及 / 允许
    "essay_style": false,               // 命题作文或限时现场写作 = true
    "essay_note": "",                   // essay_style 为 true 时写清楚是哪种
    "notes": "",                        // 可选
    "link": "https://..."
  }],
  "upcoming": [{ "name": "...", "expected": "2027-01 前后", "basis": "往届 1 月公布简章", "link": "https://..." }],
  "excluded": [{ "name": "...", "reason": "限设籍" }],
  "sources": [{ "url": "https://...", "title": "..." }]
}
```

## data/journals.json（常年收稿）

没有截止日的刊物和平台，页面上是「常年收稿」视图。手动维护，月度任务不动它。
字段：`id` `name` `kind`（杂志/报纸/平台）`genres` `taste`（偏好）`length` `pay` `submit`（投稿邮箱）`verified`（信息出处和核实程度，写了「第三方」「没打开」「网友」「可能已经变」会显示「未核实」标签）`notes`（可选）`link`。
标记按 `j:` 加 id 存在 localStorage。
