# AI 质量门禁与自动化验证落地计划（P0 / P1）

本文档将“确定性护栏 + 人类终选”架构评估结论落盘为 `game-kit` 的可执行工程计划，按 **P0-1 → P0-2 → P1** 顺序推进。

## 架构铁律（不可突破）

1. **下限门禁（Negative Filter）而非上限裁判**：自动化指标用于快速淘汰退化、失衡、不可读的设计，不合成单一总分替代真人判断“好玩”。
2. **坚持纯 TS 规则层**：规则与机制继续留在各游戏 `src/core/`（受 `tsconfig.core.json` 与 `check:boundaries` 约束），不引入无类型 ECA YAML 替代核心代码。
3. **按语义角色区分碰撞比例**：`visual-bible.json` 中 `player_hurtbox`（0.40–0.65）、`player_attack_hitbox`（1.00–1.25）、`enemy_hurtbox`（0.90–1.15）、`solid_collider`（0.80–1.00）各自独立约束，不强锁统一比例。
4. **低成本白盒探索 + 人类终选**：支持纯无头白盒阶段低成本对比多个机制/参数变体，通过门禁过滤后把对比遥测与可玩入口交给人拍板。

---

## P0-1：玩法退化、人类公平性与数值无解归因（纯 TS）

### 改动落点

| 模块 | 新增 / 扩展内容 |
|---|---|
| `packages/sim-tools/src/balance/humanizedPolicy.ts` | `createHumanizedPolicy(basePolicy, options)`：为任意 `BalancePolicy` 包装可控输入延迟（`delaySteps`）、决策噪声（`mistakeRate` + 合法备选采样）与操作节流（`minActionIntervalSteps`），零额外引擎依赖。 |
| `packages/sim-tools/src/balance/telemetryAnalyzers.ts` | 新增 3 个纯函数分析器，均输出 `pass / warn / uncovered`：<br>1. `analyzeActionEntropy`：统计完成局（及可选高胜率/高分顶层局）中动作/选择键的香农熵与归一化熵，定位凑数废牌与单调复读。<br>2. `analyzeSkillGap`：在配对种子上对比基准策略（如 `naive` / `random` / `humanized`）与目标策略（如 `heuristic` / `specialist`），量化策略深度与操作宽容度（0ms vs 延迟+噪声落差）。<br>3. `analyzeTension`：统计完成局/胜利局中关键资源（如 `hull` / `hp`）跌破阈值的占比与局势逆转次数。 |
| `packages/sim-tools/src/balance/diagnosis.ts` + `search.ts` | 在 `ConstrainedSearchReport` 新增 `infeasibilityDiagnosis`（当 `feasibleCount === 0` 或存在约束违约时复用已采样的全量样本，零额外仿真）：<br>1. 各约束违约率排行；<br>2. 参数-违约 **Spearman 秩相关系数**；<br>3. **约束冲突对（Constraint Conflict Pairs）**（改善 A 必然恶化 B 的强负相关对）；<br>4. 触碰搜索域 `min`/`max` 边界的候选占比。 |
| `packages/plugin-dev-console` + `packages/game-cli` + `packages/game-mcp` | 将 `action-entropy`、`skill-gap`、`tension` 接入 `analyze` 命令与 MCP `game_validate` 工具；支持 `baselinePolicy`、`targetPolicy`、`lowThreshold`、`resourceField` 等参数。 |
| `games/p1-2d-outpost/src/dev/adapter.ts` | 补充 `random-bot`、`naive-bot` 与 `humanized-merchant` 策略，并跑通全部新分析器与无解归因实测。 |

### 验收标准
- `packages/sim-tools` 保持 100% 零 DOM / 零 Node I/O（通过 `npm run check:boundaries`）。
- 覆盖单测：香农熵边界、Humanized 延迟/噪声确定性、SkillGap 配对对比、Tension 阈值统计、Spearman 与约束冲突对识别。

---

## P0-2：引擎联动 ROI 截屏 + 像素级 CV 硬检 + 5 帧事件拼图

### 改动落点

