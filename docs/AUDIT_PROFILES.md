# 按体验选择 audit 诊断

### 七项体验检查的适用范围

`runExperienceProbe` 只交适用的观测。规则绕过、招牌效果和输入反馈仍按原约束检查。成长、构筑分化、经济压力沿用原判据，若仅作探索，在同一返回对象的 `diagnosticOnly` 中列出对应的 `progressionCurve`、`buildDivergence` 或 `economyTension`。`experienceDiagnostics.coverage.advisory` 保留这些读数，严格模式也只汇总承诺的目标。只有诊断时不生成体验门禁通过结论。

`climaxBurst` 默认报告爆发比、连锁深度和准备次数。仅要求多段连锁时设 `required:['cascade']`，也可选 `burst`、`setup`。`required:true` 要求爆发和连锁，并检查提供的准备次数。默认参考值依次为 2.5、2、1。`status` 保留诊断警告，`gateStatus` 只计明确要求，缺测报告 `uncovered`。其他硬约束独立判定。

独立的 `analyzeLazyWinProbe` 默认按开局判断。给已投入或直接预装的记录标 `start:'after_investment'` 或 `'prebuilt'`，见 `laterRuns`。`decidePivotOrPolish` 的 `reportedFun`、`continuation` 和障碍分开看。旧的否定回答保留原因未知。明确想探索、享用成果、满意收尾、失去兴趣可填 `continuationState`。只有作品要求继续探索才设 `requireExploration:true`。整作感受用 `feedbackScope:'whole_game'`，不能用它替单段判转型。

先写下本次想验证的体验，再用 `--profiles` 选品类、用 `--goals` 选具体目标。两者可以单用，也可以合用。多个值用英文逗号分隔，每个参数只写一次。名称区分大小写，空项、重复项和未知名称会被拒绝。

```bash
node scripts/game-kit.mjs inspect --game p1-2d-outpost
node scripts/game-kit.mjs audit --game p1-2d-outpost --profiles management
node scripts/game-kit.mjs audit --game p1-2d-outpost --profiles single-button,physics --goals beatSync
node scripts/game-kit.mjs audit --game p1-2d-outpost --goals dominantOption,skillGap --baseline-policy naive-bot --target-policy merchant-first --metric finalScore
node scripts/game-kit.mjs audit --game p1-2d-outpost --profiles narrative,sandbox --strict
```

这些例子用同一示例游戏展示不同提问方式。品类由调用者声明。工具不会根据游戏名、按钮数或运行结果替你选题。对照时固定版本、场景、种子、策略和参数，保留每次的范围与结果。实验文件沿用 [AI 游戏控制台与数值实验](AI_GAME_TOOLS.md) 的 `--experiment` 和 `--split` 用法。

本地调度器、守护进程与 MCP 使用字符串数组。下面是 MCP 工具 `game_validate` 的参数。调度器和守护进程把 `kind` 换成 `command`，值仍为 `audit`。

```json
{
  "kind": "audit",
  "experiment": {
    "game": "p1-2d-outpost",
    "policies": ["naive-bot", "merchant-first"],
    "seeds": [101, 202, 303],
    "metrics": ["finalScore"],
    "constraints": [{ "metric": "invalidStateCount", "op": "equals", "value": 0 }]
  },
  "profiles": ["management", "deckbuilding"],
  "goals": ["battleReadability"]
}
```

## 如何读结果

先看 `ok`、`error`、`data.gateStatuses` 和 `data.strict`。校验失败、非法状态、实验硬约束失败、搜索中的非法状态和视觉检查失败照常影响结果。输入错误和运行异常仍会中止命令。未得到报告时查错误信息。`--strict` 仍按全部原始门槛判断，包括本次体验不关注的项。两种选择参数都省略时，沿用原有 `audit` 输出和判定。

选定范围后，多看 `data.diagnosis`。CLI 保存的 `artifacts.auditReport` 文件中，`diagnosis` 位于顶层。

