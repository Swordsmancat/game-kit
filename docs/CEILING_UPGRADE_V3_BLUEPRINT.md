# `game-kit` V3 升级蓝图（Distill · Generate · Judge · Loop）

> **状态**：设计蒸馏与生成实验已开始实施。后续的原理、选案和体验评价见 [V3.1 蓝图](CEILING_UPGRADE_V3_1_BLUEPRINT.md)。在 V3-Stage 4 落地前，[`AGENTS.md`](../AGENTS.md) 的「3 次品味闸门 + 1 次盲测」仍是现行生产流程。
>
> **定位与承接**：承接 [`docs/CEILING_UPGRADE_BLUEPRINT.md`](CEILING_UPGRADE_BLUEPRINT.md)（V1，提交 `7996b01`）与 [`docs/CEILING_UPGRADE_V2_BLUEPRINT.md`](CEILING_UPGRADE_V2_BLUEPRINT.md)（V2，提交 `26fb37c`）。V3 要做成的是这样一个框架：
>
> 1. **框架带着爆款的设计经验。** 市面爆款的设计被蒸馏成可检索的拆解和模式，AI 用了框架后第一稿设计就是优秀的。
> 2. **人只做两件事：调整设计，体验好不好玩。** 美术、数值、界面、上手清晰度和工程，全部由框架自主产出并自主把关。
> 3. **品类不设白名单。** 适用范围以 [`docs/FRAMEWORK.md`](FRAMEWORK.md) 的支持范围为准，各品类的自动化覆盖程度由品类档案如实声明。
>
> 增量全部投向设计、数值、美术；工程底座与 `@game-kit/core` 保持冻结。

---

## 一、V2 实测审计：为什么现在不是 80

依据是 2026-12-20 对 `games/rail-breach`（提交 `5398842`，唯一走完 V2 Phase 1–4 的游戏）的源码阅读和 `test-results/rail-breach-phase4/` 下的实机截图。没有试玩，没有重跑审计。

| # | 现象 | 证据 | 缺口类别 |
|---|---|---|---|
| 1 | 内容只有一个机制切片：5×5 棋盘、3 波、3 种敌人，没有成长和内容表 | `games/rail-breach/src/core/types.ts:2`、`games/rail-breach/src/core/railBreach.ts:113` | 生成侧：缺内容层 |
| 2 | 数值无可诊断：可调参数表为空 | `games/rail-breach/src/dev/adapter.ts:37` | 生成侧：缺数值骨架 |
| 3 | 单位是几何体加文字标签，没有任何精灵资产 | `games/rail-breach/art/` 下只有 `visual-bible.json` 和 `compiled.palette.json` | 生成侧：缺资产来源 |
| 4 | 盲测证据是 E2E 自己导出的：时长 4.8 秒、1 个事件 | `test-results/rail-breach-phase4/blindtest-rail-breach-*.json` | 判断侧：证据无来源标记 |
| 5 | 审美量表没人作答就算通过 | `packages/game-cli/src/visualAudit.ts:121` 只调 `pack`；`tools/asset-pipelines/build_vlm_rubric_pack.py:121` 的 `validate_review` 只在单测里被调用，审计流程不调用 | 判断侧：评审未闭环 |
| 6 | 渲染后文本的反 AI 味检查全仓零调用 | `packages/cli-guards/src/e2e.ts:268` 的 `auditUiCraft` 只被导出；`games/rail-breach/src/main.ts:500` 的三段中点串因此过审 | 判断侧：已建未接 |
| 7 | 下限门禁不影响审计通过与否 | 熵、支配策略、技巧差、张力只有 `pass / warn / uncovered` 三态（`packages/sim-tools/src/balance/analyzers.ts:6`），`hardFail`（`packages/game-cli/src/auditCommand.ts:361`）不看它们 | 判断侧：门禁不拦 |
| 8 | 上限引擎没有接进审计 | `createLookaheadRedTeamPolicy`、`analyzeStratifiedSynergyLift`、`analyzeCounterfactualAblation`、`analyzeBreakpointSensitivity` 均未被 `audit` 调用；`audit` 仍用未分层的 `analyzeSynergyLift`（`packages/game-cli/src/auditCommand.ts:249`） | 判断侧：已建未接 |
| 9 | 默认样本过小且无留出集 | 未提供实验文件时固定用 5 个种子、每局最多 64 步（`packages/game-cli/src/auditCommand.ts:132` 起两行） | 判断侧：样本不足 |
| 10 | 连撞飘字互相重叠仍过审 | `test-results/rail-breach-phase4/beat-3.png` | 判断侧：CV 审计无标签重叠项 |
| 11 | 生产管线没有被任何游戏使用 | `plugin-fairness`、`unify_2d_assets.py`、`build_indexed_atlas.py` 在 `games/` 下无引用 | 生成侧：管线未进流程 |
| 12 | 设计经验只到原理一级 | [`design-core.md`](../.agents/skills/game-design/references/design-core.md) 有七条玩法法则，每条一句话加几部作品名；没有按作品的结构化拆解，也没有可引用的节奏或数值基准 | 设计侧：缺蒸馏库 |

结论：缺口分三类。**设计侧**只有原理，没有可检索的爆款拆解，AI 的设计提案质量靠模型自己发挥。**生成侧**没有内容层、资产来源和数值骨架。**判断侧**没有制作方骗不过的评审，现有门禁有一半没接上。V3 因此由四根支柱组成：蒸馏（D）、生成（G）、判官（J）、闭环（L）。

```mermaid
flowchart LR
  subgraph D["支柱 D：设计蒸馏"]
    LIB["爆款拆解 + 设计模式 + 品类档案"]
    CARD["设计卡（借结构 + 自己的变化）"]
  end
  subgraph H["人"]
    ADJ["调整并选定设计"]
    FUN["试玩：好不好玩"]
  end
  subgraph G["支柱 G：生成"]
    BUILD["内容表 + 数值骨架 + 概念图 + 资产"]
  end
  subgraph J["支柱 J：判官"]
    AUTO["数值审计 + 美术评审 + 上手清晰度"]
  end
  LIB --> CARD --> ADJ --> BUILD
  BUILD -->|"带来源标记的证据"| AUTO
  AUTO -->|"缺陷清单"| BUILD
  AUTO -->|"自动门禁全过"| FUN
  FUN -->|"设计调整"| BUILD
  FUN -->|"好玩"| DONE["交付"]
```

---

## 二、分工与「80 分」的操作定义

