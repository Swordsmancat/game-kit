# `patch-gg/pixelfx` 接入为 `game-kit` 像素特效资产库与创作技能方案

> 状态：**M1 + M2 已落地并全量验收通过（2026-12-22）**
> 适用范围：`game-kit` 框架资产管线（`tools/asset-pipelines/`）、可选插件（`packages/plugin-pixelfx/`）、Agent 技能（`.agents/skills/pixelfx/` 与 `.agents/skills/game-design/`）
> 上游固定版本：`https://github.com/patch-gg/pixelfx`（`v0.3.1`，commit `5294518ce7c72e48b6100a744596e0acf57f2826`，244 个特效 / 21 品类，MIT 净版）

## 1. 目标与核心判断

目标是将 `patch-gg/pixelfx` 的 **244 个程序化像素艺术特效**、**离线校验/渲染工具链** 以及 **像素特效制作 Skill** 安全、轻量化、符合 `game-kit` 架构不变量地接入为框架一等资产库与创作能力。

核心判断：
1. **`pixelfx` 与 `game-kit` 的像素管线高度契合**：
   - 零运行时依赖纯 ESM JS（Node ≥ 18 / 浏览器通用），全部使用定种子随机（无 `Math.random`），仿真类特效固定 120 Hz 子步，完全符合 `game-kit` 确定性与纯模块边界。
   - 原生双缓冲设计（`frame.color` 像素层 + `frame.light` 叠加发光层）与 `@game-kit/plugin-pixel-stage` 的 **multiply 光照贴图 + `emissiveOverlay`（`glowRoot` / `bloomRoot`）** 天生一对。
   - 原生支持 `palette` 动态色带重采样（`resolveOptions` 自动 `fit()` 适配长度），可直接对接 `visual-bible.json` 的编译调色盘，避免“素材缝合怪”。
   - 角色动作类特效附带 `actTiming`（`windup`、`recovery`、`hits: [{ t, freeze }]`），可直接桥接确定性战斗帧窗口与 `@game-kit/plugin-feel` 的顿帧/震屏。
   - 内置 `tools/check.mjs` 自动质检门禁（越界溢画、One-shot 未归空、循环接缝、非确定性随机、单帧超 2ms、手部瞬移）。
2. **不能直接照搬原仓或原 Skill，必须做三处关键裁剪**：
   - **法务合规裁剪**：仓库代码与 244 个特效为 MIT（Patch + Hugo Duprez + Hollow Crown `act.js`），但 **`gallery/fonts`（Patch Pixel 字体）明确不属于 MIT 授权**（见上游 `NOTICE.md`）。入库时必须彻底剔除 `gallery/`（尤其是 `gallery/fonts/`），并完整保留 `LICENSE` 与 `NOTICE.md`。
   - **打包体积裁剪**：上游 `src/fx/index.js` 静态导入全部 244 个特效到一个对象字典，容易导致打包器无法 Tree-shake。运行时接入必须采用按特效路径按需导入，或默认走离线烘焙双层图集。
   - **Skill 内容裁剪**：上游 `skills/pixelfx/SKILL.md` 第 5 节内置了引导 Agent 推销发布到 `patch.gg` 并安装 `@patchgg/cli`（`pch`）的指令，且假设外部手动 `git clone`。接入 `game-kit` 必须删除推广段落，改绑本仓 CLI、Visual Bible、资产溯源清单与 `game-design` 风格一票否决护栏。

## 2. 推荐三层接入架构

