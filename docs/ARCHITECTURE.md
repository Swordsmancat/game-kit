# game-kit 架构设计指南

本文说明当前包与装配方式。设计新能力前可查阅[框架方向](FRAMEWORK.md)和[项目术语](../GLOSSARY.md)。现有实现的风险与后续验收分别见[框架评估](ASSESSMENT.md)和[实施路线](ROADMAP.md)。

## 核心理念：底座只做“容器与宿主”，能力一律做插件

独立游戏跨项目变化最大的是玩法规则与美术风格，最稳定也最容易踩坑的是**宿主环境、平台适配、渲染管线、音频、本地化、UI 原语、跨局档案/成就、引导、调试工作台、异步联机与资产管线**。

因此 `game-kit` 明确划分四条边界：

1. **`@game-kit/core`（纯 TS，无 DOM、无 Electron、无渲染引擎依赖）**
   - `createGameHost()`：渲染端/游戏端插件容器，通过 `createServiceToken<T>()` 提供强类型服务发现、依赖顺序校验（`requires`）、启动失败回滚与逆序销毁（`dispose`）。
   - `Rng` / `mixSeed`：跨平台一致的整数 mulberry32 PRNG 与 FNV-1a 种子混合器。
   - `HostStorageBridge` + `GameHostBridge`：统一 Web（`localStorage`）与桌面端（Preload IPC）接口。
   - `DisplayPrefs` / `createSettingsStore` / `withTimeout`：通用纯数据与校验工具。

2. **`@game-kit/desktop-host`（Electron 通用桌面壳）**
   - **纯逻辑核 (`@game-kit/desktop-host`)**：零 Electron 运行时依赖，包含 `UserDataStore` 原子写入与坏档隔离、IPC 核、插件挂载器、渠道解析和纯 Preload 构造器，单测可在无 Electron 的 CI 环境中秒级运行。
   - **主进程入口 (`@game-kit/desktop-host/main`)**：`startDesktopHost()` 管理单实例锁、窗口化/无边框/全屏三态状态机、`F11 / Alt+Enter`、窗口尺寸防抖持久化、冒烟启动检测。
   - **预加载层 (`@game-kit/desktop-host/preload`)**：`exposeDesktopHostPreload()` 保持严格沙箱（`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`），只暴露 `storage`、`display` 和显式注册的 `plugins[id]`。
   - **构建层 (`@game-kit/desktop-host/build`)**：`buildElectronEntries()` 统一打包 `main.cjs` 与 `preload.cjs` 并注入渠道宏 `__GAME_KIT_CHANNEL__`。

3. **按需可选运行时/开发期插件**
   - **`@game-kit/plugin-douyin`**：小游戏画布、触控、存储、前后台和开放能力。读取失败不可当成空档；模板在恢复旧档前暂停写入，点击可重试读取。
   - **`@game-kit/plugin-pixelfx`**：按品类装配实时效果，或用离线管线烘焙双层图集。
   - **`@game-kit/plugin-feel`**：由规则事件驱动音画反馈、顿帧与镜头脉冲。
   - **`@game-kit/plugin-ui-kit`**：基于 UI 原语装配主题面板、按钮、追赶式数值条。
   - **`@game-kit/plugin-fairness`**：按需使用公平性工具。
   - **`@game-kit/plugin-telemetry`**：在明确同意和采集范围下导出本地试玩数据。
   - **`@game-kit/plugin-runtime`**（`.` + `./pure`）：2D/3D 共享运行时原语——场景生命周期与输入焦点栈（弹窗独占/单次触发/失焦清键/异常全量回滚）、固定步进时钟与事件播放队列、引用计数资源作用域、版本化防覆写存档、以及跨槽幂等结算账本（`reconcileCrossSlotSettlement`）。
   - **`@game-kit/plugin-steam`**（Main + Preload + Renderer）：Steamworks 生命周期、离线降级、`standalone` 零加载裁剪、成就解锁、Leaderboard/UGC Port、FFI 补丁。
   - **`@game-kit/plugin-steam-ghost`**（Main + Preload + Renderer）：消费 `@game-kit/plugin-steam` 的 `SteamLeaderboardPort`，将快照泛型化为 `SnapshotCodec<TSnapshot>`，提供零服务器 Steam 异步 PvP。
   - **`@game-kit/plugin-pixel-stage`**（`.` + `./pure`）：HD-Pixel 双轨舞台、整倍/非整倍纹理缩放追踪、2D 动态光影与自发光还原、索引调色盘换色图集、`FloatingTextLayout` 与 `createBannerStagger`。
   - **`@game-kit/plugin-pixel-world`**（`.` + `./pure`）：可选的 [Three.js 三维像素世界](../packages/plugin-pixel-world/README.md)。相机格对齐、高度格、地表采样、草丛分布与姿势时间轨道可纯计算。GPU 绘制、风和拖影只负责表现。
   - **`@game-kit/plugin-audio`**：Web Audio 三总线、并发预加载、解码失败程序合成降级、场景音乐交叉淡化、滑窗高频限流器。
   - **`@game-kit/plugin-i18n`**：`t(key, sourceFallback, params)` 翻译与 `WeakMap` 配置表无损原位本地化。
   - **`@game-kit/plugin-ui-core`**（`.` + `./pure`）：XSS 安全 DOM 构造器、`fitText` 自动缩字、四方向自适应防误触浮层控制器。
   - **`@game-kit/plugin-meta-profile`**：坏档拒覆盖跨局档案库、验证回读的旧档迁移、声明式成就结算（可同步 Steam 成就）与一次性提示追踪。
   - **`@game-kit/plugin-tutorial`**（`.` + `./pure`）：状态推导式新手引导引擎（自动纠偏退步 + 确认卡）与 DOM 高亮/引导卡遮罩。
   - **`@game-kit/plugin-tuning`**（`.` + `./pure`）：参数 Schema、原子校验、生效边界（`immediate` / `nextAction` / `nextRun` / `reload`）、不可变快照哈希与差异导出。
   - **`@game-kit/plugin-dev-console`**（`.` + `./pure`）：AI 优先的自描述游戏控制台协议、受限计划执行器、隔离会话、快照/分叉与幂等并发护栏。
   - **`@game-kit/plugin-dev-workbench`**（`.` + `./pure`）：`?stage=` / `?sheet=` / `?repro=` / `?console=` 内嵌验收路由（生产环境一键关闭）、音频盲听对比页、像素图集帧检视页与人工调参控制台。