### 2.1 人与框架的分工

| 判断 | 谁来做 | 依据 |
|---|---|---|
| 设计方向、设计调整 | **人** | 人审阅设计卡并直接改 |
| 好不好玩 | **人** | 人试玩可玩构建后给出结论和调整意见 |
| 美术与界面 | 框架 | 独立评审加成对比较（J2、J4） |
| 数值 | 框架 | 严格审计加红队（J5） |
| 上手清晰度 | 框架 | 代理试玩（J3） |
| 工程正确性 | 框架 | 现有检查、单测和构建 |

**送到人面前的东西必须先过全部自动门禁。** 人的时间只花在设计和试玩上，不用来找溢出的文字、失衡的数值或看不懂的界面。

### 2.2 三个维度各自怎么算达到 80

三个维度各自达标，互不补偿。

- **设计**：人试玩后的结论是「好玩」。代理试玩和任何自动指标都不能替代这个结论。
- **美术与界面**：与两组锚点做成对比较。**对照组**是同一句题目、同一模型、不使用本框架做出的游戏；**商业参考组**是同品类已发售游戏的商店截图。达标条件（初始值）：对对照组的胜率 ≥ 0.8，且对商业参考组的胜率 ≥ 0.3。
- **数值**：按准则判定。严格审计全部覆盖，且没有未解决的阻断缺陷。

底线是每个维度都胜过对照组。只允许四种状态：`awaiting_human`（等人调整设计或试玩）、`at_bar`、`below_bar`（附缺陷清单）、`uncalibrated`（判官尚未通过校准）。

---

## 三、品类：不设白名单，用档案声明覆盖程度

V1/V2 把品类限定在「强规则、强系统、小闭环 2D」，那是自动审计最强的区域，不是框架的能力边界。[`docs/FRAMEWORK.md`](FRAMEWORK.md) 的支持范围本来就更宽：小体量到中等体量，2D 和 3D，益智、休闲、探索、策略、构筑、经营、实时动作都在内。V3 取消品类白名单，改用**品类档案**。

**落点**：`.agents/skills/game-design/library/profiles/<品类>.json`（新增）。

```json
{
  "formatVersion": 1,
  "id": "<品类标识>",
  "timeModel": "action | fixed-step",
  "teardowns": ["<拆解标识>"],
  "shapeReference": {
    "<指标名>": { "range": ["<下界>", "<上界>"], "basis": ["<拆解标识>#<章节>"], "confidence": "sourced | inferred" }
  },
  "coverage": {
    "sim": "full | partial | none",
    "agentPlaytest": "full | partial | none",
    "feel": "auto | human",
    "notes": "<哪些判断自动化做不了>"
  }
}
```

- 新品类通过新增档案和对应拆解接入，不改框架代码。档案在第一次做该品类时建立，不预先铺满。
- `coverage` 如实写明哪些判断自动化做不了。做不了的判断在报告里是 `uncovered`，并列进交给人试玩时的「请重点感受」清单，不得写成通过。
- 体量边界保留，因为它来自工程事实而不是品类：大型无缝开放世界、超高保真渲染、海量并发联网不在范围内（[`docs/FRAMEWORK.md`](FRAMEWORK.md)）。
- **通用的代价要说清楚**：按动作结算的 2D 玩法目前覆盖最全；实时动作的手感、3D、重叙事的自动化覆盖是部分或没有，这些品类会更依赖人的试玩。

---

## 四、架构铁律：修订一条，新增七条

继承 V1/V2 铁律 2–8，不再复述。

**修订铁律 1（下限硬门禁，上限分给人和判官）**：V1 原文见 `docs/CEILING_UPGRADE_BLUEPRINT.md:25`。保留的部分：上限指标仍只输出诊断报告，仍严禁合成单一总分，仍不得把任何单项上限指标设为淘汰门槛。改变的是谁来读报告并拍板：设计方向和好不好玩归人；美术、数值、上手清晰度归**通过校准的独立判官**。下限门禁在严格模式下 `warn` 与 `uncovered` 都算不通过。

**新增铁律**：

9. **制作与评审隔离**：判官只能看到证据包（实机截图、录像帧、试玩记录、数值报告、一句核心玩具描述、声明的游戏形状）。制作方的设计说明、提交信息、自评和源码不得进入判官上下文。
10. **证据先于结论**：阶段推进只能由 `game-kit gate` 根据落盘证据计算得出，任何代理不得自行宣布通过。每份证据带来源标记和构建标识，过期构建的证据作废。
11. **来源不得冒充**：`e2e`、`agent-playtest`、`human` 是三种不同的证据来源。「盲测」一词只指真人陌生玩家；代理试玩不得称为盲测，E2E 导出不得充当任何一种试玩证据。
12. **判官先过校准**：判官分不清商业参考组和对照组时，所有结论标记为 `uncalibrated`。更换判官模型或量表后必须重新校准。
13. **未达标如实报告**：预算用尽时输出 `below_bar` 和缺陷清单。禁止为了通过而降低门槛、改写量表、删减证据或更换锚点样本。
14. **好玩只有人能判**：设计闸门和试玩闸门必须有 `source: 'human'` 的证据，内容是人的原话和他玩的那个构建的标识。代理不得从沉默、默认值或代理试玩结果推断出「好玩」。
15. **蒸馏借结构，不借外皮；每条事实可溯源**：拆解里的每个数字和事实要么带来源，要么标「推断」，不知道就写「未知」。新设计可以借爆款的决策结构，不得照搬名称、美术、文案和界面外壳，并且必须写明自己改了什么。

**决策记录**：

| 决定 | 备选 | 取舍 |
|---|---|---|
| 美术、数值、清晰度交给判官，设计和好玩留给人 | 全部自动（上一稿）；全部留给人（V1/V2） | 「好玩」没有经过验证的自动指标，留给人最可靠。其余三项可以测量或成对比较，交给判官能把人的时间省下来。V1/V2 把闸门标为「不可外包」的理由是自动评分会被刷（`docs/CEILING_UPGRADE_BLUEPRINT.md:160`、`docs/CEILING_UPGRADE_V2_BLUEPRINT.md:407`），对策是铁律 9–13 |
| 取消品类白名单 | 保留强规则甜区 | 框架定位是通用。代价是各品类覆盖不均，用品类档案如实声明 |
| 蒸馏库放在 `game-design` Skill 目录内 | 放在仓库根目录 | 设计经验应该随 Skill 走，用本框架做的游戏不一定在本仓库。代价是命令行要通过显式路径读取档案 |
| 仓库不内嵌模型客户端 | 在仓库里直接调模型 | 仓库只负责打包证据、定义量表、校验结果，评审由全新上下文的子代理执行。校验逻辑因此是纯函数，可单测，不绑定模型。代价是判官上下文是否干净要靠编排方遵守 |

