# 架构技术选型评估：当前是否引入 Rust 底层（纯 Web/TS 主干 vs Rust 双层自研）

> **状态**：**已定案**（2026-12-22 结合用户确认的目标平台与万级同屏战场诉求收口）  
> **最终结论**：
> 1. **目标锁定**：2D / 轻量 3D，主攻 **Steam 独立游戏**，并需确保架构可支撑 **同屏上万单位战场**。
> 2. **底层决策**：**不重构为“Rust `wgpu` 底层 + `deno_core`/Rhai 上层”双层引擎**；继续以现有纯 TypeScript + PixiJS/Three.js + Electron + Steam 插件体系为主干。
> 3. **万人同屏解法**：通过 **GPU 实例化渲染（Instancing，单次 Draw Call）+ SoA 扁平数组布局 + 流场寻路/空间哈希** 解决 90% 的真实瓶颈；仅在具体万人战场项目的 CPU 热循环实测超标时，以 **零拷贝 Rust→Wasm 插件** 替换纯数值物理/群集步进核，无需更换渲染引擎或 Electron 宿主。

---

## 1. 背景与核心目标

- **目标设定**：
  1. 引擎框架本身以 **AI 自主开发、快速迭代** 为第一原则；
  2. 框架完成后，后续独立游戏制作同样走 **全 AI 自主研发与验证闭环**。
- **待评估提案**：是否参考“AI 原生双层架构”建议，将底层切换/重构为 Rust 确定性内核（`wgpu` + `Rapier` + `hecs`/`bevy_ecs` + `egui`），上层通过 `deno_core` (TypeScript) 或 `Rhai` 做热更玩法层，并配套 MCP 工具链。

---

## 2. 现状核对：AI 原生引擎 4 条底线在 `game-kit` 中的落点

另一位 AI 给出的“双层 Rust 架构”建议本质上是**从零立项视角**的通用推演。将其提出的 4 条 AI 原生引擎底线与 `game-kit` 当前已落地基线逐条核对：

| AI 原生引擎底线 | 另一位 AI 认为引入 Rust 的理由 | `game-kit` 现有纯 TS 架构实况 | 结论 |
| --- | --- | --- | --- |
| **1. 状态全文本化 + Schema 校验** | 避免二进制场景，方便 AI diff 与校验 | `src/core/` 纯数据结构 + `@game-kit/plugin-tuning`（Schema/原子校验/不可变快照哈希）+ `@game-kit/sim-tools`（跨表内容与资产清单校验）+ `@game-kit/plugin-dev-console`（自描述命令 Schema） | **已满足**，无需 Rust 底座 |
| **2. 无头运行与确定性仿真** | 固定时间步、同种子可重放、毫秒级跑千帧 | `tsconfig.core.json` + `scripts/check-boundaries.mjs` 静态封禁 DOM / 渲染库 / `Date.now` / `Math.random`；`@game-kit/core` 整数 `mulberry32` PRNG；`@game-kit/sim-tools` + `@game-kit/game-cli` 已具备固定步、回放、检查点定位、对抗式偷懒搜索与操作余量模拟（单动作 P95 ≤ 10 ms、100 动作 ≤ 100 ms） | **已满足**，当前瓶颈不在仿真语言 |
| **3. 强约束与精准报错** | 借助 Rust 编译器 + Clippy 减少静默错误 | TypeScript 7（原生高速类型检查）+ `npm run check`（全工作区自动发现 + 边界守卫）+ `@game-kit/cli-guards`（AST 文案检查）+ Vitest + Playwright + `npm run calibrate:fun` | **已满足 85%+**；虽无借用检查器，但结合纯函数边界检查与单测对 AI 反馈更短 |
| **4. 毫秒级热重载与 AI 交互闭环** | 避免改数值重编译 Rust，配套 MCP | Vite 8 HMR + `@game-kit/plugin-dev-workbench`（`?stage=`/`?repro=`/`?console=`）+ `@game-kit/game-mcp`（JSON-RPC 2.0）+ CDP 实机接管与人机交接 | **已满足**，且比双层桥接更直接 |