| 模块 | 新增 / 扩展内容 |
|---|---|
| `packages/plugin-dev-workbench/src/liveBridge.ts` + `packages/game-cli/src/visual.ts` | 升级 `capture`：在抓拍 `frame.png` 同一帧从页面/适配器导出 `frame-meta.json`（视口尺寸、活跃实体 `id / role / bbox` 与 `hud` 区域框）。在 `artifacts` 中同时返回 `screenshot` 与 `frameMeta`。 |
| `games/p1-2d-outpost/src/main.ts` | 为 `createLiveBridge` 提供可选 `collectFrameMeta()`，导出策略视图与实时压力舞台的实体/HUD 屏幕坐标框。 |
| `tools/asset-pipelines/visual_bible_schema.json` | 轻量化 Visual Bible 规范：冻结 `palette_tokens`（明度/饱和度上下限）、`ppu` 与按语义角色拆分的 `hitbox_ratios`。 |
| `tools/asset-pipelines/audit_visual_readability.py` | 纯 Python（Pillow + NumPy）CV 硬检工具，支持 3 种模式：<br>1. `--mode sprite`：真实像素扫描精灵 PNG（半透明毛边噪点、色板偏移率、非透明包围盒与锚点一致性、可选语义碰撞比例）。<br>2. `--mode frame`：消费 `frame.png + frame-meta.json`，计算每个前景实体相对外扩 8–16px 环形邻域的局部明度对比度（Local Halo Contrast）、背景饱和度上限、黑屏/纯色检测与 HUD 几何遮挡零误判检测。<br>3. `--mode contact-sheet`：将 5 帧关键事件截图拼成带时间戳标注的横排 Contact Sheet，并计算相邻帧 ROI 像素变化率（捕获无起手变化或全屏刺眼白闪）。 |
| `tools/asset-pipelines/validate_asset_manifest.py` | 支持 `--check-pixels` 选项，对清单中存在的 2D PNG 调用真实像素检查，不再仅信任手填布尔值。 |

### 验收标准
- Python 脚本均可在无 ComfyUI/GPU 环境下独立运行，输出结构化 JSON 与标准退出码（0 通过 / 1 检出缺陷）。
- Vitest + Python 自动化测试覆盖：毛边噪点检出、低对比度前景检出、HUD 遮挡检出、5 帧拼图生成与相邻帧变化率检测。

---

## P1：连续空间求解器、结构化 VLM 质检包与统一 `audit` 门禁

### 改动落点

| 模块 | 新增 / 扩展内容 |
|---|---|
| `packages/sim-tools/src/balance/adaptiveSearch.ts` | 纯 TS 零依赖连续/混合参数空间自适应优化器（拉丁超立方初始探索 + 坐标/演化局部细化 + 约束惩罚 + 复用 `infeasibilityDiagnosis`），并在 `sim.search` 支持 `strategy: 'grid' | 'adaptive'`。 |
| `tools/asset-pipelines/build_vlm_rubric_pack.py` | 结构化 VLM 视觉巡检打包器：将多场景实机截图、5 帧事件 Contact Sheet 与唯一有效 art spec 锚点图汇总为固定 Rubric（风格一致性、0.5s 辨识度、透视比例、UI 遮挡）的 JSON 提示包与响应校验器（只输出缺陷清单供人工/开发修复，不做自动重绘闭环）。 |
| `packages/game-cli/src/auditCommand.ts` + `commandDefinitions.ts` + `game-mcp` | 新增 `audit` 命令（单命令质量门禁）：聚合内容/资产校验、规则诊断、退化/平衡门禁（`action-entropy` / `skill-gap` / `tension` / `dominant-strategy`）以及可选的多变体白盒对比（`variants` 过滤，筛除坏变体后输出存活对比单供人类终选）。 |

### 最终验收
- `npm run typecheck`
- `npm run check:boundaries`
- `npm test`
- Python 工具脚本实测验证（`audit_visual_readability.py`、`build_vlm_rubric_pack.py`、`validate_asset_manifest.py`）