---

## 五、支柱 D：设计蒸馏（第一优先级）

> **核心目标**：让 AI 的第一稿设计就站在爆款的肩膀上，人拿到的是值得调整的方案，而不是需要推倒重来的方案。

现状是 [`design-core.md`](../.agents/skills/game-design/references/design-core.md) 的七条法则：原理正确，但每条只有一句话。V3 在它下面补四层可检索的材料（D1–D3 与 D7 的原理层），法则本身不动。

**落点**：新增 `.agents/skills/game-design/library/`，下设 `principles/`（D7）、`teardowns/`、`patterns/`、`profiles/` 和 `index.json`；新增 `.agents/skills/game-design/scripts/library.py`（校验、建索引、检索）。

### D1. 爆款拆解

每部作品一份，不超过 150 行，固定章节：

| 章节 | 写什么 |
|---|---|
| 入选依据 | 销量、在线或榜单证据，带来源 |
| 核心玩具 | 一句话：玩家亲手做什么，世界怎么回应 |
| 循环 | 30 秒、5 分钟、一局、局外四个尺度各在重复什么 |
| 招牌时刻 | 15 秒内能安利给朋友的那一幕 |
| 决策结构 | 每一步在权衡什么；贪和稳各自的代价 |
| 规则交互 | 3–6 条「A 改写了 B 的什么」 |
| 心理机制 | 3–6 条，用原理（D7）解释它为什么好玩、玩家为什么回来 |
| 节奏与数值骨架 | 一局多长、第一次质变在什么进度、内容池多大、关键整数拐点 |
| 前 60 秒 | 玩家依次看到什么、做了什么、什么时候第一次爽 |
| 反馈与美术签名 | 让人一眼认出它的反馈手法和视觉母题 |
| 可借的结构 / 不可搬的外皮 | 明确分开 |
| 反例 | 同类失败作品缺了什么，用来区分因果和巧合 |

- 文件头登记：标识、年份、平台、体量、所属品类档案、对应的七条法则编号、用到的模式、来源列表。
- 来源只能是实际打开过的页面（开发者复盘、演讲、百科、商店页、评测）或亲自玩过的记录，并记下访问日期。

### D2. 设计模式

从多份拆解里抽出跨作品复现的结构，每个模式一份，不超过 60 行：它解决什么问题、机制是什么、成立的前提、数值特征、常见失败方式、出现在哪些拆解里、对应哪条法则。一个模式至少要有两份拆解支撑，否则留在拆解里。

### D3. 爆款基准

品类档案的 `shapeReference` 汇总该品类拆解里的节奏和数值特征，作为参考区间：一局时长、首次质变的进度、内容池规模、每分钟决策数。它只做参考，不做门槛。`analyzeGameShape`（G2）会把实测值和参考区间并排列出，偏离时由人和判官判断是有意为之还是缺内容。

### D4. 设计生成协议

Stage 1 首轮盲选未通过后改版（见第十节验收记录），现行版本以 [`design-generation.md`](../.agents/skills/game-design/references/design-generation.md) 为准：

1. **取材**：借鉴不设范围，库里库外都能借。蒸馏库改作对照证据：检索取最相关的拆解（不超过 3 份）和模式（不超过 5 个），只用其中的反例、常见失败、成立前提和形状参考区间来检验设计卡。
2. **先画玩法示意图**：每张卡先画一张三格 SVG（看到 → 操作 → 结果），画的是游戏画面本身，不是流程框图；画不出来就说明玩法还不够具体。
3. **再写卡，字越少越好**：三张卡的核心张力必须不同。每张不超过 30 行、700 字，字段为一句话、三步、核心张力、为什么好玩（引用原理）、借用、改动、新选择、规则交互（至少 3 条）、游戏形状、对照（引用库里的反例或模式）、反例、砍掉，每条有字数上限。
4. **自查与预筛**：过 `design-core.md` 的剥皮自检和商业级四问；`check-card` 检查示意图、字数、引用和形状声明。另有独立评审按 `design` 量表给出反对意见（Stage 2），附在卡上给人参考，不替人淘汰。
5. **审卡**：预筛后由没参与出卡的审稿人按 `player-psychology.md` 审，每张卡最多 3 条，每条落到卡上的物件、规则或时刻；出卡人改卡或写明不改的理由。依据是第十节的 D7 审稿测试：4 张卡每张都审出了出卡人没写清的问题。
6. **交给人**：每张卡先给示意图，下面只放一句话和三步，再附一行审卡结果。人调整并选定 1–3 张进入白盒。

### D5. 蒸馏流程

- 研究代理联网取材，按 D1 的章节填写。主笔不重复检索已派出的范围。
- `library.py validate` 检查章节齐全、行数上限、每个数字带来源或「推断」标记、模式里的数字能追到所引拆解章节且不把「推断」洗成事实。`--check-links` 把 404、410 和域名不存在判为错误；拒绝程序访问的站点只记警告，由取材时用阅读器打开过的记录兜底。
- 首批 12 部（建议清单，由你增删）：
  - `design-core.md` 已点名且体量合适的 8 部：《杀戮尖塔》《小丑牌》《吸血鬼幸存者》《陷阵之志》《Baba Is You》《背包乱斗》《星露谷物语》《潜水员戴夫》。
  - 小游戏爆款 4 部：《羊了个羊》《合成大西瓜》《抓大鹅》《咸鱼之王》。
- 之后按需增补：做一个新品类之前，先补该品类的 2–3 份拆解和 1 份档案。

### D6. 验证蒸馏真的有用

同一句题目，分别在开启和关闭蒸馏库的条件下各出 3 张设计卡，打乱后由你成对盲选。蒸馏库的价值只由这个结果证明。

### D7. 原理：为什么好玩、为什么回来

两轮 D6 之后你的判断：只知道爆款怎么做不够，还要知道为什么好玩、好玩在心理学上指什么、为什么会上瘾以及上瘾的机制，要从宏观上知道什么才算好设计。

