# 多画像模拟玩家体验与全系统评测框架方案（Persona Playtest Panel）

- **状态**：方案 v2 已修订（**已采纳用户关于角色扩展、品类丰富化与最优打分口径的决策，并将 5 大系统升级为 8 大互斥全覆盖评测域；待用户确认是否启动阶段 1 编码实施**）
- **范围**：`game-kit` 模拟试玩体系（`@game-kit/sim-tools`、`@game-kit/game-cli`、`scripts/play-evidence/` 与评审校准流程）
- **目标**：基于真实玩家动机、渠道分层与分品类差评实证，建立覆盖 **15 大主流游戏品类/渠道** 的 **14 类基础单机角色 + 2 类联机扩展角色库**，让不同背景、动机和容忍度的 AI 模拟玩家分别体验游戏，并对游戏的 **8 大核心系统域** 给出带实机/规则证据锚定的分项评价与受众分化报告。
- **用户已确认决策（2026-12-25）**：
  1. 纳入**「二次元外观 / 角色收集党」**与**「主播整活 / 节目效果党」**，并进一步丰富支持的游戏品类；
  2. 打分口径采用最优实践：**底层 1–5 行为锚定档（BARS）+ 强制证据引用 + 仿 Steam 三态推荐，展示层同步输出 8 域×人群热力图、品类加权 10 分制参考读数与模拟推荐率区间**；
  3. 评估并升级“五大系统”边界，确保覆盖一款商业游戏的各类系统（已升级为下方 **8 大互斥评测域**）。
- **硬约束**：
  1. 保持 `@game-kit/core`、`@game-kit/sim-tools` 及插件 `./pure` 零 DOM / Node / Electron / Pixi 运行时依赖；
  2. 严格区分**规则实证（`simulation`）**、**模拟画像评测（`synthetic-persona`）**与**真人试玩（`playtest`）**；未经真人锚点校准的合成打分不得宣称为真实市场好评率或留存率；
  3. **禁止坍缩为单一“好玩总分”**：汇总结果必须保留「8 域 × 人群」矩阵、分歧预警、一票否决项与缺证项（`uncovered` / `not-applicable`），遵守 [证据边界](../../.agents/skills/game-design/references/evidence-anchors.md) 与 [80 分重构方案](gameplay-80-framework-redesign.md)；
  4. **本文档为设计提案，尚未进入代码实现**，待用户明确批准实施范围后启动阶段 1。

---

## 一、为什么“五大系统”不够？升级为 8 大互斥全覆盖评测域

初版“玩法 / 设计 / 美术 / 数值 / 游戏体验”五个维度在真实商业游戏评测中有三个明显漏洞：
1. **“玩法”和“设计”高度重叠**：AI 容易把同一句机制评价写两遍，却漏掉**关卡结构、内容体量与局外养成/收集循环**；
2. **听觉系统（音效与配乐）隐身**：塞在“体验”里时，AI 90% 的注意力会集中在 UI 和手感，直接忽略打击音效缺失、混音遮蔽或 BGM 疲劳；
3. **题材叙事、工程稳定性与商业价值/传播性无处安放**：二次元/RPG 的人设文案、买断游戏的定价体量匹配、小游戏的广告/变现克制、主播极看重的节目效果/切片点，以及掉帧/存档/手柄适配等工程底线，都无法被旧五维准确承接。

因此升级为 **8 个互斥且穷尽（MECE）的一级评测域**，并允许按品类把确实不存在的域显式标为 `not-applicable`（如纯抽象解谜不强评 `theme-narrative`，纯无胜负治愈玩具不强评 `balance-economy` 难度）：

