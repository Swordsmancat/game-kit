# 经典游戏技术文章在 game-kit 里的增量价值

**四批已按用户确认实施，框架回归通过。** 范围为框架内的制作工具、公开能力、教学样例与设计判断。未修改在用游戏，未发布正式 SDK。下文保留选型依据和实施前的静态推演。文章提供思路，不移植原作代码或素材。

## 四批实施与验收

1. [双场景战斗](../../test-results/pixel-combat/index.html)按 Y 选同一组合法输入，按 T 轮换原锤 40/22、延收 41/22、迟落 41/23，Shift 加 Y 原速重放。动作总长、接触和取消末步分开定义，动画曲线的 55% 只指定接触姿态。按键轨迹按输入帧记，预输入按战斗步过期。对比稳击、暴露末步、同拍迎击、撤招和连按，复查[离线审片](../../test-results/pixel-combat/art/joins/index.html)与[负例](../../test-results/pixel-combat/art/negative/report.json)。
2. [《借一湾风》河图工坊](../../.agents/skills/game-design/examples/lantern-bend.html)展开「局部重抽 · 选第二批」。可固定实际底图，指定一石重抽、手选落点、只换景色或对照整图。按相同阵数重放所有已知解，查首处分歧、同路不同到岸顺序、是否另有解，保留失败和练习用途。选图后可试走或用单图链接重开无提示谜面。[操作说明](../DESIGN_WORKFLOW.md#只移一石挑出第二批河图)与[选关手册](../../.agents/skills/game-design/references/level-onboarding.md#只重抽一层选第二批关卡)。
3. [《反击之前》](../../test-results/balance-duel/index.html)用 `npm run balance:duel -- --verify` 重建。`@game-kit/sim-tools/pure` 增加 `analyzeDuel` 和 `sampleDuel`。用条件分布或带种子抽样比较逐击首杀、存活、打断和反击，保留超限、样本不足与截断。承接一次待发反击，规则方持有状态转移。示例按正式 PRD、保底、洗袋规则试同拍先后和连击取整。[数值骨架](../BALANCE_SKELETON_TEMPLATE.md#交锋反击前能不能击杀)与[随机决策手册](../../.agents/skills/game-design/references/numerical-design.md)。
4. [雪窑分层换色](../../test-results/art-layers/index.html)从原彩切换灰度、松烟青和晚霞紫，可逐层核对遮罩和导出。用[运动稳定性审片](../../test-results/art-stability/index.html)对比闪跳、平移后仍偏移、故意变化和未测区。[实际待机的脚部](../../test-results/art-stability-support/index.html)可看固定区。根目录运行 `npm run gk:art -- layers --example snow-kiln --out work/kiln` 或 `npm run gk:art -- stability --example snow-kiln --out work/kiln-motion`，使用新输出目录。换自己的输入及按配方重建见[工具说明](../../tools/asset-pipelines/README.md#灰度分层换色)。

[分段转场](../../packages/plugin-runtime/src/transitionClock.ts)在 `@game-kit/plugin-runtime/pure` 提供独立播放时钟。M 触发一次场景切换，旧场遮满后才装入目标，等待期间循环，准备好后揭开。主题、节奏曲线与装载由[样例](../../tools/asset-pipelines/pixel-combat/passage.mjs)负责。练习中保留输入位置，空格暂停，Esc 跳过，不把装载或结算挂到可重复的播放事件上。

### 已有证据与边界

- `npm run verify:pixel-combat` 通过临时仓外工程安装、构建、Edge 实机与离线入口。[双场报告](../../test-results/pixel-combat/verification.json)保留输入与特效位置。两场在第 45 输入帧起手，原锤、延收都在 66 裂甲，迟落在 67。暴露末步迟一拍会挥空，正撞第 164 步重砸时先受击，无法补结算。连按题的第 81 帧预输入能赶上原锤第 89 帧重新出手，延收和迟落都在第 90 帧过期。两场特效锚点各跟随本场武器端点，形体差异允许位置不同。
- [衔接审片](../../test-results/pixel-combat/art/joins/index.html)共 10 条路径、107 组，300 次握点至端点长度抽查最大误差 0.657 像素，216 次脚跟检查无位移。人工置入晚一拍的规则预期，报告量出实际标记早 1 步，并指出第 21 号采样的错握点和 3 像素滑脚。Edge 在两条 41 步换武路径分别显示接触 21、22，偏差均为零。原版 `tide-bell/build.mjs` 与 `verify.mjs` 的挑战、胜负、恢复和窄屏回放也通过。
- `tests/pixelCombatTiming.test.mjs` 和 `tests/runtimePlugin.test.ts` 共 24 项通过，覆盖时机前后各一步、冻结中覆盖、暴露关闭、空挥、错武器、提前就绪、等待循环和跳过。Edge 实走切场暂停、跳过与系统减动态，重放位置和结果一致。`node scripts/profile-pixel-combat.mjs` 两场暂停后各采 24 次回调，绘制和纹理上传均为零。

- `node tests/lanternBend.mjs` 在系统 Edge 走过四湾、原工坊、选图重入、异常链接与窄屏谜面。在未参与选例的 86、95、117 号图逐格比对 204 次移石，旧解照用 64、同解异果 18、部分重复 35、需要新解 47、超预算 19、不可达 21。三张底图各实走一条新解。47 号 A1 移至 A3，三阵时需要新解，四阵时七条旧解仍有一条通。六阵内能穷举，不用未查完冒充不可达。结论只适用于这组地图、规则和预算。
- `tests/duelOdds.test.ts` 的 14 项包括四种规则各 4,096 个种子的交叉验证。[Edge 的 11 组操作](../../test-results/balance-duel/verification.json)中，固定 10 对比等概率 5 或 15，敌人从 10 血变成 15 血，前者的抢先击杀率从 100% 变为 0%，后者均为 50%。同拍先后和未杀但打断可各自改变反击风险。精确枚举使用浮点概率，不估计随机字长量化误差。

- `python -m unittest art_layers_test art_stability_test` 在 `tools/asset-pipelines` 下通过 8 项。雪窑窑屋的 19,521 个保护像素、雪道、近栏和透明度不变。重建 17 张换色 PNG 逐字节一致。原彩仍是默认，没有增加实时滤镜或改写游戏资源。
- 在 16 帧雪窑试片有意放入两类故障。瓦脊闪跳定位在 4→5、5→6，远山漂移定位在 9→10、10→11，残余偏移分别为 −1、+1 像素。3 对有意添柴排除，15 对缺转镜投影列未测，68 对阈值内。重建诊断和 20 张 PNG 一致。真实 APNG 与待机图集的指定静止区域各 7 对在阈值内。漂移搜索范围 ±2 像素，依赖运动对应和区域划分。有效转镜投影有单测，未做实机转镜验收。

**框架回归。** `npm run typecheck` 通过 40 个项目。`npm test -- --maxWorkers=2` 通过 162 个文件的 1,227 项测试。`npm run build:starter` 和 `npm run build:starter:standalone` 均成功，`npm run test:e2e` 通过 3 项 Electron 与 Edge 检查。仅构建本地 SDK 候选。窄屏用桌面浏览器模拟，未做手机真机和真人试玩，也未量出生产工时节省。下文的已有能力与风险均按实施前状态描述。

## 这轮改变的优先级

按[首作需要](commercial-slice.md#首作优先级与专业制作)选已有场景能复现、第二次改稿会遇到、结果能改变取舍的问题。建议先试**改一招的时序**，接着试**只重抽关卡的一层**与**计算反击前击杀的概率**。美术量产的下一项候选是**分层换色**。这些建议可以独立取舍。

上一版把平台物理、视野、泛光和通用对照页都放在前排。现在把前三项交给有对应需求的游戏，把对照操作放回现有样例。理由有二。其一，晴坡、晴汀、水磨坊和双场景战斗都已经能在同一时刻切换画法。其二，在主线已有的战斗里，只改一招的时长就可能让出招判定、动作和审片依据分离。解决这件事能同时检验规则、动作和工具的配合。

## 第一项建议　把重锤改慢一拍

[Thomas Vasseur 的动画复盘](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)把快速返修列为最大收益。先用少量关键姿势定节奏，再随玩法反复挪关键帧。低分辨率无抗锯齿烘焙、同步法线是当时的制作手段，作者也报告过像素闪烁和细节损失。

**已经有的部分。** [`pose`、`turn`](../../tools/asset-pipelines/README.md#从关键姿态起稿)能分别处理关键姿势和多角度分件、支点、动作与法线。[动作衔接检查](../../tools/asset-pipelines/README.md#换武器和重甲交手)能比对事件步、脚跟和武器长度。[双场景战斗](agent-sprite-forge.md#框架升级)用同一规则回放《潮钟断甲》和《雪窑裂瓷》，有破甲、空刺、中断与关表现的对照。这里有不同制作路径，不能据此宣称已支持任意骨骼模型批量烘焙。

**[INFERENCE] 具体风险。** [战斗规则](../../tools/asset-pipelines/tide-bell/src/core/battle.ts)里锤击时长是 40 步，接触用整数 `age` 严格等于 `heroDuration(s) * .55` 判断。[离线采样](../../tools/asset-pipelines/tide-bell/poses.mjs)用 `t === .55` 标接触，审片预期另写锤 21、剑 10。原锤规则第 22 步与从零计的第 21 号采样吻合。假设只把总长改为 41 步，目标落在 22.55，整数步永远碰不到，资格满足也不会进入挥击结算。此为静态推演，当前 40 步样例没有据此判为故障。

**建议的交互练习。** 复用双场景入口，同一初态和输入切三档。原招、只延长收势、接触推迟一拍。后两档可同为 41 步，前者保留原接触步，后者明确把接触移至第 23 步。把首次看见起手、按键到达、命令受理或过期、规则生效、画面接触和特效位置排在同一条回放上。按模拟步回看边界，再以原速观察。顿帧期间另记输入顺序，不能只靠不前进的战斗时钟区分输入。

- **规则归游戏。** 项目明确离散的出招、允许取消、接触和收势时刻，以及同拍谁先结算。动画按这些时刻分段取姿态，法线与色帧用同一索引。命中、格挡和空挥分别听规则结果，[特效取当步锚点](../../tools/asset-pipelines/pixel-combat/contacts.mjs)。保留独立的改稿目标，避免从导出结果反填预期。不能靠统一四舍五入决定设计师想移动哪一拍。
- **验收。** 选一条有余量的命中和一条恰逢反击的输入，前后各挪一步。看只延收势是否保住首次接触、晚接触能否按约定被打断、下一次输入是否仍有机会。再试空挥、错武器、提前取消、受击、顿帧中连按。接触最多结算一次，被打断后不补伤害。两场、开关特效和换光照的规则结果应一致，画面另查是否真的显示了接触。植入一个错位标记，确认能追到第一处偏差。
- **复用范围。** 先把演练留在样例，借[现有逐帧投影](../PLAY_EVIDENCE.md#目标事件与逐帧几何)与[操作余量](../../packages/sim-tools/src/balance/operationMargin.ts)。只有不同动作都要手工重排或比对时，再提取时间采样和差异定位。不开通用时间轴编辑器，不把出招规则放进 Pixel Stage 或 `plugin-feel`。是否更好操作仍需目标玩家体验。

## 渲染与美术制作

### 分层换色值得试在第二个场景

[Gwenaël Massé 的背景复盘](https://www.gamedeveloper.com/production/art-design-deep-dive-giving-back-colors-to-cryptic-worlds-in-i-dead-cells-i-)有两个可拆开的想法。灰度视差层让换关顺序后能快速拉开相邻区域的配色。可通行边界、交互物和威胁则在不同场景里维持辨识。文章没有要求每帧用 GPU 插值。

| 已有做法 | 它解答的问题 |
| --- | --- |
| [Pixel B 分区色阶](../../tools/asset-pipelines/README.md#原色板内的分区色阶映射)、[精灵图集换色](../../packages/plugin-pixel-stage/src/spriteAtlas.ts) | 已知部位或源色号要换成哪一格 |
| [Pixel Stage 色阶与 LUT](../../packages/plugin-pixel-stage/src/paletteLut.ts) | 怎样生成色阶、把输入颜色吸附到目标色板及做有序切换 |
| 建议补试的灰度映射 | 同一张远景或中景的明度结构，能否用该层自己的深、中、浅色重新着色，同时保持演员与危险信号独立 |

先选一张确实可按明度重着色的背景，保留原彩稿，用现有色阶离线出两套候选。用同一站位、视差、攻击和光照检查亮处、暗处和忙场。比较重绘量、返修耗时、产物体积和保护层是否被误改。若两种同亮度材质需要异色，应分遮罩或沿用原图。若静态配方足够就停止。只有连续天气过渡或大量常驻变体带来可测成本时，才对照加载时换色与可选的一维查表滤镜，另测显存、帧耗和色带。半透明边缘与 HUD 需单独检查。

### 已有对照还能教会制作者什么

[Holland 的草与水](https://www.davidhol.land/articles/3d-pixel-art-rendering/)给出的关键线索是光照到底取自哪里，折射到底读到了哪一层。已有[晴坡、晴汀](../../packages/plugin-pixel-world/README.md#晴坡同景对照)能关根部受光、镜像、折射、横波和细边。[磨坊选稿](pixel-world-trees.md#水磨坊建筑与水轮精修)保留旧建筑和木轮，采用沿轮板接触线移动的白沫。工作区[包入口](../../packages/plugin-pixel-world/src/index.ts)已有轮板水花导出。认可、包导出和仓外实际使用是三件事，后者沿用[原接入计划](pixel-world-trees.md#水磨坊画法接入框架)的验收状态。

建议沿用现有页面，先展示正常速度下的完整动作，再从同一拍撤掉一个有争议的条件。比如，保持水轮转速与粒子形状，只把白沫起点从[轮板与水面的交线](../../packages/plugin-pixel-world/src/painted/splash.ts)换回固定点，检验水流是否还像被轮板推开。保留屋顶、木梁和轮子上半部作保护区域。需要归因时才看实际采样点、反射来源或动作锚点。性能在单画面另测，分屏开销不能算进候选。若答案已经能从现有操作得到，不加统一报告模板。遇到船桨、涉水或拖痕时，先区分持续接触和一次碰撞，再决定是否值得共用轨迹计算。

| 来源 | 何时值得深入 |
| --- | --- |
| [Lucas Pope 的开发日志](https://dukope.com/devlogs/obra-dinn/tig-32)和[全屏复盘](https://blog.playstation.com/archive/2019/10/17/lucas-pope-on-return-of-the-obra-dinns-art-style) | 高对比纹理在全屏运动中闪烁时，分看静止、平移、转镜和物体自运动。[相机对格和偏移](../../packages/plugin-pixel-world/src/camera.ts)处理平移。Pope 的球面映射针对转镜，忽略场景深度，平移仍可能滑动。两者不能互证。保留[停止整景修线的决定](retro-diffusion-workflow-integration.md#第二十三批跨帧轮廓与明暗形状) |
| [FrostKiwi 的模糊比较](https://blog.frost.kiwi/dual-kawase/) | 大半径柔光或模糊已有成本问题时，在相近视觉半径下对照现状、降采样与 Dual Kawase。单测移动亮点、边界漏色、显存、来回读写和目标机 GPU 耗时。采样次数无法替代实测，不默认模糊角色和 UI |
| [Heckel 的半调](https://blog.maximeheckel.com/posts/shades-of-halftone/)与[图案后处理](https://blog.maximeheckel.com/posts/post-processing-as-a-creative-medium/) | 明确选了印刷风、材质遮罩或特殊转场，再局部试半调、分色、二维距离场。检查缩放和移动中的摩尔纹。独立于像素主线 |

## 第二项建议　只重抽关卡的一层，再走老路

[Kazemi 第一期](https://tinysubversions.com/spelunkyGen/)讲出口骨架，[第二期](https://tinysubversions.com/spelunkyGen2/)能锁住房型换模板、锁住模板换障碍，最后只换概率格。对本仓最有用的是能控制这次到底改了什么。具体房间尺寸与砖块概率留在原作。

**现状。** [生成手册](../../.agents/skills/game-design/references/level-onboarding.md#程序生成先保能玩再看有效变化)已有先保通路、填完再验、保留失败分母与多解。[河图工坊原记录](game-craft-distillation.md#第三批交付与验证边界)中，72 张入选图里有 34 张与别图共用最短风路。47 和 48 都能走「左上右」，先到岸的灯却相反。手工题「移石」把一块石头挪开，旧解第二阵就走偏。[现有批量制作提案](framework-distillation.md#制作优先检验第二批是否值得做)已经提出旧解选关。这里补的是**在生成时隔离变化来源**。

**建议试法。** 在[借一湾风](../../.agents/skills/game-design/examples/lantern-bend.html)选定两灯和码头，保留一份实际布局。手动指定可变石位，只重抽其中一处。再以相同方法试只换景色。记录锁定项、变化项与失败原因。已有[随机机会对照](../../packages/sim-tools/src/randomOpportunities.ts)能识别抽取错位和换池，不能替生成器锁定其他层。改抽取顺序时直接用保留的布局核对。

1. 用原图所有预算内已知解重放，定位第一阵分歧，记录新图能否在既定预算通关。分开旧解照用、同解异果、部分旧解失效、全部旧解失效但有新解、超预算、不可达和未查完。
2. 新解还可能沿用同一个诀窍。若目标是学会借灯挡路，就另试拿走这一作用，看是否存在绕行。保留练熟用的重复关，不以图数、风路数或解的差异自动删关。
3. 先让制作者据此选出第二批内容，再换未参与挑选的地图复验。已有[逐关重放](../../packages/sim-tools/src/playable.ts)能验给定输入，找替代路线仍按[项目规则做有界搜索](commercial-slice.md#可选的算法试点用正式规则找能改变决定的反例)。有多个项目反复需要时，才共享锁定项、首处分歧和合法解的记录方式。

## 第三项建议　同样的平均伤害，能否抢在反击前

[Red Blob 的伤害分布](https://www.redblobgames.com/articles/probability/damage-rolls.html)演示如何分开平均值、离散程度与暴击长尾。把分布接到[现有交锋题](../../tests/numericalDesign.test.ts)，可以直接回答哪件武器适合眼前这一刀。

**纸面例题，非游戏实测。** 敌人反击前只来得及命中一次，恰好打空生命即阻止反击，无护甲与其他修正。甲固定 10 点，乙等概率 5 或 15 点，两者均值都是 10。换一次剩余生命，两者优劣就反转。

| 剩余生命 | 甲在反击前击杀 | 乙在反击前击杀 |
| --- | --- | --- |
| 10 | 100% | 50% |
| 15 | 0% | 50% |

**已有部分。** [Balance Lab](../../packages/sim-tools/src/index.ts)有配对实验、断点、连续落空和操作余量分析，[统计汇总](../../packages/sim-tools/src/balance/statistics.ts)有分位数和覆盖率。[公平性插件](../../packages/plugin-fairness/src/pure.ts)已有洗袋、PRD、软硬保底及致命保护，`rollPrd` 与 `rollWithPity` 返回本次 `effectiveChance`。[数值手册](../../.agents/skills/game-design/references/numerical-design.md)已要求分开截止击杀率与击杀局耗时。无需另建随机数系统。

**建议的增量。** 允许制作者固定出招顺序，移动反击时刻或敌人生命，比较每一击后首次击杀的概率、截止仍存活的比例、吃到反击的概率和对应输入。再把第二击移到与反击同一步，交换结算先后。用同一伤害分布检验单看面板和只统计成功局分别遗漏什么。敌人存活也可能被打断，不能把存活率直接当反击率。

- 小型离散例题按正式转移枚举，已击杀与未击杀概率总和为 1。独立且无需记忆时才合并独立分布。PRD、保底、无放回分别携带连续落空、计数或剩余池，检验触发后重置和保证前一抽。区分基础值、长期频率、当前状态下的概率与界面承诺，不能拿长期均值冒充本次机会。
- 分支过多时复用带种子的正式规则和既有统计，保留截断、失败和样本不足，标清估计范围。先用例题交叉校验，再决定是否值得给 `sim-tools` 补有限分布计算。游戏决定伤害顺序、显示方式和是否使用保底。工具不改概率，也不推断玩家的公平感。

## 适合放进设计手册的判断

优先给现有手册和练习补会让制作者改判的反例。不为每篇文章创建一份技能或强制评分。现有手册已补[钩舌得到后是否有机会使用](../../.agents/skills/game-design/references/systems-mechanics.md#学习精通与体验节奏)、[暴露打法后能否反制](../../.agents/skills/game-design/references/narrative-multiplayer.md#多人互动合作与竞技)、[改慢哪一段](../../.agents/skills/game-design/references/combat-feel.md#按了没反应还是替我做主了)和[转场等待](../../.agents/skills/game-design/references/art-motion-audio.md#转场能等也能跳过)。

| 来源 | 可以直接拿来问的问题 | 在本仓怎么用 |
| --- | --- | --- |
| [Cook 的 Loops and Arcs](https://lostgarden.com/2012/04/30/loops-and-arcs/) | 拿掉第一次揭晓，下一次还有什么值得判断？一次性的发现也可以是完整收尾 | [技能原子及局限](../../.agents/skills/game-design/library/principles/mastery-learning.md)已经收录。用[《逆猎》选牌记录](riverbend-framework-review.md#正常游玩与选牌演示)区分看到钩舌演示、选完还有活着的争食对手、下一处愿意主动夺食。原记录只支持特定路线。若机会在选牌前已消失，先查时序与遭遇 |
| [Rosewater 谈借用已有知识](https://magic.wizards.com/en/news/making-magic/piggybacking-2012-08-20)和[二十课](https://magic.wizards.com/en/news/making-magic/twenty-years-twenty-lessons-part-1-2016-05-30) | 熟悉的题材让玩家猜对了什么，又让他合理地猜错了什么？ | 河灯靠岸是系住还是立刻收走？先看绳结和下一阵阻挡能否说明例外，再换一湾看能否迁移。只凭设计者觉得自然，不能当作玩家学会 |
| [Rosewater 谈随机](https://magic.wizards.com/en/news/making-magic/kind-acts-randomness-2009-05-04)与[Johnson 谈概率](https://www.designer-notes.com/game-developer-column-9-playing-the-odds-3/) | 随机是在承诺行动之前给出新题，还是之后要求承担风险？结果出现后还有补救机会吗？ | 同一批局面只改揭示时刻，用[固定、按可见线索、全知三种打法](../PLAY_EVIDENCE.md#固定打法与看局面换手)比较。如果只有全知策略受益，先查信息何时可见。需要悬念的设计另查玩家是否知道风险、能否控制损失。无需假设所有玩家怎样理解某个命中率 |
| [Sirlin 的竞技视角](https://www.sirlin.net/articles/playing-to-win)与[可行的反制](https://www.sirlin.net/articles/balancing-multiplayer-games-part-2-viable-options) | 对手预先知道这一招，有没有负担得起、用得出来的反制？再遇到反制，原打法能否调整？ | [低投入打法分析](../../packages/sim-tools/src/experience/lazyWinProbe.ts)处理提供的样本。把能赢、在样本中占优、对手适应后仍压倒其他选择分开。高使用率和一次通关均不足以判定应削弱。单人休息段也可允许省力获胜 |
| [Thorson 的操作宽容](https://www.maddymakesgames.com/articles/celeste_and_forgiveness/) | 哪一次差一点的正确输入被救回，哪一次明确错误仍应失败？ | [战斗手册](../../.agents/skills/game-design/references/combat-feel.md#按了没反应还是替我做主了)和[双炉夜班](../../.agents/skills/game-design/examples/twin-foundry.html)已有预输入和反例。直接把早一拍、晚一拍、错向、取消和过期用于重锤练习，保留项目自己的输入语义 |

如果补手册，用同一问题和反转前提各试一次，再拿一题未写进手册的题目，看先改哪一处、保住了什么、有没有误改。只多背出一个概念时，沿用原文即可。

## 等项目提出需求再提取的能力

| 触发条件 | 吸收方法与边界 |
| --- | --- |
| 真的有像素平台跳跃和运动平台 | [Celeste and TowerFall Physics](https://maddymakesgames.com/articles/celeste_and_towerfall_physics/index.html)采用整数 AABB、亚像素余量、角色分轴逐像素检查。**平台移动前记录乘客，移动后每轴先看重叠，需推挤就推挤，否则才携带原乘客。** 推挤受阻才走 `Squish`，承载撞墙不自动挤死。试上行顶棚、横移靠墙、同时搭乘和重叠、反向余量与高速跨薄体。先在项目纯规则里定速度、舍入和边界，不要求所有动作游戏共享控制器 |
| 潜行、塔防或战棋需要空间规则 | [二维视野](https://www.redblobgames.com/articles/visibility/)的扫角适合线段遮挡，作者也提醒实现有数值稳健性问题。格子游戏先定墙角和穿缝规则。分开角色能否发现、可否射击和灯光遮挡。少量起终点试 A*，大量单位共用目的地试[反向距离场](https://www.redblobgames.com/pathfinding/tower-defense/)，单向边反向遍历，有非负差异代价时用 Dijkstra。六边形、地形或多边形地图按项目坐标选择。[已有街区和房间检查](../../tools/asset-pipelines/README.md#跨房间通行)能分别查门连接与脚印通行，不能代替战斗和任务规则 |
| 长队列逐项更新已是性能瓶颈 | [FFF 176](https://www.factorio.com/blog/post/fff-176)用间距表示相对位置稳定的长段，畅通时只动首尾，拥堵时维护可压缩间隙。中途取放、拆并和随机查绝对位置会改写成本。与朴素实现按相同输入逐步比顺序、数量、位置与恢复，再量目标负载，不承诺任意队列常数耗时 |
| 多场景共用出发、等待、抵达动画 | [FFF 437](https://www.factorio.com/blog/post/fff-437)用分段演出、可循环等待、曲线和按对象提供的资源目录复用时序。能先用于换载具和目的地的转场。已有[固定步、播放队列与资源作用域](../../packages/plugin-runtime/src/pure.ts)，跳过动画、中断恢复或缺装饰不能重复结算。只有确实复用才抽取曲线或资源绑定 |
| 项目进入复杂材质、模型或状态管理 | [PBR](https://imadr.me/pbr/)、[光影](https://ciechanow.ski/lights-and-shadows/)和[曲面](https://ciechanow.ski/curves-and-surfaces/)用于解释和校准。[SDF](https://iquilezles.org/articles/distfunctions/)与[程序网格](https://catlikecoding.com/unity/tutorials/procedural-meshes/)按形状、法线和网格更新需要选用，Unity 的 Jobs API 不迁移。[状态模式](https://gameprogrammingpatterns.com/state.html)用于排查不合法的动作组合，简单互斥状态先用项目已有的显式状态和转换 |

## 持续查资料与下一步

[Game Dev Library](https://game-dev-library.vercel.app/?topic=rendering)按问题找文章，[图形与游戏博客目录](https://www.maximem.ai/engineering-blogs/graphics-and-games)按作者继续追。[Graphics Studies](https://www.adriancourreges.com/blog/2020/12/29/graphics-studies-compilation/)能提供帧拆解线索，作者的观察与引擎团队公开说明分列。[Advances in Real-Time Rendering](https://advances.realtimerendering.com/)适合查同类负载的技术演讲。沿用[参考选型](../../.agents/skills/game-design/references/art-tech-review.md#从参考选改法)，当下一次资料会改变试法时，记下原文、成立条件、一次对照和推翻条件。目录不整库导入，不据篇名承诺性能。

**下一步取证。** 在实际第二批制作中记录返修前后的工时、失败稿和最终采用理由。用未参与挑选的新关、新遭遇和新主题确认做法能否迁移。正式 SDK 发布与业务游戏接入仍各自决策。

沿用[框架边界](../FRAMEWORK.md#框架与游戏各自负责什么)。项目持有规则和风格，工具消费版本、合法输入、配置与事件。跨项目出现同一需求后才提取稳定的可选能力。`@game-kit/core` 和 `./pure` 不引入渲染或宿主运行时。尚待实证的是返修能否更快、第二批内容是否真改变选择，以及正常尺寸和目标设备下能否辨认变化。
