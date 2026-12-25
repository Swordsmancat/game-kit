# Asset Pipelines

跨项目通用的离线 Python 资产构建、去缝合与质量审校脚本，无任何特定游戏硬编码，全部通过 CLI 参数驱动（仅依赖 Pillow）：

## 1. Visual Bible 单一事实源编译器 (`compile_visual_bible.py`) + 3 套视觉母版 (`presets/`)

校验 `visual-bible.json`（兼容 v1/v2），一键编译出 DOM/UI CSS 变量（`theme.tokens.css`）、Pixi/Canvas 强类型常量（`themeTokens.ts`）以及资产重映射调色盘（`compiled.palette.json`）：

带有 `ui_chrome.slice_px` 的 `pixel-9slice` 预设还会校验相对 PNG 的真实尺寸和四角边界，并将小图内联到 CSS/TS。四边使用具名字段 `top`、`right`、`bottom`、`left`，生成的 CSS 顺序固定为上、右、下、左。可用 `--check` 检查已有产物是否因主题或纹理变化而过期：

```bash
python tools/asset-pipelines/compile_visual_bible.py \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --out-css src/ui/theme.tokens.css --out-ts src/visual/themeTokens.ts \
  --out-palette art/compiled.palette.json --check
```

```bash
python tools/asset-pipelines/compile_visual_bible.py \
  --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json \
  --out-css src/ui/theme.tokens.css \
  --out-ts src/visual/themeTokens.ts \
  --out-palette art/compiled.palette.json
```

## 2. 按精灵工艺准备和检查 PNG

`style_anchor.sprite_mode` 与 UI 框、镜头、物理空间相互独立。每个预设已显式选择。单图用 `--sprite-mode smooth|pixel` 覆盖；`--batch` 列表单项 `spriteMode` 优先于命令行。混合项目在来源清单的 `importParams.spriteMode` 留下同一选择，供 `--check-pixels` 使用。编译后的调色盘用 `spriteMode` 传递显式选择。旧规范没有此字段但声明 `max_alpha_fringe_ratio` 或 `max_palette_drift_ratio` 时沿用像素工艺；两者都没有则保留画布和原色。单独审图且未提供规范时保留原来的硬边检查，审手绘图请明确指定 `--sprite-mode smooth`。

**手绘、纸片和矢量导出**：`smooth` 不裁透明边、不锁色、不降背景饱和度。按原图保留画布与半透明度（白闪也保留）；指定 `--target-size` 才以完整画布等比缩放到正方形内，用 Lanczos 滤波。动画帧要共享原始画布和支点。原图尺寸不同先在创作工具对齐，不能指望批量缩放自行稳像。逐图检查空图、锚点及提供的碰撞面积比，未用的像素色偏与毛边指标为 `null`，不是测得零误差。再用深浅背景和连续实机复查轮廓。

```bash
python tools/asset-pipelines/unify_2d_assets.py --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json --input art/raw/courier.png --out src/assets/courier.png
python tools/asset-pipelines/audit_visual_readability.py --mode sprite --image src/assets/courier.png --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json
```

外部 SDK 用 `npm run gk:prepare-sprite -- ...` 和 `npm run gk:audit-visual -- ...`，换成本项目规范路径。默认 DOM 巡检加 `--require-theme`，按项目字库要求加 `--forbid-system-fonts`；像素 UI 才用 `--pixel`。仅有 DOM 采样不代表游戏画布已验。