| # | 评测域 ID | 评测域名称 | 明确覆盖的子系统与边界（互不重叠） | 底层证据来源 |
| --- | --- | --- | --- | --- |
| 1 | `core-gameplay` | **核心玩法与循环** | 单局核心操作循环、决策张力、规则深度、流派/BD 分化、重玩变数 | 实机操作轨迹、状态转移序列、构筑分化与核心机制贡献度 |
| 2 | `systems-content` | **系统结构、关卡与成长** | 子系统咬合（无孤立/装饰规则）、关卡/波次编排、内容体量、局外养成、图鉴/收集与长期驱动 | 同起点分叉对照、反事实删减、多局成长曲线（`progressionCurve`） |
| 3 | `balance-economy` | **数值、经济与公平性** | 难度曲线、经济与资源压力、BD 强度平衡、RNG 公平感、防偷懒逃课与无解死局 | `sim-tools` 批量统计、`analyzeLazyWinProbe`、`economy-flow`、分位数约束 |
| 4 | `art-visuals` | **美术、视觉可读性与角色表现** | 风格统一性、前景/背景/威胁分离度、VFX 与动效清晰度、角色外观/立绘/像素魅力与审美一致 | 实机关键帧、`blind-motion` 动作条带、`ui:audit` / `pixel:audit` |
| 5 | `audio-soundscape` | **音效、配乐与听觉反馈** | 操作/受击/奖励音效及时性、混音层次与提示清晰度、BGM 氛围贴合与耐听度（反听觉疲劳） | 实机录屏 + 20ms 音频包络（缺声轨强制标 `uncovered`，禁静默放行） |
| 6 | `ux-feel` | **游戏体验、手感（3Cs）与上手引导** | 前 60 秒 FTUE 清晰度、输入响应与操作容错（预输入/判定/暂停）、UI 信息密度、重开流畅度 | `runOperationMargin`、实机输入时间线、无效点击率与困惑点记录 |
| 7 | `theme-narrative` | **题材兑现、叙事与世界观** | 题材承诺与机制一致性、世界观代入、角色塑造、文本/本地化质感、选择后果与情绪收尾 | 选择分叉对照、关键文本/对话实录、盲测理解题作答 |
| 8 | `polish-value` | **工程稳定性、价值感与传播度** | 帧率/加载/存档/键鼠手柄与缩放适配、交互抗破坏（无软锁）、内容量与定价/变现克制、高能切片与节目效果 | 边界/失焦/切屏压测、页面异常日志、高潮爆发比（`climaxBurst`）与观众一眼可读性 |

---

## 二、联网实证调研：真实玩家期望分布与 AI 评测失真规律

### 2.1 玩家核心动机分布（Quantic Foundry，200 万+ 玩家因子分析）

Nick Yee 与 Nic Ducheneaut 将玩家心理动机收敛为 **6 对 12 项动机**（归入 3 大簇：`Action-Social`、`Mastery-Achievement`、`Immersion-Creativity`）与 **9 类典型画像**：

| 动机簇 | 动机对 | 细分维度 | 典型画像与参考占比 | 核心驱动 |
| --- | --- | --- | --- | --- |
| **动作-社交** | Action | Destruction / Excitement | **Skirmisher** (~5.1%)、**Gladiator** (~13.7%) | 爽快破坏、高肾上腺素节奏 |
| **动作-社交** | Social | Competition / Community | **Bard** (~18.9%) | 竞技对抗、合作归属、社区共鸣 |
| **精通-成就** | Mastery | Challenge / Strategy | **Architect** (~16.0%)、**Acrobat** (~7.2%)、**Ninja** (~3.4%) | 策略最优解、精密操作、硬核精通 |
| **精通-成就** | Achievement | Completion / Power | **Bounty Hunter**（成长收集向） | 变强爽感、全收集、装备/角色养成 |
| **沉浸-创造** | Immersion | Fantasy / Story | **Slayer** (~10.9%)、**Gardener** (~7.6%) | 世界观代入、情绪故事、放松疗愈 |
| **沉浸-创造** | Creativity | Design / Discovery | **Architect**、**Gardener** | 自由表达、机制探索、外观定制 |

### 2.2 平台与生态角色分层（Newzoo 8 类玩家分层）

`game-kit` 覆盖 **Steam PC 买断独游** 与 **抖音小游戏 / 轻量 Web 端**，必须覆盖四类极关键的渠道人群：
- **`Ultimate Gamer` / `Hardware Enthusiast`**：PC 核心盘，苛求深度、帧率、UI/键鼠手柄细节；
- **`Bargain Buyer`**：Steam 买断性价比把关人，极敏感于“定价 vs 内容体量”和“宣传与实机货不对板”；
- **`Time Filler`**：抖音/小游戏绝对主力，零长文本阅读耐心，前 30 秒决定去留；
- **`All-Round Enthusiast` / `Popcorn Gamer` 生态（主播与观众视角）**：决定独立游戏能否在 B 站/抖音/Twitch 靠切片、整活、戏剧性翻车实现自然裂变。

