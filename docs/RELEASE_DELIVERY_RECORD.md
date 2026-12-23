# P3 渠道发行物交付记录（Release Delivery Record）

本记录按 `docs/ROADMAP.md` P3 要求，将各目标渠道的**实际发行物、游戏/内容版本、已验机器环境、分项留证（可构建 / 可启动 / 可完成游玩 / 可升级）与已知限制**绑定落盘。

## 1. 验证环境（已验机器）

| 项 | 实测值 |
| --- | --- |
| 操作系统 | Windows 10 x64 (`win32 10.0.19045`) |
| Node.js | `v22.19.0` |
| Electron | `^45.6.1` |
| 浏览器 | System Microsoft Edge（Playwright `channel: 'msedge'`） |
| 自动化验证入口 | `npm run verify:p3`（脚本：`scripts/verify-p3-channels.mjs`） |

## 2. 分渠道交付矩阵（可构建 / 可启动 / 可完成游玩 / 可升级）

单独构建仍输出到模板的 `dist/` 与 `dist-electron/`。组合验收 `npm run verify:p3` 只构建一次共享渲染端，分别从 `test-results/p3-desktop-*/standalone/` 和 `steam/` 启动。以当次两份报告的 `artifact`、`gameVersion` 和 `sha256` 为准，保留各自的渲染文件、主进程与预加载脚本。

| 渠道 | 实际构建产物 | 游戏 / 内容版本 | 可构建 | 可启动 | 可完成游玩 | 可升级 | 正式包工作台关闭 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Web（2D 切片）** | `games/p1-2d-outpost/dist/` | `0.2.0` / `outpost-c2` | ✓ `vite build` | ✓ 首次加载 0 个 404 资源、ETag 缓存更新 `0.2.0 -> 0.2.1` | ✓ 音频手势解锁、失焦/聚焦恢复、存储不可用（`SecurityError`）降级可玩 + 完整游玩闭环（`e2e/outpost.spec.ts`） | ✓ v1→v2 旧档迁移（重命名/删物品补偿/缺地图/未完成任务） | ✓ `repro-inspector` / `Dev Workbench` 编译期剔除，运行时 `?repro=` / `?workbench=` 不挂载 |
| **Web（3D 切片）** | `experiments/p1-3d-explorer/dist/` | `0.2.0` / `explorer-c2` | ✓ `tsc` + `vite build`（隔离 `three@0.174`） | ✓ Edge WebGL2 启动 | ✓ 三分区往返、遮挡拉近、低帧率单次触发、20 次切换零泄漏、60 帧采样 P95/P99 `10.1 ms` | ✓ v1→v2 旧档迁移（重命名/删物品/失效分区回退） | ✓ 未接入开发工作台入口 |
| **桌面独立版（Electron Standalone）** | `templates/starter-game/dist-electron/`（`channel=standalone`） + `dist/` | `0.1.0` | ✓ `npm run build:starter:standalone`；扫描 `main.cjs`/`preload.cjs` 零 `steamworks-ffi-node` / `koffi` / `steamworks_sdk` | ✓ 干净临时 `GAME_KIT_USER_DATA_DIR` 启动，`channel=standalone`、`steam=null` | ✓ 窗口模式切换（F11 / Alt+Enter / 设置页 / 无边框重建）、独立存档目录（`save.json` / `settings.json`）、离线重开恢复、诊断日志 `diagnostics.log` 落盘 | ✓ 植入旧版存档重启后正常载入并继续推进（`turn: 5 -> 6`） | ✓ 正式包无开发工作台与场景直达入口 |
| **桌面 Steam 版（Electron Steam）** | `templates/starter-game/dist-electron/`（`channel=steam`） + `dist/` | `0.1.0` | ✓ `npm run build:starter`（保留懒加载 `steamworks-ffi-node` 集成） | ✓ 干净隔离目录启动，`channel=steam`、`steam.enabled=true` | ✓ 无 Steam 客户端时优雅离线降级、重连按钮不崩溃不阻断本地进度；在线初始化/离线降级/重连/成就解锁与排行榜上报核对由 `tests/p3ChannelRelease.test.ts` 验证 | ✓ 与桌面独立版共用 `UserDataStore` 原子落盘 | ✓ 正式包无开发工作台与场景直达入口 |
| **微信 / 抖音小游戏** | 未立项该目标渠道 | — | — | — | — | — | 见下方已知限制 |

## 3. 自动化采样与核对报告落盘

- Web 渠道实测报告：`test-results/p3-web-report.json`
- 桌面独立版实测报告：`test-results/p3-standalone-report.json`
- 桌面 Steam 版实测报告：`test-results/p3-steam-report.json`
- 2D / 3D 峰值与 20 次往返采样报告：`games/p1-2d-outpost/test-results/p2-2d-perf-report.json`、`experiments/p1-3d-explorer/test-results/p2-3d-perf-report.json`

## 4. 已知限制与未验证范围

1. **Steam 真实客户端在线环境**：本验证机未安装原生 `steamworks-ffi-node` / `steam_api64.dll` 与登录态 Steam 客户端，因此在真实 Electron 宿主中仅验证了离线降级、原因留存、重连安全与本地状态不阻断；在线初始化、成就激活、排行榜上传与本地-平台状态核对通过可注入端口在 `tests/p3ChannelRelease.test.ts` 完成。正式上架 Steam 前需在装有 Steam 客户端与正式 AppID 的目标机上补跑一次真机在线核对。
2. **桌面安装包分发形态**：当前验证基于 `dist-electron/` + Electron 运行时与干净隔离 `userData` 目录；尚未在本机运行 `electron-builder` NSIS/便携安装包签名打包。
3. **微信 / 抖音小游戏渠道**：当前无立项小游戏项目，按路线图约定在确定该渠道时将宿主可行性（画布、触控、安全区、存储、音频、分包、前后台恢复与真机性能）提前至对应项目的 P0 独立验收。