**锁色像素精灵**：`pixel` 执行硬 Alpha 清理、紧裁、最近邻缩放（放大取整数倍）、锚点对齐和 OKLab 角色色板重映射；可选轮廓、白闪、接触阴影。索引图集是独立的像素专用步骤，不要接在手绘流程后面。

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
# 完整画面的对比度、背景、空白与遮挡
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --bible visual-bible.json
# 纯像素整屏，示例中实际放大 2 倍，场景含 HUD
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --require-hud --bible compiled.palette.json --pixel-scale 2
# HD-Pixel 另提供同一时刻、同一相机、同一尺寸的像素主体底图
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --require-hud --pixel-base base.png --pixel-scale 2 --bible visual-bible.json
# 分数缩放或只验合成画面时，可单独排除留边
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image live-shot.png --meta frame-meta.json --pixel-viewport 12 6 960 540
# 仅审计像素图，示例为带留边的 3 倍视口
python tools/asset-pipelines/audit_visual_readability.py --mode pixel-frame --image live-shot.png --bible visual-bible.json --pixel-scale 3 --pixel-viewport 12 6 960 540
python tools/asset-pipelines/build_vlm_rubric_pack.py --mode pack --game my-game --frames frame.png --out rubric-pack.json
```

- `frame-meta.json` 的 `viewport` 和框均用同一坐标系。脚本按实际截图换算像素。提供 `entities` 中可见的 `player`、`enemy`、`projectile` 或 `pickup` 的 `id`、`role`、`bbox`，并提供 `hud` 中的 `id`、`bbox`。框使用 `x,y,width,height`。只有 `stage`、缺框或视口比例不匹配时无法确认覆盖，报告失败。确实没有 HUD 时显式传 `hud: []`，有界面时加 `--require-hud`。核对主体数量和同帧时刻仍需场景证据。
- `--pixel-viewport X Y W H` 使用截图物理像素，合成帧和同尺寸底图共用。亮度方差、背景饱和度、主体和周围对比度只取有效区域。元数据仍相对整页填写，勿减去留边或重复乘设备像素比。贴边实体按可见部分计，完全在留边内的实体报错。HUD 保留整页坐标，与可见实体求交。
- `pixel-frame` 必须给实际整数倍率，`frame` 加倍率后也做像素检查。格子以有效视口左上角为原点，默认检查每格、零容忍，`--max-mixel-ratio` 可按项目显式指定。1× 只查颜色和空白，`gridChecked` 为 `false`，撕裂比例为空。分数适配另用 `frame` 查最终输出。色数超预算报告 `FRAME_COLOR_LIMIT`，无法自动认定字体。HD 底图要保留按网格绘制的特效主体。光照、天气和最终 UI 在完整画面复核。
- `--bible` 接受原始规范或 `compile_visual_bible.py` 输出的 `compiled.palette.json`。省略时不测色偏。传入空色板或非法色值会使精灵和像素图检查失败。像素图色偏按 RGB 距离超过 48 的像素占比计算，超过直方图容量时标记 `paletteSampled`。联合检查另报各实体框内的色偏。框内包含背景，需按实体贴合取框。暗琥珀预设按自身暗部 HSV 校准，字体栈里的 `Fusion Pixel 12px Monospaced SC` 需要项目按 [OFL 1.1](https://github.com/TakWolf/fusion-pixel-font/blob/master/LICENSE-OFL) 加载对应字体并保留许可，预设未附字库。

### 在 Edge 核对法线光照和中文字形

- `npm run verify:pixel-light` 用实际 WebGL 帧缓冲检查等尺寸、纹理池扩容、精灵变换、裁剪、留边和图集换帧，分别核对法线亮区和两种单位的点光峰值、衰减。查看 `test-results/pixel-light.png` 和 `pixel-light.json` 中的渲染后端及读数。接入方式见[法线手册](../../.agents/skills/pixel-art/references/pxl-lighting-normals.md#在-pixijs-v8-webgl-中接入)。
- `npm run verify:pixel-font` 使用[官方 2026.11.10 字体包](https://github.com/TakWolf/fusion-pixel-font/releases/download/2026.11.10/fusion-pixel-font-12px-monospaced-otf.woff2-v2026.11.10.zip)。将其中 `fusion-pixel-12px-monospaced-zh_hans.otf.woff2`、`OFL.txt` 和 `LICENSES/` 解压到 `test-results/pixel-font/`，或用 `npm run verify:pixel-font -- --font <字库路径>` 指定同一版本。脚本校验字库摘要，按暗琥珀预设在 720p、1080p 和设备像素比 1、2 下检查字形实际来源、键盘焦点与裁切。仅对照组刻意排除「炉」验证回退。截图和 `report.json` 保存在同一输出目录。字库不随框架分发，各游戏仍需单独加载与验收。

## 7. 色相偏移索引像素骨架图集引擎 (`pixel_forge.py`)

跨游戏可复用的确定性 HD-Pixel 像素精灵与图集生产引擎（仅依赖 Pillow）：提供色相偏移材质色带（`PixelPalette`）、2D 骨架局部变换画布（`PixelCanvas`、`axis`、`segment`、`blend`）、自动 1px 暗墨描边（`MaxFilter(3)`）、自动受击白闪伴生图集与强类型 TS 清单打包（`pack_indexed_atlas`），彻底替代粗糙 Canvas 几何占位符。

逐帧握点、喷口和触须尖沿用绘制时的局部坐标，按帧名传给 `attachments`。清单输出相对裁剪后单帧左上角的像素点，`ax,ay` 是原点，`x,y` 是图集排版坐标。舞台上从附着点减去 `ax,ay` 后，与角色共用镜像、缩放及平移。脱离身体的弹体改用战斗事件坐标。

```python
from pathlib import Path
from pixel_forge import PixelCanvas, PixelPalette, pack_indexed_atlas

palette = PixelPalette({'#T': '0e1118 ffe394'})
frames, points = [], {}
for name, tip in [('aim', (-4, -2)), ('fire', (-9, -4))]:
    canvas = PixelCanvas(palette)
    canvas.line('T', (0, 0), tip)
    frames.append((name, *canvas.finish()))
    points[name] = {'tip': tip}
