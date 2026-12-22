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

本技能统筹框架内置的三条离线像素生产轨道与定量工艺门禁，覆盖除战斗 VFX 外的所有像素资产制作（VFX、魔法、斩击、天气、顿帧一律转交 `.agents/skills/pixelfx/SKILL.md`）。

- **轨道 A · 声明式代码像素 DSL（`pxl`）** → [pxl-dsl.md](./references/pxl-dsl.md)
- **轨道 A 进阶 · 法线图（`_n.png`）与烘焙光照边界** → [pxl-lighting-normals.md](./references/pxl-lighting-normals.md)（仅在需要浮雕法线或静态烘焙场景时阅读）
- **轨道 B · 参考图转像素、2D 骨骼/脊柱动画与写实自然材质（`codixel`）** → [codixel-ref-and-rig.md](./references/codixel-ref-and-rig.md)
- **审稿与反 AI 像素套路（通用）** → [pixel-critique.md](./references/pixel-critique.md)（多输入权威、24px 角色/脚底对比线、闪火焰不闪灯光与失误直修表）

## 先选轨道（按资产类型路由，不混用）

| 要做的资产 | 首选轨道 | 原因与工具 |
| --- | --- | --- |
| 道具、图标、装备、地块/Tileset、建筑、小/中尺寸角色（≤64px）、多层场景、切线空间法线图（`_n.png`） | **轨道 A：`pxl` DSL** | `.px.js` 声明式复用（`mx` 镜像、自动描边、`base+swap`、`_parts`、`tilemap`/`scatter`、补丁帧 `anim`）、低 Token `pxl ascii` 坐标调试与 `pxl serve` 实时监工 |
| 复杂有机生物/Boss/精细人物（有参考图或概念图）、多部件拼接、2D 关节蒙皮动画、龙/蛇/尾/披风脊柱扭动、写实山石/分枝树/水倒影/切面宝石 | **轨道 B：`codixel` Core** | AI 凭空写代码画复杂生物易崩坏；用 `removeBg` + 全尺寸 `quantize` + `mode: true` 保住 1px 细节，用 `P.Rig`/`ownerMap`/`ruler` 与 `P.bend`/`wave` 做骨骼动画 |
| 参数化 2D 矢量骨架逐帧重绘（需零位图旋转锯齿 + 自动伴生白闪受击图集 + Python 脚本管线） | **轨道 C：`pixel_forge.py`** | `tools/asset-pipelines/pixel_forge.py`（如 `slapblade` 资产脚本），原生索引画布局部骨骼变换 + `to_hitflash_rgba` |
| 火焰、爆炸、斩击、光束、护盾、受击特效、天气、拾取闪光、转场、角色出招顿帧 | **转交 `pixelfx` 技能** | 禁止使用 `codixel` 旧特效模块；统一使用 `.agents/skills/pixelfx/SKILL.md` 的 244 双缓冲（`color`/`light`）特效库 |

## 四条不可妥协的框架铁律

1. **画风一票否决**：仅限已锁定像素 / HD-Pixel 画风的项目；严禁给矢量、手绘或低模 3D 项目强塞像素图。
2. **先锁 `visual-bible.json` 单一色源**：严禁直接用 `pxl` 默认 `pico8` 或临场手填鲜艳糖果色。先编译本作色板：
   ```bash
   npm run pxl:init-palette -- \
     --bible games/<game>/art/visual-bible.json \
     --out games/<game>/art/palette.px.js
   ```
   并在 `.px.js` 首行 `include("./palette.px.js")`。
3. **动态实体防双重打光**：进入 `@game-kit/plugin-pixel-stage` 动态光照舞台的角色/道具，**严禁在 `pxl` 里开启烘焙 `lighting()`**（会污染漫反射色板并与实时 multiply 光照冲突）；应导出纯漫反射 + `_n.png` 法线 + 独立自发光层。烘焙 `lighting()` 仅用于纯静态标题图/远景背景。
4. **预览不污染仓库 + 溯源与定量门禁全绿**：
   - 所有放大预览图隔离输出至 `.local/pxl-previews/` 或 `.local/codixel-previews/`，**绝不提交进 Git**；
   - 必须通过 `npm run pixel:audit`（定量工艺门禁）与 `validate_asset_manifest.py`（溯源门禁），并最终在实时运行画面（`smoke.png` / 实机镜头）复验可读性。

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

### 2. 轨道 B 快速闭环（`codixel` Core）
在单游戏离线构建脚本（如 `games/<game>/scripts/build_boss.mjs`）中导入 `tools/asset-pipelines/vendor/codixel/core/pixel.js`：
- **复杂主体先问参考图**：如用户未提供参考图且主体为精细生物/人物，先询问是否提供参考图（或授权安全底图），无参考时则保持小尺寸简洁剪影；
- **一步一图核查**：去底除边 → 像素化与色板统一 → `P.ruler` + `rig.ownerMap()` 权重图核查骨骼归属 → 帧表（含首尾对比与连续 4 帧）与 1× 原尺寸检查 → `P.pack` 导出正式图集并登记 `asset-provenance.json`。

### 3. 统一交付门禁（所有轨道出图必跑）
```bash
# 单精灵工艺审计（0 毛刺/细条/空洞 + 色带利用合理 + 无半透明毛边 + 可选 --check-specks 查脏点）
npm run pixel:audit -- games/<game>/src/assets/sprites/sprites/chest.png --check-specks

# 整帧场景构图体检（specks <= 0.15% / ditherField <= 0.25% / largestFlat <= 2.5% / contrast / dead8 / hot）
npm run pixel:audit -- games/<game>/art/scene.png --mode scene

# 动画条带体检（防重复帧 / 防沸腾 / PULSE 闪屏 / LARGE_STEP 突跳 / FAINT_MOVER 伪运动）
npm run pixel:audit -- games/<game>/src/assets/sprites/anims/walk.png --frames 6 --max-frame-delta 0.35 --check-mover
npm run pixel:audit -- games/<game>/src/assets/sprites/anims/water.png --frames 8 --calm-loop

# 变体去重体检（防 AI 复制粘贴/镜像凑数，相似度 >= 0.88 即拦截）
npm run pixel:audit -- --mode twins games/<game>/src/assets/sprites/rock_a.png games/<game>/src/assets/sprites/rock_b.png

# 溯源与像素可读性总门禁
python tools/asset-pipelines/validate_asset_manifest.py --manifest games/<game>/assets/asset-provenance.json
```
门禁不通过时，按报错码定点修复（`SILHOUETTE_NUBS`/`HOLES` → `P.smoothEdge` 或修格点；`COLOR_BLOAT` → 检查是否误开烘焙/抗锯齿；`EXCESSIVE_FRAME_DELTA` → 降低纹理速度或增大帧数），修完复跑直到全绿。

## 上游同步说明
更新内置的 `claude-pxl` 或 `codixel` 净版工具时，始终使用 `npm run pixel-tools:sync`（白名单同步，自动拦截 71 MB `codixel/images/` 与 `claude-pxl/docs/gallery/`，并刷新 `UPSTREAM_PIN.json`）。
