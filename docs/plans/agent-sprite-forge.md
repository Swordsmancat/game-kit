# Agent Sprite Forge 对 game-kit 的增量价值

**状态**　用户已确认[两套组合](../../test-results/sprite-forge/selected-art/selected.zip)。风谷采用本仓角色和返修待机，萤岩采用本仓角色和原待机，两景均用 `gk:art` 从原画复现的 ASF 背景。第五轮两种画法停用。未替换游戏素材、修改游戏规则或对外发布。此前九批框架能力参考 [Agent Sprite Forge 1.1.3，提交 76e432e](https://github.com/0x0funky/agent-sprite-forge/tree/76e432ef1901038731ef4404508fe63ab9468342)，在 `gk:art` 独立实现，见[第六至九批交付结果](#第六至九批交付结果)。本轮新增的多数采样改编自 1.2.1，保留 MIT 许可。

## ASF 优点吸纳范围

以对照所用的 ASF 1.2.1 为限。用户确认了两套静景、角色与待机组合，对后续[《潮钟断甲》](#潮钟断甲)样片的整体反馈为“感觉可以”。制作成本和跨项目稳定性仍待评估。

| 范围 | 现有证据与缺口 |
| --- | --- |
| 获选背景与动作 | [两景复现](#第五轮结论与背景基准)逐像素一致。`majority` 是可选模式。人物保色、脚底固定、松件错相和负重处理已用于获选组合。未覆盖从文字起稿时构图和用色的稳定性。 |
| 已有同类工具 | 切帧、步态、接触时序、局部返修、多向分件、受损组合、地图接缝和遮挡均有单项样例。各自通过的条件见[前五批](#五批交付结果)与[后四批](#第六至九批交付结果)。 |
| 机修师读格 | 修复后原图和两倍图还原一致，品红残点清零。缺人工网格真值。 |
| 连续动作 | 参考[全身待机](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/generate2dsprite/references/living-idle.md)区分承重点和刚性零件。样片已覆盖换武器、破甲后重新支撑与反击，尚未覆盖厚甲转身。 |
| 有意保留差异 | 继续使用现有模型入口、PXL、Aseprite 和游戏运行时。上游服务路由、跨引擎导出、Blender 烘焙按项目需求另评估。 |

## 潮钟断甲

[直接挑战或看演示](../../test-results/sprite-forge/tide-bell/index.html) · [12.7 秒原速回放](../../test-results/sprite-forge/tide-bell/battle.png) · [动作衔接审片](../../test-results/sprite-forge/tide-bell/joins/index.html) · [离线包](../../test-results/sprite-forge/tide-bell/tide-bell.zip) · [源代码](../../tools/asset-pipelines/tide-bell/)

**用户反馈**　“感觉可以”。保留当前样片作为后续像素战斗的视觉参考。反馈针对整体观感，未单独评价破甲提示、反击辨识度或操作手感。

**交付与验收**　四项均已完成一次制作和定向验证。此次由本仓制作新题，未进行新一轮两仓独立盲测或真人试玩。

| 项目 | 成品与实测 |
| --- | --- |
| 复杂动作一致性 | 骑士共用头盔、关节和手绘装备。`transitions` 新增按动作、按帧指定的 `geometry` 检查。7 组图集共 218 帧，6 条路径 83 组切换，锤心与剑尖距握点 46、59 格，锚点取整后最大长度偏差 0.657 格，指定支撑脚偏差为零。两次出招接触时间与指定步一致。[报告](../../test-results/sprite-forge/tide-bell/joins/report.json)只查标注、几何和实色，不能自动辨认手指。 |
| 全身动画 | 钟兽以两脚为支撑，躯干转移重心，头颈、下颌、甲片和垂布错相。前甲分三块飞脱，露出炉心，另一侧鱼叉反击。单体 396 帧检查和 14 处衔接复核，拳与叉接触点分别为 `(298,271)`、`(244,254)`。本题一只重甲兽、一个朝向。 |
| 读格修复 | [机修师对照](../../test-results/sprite-forge/tide-bell/grid/compare.png) · [摘要与反例](../../test-results/sprite-forge/tide-bell/grid/evidence.json)。原稿及最近邻两倍稿均得到 128×126 母稿，RGBA 完全一致，纯品红残点由 39 降到 0。真两倍像素图保持精确还原。两张历史稿都标 `estimated`，缺少人工格线真值。主体含同色时用 `--keep-enclosed`。 |
| 战斗切片 | [合法输入与反例](../../test-results/sprite-forge/tide-bell/inputs.json) · [Edge 记录](../../test-results/sprite-forge/tide-bell/browser.json)。从相同初态由键盘无伤通关，持续前进会败，窄屏点按重开。规则侧另测挥空、错武器、取消、中断和漏闪一次后通关。桌面 1280×848、窄屏 375×680。人工手感与手机真机未测。 |

**特效和分层取舍**　复用本仓 `hit-spark`、`crit-hit` 和 `heavy-landing`，在规则事件处播放，色层和加法发光分开。破甲用金色碎屑，快剑用青色短闪，重拳落地有扬尘，鱼叉空刺不再错误扬尘。无人远景用 [GPT Image 2 原画和制作记录](../../test-results/sprite-forge/tide-bell/sources.json)，48 色多数采样，水面仅在指定带内运动。石桥、角色、前景链、灯池与炉心光独立绘制。两侧灯位人工标定，保留原稿天空色，未套全局模糊或自动识别灯源。F、G、H 依次切换特效、分层、光照。[同帧](../../test-results/sprite-forge/tide-bell/paused.png)对照[关特效](../../test-results/sprite-forge/tide-bell/without-fx.png)、[关分层](../../test-results/sprite-forge/tide-bell/without-depth.png)、[关光照](../../test-results/sprite-forge/tide-bell/without-lighting.png)，三项在游戏区域均有差异，恢复后像素相同。

**复验**　28 项 Python、6 项 CLI、纯规则 TypeScript 检查、三个 PixelFX 单件检查通过。Edge 验证入口及审片页，回放解码核对 254 个采样时刻，离线包 96 项回读通过。按[制作说明](../../tools/asset-pipelines/README.md#换武器和重甲交手)构建。重做动作报告时运行 `node tools/asset-pipelines/tide-bell/poses.mjs test-results/sprite-forge/tide-bell/poses`，将同目录 `moves.json` 和 `rules.json` 交给 `gk:art transitions` 输出至全新 `joins` 目录，再运行 `node tools/asset-pipelines/tide-bell/verify.mjs --frames`。后续复用时再检查不同体型和场景下的破甲与反击辨识度。

**用户决定**　四项全部开始，另评估 ASF 的像素特效、分层场景与光照。保留已确认的两套同屏组合。此次作为框架离线美术试制，不替换已有项目资产。

**制作方案**　原创侧视单场战斗，640×360、脚线 294。潜潮骑士以锤打掉巨型钟兽的前甲，再以剑攻击炉心。护甲破碎会改变重心和攻击距离。按同一时钟记录起手、击中、落空、中断和破损后反击，检查同一人物换武器时的握点、武器长度和支撑脚。单独以机修师原图、两倍图及反例复核 `grid`。

**对照依据**　ASF 的 [PixelFX 适配](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/generate2dsprite/scripts/fx_pixelfx.py) 也用 patch-gg/pixelfx。[代码特效](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/codeart2d/references/fx-language.md)让弧线在接触帧抵达，离线与实时共用锚点。[场景布光](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/generate2dmap/references/hd2d-presentation.md)保留清楚的背景，按区域限制水面运动，接触阴影、人物受光、前景和光晕分别绘制。本次以同一战斗帧开关这些层，观察挥空时有无误报命中、光是否盖住动作以及脚线能否读清。

## 框架升级

**决定**　用户已确认三批全部实施。以 `2ad59dd854` 的《潮钟断甲》为对照，新增雪夜瓷窑、赤狐与瓷蛛。两场沿用同一战斗规则，检验形体、装备和光照改变后的表现。仅制作本地 SDK 候选，不发布、不改既有游戏。

**已有能力**　[SDK 脚本](../../scripts/game-kit-sdk.mjs)生成的 `gk:art` 指向框架目录里的 `local_art.py`，已指向本工作区的项目可直接调用新命令。复制到项目的技能通过 `gk:sync-skills` 单独更新。仅为这些工具无需升级 npm 包。样片重建仍需按[制作说明](../../tools/asset-pipelines/README.md#换武器和重甲交手)备齐字库与许可。

**交付**　[双场景离线版](../../test-results/pixel-combat/index.html) · [离线包与审片材料](../../test-results/pixel-combat/pixel-combat.zip) · [复验说明](../../tools/asset-pipelines/README.md#双场景战斗与-sdk) · [SDK 及实机报告](../../test-results/pixel-combat/verification.json) · [升级时的原速记录](../../test-results/pixel-combat/realtime-before.json)。

1. **制作与技能**　`game-design`、`local-art`、`pixel-art`、`pixelfx` 共享三张选稿与操作复验步骤。仓外安装同步的技能和三张图摘要一致。实际运行 `direction`、`master`、`idle`、`backdrop`、`dailies`、`transitions`。8 帧待机保留 321 个锁定像素。83 组切换中，218 个握点距离样本最大偏差 0.657 格，134 个脚跟样本零漂移。[反例](../../test-results/pixel-combat/art/negative/report.json)仅标出第 21 帧的离体握点与 3 格脚滑。[审片页](../../test-results/pixel-combat/art/joins/index.html)。
2. **运行时**　Pixel Stage 的纯入口提供关键姿态、错相循环、两段关节、旋转附着点与脱落轨迹。PixelFX 增加手动时钟，按规则步推进，支持在工厂实例中定义背层。重用光源数量相同时的精灵。原版样片保留 Canvas 对照，已改用公开模块。新版两场都用公开插件和舞台图层合成，游戏定义规则、造型与灯位。无需另建渲染器。
3. **独立安装与回归**　候选 `0.1.0-pixel-combat` 的 8 个包在仓外离线安装，核对锁文件、实际依赖位置、重复初始化保护、纯规则类型及生产构建。Edge 两场第 311 步破甲，第 414 步闪过空刺，第 646 步满血通关。关闭三项表现后同输入同结果，分别关闭的游戏区域都出现差异，恢复后超过 2 色阶的差异像素为零。另验挥空、中断、失败、重进、375×680 点按、旧画布移除、角色纹理销毁及活动特效清零。新场景未做真人评审。

**回归依据**　`npm run check` 通过 40 个项目与 52 个边界入口。原版 Edge 回放、双场景 `verify:pixel-combat`、两种 Starter 构建通过。并行运行首次 `npm test` 通过 1177/1185，8 项超时。保持超时与断言不变，单独以 `--maxWorkers=2` 重跑涉及的 8 个文件，42/42 通过。首次 Electron 重启超时，单独 `npm run test:e2e` 3/3 通过。

**发版判断**　可在本地候选工程使用。Edge 159 在 1280×848 单独原速回放到胜利，雪窑 352 次显示帧间隔的中位数及 P95 为 31.3 / 31.9 ms，潮钟 354 次为 31.2 / 32.0 ms。测量的是浏览器动画帧间隔，包含调度影响，不能单独归因于 GPU。60 Hz 指规则时钟。尚无手机真机、跨项目长时资源或 60 fps 显示证据。建议正式发行前在目标设备复测交手峰值与长时切场，未改发布指针。

## 双场景显示性能

**目标与基线**　用户要求先提交三批升级，再优化性能。基线 `e91040ae9b`。保留 60 Hz 规则、原画尺寸、交互和全部特效，在 1280×848 下把浏览器回调节奏与游戏每帧工作分开测量。默认 Edge 的有窗口与无窗口空白页中位间隔分别为 31.4 和 31.3 ms，暂停与运行均约 31 ms。本机会话有远程显示适配器，尚不能确定浏览器节奏的具体成因。

**首轮定位**　两场各取 24 次动画回调，运行和暂停都提交了 696 次 WebGL 绘制。运行时每帧还上传两张 640×360 和一张 640×424 的画布。先消除满屏时重复的视口遮罩、静止控件与空白区域上传、暂停空转，保留带黑边的裁剪。用默认浏览器复测实际回放，与旧包同帧比图。禁用限帧只用于诊断，不改变交付运行条件。

**实施与取舍**　Pixel Stage 在画面填满视口时交给帧缓冲边界裁剪，出现黑边时恢复原遮罩。双场景只在控件内容改变时重绘 HUD，复用静止姿态和接触阴影。暂停停止 Pixi 时钟，按键、触摸、缩放或上下文恢复时唤醒。整数倍只上传雪景的 274 行或海面的 42 行。首轮裁剪在 1.5 倍下改变了少数雪点及两行海面的最近邻采样，因此非整数倍保留原始 360 行纹理。

**同机结果**　Edge 159，1280×848，依次对[旧包](../../test-results/pixel-combat/baseline.json)和[优化包](../../test-results/pixel-combat/optimized.json)执行 `node scripts/profile-pixel-combat.mjs [离线入口]`。每组开局及暂停各 24 次动画回调。同步耗时含探针，未测 GPU 耗时，像素量按传给 WebGL 的画布尺寸统计。

| 开局指标 | 雪窑优化前 → 后 | 潮钟优化前 → 后 |
| --- | --- | --- |
| 每帧 WebGL 绘制次数 | 29 → 5 | 29 → 5 |
| 暂停后每帧绘制次数 | 29 → 0 | 29 → 0 |
| 每帧画布纹理上传次数 | 3 → 2 | 3 → 2 |
| 每帧上传画布像素 | 732160 → 405760 | 732160 → 257280 |
| 同步回调中位数 | 1.0 → 0.7 ms | 1.8 → 1.2 ms |
| 同步回调 P95 | 1.5 → 0.9 ms | 2.5 → 1.7 ms |

**画面与行为**　独立 SDK 重建及 Edge 验收通过。21 张新旧截图逐像素一致，两场输入序列、命中锚点与中断时刻一致。第 311 步暂停，从 1280×848 缩到 960×636 再恢复，两个版本对应画面一致。另验单步、恢复播放、7 次全屏与黑边布局切换（含 1 像素边缘）、原版潮钟回放。`npm run check` 通过 40 个项目和 52 个边界入口，`npm test -- --maxWorkers=2` 通过 159 个文件全部 1185 项，两种 Starter 构建和 3 项 E2E 通过。

**显示上限**　默认 Edge 空白页中位间隔 31.2 ms。[原速回放](../../test-results/pixel-combat/realtime.json)两场均满血通关，中位间隔均为 31.3 ms，P95 分别为 32.0 和 31.9 ms，仍约 32 次回调每秒。Chrome 空白页亦为 31.3 ms。[关闭浏览器限帧的诊断](../../test-results/pixel-combat/diagnostic.json)中两场约一秒推进 60 步，回调数远超规则步数，不能换算为屏幕呈现帧数。交付入口使用默认设置。本轮确认减少渲染工作，未证明 60 fps 呈现。下一步在直连显示器和目标手机采集实际呈现间隔与交手峰值。

## 同一对原图的制作对照

**用户判断与要求**　上轮风谷更喜欢 ASF 的背景、game-kit 的角色，认为角色动画细节 ASF 更好。萤岩两版都一般。目标是整体超过 ASF，本轮要求两边用同样两张原图实做。上轮我的偏好不作为选稿依据。

**锁定输入**　主试验用风谷的 game-kit 狼邮差透明原画与 ASF 风谷邮局无人原画。另用本仓萤岩的角色和场景源图复核暗部。每题两边只拿完全相同的一张人物原画和一张背景原画，保留文件摘要。禁止另生图、下载或取用上轮成品。固定 Grok 4.7 high、相同用户指令、相同系统指令和时间上限，按各自原生技能独立加工。640×360 背景，风谷取源图第 20 至 883 行，萤岩第 96 至 959 行。人物可见高 96，128×112 画布，脚位分别为 `(120,338)` 和 `(500,306)`。角色和背景各至多 48 色，8 帧各 125 ms。对照静态、原速循环、局部动作、无人景及同屏。匿名页保留各方原交付，独立返修另列，不以自己选优的返修替换一侧。

**先看什么**　风谷先看四片风帆、落日、麦浪和邮局信封标志，再看杖底、手、耳、围巾、尾和铃的动静关系。萤岩先看暗场主体、拱门光源与渡口地面，再看笼灯惯性、局部亮暗和尾端。整套偏好不从颜色数、变化像素数或调用次数推出。

### 制作改进与独立精修

**本轮两边实际拿到的版本**　ASF 按 [1.2.1 的完整目录](https://github.com/0x0funky/agent-sprite-forge/tree/b04eff2879d7197150dc0cc62ced638d3f0ddeb8) 校验 1087 个文件。本仓是四个美术技能、包、脚本与制作工具等 1577 个文件。`idle` 的松件可写 `curve`、`phase` 和 `delay`，局部换色用 `accents`。`backdrop` 的 `--relief` 保留材质转折，`--glow` 对准已有光源。两题的两份输入均已逐文件核对 SHA-256。固定镜头排除了上轮选图、取景和构图差异，这轮只比较给定原画后的制作。

**另作的精修**　冻结后才加入刚性框 `travel` 和场景 `--protect`，没有放回正在制作的快照。前者让外壳整体逐帧平移，连接处过渡，防止用布料弯曲去摆铃和提灯。后者解决亮芯与周围天光在收色时合并的问题。精修基于本仓两张 `master` 中间稿，另做局部手绘、配色、灯光和节奏，保留母稿、改色坐标、轨迹、收色图和绘制差分。风谷补了眨眼、信封与铃口高光，围巾和尾尖错开。萤岩补了镜片、鳞片和握灯处的反光、石台边缘及水面倒影。没有用它们冒充等条件的试制。

**精修验证**　两条循环均有八个不同姿势，逐帧为一个八连通主体，足底五行与母稿逐像素相同。风谷杖杆下段固定，铃口偏移一像素，萤岩笼灯向左最多两像素。萤岩同一人物在未收色原景的弱边界比例为 58.46%，在精修背景为 1.34%。风谷先修耳缘、手和尾尖，弱边界从 12.25% 降到 5.85%。换位评图仍指出握持难读，第二版把手指、袖口和杖杆分开，合并腰带杂色，保留手套环握与邮包封口，弱边界为 3.52%。该指标只反映跨轮廓亮度差低于 12% 的比例，不能代表选稿。`backdrop --patch` 按原生画幅合入二值透明补画层，收色预算、站位与 `dailies` 验证覆盖最终图。两组精修的 `dailies` 无告警，23 项 Python 定向测试和 6 项本地 CLI 测试通过。未进游戏实机。

### 对照的证据和限制

- **35 分钟到时稿**　同题采用相同的系统和用户指令，独立目录，各自技能与脚本，允许本地辅助脚本。game-kit 的两组都已写齐四个文件，风谷在继续修图时超时。ASF 两组均在最后整理前超时，按各自工作目录已有的透明母稿、匹配的场景和同屏、原始横条原样复制。横条逐格与八张独立透明帧的 RGBA 相同。萤岩取 `make_idle.py` 使用的 `hero-auto-c0.45.png`，其现成同屏只与 `scene-s0.png` 逐像素吻合。未另选更讨喜的底图。四组各八帧、末两行固定、同屏按指定坐标重贴零差异，ASF 萤岩角色可见中心为 65，较约定右偏一像素。两边原图摘要、模型回执、取件路径与例外见[证据](../../test-results/sprite-forge/grok-47-matched/evidence.json)。
- **视觉差别**　风谷同一取景均保住了四片风帆。ASF 的围巾褶皱更简洁，握杖的手和袖口分得清，game-kit 的邮袋、铜扣和门框更显眼。ASF 的第 2、3 帧前靴脱离裤腿，分离区域在 `[70,96,84,104)`，并非最初怀疑的铜铃。萤岩的原场景中，深紫水面缺少反光，矿工手和灯提梁在暗处容易合并。两套到时稿都没有完整解决这一点。
- **匿名静帧复核**　使用同一个视觉模型 GPT-6.3 Astra，看同屏、放大人物和八帧表，隐藏工作流名称并互换左右。原试制中萤岩两次都选本仓的同屏层次，风谷一次相当、一次选本仓，握持两次选 ASF。第一版风谷精修的同屏两次选 ASF，保留[第一版](../../test-results/sprite-forge/grok-47-matched/study/mill-first/world.png)。调整后两题精修与 ASF 到时稿的同屏均两次选精修。评图反馈参与了精修，同一个模型复看存在偏差，不能折算成人的投票或运动流畅度，也不能证明等工时下工作流稳定领先。

- **等时复核**　四组另开相同模型与指令的六分钟复核，先复制到时稿。仅 ASF 风谷修改 27 个待机像素，修复了两帧脚踝和一处孔洞。其余三组写完文件后在复核中到时，像素未变。复核后四条循环均逐帧连通，脚底两行与静态相同。风谷同屏判断随换位翻转，未分胜负。萤岩两边图未改，沿用前次结果。额外精修与修复后的 ASF 相比，两题各五项检查在两个位置均偏向精修，包含同屏主体、道具分离、背景层次、整体主次及帧表握持关系。此处没有给动画流畅度打分。
- **回执与交付**　八个会话共 386 条助手消息结束记录，379 条成功回执、5 条 499、1 条 502，匹配到的 385 条均为 Grok 4.7 high 且未换模型。风谷本仓主试制末尾的取消记录无匹配回执。已在 Chromium 375、1366 和 1440 宽度查看页面，前台播放每侧均检出八帧，逐帧回环、静态、无人景、换位、分项与揭晓可用。[等时复核](../../test-results/sprite-forge/grok-47-matched/index.html?review=1) · [独立精修](../../test-results/sprite-forge/grok-47-matched/index.html?study=1) · [离线包](../../test-results/sprite-forge/grok-47-matched/matched.zip)。核对了 140 项压缩包的完整性和试制、复核、精修摘要，按手绘层和改色坐标可重建两套精修静态图。

### 用户同源选稿与返修

| 题目 | 背景 | 角色 | 动作 | 整体 |
| --- | --- | --- | --- | --- |
| 风谷邮局 | ASF | game-kit | ASF | 都一般 |
| 萤岩渡口 | ASF | game-kit | game-kit | 都一般 |

用户在揭晓截图中给出上述选择，并说明只有角色占优。截图未显示到时稿或等时复核的标题，两页只差 ASF 风谷的 27 个待机像素。独立精修页没有投票区，不能从截图推定用户对精修版的选择。背景偏好的具体原因未知。此前模型评图仅保留为制作记录，撤回由此推断整体已领先的判断。保持两套本仓角色和萤岩原动作，独立返修两景和风谷动作，优先观察同屏整体。保留原对照与预算边界。

**[同源返修选稿](../../test-results/sprite-forge/same-art-revision/index.html) · [离线文件](../../test-results/sprite-forge/same-art-revision/revision.zip)**　额外制作的候选，不计入原等时对照。两张本仓角色和萤岩待机与用户选中的原稿 SHA-256 相同。两张背景仍从原始 PNG 的相同裁框加工。本轮在 `backdrop` 增加可选的最近邻采样，默认沿用 Lanczos。两景关闭站位提亮，保留像素边，局部补画。风谷用云缘、远鸟、麦田矮篱和邮旗表现风向。萤岩用洞壁、远处水帘、带灯小船及倒影交代渡口。风谷原动作杖顶随身体移动两格，新版锁杖、重排围巾与尾巴先后、增加眨眼和耳尖反应。细节与用色均为作者假设，不能据前轮选票认定用户想多加装饰。

**验证**　两题各八帧、125 ms，逐帧主体连通、足底两行固定，角色和场景各不超过 48 色。两套 `dailies` 无告警。15 项 Python 和 6 项 CLI 测试通过。Chromium 桌面和窄屏均检出八帧，已检查换位、逐帧、切参照、分项选择和揭晓。离线包 50 项通过回读校验。未做游戏内验收。

### 第三轮选票与背景返工

表中「返修」指第三轮 game-kit 加景稿，「原稿」指 game-kit 同源原稿。来源为用户提供的第三轮揭晓截图。

| 题目 | 参照 | 动作放大 | 无人景 | 固定人物换背景 | 整体 |
| --- | --- | --- | --- | --- | --- |
| 风谷邮局 | ASF 复核稿 | 返修 | ASF | ASF | 相当 |
| 萤岩渡口 | ASF 复核稿 | 返修 | ASF | ASF | 相当 |
| 风谷邮局 | 本仓原稿 | 返修 | 原稿 | 原稿 | 原稿 |
| 萤岩渡口 | 本仓原稿 | 相当 | 原稿 | 原稿 | 原稿 |

两种背景查看方式在两个场景结论一致。保留两张角色母稿、风谷返修动作、萤岩原动作。停止沿用加景背景，不再叠加新物件。加景版同时改变了采样、配色和内容，无法从选票单独归因。下一轮固定构图、脚位和动作，先恢复原背景，再独立试验原画缩放与收色。跨轮次不推算用户没直接比较过的组合。

**[第四轮同源背景对照](../../test-results/sprite-forge/same-art-background/index.html) · [离线包](../../test-results/sprite-forge/same-art-background/background.zip)**　沿用三张既有背景处理方案中的两张参照稿（ASF 复核、game-kit 原稿），加一张从同一原画独立加工的新稿，三者两两比较。第三轮加景版留档。默认把选中的同一角色和动作放到三张背景上，另可看无人景与各自整体。风谷原景搭新动作只在固定人物模式，萤岩本仓动作沿用原件。不同模式单独选，允许相当或都一般。

**制作依据**　风谷旧稿中落日和周围亮色合并，萤岩站位提亮在暗壁形成横带。新稿沿用原裁框和 Lanczos，停用站位提亮、远处压平和自动亮色加权，不加新物件。`backdrop --palette-fit area` 按像素面积分配色阶，给相近暗色更细的分组。少量亮色可能丢失，分别为太阳、吊灯等留色。默认 `balanced` 未改。完整输入、命令、组合图和文件校验见[制作记录](../../test-results/sprite-forge/same-art-background/sources.json)。这是额外返工的组合效果，多处参数有变化，不能单独归因于收色算法，也不属于原等时制作。

**验证**　两题原图、角色和获选动作摘要相符。背景各不超过 48 色。六个组合逐帧重贴一致，八帧各 125 ms，脚底两行稳定。两套 `dailies` 无告警。16 项 Python、6 项 CLI 测试通过。Chromium 1440 和 375 宽度均检出八帧。两题三组共 18 种查看状态已核对切换、投票归属与清空，46 项离线包通过回读校验。仅验证离线对照。下一步看新稿和两张旧稿在固定人物、各自整体下的用户选择，尚未判定优劣。

### 第四轮反馈与像素颗粒

用户认为第四轮没什么可选性，背景丢失了很多像素感。没有给出单张背景的胜负。停止重复比较微小色阶差异，保留获选角色和动作、构图、脚位、原图和颜色上限。第三轮加景方向继续停用。第四轮桌面两画布均为 640×360 CSS 像素，375 宽页面缩至约 353×198，窄屏进一步压缩了细节。下一轮用原画制作明确可辨的像素簇和轮廓，单独提供原大局部以排除显示尺寸影响。

**[第五轮像素背景](../../test-results/sprite-forge/pixel-background/index.html) · [离线包](../../test-results/sprite-forge/pixel-background/pixel.zip)**　两题各做两种画法。细格保留 640×360，在原画上加深边界，重排天空或灯晕的交错色点，整理窗棂、麦穗、骨节和石板。大格在 320×180 上重画帆骨、信封招牌、灯芯和骨拱等处，最近邻放大两倍后再贴原角色。两侧共用选中的动作和原脚位。下拉框可切第四轮与 ASF 复核背景，点击同一位置可同步看两倍局部。旧页保留。

**比较与限制**　第四轮在 640 宽度直接缩色，接近的亮度和细小的边缘变化在正常尺寸下差别很小。第五轮改网格、明暗和色块组织，均另加像素手绘，未改框架默认行为。大格与角色的像素大小不同，局部可能显得角色更细，细格则可能在窄屏看不出交错色点。两稿同时改变了色板与画法，不做单参数归因。下一步先定两景的颗粒和画法，再用相同角色对 ASF 背景判断整体，不预判胜负。

**验证**　两张原画、旧稿、角色和动作的文件摘要已核对。四套原生稿均能按底稿与补画层逐像素还原，背景 42 至 44 色，大格放大后每个 2×2 块完全同色。四条同屏动图共 32 帧逐帧与原动作重贴一致，125 ms，脚底两行稳定。离线包 46 项回读通过。Chromium 1440、375 宽度均看到八帧，已核对双屏切换、局部、原图、换位、逐帧回环与选择。未做游戏内验收。

### 第五轮结论与背景基准

用户明确表示细格、大格都不如 ASF 背景。两种方案均停止推进。保留 ASF 复核背景与本仓获选角色、动作的组合。第四轮已导出[风谷邮局](../../test-results/sprite-forge/same-art-background/mill/forge/fixed.png)和[萤岩渡口](../../test-results/sprite-forge/same-art-background/cave/forge/fixed.png)两条同屏动画。本轮重用这两条已校验文件。

**复现依据**　风谷交付图与 `scene-plate-48/plate.png` 一致，萤岩与 `pixelize.py` 生成的 `scene-s0.png` 一致。两边的底层 `forge_hibit.py` 摘要相同。采用 [ASF 1.2.1 的背景处理](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/shared/forge_hibit.py)，在 `art_backdrop_majority.py` 内保留 MIT 许可并分块计算。`backdrop --sampling majority` 在原大裁框按亮度加权 RGB 收色，逐格按覆盖数选色，清除低反差孤点，不做整图平滑或自动打光。保留默认 Lanczos 以兼容已有工作。两次复现均 48 色，随机种子 0，未读取参照图取色，未用补画。具体命令和文件摘要见[记录](../../test-results/sprite-forge/selected-art/sources.json)。

**验证与边界**　两张 640×360 背景相对 ASF 的 RGB 差异均为 0 像素。16 帧均与上述已有组合逐像素相同。20 项 Python 定向测试与 6 项 CLI 测试通过，25 项离线文件已回读。风谷孤点清理后低对比边由 116/906 增至 117/906，保留 `MORE_WEAK_EDGES`。萤岩低对比边 58.61%，清理前后不变。用户查看两条同屏动画后确认组合。保留为固定参照，暗场移动中的辨识度仍待实机验证。

## 整套像素美术工作流改进

**决定**　用户在上一轮评图后确认开始。目标是同一模型、同一需求下稳定交付可一起用的角色、动作、场景和图标。保留既有手绘、分层场景与项目色板路径，在 `gk:art` 内补齐从美术指导到同屏复核的途径。以 [ASF 1.2.1](https://github.com/0x0funky/agent-sprite-forge/tree/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills) 为参照独立实现，不引入它的服务路由，不改游戏资产。

| 上游技能与依据 | 采纳的制作判断 | 本仓落点 |
| --- | --- | --- |
| `generate2dsprite` 的 `master-still`、`prompt-rules`、`palette-and-pixels`、`living-idle`、`action-recipes` | 先保最小可认特征，再锁母稿。身体领动、松件滞后，重物要稳。攻击按关键姿态与接触点安排 | 共用美术指令，定高保色，锁脚待机，接 `pose` 和 `set` |
| `generate2dmap` 的 `side-scroll-scenes`、`own-look`、`hd2d-plates` | 先定视口、脚线和识别地标，再布明暗与取景。单幅背景不提供碰撞 | 保护裁框与灯区，角色站位同屏，移动镜头仍用 `stage` |
| `generate2dmedia` 的 `route-media` | 分开记录指令、模型回执与真实输入。沿用已选模型和本地方案 | 文本指令可独立导出，保留原图与摘要，避免隐式付费调用 |
| `video2dsprite` 的 `motion-prompts`、`animation-review` | 一次只做一个动作。原速、逐帧和接缝分开看，故障回到具体姿势 | 一张母稿的待机走本地制作。已拍或绘制动作沿用 `cut`、`transitions` |
| `codeart2d` 的 `style-envelope`、`rig-animation` | 对照原大与游戏尺寸判断轮廓、重心、颜色和脚底，保留工艺告警 | 手绘仍走 `pxl` 和 Codixel，工艺指标不代替选稿 |

**验证设计**　旧题两套源图固定站位和裁切，排除取景与抽样干扰。新题用完整 ASF 与更新后的本仓美术环境，分别给 Grok 4.7 high 相同的中文需求和生图条件，保留原图、提示和处理证据。匿名展示需区分模型输出、人审和游戏实机认可。单题获胜不足以证明稳定性。颜色数、粗轮廓与场景亮度按项目选，避免为旧题写死。

### 已落地与同图复核

[制作说明](../../tools/asset-pipelines/README.md#横版同屏制作)　`direction` 从共享设计和视口生成分项指令。`master` 给角色和物品定高，保持镂空与重点色。`idle` 标注松件和负重，`pose` 与 `set` 可绑定 `master.json`，防止串用旧动作。`backdrop` 按地标取景，控制远景、灯区和站位。`dailies` 复用母稿与原始时钟，保留同屏、接缝、告警和前后差分。旧项目已定色板和多层地图仍沿用原路径。

- [两组原画，同源缩图](../../test-results/sprite-forge/grok-47-production/same-input.png)。左列是上轮 Grok 实际采用的 `concept` 配色与采样，中列为新 `master` 自动取色，右列为 ASF `design`。两张角色高 96、48 色预算，物品高 28、24 色预算。新旧均不额外指定保护色。旧版两张图都缺青芯和绿宝石，新版均保留，六个角色和六件物品分别为单一八连通主体。粗线钥匙的绿色仍小，细纹角色围巾边缘仍薄。结果与源图相关。
- [固定原图、裁框、演员、脚线和 32 色预算](../../test-results/sprite-forge/grok-47-production/same-scene.png)。每行只换背景处理。第一张先裁原图 `[103,2,1671,884]` 排除两工具取整差异，脚线 `(78,278)`。第二张两工具均裁 `[0,88,1536,952]`，脚线 `(78,282)`。新处理压低了角色背后的反光和远处杂点，ASF 屋檐和石块的边缘更硬。以未分色的同框缩图为基准，按本仓亮度差低于 12% 的弱边界采样，第一行从 41.25% 到 9.62%，第二行从 51.46% 到 4.81%。这是同一底图处理前后的诊断，不能作为两套作品的偏好分。
- [另一次保地标取景](../../test-results/sprite-forge/grok-47-production/harbor.png)与[原速返修前后](../../test-results/sprite-forge/grok-47-production/breath.png)。保护风标时相应减少水面，落脚移至 `(78,309)`。耳、围巾、锤相对呼吸错相，八帧各异，每帧 125 ms，靴底五行未变，八帧主体各自连通。`dailies` 复核只变动动作，场景差分为空；已用 `set` 导出。无实机或用户认可结论。

**复测范围**　新题为明亮逆光、朝右的《风谷邮站》与暗洞、朝左的《萤岩渡口》。按主题分别冻结完整 ASF 1.2.1 与更新后的本仓四个美术技能、工具、包和脚本，保留所有回执与交付。冻结后补充的 `pose`、`set` 强绑定和诊断改进另由定向测试与旧题复核覆盖。

### 两题独立试制与验收

[匿名对照](../../test-results/sprite-forge/grok-47-production/index.html) · [风谷邮站](../../test-results/sprite-forge/grok-47-production/mill.png) · [萤岩渡口](../../test-results/sprite-forge/grok-47-production/cave.png) · [证据与工艺报告](../../test-results/sprite-forge/grok-47-production/evidence.json) · [本机离线包](../../test-results/sprite-forge/grok-47-production/workflow-art.zip)。看图页只在本页保留偏好，未收集玩家数据。下文含来源判断。

每题两组用户指令和系统指令分别逐字一致，模型回执共 254 次，均为 Grok 4.7 high，无换模。风谷两边收到的需求摘要为 `d4b5db415a2956537003f663d22a1c1ae9be83e1677b29909aaa4341e5d5a816`，萤岩为 `746042836a6423e0f3fd4210d1c366ec95b0b24ade2a6b9afd47f1cb5cbedf87`。ASF 每题核对 1,087 个文件，本仓每题冻结 1,576 个文件。各自根据技能编写生图提示，GPT Image 2 medium 每件一次，共 12 张，未固定种子。匿名位置两题对调。四组各交齐五项，角色可见高 96，透明物品 32×32，场景与同屏均为 640×360，四条待机各有八张不同帧。ASF 矿工尾部在脚底上方第四行有四列变化，落脚列未变。各题只做一次，无法外推稳定胜率。

| 题目 | game-kit 请求数 | ASF 请求数 | 我的同屏判断 |
| --- | ---: | ---: | --- |
| 风谷邮站 | 52 | 59 | 本仓风帆保全、木路连续，邮角镂空清晰，我选本仓。ASF 的邮局信封标志更明确，角色也更厚实。本仓邮差的杖、铃和手还比较细。 |
| 萤岩渡口 | 81 | 72 | 本仓拱架更完整，洞穴有层次，罗盘指针更清楚。ASF 大面积暗部承托角色，橙披风和亮青鳞甲让人物在 1× 更醒目，我选 ASF 的同屏。 |

**成品与返修分开**　两题本仓都用了 `direction`、`master`、`idle`、`backdrop`、`dailies`。实际脚线按原图调整，风谷由 `(110,280)` 改为 `(118,312)`，萤岩由 `(500,318)` 改为 `(500,312)`。`pixel:audit` 对两套本仓角色、物品、场景、待机均有告警，含轮廓凸点、细线、小孔、大片平色和局部对比不足。灯格、环孔及大块留白须结合设计判断。未调低标准。矿工待机有四处 `MOTION_PULSE`，减为 1 px 起伏后还剩两处，再固定头甲后不再报该项，[两版原速比较](../../test-results/sprite-forge/grok-47-production/miner-revision.png)。新版仍有 11 项轮廓类告警，动作也更小，保留在包内 `repairs/`，不替换匿名原件。

**核验与限制**　36 项 Python 定向测试和 17 项 CLI、SDK 测试通过。按最终工作区再处理源图，因取色版本存在小差异，邮差与矿工未加边母稿分别变化 15、1 个像素，两个图标不变。使用试制时选定的角色重新导出，待机、无人背景与同屏均和试制文件逐字节一致。离线包 230 项通过完整性检查，已核对回执、指令、输出和切帧摘要。Chromium 在 1440 与 375 宽度验证双题切换、原大、放大、背景切换、回放、逐帧、独立选择和揭晓。若用于正式游戏，先人工修邮差握点和矿工暗色轮廓，再在目标游戏正常入口看移动、遮挡与受击。没有项目接入决定。

## Grok 4.7 high 仓库工作流对照

[匿名对照页](../../test-results/sprite-forge/grok-47-workflows/index.html) · [同屏与终稿](../../test-results/sprite-forge/grok-47-workflows/overview.png) · [同步待机](../../test-results/sprite-forge/grok-47-workflows/idle.png) · [同图加工](../../test-results/sprite-forge/grok-47-workflows/same-input.png) · [证据](../../test-results/sprite-forge/grok-47-workflows/evidence.json) · [离线包](../../test-results/sprite-forge/grok-47-workflows/workflow-art.zip)。本机留存，未替换任何游戏资产。

**用户评价**　看过《潮汐锻铺》的对照后，用户认为场景也不如 ASF，整体像素美术工作流落后于 ASF。此后确认以 ASF 整套表现为改进参照，落实结果见上节。

**复核判断**　按横版游戏 640×360 的同屏效果，我也倾向 ASF，包括场景。此前我偏爱 game-kit 的夜港，主要依据釉瓦、湿木板和倒影的局部质感，给画面主次和角色可读性的权重过低。单看无人背景，game-kit 的屋瓦、木板边和桩下水纹都有细亮线，视线容易在各处游移。ASF 把远港归进几块暗蓝色，栈桥上沿连续，炉口、灯和招牌的暖色集中。放回兔匠后，白脸、红围巾和锤芯与这套明暗分组更协调。ASF 仍有风标被裁、锤头与水光相邻的问题。

**工作流差距**　[game-kit 场景指令](../../.local/hd-pixel/grok-forge-47/workflows/kit/out/scene-prompt.txt)强调湿木、釉瓦和金属各自的质感。[ASF 场景指令](../../.local/hd-pixel/grok-forge-47/upstream/out/scene-prompt.txt)还明确了有限色板、深轮廓、连续可走的桥面、弱化远港和裁切范围。后续又用 `hibit_plate` 收色。角色上，ASF 的 `design` 和 `sway` 直接处理定高和错相待机，本仓这次额外编写了分件、补洞和收尾脚本。两边都完成了五项。原始生图不同，只有角色和钥匙做了同源复核，不能把场景差异单独归因于颜色数或某个脚本，也不能从一次请求数推断长期效率。

**同图验证**　两张夜港原图已按相同裁框和站位复核，见[同图结果](#已落地与同图复核)。没有将 32 色或粗描边设成全局规则。

| 对照 | game-kit | Agent Sprite Forge |
| --- | --- | --- |
| 夜港与同屏 | 192 色场景。瓦的釉光、炉口前的铁砧、湿木板和水面反射分得开。月亮贴到左边，角色比背景柔。 | 32 色场景。明暗分块清楚，红招牌、炉火集中。上沿裁去部分风标，水面反光正好落在锤头附近。 |
| 兔匠与 8 帧待机 | 立绘有更多材质，定高后锤芯灰紫。试过 Codixel 骨骼后，Grok 用整数像素分件和锁脚脚本出片，修复重复的首尾帧。部分姿态仍有轮廓凸点和细缝，胸肩整体升降明显。 | 白脸与红围巾对比鲜明，双手和青芯锤更易认。`key_poses.py sway` 分别指定直耳、折耳、围巾、锤和呼吸，过渡更连贯。 |
| 32×32 钥匙 | 返修后宝石有绿色，主体仍偏红，齿和绳结较难认。 | 黄铜、绿宝石与短红绳分色清楚，两齿仍靠得近。 |

**制作证据**　game-kit 走 `gk:art matte/grid/concept/retouch`、`forge_hd_pixel.py`、局部修图与 `pixel:audit`，采用缩图方案，未成功从原画还原规则网格。ASF 读了角色、地图、媒体和动画技能，执行 `forge_doctor`、`pixel_look`、`key_poses design/sway`、`conform_background` 与 `hibit_plate`。两侧都用脚本对齐或合成。ASF 全部文件可用，按题目调用相关技能，未强行运行代码绘画、视频生成和其他无关功能。两幅场景均为合成静图。未验证连续攻击、可玩地图或《百骸》演示所用的专用工程。

**核验**　按响应和会话记录匹配 171 次请求，game-kit 133 次、ASF 38 次，均为 `grok-4.7@500k` high，未换模型。两侧同样限时 35 分钟，实际工作量不同。已验 6 张生图及提示摘要、71 项压缩包完整性、8 份交叉加工结果、成品尺寸和像素。两边待机各有 8 张不同帧，靴底最后 5 行在各自 8 帧内完全相同。统一按每帧 125 ms 制作比较预览。Chromium 1440 和 375 像素宽检查布局、匿名选择与揭晓、原稿切换、原大、放大、播放和逐帧，4 个同源组合逐一检查。结果只代表本次交付，未获用户选稿认可。

**用户要求**　检验完整仓库的美术流程。上一轮仅检出上游 `skills/`、`shared/` 与根目录文件，给模型原生格式参考，未开放完整制作工具，不能据此判断两个仓库整体水平。下方保留这组单独的格式试验。

**试验设计**　补全上游同一提交的工作树，隔离本仓美术技能、工具、包和依赖，不带上轮评价。两个全新 Grok 4.7 high 会话收到[相同的中文需求](../../.local/hd-pixel/grok-forge-47/workflows/brief.txt)，SHA-256 `3023d034e9cdd5d26e61241f6e8c085258b8e93811af1ddb8bf9d8a98479c27c`。各自按仓库指引制作同一套《潮汐锻铺》，交付 96 像素高的提灯兔匠、8 帧待机、640×360 夜港锻造铺与同屏图、32×32 钥匙。统一宿主生图工具为 `codex/gpt-image-2` medium，角色、场景、图标各一次。两边可以按手册自行组织下游绘图指令，保留逐条原文。动画从自己的角色稿制作。优先看同尺寸成品和原速运动，再区分出图路线、校稿和导出问题。各一轮，无人工选优，不外推到整套游戏或所有工具。

**输入核对**　上游 [ASF 1.2.1 的完整文件树](https://github.com/0x0funky/agent-sprite-forge/tree/b04eff2879d7197150dc0cc62ced638d3f0ddeb8) 1,087 个文件按 Git blob 逐项匹配，纳入全部五个技能。game-kit 使用独立的 1,565 文件美术与框架快照，含四个技能、`tools/asset-pipelines`、`packages` 和 `scripts`，使用现有 Node 依赖。两边各自有相同的宿主生图适配命令。两份会话中的用户消息 SHA-256 一致，未带入旧对照和评价。生图各三次均回报 `codex/gpt-image-2`，无固定种子。服务的实际返回大小与请求有出入。game-kit 角色、场景、钥匙分别为 1199×1312、1774×887、1254²，ASF 为 1254²、1536×1024、1254²。下游生图指令由两边独立写作，画面差异包含编写指令、随机采样与后续制作三部分。

### 完全相同的生图提示与图像输入

为隔离随机采样和下游提示差异，在两边各自选出定高工具之后，补做[交叉复核](../../test-results/sprite-forge/grok-47-workflows/same-input.png)。每侧新生成的兔匠、钥匙都各交给两套工具一次。保留本侧实际中间图，对侧重用同一份原始文件。每行的生图模型、指令和输入像素完全一致，不再让模型重新抽样。此项由我复跑工具，独立于两组 Grok 的交付。只比定高处理，尚未局部返修。

- game-kit 用 `matte` 去品红，透明阈值 128，沿用本轮 Grok 按非透明像素中位切分出的 48 色角色或 24 色图标色板，补 `#09050A` 描边，取 `concept` 的 Lanczos 结果。ASF 用 `key_poses.py design` 的 48 或 24 色结果。可见高分别为 96 和 28 格。
- game-kit 在第一张细纹原稿上保住较完整的脸、衣服和围巾外形，但这次选取的色板把两组青色锤芯都压成灰紫色，也压掉了两把钥匙的绿色。ASF 保住了两组青色锤芯和部分绿色宝石，但细纹原稿的围巾、钥匙环和红绳出现断点。对粗轮廓的第二组原图，ASF 角色的手和背带更分明。说明颜色保留和轮廓连续要分开验收。不能把一次自动配色的问题归于 game-kit 的全部取色方式。

## Grok 4.7 high 同题对照

[匿名看图与逐帧播放](../../test-results/sprite-forge/grok-47/index.html) · [标明来源的成图](../../test-results/sprite-forge/grok-47/comparison.png) · [重击 APNG](../../test-results/sprite-forge/grok-47/motion.png) · [逐次回执和像素统计](../../test-results/sprite-forge/grok-47/evidence.json) · [离线包](../../test-results/sprite-forge/grok-47/grok-47-art.zip)。样片、原生源稿、提示、失败记录和加工输入仅存本机。页面每题可切首稿、交付稿、1× 和整数放大，选择后单题揭晓，关闭页面不留选择。

**结论**　我会选 game-kit 的锻造铺和 ASF 的钥匙。三题中，game-kit 交付三份可渲染素材，ASF 交付两份。只有前两张静图具备双侧美术比较条件。下面是我的目检，未收集玩家偏好，未把单个样本的成败换算为成功率。

| 原创题 | game-kit · PXL | Agent Sprite Forge · PixelSpec | 取舍依据 |
| --- | --- | --- | --- |
| 80×56 潮汐锻造铺 | 18 色，校稿可构建 | 18 色，校稿未通过解析，追加一次格式修复后可构建 | 前者瓦顶冷光由亮转暗，柜台与近处的铁砧分层，月牙容易认。后者炉心亮、招牌醒目，右墙轮廓有缺口，瓦顶亮度较均匀。 |
| 24×24 潮汐钥匙 | 9 色，校稿可构建 | 12 色，校稿可构建 | 前者晶石位置显眼，红绳和主体间有空白。后者的绳结与环相接，齿间凹口和金属暗面更清楚。 |
| 60×48 提灯兔匠，8 帧共 1,800 ms | 19 色，8 张不同画面，校稿后最低不透明行从 46 变为 45 | 首稿、校稿、格式修复均未生成可解析的完整 JSON | game-kit 的围巾和蹲身、举锤可读。按零起始帧号，f6 锤头底沿为 y=42，距靴底仍差 3 格，双手握持不清。ASF 无独立画面，无法比较动作质量。 |

**角色故障定位**　ASF 的三份兔匠回复和锻造铺校稿都在像素行中再次出现文件头。仅凭回执无法区分模型生成和传输拼接。另做事后诊断，把 game-kit 的角色校稿逐格写为一层八姿态的 PixelSpec，交给上游原生脚本渲染，八帧 23,040 个像素的 RGBA 差异均为零。见[复核数据](../../.local/hd-pixel/grok-forge-47/study/fixed-input/check.json)和离线包 `diagnostic-only/`。这证明本例的渲染器可以承载该组像素，转录稿不参加选稿。

**用户要求**　用同一模型、同一提示词比较两边的像素美术。模型固定为 Grok 4.7，思考程度 high。按[官方说明](https://docs.x.ai/developers/grok-4-7)，该模型读图和文字、输出文字。这次由模型写原生绘制文件，分别走 `game-kit` 的 PXL 和 ASF 1.2.1 的 [PixelSpec](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/codeart2d/references/pixelspec.md)。不另调图像模型，不能把结论外推到 ASF 用生图和视频模型制作《百骸》的上限。

**预先固定的条件**　[本机试验方案](../../.local/hd-pixel/grok-forge-47/study/protocol.json) SHA-256 `e3f8e9748ba21c05319d644fd6ed62aa0264a979c4c999ecb6d6bd31d8088f9b`。每题两侧艺术提示逐字相同，各有一份原生文件格式说明作为系统上下文。无历史对话和工具调用。每次请求上限 16,000 输出 token，独立首稿后各有一次看图或错误诊断校稿机会，仍不能渲染时仅允许一次格式修复。保留可用的最新稿与首稿，不按偏好挑稿。三题共用 20 色，分别为提灯兔匠 60×48 的四帧待机与四帧重击、潮汐锻造铺 80×56、潮汐钥匙 24×24。每题单独随机左右顺序。匿名先看造型、握点、重量、光照和材质，另查画布、用色、接地与逐帧变化。

**另测母图加工**　相同的机修师历史原稿在本地铺品红底，同时交给 `grid` 和 `pixel_look.py master`，对比读格、轮廓和原有细节。两边都不指定格距，ASF 保留手绘边和原始格子比例，不强制限色。若原格距过小被拒，两边同步用最近邻两倍输入，保留原始失败。本题不让 Grok 重绘或挑选。

**首稿与模型核对**　PXL 三题都能构建。PixelSpec 建筑和钥匙可渲染，建筑贴到画布右边。角色首稿在第 2067 列报错。由请求开始时间及耗时逐一匹配本机网关回执，6 次首稿、6 次校稿和 2 次格式修复均报告 `grok-4.7@500k`、`high`、`swapped=false`。六对首稿与校稿请求中的原始题面均按 SHA-256 核对，校稿另附各自画面与测量或错误。两边发送的 `max_tokens` 同为 16,000，通道报告的含思考输出计数有超过此值的情况，ASF 角色的三次用量均报为零，按缺失处理。不由此比较实际算力、时长或费用。

**加工实测**　两轮分别使用完全相同的 1024² 和 2048² 输入。第一轮 `grid` 估出 128×126 母稿，去掉透明边为 64×124，臂弯等区域留有 39 个不透明纯品红点。ASF 提示格距约 8 px，拒绝输出。第二轮 `grid` 识别出了最近邻复制带来的 2×2 格，回到 1024²，未恢复出预期的小尺寸人物。ASF 返回 64×127，臂弯透底，纯品红残留为零。两边各自的小图只可辅助目检，它们来自不同大小的输入。没有人工补洞、指定格距或干净原版作为逐格真值。

**验收与边界**　离线包已校验原始提示与源稿、逐帧像素摘要、APNG 时长和两轮同源输入。Chromium 在 1280 和 375 像素宽下检查四题的显示与倍率，实测了切稿、揭晓、自动推进、慢放、逐帧首尾、背景和原尺寸切换。五份成功交付稿画布符合题面，无越板、半透明或贴边。此轮限定两套原生文件格式，未比较两边接图像模型、视频模型或游戏实机的完整流程。若要继续判断展示片的完成度，优先用同一套合法关键姿态和同一镜头做一次换武器、受损后反击的原速对照。未启动此项制作。

## 对照 ASF 1.2.1 的像素美术标准

**判断**　以 [ASF 1.2.1，提交 b04eff2](https://github.com/0x0funky/agent-sprite-forge/tree/b04eff2879d7197150dc0cc62ced638d3f0ddeb8) 和首页[《百骸》分解展示](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/README.zh-CN.md)为准。`game-kit` 已经有接近这类作品的单体画稿、单招和地图制作实例。用现有框架做同类原创战斗切片可行。尚无证据证明从一句需求到成套角色、破损首领和同屏战斗，能稳定达到展示片的完成度。九批验收衡量工具处理，不能折算成美术相似百分比。此次只复核已有材料，没有立项或改动实现。

**上游的两种证据。** [1.2.0 新增的全身待机](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/generate2dsprite/references/living-idle.md)区分软体与硬质分件，固定身份特征和承重点，让髋、胸、持械手、衣物流动有先后。1.2.1 主要修复、提速及补预览，见[更新记录](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/CHANGELOG.md)。[作者披露](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/docs/known-limitations.md#idles-that-breathe-120)通用待机工具独立试过人物、石巨人和狼。展示用的 46 套待机另有游戏脚本组装，每种持械或损伤站姿都要相应画稿。《百骸》的程序和美术不在该仓库许可内。主页演出可作质量参照，不能用作安装后一次生成的成功率。

### 哪些已有样片，哪些还缺证据

| 对照问题 | `game-kit` 的现有证据 | 我的判断和边界 |
| --- | --- | --- |
| 主角站住和出招时，造型是否读得清 | [机修师 116 px](../../test-results/sprite-forge/grid/compare.png)的镜片、红围巾和扳手开口可分辨。[隼盔骑士 23 帧](../../test-results/sprite-forge/pose/layered/contact.png)能看出剑举过头、前踏下压、披风跟进和收势。 | 我判断优选的单体与单招可以接近 [ASF 像素角色样例](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/docs/pixel-styles.md)。图像模型起稿和代码绘制都用过，两例并非同一角色的连续交付。 |
| 同一角色换动作、服装和武器后能否保持细节 | [跑步](../../.local/hd-pixel/h3-pixel/run-144-sheet.png)和[挥击](../../.local/hd-pixel/h3-pixel/swing-144-sheet.png)保留了围巾和衣装，转腕时扳手长度仍变。[另一组原表](../../test-results/sprite-forge/round2/checks.json)追回硬切会分错的 78 个像素。[待机指令](../../tools/asset-pipelines/art_motion.py)和[关键姿态计划](../../tools/asset-pipelines/art_pose.py)可用。 | 切图能救跨格扳手，无法纠正画错的手和柄。缺少把同一套脸、脚、握点、负重和次级动作贯穿多种装备的对照。保留[用户否决拼头修手的记录](retro-diffusion-workflow-integration.md#527-晴空机修师动作试制)，先查整帧关节关系。 |
| 场景、光照与地图能否支持这类画面 | [桥头夜景底图](../../test-results/pixel-environment/seventh/base/night.png)里钟楼、书店和桥面层次分明，窗光沿铺石、水面分开处理。[风铃渡](../../test-results/sprite-forge/street/index.html)另有通行与前景遮挡样例。[Pixel Stage](../../packages/plugin-pixel-stage/src/index.ts)支持受光、倒影、接触阴影和发光层，[Pixel World](ember-creek.md#高清场景与分辨率)另有自由转镜记录。 | 单景已有说服力。等距建筑、通行预览和侧视战斗的镜头不同。不能从这些样片直接推出人物、巨型敌人、特效与 HUD 同时出现时的效果。 |
| 打掉一件装备后，首领还能否按新的重心继续战斗 | [邮车](../../test-results/sprite-forge/round2/damage/preview.png)在一个方向有三处独立损伤的八种组合。[PixelFX](pixelfx-asset-library.md)有独立色光层和命中时序。 | 现有证据只够支持分件和表现工具。[ASF 的大型角色流程](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/skills/generate2dsprite/references/battle-figures.md)要求断口、支撑、待机和可用招式连起来，这一整段最值得补证。 |
| 能否只凭一句话反复做出这样的作品 | 本仓 `gk:art` 支持按参考图试制、回收姿态、选稿、修帧、逐帧回读和切换检查。[上游制作说明](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/docs/playable-games.md)记录了多次图像与视频生成、场地和游戏专用脚本。 | 上游有更多从描述走到成片的公开案例。没有同题、同模型、同工时、同审稿条件的比较，无法承诺自动化成功率、成本或速度。 |

### 建议先验证一场原创交手

保留现有 `gk:art`、Aseprite、Pixel Stage 与 PixelFX。第一轮先用同一角色和同一镜头看全身待机、跑停、两种重量不同的武器出招，接一次首领部件破坏和破损后反击。可按上游侧视示例先试主角高 96–110 格、首领高 180–260 格，作为对照条件，不设为全框架规格。

- 先关特效，按出场尺寸看连续动作与接缝。角色能否靠重心和手势区分轻重，脸、脚和握点能否保持，首领损伤后是否改变支撑和起手。若原画失真，先沿同一母稿补画关键姿态。硬甲可试保留原分件纹理，软组织看整帧转折，避免默认拆头拼手。
- 再从正常游戏入口开背景、灯光和 HUD，原速比较命中、挥空、中断与破损后再出招。检查玩家能否看清危险来自哪里、哪一拍接触、破坏改变了什么。表现跟随实际事件，规则由游戏提供。
- 首段只证明能做一次。换一种体态或装备再做第二组，记录候选、废帧、重画次数、人工分钟与审稿结论，才讨论可重复性。先保留现有框架，等实际失败点明确再决定是否提取通用待机工具。未启动试作或新增依赖。

本轮依据为公开文档、展示动图抽帧、本地离线样张、源码和历史验证记录。没有重跑生成、复玩两端游戏或做原速同题盲评。下方保留九批原验收口径和实施前取舍。

## 五批交付结果

[使用手册与可复现命令](../../tools/asset-pipelines/README.md#离线角色与地图) · [重击审片](../../test-results/sprite-forge/review/knight/index.html) · [机修师审片](../../test-results/sprite-forge/review/mechanic/index.html) · [风铃渡街区](../../test-results/sprite-forge/street/index.html)。样片和证据在本机 `test-results/sprite-forge/`，不会随 SDK 分发。工具中的帧位置从零开始。示例中的选稿是技术对照。

| 批次与入口 | 实测 | 判断与限制 |
| --- | --- | --- |
| 一 · `grid` | [同高 116 px 对照](../../test-results/sprite-forge/grid/compare.png) · [方法和揭盲](../../test-results/sprite-forge/grid/compare.json)。B1 横纵格距约 7.95、8.10，母稿 129×126。B2 约 7.55、7.18，母稿 136×143。17×17 已知原稿按 6×4 倍放大后逐像素还原，平滑图返回 `unresolved`。B2 锁格复用无差，复用 B1 色板未改透明度。 | 目检网格稿钳口内沿较清楚，直接最近邻缩小的镜片高光更饱满。B2 需手标两处封闭白底，恢复稿同高时窄 3 px。保留原稿与候选，格距估计没有人工标注真值。 |
| 二 · `cut`、`repair` | [原速跑步](../../test-results/sprite-forge/motion/final/gait.apng) · [接触对照](../../test-results/sprite-forge/motion/final/timing-420.png) · [扳手差分](../../test-results/sprite-forge/motion/final/fixed/repair.png) · [逐帧记录](../../test-results/sprite-forge/motion/final/evidence.json)。73 帧内检出 `[30,48)`，18 帧共 750 ms，估计完整步幅 571.43 源像素，评分 0.825。挥击 56 取 28，位置 12 对应源帧 20，示例接触从 500 改至 420 ms，像素、顺序及 1167 ms 总长不变。 | 支撑期偏差中位数 6.4 px/帧。首尾帧差相对普通帧差中位数为 0.995，原选为 0.864，未证明自动候选更好。白底试片保留原背景。快速挥击位置 11–13 被提示，跑步第 15 帧钳口漏报。按历史选框叠回 25 像素，框外、其余 17 帧与时长不变。 |
| 三 · `pose` | [重击原速](../../test-results/sprite-forge/pose/layered/result.apng) · [轨迹](../../test-results/sprite-forge/pose/layered/trajectory.png) · [手和剑刃精修](../../test-results/sprite-forge/pose/before-after.png)。原创隼盔骑士 14 个关键姿态、9 个补帧，共 1530 ms。位置 14 于 847 ms 接触，剑尖连续两帧保持在 `[172,140]`。一次局部返稿只改该帧 34 像素。 | 重击先抬剑、踏步、下压，剑尖停住时手和披风继续跟进。示例用代码逐帧绘画和遮罩内补绘。可交回外部 PNG，外部模型的风格保持率未测。 |
| 四 · `turn` | [守卫八向行走](../../test-results/sprite-forge/turn/guard/action.apng) · [邮车十六向](../../test-results/sprite-forge/turn/postcart/views.png) · [拆装](../../test-results/sprite-forge/turn/postcart/break.apng)。[守卫](../../test-results/sprite-forge/turn/guard/measurements.json) 12 帧 800 ms，96 个姿态和方向组合中握点均在身体与锤柄上。两例底色、法线、发光、布光四层复合差异均为零，[邮车](../../test-results/sprite-forge/turn/postcart/measurements.json) 与守卫法线长度最大误差均小于 0.00628。 | 同一几何独立投影各方向，保留单侧装备、背面、灯位和隐蔽表面。按指定分件与位移拆装，未模拟刚体碰撞。 |
| 五 · `street` | [通行报告](../../test-results/sprite-forge/street/report.json) · [桥头受阻](../../test-results/sprite-forge/street/blocked-check.png) · [树冠遮挡](../../test-results/sprite-forge/street/canopy-check.png)。足底半径 0.4，四向步长 0.25。原图 4 个目标均可达，摊车堵桥只剩面包铺。树冠变更时 5128 个可达格及连接不变，新增遮挡 278 格，恢复可见 8 格。 | Edge 从正常入口实走，验证方向键、点击寻路、摊位距离 1.25 的互动、渡口、切换和断路反馈。通行查整步扫掠，遮挡取站姿面部一点与前景像素。未覆盖目标游戏的连续移动、跳跃或实际角色轮廓。 |

### 选稿、编辑器与回收

- `set` 给一名角色维护一份本地清单，按母稿、动作方向和候选内容摘要选稿。切换、时序、补丁和输出变更会使旧交付失效，旧包可回看。机器检查、代理意见、用户选择和实机证据分开，后者需显式注明选稿版本及来源。游戏可使用 `moves.json` 和 `art_playback.mjs`。按碰撞后路程推进步态，瞬移不累计。视觉接触按游戏给定时刻采样，无标记、受击或取消不猜时间，真实命中由规则决定。
- [工程回读](../../test-results/sprite-forge/editor-readback.json)覆盖[机修师扳手](../../test-results/sprite-forge/mechanic/fixed.aseprite)、[变时挥击](../../test-results/sprite-forge/mechanic/swing.aseprite)与[骑士重击](../../test-results/sprite-forge/review/strike.aseprite)。Aseprite 导出的三份合成画面与两份隐藏原层逐帧 RGBA 差异均为零，标签和逐帧毫秒数一致。另用擦除和半透明补丁测原层隔离。Edge 实测两套审片页，覆盖原速推进、逐帧、改接触点、中断、撞墙、瞬移、换动作、目标画格高度和握点叠图。
- `run.json` 在发出推理请求前保存任务号。断线恢复查原服务历史、队列和下载状态。回环 HTTP 与 WebSocket 测试覆盖未发送、回执丢失、排队、结果未知、提交后断开和下载失败，已发送的示例各只提交一次。未运行模型推理。自启服务退出后临时输出可能消失，跨进程取回需保留常驻服务。
- 定向验证为 `python -m unittest discover -s tools/asset-pipelines -p 'art_*_test.py' -v` 26 项、`npm test -- tests/localArt.test.mjs` 6 项、`npm test -- tests/externalSdk.test.mjs -t 'adopts local art'` 1 项，均通过。

**下一次使用时**　由具体游戏提供实际镜头、动作判定窗口和移动距离，再用下方实机交接项复测。历史样片未获选稿认可。尚无同质量条件下的人工返修计时或生成成本对照，不能据此承诺节省工时。以下保留方案取舍与验证设计。

## 第六至九批交付结果

**用户决定**　第二轮八项全部蒸馏。沿用[离线制作入口与复现命令](../../tools/asset-pipelines/README.md#离线角色与地图)。样片和实测数据留在本机 `test-results/sprite-forge/round2/`，不分发历史素材。[同镜头和场景总览](../../test-results/sprite-forge/round2/review.png) · [去底与色度总览](../../test-results/sprite-forge/round2/mattes.png) · [审片页桌面和窄屏](../../test-results/sprite-forge/round2/players.png)。以下帧位置从 0 开始。

| 入口 | 本轮实测 | 使用限制 |
| --- | --- | --- |
| 六 · `sheet` | [跨格原表](../../test-results/sprite-forge/round2/sheet/strike/overlay.png) · [取帧报告](../../test-results/sprite-forge/round2/sheet/strike/report.json) · [原速挥击](../../test-results/sprite-forge/round2/sheet/strike-cut/result.apng)。机修师四张原表 44 帧，沿用原平移与时长，归属不依赖旧裁框。硬格会把挥击位置 6 的 78 个前景像素划进位置 7，伸出 8 px。新稿原点 (967,469) 的扳手尖归位置 6，邻帧同一源点透明。历史裁框内共 1,468,041 像素 RGB 零差异，四表无待分配件。 | 无需额外分件框不等于不需人工站位。八连通和占比判断不懂工具换手或多画一件。粘连用 `--fix`，出画只报告。 |
| 六 · `matte` | [三底](../../test-results/sprite-forge/round2/keys/keys.png) 中骑士绿底风险较低，仍提示复核。白鹭 960×1056 原稿与 821×907 旧遮罩直接配对被拒；按同源偏移 (78,76) 裁齐。[两处浅色区](../../test-results/sprite-forge/round2/egret-restored/checks/0000.png) 人造误删 512 像素，明确保护后恢复原 RGB 与旧透明度，框外不变。[日井跳跃](../../test-results/sprite-forge/round2/jump/matte.json) 39 帧共 1625 ms，原片和遮罩在位置 18–22 触顶，稳定仅改位置 20 的两个透明度值，128 阈值轮廓不变。 | 恢复案例验证指定选区，不是自动找回 512 个真实漏删点。白底须旧遮罩。触顶需回原片判断是否重做，不能补画出框部分。 |
| 七 · `transitions` | [机修师](../../test-results/sprite-forge/round2/mechanic/index.html) 跑接挥击、取消、收势回跑 45 对；[骑士](../../test-results/sprite-forge/round2/knight/index.html) 再出招和中断 15 对。60 Hz 示例中机修师 420 ms 接触首次出现在步 26，比给定步 25 晚一步；骑士 847 ms 在步 51。骑士 8→22 中断，脚跟不动，握点跳 56.569 px，剑尖跳 131.643 px。 | 示例窗口不代表游戏规则；机修师没有逐帧标注，只报告画面差，点位未测。受击切换用边界用例验证，不声称有机修师受击原片。 |
| 七 · `chroma` | 机修师跑步 18 帧、750 ms，[两块取样框](../../test-results/sprite-forge/round2/chroma-parts.json)。[限定原色板](../../test-results/sprite-forge/round2/chroma-fixed/chroma.json) 改上衣 10 点、裤子 21 点；框外和透明度不变，框内无越板。色度离散分别 0.013709→0.013704、0.010041→0.009876，最大相邻色差均不变。 | 该片本就没有越过默认门槛的突变。固定框不能代替逐帧部件遮罩，未证明肉眼有改善；默认只诊断，需明确 `--apply` 才改。 |
| 八 · `damage` | [邮车八态](../../test-results/sprite-forge/round2/damage/preview.png) 由完整稿和 3 份局部差分组合，正反顺序一致，重开计划重出 8 张 PNG 均相同。另测擦除、半透明、冲突拒绝、优先级及联合稿恢复原色。 | 仅验证邮车一个方向，不推到其他方向。自定义稿只生成要求的组合和必要底稿。 |
| 八 · `rooms` | [风铃渡接驳船埠](../../test-results/sprite-forge/round2/rooms/rooms.png)，半径 0.4、步长 0.25，接缝和外部出口分别有 7、9 条可扫过的采样通道。重开计划报告相同。错位、材质、薄墙、门后窄路、合法出口与三房间反例均已检查。 | 房间关系连通和实际通行分开。只验给定采样、圆脚印和地图内路径，外部不作为绕路。 |
| 九 · `stage` | 2 种画幅共 16 个镜头组合；其中 4 个窄屏样本有遮挡。[最坏镜头](../../test-results/sprite-forge/round2/stage/view-1-check.png) 480×360、缩放 1.5，鱼叉按钮压住铜铃蟹矩形 57×41 px，占 9.27%。仅在副本把示例站位 [38,35] 改为 [19,35]，[同镜头](../../test-results/sprite-forge/round2/stage-same-camera/view-1-check.png) 交叠归零，[16 组重测](../../test-results/sprite-forge/round2/stage-replay/report.json) 通过。 | 只比较指定二维镜头和矩形，不以遮挡率冒充玩家辨识度，不改游戏碰撞。 |
| 九 · `tiles` | [草地、河岸与石路](../../test-results/sprite-forge/round2/tiles/scene.png) 三材质、四变体共 324 块，地图 448 条共边零不匹配；按同计划重读图集复现同一拼图。另测断岸、缺角、暗缝、未使用变体和合法内部纹理。 | 不透明方格，复查按原计划保护边与岸线，刻意改边也会提示。 |

**交接验收**　[裁块与选区对照](../../test-results/sprite-forge/round2/checks.json) · [工程回读](../../test-results/sprite-forge/round2/editor-readback.json) · [Edge 记录](../../test-results/sprite-forge/round2/browser.json)。`sheet`、`chroma --apply` 和 `matte` 导入 Aseprite 后，三组 69 帧合成层、两组 57 帧原层 RGBA 零差异，标签与逐帧时长一致。Edge 从两套本地页面实测原速帧推进、五条路径、选帧对、最大跳变、切换点前后步进、叠图、锚点、浅深底、375 px 布局和画布截图；五段代表 APNG 均解码。`python -m unittest discover -s tools/asset-pipelines -p 'art_*_test.py' -v` 74 项、`npm test -- tests/localArt.test.mjs` 6 项、`npm test -- tests/externalSdk.test.mjs -t 'adopts local art'` 1 项通过。

**下一次使用**　项目给出实际规则窗口、镜头、脚印和获准素材后，从正常游戏入口复查，尤其是取消前后、窄屏 HUD 与移动中遮挡。尚无同质量计时或玩家接受度结论，不默认开自动修色与稳定。

## 第二轮增量建议

以下保留实施前的取舍和对照设计，交付范围与结果以上节为准。

### 先解决已发生过的问题

| 建议 | 可借鉴的具体方法 | 本仓增量与验证 |
| --- | --- | --- |
| 1. 切图前找跨格部件 | [sheet_qc](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/sheet_qc.py#L1-L24) 在原始大图上检查跨格、空格、触边、浅色碎点，再按连通部件归属切帧。 | `grid` 恢复单图格距，`cut` 接已经分好的帧。中间可增设原表预览，标出跨线部件、所属帧和外伸量。用[既有四张原表 44 姿势](retro-diffusion-workflow-integration.md#527-晴空机修师动作试制)的挥击第 7 帧完整扳手作基准。另测两人轮廓相连、悬空碎片和已经出画的刀尖。归属含糊时要求指定范围，不能从空白补回已裁掉的像素。 |
| 2. 去底前选底色，去底后查误删 | [软遮罩流程](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/references/matte.md#L15-L54) 用母稿排除冲突的品红、绿、蓝底。[视频工具](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/video2dsprite.py#L4-L23) 提供原片触边检查、柔边、溢色处理、封闭空隙与跨帧透明度稳定。 | 保留现有 H3 去底和 `grid --key-point`。先用[白发、浅衣误删](retro-diffusion-workflow-integration.md#524-白鹭同源模型对照)与[跳跃原片和遮罩](retro-diffusion-workflow-integration.md#538-日井驿站--未精修模型对照)做前后叠图，查白边、手臂空隙、高光、靴尖和铜包。对白底旧片只测已有遮罩和人工保护区，不能直接套用上游彩底法。新片才先试选底色。 |
| 3. 动作之间的衔接审片 | [build_animation_clips](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/build_animation_clips.py#L29-L51) 声明入口帧、衔接、事件及停顿，出转向叠图、相邻动作预览和固定步误差报告。 | `set` 能换片，尚缺按游戏允许的切换时机连续检查。选跑步两侧支撑帧分别接挥击、出招前取消、受击打断、恢复跑步。找出脚底、握点和武器端点跳变最大的切换对。以游戏真实频率和事件为准，不照搬固定前摇阈值，不默认混帧或改变伤害规则。缺锚点显示未测。 |
| 4. 按部位测跨帧偏色 | [colour_lock](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/colour_lock.py#L1-L31) 从母稿分高度带取色，在 OKLab 中尽量保留明度，只对近似静止区域做时间平滑，比较突变和区域色度离散。 | 现有整图限色和共用色板能约束颜色集合，同一件靴子仍可能逐帧换色。先按手套、围巾、靴子分组出报告，优先用已知部件遮罩。举手、翻滚会跨高度带，缺可比区域时跳过。用剑光、刻意闪白和换装作反例。若要修色，保留原帧和透明度，严格像素稿仍需回到指定色板。 |

### 由项目需求决定的扩展

- **可组合的受损外观**。[breakable_parts](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/breakable_parts.py#L1-L21) 给每件画一张损坏稿，只提取局部变化。`turn` 已能拆出完整零件，增量是留下断口、露出内部、按任意顺序保留损坏。邮车试破灯、裂篷、断轮三项，完整底图加三处独立修改可组合八种状态。上游对[重叠区](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/breakable_parts.py#L321-L328)给警告，后改覆盖先改。本仓应检查两种顺序，冲突区需要明确优先级或联合稿。只验证单视角时不能推及所有方向和动作。
- **跨房间检查**。[validate_chunks](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/validate_chunks.py#L1-L28) 先匹配边界门的位置、宽度和材质，再拼接步行网格。`street` 现验一张图。可把风铃渡与第二张地图相接，验证门偏一格、门后有墙、宽门后窄路和合法世界出口。要沿用角色足底半径，分开报告房间关系连通与角色能否穿过。
- **镜头和战斗布局预检**。[validate_parallax](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/validate_parallax.py#L1-L21) 在给定二维平移、缩放模型下检查镜头极值、重复接缝和多画幅露底。[validate_stage](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/validate_stage.py#L1-L24) 检查脚印、地面、禁区、UI 和角色框。项目只测实际支持的比例及 HUD，给出最坏镜头和建议位置，复用[真实投影采样](../PLAY_EVIDENCE.md#目标事件与逐帧几何)复看。不要自动缩小首领或移动碰撞体，三维旋转镜头另验。
- **地形拼缝验证**。[autotile_build](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/codeart2d/scripts/autotile_build.py#L1-L26) 让相邻边由共享角点决定，纹理变体只改内部。可先用街区河岸、石路和草地测试同一邻接关系下的不同变体及转角。现有画法无需更换，先查漏边、断岸和跨格明暗突变。

**建议首个对照**　旧原表沿用目前原序、脚底与时长，比较按格裁切、按部件归属和历史人工裁切。记录扳手完整性、相邻帧污染、需手工划框的数量与工时。同步比较浅深底的透明版。这个对照只检验切图和遮罩，无法检出原稿本身画错钳口、换手或多出一把扳手。若切图并非目标项目的主要成本，优先用动作衔接检查复用已切好的帧。

## 它交付什么

[五个技能](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/tools.md)把代理的判断、外部模型的绘制和本地脚本的处理串起来。`generate2dmedia` 选服务、记录调用。`generate2dsprite` 管母稿、姿态、道具和精灵。`video2dsprite` 把动作片段切成可播放的帧。`generate2dmap` 管分层地图、碰撞和场景。`codeart2d` 支持代码绘图、自动图块和特效。

- [连续片段](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/sprite-sets.md)从同一母稿按动作出片，去底、对齐、找循环或重排时间，交付透明帧、图集、时间与事件。也能接现成视频。
- [关键姿态](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/moves-things-directions.md)可跳过视频，让图像模型先画关键帧，再看相邻姿态补中间帧。另有按简模多视图绘制可转动物件、用五向绘制加三向镜像制作八向小人的流程。
- [可玩页面](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/playable-games.md)覆盖 HD-2D 首领战、横版街道和俯视地图。前两类的立体布光需要 Blender。工具处理场地、光照和运动，敌人、剧情与具体规则由作品脚本提供。单文件 HTML 和录屏证明的范围与正式游戏发行不同。

## 本仓已有依据

- [现有选择](retro-diffusion-workflow-integration.md#539-模型取舍与本地权重)保留 M03 直出为静图主选、Krea 2 Turbo 为本地备用。H3 只作连续动作试验。候选整理应能接已有图片、片段及 Aseprite 稿，不绑定生成服务。
- [历史动作复核](retro-diffusion-workflow-integration.md#59-两版角色交付复核)出现独立缩放导致身体忽大忽小、速度变了步频没变、刀光和刀尖分离。按图集排列查帧差看不出这些失配。
- [机修师](retro-diffusion-workflow-integration.md#531-本地像素角色动画工作流与候选模型)已有跑步 73 帧取 18 帧、挥击 56 帧取 28 帧的记录。[局部返修](retro-diffusion-workflow-integration.md#537-aseprite-返修与-pixelforge-h3-实测)已能只改跑步第 15 帧的扳手，回读其余帧、原层和时长。另一路自动稳帧曾削掉靴子。上述均为历史样片，不能据此认定本次建议有效。
- [直出对照](retro-diffusion-workflow-integration.md#533-晴空机修师直接生图对照)里，B1、B2 都是 1024 方图。按要求的 8 倍网格检查，分别有 3,138 和 2,931 个格子内部至少一通道极差超过 12。这个结果否定了严格整数倍复制。本次因此同时比较自适应格距和直接缩小。

## 两项优先对照的设计依据

### 一　让一段动作可选、可改、可复验

**先分清画了什么和怎样播放。** [art_motion.py](../../tools/asset-pipelines/art_motion.py)保留原序、原帧号、去底帧和 24 fps 图集。[art_aseprite.py](../../tools/asset-pipelines/art_aseprite.py)从图集帧率累计取整，导入 APNG 时可保留变帧时长。[Aseprite 回导](../../tools/asset-pipelines/README.md#局部返修)已有标签、切片和逐帧时长。[像素审计](../../tools/asset-pipelines/audit_pixel_craft.d.mts)可查重复、突跳、闪烁和首尾变化。增量在于让这些步骤共用同一份动作选择，能从播放中的失误追到源稿。

| 环节 | 上游可取之处 | 本仓建议 |
| --- | --- | --- |
| 固定身体尺度 | [register_clip.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/register_clip.py#L1-L29) 记录输入变换并整段逆变换 | 母稿记下身体参照、朝向、脚底和握点。跳跃向上留白，挥击向侧面扩框。保留蹲伏与腾空，不能逐帧按包围盒拉回同高。 |
| 跑步 | [gait_loop.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/gait_loop.py#L1524-L1564) 估算近地像素相对身体的位移，另查半周期和左右腿交替 | 候选附地线、腿部放大、首尾叠影与置信度。衣摆遮脚、拖地武器或没有完整循环时允许不给结论。游戏中可按碰撞后实际行走距离推进步态，撞墙停止，瞬移不累计。 |
| 挥击 | [retime.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/retime.py#L510-L587) 保留关键姿态，分段重排时长。[播放函数](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/references/runtime/forge-runtime.mjs#L517-L614) 可向游戏的打击时刻对齐 | 创作者标出蓄力、接触、收势。游戏给出攻击生效窗口，表现层对齐。无标注时显示待定，不沿用默认百分比。挥空按招式时序播放，取消或受击中断听从规则。只有真实命中才播放命中特效。 |
| 局部返修 | [pixel_motion.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/pixel_motion.py#L488-L530) 标坏帧并交出重画清单。[painted_motion.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/painted_motion.py#L1-L60) 用临时色区分肢体，按前后姿态补画，可单独放大手部 | 已有连续片先以逐帧切片或标记截出手、握柄、钳口的相邻帧。缺标记时允许人工框选。用独立 Aseprite 层回贴，限定帧和范围。新画动作才试临时色，交付检查残色。原稿、选区外、未选帧及未要求变更的时长保持不变。 |

**最小落点**　延伸 `gk:art` 的离线审片与 Aseprite 导入。现有 `atlas.json` 继续描述原片，另存编辑选择，记录母稿和原片摘要、动作与方向、源帧到播放位置的映射、逐帧时长、循环、事件、锚点及返修层。动作源只存一份。导给编辑器和游戏的清单从同一份选择生成。只有图集时保留旧行为。不把上游整套格式加入 `core`。

[上游动作集](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/sprite_set.py#L1-L33)区分选稿、审稿和重做，[索引](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/shared/forge_index.py#L246-L297)把其他候选或窗口的旧包列作 `previousPackage`。本仓可沿用[选区预览与过期拒绝](../../tools/asset-pipelines/README.md#只改选区保留上轮选稿)的规则。改帧序、时长或补丁后，旧包可回看，不能充当当前交付。机器通过、代理审过、用户选中和实机通过分别记录。

### 二　把直出像素图还原成可编辑的 1× 母稿

[forge_pixelgrid.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/shared/forge_pixelgrid.py#L344-L415) 用边缘变化估算横纵格距和起点，按局部偏移修正网格，取格子内部颜色的中位数。[pixel_look.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/pixel_look.py#L1-L53) 把已定角色放在画面一侧作尺寸和笔触标尺，再在旁边画新角色或新朝向。对齐后可以只取变化部分。

建议在直出稿进入项目色板前增设可选的网格读取。输出原稿叠格、拟合把握、1× 候选及局部差异。明确网格的动画用同一格距和原点，避免逐帧重新估计。没有稳定格子的厚涂、平滑手绘和普通 H3 原片继续原流程。已有 1× 手修图直接保留。对齐失败要能退回原图，不默认补眼、替头、腐蚀轮廓或改身体比例。格点工整不能替代对像素造型的判断。

## 其他方法与采用条件

| 优先顺序 | 具体借鉴与落点 | 值得做时如何判断 |
| --- | --- | --- |
| 现在可用于审稿 | [场景风格指引](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/references/own-look.md) 把地点内容与画法分开。[跨代理试验](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/worlds-2026-12-24.md) 检查范例物件、灯光参数和措辞被照搬。 | 画风未定时，在同一小景里保留人物、入口和一次操作，改变轮廓、材质明暗、细节聚集区，按出场高度同看。把选中稿的画法记入 Visual Bible。让新会话做第二个地方，查是否误抄第一个地方的道具。不强制抽签、稿数或多轮确认。 |
| 有长批次时 | [调用台账](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmedia/scripts/media_ledger.py#L1-L15) 区分未发送、已发送但结果未知和明确失败。旧版在执行返回后才落盘。 | [art_comfy.py](../../tools/asset-pipelines/art_comfy.py) 在提交前分配任务号，[art_jobs.py](../../tools/asset-pipelines/art_jobs.py) 保存尝试记录。先查历史和队列再恢复，未知状态不自动重复提交。 |
| 有俯视关卡时 | [top_down.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/top_down.py#L1-L37) 先画地形规划，再分别画地面和摆件。[forge_nav.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/shared/forge_nav.py#L1-L66) 让碰撞、路线检查与预览复用阻挡数据。 | 在[二维地图编辑](../../packages/plugin-selector/README.md#连续指令与地图编辑)的预览上比较改动前后。使用游戏给的脚印、碰撞与交互距离，检查移摊后窄路、柜台后互动点、出口。只换树冠不能改通行。可视化叠图另查画面与碰撞错位。俯视寻路结论不外推到跳跃。 |
| 有多向或可破坏物件时 | [solid_forms.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/solid_forms.py#L1-L37) 给几何体的正交视图上色，由同一几何派生多方向、法线和碎片。[eight_ways.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/eight_ways.py#L1-L43) 让关节模型控制姿势。 | 先用已有分件几何试一个非对称推车，查背面、轮轴、灯位和拆件断口。单侧持械角色需独立方向或显式修正。几何决定表面朝向，画上去的铆钉不会自动有浮雕。已有 Pixel B 和 Pixel World 各自保留。 |

**暂不引入**　上游五个技能依赖相对目录。直接安装会并存两套出图与导出入口。`pxl`、Codixel、Aseprite、PixelFX、[分层二维场景](retro-diffusion-workflow-integration.md#546-分层像素场景制作)与[实时世界](../../packages/plugin-pixel-world/README.md)已覆盖大量基础制作。浏览器演示可借鉴从同一入口操作和录像的方式。游戏沿用既有固定步、回放和发布体系。跨引擎导出、透明视频合成与 Blender 烘焙等到明确目标项目需要再评估。

## 离线对照与项目验收口径

离线对照结果见上方五批交付。以下保留原始基准和实机验收范围。历史试片只用于本地对照，不随 SDK 分发。

| 对照 | 现有基准 | 观察项与反例 |
| --- | --- | --- |
| 跑步与挥击 | [原片取帧](../../.local/hd-pixel/h3-pilot/provenance.json)中跑步第 34–51 帧、挥击人工选出的 28 帧。此文件从 1 编号，工具内部从 0 编号。 | 同一原片分别看原选和新候选，目标大小下先看原速，再查首尾和支撑期足底相对地面位移。对照半步误选、腾空、特意停顿。挥击只改接触时间，核对帧序和总时长，不能把运动峰值当命中。 |
| 定点返修 | [已有返修记录](../../.local/hd-pixel/ase-trial/evidence.json)的跑步成片第 15 帧扳手，18 帧合计 750 ms。 | 隐去答案，先看能否把钳口问题排入待审，再单测指定区域返修。回读原层、其余 17 帧、框外像素、标签和时长。用有意挥动弧线、单帧靴尖和围巾作误报对照。改选片段后旧补丁须重新核对。 |
| 网格还原 | [直出留档](../../.local/hd-pixel/direct-pilot/record.json)的 B1、B2 与现有同高缩图。另取已知 1× 的自有精灵作可逆对照。 | 对已知整数放大样本逐像素比回原图。对直出稿统一出场高度和色板条件，盲看眼睛、镜片和钳口负形，记错格、修图耗时与弃稿原因。无格手绘不能被强制吸附。 |
| 实机交接 | 仅在目标游戏确定后复用[事件与逐帧几何](../PLAY_EVIDENCE.md#目标事件与逐帧几何)。 | 从正常入口做变速、撞墙、转身、出招命中、挥空和中断。对齐实际投影后的脚底、握点、武器端点与战斗事件。换画稿前后同输入的规则结果保持一致。 |

**项目决策条件**　分别记录原速偏好、误报与漏报、实际修帧数、人工分钟、额外生成次数及回读差异。只改善统计却损伤轮廓或时序就停用该自动处理。审片有用但自动判别不可靠时，保留人工定位与可回放编辑。正式项目是否默认启用自动处理，取决于该项目的同质量清稿对照。

## 证据与许可边界

- [上游 0.4 复盘](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/validation-2026-10-06.md)在同批 42 个候选上重调质检后，24 个好稿未被误拒，18 个坏稿仍漏过 9 个，包含重复或变形的剑。这是同批校准结果。没有独立样本的泛化结论。
- [1.1 试验](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/validation-2026-12-27.md)记录了手脱柄、三只手、比例和格距错误。[已知限制](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/known-limitations.md)说明坏帧修复贯通案例仅一次挥击，多数导出仅检查解析，真机、模型和画风覆盖有限。页面自动走通不足以证明好玩或攻击可读。
- [代码许可 MIT](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/LICENSE)。此前九批借鉴方法，后续多数采样改编自 1.2.1，已在 `art_backdrop_majority.py` 保留来源、版权和许可声明。[第三方说明](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/THIRD_PARTY_NOTICES.md)将 pixelfx 列为外部可选项，另有字体例外。模型条款、输入和产物使用权逐项核实。
