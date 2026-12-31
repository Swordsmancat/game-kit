# 项目创作六题

在框架根目录使用仓库的 Node 与依赖。Windows 默认运行 Edge，其他平台默认用 Playwright Chromium，可用 `E2E_CHANNEL` 指定浏览器。只评可信本地项目，副本隔离文件修改，运行的项目代码仍有当前用户的权限。

```sh
node scripts/authoring-bench/index.mjs list
node scripts/authoring-bench/index.mjs reference all
node scripts/authoring-bench/index.mjs prepare price --project .local/outpost-a
node scripts/authoring-bench/index.mjs grade price --project .local/outpost-a
```

`list` 给出 `price`、`unlock`、`enemy`、`level`、`ui`、`blank` 的题面和可改文件。`prepare` 只写新目录。建议放在 `.local/` 下一层，保持 Vite 项目原有相对路径。将题面和副本交给独立会话，每次交卷用 `grade`。备份、报告与收据放在副本外。不要让答题者阅读参考实现或判卷器。

`reference TASK` 或 `reference all` 运行固定答案。五个数据题在临时副本中走内容预览、提交和原路径撤销。解锁题还验证草稿的失效音效引用会被拒绝。空白题从空 HTML 起步，用双闸蓄潮作为参考实现。参考结果和普通 `grade` 均不能进入配对统计。

每次判卷重启独立进程，从源码加载规则，另开浏览器从正常页面点击并重开。空白题直接以页面输入、两条成功路线、失败和重开判断。检查文件增删、非目标字段、判卷中写入和回退后的文件字节。只忽略根目录 `.local/game-kit-content/<UUID>.json` 的事务记录和空目录。无收据时在副本逆向恢复题目允许的文件。加 `--undo RECEIPT.json` 会核对当前目录、收据、备份与版本，在新副本重放改动，再用新收据原路撤销。两种检查都保留交卷目录。通过代表这些用例成立，不证明玩法有趣或资产文件已实际播放。

## 玩法与美术判断对照

