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

## 4. 下一步

- 用户确认《灵境饲兽》仍在使用框架。`E:\myupgame` 的 `.game-kit.json` 与 `package.json` 指向 SDK `0.1.1`。项目 `src/view/transparentStage.ts` 已有 `ResizeObserver` 同步缓冲区尺寸，`electron/main.cjs` 有自定义穿透处理；项目交接另记录等比缩放、窗口展开与多屏记忆。撤回直接删除本地实现的建议。若项目另行决定迁移，先对照现用行为再决定可替换部分。后续设计、美术试点见[专业制作方案](commercial-slice.md#首作优先级与专业制作)。
