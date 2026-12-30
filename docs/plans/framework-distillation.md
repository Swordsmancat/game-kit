# game-kit 框架蒸馏：外部机制与内部取舍
 
## AI 批量制作的五层建议复核

**本次为评估提案，未决定实施。** 目标是让同一套规则下的下一批内容更少漏验、少做重复工，同时保留有意义的玩法差异。前两轮交付及其授权范围见下文。此次静态核对论文、上游文档和工作区，未跑新实验。下文的耗时、成功率与真人意见均属原研究，不能推断商业收益。

**建议先用第二批内容检验制作能力，同时补一处便宜的验收缺口。** 延续[已定方向](commercial-slice.md#首作优先级与专业制作)，近期以 2D／2.5D 为主，设计和美术一起验。批量改一款游戏的内容、持续做出多款有辨识度的游戏、交付能发售的版本，分别需要不同证据。附件主要支持第一件。技术上沿用纯 TS 规则、薄宿主、可选插件和项目自己的判据。

### 五层建议分别取什么

| 方向 | 原始资料能支持的结论 | 对 game-kit 的取舍 |
| --- | --- | --- |
| 编辑与内核 | [XEngine](https://github.com/FlameskyDexive/XEngine#readme) 同时采用 `GameObject + MonoBehaviour`、文本资产和有保护的工具写入。[Flecs](https://github.com/SanderMertens/flecs#readme) 的关系和单位、[llm-game-engine](https://github.com/tomicz/llm-game-engine#readme) 的共用操作处理和视口摘要可分别借鉴。一步撤销本身不保证中途失败全部回滚 | [选择器](../../packages/plugin-selector/README.md)、[罗盘单位与约束](../../games/p1-2d-outpost/src/dev/shopContent.ts#L77-L103)、[单文件提交与撤销](../../packages/game-cli/src/contentStore.ts#L50-L102) 已可分开使用。保留只读默认的 MCP、按需查来源和直接编辑，不换全局 ECS，不把单文件保护扩称为跨资产事务或任意请求幂等 |
| 规则与生成 | [GAVEL](https://arxiv.org/html/2407.09388v1#S4) 是 Ludii 括号表达式局部变异与多样性搜索。[RLGDG](https://arxiv.org/html/2503.15783v1) 的 NCD 比较生成稿与目标游戏，越低越接近，无法计算的非功能游戏记 1。离目标远可能因为坏了。[ScriptDoctor](https://arxiv.org/html/2506.06524#S3) 用 Lark、编译反馈和有上限的 BFS，实验从人工作品库随机取例 | 让 AI 局部改动已验证的内容结构。可解性用正式规则和合法输入重放，搜索未完成保留未知。复用[规则变体与分叉](../PLAY_EVIDENCE.md#从正常开局接到合法分支)，不建跨品类玩法语言，不把距离高当新颖 |
| 技能与协作 | [GDAS](https://github.com/thedivergentai/Game-Dev-Agentic-Skills#readme) 建议避免全量安装。[技能路由](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/router/SKILL.md) 先看本地版本和任务。[校验脚本](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/scripts/validate-skills.py) 的格式验证不能证明每条命令都能在本项目执行 | 已有[单入口按问题选读](../../.agents/skills/game-design/SKILL.md)、[工作流蒸馏](gamedev-workflow-distillation.md#保护已认可的改版基线)和[锁包与技能分开维护](external-game-consumption.md#日常多项目协同命令速查)。遇到错误路由再补一题，分别查 SDK、工作区脚本和项目能否运行。不照搬角色数、上下文额度和固定审批次数 |
| 实机与恢复 | [GameCrafter 数据契约](https://github.com/YeyingLab/GameCrafter/blob/45da20af653f97517ff0d728f9c6bc16894e0eef/DATASET.md) 每条采集内五通道对齐，不同机位单独运行。60 Hz 指模拟步进，RGB 关闭 HUD，实时性能另测。[外部请求恢复](https://github.com/YeyingLab/GameCrafter/blob/45da20af653f97517ff0d728f9c6bc16894e0eef/docs/API.md#paid-request-recovery) 先查原任务。[测试分层](https://ai-game.dev/blog/automated-game-testing) 保留真人试玩 | 已有[任务回执与续跑](../../tools/asset-pipelines/README.md#本地模型)、[输入与投影](../PLAY_EVIDENCE.md#非-dom-画面的开发期观察)、[中断报告](../../tests/projectVerification.test.mjs#L146-L164)。先把同一次操作的对象、规则事件、实拍和后续结果对齐。缺强制证据不放行，仍要分清未验证与观测到错误。深度、骨架或进程重启只在相应风险出现时测 |
| 设计与经济 | [MDA 原文](https://users.cs.northwestern.edu/~hunicke/MDA.pdf) 支持从体验反查机制。[Machinations](https://machinations.io/docs/framework-basics) 可表达存量、流量、条件和反馈。存在环不等于无限增殖，需看触发、容量、成本和可达性 | 沿用[用户已锁定的体验](../DESIGN_WORKFLOW.md#设计记忆的读写)、[适用目标](../AUDIT_PROFILES.md#如何读结果)、[数值表与真实流水](../AI_GAME_TOOLS.md#数值表与产线推演)。输入响应要明确从哪种输入到哪一帧反馈，在目标设备测。设计理论用来提问，避免用统一阈值裁定喜欢与否 |

**两处会影响选型的事实。** [vibe-tiles 的 MCP 包](https://github.com/a7garden/vibe-tiles/blob/b48f1076f59218567ba8a70c4105357515640208/crates/vibe_tiles_mcp/src/lib.rs) 只有加法示例。[实际系统](https://github.com/a7garden/vibe-tiles/blob/b48f1076f59218567ba8a70c4105357515640208/crates/bevy_vibe_tiles/src/systems.rs#L330-L391) 有 Y 排序，碰撞和灯光分支只记日志。[校验入口](https://github.com/a7garden/vibe-tiles/blob/b48f1076f59218567ba8a70c4105357515640208/crates/vibe_tiles_core/src/validation.rs#L313-L318) 依赖反序列化与对象校验，不能由随附的 Schema 文件推断已完整按其执行。可读它如何拆图块定义与摆放。另一个项目 [PuzzleScriptAI](https://github.com/icelabMIT/PuzzleScriptAI#license) 提供 BFS、BestFS，但列出的 AI 扩展采用 CC BY-NC-SA 3.0，不能按底层 MIT 直接商用。借搜索原理，保留自己的实现。未逐库核验星数、版本、所有许可证或外部性能。

### 制作优先，检验第二批是否值得做

首批先从正常入口做出一段能看懂、能操作、后果会延续的体验。用同起点的另一种操作和未触发的对照，核实规则、画面和声音。开放式作品换成两种表达意图与收尾。首批仍需解释才懂时，先修那一段。保留项目已认可的手感、风格和明确否决项。

| 试点 | 已有事实 | 下次值得看的结果 |
| --- | --- | --- |
| 离散关卡 | [河图练习](game-craft-distillation.md#第三批交付与验证边界) 入选 72 张，有 34 张涉及共用最短风路。47、48 同走「左上右」，到岸顺序相反 | 用已有解在新图重放，保留首个改变结果的步骤。分开标记旧解照用、同解异果、需要新做法、证据不足。旧解失败后继续查其他同成本旧解，未穷尽不得声称必须换招。教学和熟练段可有意重复 |
| 战斗或经营 | [深谷](commercial-slice.md#第三批在神骸军团的实际验证) 曾同时出现局部换阵翻盘与四种固定共同解。余血不继承时不自动算长期收益 | 项目先说清可兑现目标和代价。用[固定打法、可见线索策略与全知上界](../PLAY_EVIDENCE.md#固定打法与看局面换手)加未参与调校的新开局。只有全知有利时，先查选择前能否看到差别。固定解同样好时，核实这段是否承诺战术变化 |
| 批量美术 | [已有项目复核](session-0c92afcb-framework-audit.md#灵境饲兽第二次复核21f37f58) 有十件资源替换与构建记录，缺同版实机验收记录 | 接续[已确认的四项优化](session-0c92afcb-framework-audit.md#本轮框架优化从选工具到实际加载)。分清候选、实际加载、目标镜头可见、能否认出用途。用正常和遮挡场景复看，联查共用资产的另一处。选稿和真人辨识另记 |

建议先用有合法解和反例的河图练习，复用现有报告做一次选关。让制作者能指出应保留哪关、为何、哪条旧解会推翻这个结论。再换未参与挑选的内容验证。只在重复整理确实耗时且现有交接说不清时才抽成跨关报告。暂无依据统一自动删关。若目标是多款独立游戏，再用独立题材和规则的作品比较关键操作、后续选择、视觉辨识与无提示试玩，单作内关卡结果不能外推。

### 工程优先，先核对事先要求改成什么

[已有对照](semantic-selectors.md#复杂改稿的三轮实操)中，已知目标的五题三轮，两组各 15/15 首交通过，直接编辑每对都更快。该实验未要求交浏览器结果和撤销收据。继续支持直接改加只读复验。需预览批准、冲突保护和撤销的任务走已有事务。

[限定改动](../../packages/game-cli/src/contentDiff.ts#L18-L42)检查表、可选主键和实际变化字段并集。[哨站扣款检查](../../scripts/content-verification/outpost.mjs#L27-L40)验证按表里价格成交。假设要求[遗物罗盘](../../games/p1-2d-outpost/src/core/shop.json#L5-L15)从 15 改为 12，误写成 13，界面和扣款都遵照 13。仅凭这两类检查无法证明达成 12。批量时，若原本要求两件都改，完全没动的第二件还可能根本不在差异清单里。这是能力边界，未报告实际事故。

1. 先在[现有配对题](../../scripts/authoring-bench/paired/README.md)用独立判卷复用事前任务。期望来自用户明确值、已批准改稿或独立设计表，不能从改后文件反推。开放调优按目标区间和约束比较，不替用户编造唯一价格。
2. 有重复需求时，在现有 `content verify` 上试可选的只读核对，沿用原稿和稳定键，按表、带类型的主键、字段、原值和目标值与实际差异对齐。批量选择范围取改前版本。分别报漏改、多改、错值、原稿过期、原本已满足。后者不冒充新执行的实机检查。没有事前目标仍允许现有用法，结论限于范围和已测行为。不要强制作者再抄一遍任务。
3. 用正确改到 12、误改到 13 且画面同步、漏掉第二件、把两件目标互换、改到同名不同键和旧局仍保留旧报价作对照。目标值正确仍要查独立的实机成交和存档行为。若现有判卷足够，停止在项目侧。

### 条件性补强，核对每件内容经历了哪些步骤

已有[逐对象检查和必验阶段](../AI_GAME_TOOLS.md#哪个对象确实验过)。[项目检查](../../scripts/content-verification/project-checks.mjs#L50-L70)在某个对象身份和值核对成功后把该对象标为通过。[阶段记录](../../scripts/content-verification/observations.mjs#L5-L41)按路线、阶段记一次，未带对象键。两种检查各有用途。

**[INFERENCE]** 假设同一个检查处理船票和船舱，要求每件都验报价与扣款。只验船票报价和船舱扣款，两个对象都出现过，两个阶段也都出现过。现有两组状态不足以证明四项都完成。该例是从代码推演的组合风险，未在项目上复现。现有契约也没有承诺自动做这种组合。

**先用已有解法。** [当前商店样本](../../tests/projectVerification.test.mjs#L19-L42) 已把报价和购买拆为两个 `target` 检查，并通过前置依赖串联。能这样表达就沿用。必须在一条连续操作内证明多件对象各自经历了哪些步骤时，才考虑在原 `checkpoints` 增加可选的目标约束。只列项目明确要求的组合，不自动把每个对象和所有路线配对。缺一项为 `unverified`，实测身份或金额错为 `failed`，抽查不能补齐缺项。保留完整通过、交叉遗漏、同价错物、重复上报和全局暂停只需一次的对照。

### 投入与停止条件

**下一步建议**是在隔离副本用现有判卷做错价和漏改对照，同期用河图做第二批选关，暂不改核心、发布 SDK 或改动在用游戏。分别看误放行、误拦、首交正确、作者和验收总用时、返工、维护独立期望的成本。对照旧流程时保持底稿、任务、验收和模型条件相同。能拦旧流程漏掉的错误且健康样本仍通过，或留出任务有净节省又不降低覆盖，才值得推广。若成本来自反复手填期望、没有新的判断，就停在既有方法。玩家能否发现和愿不愿意继续，要看获授权的正常试玩。正式包、设备表现和资产分发权另验。文中的新对照和可选扩展均未执行。

## 自我蒸馏与最优性复核

**用户决定：设计执行大纲并开始执行。** 上轮外部机制四批已完成；这轮对框架做内部提纯。把已发生的开发、返修和反例变成下次更便宜、更可信的工作方式，不训练模型，不让模型根据自己的评分修改规则。仅在框架及隔离副本操作，不改在用游戏、正式 SDK 库或玩家数据，不替真人批准体验。

### 本轮执行大纲

| 顺序 | 交付 | 验收与停止条件 |
| --- | --- | --- |
| P0 可信度 | 先对照当前模板和实际旧制品，再验两行 `sku` 的对象错配。已证实才改现有创建和复验入口 | 不兼容时零项目写入；兼容包能安装、类型检查、构建、操作。第二行漏验与实际错扣分开，批量、同价异物与代表性检查各留对照 |
| P1 日常工作 | 统一首页、指南、生成项目和 SDK 用法，分开工作区、锁包与成品 | 已知目标无新增必经命令，未知来源、审批恢复和发行各有直达入口，旧版本不因新模板被强制迁移 |
| P2 判断经验 | 从旧报价、误判菜单、换阵与资产返工提炼“症状、反证、适用边界” | 复用原技能与读物，区分正常/错误样本、实机与真人，不新增评分体系 |
| P3 实现减法 | 提取已有选路重复计算，保留内建和项目判据差异 | 对照新增、连改、撤销、删除、未知改动、检查顺序与覆盖。无等价证据不动其他架构 |
| P4 生产对照 | 用隔离新项目与已有项目副本走建项、修改、验收和恢复；实际 SDK 与成品各取证 | 同条件保留不通过项与健康样本，报告检查、时间和边界。商业游戏接入、真人偏好和长期收益只认相应实证 |

**建议做一次有范围的自我蒸馏。保留核心架构，优先收紧验收结论、统一版本和能力入口，再看真实返工是否值得自动化。** 现有证据支持对小中体量 2D／2.5D 持续生产沿用纯规则、可选插件、薄宿主和仓外锁包；不能证明这套流程最优，或已覆盖任意 3D 规模、平台和玩家体验。判断依据是相同风险下，从需求到独立确认的总投入和漏错，不是包数、命令数、报告长度或测试总数。见[近期主次](commercial-slice.md#首作优先级与专业制作)、[前次精简取舍](framework-simplification.md#否决方向与理由)。

### 为什么值得做，为什么不全面重构

这次只静态对读了入口、源码、包内声明和已有实验。下表是既有记录，不是新跑的基准，任务和分母不同，不能合并算效率分。

| 决策 | 可核证据 | 取舍 |
| --- | --- | --- |
| 改稿是否强制经内容工具 | [五题三轮](semantic-selectors.md#复杂改稿的三轮实操)已知文件时两边各 15/15 首交通过，直接编辑逐对更快，五题合计作者时间中位数 103.260 对 168.474 秒。未测意外覆盖，题面不要求回执 | 不再优化“让所有人走工具”。已知目标直接改后独立验；多人冲突、批准、逐笔撤销风险保留事务路径 |
| 定位是否每次先查 | [未知文件](semantic-selectors.md#不预告文件名的九对操作)先 `find` 仅 4/9 更快；[同一次选取](#从症状定位三组对照)只在旧报价题减少查询，三题输入字节都增加 | 名字不明查对象，当前值来源不明再查本局；不强推选择器、全量上下文或 F8。选取组还识别了保底后的显示值，不能只看秒数 |
| 省操作是否等于省时间 | [单批三题](semantic-selectors.md#提交后的实机复验)入口加载 9→5，总耗时中位数 10.811→10.866 秒；[另一个双项目批次](semantic-selectors.md#同一工作区的双项目复验)共用进程、隔离页面等调整后 7.004→4.601 秒 | 以同任务总耗时和检查遗漏为准。已有批内复用，不推常驻服务；不能把后者全部归功于某一项调整 |
| 什么能跨项目 | [河湾初猎](semantic-selectors.md#仓外在制游戏验证)拉出了多 HTML 入口，成长核账仍在游戏；[深谷](commercial-slice.md#第三批在神骸军团的实际验证)能找出提示漏显、补救和共同解，但换阵收益随目标改变 | 共享入口、取证和核对方法，不共享业务阈值。源码有能力、项目锁包、项目实际使用、第二次少返工是四种不同证据 |
| 自评分能否指导创意 | [已封存对照](game-design-judgment.md#六款游戏的正式结果)一份真人答卷六对中五对都不选、一对并列；[画像复核](persona-playtest-panel.md#这次试跑暴露的误判)曾把选帧遗漏误判为功能缺失 | 不训练“框架喜欢的游戏”。把误判转成检查问题，保留真人在正常流程中的取舍。不能由一个人的答卷推断市场或当前技能效果 |

[宿主](../../packages/core/src/plugin.ts)已负责显式依赖和逆序清理，[运行时存档](../../packages/plugin-runtime/src/versionedSave.ts)按格式迁移、拒覆写坏档和未来格式，旧报价如何继续由游戏决定。这些边界在失效时能明确找谁修。没有目标设备的长局、峰值或制作工时证据指向核心为瓶颈，不为精简合包、换语言或统一场景树。反过来，有插件不等于有成品：[渠道记录](../RELEASE_DELIVERY_RECORD.md#4-已知限制与未验证范围)中的桌面模板、离线 Steam 和旧 3D 切片不证明商业游戏已可安装升级、在线发售或达到目标负载。

### 两处优先反例

**1. 开新游戏：当前模板和已有 SDK 不是同一批产物。**

- [首页](../../README.md#先选当前任务)和[内部夹具说明](../../games/README.md)建议先运行无版本的 `sdk:pack`。但[打包器](../../scripts/pack-local-sdk.mjs#L170)默认用[根版本](../../package.json#L4) `0.1.0`，已有目录拒绝重打。本机该目录已存在，`latest.json` 指向 `0.3.2`、22 包。不代表其他机器或项目也用它。前四批的 24 包是临时完整包，不曾提升到这里。
- [新建项目](../../scripts/game-kit-sdk.mjs#L154)默认读取 `latest`，复制当前[行动适配器](../../scripts/new-game/action-adapter.ts.template#L1)。它从 `@game-kit/plugin-dev-console/pure` 导入 `ProjectContent`。[工作区](../../packages/plugin-dev-console/src/pure.ts#L30)导出此类型；本机 `0.3.2/game-kit-plugin-dev-console-0.3.2.tgz` 的 `package/dist/pure.d.ts` 没有。该版清单也没有 `plugin-selector`、`plugin-pixel-world`。**[INFERENCE]** 此环境按首页先打包会遇到同名版本；跳过打包直接用默认旧包建新项目，安装成功也不能期望当前模板通过类型检查。没有执行这两条命令，不能据此断言已有老项目失效。
- 为什么已有检查不能代答：[SDK 测试](../../tests/externalSdk.test.mjs#L27)用当前源码打两版临时包；[消费检查](../../scripts/sdk-consumption.mjs#L62)核对适配器实际打入的运行时入口，类型导入不在其中。两侧 `audit` 成功和已加载包身份匹配，也不要求两套业务观测相等。[内容实机复验](../../scripts/content-verification/runtime.mjs#L20)的规则和 Vite 页面使用工作区别名，页面关闭项目 Vite 配置。它能证明这次开发环境的操作，不是锁定 SDK 或发行目录的等价证明。
- **建议**：把“使用已有兼容包新建”与“维护者发布新版本”分开。现有入口在写项目之前说明模板所需能力和缺项；不兼容则拒绝并给出显式版本选择。不自动发版、移动 `latest`、改旧包或强制旧游戏升级。用临时目录对照【当前模板×当前候选】【当前模板×旧制品】【既有项目×原锁包】，选择一个无关插件缺失但仍应能建的反例。核对实际安装、项目自身类型检查、构建、最小操作；旧制品缺声明证据与确实不兼容分开。只有承诺等价时，才用同一组输入对照关键业务输出。

**2. 改商品：执行了购买检查，未必买到了改价的商品。**

- [项目夹具](../../tests/projectVerification.test.mjs#L12)有 `ticket` 船票和 `cabin` 船舱。`goods.cost` 选报价、购买和旧报价，但规则取 `ticket`，按钮与期望取第一行。测试实际改的是第一行。[影响分析](../../packages/game-cli/src/contentImpact.ts)知道反向引用；[项目选路](../../scripts/content-verification/project-routes.mjs)按字段映射并按检查 ID 去重；[处理器](../../scripts/content-verification/project-checks.mjs)要求至少一次非空比较；[报告](../../scripts/content-verification/index.mjs#L172)把检查结果映回触发原因。接口允许项目自己遍历改动，但不强制标明各次观测究竟核对了哪个对象。
- **[INFERENCE]** 如果只改第二行价格，仍可核对第一行并把这条购买检查关联给第二行。两行同改也可能只验第一行。此为对现有夹具和契约的静态推演，不是已复现的线上漏错。框架可以正确报告“已执行登记检查”，问题是读者可能据此误判“改动对象已通过实机核账”。[限定改动](../AI_GAME_TOOLS.md#直接编辑后验收)只能限制改了谁，不能证明买了谁。
- **建议**：先把这两例加入现有夹具。沿用项目检查，区分“触发路线的对象、实际观测的对象、仅受影响或代表性抽查”。实测键要来自所操作的控件、成交事件或独立结果，不能复制请求中的 ID 当证明。项目承诺逐对象核对却缺观测时记 `unverified`，实收不符才是 `failed`。确实只能买船票的项目可以只声明代表性检查；文件级、整体约束和批量统计不强行逐行开浏览器。测只改首行、只改次行、同价异物、两行同改漏一行、完整批量核账及仅改译名。对照每个目标实际被执行的行为，不只数通过条目。

### 自我蒸馏怎么执行才有收益

1. **先处理会导致误用的交界。** 先做独立反证，若现有机制能区分则不增接口。统一日常指引：例如首页首段和[基线](../ASSESSMENT.md)曾写 3D 仅隔离实验，实际已有[可选像素世界](../../packages/plugin-pixel-world/package.json)，但这不代表已具备通用中体量 3D。保持一个当前用法入口，历史快照标明适用条件，不删历史实验。对仓外 2D／2.5D，开新局、改一次、核对一次应无需读完研究史。
2. **再从返工提取最小经验。** 只在出错、误判、重复手工或代价明显时，在原项目交接中保留“原本要做什么 → 第一处偏差 → 哪条证据改变了决定 → 一个相反例 → 何时不适用”。已知确定错误进回归用例，一次高损失风险也可立刻处理；入口误导改原指南；游戏偏好留[项目记忆](../DESIGN_WORKFLOW.md#设计记忆的读写)；独立项目反复遇到同一约束、且能验证不用时无成本，再抽共享接口。既有问题可复用原练习，不新增经验库、总评分、遥测或强制填表。
3. **游戏品质另判。** 第二个局面或第二批资产，用正常入口查玩家是否能看出线索、换一种做法是否真的改变后果、结果是否影响之后的选择。若规则无差异，修规则；有差异看不见，查画面与时序；看懂仍不想继续，回到创意或目标。不把复算、像素一致、模拟画像或脚本获胜写成玩家认可。正式体验、存档支持范围和上架由游戏侧决定，不自动回收素材或玩家数据。
4. **最后才决定默认化。** 下次获授权的仓外迭代，拿相同需求、版本、风险与验收标准，比较现行最短路径和候选流程。已知目标、未知来源、需要回退三类分开，保留未用于调校的第二对象或另一项目作反例。记录首交正确、误放行、误拦截、返工、作者与验证等待时间及维护判据的投入。事故预防看能否拦住真实反例并让健康样本通过；效率改动要求独立新任务仍有净节省且不减保护。只省调用不省交付、只在原题有效或靠放宽判据获益，就保留按需或撤回，不升级为常规门禁。没有实际损失时停止继续加工框架。

### 本轮执行记录

上文两项为**实施前**假设。以下均用隔离副本，不代表在用商业游戏发生过相同错误。

- **版本反例已复现**：本机 `0.3.2` 配当前模板离线安装成功，工作区与安装侧适配器 `audit` 均成功，后者只加载 `core`，旧清单的文件身份未经证实。项目自己的类型检查退出 2（TS2305 缺 `ProjectContent`、TS2353 缺 `content`，另见 TS7031）。新建项先隔离验证，旧包在写项目之前拒绝，目标目录不存在。另一个临时既有项目按旧 API 锁回 `0.3.2`，编译并运行得到 22 分；再接入无改动，锁文件字节保持。见[版本使用方法](external-game-consumption.md#日常多项目协同命令速查)。
- **对象反例已复现**：只改 `cabin` 8→12，原报告给了 `cabin.cost` 购买通过，证据却是 `ticket` 报价 7、余额 13。已把[逐对象核账](../AI_GAME_TOOLS.md#哪个对象确实验过)与代表、整体和原有路线分开，开发检查标记工作区环境。逐对象检查需要项目提交独立的实际键，框架不能替项目证明键的来源。
- **工作流与经验**：已知文件直接改，保留事务；只读 `verify` 和 `snapshot` 帮助不依赖先读项目数据。原技能收录[四个返工对照](../../.agents/skills/game-design/references/evidence-anchors.md#返工时先找能让自己改判的证据)与[反转题](../../.agents/skills/game-design/evals/execution.md#返工时能否改判回归题非真人证据)。项目和内建路线按相同规则计算多步修改后的最终差异，不合并其业务判据。

#### P4：换一份数据、换一个实际交付入口

**独立验收按真实目标判断。** 另建临时双摊位商店，主键换成数字 `serial`。走正常入口，按按钮，读取页面成交号和余额，不从目标请求回填实际号。[逐对象样本](../../test-results/self-distillation-1798524415714577200/independent-coverage.json)与简报、详细原因一致。每种条件只进场一次。

| 条件 | 实际观察 | 结果 |
| --- | --- | --- |
| 只改 62 号，与 61 号同价 11 | 应剩 24，也实剩 24，收据却是 61 号 | 62 号 `failed` |
| 两件同改，只核 61 号 | 61 号成交后余额 23；没有 62 号收据 | 61 号通过，62 号 `unverified` |
| 两件同改，同一页逐一成交 | 每笔核对成交号和余额 | 两件均通过 |

**独立构建。** [安装与成品记录](../../test-results/self-distillation-1798524415714577200/consumer.json)。在系统临时目录打完整 `0.0.0-compat-trial`，24 包、74 个声明入口、72 个 Node 入口，两个 Electron 专用入口不作普通 Node 导入。另建仓外游戏，实际离线安装 7 个 SDK 包，核对 npm 锁定版本。一次动作奖励改为 37，用改前快照按 `act` 的两列复验。项目自身类型检查与构建通过。适配器安装核对只实际加载 `core`，不声称覆盖其他包。Vite 预览已构建的 `dist`，普通入口无开发桥，目录前后摘要相同，未动本机正式 `latest`。

首次工作区复验发现 375×812 竖屏切换至 844×390 时，画布曾按旧位图比例占到 844×1827.53，五个采样点全落在视口外。截图发生在布局恢复后，单看静帧会漏掉这一拍。模板把网格行列限于容器，保留原来的命中与裁切检查。重建后工作区[竖屏](../../test-results/self-distillation-1798524415714577200/reward/view-2.png)、[横屏](../../test-results/self-distillation-1798524415714577200/reward/view-3.png)均通过；[成品](../../test-results/self-distillation-1798524415714577200/built-reward.png)在 Edge 连续设置七次视口，分别核对完整画布边界，随后点击、空格、回车得 37、74、111 分，刷新归零，未见页面异常。这是桌面 Edge 视口实验，不是真机旋转测试。

**改稿与回退。** [同底稿双路径](../../test-results/self-distillation-1798524415714577200/workflow.json)使用固定修改脚本，两个任务交错先后，每条路径各一次。直接组留快照、修改并带字段范围验收；事务组预览、核内容、批准并复验。每题两组输出字节一致、检查清单相同。独立判卷验证规则、浏览器和恢复；另在各自目录用原稿或事务回执还原，再验全项目指纹。四次均通过。

| 任务 | 直接路径毫秒 / 回传字节 | 事务路径毫秒 / 回传字节 |
| --- | ---: | ---: |
| 灯塔命中文案与颜色 | 2667 / 4841 | 2737 / 2473 |
| 哨站罗盘改价并保护旧报价 | 3477 / 4352 | 3725 / 4449 |

时间含本机启动、修改与开发复验，不含准备、独立判卷和还原。回传字节含快照或回执，指终端输出，不是 Token。另以名称定位到 `relic-compass`；同一哨站完整 `content --help` 3876 字节，专用 `content verify --help` 814 字节，后者不说明写入操作。这不是新旧 CLI 的提速对照。单次、后台并有回归，不推断速度优势；首次建项没有 Git 原稿时快照也有成本。

**判断经验抽检。** [四题八份答卷](../../test-results/self-distillation-1798524415714577200/decisions.json)由同一 `smol` 角色在独立上下文回答，不提供评阅要点。对照同一手册有无新增反例段，题面改为码头、整理、绕路与船旗。两组都区分了票面和实扣、点偏与整理失败。带反例时更明确要求验证下关决策和实机共用范围，但船旗题未完整交代单船应隔离的对照。各题各条件仅一次，题意与范例相近，不能证明迁移增益或玩家偏好。维持按需参考，不设强制流程。

#### 本轮验收与停止条件

**P0–P4 的框架工作已完成。** `npm run check` 通过 40 个类型项目与 52 个边界目标；`npm run build:starter` 与 `npm run build:starter:standalone` 均通过，`npm run test:e2e` 3/3。首次全套暴露工作区哨站复制到系统临时目录时 `stressStage.ts` 请求 500，改为复用已有的工作区内隔离目录，使其能按原项目解析 PixiJS；另有一次分裂顺序测试超时。末轮 `npm test -- --maxWorkers=1 --reporter=dot` 147 个文件共 1107 项，1106 项通过，商店旧报价与购买音效的子进程超过 25 秒。按原超时单独执行 `npm test -- --maxWorkers=1 tests/contentVerification.test.mjs --reporter=verbose`，10/10 通过（该题 7.238 秒）。未放宽断言或超时，不声称全套一次全绿或已消除时延波动。

**采用与保留。** 保留按对象核账、模板兼容预检和直接修改后的按需验收。未修改在用商业游戏、历史发行物或正式 SDK 指针。不要仅凭两题计时推广加速结论。后续只在目标项目需要逐对象承诺时注册相应检查；真实采用率、持续改版净节省、目标设备和玩家偏好分别取证，不默认再扩建通用系统。

## 已执行的外部机制蒸馏

**用户决定**：按推荐顺序设计并执行四批蒸馏。以[框架边界](../FRAMEWORK.md)、[商业制作顺序](commercial-slice.md#首作优先级与专业制作)和[仓外消费决策](external-game-consumption.md#已拍板决策2026-12-23)为约束。保留纯规则、薄宿主、按需插件、本机离线版本包。只在仓库、内部夹具和隔离临时消费者中验证，不操作在用游戏、玩家存档或正式版本库。

## 执行路径

1. **看清这一次**。先改哨站确定性的车队提示，玩家看到本次实际变化；开发者在当前界面只读选取，按稳定键、局次、步骤查默认值、本局来源、被采纳的值、上下限及实收。来源必须有创建或装载记录。用接受、拒绝、低船体、双语与旧报价反证；不重写玩法或调参协议。
2. **按改动验收**。复用 `content verify` 和已有项目注册，项目提供按字段或资源选路的规则及独立判据，框架负责旧新差异、前置、隔离、覆盖与失败证据。以非 `id` 主键的独立项目验扩展。JSON Schema 从正式表定义只读导出，不替代验证。与[新项目与自动验收](semantic-selectors.md#新项目与自动验收)共享入口。
3. **跟踪持续生产**。沿用资产身份，按输入、加工规则、产物和消费者依赖生成变更影响和需复验的路线，未知动态输入不静默通过。伪本地化和参数诊断覆盖动态预告；不做全局缓存、不宣称译意正确。
4. **绑定交付证据**。先完成隔离打包、安装消费、声明核对，再用旧档续玩和最终静态包无桥路线核对交付。真实旧程序、旧内容替换、纯规则样本分开报告。历史版本不能自动改写；无授权旧版或平台条件时明确证据缺口。

随机用途对照和操作时间线为按需开发侧诊断，不改变现有种子映射、常态采样或性能门槛。各批先接生产入口再做反例，最终合并运行仓库门禁。下文调研及实验口径为设计依据，不等于验收结果。

**结论：把一次改稿从画面追到正式规则，再让游戏自己证明改对了。** 第一件值得试的是查清玩家眼前某个数从哪里来，而不是再加一种编辑语法。第二件是让仓外项目能带上自己的验收路线。第三件与前两件独立：下次打 SDK 前，明确检查用的版本，保护已发布的制品。若即将发包，第三件先做。

| 投入顺序 | 给制作者的实际能力 | 成本主要在哪 | 什么时候不扩建 |
| --- | --- | --- | --- |
| 先试一例 | 点到一个数，看默认、覆盖、当前值、界面承诺和结算差异 | 中：项目要标出少量关键值的来源 | 两个不同问题都用现有摘要就能快速解决时，只保留针对性断言 |
| 下一项 | 由项目登记改动影响哪些可执行检查 | 中：拆开公共执行和游戏判断，保留覆盖缺口 | 只接一个项目、没有第二套重复判断时，留在项目脚本 |
| 下次 SDK 出包前 | 能说明项目装了什么、检查跑了什么，旧版仍能还原 | 小至中：先隔离发布和查包，再做消费对照 | 不为本地发包先建云仓、版本机器人或兼容所有模块系统 |
| 第二批资产或内容时 | 只重做受影响的产物，拿真旧版验证续玩 | 中至高：补依赖来源、保留旧版样本 | 同工具原有检查已足够，或还没有承诺支持的旧版时不做通用化 |

成本为相对工程判断，不是工期或实测收益。以下列的是建议与待验反例，不代表已有命令或通过结果。

## 使用与验收边界

- **画面**：`npm --workspace @game-kit/p1-2d-outpost run dev`，开发页加 `?inspectValues=1`，按 F8 后点商品或车队预告，Esc 取消。选取层只消耗这次点击。报告在游戏下方列出实际文本、规则、来源、局次与步，下一步对照结算；换局、批量恢复和无对应操作不冒充实收。`save` 表示确实读取存档，`session` 不是存档；不从价格猜测覆盖来源。普通页不开检查层。`?pseudo=rtl` 或 `?pseudo=ltr` 用当前语言压力预览车队，`data-message` 与提示详情给参数检查结果。
- **项目**：`ProjectContent.verification` 声明 `fields`（表→字段→检查 ID）、`files`、`create`、`remove` 和 `requires`（前置 ID）。可信项目在 `src/dev/content-checks.mjs` 导出相同的 `domain`、`source`、按需 `modules` 与 `checks` 字典。`async check({runtime, tables, before, affected, samples, observe})` 用 `runtime.visit(samples, async page => …)` 从普通入口操作，`observe(说明, 实际值, 独立期望)` 核账。`runtime.oldRules()` 仅为替换旧内容，不是历史版。没有核对、未映射、前置未过和未知行序均不放行。沿用 `content snapshot`、`content verify --previous …` 与批准复验，例见 [sku 项目](../../tests/projectVerification.test.mjs)。只加载本机可信项目，不从内容或录像选择可执行路径。`node scripts/content-schema.mjs --game p1-2d-outpost` 或 `--project DIR` 输出 Draft 7，另存后自行关联编辑器；不取代引用或写权限校验。
- **资产**：`node --experimental-strip-types scripts/asset-impact.mjs --config tools/asset-pipelines/presets/dark-amber-pixel/asset-impact.json` 输出快照，`--before 旧快照.json` 对照。`changes` 列失效原因，`reviews` 指明页面，`checkIds` 供制作者选路；不执行清单里的字符串。缺依赖扩大到全部复核并退出 2。示例跟踪九宫格加工与主题 CSS，不宣称实际加载图片。
- **交付**：`npm run sdk:pack -- --out 临时根 --version 新版本` 在检查后提升完整版本。`--only core,plugin-runtime` 等子集输出到独立候选根，按打印的 `--release-root` 使用。`node scripts/sdk-consumption.mjs --project DIR` 对比同一项目的工作区和本机安装包 `audit`，只对实际加载的 SDK 入口报告身份；旧清单缺逐文件摘要时不能声称文件相同。`node games/p1-2d-outpost/verification/save-history.mjs` 比较固定提交、隔离内存档和新规则。`node scripts/play-evidence/static-delivery.mjs --dir games/p1-2d-outpost/dist --route scripts/play-evidence/outpost-static-route.mjs --out 新报告.json` 走无桥成品路线，另一次加 `--baseline 旧报告.json`。独立报告目录、加载、路线及结果，不等同于桌面安装、线上平台或法律结论。
- **按需诊断**：`compareRandomOpportunities` 用流、种子、局部序号、用途、机会和有序候选池对照，保留增删与错位。哨站 `buildShopFromCatalog` 最后一个可选回调在原抽取后记录，不重抽。普通开发入口 `?traceActions=1` 在浏览器 User Timing 记录最近 128 次本地输入对应的规则、存档、反馈和画面提交，不自动分析 GPU、长帧或真人体验。

## 四批交付结果

**工程验收**。工作区 `npm run check` 通过 40 个类型检查项目、52 个纯入口与边界目标。`npm run build:starter`、`npm run build:starter:standalone` 成功，`npm run test:e2e` 3/3，哨站 `test:e2e` 7/7。最后一轮 `npm test -- --maxWorkers=3 --reporter=dot` 的 147 文件、1098 项中有三项超时；原超时值串行重跑 `authoringPaired`、`designLibrary`、`personaWorkflow` 三文件 41/41 通过。分开报告，不声称最后一轮并行零失败。

1. **实际判断**。Edge 通过正常操作验接受与拒绝、语言切换、窄屏扩张、从独立存档按 13 购买再开新局恢复默认价 15。纯规则样本在船体 6、卡片伤害 8 时实剩 1，改动后续参数不倒灌。随机流测试保留新增、错位、不同候选池与删除的记录；浏览器有无按需时间轨道的同一操作，金币、船体、背包、回合和输入计数相同。没有测量长时开销或 GPU 时延。
2. **新增项目**。[独立 `sku` 商店](../../tests/projectVerification.test.mjs) 从工作区外通过真实 CLI、Vite 与 Edge，调价验证报价前置、购买扣款、旧报价和受影响依赖，译名只跑文案。错扣、前置失败、重排、缺处理器、删引用、未知文件与修复后开页均按预期处理。[Schema 测试](../../tests/contentSchema.test.ts) 对照正式字段与残缺草稿。已有内建项目保持专用检查，不要求新游戏复用游戏名。
3. **生产变更**。[资产测试](../../tests/assetImpact.test.mjs) 6/6，含隔离九宫格主题 CSS/TS 重编译、同路径换内容、移路径、共享、重选和依赖不明。`inspectMessage` 对照现有插值规则；哨站 375 像素宽 RTL 压力样本仍可接受与拒绝。没有把资源 ID 当作图片被解码、伪译当作真实译文或自动执行资产脚本。
4. **交付证据**。临时完整 SDK 共 24 包，74 个 Bundler 声明、72 个 Node 导入通过；Electron 专用 `main` / `preload` 只核对声明和解析。Pixelfx 的 `vendor/LICENSE`、`vendor/NOTICE.md` 在真实安装目录核对。无声明的自有包不自动授权 MIT。候选不提升；并发、同版本覆盖、坏声明、缺依赖、缺安装、错版本、同版入口被改均有反例。未更改正式版本库。
   - [历史档](../../games/p1-2d-outpost/verification/save-history.mjs)：`bc6ac1a` 的格式 1 直升和经 `73a863e` 中转一致；旧档报价 15，购买剩 25。`73a863e` 使用当时支持的调参报价 13，旧卡片船体代价 −1 仍保留，不能把今日默认 −4 写回旧卡。仅用历史源码和隔离内存槽，未证明历史发行包、旧局复算或真实用户数据升级。
   - [最终静态包报告](../../test-results/distillation-final.json)：含 Vite 依赖清单与许可文件在内 13 个文件，路线实际加载 8 个。普通入口选商人、采集、侦察、接受，金币 68→86、船体 7→3。复测[基线](../../test-results/distillation-release.json)时目录、加载集合、输入和结果均相同。未接入调试桥，不是安装器、线上平台、所有素材授权或正式游戏放行。

### 从症状定位：三组对照

**结论：来源可疑时再选取，不宜强制每次先读完整报告。** 在哨站隔离副本上从正常入口操作，分别注入[错误中文提示](../../test-results/distillation-triage/A.png)、在保存并退出后把[默认价 15 改为 12](../../test-results/distillation-triage/B.png)、保留[正确预告](../../test-results/distillation-triage/C.png)。第一轮临时目录有 Pixi 预打包报错，未采用；改用工作区内独立副本，要求无页面异常和失败响应。F8 选取与实收区分出提示差异、正确保价和正常扣款。未改正式配置。

[六份只读答卷与查询](../../test-results/distillation-triage/pairs.json)。同一模型角色 `smol`，每题每组各一次、交错顺序、无共享对话。两边只给症状、实际文本和操作前后值，同一份可检索的游戏源码，最多五次短字面量检索或局部读取。实验组另给同次选取与结算 JSON；不预告文件名。没有读写游戏、运行新命令或交修复补丁的权限。字节是初始题面和增量返回文本 UTF-8，不是总上下文、Token 或账单；耗时从给题到末答，含模型等待，不含事前浏览器采集。不是完整 CLI、`find`、`guide` 或回放工作流之间的对照，也不是人工实测。

| 题目 | 普通检索：查询 / 字节 / 毫秒 | 附选取：查询 / 字节 / 毫秒 | 核对结论 |
| --- | ---: | ---: | --- |
| 错提示 −1，实际 −4 | 5 / 3900 / 23506 | 5 / 5217 / 23874 | 都定位提示。普通组建议直接用卡片名义值，遇保底仍会错；选取组指出恢复已算好的 `{hull}`。 |
| 旧报价 15，新默认 12 | 5 / 2700 / 26110 | 2 / 3469 / 11980 | 普通组不能区分存档与调参；选取组说明读档保价、下局生效。两组均未建议改写旧价。 |
| 正确预告 −4 | 5 / 5248 / 24295 | 5 / 6535 / 22791 | 两组均正确保留。 |

只有保价题减少查询，三题输入字节都增加。证据只支持选择性使用，不足以推断普遍提速、降低开销或误改率。两个对象的登记与读档关系见[项目接入](../../games/p1-2d-outpost/src/dev/valueInspection.ts)，目前只支持显式接入的 DOM 目标，不扩建全场景编辑器。

## 实施前的判断与上游资料

以下「未修改」「尚未接入」等描述只表示调研时状态，当前入口和验收以本文前半部分为准。

## 优先级依据

[复杂改稿实测](semantic-selectors.md#复杂改稿的三轮实操)是既有研究，不是本次重跑。按校订后的 `measured` 口径：同一底稿、已知文件、五题三轮，两边各 15/15 首交通过，直接编辑 15 对都更快。每轮五题作者耗时中位数 103.260 秒对 168.474 秒，工具调用 18 对 33。没有计费 Token；题面没有要求两组都交审批回执、浏览器结果，也没有测无预警的覆盖。因此应支持直接编辑和独立验收，但不能据此取消批准或认定所有任务都应手改。

本机只读抽查 `.local/sdk-releases/latest.json`：`0.3.2`，`b0e022e`，22 包。该清单不含 [selector](../../packages/plugin-selector/package.json) 或 [pixel-world](../../packages/plugin-pixel-world/package.json)；其 `plugin-dev-console` 依赖中也没有[源码版新增的 selector](../../packages/plugin-dev-console/package.json)。这是一个合法的版本差异样本，不代表旧版坏了，也不等于哪个游戏装了它。该目录不是仓库依赖，复核时应注明实际版本而非假定 `latest` 永远相同。

## 已有的能力和真正的断点

- **改稿与复验**：[反向引用分析](../../packages/game-cli/src/contentImpact.ts)已经合并改前、改后两张引用图；[实机分派](../../scripts/content-verification/index.mjs)和[选路](../../scripts/content-verification/plan.mjs)仍在框架中点名哨站和灯塔。增量问题是第三个项目如何提供自己的验收路线，并避免误报覆盖，不是再造一套选择器。
- **仓外版本**：[打包](../../scripts/pack-local-sdk.mjs)按版本写本地制品，但 `--only` 也写 `latest.json`；[CLI 构建](../../scripts/gameKitBuild.mjs)发现仓外适配器后仍用[工作区源码别名](../../scripts/workspaceAliases.mjs)。工具检查时的代码与实际游戏包是否相同，需要单独说明。不能从这里推定已发生错验。
- **持续内容**：[局内档](../../packages/plugin-runtime/src/versionedSave.ts)写入三种版本，读取时只用格式号和状态；[哨站](../../games/p1-2d-outpost/src/core/saveMigration.ts)已有格式迁移。[旧报价复验](../../scripts/content-verification/outpost.mjs#L183-L225)已覆盖调价、保留和新局刷新；[旧侧加载器](../../scripts/content-verification/runtime.mjs#L20-L36)用当前代码替换旧内容 JSON，并非旧发布版。两种证据应分开。
- **交付**：[开发页资源对照](../../scripts/play-evidence/delivery.mjs)和[渠道模板记录](../RELEASE_DELIVERY_RECORD.md)已有不同用途，均不能直接替代目标游戏的成品验收。

本主题只做跨领域排序。单项执行仍回到已有专题，不替代[改稿实测](semantic-selectors.md)、[角色与地图](agent-sprite-forge.md)或[第四批交付](commercial-slice.md#第四批框架验收)。

[直接开发中的定位和验收](semantic-selectors.md#直接开发中的定位和验收)已另行确认按名称或主键查找、工作区批量复验、声明预期改动与越界检查。这里不重复立项。知道名字后从表里找到罗盘，交给该专题；点到某次旧局显示的报价，解释为何没用新值，才是第 1 项。遍历已接入项目，交给该专题；让新游戏自己定义如何证明一次购买正确，才是第 2 项。

**不要把旧评估当现状。** [核心](../../packages/core/src/plugin.ts)已经有类型化服务、显式依赖、清理和销毁边界；[运行时资源](../../packages/plugin-runtime/src/resourceScope.ts)已有在途共享、引用计数和晚到释放。手柄[归一化与改键](../../packages/plugin-runtime/src/gamepadInput.ts)、[浏览器读取](../../packages/plugin-runtime/src/browserGamepad.ts)也已存在，缺的是具体作品换手、焦点和真机验收。三维方面已有可选 `pixel-world`，但没有因此证明中体量 3D 制作能力。[两个内部游戏](../../games/README.md)是集成夹具，不能代替商业游戏采用率、性能或玩家认可。

## 1. 从画面查到这次结算

### 先拿一个实际矛盾试

哨站第二回合的车队事件有三份不同含义的信息：

| 位置 | 源码中的事实 | 能回答什么 |
| --- | --- | --- |
| [中文提示](../../games/p1-2d-outpost/src/ui/outpostView.ts#L181-L189) · [语言配置](../../games/p1-2d-outpost/src/main.ts#L181-L191) · [翻译回退](../../packages/plugin-i18n/src/i18n.ts#L74-L89) | 中文源文写死「+18 金币, -1 船体」；源语言直接使用调用处文本。英文词表是事件标题 | 玩家决定前可能获得的承诺。英文没有报数字，不等于报错数字 |
| [事件表](../../games/p1-2d-outpost/src/core/contentCatalog.ts#L106-L114) · [进入事件](../../games/p1-2d-outpost/src/core/outpostState.ts#L239-L252) | `convoy-t2` 默认 `hullDelta: -4`；创建卡片时允许调参覆盖 | 这次事件的名义代价。已生成的卡不一定等于磁盘最新默认值 |
| [接受或拒绝](../../games/p1-2d-outpost/src/core/outpostState.ts#L202-L214) | 接受按卡片值结算，船体至少剩 1；拒绝不扣船体 | 实际损失还取决于当时船体。不能把固定文本简单改成「一定扣 4」 |

这是**内部夹具的静态不一致**，未在浏览器复现，未修改。建议先由项目明确显示「名义代价并说明保底」还是「这次实际变化」。玩家看得到的值从当前事件与同一纯规则得到，翻译只负责编排；验收另用已知输入和独立期望检查，不能读取界面自身算出的预期。单独修这处不需要先建框架。

第二个问题用相反案例：改了[罗盘价格](../../games/p1-2d-outpost/src/core/shop.json)，为什么老局仍按旧价卖？[调参](../../games/p1-2d-outpost/src/dev/adapter.ts#L50-L79)有 `defaultSource` 和 `nextRun`，而[按钮](../../games/p1-2d-outpost/src/ui/outpostView.ts#L190-L204)读 `offer.cost`。保留旧报价是[已有承诺](../../games/p1-2d-outpost/src/dev/shopContent.ts)，不能把一切源值差异都当成界面错误。没有装载记录就只报「当前报价不同，来源未知」，不能从数值相等推断来自存档。

### 上游哪些部分值得拿

- [Godot 嵌入调试](https://docs.godotengine.org/en/4.8/tutorials/editor/game_embedding.html#interaction-mode)把游戏操作与选取分开，重叠时列候选；[PixiJS Devtools 场景面板](https://pixijs.io/devtools/docs/guide/features/scene/)和[实现](https://github.com/pixijs/devtools/blob/main/packages/backend/src/scene/overlay/overlay.ts#L195-L249)处理画布缩放与高亮。借交互，不照搬临时遍历改写节点 `interactive` 的做法，也不把[节点实例号](https://github.com/pixijs/devtools/blob/main/packages/backend/src/scene/tree/tree.ts)当稳定内容 ID。
- [Path of Building 数值分解](https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/src/Modules/CalcOffence.lua)与[来源展示](https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/src/Classes/CalcBreakdownControl.lua)示范怎样从结果追到加成、换算和来源。学按需解释，不移植其公式或复制第二份计算器。[Wesnoth 战斗预测](https://github.com/wesnoth/wesnoth/blob/master/src/gui/dialogs/attack_predictions.cpp)从战斗上下文取双方信息，区分概率和确切结果；[Showdown 分视角输出](https://github.com/smogon/pokemon-showdown/blob/master/sim/battle.ts#L35-L64)区分专属与公开信息。玩家预告不能引用结算后的隐藏结果，全知调试视图不能喂给盲玩策略。

**本仓的增量**：复用[动作预览、拒绝原因和流水](../../packages/plugin-dev-console/src/protocol.ts#L161-L325)、[事件父链](../PLAY_EVIDENCE.md#项目怎么采样)、[投影帧](../../scripts/play-evidence/projection.mjs)和[内容指南](../../packages/game-cli/src/contentGuide.ts)。开发期由项目仅为关注的按钮、实体或标签登记稳定键、实例代次、规则步、字段和来源。优先从暂停的副本或同帧记录选取，再返回已知默认值、被采纳的覆盖、应用边界、实际前后值和首处分歧。已知表项可转给现有 `content guide`；纯代码事件定位到项目规则，不伪造成能写的表。显示层无权提交动作或改档。没有记录的旧视频不能事后补出来源。

**最小对照**：同样只给症状和正常入口，不告诉操作者文件名。一题是中文车队代价，一题是旧报价，再留一个不应修改的正常例。基线用现有检索、`guide` 和回放；若 `content find` 已交付，两边都可用。记首次找到正确原因的用时、误改和接入标注成本。分别验接受、拒绝、调参、读档、新局和换语言；保底边界若普通路线到不了，另标纯规则样本。重叠目标、合并飘字、对象复用、旧帧或只有外框时列候选或未知，不自动写入。观察开关前后同一输入的检查点、随机消费及游戏动作数必须一致。无采样时不扫描渲染树、不记录逐帧全状态。

## 2. 项目自己带验收路线

现状不缺 `verify`。缺的是**第三个独立游戏无需改框架就能回答「这次改动验证到了什么」**。`ProjectContent` 有[文字版 consumers、checks 和纯校验](../../packages/plugin-selector/src/contentTypes.ts)，但执行器需另识别游戏、文件和检查函数。[稳定键差异](../../packages/game-cli/src/contentDiff.ts)使用自定义 `schema.key`；[回算候选](../../scripts/content-verification/index.mjs#L12-L43)针对现有两款使用 `row.id`，不能只放开项目名单。[实机对照配方](../../scripts/play-evidence/observation-recipes.mjs)还含预设的 15→12 等具体期望，不是任意改价的通用判据。

- [OpenRA 的四类检查接口](https://github.com/OpenRA/OpenRA/blob/bleed/OpenRA.Mods.Common/UtilityCommands/LintInterfaces.cs)和[调度](https://github.com/OpenRA/OpenRA/blob/bleed/OpenRA.Mods.Common/UtilityCommands/CheckYaml.cs)分开通用、地图、规则和序列，前提坏了不继续假验。[Playwright 夹具](https://playwright.dev/docs/test-fixtures#execution-order)和[执行器](https://github.com/microsoft/playwright/blob/main/packages/playwright/src/worker/fixtureRunner.ts)展示按需准备、按依赖清理。借职责和生命周期，不复制反射系统或启动第二个测试框架。
- **项目给事实和判据**：沿用可信本地[项目注册](../../scripts/workspaceAdapters.mjs)，把字段、文件或资源到检查 ID 的对应关系和正常入口操作交给项目维护。可执行浏览器代码留在开发侧，不能进入 `./pure`；由可信调用者选取，不能执行改稿 JSON 或录制里指定的脚本。预期来自独立样本或批准的目标，不能让被检查页面自报正确。
- **框架做覆盖核账**：改前、改后反向引用合并，按稳定键而非行号定位；全量规则和引用校验不裁剪。每项差异列选路理由、执行结果和证据。缺映射、动作没发生、旧基线拿不到、处理器缺失、顺序变化语义未知，都不能记为通过。保留 `failed` 与 `unverified` 的区别。直接编辑和批准提交共用复验，不共用写权限。
- **判定是否值得抽取**：用一个临时仓外项目，主键叫 `sku` 而非 `id`，无内置游戏名。调价要验扣款、前置依赖和旧报价；只改翻译不应跑经济长局。删除被引用项、只改代码、跨版本改绑、调换行序、未知路径和失败后再开页分别试。与完整已知路线对照漏检和多跑，要求能抓住相同的预置错误。若仍要给框架新增游戏分支，抽取失败。

### 直接编辑的低成本配套

从现有 `ProjectContent` **单向导出**本地 JSON Schema，沿 [VS Code 文件关联](https://code.visualstudio.com/docs/languages/json#_mapping-to-a-schema-in-the-workspace)和[语言服务示例](https://github.com/microsoft/vscode-json-languageservice/blob/main/src/example/sample.ts)提供类型、范围、闭合词表、说明和行内诊断。不向正式 JSON 塞 `$schema`，不自动改用户编辑器配置，不引入常驻语言服务。[现有校验](../../packages/plugin-selector/src/contentValidation.ts)中 `optional` 允许空字符串引用，不等于字段可以缺失；`guide` 的限量样例也不是完整枚举。跨行唯一、循环、旧新差异、写权限和玩法可达性仍由原工具负责。仅在未知字段或错误修正题上测；没有减少重试就不继续开发专用编辑器。

## 3. 下次发 SDK 前先对清版本

**先保留已有的好做法。** [接入和升级](../../scripts/game-kit-sdk.mjs#L55-L86)会核对所选包和传递依赖的摘要；`sdk:link` 已有独立临时输出目录。本机 `0.3.0/RELEASE.md` 还记录过 138 个导出路径存在、仓外实际安装与构建。要补的是跨版本复现和可重复执行的发布约束，不是首次创建仓外测试。

1. **不要让一次试包改写正式版。** [打包器](../../scripts/pack-local-sdk.mjs#L219-L287)默认取根版本，按包写进目标目录，所有成功构建都更新 `latest`，没有把同版本复用和子集发布分开。借 [npm 发布后版本不可重用](https://docs.npmjs.com/policies/unpublish)的约束：分次暂存，正式版本只创建一次，完整性与实际消费检查后再替换最新指针。`--only` 只作隔离候选，缺包、失败、并行构建均不得破坏旧清单、旧包及回退能力。本地仍离线，不要求 registry。
2. **验真实压缩包，不只验工作区。** [Are the Types Wrong](https://github.com/arethetypeswrong/arethetypeswrong.github.io/blob/main/packages/cli/README.md)能检查已有 `.tgz`；[入口解析源码](https://github.com/arethetypeswrong/arethetypeswrong.github.io/blob/main/packages/core/src/internal/getEntrypointInfo.ts)分开声明与实现、分开消费环境。本仓按 [Bundler](../../tsconfig.base.json) 和实际 Node ESM 用法选项验证，不把未承诺的旧 CJS 模式变成门槛。先用现有编译器与临时消费者查主入口、`/pure`、`/generate`，缺声明、漏 peer、二维包误带 Three、独立版误带 Steam 分别验。Electron 专属入口只在相应宿主验。第三方工具是可选开发检查，不是运行时依赖。
3. **把工具版本与游戏版本分开报。** [esbuild 的 alias 先于其他解析](https://esbuild.github.io/api/#alias)。[仓外 CLI](../../scripts/gameKitBuild.mjs#L57-L91)沿用工作区映射；[录制身份](../../scripts/play-evidence/project.mjs#L33-L49)已有 API 包摘要及声明的 SDK 版本。[现有测试](../../tests/externalSdk.test.mjs#L42-L100)甚至验证了 `install:false` 也可执行 `inspect/audit`，这对探索有用。保留此功能，但区分工具源码、项目声明、实际解析入口与交付产物。未安装只报工作区检查；实际消费试验从游戏目录用锁定包执行同一路线，不能通过框架别名补缺。仅版本号相同也不自动等于同一产物。
4. **分发声明跟着字节走。** [打包器](../../scripts/pack-local-sdk.mjs#L170-L208)对未写许可的包填 `MIT`，不能替作者决定授权。实查本机 `game-kit-plugin-pixelfx-0.3.2.tgz` 顶层只有 `dist/` 和 `package.json`；`dist/pure.js` 含 vendor 实现，抽查的 `pure.js.map` 有作者提示，没有完整 MIT 授权正文。[上游 LICENSE](../../packages/plugin-pixelfx/vendor/LICENSE) 与 [NOTICE](../../packages/plugin-pixelfx/vendor/NOTICE.md)在源码树。建议显式核定自有包授权，按实际引入的代码带出适用声明，另查最终游戏分发目录。这是单包抽查，不是全部 JS、全部游戏或法律合规结论。[Vite `build.license`](https://vite.dev/config/build-options#build-license) 可补依赖清单，不能据此认定内嵌 vendor、字体和素材都已覆盖。

**首个判别实验**：同一临时项目准备未安装、锁定旧包、显式联调、完整候选四种环境。选一个只有新包才有的入口；旧包可做工作区分析但不得报真实消费通过，新包要能实际导入，退出联调后恢复旧行为。另用重复版本、`--only` 和半途失败验证旧包仍可安装。不得借试验重打现有版本或改动在用项目。

## 4. 有真实生产需求再投入

### 让美术变更能找到受影响的页面

[Bevy](https://github.com/bevyengine/bevy/blob/main/crates/bevy_asset/src/meta.rs)分开本件摘要与含加工依赖的摘要，[处理器](https://github.com/bevyengine/bevy/blob/main/crates/bevy_asset/src/processor/mod.rs)在本件未变时仍核对依赖。[Godot ResourceUID](https://docs.godotengine.org/en/4.4/classes/class_resourceuid.html)让身份与路径分离；[配套文件](https://godotengine.org/article/uid-changes-coming-to-godot-4-4/)也有维护成本。沿用现有资产 ID，不再发明一套 GUID。

[资产清单](../../packages/sim-tools/src/assetManifest.ts)已查入包路径，[主题编译](../../tools/asset-pipelines/README.md#1-visual-bible-单一事实源编译器-compile_visual_biblepy--3-套视觉母版-presets)和[角色选稿](agent-sprite-forge.md#选稿编辑器与回收)都有局部过期判断。真正增量是跨工具反查：改一张九宫格 PNG，列出受影响的内联 CSS、TS、面板和实机路线，不重做无关角色。区别声明的输入、实际加工产物、运行时所用资源。[哨站商店](../../games/p1-2d-outpost/src/ui/shopMedia.ts)用看似 PNG 的键选取内联 SVG，不能以路径相同宣称页面解码过那张 PNG。

先做只读影响报告，复用已有摘要，登记配方、实际输入、加工器版本和产物。用同路径换内容、同内容移路径、动态依赖缺失、两件共用一张图、旧候选重选和未选资产反证。未知依赖扩大复核范围，不静默跳过；比较全量重建结果、漏报、误报和耗时后再决定是否需要缓存。不接管运行时 `ResourceScope`。

### 让正式包和真旧档成为独立证据

[Factorio 迁移](https://lua-api.factorio.com/latest/auxiliary/migrations.html)区分改名、换类型和重复执行。[本仓手册](../../.agents/skills/game-design/references/release-readiness.md)与[巡线测试](../../tests/snowlineHistory.test.ts)已经区分读档、续玩和复算，不需要重写规范。新投入是把获准保留的旧发布包、隔离测试档、可见承诺和下一步动作接到同一条项目路线。先测格式号没变而价格、物品 ID 或任务变化；再比较直升、逐版升级、重复读入、补偿仅一次和新版档回旧版时保护原件。内容兼容由游戏决定，框架不应因任意版本变化自动拒读或补偿。无旧规则就不声称历史回放一致。

[无桥观察](../../scripts/play-evidence/capture.mjs#L52-L112)当前仍启 Vite 开发服。成品验收只在项目发版时增加独立来源：以最终目录文件摘要绑定静态包，辅以 [Vite manifest](https://vite.dev/guide/backend-integration) 解释动态入口和依赖，另记这条路线实际加载了哪些资源。分别报告包相同、加载集合相同、操作结果相同；同包不同路线多加载资源不是换包，同名目录换掉未访问文件仍是不同包。保留原开发页严格对照，不放松历史 `unverified`。桌面安装升级、Steam 在线和移动真机各自另验。

### 小而独立的按需方法

| 触发场景 | 可借鉴机制 | 反例与退出条件 |
| --- | --- | --- |
| 数值修改会改变抽取顺序 | [DCSS 随机流](https://github.com/crawl/crawl/blob/master/crawl-ref/source/rng-type.h)、[种子失配经验](https://github.com/crawl/crawl/blob/master/crawl-ref/docs/develop/rng_guidelines.md)和[共同随机数讲义](https://www2.isye.gatech.edu/~sman/courses/SISMID/Unit05a-ComparisonViaSimulation.pdf)。[现有策略随机](../../packages/sim-tools/src/balance/episode.ts)与游戏已分开，[哨站](../../games/p1-2d-outpost/src/core/outpostState.ts#L115-L124)也派生商店种子。只在调参诊断增加用途、机会 ID、候选集版本和首处错位 | 同种子不保证抽的是同一件事。插一次装饰抽取不应改掉落，改候选池则可能合理改变结果。区分共同机会、仅同种子和无法比较，不删分歧样本，不改已发行随机序列，不承诺方差一定下降 |
| 第二语言或长文本引发返修 | 借 [Godot 伪本地化](https://docs.godotengine.org/en/stable/tutorials/i18n/pseudolocalization.html)的包边、扩张、标出未翻译文本。按[本仓语法](../../packages/plugin-i18n/src/i18n.ts)保护 `{name}`，比较各语言参数集合，区分主动隐藏信息与意外遗漏 | 能查容器和漏接，不能证明译意、字体、真实 RTL 或 Canvas 截字。值已经错的短句也能排得下，仍需第 1 项 |
| 有可复现的关键操作卡顿 | 借 [Chrome 自定义性能轨道](https://developer.chrome.com/blog/perf-panel-profile-angular)在开发适配层按同一展示时钟标出输入、规则步、投影、资源与写档，关联现有事件 ID | 同场景无观察点再跑，计入采样代价。主线程轨道不是 GPU 完成或玩家看见的证据。不长期逐帧采集，不引入遥测后端 |

## 不引入的东西与授权边界

- 不换 TS/Web/Electron 主干，不引入全局 ECS、第二套状态机、统一战斗公式、全能编辑器或独立 AI 代理团队。没有能证明这些替换必要的目标设备负载或跨项目重复成本。地图、角色、视觉风格和本地推理沿原专题推进。已有[算法候选](commercial-slice.md#哪些值得引入)不重新包装成新发现。
- 不用更多 `content` 命令取代文件编辑，不让截图直接授权改值，不把开发工具接入成品。不把模型、自动策略、可见数字一致或运行成功当玩家喜欢的证据。
- 本次只读公开资料与代码，按原理提出独立实现。参考 [PixiJS Devtools](https://github.com/pixijs/devtools/blob/main/LICENSE)、[Godot](https://github.com/godotengine/godot/blob/master/core/io/resource_uid.cpp)、[ATTW CLI](https://github.com/arethetypeswrong/arethetypeswrong.github.io/blob/main/packages/cli/package.json) 标明 MIT；[VS Code JSON 服务](https://github.com/microsoft/vscode-json-languageservice/blob/main/LICENSE.md)与 [Path of Building](https://github.com/PathOfBuildingCommunity/PathOfBuilding/blob/dev/LICENSE.md)另有第三方条款。[Showdown](https://github.com/smogon/pokemon-showdown/blob/master/sim/battle.ts)所查文件标 MIT，[Playwright](https://github.com/microsoft/playwright/blob/main/packages/playwright/src/worker/fixtureRunner.ts)为 Apache-2.0，[Bevy](https://github.com/bevyengine/bevy#license)通常可选 MIT 或 Apache-2.0，均须看具体文件。OpenRA 所查接口为 GPL-3.0-or-later，[DCSS](https://github.com/crawl/crawl#license-and-history-information)及 Wesnoth 所查代码为 GPL-2.0-or-later，只借方法。Factorio 为文档参考。上游分支可移动，实际引入前锁版本、复核声明；代码许可不延伸到游戏数据、美术、字体或商标。

## 下一步与尚未决定的事

四批框架实施已完成。新项目只对有价值的对象登记来源，按实际改版接自己的验收和资产清单。正式游戏支持哪些历史版本、可提前展示哪些内容、分发许可与真机或线上放行，由对应项目决定；本次未写任何在用游戏或玩家档。
