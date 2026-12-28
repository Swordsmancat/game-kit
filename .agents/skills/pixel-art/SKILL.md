---
name: pixel-art
description: >-
  Author, convert, rig, animate, audit, and export commercial-grade pixel art assets
  (sprites, icons, items, tilesets, props, characters, creatures, bosses, multi-layer
  scenes, and tangent-space normal maps) in `game-kit` using the bundled MIT-clean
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

## 按资产选制作工具

**三维源先选运行时**。只需固定角度透明素材时，用 `npm run pixel:b`（仓外 `npm run gk:pixel-b`）离线导出匹配的 Sculta GLB 与材质配方，示例为月叶书店。若需要绕行看背面、跨物体投影或可编辑三维地形，选择 `@game-kit/plugin-pixel-world`（Three.js / WebGL 2）。在框架根目录运行 `npm run pixel:world` 看可操作样例，`npm run verify:pixel-world` 复核。接入见框架 `packages/plugin-pixel-world/README.md`。不要给固定二维舞台强加三维依赖，不能把 B 的成品再次当作未受光底色。

本机 ComfyUI 参考图增强、批处理和 H3Anim 动作候选见 [local-art](../local-art/SKILL.md)。先看目标尺寸，再决定哪些细节需要格点修整。

| 要做的资产 | 首选轨道 | 原因与工具 |
| --- | --- | --- |
| 固定机位街景、室内陈设、等距建筑群，需要昼夜、换件、表面遮挡或分层手修 | **轨道 A · `pxl scene` + Codixel** | 先用材质角色画分件，再按锚点放置。由遮挡顺序生成受影面与可见水面，整景、单件和遮罩同机位对照，交付可编辑的 Aseprite 工程。 |
| 道具、图标、装备、地块/Tileset、建筑、小/中尺寸角色（≤64px）、普通多层场景、切线空间法线图（`_n.png`） | **轨道 A：`pxl` DSL** | `.px.js` 声明式复用（`mx` 镜像、自动描边、`base+swap`、`_parts`、`tilemap`/`scatter`、补丁帧 `anim`）、低 Token `pxl ascii` 坐标调试与 `pxl serve` 实时监工 |
| **UI 器物资产**（九宫格边框、按钮常态/悬停/按下、16×16 或 24×24 像素货币/造物图标、进度条槽、木牌/玉简角标） | **轨道 A：`pxl` DSL + `compile_visual_bible.py`** | 用 `.px.js` 绘制真实九宫格像素框（标注不可拉伸四角 `slice_px`）与配套图标，严禁在像素游戏里回退到纯 CSS `1px solid` 盒子或 Unicode 字符图标。**整数倍率对齐**：`ui_chrome.frame_scale` 须与点阵字缩放一致（如 12px 字库按 24px 渲染时设 `frame_scale: 2`，避免 1× 极细边框 mixel） |
| **高精手绘感大场景 / 透明天空多层景深 / 英雄级有机地标**（对标 *Eastward*、*Dave the Diver*、*The Last Night* 质感） | **轨道 D：高精/AI 母图 + `forge_hd_pixel.py`（`npm run pixel:forge-hd` / `gk:forge-pixel`）** | 切勿硬用 `.px.js` 手敲数百行代码去拼复杂山水/重檐古建/繁茂古树。用统一色调品红底（`#FF00FF`）母图走 `forge_hd_pixel.py` 一步完成暖色安全抠图、LANCZOS 下采样再硬二值化、可选 OKLab 统一色板、自动烘焙切线空间 `_n.png` 与暖/冷光 `_emissive.png` 三通道，再进 `pixel-stage` 做 2D 实时受光 |
| **精细主角/Boss 逐帧动画与人工精修像素资产**（Aseprite + Retro Diffusion 本地插件 / 本地 ComfyUI 出图后精修） | **轨道 E：Aseprite 桥接（`npm run aseprite:palette` + `npm run aseprite:sync`）** | 先从 `visual-bible.json` 导出 `.gpl` 色板载入 Aseprite 锁色创作/手修；保存 `.aseprite` 后由 `sync_aseprite.py` 调用本机 `Aseprite -b` 批量导出条带、保留 Tags/Slices/帧时长，自动烘焙 `_n.png` / `_emissive.png` / `_flash.png`、生成 TS 清单并执行 `pixel:audit` |
| 复杂有机生物/Boss/精细人物（有参考图或概念图）、多部件拼接、2D 关节蒙皮动画、龙/蛇/尾/披风脊柱扭动、写实山石/分枝树/水倒影/切面宝石 | **轨道 B：`codixel` Core** | AI 凭空写代码画复杂生物易崩坏；用 `removeBg` + 全尺寸 `quantize` + `mode: true` 保住 1px 细节，用 `P.Rig`/`ownerMap`/`ruler` 与 `P.bend`/`wave` 做骨骼动画 |
| 程序绘制的关节、软体或机械构件，需要逐帧重绘和跟随身体的握点、喷口 | **轨道 C · `pixel_forge.py`** | 原生索引画布、局部骨骼变换、自动白闪图与[命名附着点](../../../tools/asset-pipelines/README.md#7-色相偏移索引像素骨架图集引擎-pixel_forgepy) |
| 火焰、爆炸、斩击、光束、护盾、受击特效、天气、拾取闪光、转场、角色出招顿帧 | **转交 `pixelfx` 技能** | 禁止使用 `codixel` 旧特效模块；统一使用 `.agents/skills/pixelfx/SKILL.md` 的 244 双缓冲（`color`/`light`）特效库 |

## 按交付范围取证

- **单体**。先看目标尺寸的形状、用色和关键姿态，预览放在 `.local/pxl-previews/` 或 `.local/codixel-previews/`。核对来源与许可。只交素材时列出实际看过的动作和帧，单张母图只能证明该帧。
- **动画**。固定支撑点，给蓄力、接触、回弹和收势不同姿态。逐帧交付裁剪原点和握点、触须尖或喷口。用舞台实际变换复看朝向、移动、受击与中断，检查循环接缝和离体时刻。图集按动作和播放顺序还原成条带再查，不能把紧排图集当等宽条带。
- **同屏**。沿用已认可的基准，先在真实背景、光照、HUD 和正常镜头下合一个代表片段。主笔核对比例、轮廓、细节密度、材质和主次后再扩量。真实页面包含 DOM。动态反馈另看原速和反例。检查看[像素审稿](./references/pixel-critique.md#6-按实际渲染内容验收)。缺底图、元数据、实机或目检时明确未覆盖项，继续能独立完成的工作。

## 色板与光照

**方案 B 离线建筑改色 / 布光，默认由 AI 调，不要求用户去调色板猜参数。** 直接理解用户的自然语言或调色台复制的改稿单；这是 `pixel:b`，不是上文的 Codixel 轨道 B。仓外命令换成 `gk:pixel-b`。始终沿用给定的 `--model`、`--recipe`、`--look`。收到改稿单里的完整 JSON 就保存到本轮独立目录作 `--look`，不要回到默认图。

1. `npm run --silent pixel:b -- --inspect` 读实际可见部件 ID、位置、材质、日夜主色、当前受光及局部参数。明确目标、要保留的部件和时段，不按色号猜对象。
2. 写小改稿单 `{"variants":[{"id":"clay","title":"陶红瓦","parts":{"roof":{"tint":"#b85842","amount":0.9},"windows":{"night":{"brightness":1.1}}},"protect":["foliage","books"]}]}`。可按目标调 `brightness/saturation/contrast`（倍率 0–2）；`tint` 保明暗，`amount` 为 0–1；`day/night` 仅覆盖该时段；`lighting` 的 `sun/shadow/lamps/windows` 为全局 0–2，别用全局改局部。`protect` 发生实际改动就报错，不能为了通过擅自删保护目标。明确要求给一稿就只交一稿，方向开放可做两三个有实质区别的版本。
3. `npm run --silent pixel:b -- --edits <改稿单.json> --out <新目录>`。看 `compare.png`、目标尺寸透明图和返回的 `changes`（四帧按部件统计），核查未要求的部件、时段没有变化；不以像素数量判断审美。交付可直看的图、`review.json` 和选稿目录的 `look.json`，说明实际改变与保留项。用户说「第二版再亮一点」就用该稿 `--look` 再改，未确认不替换原资产。

需要交互查看时 `npm run pixel:studio -- --review <review.json>`（仓外 `gk:pixel-studio`）。Pixel World 仍可手调，实时配方用 `applyPixelWorldLook(world.lighting, look)`。两类配方不可混用，不能拿网页草稿当源文件。见 `tools/asset-pipelines/README.md` 的「方案 B 由 AI 改稿」。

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