- **原理层** `library/principles/`：25 条心理学与设计理论，分五层：需求（为什么愿意玩）、体验（玩的那一刻在发生什么）、判据（看懂、记住、越玩越深）、强化（为什么回来）、边界（投入与成瘾的分界和监管红线）。每条固定八节：定义、机制、证据、在游戏里、设计杠杆、过量与误用、观测信号、常见误读。每条标证据等级 `strong` / `moderate` / `contested` / `practitioner`，证据行必须带来源。
- **总论** [`player-psychology.md`](../.agents/skills/game-design/references/player-psychology.md)：好玩的操作定义（自愿、过程正向、事后认可）、五层模型、强化链、健康投入与强迫的区分表、好设计判据及其可观测信号、越界红线。
- **挂钩**：拆解新增「心理机制」，至少一条讲玩时为什么好玩、一条讲为什么回来；模式的「机制」必须引用原理；设计卡新增「为什么好玩」；`search` 另返回最多 4 条相关原理。
- **已知风险**：心流、自我决定论、MDA 这类理论模型本来就熟，光「知道」可能和 D6 的拆解一样测不出增量。原理层的增量押在四处：证据分级（挡住「多巴胺就是快乐」这类误读）、可观测信号（接 game-kit 的遥测指标）、越界红线、与具体拆解挂钩。验证除了 D6 式盲选，还要测审稿用途：用原理审设计卡，看找出的问题你是否认可。

---

## 六、支柱 G：生成侧（第二优先级）

> **核心目标**：设计定了之后，内容、数值和美术由框架造出来，而不只是被检查。

### G1. 美术：设计先行，概念图定调，资产按项选来源

**落点**：新增 `tools/asset-pipelines/asset_batch.py`；扩展 `tools/asset-pipelines/audit_visual_readability.py`；沿用 `packages/sim-tools/src/assetManifest.ts` 的 `AssetProvenanceManifest`，不新建第二种来源清单。采购规则沿用 [`art-direction.md`](../.agents/skills/game-design/references/art-direction.md)。

1. **从设计导出美术需求**：根据选定设计卡的规则交互和招牌时刻，列出哪些对象、哪些状态变化、哪些反馈必须在画面上看得见，写进每个游戏的 `art/asset-plan.json`（标识、角色、像素规格、需要的姿态、一句造型说明）。
2. **生图出概念图**：生成 3 个方向，每个方向包含一张招牌时刻的主视觉和一张核心对象的阵容图。判官成对比较选出 1 个方向。`visual-bible.json` 从选中的概念图提取色板和光向后编译。
3. **逐项决定资产来源**，写进资产计划的 `sourcing` 字段：
   - `web`：通用配件（地块、图标、字体、音效、肌理）先找网络免费资源。候选原图与概念图并排，由判官做风格相容判断，不相容当场淘汰。授权必须核实原页并记入来源清单。跨站检索最多 2 批，找不到就改用生图。
   - `generated`：最值钱的两成（主角、首领、招牌特效、主界面、主视觉）由生图负责，以概念图为参照。
   - `procedural`：几何特效、粒子、程序化背景。
4. **统一入库**：`asset_batch.py ingest` 依次执行 `unify_2d_assets.py`、`build_indexed_atlas.py`、`audit_visual_readability.py --mode sprite`，并登记进 `asset-provenance.json`。
5. **实机对照概念图**：实机帧与概念图并排，由判官判断是不是同一个世界，找出最先走样的地方。
6. **身份不靠文字**：`audit_visual_readability.py` 新增 `sprite-set` 模式，比较不同角色之间的剪影相似度。舞台上的单位不得用文字标签表明身份。
7. **标签重叠检测**：`frame-meta.json` 增加 `labels[]`（飘字与单位标签的包围盒），`frame` 模式新增 `LABEL_OVERLAP` 检查。
8. **动效范围**：每个角色只要求 2–3 个关键姿态，运动感由现有的弹簧形变、闪白和粒子提供。不做逐帧行走循环，因为多帧生成的一致性目前不可靠。
9. **降级**：编排环境没有生图工具时，概念图一步改为从网络参考图拼方向板，资产全部走 `web` 和 `procedural`，并在生产记录里写明。判官照常评审，不因此放宽。

### G2. 游戏形状与内容层

**落点**：`packages/plugin-dev-console/src/protocol.ts`（新增可选声明）；新增 `packages/sim-tools/src/balance/gameShape.ts`。

```ts
// packages/plugin-dev-console/src/protocol.ts（增量，全部可选）
export type DesignKind = 'linear_stat' | 'trigger_rewrite' | 'resource_convert' | 'spatial_rule';

export interface GameShapeDeclaration {
  /** 所属品类档案的路径，用来取参考区间。 */
  readonly profile?: string;
  /** 一局的目标规则步数区间。 */
  readonly targetRunSteps: readonly [number, number];
  /** 一局的结构单位及数量，例如 { kind: 'wave', count: 8 }。 */
  readonly runUnits: { readonly kind: string; readonly count: number };
  /** 局与局之间的差异从哪里来。 */
  readonly varianceSources: readonly ('seeded-layout' | 'draft' | 'unlock' | 'build-choice')[];
  /** 内容池：每个条目标明它属于哪一种设计。 */
  readonly contentPools: readonly {
    readonly kind: string;
    readonly entries: readonly { readonly id: string; readonly designKind: DesignKind }[];
  }[];
}

export interface GameAdapter<TState, TAction, TEvent, TCheckpoint> {
  // ...既有字段不变
  readonly shape?: GameShapeDeclaration;
  readonly suppressTagOverrides?: (
    base: Readonly<Record<string, ParameterValue>>,
    tag: string,
  ) => Readonly<Record<string, ParameterValue>>;
}
```

- `designKind` 在 V2 蓝图 C1 里提出过，但代码里从未落地，这里是它的首次定义。
- `analyzeGameShape` 用拟人策略实测并对照声明和品类参考区间：
  - 完成一局的步数分布；
  - 内容覆盖率；
  - 不同种子之间构筑标签的差异度；
  - 不同决策局面的数量；
  - 纯线性条目占比。
- 结果只做报告。不设内容数量的硬门槛，避免用堆词条来过关（V2 铁律 8）。
- 没有声明形状时报 `uncovered`，严格模式下不通过。

### G3. 可执行的数值骨架

**落点**：每个游戏新增 `balance/skeleton.mjs` 与它的输出 `balance/skeleton.out.json`；模板仍是 [`docs/BALANCE_SKELETON_TEMPLATE.md`](BALANCE_SKELETON_TEMPLATE.md)。

