# 桌面打包方案选型对比：现有 Electron vs Tauri vs Pake

> **状态**：**已完成首轮评估（维持 Electron 为默认主干；否决 Pake；保留 Tauri v2 为桌面常驻伴侣/独立轻量壳的按需可选后端）**（2026-12-24）  
> **关联决策**：承接 [架构技术选型评估：当前是否引入 Rust 底层](rust-runtime-architecture-decision.md) 中的 **L3 桌面轻量壳评估**，结合 `game-kit` 现有 `@game-kit/desktop-host`、`@game-kit/plugin-steam` 与 SDK v0.2.0 `companion` 桌面伴侣壳实况给出明确结论。

---

## 1. 先理清三者层级关系

- **现有方案（Electron / `@game-kit/desktop-host`）**：`esbuild` 打包纯 TS 主进程与预加载脚本（`dist-electron/main.cjs` + `preload.cjs`），运行于内嵌 Chromium + Node.js（当前仓版本 `electron@^45.6.1`）。
- **Tauri（v2）**：Rust 原生宿主 + 操作系统自带 WebView（Windows 为 Edge WebView2、macOS 为 WKWebView、Linux 为 WebKitGTK），支持自定义 Rust Command/Plugin 与原生窗口能力。
- **Pake（`tw93/Pake`）**：**不是与 Tauri 平级的底层框架**，而是基于 Tauri 封装的一键 CLI 网页套壳工具（支持远程 URL 或 `--use-local-file` 打包本地静态 `dist/`，提供窗口尺寸、样式/JS 注入、基础托盘与快捷键）。

---

## 2. 结论摘要

**综合排序（针对 `game-kit` 架构与商业 Steam 目标）：现有 Electron > 直接使用 Tauri v2（特定品类按需可选） >> Pake（否决）**。

1. **直接淘汰 Pake**：适合把网页或无后端静态小工具 1 分钟包成轻量桌面 App，但缺少游戏级可控宿主扩展位（原子存档槽、损坏隔离、Steamworks SDK、动态鼠标穿透/窗口模式重建），无法承载 `game-kit` 的桌面工程不变量。
2. **维持现有 Electron 作为默认主干**：对于常规 Steam 2D / 轻量 3D 独立游戏（尤其需要 **跨平台/Steam Deck 渲染一致、Steam Overlay、Playwright/CDP 闭环、纯 TS 全 AI 高速迭代** 的项目），现有方案综合体验最好、工程风险最低，且 Steam 玩家对 ~100–150 MB 运行时体积并不敏感。
3. **Tauri v2 仅作为按需可选壳层（且必须直连 Tauri，而非 Pake）**：仅在 **常驻桌面的轻量伴侣/挂机/桌宠游戏**（`companion` 形态，玩家长时间后台挂机，对常驻内存和冷启动/安装包体敏感）且**以 Windows WebView2 为主、可接受无原生 Steam Overlay（或仅用 Steam URI / 非 Overlay API）** 时，才值得补充一套对齐 `GameHostBridge` 的薄 Tauri 宿主适配器。

---

## 3. 核心维度逐项对比（基于仓库现状）