### 2.3 Steam 百万评论实证规律（Lin 等）

1. **核心玩法与数值公平 > 纯技术 Bug**：机制无聊、重复打工、不公平 RNG 比偶发 Bug 更容易引发差评；
2. **独立游戏判决窗口极短**：低价/中体量独游差评高度集中在前 30–120 分钟；
3. **差评主因随品类剧烈漂移**：策略恨“AI 蠢/逃课/微操地狱”，肉鸽恨“纯靠运气/套路少”，动作恨“输入粘滞/重开慢”，经营恨“枯燥打工”，叙事恨“伪分支/流程短”，二次元恨“立绘实机落差大/爱发电玩不动”，恐怖恨“廉价跳吓后无张力/解谜卡死”。

### 2.4 LLM 扮演玩家的四大失真与对策（2024–2026 研究 + 本仓复盘）

1. **讨好扎堆（75–85 分幻觉）** → 禁裸打百分制，改用 **1–5 行为锚定档（BARS）+ 强制帧/步证据引用**；
2. **画像坍缩（人设不同、结论趋同）** → 角色不仅有提示词，必须绑定**差异化执行策略**（视野盲视、延迟/误差、阅读预算、偏爱/禁选规则、弃玩门槛）；
3. **上帝视角脑补** → 实机代理只能走**纯像素 + 音频包络 + 物理输入**的隔离工具面，禁读源码、策划案与 `state`；
4. **假阳性与未校准外推** → 用已知好/坏样本做**锚点校准**，并永久标注 `evidenceSource: 'synthetic-persona'`。

---

## 三、标准玩家画像库（14 类单机/独游角色 + 2 类联机扩展）

每个角色定义为结构化对象 `PersonaProfile`：包含**动机档案 + 可执行行为约束 + 8 域权重（单行之和 = 1.00）+ 一票否决阈值**。

> 8 域简写：`GP`核心玩法 / `SC`系统关卡成长 / `BL`数值经济 / `AR`美术视觉 / `AU`音效配乐 / `UX`体验手感 / `TN`题材叙事 / `PV`工程价值传播。

