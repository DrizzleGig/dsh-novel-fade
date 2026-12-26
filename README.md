# 褪色 · DSH Novel Fade

[![npm](https://img.shields.io/npm/v/dsh-novel-fade.svg)](https://www.npmjs.com/package/dsh-novel-fade)
[![license](https://img.shields.io/npm/l/dsh-novel-fade.svg)](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/DrizzleGig/dsh-novel-fade.svg?style=social)](https://github.com/DrizzleGig/dsh-novel-fade/stargazers)

## 改稿核对进度（v0.9.1，2026-12-26）

在「改稿影响」中逐条操作，切换「处理状态」查看已标记的条目。默认显示待处理项，进度只统计当前改稿章、对照版本与检索范围。

| 操作 | 适用情况 | 计入已处理 |
| --- | --- | --- |
| 确认无影响 | 作者核对后决定保留，例如角色刻意说谎 | 是 |
| 稍后处理 | 需要先核对别章或和其他线索一起处理 | 否 |
| 已修正 | 作者已自行修正，标记本条完成 | 是 |

刚标错可在底部点「撤销」。关闭重开后，仍可在对应状态里改选或「移回待处理」。这些操作不改正文、记忆卡、伏笔本身或写前简报。标为「已修正」也不会替你改稿、重新沉淀或恢复失效引用。

标记保存在每本书的 `impact-reviews.json`。仅查看不会创建进度文件。改稿章、对照版本或相关后文章节换版后，同一位置再次命中需重新核对。新增无关章节不清空已有进度。手查关键词、展开高频短语后标记的结果，在同一检索范围内复查。

[操作实测与截图](https://github.com/DrizzleGig/dsh-novel-fade/blob/v0.9.1/docs/evidence/2026-12-26-改稿核对进度.md)

## 改稿影响检查（v0.9.0 起）

第 3 章把交接地点从东门改到南桥，第 6 章的掌柜还在东门等人。重新沉淀第 3 章以后，打开右侧栏，点刷新，再从「总览 → 改稿影响」查后文、伏笔和记忆。也可以从「溯源 → 时间线 → 重做」进入。可对照多次改稿，点击「定位原句」查看后文，按 Esc 返回原来的筛选。

**检查只读**，不调用模型，不自动修改书稿或后文记忆。仅编辑外部文件、仅用 `memo_ingest` 补原文都不会产生可比较的记忆版本。需要核对书名、章节和新版卡片后，用 `memo_digest` 的 `replace: true` 重做该章。重做会让该章旧卡和旧伏笔退出当前版本，仍生效的伏笔要随新章重新提交。

- **引用**有来源卡 ID 可追溯。卡片和伏笔可用 `sourceCardIds: ["c3-v1-1"]` 标明依赖，只填核对过的本书前文卡 ID。来源换版后，这些依赖旧卡的记忆会在 v1、v2 简报中暂停使用。后文核对修正后，重新沉淀并刷新即可复查。
- **待核对**包括旧词句、相同事实键和归属不清的历史线索。角色故意撒谎或旧事重提也会命中。可以手动查 2 至 40 字的旧地名或台词，或展开高频短语。
- 对照来自保留的旧卡和线索，最多回看 20 版历史。后文只查本书已存的原文、当前记忆与派生记录。原文缺失或校验失败会提示。没有记录的章节、遗忘的卡和换说法的引用可能漏检。

[操作示例与测试截图](https://github.com/DrizzleGig/dsh-novel-fade/blob/v0.9.0/docs/evidence/2026-12-26-改稿影响.md)

### v0.8.7 写前简报与原文核对

写第 22 章时回查第 3 章的伏笔，写前简报仍然对准第 22 章。点开简报引用的记忆卡，可以逐句核对原文，再返回简报继续调整。新书默认使用 v2 写前核对，旧书保留原有策略。无需迁移记忆库。

[查看侧栏实测截图](https://github.com/DrizzleGig/dsh-novel-fade/tree/v0.8.7/docs/evidence/2026-12-23-fade) · [0.8.7 变更记录](https://github.com/DrizzleGig/dsh-novel-fade/blob/v0.8.7/CHANGELOG.md)

### v0.8.5 升级说明

本版修复了父子工作区同名书串用、并发导入丢索引、改稿后旧剧情回流和原文版本误判。工具的 `dir` 请传工作区绝对路径。升级不会自动重建已损坏或缺失的索引。

**按关键词遗忘的调用方式有变化。** 先用 `memo_forget` 传入 `query` 和 `reason` 预览。核对候选后，保留相同的工作区、书和查询，带上 `confirm:true` 和预览返回的 `proposalHash` 再调用。每次最多处理展示的 20 张卡。如有剩余或记忆版本变化，请重新预览。直接指定 `ids` 时仍可省略确认参数执行，`confirm:false` 只预览。

### 记忆体检与整理

- `memo_check`：只读记忆体检，提供 `health` / `consistency` / `forgetting` 三类检查，查看记忆健康、一致性与衰退情况。
- `memo_consolidate`：记忆整理，支持 `preview` / `apply` / `archive` / `restore` / `rollback`，以及 `kind:"summary"` 的固定弧/卷摘要（`preview` / `apply` / `rollback`）。`apply` 是正式提交，`archive` 保留为兼容别名；归档对象先落盘，再提交记忆变更；不自动删除原文。

### 双库隔离

- `memory.json`：记忆库，保存提炼后的长篇记忆。
- `sources/`：原文库，保存导入的原始文本。
- 正常写章只用 `memo_brief` 的写前简报和记忆数据；`sources/` 不会自动注入上下文。只有显式调用 `memo_source`（或 `memo_recall(deep:true)`）才回到原文库检索。

### 按工作区与书籍隔离

记忆按「工作区 + 书」存放：

```text
<workspace>/.dsh-novel-fade/<book>/
```

- 新对话在同一工作区重新 `/memo on`，使用相同的 `book`，即可继续使用原有记忆。
- 不同工作区中的同名书籍互不共享记忆。
- 同一工作区中的不同书籍使用独立目录，记忆不会串用。

### 记忆衰退曲线

新增只读记忆衰退曲线：v4 R/A、L0–L3 分层、沉没线、有效期与保护状态、记忆容量；侧栏入口自 v0.8.0 起提供。

**运行要求**：Node.js ≥ 20 · 零第三方运行依赖 · 默认关闭，需显式启用 · 不写正文 · 不做向量库。

### 0.7.2 的历史修复（保留）

- 装了故事总控时开关由它决定；接管/收回只改内存，不写书目录。
- `/memo status` 会说明本会话状态。
- 工具参数 schema 守卫进 `npm test`。

## 想用 AI 写长篇小说，却总担心它忘记前面的剧情？

想用 AI 写几十万字、上百万字的长篇小说，却总担心 AI 忘记前面的剧情、人物和伏笔？每次都把大量旧章节塞进上下文，不仅费钱，还会挤占真正用于创作的空间。

「褪色」给 AI 一套**会逐渐淡化的长篇记忆**：

- **最近的剧情记得清楚**：写完一章就把正文沉淀成事件卡和一张场景卡；
- **久远的故事保留重点**：可及性随章衰减，越往前越模糊，写细节前先翻旧账；
- **重要人物和事件随时可以找回**：人物 / 事件 / 章节卡和原文贮存都在，`memo_recall` 与右栏随时能翻；
- **L0 硬契约永不褪色**：死亡、身份暴露、承诺、未解决因果、关键物品、重大关系变化，永远精确。

写完一章，一次 `memo_digest` 就把记忆整理好、原文存进贮存；写下一章前只拿一份 **1400 字**的创作简报，不必反复携带整部小说——你写你的，记忆归它管。减少不必要的 Token 消耗，把更多上下文和预算留给后续创作。

**默认关闭** · **不写正文** · **不做向量库**

```text
写前算预算 → 写完 digest（沉淀卡 + 存原文）→ 下一章拿简报 → 卡褪了才回查原句
```

## 快速开始

不用改变原来的写作方式，也不用一直开着。

### 1. 安装

```bash
dsh plugin --profile web add dsh-novel-fade
```

或直接从 GitHub 安装：

```bash
dsh plugin --profile web add github:DrizzleGig/dsh-novel-fade
```

装好后重启 Harness。需要 Node.js ≥ 20，插件本身零依赖。

### 2. 开启

默认关闭。在要写长篇小说的工作区里：

```text
/memo on
```

独立模式下，开启后十个工具才进入模型工具表。用 `/memo off` 关闭当前会话的模型工具。你仍然可以主动打开只读侧栏。故事总控接管时使用 `/cue on` 和 `/cue off`。

### 3. 写第一章之前

在会话里写，不要让模型凭上下文直接开写：

```text
先 memo_brief，再写。
```

`memo_brief` 返回带预算的简报：canon（若装了 beat）独立，六段创作记忆各自成段——当前状态 / 关系 / 义务 / 因果 / 高显著事件 / 场景接点。

### 4. 写完一章之后

把正文交给它沉淀（给 `text` 或 `path`，并给 3–7 张事件卡）：

```text
memo_digest(dir, book, chapter, path="正文/第12章.md", cards=[...], sheet={...})
```

`quote` / `ending` / `keyLines` 必须**逐字**来自正文，否则拒收——模型不能凭空补细节。同一章重做要传 `replace: true`，旧卡会被标成 superseded。返回的 `receipt` 是这一章的落账凭据：`revision`（写后版本）、`artifactId`（`digest:ch12:v2`）、`hash`（正文 sha256）、`cardIds`。

### 5. 看右侧栏

点会话顶部的书本图标「长篇记忆」打开右栏。标题旁的开关控制当前会话的记忆工具。第一次使用时，先为书籍保存一章记忆，再刷新侧栏。

| 入口 | 看什么 |
|---|---|
| 总览 | 改稿影响（有重做记录时）、写前检查、逾期线索、最近人物、记忆衰退曲线、开销估算、协作状态 |
| 记忆 | 搜人物、别名、事件和地点，筛选「已钉住」「已褪」。从人物进入卡片，有逐字锚句时可回查并高亮原句 |
| 溯源 | 在时间线查变更，按章定位原文，按收据 ID 回查或校验原文版本 |

打开「写前简报」可调整目标章、模式、人物、地点和道具。v2 会提示预算不足、约束缺失等问题。需要旧版预算时可以切换到 v1，只影响本次预览。焦点在侧栏内且未输入文字时，按 `/` 搜记忆、按 `B` 打开简报。详情中按 `Esc` 返回上一级。

## 0.7.0 的三个新能力

- **写后可核对**：`memo_digest` / `memo_forget` 返回 `receipt`（revision / artifactId / hash）；服务 `novelFade.getStatus` 能回查最近一次 digest 的收据，编排器不再只能信"模型说写完了"。
- **章末体检**：总览里的「本章体检」把问题分成确定 / 待确认 / 提醒三级，指出哪章缺 digest、哪张 L0 没有逐字锚句、哪条线索过期、哪章原文没存；只读，不自动改记忆。
- **原文定位**：从卡片的锚句回到原文，返回精确 offset 并高亮；原文与索引的 sha256 对不上时明确标"原文已变化"，不静默跳到相似位置。

## 0.7.1 的四个新能力

- **任意产物回查**：`novelFade.getArtifact({cwd, book, artifactId, verify})` 按 digest / forget / restore / pin 的 artifactId 回查 revision、hash、cards；重做时保留 `artifactHistory`，`digest:chN:v1/v2` 不会串成最新版；`verify:true` 重新计算原文 sha，给出 `verified / stale / unavailable`。
- **pin / unpin**：`memo_pin` 只保护重要卡，不改 gist / 分层 / 来源；pin 不等于 L0；重复调用不写盘。
- **协作状态**：`novelFade.getCompanions` 只报 `available / adapted / unavailable / unknown`，不把「有服务」说成「已安装」；右栏总览底部有一行状态条。
- **三入口右栏**：总览 / 记忆 / 溯源；简报、卡片详情、人物、原文、协作状态用 sheet；深/浅色、420px 单列，正文 13px、辅助 11px。

## 它解决什么

- **少读旧章，省 Token**：每章只带"该记得的"，不再重复携带整部小说；省了多少，总览里明算。
- **有损记忆可解释**：每张卡都有三维分数（熟 / 可及 / 保真），为什么模糊是算得出来的。
- **旧账可翻**：卡褪了不等于丢了，回查原文能拿回原句。
- **作者主权**：`memo_forget` 是软删除，必须写理由；L0 / pinned 卡默认拒删；`memo_pin` 只保护，不改内容。

## 它不做什么

- 不替你写小说、不决定剧情、不改你的正文。
- 不做 RAG / 向量库 / embedding，不把全书塞回上下文。
- 不保证模型永不遗忘：它管理记忆，不承诺记忆无损。
- 不会自动把原文灌进上下文：原文"只存不用"（见下）。

## 十个工具

| 工具 | 用途 |
|---|---|
| `memo_digest` | 写完一章后沉淀事件卡 + 场景卡，并默认把本章正文存进原文库；没给 cards 只预览；返回 `receipt`（revision/artifactId/hash） |
| `memo_brief` | 写下一章前取简报；默认 1400 字，handoff 2200 字；v2 九段、ready/blockers、sources；不会把 `sources/` 原文自动灌入 |
| `memo_recall` | 按人物 / 地点 / 关键词翻记忆；只有 `deep: true` 才读原文并标记"这是原文" |
| `memo_forget` | 作者主权：软删除 / 恢复，必须写 reason；L0 或 pinned 默认拒删，`force: true` 才删并写审计；收据持久化在 audit |
| `memo_pin` | 作者主权：钉住 / 取消钉住（只设 pinned 标记，不改内容/分层）；pin ≠ L0；重复调用是 no-op |
| `memo_state` | 全书记忆体检：缺 digest 的章、三维分布、L0/L1/L2/L3、beat、brief 估算、memory bytes、归档/巩固提示 |
| `memo_ingest` | 给**旧章**补原文库（新章由 digest 自动存）；不写卡、不调模型 |
| `memo_source` | 显式读原文库里的一小段（≤4000 字）；返回 offset / sha256 / stale；不是写章自动上下文 |
| `memo_check` | 只读诊断：`health` / `consistency`（14 条规则）/ `forgetting`（沉没与归档候选）；不写库 |
| `memo_consolidate` | `kind=archive`：`preview` 出候选与 proposalHash，`apply`（`archive` 别名）对象先落盘再提交 memory，`restore`/`rollback` 恢复；`kind=summary`：固定弧/卷摘要 `preview`/`apply`/`rollback`；不自动删正文 |

## 核对写前简报

希望工具和侧栏使用同一版简报时，请核对书名、目标章、场景、模式与预算。为兼容旧调用，只传 `budget` 而未指定版本的 `memo_brief` 会使用 v1。要让 v2 使用自定义预算，请明确传 `briefVersion: "v2"`。缩小预算后，如果返回 `ready: false`，请先核对 `blockers` 中的原因。

## 原文库：只存不用

原文不是全文备份，是**调用储备**，分两级：

| 级别 | 内容 | 谁产生 | 什么时候读 |
|---|---|---|---|
| L3-a 证据片段 | 每张卡的锚句（≤40 字），随卡写进 `memory.json` | `memo_digest` | 卡片详情直接显示 |
| L3-b 整章原文 | `sources/NNNN.md` + `index.json` | `memo_digest` 默认落盘（`source: false` 可关），旧章用 `memo_ingest` 补 | 只有 `memo_source` / 面板点片段；面板体检会读当前章缓存做锚句校验，但不进上下文 |

规矩：

1. **模型写作只拿简报和卡**；原文只在"某张卡已经褪色、需要核对原句"时才显式取。面板体检的当前章缓存读取不进入简报/上下文。
2. 面板永远只读，不提供写 / 删开关，避免误删。
3. 单章 ≤ 200 KB、整书 ≤ 64 MB；超出跳过，不阻断 digest。
4. 原文失败不回滚 digest——记忆才是主线。

## 花费节省量怎么算

```
原文 token   = 该章正文字数 ÷ 1.5（中文近似）
记忆 token   = 该章所有卡的 topic + gist + quote + cause + effect + emotion 字数 ÷ 1.5
少读比例     = 1 - 记忆 token / 原文 token
```

只统计有 `chars` 的章。短章 + 写得很细的卡，可能出现"**多耗**"——如实显示，不粉饰。

## 技术信息

| 项 | 信息 |
|---|---|
| 插件列表名 | 褪色 |
| 面板名 | 长篇记忆 |
| 包名 | `dsh-novel-fade` |
| 版本 | v0.9.1 |
| 运行环境 | Node.js ≥ 20 |
| 外部依赖 | 零依赖（右栏只用 DSH 官方 `sidebarRight*`，不依赖第三方侧栏插件） |
| 工具 | 十个 `memo_*` |
| 右栏 RPC | `panel` / `curve` / `chapter` / `sourceIndex` / `sourceSlice` / `brief` / `timeline` / `character` / `artifact` / `impact` / `reviewImpact` / `status` / `setMode`（全部按 `sessionId` 寻址） |
| 数据目录 | `<工作区>/.dsh-novel-fade/<book>/`（书库索引在 `<DSH_HOME>/dsh-novel-fade/library.json`） |
| 记忆分层 | L0 硬契约 / L1 事件 / L2 近期上下文 / L3 归档 |
| 衰减 | `accessibility` 随章衰减；0.55 是 precise 的分界；L0 不衰减 |
| 测试 | 完整工作区 `npm test` 332/332。独立仓库缺少相邻 kit 时，跳过 5 项跨仓兼容测试 |
| 默认状态 | 关闭（`/memo on` 启用） |
| 许可 | MIT |

### 设计原则

1. **记忆是派生缓存，不是事实源**：卡可以重做、可以忘、可以恢复；正文永远在作者手里。
2. **不褪色的是契约**：死亡、身份、承诺、未解决因果不进衰减池。
3. **模糊要有依据**：三维分数可解释，写不出细节时能说清是"可及性低"还是"保真度低"。
4. **原文只存不用**：存是为了核对，不是为了自动灌进上下文。
5. **作者拥有最终决定权**：不自动改稿、不自动删 L0、不打分。

## FAQ

### Q1：为什么默认关闭？

默认关闭可避免让记忆工具占用模型的工具位和上下文。打开侧栏会读取当前工作区的记忆供你核对，浏览不会写入记忆库。

### Q2：它和 beat / fanfic 会冲突吗？

不会。fade 只读 beat 的 `canon` / `obligations`，不写；fanfic 管原著与二创设定，fade 管"这一版写到哪儿了"。同时装时注意工具名与目录边界即可。

### Q3：卡被"褪色"了，是不是内容丢了？

没丢。`gist` / `quote` 还在 `memory.json` 里，只是不再自动给模型看；`memo_source` 或面板「回查原句」能取回来。

### Q4：原文会塞进每次请求吗？

不会。面板体检会读当前章缓存核对锚句。主动打开「改稿影响」时会在本机检查本书已存的后文并显示命中片段，不会自动发送给模型。模型需要显式调用 `memo_source` 或 `memo_recall(deep:true)` 才会取得原文片段。

### Q5：能不用右侧栏、只靠工具吗？

可以。十个工具自成闭环；右栏只是把同一批数据摆出来看。

### Q6：数据存在哪？能备份吗？

`<工作区>/.dsh-novel-fade/<book>/memory.json` 是记忆，`sources/` 是原文，`library.json` 是跨工作区的书库索引。都是普通 JSON / Markdown，直接拷走即可。

## 更多文档

- [契约与能力声明](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/docs/contract.md)
- [适配契约 adapter-contract](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/docs/adapter-contract.md)
- [CHANGELOG](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/CHANGELOG.md)
- [设计与开发方案（v0.6 侧栏重制）](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/docs/dsh-novel-fade-v0.6-侧栏重制-设计与开发方案.md)
- [侧栏证据（槽位实测）](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/docs/evidence/2026-11-16-侧栏证据.md)
- [效果图（设计稿）](https://github.com/DrizzleGig/dsh-novel-fade/blob/main/docs/mockups/panel-v06.png)
- [实现渲染（深色）](https://github.com/DrizzleGig/dsh-novel-fade/tree/main/docs/mockups/impl) / [浅色](https://github.com/DrizzleGig/dsh-novel-fade/tree/main/docs/mockups/impl-light)

## 和其他小说工具的区别

- fade 管长篇有损记忆与旧事淡化；kit 原生包含章节记忆能力；可单装，也可把历史记忆导入 kit。
- fade 不替代正文、设定库或角色卡，只负责“记得住”。
- **选型页**：<https://drizzlegig.github.io/dsh-novel-kit/>

## 共同作者

[@MiyueWinter](https://github.com/MiyueWinter)

## 喜欢它？

如果「褪色」帮你在长篇写作里省下了上下文、也让旧细节有处可查，欢迎在 [GitHub](https://github.com/DrizzleGig/dsh-novel-fade) 点亮 ⭐，也欢迎 [Issue](https://github.com/DrizzleGig/dsh-novel-fade/issues) 或 [PR](https://github.com/DrizzleGig/dsh-novel-fade/pulls)。

## 许可证

MIT License，见 [LICENSE](LICENSE)。
