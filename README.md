# game-kit

game-kit 面向创作者与 AI 协作开发，近期重点是 **2D、2.5D 游戏的设计、美术与实际制作**。当前提供 TypeScript 核心、Electron 桌面宿主、PixiJS 2D 舞台、按需插件和离线资产工具。

选择像素画风后，按[两套游戏方案](docs/FRAMEWORK.md#渲染与资产方向)选运行时。二维用 **Pixel Stage**，可直接用手绘素材，也可搭配 **Pixel B** 离线出图。三维用 [Pixel World](packages/plugin-pixel-world/README.md)。中体量 3D 生产和设备负载仍需目标项目验证。

## 先选当前任务

首次安装：使用 Node 22.12+ 的 22 系列、24 系列或 26+（本仓验证环境为 Node 22.19.0、npm 11.17.0）。根目录执行 `npm ci`。旧三维试验 `npm --prefix experiments/p1-3d-explorer ci` 单独维护锁文件。工作区用 Three.js 开发可选三维插件，默认二维游戏不加载它。

| 任务 | 最短入口 | 何时再扩展 |
| --- | --- | --- |
| 修改已有项目的内容 | 知道文件和目标就直接改。已接入的项目有 Git 原稿时在游戏目录执行 `npm run gk:verify -- --view summary`；没有原稿先[留快照](docs/AI_GAME_TOOLS.md#直接编辑后验收) | 不知道对象再查名称；需审批或撤销时走[预览提交](docs/AI_GAME_TOOLS.md#通过预览提交与撤销)。工作区检查不是锁包或发行物验收 |
| 验证玩法 | 规则放在游戏的 `src/core/`。固定步进直接用 `@game-kit/plugin-runtime/pure` 的 `createFixedStepClock`；短促合成音用 `@game-kit/plugin-audio` 的 `TonePlayer` | 不需要先装配宿主。[轻量用法](docs/ARCHITECTURE.md#轻量原型) |
| 调试一款游戏 | `node scripts/game-kit.mjs inspect --game p1-2d-outpost`。先看支持的动作、场景和模式，再选 [execute、回放](docs/AI_GAME_TOOLS.md) 或 [audit](docs/AUDIT_PROFILES.md) | 省略游戏名列出全部游戏与实验；常驻多项目用 MCP / daemon |
| 排查动态遮挡或选择价值 | `node scripts/play-evidence/index.mjs readability 轨迹.json` 或 `decision 样本.json` | [采样、输入示例与复验](docs/PLAY_EVIDENCE.md#动态可读性与决策收益)。只分析已采数据，不给游戏打分 |
| 外部独立建商业游戏（推荐） | 选已有兼容版本，`npm run sdk:init -- E:\games\my-game --version <版本> --install`。没有兼容包时先[隔离试包](docs/plans/external-game-consumption.md#日常多项目协同命令速查) | `latest` 指本机制品，不是当前源码。不要为新建项目覆盖旧版本或发布正式版。按需追加 `--plugins audio,pixel-stage,pixelfx,feel` |
| 新像素游戏或整体美术升级 | [同镜头选型](.agents/skills/pixel-art/references/pixel-world.md#何时重选)。二维分层可搭配 `npm run pixel:b` 离线出图。几何遮挡和跨物体投影看 `npm run pixel:world` | 固定镜头也能用三维。可选 `--plugins audio,pixel-world`。[核对包、入口与画布](docs/FRAMEWORK.md#核对游戏实际用到的渲染能力)用 `npm run pixel:inspect -- --project <游戏目录> --entry src/main.ts` |
| 已有游戏接入，不重建工程 | `npm run sdk:adopt -- --project E:\games\my-game --version 0.2.0 --pkgs dev-console` 默认只预览 | 选择已打包版本。确认差异后追加 `--apply`，安装另加 `--install`。[适配器、脚本、回退与技能同步](docs/plans/external-game-consumption.md#已有项目接入与回退) |
| 建框架内实验/模板项目 | `npm run new:game -- ember-tactics --dev-tools`；不需要开发桥时省略末项 | 共享音轨、手感、界面等按需[组合插件](docs/ARCHITECTURE.md)；抖音另用 [douyin-game](templates/douyin-game/package.json) |
| 统一已有像素素材 | `npm run gk:art -- plan <PNG或目录>` 只读，先选代表作，不启动模型 | [试稿、批量归格、跨帧和实际加载](tools/asset-pipelines/README.md#既有像素精灵改版)。原图清楚但实机糊先查采样与缩放 |
| 概念图转小角色、局部返修 | `npm run gk:art -- concept <母图> --height 34 56 --palette <角色色板> --out work/compare` | [原尺寸对照、保护区、重绘与实际选帧](tools/asset-pipelines/README.md#概念图转原生像素角色)，离线出候选，正式资源保持原样 |
| 做资产 | [离线管线](tools/asset-pipelines/README.md) · [自制特效移仓与重建](tools/asset-pipelines/README.md#仓外起稿移仓与离线复验) | `pixelfx:verify -- --project ... --provenance ...` 默认只读。查手写源码时限定 `packages/*/src`、排除 `generated/`；特效创作再查 `plugin-pixelfx/vendor/` |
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
| 组合成型后有无质变、哪一手翻盘、去哪里回看？ | [Fun Lab 六项实验与可执行示例](docs/PLAY_EVIDENCE.md#fun-lab六项玩法体验实验) |
| 怎样改进专业知识检索、逐关通关验证和实机操作？ | [从玩法构思到实机验收的优化计划](docs/DESIGN_OPTIMIZATION_PLAN.md) |
| AI 如何快速调试游戏、复现异常和对照数值方案？ | [游戏控制台、实机接管与数值实验](docs/AI_GAME_TOOLS.md) |
| 当前如何装配插件、处理资源？ | [架构指南](docs/ARCHITECTURE.md) · [离线资产工具](tools/asset-pipelines/README.md) |
| 如何区分小体量游戏与小游戏平台、局内存档与跨局档案？ | [项目术语](GLOSSARY.md) |

## 模块总览

| 层级 | 包名 / 目录 | 职责 |
| --- | --- | --- |
| **Core 底座** | `@game-kit/core` | 零 DOM/Electron 依赖：类型化插件宿主 `GameHost`、确定性 PRNG (`Rng`/`mixSeed`)、显示规格、存储桥接、校验设置库、超时控制 |
| **Desktop 宿主壳** | `@game-kit/desktop-host` | Electron 主进程 + 沙箱 Preload 壳：单实例锁、三态显示切换/快捷键/防抖记忆、原子文件存储+坏档隔离、主进程插件挂载、esbuild 打包工具 |
| **核心运行时与表现插件** | `@game-kit/plugin-runtime`、`@game-kit/plugin-audio`、`@game-kit/plugin-feel`、`@game-kit/plugin-pixel-stage`、`@game-kit/plugin-pixel-world`、`@game-kit/plugin-pixelfx` | 场景和输入、固定步进和播放、资源释放、存档与跨槽对账；音频与手感；PixiJS 2D 舞台、可选 Three.js 像素世界、程序化像素特效 |
| **选择与内容** | `@game-kit/plugin-selector` | 只读选择、语义动作、结构化内容与项目验收声明；永久写入由宿主单独授权 |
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
