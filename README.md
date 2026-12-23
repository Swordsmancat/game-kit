# game-kit

game-kit 面向创作者与 AI 协作开发，目标覆盖**小体量游戏到中等体量 2D、3D 独立游戏**。当前提供 TypeScript 核心、Electron 桌面宿主、PixiJS 2D 舞台、按需插件和离线资产工具。3D 后端与中等体量验收属于规划范围。

## 先选当前任务

首次安装：使用 Node 22.12+ 的 22 系列、24 系列或 26+（本仓验证环境为 Node 22.19.0、npm 11.17.0）。根目录执行 `npm ci`。完整类型检查还需 `npm --prefix experiments/p1-3d-explorer ci`，Three.js 与根工作区隔离。两处锁文件分别维护。

| 任务 | 最短入口 | 何时再扩展 |
| --- | --- | --- |
| 验证玩法 | 规则放在游戏的 `src/core/`。固定步进直接用 `@game-kit/plugin-runtime/pure` 的 `createFixedStepClock`；短促合成音用 `@game-kit/plugin-audio` 的 `TonePlayer` | 不需要先装配宿主。[轻量用法](docs/ARCHITECTURE.md#轻量原型) |
| 调试一款游戏 | `node scripts/game-kit.mjs inspect --game p1-2d-outpost`。先看支持的动作、场景和模式，再选 [execute、回放](docs/AI_GAME_TOOLS.md) 或 [audit](docs/AUDIT_PROFILES.md) | 省略游戏名列出全部游戏与实验；常驻多项目用 MCP / daemon |
| 建桌面项目 | `npm run new:game -- ember-tactics --dev-tools`；不需要开发桥时省略末项 | 共享音轨、手感、界面等按需[组合插件](docs/ARCHITECTURE.md)；抖音另用 [douyin-game](templates/douyin-game/package.json) |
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
| **平台插件** | `@game-kit/plugin-steam` | Steamworks SDK 生命周期、离线降级、单飞重连、实时账号检测、成就解锁、Leaderboard/UGC Port、FFI 补丁；支持 `standalone` 零依赖裁剪 |
| **异步联机插件** | `@game-kit/plugin-steam-ghost` | 零服务器 Steam 异步联机（排行榜内联 245B + UGC 溢出 + FNV-1a 校验 + 版本/模式隔离 + Memory/Storage/Resilient/Split Provider） |
| **渲染舞台插件** | `@game-kit/plugin-pixel-stage` | PixiJS v8 HD-Pixel 双轨舞台、动态 2D 光影、自发光与软渲染降级、索引调色盘换色图集、2D 飘字与头顶标牌避让算法 |
| **音频插件** | `@game-kit/plugin-audio` | Web Audio 三总线混音、并发预加载、解码失败程序合成降级、场景音乐平滑切换、环境音轨、高频滑窗限流器 |
| **本地化插件** | `@game-kit/plugin-i18n` | 源语言 fallback `t()` 占位符重排、`Intl.ListFormat`、无损 `WeakMap` 配置表原位本地化 |
| **UI 原语插件** | `@game-kit/plugin-ui-core` | 无框架 XSS 安全 DOM 原语、字体就绪 Canvas 测宽 `fitText`、hover/focus/pinned 四方向自适应防误触浮层 |
| **档案与成就插件** | `@game-kit/plugin-meta-profile` | 坏档拒覆盖的跨局档案库、验证回读的旧档迁移、声明式成就评估、一次性提示追踪、可选同步 Steam 成就 |
| **引导插件** | `@game-kit/plugin-tutorial` | 状态推导式纯新手引导引擎（自动容错退步 + `requiresAck`）与 DOM 高亮/引导卡遮罩 |
| **研发工作台插件** | `@game-kit/plugin-dev-workbench` | `?stage=` / `?sheet=` 内嵌验收路由（生产一键关闭）、CC0 音频盲听对比页、像素图集帧动画检视页 |
| **质量守卫包** | `@game-kit/cli-guards` | TypeScript 7 AST 玩家文案/禁用词静态检查器（跳过注释 + 白名单腐烂检测）与 Playwright E2E 视觉解码/设置种子夹具 |
| **离线资产管线** | `tools/asset-pipelines/` | 参数化 Python 脚本：CC0 音频拉取归一化 + `LICENSES.txt`、索引调色盘像素图集构建、多尺寸 `.ico` 图标打包 |
| **AI 研发规范 & 策划技能** | `AGENTS.md` + `.agents/skills/game-design/` | AI 架构红线、自动化脚手架（`sync:paths` / `new:plugin`）与内置商业级 `game-design` 全套策划/美术/音频技能 |
| **模板工程** | `templates/starter-game` | 示范 `src/core/` 纯逻辑与 `src/main.ts` 插件装配、双渠道 Electron 壳与 Playwright 视觉截图烟测 |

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
