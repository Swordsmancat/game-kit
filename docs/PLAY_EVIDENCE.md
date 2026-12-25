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

`record` 输出 JSON，`dir` 是本次目录。`compare` 接受两个录制目录，`file` 是离线对照页。也可用 Edge 直接打开该页。默认在 `test-results/play-evidence/` 下每次新建目录。用 `--out 路径` 改父目录。页面引用原视频，搬动目录后可重新生成。

- 点击时间轴、音量图或一条输入、规则动作跳转。可听 A、听 B 或静音。速度支持原速、半速和四分之一速。
- 上一帧、下一帧按两条 WebM 实际视频帧的时间并集移动。静态画面可能数百毫秒没有新帧。一侧停留在原画面很常见。
- 画面下的音量图每 20 毫秒取解码后的各声道绝对峰值，纵向按平方根显示。先定位声音，再对照画面和规则。展开底部面板可看当前适配器按回放重建的终态。

## 核对录制版本与当前资源

`record` 在访问页面前开始跟踪这个临时浏览器实际收到的同源本地响应。`manifest.json` 的 `delivery` 给出类型、总体 SHA-256、文件数和未核实请求数。`timeline.json` 的 `delivery.resources` 按仓库相对路径列出当时的磁盘内容摘要 `sourceSha256` 和实际响应体摘要 `responses`。同一个文件可能同时返回脚本与资源本体。清单不保存响应正文、请求头、地址参数或 Vite 热更新令牌。游戏的 HTML、脚本、主题、外链样式、下载字体、图集数据和纹理随实际加载计入。内联样式和嵌入的图片随所在文件计入。

**检查只改 CSS 的情况**。保留上面的两次录制，在原工作区改动已经加载的样式后，直接再比较原目录。远征的样式内联在 `games/p1-2d-outpost/index.html`，修改该页颜色也能检查。工具不会改写原目录。

```powershell
$again = node $tool compare $a.dir $b.dir | ConvertFrom-Json
$again.delivery | ConvertTo-Json -Depth 6
```

- `recorded` 比较两段录制。`same` 需要完整且相同的本地文件和响应摘要。两侧共同文件的摘要不同为 `changed`，查 `changed` 路径。仅加载范围不同、没有身份信息或取证不全为 `unverified`。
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

其他项目可指定 `--game 目录名`。项目需位于 `games/` 或 `experiments/`，能用 Vite 启动，开发页 `?gameKitDev=1` 已接入 `createLiveBridge` 且初始暂停，并注册同名回放适配器。可先用 `node scripts/game-kit.mjs inspect --game p1-2d-outpost` 查看场景。自定义脚本请使用目标项目的控件。内置两条脚本针对远征开局和种子 101。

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
