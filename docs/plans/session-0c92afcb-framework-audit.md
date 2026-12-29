# 会话 `0c92afcb`（970 步实战）框架与工具链优化审计方案

> 2026-12-24 · 基于 `E:\myupgame`《灵境饲兽》完整 970 步开发会话（`0c92afcb-2681-41f4-925f-91b3edd5e8fc`）的日志、实机截图、用户反馈与源码复盘，梳理并已全量落地 `game-kit` 框架、资产管线、门禁与技能的三批优化升级（SDK `v0.2.0`）。

## 1. 已验证生效的框架能力（保持不回退）

1. **`v0.1.1` 去 Web 化 UI 底座与 `gk:audit-ui --pixel`**：《灵境饲兽》接入 `@game-kit/plugin-ui-kit`、`compile_visual_bible.py`（自托管 `Fusion Pixel 12px` + 像素九宫格 `frame_jade.png`）与 `gk:audit-ui` 后，UI 从 165 处违规收敛至 `0` 违规（实机验证见 `E:\myupgame\.local\ui-audit\state-1-strip-stage.png`、`state-2-btn-build.png`、`state-3-btn-tech.png`）。
2. **`@game-kit/plugin-pixel-stage` 2D 法线光照与双轨舞台**：`createNormalLightFilter` 撑起了暮色冷月 × 暖金千灯的实时动态受光。
3. **外部 SDK 解耦与 `cleanNpmEnv()`**：`E:\myupgame` 独立运行、升级 `v0.1.1` 与技能同步全过程零路径冲突、零 `EALLOWSCRIPTS` 报错。

## 2. 会话暴露的 8 项框架与工具链优化点

### P0 · 直接导致实机 Bug 或迫使项目大规模重复造轮子

#### 2.1 AI 母图 / 高精参考 → HD-Pixel 多通道资产管线缺失（最重耗时痛点）
- **证据**：第 606–970 步（约 360 步、16+ 次 `image-generator`、20+ 次临时 `python -c` 与 475 行手写 `E:\myupgame\scripts\build_eastward_twilight_assets.py`）。用户对标 *Eastward / Dave the Diver / The Last Night* 质感后，纯 `pxl` 代码绘制大场景与精细有机体迅速碰到上限；而框架现有 `tools/asset-pipelines/unify_2d_assets.py` 仅支持简单硬阈值裁切 + `NEAREST` 缩放 + OKLab 换色，缺少：
  1. 品红/绿幕抠图与**暖色安全去溢色**（chroma despill，不伤灯火/金橙色）；
  2. 高清母图下采样（LANCZOS/Box + 二值硬 Alpha + 孤点清理，防 `NEAREST` 锯齿噪点）；
  3. 自动烘焙切线空间法线图（`_n.png`）与灯火/阵纹自发光遮罩（`_emissive.png`）；
  4. 多层透明天空宽幅拼接与水平羽化预览。
- **提案**：新增统一离线管线 CLI（如 `tools/asset-pipelines/forge_hd_pixel.py`，外部项目暴露为 `gk:forge-pixel`），并与 `pixel-art` 技能联动，在立项/美术阶段明确**“小图标/九宫格/规则几何走 `pxl`，大型复杂多层场景与精细角色走 AI/参考母图 + `forge_hd_pixel` 三通道（漫反射/`_n`/`_emissive`）管线”**，避免先花上百步手写 `.px.js` 大场景再全部推倒重来。

#### 2.2 `@game-kit/plugin-pixel-stage` 缺原生透明画布，`@game-kit/desktop-host` 缺桌面伴侣壳
- **证据**：第 665–723 步。`packages/plugin-pixel-stage/src/stage.ts` 固定写入不透明 `background: options.backgroundColor ?? 0x090c12`，不支持 `backgroundAlpha: 0`，迫使项目整份复制出 180 行 `E:\myupgame\src\view\transparentStage.ts`。同时 `desktop-host` 尚无透明无边框、贴底停靠、空区鼠标穿透和系统托盘桥接能力，项目只能留 `window.__MYUPGAME_TRAY__` 占位。
- **提案**：
  - `PixelStageOptions` 增加 `backgroundAlpha?: number`（为 `0` 时透传给 Pixi `app.init` 并设 `canvas.style.background = 'transparent'`）。
  - `@game-kit/desktop-host` 增加可选 `companion` 窗口配置（`transparent`, `frame: false`, `alwaysOnTop`, `skipTaskbar`, 工作区贴底定位、空区 `setIgnoreMouseEvents(true, { forward: true })` 与 `Tray` 菜单事件桥）。

#### 2.3 `@game-kit/plugin-pixelfx` 循环特效无自动停止机制导致实机永久残留
- **证据**：第 523–539 步用户直报“特效触发了不会消失”。`packages/plugin-pixelfx/src/stageRenderer.ts` 仅靠 `entry.instance.done()` 清理，但库内大量特效（`heartPickup`、`leafStorm`、`fountain`、`sunburst`、`blessing`、`sparkArc` 等）自带 `meta.loop: true`，直接 `host.play(mod, opts)` 永远不会结束，必须由每个游戏手写定时 `handle.stop()`。
- **提案**：在 `SpawnPixelfxOptions` 增加 `durationSec?: number`（到期自动触发 `stop()` 平滑收尾），并提供 `playOneShot`（对 `meta.loop` 特效默认以单周期 `meta.duration` 或显式 `durationSec` 自动停止），彻底消灭“忘写 stop 导致特效钉死在屏幕上”的整类 Bug。

