---
name: pixelfx
description: >-
  Search, recolor, author, critique, verify, and export procedural pixel art VFX and
  dual-plane sprite sheets in `game-kit` using the bundled MIT-clean `patch-gg/pixelfx`
  library (244 effects across 21 categories) and `@game-kit/plugin-pixelfx`. Use when a
  pixel or HD-Pixel game needs VFX, spell animations, melee impacts, hit-stop choreography,
  ambient weather, pickups, transitions, or custom hand-animated-feel pixel effects via the
  draft -> render -> look -> refine loop. Do NOT use on non-pixel (vector, painterly, 3D)
  games where pixel VFX would violate style unity.
license: MIT (adapted from patch-gg/pixelfx by Patch & Hugo Duprez; non-MIT gallery/fonts excluded)
compatibility: Node >= 22 (zero external runtime dependencies; ffmpeg optional for GIF/MP4 previews).
---

# pixelfx · `game-kit` 像素艺术特效资产库与制作工作流

基于内置于 `packages/plugin-pixelfx/vendor/` 的 MIT 净版 `patch-gg/pixelfx`（244 个跨品类程序化像素特效，已剔除非 MIT 字体目录 `gallery/`）。每个特效都是零外部图片依赖的纯确定性 JS 代码，同时写入两个缓冲：**`color`（漫反射/主体像素）** 与 **`light`（叠加发光层）**，支持定种子复现、动态色带重映射、离线双通道烘焙与 `@game-kit/plugin-pixel-stage` 实时挂载。

创作方法沿用 Hugo Duprez（Sprite Fusion）原则：**代码即黏土，相信眼睛，对照标杆**。一次性写完的像素特效往往平庸；「起草 → 渲染 `contact.png` → 用看图工具肉眼审稿 → 至少 3 轮精修 → 自动门禁校验」才能做出手绘级像素特效。

- 绘图 API、`sim.js` 粒子、`act` 演出契约与 10 条品质标杆 → [authoring-api.md](./references/authoring-api.md)
- 完整上游作者手册 → `packages/plugin-pixelfx/vendor/docs/AUTHORING.md`
- 244 特效完整目录 → `packages/plugin-pixelfx/vendor/docs/CATALOG.md`

## 使用前置护栏（先守边界再动手）