- 骨架脚本算出模板要求的四张表（整数拐点、现金流、凑齐率与旱季尾部、职责波次）并落盘。初值可以参考所借拆解的数值骨架，但只能用带来源的数字。
- 骨架里的每个旋钮都必须注册进 adapter 的参数表，这样拐点扫描和剥离才有对象。
- `game-kit gate` 重跑脚本并比对输出；内容常量与骨架输出不一致即不通过。

---

## 七、支柱 J：自动判官（第三优先级）

> **核心目标**：美术、数值、上手清晰度由框架自己把关，并且让「自己宣布通过」在机制上不可能。判官不判好不好玩。

### J1. 证据与来源标记

**落点**：新增纯工具包 `packages/judge-tools/`（零 DOM、零 Node I/O，与 `sim-tools` 同级）；`packages/plugin-telemetry/src/pure.ts`。

```ts
// packages/judge-tools/src/evidence.ts（新增）
export type EvidenceSource = 'sim' | 'cv' | 'e2e' | 'agent-playtest' | 'judge-review' | 'human';

export interface EvidenceRef {
  readonly kind: string;        // 例如 'audit-report' | 'frame' | 'contact-sheet' | 'playtest-record' | 'human-verdict'
  readonly path: string;
  readonly sha256: string;
  readonly source: EvidenceSource;
  /** 生成这份证据时的构建标识：游戏源码与内容的哈希。与当前构建不一致即作废。 */
  readonly buildId: string;
}
```

- `TelemetrySnapshot`（`packages/plugin-telemetry/src/pure.ts:21`）升到 `formatVersion: 2`，增加 `source` 字段。缺少该字段的旧文件按 `e2e` 处理。
- 证据文件写在 `test-results/<game>/gate-<阶段>/attempt-<n>/`（该目录已被 `.gitignore` 忽略）。生产记录（见 L1）只提交路径和哈希。

### J2. 独立评审

**落点**：`packages/judge-tools/src/review.ts`、`packages/judge-tools/rubrics/*.json`（新增）；`tools/asset-pipelines/build_vlm_rubric_pack.py`；`packages/game-cli/src/visualAudit.ts`。

- 量表单一来源放在 `packages/judge-tools/rubrics/`，共四份：
  - `visual`：现有 v2 的 6 维迁入。
  - `balance`：对照数值报告和红队反例作答。
  - `clarity`：对照代理试玩记录作答。
  - `design`：只用于给设计卡附反对意见（D4），不参与闸门判定。
- `build_vlm_rubric_pack.py` 改为读取同一份 JSON，不保留第二套定义。
- 评审回填格式在现有 `expectedResponseSchema` 上扩展：

```json
{
  "formatVersion": 3,
  "rubricId": "visual",
  "packSha256": "<证据包哈希>",
  "judgeRunId": "<本次评审的唯一标识>",
  "judgeModel": "<模型标识>",
  "scores": { "style_consistency": 4, "ui_occlusion_truncation": "pass" },
  "defects": [
    {
      "dimension": "depth_and_grounding",
      "assetId": "pusher",
      "severity": "major",
      "evidence": "beat-3 帧右上角",
      "fixInstruction": "飘字按出现顺序纵向错开"
    }
  ]
}
```

- 校验与聚合规则（初始值）：
  - 每个证据包至少 3 份评审，`judgeRunId` 互不相同，`packSha256` 必须与证据包一致。
  - 某一维通过的条件：中位数 ≥ 4，且没有任何一份评审给出 ≤ 2。
  - 低分维度必须附带能定位到具体帧或对象的缺陷（现有 `validate_review` 已有此规则，新增 `evidence` 定位字段）。
  - 至少两份评审一致的 `blocker` 才阻断；单票 `blocker` 触发一次加评。
- `visualAudit.ts` 新增评审输入：没有评审回填时状态是 `uncovered`，不再是 `pass`。

### J3. 代理试玩：只查上手清晰度

**落点**：新增 `packages/game-cli/src/playtestCommand.ts`，复用现有实机连接（[`docs/AI_GAME_TOOLS.md`](AI_GAME_TOOLS.md) 第 3 节）；命令注册在 `packages/plugin-dev-console/src/commandDefinitions.ts`。

它的用途是在把构建交给人之前，先确认一个没读过规则的玩家看得懂。它不回答好不好玩。

- **只给像素的工具面**：`game-kit playtest start | input | capture | finish`。试玩代理只能截图、点击和按键，不得调用 `inspect`、`actions`、`state` 这些会泄露规则的命令。
- **协议**：
  - 全新上下文，开场只有一句「这是一个游戏，玩到你想停为止」。
  - 输入预算 40 次（初始值），使用留出种子。
  - 每次输入前写下预期，输入后写下实际所见。
  - 结束后回答三个理解题：目标是什么、怎样会输、刚才最有效的一步是什么以及为什么。
- **记录**：命令自身写出 `source: 'agent-playtest'` 的试玩记录。它在后台读取规则状态的修订号来判断某次输入是否生效，但不把修订号暴露给试玩代理。
- **派生指标**（进入证据包，由判官按 `clarity` 量表解读，不单独设淘汰门槛）：首次核心操作前的输入次数、无效输入占比、预期与实际不符的次数、理解题作答。
- **边界**：代理试玩反映的是「信息受限的模型」的行为，不代表真人分布。品类档案的 `agentPlaytest` 为 `partial` 或 `none` 时（例如拼反应的实时动作），改为只做首屏和前几帧的理解题。

### J4. 成对比较

**落点**：`packages/judge-tools/src/pairwise.ts`（新增）。

- 每次比较把两组证据并排交给判官，左右位置各放一次，3 名判官共 6 票，得到 4 票以上才算胜（初始值）。
- 每次比较必须留下一句可核对的理由（指向具体帧或具体对象），没有理由的票作废。
- 用在四处：概念图方向三选一；网络资源与概念图的风格相容判断；实机帧对照概念图；候选游戏对两组锚点的胜率（2.2）。

### J5. 严格数值审计与红队

**落点**：`packages/game-cli/src/auditCommand.ts`、`packages/plugin-dev-console/src/protocol.ts`。