pack_indexed_atlas(frames, palette, Path('body.png'), Path('body.ts'), attachments=points)
```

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
# 仅在核对本项目授权并设置 PROJECT_LICENSE 后导出
npm run pixelfx:export -- --file games/my-game/art/pixelfx/ember-slash.js --license "$PROJECT_LICENSE" --out-dir games/my-game/src/assets/vfx
```

内置 `--id` 沿用库许可。自制 `--file` 必须给出非空许可声明；工具只登记，不判定权属。旧版自制记录中的 MIT 可能由工具填入，应回查原件与授权，不自动迁改。

### 仓外起稿、移仓与离线复验

项目源件用 **Node ≥ 22.15**。从框架运行以下命令，把 `../my-game` 替换为已存在的项目目录。示例假设游戏已有 `art/visual-bible.json` 和 `fx_teal` 色带。`PROJECT_LICENSE` 必须由项目确认（以下为 Bash，PowerShell 使用 `$env:PROJECT_LICENSE`）。

```bash
npm run pixelfx:new -- ember-slash --project ../my-game
npm run pixelfx:render -- --project ../my-game art/pixelfx/ember-slash.js --bible art/visual-bible.json --ramp fx_teal
npm run pixelfx:check -- --project ../my-game art/pixelfx/ember-slash.js
npm run pixelfx:export -- --project ../my-game --file art/pixelfx/ember-slash.js \
  --license "$PROJECT_LICENSE" --out-dir src/assets/vfx --provenance assets/asset-provenance.json \
  --bible art/visual-bible.json --ramp fx_teal --opts '{"light":0.7}' --fps 24 --seed 42
# 移动项目后先只读检查。也可用 --asset pixelfx/ember-slash 只选一条。
npm run pixelfx:verify -- --project ../moved-game --provenance assets/asset-provenance.json
# 审查并信任源件和它的导入后，显式指定文件，才会执行并临时重导。
npm run pixelfx:verify -- --project ../moved-game --provenance assets/asset-provenance.json --file art/pixelfx/ember-slash.js
```

在带 `gk:pixelfx` 的游戏根目录，将 `npm run pixelfx:<命令> -- --project ../my-game` 换成 `npm run gk:pixelfx -- <命令> --project .`，例如 `npm run gk:pixelfx -- verify --project . --provenance assets/asset-provenance.json`。仓外调用默认根是调用目录。不要混用 `--game` 和 `--project`。

- 归档整个 `art/pixelfx/`，包括 ESM `package.json`、按上游提交固定的 `core-<sha>/`、许可和署名；它们随项目移动，不依赖框架相对位置，无需向运行时加包。还要带上色板、来源清单、图集和两个图集清单。预览在项目 `.local/pixelfx-records/`。改编旧源先核实原依赖版本及许可，手动把旧的框架引用改成对应本地核心，另存基线再导出，切勿原地追认。
- `--project` 解析输入、产物和来源。新记录 `pathBase: "project"`，引用用项目内相对路径，不接受逃逸或链接；内置 `--id` 的 `rawFileBase: "library"` 特指固定库根。记录导出器版本、上游提交、源件和色板摘要、实际解析到的相对导入、`--opts`、有效种子与色带、帧率、图层、角色和合成开关。项目特效用相对静态 ESM 导入；不追踪任意文件读取、环境变量、联网或运行期动态加载。自定义 `opts.palette` 优先于色板，`opts.seed` 优先于 `--seed`。显式传 `--provenance` 才会留下重建配方。
- `verify` 输出 JSON，`outputs: available` 只说明登记产物可读，不代表临时重建过或实机效果合格。`inputs: ready`、`rebuild: not-run` 是静态检查；缺源、依赖或色板列 `missing`，只有旧产物时不能宣称可重建。旧记录的 `rawFile`、色板相对框架，输出相对来源清单；按旧规则检查色光图，报 `legacy`，不猜配方、不改旧档。通用像素检查另用 `python tools/asset-pipelines/validate_asset_manifest.py --project ../moved-game --manifest assets/asset-provenance.json --check-pixels`，不代替重导。
- 实际复验要求命令行给出可信 `--file`（内置效果用 `--id`），同一源件有多份配方时加 `--asset pixelfx/<导出名>`。仅将重导产物写入临时目录，逐通道比解码后的 RGBA8 像素、尺寸，核对锚点、帧序、时序、TS、许可、来源和配方，结束清理。`match` 才表示本次重建一致。缺件、旧配方、漂移、重导失败或不符均非零退出。摘要用于发现差异，不证明文件可信；显式加载 JS 不是沙箱，先审查再预览、质检、导出或重导。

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
