# game-kit

面向独立游戏的模块化框架：**极简核心底座 + Electron 桌面宿主壳 + 按需挂载插件 + 工程与资产工具链**。

所有跨题材基础设施与具体玩法完全解耦；下一款游戏需要什么能力，就在底座上按需 `.use(plugin)` 挂载对应插件包。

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
| **模板工程** | `templates/starter-game` | 示范 `src/core/` 纯逻辑 vs `src/ui/` 插件装配、双渠道 Electron 壳与 Playwright 视觉截图烟测 |

## 快速验证

```bash
npm install
npm run sync:paths
npm run typecheck
npm test
npm run build:starter
npm run build:starter:standalone
npm run test:e2e
```

详见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 与 [tools/asset-pipelines/README.md](tools/asset-pipelines/README.md)。