| ID | 角色名 | 实证映射 | 执行行为约束（规则/实机） | 8 域权重 (`GP/SC/BL/AR/AU/UX/TN/PV`) | 一票否决（差评雷区） |
| --- | --- | --- | --- | --- | --- |
| `architect-optimizer` | **系统建筑师** | Quantic Architect | 高前瞻搜索、主动核对属性/公式、比较不同构筑 ROI | `.20/.20/.25/.05/.03/.10/.05/.12` | 最优解唯一、数值公式崩坏、后期无决策空间 |
| `acrobat-executionist` | **手感挑战者** | Quantic Acrobat | 低延迟高精度试探判定边界、连招/急停、频繁快重开 | `.25/.10/.12/.08/.10/.25/.02/.08` | 输入延迟、判定模糊、无受击音画反馈、重开拖沓 |
| `roguelike-synergy-hunter` | **构筑老饕** | Mastery + Completion | 刻意选冷门/极限流派、追连锁质变、连续测多局变化 | `.25/.20/.25/.05/.05/.10/.03/.07` | 流派同质化、死于不可控 RNG、中后期无质变爽点 |
| `aesthetic-collector` | **二次元外观/收集党** | Completion + Fantasy + Design | **优先按外观/角色偏好组队（XP 优先于强度）**，高频查看立绘/动效/图鉴/皮肤细节 | `.10/.18/.10/.28/.08/.08/.13/.05` | 角色外观廉价或立绘与实机割裂、喜爱角色强度下水道打不过、图鉴收集无仪式感 |
| `streamer-chaos-creator` | **主播整活/节目效果党** | Newzoo Enthusiast + GVC 生态 | 专选高风险/反常识选项、制造极端场面，检验“观众不看说明能否 3 秒看懂” | `.20/.10/.08/.12/.10/.12/.06/.22` | 过程平淡像做算术、信息密密麻麻观众看不清、极端整活被规则封死无爆点 |
| `gardener-cozy-wanderer` | **氛围园丁** | Quantic Gardener | 慢节奏闲逛、不追极限效率、高度关注画风/音景/装饰情绪价值 | `.12/.12/.04/.26/.18/.16/.08/.04` | 莫名严苛惩罚、美术杂乱/AI 拼贴味、音效刺耳疲劳 |
| `storyteller-immersionist` | **叙事沉浸党** | Quantic Slayer / Story | 细读文本、按角色代入做“非最优”选择、追查伏笔与选择后果 | `.10/.15/.04/.16/.12/.10/.28/.05` | 题材与玩法割裂、伪分支无后果、文风尴尬、UI 破功 |
| `sandbox-tinkerer` | **涌现实验党** | Quantic Design + Discovery | 刻意把 A 物件往 B 系统硬凑、偏离主线找非常规解法 | `.22/.28/.08/.08/.04/.12/.08/.10` | 表面自由实为线性考题、系统彼此孤立不互动 |
| `puzzle-purist` | **解谜洁癖派** | Strategy + Challenge | 追求优雅最短解、拒绝冗长过场和重复点击、验证换题迁移 | `.30/.25/.08/.08/.04/.15/.05/.05` | 靠试错穷举过关、规则特例多、换皮充数关 |
| `time-filler-casual` | **碎片轻量玩家** | Newzoo Time Filler | **零阅读预算**（跳过 >15 字说明）、30 秒无即时正反馈直接弃玩 | `.20/.08/.08/.14/.12/.26/.02/.10` | 进门半分钟不知点哪、节奏拖沓、反馈不脆、广告/弹窗扰民 |
| `first-time-novice` | **零经验纯新手** | 跨品类对照组 | 信息盲视、高失误率、只跟屏幕最显眼视觉焦点操作 | `.12/.10/.08/.14/.08/.36/.06/.06` | 术语未解释、死得不明不白、误操作无挽回、引导强塞满屏字 |
| `strategist-low-apm` | **懂策略的手残党** | 高策略 + 低操作 | 策略合理但指针慢、反应延迟 350–500ms、偶发误触 | `.18/.15/.16/.08/.08/.25/.04/.06` | 反应窗过短（<350ms）、无预输入/暂停缓冲、高难纯拼手速 |
| `lazy-efficiency-seeker` | **偷懒逃课党** | 最小投入对抗组 | 禁用主动技/升级/复杂操作，专找单招复读或挂机通关法 | `.22/.15/.30/.04/.04/.12/.03/.10` | 不用核心机制也能稳赢、大段无脑重复想快进 |
| `bargain-critic-redteam` | **苛刻买断/红队党** | Newzoo Bargain + 红队 | 乱点/失焦/切屏/试边界，按商业买断标准严查内容量与稳定性 | `.14/.16/.14/.10/.06/.14/.06/.20` | 货不对板、内容单薄配不上定价、交互软锁、存档/缩放崩溃 |

> **可选联机扩展池**（仅在多人合作/对抗项目启用，默认不混入单机池）：
> - `gladiator-competitive` **竞技角斗士**（重平衡公平、操作上限、匹配/防作弊与反制深度）
> - `bard-coop-social` **合作社交玩家**（重队友协作分工、非言语沟通线索、互坑喜剧与防一人包办）

---

## 四、15 大品类与渠道期望分布矩阵（Genre Audience Mix）

每类游戏按 **核心受众（55–65%）+ 破圈/生态受众（20–30%）+ 底线对照组（15%）** 动态组团。单次标准评测抽样 **6 名高权重角色**（覆盖 3–4 核心 + 1 破圈 + 1–2 底线），大版本全量体检可跑 **8–10 名**。

