# 创作、验证与对照实验

目标是让模型根据玩家体验选择设计方法，保留工程边界、用户决定和能推翻判断的证据。适用于日常创作及框架工具开发。复现已有研究时按该研究锁定的版本和协议执行。

项目规则、知识检索与框架工具的后续建设见[从玩法构思到实机验收的优化计划](DESIGN_OPTIMIZATION_PLAN.md)。文中的拟议能力按实施进度启用，日常创作仍按本页和当前技能执行。

## P0　先解除日常创作与实验格式的绑定

1. **项目规则**只常驻工程不变量、实机取证、资产授权、验收入口和项目决策来源。把原型数量、制作顺序、插件组合与人工评审时点交给具体项目。需要复现时查 [V2 制作流程](CEILING_UPGRADE_V2_BLUEPRINT.md)。
2. **技能**以[日常创作](../.agents/skills/game-design/references/design-generation.md#日常创作)为默认。核心玩法开放时，先写出并排除默认做法，每个候选换掉一条默认关系，做成小玩具由用户挑，再在同一款上连续做深。文字阶段不排名次，玩具不能省掉决定玩法的空间或规则。按 **Fun-First → Balance-Second** 走四阶段（3 个人工试玩闸门：挑玩具、确认做深、整章试玩），并用 **Pivot-or-Polish 分流阀**防止在平庸内核上无效微调。历史三卡协议已归档至[历史实验协议](../.agents/skills/game-design/references/legacy-protocols.md)。用户已定方向直接深化，指定数量或人工纸面选案时依约执行。
3. **交付**按授权和合适的媒介完成。完整策划卡、三格图、独立审稿和实验排名按约定启用。制作后[实机验收](../.agents/skills/game-design/references/playtesting-critique.md#可玩版本验收)，固定挑战关逐关保留合法通关输入，另查失误恢复与胜败推进。无胜负作品检查表达差异和收尾。设计稿中的预期保留为待测。
4. **协议隔离**。保留 [V3](CEILING_UPGRADE_V3_BLUEPRINT.md)、[V3.1](CEILING_UPGRADE_V3_1_BLUEPRINT.md)、[V3.2](CEILING_UPGRADE_V3_2_BLUEPRINT.md)、[V3.3](CEILING_UPGRADE_V3_3_BLUEPRINT.md)、[V3.4](CEILING_UPGRADE_V3_4_BLUEPRINT.md) 的题目、版本、预筛、操作记录、评审和历史结论。自动选案不代表人工认可。新研究独立登记。

验收时用单键动作、无输赢创作、已定方案、跨品类创作和严格三卡复现分别检查。前四者可以直接选合适媒介，严格实验仍能抓住错误。证据要求不因流程变短而降低。

### 参考系统与首版取舍

希望吸收一套已有规则时，从[参考资料中的选择](../.agents/skills/game-design/references/design-core.md#从参考系统做出本作)起步。分清用户要保留的体验、参考配置、推测和本作的原创解法。手感可试一次。成长、构筑或经营依赖多次投入时，首版就算到[下一次机会](../.agents/skills/game-design/references/numerical-design.md#首版就算到下一次机会)。先做一次有代价的选择，追到它改变下一次决定或让人享用成果。选定题材无需重开海选。例题见[远征的两种降价](PLAY_EVIDENCE.md#投入赶得上下一次机会吗)。

### 成型以后到底变了什么

整作问题先用[整局研究与反例搜索](PLAY_EVIDENCE.md#整局研究与反例搜索)。从正常入口追到第一次换手，再用可达的特设起点查同样获胜却过程相反的两局。先锁定怎样的观察会让人改主意，判断模式转向时分别验证规则结果、看得懂和愿意继续。

用 [Fun Lab 六项玩法体验实验](PLAY_EVIDENCE.md#fun-lab六项玩法体验实验)把正常流程的机会与指定构筑的对照分开。`node tests/funLabExercise.mjs` 可跑破礁换序和《潮汐邮局》实机三阶段采样。先复看变化最大的实际作用与一次没兑现的机会，再问玩家哪一处值得留下；不要从脚本表现推出满意度。
### 从一次操作检验设计与美术

[潮汐邮局](../.agents/skills/game-design/examples/tide-post.html)是可离线打开的教学例题，随 `game-design` 同步。两班开局已发运量相同。先不展开记录，看信堆在哪里，选一次增援；同班次改派或不增援，再换班复试。数字变化可用班次记录复算。原型用一套画面呈现两种库存，不是另一套正式游戏规则，也不是玩家是否喜欢的证据。

制作时先用[两种局面](../.agents/skills/game-design/references/level-onboarding.md#从一处选择做出第二种局面)试选择，再用[同一镜头](../.agents/skills/game-design/references/art-direction.md#用一段操作定画面)验操作前后的可见线索。按[素材工艺](../tools/asset-pipelines/README.md)准备原画，UI、角色和特效可以分开选。已有游戏保留其明确选择。

再用同一班次记录练[共同解与败后恢复](../.agents/skills/game-design/references/playtesting-critique.md#换手能赢还是值得看局面换手)：只改达标目标，看原先的换手是否仍有必要。实际演练与纸面重试题分列，不把没到场的局删掉。

在仓内用 `node tests/diagnosticExercises.mjs` 从 Edge 实点早晚两班和下方的双炉练习。先查[固定打法与看局面换手](PLAY_EVIDENCE.md#固定打法与看局面换手)：只看已发运量时，有没有把事后知道的班次信息偷带入选择？再按[逐帧几何](PLAY_EVIDENCE.md#目标事件与逐帧几何)对照盘边与满屏出货：同一输入能保住炉子，不代表裂口同样好认。帧外框与实拍录像留在 `test-results/play-diagnostics/edge-*`。

### 观察离开后仍在变化的世界

离线打开[苇湾来信](../.agents/skills/game-design/examples/reed-bay.html)。先不看手册，试着把信送到自己选的一岸。换一次灯或风，再试一封；借线和不借线各走一遍。可以在交信后切到别处，回来只看巢、两埠与送达记录。页面不存档，重来或刷新会清空这次练习。已有练习[潮汐邮局](../.agents/skills/game-design/examples/tide-post.html)另负责上游和下游的产出对照。

制作者按疑点复核[停收或撤埠](../.agents/skills/game-design/references/economy-monetization.md#自动化卡住时)、[能否分清猜想](../.agents/skills/game-design/references/level-onboarding.md#自主探索)与[关系回响](../.agents/skills/game-design/references/narrative-multiplayer.md#世界记忆)。这不是桌面宿主或离线收益测试；验证玩家理解时，另用[无提示试玩](../.agents/skills/game-design/references/playtesting-critique.md#无提示试玩)，不要把这里的操作给参与者当题面。

### 分开看清、听出与做得到

在[双炉夜班](../.agents/skills/game-design/examples/twin-foundry.html)点「开炉」。横闩抬起后点开裂的炉，或按 A / D；两炉都好就不要停。先试一炉再开「对照台」。只切出货范围，按「原样回放」用刚才的方向和时刻重新判定，再只换混音。关掉出货可单看故障。若刚才按早了，切换预输入再回放。「同炉再试」则保留炉况让你重新操作。页面只在内存保留最近一次手动操作，不录音，不存档。

[视觉主次](../.agents/skills/game-design/references/art-direction.md#满屏时认得出谁还来得及做什么)看原速下的目标和边界，[声音调度](../.agents/skills/game-design/references/art-motion-audio.md#忙场里的声音调度)查有没有播出及是否被遮蔽，[输入容错](../.agents/skills/game-design/references/combat-feel.md#按了没反应还是替我做主了)看片刻之前的请求是否被接住。换右炉面盖还可练[批量返修](../.agents/skills/game-design/references/art-tech-review.md#用一次返修检验量产)。重试者知道裂在哪边，不能代替首次辨认。

### 题材、删减和生成能否改变做法

离线打开[借一湾风](../.agents/skills/game-design/examples/lantern-bend.html)。用方向键、滑动水面或点风钮，送两盏灯到图案相同的埠。四湾任选，不必先读两岸手记。玩家首见时不要给出风路；[制作者复验](plans/game-craft-distillation.md#河灯练习关卡取舍与反证)另列解法及边界。

- 先在「石桥」留下一串风，只换夜景看位置和余风。再到「移石」重走；只动了左岸一块石头，哪里第一次和预期不同？
- 打开「河图工坊」，看同一串风在每阵结束就收走靠岸灯时的结果。返回原局后可退一步试别的风。「查看本湾解法」另找最短路，区分旧解失效、风数不够和不可达。
- 送达后，工坊会列出同一串风还能解的其他入选河图和到岸顺序。选编号查看是否入选，按「放灯」自己重走。分开看[题材承诺](../.agents/skills/game-design/references/design-core.md#立项题材替玩家带来了什么)、[旧物件新用](../.agents/skills/game-design/references/systems-mechanics.md#让旧物件彼此有用)、[非线性与内容生成](../.agents/skills/game-design/references/level-onboarding.md#程序生成先保能玩再看有效变化)。练习不联网、不存档，筛选分布不代表玩家实际体验。

### 只移一石，挑出第二批河图

离线打开[借一湾风](../.agents/skills/game-design/examples/lantern-bend.html)，展开「河图工坊 → 局部重抽 · 选第二批」。首次打开取本湾开局。换湾后点「以本湾开局为底」才重取，半途灯位不会混入。编号图的「放灯」仍按原来的三至六阵筛选。改稿另在底图最短阵数与三阵中的较大者到六阵之间定两图的共同限额。

1. **先留一关换路题。** 从「石桥」选「只动 A1 石」，点 A3。虚线圈住旧石，印色标出新址。「重抽落点」在其余水格中换一个，完整 17 个落点始终可查，超预算与不可达也算。三阵稿选「换路练习」并「留入第二批」。再放宽到四阵，展开「逐阵重放与解法」，在旧解里选「左右上左」看哪条仍能过。详见[选关反例](../.agents/skills/game-design/references/level-onboarding.md#只重抽一层选第二批关卡)。
2. **再留一关练熟题。** 恢复三阵，选「只换景色」，改用途为「教学重复」再留入。另用「整图对照」选 48 号看同一输入为何会改变先后。每个比较只相对选定底图。空吹计费，双灯到岸即止。先看原串通关、提前通关、失效各多少。部分失效记部分重复，全能过但有提前或先后改变记同解异果。新增解按完整串另计。全部旧法失效且限内有解才记需要新解。换了路线也要查能否绕开想教的机关。
3. **交出谜面。** 选单可重看、移除或「试走」，在河面按「回选图」复查。选单留在内存，刷新前逐张复制「单图链接」保留。链接带河图版本、两份实际布局、景色、编号、改动、限额和用途，打开从空白风路开始，工坊与手记收起。跨机器需同版页面，离线路径不同可把 `?bend=` 起的部分接到本机地址。给首次试玩者只开谜面，操作记录与真人判断另验。

仓内安装 Playwright 和系统 Edge 后运行 `node tests/lanternBend.mjs`。脚本从页面实点四湾、对照、选关与重开，独立逐格推演双灯，在留出的 86、95、117 号各查四块石的全部落点，并各取一张新解图试走。桌面和 360 × 720 触摸模拟截图保存在 `test-results/lantern-bend/edge-*`。自动操作只能证明这些规则与入口的结果，无法替代真机和真人迁移测试。

### 商店里看到的那一手，重开后还能接着做吗

[雪线末班](../.agents/skills/game-design/examples/snowline.html)可离线打开。先尝试「一趟车能否同时让旅店亮灯、让天文台看星星？」再试只送信。操作台可以在中文、英语和阿拉伯语之间切换。货号和山上的位置不随书写方向改变。对比[短介和镜头](../.agents/skills/game-design/references/store-demo.md)与自己实际能做的事；给首次体验者时不要先交代取舍。

1. 发车前、到站未签和签收后，展开「随身车票」生成票文。**每次自行复制留存**，页面不自动保存，生成另一张会替换框内文字。重开后贴回，核票、取消或替换本局。读旧式票后再生成新版，比较能做的下一步。车票只表示一次行程的快照，重读早先的票就是回到过去，没有跨局账户或累计奖励。
2. 只改一个条件：把货号换成重复值、把版本改成未来版本，或在核票后改掉票文。确认原行程仍可继续。按[组合操作](../.agents/skills/game-design/references/playtesting-critique.md#组合操作与独立核账)核账。仓内有 Playwright 和系统 Edge 时，运行 `node .agents/skills/game-design/examples/snowline-qa.mjs` 看可复跑的界面用例，规则表独立于页面。
3. 按[语言与设备](../.agents/skills/game-design/references/art-ui.md#多语言与跨文化适配)检查窄屏、换手、长译文和焦点。按[发行判断](../.agents/skills/game-design/references/release-readiness.md)区分票文转换、宿主落盘、在线同步与正式包升级。练习只做第一件事；[框架发行记录](RELEASE_DELIVERY_RECORD.md)也不能替目标游戏放行。

### 预选的是哪一件，续玩的又是哪一局

以下两题沿用《雪线末班》的货号，分别演练，不读写车票或正式存档。仓内安装依赖后从根目录执行：

- **[北坡领物簿](../.agents/skills/game-design/examples/snowline-supply.html)** 可直接离线玩。预选灯油，查看镜片，点「盖章」或拖票落印；重开后改成明确预选镜片。换批会重开，依次试 2、3、4、6 件与英语长名。看[同屏与翻页](../.agents/skills/game-design/references/art-ui.md#拿走常驻说明还能不能查清再领)、[中断与核账](../.agents/skills/game-design/references/playtesting-critique.md#一张票从查看到兑现)。Node 22.18+、Playwright 和可录当前标签的系统 Edge 下运行 `node tests/snowlineSupply.mjs`。脚本只录隔离练习页的自动手势，在 `test-results/snowline-supply/edge-*` 输出窄屏截图及桌面手势的 `gestures.webm`、`gestures.json`。输入与可见账本不是游戏规则回放，触摸模拟不替代真机。
- **[北坡巡线](../.agents/skills/game-design/examples/snowline-patrol.ts)** 用 `npx vitest run tests/snowlineHistory.test.ts` 跑[旧票和历史战果](../tests/snowlineHistory.test.ts)。先问旧票能否读，再查当时看见的补给与守路者，最后从侦察前复算。对照同种子新局、单换掉落或阵位、只改战果、缺终点和错代际。见[三项结论的边界](../.agents/skills/game-design/references/release-readiness.md#读得进接得上算得回是三题)和[判断题 E124–128](../.agents/skills/game-design/evals/execution.md#操作与旧局回归题非真人证据)。

## P1　补足模型无法凭空推断的信息

5. **设计记忆**。按项目记录确认、否决、观察、提议及验证结果。每项附来源、范围和原因，修改用后续记录取代旧判断，保留历史。查询时自动整理当前有效决定、未解决问题和可复核证据。项目偏好不自动升级为全局偏好，行为统计不自动升级为用户决定。无记录时显式返回空结果。
6. **实机证据**。复用[场景、种子、快照分叉、实机连接和回放](AI_GAME_TOOLS.md)。记录真实输入和视听时间线，在相同起点复看两次试玩，能慢放、逐帧和对照事件。区分录到的声音、规则触发、玩家评价与重建的状态。没有声轨、目标版本不符、证据缺失须可识别。自动操作与真人反馈分开保存。
7. **按体验选择诊断**。运行前声明适用范围，保留原始结果。非法状态、执行失败、硬性契约不能因选品类而消失。单独列出风险、未覆盖和不适用项。未验证的项目不能记为通过。兼容原 `audit` 与严格复现，校准样本和阈值保持不变。

| 目标 | 优先取证 | 容易误判的现象 |
| --- | --- | --- |
| 构筑、自动战斗 | 同起点换组件、阵型，核对战局变化与可读性 | 触发联动就算有用 |
| 动作、物理 | 输入到响应、落点、操作时机、碰撞和可控性 | 一个按钮代表浅薄 |
| 音游 | 输入、节拍、判定、声音实录 | 发出事件等于玩家已听到 |
| 解谜 | 可解路径、死局、换题能否迁移 | 重试代表喜欢 |
| 经营 | 现金流、等待、策略与反向激励 | 余额增长代表决策有效 |
| 叙事、创造 | 选择后果、表达差异、玩家描述和收尾 | 无胜负或不复玩代表失败 |

**数值工作按阶段介入。** 首版就保住决定玩法的时间、资源与成长关系。做深时核实不同做法的代价与收益，扩内容前复算完整[数值骨架](BALANCE_SKELETON_TEMPLATE.md)。章节成形后再[分策略设定约束](AI_GAME_TOOLS.md#按打法约束分位数和样本)，用正式规则和没参与调校的场景验证。没有该类设计目标的作品不补表，历史协议不变。

验收覆盖跨项目隔离、替代记录、相同起点的不同输入、缺证据、单动作与严格审计。框架只能证明实际测过的事。

实机操作见[录制与对照](PLAY_EVIDENCE.md)，挑战关用[逐关回放](AI_GAME_TOOLS.md#逐关回放)核对合法路线。可将交接稿、设计记忆、逐关回放和两份录制[关联到同一验收报告](AUDIT_PROFILES.md#关联交接与证据)。

### 说不清想改什么

直接说「这版不好看」「不够爽」或「太简单」。[game-design](../.agents/skills/game-design/references/design-feedback.md) 先用当前作品和已有取舍。只有答案会改变改法才问一句，可以回答「不知道」或直接指出喜欢的一小块。没有方向就看差异明显的例子，局部返修保留原稿与一个不能丢的优点。需要学原理时先自己选，再让主笔用这个例子讲一个概念。选择后随时可补充「只试，不替换」。

例如在港口整屏比较中，「B 更近，两张都还不能用」可以记录成下面这条**示例**。下一次仍可拿 B 参照，不能当成获准替换原版。若另有明确的局部取舍，单独记录该局部。用户没说原因就写未说明，推测另作 `proposal`。没有长期保留需求时只在当次交接说明。

```json
{
  "project":"harbor", "id":"pier-dusk", "topic":"码头远景", "issueId":"pier-light",
  "scope":"runtime-screen", "version":"2", "kind":"observation", "origin":"user",
  "text":"近岸 A 与暮色 B 对照，B 更近，两张都还不能用。",
  "reason":"未说明", "source":"本次整屏选稿，近岸与暮色"
}
```

### 仓外游戏的设计记忆

从框架根使用 `--project` 指定独立游戏目录。下例 `$p` 是已有游戏目录，`feedback.json` 是允许留存的本次反馈，命令不需要运行游戏或加载适配器。

```powershell
node scripts/design-memory.mjs show harbor --project $p
node scripts/design-memory.mjs add harbor feedback.json --project $p
node scripts/design-memory.mjs recall harbor pier-light runtime-screen --project $p
```

- 目录须包含 `package.json`，ID 取 `gameKit.id`，缺省取 `.game-kit.json` 的 `slug`，均缺省取目录名。已有两个 ID 须相符。`contracts`、`check-contracts` 也接受这一参数，跨项目的 `methods` 与 `recurring` 不接受。仓外 [技能同步](plans/external-game-consumption.md#升级联调与技能分开决定)只传技能，命令使用框架脚本。
- 只合并指定游戏的 `docs/design-memory/<ID>.json` 和 `.local/design-memory/<ID>.json`，仅追加后者。显式指定游戏后忽略 `GAME_KIT_MEMORY_DIR`，原件路径以游戏目录为准，反馈输入文件仍从调用目录读取。记忆目录和原件不能通过链接越界。缺图不影响原决定。未给 `--project` 时保留下方原有用法。
- 重开会话先查 `show` 的有效决定与约束，再 `recall` 对应 `issueId` 和范围。`evidence` 包括相对偏好，`reviews` 记录旧解释为什么失手。确认和明确否决从 `decisions` 取，自动观察不能替用户作决定。

### 设计记忆的读写

返工时按[四种误判的最小对照](../.agents/skills/game-design/references/evidence-anchors.md#返工时先找能让自己改判的证据)复核。来源分别是[旧报价与新局](plans/framework-distillation.md#从症状定位三组对照)、[右键菜单漏帧](plans/persona-playtest-panel.md#这次试跑暴露的误判)、[深谷换阵](plans/commercial-slice.md#第三批在神骸军团的实际验证)和[面盖返修练习](../.agents/skills/game-design/references/art-tech-review.md#用一次返修检验量产)。后者是教学例，不是玩家报告。确定的错误留在相应回归；项目偏好只进本项目，反复遇到同一条件再评估共享。没有新判断不重复登记。

```bash
node scripts/design-memory.mjs show playoffs
node scripts/design-memory.mjs contracts playoffs
node scripts/design-memory.mjs check-contracts playoffs audit-report.json
node scripts/design-memory.mjs add clay feedback.json
node scripts/design-memory.mjs recurring clay jump
```

`show` 合并 `docs/design-memory/<项目>.json` 中已公开的记录与 `.local/design-memory/` 的本机增量。后者受版本控制忽略，可用 `GAME_KIT_MEMORY_DIR` 指定独立目录。`add` 只写本机，支持单项、数组或 `-` 从标准输入读，整批校验成功后原子替换。勿记录身份信息或未经同意的原始答卷。项目和记录 ID 使用小写英文、数字、短横线和下划线，以字母或数字开头，最长 80 字符。

例如下面的 `feedback.json` 声明一个尚待实测的问题。

```json
{
  "project": "clay", "id": "heat", "topic": "火候", "version": "1",
  "kind": "question", "origin": "designer", "requires": "playtest",
  "text": "新玩家能独立看懂火候吗？", "reason": "规则测试无法验证玩家理解。",
  "source": "首轮试玩计划第 1 项"
}
```

- `decisions` 仅收录 `origin=user` 的 `confirmed` 或 `rejected`。`recurring` 只列不同项目中主题、表述和取舍完全相同的有效决定，供人核对。
- `contracts` 按项目隔离收录三类仅允许 `origin=user` 的可执行体验契约锁：`locked_invariant`（已锁定手感/演出不变量）、`hard_ban`（已否决反模式，禁换名塞回）、`ux_contract`（显式交互与信息偏好）。可附带声明式 `guard`（`metric` 阈值、`forbid_defect` 禁现体验缺陷、`forbid_tag` 禁现机制标签），通过 `check-contracts` 针对审计报告或候选方案自动回归拦截（自动化模拟无法覆盖或削弱用户契约锁）。
- `open` 收录 `question` 和设计者 `designer` 的 `proposal`。问题可指定 `requires`，只有符合来源的 `verified` 才能结案。
- `evidence` 收录 `observation` 和 `verified`，来源用 `simulation`、`inspection` 或 `playtest`。用户原话也可按 `user` 记观察。来源是填报声明，仍需核对原件。
- 在新条目加 `"supersedes": "heat"` 指向本项目同主题的有效前项。旧条目保留在 `history`。决定只能由新决定取代。实测逐版本保留。说不准、未玩和缺少证据都不能自动结案。

### 按问题找正反例

美术返修若连续几版难以取舍，先按[什么时候换方向](../.agents/skills/game-design/references/art-tech-review.md#什么时候换方向)找上次的证据。框架示例运行 `node scripts/design-memory.mjs recall pixel-world scene-style runtime-screen`。从 `reviews` 追到第二十三批的成本和停用理由，从 `evidence` 区分晴坡的整套变化和根点取光的作用。两个场景各有自己的基准，不能直接排名。没有本机截图时按 `decisions` 保留选择，`unavailable` 表明缺少哪件原图。

```powershell
node scripts/design-memory.mjs recall jump landing-read runtime-screen 侧视 960x540
node scripts/design-memory.mjs methods jump clay
```

原 `add` 记录可同时加 `issueId` 和 `scope`。问题 ID 沿用记录 ID 格式，与[作品对照](../scripts/authoring-bench/README.md#玩法与美术判断对照)共用。范围选 `gameplay`、`concept-single`、`concept-screen`、`runtime-single` 或 `runtime-screen`。同项目、同题、同范围才合看。概念认可不自动成为实机认可。

```json
{
  "project":"jump", "id":"landing-good", "version":"2", "topic":"落点辨认",
  "issueId":"landing-read", "scope":"runtime-screen", "origin":"user", "kind":"confirmed",
  "text":"转身时仍能看清落点，保留这版", "reason":"脚边逆光清楚", "source":"获准反馈记录第 2 项",
  "example":{"file":"shots/landing.png", "goal":"看清落点", "subject":"转身整屏",
    "camera":"侧视", "size":"960x540", "limits":"仅近景"}
}
```

上例为格式示意。用真实来源替换，用户没有给原因时如实记未知。`example` 只附在明确的 `confirmed / rejected` 上。`file` 按运行目录定位，`recall` 的 `positive / negative` 各取最近一个有效且文件存在、非空的例子，可省略机位和尺寸过滤。不可用的材料看 `unavailable`，需自行核对图像内容、版本和使用权限。先看 `show` 中项目全局决定与约束，避免只看某道题。

- **复盘误判。** 把推测单独写成 `designer` 的 `proposal`。已有执行和反馈时，可附 `"review":{"recommendation":"plan","choice":"try","result":"measure","feedback":"no"}`，依次指向同题同范围已有的提案、用户采纳的决定、实测 `verified` 和最终确认或否决。结果与最终反馈要同版。`text/reason` 说明哪个解释落空，下次先试什么。无采纳或无结果就分开留原记录，不编造引用。`recall` 的 `reviews` 便于回查，已被取代的偏好仍按历史处理。
- **跨项目借方法。** 只在实测 `verified` 上附 `"method":{"procedure":"同机位原速看两版，再逐帧核对","limits":"相同尺寸和输入"}`。`methods` 要求范围、方法、边界一致且至少两个不同项目 ID，输出方法、限制和出处 ID。方法文字中不要放个人信息和偏好。独立性、效果仍需回原件确认，不自动写入规则或技能。已有 `recurring` 仍只查重复决定。

## P2　用新题检验限制和收益

8. **同题分组**。按同一模型版本、固定题目、相同交付条件、可比时间和资源上限生成六组。独立上下文只接收该组材料，禁止从带有全套技能或历史的当前上下文冒充裸模型。分离创作与呈现，冻结产物后盲评，先保存选择再揭盲。

| 组 | 授予的创作材料与权限 |
| --- | --- |
| A | 只有需求与共同交付条件 |
| B | A 加专业知识 |
| C | B 加已确认历史反馈 |
| D | 优化前的完整强制工作流，含固定卡片和审稿 |
| E | 精简技能，自选方法与工具 |
| F | E 加历史反馈和实际试玩迭代 |

分开报告玩法差异、首次是否值得继续、实际偏好和理由、返工次数、时间与资源消耗。比较 A/B、B/C 等配对时注明同时变化的因素，E/F 不能单独归因于历史或试玩。模型升级后换批次同协议复测。每题保留全部六组分母，缺交、未玩、平局、无偏好和无效记录单列，不填补为零分。未收到真玩答卷时仅报告准备情况，不宣布胜者。

### 登记、封样和揭盲

[首批协议](../experiments/ablation/protocol.json)选了两道新题，一道单键挑战，一道无胜负创作。每题六组，首次试行每份最多 1,800 秒和 80,000 个输入输出 token，子任务也计入。它们是实验条件。正式比较前锁定模型版本和额度，改协议或模型另开目录。以下命令从仓库根目录运行。

```bash
node experiments/ablation/run.mjs prepare test-results/design-study-01 <模型版本>
node experiments/ablation/run.mjs status test-results/design-study-01
```

`prepare` 保存本轮协议、题目、模型、任务标识和材料摘要。`status` 列出各任务的交件状况。由实验管理员将 `kits/<任务标识>/` 单独复制给未载入本仓库的独立环境，先看其中的 `task.json`。禁止创作者直接访问研究目录。D 组按严格协议重建旧方法，使用与 B 组共享的专业知识，检验流程差异，无法等同于历史版本的整个运行环境。C、F 只取协议列出的公开反馈，不能把它当作新题的正确答案。

管理员将交付物放在 `submissions/<任务标识>/`。每份含 `index.html` 和 `run.json`。从任务文件抄入 `batch`、`job`、`model`，另填是否隔离 `isolated`、总耗时 `seconds`、总用量 `tokens`、返工次数 `revisions` 和关键操作 `mechanic`。按真实日志填写。D 另交严格三卡、同目录示意图、挑战题 `lessons.json`、独立审稿 `review.md` 和回应与选案 `response.md`。F 另交 `iteration.md` 与 `before.json`、`after.json`，两次实玩各含非空 `inputs` 数组和 `observation` 文字，保留原始文件。管理员核对计量、隔离、审稿来源、交付质量、离线运行与匿名性。程序能核对文件与声明，无法代为认证这些事实。

```bash
node experiments/ablation/run.mjs freeze test-results/design-study-01
node experiments/ablation/run.mjs ballot test-results/design-study-01
node experiments/ablation/run.mjs lock test-results/design-study-01 <答卷标识>
node experiments/ablation/run.mjs reveal test-results/design-study-01
```

- `freeze` 校验材料、提交信息、预算、重复产物、严格卡片与试玩记录，冻结后不能换样。截止时有缺交或无效记录可明确加 `--incomplete`，保留全部分母，不能把不完整批次当作六组直接对照。
- 每人运行一次 `ballot`，只交付新的 `blind/<答卷标识>/`，在隔离、离线环境按 `answers.json` 顺序打开对应的 `<code>.html`。不要运行来源不明的页面。先自述印象 `reason`，实际操作才填 `played=true`。首版值得继续 `continue` 和符合个人审美 `fit` 用 `yes`、`no`、`unsure` 或未填 `null`。同题至少两款且全部操作过才可将 `pick` 填为一个 `code`、并列 `tie` 或都不选 `none`，随时可留空 `null`。
- 本机试玩时，管理员也可在发卷后运行 `node experiments/ablation/play.mjs test-results/design-study-01 <答卷标识> 4210`，让玩家在浏览器打开 `http://127.0.0.1:4210/`。每款实际操作后点「玩过了，保存记录」，可中途关闭后继续。同题全部玩过后可选偏好。通过「查看答卷」确认锁票，页面会执行 `lock`，无需再手动锁票。
- 将答卷放回原目录后 `lock`。题序、版本和封样文件须匹配。每份只能锁一次。全部收齐或预定截止后 `reveal`，从此停止发卷、锁票。没有已锁真人答卷时拒绝揭盲。`status` 可重看结果。报告为匿名自述，不能推断真实留存或实际输入次数。答卷顺序和文件摘要用于追溯，管理员保管好分组文件。

9. **验收**。检查轻量与严格路径、真实工具输出、无记录、错误输入与跨版本边界。按仓库工程要求执行受影响验证。工具可用、研究已登记、玩家已接受是三种不同的结论。

### 第二轮　拆分创意探索与审稿

[第二轮协议](../experiments/ablation/protocol-v2.json)使用新题《暴雨之前》和《小城苏醒》。每题每组独立制作一份，预算统一为 2,400 秒、140,000 token。编号只在同一轮内有效。不要把上一轮 D 组的揭盲后补充评价计入这一轮。

```bash
node experiments/ablation/run.mjs prepare test-results/design-study-03 <模型版本> --v2
```

后续沿用上面的 `status`、`freeze`、`ballot`、`play.mjs`、`lock` 和 `reveal` 命令，换用新批次目录和新答卷标识。管理端按登记的版本校验，旧批次继续使用首轮协议。

| 组 | 实际提供的材料与操作 |
| --- | --- |
| A | 共同需求和交付条件，独立制作 |
| B | 加入精简技能正文，直接制作 |
| C | 精简技能加三个不同操作与规则的简短方向，锁定一个制作 |
| D | 与 C 同格式，另外注入题目指定的两篇专业原理正文 |
| E | 完整文字三卡、查库、自查和固定顺序选案，省去图与独立审稿 |
| F | 与 E 使用相同检索范围和选案顺序，加入三格图、独立审稿和审后修订，按严格三卡协议检查 |

所有组沿用共同交件。C–F 加交 `1.md`、`2.md`、`3.md` 和 `selection.md`，制作前用单独一行 `SELECT=1`、`SELECT=2` 或 `SELECT=3` 锁定方向。D–F 用 `retrieval.json` 的 `principles` 数组记录实际送达的原理 ID，保留检索和模型输入原件。E、F 的挑战题另交 `lessons.json`。F 还须提交同名 SVG、`review.md` 和 `response.md`，保留审前原稿。

每款先写自由印象，分别记录玩法创新性、实际可玩性、美术与表现力、整体完成度和继续开发价值。同题全部玩过后，每项可单独选择一款、并列、都不选或留空。揭盲按题和维度分别报告，保留未答和未入围，不算总分。C/D 比较额外原理材料，D/E 同时变化了材料范围、设计卡和选案方法，E/F 同时变化了制图、审稿和修订。单次作品差异不能直接归因为某个独立环节。