| 评估维度 | 现有方案：Electron (`@game-kit/desktop-host`) | Tauri v2（Rust + 系统 WebView） | Pake (`tw93/Pake`，基于 Tauri 的 CLI) |
| --- | --- | --- | --- |
| **分发包体** | ~100–150 MB（含内嵌 Chromium） | **~5–15 MB**（复用系统 WebView2） | **~5–15 MB**（同 Tauri） |
| **常驻内存占用** | 较高（多进程 Chromium，常驻约 150–300+ MB） | **较低**（约 40–100 MB，视游戏画布而定） | 较低（同 Tauri） |
| **冷启动速度** | 慢于原生（通常 1–2.5s） | **快**（通常 < 1s） | 快 |
| **渲染一致性（PixiJS v8 / WebGL2 / 字体）** | **极高**：全平台锁死同一 Chromium 版本，与 Playwright/Edge 验收高度一致 | **中等（跨平台分裂）**：Win 为 WebView2（较稳，但随系统版本浮动）；macOS 为 WKWebView；Linux/Steam Deck 为 WebKitGTK（WebGL 性能与兼容性弱） | 同 Tauri，且更难针对游戏微调底层 WebView 参数 |
| **原子存档与隔离（`UserDataStore`）** | **已落地**：`preloadCore.ts` 通过 `sendSync` 对接 `HostStorageBridge`，支持 Key 白名单、`tmp+rename` 原子写与损坏隔离 | **需重写且改契约**：Tauri IPC 全异步，需在 Rust 侧重写原子存档，并在前端启动前做同步内存缓存预热以兼容 `HostStorageBridge` | **不支持**：无法定制原生文件槽与损坏隔离，退回 WebView `localStorage`/IndexedDB，违背仓库桌面存档不变量 |
| **Steamworks（成就/排行榜/UGC）** | **已落地**：`@game-kit/plugin-steam` + `plugin-steam-ghost`（`steamworks-ffi-node`，支持 standalone 编译期零 DLL 裁剪） | **可行但需双语重写**：Rust 侧可用 `steamworks-rs` 调通非 Overlay 接口，但与现有 TS 插件分裂，增加双套维护成本 | **不支持**：无原生 Steamworks SDK 集成 |
| **Steam Overlay（`Shift+Tab` / 弹窗 / 钱包）** | **有成熟先例**：虽需处理初始化顺序与 Chromium GPU 参数（如 `in-process-gpu`），但 `steamworks.js`/`steamworks-ffi-node` 已有成熟商业实践 | **核心短板**：Windows WebView2 跨进程 DirectComposition 渲染，无主进程 swapchain 供 `gameoverlayrenderer64.dll` hook，默认失效；需自研透明 `wgpu` 诱饵层绕过，维护与截图/输入转发风险高 | **不支持** |
| **桌面伴侣 / 桌宠壳（`companion.ts`）** | **已落地**：支持无边框透明、置顶、托盘及原生 `setIgnoreMouseEvents(true, { forward: true })` 鼠标移动转发；缺点是常驻内存偏高 | **内存优势大，但穿透实现更复杂**：支持透明/置顶/托盘与 `set_ignore_cursor_events`，但 Windows 缺少原生 `{ forward: true }` 鼠标穿透转发，动态区域命中需配合轮询或原生鼠标钩子 | **不适用**：无法实现精细动态点击穿透与游戏内状态联动 |
| **AI 自主开发与构建闭环** | **极快**：纯 TS/Node 单语言，`buildElectron.mjs` 毫秒级编译，零 Rust 工具链门槛 | **偏慢**：引入 Rust/Cargo/MSVC，跨 TS↔Rust IPC/序列化维护成本高，拉慢 AI 迭代 | 仅打包命令快（仍需 Rust 环境），无法扩展宿主逻辑 |
| **自动化验证与现有基建** | **100% 复用**：`verify:p3`、`e2e/electron-display.spec.ts`、独立/Steam 双渠道门禁全部就绪 | 需新建 Tauri 构建与 E2E 验收管道（Tauri WebDriver 与现有 Playwright 体系不同） | 无法接入现有通道验证 |

---

## 4. 否决项与关键风险点

1. **否决：用 Pake 替代 `@game-kit/desktop-host`**
   - **理由**：Pake 面向“网页变桌面 App”，缺乏自定义原生 IPC、原子文件系统持久化、Steamworks 集成与窗口模式切换控制。仅可作为零成本把纯 Web Demo 临时打包分享给朋友试玩的玩具工具，不可作为框架正式桌面宿主。
2. **暂不执行：将框架默认桌面宿主整体迁移为 Tauri**
   - **理由**：
     - 当前 `game-kit` 主攻 Steam 2D / 轻量 3D 商业独立游戏，Steam Overlay、Steam Deck（Linux）WebGL2 稳定性以及 AI 纯 TS 高速迭代是硬需求，Electron 在这些维度全面占优；
     - 若为解决 Windows WebView2 版本差异而采用 Tauri 固定版运行时（Fixed Version Runtime），包体会重新涨回 ~120 MB，直接抵消 Tauri 的体积优势；
     - `HostStorageBridge` 当前为同步接口（`getItem`/`setItem`），迁移 Tauri 需额外引入启动期预热缓存或重构存储异步契约。

---

## 5. GitHub 其他高星桌面打包方案全景评估（2026-12 补充）

除 Electron、Tauri、Pake 外，GitHub 上高星的桌面打包方案分为两类：**替代 Electron 的运行时壳**，以及 **Electron 生态自身的分发打包工具链**。

### 5.1 替代 Electron 的其他高星运行时壳

