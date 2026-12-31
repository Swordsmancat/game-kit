---
name: pixel-art
description: >-
  Author, convert, rig, animate, audit, and export commercial-grade pixel art assets
  (sprites, icons, items, tilesets, props, characters, creatures, bosses, multi-layer
  scenes, and tangent-space normal maps). Select or reassess Pixel Stage and Pixel
  World for new pixel games and full visual overhauls, including fixed cameras.
  Asset tools in `game-kit` include the bundled MIT-clean
  `pxl` DSL (`crsolver/claude-pxl`), `codixel` core (`mankidev/codixel`), and
  `pixel_forge.py`. Use ONLY when a project is locked to a pixel or HD-Pixel art style.
  For pixel VFX, spells, impacts, and hit-stop acts, use the `pixelfx` skill instead.
license: MIT (integrates crsolver/claude-pxl & mankidev/codixel core under MIT)
compatibility: Node >= 22.18 (zero external JS deps); Python + Pillow optional for `pixel_forge.py` / `validate_asset_manifest.py`.
---

# pixel-art · `game-kit` 商业级像素美术生产工作流

已定像素 / HD-Pixel 画风的单体资产直接选制作工具。整作画风、场景拼合或 UI 先回 [game-design 美术统筹](../game-design/references/art-direction.md)与[整屏 UI](../game-design/references/art-ui.md)。招式配合按[制作交接](../game-design/references/production.md#写给制作者的交接)对齐姿态、事件和逐帧附着点，像素特效交 [pixelfx](../pixelfx/SKILL.md)。

- **轨道 A · 声明式代码像素 DSL（`pxl`）** → [pxl-dsl.md](./references/pxl-dsl.md)
- **可改稿的分层场景 · `pxl scene`** → [材质、落点、接触阴影、水面与分层交付](./references/pxl-dsl.md#5-分层场景与改稿)
- **轨道 A 进阶 · 法线图（`_n.png`）与烘焙光照边界** → [pxl-lighting-normals.md](./references/pxl-lighting-normals.md)（仅在需要浮雕法线或静态烘焙场景时阅读）
- **轨道 B · 参考图转像素、2D 骨骼/脊柱动画与写实自然材质（`codixel`）** → [codixel-ref-and-rig.md](./references/codixel-ref-and-rig.md)
- **审稿与反 AI 像素套路（通用）** → [pixel-critique.md](./references/pixel-critique.md)（多输入权威、24px 角色/脚底对比线、闪火焰不闪灯光与失误直修表）

**画面反复优化。** 「像素感不够」「继续优化渲染」先[从参考选改法](../game-design/references/art-tech-review.md#从参考选改法)，即使没有指定作品也主动找可比参考。正常尺寸仍看不出收益时，先[决定是否换方向](../game-design/references/art-tech-review.md#什么时候换方向)。三维像素另看[画法实际用了哪些信息](./references/pixel-world.md#核对参考画法)。已定局部修图和纯性能任务按原目标处理。

## 场景选型

**新作或整体美术升级，出图前先读[何时重选](./references/pixel-world.md#何时重选)。** 保护用户认可的风格与镜头，把当前画法当作对照。固定俯视也可以用 Pixel World。按本作需要动态计算的关系选型，比较同一段操作，再[核对实际接入](./references/pixel-world.md#核对实际接入)。局部修图、单件导出和已定技术的制作沿用原工艺。

- **二维 · Pixel Stage**。精灵、分层视差、局部受光和遮罩能表达目标时，直接用手绘或现有图集。从模型预制建筑或环境分层可搭配 Pixel B 离线出图。`npm run pixel:b`（仓外 `npm run gk:pixel-b`）处理匹配的 Sculta GLB 与材质配方。已烘焙的成品不能再当作未受光底色。
- **三维 · Pixel World**。物体在不同高度互相投影、地形控制遮挡与水线、绕行看背面时，评估 `@game-kit/plugin-pixel-world`（Three.js / WebGL 2）。框架 `npm run pixel:world` 可看样景。水磨坊与第八批预设先核对项目实际版本。

## 新作同屏制作

横版角色、动作、环境或图标出自同一个世界时，先定一处能在 1× 认出的造型、一处低频留白和一个主光方向。先读[从母稿到同屏返修](../local-art/SKILL.md#从母稿到同屏返修)。新画稿优先用 `gk:art direction` 一次写出共享指令，生成大图后用 `master` 定高与保色、`idle` 锁脚错相、`backdrop` 控制取景和灯光、`dailies` 原速审片。只做一件可直接进对应环节。保持游戏原有密度和美术规范。

- 先想清楚从剪影上能辨认什么。举例，近手遮住扳机时，调整握姿露出空隙比再给枪管画一组高光有效。缩图吞色先查色板，先天没有手指分界就回母稿改形。不能靠把全图压成同样数量的颜色解决层次问题。
- 先在小图读角色、可走边、目标，再看局部材质。用远处最少的明暗组承托人物。限制强调色的面积与重复位置，控制人物身后的高光。保留一个能说出用途与来历的场景特征。避免角落装饰、反复轮廓光和平均铺满的纹理。
- 第一稿留全，不把自动输出直接当终稿。按「哪一帧哪一处看不清 → 哪层造成 → 最少动哪几笔 → 同站位再看」返修。动了装备或剪影重出受影响的姿态。审稿和实机验收分开记录。

### 三套同屏参考与实机复验

以下是框架试制中获认可的同屏稿，供观察构图和动作关系。前两张来自各自选定的角色与多数色采样背景，第三张截自原版战斗破甲帧。新作遵循自己的美术规范，不从参考图推断项目素材授权。

| 参考 | 先看原尺寸 | 动起来再查 |
| --- | --- | --- |
| [风谷](references/mill-reference.png) | 亮天空与草地之间，邮差耳尖、围巾和杖底是否分开 | 杖底固定，耳尖和围巾错相，地标不与头部相切 |
| [萤岩](references/cave-reference.png) | 暗部轮廓、提梁与掌心、暖灯与冷光 | 灯笼惯性、握点和局部反光，灯芯变化不带动灯罩闪色 |
| [潮钟断甲](references/tide-reference.png) | 锤头、破甲位置、脚线与负重 | 甲片离体、支撑转换、空刺与重砸，用[事件时钟](../pixelfx/SKILL.md#固定步与暂停)复看 |

1. 用 [local-art](../local-art/SKILL.md#从母稿到同屏返修) 固定母稿、裁剪原点和支撑期，出同屏稿与切换报告。技术检查不能判断手指是否包住握柄。
2. 分件动作可用 `@game-kit/plugin-pixel-stage/pure` 的 `cyclePixelPose`、`samplePixelPose`、`pixelJoint`、`pixelAnchor`。按帧共用握点和刀尖，脱落部件用释放瞬间的支点和 `pixelDebris`。镜像和缩放只做一次。按规则确认接触后才交给 [pixelfx](../pixelfx/SKILL.md#固定步与暂停)。
3. 使用含 `pixel-stage,pixelfx` 的新版仓外 SDK 时，`npm run gk:pixel-combat -- --init combat` 将双场景源码复制至新目录，`npm run dev -- combat` 运行。框架端按制作说明备好 Fusion Pixel 字库和许可。按 M 切场，空格暂停、句点单步、F/G/H 分别对照特效、分层、光照。看破甲前后、挥空和打断。交回 [game-design](../game-design/SKILL.md) 时注明哪些只在离线稿见过，哪些在正式入口复现过。

## 按资产选制作工具

**旧图统一画风，先比一件。** 在目标尺寸确认问题不在采样或遮挡。独立 PNG 可用 `gk:art plan` 查现有能力；已有改稿直接 `finish --candidates`，需要本机增强再走 [local-art](../local-art/SKILL.md) 的 `batch --pilot`。同一角色不要只看待机，把实际会接上的姿态和循环接缝交给 `continuity`。离线合成不称实机。已有成套母稿或动作图集沿用原管线，不要求另做一遍。

| 要做的资产 | 首选轨道 | 原因与工具 |
| --- | --- | --- |
| 固定机位街景、室内陈设、等距建筑群，需要昼夜、换件、表面遮挡或分层手修 | **轨道 A · `pxl scene` + Codixel** | 先用材质角色画分件，再按锚点放置。由遮挡顺序生成受影面与可见水面，整景、单件和遮罩同机位对照，交付可编辑的 Aseprite 工程。 |
| 直出图网格、去底切图、角色动作选帧与返修 | **`gk:art` 离线制作** | 见 `local-art` 的「现成素材与离线制作」。`grid` 查格距，`sheet` 查跨格，`matte` 查浅色误删，`chroma` 查局部闪色。`cut` 和 `repair` 保留选帧与原层，`pose` 看关键帧和握点。`set` 选稿后按项目规则用 `transitions` 复看切出、打断和回接。 |
| 多向分件、损坏组合、拼图与场景预检 | **`gk:art` 离线制作** | `turn` 出多向分件，`damage` 组合局部损坏稿，`tiles` 生成地块与查缝。`street` 验脚印与遮挡，`rooms` 验跨图通路，`stage` 验画幅、视差和角色站位。实际投影、碰撞与 HUD 仍需实机复查。 |
| 道具、图标、装备、地块/Tileset、建筑、小/中尺寸角色（≤64px）、普通多层场景、切线空间法线图（`_n.png`） | **轨道 A：`pxl` DSL** | `.px.js` 声明式复用（`mx` 镜像、自动描边、`base+swap`、`_parts`、`tilemap`/`scatter`、补丁帧 `anim`）、低 Token `pxl ascii` 坐标调试与 `pxl serve` 实时监工 |
| **UI 器物资产**（九宫格边框、按钮常态/悬停/按下、16×16 或 24×24 像素货币/造物图标、进度条槽、木牌/玉简角标） | **轨道 A：`pxl` DSL + `compile_visual_bible.py`** | 用 `.px.js` 绘制真实九宫格像素框（标注不可拉伸四角 `slice_px`）与配套图标，严禁在像素游戏里回退到纯 CSS `1px solid` 盒子或 Unicode 字符图标。**整数倍率对齐**：`ui_chrome.frame_scale` 须与点阵字缩放一致（如 12px 字库按 24px 渲染时设 `frame_scale: 2`，避免 1× 极细边框 mixel） |
| **高精手绘感大场景 / 透明天空多层景深 / 英雄级有机地标**（对标 *Eastward*、*Dave the Diver*、*The Last Night* 质感） | **轨道 D：高精/AI 母图 + `forge_hd_pixel.py`（`npm run pixel:forge-hd` / `gk:forge-pixel`）** | 切勿硬用 `.px.js` 手敲数百行代码去拼复杂山水/重檐古建/繁茂古树。用统一色调品红底（`#FF00FF`）母图走 `forge_hd_pixel.py` 一步完成暖色安全抠图、LANCZOS 下采样再硬二值化、可选 OKLab 统一色板、自动烘焙切线空间 `_n.png` 与暖/冷光 `_emissive.png` 三通道，再进 `pixel-stage` 做 2D 实时受光 |
| **精细主角/Boss 逐帧动画与人工精修像素资产**（Aseprite + Retro Diffusion 本地插件 / 本地 ComfyUI 出图后精修） | **轨道 E：Aseprite 桥接（`npm run aseprite:palette` + `npm run aseprite:sync`）** | 先从 `visual-bible.json` 导出 `.gpl` 色板载入 Aseprite 锁色创作/手修；保存 `.aseprite` 后由 `sync_aseprite.py` 调用本机 `Aseprite -b` 批量导出条带、保留 Tags/Slices/帧时长，自动烘焙 `_n.png` / `_emissive.png` / `_flash.png`、生成 TS 清单并执行 `pixel:audit` |
| 有概念图的角色、复杂有机生物、关节蒙皮与脊柱动画 | **轨道 B · `codixel` Core** | 大图转定高母稿先用 `master`。已有批准色板要比两种采样时用 `concept`，`retouch` 补眼神与羽片，改变剪影用 `--redraw`。骨骼动画用 `P.Rig`、`ownerMap`、`ruler` 和 `P.bend`、`wave`。 |
| 程序绘制的关节、软体或机械构件，需要逐帧重绘和跟随身体的握点、喷口 | **轨道 C · `pixel_forge.py`** | 原生索引画布、局部骨骼变换、自动白闪图与[命名附着点](../../../tools/asset-pipelines/README.md#7-色相偏移索引像素骨架图集引擎-pixel_forgepy) |
| 火焰、爆炸、斩击、光束、护盾、受击特效、天气、拾取闪光、转场、角色出招顿帧 | **转交 `pixelfx` 技能** | 禁止使用 `codixel` 旧特效模块；统一使用 `.agents/skills/pixelfx/SKILL.md` 的 244 双缓冲（`color`/`light`）特效库 |

## 按交付范围取证

- **单体**。先看目标尺寸的形状、用色和关键姿态，预览放在 `.local/pxl-previews/` 或 `.local/codixel-previews/`。核对来源与许可。只交素材时列出实际看过的动作和帧，单张母图只能证明该帧。
- **动画**。固定支撑点，给蓄力、接触、回弹和收势不同姿态。逐帧交付裁剪原点和握点、触须尖或喷口。用舞台实际变换复看朝向、移动、受击与中断，检查循环接缝和离体时刻。图集按动作和播放顺序还原成条带再查，不能把紧排图集当等宽条带。
- **同屏**。沿用已认可的基准，先在真实背景、光照、HUD 和正常镜头下合一个代表片段。主笔核对比例、轮廓、细节密度、材质和主次后再扩量。真实页面包含 DOM。动态反馈另看原速和反例。检查看[像素审稿](./references/pixel-critique.md#6-按实际渲染内容验收)。缺底图、元数据、实机或目检时明确未覆盖项，继续能独立完成的工作。

## 色板与光照

**已有分层，同一明度结构换环境色。** 用 `gk:art layers --example snow-kiln --out work/kiln` 试[灰度分层换色](../../../tools/asset-pipelines/README.md#灰度分层换色)。按实际远、中景分别给深浅色阶。两种同亮度材质需要异色时分层或遮罩，灯芯、演员、交互色和可走边留原彩。用 `layers --plan work/kiln/plan.json --out work/next` 重建，单看半透明边，再切原大看远近和落脚。换母稿同步检查灰度与遮罩。原图只有合成层时不能恢复被遮面。

**移动时发闪或滑动。** 用 `gk:art stability --example snow-kiln --out work/motion` 看[相邻帧诊断](../../../tools/asset-pipelines/README.md#运动稳定性与相邻帧)。实际序列用 `stability <帧目录或动画> --plan <方案.json> --out <新目录>`。给固定区、视差层与物件各自的对应关系，转镜要同点投影。排除预警、点火等有意变化，缺对应写未测。按后帧标点回原速检查，并复验正常动作没有被误改。

**方案 B 离线建筑改色 / 布光，默认由 AI 调，不要求用户去调色板猜参数。** 直接理解用户的自然语言或调色台复制的改稿单；这是 `pixel:b`，不是上文的 Codixel 轨道 B。仓外命令换成 `gk:pixel-b`。始终沿用给定的 `--model`、`--recipe`、`--look`。收到改稿单里的完整 JSON 就保存到本轮独立目录作 `--look`，不要回到默认图。

1. `npm run --silent pixel:b -- --inspect` 读实际可见部件 ID、位置、材质、日夜主色、当前受光及局部参数。明确目标、要保留的部件和时段，不按色号猜对象。
2. 写小改稿单 `{"variants":[{"id":"clay","title":"陶红瓦","parts":{"roof":{"tint":"#b85842","amount":0.9},"windows":{"night":{"brightness":1.1}}},"protect":["foliage","books"]}]}`。可按目标调 `brightness/saturation/contrast`（倍率 0–2）；`tint` 保明暗，`amount` 为 0–1；`day/night` 仅覆盖该时段；`lighting` 的 `sun/shadow/lamps/windows` 为全局 0–2，别用全局改局部。`protect` 发生实际改动就报错，不能为了通过擅自删保护目标。明确要求给一稿就只交一稿，方向开放可做两三个有实质区别的版本。
3. `npm run --silent pixel:b -- --edits <改稿单.json> --out <新目录>`。看 `compare.png`、目标尺寸透明图和返回的 `changes`（四帧按部件统计），核查未要求的部件、时段没有变化；不以像素数量判断审美。交付可直看的图、`review.json` 和选稿目录的 `look.json`，说明实际改变与保留项。用户说「第二版再亮一点」就用该稿 `--look` 再改，未确认不替换原资产。

**只改部件的一部分或限定时段时**，用仓库中支持选区的入口。保留改稿单的 `source`、`rule` 和完整起始 `--look`。参照 `tools/asset-pipelines/pixel-b/shop-select.json` 写 `pixel-b/edits-v2`，指定选区 `id/label/rule/style`，或参照 `shop-windows.json` 用 `scope` 限定部件和时段。先 `npm run pixel:b -- --select <改稿单.json> --out <预览新目录>`，核对两档昼夜、掩膜和候选。再沿用同一组输入，执行 `--edits <预览新目录>/selection.json --out <交付新目录>`。保留 v2 配方与报告。`STALE` 需重新预览并说明差异，空选区、重叠、越界或保护冲突要解决原因。不可删除保护项、降级版本、跨稿复用掩膜或扩大到整个部件来通过检查。见 `tools/asset-pipelines/README.md` 的「只改选区，保留上轮选稿」。

**局部夜灯**。需要书店或礼堂暖窗时，查 `--inspect` 的 `presets`。用 `pixel-b/edits-v2` 引用原样 `pixel-b/night-v1` 规则，`style:{}` 即启用该区画法。优先从 `tools/asset-pipelines/pixel-b/shop-night.json` 或配套标注的 `hall-night.json` 起稿。只调玻璃时参照 `night-glass.json`，从已选 `--look` 单改 `night-glass` 的 `style.night`，保留已有窗侧和入口落光。不改屋面、不用全局亮度代替。没有匹配的开口标注先报告，换模型须重新预览。

**原色板内改稿**。要求保留 64 色或已有色阶表时，用 `--look` 加 `--inspect` 读 `palette`、两档 `slots` 和 `ramps`。参照 `tools/asset-pipelines/pixel-b/night-ramps.json`，把命名选区的 `style.night.ramp` 写成原色号到目标色号的表，例如 `{"61":46}`。只写需要替换的色号，不按 RGB 扫全图。相同时段的自由调色若触发 `PALETTE`，报告冲突，保留其他区域和原稿。续改同一选区带齐需要保留的映射和其他时段。沿用预览、提交和重出流程，按建筑档核对用色与孤点。调色台「局部改稿 → 分区色阶」可复查或手调。

**独立橱窗与整店打烊**。钟表铺用 `pixel:b -- --clock --inspect` 或 `pixel:studio -- --clock`；仓外用相应 `gk:` 命令。按 `pixel-b/circuits-v1` 的 `power-*` 设 `style.night.power`，只改中窗颜色用 `glass-middle` 的 `style.night.ramp`。断电时保留玻璃样式，三窗全关不等于门灯关闭。先用同源 `--select`、`--edits`，再 `--look <选稿> --street --out <新目录>` 复查白天、黄昏、夜间和门廊遮挡。不要把书店或整条街的配方当作单窗配方。见 `tools/asset-pipelines/README.md` 的「末班灯街」。

需要交互查看时 `npm run pixel:studio -- --review <review.json>`（仓外 `gk:pixel-studio`）。两类配方不可混用，不能拿网页草稿当源文件。见 `tools/asset-pipelines/README.md` 的「方案 B 由 AI 改稿」和「局部夜灯」。

**已选二维分层的固定机位动态场景**。需要水面、灯影、花木或天气时，先看 `tools/asset-pipelines/README.md` 的「固定机位动态场景」。`npm run pixel:b -- --environment bridge --init <项目新目录>` 复制模型、材质和 `source.json`。用 `--environment <source.json> --out <导出新目录>` 绘制，`npm run pixel:studio -- --environment <导出目录>/scene.json` 同刻看原版、仅水面和完整环境。仓外用 `gk:pixel-b`、`gk:pixel-studio`。只调整风力、水波、天气或开关灯时沿用分层，保存 `pixel-b/environment-look-v1`。游戏使用 `@game-kit/plugin-pixel-stage` 的 `loadPixelEnvironment`、`mountPixelEnvironment`。原尺寸看原速运动与实际遮挡。单张成图不含被遮住的底图，不能直接恢复整套分层。

**局部移动场景物件**。沿用所选版本的 `project/source.json` 或原项目源，用 `--environment <source.json> --inspect` 核对 `revision`。按调色台的 `pixel-b/environment-edits-v1` 改稿单保留 `base`、目标 `id` 和 `protect`，只改 `changes` 中的 `at`。投影坐标按每米 16 格，和原生像素分开。带同一场景源执行 `--select <改稿单> --out <预览新目录>`，调色台可将 `original/scene.json` 和 `scene.json` 同刻对照并查看差异。确认后以相同输入执行 `--edits <预览目录>/selection.json --out <交付新目录>`。`STALE` 重新预览，`PROTECTED` 排查遮挡和关联落光，不能删除保护项。复用已有交付图和差分，不重复重绘。

**实时 W3 穿林日色**。`pixel:world` 的示例地址加 `?style=woodland`，调色台选「Pixel World → W3 穿林日色」。原版 `pixel-world/v1` 只用 `applyPixelWorldLook(world.lighting, look)`；`pixel-world/woodland-v1` 先 `validatePixelWoodlandLook(look)`，按 `packages/plugin-pixel-world/README.md` 启用 `woodland`，传入 `look.brassHighlight`，再应用 `look.lighting`。仅收铜环高光用 `world.woodland.setBrassHighlight` 调整 `woodlandTag.brassRing`，不换石拱、角色材质或降低全景亮度。改坡后重建地形并重种受影响的植被；同姿势与转镜分别检查，旧项目不要默认启用。

**林下追光**。`?style=passage` 或调色台「林下追光」查看 `pixel-world/woodland-v2`。使用 `validatePixelWoodlandLookV2` 校验，保留完整 `lighting`、`brassHighlight` 和独立的 `crownCutout`、`wideRing`。用 `createPixelCrownCutout` 的种植参数和世界坐标脚点、剑尖跟随角色；只处理树冠，不透实墙，不改太阳阴影。`createPixelSecondaryRing` 改日晷副环管径，不是调曝光。先按「穿枝」「回望」分别核对，再原速复看转镜。

**林间归火**。想要冷暗近林、雾中暖光与窄亮轮廓时，框架 `npm run pixel:world` 加 `?style=passage&look=ember` 或 `?style=pond&look=ember`。调色台 Pixel World 选「林间归火」。建世界时传 `woodland: {style:'ember'}`，人物衣装标 `woodlandTag.actor`，水面标 `woodlandTag.water`。有导出配方时先按林地或池塘版本校验，建世界时保留 `style` 和 `brassHighlight`，再应用 `lighting`。镜头另选，关掉运镜复看人物与背景能否分开。见[取景与画风](../game-design/references/art-direction.md#让视线跟着角色发现目标)。

以本作 `visual-bible.json` 管理材质色阶和关键预警色。可以按角色取子集，不要把各自独立量化的参考图直接拼在一起。换色无法修正视角和体积差异。轨道 A 先生成色板，在 `.px.js` 中 `include("./palette.px.js")`。轨道 B 用[共享色板示例](./references/codixel-ref-and-rig.md)或 `unify_2d_assets.py`。轨道 C 按同一规范构造 `PixelPalette`。

```bash
npm run pxl:init-palette -- --bible games/<game>/art/visual-bible.json --out games/<game>/art/palette.px.js
```

动态受光实体导出漫反射、所需法线和独立自发光层，避免叠加 `pxl lighting()` 烘焙光。静态远景或标题可烘焙。若使用 `litRamp` / `mixRamps`，核对本次实际生成的颜色与上限，确认保留警示色。基础像素检查使用主体色板，不能为迁就合成光照放宽所有资产检查。

## 标准闭环工作流

### 1. 轨道 A 快速闭环（`pxl` DSL）
```bash
# 局部增量编译单个资产（1x 产物进游戏目录，放大预览自动进 .local/pxl-previews/）
npm run pxl:build -- games/<game>/art/props.px.js \
  --only chest,potion \
  --out games/<game>/src/assets/sprites \
  --provenance games/<game>/assets/asset-provenance.json

# 低 Token 精确修像素（比看大图便宜且带 x/y 标尺）
npm run pxl:ascii -- games/<game>/art/props.px.js chest

# 可选：打开实时浏览器逐操作绘画回放器供人监工
npm run pxl:serve -- games/<game>/art/props.px.js
```
用 `read_file` 打开 `.local/pxl-previews/<stem>/<asset>.png`（同时核查 1× 原图与放大网格图），小步补丁迭代，直到轮廓、受光和结构清晰无多余噪点。

### 1.1 分层场景

在框架运行 `npm run pxl:scene -- --example tidemill`，外部游戏运行 `npm run gk:pxl -- scene --example tidemill`。加 `--init art/harbor` 可单独复制可改稿的原创源码。按[场景制作说明](./references/pxl-dsl.md#5-分层场景与改稿)制作本作场景，先在 `preview.html` 看原色和主次，再看光照。换件检查差异范围，移动灯具检查接触面与灯区是否跟随，单件回到场景核对被遮挡的边缘。手修源稿另存，保留可重建的配方。

### 2. 轨道 B 快速闭环（`codixel` Core）
在单游戏离线构建脚本（如 `games/<game>/scripts/build_boss.mjs`）中导入 `tools/asset-pipelines/vendor/codixel/core/pixel.js`：
- 优先沿用已有合法参考和认可画面。缺底图时可按造型与动作需要原创关键姿态或用轨道 C 重绘，先看原尺寸轮廓。
- **一步一图核查**：去底除边 → 像素化与色板统一 → `P.ruler` + `rig.ownerMap()` 权重图核查骨骼归属 → 帧表（含首尾对比与连续 4 帧）与 1× 原尺寸检查 → `P.pack` 导出正式图集并登记 `asset-provenance.json`。

### 3. 选用覆盖交付内容的检查
```bash
# 单精灵工艺审计（0 毛刺/细条/空洞 + 色带利用合理 + 无半透明毛边 + 可选 --check-specks 查脏点；植物/建筑可加 --role foliage|architecture 或 --max-holes）
npm run pixel:audit -- games/<game>/src/assets/sprites/sprites/chest.png --check-specks

# 整帧场景构图体检（specks <= 0.15% / ditherField <= 0.25% / largestFlat <= 2.5% / contrast / dead8 / hot）
npm run pixel:audit -- games/<game>/art/scene.png --mode scene

# 动画条带体检（防重复帧 / 防沸腾 / PULSE 闪屏 / LARGE_STEP 突跳 / FAINT_MOVER 伪运动）
npm run pixel:audit -- games/<game>/src/assets/sprites/anims/walk.png --frames 6 --max-frame-delta 0.35 --check-mover
npm run pixel:audit -- games/<game>/src/assets/sprites/anims/water.png --frames 8 --calm-loop

# 变体去重体检（防 AI 复制粘贴/镜像凑数，相似度 >= 0.88 即拦截）
npm run pixel:audit -- --mode twins games/<game>/src/assets/sprites/rock_a.png games/<game>/src/assets/sprites/rock_b.png

# 溯源与单体色板漂移门禁（轨道 B 必跑，防各精灵独立量化色偏）
python tools/asset-pipelines/validate_asset_manifest.py --manifest games/<game>/assets/asset-provenance.json
python tools/asset-pipelines/audit_visual_readability.py --mode sprite --image games/<game>/src/assets/sprites/hero.png --bible games/<game>/art/visual-bible.json

# 同屏项目按实际倍率检查。下例是 2× 的 HD-Pixel 同帧底图与最终合成
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image final.png --meta frame-meta.json --pixel-base base.png --pixel-scale 2 --bible games/<game>/art/visual-bible.json
```

单体毛刺或空洞核查原始格点。色数超预算查具体来源，不能据此判断用了哪种字体。动画突跳要看接触是否有意。按[工具说明](../../../tools/asset-pipelines/README.md)区分检查失败、未覆盖与需目检项。

## 上游同步说明
更新内置的 `claude-pxl` 或 `codixel` 净版工具时，始终使用 `npm run pixel-tools:sync`（白名单同步，自动拦截 71 MB `codixel/images/` 与 `claude-pxl/docs/gallery/`，并刷新 `UPSTREAM_PIN.json`）。