| 字段 | 含义 |
| --- | --- |
| `profiles`、`goals` | 声明的品类和展开后的目标并集。指定资源字段或低值阈值会加入 `tension`，指定对照策略会加入 `skillGap`，实验声明流派区间会加入 `archetypeEnvelopes`。 |
| `risks` | `fail` 为硬失败，`warn` 为范围内的风险线索。按 `id` 回查原报告。 |
| `uncovered` | 证据不足。按 `next` 取证。某项可能已有风险，同时还缺部分样本。 |
| `notApplicable` | 本次未选用的仿真门槛和参考报告。原始结果保留。 |
| `measured` | 选定目标中已有测量且未标出风险的项目。只能据此描述实际样本。 |

例如单键游戏可能在 `gateStatuses.actionEntropy` 得到 `warn`。选择 `single-button` 时，`actionEntropy` 列入 `notApplicable`，`inputTiming` 列入 `uncovered`。加 `--strict` 后，低动作熵仍会导致严格审计失败。即使 `ok` 为真，也要单独处理 `uncovered`。不要把退出码当成体验评分。

原始证据仍在 `validation`、`gates`、`advisoryDiagnostics`、`visual` 和 `variants` 中。候选方案保留原筛选理由，品类不改变候选去留。样本、搜索设置和校准阈值不随品类调整。显式请求视觉检查时，无论是否选择范围、能否仿真都会执行；单帧可读性需同时给 `--frame`、`--frame-meta`。

## 品类与目标

表中每个目标都可单独传给 `--goals`。想跳过某个预设中的假设时，直接列出适用目标。比如无胜负的拼图创作可用 `--goals solvability,expression,closure`。

| `--profiles` | 目标 | 取证重点 |
| --- | --- | --- |
| `single-button` 单键 | `inputTiming` | 同起点早按、晚按、松开，逐帧比对响应。 |
| `action` 动作 | `inputTiming`, `collisionControl`, `tension`, `pacingCurve` | 记录操作窗口、碰撞、受击与压力变化。 |
| `physics` 物理 | `inputTiming`, `collisionControl` | 固定初速度，比较轨迹、落点、可修正范围。 |
| `rhythm` 音游 | `inputTiming`, `beatSync` | 对齐输入、谱面、判定和真实声轨。只有规则事件时仍缺听觉证据。 |
| `management` 经营 | `cashFlow`, `dominantOption`, `skillGap`, `agency`, `tension`, `pacingCurve` | 同资源比较消费、囤积与空等的逐步收支和等待代价。 |
| `puzzle` 解谜 | `solvability`, `expertPlay` | 留下可解操作序列，从疑似死局分叉，换题观察迁移。 |
| `deckbuilding` 构筑 | `buildImpact`, `actionEntropy`, `dominantOption`, `skillGap`, `agency`, `challenge`, `expertPlay`, `synergy`, `synergyLift`, `firstSynergyTiming`, `burstConcentration`, `droughtTail` | 同起点只替换或移除一个组件，比较战局与代价。 |
| `auto-battler` 自动战斗 | `buildImpact`, `battleReadability`, `dominantOption`, `agency`, `challenge`, `expertPlay`, `synergy`, `synergyLift`, `burstConcentration` | 同阵容换站位，让玩家指出关键触发及受影响单位。 |
| `narrative` 叙事 | `choiceConsequences`, `closure` | 从选择前分叉，核对即时与延迟后果，询问收尾感受。 |
| `sandbox` 自由创造 | `expression`, `closure` | 保存不同作品与操作过程，请创作者描述意图和停止原因。 |

另可选 `archetypeEnvelopes`，配合实验中的同名字段核对每个流派的成型胜率区间和全局上限。未成型的流派单列为缺口。这项沿用参考报告的性质，硬性数值要求写入实验的 `constraints`。

## 关联交接与证据