| # | 品类 / 渠道 ID | 核心受众（高权） | 破圈与生态受众（中权） | 底线对照组 | 默认不适用/降权域 |
| --- | --- | --- | --- | --- | --- |
| 1 | `roguelike-deckbuilder` 肉鸽构筑/卡牌 | `roguelike-synergy-hunter` (28%), `architect-optimizer` (22%), `sandbox-tinkerer` (10%) | `streamer-chaos-creator` (12%), `aesthetic-collector` (8%), `storyteller-immersionist` (5%) | `first-time-novice` (5%), `lazy-efficiency-seeker` (5%), `bargain-critic-redteam` (5%) | 无 |
| 2 | `auto-battler-tactics` 自走棋/战棋 | `architect-optimizer` (25%), `roguelike-synergy-hunter` (22%), `strategist-low-apm` (13%) | `streamer-chaos-creator` (12%), `aesthetic-collector` (8%), `sandbox-tinkerer` (5%) | `first-time-novice` (5%), `lazy-efficiency-seeker` (5%), `bargain-critic-redteam` (5%) | 无 |
| 3 | `tower-defense-strategy` 塔防/策略 | `architect-optimizer` (28%), `sandbox-tinkerer` (17%), `strategist-low-apm` (15%) | `roguelike-synergy-hunter` (12%), `streamer-chaos-creator` (8%), `aesthetic-collector` (5%) | `lazy-efficiency-seeker` (7%), `first-time-novice` (4%), `bargain-critic-redteam` (4%) | 无 |
| 4 | `survivor-bullet-heaven` 幸存者/割草刷宝 | `roguelike-synergy-hunter` (26%), `time-filler-casual` (20%), `streamer-chaos-creator` (16%) | `acrobat-executionist` (10%), `aesthetic-collector` (8%), `architect-optimizer` (5%) | `lazy-efficiency-seeker` (6%), `first-time-novice` (5%), `bargain-critic-redteam` (4%) | `theme-narrative` 低权 |
| 5 | `action-metroidvania` 动作/平台/类银河城 | `acrobat-executionist` (32%), `storyteller-immersionist` (14%), `roguelike-synergy-hunter` (14%) | `streamer-chaos-creator` (12%), `aesthetic-collector` (8%), `gardener-cozy-wanderer` (5%) | `strategist-low-apm` (5%), `first-time-novice` (5%), `bargain-critic-redteam` (5%) | 无 |
| 6 | `rhythm-arcade` 音游/街机反应 | `acrobat-executionist` (35%), `time-filler-casual` (18%), `aesthetic-collector` (12%) | `streamer-chaos-creator` (12%), `gardener-cozy-wanderer` (8%) | `strategist-low-apm` (6%), `first-time-novice` (5%), `bargain-critic-redteam` (4%) | `theme-narrative` 可选 |
| 7 | `management-tycoon` 模拟经营/工坊 | `architect-optimizer` (26%), `gardener-cozy-wanderer` (20%), `sandbox-tinkerer` (16%) | `storyteller-immersionist` (10%), `aesthetic-collector` (8%), `streamer-chaos-creator` (5%) | `first-time-novice` (5%), `lazy-efficiency-seeker` (5%), `bargain-critic-redteam` (5%) | 无 |
| 8 | `automation-factory` 自动化/工厂基建 | `architect-optimizer` (34%), `sandbox-tinkerer` (26%), `puzzle-purist` (10%) | `gardener-cozy-wanderer` (8%), `streamer-chaos-creator` (7%) | `first-time-novice` (7%), `bargain-critic-redteam` (8%) | `theme-narrative` 低权 |
| 9 | `puzzle-deduction` 解谜/逻辑推理 | `puzzle-purist` (34%), `architect-optimizer` (18%), `storyteller-immersionist` (12%) | `sandbox-tinkerer` (10%), `gardener-cozy-wanderer` (8%), `streamer-chaos-creator` (5%) | `first-time-novice` (8%), `bargain-critic-redteam` (5%) | `balance-economy` 可选 |
| 10 | `narrative-rpg` 叙事冒险/剧情 RPG/视觉小说 | `storyteller-immersionist` (36%), `aesthetic-collector` (16%), `gardener-cozy-wanderer` (14%) | `puzzle-purist` (10%), `streamer-chaos-creator` (9%) | `time-filler-casual` (7%), `bargain-critic-redteam` (8%) | 纯视觉小说 `balance-economy` 为 `N/A` |
| 11 | `cozy-companion` 治愈慢生活/桌面陪伴 | `gardener-cozy-wanderer` (32%), `aesthetic-collector` (22%), `sandbox-tinkerer` (14%) | `storyteller-immersionist` (10%), `time-filler-casual` (10%) | `first-time-novice` (6%), `bargain-critic-redteam` (6%) | `balance-economy` 难度为 `N/A` |
| 12 | `incremental-idle` 增量/放置挂机 | `architect-optimizer` (26%), `time-filler-casual` (24%), `roguelike-synergy-hunter` (15%) | `gardener-cozy-wanderer` (10%), `aesthetic-collector` (10%) | `lazy-efficiency-seeker` (7%), `bargain-critic-redteam` (8%) | `theme-narrative` 低权 |
| 13 | `anime-collector-rpg` 二次元角色养成/收集 | `aesthetic-collector` (34%), `storyteller-immersionist` (20%), `roguelike-synergy-hunter` (14%) | `architect-optimizer` (10%), `streamer-chaos-creator` (7%) | `first-time-novice` (5%), `lazy-efficiency-seeker` (5%), `bargain-critic-redteam` (5%) | 无 |
| 14 | `horror-survival` 恐怖/生存悬疑 | `storyteller-immersionist` (26%), `streamer-chaos-creator` (24%), `acrobat-executionist` (15%) | `puzzle-purist` (12%), `sandbox-tinkerer` (8%) | `first-time-novice` (7%), `bargain-critic-redteam` (8%) | 无 |
| 15 | `douyin-minigame` 抖音小游戏/微信轻量端 | `time-filler-casual` (38%), `first-time-novice` (16%), `streamer-chaos-creator` (12%) | `roguelike-synergy-hunter` (10%), `aesthetic-collector` (10%), `acrobat-executionist` (6%) | `lazy-efficiency-seeker` (4%), `bargain-critic-redteam` (4%) | `theme-narrative` 低权 |

