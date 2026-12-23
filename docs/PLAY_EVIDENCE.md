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