- 已支持 `npm run game-kit -- audit --game <id> --strict`。常规模式保留警告，严格模式要求报告里的每个门禁都是 `pass`，包含请求的视觉检查。缺少模拟能力时严格模式不通过。CLI 在 `artifacts.auditReport` 返回 `audit-report.json` 路径，失败的审计也保留报告。可用 `--artifact-dir` 指定父目录。
- 把已有引擎接进审计：
  - 协同诊断换成 `analyzeStratifiedSynergyLift`，删除 `audit` 里对未分层版本的调用。
  - 已接入独立搜索玩家。适配器提供 `listAvailableActions`、`isTerminal` 和 `resampleHidden` 后，`audit-search` 在重采样的局面里用主指标向前看两步。没有自带策略时，以随机合法操作为对照。若仍判为胜率过低或没有胜负数据，`audit-rollout` 再用基准策略推演到终局。每次最多比较 6 个动作，替代动作须在 4 个样本里都不差、至少 2 个更好。步数耗尽时放弃未完成的比较。`--search-budget` 限制每局的额外推演步数，默认 20000，设为 0 会关闭搜索并把 `expertPlay` 标为 `uncovered`。
  - `challenge` 和 `agency` 的最优结果包含搜索玩家，典型水平的中位数只取对照策略。`expertPlay` 比较双方都完成、结果有效的同种子对局，记录改善种子；均值按优化方向领先超过基准绝对值的 25% 时保留动作序列。完整对局胜率和配对均值的分母可能不同。`expertPlay` 通过只表示取得对照数据，搜索未赢不能证明游戏无解。
  - `resampleHidden` 要保留手牌、当前意图、预告和合法操作，重新抽取未揭示的牌序、后续随机事件与计划。同一个采样种子下，改变真实暗牌顺序须得到相同的观察。搜索和自带策略都用这个接口，缺失时不在真实隐藏状态上搜索。框架依赖适配器准确划分可见信息。
  - `analyzeBreakpointSensitivity`：对声明为整数的参数自动扫描。
  - `analyzeCounterfactualAblation`：adapter 提供 `suppressTagOverrides` 时运行。
- 参数表为空时，拐点和剥离两项报 `uncovered`，严格模式下不通过。
- 默认样本改为调校集和留出集各 50 个种子（初始值），每局步数上限取自声明的游戏形状，不再写死。
- 品类档案的 `sim` 为 `partial` 或 `none` 时，做不了的项报 `uncovered` 并写明原因，交人试玩时列入「请重点感受」清单。
- 已落盘的报告标注 `source: 'sim'`。`simulation` 记录场景、种子、步数上限和参数。自动构造的实验默认使用 5 个种子，每局至多 240 步。正式比较可用 `--experiment` 明确指定种子和完整局长。

**审计校准（已落地）**：`packages/fun-calibration` 收了 4 款爆款的极小版本（Balatro、Slay the Spire、合成大西瓜、Into the Breach），每款配 5 个只改规则、不改 bot 的坏版本，对应 `player-psychology.md` 第 5 节的判据：运气定胜负、一招通吃、不会输、赢不了、没有组合。`npm run calibrate:fun` 对每个版本跑真实的 `audit`，`tests/funCalibration.test.ts` 守住结果。

| | 坏版本被对应判据抓到 | 原版误报 |
|---|---|---|
| 校准前的 `audit` | 2/20 | 2/4 |
| 校准后的 `audit` | 20/20 | 0/4 |

- 改动：新增 `agency`（最强策略领先中位策略几个种子波动，<0.5σ 警告）、`challenge`（最强策略胜率 <15% 或中位策略胜率 >85% 警告）、`synergy`（最强策略触发组合的局 <50% 警告）；`dominantStrategy` 换成 `dominantOption`（最强策略在某类决策里，某选项出现时被选 >75% 且出现在过半决策里就警告）；`tension` 去掉「险胜太多」的上限；胜负类检测只计完成的局。
- 发现：旧 `skill-gap` 拿被动 bot 当基线，运气版也有几倍差距；`action-entropy` 混入随机 bot，一招通吃也测不出来；旧支配策略比的是策略之间，熟练策略本来就该赢，于是误报原版。这三项在校准里没有按对应判据抓到任何坏版本。
- 阈值只用前三款定，Into the Breach 是事后加入的留出样本，5 个坏版本全中、原版无误报；但运气版的 `agency` 只有 0.32σ，离阈值不远。5、8、16、32 个种子下结论都一样。
- 边界：`challenge`、`agency` 测的量基本就是「不会输 / 赢不了 / 运气定胜负」的定义；`synergy` 依赖游戏自己报告 `synergyTriggered`；只测结构，测不了手感、题材、新鲜感；样本只有 4 款。
- `audit` 内各项分析共用一份确定性的局缓存（`episodeCache`）。接入搜索前，4 款 × 6 版从 58 秒降到约 4 秒，搜索推演另计。

### J6. 锚点与校准（不需要人）

**落点**：新增 `calibration/anchors.<品类>.json`（提交，只含来源链接、哈希和分组）；第三方原图放在 `.local/calibration/`（已被忽略，不提交）。

- **两组锚点**：商业参考组取同品类已发售游戏的商店截图，优先选知名度不高的作品，裁掉商店界面，减少判官凭记忆认出作品的影响。对照组由框架自己生成（同题目、同模型、不用本框架）。
- **校准**：判官在留出的「商业参考 对 对照」配对上选商业参考的比例 ≥ 0.9（初始值）才算通过校准。
- 你愿意的话可以给锚点排一次序，判官的精度会更高；这是可选项，不是流程的一部分。

---

## 八、支柱 L：闭环控制器（第四优先级）

### L1. 生产记录

**落点**：每个游戏一份 `production.json`（提交）；判定逻辑在 `packages/judge-tools/src/gate.ts`（纯函数）；命令在新增的 `packages/game-cli/src/gateCommand.ts`。

```ts
// packages/judge-tools/src/gate.ts（新增）
export interface GateAttempt {
  readonly attempt: number;
  readonly buildId: string;
  readonly evidence: readonly EvidenceRef[];
  readonly verdict: 'pass' | 'fail' | 'uncovered' | 'awaiting_human';
  readonly defects: readonly { readonly id: string; readonly severity: 'blocker' | 'major' | 'minor'; readonly resolvedBy?: number }[];
}

export interface ProductionRecord {
  readonly formatVersion: 1;
  readonly game: string;
  readonly concept: string;
  readonly profile: string;
  readonly borrowedFrom: readonly string[];   // 设计所借的拆解标识
  readonly gates: Readonly<Record<'design' | 'whitebox' | 'visual' | 'build' | 'playtest', readonly GateAttempt[]>>;
  readonly budget: { readonly maxAttemptsPerGate: number; readonly maxCandidateRounds: number };
  readonly status: 'in_progress' | 'awaiting_human' | 'at_bar' | 'below_bar' | 'uncalibrated';
}
```