---

## 五、最优打分口径与防失真体系

### 5.1 双层评分口径（严谨底层 + 直观展示层）

为了兼顾**防 AI 虚高打分**与**制作者一眼定位短板**，采用双层结构：

1. **底层采集层：1–5 行为锚定档（BARS）+ 强制证据引用**
   - 严禁模型直接编造 0–100 百分制分数，每个适用域只允许给出 `1 | 2 | 3 | 4 | 5 | null(uncovered) | 'not-applicable'`：
     - **1（阻断崩坏）**：存在直接令该画像弃玩的严重故障（卡死、看不懂、无反馈、核心规则失效、外观严重货不对板）；
     - **2（明显不达标）**：能跑通但踩中该画像核心雷区，本画像倾向不推荐；
     - **3（合格平庸）**：功能齐备无大错，但缺少记忆点或差异化，玩完不想复玩；
     - **4（商业及格线）**：达到同品类成熟商业水准，该画像能明确说出亮点并愿意继续；
     - **5（口碑爆点）**：出现值得主动安利/切片传播的惊喜时刻（必须附具体惊艳帧或操作序列）。
   - **证据铁律**：每条非空评分必须附至少 1 条可回查引用（`frameId` / `timestampMs` / `stepIndex` / `replayPath` / `metricId`）；缺证据的评分由校验器自动降级为 `uncovered`。
2. **推荐与事实层（仿 Steam 评测结构）**
   - 每个角色强制输出：
     - `verdict`: `'recommended' | 'mixed' | 'not-recommended'`
     - `vetoTriggered`: 命中的一票否决条款列表（命中即自动阻止给 `recommended`）
     - `quitPoint`: 完整体验或弃玩时刻 + 触发原因
     - `facts`: ① 最爽/最想继续的一刻；② 最想快进或最困惑的一刻；③ 最省事打法/最不公平/最出戏瞬间。
3. **汇总展示层（给开发者的决策仪表盘）**
   - **8 域加权 10 分制参考读数**：由受众加权 BARS 均分严格按公式 `display10 = round((weightedBars - 1) * 2.5, 1)` 映射（`1→0.0`，`2→2.5`，`3→5.0`，`4→7.5`，`5→10.0`），直观区分“及格平庸(5.0)”与“商业及格(7.5)”——不让 AI 默认 3 分平庸作品看起来像“60–75 分还行”；
   - **「8 域 × 人群」热力图矩阵** + **人群分歧警报**（当同一域在两个画像间分差 ≥ 2 档时高亮，例如“构筑老饕 5 档 vs 纯新手 2 档”）；
   - **分层模拟推荐率**（核心受众推荐率 / 破圈受众推荐率 / 底线对照组通过率），**绝不压缩成单一总分**；
   - **永久来源与校准标识**：`evidenceSource: 'synthetic-persona'`、`calibrationStatus` 与 `coverageRatio`（已实测域 / 应测域）。

### 5.2 四道反失真护栏