`judgment` 用一对独立作品或两份选择记录回答一道题。先看[三类题的区分](../../.agents/skills/game-design/evals/quality.md#分开检验选案创作与返修)。只用有权处理的本地材料，目录放在 `.local/`。每件交一个非空、自包含、同扩展名的文件，例如可玩的单页、归档、整屏 PNG 或原速片段。先去除文件正文、画面和元数据中的作者、版本、答案等提示。工具仅随机更换外部文件名、核对摘要，不打开作品执行代码，也不会识别内部泄漏。

```json
{"issueId":"landing-read","mode":"select","scope":"runtime-screen","prompt":"哪版更适合看清落点？","group":"harbor","split":"holdout","calibrationGroups":["ridge"]}
```

`issueId` 与 `scope` 沿用[设计记忆](../../docs/DESIGN_WORKFLOW.md#按问题找正反例)。同一场景或近似版本用同一 `group`，把已用于调校的组列入 `calibrationGroups`。旧题用 `split: regression`。`holdout` 不得与已知组重合。工具按声明检查，不能识别换名的重复材料。题面与预算在创作前约定。

```powershell
$t = 'scripts/authoring-bench/index.mjs'
$p = node $t judgment prepare plan.json .local/pair first.png second.png | ConvertFrom-Json
# 只把 $p.publicDir 单独交给评审。两个会话独立，回执和私有答案留在评审环境之外。
$f = node $t judgment freeze .local/pair $p.privateSha256 before.json after.json | ConvertFrom-Json
# 单独保管 $f.freezeSha256。获得同意、实际看过作品后按原顺序填 ballot.json。
node $t judgment reveal .local/pair $f.freezeSha256 .local/pair/ballot.json
```

- **选案**用 `select`。两位评审看同一个 `blind/`，从 `task.json` 取 `packetSha256`。两份记录按旧流程、新流程的顺序提交，例如 `{"packetSha256":"实际摘要","session":"s1","model":"实际型号","protocol":"相同预算与权限标识","pick":"A","rejected":[],"reason":"转身时仍能看清脚边","preserve":"逆光姿态","disconfirm":"落水时认错目标"}`。`pick` 可用 `A/B/both/none/unknown`，分别表示偏爱一版、并列保留、全拒、未知。只有明确淘汰才写入 `rejected`，全拒默认淘汰两份。两份记录的模型与协议相同，会话不同。
- **创作**用 `create`。`prepare` 依次传旧流程、新流程的作品。两份作者记录用本人的 `workSha256`（文件字节摘要）和正整数 `attempts` 替代选案的 `packetSha256,pick,rejected`，保留其他字段。**返修**用 `revise`。题面另列 `fix` 和 `protect`，`prepare` 最后再传原版文件，每份作者记录加 `originalSha256`。三个模式都可带下文 `metrics` 的累计成本，未测留空。准备命令需用新目录，封存不可覆盖。
- **反馈**在独立评审先完成自由描述后再核对私有判据。获准才填 `consented:true`，逐件填 `seen` 和 `keep`，未看过的 `keep` 留 `null`。两件候选的实际差异 `distinct` 取 `true/false/null`，`pick` 同上。返修还要看 `original`，分别给三件的 `fix` 与 `protect` 填目标是否成立，附简短匿名 `evidence`。未看完时 `pick` 留 `unknown`、`distinct` 留 `null`。没有获准反馈就停在封存。工具不验证声明的时序、独立性和同意。
- **解读**先看 `anyKept`、`distinct`。选案的 `change` 只计有差异且双方明确的取舍变化，`missed` 只列明确错杀，`recommendedRejected` 列误推。制作看 `preferredArm`，另看 `repaired` 与 `regression`。原问题未建立或保护项原来就未知时相应结论留空。同题同时有修复和退步时两项都保留。不要把不同范围、不同题或未知合成一个总分。

## 独立会话对照

用同一初始副本、模型、权限和时限分别准备两组。若原项目仍在修改，先 `prepare price --project .local/frozen`，之后每次 `prepare` 和 `grade` 都传 `--baseline .local/frozen`。`--protocol` 是操作者记录的相同权限与预算条件。会话身份、模型和费用取自真实运行记录，CLI 不调用模型。以下参数用实际标识和记录替换。

```sh
node scripts/authoring-bench/index.mjs prepare price --project .local/outpost-b
node scripts/authoring-bench/index.mjs grade price --project .local/outpost-a --model MODEL --arm before --pair p1 --session A --protocol budget1 --metrics .local/cost-a.json --out .local/a.json
node scripts/authoring-bench/index.mjs grade price --project .local/outpost-b --model MODEL --arm after --pair p1 --session B --protocol budget1 --metrics .local/cost-b.json --out .local/b.json
node scripts/authoring-bench/index.mjs compare .local/a.json .local/b.json
```

每个独立会话只做一道题。一次交卷是一次尝试。失败后在同一会话继续改，沿用 `--out` 和身份参数再判，首次成功或累计三次后关闭。`grade` 退出码 0 表示通过，1 表示未通过，2 表示参数或运行错误。尚可继续尝试时，三次内通过结果为 `null`。

### 记录作者成本

`--metrics` 读取从上次交卷到本次交卷的增量 JSON。首次从收到题面开始。统一两组的采集边界，把失败的操作和修复计入作者成本。只填实测的非负整数，未测字段可省略或填 `null`，整次未测可省略该选项。任一次尝试缺测，整份答卷的该项总量未知。

| 字段 | 采集口径 |
| --- | --- |
| `tokens` | 会话实际消耗的总 Token，缺账单或可靠计数时留空 |
| `toolCalls` | 模型发起的工具调用数，包括失败调用 |
| `elapsedMs` | 作者用时，单位为毫秒，排除独立判卷等待 |
| `humanHints` | 人工提示次数 |
| `modelTurns` | 实测模型往返次数 |
| `cliCommands` | 实际执行的 CLI 命令数，同一工具调用中的多条命令分别计数 |
| `returnedBytes` | 工具回传给模型的内容字节总量，文本按 UTF-8 计，例如用 `Buffer.byteLength(text)`。两组按相同截断和封装口径采集 |
| `modelWaitMs` | 等待模型的实测毫秒数，可能已包含在作者用时内 |

有 Responses API 用量记录时，在 `--metrics` 中给出实测 `modelTurns` 及 `responses` 数组。每次响应只保留 `id` 与 `usage`，其中 `input_tokens` 和 `output_tokens` 之和必须等于 `total_tokens`。按每次总量累加，不再加缓存或推理子项。该次交卷的记录缺失、ID 重复或手填总量冲突都会拒绝。判卷报告只保留计数。没有可靠记录时省略 `responses` 并让 `tokens` 留空。不同交卷的统计区间不能重叠。

判卷器独立记录 `gradingMs`，包括判卷全程 `total`、规则进程 `rules`、浏览器进程 `browser` 和回退 `rollback`。总时间还包括复制和快照等开销。未运行的检查与旧报告缺少的计时保留 `null`。判卷用时不会填入作者指标。

### 解读对照与多轮统计

一次重复实验的六题两组共用一个 `--pair`，下一轮换新 ID。每份答卷的 `--session` 全局唯一。交错安排两组的执行顺序，`compare` 一次传入各会话最终报告，避免重复传入中间尝试。

- 同题同轮两组必须使用同一模型、相同起始文件指纹和相同的非空 `--protocol`。任一次越界、判卷中写入、回退失败或回退方法不一致都会阻止配对。逐对查 `pairs[].reasons`。首次通过率统计匹配的配对，三次内通过率只统计双方均已结束的配对。
- 双方都通过后，`metricPairs` 逐项统计可比较的对数。`pairs[].metricDelta` 为各项的 after 减 before，无法比较时为 `null`。`costPairs` 和 `pairs[].costDelta` 仍要求前四项都测全。缺失 Token 时可比较调用次数等单项，不能据此判断综合成本。
- `rounds.content` 只汇总同轮配齐的五道内容题，`rounds.blank` 单列空白题。模型、协议、各题起始版本或回退方法不同的轮次分组展示。每组 `totals` 按轮列出两边总量和差值，任一题不具备该项可比数据，该轮该项留空。`median.toolCalls` 等逐项列出有效轮数 `rounds`、两边总量的中位数和配对差值的中位数。少量样本只说明这些任务的结果。

### 用 JavaScript 批量判卷

在仓库根目录使用 Node ESM。`submissions` 每项含 `task`、可选原稿目录 `baseline`、可选前次报告 `previous` 和 `grade` 同名参数，其中 `project` 必填，`metrics` 与 `undo` 传已解析对象。按顺序判卷，保留每份返回的报告。只有带完整试验身份的答卷能进入 `compare`。

```js
import { baseline } from './scripts/authoring-bench/projects.mjs';
import { gradeTrial } from './scripts/authoring-bench/grade.mjs';
import { compare } from './scripts/authoring-bench/metrics.mjs';

function gradeBatch(submissions) {
  const reports = submissions.map(({ task, baseline: dir, previous, ...options }) =>
    gradeTrial(task, baseline(task, dir, options.project), options, previous));
  return { reports, comparison: compare(reports) };
}
```

## 其他验收入口

`stress` 与 `play` 分别启动各自的独立脚本，后续参数原样传递。使用不同的新文件保存结果，和六题独立会话报告分开。

```sh
node scripts/authoring-bench/index.mjs stress --out .local/stress.json
node scripts/authoring-bench/index.mjs play --out .local/play.json
```

## 历史价格题

`grade price --project DIR --baseline ORIGINAL_DIR` 可判旧 TypeScript 手工答卷。未指定原稿且没有 `src/core/shop.json` 时，使用 git 提交 `746a503059713dd1b41c0386001faa6815565ee2` 的 `src/`、HTML、包清单和三个配置文件。`prepare price --baseline legacy --project .local/old` 可重建这份题目，补上外部项目 ID。浅克隆缺历史时显式提供原稿目录。旧版只允许任务指定的数字变更，旧版与新版的配对结果可并列查看，因初始文件不同不计算成本差。