先用 `audit` 选定目标，保留 `artifacts.auditReport`。在 [PowerShell 录制示例](PLAY_EVIDENCE.md#用同一开局比较两种打法)得到 `$a`、`$b` 后，可把交接稿中的一句意图、操作、预期和反例附在同一份报告里。

```powershell
$r = node scripts/game-kit.mjs audit --game p1-2d-outpost --goals cashFlow,choiceConsequences | ConvertFrom-Json
node scripts/play-evidence/acceptance.mjs --audit $r.artifacts.auditReport --seed 101 --intent '开局选择改变资源' --action '商人买罗盘，对照工程师加固' --expect '余额和道具分化' --counterexample '选择后结算完全相同' $a.dir $b.dir --out acceptance.json
```

- 仓外项目在 `audit`、两次录制及 `acceptance.mjs` 都传 `--project DIR`。`--scenario` 指规则场景而非试玩页名。`--decision` 从该项目的 `docs/design-memory` 与 `.local/design-memory` 读取。`evidence.pair.diagnostics` 列出两侧实收事件、动作和检查点的首差。设备或呈现条件不符、只供观察的无桥材料和改版复查报告不能代替同版关联。
- 已有[设计记忆](DESIGN_WORKFLOW.md#设计记忆的读写)时可用 `--decision ID` 代替 `--intent`，读取当前游戏未被替代的决定或开放问题，保留原来源与版本。这些交接参数都可省略。
- 关联 `solvability` 时，传 `--playable` 和[逐关回放](AI_GAME_TOOLS.md#逐关回放)产出的 `artifacts.playableReport`。工具用当前适配器重新验证内含路线。每次关联一个种子，场景默认取审计记录。仅静态审计时需另给 `--scenario`。
- `audit` 保存原报告及严格判定。`evidence.playable` 和 `evidence.pair` 分别列出重验结果和录制位置、设备、校验值、输入与终态是否相同。普通开局、参数、历史、版本、检查点或文件校验不匹配时，原因写入 `uncovered`。录制需保留从开局开始的历史。只截取分叉之后的状态不足以还原起点。
- `auto`、`manual` 分列。默认不读玩家自述。确认已获本次用途的同意后才可加 `--feedback-consented`，只关联有效手动录制旁的 `feedback.json` 位置与来源，正文留在本机。该开关是操作者声明。
- `evidence.pair.delivery` 同时核对[两段录制与当前资源](PLAY_EVIDENCE.md#核对录制版本与当前资源)。资源不同、缺失或旧版未留摘要时可保留历史观察，`pair.delivery` 缺口阻止用它证明当前版本。重复录制、自动操作不完整或页面异常会拒绝关联该对。开发实机不能替正式交付背书。
- `handoff.coverage` 将本次决定或意图涉及的逐关及实机目标指向 `evidence` 中的 `playable` 或 `pair`。`verified` 仅指重验成功的完整合法路线。`mismatch` 表示取证条件不符或运行失败，`uncovered` 表示仍缺材料，`needs-human` 表示要按 `limit` 提示复看。文字预期和反例始终保留原意，不自动推断玩家偏好。单段录制可供多个目标复看，只算一次运行。
- `uncovered` 保留原诊断及分项缺口，包括其余种子和待评阅的体验。规则终态相同仍可能有视听差异。`linked` 只说明所需路线及同版实机材料能否关联。审计失败或 `linked` 为假时返回 1，输入错误返回 2。即便为 0，仍要核对设备、声音和待评阅项。`--out` 只写新文件，省略时只输出 JSON。

`acceptance.mjs` 可重复传 [`--require speed` 等呈现条件](PLAY_EVIDENCE.md#只要求这次要控制的呈现条件)。必查项没有同名中间节点实值或两侧不同，就不能关联为条件一致。另可重复传 `--readability 原轨迹.json`、`--decision-samples 原样本.json`、[`--fun-lab 原试验.json`](PLAY_EVIDENCE.md#fun-lab六项玩法体验实验)；`handoff.diagnostics` 重新计算[诊断摘要](PLAY_EVIDENCE.md#给下一位制作者的诊断交接)。只有与已验录制侧的测量回执匹配才标 `recorded-input`，其他情况见 `association.reason` 和 `uncovered`。它是可选附件：不能把 `linked` 从否改成是，亦不替代 `needs-human`；判断附件能否用作同次资料，须另看本项的 `association`，不要只读退出码。

## 证据边界

- `inputTiming`、`collisionControl`、`beatSync`、`cashFlow`、`solvability`、`buildImpact`、`battleReadability`、`choiceConsequences`、`expression` 和 `closure` 需要独立取证。当前 `audit` 不读取真人评价、声轨或外部对照记录，这些项会保留在 `uncovered`。把补取的材料和报告一起交给评审。
- 未注册策略时，随机操作和搜索可能仍有原始读数。范围内的模拟目标保留为待取证。缺少指标或无法仿真时查看 `simulation` 缺口。未完成的策略对局也会单列。
- 无 `isWin` 时，`challenge`、`agency`、`expertPlay`、`synergyLift` 和 `archetypeEnvelopes` 选中后仍待取证。得分和自然收尾不能直接解释成获胜。无胜负作品可按表达、选择后果或满意收尾评审。
- 未采集联动或落空标记时，查看 `synergy` 和 `droughtTail` 的取证提示。联动次数和组件共现只能提出线索，实际收益要看同起点对照。未注册校验、未接入非法状态检测、约束读数缺失等情况也要核对缺口。

## 体验动力学硬检（`experienceDiagnostics` 与校准靶场）

适配器可实现 `runExperienceProbe()`。查看 `experienceDiagnostics.coverage` 中的已运行项 `executed`、运行但缺证的 `uncovered` 和未提供输入的 `disabled`。`requestedSeeds` 是传给适配器的种子，不保证它逐一使用。常规仿真的实际配置另见 `simulation`。任一硬失败仍阻断，汇总通过不等于每项都测过。设计记忆的 `ok` 只表示未发现违规；缺少对应检查时 `complete=false`，查看 `uncovered`。

1. **核心机制贡献度与绕过审计（`analyzeMechanicBypass`）**：同起点对照正常策略与忽略/近视/反向策略及规则删减反事实，捕获 `DECORATIVE_RULE`（删机制解法不变）、`INVERSE_INCENTIVE`（反向激励）、`LOW_MECHANIC_CONTRIBUTION`（机制贡献过低）、`UNPRESSURED_CAP_HOARDING`（满能无压迫且不触发）、`BYPASSABLE_CORE`（绕过核心仍轻松通关）。
2. **招牌时刻完整演出率（`analyzeSignatureMoments`）**：验证声明的 Boss/核心机制招牌演出是否真正发生并改写战局，捕获 `SIGNATURE_NEVER_REALIZED`、`SIGNATURE_NO_IMPACT`、`SIGNATURE_TOO_LATE`。
3. **五层反馈时间线、生理窗口与无胜算尾段（`analyzeFeedbackPacing`）**：按 `input_ack` / `micro_success` / `state_impact` / `power_shift` / `climax` 统计，捕获 `EMPTY_ACTION_LOOP`（高频操作但极低战局影响）、`FEEDBACK_DROUGHT`、`DOOMED_TAIL`（必败尾段占比过高）、`INSUFFICIENT_REACTION_WINDOW`（视觉预警切换窗口不足 350ms），并输出 `decidePivotOrPolish`（重构 vs 微调分流建议）。
4. **跨局成长曲线与经济压力（`analyzeProgressionCurve`）**：针对增量/肉鸽/跨局成长类检查多局推进，捕获 `TRIVIAL_RUN1_CLEAR`（首局零升级无压通关）、`SHOP_BUYOUT_COLLAPSE`（单局收益买爆商店破坏逐步解锁）、`DEAD_RUN_STALL`、`FLAT_PROGRESSION`。
5. **高潮峰值爆发与蓄势连锁（`analyzeClimaxBurst`）**：检查招牌爽点相对基线的爆发倍增比（默认 ≥2.5×）与多米诺连锁深度（默认 ≥2），捕获 `TIMID_CLIMAX_PAYOFF` 与 `NO_SETUP_PAYOFF_CASCADE`。
6. **流派分化与空间决策权重（`analyzeBuildDivergence`）**：反“空旷圆盘单循环”门禁，验证至少 2 套不同构筑/阵型流派可行且胡乱摆放对照显著落后，捕获 `SINGLE_DOMINANT_BUILD` 与 `LAYOUT_INDIFFERENCE`。

7. **经济压力（`analyzeEconomyTension`）**：检查剩余资源、低投入打法与生命压力。

低投入通关策略由独立测试和 `npm run calibrate:experience` 验证，不包含在常规体验汇总中。校准记录标明样本来源：塔防固定历史结果用于检验分析器，动作游戏实时对照调用当前规则。数量与预期见[校准测试](../tests/experienceCalibration.test.ts)。
