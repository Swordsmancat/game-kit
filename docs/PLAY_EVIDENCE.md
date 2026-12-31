# 实机录制与对照

在仓库根目录运行。使用仓库现有的 Playwright、Vite 和系统 Edge，无需另装录屏工具。也可设置 `E2E_CHANNEL=chrome` 或 `bundled`，对应浏览器须已安装并支持当前标签页录制。先用 `node scripts/play-evidence/index.mjs --help` 查看参数。

## 用同一开局比较两种打法

以下 PowerShell 命令可直接执行。示例是 `p1-2d-outpost`，商人买罗盘，工程师加固，随后各自结算。两次操作都由 Playwright 点击游戏按钮。

```powershell
$tool = 'scripts/play-evidence/index.mjs'
$a = node $tool record --scenario outpost-opening --seed 101 --auto merchant | ConvertFrom-Json
$b = node $tool record --start "$($a.dir)/start.json" --auto engineer | ConvertFrom-Json
$pair = node $tool compare $a.dir $b.dir | ConvertFrom-Json
Start-Process $pair.file
```

`record` 输出 JSON，`dir` 是本次目录。`compare` 接受两个录制目录，`file` 是离线对照页。也可用 Edge 直接打开该页。默认在所选项目的 `.local/play-evidence/` 下每次新建目录，不放在 Playwright 清理目录里。用 `--out 路径` 改父目录。页面引用原视频，搬动录制目录后可重新生成。保留原片和失败目录，转码件另存、注明来源，不替换清单中的原片。

- 点击时间轴、音量图或一条输入、规则动作跳转。可听 A、听 B 或静音。速度支持原速、半速和四分之一速。
- 上一帧、下一帧按两条 WebM 实际视频帧的时间并集移动。静态画面可能数百毫秒没有新帧。一侧停留在原画面很常见。
- 画面下的音量图每 20 毫秒取解码后的各声道绝对峰值，纵向按平方根显示。先定位声音，再对照画面和规则。展开底部面板可看当前适配器按回放重建的终态。

## 正式内容改动的实机对照

