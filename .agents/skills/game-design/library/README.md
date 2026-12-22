# 设计蒸馏库

爆款游戏的结构化设计记录和它们背后的心理学，供出方案和审稿时检索。四层材料，七条法则在 [`design-core.md`](../references/design-core.md)，原理的总论在 [`player-psychology.md`](../references/player-psychology.md)：

- `chassis/<id>.md`：**玩法底盘**，7 套经市场验证的高上限核心动力学结构（最小动力学、高上限扭转、5 分钟后 3 个自发实验、退化一票否决反例），选中玩法后用来撑起完整一局。
- `principles/<id>.md`：**原理**，好玩、投入与成瘾背后的心理学和设计理论，带证据等级，≤90 行。
- `teardowns/<id>.md`：**拆解**，一部作品一份，≤150 行；「心理机制」一节用原理解释它为什么好玩、玩家为什么回来。
- `patterns/<id>.md`：**设计模式**，至少两份拆解里复现的决策结构，≤60 行；「机制」一节引用原理说明它为什么成立。
- `profiles/<id>.json`：**品类档案**，该品类的参考拆解、节奏数值参考区间和自动化覆盖声明。
- `index.json`：由 `library.py index` 生成，不手改。

怎么用这些材料出方案见 [设计生成协议](../references/design-generation.md)。

## 玩法底盘