```text
Upstream: github.com/patch-gg/pixelfx (pinned commit SHA, MIT subset only)
   │
   ▼  scripts/sync-pixelfx.mjs (剔除 gallery/ 与非 MIT 字体，写入 UPSTREAM_PIN.json)
┌──────────────────────────────────────────────────────────────────────┐
│ 第 1 层：MIT 净版源码资产库 + 离线导出桥                                 │
│  - tools/pixelfx/               (或内置于 packages/plugin-pixelfx)     │
│    ├─ src/core/ + src/fx/       (零 DOM 纯 ESM 运行时与 244 特效库)    │
│    ├─ tools/{list,render,check,new,act}.mjs (无依赖离线预览与质检 CLI)  │
│    ├─ docs/{AUTHORING,CATALOG}.md + LICENSE + NOTICE.md              │
│    └─ UPSTREAM_PIN.json         (记录 commit SHA / 日期 / 校验哈希)    │
│  - tools/asset-pipelines/export_pixelfx.mjs                          │
│    └─ 读取 visual-bible.json 色板 → 导出双通道图集 + TS清单 + 溯源条目  │
└───────────────┬───────────────────────────────────┬──────────────────┘
                │ 模式 A（默认推荐：离线双通道烘焙）  │ 模式 B（按需：实时程序化挂载）
                ▼                                   ▼
┌────────────────────────────────────┐  ┌─────────────────────────────────────┐
│ 第 2A 层：零运行时开销图集交付        │  │ 第 2B 层：@game-kit/plugin-pixelfx   │
│  - <name>.color.png (漫反射/主像素) │  │  - ./pure: 纯核心与 actTiming 元数据 │
│  - <name>.light.png (独立发光层)    │  │  - ./fx/<cat>/<id>: 按需单特效导入   │
│  - <name>.manifest.ts (PixelStage) │  │  - .: PixiJS v8 PixelStage 适配器    │
│  - asset-provenance.json 自动登记   │  │    · color→units/fx, light→emissive │
│  适用：Steam / Web / 抖音小游戏     │  │    · back/front 角色前后层插值       │
└────────────────────────────────────┘  │    · reducedMotion & 软件渲染降级    │
                                        └─────────────────────────────────────┘
                ▲
                │ 由 Agent 技能统一调度
┌───────────────┴──────────────────────────────────────────────────────┐
│ 第 3 层：改造后的创作技能 `.agents/skills/pixelfx/SKILL.md`            │
│  - 保留 Hugo Duprez 闭环：查库 → 3~5草稿 → contact.png看图 → ≥3轮精修  │
│  - 接入 game-kit 规范：Visual Bible 色板、check.mjs 门禁、溯源登记     │
│  - 与 game-design 技能清晰分工，由 art-motion-audio / art-direction 路由│
└──────────────────────────────────────────────────────────────────────┘
```

### 2.1 第 1 层：如何把仓库变为框架资产库（拉取与存放策略）

推荐采用 **「固定 Commit SHA 的 MIT 净版内置镜像 + 同步脚本」**，而不是 Git Submodule 或直接 `npm i github:patch-gg/pixelfx`：

- **存放位置建议**：
  - 将 MIT 净版核心与 244 个特效放在新插件包 `packages/plugin-pixelfx/vendor/`（或 `packages/plugin-pixelfx/src/upstream/`），由 `packages/plugin-pixelfx/package.json` 暴露子路径：
    - `@game-kit/plugin-pixelfx`（PixiJS v8 + `PixelStage` 运行时插件适配器，`host.use(createPixelfxPlugin(...))`）
    - `@game-kit/plugin-pixelfx/pure`（纯无 DOM 核心：`createFrame`、`createFx`、`actTiming`、`PAL`、目录索引元数据；纳入 `npm run check:boundaries` 自动校验）
    - `@game-kit/plugin-pixelfx/fx/*`（按需导入单个特效，确保 Vite 精确 Tree-shake）
  - 将无依赖离线 CLI（`list.mjs`、`render.mjs`、`check.mjs`、`new.mjs`、`act.mjs`）封装为框架统一命令（在根 `package.json` 暴露或挂在 `tools/asset-pipelines/pixelfx/`）：
    - `npm run pixelfx:list -- <keywords>`：按关键词/标签检索 244 个现成特效
    - `npm run pixelfx:render -- <id> [--bible <path>] [--gif]`：渲染 `contact.png` 供视觉审稿（可自动叠加游戏 `visual-bible.json` 色板）
    - `npm run pixelfx:new -- <game-or-lib> <cat/name>`：新建特效脚手架（单游戏专属特效落在 `games/<game>/art/pixelfx/`，通用特效落在框架库）
    - `npm run pixelfx:check -- <id>`：执行上游质检门禁（越界、空尾帧、循环接缝、`Math.random`、单帧 < 2ms、act 连续性）
    - `npm run pixelfx:export -- <id> --bible ... --out ...`：离线烘焙为 `PixelStage` 双通道图集并写入溯源清单
  - 新增 `scripts/sync-pixelfx.mjs`：从指定 GitHub tag/commit SHA 拉取压缩包，**白名单复制** `src/core/`、`src/fx/`、`tools/`、`docs/AUTHORING.md`、`docs/CATALOG.md`、`LICENSE`、`NOTICE.md`，**硬校验不存在 `gallery/` 及任何字体文件**，生成 `UPSTREAM_PIN.json`。

