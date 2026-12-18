# `game-kit` 80+ 分上限升级设计蓝图（Ceiling Engine）

> **定位**：本蓝图衔接正在落地的 [`docs/AI_QUALITY_GATES_PLAN.md`](AI_QUALITY_GATES_PLAN.md)（P0-1 / P0-2 / P1 下限门禁），在不推翻现有纯 TS 无头内核与插件架构的前提下，补齐从“**60–70 分下限护栏**”跃升至“**稳定产出 80+ 分独立精品**”的增量能力。
>
> **品类甜区**：聚焦**强规则、强系统、小闭环的 2D 游戏**（回合制策略/经营、卡牌构筑、自走棋、解谜战棋、轻量 2D 动作），兼顾 Web、Electron 桌面端与抖音小游戏（`templates/douyin-game` / 软件渲染）。不覆盖强叙事演出或手工箱庭关卡。

---

## 一、现状盘点与协作边界（避免与在途 P0/P1 重复造轮子）

基于当前仓库代码与 `docs/AI_QUALITY_GATES_PLAN.md` 的在途进度，现有能力、在途能力和本蓝图增量边界划分如下：

| 层次 | 仓库已有底座 | 在途落地（`AI_QUALITY_GATES_PLAN.md`） | 本蓝图增量（Ceiling Engine） |
|---|---|---|---|
| **L0 规则底座** | `@game-kit/core`、`src/core/`、`tsconfig.core.json`、`check-boundaries.mjs` | 保持纯 TS 边界不变 | **冻结 `@game-kit/core`**；动作/感知原语仅在具体项目触发时抽为 opt-in 子模块 |
| **L1 契约与视觉规范** | `plugin-tuning`（运行时 `ParameterSchema` / 边界 / 哈希）、`sim-tools/balance/plan.ts`（`ExperimentSpec`） | `visual_bible_schema.json`（色板明度/饱和度、PPU、语义碰撞盒比例） | 在 `sim-tools/balance/plan.ts` 扩展离线 `PacingDiagnosticSpec` 与 `ArchetypeEnvelopeSpec`（**不污染 `plugin-tuning`**） |
| **L3 仿真与下限门禁** | `sim-tools`（`batchSim`、`comparison`、`sensitivity`、`economy`、`dominant-strategy`、`dead-stat`） | **P0-1**：`humanizedPolicy`（延迟/失误/APM）、`action-entropy`、`skill-gap`、`tension`、`infeasibilityDiagnosis`<br>**P1**：`adaptiveSearch.ts`、`game-cli audit` | 1. `humanizedPolicy` 补齐**回合/策略模式**（Softmax 温度 + 评估噪声）<br>2. 新增**上限诊断报告（只报告不做硬门禁）**：归一化 `progressBucket` 节奏曲线、模拟驱动共现协同提升、Baseline/Highroll 分层胜率包络 |
| **L2 视听表现与审校** | `plugin-pixel-stage`（`setCameraOffset`、`createLightPass`、`emissive`、`staggerLayout`）、`plugin-runtime`（`clockPlayback`）、`plugin-audio`（`createSoundBurstLimiter`、`pitchJitter`、小游戏生命周期） | **P0-2**：`capture` 导出 `frame-meta.json`、`audit_visual_readability.py`（`sprite`/`frame`/`contact-sheet`）、`validate_asset_manifest.py --check-pixels`<br>**P1**：`build_vlm_rubric_pack.py` | 1. 新增渲染器无关薄插件 `@game-kit/plugin-feel`（语义反馈总线、阶梯连锁结算 `cascadeStaggerMs`、数字滚动、顿帧调度）<br>2. `plugin-pixel-stage` 增加轻量后处理 pass（色偏/暗角，**禁用 2D 法线贴图**）<br>3. `plugin-audio` 增强连击音阶递增、BGM Ducking、能力探测低通滤波 |
| **L4 生产流程与盲测** | `AGENTS.md` 三阶段流程、`FEATURE_BRIEF_TEMPLATE.md`、`scripts/workspaceAdapters.mjs`（自动发现 `games/*` 与 `experiments/*`） | `game-cli` / `game-mcp` 统一 `audit` 单命令入口 | 1. 工作流升级为 **3 次独立品味闸门 + 1 次盲测验收**<br>2. 多原型孵化使用 `experiments/<id>-v1..v3`（零改脚本自动接入 CLI/MCP）<br>3. 新增构建期开关插件 `@game-kit/plugin-telemetry`（前 60 秒时间线与卡点导出） |