**关键证据**：近期真实项目盲测（`slapblade` 79/100、`maze-forge` 初测接近 80 分、`vector-breach` 60/100）与 3D WebGL2 切片采样（`experiments/p1-3d-explorer` 60 帧 P95/P99 `10.1 ms`）表明：
- **制约 AI 做出高分商业独立游戏的瓶颈是玩法创新、操作手感打磨、内容体量与商业发布链路，而非 JS/TS 的 CPU 或 WebGL 渲染吞吐。**
- 这与 [框架方向](FRAMEWORK.md) 的既定原则完全一致：“ECS、通用玩法语言、自研渲染器和大型编辑器均由真实项目的性能或内容生产瓶颈触发评估。”

---

## 3. 为什么当前引入“Rust 底座 + TS/Rhai 上层”会损害全 AI 快速迭代

在“框架和游戏都由 AI 自主迭代”的约束下，自研 Rust 双层微内核（路线 C）存在 5 个结构性反作用：

1. **跨语言边界（FFI / Op / Serde）显著降低 AI 自主开发成功率**
   - 纯 TS 下，AI 新增一个 2D 光影、调色板换色、UI 浮层动效或 Steam 排行榜能力，只需在单一语言内改 1~2 个模块并秒级运行测试。
   - 在 `Rust + deno_core` 双层架构下，每次扩展引擎能力都要同步改动 Rust 结构体、序列化协议、V8 Op 绑定、TS 类型声明并重新编译链接；上下文分散且跨边界排查成本陡增。
2. **商业独立游戏的 UI / 排版 / 多语言在 `wgpu + egui` 下成本极高**
   - 策略、肉鸽、塔防、经营乃至动作游戏的菜单/商店/技能树/悬停提示占据大量交互复杂度。HTML/CSS/DOM（`@game-kit/plugin-ui-core`）+ PixiJS 是 LLM 训练语料最成熟、迭代最快的 UI 方案；而 `egui` 是立即模式调试面板，不适合直接充当商业级 CJK 富文本与动效 UI 系统。
3. **丧失浏览器/Playwright 自动化视觉验收生态**
   - `game-kit` 现有的 `Playwright` 视觉回归、CDP 实机暂停/恢复/录屏、URL 直达调试页（`?stage=` / `?repro=` / `?console=`）和 DOM 可访问性探针全部建立在 Web/Chromium 之上。
   - 切换为原生 `wgpu` 窗口后，无头 GPU 截图、自动化输入注入、UI 遮挡检测需全部自研，且在 Windows CI / 不同显卡驱动下极易不稳定。
4. **引擎框架自身也是 AI 迭代对象，Rust 编译链接延迟拖慢闭环**
   - `deno_core` 内嵌 V8 绑定，配合 `wgpu` 与窗口/音频 crate，在 Windows MSVC 下全量与增量链接耗时高、构建缓存体积庞大；AI 每次修改底层能力等待编译都会拉长“改代码 → 测反馈”循环。
5. **破坏现有多渠道覆盖（Web 与抖音/微信小游戏）**
   - `deno_core` 无法直接编译进浏览器 Wasm 运行，Web 端必须另写一套 `wasm-bindgen` 桥接层，导致双套宿主维护成本。
   - `game-kit` 已建设 `@game-kit/plugin-douyin` 与 `templates/douyin-game`；小游戏平台天然以 JS/TS 为主运行时且对主包体有严格红线，纯 Rust 引擎无法无缝覆盖。

---

## 4. 方案对比与否决项

| 选项 | 描述 | 决策 | 理由 |
| --- | --- | --- | --- |
| **方案 1（推荐）：纯 TS/Web 主干 + Rust 局部插件按需外挂** | 保持现有 `@game-kit/*` 纯 TS/Web/Electron/小游戏体系，只在实测瓶颈处用 Rust→Wasm 插件或离线二进制加速 | **推荐采用** | 零沉没成本浪费，AI 迭代延迟最低，完整保留 MCP/Playwright/像素管线/Steam/抖音多渠道能力 |
| **方案 2（否决）：全面重构为 Rust 双层自研微内核** | `wgpu` + `Rapier` + `hecs`/`bevy_ecs` + `deno_core`/`Rhai` | **现阶段否决** | 重写 25 个既有包与测试基础设施耗时数月，跨语言 FFI 与 UI/E2E 短板直接削弱全 AI 迭代效率，且未击中当前真实瓶颈 |
| **方案 3（条件保留）：重度 3D / 主机转型时转向 Godot 4 + AI 层** | 若未来产品线明确转向中重度 3D 或 Switch/PS/Xbox 主机端，复用 `game-kit` 的 AI 验证协议对接 Godot 4 + MCP | **仅作为未来路线切换预案** | 当纯 Web/Electron 遇到无法逾越的渲染或主机合规硬墙时，路线 B（成熟开源引擎 + AI 编排）性价比远高于从零造 `wgpu` 引擎 |

