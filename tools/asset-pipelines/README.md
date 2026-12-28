# Asset Pipelines

跨项目通用的离线资产构建、去缝合与质量审校工具。按所选路线安装依赖。

## 三维模型的两条像素路线

- 固定机位用离线 **B**。在框架根目录运行 `npm run pixel:b`，新建的仓外 SDK 游戏运行 `npm run gk:pixel-b`。使用 Python、Pillow、NumPy、SciPy，无需运行三维编辑器。默认使用 [月叶书店](pixel-b/shop.glb) 与 [材质配方](pixel-b/shop.json)，在 `.local/pixel-b/` 生成 16、24 像素／米的日夜透明 PNG，锚点为 `(160,272)` 与 `(240,408)`。已有同名输出会被替换。
- `npm run pixel:b -- --model art/hall.glb --recipe art/hall.json --out .local/hall` 适用于兼容书店命名和缓冲布局的 Sculta 0.5.1 米制、Y 向上建筑。配方控制主坡、窗饰、灯位、门板和材质色阶。渲染保留原来的 45° 方位、30° 俯角及取景范围。未分区的普通 GLB 要先做适配，不能仅改名。日夜 PNG 已烘焙光照。
- 需要实时镜头和跨物体投影时，在框架根目录 `npm run pixel:world`。见 [实时像素世界](../../packages/plugin-pixel-world/README.md)。此路线直接用三维几何，不依赖 B 的输出或 Python。

### 方案 B 由 AI 改稿

**直接说画面目标**，例如「屋瓦试试陶红和靛蓝，花和书脊别跟着变。只在晚上让长窗暖一点」。由对话中的 AI 执行本地工具，不需要你填写色值。也可在调色台点选部件，点「看范围」查看归属，复制改稿单给 AI，内含当前配方。网页不连接模型，不会自动发出内容。AI 返回对比图和 `review.json` 后，可直接看图回复「第二版继续改」，也可在调色台导入看日夜、撤销或导出。点选稿名才应用，保护原有草稿不被静默替换。**本轮原稿**是传给 AI 的起点，**对照原版**始终指工具默认值。

```bash
# 仓外用 gk:pixel-b、gk:pixel-studio；自有模型沿用同一 --model 和 --recipe
npm run --silent pixel:b -- --inspect
npm run --silent pixel:b -- --edits tools/asset-pipelines/pixel-b/shop-edits.json --out .local/pixel-b/round-1
npm run pixel:studio -- --review .local/pixel-b/round-1/review.json
# 选定版本可以原样批量出图；续改时另加 --edits 新改稿单.json，并换空的输出目录
npm run pixel:b -- --look .local/pixel-b/round-1/indigo/look.json --out .local/pixel-b/selected
```

- `--inspect` 返回 24 px/m 下实际可见部件的 ID、名称、左上原点的 `[x,y,w,h]`、材质和日夜常用颜色、当前调整、参数范围与输入示例。按模型节点和材质选择，非全图按色替换。[书店材质配方](pixel-b/shop.json) 的 `parts` 按顺序匹配，`prefixes` 与 `materials` 同时给出时两者均须匹配，列表内任一项即可。未命中按 `material:材质名` 分组。可见面决定归属，不能选到被遮住的面。
- `--edits FILE`（`-` 读标准输入）接收[示例](pixel-b/shop-edits.json)中的 `variants` 数组，每轮 1–6 稿，独立叠加在同一份 `--look` 上。`id` 用小写字母开头、后接小写字母、数字、`-`、`_`，最长 40 字符；`title` 用于界面。`parts` 只写需要改变的字段，`null` 删除已有局部覆盖。`tint` 是目标色相和色彩倾向，不是纯色覆盖；按原亮度从黑经目标色到白保留明暗层次，`amount` 为混合比例 0–1（默认 1）。`brightness`、`saturation`、`contrast` 为 0–2 倍（默认 1）。`day` / `night` 可单独覆盖上述属性。底层仍按 64 色板选阶，分部件调整后成品总色数可超过 64。
- `lighting` 局部填写全局 `sun` 直射、`shadow` 接触暗部、`lamps` 夜间灯照、`windows` 夜间窗光扩散（0–2 倍）。改窗玻璃颜色用 `parts.windows`，不要用全局窗光。`protect` 列出不得改变的部件 ID；任一帧误改、透明轮廓变化、目标不可见或整稿无像素变化则拒绝交付。其他部件是否合意仍看图与 `changes`，不会自动评分。
- 改稿目录须新建或为空，避免覆盖上一轮。`compare.png` 为 16 px/m 昼夜对照；`base/` 与各稿目录有两档日夜透明图和完整 `look.json`；`review.json` 带全套配方与四张图相对本轮原稿的分部件改动像素数，调色台核对模型与材质文件后载入。旧 `pixel-b/v1` 配方仍能复用。命令成功返回 JSON，参数或保护检查失败返回非零退出码和错误说明。

### 手动调色与布光

