# Asset Pipelines

跨项目通用的离线 Python 资产构建、去缝合与质量审校脚本，无任何特定游戏硬编码，全部通过 CLI 参数驱动（仅依赖 Pillow）：

## 1. Visual Bible 单一事实源编译器 (`compile_visual_bible.py`) + 3 套视觉母版 (`presets/`)

校验 `visual-bible.json`（兼容 v1/v2），一键编译出 DOM/UI CSS 变量（`theme.tokens.css`）、Pixi/Canvas 强类型常量（`themeTokens.ts`）以及资产重映射调色盘（`compiled.palette.json`）：

```bash
python tools/asset-pipelines/compile_visual_bible.py \
  --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json \
  --out-css src/ui/theme.tokens.css \
  --out-ts src/visual/themeTokens.ts \
  --out-palette art/compiled.palette.json
```

## 2. 四步 2D 资产去缝合与统一管线 (`unify_2d_assets.py`)

对来自 Kenney / itch.io / Game-icons / AI 生图的异源 PNG 自动执行：① 透明毛边硬裁与紧裁；② 整数 PPU 最近邻缩放与锚点对齐；③ OKLab 感知色距重映射与 60-30-10 背景降饱和；④ 可选 1px 轮廓、单体白闪受击贴图与接触阴影生成：

```bash
python tools/asset-pipelines/unify_2d_assets.py \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --input art/raw/hero.png \
  --out src/assets/sprites/hero.png \
  --role actor \
  --target-size 32 \
  --outline-color "#0e1118" \
  --emit-hitflash src/assets/sprites/hero_flash.png \
  --emit-shadow src/assets/sprites/hero_shadow.png
```

## 3. 索引调色盘像素图集构建 (`build_indexed_atlas.py`)

默认采用 **OKLab 感知色距**（可选 `--color-space rgb`、`--dither bayer2`、`--outline-color`）将原始动画帧吸附至语义调色盘、水平重心稳像、紧裁打包图集并输出兼容 `@game-kit/plugin-pixel-stage` `loadIndexedSpriteAtlas()` 的 TS 清单：

```bash
python tools/asset-pipelines/build_indexed_atlas.py \
  --spec art/atlas.spec.json \
  --raw-dir art/raw \
  --out-png src/sprites/units-px.png \
  --out-manifest src/sprites/unitsPxManifest.ts
```

## 4. CC0 音频采集与响度标准化 (`import_cc0_audio.py`)

从 JSON 注册表拉取 Kenney / OpenGameArt 的 CC0 音频，自动转单声道、重采样、去头尾静音或做无缝循环交叉淡化、按总线目标 RMS/峰值归一化、输出 `.aud`、生成 `LICENSES.txt` 与候选试听 `manifest.json`：

```bash
python tools/asset-pipelines/import_cc0_audio.py \
  --registry scripts/audio/audio_sources.json \
  --out-dir src/ui/assets/audio \
  --candidates-dir scripts/audio/candidates/audio \
  --cache-dir .local/audio-cache \
  --game-name "My Next Game"
```

## 5. 多分辨率 Windows 图标打包 (`build_icon.py`)

```bash
python tools/asset-pipelines/build_icon.py \
  --src art/emblem.png \
  --out build/icon.ico \
  --bg "#050609" \
  --resample nearest
```

## 6. 资产清单与视觉可读性 / VLM 审校 (`validate_asset_manifest.py` / `audit_visual_readability.py` / `build_vlm_rubric_pack.py`)

```bash
python tools/asset-pipelines/validate_asset_manifest.py --manifest assets/asset-provenance.json --check-pixels
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --bible visual-bible.json
python tools/asset-pipelines/audit_visual_readability.py --mode pixel-frame --image live-shot.png --bible visual-bible.json --pixel-scale 2
python tools/asset-pipelines/build_vlm_rubric_pack.py --mode pack --game my-game --frames frame.png --out rubric-pack.json
```

## 7. 色相偏移索引像素骨架图集引擎 (`pixel_forge.py`)

跨游戏可复用的确定性 HD-Pixel 像素精灵与图集生产引擎（仅依赖 Pillow）：提供色相偏移材质色带（`PixelPalette`）、2D 骨架局部变换画布（`PixelCanvas`、`axis`、`segment`、`blend`）、自动 1px 暗墨描边（`MaxFilter(3)`）、自动受击白闪伴生图集与强类型 TS 清单打包（`pack_indexed_atlas`），彻底替代粗糙 Canvas 几何占位符。