---

## 5. Rust 的正确接入时机与分层触发阈值（可量化）

不排斥 Rust，而是将其定位为**“可插拔的高性能手术刀”**，仅在满足明确触发条件时按级引入：

| 层级 | 引入形态 | 适用场景 | 触发阈值（未达到则不引入） |
| --- | --- | --- | --- |
| **L1：Wasm 能力插件** | 通过 `npm run new:plugin` 封装 Rust→Wasm（如 `@dimforge/rapier2d-compat` 或自编计算核） | 复杂刚体/连续碰撞/跨平台确定性物理；万级弹幕/实体空间查询/重度流场寻路 | 具体游戏实测 JS 逻辑步耗时超标（如单帧模拟 P95 > 4 ms 或整帧 P95 > 14 ms），或需要跨设备刚体物理强一致 |
| **L2：离线侧车 CLI** | Rust 独立命令行二进制，仅开发/测试期调用 | `@game-kit/sim-tools` 百万级蒙特卡洛/对抗搜索、大规模像素图集/烘培管线 | 现有 Node/Python 离线工具单次批量验证或资产构建耗时持续 > 30–60 秒并拖慢 AI 迭代 |
| **L3：桌面轻量壳评估** | 评估用 Rust Tauri (WebView2) 作为 `@game-kit/desktop-host` 的可选壳层替代 Electron | Steam / 独立版分发包体与常驻内存瘦身（~100 MB → ~10 MB） | 首个商业成品准备发布时，经真机验证确认 Electron 包体/内存对目标玩家构成明确阻力，且需单独验收 Windows WebView2 一致性与 Steam Overlay 兼容性 |
| **L4：底层引擎切换** | 仅限新产品线评估 Godot 4 + MCP（不强改当前 2D/轻 3D 主干） | 重度写实 3D（复杂 PBR/阴影/开放场景）或主机平台（Switch/PS/Xbox）发行 | 正式立项明确要求上述 Web/Electron 无法合规交付的目标平台 |

---

## 6. 专项分析：Steam 2D / 轻量 3D「同屏上万人战场」会卡吗？如何不换引擎解决？

同屏 10,000+ 单位（类《亿万僵尸》《吸血鬼幸存者》《王座陨落》/ 2D 全面战争）卡顿，通常不是因为“用了 JS 或 Electron”，而是踩中了两个可彻底拆解的工程瓶颈：

### 6.1 瓶颈一：渲染侧（Draw Call 与场景树对象开销）— 与是否用 Rust 无关

- **为什么会卡**：如果直接创建 10,000 个 `PIXI.Sprite` 或 `THREE.Mesh` 挂在场景树里，哪怕换 C++/Rust，逐节点矩阵更新 + 场景遍历 + 大量 Draw Call 也会卡顿。
- **正确解法（现有 Web 渲染后端直接支持）**：
  - **2D（PixiJS v8，仓库已用 `^8.23.0`）**：使用 **GPU Instancing（自定义实例化 `Mesh`/`Geometry` + 单张纹理图集）**。每个单位只占扁平 `Float32Array` 里 7–8 个 float（`x, y, rot, scale, frameIdx, tint, flash`，约 28–32 字节），10,000 个单位每帧仅上传 **~300 KB** 到 GPU，**1 次 Draw Call** 即可完成绘制，主流 Steam PC（含核显）稳定 60–144 FPS。
  - **轻量 3D（Three.js）**：使用 **`THREE.InstancedMesh` + VAT（顶点动画纹理）**，省去 CPU 逐个骨骼蒙皮，10,000 低模士兵仅需 **1–5 次 Draw Call**。