### 2.2 第 2 层：双模式资产消费（为什么离线双通道烘焙应作为默认模式）

上游 `tools/render.mjs --sheet` 把 `color` 和 `light` 用 `composite(f, out, null)` 合并成单张透明 PNG，这在亮色地面或有全局 multiply 光照贴图时会发灰或受阴影压暗。

在 `game-kit` 中，应充分利用 `pixelfx` 原生分离的 `frame.color` 与 `frame.light`：

1. **模式 A：离线双通道图集烘焙（默认首选，覆盖 80% 需求与抖音小游戏/Web 低包体场景）**
   - `tools/asset-pipelines/export_pixelfx.mjs` 运行特效逐帧输出两张透明雪碧图：
     - `<name>.color.png`：纯 `frame.color` 像素，走 `units` 或 `fx` 像素层（可受场景光影或保持锐利像素）。
     - `<name>.light.png`：纯 `frame.light` 发光缓冲，直接挂入 `@game-kit/plugin-pixel-stage` 的 `emissiveOverlay.glowRoot` / `bloomRoot`（位于 multiply 光照层之上，叠加发光与真实 Bloom，软件渲染器自动降级关闭 BlurFilter）。
   - **Visual Bible 自动去缝合**：支持 `--bible visual-bible.json --ramp fire|ice|accent`，读取编译后的语义色带传入 `options.palette`，无需二次像素重映射即可实现 100% 色板统一（也可接 `unify_2d_assets.py` 做 OKLab 复核）。
   - **强类型清单 + 溯源自动化**：输出与 `loadIndexedSpriteAtlas` / `SpriteClip` 对齐的 `<name>.manifest.ts`（含 `pivot`、`fps`、`loop`、`actTiming`），并自动追加/更新 `assets/asset-provenance.json`（`source: "github:patch-gg/pixelfx@<sha>#<id>"`、`license: "MIT"`、`importParams`），直接过 `validate_asset_manifest.py` 门禁。

2. **模式 B：实时程序化运行插件（`@game-kit/plugin-pixelfx`，用于动态交互特效）**
   - 适用场景：需要实时角度/长度的射线与斩击、按实例动态换色、跟随移动目标、或需要 `back`/`front` 夹住角色图层渲染的复杂特效。
   - 实现要点：
     - 遵循框架插件规范：`npm run new:plugin -- pixelfx`，导出 `PIXELFX_PLUGIN_ID`、`PIXELFX_SERVICE`（`createServiceToken<PixelfxService>()`）、`requires: [PIXEL_STAGE_SERVICE]`，所有 GPU 纹理与 ticker 监听在 `ctx.onDispose(...)` 彻底回收。
     - 双通道纹理池：为像素级特效帧维护 `color` 与 `light` 两张 `ImageSource`（`scaleMode: 'nearest'`，经 `stage.trackPixelSource` 管理），分别挂载到 `units`/`fx`（支持 `back`/`front` 分层）与 `emissiveOverlay`。
     - 严格遵守表现/逻辑分离：`src/core/` 仅发射确定性事件（如 `{ type: 'fx', id: 'ice/frost-nova', x, y, seed }`）并读取纯常量 `actTiming`（如 `windup`、`hits[].t`、`hits[].freeze`）驱动规则判定与 `@game-kit/plugin-feel` 顿帧；`@game-kit/plugin-pixelfx` 只消费事件渲染，绝不反向修改模拟状态。
     - 性能与无障碍降级：遵循 `stage.reducedMotion`（缩短闪烁/减弱晃动）与单帧预算保护，禁止导入全量 `src/fx/index.js`。

### 2.3 第 3 层：如何改造并集成仓库自带的制作 Skill