## 8. 程序化像素特效资产库与双通道烘焙管线 (`pixelfx_cli.mjs` / `export_pixelfx.mjs`)

基于 MIT 净版 `patch-gg/pixelfx`（内置于 `packages/plugin-pixelfx/vendor/`，已剔除非 MIT 字体目录 `gallery/fonts/`，由 `scripts/sync-pixelfx.mjs` 固定 SHA 同步），提供 244 个跨品类程序化像素特效的检索、Visual Bible 自动改色预览、门禁校验与双通道图集烘焙（零外部依赖，仅需 Node ≥ 22）：

```bash
# 检索现成特效与预览接触表（输出到 .local/pixelfx-records/，不污染 Git）
npm run pixelfx:list -- frost
npm run pixelfx:render -- ice/frost-nova --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json --ramp fx_teal

# 离线烘焙双通道图集（color.png + light.png + manifest.ts + 自动登记 asset-provenance.json）
npm run pixelfx:export -- --id ice/frost-nova \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json --ramp fx_teal \
  --out-dir games/my-game/src/assets/vfx \
  --provenance games/my-game/assets/asset-provenance.json

# 新建单游戏定制特效并执行自动质检门禁（越界 / 空尾帧 / 循环接缝 / 随机性 / <2ms 帧预算）
npm run pixelfx:new -- ember-slash --game my-game
npm run pixelfx:check -- games/my-game/art/pixelfx/ember-slash.js
```

> 运行时若需实时动态角度/换色/前后夹层渲染，可挂载可选插件 `@game-kit/plugin-pixelfx`（配合 `@game-kit/plugin-pixel-stage` 与 `@game-kit/plugin-feel`）。详细制作方法见 `.agents/skills/pixelfx/SKILL.md`。

## 9. 声明式像素画 DSL 与像素工艺定量门禁 (`pxl_cli.mjs` / `audit_pixel_craft.mjs`)

基于 MIT 净版 `crsolver/claude-pxl`（`tools/asset-pipelines/vendor/pxl/`，剔除画廊媒体）与 `mankidev/codixel` 核心（`tools/asset-pipelines/vendor/codixel/core/pixel.js`，剔除 71 MB 演示图），由 `scripts/sync-pixel-tools.mjs` 固定 SHA 同步，零外部依赖（Node ≥ 22.18）：

```bash
# 1. 从 Visual Bible 生成 pxl 原生色板与色带（避免默认 pico8 破坏全作色系）
npm run pxl:init-palette -- \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --out games/my-game/art/palette.px.js

# 2. 编译 .px.js/.px.ts（1x PNG + _n.png 法线图 + 图集 JSON + 溯源清单；放大预览自动隔离至 .local/pxl-previews/）
npm run pxl:build -- games/my-game/art/props.px.js \
  --out games/my-game/src/assets/sprites \
  --provenance games/my-game/assets/asset-provenance.json

# 低 Token 字符标尺微调与实时浏览器绘画回放
npm run pxl:ascii -- games/my-game/art/props.px.js slime
npm run pxl:serve -- games/my-game/art/props.px.js

# 3. 像素工艺定量门禁（codixel + pixelcore 蒸馏指标：剪影毛刺/细条/空洞、specks/ditherField 脏点、整帧场景构图、动画防沸腾/PULSE/突跳、孪生复制去重）
npm run pixel:audit -- games/my-game/src/assets/sprites/sprites/slime.png --check-specks
npm run pixel:audit -- games/my-game/art/scene.png --mode scene
npm run pixel:audit -- games/my-game/src/assets/sprites/anims/walk.png --frames 6 --max-frame-delta 0.35 --check-mover
npm run pixel:audit -- --mode twins games/my-game/src/assets/sprites/rock_a.png games/my-game/src/assets/sprites/rock_b.png
```

> 复杂有机生物/Boss 参考图转像素、`P.Rig` 蒙皮骨骼/`ownerMap`/`P.bend` 脊柱弯曲与写实自然材质可直接导入 `tools/asset-pipelines/vendor/codixel/core/pixel.js`。完整决策路由与工作流见 `.agents/skills/pixel-art/SKILL.md`。