#### 2.4 `pxl_cli.mjs` 外部项目构建时把预览图写进了框架仓 `.local/`
- **证据**：第 373、392、412 步命令输出 `-> previews: E:\game-kit\.local\pxl-previews\landmarks`。根因在 `tools/asset-pipelines/pxl_cli.mjs:20` 写死了 `DEFAULT_PREVIEW_ROOT = join(REPO_ROOT, '.local', 'pxl-previews')`。
- **提案**：默认预览目录改为基于 `process.cwd()`（`join(process.cwd(), '.local', 'pxl-previews')`），仅在框架仓内运行时落在 `E:\game-kit\.local\`，保持外部独立仓产物完全自洽。

---

### P1 · 门禁补盲、UI 交互防吞点击与增量品类数值支持

#### 2.5 `@game-kit/plugin-ui-kit` 补充“结构构建 vs 高频补丁”范式，防帧循环重建 DOM 吞点击
- **证据**：第 540–553 步用户直报“按钮卡卡的、容易无反应”。原因是 `rAF` 里把 `countUp` 滚动数字拼进 `lastHudSig`，每秒数十次清空重建抽屉 `innerHTML`，鼠标按下到松开之间按钮已被销毁。
- **提案**：在 `plugin-ui-kit` 提供轻量 `createKeyedList` / `createPanelBinder`（显式拆分 `structuralKey` 重建与 `patch` 增量更新），并在 `art-ui.md` 明文禁令：**严禁在 `requestAnimationFrame` 中用滚动数值触发含交互按钮容器的 `innerHTML` 重建**。

#### 2.6 `scripts/audit-ui.mjs` 增加抽屉覆盖校验 + `art-ui.md` 补桌面伴侣交互规范
- **证据**：
  - `E:\myupgame\.local\ui-audit\ui-audit-report.json` 中，`initial` 态因默认零 HUD 使得 `platformFonts: {}`，后续仅点 `#strip-stage` 与 `#btn-hide-hud` 未展开任何抽屉就报 `ok: true, issueCount: 0`。
  - 第 509–510 步与第 591 步用户先后纠正“桌面伴侣默认不常驻 UI”“鼠标滑过场景不要弹出描述文字框”。
- **提案**：
  - `audit-ui.mjs` 增加 `--expect-visible <selector>`（验证 `--click` 真打开了面板）并在报告中提示 `uncoveredHiddenPanels`（检测到存在隐藏的 `.gk-panel` / 抽屉从未在本次审计中展开时发出提醒）。
  - `art-ui.md` 新增**桌面伴侣模式规范**：默认仅常驻游戏场景、左键/托盘唤出 HUD、场景内禁悬停大块说明浮窗。

#### 2.7 `@game-kit/sim-tools` 缺少挂机/增量游戏数值节奏诊断
- **证据**：第 254、275 步用户连续两次打回“数值膨胀太快、科技树很快就升完了”。现有 `sim-tools` 的 `experienceDiagnostics` 偏局内胜负与肉鸽/动作平衡，对挂机增量的“1min / 10min / 30min / 2h 纯挂机 vs 主动收益曲线、科技树全解锁耗时、乘区雪球失控预警”没有自动检测。
- **提案**：在 `@game-kit/sim-tools` 新增 `analyzeIncrementalPacing`（接受挂机策略与主动策略，输出节点解锁时间表、全内容通关预估时长、主动/挂机收益杠杆比与过快膨胀/死水期告警），并在 `economy-monetization.md` 沉淀增量游戏标准数值骨架（如成本指数 vs 产出乘区解耦、阶段软瓶颈）。

---

### P2 · 单体审计误杀与细节打磨

#### 2.8 `audit_pixel_craft.mjs` 对植物/建筑类剪影的 `SILHOUETTE_HOLES` 过于一刀切
- **证据**：第 392、412 步。40×44 古树树冠枝叶间的 2 个 1px 透空孔被 `SILHOUETTE_HOLES (limit 0)` 拦停。
- **提案**：`audit_pixel_craft.mjs` 新增 `--max-holes <n>` 或 `--role character|prop|foliage`（角色/图标默认 `0`，植物/建筑/镂空器物允许可控数量的透空孔）。

## 3. 实施状态与验证证据（三批全量完成）

- [x] **第一批**：
  - `@game-kit/plugin-pixel-stage`（`packages/plugin-pixel-stage/src/stage.ts`）：新增 `backgroundAlpha?: number`，支持 `backgroundAlpha: 0` 原生透明画布。
  - `@game-kit/plugin-pixelfx`（`packages/plugin-pixelfx/src/stageRenderer.ts`）：新增 `durationSec` 自动停止淡出（含兜底超时清理）与 `playOneShot(mod, opts)`，彻底解决 `meta.loop: true` 特效残留不消失问题。
  - `tools/asset-pipelines/pxl_cli.mjs`：默认预览目录与相对溯源路径改为基于 `process.cwd()`，杜绝外部项目预览泄漏进框架仓 `.local/`。
  - `tools/asset-pipelines/audit_pixel_craft.mjs` + `.d.mts`：新增 `--role character|prop|foliage|architecture` 剪影容差档位，消除古树/建筑镂空透空误杀。
  - `scripts/audit-ui.mjs` & `.agents/skills/game-design/references/art-ui.md`：新增 `--expect-visible`、`--fail-on-uncovered` 与 `uncoveredHiddenPanels` 隐藏面板覆盖报告，并沉淀桌面伴侣零常驻 HUD / 禁场景悬停大浮窗 / 禁 `rAF` 重建 `innerHTML` 规范。