用 [项目内容创作](AI_GAME_TOOLS.md#项目内容创作)准备副本，提交后、撤销前执行。第一条路线比较商人购买罗盘的两个版本。第二条在独立游戏中对两件稀有武器执行同一指令，观察潮矛首发。

```sh
node scripts/play-evidence/index.mjs observe outpost-compass --before-project games/p1-2d-outpost --project .local/outpost-12 --out test-results/observe
node scripts/authoring-bench/index.mjs prepare enemy --project .local/beacon-110
node scripts/game-kit.mjs content --game beacon-run --project .local/beacon-110 --intent "把所有稀有武器的攻击力提高10%" --output .local/weapons.json
node scripts/game-kit.mjs content --game beacon-run --project .local/beacon-110 --intent "把所有稀有武器的攻击力提高10%" --approve .local/weapons.json --output .local/weapons-receipt.json
node scripts/play-evidence/index.mjs observe beacon-attack --before-project experiments/beacon-run --project .local/beacon-110 --out test-results/observe
```

两个浏览器上下文都通过普通入口进入，按相同时间表点击同一坐标。报告 `index.html` 并排显示录像、截图、相邻帧变化和操作回执。`report.json` 中 `firstDifference` 记录最早观察到差异的采样点，`firstAnomaly` 记录最早不满足验收条件的位置。先检查 `issues`，再看当时可见的文字、按钮遮挡、领域事件和状态。比较只覆盖[路线](../scripts/play-evidence/observation-recipes.mjs)声明的目标与采样节点。每个控件取五个命中点，时间容差 150 毫秒。录制无法证明逐帧无异常、音效同步或玩家已理解规则。新项目应自行声明正常入口的操作和两侧期望。

## 仓外试玩与改版复查

仅选择可信本地项目；Vite 配置和适配器会作为代码运行。`--project` 从 `package.json#gameKit` 或 `src/dev/adapter.ts` 选单个适配器。录制、对照、复拍及[交接](AUDIT_PROFILES.md#关联交接与证据)都显式传同一目录，不会从证据文件指定的位置加载代码。仓外资源相对该目录，仓内仍相对框架根。录制绑定真实项目目录摘要，移动整个工程需重录。实测示例运行 `node tests/playEvidenceExternal.mjs`，临时建立一个独立小项目，成功后删除测试项目，保留对照页截图。

```powershell
$t = 'scripts/play-evidence/index.mjs'
$p = 'E:/games/harbor'
$a = node $t record --project $p --page trial.html --scene crossing --bridge readonly --auto "$p/row.json" | ConvertFrom-Json
$b = node $t record --project $p --page trial.html --scene crossing --bridge readonly --auto "$p/sail.json" | ConvertFrom-Json
node $t compare --project $p $a.dir $b.dir
# 改动已加载的 theme.css 后，复拍 A；或直接复查两个已封存的目录
$r = node $t retake --project $p $a.dir --allow theme.css | ConvertFrom-Json
node $t review --project $p $a.dir $r.dirs[1] --allow theme.css
```

- `--page` 是项目内相对 HTML 路径，默认 `index.html`。`--scene` 是页面的 `?scene=` 名，不是适配器的 `--scenario`。游戏负责从可达进度挂载、隔离存储和刷新复位。独立试玩用普通页面，不录制，不向玩家展示脚本或预期。
- `--bridge controlled`（默认）使用可暂停的 `createLiveBridge`。`readonly` 只读 `window.__GAME_KIT_DEV__` 的 `replayProgress()`（同步返回整数 `generation, steps`）及 `dispatch({command:'replay.record'})`（返回 `ok,data`），不写玩法状态。可选同步 `snapshot()` 只取 `scene, language, camera, speed, reducedMotion, rules` 标量。撤销、重开、替换历史时游戏须立即改变 `generation`；录制中历史倒退或重置将中止。`--scenario` 与 `--seed` 在此只断言起点，不能传 `--start`。无桥用 `--bridge observe`，没有适配器时另给 `--game ID`；只存视频、时间线和 `observation.json`，不能当规则证据。
- 使用隔离的开发进度，完整回放可能包含开发存档，不要用正式档或上传原件。录制只取当前标签页。项目根、工具源码、规则 API 构建用摘要标识；`sdkVersion` 取项目声明，未声明为 `null`。未提供的呈现条件不能推定相同，项目须单独核对实际播放状态。

自动操作文件也可写成对象。下例是测试项目的 `row.json`；改 `row` 为 `sail`、`coins` 为 3、`island 5` 为 `island 3` 即另一条路线。`mark` 用唯一名标记可见 `when` 条件首次被观察到的时间，**不发送输入**，不是动画精确首帧。对照页点共同节点分别定位两条原片，再按相对时间播放；缺侧保留空位。

```json
{
  "script": [
    {"waitMs":90,"click":"row"},
    {"waitMs":0,"mark":"arrival","when":{"testId":"status","text":"island 5","timeoutMs":1500}}
  ],
  "expect":{"actions":["row"],"final":{"stop":"island","coins":5}}
}
```

`expect.actions` 是起点之后的全部提交动作，字符串匹配 `kind`，对象精确匹配输入。`final` 选终态检查点的顶层字段，按值核对；两项可单独用。预览点击可以没有动作，多条输入可对应同一次提交。未声明时 `outcome: undeclared`，录制通过不代表业务目标达成。`comparison.json` 分列脚本、实收事件（不比时间戳和浏览器分配的指针号）、动作和检查点的共同前缀、首个不同位置、各侧声明结果和实际开销。缺手势、断录或断言不符不能作成功对照。

`compare` 仍要求严格同版，不能加 `--allow`。`review`、`retake` 始终标 `review-only`，即使差异全在允许范围。复拍仅重跑完整自动脚本；若新版本不接受旧起点，请分别从各自版本录制再 `review`。保留旧工程时用 `--before-project 旧目录` 单独匹配 A；无匹配规则构建只展示旧记录，不用新规则代算。每个 `--allow` 只声明一条相对资源路径，不忽略依赖；有额外差异、加载范围不同或条件不全时仍出页并返回 1。输入错误、校验失败返回 2。换操作和换版本同时发生时不能单因素归因。

### 只要求这次要控制的呈现条件

`compare`、`review`、`retake` 和 [acceptance](AUDIT_PROFILES.md#关联交接与证据) 可重复传 `--require speed --require camera`，可选 `scene`、`language`、`camera`、`speed`、`reducedMotion`、`rules`。例如在 `row.json` 和 `sail.json` 都用同名 `arrival` 节点，桥在 `snapshot()` 提供实际生效的倍速，再运行：

```powershell
node $t compare --project $p $a.dir $b.dir --require speed
```

`conditions` 逐字段列出 `same / different / unknown`、两侧范围 `scope`、各自变化 `changed` 和时间点 `observations`。录制开始、`mark` 条件实际满足、结束分别观察；`mark` 不是一次输入，点击变速也不能证明变速生效。必查字段要求首尾及同序同名的中间节点都有实值可比；双方都没报也是未知。旧片仅首尾相同，不能追认途中已测。两边同时从 1× 变 4× 可以在对应点一致，但不是恒定 4×。节点之间未观测，不证明全程。同一问题不需要的字段不用全设必查。主动改动减动态等设置仍会报告差异，不提供忽略开关；改版始终只供评审。

### 已有自动试玩路线的项目

需要按实机控件位置拖放、等待动画或核对存档的项目，可以在**可信本机 Node 脚本**中调用 [capture](../scripts/play-evidence/capture.mjs)，显式传 `scope: projectScope(projectDir)`、`bridge: 'readonly'`、`page`、`scene` 与 `driver`，不同时传 `auto`。`driver.trial` 只存可公开的场景参数，`expect` 沿用上面的动作和终态断言。`play({page,dir,script,shots})` 通过 Playwright 真正操作，逐步向 `script` 追加操作、在页面用 `playEvidence.arm` 和 `complete` 标记前后；`shots` 每项为 `{name,ms,sha256}`，对应目录里的 `name.png`，取 `playEvidence.timestamp()` 作为同钟采样点。可用 `verify({page,initial,replay})` 独立核对游戏自己的事实，失败抛错，原片保留而不能作通过证据。复拍从项目驱动入口重新执行，框架不会加载证据里指定的脚本。通用 `compare`、`review` 和交接仍用 `--project`，并核实截图完整性。

若路线已使用项目自己的 `@playwright/test`，把同一份 `chromium` 作为 `driver.chromium` 传入，避免同一进程再次加载框架的测试运行时。与自动脚本一样，`driver.play` 完成后再保留约 0.9 秒录制，终态断言以实际结束时为准。

**同次测量回执（可选）。** 可信 `driver.play({page,measure,...})` 在观测开始时读取 `const generation = await page.evaluate(() => window.__GAME_KIT_DEV__.replayProgress().generation)`，完成采样后在本次 `play` 返回前调用 `const path = measure('readability', { build, tracks }, generation)` 或 `measure('decision', input, generation)`。返回新建的原始 JSON 路径。不要传已有报告、旧测量、真实存档或包含隐私的资料。代次变化、游戏 ID 不符、重用已封存输入都会被拒。见[独立项目的实际驱动](../tests/playEvidenceExternal.mjs)。

把该文件**显式**传给 `acceptance.mjs --readability 文件` 或 `--decision-samples 文件`，照常提供两次录制与审计。工具按原始字节、项目、代次和独立回执核对 A/B，`recorded-input` 仅说明该侧驱动封存了这份输入，不能证明数据语义、对照的另一侧或真人理解。无绑定、错项目、错录制或改过文件时，分开保留离线诊断和关联缺口。不要移动工作区后沿用原片做新版本背书。

## 核对录制版本与当前资源

`record` 在访问页面前开始跟踪这个临时浏览器实际收到的同源本地响应。`manifest.json` 的 `delivery` 给出类型、总体 SHA-256、文件数和未核实请求数。`timeline.json` 的 `delivery.resources` 按仓库相对路径列出当时的磁盘内容摘要 `sourceSha256` 和实际响应体摘要 `responses`。同一个文件可能同时返回脚本与资源本体。清单不保存响应正文、请求头、地址参数或 Vite 热更新令牌。游戏的 HTML、脚本、主题、外链样式、下载字体、图集数据和纹理随实际加载计入。内联样式和嵌入的图片随所在文件计入。

**检查只改 CSS 的情况**。保留上面的两次录制，在原工作区改动已经加载的样式后，直接再比较原目录。远征的样式内联在 `games/p1-2d-outpost/index.html`，修改该页颜色也能检查。工具不会改写原目录。

```powershell
$again = node $tool compare $a.dir $b.dir | ConvertFrom-Json
$again.delivery | ConvertTo-Json -Depth 6
```

- `recorded` 比较两段录制。`same` 需要完整且相同的本地文件和响应摘要。共同文件差异为 `changed`，细分 `sourceChanged` 与 `responseChanged`。仅一侧加载见 `onlyA`、`onlyB`，当前缺件见各侧 `current[].missing`。仅加载范围不同、没有身份信息或取证不全为 `unverified`。响应变化不一定是磁盘编辑，先核对 Vite 预打包、插件和环境，不删除依赖哈希。
- `current` 按 A、B 给出与**当前工作区原文件**的比对。两份旧片可能仍然 `recorded: same`，但两侧都显示 `current: changed`，并列出变动文件。无法重新读取文件为 `unverified`。总项 `status` 只有在两次录制一致且两侧文件均未变化时才是 `same`。需要重新取证时，在当前版本从同一起点重录受影响的两路，再运行 `compare` 和[交接关联](AUDIT_PROFILES.md#关联交接与证据)。
- `kind: vite-dev` 只指向本次开发实机。正式交付始终单列 `release: unverified`。不能由开发页推断 `dist`、安装包或线上版本的表现。当前文件复核不重新执行构建插件。插件、环境或生成方式变化时需重录。场景未加载的资源、本机系统字体、运行时随机绘制和最终像素需另行检查。
- 外部请求、未完成请求、无法映射到本地文件或读取正文的响应会留下 `unresolved`，Vite 注入的热更新客户端不参与对照。旧版清单仍可读取和回看，不能证明当前交付。内容相同也不能证明玩家体验达标或已有用户认可。

## 盲视动态多模态体检（Blind Motion-Strip Critic）

为了防止“代码和日志里发生了、但玩家肉眼看不见或出现神秘符号”的感知盲区，可从已封样的录制目录生成**严格隔离的 6–8 帧连续动作条带与中性音轨/输入时间线**：

```powershell
$m = node scripts/play-evidence/index.mjs blind-motion $a.dir --frames 6 | ConvertFrom-Json
Start-Process $m.htmlPath
# 隔离评审员（不读源码、不读策划案）作答并保存 review.json（须含 packetSha256 与 isolated: true）
node scripts/play-evidence/index.mjs verify-motion $m.packetPath review.json
```

- `blind-motion` 自动剥离游戏名、场景名、规则动作名和 DOM `data-testid`，只保留 6–8 帧连续画面、中性物理输入时间点（`pointer-down`/`key-down` 等）和 20ms 音频包络，并计算 `packetSha256`。
- `verify-motion` 校验指纹与隔离标记；**未提交盲审结果时返回 `status: "uncovered"` 且退出码为 1，绝不静默放行**。回答 `playerCauseVisible: "no"`、`mysterySymbols: "blocking"` 或 `motionClarity: "fail"` 时直接判定 `fail`。

### 核对辨认出的事件

```powershell
node scripts/play-evidence/index.mjs verify-motion $m.packetPath review.json --facts private.json --run-dir $a.dir
```

先让隔离评审自由描述。再在原 `review.json` 补 `observations`，按实际条带帧时间填，语义字段可填 `null` 表示未知。下面示范同一刻的两个结果，时间需替换为包内帧。

```json
{"observations":[
  {"frameMs":200,"source":"主嘴","target":"虾群","outcome":"落空"},
  {"frameMs":200,"source":"背炮","target":"虾群","outcome":"清掉"}
]}
```

判卷方预先独立保存 `private.json`，只从**同次录制**的新包复制前三个摘要与 `windowMs`。`sourceRunSha256` 对应 `manifest.json` 原字节。用实拍与事件原件确定角色、可观察粒度、别称和依据。看得出清掉一群却数不准时，只核群体结果。隐藏数值不作为观察题。

```json
{
  "packetSha256":"包摘要", "sourceRunSha256":"录制清单摘要", "sourceWebmSha256":"视频摘要",
  "windowMs":{"start":100,"end":600},
  "events":[
    {"role":"primary","observable":true,"frameMs":200,"source":["自动攻击","背炮"],"target":"虾群","outcome":["清掉","消灭"],"evidence":"命中记录 12，画面中虾群消失"},
    {"role":"secondary","observable":true,"frameMs":200,"source":"主嘴","target":"虾群","outcome":"落空","evidence":"记录 13，嘴在群外闭合"}
  ]
}
```

只核可观察项，至少一项主要结果。私有答案与核对报告都不能交给尚未作答的评审。`--facts` 与 `--run-dir` 成对使用，附带外部替代帧图时缺同帧凭证。`recognition.status` 区分 `matched`、`mismatch`、`review`、`uncovered`。未要求比对时为 `not-checked`，旧盲审仍可使用。需复核的别称或歧义回原片裁决，工具无法证明填报事实、原速可读性或审美偏好。另看一段只有挥空的反例，避免靠场景猜结果。

## 整局研究与反例搜索

用户问「成型以后还值不值得看」「要不要换玩法」时，用一次研究串起普通开局、可达分支与待验证的改法。单个动作仍走[六项局部实验](#fun-lab六项玩法体验实验)。只在可信项目脚本中主动执行规则。离线命令只读命令行指定的文件。

```powershell
# 仓库根目录，使用 Playwright 和系统 Edge。演练输出 plan、study、report 和 markdown 路径
node tests/funStudyExercise.mjs
# 换用项目保存的原件。独立计划与轨迹均可省略
node scripts/play-evidence/index.mjs fun-study study.json --plan plan.json --out .local/fun
node scripts/play-evidence/index.mjs fun-study study.json --trace stock.json --out .local/fun
```

不传 `--out` 打印 JSON。传入则新建目录，保存 `report.json` 和 `handoff.md`。退出 0 表示复算完成，2 表示输入有误。先看 `next`、`gaps`、`hypotheses` 和 `checks[].cases`。`caseId` 对应 `ids` 和原件内的 `evidenceRef`，按分支 ID 找 `journey.runs`。查看 `branches.reversals` 的同操作翻盘组、`opposite` 中相反方向的结果、`orders` 的相对次序胜数与逐层分母、`extrema` 中每个独立目标的两端。相对顺序仅统计相同装备、相同条件且两种顺序都有样本的组，跳过无法区分的重复件。极值限已采样条件。原件、所用外部轨迹和分析器均有摘要。交接始终 `unbound`，不提供同次录制回执，不改变 `compare` 与发行验收。

### 先预测，再核对同一段经历

只给隔离评审一份选择前的材料。指定普通开局或特设分支及从零开始的步骤。省略两个参数时取计划的 `focus:{runId,stepSeq}`，否则选首个有多选项的开局，优先该局的分叉步。每份只含此刻及此前的公开信息和选项、此前输入及接收情况。公开价格与可用余额由项目写在 `visible`，实扣成本只在揭示后出现。不要在公开字段夹带隐藏状态、规划目标或私有信息。

```powershell
$t = 'scripts/play-evidence/index.mjs'
node $t fun-study-preview study.json --run run:1 --step 0 --out .local/fun
# 先将预测单独保存为 prediction.json，再打开完整交接
node $t fun-study study.json --run run:1 --step 0 --prediction prediction.json --out .local/fun
```

预测文件写 `{previewSha256,intent,action,expected,disconfirm,cues}`。复制预览摘要。动机、原样选项和预期允许填 `null`，撤回条件用文字，线索用当时或更早有公开信息的步骤编号数组。工具核对摘要、步骤、选项并列出是否选中，不验证冻结时间、文字推断或真实动机。复盘旧题可以省略预测。`segment` 给出构建、开局、步骤、输入方、实际选择、下一步、同前缀其他选择与片段。`plan.decided` 单列用户已定事项，`next` 只排下一项研究。

### 先把要改变的决定写下来

[可运行例题](../tests/funStudyExercise.mjs)同时演示受控搜索和存盘。原件顶层为 `{game,build,plan,runs,observations?,search?,planSha256?}`。只提供历史记录时省略 `search`。`plan` 要有 `question,decision,preserve,alternatives,checks,hypotheses`，保留项和候选都用稳定名称，列入维持原样。可加 `referenceAction`（翻盘基准）、`objectives:[{metric,direction:'min'|'max'}]` 和 `experiments`。采集前单独保存计划。用 `--plan` 核对内容，改变目标须另立题。摘要核对不能证明登记时间或资料来源。无独立计划时标成 `exploratory`。

每个解释写 `{id,claim,scope,evidenceKind,predicted,contrary,onSupport,onContrary}`，其中 `scope` 引用检查 ID。两种结果应导向不同操作。按实际观察分别列 `supported`、`contradicted`、`mixed`、`unresolved` 和缺证案例。只有一次观察的结果不能证明发生频率。`checks` 每项有 `id,kind`，默认只看 `discovery`，留出复验另列 `split:'holdout'`。

| 检查 kind | 条件与可用结果码 |
| --- | --- |
| `milestone` | `event`，可指定 `from,policy`。首次正常开局的 `reached / missed`，等待步数只在到达者中算，重试、故障和截止分开 |
| `stockFlow` | `scope,unit:'entityLife'`，多次同范围可按 `stepSeq` 选定。`atCapacity / belowCapacity` 指观察区间内是否触顶，容量未知不判。对照可引用 `检查ID.end` |
| `sameResult` | `match:['won','gold']` 等必须相等的实收项，`where:{won:true}` 可限定胜局。`variable` 可为 `reorder`（相邻换序）、`remove-one`、`recipient`（换受体）或 `action`。`contrast` 为存量尾值时给 `sameSurvival / oppositeSurvival`，其余数值给 `sameValue / differentValue`。同组按交换或撤掉的部件分别保留反差最大的例子，不把例子数当频率 |
| `fixed` | 与 [decision](#固定打法与看局面换手) 相同的 `actions,objective,budget,costUnit`。按 `results[objective.metric]` 和实扣 `branch.cost` 建矩阵，`branch.visible` 是选前信息组。`common / noCommon` 只在矩阵完整可比时判 |
| `variant` | `variant,metric,direction` 只能用声明的可比值。`improved / worse / unchanged` 对原样结算。禁用对照不符、首处变化不符或后续输入不可执行均不归因 |
| `buildJourney` | 指定里程碑名 `invest,formed,payoff`，可加 `reuse,policy`。按每种策略每个普通起点的首条路线，列选择前可选项、投入、放弃的动作、成型、首次与再次兑现。结果为 `notFormed / noRecordedInvestment / notPaid / paidOnce / paidAgain`。特设 `probe` 单列，中断留缺证。重复兑现不证明享受 |
| `payoffWindow` | [投入赶得上下一次机会吗](#投入赶得上下一次机会吗)。用 `invest,opportunity,payoff,deadline` 对齐同一目标的投入、首次可用、首次实收与首次截止。可限 `policy` 和 `split`，不把错过的第一班改算第二班 |
| `choicePayoff` | 对齐[首次提供与选后实收](#首次提供与选后实收)。指定原样 `action`、观察窗口 `scope` 及 Fun Lab 的 `target,control,readyPredicate,opportunityUnit`，可限 `policy` |
| `buildTransformation` | 实际配置数组 `before,after`，各试 `reference,action`。按 `metric,direction,costWeight` 比较动作相对基准的净收益。结果为 `old_action_value_increased / old_action_value_decreased / old_action_value_reversed / unchanged_action`，反转须严格跨零。缺格不外推。可加 `contributions` 列出专属于各旧组件的实收字段 |
| `playerObservation`、`presentation`、`persona` | 各写 `criterion,outcomes`。证据种类依次为 `human-playtest`、`presentation`、`synthetic-persona`，以上规则检查均为 `simulation`。人工项只接受同类 `observations`，不从规则分数推断 |

人工观察仅留匿名必要项 `{check,runId,build,scope,evidenceKind,code,sourceRef}`。`sourceRef` 是标识，不会被打开。真人须先同意并声明 `consented:true`，`unprompted:true` 的检查还需 `prompted:false`。检查 `scope` 指向规则检查时给对应 `caseId` 并匹配该案例的分支。实拍需对应同范围片段。画像评估另用[冻结与揭盲](#重复版本比较与真人预测)，不当真人。每个候选实验写 `{id,predictions:{解释ID:结果类别},requires:[检查ID],changes:[改动项],cost,nextAction,stopIf}`。排除与 `preserve` 同名的改动，缺前提列入 `skipped`。优先区分会导致不同改法且预期不同的未决解释对，同等条件优先复用现成案例、少改变量、低成本、稳定 ID。没有可区分的实验就留空。

若只谈整作，检查与观察都指定 `scope:'whole_game'`，省略 `runId,stepSeq`。具体片段用相同开局及 `stepSeq`，只有匹配本步的观察进入 `segmentFeedback`。预测、画像和整作意见不能代填。每个判断的 `basis` 区分案例、对照、覆盖和实际观察种类。要断言频率，先为 `milestone` 限定策略，在解释中给 `minRate`。分母包含未知开局，按未知全部符合与全部不符合的两端判断。发现与留出分报。实验的 `requires` 也可写对象，如 `{check:'notice',code:'yes',evidenceKind:'human-playtest',runId:'run:1',stepSeq:0}`。`objectives` 中加 `knownActions,threshold` 可从已采样分支找预算内其他达标动作，见 `branches.alternatives`。

### 投入赶得上下一次机会吗

在仓库根运行 `node tests/outpostStudyExercise.mjs`。从[远征原有首购实验](../games/p1-2d-outpost/balance/first-purchase.json)取两套总价相同的报价和分组，进入已解锁星盘的下一局。用真实开局、购买、出航、车队和结算重放。每次在 `test-results/play-diagnostics/` 新建目录，保留 `plan.json`、`study.json`、`report.json` 和 `handoff.md`。用前述 `fun-study` 命令和同目录的 `--plan` 可离线复查，加 `--run run:1 --step 1` 查看罗盘选择。演练只读项目规则，不改商店。

```json
{"id":"clock","kind":"payoffWindow","policy":"pursue","invest":"compass","opportunity":"star-available","payoff":"star-bought","deadline":"departure"}
```

- 项目在对应 `steps[].milestones` 写四个不同的事件名。第一件是实际投入，第二件是满足前置且能买，第三件是确实入袋，第四件是世界的截止点。按同一对象、同一规则时钟标记。不同猎物或不同批次的交付要分开命名。仅记录有把握的事实，资料残缺的开局标中断。已完成的路线须完整报告约定事件，分析器无法发现漏报的命中。
- 只取每个普通起点每种策略的首条路线。按已接受步骤从 0 计数。先取第一次截止，即便它早于投入。机会与收益从首次投入当步开始找。中断、截止未记录、兑现缺少先行或同一步的机会，以及与截止同一步无法区分顺序，均列 `uncovered`。同帧有明确先后时按实际子步骤拆开，不能猜。
- `noInvestment` 未投入，`closedBeforeInvestment` 投入时已截止，`noOpportunity` 投入后没有机会，`lateOpportunity` 第一次机会已晚，`unusedOpportunity` 有机会但全程未兑现，`latePayoff` 有及时机会但兑现太晚，`onTime` 截止前已经兑现。看 `checks[].cases[].detail` 的四个步骤与原件引用。按策略和场景分别列首例，未知不能填零。缺时间上限的作品照用 `buildJourney`。
- 远征的 `baseline` 先买烧瓶，`pursue` 优先星盘，`avoid` 走工程师加固。`choicePayoff` 只看首航前，回合制结算不虚构毫秒。`buildJourney` 另查首航后，三种策略都在车队到场时停止购物并玩到结局。`buildTransformation` 在同一商人买罗盘后，交叉比较是否买烧瓶、首航采集或加固，统一按星盘优先继续。以车队到来前星盘是否入袋为目标，实扣另列，不给金币虚构权重。`fixed` 查有无共同解。只覆盖声明的动作，不代表全商店最优或玩家偏好。

**接到其他玩法。** 先认准当前游戏、场景、构建和正式结算入口。按[搜索驱动](#从正常开局接到合法分支)接入可见信息、实扣和结果。先用一个可达起点检查两种选择各走两种行为，再用未挑开的普通局估频率。若早期实收没有改变下一次投资，保留这条反例。只缺机会就查顺序与供给，换手不值就比较成本与收益。旁路演示、安装 SDK 或同仓另一玩法的报告都不能填补本作缺证。

### 首次提供与选后实收

在 `plan.checks` 中加入一项。用同一个 ID 引用解释与反例，例题见 [Tide Post 早晚班实测](../tests/funStudyExercise.mjs)。

```json
{"id":"dispatch","kind":"choicePayoff","action":"sort","policy":"baseline","scope":"last-round",
 "target":"多运出信件","control":"automatic","readyPredicate":"已派工分拣","opportunityUnit":"末轮仍有待分拣的信堆"}
```

按策略、场景和发现或留出组分列。每个普通起点只取第一次开局、首次提供该动作的步骤。窗口是项目声明的选后区间，例如到下一次升级，再用另一个 `scope` 观察更长区间。在该步的 `episodes` 放 `{stepSeq,scope,clock:'simulation',sourceRef,lab}`，`lab` 是同一局、同版本、相同目标和口径的单局 [Fun Lab 原件](#fun-lab六项玩法体验实验)。分别给抢同一份食物和单独省路建口径。身份和实收由项目判定，只有伸舌时不要报 `impact`。如有量化收益，用 `objective` 及局内 `value` 记录实际值，零和未测分开。时间按规则时钟，单步结算可全为 0。

- `notOffered / notChosen` 分别指未提供、提供但另选。单选、自动分配、被拒的输入、截止与未完成窗口保留缺证。重试和特设分支不能填补首局。错来源或口径记 `incomparable`，缺少对应局部测量记 `uncovered`。
- 已选且观察完整后区分 `noChance / blocked / unused / noImpact`，分别是没有机会、全部受阻、未触发、触发却没产生目标后果。`paidOnce` 表示至少一次兑现，`paidAgain` 还要求首次兑现之后出现的独立机会再次兑现。旧机会迟到的结果不能算再次使用。
- 先在 `fun-study-preview` 预测，再看 `segment.payoffs` 的案例及反例引用，按 `checks[].cases` 核对实收和事件链。`handoff.md` 并列同一步的预测、实际选取、目标、反例及若推翻该怎么办。普通开局按 `groups` 给各类分母，测到收益仍需单独看当时能否认出、是否喜欢。未提供检查时沿用原流程。

### 从正常开局接到合法分支

可信脚本显式导入 [collectFunStudy](../scripts/play-evidence/fun-search.mjs)，调用 `await collectFunStudy(plan,driver)`。计划含 `game,build` 和 `search:{scenarios,discovery,holdout,seed,maxBranches,maxRuleSteps,maxDepth,followUp}`。发现和留出种子分开。驱动以 `start` 返回带版本、种子和条件的独立状态。`observe` 提供阶段、检查点、可见信息和可用动作。三种 `policies` 只读当时的 `visible,offered`。在值得分叉处由 `candidates` 返回动作、枚举范围、成本和类别。`step` 走项目合法性与正式结算。`summarize` 给下一检查点、实扣、结果、里程碑和可选片段。按 `search.used,exhausted,coverage,failures` 审预算与漏测动作，含重放成本。`complete` 是驱动声明的候选范围完整性。`exhaustive` 还要求该处全部候选均已复验，不代表穷尽整作。

- `runs[]` 记录 `id,rootId,scenario,seed,policy,origin,split,end,steps`，普通 `normal` 和特设 `probe` 分开。重试复用同一 `rootId`。结局用 `won,lost,natural,stopped,cutoff,error`，后三种写 `reason`。每步 `seq` 从 0 连续递增，`checkpoint` 接前步 `next`。保留 `phase,visible,offered,action,accepted,cost,outcome` 和可选 `milestones`。不要存整个存档、私有反馈或身份信息。
- 对照写 `branch:{conditions,results,cost,visible}`。`conditions` 要有 `start,enemy,seed,budget,action,loadout`，起点含真实前缀，条件中另带受体、后续策略和随机消费等标量。`results` 只给结算标量。受控换装时可在候选提交 `loadout,treatment`，后者表示固定的实际战斗操作，原输入仍保留。`summarize` 必须从实际生效配置给出 `loadout`，不符则排除。独有分支经完整重放核对再逐层展开后续选择，沿用同一总预算。未向策略提供的候选动作不参与可见收益判断。重复条件不扩分母，结果冲突时两侧均排除。
- `episodes[]` 引用 `stepSeq,scope,clock,sourceRef`。单次局部实验可内联同一构建和时钟的 `lab`。模拟存量用 `series` 或 `seriesSha256` 配显式 `--trace`（可重复，核对原文件字节）。`series` 含 `scope,unit:'entityLife',initial:[{id,generation}],endTick,events:[{tick,entityLife:{id,generation},kind:'enter'|'exit'}]`。同刻按结算顺序，复起或复用位置须换代，每次入场用 `born` 区分新生与复起。可加 `capacities:[{tick,capacity}]`、`samples:[{tick,stock,frontier}]`、`requests:[{tick,id,requested,realized,pending,blockedByReason}]`、`effects` 和 `resources`。采样只给 `tick` 时推算当刻余额，不称为独立核账。请求差额原因未知时留 `unexplained`。模拟刻、展示时码和决策步分开。
- 规则变体由项目白名单 `driver.variants` 提供隔离的 `replay`，计划仅声明 `id,base,build,kind,changed,heldFixed,comparableOutcomes`。`rule` 与 `slice` 复用基线输入，禁用时须保留原结果，开启后第一次差异要与声明一致，保留没有触发的对照。多项变化按整包解释。未提供实现留 `designOnly`。`numeric` 交给已有数值实验。不得从输入加载代码、补丁、存档或路径。

## Fun Lab：六项玩法体验实验

定位「玩家改了什么，战场发生了什么，哪一段值得回看」。不打好玩分，不改变 `audit`，也不把规则胜率、频繁点击或画面变化当作真人认可。分析只读原始 JSON，不运行其中的代码或打开它指定的路径。无需安装到游戏运行时。

```powershell
# 仓库根，有 Playwright 和系统 Edge。末行打印两个原始输入和一份交接的路径。
node tests/funLabExercise.mjs
# 用自己的原始输入或上一步的 reef.json、post.json，路径可在仓外
$t = 'scripts/play-evidence/index.mjs'
node $t fun-lab reef.json --out .local/fun
node $t handoff --fun-lab reef.json --fun-lab post.json --intent '查连锁与真实取景的差异' --out .local/fun
```

[可执行例题](../tests/funLabExercise.mjs)的破礁规则逐次模拟分叉、贯穿和瞄准，另从《潮汐邮局》正常页面实点早班，取待运、装船、抵达三张图。两者互不归因。每次 `--out` 独立写入，返回 `report.json` 或 `handoff.json` 和 `handoff.md` 的路径，不传则打印 JSON。退出 0 只说明复算完成，输入错误退出 2。报告里先看 `findings` 给出的原例、反例和下一次要单独改变的条件，再按局 ID 查原始事件。

| 实验 | 去哪里看 | 能说明什么 |
| --- | --- | --- |
| 力量成长 | `growth.pairs` | 同敌阵、同操作下开局与成型的实际作用路径增减、数量变化与目标改善。只多打几次不算多出一种行为 |
| 组合涌现 | `combo.pairs` | 同件换序或只去掉一件，比对送达的载体、目标、区域、时机和因果链。新增路径是候选，不证明超加性或玩家喜欢 |
| 爽点兑现 | `cohorts`、`runs[].payoff` | 普通开局、抵达、成型、有机会、触发与兑现分别计局和机会。给出首次兑现、机会到兑现的延迟、未用与打空的首例、含首尾的最长无新兑现区间；不是无聊时长 |
| 碾压体验 | `runs[].domination` | 对成型后的全场清除与可追溯到目标触发的清除分别做滑窗。返回最高数量的实际首尾事件与首次达到预设数量的时间。两者不一致先查别的伤害来源 |
| 玩家贡献 | `contribution.pairs` | 固定起点、构筑等，只改操作。分翻盘、反向输局、胜负不变、未知；即使都赢也看实收目标和代价。多局面固定解另用 [decision](#固定打法与看局面换手) |
| 战场演化 | `runs[].evolution` | 前中后按相邻阶段和首末分别对照实际作用路径及同机位画面。画面变而行为没变时，核对是否只是数字、镜头或背景动画 |

### 该改组合、时机还是目标

[机制冲突审稿](../.agents/skills/game-design/references/playtesting-critique.md#机制放在一起以后)里，先选本次要分清的原因。以下练习在仓库根目录运行，实机采样用系统 Edge。独立游戏项目可取本作的合法分支按相同问题复查。

| 想判断什么 | 可复跑的对照 | 证据到哪里为止 |
| --- | --- | --- |
| 连锁再强，手动瞄准还有用吗 | `node tests/funLabExercise.mjs` 的破礁规则。`combo.pairs` 先看同样瞄准下分叉与贯穿换序。再看 `contribution.pairs` 中同一配置从边路改瞄中央，比较剩余目标和胜负 | 换序改变命中路径与瞄准改变结局分别判断。另一份邮局的画面采样不能说明玩家认出了破礁的变化 |
| 没有收益就要提高加成吗 | `node tests/funStudyExercise.mjs` 的 `dispatch`。两班都能派分拣，和不增援相比早班多发两封，晚班连可分拣的信都没有 | `paidOnce` 与 `noChance` 指向不同改法。不能用加强分拣解决没有可分拣物。按 `three` 和 `five` 另查不增援是否已经够用 |
| 强化有没有赶上那一次机会 | [远征的首航](#投入赶得上下一次机会吗)里先对齐投入、机会和截止，再看有没有实际买到星盘 | 事后买到不算用于首航。若只是来不及，先调整供给时机。目标未变时再比较收益 |

重新试同一处时，保留原起点和资源前缀。另记失败判定、重试可用、实际重试、重新可控、再次能修改关键选择的呈现时刻。没有抵达则记原因。`decision` 的 `recovery` 只回答同损失、同援助下改手能否赢并推进，不能代算这些时长。

### 项目怎么采样

一份文件只放同一个 `build`、目标 `target`、时钟 `clock`。下面是完整的单局示例，不带对照时三类配对实验明确缺证。`normal` 指正常流程，不代表真人；指定起点、特殊装备或主动分叉均用 `probe`。同来源再按 `cohort` 隔离采集策略和适用人群。

```json
{
  "build": "harbor-1", "target": "破盾反击", "clock": "simulation", "windowMs": 500, "minDefeats": 2,
  "runs": [{ "id": "first", "source": "normal", "cohort": "script", "durationMs": 900, "complete": true, "reached": true,
    "events": [
      {"ms": 0, "id": "a", "kind": "shield", "role": "ready"},
      {"ms": 200, "id": "b", "kind": "volley", "role": "chance"},
      {"ms": 210, "id": "c", "kind": "break", "role": "trigger", "parent": "b"},
      {"ms": 240, "id": "d", "kind": "reflect", "role": "impact", "parent": "c", "carrier": "shard", "target": "archer", "zone": "rear", "phase": "windup"},
      {"ms": 240, "id": "e", "kind": "removed", "role": "defeat", "parent": "d", "entity": "archer-4:life1"}
    ]
  }]
}
```

- 每份测量只取一个控制方 `control`，选 `player` 或 `automatic` 时同时写 `readyPredicate` 与 `opportunityUnit`。旧资料按 `unknown`。带有能力但尚未满足条件的对象记 `risk`，条件满足才记 `chance`。确认确实能操作的玩家窗口加 `actionable:true`。`blocked` 指回受阻的机会，可带 `reason`。自动条件和未确认的窗口不推断放弃。纯画面用 `footageOnly:true`。
- `complete` 描述取证是否完整。提前战败可为 `complete:true,reached:false`；采集中断填 `complete:false`。未抵达或中断均写 `reason`，保留在开局分母，中断不补成失败。`won` 和实收 `value` 可缺省或为 `null`；提交 `value` 时顶层给 `objective:{metric:'survivors',direction:'max'}`（或 `min`），正 `gain` 表示改善。避免存档正文、身份和私人反馈。
- `ms` 是同一开局内递增或相同的非负毫秒，不能越过 `durationMs`。每局 `id` 唯一；局内事件 ID 唯一，`parent` 指向前面的事件 ID，不是数组下标。成型 `ready` 只记第一次；若一开始就有能力，记在 0。每个适用时机单记一个 `chance` 根，不要只记录使用过的。`trigger` 追回机会；中间步骤用 `step`；只有实际生效才记 `impact`，每条生命清除只记一次 `defeat`，`entity` 含代次。独立事件不补假父级。一个机会下触发多次也只兑现一次。只报一个总伤数不能还原连锁。
- `kind` 与可选 `carrier/target/zone/phase` 用稳定语义名，不含单位流水号或伤害数字。路径比较以 `impact` 结尾，含因果祖先，不依赖绝对时间、频次或 IDs；清除数单列。没有作用样本不能认定行为相同。`windowMs` 与正整数 `minDefeats` 成对预设，窗口左闭右开；无清场目标则同时省略。演练数字不是默认门槛。
- 三阶段可选 `stages:[{endMs:300},{endMs:600},{endMs:900}]`，第一个阶段含 0，边界计入前段，最后时间之后的事件不参与阶段比较。每阶段可加 `shot`：在可信 Playwright 驱动里调用 [sampleFunShot](../scripts/play-evidence/fun-shot.mjs)`(page,{name,view,clip:{x,y,width,height},dir})`，`dir` 为已有目录。使用独立文件名、固定镜头与相同整数裁区，排除 HUD。返回值与实际 PNG 一起留存，分析比较 16×9 RGB 缩图的通道平均绝对差（0–255）。机位或裁区不同不可比；缺图只报行为，缩图相同不等于画面逐像素相同。离线分析不重读原图，复核时按摘要查原件。

### 如何主动跑对照

项目脚本可直接调用 [collectFunLab](../scripts/play-evidence/fun-runner.mjs) 和 [analyzeFunLab](../scripts/play-evidence/fun-lab.mjs)。`collectFunLab(plan, play)` 异步返回原始测量，`plan` 复用上述顶层字段，可带正常流程的 `runs`，加 `probes` 数组。例题中的一项是：

```json
{"id":"coral","cohort":"drill","start":"one-volley","enemy":"two-ranks","seed":0,"opening":[],"built":["fork","pierce"],"actions":["north","center"]}
```

`play({start,enemy,seed,loadout,action})` 每次重建独立起点，按真实规则执行，返回单局观测及从实际生效配置读出的 `conditions`（上述五项，允许额外标量如 `budget`）。起点标识包含除受测变量外的进度、资源、规则与后续策略；同种子不保证后续随机消费相同。计划与实际不符会报错。首个动作下比较 `opening` 与 `built`，并以成型配置为准逐件撤掉、相邻换序，重复配置只执行一次；其余动作只换成型时的操作。局部搜索不代表全局最优。

要检验旧动作在新条件下是否更值，在上述探针上加 `transformation:{costWeight:1,contributions:['oldCrew']}`，顶层设 `objective`。每次实测返回 `conditions.budget`、实扣 `cost`、实收 `value` 和可选的 `contributions:{oldCrew:数值}`。生成器为原配置也采其余动作。`transformations[].cases` 按原配置基准、原配置换手、新配置基准、新配置换手给四个来源。最大化取实收、最小化取相反数，再减去成本乘权重。实收已扣成本时权重填零。`detail.old` 只对同一目标动作报告旧投入各自的变化。局部换装不能说明取得关键件的过程。

已有对照可以不跑生成器，直接给顶层 `pairs:[{kind:'growth',before:'early',after:'late'}]`，引用两个不同 `probe` 的局 ID。`kind` 还可取 `combo`（`after` 为完整组合）和 `contribution`。控制不全、未抵达、中断、组别或其他条件改变均单列 `incomparable`。同场景全分支别当成多次正常开局。

可信录制驱动可按[同次测量回执](#已有自动试玩路线的项目)使用 `measure('fun-lab', input, generation)`，把原文件交给 `handoff` 或 `acceptance.mjs --fun-lab 文件`。`clock:'presentation'` 时以 `window.playEvidence.timestamp()` 记录局部零点 `anchorMs`，事件 `ms` 用同一时钟减去零点。仅在回执匹配、整段未越过录制时长时交接给出首次兑现的 `recordingMs`。模拟时间不能换算成原片时间。回执不证明项目归因正确，也不证明特设分支出现在录像中。

## 动态可读性与决策收益

两项可选诊断只核对**项目提供的测量**，不启动游戏、不执行 JSON 中的代码或路径、不自动修改基线。输入可以在仓外，不要求 SDK 或开发桥。`build` 是本批资料的构建身份，不能只凭字符串证明同版；异版分文件。复用[原片与回放](#仓外试玩与改版复查)验证动作、起点和版本。不要将玩家身份、存档原文或未获许可的数据写进输入。

```powershell
# 从两个练习的正常页面采样；需要本仓依赖与系统 Edge。输出目录每次不同。
node tests/diagnosticExercises.mjs
# 将 $dir 设为上一步打印的 test-results/play-diagnostics/edge-* 目录
$t = 'scripts/play-evidence/index.mjs'
node $t readability "$dir/foundry.json"
node $t decision "$dir/tide-3.json"
node $t decision "$dir/tide-5.json" --out $dir
```

默认将完整报告输出到标准输出；`--out DIR` 在 DIR 下创建独立子目录，标准输出仅给 `{file}` 指向 `report.json`。退出码 0 只说明完成计算，可能有风险、不可比甚至未覆盖；格式错误退出 2。纯函数也可直接导入：[analyzeReadability](../scripts/play-evidence/readability.mjs)、[analyzeDecision](../scripts/play-evidence/decision.mjs)。

### 给下一位制作者的诊断交接

不接桥、不跑审计也能生成交接。传上一步**原始** JSON，可重复同一选项，每份都独立复算，不把不同目标、预算或版本拼成一个总分。

```powershell
node $t handoff --readability "$dir/foundry.json" --decision-samples "$dir/tide-3.json" --decision-samples "$dir/tide-5.json" --intent '查提示与改派收益' --action '停左炉；早晚两班派工' --expect '保住左炉，换班后换手' --counterexample '只看已发运量也能同样达标' --out $dir
```

`--out` 新建目录并返回 `{file,markdown}`，分别为 `handoff.json`、`handoff.md`；不传则标准输出为摘要 JSON。原始资料与完整报告仍由操作者保存，摘要不包含整份局面、规则终态或反馈原文。交接用的文件名、标识、未抵达原因和意图需提前去除敏感内容。按输入文件名、原文 SHA-256 和分析器版本定位，不从交接内的路径执行代码。

- 动态部分给出各轨迹的预期数量、可见数、缺证和风险首例、遮挡峰值。`timeSource` 标明这是应显时刻 `due`、布局决定 `layout` 还是实采帧 `frame`；`visibleIn` 只在同场景战果和预期映射一致时列出另一条采到可见框的轨迹，并不表示其完全正常。
- 决策部分按组保留分母、共同解、反转和补救例子。查 `firstSwitch` 对应局面的两种操作，未知线索不能由全知策略代填。不同组不得合并算频率。
- 单独生成时 `association` 为 `unbound`。带审计的交接可选[同次测量回执](#已有自动试玩路线的项目)。两种方式都不能把复算改写成实机验收。`node tests/diagnosticExercises.mjs` 会用正常操作实测双炉与邮局并生成一份样例。

### 目标、事件与逐帧几何

**先从规则或演出约定列应显示的事件，再从实际画面采样。** 不能拿画出的标签反造事件清单。下面是单帧格式示例，不能据此判断连续性。

```json
{
  "build": "exercise-5",
  "tracks": [{
    "id": "tray-1", "scene": "left-fracture", "mode": "normal",
    "viewport": {"width": 950, "height": 400}, "complete": true,
    "outcome": {"stopped": "L"},
    "expected": [{"id": "fracture", "target": "L", "ms": 1000}],
    "frames": [{
      "ms": 1000,
      "targets": [{"id": "L", "x": 250, "y": 200}],
      "labels": [{"id": "crack-L", "target": "L", "events": ["fracture"], "x": 178, "y": 112, "width": 144, "height": 170}],
      "blockers": [{"id": "latch", "x": 129, "y": 181, "width": 242, "height": 38}]
    }]
  }]
}
```

- **轨迹**：同 `scene` 只放同起点、同输入的演出变体。`mode` 可写原速、变速、暂停、重看、减动态等；`id` 唯一。`ms` 是同一展示时钟下的非负毫秒，帧时间严格递增；变速和暂停时把事件的应显时刻也投到这条时钟上。`outcome` 填规则或收到的结算事实，不含演出设置；未知用 `null`。`scenes` 分别对照战果与应显事件 ID → 目标的映射，不要求各档同一毫秒出现。`same` **不代表每个事件都画出来**。
- **选取**：目标给投影锚点，标签（也可以是裂口、图标）、声明在其前方的遮挡物给左上角和宽高。统一视口坐标，不混用舞台像素、截图物理像素与 CSS 像素。每帧各类 ID 唯一，跨帧标签 ID 跟随同一实例。合并时列出所有事件 ID；没绑定事件填 `events:[]`，不知道目标填 `target:null`，不能用最近者补认。
- **采样**：可信 Playwright 路线可用 [sampleReadability(page, bindings, play)](../scripts/play-evidence/readability-sampler.mjs)，见[双炉实测](../tests/diagnosticExercises.mjs)。`bindings.targets`、`labels`、`blockers` 用上面对应字段，以 `selector` 替换坐标。目标取元素中心；每条标签、目标选择器至多匹配一个元素；遮挡组按选择器匹配序号区分。默认立即开始，设 `startOn` 则从指定控件点击开始，`play` 负责实际操作并等到观测段落结束。只读声明元素的可见外框，不截文本。返回 `viewport,frames,complete` 及中断原因 `interruption`。失去页面可见性、改尺寸、触发 `maxFrames`（默认 600）或没点到入口均不能当完整采样。动态复用标签、Canvas、Pixi 或自定义机位由项目在投影后逐帧提供实时绑定和外框。
- **复核**：先查 `summary.expected`、`sampled`、`missed`、`uncovered` 和 `visibleAfterDue`。`missed` 是完整观测区间内未采到，非录像证明绝对漏画；缺帧、超出区间、截断及映射不明分列。`events[].first` 记录首个采样时所有对应标签及中心到应属目标的距离，可能提前、完全被挡或在屏外。`risks` 定位到时刻，区分错绑、几何上更近的其他目标、缺锚点、重复、合并、意外事件、裁切、标签交叠和前景阻挡。`blocked[].coveredRatio` 是屏内框被前景框并集盖住的面积占比，既不重复计算交叠处，也不等于实心像素比例。`motion` 同时看相邻样本的屏幕位移和扣除绑定目标移动后的位移，不能由峰值推断抖动原因或打击感。

### 非 DOM 画面的开发期观察

使用 [createProjectionSampler](../scripts/play-evidence/projection.mjs)，由游戏在绘制后主动提供视口 CSS 坐标，不遍历 Pixi/Canvas 场景树，也不更改规则或播放速度。只在本次获准的开发采样中启用。原始 `expected` 仍由规则或演出约定独立提供，不从能看到的标签反造。以下调用放在同一次观测里：

```js
const originMs = performance.now();
const sampler = createProjectionSampler({
  viewport: { width: innerWidth, height: innerHeight }, originMs, intervalMs: 0,
  maxFrames: 1200, maxDecisions: 4096,
});
// 规则投影：应显时间用 sampler.time(nowMs)，与 sample、layout 共用同一时钟。
// 确实发生布局拒绝或并入已有对象时才调用（两种情况二选一）：
sampler.layout(nowMs, { event: eventId, kind: 'refused', reason: 'no-space' });
// sampler.layout(nowMs, { event: eventId, kind: 'merged', label: labelId, generation });
// 绘制后，只有采到这一帧才调用传入的函数。
sampler.sample(nowMs, () => ({ targets, labels, blockers,
  cursor: { event: activeId, elapsedMs, paused, speed, reducedMotion } }));
// 确认覆盖结束才传 complete:true；异常中断则用 stop()。
const track = { id, mode, scene, outcome, expected, ...sampler.stop({ complete: true }) };
```

每次从池中重新取出同名标签时递增 `generation`，延续同一实例不变。只为暂停时应定格的标签设 `freezeOnPause:true`，菜单不必跟随。`cursor.skipped` 可填本次显式跳过的事件 ID 数组。轨迹毫秒与录像时钟不同；只在录制中于 `originMs` 同时读取 `playEvidence.timestamp()` 并传 `anchorMs`，且交接匹配该侧回执时，才给范围内的 `recordingMs` 作为复看提示，不代表编码精确帧。

`layout` 保留实际决定；已采到的事件仍归 `sampled`，无样本时区分明确拒绝 `refused`、明确并入 `merged`、完整范围未采到 `missed` 及证据不足 `uncovered`。截断轨迹的未采到项仍是 `uncovered`，即便记录过布局尝试。不要把同一笔合并与其后出现的数字加两遍。看 `sampling` 的跳采和间隔、`interruption`，以及静止游标下应定格实例的 `risks.pausedMotion`、`risks.pausedExit`，再与无观察点对照。用 `node tests/projectionCapture.mjs` 从 Canvas 夹具正常入口比较开关采样的结果、帧间隔与采集耗时；投影外框不证明最终像素或真人理解。

### 固定打法与看局面换手

每个 `sample` 是一次独立起点调查；在其每个局面内从相同选前状态重放所有候选操作。下面是格式示例。`visible` **不是**种子或幕后局面 ID，而是当时允许玩家区分局面的线索。

```json
{
  "build": "patrol-5", "objective": {"metric": "stamina", "direction": "max", "threshold": 1},
  "actions": ["left", "right"], "budget": 1,
  "samples": [{"id": "passes", "cohort": "exercise", "situations": [
    {"id": "north", "visible": "hawk/fox", "start": "north-7-after-scout", "results": [
      {"action": "left", "start": "north-7-after-scout", "cost": 1, "value": 0},
      {"action": "right", "start": "north-7-after-scout", "cost": 1, "value": 1}]},
    {"id": "south", "visible": "fox/hawk", "start": "south-8-after-scout", "results": [
      {"action": "left", "start": "south-8-after-scout", "cost": 1, "value": 1},
      {"action": "right", "start": "south-8-after-scout", "cost": 1, "value": 0}]}
  ]}]
}
```

1. **定目标和投入。** `max` 为不小于阈值，`min` 为不大于阈值。每局面独立限额 `budget`，`cost` 为可比较的非负投入；不能把不继承的数值当下一局资源。各分支 `start` 从真实前缀、资源、规则及随机条件独立取得，不能把声明机械抄给每格。超支列出但不参选；缺格、起点不符、预算内候选不足等保留原因，不能拿不完整矩阵报换手增益。
2. **查同成本通解。** `common` 列所有局面都达标的预算内固定操作及最大、合计成本；`cheapestCost` 是其中最低的最大单次成本。逐项与原两招核价。`reversals` 是两招在不同局面里优劣互换的证据；`threshold` 另标是否连达标结果也反转。第三招可能两处都赢。没找到共同解只限已测范围。
3. **比较三种信息条件。** `fixed` 所有局面同招，`visible` 同一条可见线索只能用同一招，`oracle` 事后每局面单选。已知无法区分填相同字符串，没采到线索用 `null`，此时不给可见策略。三种都按等权局面先最多达标、再优化合计值、再最少总耗，完全平手按动作声明顺序。看 `choices` 逐项复查。`gain.met` 是相对固定多达标几次，`gain.value` 为按目标方向计算的原值改善（可为负）。这是样本内能达到的上限，不是已学习的策略、发现率或偏好。
4. **保留分母。** 未抵达填 `situations:[]` 和非空 `reason`。`cohorts` 按 `cohort` 分列开局、抵达、不可比、可比、共同解、反转、线索已知可比和有换手收益的次数。精选和新开局、不同查找范围或观察条件分别标组；不同动作集、预算、指标或版本分文件。不要跨样本把同名队伍当同一策略。
5. **补救另算。** 可选 `sample.recovery` 包含 `keep`、`switch`、可选 `bypass`。每支都给字符串 `failure,loss,aid,usage,action`（同一次失败、损失、援助和用法各自的身份）、实际 `cost`，以及 `won,advanced`（布尔或 `null`）。只对照前两支，条件要一致、动作要不同。原手再败而换手赢并推进才是 `recovered:true`；绕行 `won:null`，抵达不算再战获胜。控制不全不归因。

**结果不变时是否更省？** 全部 `cost` 和 `budget` 必须是同一单位，可在顶层标 `costUnit`（如 `moves`），单格若也声明，必须与顶层一致。没有显式名称时仍按本次预算单位比较。`visible.gain.cost`、`oracle.gain.cost` 是固定总耗减该策略总耗，正为节省、负为多花。`gain.kind` 按优先级区分 `met` 多达标、`value` 同达标数但改善总值、`cost` 前两项相同而省投入、`none` 无差。两路都过、由两次换位省到一次，算 `cost` 而不是多胜。`cohorts[].withVisibleCostSaving` 只计这种同目标省投入，分母看 `visibleComparable`。不改变原择优顺序，也不把局部节省推成全局资源收益。没有公平基准时增益为 `null`。

《潮汐邮局》实操给出早晚两班、三种操作的发运量。`tide-3.json` 和 `tide-5.json` 只变交信目标；`control` 是仅给已发运量的信息对照，不是第二次试玩。另用 `npx vitest run tests/diagnosticPlayback.test.mjs` 从《北坡巡线》规则复算侦察前后的信息差，并查暂停、加速时的提示覆盖。练习录像、投影模拟和[盲视复核](#盲视动态多模态体检blind-motion-strip-critic)三者分开。

## 手动试玩

先取得玩家同意。仅在独立的临时浏览器里操作。工具会保存游戏标签页的画面、声音、按键代码、指针坐标及部分目标控件标识。不要在该页输入私人信息。无需麦克风或桌面权限。若浏览器无法自动选中游戏标签页，请只选择当前标签页并分享标签页音频。

```bash
node scripts/play-evidence/index.mjs record --scenario outpost-opening --seed 101 --seconds 45 --feedback
```

终端显示“录制中”后再操作。按 F8 提前结束，或等到时限，默认 30 秒，可设 1 至 120 秒。保持游戏页可见，勿刷新或关窗。`--feedback` 可省略。启用后，录制结束再在交互终端输入一行玩家自述，回车跳过。自述单独保存在 `feedback.json`，不出现在对照页，也不参与规则重建。自动模式拒绝该选项。手动模式只表明本工具没有发送自动玩法输入，不能证明操作者身份或偏好。

## 起点与自动操作

`--scenario` 和 `--seed` 可分别省略，使用开发会话默认值。`--start` 与这两项互斥。可传另一次的 `start.json`、结束时的 `replay.json`，或[控制台从快照分叉后导出的回放](AI_GAME_TOOLS.md)。恢复通过实机的 `replay.run` 校验。起点需要带 `configHash`。起点之前的动作保留在回放中，不会再次播放历史音效和动画。局外档案、焦点、视角、未记录的动效等不一定随规则状态恢复。

`--auto` 除示例名外也接受 UTF-8 JSON 文件。每步含非负整数 `waitMs` 和一个操作。`click` 填写 `data-testid`，`press`、`down`、`up` 采用 Playwright 键名。`down` 后保持按住，同键再次 `down` 会产生 `repeat`，`up` 松开。全部计划等待和条件超时上限合计不超过 60 秒，最后一步后额外录制约 0.9 秒。自定义例子可保存为 `actions.json`。

```json
[
  { "waitMs": 500, "click": "btn-open-merchant" },
  { "waitMs": 500, "click": "btn-open-modal" },
  { "waitMs": 500, "press": "Escape" },
  { "waitMs": 500, "click": "btn-settle" }
]
```

```bash
node scripts/play-evidence/index.mjs record --auto actions.json
```

重跑自动操作可用 `--start 上次目录/start.json --auto 上次目录/timeline.json`。每次都会真实操作，实际事件时间可能不同。重建确定性规则时用 `node scripts/game-kit.mjs replay run --game p1-2d-outpost --record 本次目录/replay.json`。

仓内其他项目可指定 `--game 目录名`，从 `games/` 或 `experiments/` 里的 Vite 项目启动。默认开发页 `?gameKitDev=1` 已接入 `createLiveBridge` 且初始暂停，并注册同名回放适配器。仓外项目见[仓外试玩与改版复查](#仓外试玩与改版复查)。可先用 `node scripts/game-kit.mjs inspect --game p1-2d-outpost` 查看场景。内置两条脚本针对远征开局和种子 101。

## 连续输入与条件触发

默认桌面视口 `1280x720`，可用 `--viewport 800x450 --dpr 1` 设定 CSS 像素尺寸和设备像素比。坐标原点在视口左上角，向右、向下为正。`move` 发往一个采样点，连续写多步即可控制路线和速度。`mouseDown`、`mouseUp` 作用于当前位置，按钮可用 `left`、`middle` 或 `right`，一次按住一个。以下是测试场地的一次早松手。

```json
[
  { "waitMs": 55, "move": { "x": 80, "y": 220 } },
  { "waitMs": 50, "mouseDown": "left" },
  { "waitMs": 55, "move": { "x": 160, "y": 220 } },
  { "when": { "testId": "status", "text": "dragging", "timeoutMs": 500 }, "waitMs": 400, "offsetMs": -350, "mouseUp": "left" }
]
```

- 每步从上一步完成后开始。可选 `when` 先等待指定 `data-testid` 的控件可见且与视口相交。提供 `text` 时还需与控件 `innerText` 去掉首尾空白后完全一致。请用唯一标识。只读取页面，不接受脚本表达式或写入状态。`timeoutMs` 必须是正整数。超时停止后续操作，保留失败步骤、条件与已录内容。
- 在条件满足时或无条件的该步开始时，再等待 `waitMs + offsetMs` 毫秒，结果不能为负。`offsetMs` 是可选的有符号整数。把示例的 `-350` 改为 `350`，计划等待从 50 变为 750 毫秒。每步耗时含浏览器调度和控件就绪等待，实收以 `inputs` 为准。
- `{"waitMs":0,"blur":true}` 切到临时空白页。下一步用 `{"waitMs":100,"focus":true}` 切回并清理按住的输入。`{"waitMs":0,"reset":true}` 可单独清理，取消触点、松开鼠标和按键，游戏历史不变。鼠标松开仍可能触发点击。检查游戏是否在失焦时取消拖动、忽略旧释放，并能再次操作。
- 触控脚本自动启用 Chromium 模拟触控。也可指定 `--touch`。示例中两指分别用固定 `id` 标记。每次移动提供整组触点，`touchEnd` 同时松开，`touchCancel` 同时取消。浏览器实际分配的 `pointerId` 见时间线。页面原有的滚动、缩放或 `touch-action` 仍可能影响事件。模拟触控和桌面录制都不能替代真机验证。

```json
[
  { "waitMs": 80, "touchStart": [{ "id": 1, "x": 80, "y": 210 }, { "id": 2, "x": 130, "y": 220 }] },
  { "waitMs": 50, "touchMove": [{ "id": 1, "x": 160, "y": 210 }, { "id": 2, "x": 210, "y": 220 }] },
  { "waitMs": 50, "touchCancel": true }
]
```

重用 `timeline.json` 会沿用视口、像素比和触控配置，命令行指定的值优先。跨设备比较时单独核对两侧条件。对照页列出自动移动的实收坐标、按住状态和计划时间。手动移动的完整轨迹保留在原始时间线。

### 独立复验

运行 `node tests/playEvidenceCapture.mjs`。测试场地使用真实 Canvas 控件和开发桥，视口为 800 × 450。拖动圆盘绕墙，松手后按蓄力时间向右滑行。命令在 `test-results/play-evidence/gestures-*` 保存同一起点的早松与晚松、直线与弧线、失焦恢复与模拟双指取消恢复，以及预期失败的条件超时。对照页在对应的成对子目录中。每次用场地自己的规则检查回放，`verified.json` 留存重建结果。此场地只用于录制工具验收，未注册为产品游戏。场地没有音效，声音警告照常保留。

## 多画像试玩、评审与版本比较

使用 `node scripts/play-evidence/persona-panel.mjs --help` 查看参数。下例中的 `PANEL` 取 `init` 返回的 `panelDir`。`--build`、`--platform`、`--scenario`、`--seed`、`--model`、`--prompt` 是本次实验的条件声明。先核实游戏按这些条件启动。`live` 不向游戏注入种子、改存档或检查源码，无法确认的条件留为 `unknown`，此类报告不能进入跨轮研究。`--exclude` 可指向「域 ID → 不适用理由」JSON。未排除但暂时没看到的系统记 `uncovered`。

```sh
node scripts/play-evidence/persona-panel.mjs init --genre cozy-companion --preset standard --build v1 --platform Edge --scenario opening --seed 101 --model local-agent-v1 --prompt explore-v1
node scripts/play-evidence/persona-panel.mjs live PANEL --url http://127.0.0.1:5173/ --round 1 --budget 40 --guide guide.json
```

### 选择日常复测或里程碑

`--mode` 在初始化时锁定任务规模，不等于过去按阵容抽样的 `--preset`。旧批次仍可按原协议操作。独立模式需要 `--model`，不与共享素材混用。改动前后使用不同批次，保留旧结果。

| 入口 | 默认规模 | 适合回答 |
| --- | --- | --- |
| `init --mode quick` | 3 位，每位最多 8 步，仅初见 | 入口、首屏、第一次尝试；不传引导 |
| `init --mode focused --focus "首购"` | 默认 3 位，可选 2–4 位，默认每阶段 20 步 | 指定体验路径；`--focus` 不下发给试玩者 |
| `init --mode full` | 标准 6 位，默认每阶段 30 步 | 里程碑；需要补测时给 `live` 传 `--guide` |
| `regress --plan FILE` | 无画像、无模型 | 确定性界面回归，用实际可见结果核对，不评体验 |

独立模式在 `init` 用 `--personas id1,id2,...` 精确选人，`--budget` 限定每阶段输入，`--concurrency` 限并发（默认最多 3 个），`--view raw|grid|zoom` 选择原图、50 像素网格或网格加两倍显示。后两者只处理截图副本，输入始终按原视口坐标，报告和评审保留原图。各模式均可主动结束；专项达到目标后核对结果再停。只要看几个动作就不用跑到用完预算。局部报告不展示整作推荐分布。

```powershell
$t = 'scripts/play-evidence/persona-panel.mjs'
$model = 'magpie/shiyue-7/gpt-6.3-astra-oneai'
$p = node $t init --mode quick --genre cozy-companion --personas first-time-novice,gardener-cozy-wanderer,architect-optimizer --build v1 --platform Edge --scenario opening --seed 101 --model $model --prompt neutral-1 | ConvertFrom-Json
$p.panelDir
```

**分档宿主**。只选本机已获许可且支持相应档位的模型。`init` 本身不会唤起模型。独立模式默认请求 `play:low`、`review:medium`、`analysis:high`。可在 `init` 用 `--roles FILE` 覆盖指定角色，例如 `{"play":{"model":"magpie/shiyue-7/gpt-6.3-astra-oneai","effort":"medium"}}`；试玩模型 ID 必须与 `--model` 相同。策略专项可把试玩升至中档。不要在同一对照中途换档。

在具有 `agent` 的 omp JavaScript Eval 中，用上一步目录、真实本机地址及允许的模型运行。每个阶段可以单独调用；不要再为同一轮重复执行 CLI。首次看操作只跑 `play`，需要量化反馈再跑 `review` 和 `analysis`。

```js
const {runHostedStage} = await import(new URL('./scripts/play-evidence/persona-host.mjs', Bun.pathToFileURL(process.cwd() + '/')).href);
const batch = {launch: agent, models: ['magpie/shiyue-7/gpt-6.3-astra-oneai'], panelDir: panelPath};
const play = await runHostedStage({...batch, role:'play', url:'http://127.0.0.1:5173/'});
const reviews = await runHostedStage({...batch, role:'review', phase:'blind'});
const analysis = await runHostedStage({...batch, role:'analysis', phase:'blind'});
```

`panelPath` 是这里事先设定的**目录**字符串（用初始化结果的 `panelDir`，不是 `panel.json`）。`guide`、`fork` 为可选文件路径，`round` 默认为 1。宿主按每个独立邮箱单独调用 `launch(prompt,{model:'模型ID:档位'})`，不允许静默替换。若工作区不允许某档，应另开批次。控制器报告档位不等于服务商证明：内置桥记录成功请求的选择器，不能检测上游隐式限档，不能推断计费。比速度先固定并发、画面转述链路及场景，比较同版本的整轮时间、动作机会和误判，不把不同档位当版本收益。

**自带控制器**。不使用内置宿主时，下列命令分别接收可信本机 Node 控制器（不指定控制器时等待独立目录交接）。`?gameKitDev=1` 只用于显式启用开发桥、初始暂停的游戏：工具会检查状态并恢复运行，不注入进度或试玩输入。普通游戏使用正常入口。

```powershell
node $t live $p.panelDir --url http://127.0.0.1:5173/ --controller host.mjs
node $t review $p.panelDir --phase blind --controller host.mjs
node $t analyze $p.panelDir --phase blind --controller host.mjs
```

- 每条分档请求有 `role` 和 `requested:{model,effort}`。控制器回复同一 `requestId` 和 `runtime:{model,effort}`，缺失或不符即拒绝。可选 `usage:{inputTokens,outputTokens,costUsd}` 只报本次增量，不报累计；未上报的字段留空。工具不要求密钥，不自行请求外部服务。
- 试玩和旧式交接的逐帧格式见下节。新 `persona-client.mjs` 的 `mailbox(dir,actual)` 提供 `next()` 读请求、`step(body,usage)` 交一个动作并等待下一帧、`send(body,usage)` 提交末帧或评审。收到下一手超时只重读 `next()`，不要重发。滚轮只传 `dx,dy`，定位先另发 `move`。
- `review` 只交自己的封存轨迹、前后帧、画像和量表，`result` 只填 `domains`、`facts`、`verdict` 和可选否决项，未填域保留缺证。分项可填一致的 `rootCause`，没有把握就不填。支持 `--persona ID` 补交，拒绝覆盖。手工交评语在顶层 `execution` 内记录 `runtime` 和可选 `usage`。
- `analyze` 先校验全员评语，再把汇总交给独立分析者。`result` 包含 `summary`、`adjudications`、`recommendations`。每个复核项为 `{personaId,sessionId,stepIndex,kind,reason}`，仅指向实际主动操作。`kind` 为 `correct`、`misclick`、`misread`、`unknown`；误差分母只含已判项。每条建议为 `{id,action,acceptance,counterexample}`，引用报告中已有任务。数组可空。分析结果与输入摘要一起保存，原证据改变须重做而非复用旧结论。
- `aggregate` 也能独立生成规则初筛，`feedback` 分为 `tasks`、`protect`、`preferences`、`collection`、`gaps`。按根因或归一化后的事实归并，不按关键词猜同义。命中争议步骤的整项反馈不进改版清单，原评分仍可回查。任务不是修改授权。`report.html` 可筛选并跳回原帧；没有分析的分档批次不能作为正式比较材料。

### 预登记专项判据和问题历史

优先从上一批报告选择稳定问题 ID，将以下格式的计划保存到本机。**在旧版和候选版各自初始化时都传 `--plan checks.json`**。不把检查目标、参考路线或旧评语发给试玩者。即使两个画像的自由描述不同，仍能以同一行为结果比较。

```json
{"issues":[
  {"id":"open-menu","kind":"fix","personaIds":["first-time-novice"],"criterion":"首次尝试建造后自行打开可操作面板，只出现入口菜单不算"},
  {"id":"pet-response","kind":"protect","personaIds":["gardener-cozy-wanderer"],"criterion":"首次主动摸宠后出现可辨认的回应，未展开全屏界面"}
]}
```

只有分析者收到 `checks`，逐条逐画像在 `result.assessments` 写 `{id,personaId,sessionId,stepIndex,passed,reason}`。按第一次符合条件的机会判断，`true/false` 需有同一步的实际观察和 `correct` 复核。没机会或无法归因时 `stepIndex`、`passed` 填 `null`，不删画像。程序检查引用与条件，不能自动证明语义或先后顺序，需回看原始输入。未预登记的精确脚本对照可把 `criterion` 换成 `stage,target,expectation,matchedExpectation` 四字段，按前三者首次完全一致的主动输入比较；无匹配视为未覆盖。

```sh
node scripts/play-evidence/persona-panel.mjs retest --before PANEL_A/trials/1-blind --after PANEL_B/trials/1-blind --plan checks.json --history issues.jsonl --out retest.json
```

同一问题历史只追加、重复记录去重。分别看 `resolved`（原失败已消失）、`persistent`（仍未达标）、`retained`（保持）、`regressed`（退步）、`recurred`（曾修复后复发）、`unverified`（不可判）。`comparable` 只表示条件匹配，不代表通过。`excluded` 单列预算、种子、视图、并发、模型、阶段、控制器、采集复用等冲突。阶段内走得更远可成为结果，不强制两边都完成同样的后续路径。看到修复也要复核 `protect`，确认没有破坏原有优点。

### 无模型脚本回归

`regress` 只访问本机，逐例新开隔离上下文。例：在 `tests/playEvidenceFixture/games/gesture-track` 启动仓内 Vite，以下 JSON 存为 `regression.json`，执行 `node scripts/play-evidence/persona-panel.mjs regress --url "http://127.0.0.1:5318/?gameKitDev=1" --plan regression.json --out test-results/gesture-check.json`。

```json
{"cases":[{"id":"落点","steps":[{"kind":"check","testId":"status","text":"ready"},{"kind":"click","x":100,"y":100},{"kind":"check","testId":"status","text":"landed"}]}]}
```

每例先检查可见 `data-testid` 的 `text`，再做物理输入，末步必须 `check`。`click` 可用坐标或可见控件的 `testId`。同一控件已检查且发生过主动输入后，可改用 `delta:-15`（同标签单整数）、`unchanged:true` 或 `hidden:true`。异步结算可显式 `wait`。报告与 `.frames/` 拒绝覆盖；任一失败退出码 1，保留实拍及后续用例。仅证明观测时的界面，不替代规则账本或无提示体验。

### 计时、误判与放置经济

`live` 输出 `durationMs` 是整次运行墙钟，包含浏览器启动、控制器交接和末帧确认，不含之后的评审与分析。`timing.captureSpanMs` 是本阶段最早开始到最晚采集结束的跨度，不累加并发轨迹。`response` 为应答间隔（不含用尽预算后的末帧），`inputGap` 只统计相邻主动输入，均非纯推理时长。`timing.usage` 分角色报告覆盖数和已知小计，缺失不等于零。

选用开发桥时，`init --clock clock.json` 可指定 `{"time":"elapsedMs","resource":"coins"}`，换成本作实际可读的游戏毫秒与资源字段。仅在控制器请求前后读两个数，不暂停、不发给试玩者。同一进度且时钟未倒退才统计，未知保留空。该观察窗口含读数开销，期间净变动不等于本人赚取。用 `--fork` 绑定同起点规则分叉，比较可买时点、扣款与等待。正式包没有开发桥时只报墙钟和可验证的独立规则结论，不用墙钟推算灵石。

### 控制器如何逐帧试玩

每个画像、每轮都有新的浏览器上下文和控制器进程。请给不同画像分配独立的代理上下文。初见只发当前截图、画像 ID、动机、动作条件、视口、剩余预算、轮次、阶段和计时。控制器按自己的偏好做决定。驱动限制最低反应时间、操作间隔和指针速度。阅读量、失误率、准度由控制器解释。参数属于实验设定。初见结束后封存，再在同一页面、同一控制器中发出 `guide.json` 的提示，例如 `{"星盘":"右键打开玩法界面，检查星盘。"}`。不传 `--guide` 就只跑初见。

默认在标准错误输出当前控制器目录 `PANEL/controllers/<画像>-<轮次>-<随机串>`。代理只读该目录的 `request.json` 和 `current.png`，把一条答复写到临时文件，完成后原子改名为 `response.json`。每步使用新的 `requestId`。也可以通过 `--controller 本地脚本.mjs` 运行可信 Node 程序，逐行读取标准输入的 JSON，请求内含 `pngBase64`。每帧向标准输出写一行 JSON，日志走标准错误。控制器有本机文件访问权，隔离协议不提供程序沙箱。默认单步超时 300 秒。

以下为同一次操作前后两次请求的答复示例。把示例 ID 换成各自当前请求的 ID。

```jsonl
{"requestId":"a","stage":"opening","action":{"kind":"click","x":400,"y":196},"target":"执行回合","expectation":"回合数增加"}
{"requestId":"b","previous":{"observation":"第 1 回合变为第 2 回合","matchedExpectation":true},"stopReason":"satisfied","reason":"已看懂首回合结算"}
```

- 每次输入前记录 `target`、`expectation` 与 `stage`。按实际经历使用 `opening`、`reward`、`choice`、`growth`、`repetition`、`return` 或 `unknown`。`return` 是代理报告的阶段，需另核对真实离开、返回和存档恢复。轮次重新开局。
- 从第二帧开始，可用 `previous` 描述上一步结果。无法归因时省略 `matchedExpectation`。等待、移动与主动操作分列。动画和规则步数变化不能直接当作有效输入。等待和移动也消耗输入预算。
- 可选择 `voluntary`（主动放弃）、`satisfied`、`prompted`、`unknown` 并给出 `reason`。预算耗尽时末帧只能回复 `requestId` 和可选的 `previous`。超时、无效答复或采集中断保留故障，禁止作为主动弃玩入分。

### 复核、评分与共享录像

独立试玩的材料分在 `PANEL/trials/1-blind/` 和 `PANEL/trials/1-guided/`。只有该阶段封存后才给评审员看自己的 `briefs/<画像>.md`、完整时间线和 `packets/<画像>.json`。将包内 `reviewTemplate` 填写后保存至本阶段的 `reviews/<画像>.json`。保留系统填入的时长、会话、阶段、封存摘要和停止信息。录制时长包括代理等待和决策耗时，不能视为真人反应时长。

- 分开写 `fact`、`summary`、`preference`。同一问题跨域可填相同 `rootCause`。`observed` 表示看到，`operated` 需直接引用 `steps[n].evidence` 中的主动操作，`verified` 还需同一步的预期、观察和是否吻合。可在 `uncovered` 下保留已看到或操作的证据与未评分原因。否决须按画像条款提交操作、反例与复核理由。
- `evidence[].sessionId` 标识采集，取 `reviewTemplate.captureSessionId`。录像引用使用 `timestamp` 或 `audio-envelope` 和 `t:1200ms` 等时间点。听感分要求已核验的音频信号，仍需实际听过对应录音。独立截图本身没有声轨。引用校验不能判断文字是否准确描述了画面。
- 只看已有素材时，另建批次使用 `attach-run PANEL --persona ID --playtest-record FILE` 或 `--run-dir DIR` 挂载有清单的录制。也可在 `init` 传 `--run-dir DIR` 给整个阵容。共享素材的 `packets/` 和 `reviews/` 位于批次根目录，评审会话与采集会话分开。旧批次只能 `validate`，重新评审请新建批次挂载原件。

```sh
node scripts/play-evidence/persona-panel.mjs validate PANEL --phase blind --round 1
node scripts/play-evidence/persona-panel.mjs aggregate PANEL --phase blind --round 1
node scripts/play-evidence/persona-panel.mjs aggregate PANEL --phase guided --round 1
```

共享评审省略 `--phase`。打开对应目录的 `report.html`，点击分档查看操作前、操作后与下一帧。报告依赖原始素材，请保留相对路径。`valid` 表示有可用评语且没有校验错误，缺席看 `rosterMissing`，完整度看 `complete`。轨迹按采集内容去重。不同采集出现相同主动输入序列时另作提示。

### 检查关键选择

从可信本地项目读取实际规则，输出到新文件。适配器协议可参考 [myupgame-fork.mjs](../scripts/play-evidence/myupgame-fork.mjs)。

```sh
node scripts/play-evidence/persona-panel.mjs fork --adapter scripts/play-evidence/myupgame-fork.mjs --project-dir E:/myupgame --build 0.1.0-c2 --platform rules --scenario opening_realm --seed 101 --out test-results/persona-panels/fork-101.json
```

默认搜索 180 秒内第一次两项都可买的进度，再从未消费的路线推进 120 秒。每个起点分别只买其一或等待 60 秒，另测一有钱就补买另一项的顺序差。`netYield` 含成本，`vsIdle` 是相对等待的余额差。未成交的分支无收益结论。`verified` 要求两个可达起点的购买回执、扣款、等级与对照均可核对。

上述命令只做规则对照。要用于经济评分，`--build`、`--platform`、`--scenario`、`--seed` 须与实测批次相同，并核对实际规则版本。`validate` 与 `aggregate` 均传 `--fork FILE`。经济项须引用 `choice` 阶段观察到购买成功的操作、`{"sessionId":"采集ID","kind":"metric","ref":"fork"}`，填写 `reach: "verified"`、`choice`（分支 ID）及 `forkDigest`（报告 `sha256`）。评审员需回看成交前后帧，确认所购项目对应分支。仅有价格界面时可评可读性，经济后果留空。

### 重复、版本比较与真人预测

```sh
node scripts/play-evidence/persona-panel.mjs repeat PANEL/trials/1-blind PANEL/trials/2-blind --out repeat.json
node scripts/play-evidence/persona-panel.mjs compare --before PANEL_A/trials/1-blind --after PANEL_B/trials/1-blind --out compare.json
node scripts/play-evidence/persona-panel.mjs freeze PANEL predictions.json
node scripts/play-evidence/persona-panel.mjs reveal PANEL observations.json --digest SAVED_SHA256
```

重复使用 `live --round 2` 等新轮次，逐轮独立评审。`repeat` 和 `compare` 接收报告目录或 `report.json`。仅比较阵容齐全、条件明确、轨迹独立、阶段和覆盖口径相同的模拟报告。不同画像参数、控制器、浏览器、预算或提示分组处理。前后版按种子、轮次配对，未配对与重复样本看 `excluded`。分档、预期匹配率、回退、保留优点及等权、预设权重、逐个剔除后的方向翻转分开读。

真人对照文件见[合成样例](../tests/personaStudy.test.mjs)。在观察前锁定 `conditions`、适用人群 `scope`、留出标记 `heldOut`、普通代理提示版本 `baselinePrompt`、判据 `targets`、两方逐人 `predictions`。题型支持发现、首次选择、恢复、严重问题与版本偏好。将 `freeze` 返回的摘要独立保存。经同意后只记录随机代号、同意和无提示观察时间及预先约定的结果，来源用 `human-playtest`。测试样例用 `synthetic-fixture`。不得写真实身份、联系方式或无关行为。`reveal` 核对摘要、条件与时序，单列弃答、未知与缺席，仅在双方都有判断的同一批样本上比较增益。文件摘要不能证明同意真实有效。结果保留 `uncalibrated`，未经独立验证不得外推市场推荐率或留存。

## 证据边界

| 文件 | 可核对的内容 |
| --- | --- |
| `manifest.json` | 游戏、来源 `auto` 或 `manual`、录制时间、文件校验值、资源摘要、声音状态、页面异常与缺失警告 |
| `start.json` | 录制前从实机导出的规则起点，含版本、场景、种子、参数、状态与历史 |
| `play.webm` | 当前标签页的实际画面与音频，包含游戏的 Web Audio 输出。设备静音、音量和玩家感受需另查 |
| `timeline.json` | `inputs` 是浏览器收到的可信事件，包含自动操作产生的事件。`script` 只在自动模式保存。`observations` 记录首次读到的规则动作截止序号 `throughStep`，从 1 开始。`peak` 和 `audioPeaks` 来自音频解码 |
| `replay.json` | 暂停后导出的完整动作和检查点，含自动结算确认等规则动作 |

`timeline.json` 中的 `device` 记录浏览器通道和版本、无头模式、视口、屏幕尺寸、坐标基准、设备像素比、触控模拟、报告的最大触点数及视频轨道帧率设置。`timing` 说明计时基准。`ms` 以调用 `MediaRecorder.start` 前的 `performance.now()` 为零点，四舍五入到毫秒。`inputs` 保留指针类型、标识、按钮位图 `buttons`、键码、重复标记和当前按住的 `heldKeys`（空时省略）。窗口失焦时清空按键记录。

`delivery` 记录本次开发页实际响应且能映射到工作区的资源路径和 SHA-256。它能发现 CSS、字体、图集、主题或脚本在两次录制之间变化，也会把未能映射、服务工作线程和非 200 响应标为未核实。当前实现的 `kind` 是 `vite-dev`，所以它证明的是开发服务器实际加载的资源。正式静态包尚未纳入同一录制命令，不能把开发页证据当成发行包证据。

自动模式的 `schedule` 按脚本从 1 编号，依次记录开始、条件满足、计划、准备发出和完成时间 `startedMs`、`matchedMs`、`plannedMs`、`armedMs`、`finishedMs`。未到达的阶段没有对应时间，失败保留 `error`。`inputs[].step` 标记事件在执行哪一步时收到。一条命令可能收到多条或零条事件，浏览器也可能合并或延迟事件。仅有计划不能证明游戏收到了操作。

输入后读取回放（连续移动和滚轮除外），另每 200 毫秒采样，结束时补读。同一批动作共用观察时间。视频由浏览器独立打时间戳，首帧、编码延迟和音频缓冲会带来偏差。可复查先后和大致间隔。精确输入延迟或节拍同步还需在输入、规则步、呈现和声音侧分别取时并核对精度。浏览器低速播放也可能静音，检查原声请用原速。

- `signal` 表示录到音频包且解码峰值大于 0.0001。`near-silent` 表示有声轨但接近静音。`missing` 表示缺声轨或音频包。`unverified` 表示解码未验证。后三项保留警告，不能据此判断玩家已听到声音。
- 对照会检查文件完整性、起点历史及当前规则回放。游戏或内容版本不符、参数哈希失配可见 `VERSION_MISMATCH`。两次起点的场景、种子、状态、参数、历史或合成来源不同会拒绝对照。普通起点经回放恢复后可与原起点对照。复制同一份录制、页面出错或自动操作中断均不能作有效对照。出错或中断的录制也不能生成盲审包。
- 返回码 0 表示命令完成，仍需看 `warnings`。录制期间出现页面异常、操作失败或条件超时时保留可用文件并返回 1。`compare` 在资源发生变化、资源未核实或缺少已核实的终态检查点时保留历史对照页并返回 1。命令失败返回 2。缺文件、校验值不符或无法索引视频时请保留原目录，重新录制。没有 `manifest.json` 的目录不算完成。校验值用于发现改动，不能鉴定来源。