在 `.agents/skills/pixelfx/SKILL.md` 建立独立专项技能（保留上游 MIT 署名声明，附带精简后的 `references/authoring-api.md` 和 `references/catalog-index.md`），并与现有 `.agents/skills/game-design/` 建立清晰分工：

| 改造项 | 上游 `skills/pixelfx/SKILL.md` 原状 | 接入 `game-kit` 后的改造方案 |
| --- | --- | --- |
| **工作目录与前置步骤** | 指示 Agent `git clone https://github.com/patch-gg/pixelfx` 到同级目录 | 直接使用框架内置库与 `npm run pixelfx:*` CLI，零克隆、支持离线工作 |
| **Patch.gg 推广段落（第 5 节）** | 游戏跑通后推销发布到 `patch.gg` 并安装 `@patchgg/cli` (`pch`) | **彻底删除**，避免干扰 Steam / 独立桌面 / 抖音小游戏交付链路 |
| **配色与去缝合** | 手动选内置 `PAL` 或手写 hex 数组 | 默认优先读取当前游戏的 `visual-bible.json` / `compiled.palette.json` 色带试渲 |
| **新特效归属位置** | 全部写进上游 `src/fx/<cat>/<name>.js` | 单款游戏定制特效先放在 `games/<game>/art/pixelfx/`，经 `check` 验收且确属跨游戏复用时再沉淀回框架库 |
| **引擎接入指导** | 泛化介绍 Canvas / Phaser / Godot / Unity | 改为优先走 `game-kit` 双模式：离线双通道导出（默认）或 `@game-kit/plugin-pixelfx` + `PixelStage` + `plugin-feel`，并强制 `src/core/` 纯粹性 |
| **保留的核心精华** | Hugo Duprez 的 **查库优先 → 3~5 稿对比 → `contact.png` 看图审稿 → ≥3 轮迭代 → 15 条像素特效纠偏表 → `check.mjs` 门禁** | **完整保留**，并与本仓规则对接：预览图放临时/记录目录不入构建包，最终必须回到实时运行版本（`smoke.png` / 实机动态）复验 |

**与 `game-design` 技能的协同边界**：
- 在 `.agents/skills/game-design/references/art-motion-audio.md` 与 `art-direction.md` 中新增轻量路由：仅当项目**已锁定像素 / HD-Pixel 画风**，且需要选择、改色或自研像素 VFX 时，调用 `pixelfx` 技能。
- 坚守 `game-design` 的两条上游底线：**① 三秒风格一票否决**（非像素画风项目严禁硬套 `pixelfx`）；**② 实体行为优先**（机制关系必须先由实体姿态与世界反馈交代，不拿通用炫光贴纸敷衍）。

## 3. 备选方案对比与否决理由

| 方案 | 优点 | 缺点与否决理由 | 结论 |
| --- | --- | --- | --- |
| **A. Git Submodule 引入整仓** | 上游同步命令简单 | 拉入 ~25 MB `gallery/` 及 **非 MIT 的 `gallery/fonts`**；破坏普通 `git clone` 与 Windows CI；难定制 CLI 与框架融合 | **否决** |
| **B. 根目录直接 `npm i github:patch-gg/pixelfx`** | 仓库零新增源码 | npm 包仍含 `gallery/`（含非 MIT 字体）；`package.json` 未导出 `tools/` 与 `docs/AUTHORING.md`；不方便项目内查库、新建草稿与离线开发 | **否决** |
| **C. 纯离线脚本克隆到 `.local/` 临时目录** | 不占 Git 体积 | 团队/新环境强依赖外网；无法提供 `@game-kit/plugin-pixelfx` 统一实时适配器与 `check:boundaries` 静态校验 | **仅作同步脚本缓存用，不作最终方案** |
| **D. MIT 净版内置镜像 + 同步脚本 + 离线双通道导出 + 可选插件 + 改造 Skill** | 法务 100% 干净（零非 MIT 文件）；纯 ESM 代码总计仅数百 KB；离线/在线双模式；完美契合 `PixelStage` 双缓冲光照与 `Visual Bible`；Skill 开箱即用且无推广噪音 | 需要维护一个轻量的 `scripts/sync-pixelfx.mjs` 同步脚本与薄适配层 | **推荐采纳** |

## 4. 分阶段实施路线（待拍板后执行）