---

## 二、架构铁律（不可突破）

1. **下限硬门禁 vs 上限仅诊断**：`action-entropy`、`skill-gap`、`tension`、`infeasibilityDiagnosis` 与像素 CV 审校负责 Pass/Fail 淘汰坏设计；**节奏曲线、协同提升、分层胜率只输出诊断报告给人类拍板**，严禁合成单一总分或设为自动淘汰门槛，彻底杜绝 AI 刷指标（Goodhart / Reward Hacking）。
2. **`@game-kit/core` 永久冻结**：绝不塞入任何玩法原语（`InputBuffer` / `CoyoteTime`）或感知数学（`PRD` / `PityTimer` / `LastStandGrace`）。
3. **运行时与离线彻底隔离**：`plugin-tuning` 保持纯运行时参数层；仿真契约、流派包络与节奏诊断全部留在 `@game-kit/sim-tools`（100% 零 DOM / 零 Node I/O）。
4. **单向数据流**：`src/core/` 只输出纯状态与语义 `FeedbackEvent`，`@game-kit/plugin-feel` 与渲染/音频插件单向消费，绝不反哺仿真状态。
5. **跨端与软件渲染安全**：所有视觉与音频增强必须兼容 `templates/douyin-game`（小游戏）及 `isSoftwareRenderer === true` 场景，高阶 WebGL/Web Audio 特性必须做能力探测并自动降级。

---

## 三、五大增量模块详细设计

### 模块 A：防平庸设计协议与多原型孵化（零代码包，落文档与 Skill）

**落点**：`AGENTS.md`、`docs/FEATURE_BRIEF_TEMPLATE.md`、`.agents/skills/game-design/`

- **不新建 `packages/design-explore/`**：规则扭曲算子与白盒约束本质是设计协议，留在文档与 Skill 中零维护成本。
- **单核心循环最小白盒规约**：
  - 立项期严禁构建商店、局外养成、长对话或多章节。
  - 要求在 **1 分钟内体验完整核心高潮**（策略/经营看 30–90 秒决策与连锁爆发闭环；实时动作看 5–15 秒交互闭环）。
- **多原型物理隔离约定（适配 `scripts/workspaceAdapters.mjs`）**：
  - 禁止建二级目录 `games/<id>/prototypes/v1`（`workspaceAdapters.mjs` 只扫描 `games/*` 与 `experiments/*`）。
  - 统一在 `experiments/<id>-v1..v3` 建立 2–3 个**规则摩擦截然不同**的零美术白盒（如资源双刃剑、空间/秩序连锁、敌我共享规则），天然被 `game-kit` CLI/MCP 发现并跑通 P0-1 下限门禁。
  - 过品味闸门 1 后，将胜出原型迁入 `games/<id>`，物理删除落选目录。
- **反“平行灌水词条”设计清单（审查制，非硬阈值）**：
  - 在 `FEATURE_BRIEF_TEMPLATE.md` 中新增构筑审查项：纯线性数值词条（如“+10% 攻击/产出”）占比建议 ≤ 30%，核心构筑池必须能列出 ≥ 3 条可验证的跨系统质变链（改写触发条件、转化资源形态、改变空间站位），由闸门 1 / 3 人工核验。
  - 敌人波次或经营危机按**职能组合**（压力制造者 + 规则干扰者 + 节奏惩罚者）设计，禁止纯乘血量/成本系数。

---

### 模块 B：上限节奏与协同诊断层（`packages/sim-tools/src/balance/`）

**落点**：复用现有 `sim-tools` 批量模拟 trace，零额外仿真开销。

1. **策略/回合模式 Humanized 代理扩展（`packages/sim-tools/src/balance/humanizedPolicy.ts`）**
   - 现有 `createHumanizedPolicy` 已覆盖实时向的 `delaySteps`、`mistakeRate`、`minActionIntervalSteps`、`perturbAction`。
   - 增量支持**回合/策略向退化**：新增可选 `scoreActions` + `softmaxTemperature`（按带噪声的启发式评分做 Softmax 采样），精准模拟策略/卡牌/经营玩家的“直觉次优决策”，避免策略游戏只对完美搜索 Bot 公平。