`chassis/<id>.md` 收录 7 套经市场验证的高上限玩法动力学底盘，供[选中玩具以后做深](../references/design-generation.md#四围绕选中的一下在同一款上做深)时参考。构思候选时先不读，避免被现成例子带走（`library.py chassis` 列目录，`library.py chassis <id>` 读全文）。每个底盘均声明最小动力学结构、高上限扭转方向、5 分钟后玩家会自发提出的 3 个实验，以及退化预警与一票否决反例。`validate` 自动校验其 JSON 头与 4 个必需章节。

## 命令

```
python <skill目录>/scripts/library.py validate [--file <路径>] [--check-links]
python <skill目录>/scripts/library.py index
python <skill目录>/scripts/library.py search --profile <档案> --tags 构筑,回合 --laws 3,5 --text "<题目原文>"
python <skill目录>/scripts/library.py search --text "challenge-clarity"
python <skill目录>/scripts/library.py chassis
python <skill目录>/scripts/library.py chassis recursive-combinator realtime-overdrive
python <skill目录>/scripts/library.py principles
python <skill目录>/scripts/library.py principles challenge-clarity productive-failure
python <skill目录>/scripts/library.py principles challenge-clarity --include 证据,在游戏里,常见误读,来源 --related
python <skill目录>/scripts/library.py check-draft <草稿.md> [更多草稿.md ...]
python <skill目录>/scripts/library.py check-card <设计卡.md>
python <skill目录>/scripts/library.py check-deck <1.md> <2.md> <3.md> [--lessons lessons.json]
```

日常创作排除默认做法后，按玩家要做的事挑原理。`principles` 列出 ID 和标题，带 ID 时按给定顺序去重，返回原文中的定义、机制、设计杠杆、过量与误用、观测信号，以及证据等级和原文路径。任一 ID 缺失或选中文档格式有误，命令报错并指出问题。需要核实研究边界、来源或案例时，沿路径读原文。

选定 ID 后，`--include` 可用逗号分隔追加章节。`来源` 返回带有 `[S#]` 对应编号的 `sources`，`在游戏里` 附带 `teardownRefs`，沿 `teardowns/<id>.md` 找到对应章节。`--related` 单独展开关联 ID。原理元数据可选 `symptoms`（玩家说法）和 `aliases`（常用术语），均为非空短语数组。它们只用于召回。按品类、标签或法则检索时，同一拆解的双向引用只计一次，分别展示方向。

索引中的 `teardownRefs` 来自原理的「在游戏里」。每项保留拆解 ID、`target`（`<拆解>#<章节>`）、章节、`example` 或 `counterexample` 关系、原理文档的来源位置、行号和引用上下文。相同目标和关系只记一次，后续引用行保存在 `additionalLines`。引用「反例」章节或行首明确标记为反例时，`counterexample` 为真。拆解与模式对原理的引用仍分别保留在 `teardowns` 和 `patterns`。

需要关联作品、模式或品类时用 `search`。`search --text` 会检索原理的全部章节正文，也识别常见的玩家症状和同义表达，最多返回 4 条原理摘要。每条原理结果带 `matchBasis`，标明精确 ID、正文命中或玩家表达命中的依据。精确 ID 始终优先。没有可靠命中时 `principles` 为空，不会仅因热门拆解或模式的引用次数返回原理。按[六个审稿问题](../references/player-psychology.md#8-怎么用)选读。

日常创作可直接交付最合适的媒介。`check-draft` 只检查一个或多个 UTF-8 草稿能否读取、非空及库引用有效性。它不能判定可玩性或充当实验预筛。

需要严格协议时使用 `check-card` 或 `check-deck`。[设计卡模板](../references/design-generation.md)最多 32 行、700 字，标记不计字数。`check-deck` 逐张执行单卡检查，再比较「主乐趣」「核心操作」「核心张力」。同一字段去掉标记、空白、标点，统一全半角和大小写后相同即退回，`problems` 指明卡号、字段和位置。换词重复、题材和手感交独立审稿人判断。

挑战型玩法可加 `--lessons lessons.json` 一并检查[卡旁的学习记录](../references/legacy-protocols.md#挑战型玩法才写学习记录)。数组中 `card` 按传入卡序编号，整数 1、2、3 各一次。每项另含 `misread`、`signal`、`adjust`、`transfer`、`remove` 五句，缺项、额外字段、重复键、空句或跨卡五句全部重复会退回。允许共用部分线索。学习记录不进蒸馏库索引。

改动任何文件后依次运行 `index` 与 `validate`。增补拆解时再加 `--check-links`：404、410 或域名不存在算错误；拒绝程序访问（401、403、429）、超时和连接失败只记警告，需用阅读器打开确认。

## 标记语法

| 标记 | 含义 | 用在 |
|---|---|---|
| `[S1]`、`[S1,S3]` | 本文件 `sources` 里的来源 | 拆解 |
| `[推断]` | 作者根据材料推出，没有直接出处 | 拆解、模式 |
| `[拆解:<id>]`、`[拆解:<id>#<章节>]` | 指向一份拆解或其中一节 | 模式、档案、设计卡 |
| `[模式:<id>]` | 指向一个模式 | 拆解、设计卡 |
| `[档案:<id>]` | 指向一个品类档案 | 设计卡 |
| `[原理:<id>]` | 指向一条原理 | 拆解、模式、原理、设计卡 |

**事实纪律（`validate` 强制）**：
- 含阿拉伯数字的行必须带来源标记或 `[推断]`。行首的列表序号、`**加粗标签**` 和《书名》里的数字不算。
- 拆解「入选依据」和原理「证据」的每一行都必须带 `[S#]`，不接受 `[推断]`。
- 每个来源都要被正文引用，正文引用的来源都要存在。
- 模式里的数字必须能在所引拆解章节里找到；在拆解里只标了 `[推断]` 的数字，到模式里也要标 `[推断]`；自己推算出的数直接标 `[推断]`。
- 不知道就写「未知」，不得补一个看起来合理的数。

## 拆解格式

文件以 `---` 包裹的 JSON 头开始，然后是固定的 13 个 `##` 章节，顺序不变。

```
---
{
  "formatVersion": 1,
  "id": "slay-the-spire",
  "title": "杀戮尖塔",
  "originalTitle": "Slay the Spire",
  "year": 2019,
  "platforms": ["PC", "Switch"],
  "scale": "indie",
  "profiles": ["roguelike-deckbuilder"],
  "laws": [5, 3],
  "patterns": ["pick-one-of-few"],
  "tags": ["构筑", "回合制", "肉鸽"],
  "sources": [
    {"id": "S1", "kind": "wiki", "title": "Slay the Spire - Wikipedia", "url": "https://en.wikipedia.org/wiki/Slay_the_Spire", "accessed": "2026-12-20"}
  ]
}
---
```

- `scale`：`minigame`（微信、抖音小游戏级）、`indie`（小团队独立）、`mid`（中等体量）。
- `laws`：对应 `design-core.md` 七条法则的编号。
- `sources[].kind`：`postmortem` 开发者复盘、`talk` 演讲、`interview` 访谈、`wiki` 百科或官方维基、`store` 商店页、`review` 评测、`data` 销量或在线数据站、`news` 新闻；原理另可用 `paper` 论文（含元分析）、`book` 专著、`essay` 实践者文章或博客、`standard` 官方诊断标准、`regulation` 法规或监管文件。
- 来源只能是**实际打开过并确认内容的页面**，记下访问日期。来源条目写成一行以控制行数。避开需要登录或拒绝程序访问的页面，否则 `--check-links` 不过。

| 章节 | 写什么 |
|---|---|
| 入选依据 | 销量、在线人数、榜单或奖项，每行带 `[S#]` |
| 核心玩具 | 首行一句话：玩家亲手做什么，世界怎么回应。首行会进索引 |
| 循环 | 四条列表，标签固定为 `**30 秒**`、`**5 分钟**`、`**一局**`、`**局外**`，各写在重复什么 |
| 招牌时刻 | 15 秒内能安利给朋友的那一幕 |
| 决策结构 | 每一步在权衡什么；贪和稳各自付出什么代价 |
| 规则交互 | 3–6 条 `- ` 列表，每条写「A 改写了 B 的什么」，用作品里的具体物件 |
| 心理机制 | 3–6 条 `- ` 列表，每条写「本作哪个物件或时刻 → 触发了什么心理过程」并引用 `[原理:<id>]`。至少一条讲玩的时候为什么好玩（`need`、`experience` 或 `craft` 层），至少一条讲玩家为什么回来（`reinforce` 层）；靠操控留人的也写进来并引用 `boundary` 层 |
| 节奏与数值骨架 | 一局多长、第一次质变在第几分钟、内容池多大、每分钟几个决策、关键整数拐点 |
| 前 60 秒 | 玩家依次看到什么、做了什么、什么时候第一次爽 |
| 反馈与美术签名 | 让人一眼认出它的反馈手法和视觉母题 |
| 可借的结构 | 换皮后依然成立的决策结构 |
| 不可搬的外皮 | 名称、美术、文案、界面外壳等不得照搬的部分 |
| 反例 | 同类但失败或平庸的作品缺了什么，用来区分原因和巧合 |

## 模式格式

```
---
{"formatVersion": 1, "id": "pick-one-of-few", "title": "少选一", "laws": [2], "teardowns": ["slay-the-spire", "vampire-survivors"]}
---
```

章节固定为：解决的问题（首行进索引）、机制、成立前提、数值特征、常见失败、实例。「机制」至少引用一条 `[原理:<id>]`，说明这个结构为什么在玩家心里成立。「实例」必须用 `[拆解:<id>]` 引用 `teardowns` 里的每一份。含数字的行用 `[拆解:<id>#<章节>]` 或 `[推断]` 标注。拆解的 `patterns` 与模式的 `teardowns` 必须互相登记。只有一份拆解支撑的结构留在拆解里，不建模式。

## 原理格式

原理回答「为什么」：一个心理过程或设计理论如何让人觉得好玩、愿意回来或停不下来，证据有多硬，在哪些作品里发生，拧过头会怎样。它不是百科词条，每一节都要能直接拿来设计或审稿。

```
---
{
  "formatVersion": 1,
  "id": "wanting-vs-liking",
  "title": "渴求与喜欢的分离",
  "originalTitle": "Incentive Salience (Wanting vs. Liking)",
  "layer": "reinforce",
  "evidence": "moderate",
  "related": ["reward-prediction-error", "variable-reinforcement"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Berridge & Robinson (1998) What is the role of dopamine in reward? Brain Research Reviews", "url": "https://pubmed.ncbi.nlm.nih.gov/9858756/", "accessed": "2026-12-20"}
  ]
}
---
```

- `layer`：`need` 需求（人为什么愿意开始玩）、`experience` 体验（玩的那一刻在发生什么）、`craft` 判据（怎样让体验被看懂、记住、越玩越深）、`reinforce` 强化（为什么回来、为什么停不下）、`boundary` 边界（投入与成瘾的分界和监管红线）。
- `evidence`：`strong` 多项独立重复研究或元分析支持；`moderate` 有实证，但效应大小、边界条件或向游戏的迁移有限；`contested` 有重要的失败重复或公开争论；`practitioner` 设计实践者的框架，缺系统实证。按最弱的核心主张定级，不按最强的。
- `related`：相关原理，必须存在。
- 原理的 JSON 头可选填 `symptoms`（玩家描述）和 `aliases`（同义表达）。两项均为非空字符串组成的数组，填入后会保留在索引中。
- 来源优先原始论文、元分析、专著和作者本人的演讲；可以用开放全文（PMC、作者主页）、PubMed 摘要页或出版社摘要页。百科只用来补背景，不用来支撑核心主张。

| 章节 | 写什么 |
|---|---|
| 定义 | 首行一句话定义，会进索引。用学术原意，不用流行说法 |
| 机制 | 因果链：什么触发 → 心里发生什么 → 玩家感到什么 → 做出什么行为 |
| 证据 | 每行带 `[S#]`：关键研究、效应大小、重复情况和适用边界。有失败重复或争议必须写出来 |
| 在游戏里 | 至少引用 2 份不同拆解 `[拆解:<id>#<章节>]`，写具体物件或时刻如何触发它；可补库外作品 |
| 设计杠杆 | 设计者能拧的旋钮，往哪个方向拧会发生什么 |
| 过量与误用 | 拧过头、或拿来操控玩家时会怎样；越界用法和监管风险 |
| 观测信号 | 试玩和遥测里怎么看出它在起作用或已失效。能对应 game-kit 指标的写明指标名：`idleGaps`（≥10 秒无操作）、首个核心动作时间、退出快照、`agency`、`challenge`、`dominant-option`、`synergy`、`action-entropy`、`skill-gap`、`tension`、`pacing-curve`、`synergy-lift`、`firstSynergyTiming`、`burstConcentration`、`droughtTail` |
| 常见误读 | 流行说法里的错误或夸大，以及更正 |

## 档案格式

```json
{
  "formatVersion": 1,
  "id": "roguelike-deckbuilder",
  "title": "构筑肉鸽",
  "timeModel": "action",
  "teardowns": ["slay-the-spire", "balatro"],
  "shapeReference": {
    "sessionMinutes": {"range": [40, 90], "basis": ["slay-the-spire#节奏与数值骨架"], "confidence": "sourced"}
  },
  "coverage": {"sim": "full", "agentPlaytest": "full", "feel": "auto", "notes": "<哪些判断自动化做不了>"}
}
```

- `timeModel`：`action` 按玩家动作结算；`fixed-step` 按固定时间步推进。
- `shapeReference` 的指标只能用这四个：`sessionMinutes` 一局的真实分钟数；`firstSpikeMinute` 一局内第一次质变（打法或画面明显改变，不只是数字变大）出现在第几分钟；`contentPool` 一局可能遇到的可选内容条目数；`decisionsPerMinute` 每分钟有真实取舍的决策数。
- 参考区间只做参考，不做门槛。`basis` 写成 `<拆解>#<章节>`，且该拆解必须登记在本档案里。
- `coverage` 如实写明自动化做不到的判断，它们会进入交给人试玩时的「请重点感受」清单。

## 增补

- 缺少对应品类时明确参考缺口，直接按题目推演或实试。重复遇到有价值的问题且有可信资料时再补拆解和档案。新增前检查能否合并已有记录，注明适用前提、反例和失效范围。
- 新模式要至少两份拆解支撑，并在这些拆解的 `patterns` 里登记。