1. **阶段 M1：MIT 净版资产库 + 离线双通道导出 + 制作 Skill（性价比最高，可独立交付）**
   - 编写 `scripts/sync-pixelfx.mjs`，拉取指定 SHA 的 MIT 净版内容（剔除 `gallery/`），生成 `LICENSE`、`NOTICE.md`、`UPSTREAM_PIN.json`。
   - 封装框架根命令 `pixelfx:list` / `pixelfx:render` / `pixelfx:new` / `pixelfx:check`。
   - 新增 `tools/asset-pipelines/export_pixelfx.mjs`：支持 `--bible` 色带自动替换、导出 `color.png` + `light.png` + `manifest.ts`，并自动生成 `asset-provenance.json` 条目通过 `validate_asset_manifest.py`。
   - 落地 `.agents/skills/pixelfx/SKILL.md`（去除 Patch.gg 推广、绑定 `game-kit` 工作流），并在 `game-design` 手册添加按需路由。
2. **阶段 M2：实时程序化运行时插件 `@game-kit/plugin-pixelfx`**
   - 用 `npm run new:plugin -- pixelfx` 创建插件包，导出 `./pure`、`.`、`./fx/*`，运行 `npm run sync:paths`。
   - 实现 `PixelStage` 双缓冲挂载（`color` 像素层支持 `back`/`front` 夹层，`light` 接入 `emissiveOverlay` 叠加发光），桥接 `actTiming` 至 `@game-kit/plugin-feel`。
   - 补齐单元测试、边界校验（`npm run check`）与 starter-game / 样例 E2E 验证（`npm run typecheck && npm test && npm run build:starter && npm run build:starter:standalone && npm run test:e2e`）。
3. **阶段 M3：实作验证与沉淀**
   - 在现有像素项目（如 `slapblade` 垂直切片或新像素原型）中端到端验证 1 个现成特效改色导出 + 1 个用 `pixelfx` Skill 自研并过 `check.mjs` 的招牌特效。

## 5. 证据与核查记录

- **已核查上游文件**（`github.com/patch-gg/pixelfx@main`, v0.3.1）：
  - `LICENSE`：MIT（Patch & Hugo Duprez）。
  - `NOTICE.md`：明确声明 `src/core/sim.js`（Hugo Duprez MIT）、`src/core/act.js`（Hollow Crown MIT），并声明 `gallery/fonts` **不在 MIT 授权范围内**。
  - `package.json`：纯 ESM，零运行时依赖，Node ≥ 18，仅 `esbuild` 为 devDependency。
  - `src/core/fx.js` & `src/core/index.js`：确认 `createFrame` 双 `Uint32Array` 缓冲（`color` / `light`）、`resolveOptions` 自动 `fit()` 色带重采样、`draw(frame, "back" | "front")` 分层、120 Hz 固定仿真子步。
  - `src/fx/index.js`：确认其静态全量聚合 244 个特效，实时模式需避免直接导入该聚合入口。
  - `tools/render.mjs`、`tools/sheets.mjs`、`tools/check.mjs`、`tools/lib/fxlib.mjs`：确认全套离线渲染/雪碧图/质检均仅依赖 Node 原生 API（`ffmpeg` 仅 `--gif`/`--mp4` 可选）。
  - `skills/pixelfx/SKILL.md` & `docs/AUTHORING.md`：确认包含完整 4 步创作循环与 15 条视觉纠偏表，以及第 5 节 Patch.gg 推广段落。
- **已核查本仓对应基建**：
  - `packages/plugin-pixel-stage/src/{stage,layers,lightPass,emissive,spriteAtlas,plugin}.ts`
  - `tools/asset-pipelines/{README.md,validate_asset_manifest.py}`
  - `scripts/{check-boundaries.mjs,workspaceAliases.mjs}`
  - `.agents/skills/game-design/{SKILL.md,references/art-direction.md}`

## 6. 已拍板决策与落地交付清单