1. **先玩后评 + 上下文硬隔离**：角色只在独立会话运行，不看源码、不看策划案、不知道刚修过什么；
2. **规则层行为真实差异化**：`behaviorMapper` 把不同角色映射为真实的 `createHumanizedPolicy` / `runOperationMargin` / `createLookaheadRedTeamPolicy` / `analyzeLazyWinProbe` 参数（延迟、误触、贪心/搜索深度、禁用项、冷门偏好）；
3. **实机层纯像素 + 音频包络工具面**：补齐 J3 的 `playtest` 命令，只给截图、连续动作条带（`blind-motion`）、20ms 音频包络和物理键鼠触控，不泄露规则 `state` 与 `actions`；
4. **锚点校准靶场（Anchor Calibration）**：把已知真人评价清晰的正例与负例样本跑同一套画像团，验证 **画像分歧有效（非坍缩）** 与 **坏样本稳定低分（非 80 分幻觉）**。

---

## 六、在 `game-kit` 中的工程落地架构

### 6.1 模块规划（遵守仓库架构不变量）

```text
packages/sim-tools/src/personas/        # 纯 TS，零 DOM / 零 Node I/O
  ├── types.ts                          # DomainId(8), PersonaProfile, GenreMix, BarsScore, PersonaReview, PanelReport
  ├── catalog.ts                        # 14 类标准单机角色 + 2 类联机扩展角色
  ├── genreMixes.ts                     # 15 大品类/渠道受众期望权重矩阵 + 6 人标准团 / 10 人全量团抽样器
  ├── behaviorMapper.ts                 # PersonaProfile -> HumanizedPolicy / OperationMargin / RedTeam 配置映射
  ├── rubricValidator.ts                # 8 域 BARS 校验、强制证据引用检查、一票否决一致性检查
  └── panelAggregator.ts                # 按品类权重输出 8 域×人群矩阵、10 分制参考读数、分歧检测与推荐分布

packages/game-cli/src/                  # Node 驱动与 CLI/MCP 接入
  └── playtestCommand.ts                # 只给像素截图 + 动作条带 + 音频包络 + 物理输入的隔离 playtest 工具面

scripts/play-evidence/                  # 复用现有录屏与盲视条带
  └── persona-panel.mjs                 # 生成隔离试玩任务包、校验回填评测、输出离线交互 HTML 诊断报告
```

### 6.2 双档运行模式（控制成本与耗时）

- **Fast Panel（日常迭代，1–2 分钟）**：规则层按角色行为参数批量跑 `sim-tools`；美术/音效/体验由 3–4 名隔离盲审画像基于最新实机录屏抽帧与 `blind-motion` 动作条带评分，快速出 8 域初筛热力图。
- **Full Panel（里程碑/交付前验收）**：按目标品类抽样 6–8 名独立浏览器代理，通过纯像素 `playtest` 驱动完整游玩，保留各自录屏与时间线，输出可一键跳转录屏对应秒数的离线 HTML 报告。

### 6.3 明确否决的做法

- 否决**单会话分饰多角**：上下文互相污染，导致画像坍缩与假共识；
- 否决**只读代码/策划案打分**：历史实证反复证明无法发现反馈缺失、遮挡与手感问题；
- 否决**合成单一“好玩总分”**：会掩盖核心粉与新手/外观党/主播之间的结构性冲突；
- 否决**用模拟打分取代真人终审**：多画像模拟负责把 90%+ 的缺陷、失衡、看不懂和货不对板清掉，最终乐趣与艺术取舍仍由少量真人拍板。

---

## 七、分阶段实施路线与下一步

1. **阶段 1（纯底座与数据契约，零侵入）**：在 `@game-kit/sim-tools` 落地 `personas/`（8 域定义、14+2 角色库、15 大品类矩阵、行为参数映射、BARS 证据校验、加权汇总器）与全量单元测试，并接入导出路径与回归验证。
2. **阶段 2（实机隔离驱动与离线 HTML 诊断页）**：落地纯像素隔离 `playtest` 命令（复用 `play-evidence` 录屏与音频包络）+ 多画像编排脚本 + 离线 HTML 热力图报告（每条评分可跳回对应录屏时间点）。
3. **阶段 3（锚点校准与实机试跑）**：用本仓既有校准正负样本验证画像区分度与反虚高能力，再选一款真实游戏切片完整跑通 6 人团评测。

**下一步**：请确认上述 **8 大评测域、14+2 角色库、15 大品类矩阵** 与 **阶段 1 → 2 → 3 实施顺序**；确认后即可直接开始阶段 1 编码与测试。
