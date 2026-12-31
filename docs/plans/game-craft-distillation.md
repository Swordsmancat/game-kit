# 游戏资料蒸馏选题：用制作问题筛选来源

**用户确认的四批资料均已落地，第四批为[商业发行与工程可靠性](#第四批商业发行与工程可靠性)。** 范围限仓内技能、蒸馏库和离线练习。未改 SDK 或外部游戏，未同步、招募或采集个人数据，未操作真实商店、账号、玩家存档或发布分支。技能练习不能替《灵境饲兽》或框架发行物验收。

[既有库](../../.agents/skills/game-design/library/README.md)有作品拆解、原理、模式、玩法底盘与品类档案；[三套工作流](gamedev-workflow-distillation.md)已吸收 UI 状态、改版保护与操作反例；[数值二期](numerical-design.md#二期验收)已有产线与正式规则对照。新资料首先补“为什么这一版被推翻、换别人做时如何判断”，不重复写百科，不把名作销量当作机制有效性的证据。

## 二十条游戏机制的取舍

**用户确认的技能改进已在仓内落地。** [按玩家原话选读](../../.agents/skills/game-design/SKILL.md)接入[机制冲突](../../.agents/skills/game-design/references/playtesting-critique.md#机制放在一起以后)、[读招与收益](../../.agents/skills/game-design/references/combat-feel.md#为什么看懂了还不躲)、[失败后的下一次练习](../../.agents/skills/game-design/references/playtesting-critique.md#再练刚才那一步)和[可复跑的对照](../PLAY_EVIDENCE.md#该改组合时机还是目标)。已知问法召回改善，四道题的首选没有改变。未验证玩家体验提升。独立于下文已交付的四批。

[原仓库说明](https://github.com/luisMDev/game-mechanics-skill/tree/eef5c8ddcffeb66da4910e3df7bcb800bcd77024)将文字和提示词归给 Gogna，LuisMDev 负责非官方转录、插图描述和用法。[技能正文](https://github.com/luisMDev/game-mechanics-skill/blob/eef5c8ddcffeb66da4910e3df7bcb800bcd77024/skills/game-mechanics/SKILL.md)建议先看作品已有机制，按问题选一至三条，对照常见失败和项目决定，并说明难度变化。这个检索次序值得借。该版本未见明确的内容再分发许可，建议只链接出处，自写案例和判断。核对范围是仓库文本，未独立核实原帖、各例游戏的实现或效果。

原文把规则、反馈、节奏和重试体验放在一起，适合启发局部改稿。示例参数缺少本作的操作、经济和关卡条件。比如第 1 条的冒险路线同时更快、奖励更多，熟练后若已无风险，安全路线就可能失去用途。第 3 条的逐击续时也允许反复用同一招，恰好会造成该条自己提醒的误用。**把「常见错误」改成一次能推翻方案的玩家操作，比直接把提示词交给实现者更有用。**

### 按制作问题吸收

编号沿用原仓库。下表是本地取舍与审稿时可用的反例。相近的原理或手册不代表已有同名运行时功能。旧「差一点再来」里失败页续命的产品做法保留为历史案例，删去主动制造近失和趁机推销的通用建议。

| 原条目 | 对应入口 | 审稿时的判断 |
| --- | --- | --- |
| 1 风险回报、2 见好就收、8 一份资源两种用途 | [主动贪婪](../../.agents/skills/game-design/library/patterns/voluntary-greed.md)、[撤离](../../.agents/skills/game-design/library/chassis/push-your-luck-extraction.md)、[系统规则](../../.agents/skills/game-design/references/systems-mechanics.md) | 把「进不进险路」「已经赚到的要不要再押」「同一份东西给谁用」分开。带着空背包和满背包各走一次。若都能无损折返或等到两样全买，先查代价。无需默认输光。 |
| 3 连击、4 精准时机、9 危险预告 | [战斗与操控](../../.agents/skills/game-design/references/combat-feel.md)、[预告与回应](../../.agents/skills/game-design/library/patterns/telegraphed-intent.md) | 优先补互相冲突的奖励。看见预告后照做是否反而吃亏？试重复快攻、主动避开、精准反击。精确判定要按设备和动作复核，保留普通成功的用途。 |
| 5 三选一、6 协同、20 系统交互 | [少选一](../../.agents/skills/game-design/library/patterns/pick-one-of-few.md)、[旧物件新用](../../.agents/skills/game-design/references/systems-mechanics.md#让旧物件彼此有用) | 分别查选掉了什么、两件合用改变哪一步、第三件能否读到同一状态。换处境或拿走一件再走旧解。已有覆盖，不新增抽卡规格、联动比例或全局元素表。 |
| 7 强克制、11 落后追赶 | [多人对抗](../../.agents/skills/game-design/references/narrative-multiplayer.md)、[反向激励](../../.agents/skills/game-design/references/playtesting-critique.md#核心玩法的反向激励) | 落后者拿到机会后，双方还有哪一步能改结果？再试故意放慢、囤补偿到终点。若主动落后稳定得利，先改触发和消耗，避免暗中惩罚领先者。 |
| 10 短时强势、12 空间收缩、18 张弛 | [体验节奏](../../.agents/skills/game-design/references/systems-mechanics.md#学习精通与体验节奏)、[关卡](../../.agents/skills/game-design/references/level-onboarding.md) | 检查强势期是否有可追的目标，收缩前能否改道，喘息时能否真的停手。若空场消耗刚拿到的强势时间，先移机会，别直接加时。 |
| 13 差一点、14 快速重试 | [差一点再来](../../.agents/skills/game-design/library/patterns/near-miss-retry.md)、[失败归因](../../.agents/skills/game-design/library/principles/productive-failure.md)、[近失的证据边界](../../.agents/skills/game-design/library/principles/near-miss.md) | 优先分开「看见真实差距」「知道哪一步能改」「多久能再试那一步」。同局再练与重新发牌分列。旧模式里失败页续命的描述只作案例，不能据此推荐制造假近失、绑定广告或强制重开。 |
| 15 意外奖励 | [分段揭晓](../../.agents/skills/game-design/library/patterns/staged-payoff-reveal.md)、[数值设计](../../.agents/skills/game-design/references/numerical-design.md)、[动机边界](../../.agents/skills/game-design/references/player-psychology.md) | 先看没中大奖的一路能否继续，中奖后能否用上，重复演出能否跳过。概率、保底和等待时间不随原文导入。再开一次不能证明喜欢。 |
| 16 挑战个人最佳轨迹 | [重放与对照](../PLAY_EVIDENCE.md)、[运行时边界](../ARCHITECTURE.md) | 按竞速项目需求再做。先比同版、同路线、同规则下的分段时间，再决定是否需要无碰撞、可关闭的轨迹。岔路不可比时不报虚假领先。开发期回放和 Steam 异步对战快照均不能直接算交付了本地竞速功能。 |
| 17 隐藏近路、19 新能力打开旧区域 | [回环与探索](../../.agents/skills/game-design/references/level-onboarding.md#标杆底层法则学原理不抄外皮) | 分开测试「知道以后就能走」和「必须拿到能力才能走」。取回工具后再给一个没有专用锁的场景，看它能否改变普通移动或处理问题的方法。保留有意的单用途钥匙。 |

### 两个会改变改法的条件

**奖励会不会惩罚本想教会的动作？** 假设一场战斗希望玩家读招后闪避，连击却只能靠命中续时。敌人蓄力后离场，安全躲开再打必然断连，迎着攻击补一刀却能保住倍率。先从同一预告前重放两条输入，比较后续能否继续、损血和最终收益。若硬吃伤害才划算，先试让一次成功避险把连击保留到下次可命中，闪避本身不加倍率。再试对空连滚、反复蹭弱敌、正常躲避后放弃追击。若空滚也能永久保连，撤回。若本作刻意让人押血换分，保留原冲突，只核对代价能否预见。此例是纸面推演，保护连击会降低保分难度。

**玩家要再试的到底是哪一步？** 假设关底能立刻重开，开局仍要重走整段熟路。分开量失败到重新可控、重新可控到同类难点再次可操作的时间。若前面已无选择，可试练习起点。若前面分配资源决定后面还能否赢，保留这次投入，或分开练习与正式成绩。对照多阶段首领，当前阶段只剩少量生命不能当作整场胜率。对照本库的随机重开，重抽成功也不能直接记为学会。这比统一规定一秒内重开更能指导修改。

### 验证结果与边界

**原话能否找到相关材料。** 复用 `library.py search --text` 的 `symptoms` 和 `aliases`，改了十份原理和一份已有模式，未改排序。改动前后索引 SHA-256 前缀分别为 `8e0ecb844d34`、`f102e5cf056e`。用同一检索器，按预列目标是否出现在前四条原理判断。下列十句用于调校和回归，不能估计陌生问法的命中率。

| 题面 | 旧版 | 新版对应原理 |
| --- | --- | --- |
| 玩起来太平，没有紧张感 | 空 | `outcome-uncertainty` |
| 每局玩法都一样 | 空 | `emergent-depth` |
| 升级了也没感觉、明明开了大招却没怪可打 | 均空 | `earned-payoff` |
| 战斗就是一直按攻击、一躲就断连，硬吃伤害更划算 | 均空 | `meaningful-choice` |
| 死了就不想再玩、怎么每次重试都得重新跑图 | 均空 | `productive-failure` |
| 地图很大却不想探索 | 命中 | `curiosity-gap` |
| 后期越来越无聊 | 空 | `mastery-learning` |
| 只改构建脚本里的变量名、量子猫完全不相关 | 均空 | 均空 |

**能否选对改法。** 两版取相同位置的战斗与反向激励、挑战与失败归因节选。每个条件各交给一次无历史、无工具的默认模型独立作答。两版都选择避险时保倍率、押血争榜时保留风险、固定直渠可跳过、燃料要回到分配前再选。新版回答补了空躲和不追能否无限保连、入口到可控再到能改手的分段计时。旧版也指出了预告是否太迟、跳过直渠应保留入弯速度。**首选相同，未证明判断质量提升。** 保留反例供按需查询，没有引入日常必答表。题型与相邻条件见[判断题 E144–149](../../.agents/skills/game-design/evals/execution.md#机制相遇与重试判断题)。[本机题面、节选、答复和检索结果](../../test-results/play-diagnostics/mechanic-review-hk055z_3/review.json)只覆盖本次小样，不是盲测或真人评价。

**规则和正常入口。** [破礁与邮局](../../test-results/play-diagnostics/fun-lab-2KaJv2/handoff-Pe7ndS/handoff.md)中，破礁换序改变路径但胜负相同，同装从边路改瞄中央多清两处且由败转胜。[派工](../../test-results/play-diagnostics/fun-study-mpk7XV/fun-study-UDaSM9/handoff.md)中，早班分拣多送两封，晚班没有待分拣的信。[实机对照](../../test-results/play-diagnostics/edge-v8jN6b/handoff-v0kkpg/handoff.md)中，目标三封固定打法能过两班，五封时固定打法只能过一班，看库存能过两班，只看已发运数又只能过一班。双炉同一输入重放战果相同，覆盖范围改变。[首航规则](../../test-results/play-diagnostics/outpost-study-3wKXXi/)两组各五次，罗盘降价的机会都及时，烧瓶降价的机会都晚于首航。没有把自动输入当作玩家发现，也没有测量真实玩家的重试时长。

`library.py index` 与 `validate` 校验 73 份资料无错误，放置 RPG 小游戏和割草生存档案仍各只有一份拆解。`npm test -- tests/designLibrary.test.ts` 通过 32 项。根目录运行 `node tests/funLabExercise.mjs`、`node tests/funStudyExercise.mjs`、`node tests/diagnosticExercises.mjs` 和 `node tests/outpostStudyExercise.mjs` 均通过。复跑会生成独立证据目录。

**工程取舍与下一次应用。** 继续使用现有技能、[按问题审稿](../../.agents/skills/game-design/references/playtesting-critique.md#机制审稿八问)和[模式入库条件](../../.agents/skills/game-design/library/README.md#模式格式)。开放立项仍先排除默认做法。没有新增插件、打分或门槛，没有修改游戏、发布 SDK 或同步外部仓库。个人最佳轨迹按竞速项目需求再定。下一次检验可用[《逆猎》的拾荒嗅须](riverbend-framework-review.md#最先改什么)比较持有不同能力时跟随猎手与主动击杀的收益，再查正常局能否在下次威胁前兑现。游戏侧接入和真人观察另行决定。

## 第一批：一次离开、一次回来、一次改派

**先学桌面陪伴的注意力设计，再学经营自动化的异常反馈，用不提示答案的试玩把两者串起来。** 这是对当前作品形态的优先级，不是对所有游戏的要求。

- **设计意图**。Jordan Morris 在 [AUTOMATON 的发售前赞助访谈](https://automaton-media.com/articles/interviewsjp/20240205-281336/)谈到把一次短暂休息做得容易结束，不想让人感到非得盯住游戏。[工作室上线后的介绍](https://mistermorris.games/)列出助手自动工作、缩放和放慢生产的专注模式。前者是创作动机，后者是产品说明；均不能证明提高生产力或留存。学“怎样把注意力还给玩家”，不照搬减速规则。
- **在真实项目的测法（待授权）**。从同一段正常生产分两路：持续观察；切走做别的事，等一个生产周期再回来。比较正常、上游积压、下游积压、目标暂不可用和回来前已自愈。先核对实际推进规则，再听玩家怎样理解、为什么介入或搁置。只在同意范围记录游戏内事件与自愿反馈，不录其他窗口。确认正常后不操作是有效对照；仅有无输入记录就保留未知。
- **归因**。两种改派收益不变先查规则；收益不同但看不懂先查表达；看懂却不想管，区分偏好自动化、当下另有目标和处理代价过高。若频繁弹窗令玩家更快回来但打断了主任务，不能以点击次数增加判定进步。库存假设可另用[港口推演](numerical-design.md#二期验收)检查。

## 首批交付与证据

从[技能入口](../../.agents/skills/game-design/SKILL.md#专业路由按问题选读)按疑点取材。没有新增长驻流程、强制阈值或正式设计模式。

| 需要决定的事 | 已接入的判断与练习 |
| --- | --- |
| 要不要叫玩家回来？ | [桌面陪伴](../../.agents/skills/game-design/references/economy-monetization.md#桌面陪伴)区分等待的真实代价、可自愈与需要改主意的异常。[中断恢复](../../.agents/skills/game-design/library/principles/resumption-cues.md)区分想回来、回来接得上和回来后是否喜欢，修正旧原理把 `idleGaps` 直接判作无聊、困惑或无望的推断。 |
| 为什么自动化会帮倒忙？ | [教会委托](../../.agents/skills/game-design/references/level-onboarding.md#教会委托而不是照做)保留玩家设定并换局面；[自动化卡住时](../../.agents/skills/game-design/references/economy-monetization.md#自动化卡住时)查收件人、占位、保管、恢复与重复交付。 |
| 教学后过关算独立发现吗？ | [无提示试玩](../../.agents/skills/game-design/references/playtesting-critique.md#无提示试玩)提供开场、求助处理、追问、首次帮助的影响范围和三段原创笔记。撤去主持人提示后最多另验迁移，不能补算首见。 |
| 玩家知道了什么，世界记得什么？ | [自主探索](../../.agents/skills/game-design/references/level-onboarding.md#自主探索)让两种解释预言不同结果，日志不替玩家推断；[世界记忆](../../.agents/skills/game-design/references/narrative-multiplayer.md#世界记忆)和[叙事片段](../../.agents/skills/game-design/library/principles/storylets.md)拆开事实、候选、兑现与被察觉。 |

**操作复验**。离线打开[苇湾来信](../../.agents/skills/game-design/examples/reed-bay.html)，每次从「重来」分叉。Edge 实际控件对照：只移灯仍送东，只转风送西，交信后转风不改本封；停收前后分别等待或履约，途中撤埠不在原时刻结算，重建续送、撤回改寄、抵达后撤埠均不重复。未借线不留贝壳，借线后只有首次成功送达才系上，后续投递和投递簿翻过六封不抹去痕迹。测了键盘重置、减动态和 360×720 窄屏。另在[潮汐邮局](../../.agents/skills/game-design/examples/tide-post.html)复跑两班不增援／分拣／装船，发运量分别为 3／5／3 与 3／3／5。两例是独立教学规则，不拼成同一次试玩。

**可见性与表现**。普通自动化切页仍报告 `document.hidden=false`，不计后台证据。使用隔离的有界面 Edge、关闭自动化默认覆盖，在送信途中切去空白页，确认页面隐藏期间西埠已签收，回来仍只有一次送达和一枚贝壳。这不覆盖休眠、关机、原生窗口穿透或跨存档恢复。`ui:audit` 检查常态和展开投递簿，0 项问题；画面是纸本插图练习，最像网页的是两岸的原生状态选择框，保留它们便于键盘切换，非正式桌面游戏界面。使用本机字体。复现：

```bash
url=$(node -p "require('node:url').pathToFileURL('.agents/skills/game-design/examples/reed-bay.html').href")
npm run ui:audit -- --url "$url" --viewport 1280x850 --require-theme --click summary --expect-visible "#log" --out test-results/reed-bay/audit
```

**检索与判断分开验**。`library.py index` 与 `validate`：34 条原理，69 份资料无错误；放置 RPG 小游戏、割草生存档案仍各只有一份拆解。`npm test -- tests/designLibrary.test.ts` 29 项通过。无 ID 的陪伴、记忆、探索各两句查询均命中预期原理，只改构建变量的反例无命中。可用 `python .agents/skills/game-design/scripts/library.py principles resumption-cues storylets --include 证据,在游戏里,来源 --related` 核对。相对链接检查另发现既有心理学手册末段的历史审卡锚点已迁出，旧协议实际在[这里](../../.agents/skills/game-design/references/legacy-protocols.md#5-审卡出卡的人不审自己的卡)。

**决策抽检**。将[执行题 E81–E86](../../.agents/skills/game-design/evals/execution.md#陪伴与自主世界回归题非真人证据)逐题放进独立上下文，提供对应单篇手册，不给评阅列。初次碰到「没操作就等于没决定」和擅自移动验票位置，已补反例。原题、两道反转和六道换情境题复测，能保留主动订阅的一次性提醒，区分备货与误购，在发现暗路后仍守住原证件门槛。**仍有限制**：未出发但已订位的车，开放问法仍有回答倾向原地等；写清只拒新单与站点损毁时能区分。手册已把是否获承诺列为独立条件。以上是手册指定后的回归抽检，不证明自动选读、跨模型稳定性或真人体验改善。

## 第二批：商业品质与专业表现

**先保住玩家来得及做的决定。** [Riot](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/) 的反例是地面圆圈暗示了实际上很难做到的躲避；[Maddy Thorson](https://www.maddymakesgames.com/articles/celeste_and_forgiveness/) 的案例反过来让规则接受一些稍早、稍晚或擦边的输入。前者是表达，后者是改判，必须分开试。只加震动、整体提亮、放大所有命中区都不能解释错在哪一步。

**对照入口**：[双炉夜班](../../.agents/skills/game-design/examples/twin-foundry.html)在出货时让一边出险，也可能两边都好。等横闩抬起点开裂的炉，或按 A / D；完好则不要停。每次只能停一边。选这道题，是因为同样的烧损结果可以来自没发现、认错炉、按早或太迟。做成左右互换和无险情，才能识别凭飞币猜和无脑按两边。先打一轮，再用「对照台」改变一个条件。「同炉再试」重做动作；「原样回放」用上一轮手动操作的相对时间和方向重新判定，不能用于证明玩家会看懂。

| 改哪一项 | 制作依据与独立反例 |
| --- | --- |
| [视觉主次](../../.agents/skills/game-design/references/art-direction.md#满屏时认得出谁还来得及做什么)与[换件返修](../../.agents/skills/game-design/references/art-tech-review.md#用一次返修检验量产) | 只移飞币，不动警报、方向和横闩；无飞币仍可听出货。按 [Wube #146](https://www.factorio.com/blog/post/fff-146) 保持母件和前景，换右侧盖饰，再切回去。实际作品另验源件重导、蒙版、图集和加载，不要求采购同款软件。 |
| [声音调度和动作编排](../../.agents/skills/game-design/references/art-motion-audio.md#忙场里的声音调度) | 依 [Wube #396](https://factorio.com/blog/post/fff-396) 分离运转、开闩接触和停炉。逐枚叠放、同批合并、合并并短时压低日常声分开听。合并不能吃掉不同目标的求助。没有发声名额时先查调度，不提总音量。 |
| [听觉疲劳](../../.agents/skills/game-design/references/art-motion-audio.md#一声很好听开着半天却想关掉)与替代信息 | [XAG 103](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-103-additional-cues) 与 [105](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-105-audio-accessibility)：静音看裂口与闩位；去色后不能只剩红灯；单声道仍有高低区别。日常和关键声可各自降到零。短时重叠和长时重复分开测，不能从静音行为推断疲劳。 |
| [意图与容错](../../.agents/skills/game-design/references/combat-feel.md#按了没反应还是替我做主了) | 单独启用预输入，错边仍错。另给擦角、平台末速度、退还代价与拖放歧义的反例，不把所有问题都做成延长窗口。 |

**技能依据**：按[同屏反馈的主次与遮蔽](../../.agents/skills/game-design/library/principles/cue-hierarchy.md)检索竞争提示，修改[反馈与手感](../../.agents/skills/game-design/library/principles/game-feel.md)而不重复设条目。[手感综述](https://arxiv.org/html/2011.09201v1)按运动调校、反馈放大、意图辅助区分制作目标；[Wan 与 Sarter](https://pubmed.ncbi.nlm.nih.gov/35012376/)在多任务配送模拟中分别看警报检出、辨认和响应，两种感官之间也会相互干扰。不从研究推导通用秒数。

**检索与决策**：`library.py index` 生成 35 条原理，`validate` 验 70 份资料无错误，首批的两条单样本告警和旧协议锚点仍在。`npm test -- tests/designLibrary.test.ts` 29 项通过。九条无 ID 问法均召回目标条目，部分同屏问题也命中认知负荷；构建配置反例没有命中。只给技能入口时，[三个相邻问题](../../.agents/skills/game-design/evals/routing.md#一样是反应慢先查哪一处)分别选中操控、声音与技术美术，已定配方导出不启动设计。

**判断抽检**：给独立上下文单篇对应手册及[执行题 E87–E96](../../.agents/skills/game-design/evals/execution.md#商业品质与专业表现回归题非真人证据)的题面，另反转奖励必须可读、实际已经起跳、只在平移闪烁、仅单声道误判四个条件，均能相应转向。群体叫声题第一次先降密度、后问原因；修订后复测原题、办公室强制静音和单只待机听烦，分别先查原因、保留静音下的提示、只减少待机声。不是完整自动路由、跨模型或真人体验结论。

**操作证据**：Edge 在可见控件下以受控时钟试 1399／1400／1401、1749／1750／1751、3399／3400／3401 毫秒。例题预选从 1400 毫秒起有效，1750 毫秒开闩，3400 毫秒已截止。左裂时 1550 毫秒按 A，严格版拒绝，预选版回放在 1750 毫秒仅执行一次；只换飞币或混音结算不变。右裂开闩后点右炉、完好不操作均能收工；错边、误停、漏停、改边、撤回、长按与新一局分开测。数值是练习设定，不是反应时间标准。

**切页**：曾观测到页面已隐藏而焦点仍在，已分别处理切页与失焦。独立有界面 Edge，1500 毫秒预选后切到新标签，实测隐藏且失焦，两次取消只生效一次；回来重新按键才在 2000 毫秒停炉，回放一致。强制模拟焦点时连隐藏状态也被改写，不能用来独立证明「隐藏但保留焦点」已复现。

**画面证据**：Edge 原速、定时截图、360×720 触摸和减动态对照。`ui:audit` 常态和展开对照台均 0 项问题。两台铜制机械是主体，宽幅飞币会盖过裂纹，收束后裂口与横闩分开。最像网页的是折叠台里的音量滑杆，保留原生键盘调节，不常驻。日轮换月牙在固定软件栅格下只改右炉局部，重复截取同状态像素一致。默认栅格有一次连续截图在未改区域出现 RGB 各通道最大 5／4／2 的差异，另一次复测逐像素相同；不承诺跨环境逐字节一致，也不是正式资产重导测试。使用本机字形和原创矢量。

**声音证据**：原创合成机械音。采样原速 Web Audio 主输出的 PCM，切故障侧声道能量优势随之交换；逐枚、合并、再压低时常规声段能量逐级下降，退让后恢复。两组静音输出为零，单声道左右相同。未测物理扬声器、长听舒适、真人辨识或无障碍合规。实机命令：

```bash
url=$(node -p "require('node:url').pathToFileURL('.agents/skills/game-design/examples/twin-foundry.html').href")
npm run ui:audit -- --url "$url" --viewport 1280x850 --require-theme --click summary --expect-visible '#setup' --out test-results/twin-foundry/audit
```

## 第三批：创意上限与持续内容生产

**要解决的重复**：新作换了题材却还是在做同一件事；同一作开头新鲜，后段换再多房间也只剩一招。立项时分开看题材吸引力和玩家能做的事，扩量时分开看外观变化、规则许可的解法、玩家实际采用的策略。不是每一处景色都必须变成谜题，也不把不同种子、更多按钮或改按另一个方向直接算新玩法。

**原文改变了哪些取舍**：

- [墨鱼玩游戏工作室的分享](https://indienova.com/u/removed-gad-account/blogread/11421)中，家庭经历的讨论来自介绍、视频和截图，团队也指出自愿反馈缺失中退者。[Matthew Davis 的复盘](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf)第 39–44 页把没有延续战斗约束的战略层先拿掉，再从奖励与节奏重建。先确定希望保住的动作、感受和代价，再谈删什么。
- [任天堂开发者访谈第 4 部分](https://www.nintendo.com/my/interview/totk/04.html)用旧物件试新能力，同时讲到逐件调整和让连接可感知的成本。组合不等于免费内容。[Kelsey Beachum 讲义](https://media.gdcvault.com/GDC+2021/beachum_gdc_2021(1).pdf)第 52–60 页把前后线索和推断分开，乱序探索既要有来路也要有下一次用处。
- [生成器评估第 12 章](https://www.pcgbook.com/chapter12.pdf)把输出范围、偏向和玩家体验分开。借 [Darius Kazemi 的路径解析](https://tinysubversions.com/spelunkyGen/)区分骨架与填充，[Red Blob 的地貌](https://www.redblobgames.com/maps/terrain-from-noise/)与[多源距离](https://www.redblobgames.com/pathfinding/distance-to-any/)分别只回答某处是什么、如何抵达附近目标；都不证明两盏灯能借同一阵风各自到岸。

**直接试[《借一湾风》](../../.agents/skills/game-design/examples/lantern-bend.html)**。一阵风同时吹两盏河灯。靠岸的灯究竟应该立刻收走，还是留下来替另一盏挡风？各自的收灯人决定目的地。任一河湾都能直接进入，既能换景不换题，也能用同样的美术和规则换水路。工坊可按同一串风重演收灯后的结果，另查与其他河图共用的具体走法。只做教学对照，不升级为新游戏立项或通用关卡引擎。

### 河灯练习：关卡取舍与反证

[立项](../../.agents/skills/game-design/references/design-core.md#立项题材替玩家带来了什么)和[删减](../../.agents/skills/game-design/references/design-core.md#设计减法删掉以后哪一手变了)回到后果；[涌现和素材复用](../../.agents/skills/game-design/references/systems-mechanics.md#让旧物件彼此有用)回到物件共用的状态；[乱序关卡](../../.agents/skills/game-design/references/level-onboarding.md#非线性关卡通路与推断分开走)分开地图与推断。[题材共鸣](../../.agents/skills/game-design/library/principles/thematic-stakes.md)、[生成范围](../../.agents/skills/game-design/library/principles/expressive-range.md)是制作原理，不是人气或收入模型。原有「动作分散就有深度、集中就是一招通吃」等推断不再作为结论。

**四湾已从 Edge 正常入口走通。** 五行五列，风吹向指定方向，未到岸的灯一起漂到被拦下，经过自家埠即系住，别家不停。靠岸先后按阵末计。收灯对照在每阵结束才收走，下一阵可穿过。用独立逐格推演与页面沿风向先后求落点的结果交叉核对。最短阵数是练习预算，不是难度评定。

| 入口 | 原规则合法风路 | 改动或作用 |
| --- | --- | --- |
| 石桥（河图 47） | 左上右，荷先到 | 第二阵鱼被荷截停，刚好能往右进埠。若靠岸收走，原法不成，至少要四阵，如左上右下。 |
| 移石（石桥只改一石） | 上左下，鱼先到 | 左上角的石头移到左列第三格。照旧先向左，第二阵鱼已被石挡住。改成先向上，两灯先后反过来；收灯仍能原法过。 |
| 双渡（河图 4） | 上下左上／下左上右 | 同一湾分别让鱼或荷先到，最短一样，不能从任一条解推出唯一顺序。 |
| 回澜（河图 63） | 左下左上 | 第三阵拿停下的荷灯作支点。收灯后无论多少阵都不通。反面是河图 124，留灯四阵，收走只要两阵。 |

**先做分布反例**：顺序小种子直接进线性同余取第一格，试 1–256，荷灯只出现在四个位置。改用种子间隔 13781，固定练习第 1 版、1–128 号，第一格覆盖全部 25 处；这不证明均匀、好玩或所有排列都出现过。入选只看能否完成和三到六阵的练习长度；先后手不参与筛选，留给验算。

### 第三批交付与验证边界

**先看重复，再解释差别。** 128 张候选里，22 张无法双灯到岸，16 张短于三阵，18 张长于六阵。入选 72 张：23 张只能荷先、34 张只能鱼先、4 张只能同阵、11 张不止一种先后。只看任一示例解会漏掉后一类。对照收灯规则，最少阵数在 59 张不变、7 张变少、4 张变多，另有 2 张不可达。第 63、95 号收灯版分别遍历了 24、15 个可达联合位置，均没有完成态。

- **不是 72 种玩法。** 限额内共 95 对「河图＋获胜风路」，按方向串去重为 74 串。其中 15 串各能解不止一张图，涉及 34 张图。例如 47 和 48 都能用「左上右」，前者荷先，后者鱼先。反过来，没有完全相同的风路也可能只需照搬同一诀窍。工坊查的是玩家刚走出的完整一串，不把前缀、镜像和类似策略混入。手工变体「移石」不在 128 个生成样本中。
- **核对方式。** 独立算法同时逐格推动，记录每阵后的联合位置。遍历所有可达位置核实两种规则的最少阵数；保留等长前驱枚举最短解。与 Edge 的 128 组初态、原规则先后集合、两版可达性和最少阵数一致。72 张各从工坊按编号进入，逐步用方向键重放并对比收灯后的落点；再按全部 95 条成功记录核对共用风路清单。工坊曾在折叠换关后短暂显示上一关的结果，已改为随局面更新，重开与撤回均复验。四湾另走旧解失败、退回、重试、切夜景、顺推、跳到末湾、单条手记、倒序和未读。
- **画面与操作。** 旧桥、灯笼和水面占主画面，亮灯、空埠与已系的绳结分开画。最像网页的是工坊里的原生编号选择器，保留它方便键盘查题，不放在主操作区。原创矢量与本机楷体，非正式游戏字库。原速逐帧核对「石桥」首阵同移、次阵荷灯不动且鱼灯停在下一格、最后两灯系住。Edge 360×720 触摸模拟中曾出现划动后首次轻点没切湾；已隔离水面手势并收紧布局，四向、短触、取消、划动接点按与减动态复测通过。`ui:audit` 六态 0 项问题。没有手机真机或真人新鲜感、偏好、理解与长期回访证据。
- **技能验证。** `library.py index` 为 37 条原理，`validate` 校验 72 份资料无错误，`npm test -- tests/designLibrary.test.ts` 29 项通过。12 句无 ID 查询均召回目标，部分有额外结果；构建改名反例为空。前两批已知的单样本警告和心理学旧协议断链仍在。只给入口时三道[相邻问题](../../.agents/skills/game-design/evals/routing.md#三种都是老一套)分别选中立项、系统、关卡手册，纯改名未启动设计。
- **判断抽检。** 独立上下文收到指定单篇手册与[执行题 E97–E107](../../.agents/skills/game-design/evals/execution.md#创意与持续内容回归题非真人证据)，另反转四个前提。初次有回答发明了手动收灯、把唯一纸表当成唯一证据、排除乙先却忘了同阵。补入反例后复测三题及换问法，能分清允许的输入、已有实物证据、同阵与超预算；又用同串不同先后和不同串同诀窍抽检。不是自动选读成功率，更不是创意提升幅度。

<details>
<summary>河图一版：72 张入选图各一条已走通的风路（编号后为方向键）</summary>

```text
1 上左下　4 上下左上　6 右上左下　9 右上左下右上　10 下左上右下右　13 左上下　14 下左上右下　16 上右下左下左
17 右下右下　18 下左上　19 右上左下右　21 下右上左　22 右下左右上左　24 右下左　30 右下上右下左　33 右上左下
35 右左下左上　36 右上右　38 上右下左上　39 左上右　41 下上右　43 右上下左下右　45 左下右上左　47 左上右
48 左上右　49 左上右　50 右上左下　51 下右上　52 上右左上　53 右下左上　55 上下左　56 右上左下
59 右下右左上　60 右上右上左　62 下左上　63 左下左上　65 右下上左　66 左上右下右　67 右下左下右　70 上右左下左上
74 上右下右下　76 右下上左下　78 右下左上右　80 上左上右下　81 下左上右　82 下左下右　83 下左下　84 下右左上
86 左上右下左　87 上右下上左下　88 下右下右上　89 下左上右下　90 右上右下左　91 右下左下　94 右下左　95 上右下上左
96 左下右上左　98 右下左上　99 下左上右下左　103 左右下　104 右下左上　105 右下上右　106 下上左　111 右下右下左上
113 上下左　115 上左下右上　117 上左上右下　118 左上左右下右　119 右上左下右　122 左上下右上左　123 右上下左　124 上下左上
```

</details>

```bash
url=$(node -p "require('node:url').pathToFileURL('.agents/skills/game-design/examples/lantern-bend.html').href")
npm run ui:audit -- --url "$url" --viewport 1280x900 --require-theme --click '#notes > summary' --expect-visible '.facts' --click '#rope' --expect-visible '#granny' --click '#pole' --expect-visible '#child' --click '#workshop summary' --expect-visible '#seed' --click '#check' --expect-visible '#analysis' --out test-results/lantern-bend/audit
```

## 第四批：商业发行与工程可靠性

**从商店里的一句话追到更新后的下一手。** 定位、页面、预告和试玩是否让人预期同一件事？组合操作、换语言、换设备和更新后还能不能做？卡住时先决定保哪份进度、哪批人不能继续推送。沿用[首作交付边界](commercial-slice.md)与[发行物记录](../RELEASE_DELIVERY_RECORD.md#4-已知限制与未验证范围)，不再建一套通用门禁。

- [Zukowski 购物观察](https://www.gamedeveloper.com/business/how-steam-users-see-your-game)是七位偏重度买家的定性材料。[Wube #241](https://factorio.com/blog/post/fff-241)记录了试玩前段过于强调手采手作，误传正式游戏的重心。两者分别支持检查选图和检查试玩内容，不给出销量预测。见[商店与试玩版](../../.agents/skills/game-design/references/store-demo.md)与[预期兑现原理](../../.agents/skills/game-design/library/principles/playable-promise.md)。
- Steamworks 的[预告](https://partner.steamgames.com/doc/store/trailer)、[试玩](https://partner.steamgames.com/doc/store/application/demos)、[标签](https://partner.steamgames.com/doc/store/tags)、[图形素材](https://partner.steamgames.com/doc/store/assets/standard)、[审核](https://partner.steamgames.com/doc/store/review_process)在本环境直连受阻。已读官方页检索摘录，区分提交要求、推荐做法及后台仍需复核项。审核说明和素材页对非实机图片表述有别，采用二者都满足的实机截图，不把创作者的开场秒数当硬规定。
- 依据 [fast-check](https://fast-check.dev/docs/guides/model-based-testing/) 和 [Wube #288](https://factorio.com/blog/post/fff-288)，用[简单独立账本](../../.agents/skills/game-design/references/playtesting-critique.md#组合操作与独立核账)核实合法操作序列。[多语言与设备](../../.agents/skills/game-design/references/art-ui.md#多语言与跨文化适配)补入谐音提示时机、复数、改键与重排；[发行可靠性](../../.agents/skills/game-design/references/release-readiness.md)提供迁移、冲突、热机与撤回反例。不安装测试框架或外部代理。

### 练习与实测范围

[雪线末班](../../.agents/skills/game-design/examples/snowline.html)只剩一趟索道。选这段是因为「一车点亮全山」可以靠剪接做出来，但从正常入口做不到。两件重货各占两格，缆车只有三格，家书只占一格。让人改一次主意，比把红车从山脚拍到山顶更能交代卖点。这里只交短介、拍法和可操作的对照，未制作商店成片或正式包。

**从空车出发**，点对应货物，再按「发车 → 签收」。五种非空货单均已走到收班，回执各一张。灯油让旅店亮窗，镜片让天文台望星，家书升邮旗，灯油加信、镜片加信分别保留两种结果。试「灯油 → 镜片」应拒绝第二件；再点灯油卸下，换镜片可行。反过来先装镜片，拒绝后不能悄悄变成灯油。没有统一胜负或跨趟库存。

- **组合与迁移**。[独立核账脚本](../../.agents/skills/game-design/examples/snowline-qa.mjs)从页面入口按键操作。六种起点各试三件货，核对 18 次装卸结果。六种山脚货单、五种已到未签、五种已签，各用两版票重开，共 32 次恢复。另贴手写旧票，签收后生成新版，验原始货号和阶段。截断、未来版、重复、超载、未知货号、未发已签、空车到站、未知阶段八种票都被拒绝。核票取消、编辑使核票失效、原局继续和重新发车通过。票文是可复制快照，**不会自动保存**，可退回签收前；没有验证持久账户的幂等发奖或断电恢复。
- **画面与输入**。Edge 原速观察红缆车沿索道移动、途中锁住签收和核票、送达亮窗或望星升旗。切换语言不改变目的地。实测 Tab、空格、鼠标点货签、按住回车签收不重开。360×720 触摸模拟三语装卸、拒绝、核票、取消、签收、换语读旧票并带同一批货重开；收班再缩到 320×680 和横放 844×390，抽检无横向溢出。阿文界面换向，货号、票文与山坡方向不翻转。窄屏长文可纵向滚动。未发现页面异常或对外请求。没有实体手柄、触屏真机、母语审校、文化接受度或无障碍合规证据。
- **视觉取舍**。雪峰、暮色和红车用原创矢量与印刷网点，货物进入车窗，抵达后看山上哪处变化。最像网页的是可复制的票文框，保留在收起的练习区而非主画面。用本机字形，非正式字库。第一次 `ui:audit` 报出把货名、编号、重量和动作全部塞进按钮的问题；拆成可点货签和独立短动作后，中文六态复测 0 项问题。其他语言另看实机截图与交互，不把中文文案门禁当成多语审校。
- **技能验证**。`library.py index` 收录 38 条原理，`validate` 73 份资料无错误，既有两份品类单样本警告仍在。`npm test -- tests/designLibrary.test.ts` 29 项通过。十句无 ID 商店、预告、试玩查询均命中新原理，两句也命中其他原理；打包目录改名无命中。只给入口的[五道分流题](../../.agents/skills/game-design/evals/routing.md#同一趟缆车发行前先查什么)分别选到商店、玩法审稿、可靠性、UI 和不启用设计。
- **判断边界**。[E108–E120](../../.agents/skills/game-design/evals/execution.md#商业发行与工程可靠性回归题非真人证据)逐题给独立上下文指定一篇手册，不给评阅列。另反转纯观景、另有错船警报、原船离港、只在往返时退化、明确不继承五项，回答能相应改判。初答对面板是否必要、改键取消、等时停留等对照没有全部主动展开；针对 E111、112、113、118、119 明确追问后给出了相应反例。是手册使用抽检，不是全自动评测、试玩记录或购买证据。

复验入口（仓库根目录，已装项目依赖和系统 Edge）：

```bash
node .agents/skills/game-design/examples/snowline-qa.mjs
url=$(node -p "require('node:url').pathToFileURL('.agents/skills/game-design/examples/snowline.html').href")
npm run ui:audit -- --url "$url" --viewport 1280x850 --require-theme --click '#oil' --expect-visible '#depart' --click '#lens' --expect-visible '#note' --click '#ticketTitle' --expect-visible '#paper' --click '#legacy' --expect-visible '#review' --click '#review' --expect-visible '#restore' --out test-results/snowline/audit
```

**后续只随具体项目推进。** 取得目标作品和渠道授权后，选一句最容易被误读的商店承诺，从试玩首次接触追到正式包升级、目标机热态和失败后的恢复。无候选包、账号或授权时，留作待验，不从本练习推断在线、长时运行或升级可放行。

## 可复用的制作决定

以下为核对过的原文和据此提出的本地练习。练习不是原作实测，也不是在用项目的缺陷报告。

| 制作疑问 | 原文提供的判断依据 | 建议留下的练习与反例 |
| --- | --- | --- |
| 玩家能过教程，为什么不会玩正式局？ | Wube [开发日志 #241](https://factorio.com/blog/post/fff-241)自查早期演示：手采和手作传达了错误品类，限制过多教会的是任务步骤；[#395](https://factorio.com/blog/post/fff-395)从重复配置各类货物抽出通用条件。 | 让玩家先遇到值得自动化的重复劳动，亲自指定一条可复用的处理规则；换货物或堵点，撤去箭头。记录何时主动复用、第一次改派及产出。剧情演示自动跑完不算学会。 |
| 做减法时究竟砍哪一项？ | Matthew Davis [《陷阵之志》GDC 复盘](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf)第 4、8、13–19、34–35 页，从可读性、回合内确定性、附带损害推敌人与界面约束。 | 现有库已有成品拆解，补一个被否掉的版本。列出必须守住的选择，删掉其中一个系统，观察是否仍需要权衡、能否推断后果。菜单少不等于更好；若连同核心代价也删了，撤回。 |
| 题材有共鸣，是否已产生玩法？ | [《中国式家长》团队自述，indienova 转载](https://indienova.com/u/removed-gad-account/blogread/11421)把早期讨论集中在家庭经历视为加重题材的信号。 | 给角色一件在地生活中的两难事，分别只改文案和真的改变选项及关系，比较玩家事后复述的是段子还是自己的选择。评论不是购买或乐趣证据。 |
| 任务列表之外，玩家还能自己想出下一件事吗？ | Kelsey Beachum [《星际拓荒》GDC 讲义](https://media.gdcvault.com/GDC+2021/beachum_gdc_2021(1).pdf)第 24–28、47–49 页，将好奇、探索和回报分开，文本也能提供可执行线索。 | 用“疑问—可观察迹象—主动实验—推翻旧判断—新行动”写一组内容。从不同入口接近，玩家是否有理由改道？阅读完日志与知道下一步可验证什么分开看。 |
| 为什么三个人都说看懂了，却没人换做法？ | Steve Bromley [试玩主持](https://gamesuserresearch.com/expert-playtest-moderation-ask-unbiased-questions/)说明肯定方向或问题中暗示正误会引入信息。 | 先看自发行动，再问“你以为刚才发生了什么？”；单独标记首次帮助、原因和受影响证据。允许跳过已知障碍去测后段，但不能再把该段算独立发现。按同意范围收集、保留和删除。 |
| 为什么单件精美，堆起来反而读不懂？ | Riot [Clarity in League](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/)区分主识别轮廓、跨角色反馈层级与视觉噪声。 | 在同一繁忙画面把最华丽的常规奖励与最重要的异常并置，在实际输入期限内判断能否正确响应。保留角色动作和特征，不用“一律降亮度”替代优先级。 |
| 自动化出错后，玩家如何找回控制？ | [Wube #395](https://factorio.com/blog/post/fff-395)区分站点不存在、被禁用、已经在途，避免满载列车静默跳站又去取货。 | 给同一条派送指令分别删目标、临时停收、途中停收。要能解释货在哪里、为什么不动、谁能恢复。不同游戏可退货、改道或等待，不规定统一答案。 |
| 怎么让小世界记住玩家，又不用写爆炸式分支？ | Emily Short [Storylets](https://emshort.blog/2019/11/29/storylets-you-want-them/)把内容、触发前提和世界状态变化分开；[Beyond Branching](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)讨论乱序收集、旧物回响和内容过多的代价。 | 让同一只伙伴在不同照料历史下对同一件事做出不同反应，再让玩家从反应推断缘由。测乱序、重复触发、互斥和长时间不出现的事件。短篇线性剧情不强拆。 |
| 动作为什么像“游戏没听懂我”？ | Maddy Thorson [Celeste & Forgiveness](https://www.maddymakesgames.com/articles/celeste_and_forgiveness/)除了常见的预输入，还给出跳跃顶点及边角空间修正。 | 取一次擦边成功、一次差一点、一次明确反向操作，比较开关修正。迁移到拖拽时要测意图明确但轻微偏离，以及两目标挨在一起的拒绝吸附。动作容错不等于自动替玩家决策。 |
| 第二批美术能否延续第一批品质？ | [Wube #146](https://www.factorio.com/blog/post/fff-146)讲分层渲染、可重复生产与入场后的返修。 | 以换一个部件或动作、重新导出和回到同一镜头为考题，比较修改了多少源文件、颜色与遮挡是否保留。只迁移分层和重导原则，不强制特定软件。 |
| 同屏几十个对象都在动，怎么保住重要信息？ | [Wube #396](https://factorio.com/blog/post/fff-396)说明机械动作的短提示、同类声聚合和播放优先级；微软 [XAG 103](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/103)说明关键线索要有替代通道。 | 让日常循环、指令确认和紧急事件同时出现。分别在拥挤、静音、不能靠颜色区分时验证玩家能否判断发生了什么。声音事件进队列不证明听见，替代通道不等于堆更多提示。 |
| 空间布置是否真的改变路线？ | Red Blob Games [多源距离场](https://www.redblobgames.com/pathfinding/distance-to-any/)与[噪声地形](https://www.redblobgames.com/maps/terrain-from-noise/)分别解决路径距离与地貌分布。 | 先比较两个等面积布局下最近可达投递点、绕行、拥堵与备用路线；等权距离不是运输时间，地形好看不是关卡好玩。有权重时按真实移动代价另算。 |
| 如何从大量操作中找到可重演的错账？ | [fast-check 模型测试](https://fast-check.dev/docs/advanced/model-based-testing/)支持按前置条件生成操作并缩短失败序列；[Wube #288](https://factorio.com/blog/post/fff-288)列有跨界面、存读档与同刻事件组合案例。 | 用领货、取消、满仓、保存、恢复的合法顺序验证物品守恒与奖励唯一，保留能触发问题的短输入。独立总账不能复制整套结算。先借测试思路，不额外安装框架。 |
| 有没有译文和能否正常玩，差在哪？ | [Godot 国际化指南](https://docs.godotengine.org/en/stable/tutorials/i18n/internationalizing_games.html)涵盖双向文本、数字与方向图标；[Wube #288](https://factorio.com/blog/post/fff-288)说明简单反转文字不足以交付。 | 取真实数量、价格、按键、角色名拼在一起的最难一屏；区分返回图标和世界中真实方向，切语言后重开核对。不要求迁移引擎。 |
| 玩家以为买的是什么？ | Chris Zukowski [Steam 购物观察](https://www.gamedeveloper.com/business/how-steam-users-see-your-game)及[检查表](https://howtomarketagame.com/wp-content/uploads/2020/03/SteamPageChecklistv1.pdf)：受访者借 UI、镜头和标签判断品类。该研究是少量重度买家的定性观察，不是当前平台规则或转化保证。 | 先遮住标题说明，看陌生目标玩家能否从实机截图说出“我控制什么、要做什么、能不能放下”。再对照从正常入口试玩后的理解；若误认，区分素材选错和产品未兑现。临近商店公开时前移。 |

## 怎么收进现有体系

1. **沿用问题入口**。不再按岗位建平行技能。发行判断接入现有制作与验收；不把工程操作、账号管理或商店发布纳入设计技能。
2. **每份只带走一项可检验的判断**：原文和局限 → 原版遇到的失败 → 采用的处理和代价 → 我们的最小练习 → 哪个结果会推翻判断。复用同题不同局面；能靠规则或日志验证的与需要人判断的分开。已收录的案例不重复建档。进入正式模式库仍需两份独立作品拆解，开发日志多篇不等于多款作品。
3. **取舍与停止**。暂不整库抓取 GDC、复制素材、安装工作室代理或引入新引擎。不要从访谈直接生成强制阈值。不改变制作选择、不减少返修、只有“看起来专业”的条目不入库。《求生之路》导演讲义未直连核实，不据此给出调度参数。

**首批补充依据**：Wube [调度中断与占位](https://factorio.com/blog/post/fff-389)、[中断前后视觉线索实验](https://pubmed.ncbi.nlm.nih.gov/16938050/)、[动态场面重建研究](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2021.659451/full)。保住目标的身份，不把离开时的状态当成回来时的现状。外部项目观察另行授权。
