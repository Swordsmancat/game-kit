---
name: game-design
description: >-
  Create, diagnose, critique or refine commercial-grade games across genres, platforms,
  and business models (游戏策划、爆款玩法原理、系统、关卡、战斗、数值、3Cs手感、叙事、多人、新手引导、商业化与小游戏变现、美术统筹与免费资源采购、UI、动画、特效与音效).
  Covers core fun, playtesting, loops, feel, narrative, co-op/PvP, FTUE, balance, economy,
  monetization, holistic art direction, curated free asset sourcing (e.g. itch.io/Kenney) and unification, UI, VFX and sound.
  Help discover preferences from vague feedback (不好看、不好玩、不够爽、太难、说不清), compare works and teach from choices.
  Use for design handoffs, reviewing playable builds, Steam positioning, trailers, demos and release readiness (商店定位、试玩版、游戏 QA、存档升级、本地化与正式包体验验收).
  Not for coding finalized specs, routine bug fixes, batch asset export along an established pipeline, publishing operations or engineering tooling.
---

# Game Design · 一位主笔，商业级作品

用用户的语言直接交作品或判断。**默认以可上架发售的商业级高标准设计，拒绝凑合跑通的 Demo。** 以本作实际定位为准，不从工作目录或示例推定品类、单局时长、平台、镜头、画风、输入、商业模式或管线；独立新作不继承当前仓库规则。

- 证据边界、默认不打分与既有项目取材 → [证据与锚点](./references/evidence-anchors.md)
- 多阶段推进、轻量方向卡、子代理分工与断点恢复 → [制作与交接](./references/production.md)

## 先判断用户要做的决定

- **用户说不清想要什么、只知道不喜欢或几版都没感觉。** 先用本作原件和已知取舍。能直接处理就做。缺本人判断才走[反馈与选稿](./references/design-feedback.md)，问一句答案会改变改法的问题，或直接交能比较的作品。答不出就换材料。相对偏爱、成品认可、授权改动分开。明确的局部修改不重开访谈。想学时等用户先选，再结合实例讲一个概念。