`npm run pixel:studio`（新建的仓外 SDK 项目用 `npm run gk:pixel-studio`），按终端地址打开 [调色台](http://127.0.0.1:5198/)。仅监听本机，使用前需要安装框架开发依赖。`-- --port 5200` 可改端口。两个页签使用不同配方，草稿自动保存在当前浏览器、当前地址；切换模型时 B 按模型和材质配方路径独立保存。要跨项目或跨浏览器复用请导出 JSON。撤销 / 重做支持 Ctrl+Z / Ctrl+Shift+Z。对照原版时保留当前构图并锁住调节区，返回调整后再导出。全部还原也可撤销。

- **方案 B**：首次计算需 Python、NumPy、Pillow、SciPy。优先用上面的 AI 改稿流程。需要手动精修时，展开「高级手调」，点建筑取色或直接选 64 色板。点色块或输入六位 HEX；整排联动对八个颜色加相同 RGB 差值，超出范围会截断。共享色格会影响多个部件，局部改稿在此基础上计算。保存 PNG 是当前密度、当前时段的原尺寸透明图，不带预览底色或选区标记。导出的 `pixel-b-look.json` 是颜色与光照参数，不含模型、材质结构、时段或密度。下面两条命令使用同一模型与材质，后一条按配方重出四张图：

  ```bash
  npm run pixel:studio -- --model art/hall.glb --recipe art/hall.json
  npm run pixel:b -- --model art/hall.glb --recipe art/hall.json --look art/pixel-b-look.json --out .local/hall-tuned
  ```

- **[Pixel World](http://127.0.0.1:5198/#world)**：直接打开此页签不启动 Python。需要 WebGL 2。用同一机位检查日照、投影、直射光、环境光和局部灯色，播放查看运动。PNG 是当前显示画布截图，配方可以[应用到游戏场景](../../packages/plugin-pixel-world/README.md#复用调色台配方)。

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

### 9.1 分层像素场景

```bash
npm run pxl:scene -- --example tidemill
npm run pxl:scene -- --example tidemill --init art/harbor
npm run pxl:scene -- art/harbor/scene.mjs --out .local/pxl-previews/harbor-v1
```

首条直接生成灯潮巷。第二条复制[可编辑的原创示例](scene/examples/tidemill/scene.mjs)，第三条重建。外部游戏可用 `npm run gk:pxl -- scene --example tidemill`。只运行可信 Node 模块。省略 `--out` 时输出到调用目录的 `.local/pxl-previews/` 下，每次新建目录，避免覆盖手修稿。

[场景配方与最小样例](../../.agents/skills/pixel-art/references/pxl-dsl.md#5-分层场景与改稿)说明如何接入 `--bible`、按材质换色、换件对齐、指定台面投影和可见水面。打开输出的 `preview.html` 查看原色、光照、单件、遮罩和变体差异。每个主题与变体保留一份分层原色 `.aseprite`，写后回读验证，无需安装编辑器。手修时请保留源稿副本。

## 10. 本地 Aseprite（+ Retro Diffusion 本地插件 / 手修）批导与三通道烘焙 (`sync_aseprite.py`)

将本地 Aseprite（含 Steam 版，自动探测或通过 `ASEPRITE_BIN` / `--aseprite` 指定）直接接入 `game-kit` 像素产线（仅依赖 Python 标准库 + Pillow）：

```bash
# 1. 检测本机 Aseprite.exe 路径与版本
npm run aseprite:check

# 2. 从 visual-bible.json 导出 Aseprite .gpl 色板（与可选 palette.png），在 Aseprite 内锁色生图/手修
npm run aseprite:palette -- \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --out-gpl games/my-game/art/aseprite/palette.gpl \
  --out-png games/my-game/art/aseprite/palette.png

# 3. 批量导出 .aseprite/.ase -> 水平条带 + _n.png 法线 + _emissive.png 自发光 + _flash.png 白闪 + TS 清单（含 Tags/Slices/帧时长）+ pixel:audit 门禁
npm run aseprite:sync -- \
  --input games/my-game/art/aseprite \
  --out-dir games/my-game/src/assets/sprites \
  --bible games/my-game/art/visual-bible.json \
  --emit-normal --emit-emissive --emit-flash --audit \
  --provenance games/my-game/assets/asset-provenance.json \
  --license "Proprietary"
```

> 启用 `--provenance` 时必须显式传入 `--license`，工具不自动推定权属。可选加 `--snap-palette` 对漫反射层做 OKLab 色板对齐。

对多帧角色，清单中的 `slices.grip.keys` 保留每个位置变化。按零基帧号选择最近一个已生效的键，帧内握点为 `bounds` 左上角加相对 `pivot`。同一动作保持统一帧框。`--audit` 失败时整批不发布，已有输出和来源清单保持原样。成功时逐文件替换。

### 局部返修

`aseprite_variant.lua` 用本机 Aseprite 的批处理模式另存新版本。`layer` 选择唯一的 RGB 图层，`replace` 只改完全不透明且颜色精确匹配的像素。`frame` 沿用编辑器从 1 开始的编号，`ms` 设置该帧时长。两组参数可独立使用。目标文件必须尚不存在。

```bash
aseprite -b courier.aseprite --script-param out=brass.aseprite \
  --script-param layer=Weapon --script-param replace=5594a6:bc552d,9de8e6:f99337,fffff1:ffe67c \
  --script-param frame=13 --script-param ms=55 --script tools/asset-pipelines/aseprite_variant.lua
```

## 11. 本地高精 2D 像素工作流

环境和样片放在工作区的 `.local/hd-pixel/`。复制仓库时需要另行准备工具与权重。参考[工作流与实测记录](../../docs/plans/retro-diffusion-workflow-integration.md#54-本地制作进度与证据)。

### 分层场景

按从下到上的顺序传入等尺寸 PNG。默认用便携版 Krita，也可指定 `--krita` 或 `KRITA_BIN`。以 RGBA8 处理，按文件名命名图层，重新打开生成的 `.kra` 并导出同名 PNG 对照合成。手修工程应另存，避免下一次生成覆盖修改。

```bash
python tools/asset-pipelines/krita_layers.py --out harbor.kra sky.png cliffs.png water.png wharf.png
```

### 本地模型

在框架或已接入 `gk:art` 的外部游戏根目录运行。命令从框架的 `.local/hd-pixel/` 或 `GAME_KIT_ART_HOME` 读取已有 ComfyUI 0.50.0、隔离 Python 3.13 环境（含 Pillow、aiohttp）和本地模型。无需将模型随游戏分发。`models` 只检查本地文件，无需启动服务。用法、模型差异、授权注意事项和换模型步骤见 [local-art](../../.agents/skills/local-art/SKILL.md)。

```bash
npm run gk:art -- models
npm run gk:art -- enhance hero.png --model krea2-turbo --dry-run
npm run gk:art -- enhance hero.png --model krea2-turbo --strength 0.35
npm run gk:art -- enhance background.png --type scene --width 1280 --height 720
npm run gk:art -- batch assets/items --type icon --retries 1
npm run gk:art -- animate hero.png --action run --frames 39 --out .local/art/hero-run
npm run gk:art -- compare
npm run gk:art -- aseprite .local/art/hero-run --out .local/art/hero-run.aseprite
npm run gk:art -- aseprite run.png --tag run --out .local/art/run.aseprite
```

制作默认自动启停离线服务。常驻时在另一个窗口用 `npm run gk:art -- serve`，动画加 `--motion`，按 Ctrl+C 结束。`--low-vram` 用于新起服务。默认端口为 8195。`--out` 指定一个新目录。`compare` 默认取当前项目 `.local/art/` 的最新批次。可传制作目录给 `compare` 或 `resume`，后者按 `run.json` 原参数只重做未完成项。源图不覆盖，动画和单图都需要另行确认游戏内效果。退出码 0 表示操作完成，1 表示有失败项，2 表示命令或环境错误。

`aseprite` 离线导入已完成的 `animate` 目录、该动作的 `atlas.json` 或单个 PNG / APNG。只需 Python、Pillow 与本机 Aseprite，可用 `ASEPRITE_BIN` 指定程序。`--out` 必须是新的 `.aseprite` 文件。动画清单按 `action` 命名标签，图片默认用文件名，可用 `--tag` 指定。保留 `Source` 图层，返修时另起一层。使用上文的 `aseprite:sync` 回导到独立目录后检查帧序、时长和透明边缘。

SDK 新项目随附脚本。旧脚手架项目显式升级可补齐缺失命令。已有游戏通过 `sdk:adopt` 自选脚本时可加 `--scripts art`。`sdk:sync-skills` 仅同步技能，未接入脚本时可在游戏根目录用 Python 直接调用框架的 `tools/asset-pipelines/local_art.py`。

#### Klein 起稿和 XPixel 转换

`hd_pixel.py` 使用 `GAME_KIT_ART_HOME` 指向的独立安装目录，默认 `.local/hd-pixel/`。在一个窗口运行 `serve`。在另一个窗口运行 `generate`，按需要重复 `--reference` 加入有权使用的图片。生成的图片保存在 ComfyUI 输出目录和指定位置，参考图片副本保存在本机 ComfyUI 输入目录。`*.workflow.json` 记录 API 节点图，引用的是该输入目录的文件名。`--port` 放在子命令前，两端保持一致。

```bash
python tools/asset-pipelines/hd_pixel.py serve
python tools/asset-pipelines/hd_pixel.py generate "A brass maritime compass on deep teal, clean graphic shapes" --seed 73 --width 768 --height 768 --out compass.png
python tools/asset-pipelines/hd_pixel.py generate "Change the compass lid to ivory enamel" --reference compass.png --out enamel.png
```

XPixel 单独运行，`--size` 提交 12–96 px 的目标长边。模型按网格和总面积限制调整实际尺寸与比例，正方形目标 96 的实测结果是 78×78。请以导出的 PNG 为准。选择 `--outline 1` 无轮廓、`2` 自然细边或 `3` 硬暗边。带明显透明区域的输入自动使用透明转换。需要释放显存时，先在 ComfyUI 卸载模型或在启动窗口按 Ctrl+C 停止服务。

```bash
python tools/asset-pipelines/hd_pixel.py pixelate enamel.png --size 96 --outline 2 --out enamel.pixel.png
```
