# AI 优先的游戏控制台与数值实验

AI 用同一套命令发现游戏、运行正式规则、保存失败证据、做配对实验。人可以从同一条记录进入开发客户端，接手操作，再把后续动作交回 AI 验证。游戏规则始终留在 `src/core/`，工作台、CLI 和 MCP 都使用游戏适配器。

| 想回答的问题 | 操作与证据 |
| --- | --- |
| 同一局面换操作会怎样？ | 下文第 2 节 `snapshot fork` 后分别 `execute`，保留两份 `replay record` |
| 关卡能从正式入口打通吗？ | [逐关回放](#逐关回放)，核对起点、动作、检查点与结算 |
| 加上输入限制还能赶到吗？ | [操作余量](#操作余量)，用同种子对照四条轨迹 |
| 动作、声音和画面在同一时刻发生了吗？ | [录制与对照](PLAY_EVIDENCE.md)，保留原始输入与视听证据 |
| 当前玩法适合哪些检查？ | [品类诊断](AUDIT_PROFILES.md)，运行前定范围，分开看硬错误、警告和未覆盖项 |
| 哪些结论已确认，怎样查上次的依据？ | [设计记忆与对照实验](DESIGN_WORKFLOW.md#设计记忆的读写) |

## 1. 从购买异常到可重放记录

从仓库根目录运行 `node scripts/game-kit.mjs inspect` 获取游戏列表。加 `--game p1-2d-outpost` 可查看场景、动作、参数及其生效边界、策略、指标方向、命令输入结构和样例。下文用 `node scripts/game-kit.mjs` 保证标准输出只有 JSON，也可用 `npm run --silent game-kit --`。

把以下内容保存为 `purchase.json`。

```json
{
  "protocolVersion": 1,
  "scenario": "outpost-opening",
  "seed": 101,
  "maxSteps": 8,
  "steps": [
    { "action": { "kind": "choose_opening", "doctrine": "merchant" } },
    { "snapshot": "before-buy" },
    { "action": { "kind": "buy_item", "itemId": "relic-compass" } },
    { "assert": { "path": "gold", "op": "equals", "value": 25 } },
    { "assert": { "path": "bag", "op": "equals", "value": ["relic-compass"] } }
  ]
}
```

```bash
node scripts/game-kit.mjs execute --game p1-2d-outpost --plan purchase.json --include-repro
```

`--plan -` 从标准输入读 JSON。普通成功响应只给摘要与差异。`--include-repro` 或运行时断言失败会附带复现记录。把 `artifacts.repro` 对应的实际路径传给 `replay run --game p1-2d-outpost --record <路径>`。每次写文件都分配独立目录，重复使用相同请求 ID 也不会覆盖已有证据。

把最后一步期望改为两个罗盘，失败会定位到 `planStep=5`、`actionIndex=2`。步骤和动作分别计数。断言、快照、调参不消耗动作步数。计划先完整校验，运行期失败会保留已执行前缀。复现记录验证的是动作和检查点，原计划的错误断言仍需用原计划重测。

| 退出码 | 含义 |
| --- | --- |
| 0 | 调用成功。实验结论另看 `status`、`constraintsPassed` 和覆盖率 |
| 1 | 断言或游戏验收失败 |
| 2 | 输入、能力、版本、参数、会话或修订号不匹配 |
| 3 | 步数或时间超限、取消、运行时异常 |

## 2. 跨调用操作与数值生效

一次性 CLI 进程退出即释放会话。连续调试可以使用 MCP 常驻进程，或启动 `node scripts/game-kit.mjs daemon --port 9123` 并在另一终端复用同一个端口。daemon 只监听本机回环地址，适合可信的本地开发环境。单行请求最多 1 MiB，响应最多 16 MiB，产物目录由服务端控制。

```bash
node scripts/game-kit.mjs session start --port 9123 --game p1-2d-outpost --session shop
node scripts/game-kit.mjs tune set --port 9123 --session shop --param opening.merchant.bonusGold --value 30 --expected-revision 0 --request-id bonus-1
node scripts/game-kit.mjs tune diff --port 9123 --session shop
node scripts/game-kit.mjs actions --port 9123 --session shop
node scripts/game-kit.mjs snapshot save before --port 9123 --session shop
node scripts/game-kit.mjs snapshot fork before --port 9123 --session shop --new-session alternate
node scripts/game-kit.mjs state --port 9123 --session alternate --fields gold,bag
```

向 `execute --session shop --port 9123 --plan -` 输入 `{"steps":[{"action":{"kind":"choose_opening","doctrine":"merchant"}}]}`，商人开局得到 50 金币。用 `replay record --port 9123 --session shop` 导出，回放无需再次传参数。**计划指定 `seed` 或 `scenario` 会重新开局**，在已有会话继续操作时省略这两项。

- 多客户端写入使用上次响应的 `revision`。过期写入返回 `STALE_REVISION`，重名或同 ID 不同内容返回 `REQUEST_CONFLICT`。每个活动会话只缓存最近 128 个写入请求，按插入顺序淘汰。会话停止后缓存失效。需要可靠重试的创建和分叉请提供明确的会话名。
- `actionIndex` 只计算游戏动作。单独调参、保存快照、重置和暂停状态变化也可推进 `revision`。`snapshot load` 恢复历史、事件与参数，分叉从所选状态和动作编号 0 开始。
- 当前参数和待生效项共同参与约束校验。`nextAction` 等到下个动作，`nextRun` 等到 `session reset`、重新开局或远征 `restart`。`--boundary` 只能核对声明，无法提前触发生命周期。`tune reset` 按同样的边界恢复默认值。开发工作台 `?console=outpost` 显示参数差异。
- 回放检查游戏版本、内容版本、动作、检查点索引与最终生效参数哈希，保留动作之间的配置变化和末尾待生效项。老记录缺少哈希时无法校验该项。没有检查点时 `verifiedCheckpoints=false`。仅无界面对照可显式指定 `--allow-version-mismatch` 放宽版本和哈希校验。合成传送保留 `synthetic` 来源，不能用来证明玩家可达性。

### 逐关回放

```bash
node scripts/game-kit.mjs verify playable --game rail-breach
node scripts/game-kit.mjs verify playable --game rail-breach --record repro.json
node scripts/game-kit.mjs verify playable --game rail-breach --level standard --seed 101 --search-timeout-ms 500
```

第一条列出所有声明和缺项。第二条读 `execute --include-repro` 或 `replay record` 产出的原始文件。MCP 工具 `game_verify` 使用 `game`、可选的 `level` 与内联 `record`。调度命令是 `verify.playable`。第三条仅登记外部搜索在指定关卡和种子下用完的预算，不执行搜索，也不能据此证明无解。

先看 `data.applicability`。适配器不提供 `playableLevels` 时为 `undeclared`，明确声明空数组时为 `not-applicable`。每项指定场景与来源。连续关卡在 `isCleared` 里判定确切的过关动作。终局由 `isTerminal` 和 `isWin` 判定。合法性取 `isLegalAction` 或 `listAvailableActions`。同一场景只能有一个省略独立判定的终局目标。

`data.levels` 按关列出 `status`、`invalidReason`、`seed`、`goalStep`、`failedStep`、`firstDivergence` 和 `final`。只有 `verified-win` 证明该路线在所测版本、参数和种子下可通关。`demo-only` 单列构造入口、合成操作或改参胜利。`missing-route`、`unverified` 表示缺路线或依据，`version-mismatch`、`invalid-route` 需修正记录，`no-solution-found` 只描述已测范围。命令成功表示已给出报告。`verified` 要求覆盖并通过全部声明，包括未选的关卡。混有演示关时应逐项看正式关的结论。

保存 `artifacts.playableReport`，其中 `record` 保留输入、参数、前序动作和检查点。跨关要从正常开局连续录制，重试必须回到同种子初态。只拿中途存档无法独立证明可达。需有参数哈希、过关和末步检查点以及胜利终局。动作依赖时序时，游戏须把必要时长编码进规则输入。参见[折轨破阵路线与反例](../tests/playableVerification.test.ts)及[验收报告](AUDIT_PROFILES.md#关联交接与证据)。

## 3. 连接 2D 和 3D 开发客户端

`headless` 用于规则验证，`replay` 用于找首个差异。`visual` 需要带开发开关的真实浏览器标签页。正式构建不注册此接口。开发页使用内存存档，刷新后重置，首次连接时暂停。安装仓库依赖后，在两个终端分别运行开发服务与独立浏览器，3D 样例需先在其目录安装自身依赖。

```bash
npm --workspace @game-kit/p1-2d-outpost run dev -- --host 127.0.0.1 --port 5173 --strictPort
# 或运行 3D 开发服务
npm --prefix experiments/p1-3d-explorer run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

用单独的临时用户目录启动 Chromium 或 Edge，传入 `--remote-debugging-port=9222 --user-data-dir=<独立目录>`，打开 `http://127.0.0.1:5173/?gameKitDev=1`。调试端口能控制浏览器，请仅开放给本机并与日常浏览器分开。相同游戏必须恰有一个已就绪的开发页。CLI 和 MCP 连接现有页面，不会导航或启动个人配置。

```bash
node scripts/game-kit.mjs inspect --game p1-2d-outpost --mode visual --cdp http://127.0.0.1:9222
node scripts/game-kit.mjs replay run --game p1-2d-outpost --mode visual --cdp http://127.0.0.1:9222 --record <复现文件>
node scripts/game-kit.mjs capture --game p1-2d-outpost --mode visual --cdp http://127.0.0.1:9222
node scripts/game-kit.mjs resume --game p1-2d-outpost --mode visual --cdp http://127.0.0.1:9222
```

暂停时才能 `execute` 或 `replay run`。恢复会先在隔离状态验证记录，成功后重绘目标局面。`capture` 在 `artifacts.screenshot` 返回 PNG 路径。`resume` 后可以点击购买或用键盘探索。随后带同样的连接参数执行 `pause` 和 `replay record`，将人工操作连同原始历史导回无界面验证。3D 使用 `--game p1-3d-explorer`。诊断时区分规则记录与表现，回放到目标状态不会重演全部历史动画，真实输入、视觉与音频仍需单独检查。

2D 也支持只读查看 `?repro=outpost-buy&record=<URL 编码后的记录 JSON>`。它使用相同的适配器和检查点，非法记录显示错误。长记录优先用文件和实机连接。

## 4. 配对实验与诊断

把以下内容保存为 `compass.json`。目标是观察罗盘降价是否改变药瓶购买时间，并比较不同开局。小样本用于跑通流程，正式判断需扩大种子和策略覆盖。

```json
{
  "protocolVersion": 1,
  "game": "p1-2d-outpost",
  "scenario": "outpost-opening",
  "base": "default",
  "candidates": [{ "id": "lower-cost", "overrides": { "shop.relic-compass.cost": 12 } }],
  "policies": ["merchant-first", "engineer-first"],
  "seeds": { "tuning": [101, 202, 303], "holdout": [404, 505] },
  "metrics": ["flaskPurchaseByTurn2", "firstFlaskTurn", "finalScore"],
  "constraints": [{ "metric": "invalidStateCount", "op": "equals", "value": 0 }],
  "maxStepsPerRun": 32
}
```

```bash
node scripts/game-kit.mjs sim compare --experiment compass.json --split tuning
node scripts/game-kit.mjs sim sweep --experiment compass.json --param shop.relic-compass.cost --values 10,12,15 --split tuning
node scripts/game-kit.mjs analyze --experiment compass.json --analyzer dominant-strategy --metric firstFlaskTurn
node scripts/game-kit.mjs analyze --experiment compass.json --analyzer sensitivity --param shop.relic-compass.cost --values 10,12,15,18 --metric firstFlaskTurn
node scripts/game-kit.mjs analyze --experiment compass.json --analyzer economy-flow --field gold
node scripts/game-kit.mjs analyze --experiment compass.json --analyzer dead-stat --field hull --metric finalScore
node scripts/game-kit.mjs sim compare --experiment compass.json --split holdout
```

比较、扫描、搜索和分析共用单局执行规则。初始与末步都检查终局和异常。超时、提前停止、无效局分别计数，终局指标只纳入完成局。未买药瓶的首次购买回合为 `null`，截止第二回合前被截断且尚未购买的记录也不能算购买失败。调校集和留出集的种子不得重叠，固定候选后再检查留出集。

| 报告 | 如何解读 |
| --- | --- |
| `dominant-strategy` | 只比较所有策略共同覆盖的种子。按指标方向排序，在共同种子上无败绩且均值领先第二名至少其绝对均值的 25% 才警告。检查 `pairedCount`，避免把少数样本外推 |
| `sensitivity` | 固定策略和种子，每个候选从有效基准重新初始化，报告改善与退化数、原始差值和单位变化量。未观察到变化只适用于本次扫描范围 |
| `dead-stat` | 仅筛查相关性，任一变量无方差时相关系数为 `null`。不能据此断定属性没有价值 |
| `economy-flow` | 对完整轨迹保留每步余额差。支持事件的资源另看 `gross` 毛流量；无消费决策观测时 `decisions=null`。见下文的对账与缺证说明 |

多参数搜索在实验中增加 `space`（如 `[{"param":"shop.relic-compass.cost","values":[10,12,15]}]`）及 `objectives`（如 `[{"metric":"firstFlaskTurn","direction":"min"}]`），执行 `sim search --experiment compass.json --budget 3`。预算覆盖组合总数时枚举全部组合，否则按种子无放回抽样。组合完整后再检查跨参数约束。未覆盖的目标无法支持优劣判断。保留原参数，采用候选前还需实机复核商店、购买前置和交互反馈。

### 按打法约束分位数和样本

先用[数值骨架](BALANCE_SKELETON_TEMPLATE.md)明确哪一手应改变。可直接使用[首购实验](../games/p1-2d-outpost/balance/first-purchase.json)：同样减少 5 金的连购总价，比较降罗盘和降药瓶。命令只检验这两条购买脚本，不代表人群偏好。

```bash
node scripts/game-kit.mjs sim compare --experiment games/p1-2d-outpost/balance/first-purchase.json --split tuning
node scripts/game-kit.mjs analyze --experiment games/p1-2d-outpost/balance/first-purchase.json --analyzer economy-flow --field gold
npm test -- tests/numericalDesign.test.ts
```

旧 `constraints` 的 `metric/op/value` 比较所有策略的有效样本合并均值。可按需补充：

| 字段 | 语义 |
| --- | --- |
| `policy` | 只看 `policies` 中指定的一条策略。要每条分别达标就分别声明。 |
| `stat` | `mean`（默认）、`p50` 或 `p95`。沿用既有分位定义：排序后取从零开始的 `floor(q × (n−1))`。少量样本下不是最坏值；保证每局达成时可另用含失败的截止达成率。 |
| `minSamples` | 范围内最少适用局数，正整数，默认 1。 |
| `minCoverage` | 适用局数 ÷ 同范围内全部请求局数，含等号下限，0–1，默认 0。不能代替达成率。 |

例如 `{"metric":"firstFlaskTurn","policy":"engineer-first","stat":"p50","minCoverage":1,"op":"equals","value":2}`。分位达标不保证所有人都买到，所以还要检查 `flaskPurchaseByTurn2`。`coverage` 保留适用数和总数。样本不够或没有读数时 `actual=null`、`status=uncovered`，不算通过；不知道的策略或无效字段是输入错误。`invalidStateCount` 只接受无修饰的全局计数；比较和搜索中显式声明它等于 0，`audit` 也独立拦截非法状态。扫描和搜索沿用同一约束，搜索目标仍按合并均值排序。约束不是人群比例估计，重复一条固定路线不能增加独立证据。

### 诊断并复验一份候选

```bash
node scripts/game-kit.mjs sim recommend --experiment games/p1-2d-outpost/balance/recommend-purchase.json
```

`sim recommend`（MCP：`game_recommend`）只读。与 `sim search` 共用正式规则、`space`、`objectives`、`budget` 和 `--strategy grid|adaptive`。至少要有一个玩法约束；非法局数必须为零。输入必须有互不重叠的 `seeds.tuning` 和 `seeds.holdout`，不接收 `--split` 或预选 `candidates`。每一组种子都要满足同一 `minSamples`。缺数据不是数值失衡。

1. 看 `data.problems` 的具体策略、指标、实测和覆盖。`invalid-baseline`、`insufficient-baseline`、`baseline-passed` 都不提改动，后者只说明原版在调校集达标。无合格方案看 `no-candidate`、`rejectedInvalid`、`infeasibilityDiagnosis`，结论只覆盖实际预算。`uncovered-objectives` 表示前沿没有目标样本齐全的候选。
2. 在调校集的 `frontier` 中，只考虑目标有全量观测的方案。优先改动较少的参数，平手取搜索顺序在前者，不对不同单位加权求和。`proposal.overrides` 只有相对本次基线的改动，可放到**相同 base** 的 `sim compare` 里。`proposal.rollback` 每次恢复一项，`problems` 是重现的违约或缺证；`blocked` 非空表示组合本身不合法，不能作因果结论。预算约束搜索组合数，不包含每项撤销与最终留出复验。
3. `holdout` 只跑原版和已锁定的一案。`verified` 表示该候选在所给留出集满足硬条件，不保证收益普遍更好；看 `pairedDeltasByPolicy` 中的损失。`holdout-failed`、`invalid-holdout`、`insufficient-holdout` 均不能通过，不会尝试第二名。用过留出结果再调就另留新样本。退出码 0 只代表完成分析。没有自动发布或写回。

### 数值表与产线推演

```bash
node scripts/game-kit.mjs sim table --table .agents/skills/game-design/examples/harbor-v2.json --output harbor-table.json
node scripts/game-kit.mjs sim table --table .agents/skills/game-design/examples/harbor-v2.json --previous .agents/skills/game-design/examples/harbor-v1.json --production .agents/skills/game-design/examples/harbor-plan.json
```

`sim table`（MCP：`game_table`）不要求游戏适配器。命令行传 JSON 文件，MCP 对应 `table`、`previous`、`production` 三个内联对象。保存的 JSON 是标准结果信封，生成表在 `data.table`；直接使用 `@game-kit/sim-tools` 可调用 `compileGrowthTable`、`diffGrowthTables`、`forecastProduction` 或 `studyGrowthTable`。不要把预测表当项目正式规则。旧版参数源和新版参数源分别保留，派生表按需再生成。

- [源表](../.agents/skills/game-design/examples/harbor-v2.json)有 `version`、`levels` 和按列名组织的 `columns`。每列写 `unit`、`curve`（`linear`、`geometric` 或 `step`）、`rounding`（`round`、`floor`、`ceil` 或 `none`）和按级递增的 `anchors: [{level,value}]`。首个必须是 1 级；单锚点为常数，多锚点须覆盖末级，几何锚点全正。`overrides: {"3": 42}` 只替换当级的取整输入，不改两侧插值。`cumulative: true` 才把逐级取整后的值计入累计列。上限 10 万级、1024 列、100 万单元。通用数表采用 JS 数值，精确金额要选安全整数单位。
- `--previous` 也读源表。`diff` 分出增删列、增删级、单位变化、变化区间和单元格。价格恢复原值后累计成本仍可能有差，单位不同不做数值比较。
- 可选[生产计划](../.agents/skills/game-design/examples/harbor-plan.json)要求 `cost`（`coin`，正整数）和 `haulPerSec`、`processPerSec`（`items/s`，新档绝对容量）。计划量为非负安全整数。初始无积压，整秒按供货、搬运、加工、售卖顺序结算，不限仓容；第零秒和每次到账后依次买尽负担得起的档位，含截止秒。`prestige` 可省略；达到指定档位立即转生，最多 `maxResets` 次，清库存和现金、恢复初始现金与产能。每件售价为 `floor(price × (100 + 转生次数 × bonusPercent) / 100)`。最多 10 万次潜在购买和转生事件，金额、库存或总量超安全整数则拒绝。
- 对照 `forecast` 和 `previousForecast` 的同一时限，`impact` 的差均为新减旧；某档只在一边到达时，`timing` 对应缺失时点为 `null`。`limitingStages` 是持续瓶颈，`nextLimitingStages` 看积压下的下一秒；同秒连买会经过未真正生产过的中间档。`firstThroughputChangeSec` 是购买改变持续吞吐的第一时刻，并不保证已经多交货。`ledger` 分开收入、再投资与转生清账。`remainingLevels` 不把重爬当新内容；`pending.reason` 区分截止未买和按当前生产条件已不可达。没有玩家择时、离线封顶、批次或随机性，正式游戏另用适配器验证。

### 单步净额与真实流水

`analyze --analyzer economy-flow --field gold` 使用实验的 **base**，不批量分析 `candidates`。要对比候选，分别把目标覆盖合并到 `base`，保持相同的策略和种子。总体和 `byPolicy` 都保留 `runs/totalRuns`。`income`、`spend`、`net` 和消费决策渠道沿用每步净变化；`decisions.firstAffordableTurnByItem` 与 `firstPurchaseTurnByItem` 分商品统计，某局重复机会只取第一次。无对应样本不生成该商品键，不能把没买当第零回合买了。

- `mode=net-only`：没有对应资源事件，`gross=null`。同一步发薪再还贷，净额为零不说明零收入。
- `mode=events`：适配器在 `economyResources` 声明支持的资源（`inspect` 可查）。`applyAction` 第四个参数指定该资源时，随同一次正式结算返回 `movements`，不改规则结果。每笔为 `{kind, amount, channel, turn}`；`source` 为正、`sink` 为负，`transfer`、`conversion`、`reset` 按选定账户边界分别记非零流入或流出。`turn` 为非负整数，`[]` 表示确认没有流水，`null` 或缺失表示缺证。参见[远征金币](../games/p1-2d-outpost/src/dev/adapter.ts)。直接使用 `analyzeEconomyFlow` 时可用 `applyActionWithEconomy` 返回 `{state, movements}` 代替 `applyAction`。
- `gross` 列期初 `opening`、期末 `closing`、`inflow/outflow/net`，以及 `byKind/byChannel/byTurn/byStep`。只统计完整结算轨迹。逐步核对期初加净流量是否等于期末；缺记录、非法流水或不符时，受影响策略与总体不报毛额，`movementIssues` 给出策略、种子和从 1 开始的动作步。其他策略可单独查看。对账只能检出不一致，无法识别恰好互抵且同时漏报的两笔。

### 操作余量

从 `@game-kit/sim-tools` 导入 `runOperationMargin`。参见[可直接运行的过闸案例](../tests/operationMargin.test.ts)，执行 `npm test -- tests/operationMargin.test.ts`。固定 `seed`、独立的 `policySeed` 和 `stepMs`。等待、移动和减速都要在 `applyAction` 推进同样长的规则时间。`deadlineMs` 只用于计算余量，实际结算取游戏的 `isTerminal` 与 `won`。`observe` 仅交付玩家可见信息或按给定种子重采样隐藏信息。用 `cues` 写明策略依赖的线索。

- `ideal` 与 `constrained` 比较理想、延迟、节流、误差和移动速度限制。查看 `trajectory` 中的意图、实际输入、落点与时间。
- `recovery` 在一次有效失误后尝试挽回。`firstAdjustment` 排除失误前已经排队的动作。`bypass` 默认停手，也可传另一条路线。
- `changes` 给出首个不同步骤、余量和胜负变化。未结算时保留 `null`。`assumptions` 写明参数假设，`calibrationSource: null` 表示未经真人校准。模拟不能估算普通玩家胜率。

## 5. 新游戏和 MCP 接入

```bash
npm run new:game -- paper-boat --dev-tools
node scripts/game-kit.mjs inspect --game paper-boat
npm --prefix games/paper-boat run dev
```

`--dev-tools` 为新项目装入模板规则适配器和开发桥。按第 3 节连接 `/?gameKitDev=1`，先 `resume`，点击掷骰，再 `pause`、`replay record`、`replay run`。开发页从内存存档开始。模板提供状态、掷骰、重置和检查点。胜负、关卡、策略与指标留给游戏定义。省略开关仍走轻量路径。运行 `node scripts/verify-new-game.mjs` 在隔离项目复验真实点击、错误检查点与两种生产预览。

手工接入时，在 `games/<id>/src/dev/adapter.ts` 或 `experiments/<id>/src/dev/adapter.ts` 导出唯一的 `create*DevAdapter()` 或默认工厂，返回的 `id` 与目录名一致。自定义路径和 ID 写在游戏 `package.json` 的 `gameKit.devAdapter` 和 `gameKit.id`。参见 [2D 适配器](../games/p1-2d-outpost/src/dev/adapter.ts) 和 [3D 适配器](../experiments/p1-3d-explorer/src/dev/adapter.ts)。重启常驻进程后用 `inspect` 检查注册结果。手工接入实机还需在开发客户端使用 `createLiveBridge`。

MCP 的 stdio 启动命令是 `node scripts/game-kit.mjs --mcp`，工作目录为仓库根目录。`tools/list` 由[命令定义](../packages/plugin-dev-console/src/commandDefinitions.ts)生成。分组工具以 `op` 或 `kind` 区分操作，命令与实机连接参数以返回的 `inputSchema` 为准。`tools/call` 的 `structuredContent` 返回与 CLI 一致的结果信封。操作频繁时保持连接，减少反复启动进程的开销。

## 6. 性能与发布验收

`npm run bench:game-tools` 测量真实远征会话。每项预热 20 次、采样 100 次，输出 P50、P95 和紧凑 JSON 最大字节数。超出下列预算返回非零退出码。另列常驻 TCP 往返、强制重打包的单次 CLI 启动、缓存命中启动、完成局吞吐、无效局、进程峰值 RSS 和 5,000 动作后保留堆变化。动作历史仍保留在会话内，堆增量包含可回放数据。各机器应在空闲时单独测量。

| 常驻操作 | P95 预算 |
| --- | ---: |
| 查询状态、查询参数、恢复快照 | 各 50 ms |
| 单个规则动作 | 10 ms |
| 登记参数覆盖 | 20 ms |
| 一次计划执行 100 个动作 | 100 ms |

常规状态摘要上限为 2 KiB。`npm run verify:game-tools` 启动隔离浏览器验证 2D 和 3D 的无界面记录、实机恢复、截图、人工输入和再次回放。证据写入 `test-results/game-tools-live/`。正式包另由 `npm run verify:p3` 和 `node experiments/p1-3d-explorer/scripts/verify-p1-3d.mjs` 验证开发入口隔离。框架整体进度见[路线图](ROADMAP.md)，模块边界见[架构指南](ARCHITECTURE.md)。