单个效果按下方流程制作。涉及整屏主次、动作抢占或规则误读时，回到 [game-design 的视听编排](../game-design/references/art-motion-audio.md)和[制作交接](../game-design/references/production.md#写给制作者的交接)。需要角色逐帧握点或喷口时与 [pixel-art](../pixel-art/SKILL.md) 共用帧名、裁剪坐标和朝向。

1. **画风一票否决**：仅用于已锁定**像素 / HD-Pixel** 美术方向的项目。非像素画风（光滑矢量、厚涂手绘、低模 3D）严禁硬贴像素特效。
2. **实体行为优先**：机制与动作关系先靠角色姿态、位移与世界反馈交代，特效负责放大辨识度与打击峰值，绝不用糊屏粒子遮挡格挡/受击瞬间的可读性。
3. **表现与规则分离**：`src/core/` 绝不导入像素渲染或 DOM；仅发射确定性事件（如 `{ type: 'vfx', id, x, y, seed }`）或读取纯常量 `actTiming`（`windup`、`hits[].t`、`hits[].freeze`）。
4. **预览不污染仓库**：所有预览接触表默认输出到 `.local/pixelfx-records/`（已被 gitignore），不要把草稿 PNG 提交进版本库。

## 1. 先查现有 244 个特效库并套用 `visual-bible.json` 色板

大多数需求不需要从零造轮子，先检索现成库并结合本作色板预览：

```bash
# 按关键词/标签检索（支持多词交集）
npm run pixelfx:list -- frost
npm run pixelfx:list -- slash
npm run pixelfx:list -- loop

# 渲染接触表并自动套用本作 visual-bible.json 色带
npm run pixelfx:render -- ice/frost-nova \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --ramp fx_teal

# 角色动作类特效（含前摇/顿帧/受击目标反应）：输出连续 12fps 步进帧
npm run pixelfx:act -- moves/dash-strike
```

渲染完成后，**必须用 `read_file` 打开 `.local/pixelfx-records/<id>/contact.png`** 肉眼确认轮廓、亮暗层次与配色是否契合本作。

常用可调参数（`--opts '<JSON>'`）：
- `palette`：由暗到亮的十六进制色带（`resolveOptions` 会自动 `fit()` 适配特效所需阶数），优先由 `--bible` + `--ramp` 生成，或选用内置 `PAL`（`fire/ember/lava/smoke/dust/ice/water/electric/volt/poison/holy/heal/arcane/shadow/blood/earth/stone/gold/leaf/wood/metal/bone/neon/cyber/matrix/candy/night`）。
- `seed`（定种子变体）、`flip`（左右镜像）、`angle`（旋转弧度）、`light`（发光倍率，如 `0.6` 防亮地面过曝），以及特效自身的 `meta.options`。

## 2. 接入 `game-kit` 项目的两种模式

### 模式 A：离线双通道图集烘焙（默认首选，适合 80% 场景与 Web/抖音小游戏）

利用 `frame.color` 与 `frame.light` 原生分离特性，离线导出两张无损透明雪碧图与强类型清单，并自动写入 `asset-provenance.json`：

```bash
npm run pixelfx:export -- \
  --id ice/frost-nova \
  --bible games/<game>/art/visual-bible.json --ramp fx_teal \
  --out-dir games/<game>/src/assets/vfx \
  --provenance games/<game>/assets/asset-provenance.json
```

上例 `--id` 只用于内置库。用 `--file` 导出项目源件时，另传 `--license` 和经项目确认的许可声明；没有依据先核实，不能从工具许可推定。旧版自制清单中的 MIT 也要复核原始授权。

### 仓外自制特效：先定项目根，再起稿和复验

在具备 `gk:pixelfx` 的游戏根目录执行（Node ≥ 22.15）。从框架执行时改为 `npm run pixelfx:<命令> -- --project <游戏目录> ...`。后续路径一律从项目根算，预览也在项目内。只执行已审查并信任的 JS 和依赖；下例为 Bash，先按授权设置 `PROJECT_LICENSE`，并确认色板中存在指定色带。

```bash
npm run gk:pixelfx -- new --project . ember-slash
npm run gk:pixelfx -- render --project . art/pixelfx/ember-slash.js --bible art/visual-bible.json --ramp fx_teal
npm run gk:pixelfx -- check --project . art/pixelfx/ember-slash.js
npm run gk:pixelfx -- export --project . --file art/pixelfx/ember-slash.js --license "$PROJECT_LICENSE" \
  --bible art/visual-bible.json --ramp fx_teal --seed 42 --out-dir src/assets/vfx --provenance assets/asset-provenance.json
# 移仓后先静态检查；再单独指定自己认可的源件重导比对。
npm run gk:pixelfx -- verify --project . --provenance assets/asset-provenance.json
npm run gk:pixelfx -- verify --project . --provenance assets/asset-provenance.json --file art/pixelfx/ember-slash.js
```

带走整个 `art/pixelfx/`（含 ESM 声明、按提交固定的本地核心、许可与署名），连同色板、图集、JSON/TS 与来源清单。自制模块用项目内相对 ESM 导入，不绑框架目录。缺源、依赖或色板时只能用经检查的现有产物；旧清单不能倒推授权或重建参数。`outputs: available` 或静态 `rebuild: not-run` **不是**重建一致。临时重导核对色光像素、锚点、帧序、时序、参数与来源；仅 `rebuild: match` 通过，不改基线。多份配方加 `--asset pixelfx/<导出名>`。这仍不能代替正常入口的实际画面验收。

产物说明：
- `<slug>.color.png`：纯主体像素，挂到 `PixelStage` 的 `units` / `fx` 像素层。
- `<slug>.light.png`：纯叠加发光缓冲（仅当特效实际有发光像素时生成），直挂 `@game-kit/plugin-pixel-stage` 的 `emissiveOverlay.glowRoot` / `bloomRoot`，彻底避免 multiply 光照层压暗发光或在亮地面发灰。
- `<slug>.manifest.ts` / `.manifest.json`：含 `frameSize`、`pivot`、`fps`、`loop`、`act` 时序元数据。
- 自动更新 `asset-provenance.json`，随后可执行 `python tools/asset-pipelines/validate_asset_manifest.py --manifest games/<game>/assets/asset-provenance.json`。

运行时加载（使用 `@game-kit/plugin-pixelfx`）：

```ts
import { loadDualPlanePixelfxSheet } from '@game-kit/plugin-pixelfx';
import { frostNovaPixelfxManifest } from './assets/vfx/frost-nova.manifest';
import colorUrl from './assets/vfx/frost-nova.color.png';
import lightUrl from './assets/vfx/frost-nova.light.png';

const clip = loadDualPlanePixelfxSheet({
  stage,
  manifest: frostNovaPixelfxManifest,
  colorUrl,
  lightUrl,
});
await clip.ready;
```

### 模式 B：实时程序化插件（需要动态角度/长度、实时换色或角色前后夹层时）

通过 `host.use(createPixelfxPlugin(...))` 挂载（依赖 `@game-kit/plugin-pixel-stage`），**务必按品类子路径按需导入单个特效**以保证 Vite/esbuild 精确 Tree-shake（严禁全量聚合引入 244 个特效）：

```ts
import { createPixelStagePlugin } from '@game-kit/plugin-pixel-stage';
import { createPixelfxPlugin, PIXELFX_SERVICE } from '@game-kit/plugin-pixelfx';
import { frostNova } from '@game-kit/plugin-pixelfx/fx/ice';

host.use(createPixelStagePlugin({ host: stageEl, viewport }));
host.use(createPixelfxPlugin({ visualBible, feel: feelPort }));
await host.start();

const pixelfx = host.require(PIXELFX_SERVICE);
const handle = pixelfx.play(frostNova, {
  x: heroArtX,
  y: heroArtY,
  flip: heroFacing < 0,
  seed: event.seed,
  ramp: { tokenOrRole: 'fx_teal' },
});
```

### 与角色动作和 `@game-kit/plugin-feel` 对齐

单贴特效容易显得像“贴纸”。带角色动作的特效（尤其 `moves/*`、`melee/*`）通过 `extractActTiming(mod)` 或 `manifest.act` 暴露：
- `windup`：特效触发前角色起手蓄力时长（秒）
- `hits: [{ t, freeze, index }]`：每个命中瞬间与建议顿帧时长（秒）
- `recovery`：收招时长（秒）

用 `createActHitDispatcher(timing)` 对齐演出节奏。由实际战斗事件确认命中、落空和中断，再触发 `@game-kit/plugin-feel` 的 `onHitstop` / `onCameraPulse`。回放、暂停或倍速时沿用同一事件时钟，避免重复播放。

### 固定步与暂停

默认随舞台刷新。使用规则步进与回放时，`createPixelfxPlugin({clock:'manual'})`，每个实际前进的规则步先调用 `pixelfx.host.advance(1 / tickHz)`，再按本步已确认的事件 `play`。暂停和顿帧跳过推进，同一事件只派发一次。只隐藏表现时仍继续推进，重开用 `clear()`。`height` 型冲击效果以接地点为原点，闪光中心在其上方 `height` 格。先核对手绘武器端点，勿把地面当刃尖。

用[双场景示例](../pixel-art/SKILL.md#三套同屏参考与实机复验)复验重砸落地、破甲后空刺、被打断和回放。关闭光照仍应保留主体，关闭特效时前后层与附带发光都应消失。回看移动中释放是否仍粘住原角色。

### 跟随、脱离与中断

- **贴身阶段**。从这一帧的手、刃或喷口取点，与角色共用镜像、缩放和位移。火焰近端跟随炉门，远端按遮挡关系绘制。检查起手时是否瞬间铺满、收势时是否先断根。普通受击未打断攻击时仍跟随攻击帧。
- **离体阶段**。弹体发射后按真实轨迹更新。连锁首段从发射点起，后续段按记录的命中点连接。施法者死亡、目标消失、攻击中断分别核对哪些效果和声音停止、哪些继续。链条只作连接时，让真正造成伤害的末端（如链锤的锤头）最醒目。
- **同屏复看**。原速看预警、接触、结果，再用逐帧查镜像转身、移动中出招、近远遮挡与余波。HD-Pixel 的 `color` 主体按实际网格检查，`light` 放回最终画面复查可读性。按[像素验收范围](../pixel-art/SKILL.md#按交付范围取证)交付。

## 3. 自研新特效（起草 → 渲染 → 肉眼审稿 → 精修闭环）

先读 [authoring-api.md](./references/authoring-api.md)，然后严格按 6 步推进：

1. **一句话定美术方向**：写清是什么、怎么动、用什么色带、节奏多长（如：“琥珀弧光反斩：0.08s 蓄力收光，2 帧白热弯月闪出，拖出 12 颗受重力下坠的火星，0.45s 干净收尾”）。
2. **先看 2~3 个同类型参考**：用 `npm run pixelfx:list` 找最接近的现有特效，读它在 `packages/plugin-pixelfx/vendor/src/fx/` 的实现，复用成熟技法（`Particles`/`Bits`/`Lights`、`p.disc` 半透明烟雾、`cycle` 无缝循环、`tileFbm` 流动纹理）。
3. **起草到单游戏目录**：仓外按上文 `--project`；以下 `--game` 示例只用于框架内已有游戏。
   ```bash
   npm run pixelfx:new -- ember-slash --game <game-slug>          # 一次性特效
   npm run pixelfx:new -- ember-aura --game <game-slug> --loop    # 无缝循环特效
   ```
   方向开放时先写 3 份结构真正不同的草稿（`-a.js` ~ `-c.js`），全部渲染后用 `read_file` 并排看 `contact.png` 挑最强方向再深挖（不要在同一平庸草稿上微调）。
4. **看图、挑刺、迭代（至少 3 轮）**：
   ```bash
   npm run pixelfx:render -- games/<game-slug>/art/pixelfx/ember-slash.js \
     --bible games/<game-slug>/art/visual-bible.json --zoom 3 --all
   ```
   每轮只盯着最差的一处修（轮廓、层次、节奏、发光或收尾），修完重渲再看图。需要看运动节奏时加 `--gif` 或 `--mp4`（需本机有 `ffmpeg`）。
5. **过自动门禁**：
   ```bash
   npm run pixelfx:check -- games/<game-slug>/art/pixelfx/ember-slash.js
   ```
   必须修到零 error 且解决越界溢画、未归空尾帧、循环接缝、非定种子随机（严禁 `Math.random`）与单帧超 2ms 警告；删掉落选草稿。
6. **回实机复验**：烘焙或挂载进游戏，在真实背景、光照与角色尺度下对照当前运行画面（如 E2E 截图或实机试玩）复查可读性与手感，**不要仅凭 `contact.png` 黑底预览结案**。

### 肉眼审稿 15 条常见问题与直修法

| 在 `contact.png` 或动图中看到 | 对应修法 |
| --- | --- |
| 1× 原尺寸糊成一团 | 减少颜色阶数、立住外轮廓剪影、只留一个视觉焦点、放大主形状 |
| 形状内部出现孤立噪点颗粒 | 降低噪声阈值、用 `at()` 量化色阶、小形体上禁用逐像素噪声 |
| 发飘、没有打击爆发感 | 快进慢出（`ease.outQuart` / `outExpo`）、加 1~2 帧纯白高光英雄帧、压缩总时长 |
| 僵硬机械 | 给每颗粒子加尺寸/速度/延迟/寿命随机差异，补次级运动（火星、余烟、碎屑） |
| 整体发白冲淡 | 降低 `p.glow` 强度 `k`（0.2~0.5）、压暗外缘色阶、纯白仅留给最热核心 |
| 发平缺立体感 | 统一单侧受光（左上亮一阶、右下暗一阶），底部压暗一阶接地 |
| 平滑矢量渐变不像像素 | `color` 层坚持硬色阶跳变；柔和渐变只放在 `light` 层与半透明烟雾 |
| 烟雾出现棋盘格抖动 | 改用 `SMOKE`/`VAPOUR`/`DUST` 粒子或 `p.disc`（真半透明且顶部受光），禁 Bayer 烟雾 |
| 循环尾首跳变接缝 | 用 `cycle`、`loopNoise(phase)`、整格 `tileNoise` 卷动或 `sin(phase * TAU * n)` |
| One-shot 结尾突然消失 | 在 `t = duration` 前做缩小、抖动淡出或自然落地消散，末帧归空 |
| 特效很华丽但角色像木桩 | 补齐 `act` 编排或由游戏同步前摇、出手定格、受击反应与收招 |
| 动作发轻无重量 | 蓄力向反方向拧身、拉长命中顿帧（最高 0.2s）、加大剪影跨度并配轻震屏 |
| 命中与特效脱节 | 将 `act.hits[].t` 绑定到特效自身的命中时间常量，严禁目测手填 |
| 握持武器别扭 | 保持肘部弯曲、握柄在胸前、挥击时刀锋略滞后于手部；手臂最远约 15px 需靠脚步前踏 |
| 双臂交叉或姿态显平 | 3/4 侧面向镜头：张臂时近手向左（`fx < 0`）、远手向右并设 `turn: 1`，用 `yaw` 真转身 |

## 4. 沉淀回框架库与上游同步

- 单款游戏定制特效留在项目的 `art/pixelfx/`，不要为返修在框架内恢复归档的游戏目录。
- 若某个新特效具备跨游戏通用价值且已通过 `pixelfx:check`，才考虑迁入通用库；更新上游 `patch-gg/pixelfx` 时始终走 `npm run pixelfx:sync -- --sha <commit>`（该脚本内置法务白名单，自动拦截 `gallery/` 及非 MIT 字体，并重新生成类型目录与 `UPSTREAM_PIN.json`）。
