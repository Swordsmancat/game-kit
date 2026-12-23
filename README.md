# game-kit

game-kit 面向创作者与 AI 协作开发，目标覆盖**小体量游戏到中等体量 2D、3D 独立游戏**。当前提供 TypeScript 核心、Electron 桌面宿主、PixiJS 2D 舞台、按需插件和离线资产工具。3D 后端与中等体量验收属于规划范围。

## 先选当前任务

首次安装：使用 Node 22.12+ 的 22 系列、24 系列或 26+（本仓验证环境为 Node 22.19.0、npm 11.17.0）。根目录执行 `npm ci`。完整类型检查还需 `npm --prefix experiments/p1-3d-explorer ci`，Three.js 与根工作区隔离。两处锁文件分别维护。

| 任务 | 最短入口 | 何时再扩展 |
| --- | --- | --- |
| 验证玩法 | 规则放在游戏的 `src/core/`。固定步进直接用 `@game-kit/plugin-runtime/pure` 的 `createFixedStepClock`；短促合成音用 `@game-kit/plugin-audio` 的 `TonePlayer` | 不需要先装配宿主。[轻量用法](docs/ARCHITECTURE.md#轻量原型) |
| 调试一款游戏 | `node scripts/game-kit.mjs inspect --game p1-2d-outpost`。先看支持的动作、场景和模式，再选 [execute、回放](docs/AI_GAME_TOOLS.md) 或 [audit](docs/AUDIT_PROFILES.md) | 省略游戏名列出全部游戏与实验；常驻多项目用 MCP / daemon |
| 外部独立建商业游戏（推荐） | 先 `npm run sdk:pack` 打本地版本包，再 `npm run sdk:init -- E:\games\my-game --plugins audio,pixel-stage,pixelfx,feel --install` 在仓外建独立项目 | 多项目各自锁版本并行；反哺框架用 `sdk:link`，发版同步用 `sdk:upgrade` / `sdk:sync-skills`（见[解耦方案](docs/plans/external-game-consumption.md)） |
| 建框架内实验/模板项目 | `npm run new:game -- ember-tactics --dev-tools`；不需要开发桥时省略末项 | 共享音轨、手感、界面等按需[组合插件](docs/ARCHITECTURE.md)；抖音另用 [douyin-game](templates/douyin-game/package.json) |
| 做资产 | [离线管线](tools/asset-pipelines/README.md) | 查手写源码时限定 `packages/*/src`、排除 `generated/`；特效创作再查 `plugin-pixelfx/vendor/` |
| 验证渠道 | `npm run verify:p3`，按 [交付记录](docs/RELEASE_DELIVERY_RECORD.md) 查看各渠道目录、摘要与限制 | 正式发行另验签名、升级和在线能力 |

历史盲测与 `playoffs` 脚本按[研究入口](docs/DESIGN_WORKFLOW.md)查找。改审计门槛时保留 `npm run calibrate:fun` 和 `npm run calibrate:experience`，不把历史样本当作每款新游戏的必读材料。

## 文档导航

| 想了解的问题 | 入口 |
| --- | --- |
| 上次讨论到哪一步，接下来做什么？ | [进行中的方案](docs/INDEX.md) |
| 框架要支持什么规模，2D 与 3D 共用哪些能力？ | [框架方向与适用边界](docs/FRAMEWORK.md) |
| 目前可以拿来做什么，还有哪些风险？ | [框架评估与风险基线](docs/ASSESSMENT.md) |
| 先做什么，怎样验收每个阶段？ | [实施路线与验收](docs/ROADMAP.md) |
| 日常创作怎样选方法、记录反馈和验证设计？ | [创作、验证与对照实验](docs/DESIGN_WORKFLOW.md) |
| 怎样改进专业知识检索、逐关通关验证和实机操作？ | [从玩法构思到实机验收的优化计划](docs/DESIGN_OPTIMIZATION_PLAN.md) |
| AI 如何快速调试游戏、复现异常和对照数值方案？ | [游戏控制台、实机接管与数值实验](docs/AI_GAME_TOOLS.md) |
| 当前如何装配插件、处理资源？ | [架构指南](docs/ARCHITECTURE.md) · [离线资产工具](tools/asset-pipelines/README.md) |
| 如何区分小体量游戏与小游戏平台、局内存档与跨局档案？ | [项目术语](GLOSSARY.md) |

## 模块总览

| 层级 | 包名 / 目录 | 职责 |
| --- | --- | --- |
| **Core 底座** | `@game-kit/core` | 零 DOM/Electron 依赖：类型化插件宿主 `GameHost`、确定性 PRNG (`Rng`/`mixSeed`)、显示规格、存储桥接、校验设置库、超时控制 |
| **Desktop 宿主壳** | `@game-kit/desktop-host` | Electron 主进程 + 沙箱 Preload 壳：单实例锁、三态显示切换/快捷键/防抖记忆、原子文件存储+坏档隔离、主进程插件挂载、esbuild 打包工具 |
| **核心运行时与表现插件** | `@game-kit/plugin-runtime`、`@game-kit/plugin-audio`、`@game-kit/plugin-feel`、`@game-kit/plugin-pixel-stage`、`@game-kit/plugin-pixelfx` | 场景生命周期与焦点栈、固定步进时钟、引用计数资源、版本化防覆写存档与跨槽对账；Web Audio 三总线/合成降级/`TonePlayer`；规则事件驱动手感反馈；PixiJS v8 HD-Pixel 双轨舞台与 2D 光影；程序化像素特效运行时 |
| **UI、本地化与局外插件** | `@game-kit/plugin-ui-core`、`@game-kit/plugin-ui-kit`、`@game-kit/plugin-i18n`、`@game-kit/plugin-meta-profile`、`@game-kit/plugin-tutorial`、`@game-kit/plugin-fairness`、`@game-kit/plugin-telemetry` | 无框架安全 DOM 原语与主题控件（面板/按钮/追赶数值条）；占位符本地化；坏档拒覆盖跨局档案与成就；状态推导新手引导；公平性工具；用户同意范围内的本地试玩遥测导出 |
| **平台与联机插件** | `@game-kit/plugin-steam`、`@game-kit/plugin-steam-ghost`、`@game-kit/plugin-douyin` | Steamworks SDK 生命周期、离线降级、成就/排行榜与按需 UGC 附件（`standalone` 零加载）；零服务器 Steam 异步 Ghost 联机；抖音小游戏画布/存储/开放能力适配 |
| **AI 调试、模拟与校准工具** | `@game-kit/plugin-tuning`、`@game-kit/plugin-dev-console`、`@game-kit/plugin-dev-workbench`、`@game-kit/sim-tools`、`@game-kit/game-cli`、`@game-kit/game-mcp`、`@game-kit/fun-calibration`、`@game-kit/cli-guards` | 参数热调与边界快照；自描述控制台协议与会话/回放；开发期验收工作台；无界面批量模拟/配对实验/体验诊断；统一 CLI 与 MCP 入口；体验与乐趣校准套件；AST 文案守卫与 E2E 夹具 |
| **离线资产管线 & 技能** | `tools/asset-pipelines/`、`AGENTS.md`、`.agents/skills/` | 参数化 Python/Node 资产与像素管线（CC0 音频、索引图集、`pxl`/`pixelfx`、资产清单与像素可读性审计）；AI 架构红线与内置 `game-design` / `pixel-art` / `pixelfx` 技能 |
| **模板工程** | `templates/starter-game`、`templates/douyin-game` | 桌面双渠道模板（纯核心 + 插件宿主 + Electron 壳 + Playwright 烟测）与抖音小游戏模板 |

## 快速验证

```bash
npm ci
npm --prefix experiments/p1-3d-explorer ci
npm run check:boundaries
npm run typecheck
npm test
npm run build:starter
npm run build:starter:standalone
npm run test:e2e
```