2. **三项上限诊断分析器（新增 `packages/sim-tools/src/balance/pacingDiagnostics.ts`，仅输出报告）**：
   - **归一化节奏曲线（`analyzePacingCurve`）**：将每局进度归一化为 5 个 `progressBucket`（`0–20%` 至 `80–100%`），统计各桶内游戏声明的 `pressure`（危机/生存压力）与 `output`（效率/清场能力）均值与方差，暴露“全程平淡死水”或“前期无压、后期断崖崩盘”。
   - **模拟驱动协同与边际审计（`analyzeSynergyLift`）**：取代只适合直伤的静态 HTK 公式；基于实际对局的选项/构筑记录，计算单项选取的边际胜率/得分差（复用 `sensitivity.ts` 思路）以及两两共现提升（`Co-occurrence Lift = P(win | A, B) - max(P(win | A), P(win | B))`），直接定位无感垃圾词条与真实质变组合。
   - **分层流派胜率包络（`analyzeArchetypeEnvelopes`）**：在 `packages/sim-tools/src/balance/plan.ts` 扩展可选 `archetypeEnvelopes`，区分 `baseline`（稳健流）与 `highroll`（高门槛成型流）。报告每类流派的**成型率、成型后胜率、全局期望胜率（成型率 × 成型后胜率）**，允许高门槛爽局冲高胜率而不被传统均值平衡误杀。

```ts
// packages/sim-tools/src/balance/pacingDiagnostics.ts（核心契约示意）
export interface PacingBucketSummary {
  readonly bucketIndex: 0 | 1 | 2 | 3 | 4;
  readonly sampleCount: number;
  readonly pressureMean: number;
  readonly outputMean: number;
  readonly pressureDeltaFromPrev: number | null;
}

export interface ArchetypeEnvelopeSpec {
  readonly tier: 'baseline' | 'highroll';
  readonly targetFormedWinRate: readonly [number, number];
  readonly maxGlobalExpectedWinRate: number;
}

export interface SynergyLiftEntry {
  readonly pair: readonly [string, string];
  readonly coOccurrenceRuns: number;
  readonly liftWinRate: number;
  readonly liftScoreMean: number;
}
```

---

### 模块 C：渲染器无关的薄反馈插件 `@game-kit/plugin-feel`

**落点**：`packages/plugin-feel/`（通过 `npm run new:plugin -- feel` 脚手架生成，严格分离 `./pure` 与渲染适配层）。

- **为什么必须与 `pixi.js` 解耦**：策略、卡牌、经营类游戏大量交互发生在 DOM UI 层，不能把反馈总线锁死在 `plugin-pixel-stage` 上。`@game-kit/plugin-feel` 只做**语义事件 → 节奏化反馈指令调度**，具体画面表现通过轻量 Port 注入（既可接 `plugin-pixel-stage`，也可接 DOM / CSS 动画）。
- **核心能力（优先服务策略/经营，同时兼容实时动作）**：
  1. **语义事件与可热更配方（`FeedbackRecipe`）**：`src/core/` 仅发出语义事件（如 `chain_step`、`economy_payout`、`threshold_break`、`hit_heavy`、`danger_warning`），总线按配方映射视觉/听觉指令。
  2. **阶梯连锁调度器（`cascadeStaggerMs`）**：同一次行动触发多个建筑/卡牌/词条结算时，纯逻辑层瞬间算完状态，表现层按 `60–120ms` 阶梯依次派发播放回调并递增 `stepIndex`，把“一帧糊掉的结算”变成层层递进的爽感连锁（同时支持玩家快进/跳过，且不影响确定性状态）。
  3. **资源滚动插值器（`countUpDurationMs`）**：纯数学插值器，驱动金币、护盾、得分平滑跳字，超过阈值触发一次脉冲标记。
  4. **通用顿帧与脉冲调度**：通过 Port 桥接 `plugin-runtime` 的 `clockPlayback`（短时 `timeScale` 顿帧/微慢放）、`plugin-pixel-stage` 的 `setCameraOffset` / `createLightPass`（克制的镜头微震与辉光脉冲），以及 `plugin-audio`（联动音效与连击升调）。
  5. **无障碍支持**：统一透传 `reducedMotion` 开关，开启时自动关闭震屏、闪白与剧烈缩放，保留数值滚表与音频提示。

