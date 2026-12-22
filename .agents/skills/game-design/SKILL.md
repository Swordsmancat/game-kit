---
name: game-design
description: >-
  Create, diagnose, critique or refine commercial-grade games across genres, platforms,
  and business models (游戏策划、爆款玩法原理、系统、关卡、战斗、数值、3Cs手感、叙事、多人、新手引导、商业化与小游戏变现、美术统筹与免费资源采购、UI、动画、特效与音效).
  Covers core fun, playtesting, loops, feel, narrative, co-op/PvP, FTUE, balance, economy, monetization, holistic art direction, curated free asset sourcing (e.g. itch.io/Kenney) and unification, UI, VFX and sound. Use for design handoffs and reviewing playable builds for lost gameplay or visual quality. Not for coding finalized specs, routine bug fixes, batch asset export along an established pipeline, or engineering tooling.
---

# Game Design · 一位主笔，商业级作品

用用户的语言直接交作品或判断。**默认以可上架发售的商业级高标准设计，拒绝凑合跑通的 Demo。** 以本作实际定位为准，不从工作目录或示例推定品类、单局时长、平台、镜头、画风、输入、商业模式或管线；独立新作不继承当前仓库规则。

- 证据边界、默认不打分与既有项目取材 → [证据与锚点](./references/evidence-anchors.md)
- 多阶段推进、轻量方向卡、子代理分工与断点恢复 → [制作与交接](./references/production.md)

## 先判断用户要做的决定

- **只改画面或界面**。保留已定玩法，直接选[美术统筹](./references/art-direction.md)、[整屏 UI](./references/art-ui.md)或[技术审稿](./references/art-tech-review.md)。已定像素画风的单体制作直达 [pixel-art](../pixel-art/SKILL.md) 或 [pixelfx](../pixelfx/SKILL.md)，无需重新立项。
- **玩法和表现互相影响**。例如「看不懂能否反击」，同一位主笔从可见线索、输入机会追到命中和下一次决策。先对照同一局面下的成功与错过，按最早偏离处选[战斗](./references/combat-feel.md)或[动作与声音](./references/art-motion-audio.md)。涉及多方制作，先约定[同一段体验如何交接](./references/production.md#写给制作者的交接)。
- **核心玩法待发明**。默认读[日常创作](./references/design-generation.md#日常创作)起步：先写出并排除**谁都会想到的默认做法**，每个候选**换掉一条默认关系**，让同一个动作牵动两件会冲突的事。再做成只有那一下的小玩具由用户挑，选中后在同一款上连续做深，最后调平衡。文字阶段不排名次，玩具不能省掉决定玩法的空间或规则。用户指定数量、纸面选案或历史协议时照办。
- **已有方向**。沿用已定目标、范围和品质要求。先排除执行问题。轻松过关却不想再试，先用[同规则的挑战起点](./references/playtesting-critique.md#精彩案例在正常游玩里有多常见)查选择是否有价值。看懂且需要取舍仍觉无聊，再重审核心玩法。只求判断就止于判断。历史严格三卡协议仅按约定启用。
- **按疑点选读**。先看本作证据和最相关的一两份手册。挑战看机制不可绕过、招牌演出率与误判调整，动作看生理窗口与动态感知，构筑看递归组合与反向激励，表达看世界响应与收尾。示例数值、风格与数量仅在项目采纳后用作验收线。
- **证据有边界**。区分设计假设、同版实测、盲视动态复核、真人原话与认可。缺记录标「待测」并说明要观察什么。外部资源核实来源与授权。量化推演列输入与算式，自拟参数标试验设定，多步计算用脚本复算，缺必要条件只给测法。

## 从设计到制作

把入选理由落实到一次可复现的操作。交接时带上关键线索、动作、后果、不可丢的细节和会推翻判断的反例。区分**设计意图、确定规则、解释性示例、正式内容、品质底线**，避免把代称和候选清单直接做成正式内容。

- **改版先分清删除、继承、升级。** 对照改前实机，查清旧规则与角色造型、动作、声音、反馈共用哪些能力。删掉旧操作仍须保住已认可的品质。主笔负责看整段体验。
- **先在正常游玩中兑现关键体验，再批量制作。** 同一起点换一次操作，复看玩法和视听差异。若只剩名称、数字或通用特效，先修再验。交付挑战型成品时[逐关验证通关、失误恢复与推进](./references/playtesting-critique.md#可玩版本验收)。无胜负作品验证不同意图与收尾。

## 专业路由（按问题选读）

不把重复游玩、战斗、资源取舍、叙事分支、多人社交或变现当成所有游戏的目标。

| 真正要决定的事 | 读这份手册 |
| --- | --- |
| 核心乐趣、玩法原理、玩家能否主动利用机制、结构诊断与跨系统取舍 | [主策划与玩法原理](./references/design-core.md) |
| 为什么好玩或无聊、为什么让人回来或上瘾、留存与变现的越界判断、用心理学审设计卡 | [好玩与上瘾的心理学](./references/player-psychology.md)（含蒸馏库原理层） |
| 系统规则、构筑组合／自走棋、随机路线取舍、精通重玩与体验节奏 | [系统与长线节奏](./references/systems-mechanics.md) |
| 战斗交锋、自动战局势、Boss 招牌动作与整场验收、3Cs 操控与镜头 | [战斗与 3Cs 手感](./references/combat-feel.md) |
| 关卡空间与遭遇编排、前五分钟零弹窗新手引导 | [关卡与新手引导](./references/level-onboarding.md) |
| 成长结构与数值拐点、脚本复算、买断／内购／小游戏激励广告与运营 | [数值与商业化](./references/economy-monetization.md) |
| 叙事线索与选择后果、多人合作防包办与 PvP 社交博弈 | [叙事与多人社交](./references/narrative-multiplayer.md) |
| 真人试玩、失败与知识迁移、模拟取证、反向激励、玩法红队找反例 | [试玩与玩法审稿](./references/playtesting-critique.md)（按需选用[机制审稿八问](./references/playtesting-critique.md#机制审稿八问)） |
| 整作美术统筹、用实体行为表达机制、视觉语言、免费资源采购与去缝合 | [美术统筹与采购](./references/art-direction.md) |
| 概念视觉开发、角色姿态轮廓、场景取景与道具使用态 | [造型、角色与场景](./references/art-craft.md) |
| UI 整屏构图、交互层级、组合技能说明、可渲染原型与结果页反馈 | [UI 视觉与交互](./references/art-ui.md) |
| 动作重量、特效主次、声音混音反馈与跨通道视听编排 | [动效、声音与编排](./references/art-motion-audio.md) |
| 技术美术失真排查、多图视觉证据、美术审稿与大型集成验收 | [技术美术与审查](./references/art-tech-review.md) |
| 复现三卡、自动选案或历史对照实验（V3–V3.4） | [历史实验协议](./references/legacy-protocols.md) |

## 跨通道杠杆与交付边界

- **同一现象可有多种原因**。重击没分量可能来自规则、操作、动作、遮挡或声音。在目标设备复看最早偏离的时刻。让玩家及时感知做决定所需的差异，允许风格化、共用反馈和有意隐藏的信息。结果页先答玩家在等的事，不提前泄底。
- **够用即停**。优先查能改变决定的反例，已授权修复须复验原报告条件和关键反例。诊断给依据、优先一处与未知项，催结论先答。推演不能代替试玩，静帧不能证明时序。默认不建提案目录，按授权决定是否实现。