- [x] **第二批**：
  - `tools/asset-pipelines/forge_hd_pixel.py` + `package.json`（`pixel:forge-hd`）+ `scripts/game-kit-sdk.mjs`（`gk:forge-pixel`）+ `.agents/skills/pixel-art/SKILL.md`：落地 AI/高精母图 → HD-Pixel 多通道离线管线（品红/绿幕暖色安全抠图、LANCZOS 下采样硬二值化、羽化、可选 OKLab 色板统一、自动烘焙切线空间 `_n.png` 与暖/冷光 `_emissive.png`）。
  - `@game-kit/sim-tools`（`packages/sim-tools/src/incrementalPacing.ts`）+ `.agents/skills/game-design/references/economy-monetization.md`：新增纯规则挂机/增量节奏审计 `analyzeIncrementalPacing`（识别通胀失控、60 秒集中解锁崩盘、挂机断底、主动收益杠杆不足与中盘死水）。
  - `@game-kit/plugin-ui-kit`（`packages/plugin-ui-kit/src/{components,plugin,index}.ts`）：新增 `createKeyedList` / `ui.keyedList` 与 `createPanelBinder` / `ui.panelBinder`，分离结构重建与高频就地补丁，根治滚数字吞点击。
- [x] **第三批**：
  - `@game-kit/desktop-host`（`packages/desktop-host/src/{companion,hostApp,preload,index}.ts`）：落地纯几何定位 `computeCompanionBounds`（`bottom|top|left|right` 贴边）、透明无边框置顶跳过任务栏窗口、`setIgnoreMouseEvents` 空区鼠标穿透 IPC、`Tray` 托盘菜单转发及 `exposeDesktopHostPreload({ enableCompanion: true })`。
- [x] **回归与全仓验收通过**：
  - 新增 `tests/session0c92afcbUpgrades.test.ts`（6 项全覆盖三批能力）及 `tests/externalSdk.test.mjs` 新脚本断言。
  - `npm run check`：36 个工程 `typecheck` + 49 个 `check:boundaries` 全通过。
  - `npm test`：79 个测试文件 / **486 项测试通过**。
  - `npm run build:starter` + `npm run build:starter:standalone` + `npm run test:e2e`（3/3 通过，7.6s）。
  - `npm run calibrate:fun`：坏版本 20/20 命中、原版 4/4 零误报。
  - `npm run sdk:pack -- --version 0.2.0`：打出完整 22 包 `v0.2.0` SDK（3114.0 KB）至 `.local/sdk-releases/0.2.0`。

## 本轮框架优化：从选工具到实际加载