| 项目 | GitHub Stars（约） | 技术栈 / 渲染引擎 | 对 `game-kit` 的适配判断 | 决策 |
| --- | --- | --- | --- | --- |
| **NW.js** (`nwjs/nw.js`) | ~41k+ | Node.js + 内嵌 Chromium（DOM 与 Node 同线程） | 早期 RPG Maker / HTML5 Steam 游戏常用，但维护节奏已明显落后 Electron；现代 N-API / `koffi` / Steamworks 原生模块兼容性与生态弱于 Electron，且包体一样重（~100 MB+） | **否决**（无换壳收益） |
| **Wails** (`wailsapp/wails`) | ~36k+ | Go + 系统 WebView | 相当于 Go 版 Tauri；同样面临 Steam Deck（WebKitGTK）WebGL 短板与 Windows WebView2 无原生 Steam Overlay 问题，且额外引入 Go 栈、Steamworks 绑定生态弱于 Node/Rust | **否决** |
| **Nativefier** (`nativefier/nativefier`) | ~32k+ | Electron 套壳 CLI（网页一键变 App） | 相当于 Electron 版的 Pake，但项目**已官方归档停更（Archived）** | **否决** |
| **webview/webview** | ~14k+ | C/C++ 单头文件系统 WebView 库 | 过于底层，无托盘、窗口状态机、安全隔离与打包体系，等于自造低配版 Tauri | **否决** |
| **Electrobun** (`blackboardsh/electrobun`) | ~12k+ | **Bun（纯 TS 主进程）+ Zig/C++ 薄原生层**；默认系统 WebView（~12–14 MB），支持开关 `bundleCEF` / `bundleWGPU` | **架构理念最契合 `game-kit`**（纯 TS 单语言无需写 Rust/Go，启动极快，自带 Zig 差量更新）；但当前官方主打 **Win11+ x64**（对大量 Win10 Steam 玩家与本机 Win10 兼容性需实测）、Bun 加载 Windows 原生 Node 模块（如 `koffi`/Steamworks）仍有边界风险，且走系统 WebView 同样受限 Steam Overlay、开 `bundleCEF` 则包体回涨 | **列入重点观察名单**（暂不用于主力生产） |
| **Neutralinojs** (`neutralinojs/neutralinojs`) | ~8.7k+ | 极轻 C++ 壳（~2–5 MB）+ 系统 WebView + WebSocket 桥 | 无内置 Node/原生模块运行时，接 Steamworks 需外挂独立扩展进程，游戏生态薄弱，同样有系统 WebView 分裂问题 | **否决** |

### 5.2 不换壳：Electron 生态高星商业分发打包工具链

当前仓库 `buildElectron.mjs` 仅负责将主进程/预加载编译为 `dist-electron/*.cjs`，**真正缺的是面向玩家的成品打包分发层**。以下三者均无需替换现有 `@game-kit/desktop-host`：

| 工具 | GitHub Stars（约） | 定位与核心价值 | 对 `game-kit` 的适用场景 |
| --- | --- | --- | --- |
| **`electron-builder`** (`electron-userland/electron-builder`) | ~14.7k+ | 一站式商业分发打包器：输出免安装 `dir`（直传 Steam Depot）、便携 `.exe`、NSIS 安装包、macOS `.dmg`、Linux `AppImage` 与 `extraResources` 渠道裁剪 | **首选补齐项**：最适合给 Steam（`dir` 目录）与独立版（便携/NSIS）出最终成品包 |
| **`electron-forge`** (`electron/forge`) | ~7.1k+ | Electron 官方维护的模块化打包管线（Makers/Publishers + 官方 Vite 插件 + `@electron/rebuild`） | 若偏好 Electron 官方一线同步维护与纯 TS 管道，可作为 `electron-builder` 的替代方案 |
| **`electron-vite`** (`alex8088/electron-vite`) | ~4.5k+ | 基于 Vite 的 Electron 构建工具，内置 **V8 字节码编译保护** | 若商业版需要防止 `asar` 解包后被直接明文阅读游戏逻辑源码，可评估引入字节码保护 |

---

## 6. 建议的演进策略与下一步

1. **短期（高性价比，不换壳）**：保持 Electron 为默认桌面宿主，优先补齐 [发行物交付记录](../RELEASE_DELIVERY_RECORD.md#4-已知限制与未验证范围) 中真正缺的那一环——基于现有 `dist/` + `dist-electron/` 接入 **`electron-builder`**（或 `electron-forge`）输出 Steam Depot 目录与独立便携包，并在真实 Steam 客户端完成一次在线 + Overlay 验收。
2. **中期（仅由具体产品需求触发）**：若未来正式发行 **Windows 为主的常驻桌面伴侣/挂机游戏**（例如基于 `companion` 壳的商业化成品），且实测玩家反馈 Electron 150–300 MB 常驻内存或包体构成明确转化阻力，则启动 L3 专项：
   - 在 **Tauri v2**（成熟度高、Win10/11 覆盖稳）与 **Electrobun**（纯 TS/Bun 闭环，需先验证 Win10 与 `companion` 穿透兼容性）之间做一次小样本实机验证；
   - 新增独立可选壳包，**不改动游戏业务层与 `src/core/`**，通过启动期全量读取 `userData` 进内存快照 + 异步防抖落盘适配现有 `GameHostBridge`；
   - 单独完成 Windows WebView2 透明动态穿透、PixiJS WebGL2 帧率、以及 Steam 成就/无 Overlay 降级的真机验收。