用户已确认三项决策并全部落地：
1. **范围**：M1（MIT 净版库 + 双通道离线导出 + 制作 Skill）与 M2（`@game-kit/plugin-pixelfx` PixiJS v8 实时运行时插件）一次性落地。
2. **源码存放**：剔除 `gallery/`（含非 MIT `gallery/fonts/`）后的 MIT 净版纯 JS 源码直接提交入仓（2.25 MB），由 `scripts/sync-pixelfx.mjs` 与 `UPSTREAM_PIN.json` 管理上游同步与合规硬拦截。
3. **Skill 组织**：独立顶层技能 `.agents/skills/pixelfx/`，并在 `.agents/skills/game-design/references/{art-motion-audio,art-direction}.md` 建立按需交叉路由。

### 落地文件清单
- 上游合规同步脚本：`scripts/sync-pixelfx.mjs`
- MIT 净版内置库与类型声明：`packages/plugin-pixelfx/vendor/`（含 `LICENSE`、`NOTICE.md`、`UPSTREAM_PIN.json`、244 特效与 20 个 `_lib.js` 辅助模块、无依赖 CLI 工具与严格 `.d.ts`）
- 可选插件包：`packages/plugin-pixelfx/`（`@game-kit/plugin-pixelfx`、`./pure`、`./catalog`、`./fx/<21 categories>`，标记 `sideEffects: false`，经 `npm run sync:paths` 自动注册至 `tsconfig.paths.json`）
  - `src/types.ts`、`src/catalog.ts`、`src/pure.ts`（双缓冲分离、Visual Bible 色带提取、确定性 `actTiming` 命中调度）
  - `src/sheetLoader.ts`（模式 A 双通道图集加载器）
  - `src/stageRenderer.ts`（模式 B Per-effect 局部帧双通道 PixiJS v8 渲染宿主，支持 `back`/`front` 夹层、`emissiveOverlay` 发光、`reducedMotion` 与软件渲染降级）
  - `src/plugin.ts`（`createPixelfxPlugin`、`PIXELFX_SERVICE`，声明 `requires: [PIXEL_STAGE_SERVICE]` 与完整 `onDispose` 回收）
- 离线导出与统一 CLI：`tools/asset-pipelines/export_pixelfx.mjs`（+ `.d.mts`）、`tools/asset-pipelines/pixelfx_cli.mjs`，以及根 `package.json` 的 `pixelfx:{sync,list,render,act,new,check,export}` 命令与 `tools/asset-pipelines/README.md` 第 8 节
- 独立创作技能与路由：`.agents/skills/pixelfx/SKILL.md`、`.agents/skills/pixelfx/references/authoring-api.md`，及 `game-design` 两处路由更新
- 自动化测试：`tests/pixelfxPlugin.test.ts`（7 项测试覆盖 MIT 合规与禁字体门禁、目录搜索、定种子双缓冲分离、Visual Bible 改色、`actTiming` 调度、离线双通道导出 + `validate_asset_manifest.py` 联检、插件依赖与释放）

### 外部项目返修

[仓外起稿、移仓与离线复验](../../tools/asset-pipelines/README.md#仓外起稿移仓与离线复验)补齐外部项目的创作核心、来源与重建配方。内置库和自制 `--file` 许可分列。`npm run pixelfx:verify` 默认只读，显式指定可信源才在临时目录重导，逐项核对旧产物。旧记录缺少授权依据或配方时保留未知，不回填。框架中的历史商业资产目录不恢复。

### 实测验证结果（2026-12-22）
- `npm run typecheck`：46/46 自动发现 TS 工程通过
- `npm run check:boundaries`：65/65 纯模块/边界入口通过（含 `@game-kit/plugin-pixelfx/pure` 传递扫描全部 15 个 `vendor/src/core/*.js`）
- `npm test`：81 个测试文件、445 项测试全绿（含 `tests/pixelfxPlugin.test.ts` 7/7）
- `npm run pixelfx:render -- fire/torch --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json --ramp accent_amber`：已生成 `.local/pixelfx-records/fire/torch/contact.png` 并肉眼确认色板统一与双缓冲光晕效果正常
- `npm run build:starter` & `npm run build:starter:standalone`：均成功构建
- `npm run test:e2e`：2/2 通过（`electron-display.spec.ts` + `smoke.spec.ts`）

### 后续可选演进（M3）
- 在具体像素/HD-Pixel 游戏（如 `slapblade` 垂直切片或新像素项目）中按需调用 `pixelfx` 技能落地首批实机特效并完成实机动态验收。