### L2. 推进与回退规则

- `game-kit gate --game <id> --phase <阶段>` 校验证据是否齐全、哈希与构建标识是否匹配、来源是否合规、评审是否满足 J2 的聚合规则，然后写入一次 `GateAttempt`。
- **人的两个入口**：`design` 和 `playtest`（以及 `whitebox` 的试玩）闸门在自动部分全过之后停在 `awaiting_human`。人的回复以 `source: 'human'` 的证据写入，内容是原话和所玩构建的标识。
- **人给的设计调整**回到生成侧执行，自动门禁全部重跑通过后再回到人手里。调整不扩大范围：只改人点到的地方和它直接影响的部分。
- **自动闸门不过关**：带缺陷清单回到对应阶段。每次修复必须写明针对哪几条缺陷，复审时回到原缺陷的同一帧或同一局面核对。
- 同一自动闸门最多 3 次尝试（初始值）。用尽后换下一名候选，或重新生成候选，最多 2 轮。预算全部用尽：状态记为 `below_bar`，保留表现最好的一次构建和它的缺陷清单。

---

## 九、V3 流水线

| 阶段 | 框架自主产出 | 自动判定 | 人做什么 |
|---|---|---|---|
| **设计** | 检索拆解与模式，出 3 张设计卡，附自查反例和评审反对意见 | 结构预筛（D4） | **调整设计，选定 1–3 张** |
| **白盒** | 为选定的设计卡各做一个意向白盒，带招牌时刻的复现入口 | 严格数值审计的下限项、代理试玩清晰度 | **试玩：核心好不好玩**；选 1 个，可附调整 |
| **视觉** | 美术需求、3 个概念图方向、逐项采购或生成资产、统一入库、装进实机 | 概念图成对比较、风格相容、像素硬检、实机对照概念图 | 无 |
| **完整构建** | 游戏形状与内容表、数值骨架、表现装配 | 数值按准则；美术对两组锚点；清晰度按量表 | 无 |
| **试玩** | 把全部自动门禁通过的构建交给人，附「请重点感受」清单 | 上一阶段证据在终版上重跑，结论不得回退 | **试玩：整局好不好玩**；给设计调整，直到满意或决定放弃 |

---

## 十、分阶段落地路线图

每个阶段独立开短会话交付，独立跑完验证命令。Stage 0 与 Stage 1 互不依赖，先后可换。

| 阶段 | 交付内容 | 靶场与验收标准 |
|---|---|---|
| **V3-Stage 0：让现有门禁说真话** | 1. `audit --strict`，接入分层协同、红队四线、拐点、剥离，报告落盘<br>2. `visualAudit.ts` 接入评审校验，无评审即 `uncovered`<br>3. `auditUiCraft` 接进 `audit --visual` 的实机路径，选择器扩到所有可见文本元素<br>4. 遥测 `formatVersion: 2` 加 `source`，校验试玩证据的来源、时长和事件数<br>5. `LABEL_OVERLAP` 检查 | 靶场是未改动的 `rail-breach`（提交 `5398842`）。验收：`audit --strict --visual` 必须不通过，并至少报出：拐点与剥离 `uncovered`、评审缺失 `uncovered`、预演文本的中点串、Phase 4 的 JSON 不被接受为试玩证据。标签重叠一项用单测夹具验收，因为该游戏尚未导出 `labels[]` |
| **V3-Stage 1：设计蒸馏** | 1. 蒸馏库目录、拆解与模式的格式、`library.py`<br>2. 首批 12 份拆解，抽出的模式，对应的品类档案<br>3. 设计生成协议写进 `game-design` Skill 的路由 | 1. `library.py validate --check-links` 无错误（无失效链接）<br>2. 两个题目各做一次 D6 的开关对照，由你成对盲选；记录开启蒸馏库的设计卡被选中的比例 |
| **V3-Stage 2：判官** | 1. `packages/judge-tools/`（证据、评审聚合、成对比较）<br>2. 四份量表 JSON，Python 侧改读同一来源<br>3. `game-kit playtest` 只给像素的试玩会话<br>4. 两组锚点清单，含 2 个题目的对照组构建 | 判官通过 J6 的校准；`rail-breach` 0.2.0 的美术对商业参考组的胜率低于达标线 |
| **V3-Stage 3：生成侧** | 1. 资产计划、概念图步骤、`asset_batch.py`、`sprite-set` 模式<br>2. `GameShapeDeclaration` 与 `analyzeGameShape`<br>3. 可执行数值骨架与一致性校验 | 靶场是 `rail-breach`，只作工具回归：走完「设计导出需求 → 概念图 → 采购或生成 → 统一入库」后，判官把新版排在旧版之上；补上形状声明和参数表后，Stage 0 的 `uncovered` 项全部变为有结论 |
| **V3-Stage 4：闭环与流程改写** | 1. `production.json`、`game-kit gate`<br>2. 改写 `AGENTS.md` 的生产流程、`game-design` Skill 的 `production.md`、两份模板<br>3. V1/V2 蓝图头部加已被取代的提示<br>4. 新术语登记进 [`GLOSSARY.md`](../GLOSSARY.md) | 夹具演练：缺证据不能推进；`e2e` 来源冒充试玩被拒；没有 `human` 证据的设计和试玩闸门不能通过；构建标识不一致的证据作废；预算用尽输出 `below_bar` |
| **V3-Stage 5：框架验收** | 跑 5 个新题目，至少覆盖 3 个不同的品类档案，每个题目同时做一份对照组。题目在开跑前登记，事后不得替换 | 你只做设计调整和试玩。底线：5 个题目里至少 4 个，本框架产出在你的盲比中比对照组好玩，且美术和数值也胜过对照组。目标：至少 4 个你判为好玩，且美术、数值都达线。同时记录每款游戏你投入的调整轮数。未达到就按实际结果记录，不得声称稳定 80 |