- **新作定画面，或整体美术升级**。先从[一段操作](./references/art-direction.md#用一段操作定画面)定目标，分清用户锁定的风格、镜头和技术。已定像素或 HD 像素时，批量出图前先[重选场景渲染方案](../pixel-art/references/pixel-world.md#何时重选)。保留原镜头也要考虑 Pixel World 的地形、遮挡和跨物体投影。旧实现作基准，交付要指出正常入口实际画了什么。局部修图、单件导出、单独升级 SDK 或已锁定的实现直接按原任务做。

- **本地生图或优化既有素材**。准备批量重绘时，不等用户点名工具：在真实画面中先排除缩放、采样和遮挡，再查现有导出与[本地制作入口](../local-art/SKILL.md)。已定像素 PNG 可用 `npm run gk:art -- plan <目录>` 只读挑一件代表作，核对轮廓、支点与连续动作后再扩量。已有工艺能解决就沿用；非像素不套网格，实际使用本机模型先读 `local-art`。

- **只改画面或界面**。保留已定玩法，直接选[美术统筹](./references/art-direction.md)、[整屏 UI](./references/art-ui.md)或[技术审稿](./references/art-tech-review.md)。已定像素画风的单体制作直达 [pixel-art](../pixel-art/SKILL.md) 或 [pixelfx](../pixelfx/SKILL.md)，无需重新立项。
- **「画面差点意思」「继续优化」「下一批」**。即使点名着色器，先按目标分流。追求观感，先[从参考选改法](./references/art-tech-review.md#从参考选改法)，没有给图也主动找可比作品。已经试过仍差别很小，先[判断是否继续](./references/art-tech-review.md#什么时候换方向)。已认可的局部返修只动指定差距。纯提速、确定故障和已定实现沿用原验收目标。
- **横版像素游戏整套美术**。先定镜头、玩法脚线、人物尺寸与场景第一焦点，再走[新作同屏制作](../pixel-art/SKILL.md#新作同屏制作)。同一母稿贯穿静姿、待机与出招。评图先看正常尺寸下能否读出角色、路和交互目标，再看放大细节。
  需要连续动作时，按[三套同屏参考与实机复验](../pixel-art/SKILL.md#三套同屏参考与实机复验)交接。先说明玩家何时能看出弱点、何时可行动、打空和被打断各留下什么。选定的战斗规则由项目持有，换场景时先用相同输入检查结果。
- **玩法和表现互相影响**。例如「看不懂能否反击」，同一位主笔从可见线索、输入机会追到命中和下一次决策。先对照同一局面下的成功与错过，按最早偏离处选[战斗](./references/combat-feel.md)或[动作与声音](./references/art-motion-audio.md)。涉及多方制作，先约定[同一段体验如何交接](./references/production.md#写给制作者的交接)。
- **给了成熟玩法、竞品数据或数值表，希望吸收和改造**。先按[从参考系统做出本作](./references/design-core.md#从参考系统做出本作)找玩家反复做的决定。保住用户指定的关系，推演删改会影响哪次取舍，再设计本作的解法。只借画风、只求分析或规格已定时按原任务处理。
- **核心玩法待发明**。默认读[日常创作](./references/design-generation.md#日常创作)起步。先排除常见做法，换掉一条默认关系，再做成能让用户判断的最短连续片段。选中后在同一款上连续做深。文字阶段不排名次。用户指定数量、纸面选案或历史协议时照办。
- **首版做到哪里**。手感可只做一次接触。成败取决于成长、构筑、资源或时间时，立刻把[第一套数值和世界变化](./references/numerical-design.md#首版就算到下一次机会)放在一起推演。先做出一次有代价的选择及收益能派上用场的后续局面，再扩内容。自由组合先[用旧组件推导新用途](./references/systems-mechanics.md#构筑卡牌与自走棋)。混合玩法可拆开试手感，整局判断要保留积累过程。最终调平衡仍放后期。
- **已有方向，想改善某一段**。沿用已定目标、范围和品质要求，先排除执行问题。听到「一直按攻击」「升级没感觉」，从[玩家原话找改法](./references/playtesting-critique.md#机制放在一起以后)，查已有规则是否互相抵消。轻松过关用[同规则的挑战起点](./references/playtesting-critique.md#精彩案例在正常游玩里有多常见)查选择的价值。输后不愿再来，查[下次何时能改刚才那一步](./references/playtesting-critique.md#再练刚才那一步)。看懂且需要取舍仍觉无聊，再重审核心玩法。只求判断就止于判断。历史严格三卡协议仅按约定启用。
- **整作无趣、成长失去变化、要不要换模式**。走[整局研究与反证](./references/playtesting-critique.md#整局研究与反证)，先定决策、用户保留项和能导向不同改法的解释。分开看正常开局、特设极端局和绕行打法。沿着一段连续经历记录玩家当时能知道什么、想做什么、实际做了什么、结果怎样以及下一次还能做什么。只问一招或一次换序，沿用局部对照。用已有资料即可回答时不要扩大采集。未经授权不改游戏、不录玩家。
- **按疑点选读**。先看本作证据和最相关的一两份手册。挑战看机制不可绕过、招牌演出率与误判调整，动作看生理窗口与动态感知，构筑看递归组合、旧物件在新构筑后的价值变化与反向激励，表达看世界响应与收尾。示例数值、风格与数量仅在项目采纳后用作验收线。
- **证据有边界**。区分设计假设、同版实测、盲视动态复核、真人原话与认可。额外区分玩家在决定前可见的信息和制作者在结算后知道的信息，不能用后者替玩家解释前者。缺记录标「待测」并说明要观察什么。外部资源核实来源与授权。量化推演列输入与算式，自拟参数标试验设定，多步计算用脚本复算，缺必要条件只给测法。模拟能证明规则关系，不能单独证明玩家喜欢。

## 从设计到制作

**有争议的取舍先看作品。** 先查[同项目正反例与误判](./references/evidence-anchors.md#既有项目取材与隔离)。判断是否真的有两种值得比较的做法、有没有选错、合入实机后是否丢了入选理由。只处理最早出现的问题。玩法看[同处投入的两种后果](./references/design-generation.md#比较一个已有方向里的两种做法)，美术看[同屏选稿与还原](./references/art-tech-review.md#同屏选稿与还原)。局部返修和已定规格无需重开立项。

把入选理由落实到一段可复现的经历。交接时带上关键线索、动作、后果、不可丢的细节和会推翻判断的反例。若这段只能证明追逐成立，不能把成长与构筑也算作已验。区分**设计意图、确定规则、解释性示例、正式内容、品质底线**，避免把代称和候选清单直接做成正式内容。

- **改版先分清删除、继承、升级。** 对照改前实机，查清旧规则与角色造型、动作、声音、反馈共用哪些能力。删掉旧操作仍须保住已认可的品质。主笔负责看整段体验。
- **玩法转实机前必过 UI 与画面门禁。** 写任何 HUD、按钮、面板或 `style.css` 前，先读[整屏 UI](./references/art-ui.md)与[美术统筹](./references/art-direction.md)。分别确认玩法空间、镜头投影、画面媒介与 UI 工艺；不从插件、画布或品类猜画风。仅已定像素层用 [pixel-art](../pixel-art/SKILL.md) 与 [pixelfx](../pixelfx/SKILL.md)。不交付网页后台占位皮肤。
- **设计与美术一起验证**。选中操作后，用[两种局面](./references/level-onboarding.md#从一处选择做出第二种局面)检验玩家为何换手；在目标镜头看决定前线索与决定后变化。场景有纵深但点错对象，查[镜头与选取](./references/combat-feel.md#镜头与选取)；经营里同一升级总是最优，查[产线瓶颈](./references/economy-monetization.md#用场景检验产线瓶颈)。
- **先在正常游玩中兑现关键体验，再批量制作。** 同一起点换一次操作，复看玩法和视听差异。若只剩名称、数字或通用特效，先修再验。交付挑战型成品时[逐关验证通关、失误恢复与推进](./references/playtesting-critique.md#可玩版本验收)。无胜负作品验证不同意图与收尾。

## 专业路由（按问题选读）

不把重复游玩、战斗、资源取舍、叙事分支、多人社交或变现当成所有游戏的目标。

| 真正要决定的事 | 读这份手册 |
| --- | --- |
| 立项与题材差异化、核心乐趣、结构诊断、设计减法与跨系统取舍 | [主策划与玩法原理](./references/design-core.md)；核心未定仍先按日常创作排除默认答案 |
| 为什么好玩或无聊、为什么让人回来或上瘾、留存与变现的越界判断、用心理学审设计卡 | [好玩与上瘾的心理学](./references/player-psychology.md)（含蒸馏库原理层） |
| 规则组合与涌现、构筑／自走棋、随机路线取舍、旧素材新用与长线节奏 | [系统与长线节奏](./references/systems-mechanics.md) |
| 战斗交锋、自动战局势、Boss 招牌动作、3Cs 操控、预输入与擦边容错 | [战斗与 3Cs 手感](./references/combat-feel.md) |
| 关卡与遭遇、无提示复用、非线性探索与知识进度、程序生成的关卡到底变了什么 | [关卡与新手引导](./references/level-onboarding.md) |
| 第一套参数、击杀与容错、同价换装、成长拐点、批量出表、概率保底、诊断与调参复验 | [数值设计](./references/numerical-design.md)：先定哪次选择应该改变，再反推区间，按条件比较同一个动作 |
| 桌面陪伴与中断恢复、自动化异常、资源与再投资、瓶颈和转生、买断／内购／小游戏激励广告与运营 | [资源经济与商业化](./references/economy-monetization.md)；放置先分清放心离开与被迫等候 |
| 叙事线索、动态事件与世界记忆、多人合作防包办与 PvP 社交博弈 | [叙事与多人社交](./references/narrative-multiplayer.md) |
| 真人试玩与非诱导提问、失败与知识迁移、模拟取证、反向激励、玩法红队找反例 | [试玩与玩法审稿](./references/playtesting-critique.md)（按需选用[机制审稿八问](./references/playtesting-critique.md#机制审稿八问)） |
| Steam 产品定位、商店素材、预告、试玩该截哪一段、承诺与实机不符 | [商店与试玩版](./references/store-demo.md)；产品定位不等于游戏内付费设计 |
| 自动化 QA 要试哪些操作组合、如何复现错账 | [组合操作与独立核账](./references/playtesting-critique.md#组合操作与独立核账)；已有复现只需修代码时不启用设计 |
| 旧档能否续玩、热机或长时退化是否影响玩法、正式包放行与回退判断 | [发行可靠性](./references/release-readiness.md)；验收不授权上传、发布或改写用户存档 |
| 整作美术统筹、实体行为与视觉语言、同屏辨识、换装、免费资源采购与去缝合 | [美术统筹与采购](./references/art-direction.md) |
| 概念视觉开发、角色姿态轮廓、场景取景与道具使用态 | [造型、角色与场景](./references/art-craft.md) |
| UI 整屏构图、交互层级、组合技能说明、可渲染原型与结果页反馈 | [UI 视觉与交互](./references/art-ui.md)；跨语言看[本地化与文化](./references/art-ui.md#多语言与跨文化适配)，跨屏与换手看[分辨率与输入](./references/art-ui.md#分辨率与输入设备兼容) |
| 动作重量、特效抢戏、同类声聚合、动态混音与静音时的关键线索 | [动效、声音与编排](./references/art-motion-audio.md) |
| 技术美术失真排查、批量换件与重导、视觉证据、美术审稿与集成验收 | [技术美术与审查](./references/art-tech-review.md) |
| 复现三卡、自动选案或历史对照实验（V3–V3.4） | [历史实验协议](./references/legacy-protocols.md) |

## 跨通道杠杆与交付边界

- **同一现象可有多种原因**。重击没分量可能来自规则、操作、动作、遮挡或声音。在目标设备复看最早偏离的时刻。让玩家及时感知做决定所需的差异，允许风格化、共用反馈和有意隐藏的信息。结果页先答玩家在等的事，不提前泄底。
- **够用即停**。优先查能改变决定的反例，已授权修复须复验原报告条件和关键反例。诊断给依据、优先一处与未知项，催结论先答。推演不能代替试玩，静帧不能证明时序。默认不建提案目录，按授权决定是否实现。