**用户已确认以下四项优化。** 以《灵境饲兽》第二次复核为反例，在框架实现，独立目录验收。见[正常入口和使用条件](../../tools/asset-pipelines/README.md#既有像素精灵改版)。没有修改在用项目、同步其技能、发布 SDK、运行模型或替用户选择素材。

| 优先级 | 决定与交付 | 验收与停止条件 |
| --- | --- | --- |
| P0 主动选择 | 保留 `gk:art` 入口，按输入类型、模型可用性、项目约束和已有素材，先选代表作；生成可编辑的相对路径清单 | 先出一件，不强制生图；缺模型、已有成稿、同名不同目录、动画不拆成静态帧冒充完成 |
| P0 证据分层 | 离线候选和合成不算实机；真实浏览器区分已见面板、未覆盖项与按路径核对的实际响应；正式批准仍属项目 | 默认页零问题不等于全覆盖；同名异物、漏载、旧版字节、点击失败不能标全过；匹配也不证明在镜头中可见 |
| P1 批量精灵 | 复用既有 `batch`、逐项提示、共用模型服务与续作。统一归格、透明边界、色板、落点和前后对照，输出独立候选 | 不动原稿；保留子目录，失败和缺项逐一报告；不得把未完成任务当成通过；能复用已有增强结果而不重跑推理 |
| P1 多姿态 | 用明确的动作顺序对照改前改后；同画布也要看轮廓、支点、颜色、跨动作和循环接缝 | 正常动作与全静止、只改待机、移位、改色、遗漏分别验证。风险提示不自动改帧、删帧或推断玩家感受 |

不把所有游戏迁到一套渲染器，不把工具数量或自动分数当成美术质量。新入口只处理相应的静态 PNG；已建立的图集、动作编辑和场景路径继续用 `sheet`、`cut`、`chroma`、`transitions` 和 `stage`。验收后再决定是否有真实跨项目需求扩展。

### 四项优化的交付与证据

- **先识别任务，不默认重绘。** `game-design`、`pixel-art`、`local-art` 和新项目指引均在批量制作之前提示选路。`plan` 查本机文件，不生成图片；有 `smooth` 规范就提示通用管线。试稿阶段可不写计划、不加载权重。[判断练习 E136–E138](../../.agents/skills/game-design/evals/execution.md#既有游戏换图实战反例)给出改变决策的反例；未做无人提醒条件下的模型采用率对照，不能保证每个客户端自动选择这一路。
- **先试一件，剩下的可分批生成。** [仓内原生试片](../../test-results/sprite-production-Fd5bnRie/first/compare.png)取已有隼盔骑士的接触帧。`batch --pilot --dry-run` 仅选第 014 帧，186×146 居中 2× 放入 512 方图，本机有 Krea 2 Turbo 文件；清单另有 013、015。两批的独立提示、整数还原、白色细节与过时结果拦截走回环协议测试；这不是模型画质实测。手修稿由 `finish --candidates` 独立交付原生 PNG 及[逐件清单](../../test-results/sprite-production-Fd5bnRie/review/review.json)。不再需要在项目脚本中自行管理模型端口和每件取样位置。
- **检查改变了哪一帧。** [三帧对照](../../test-results/sprite-production-Fd5bnRie/poses/sequence-000-000.png)与[量测](../../test-results/sprite-production-Fd5bnRie/poses/report.json)：只有 014 改动 34 像素，透明轮廓和估计支点未变，前后两条边都比较到；`mixed-updates` 提示检查有意局部返修，不误作必须整套重绘。缺帧不跨过连接；正常大步、静止保持、循环末帧冻结、纯色变化、同尺寸位移等另有回归。支点不是碰撞点，平均色不替代局部着色复核。
- **实载与正式验收分开。** 用独立页面正常 GET 三张候选，Edge [首屏](../../test-results/sprite-production-Fd5bnRie/review/live/initial.png)隐藏抽屉，点击后[显示三帧](../../test-results/sprite-production-Fd5bnRie/review/live/state-1-show.png)。[浏览器记录](../../test-results/sprite-production-Fd5bnRie/review/live/ui-audit-report.json)三件均 `matched`、`incomplete: false`、`acceptance: not-evaluated`。独立反例覆盖同名不同路径、旧字节、漏请求、非 GET、404、点击失败、隐藏后移除和同类抽屉。真实响应不能推断画面已经绘制，更不能推断游戏验收、人工选稿或发版批准。
- **独立消费者。** [临时仓外游戏](../../test-results/sprite-production-Fd5bnRie/consumer.json)由现有 `0.4.0` 制品建项，未安装游戏运行依赖；新项目的 `npm run gk:art` 直接使用框架工作区，隔离模型目录为空时能正确分流。试稿 1、余项 2，三份成品摘要与框架入口一致，动作检查同结果。重复同步预览无差异，项目自改 `local-art` 后只报该技能冲突，没有覆盖。

**框架侧四项已交付。** [另一份临时项目](../../test-results/sprite-production-Fd5bnRie/installed.json)通过 CLI 按本机已有 `0.4.0` 建项，实际离线安装并核对 7 个 SDK 锁包，类型检查、生产构建、`gk:inspect`、技能同步预览及项目自身 `gk:art plan → batch --pilot --dry-run → finish → continuity` 通过。此处仍以现成改稿验证交付，不是生成模型推理。

| 复验 | 结果与限制 |
| --- | --- |
| `tools/asset-pipelines` 中 `python -B -m unittest art_plan_test art_continuity_test art_jobs_test art_stage_test art_grid_test` | 30/30。固定倍率采样一度遗漏格点偏移表，改为与 `grid` 共用构造器后复验通过。较大范围的离线发现命令先前在 60 秒到期，不计全套通过。 |
| `npm test -- --maxWorkers=1 tests/liveUiAudit.test.mjs` | 6/6。实测一次 Edge 启动 14.65 秒、退出 36.15 秒，测试共享进程但逐次新建隔离上下文，CLI 独立进程路径另测。 |
| `npm test -- --maxWorkers=1 tests/localArt.test.mjs tests/session0c92afcbUpgrades.test.ts --testTimeout=45000` | 12/12。既有选稿与时序案例默认 5 秒曾超时；未改既有测试时限。 |
| `tests/externalSdk.test.mjs` | 既有 15 秒视口用例与 60 秒双版本打包准备超时，不计通过。上面的已安装临时项目直接验证本次入口，不替代双版本打包、升级与完整发布验收。 |
| `npm run calibrate:fun` / `npm run calibrate:experience` | 分别命中全部 20 / 16 个缺陷对照，4 / 5 个正常对照均无误报。 |

本机示例不随 SDK 分发。下一次若用于实际游戏，由游戏侧按授权保留原件，用同版本、同倍率、正常操作和满场画面核对点击、遮挡与动态切换。这不是对上述十座奇观替换后的追认。

## 4. 历次项目接入

早期复核时，项目指向 SDK `0.1.1`，有自定义 `transparentStage.ts` 和窗口穿透处理。撤回直接删除本地实现的建议：即使换用新包，等比缩放、窗口展开、穿透和多屏记忆仍须按项目行为对照。后续设计、美术试点见[专业制作方案](commercial-slice.md#首作优先级与专业制作)。当前锁包见下文。

### 灵境饲兽第二次复核：21f37f58

2026-12-29，对照 Antigravity 会话 `21f37f58-3088-4cd6-bb71-e3a64e6794fc`（以下为步骤号，截到 418）、本机 `E:/myupgame` 源码、锁文件和候选目录。**明确要求使用框架美术能力后，十座奇观经过框架工具处理、用户同意，已替换进游戏资源目录。没有同版实机验收的记录。** 本次只复核已有证据，未重跑、未改游戏、未替用户选稿。

| 环节 | 可核证据 | 结论边界 |
| --- | --- | --- |
| 版本 | 第 6 步读到 `0.3.2`。第 346、349 步 `gk:upgrade` 回执 `0.4.0 → 0.4.0`、`changes: []`、`installed: false`，技能同步亦无变更。现有 `.game-kit.json` 与 `package-lock.json` 中 14 个框架包均指向 `0.4.0` | 版本在两次观察间已改变，不能归功于第 346 步。项目 `gk:art` 直接指向框架工作区的 `local_art.py`，不靠 npm 包提供推理 |
| 既有运行时与首两批改动 | `src/main.ts` 用固定步、反馈和 UI；`src/view/renderer.ts` 用像素舞台与 PixelFX；`src/view/audio.ts` 用 `createAudioEngine` 播放项目采样。第 1、8、66 步查阅设计、发行、商店、像素和本地制作技能 | 第一批灵兽和奇观绘制、声音素材、`electron/saveStore.cjs` 三代备份、第二批 `scripts/soak_test.mjs` 和英文扫描主要由项目实现。不要把本地代码一概当浪费，也不能把项目工作记成框架新增功能 |
| 检查 | 第 218 步 `gk:inspect` 与桌面冒烟完成。第 225、229 步多面板像素审计先连接失败、后点击超时。第 234 步默认视图 `issueCount: 0`，报告列出未覆盖的隐藏抽屉。第 240、316 步另有 Edge 满场截图与英文扫描 | 后两项不是全部抽屉的严格像素审计，也不是新候选的实机画面。没有证据表明本次运行了 `content verify` 逐对象验收 |
| 美术生产 | 第 326 步用户点名框架美术。第 327–376 步核对模型，实际运行 `enhance --model krea2-turbo` 和 `grid`，完成仙商驿亭、青云游龙两张试稿及格距对照。第 382 步要求先看图。第 383–404 步项目脚本 `scripts/run_batch_landmarks_preview.py` 调框架 `serve`、逐张 `enhance`、`grid`，第 396 步十座奇观全部完成 | Krea 2 是外部模型，框架负责推理接入与格点还原。输入留白、差异化提示、清浅白边、对齐与排版由项目做。`grid --key FFFFFF --key-point 0 0` 不等于另跑 `matte`、`chroma`、`--palette`、`stage`、H3 动画或像素工艺审计 |

**从候选到正式资源。** 第 405 步用户同意先替换。第 406–409 步将原图备份至 `.local/art_backup/landmarks_pre_krea2/`，从 `batch_landmarks_preview/clean_1x/` 复制十件到 `public/sprites/`，项目九项存档与规则测试、Vite 构建通过。`src/view/pixelSprites.ts` 的 `SPRITE_BANK_KEYS` 登记这十个名字，`createSpriteBank` 按 `./sprites/${key}.png` 加载并从透明度生成选取遮罩。第 410–418 步另启动六只灵兽的十二张主视觉试稿，不算整套动画替换。

**审图时最容易误判的两件事。** `.local/art/batch_landmarks_preview/landmarks_live_scene.png` 由 Pillow 将游戏背景、九个手排位置和两只灵兽贴合，不是运行中游戏截帧；十件逐一对照在 `landmarks_ab_sheet.png`。对照表中仙商驿亭可见范围从 34×31 变成 34×33，雷击古木从 31×35 变成 30×37。恢复原生格距不保证轮廓尺寸不变，也不表示这两稿必然不可用。

**反馈与建议，不是执行授权。** 第 6 步已有 `gk:art` 入口，第 73 步已读过含 `enhance` 的项目技能，第 341 步重读的框架技能才列出 `grid` 等加工方法。优先改进的是首次批量重绘前比较一件代表作，而非增加必跑工具。下一次验收可从备份挑一座尺寸变化的奇观，在同一存档、位置和缩放下与替换版对照，检查常态与满场时的落脚、遮挡、点击及提示可见性。灵兽另看待机切到行走、进食时的连续性。

### 灵兽三版改稿复核

2026-12-29，复核 Antigravity `358433e5-fd1a-423b-a1d0-bb8e1c0e7bad` 第 65 步对制作会话 `21f37f58` 的评价。下表步骤号指制作会话，续查到第 560 步。用户第 440 步希望保留白狐和玉兔，重新设计其余六只，第 442 步同意先看稿。**认同对三版差异的观察，纠正工具使用、审计与尺寸归因。** 此处只用两份本机会话、项目文件和离线对照图复核，未做新推理、换图或实机测试。

| 版本 | 留存证据 | 判断 |
| --- | --- | --- |
| v1 旧形增强 | 第 432–439 步，框架 `art_grid` 与 `batch_beasts_preview/beasts_hero_ab_sheet.png`。青龙可见框仍为 33×18，朱雀仍为 30×14 | 增加了局部纹理，原来的扁长构图基本保留。不透明像素数能描述占幅，不能单独判优劣。 |
| v2 新概念图 | 第 443–453 步，`scripts/run_beasts_redesign_v2.py` 第 476–549 行。六次框架 `enhance` 均返回 `done: 1`，随后调用框架 `grid`。`beasts_redesign_v2/grid/` 六份报告均 `unresolved`，无 `master.png` | 脚本丢弃返回值，逐件打印 `grid recovered`，到读貔貅的母稿时才报错。`unresolved` 说明没有可靠的自动格距，既不证明模型必然失败，也不能用低置信格距反算原生分辨率。 |
| v2 缩图 | 第 463–523 步，`scripts/polish_beasts_redesign_v2.py` 先去底裁边，按 31–35 高的目标预留描边后用 Lanczos 缩小，逐件 26 色中位切分、补色、压暗线和局部修色。审查会话第 48 步记录成品 27–29 色 | 右列小稿保留了大姿态，貔貅眉眼和朱雀翼羽的明暗边界混在一起。未做同图同尺寸的采样对照，无法断言某个滤镜、模型或强度单独导致。 |
| v3 原生重画 | 第 539、547、555 步都读了对照图和拼景，第 542 步重写，第 550 步修改貔貅和青龙。`scripts/build_beasts_handpixel_v3.py` 沿用 `scripts/build_moonlit_companions.py` 的字符分件、色表和四邻描边 | 色块更清楚，但青龙盘身的弧线与负形、朱雀展开的层叠翼形减弱。原基准也用字符绘制。没有证据把落差归因于字符本身，改用 DSL 也不保证造型。 |

**审计与交付。** 第 546 步六张当时的 v3 全部 `FAIL`。改两张后第 554 步只复查连通数，未见全套重跑。审查会话 `task-51.log` 中白狐、玉兔和 v2、v3 两张貔貅均 `FAIL`。不能说丑图通过，也不能仅凭偏好称基准误报。[轮廓检测](../../tools/asset-pipelines/vendor/codixel/core/pixel.js#L977)把四邻至少三面实色的内部透明格计入 `holes`，开口凹槽也可能被标记。逐点审查与造型判断要分开做。第 523、560 步均交付未替换的预览，未说明检查缺口；两版所谓月门实机图都是 Pillow 在固定位置贴图。此处不推断正式游戏画面。

**规范与模型。** 审查会话第 62–63 步对 `art/visual-bible.json` 的 `Test-Path` 实际返回 `True`。项目另有 `art/compiled.palette.json`。两份改稿脚本均未读取它们，v3 的 `COLORS` 延续了狐兔用色，常用描边 `#211b35` 并不在编译色表 `allColors` 内。先核对角色色阶与项目主题色的用途，整表强制映射可能改变基准。第 39 步表明当时仅 Krea 2 Turbo、MiniMax H3 配方文件齐全。缺权重限制可选对照，无法说明更换模型会改善结果。

**哪些工具判断可保留。** 貔貅两版 `run.json` 分别是 `0.36 / 202612` 和 `0.66 / 202629`（强度 / 种子），底稿和提示词也变了。奇观用 `0.37`，仙商驿亭与雷击古木的格距结果均为 `estimated`。[自动格距](../../tools/asset-pipelines/art_grid_fit.py#L104)可以估非整数间距，判断的是重复边缘可信度，不锁定外形。[未解时的报告](../../tools/asset-pipelines/art_grid.py#L175)允许保留诊断而不产出母稿。调用方要先看 `status` 和 `master`。强行指定输入倍率不能找回重绘后已经移动的特征。

[参考图转像素方法](../../.agents/skills/pixel-art/references/codixel-ref-and-rig.md#1-按项目色板转换合法参考)已有全尺寸量化和众数缩放。当前 [Codixel 选色](../../tools/asset-pipelines/vendor/codixel/core/pixel.js#L580)用加权 RGB 距离，[众数采样](../../tools/asset-pipelines/vendor/codixel/core/pixel.js#L736)按透明度加权投票，局部少数色仍可能消失。把 `P.quantize` 描述为 OKLab 不准确。[HD 管线](../../tools/asset-pipelines/forge_hd_pixel.py#L285)另有 OKLab 映射，可选 Lanczos 和最近邻，没有 64px 硬下限。当前 [finish](../../tools/asset-pipelines/art_finish.py#L69)支持原生画布还原与可选色板，生成批次默认复用原透明度，改剪影要另外检查。`gk:art` 仍缺把无可靠格距的参考图按共享角色色板量化、众数缩图并逐步对照的直接入口。可先试现成库，尚无同图结果支持新增命令、购置权重或承诺画质。当前能力不追溯为当时已使用。

**尺寸与动作。** `E:/myupgame/src/view/renderer.ts` 第 81–86、414–468 行，`src/core/catalog.ts` 第 607–679 行和 `src/view/pixelSprites.ts` 第 133–141 行。长卷是 432×108，灵兽清醒时以原图大小绘制。图高参与位置下限、顶部和饰品定位，透明轮廓参与点击。`ppu: 32` 不约束每张图为 32×32。v2、v3 候选目录均只有六张 `idle`。灵鹤、朱雀和青龙正常飞行时轮播 `walk_0` 与 `walk_1`，进食另用 `chomp`，打盹才用 `idle`。固定贴图也没有覆盖飞行姿态、落点和选取。直接把全套改成 56–72 高会改变占幅，具体遮挡与操作代价待实机观察。

### 青龙与朱雀的同图对照

**2026-12-29，用户确认的独立对照已完成。** 建议长卷先保留 34 像素的目标高度，青龙优先审 D 的盘身和腹下空隙，朱雀并看 C+ 的展开翼形与 D 的飞行动作。该建议尚未获选稿确认。未改游戏、存档、框架工具或原候选，未重新推理、安装模型或对外发布。

[同图审稿板](../../test-results/beast-study-3584/comparison.png) · [两档尺寸](../../test-results/beast-study-3584/sizes.png) · [八张动作稿](../../test-results/beast-study-3584/poses.png) · [同屏对照](../../test-results/beast-study-3584/stage.png) · [飞行循环](../../test-results/beast-study-3584/flight.gif) · [本地试验包](../../test-results/beast-study-3584/beast-study.zip)

#### 哪些差异可以归因

使用 `E:/myupgame/.local/art/beasts_redesign_v2/krea2/` 留存的青龙与朱雀 512×512 母图，Krea 2 Turbo，种子 202629，强度 0.66。两档均从母图去底裁边后独立生成。34 和 56 指首帧可见高度，含外描边，画布上下另留各一格透明边。[输入与哈希](../../test-results/beast-study-3584/inputs.json)和[实验色板](../../test-results/beast-study-3584/palette.json)随样本保留。审稿板同时显示原尺寸和整数放大图。

| 组别 | 制作与控制 | 能回答的问题 |
| --- | --- | --- |
| A 原处理 | A34 是历史 v2，另跑原脚本，两件 RGBA 逐像素相同。A56 按同一配方另出图 | 保留原成品，和 B 的变化同时涉及量化顺序、选色、轮廓与修色，不能单独归因于色板 |
| B 与 C | 全尺寸先映射至同一套 24 色，9 色核对狐兔原色，其余为本次选配。B 用 Lanczos 后吸附回色板，C 用 Codixel 众数，二者复用 C 的透明遮罩及同一圈描边 | 同尺寸只比颜色采样，两者不会因透明度不同改变轮廓或拾取。不能据此判断哪种算法提取剪影更好 |
| C+ 补充对照 | 在看到 C34 的眼神和翼羽损失后增加。只重排原色板里的颜色，青龙改 101 / 797 格，朱雀改 94 / 848 格，全图透明度相同 | 已有轮廓内的局部修色能补回什么。手工选择位置，未做自动特征识别 |
| D 原生重绘 | 参照相同概念图和角色色板，用 36×36 和 39×36 画布重画形体，各画两帧飞行、张嘴、打盹。保留底部锚点 | 检查同等高度容得下哪些造型和动作，不能用于判定采样器胜负 |

**颜色和造型的观察。** 同色板、同遮罩下，B34 到 C34 青龙有 343 格变色，朱雀有 377 格。四邻中找不到同色邻居的实色格分别从 243 降到 93、235 降到 54。这是色块连续性的描述，眼睛高光也会被计入。C34 的颜色整齐，龙脸和尾云变平，朱雀眼睛成了暗块，近翼羽片粘在一起。C56 的朱雀能看到眼内亮点，青龙仍缺明确的眼神和下颌。不能用单色孤格最少来选稿。

- 青龙 C+ 补出了眼、腮色和颈腹分界，腹下仍是深色填块。D 的盘身与云之间有一块 10 格、四邻连通且透背景的空隙，尾云与云座分离。代价是口鼻拉长，头部更方，与母图的圆脸有距离。
- 朱雀 C+ 保住了展开的长翼，靠少量亮色和分隔线恢复眼神、喙和羽片。D 的翼尖、胸部亮色和回卷尾羽更突出，收翼帧的近翼与尾羽挨得更紧。D 两帧间翅膀跨度较大，动作观感待选稿时判断。
- [原阈值审计](../../test-results/beast-study-3584/audit.json)使用 `auditPixelCraft` 并启用 `checkSpecks`。A、B、C 两档和 C+ 均有凸点或凹口等轮廓告警。D 修过角尖、羽尖和开喙边缘后 8 张独立姿态全部通过，无半透明格。两份以物种名保存的首帧副本不重复计数。工艺检查不代表造型已被接受。

#### 长卷实测与限制

Edge 在隔离 Vite 构建中使用当前项目渲染器。月门主题，432×108 逻辑像素，显示倍率 2，八只灵兽、九个奇观槽位。分开、靠近和间距扫描都用固定的 `walk_0` 与朝向。A、B、C、C+ 仅在试验服务器映射到这一帧，现行组读取正式飞行帧。D 额外验证两帧飞行、进食和打盹。底图来自渲染器，审稿板为透明处衬统一底色。原始透明 PNG、[命中记录和贴图哈希](../../test-results/beast-study-3584/render/observations.json)另存。

| 同机位首帧，中心横距 34 | 双方遮罩重叠格 | 青龙可选格 / 自身遮罩 | 朱雀可选格 / 自身遮罩 |
| --- | ---: | ---: | ---: |
| 现行飞行帧 | 0 | 276 / 276 | 264 / 264 |
| A34 | 0 | 810 / 810 | 826 / 827 |
| B34、C34、C+ | 1 | 796 / 797 | 847 / 848 |
| D34 | 0 | 810 / 810 | 792 / 793 |
| A56 | 690 | 1,478 / 2,168 | 2,086 / 2,091 |
| B56、C56 | 734 | 1,427 / 2,161 | 2,205 / 2,211 |

取逻辑像素中心，按游戏 `spriteContains` 计算两只灵兽的共同覆盖，按 `pickBeast` 逐格查最上层可选对象。其他灵兽也会占用命中点。C56 的青龙可选比例由 C34 的 99.9% 降至 66.0%，绝对可选面积却增大。实际问题是朱雀近翼遮到龙脸且这部分会选到前景灵兽。不能由此断言玩家点击成功率下降。

横距从 0 到 72 每 4 像素采一次，共 19 档。固定首帧下，A、B、C 的 34 高组和 D34 第一次测到无重叠均在 36，56 高组在 60。横距 40 时 C34 重叠 0 格，C56 仍重叠 488 格。分开摆时两档都能完整入画，未见裁切。横距 34 时 D 五次取样的重叠依次为 0、5、9、7、6 格。以上是特定朝向、相位和摆位下的采样，不能把 36 和 60 当成通用安全间距。

**正常入口单独核对。** 临时浏览器上下文通过游戏设置导入实验存档，确认 [D 的八份响应哈希、十张截图和无请求或页面错误的记录](../../test-results/beast-study-3584/render/entry.json)。[亮光盖住青龙](../../test-results/beast-study-3584/render/entry-4.png)、[两只接近](../../test-results/beast-study-3584/render/entry-7.png)和[交叠](../../test-results/beast-study-3584/render/entry-9.png)来自同次正常运行。飞行 GIF 则由固定机位的 44 张连续渲染帧合成，约 1.47 秒。未进行真人偏好或点击测试，未覆盖桌角小景、全体放大、72 高、饰品和渡劫提示。

#### 框架取舍与复用

眼、喙、角、翼羽先试局部修色。需要背景穿透或改变剪影时转入原生重绘。同屏先看靠近和交叠，再看单体。现有证据不支持默认使用众数、放宽工艺阈值、整套放大或更换模型。框架接入结果见下节。游戏侧可先比较 D 青龙与 C+、D 朱雀，尤其是收翼时的尾羽层次，选稿后再决定是否推广到其他物种。

本地证据位于 `test-results/beast-study-3584/`，清理测试产物前可保留上方压缩包。复现需当前 `E:/myupgame` 原项目与素材、仓库依赖、Edge、微软雅黑、Python 的 Pillow 和 NumPy。在该目录依次执行 `python -B controls.py`、`python -B cels.py`、`python -B details.py`、`node audit.mjs`、`node capture.mjs`、`python -B boards.py`。正常入口截图受实时演出影响，复跑以当次序列为准。

### 概念图、原生改稿与同屏验收

用户确认将同图多方案转换、关键部位精修、轮廓重绘与真实游戏审稿纳入框架。沿用 `gk:art` 和浏览器审计入口，独立制作候选，保留原色、基线、透明边界和改稿来源。未授权改游戏、换模型、发行或默认放大全部角色。

- 格距未解仍保留诊断。概念图可以显式按目标高度转换，继承角色参考色与补充色，比较同一遮罩下的 Lanczos 和众数，保留原尺寸及工艺标记。
- 修色只改选区内的颜色，保护区不可写。轮廓更改需明确选择重绘，复核开口、支点和命中变化。让制作者定义眼、喙、角等关键位置，不用孤格计数推断神态。
- 游戏验收分开记实际响应、现场姿态、遮挡和拾取。预览可用独立浏览器候选替换，不能把它当作正式资源已接入。缺少项目提供的真实选帧和拾取信息就列出缺口。

#### 框架交付与复验

已接入[概念图转原生像素角色](../../tools/asset-pipelines/README.md#概念图转原生像素角色)。`gk:art concept` 从共享色板母图按档出对照，`retouch` 用原生像素选区和保护区接收逐行改色或 PNG，`--redraw` 开放轮廓编辑。`sprite-review` 按运行时文件名组稿并保留候选字节。`ui:audit` 或仓外 `gk:audit-ui` 可以只核验响应，或在本机用 `--sprite-preview` 预览。指定 `--sprite-scene` 时通过审稿画布 `gameKitSpriteFrame()` 读取项目选帧、遮罩和拾取。工艺告警、动作未覆盖、场景门槛与人工采用独立记录。

| 验证 | 结果与证据 |
| --- | --- |
| 同图转换 | 两只灵兽各做 34、56 高的 Lanczos 与众数稿，[八张 RGBA 均与上轮 B、C 相同](../../test-results/sprite-framework-proof/final/offline.json)。[青龙](../../test-results/sprite-framework-proof/final/azure_dragon/comparison.png)与[朱雀](../../test-results/sprite-framework-proof/final/vermilion_bird/comparison.png)保留工艺告警。仓外项目用自身 `gk:art` 调用本工作区，青龙四张 PNG 与框架内逐字节一致。 |
| 修色与轮廓 | 以旧实验人工稿作补丁。[青龙修色](../../test-results/sprite-framework-proof/final/azure_dragon/C34plus/difference.png)改变 101 格，[朱雀修色](../../test-results/sprite-framework-proof/final/vermilion_bird/C34plus/difference.png)改变 94 格，遮罩均未改变。显式重绘分别改变 617、608 格。[青龙四姿态](../../test-results/sprite-framework-proof/final/D34/comparison.png)和[朱雀四姿态](../../test-results/sprite-framework-proof/final/D34/comparison-002.png)全过原像素工艺检查。 |
| Edge 固定机位 | 临时审稿页复用游戏渲染器、拾取器与原实验摆位。中心横距 34，测试专用 `maxOverlapPx` 为 10。[C34](../../test-results/sprite-framework-proof/final/C34/live/ui-audit-report.json)首帧重叠 1 格，[C56](../../test-results/sprite-framework-proof/final/C56/live/ui-audit-report.json)重叠 734 格，后者按预期触发两条超限。青龙分别可选 796/797 和 1,427/2,161 格。[D34](../../test-results/sprite-framework-proof/final/D34/live/ui-audit-report.json)两只各见四个姿态，两帧飞行、进食、打盹依次重叠 0、5、7、6 格。仅复验这四个姿态，原实验另有一个相位。 |
| Edge 正常入口 | [独立预览上下文](../../test-results/sprite-framework-proof/final/normal/ui-audit-report.json)匹配 8/8 候选响应，首屏 0 项 UI 问题，51 个隐藏面板元素未覆盖，报告仍为 `incomplete`。[首屏](../../test-results/sprite-framework-proof/final/normal/initial.png)只见初始角色。不能由预载推断同屏动作覆盖、正式接入或真人操作结果。 |

自动回归通过 27 项 Python 测试（`art_concept_test`、`art_retouch_test`、`art_sprite_review_test`、`art_plan_test`、`art_grid_test`）和 15 项 Vitest 测试（`tests/liveUiAudit.test.mjs`、`tests/localArt.test.mjs`）。覆盖色板上限与透明像素、选区和保护冲突、轮廓权限、动作预载缺帧及浏览器核对。[本地复验汇总](../../test-results/sprite-framework-proof/final/verification.json)随测试产物保留。

框架交付完成。项目仍需自行决定造型和场景门槛。若采用，先检查常态、满场和特效遮挡，接入后关闭临时预览复查正式响应。游戏目录、存档和模型保持原状。