```ts
// packages/plugin-feel/src/pure.ts（核心契约示意）
export interface FeedbackEvent {
  readonly kind: string;
  readonly intensity?: number; // 0..1
  readonly stepIndex?: number; // 连锁序号，用于阶梯错峰与音阶递增
  readonly sourceId?: string;
  readonly paletteToken?: string; // 绑定 visual-bible.json 色板 Token
}

export interface FeedbackRecipe {
  readonly kind: string;
  readonly cascadeStaggerMs?: number;
  readonly hitstopMs?: number;
  readonly cameraPulsePx?: number;
  readonly lightPulseIntensity?: number;
  readonly audio?: {
    readonly sfxKey: string;
    readonly pitchJitter?: number;
    readonly comboScale?: 'pentatonic' | 'major' | 'chromatic';
  };
}
```

---

### 模块 D：轻量视觉容器与跨端音频质感升级

不新建重型包，直接增强现有插件：

1. **`packages/plugin-pixel-stage/`（轻量减法视觉容器）**
   - 复用现有 `createLightPass`（`multiply` 阴影 + `add` 辉光）与 `createEmissiveOverlay`，配合 `tools/asset-pipelines/build_indexed_atlas.py` 的色板吸附。
   - 新增可选 `createAtmospherePass`（轻量全局色偏叠层 + 边缘暗角，纯 Canvas/Pixi 基础混合，不依赖高阶 WebGL Shader，**彻底不引入 2D 法线贴图**），保证抖音小游戏与 `isSoftwareRenderer` 下满帧且画风高度统一。
2. **`packages/plugin-audio/`（听觉质感增强）**
   - 现有 `engine.ts` 已具备 `createSoundBurstLimiter`（滑窗并发合并）与 `pitchJitter`。在此基础上增量补齐 3 项：
     - **连击音阶递增（`comboScaleStep`）**：`PlaySfxOptions` 支持 `comboStep` + `scale`（如五声音阶半音偏移表），纯 `playbackRate` 计算，Web 与抖音小游戏双端通用。
     - **BGM 自动避让（`duckMusic`）**：高重要性事件触发时短时平滑压低音乐总线增益并自动恢复，复用现有增益包络，双端通用。
     - **危机/顿帧低通滤波（`setLowpassDip`）**：严格做 Web Audio `BiquadFilterNode` 能力探测；在抖音小游戏降级环境下自动回退为 BGM 音量微降，保证零报错。

---

### 模块 E：极简盲测漏斗插件 `@game-kit/plugin-telemetry`

**落点**：`packages/plugin-telemetry/`（≤150 行纯逻辑 + 导出器，仅在盲测试玩构建通过开关启用，生产包零体积）。

- **修正点**：5–10 名陌生玩家盲测时，聚合百分比噪声过大。插件直接记录**精简行为时间线**而非盲猜漏斗结论：
  1. 带相对毫秒时间戳的轻量语义动作流（`tMs`, `scene`, `action`, `tag?`）；
  2. 自动标注所有超过 `10_000ms` 的**有效交互停滞区间**（`idleGaps`: 起始时间、时长、当前场景）；
  3. 关键里程碑时间戳（`firstCoreActionMs`、`firstFailureMs`、`exitMs`）与退出时精简状态摘要。
- **闭环用法**：提供一键复制/下载 JSON 按钮（复用 `plugin-dev-workbench` 或独立浮钮），回收 5–10 份 JSON 直接喂给 AI，精准定位前 60 秒卡点、文案歧义与早期难度断崖。

---

## 四、冲 80 分标准生产流水线（3 次品味闸门 + 1 次盲测）

修正“机制白盒与视觉样张绑定评审”的浪费问题，将人类决策严格拆分为 4 个低耗时、高杠杆节点：