4. **纯模拟/校验工具、CLI/MCP 入口、工程守卫与离线资产工具链**
   - **`@game-kit/sim-tools`**（`.` + `./pure`，零 DOM/Electron/渲染依赖）：统一无界面复现器（`repro`）、纯内容跨表校验器（`contentValidator`）、2D/3D 资产来源清单双向校验器（`assetManifest`）、无界面批量模拟器（`batchSim`）与 Balance Lab 配对比较/参数扫描/约束搜索（`balanceLab`）。
   - **`@game-kit/game-cli` 与 `@game-kit/game-mcp`**（`npm run game-kit` / `npm run game-kit:mcp`）：统一 JSON/退出码 CLI、本地常驻 IPC/NDJSON 会话守护进程与 MCP JSON-RPC 2.0 适配器，共用同一命令注册表。
   - **`@game-kit/cli-guards`**：TypeScript 7 AST 玩家可见文案禁用词检查器 + Playwright 视觉解码等待与测试配置种子夹具。
   - **`tools/asset-pipelines/`**：参数化的 `import_cc0_audio.py`、`build_indexed_atlas.py`、`build_icon.py`、`validate_asset_manifest.py`。

## 轻量原型

以下两个入口可直接使用，无需启动 `GameHost`。保存一次实例；在输入事件中解锁音频，失焦时清掉未消费的时钟余量，退出时释放音频。音高、事件映射与动作时序仍归游戏所有。

```ts
import { createFixedStepClock } from '@game-kit/plugin-runtime/pure';
import { TonePlayer } from '@game-kit/plugin-audio';

const clock = createFixedStepClock({ stepMs: 1000 / 60 });
const tones = new TonePlayer();
// 用户按下时
function onPress() {
  tones.unlock();
  tones.tone(440, 220, 0.1, 'triangle', 0.08);
}
```

用 `clock.advance(deltaMs, step)` 推进规则，`clock.onBlur()` 处理失焦，`tones.dispose()` 释放上下文。需要柔和起音和多总线时改用 `scheduleTone` 或 `createAudioEngine`。参考[轻量提示音](../games/vector-breach/src/audio/vectorAudio.ts)与[多插件事件表现](../games/rail-breach/src/presentation/audioFeelHost.ts)。

## 组合示例：下一款游戏按需选装

```ts
// renderer/src/main.ts
const host = createGameHost({ appId: 'com.studio.nextgame' })
  .use(createDevWorkbenchPlugin({ enabled: import.meta.env.DEV, surfaces: [audioAudition, atlasInspector] }))
  .use(createI18nPlugin({ sourceLocale: 'zh-CN', defaultLocale: 'en-US', supportedLocales: ['zh-CN', 'en-US'], messages }))
  .use(createUiCorePlugin())
  .use(createAudioPlugin({ assets, scenes, synthSfx }))
  .use(createSteamRendererPlugin())
  .use(createMetaProfilePlugin({ key: 'nextgame.profile.v1', defaults, parse, serialize, achievements }))
  .use(createTutorialPlugin({ rules: tutorialRules }))
  .use(createPixelStagePlugin({ host: stageEl, viewport: { artWidth: 1920, artHeight: 1080 } }))
  .use(createSteamGhostRendererPlugin());

await host.start();
```