- **关键事实**：Electron（Chromium）底层通过 ANGLE/Dawn 直接对接 DirectX 11/12 与 Vulkan；当数据被打包成连续顶点实例缓冲并一次性提交时，GPU 渲染耗时与原生 Rust `wgpu` 基本同级。

### 6.2 瓶颈二：CPU 仿真侧（寻路 / 碰撞 / 挤推 / 索敌）— 算法优先，Rust→Wasm 零拷贝兜底

- **第一优先级是算法与数据布局（与语言无关）**：
  1. **流场寻路（Flow Field）** 替代逐单位 A*：10,000 人冲向 5–20 个目标，每 10–30 帧只需算 5–20 张网格流场，每个单位每帧做一次 $O(1)$ 查表；
  2. **均匀空间哈希网格（Spatial Hash Grid）** 替代 $O(N^2)$ 两两碰撞：把邻居挤推和近战/弹道查询降到 $O(N \cdot k)$；
  3. **SoA（Structure of Arrays）扁平 TypedArray**：消除对象分配与 GC 抖动；
  4. **逻辑/渲染分频 + 分桶错峰 AI**：画面 60–144 FPS 插值，移动/挤推 20–30 Hz，索敌决策分 10 桶每帧只更新 1,000 人。
- **第二优先级才是 Rust→Wasm 零拷贝热循环加速**：
  - 纯 TS + TypedArray SoA 在现代 Steam PC 上通常已能把 10,000 单位每帧逻辑压在 **1.5–4 ms**。
  - 若需要冲向 **20,000–100,000 单位**、复杂刚体碰撞或彻底消除 JS 数值循环上限，只需把**纯数值内循环（约 300–500 行：空间哈希 + 挤推 + 流场移动 + 弹道碰撞）**写成独立 **Rust→Wasm（SIMD128）模块**：
    - 每帧 JS 仅做 **1 次跨界调用** `sim.step(dt, commands)`（无逐实体 FFI、无 JSON 序列化）；
    - JS 通过 `new Float32Array(wasmMemory.buffer, ptr, count * STRIDE)` **零拷贝直读** Wasm 线性内存作为 GPU 实例缓冲，直接喂给 PixiJS / Three.js 渲染；
    - 单位配置、技能逻辑、科技树、UI、存档、Steam 成就与 AI 自动化验证 **100% 保留在纯 TS 侧**。

| 维度 | 纯 TS + 实例化渲染（SoA） | TS 主干 + 零拷贝 Rust→Wasm 热循环插件 | 整引擎重构为 Rust (`wgpu` + `deno_core`) |
| --- | --- | --- | --- |
| 同屏 10,000 单位（2D/轻3D） | 60+ FPS（CPU 逻辑约 1.5–4 ms） | 60–144 FPS（CPU 逻辑约 0.3–1.2 ms，可扩至 5–10 万单位） | 60–144 FPS |
| 全 AI 改玩法/UI/技能速度 | **极快（单语言闭环）** | **极快（玩法与 UI 仍在 TS，Rust 只管固定数值核）** | 慢（跨 FFI + `egui` UI 痛点 + 编译链接耗时） |
| 复用现有 `game-kit` 25 包/MCP/Playwright | 100% 复用 | 100% 复用 | 几乎全部推倒重来 |
| 引入工程量 | 约 1–2 天（封装实例化渲染插件） | 约 3–5 天（仅针对具体大军项目按需封装 Wasm 核） | 数月以上 |

---

## 7. 定案结论与后续行动

- **已定案**：维持纯 TS / Web / Electron 主干推进 Steam 2D / 轻量 3D 独立游戏开发，不引入 `wgpu + deno_core` 双层重构。
- **按需触发预留**：
  1. 当正式立项“同屏上万单位战场”类 Steam 游戏时，优先在框架侧补齐**通用 GPU 实例化渲染插件**（2D `PixiJS v8` Instanced Batch / 3D `Three.js` `InstancedMesh` + VAT），并先跑一个 10,000 / 30,000 单位实机帧时间基准（目标：1080p 整帧 P95 ≤ 12 ms）。
  2. 仅当该基准实测 TS SoA 仿真步耗时超过 4 ms 或明确瞄准 30,000+ 单位时，触发 L1 封装**零拷贝 Rust→Wasm 群集仿真核插件**。