| 阶段 | AI 自主执行 | 自动化门禁 / 产物 | 人类决策（不可外包） |
|---|---|---|---|
| **Phase 1：最小单循环白盒孵化** | 在 `experiments/<id>-v1..v3` 构建 2–3 个不同规则摩擦的零美术白盒 | 跑通 P0-1 下限门禁（无崩坏、有策略区分度、人类代理可玩） | **闸门 1（3 分钟）**：试玩过检白盒，挑出最让人上头的 **1 个机制**迁入 `games/<id>`，物理删除其余原型 |
| **Phase 2：减法视觉容器定调** | 基于锁定机制产出 2 套 `visual-bible.json`（6–8 主色 Token）+ 实机静态容器样张 | 过 `audit_visual_readability.py`（像素硬检 + Local Halo Contrast） | **闸门 2（2 分钟）**：2 选 1 锁定全局色板、光影与视觉基调，后续严禁漂移 |
| **Phase 3：完整系统与表现装配** | 补全反平行协同内容与职责波次；跑 `adaptiveSearch` + `infeasibilityDiagnosis`；色板吸附资产 + 装配 `plugin-feel` / `plugin-audio` 反馈 | 运行 `game-kit audit`：下限门禁全 Pass + 5 帧事件 Contact Sheet + 上限节奏/协同诊断报告 | **闸门 3（10 分钟）**：实机试玩完整局，只下达导演级指令（调整连锁节拍、音效张力、关键拐点数值与构筑质变） |
| **Phase 4：盲测打磨交付** | 打出开启 `plugin-telemetry` 的试玩包；回收 5–10 份盲测时间线 JSON 定向修前 60 秒引导与卡点 | 复跑 `game-kit audit` + 渠道验证（`verify:p3`）确保无回归 | **终局验收**：5–10 名陌生玩家盲测验证前 60 秒顺畅上手与中段留存后正式发布 |

---

## 五、分阶段落地路线图（衔接当前在途 P0/P1）

严格遵循短会话交付原则，每个阶段有明确靶场与验证命令，不写悬空代码：

| 阶段 | 前置依赖 | 交付内容 | 靶场与验收标准 |
|---|---|---|---|
| **Stage 0（在途）** | — | `docs/AI_QUALITY_GATES_PLAN.md` 的 P0-1 / P0-2 / P1（由当前 ARCH 会话收尾） | `npm run check`、`npm test`、Python 审校脚本单测全绿 |
| **Stage 1：协议与工作流升级（零代码）** | 无，可立即并行 | 更新 `AGENTS.md`、`docs/FEATURE_BRIEF_TEMPLATE.md`、`.agents/skills/game-design/`，固化 `experiments/<id>-v1..v3`、反平行协同清单与 3+1 闸门流程 | 文档自洽，无与现有脚本冲突的目录约定 |
| **Stage 2：上限诊断层（纯 TS）** | Stage 0 完成 | 1. `humanizedPolicy.ts` 补齐策略/回合 Softmax 噪声模式<br>2. 新增 `pacingDiagnostics.ts`（`progressBucket` 节奏曲线、共现协同提升、分层流派包络）并接入 `game-cli analyze` / `audit` 报告摘要 | `packages/sim-tools` 保持零 DOM/Node I/O；在 `games/p1-2d-outpost` 跑出完整诊断报告；新增单测覆盖 |
| **Stage 3：跨品类表现力放大器** | Stage 0 完成 | 1. `npm run new:plugin -- feel` 落地渲染器无关 `@game-kit/plugin-feel`<br>2. `plugin-audio` 补齐 `comboScaleStep`、BGM Ducking、能力探测低通滤波<br>3. `plugin-pixel-stage` 补齐轻量色偏/暗角 `createAtmospherePass` | 接入 `games/p1-2d-outpost` 验证回合连锁结算、资源滚表与连击升调；`npm run check`、`npm test`、E2E 截图与小游戏降级单测全绿 |
| **Stage 4：盲测闭环与按需沉淀** | Stage 1–3 完成 | 1. 落地 ≤150 行 `@game-kit/plugin-telemetry` 时间线/卡点导出插件<br>2. 用新流程从 `experiments/` 孵化下一款完整 2D 切片并完成 5 人盲测<br>3. 动作手感原语（`InputBuffer`/`CoyoteTime`）与感知数学原语（`PRD`/`PityTimer`）仅在对应项目需要时按需抽成 opt-in 子模块 | 完整走通 Phase 1–4 并回收真实盲测 JSON 完成一轮定向修复 |