**Stage 1 验收记录（2026-12-20）**：
- 题目：「灯塔看守人、潮汐改写牌面的卡牌肉鸽」和「三分钟一局的收拾行李箱小游戏」。两种条件都由同一模型各出 3 张卡，随机配成 6 对，由你盲选。
- 开启蒸馏库的卡被选中 2/6。样本太小，证明不了蒸馏库更差，但也拿不出它有用的证据，**D6 未通过**。
- 你的原话：「文字太多，无法第一时间想象出具体的玩法」「画面感并不强」。两种条件用的是同一张卡片模板，所以这是模板本身的问题。
- 关闭组胜出的 4 张里，有 2 张借的是库外作品的结构（《奎德林堡的庸医》、《60 Seconds!》）。开启组只能从检索返回的 3 份拆解里借，取材面反而变窄。行李箱题第 3 对的两张卡都借了《合成大西瓜》，同名「坐上去才合得上」，说明知名爆款的结构模型本来就知道。
- **第二轮（同日，按三步改版后）**：设计卡改为先画三格玩法示意图、全卡不超过 700 字；蒸馏库从借用范围改为对照证据。题目换成「深夜便利店日循环经营」和「停电夜电工回合制解谜」，其余条件同第一轮。
- 开启组被选中 4/6：电工题 3/3，便利店题 1/3。两轮合计 6/12，与随机无异，**蒸馏库的价值仍未得到证明**。这一轮你没有再提文字太密，但也没有留下评价。
- 两种条件出的点子高度重合：便利店题双方都出了货架改动线、临期半价择时、盘查可疑顾客；电工题双方都出了按负荷错峰合闸。比较的主要是同一个点子的完成度，而不是点子来源。
- **D7 审稿测试（同日）**：从第二轮取 4 张卡（便利店题 2 张、电工题 2 张，开启组、关闭组各 2 张）。两位审稿人用同一模型，每张卡最多提 3 条：一位读心理学总论并按检索读原理，另一位只读 `design-core.md`。问题合并去重、隐去出处后由你逐条判断，14 条里 13 条成立。
- 原理组提的 11 条全部成立，其中 5 条只有它提出：看不到客人路线时失败无从归因、表针要心算下回合、失败重来就成了背答案、防盗装置越买越不用猜、熟客放行是稳赢规矩。基线组 9 条里 8 条成立，它独有的 3 条成立 2 条，被否的是「白天只能买防盗装置，经营层太薄」。两组共同提出 6 条。
- 原理层在审稿上有增量，但增量在覆盖面，不在准确率：两组提的问题几乎都成立，原理组多找出 3 条成立的问题。样本只有 4 张卡、一位评审，原理组本身也多提了 2 条，只能算初步证据。4 张卡每张都有两组都找出的问题，说明生成之后还缺一道审卡。

---

## 十一、风险与已知边界

- **通用的代价。** 取消品类白名单后，各品类的自动化覆盖不均。覆盖不到的判断会落到你的试玩上，品类越偏离「按动作结算的 2D」，你要感受的东西越多。
- **蒸馏的幸存者偏差。** 只看爆款会把巧合当成原因，所以 D1 要求每份拆解带同类失败作品的反例。
- **蒸馏事实可能是模型编的。** 模型对知名游戏有印象，容易写出看似合理但无来源的数字。对策是铁律 15 和 `library.py validate` 的来源检查。
- **设计同质化。** 都借同几份拆解，产出会趋同。对策是三张设计卡的核心张力必须不同，且每张必须写明自己改了什么。
- **判官与制作方可能共享盲区。** 两者若是同一模型，会一起漏掉同一类问题。对策是校准、成对比较、每条缺陷必须可定位，以及条件允许时让判官使用不同的模型。
- **判官可能认出商业参考作。** 认出来就会凭名气投票。对策见 J6 的选样规则，但无法完全排除。
- **生图一致性。** 同一角色的多姿态和多帧一致性目前不可靠，所以 G1 把动效交给程序化手段。
- **网络资源的授权。** 每个网络资源都要核实原页授权；参考游戏截图只在本地用于比较，不提交、不进入任何构建。
- **成本与等待。** 每个自动闸门都有多名判官和多轮比较，模型调用量会明显高于现在。流程在设计和试玩两处要等人。

---

## 十二、删除清单与术语

**删除或取代**：

| 阶段 | 对象 | 处理 |
|---|---|---|
| Stage 0 | `audit` 中未分层的 `analyzeSynergyLift` 调用 | 换成分层版本 |
| Stage 0 | 评审包里的 `"mode": "advisory_review_only"`（`tools/asset-pipelines/build_vlm_rubric_pack.py:98`） | 评审结果改为可被闸门消费 |
| Stage 2 | Python 脚本里内嵌的 v2 量表定义 | 迁到 `packages/judge-tools/rubrics/` |
| Stage 4 | `AGENTS.md`、`production.md`、两份模板里的品类限定、闸门 2 人工选视觉、陌生玩家盲测条款 | 改写为本文第九节的流程 |
| Stage 4 | V1/V2 蓝图的铁律 1、品类甜区与流水线表 | 头部标注已被 V3 取代 |

**术语**（Stage 4 生效时登记进 `GLOSSARY.md`）：

| 术语 | 含义 |
|---|---|
| 拆解 | 一部爆款的结构化设计记录，每条事实带来源 |
| 设计模式 | 至少两份拆解里复现的决策结构 |
| 品类档案 | 一个品类的参考拆解、节奏数值参考区间和自动化覆盖声明 |
| 设计卡 | 交给人调整的一页设计方案，写明借了什么、改了什么 |
| 判官 | 只凭证据包做评审或成对比较的独立代理 |
| 证据包 | 交给判官的全部材料，由命令行按清单打包，带哈希 |
| 代理试玩 | 全新上下文的代理只凭画面游玩并留下记录；只用来查清晰度，不是盲测 |
| 对照组 | 同一句题目、同一模型、不使用本框架做出的游戏 |
| 商业参考组 | 同品类已发售游戏的商店截图，只在本地用于比较 |
| 游戏形状 | 一局的长度、结构单位、局间差异来源和内容池的声明 |
| 生产记录 | 一款游戏各闸门的证据、评审结论、人的原话和缺陷的落盘记录 |

---

## 十三、验证清单（每次 V3 阶段交付必跑）

- `npm run sync:paths`（新增 `packages/judge-tools/` 或子路径导出后必跑）
- `npm run check`（`judge-tools` 与各 `./pure` 入口保持零 DOM、零 Node I/O）
- `npm test`（含评审聚合、成对比较、闸门判定、试玩证据校验的夹具单测）
- `npm run build:starter` 与 `npm run build:starter:standalone`
- `npm run test:e2e`
- `npm run game-kit -- audit --game rail-breach --strict --visual`（Stage 0 起，结果必须与当阶段的验收标准一致）
- `python .agents/skills/game-design/scripts/library.py validate`（Stage 1 起）
