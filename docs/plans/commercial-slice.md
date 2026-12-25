# 商业独游切片：从玩家决策到发行包验收

**已确认方向：先去偏，设计与美术优先，以 2D／2.5D 为近期重点，中体量 3D 后置。** 已有外部在用项目《灵境饲兽》，不再按「等待首个项目」规划。像素是该作选择，不是所有作品的前提。以 Steam 为重点，不把动作肉鸽、长时留存或掌机列为所有项目的前提。保留[四阶段、三次人工取舍](../DESIGN_WORKFLOW.md)、[数值设计](numerical-design.md)、[外部项目锁版本](external-game-consumption.md)与历史实验；不为“特别好评”造一个自动分数。

## 首作优先级与专业制作

**按首作需要排序，不按引擎缺多少功能排序。** 本节是当前投入顺序。下文保留的发行检查、算法试点和 3D 选型是遇到相应问题时的备选，不是开工前要做完的项目。

**执行范围**：已获授权优化框架。外部项目只作案例，不同步、不升级。新项目入口、Visual Bible、PNG 加工与精灵检查按媒介区分；[创作入口](../../.agents/skills/game-design/SKILL.md)把关卡条件、战术职责、可见产线、构图、镜头与动作接回同一实际选择。现有图像工具可处理本次问题，暂不安装 AssetPack、Spine、物理或 3D 依赖。已有项目的量化门槛和历史实验不随技能文字改变。

| 顺序 | 要做的事 | 进入下一步的依据 |
| --- | --- | --- |
| P0 去偏，范围从小 | 对齐外部脚手架、技能指引、资产处理与实机检查。按实际画风选择工艺，保留通用质量要求。不为去偏重写渲染层 | 非像素方向不再被要求补像素框、锁色、整数倍；已锁定像素的项目仍有原来的工艺检查。未指定画风时不代选 |
| P1 当前主投入：设计和美术一起做 | 把专业方法转为现有手册里的制作动作、可比较的样例和失败时的修法。先用小玩具保住关键决定，同步在真实尺寸试视觉方向。选中后，把关键一段做成接近交付品质的可玩版本 | 主创能指出哪次操作值得再试、哪一眼能认出本作；换一个局面后玩家是否主动改做法、是否愿意继续，由试玩确认。不能用原画或审计代答 |
| P2 在首款项目里验证复用 | 用同一套规则和视觉语言做第二个局面或第二批资产，核对体验变化、返工、读档和实机交付。按暴露的问题补工具 | 若每次都要改底层、重做风格或靠文字解释同一关系，先修制作方法。真正重复的加工再自动化，跨项目重复后才抽公共接口 |
| 后续专项：中体量 3D | 真实项目需要自由镜头、立体通行、多区资源或成批骨骼角色时，按下文对照方案验证。保留既有隔离实验 | 2.5D 若必须借助模型、深度或分层遮挡才能验证玩法，立即做所需那部分；不预建完整 3D 后端、导航和引擎横评 |

### 已有真实样本：《灵境饲兽》

用户确认 Antigravity 会话 `0c92afcb-2681-41f4-925f-91b3edd5e8fc` 已在用框架。[既有复盘](session-0c92afcb-framework-audit.md)对应外部项目 `E:/myupgame`。项目 `docs/plans/concept.md` 锁定 HD-Pixel 桌面伴侣，`docs/HANDOFF.md` 记录后续扩充。`src/main.ts` 和 `src/view/renderer.ts` 使用运行时、UI、像素舞台能力与特效；`laneY` 影响落脚和遮挡，属于二维表现中的纵深分道。可直接作为设计、美术和 2.5D 层次的观察样本，不据此宣称非像素、完整三维或新方案均已验收。首个非像素对照仍待选，不要求现有作品换画风。

- **第一道制作问题（提议，非已发现的缺陷）**：不打开诊断面板，玩家能否从场景判断当前该改善灵兽搬运还是丹炉吞吐？对照「地面持续积食、炉中常空」与「投炉频繁、炉内持续积压」，排除刚触发的短时爆发。用 `src/core/sim.ts` 的进食、`beast_deliver` 和 `furnace.rawQueue` 核对真实限制，再看 `src/view/renderer.ts` 的携灵、前后遮挡和炉火线索，观察玩家第一次选择及升级后是否改变结果。先确认两种选择真的有不同收益，再判断信息是否清楚；不能用审计通过或物件数量代替观察。
- **保护在用项目**：本次查看时 `.game-kit.json` 与 `package.json` 均指向 SDK `0.1.1`，部分 `gk:*` 命令直接调用框架目录下的脚本；包版本固定不等于工具随之冻结。去偏时保留显式 `--pixel` 行为，另用非像素样例查默认路径。项目已有本地透明舞台、窗口缩放与穿透逻辑，不把框架已有 `0.2.0` 包视为项目已升级或等价替换的证据。不要自动同步、升级或覆盖在开发的游戏。

### 第一批值得吸收的专业方法

[构思](../../.agents/skills/game-design/references/design-generation.md)、[造型](../../.agents/skills/game-design/references/art-craft.md)、[动作](../../.agents/skills/game-design/references/art-motion-audio.md)和[交接](../../.agents/skills/game-design/references/production.md)沿用换关系、同屏和动态对照。每次只选会改变本作的办法，留下「什么时候用、实际做什么、怎样看出用错了」和能复查的样例，不按岗位增设一批技能。

| 专业问题 | 先做出的东西 | 能推翻方案的现象 |
| --- | --- | --- |
| 玩法与关卡：同一操作如何产生第二种用法？ | 沿用「换一条关系」，取 [The Level Design Book](https://book.leveldesignbook.com/process/blockout/metrics) 的尺度方法，按实际速度、触及范围、视线或信息出现顺序做两个局面。非战斗也可用路线、经营布局、资源先后与表达取舍 | 第二处只多了血量或等待，玩家不看变化仍按同一套步骤做完。先换局面或规则，不加养成掩盖 |
| 美术统筹：去掉标题还认得出这款游戏吗？ | 在同一机位、比例、事件下对照需要决定的造型或光色，定一个能跨角色、场景和 UI 出现的视觉母题。做一张常态实机整屏和同场景最拥挤的一拍，手绘、纸片、矢量、像素按项目选 | 角色单看精致，缩回游戏尺寸就与背景粘连；UI 抢走行动线索。先调形体、负形、明暗和界面位置，不统一加发光 |
| 动作、镜头和反馈：玩家何时有机会看见并行动？ | 借 [Scroll Back](https://media.gdcvault.com/gdc2015/presentations/Keren_Itay_ScrollBack.pdf) 试前视、跟随窗口与边界；按本作做预备、接触、结果和取消的短动稿。固定视角则查前后层、遮挡、选取与落点。需要战术敌人再借下文 Game AI Pro | 反馈出现时已经来不及改变决定，或取消看起来仍成功。用同起点、同输入逐项隔离镜头、遮挡、姿态与特效，复看完整原速过程 |

**示例，不是立项**：沿用手册中移动雨伞护送队伍的例子。先让队伍在雨里拉长，玩家顾头就顾不了尾；再让领头走进屋檐，玩家有理由主动把伞后移。美术要让伞沿、檐下干地和淋湿的动作在同一镜头读得出来。固定斜视角下若屋顶把队尾盖住，先改取景或前景，而非先写提示。若所有人都看懂却一直把伞放正中就能全保，回头改遮雨范围与队形关系。若已需要取舍但仍没人想再试，回到玩法构思。这样能区分美术、规则与兴趣问题，不需要先造桥梁关卡、物理库或通用求解器。

## 先解决哪个问题

附件最值得保留的是：从玩家第一次尝试，一直追到他遇到新局面时是否主动换了做法，以及这个差异能否在实际交付包中玩到。为此先用现有工具复核同一段正常流程，而不是再写一套商业游戏总规范。

- [历史复盘](gameplay-80-framework-redesign.md)记载三次塔防交付前门禁通过，但真人仍提出关键问题。[《等等小獭》](../DESIGN_OPTIMIZATION_PLAN.md#等等小獭试玩反馈与选案复盘)有八关合法通关输入，玩家自述约在第四关失去兴趣。两者只说明自动检测不能代替判断，不证明某个指标能提高好评率。
- **工具之间的断点**：已经有[同起点视听录制、动作条带](../PLAY_EVIDENCE.md)和[交接关联](../AUDIT_PROFILES.md#关联交接与证据)。外部脚手架已有 `--project` 的 [inspect 与 audit](../../scripts/game-kit-sdk.mjs)，但[录制入口](../../scripts/play-evidence/capture.mjs)按框架内 `games/`、`experiments/` 定位并依赖开发桥；[渠道验证](../../scripts/verify-p3-channels.mjs)针对内置切片和模板。模板绿灯不能替商业项目签收。
- **玩家成果与工程成果分开**：AI 找能复现的反例、保留失败和覆盖空白；主笔负责诊断发生在规则、呈现、输入还是内容；目标玩家说明是否看懂、是否喜欢；负责人决定扩量、换方向或发行。没有反馈时保留未知。

## 六项取舍与框架增量

| 维度 | 可复用的现状 | 值得补什么，不强制什么 |
| --- | --- | --- |
| 系统、敌人与长线 | [系统手册](../../.agents/skills/game-design/references/systems-mechanics.md)、[体验分析](../../packages/sim-tools/src/experience/index.ts)已有机制绕过、招牌演出、构筑、成长和经济压力。低投入策略分析器接收外部跑出的样本，不是自动发现全部打法 | 对招牌联动做换装、禁用、换敌与正常路线对照，查是否改变下一手和代价。允许基础加值、教学件、可靠保底与短篇收尾。不把联动数量、必有局外成长或强制解锁时刻当质量线 |
| 节奏与引导 | [关卡手册](../../.agents/skills/game-design/references/level-onboarding.md)、状态驱动引导、五层反馈分析与[试玩时间线](../../packages/plugin-telemetry/src/pure.ts) | 在真实路线标出试错、无提示复用、压力变化与恢复。区分没遇到、没试、没成功、不想再试。商店可能反而增加认知压力，不能按房间名推断情绪；允许跳过、补看与必要文字 |
| 手感与声音 | [手感手册](../../.agents/skills/game-design/references/combat-feel.md)讲预输入和土狼时间；[音频](../../packages/plugin-audio/src/engine.ts)与[表现](../../packages/plugin-feel/src/pure.ts)已有音高变化、连击、压低背景、表现顿帧、镜头和减动态 | 同一招看成功、落空、普通受击、真打断。影响胜负的输入宽容、吸附或停顿按项目进纯规则，不能由表现插件改判。保留预警，不要求每次都震屏、闪白、跳字 |
| 美术和 UI | [视觉底座](anti-web-pixel-ui-foundation.md)、[同屏复核](skill-architecture-and-pixel-art-review.md)、[UI 巡检](../../scripts/audit-ui.mjs)已有主题、像素工艺、字形和遮挡检查 | 从单体合格转向高负荷时能否认出威胁并完成操作。对比度是线索，不能推出玩家 0.2 秒内读懂。主题统一不等于强加 LUT、压暗背景、禁用文字或统一像素皮肤 |
| 工程与渠道 | [存档版本](../../packages/plugin-runtime/src/versionedSave.ts)、[桌面原子替换](../../packages/desktop-host/src/userDataStore.ts)、[改键](../../packages/plugin-runtime/src/gamepadInput.ts)、[翻译](../../packages/plugin-i18n/src/i18n.ts)和[渠道记录](../RELEASE_DELIVERY_RECORD.md) | 优先补上一份已验证存档的恢复、真实手柄全路径、多语言与无障碍状态，再按声明验 Steam 在线、云和掌机。现有焦点栈不等于方向导航，UGC 接口不等于云存档 |
| 人机分工 | [交接](../../.agents/skills/game-design/references/production.md)、设计记忆及 `audit` 已区分缺证、需人复看和验证成功 | 沿用三个现有试玩节点，不增审批表；先收无提示操作和原话，再定位、修复并复验。未解决的反例不随总览变绿而消失 |

## 怎么做出有区分力的一段体验

[上一次的商店实验](numerical-design.md#验收结果与证据边界)就是起点。罗盘或药瓶各降 5 金，工程师都能在第 2 回合买到药瓶；商人下一局首次能买星盘却分别在第 1、3 回合，脚本都没真买。**只查购买日志会漏掉机会变化；只查机会又不能证明玩家会利用它。** 设计验收也应问「有机会吗、玩家做了吗、因此改变了什么、下一次还会怎样做」。

**示例假设，未制作或试玩**：一名盾兵能接住正面的飞矛，转身后可把矛掷回去，但转身会让身后的队友暴露。第一次面对单个投矛手时，安全试接和投回；第二次后排敌人蓄力，投回能打断它；第三次侧面也有敌人，立刻投回可能不如留盾先护队友。用站位和清晰蓄力展示问题，不提示答案。第二次与第三次之间让玩家有机会重整，观察它究竟是休息还是又一次复杂决策。

1. **AI 查规则**：固定队形、资源和敌人时序，从同一合法起点分叉，分别留盾、立刻回掷、等侧袭后再投。对照是否打断、谁被击中、下一次能防哪侧。另换掉侧袭者；如果两处都能无代价立即投回，优先重看敌人分工或回掷代价，不再扩同类装备。研究中禁用机制的分支单列，不能当正常通关输入。样本只证明测过的局面。
2. **主笔查呈现**：正常入口看预警、受理、接矛、投回、打断和后续动作。普通受击不应伪装成打断；真打断之后不能播出已取消的攻击。对照静音、减动态和同屏混战。画面、日志不一致时先找第一次偏离，而不是先加粒子。精确延迟要分输入、规则步、呈现、音频时钟取证，不能从录屏采样或峰值反推。
3. **真人查发现与意愿**：新玩家先自由试，不展示作者路线。看第二次是否自己换招，换敌后如何取舍，事后问「刚才你想保住什么？如果重来会改哪一步？」熟练后操作正确却仍不想继续，先质疑这一取舍是否值得做。若只是没看见威胁或来不及操作，先修具体线索或输入。某人一次停顿不能代替出戏原因或群体留存。

## 随首作推进的验收与发行事项

### 有代表操作后：让一个外部项目从正常入口验证同一个卖点

- **专门为下一步决定取证**。不新增长表：在已有交接中写一个玩家动作、一次能改变决定的反例、受影响的发布渠道及所需证据。三次人工取舍分别看「还想试什么」「换条件后会不会自己改打法」「整段体验在哪里想停，产品承诺是否兑现」。与创作者本人认可分开，按同意范围另取目标玩家的首次体验。短篇、经营、非挑战作品按实际目标换问题。
- **先打通开发期**。复用已有[外部适配器发现](../../scripts/workspaceAdapters.mjs)，让 `play-evidence` 的录制、资源对照、[交接重验](../../scripts/play-evidence/acceptance.mjs)解析同一外部项目、游戏 ID 与版本，默认产物、反馈和决定留在该项目本地。脚手架目前只生成 `headless` / `replay` 适配器，需给开发版提供可选实机桥接，并验证固定步与玩家输入都走真实规则；没有桥接明确报缺什么。仅把 `--project` 传给 `record` 不够。
- **再验实际包**。从同一次候选构建的静态目录或桌面产物启动，走正常玩家路径，不开启开发桥或场景直达。记录交付物摘要、版本、渠道、设备、语言、输入方式和实际到达结果。开发录制可解释原因，不能填充成品的缺口。无需另一套总报告；在现有交接和渠道记录中分别关联两类结果，不把两者当同一对确定性回放。
- **最小验收**：同一仓外样例从开局完成两种真实操作并可重演；换错项目、只换主题/字体、拿旧录制、缺声轨时对应证据不得冒充通过。再从无开发桥的成品入口完成核心操作、一次失误恢复和退出重进，记录实际支持的部分。静态版通过不能代替 Electron；同名不同包不能共用结论。

### 现有观察不足时：只增补会改变制作决定的诊断

- **构筑与遭遇**。在项目适配器提供正常、忽略、低投入和针对性应对的合法轨迹。把已有 [analyzeLazyWinProbe](../../packages/sim-tools/src/experience/lazyWinProbe.ts) 按需接到[常规体验汇总](../../packages/game-cli/src/auditCommand.ts)，而不是另建诊断引擎。按目标分开「主动取消威胁」和「自动攻击抢先消灭」，保留第一处分歧与输入。只在项目明确要求某种取舍不可长期绕开时才阻断；新手保底、替代解与开放创作不套用。核对实际跑出的样本、截断和重复轨迹，不能只报请求的种子数。原有严格协议、历史校准与无适配项目的判定保持不变。
- **关卡节拍与迁移**。扩展现有时间线而非另起在线埋点平台。按实际路径标首见机会、提示是否在场、首次尝试、成功或失败、下一次无提示机会、改变条件后复用、重试/离开/自然结束。每项同时给分母、未知数和可核对的场景；没走到分支不算拒绝，提示内成功不算迁移，截断不算主动退出。压力用可观察的威胁、可用响应与恢复机会标注，情绪曲线由玩家描述核对。无长局资料不外推两小时。
- **试验边界**。[现有记录器](../../packages/plugin-telemetry/src/pure.ts)已能记首次核心动作、失败、空档与退出；事件数组有上限，不能据缺失记录判定后段没人使用。建议明确标注是否截断、活动时长、暂停与失焦。仅同意本次用途才启动记录，录屏、按键和原话另取许可；默认本地、可退出和删除，不导出身份、原始存档或未约定内容。不要把构建/URL 开关当同意。先用必要片段和观察笔记，确有多次复用需求再加字段。
- **停止条件**。用“有触发但不改变下一手”“照提示成功却没遇到第二次机会”“普通受击看起来像打断”和健康反例做定向对照；若读数不能改变修规则、改信息、调手感或停止扩量的决定，不升级为强制门禁。没有真人不宣称改善理解、偏好或留存。

### 进度保护与可操作性：有长期存档就前移到首次对外试玩前

- **可恢复存档**。沿用 `formatVersion`、逐级迁移、拒绝覆盖坏档/未来档、[跨局档回读](../../packages/plugin-meta-profile/src/profileStore.ts)及[幂等结算](../../packages/plugin-runtime/src/settlementLedger.ts)。现有 `writeFileSync(tmp)` 后 `renameSync` 没有提供可选的上一份已知良好档。建议由游戏校验新旧档语义，桌面端只对指定进度槽启用：校验候选并核对临时文件，保留上一份有效档后才原子替换主档；失败保留可恢复副本，恢复须明确选择，不能静默降级或让备份复活已清除的进度。分别测写满、拒写、中断、迁移失败、损坏/未来版本、回退后重试不重复发奖。单次原子替换不是断电耐久保证，局内/跨局档不能各自盲回滚。
- **实际交互矩阵**。用真实最窄屏和目标长宽比，选最易出错的菜单、商店/背包、暂停和结算。手柄独立完成启动、焦点移动、滚动、取消、弹窗返回、断连重连、改键后提示与重启保留；检查显示器移除后窗口仍可达。长文本伪本地化先定位溢出，再用目标语种实测缺字、字体回退、换行与图文指代；检查静音、减闪、减震与非纯色预警。DOM 检查不等于 Canvas 已读。翻译回退不算译文齐全。缺的是可达路径时先修具体控件，多项目重复再抽共享导航。

### 交付阶段：按实际发行承诺验收，不让模板替项目过关

- 先对比商店页、预告或 Demo 里最强的那个承诺，普通玩家在真实流程中何时能做到？如只能在开发作弊档展示，调整内容顺序或收窄宣传。记录峰值场景帧时间、切换卡顿及目标机预算，再决定性能改造。展示用例和未筛选的正常流程分列。
- Steam 目标项目用正式 AppID 和实际分支核对登录、离线继续、本地先结算、重连后成就补发且不重复。采用[Steam Cloud](https://partner.steamgames.com/doc/features/cloud)时才核对账号隔离、两台设备交接、离线分叉与冲突处理，设备设置、临时文件与坏档隔离文件不默认上传。采用[掌机适配](https://partner.steamgames.com/doc/steamdeck/compat)时早做小屏与手柄布局，实际设备再验文字输入、提示、性能和挂起恢复。模拟分辨率不是官方认证。安装包、Depot 或其他渠道各验自己承诺的交付形态。
- Steam 普通游戏[常规退款条件](https://help.steampowered.com/zh-tw/faqs/view/784C-923B-A4A1-C825)同时涉及购买时间和游玩时间，超出条件仍可申请审查。把前段当兑现承诺的机会，不靠拖时长设计解锁，不能把固定分钟数当普遍留存证据。

## 补充评估：专精工具怎样接到同一条验收路径

**采纳分工，不把工具当裁判。** 生成、编译、搜索、证明是不同操作。AI 仍负责想出新关系、写项目的正式规则、设计挑战与反例；适合结构化的部分才交给专用工具。工具只为其模型内的性质负责。生成可随机，固定版本、输入和种子用于复现；跨后端或并行无法重现时保留实际产物。能否重放、穷举是否完备、玩家是否认可分别报告。艺术风格、玩法好坏与“特别好评”没有现成求解函数。

### 哪些值得引入

以下是上游公开资料与仓库现状的静态比较，并未运行这些库；链接给出能力和限制的依据，不构成对某一发行版本或素材的授权确认。

| 上游 | 取舍与触发条件 | 仍须独立验证 |
| --- | --- | --- |
| [WFC](https://github.com/mxgmn/WaveFunctionCollapse) / [MarkovJunior](https://github.com/mxgmn/MarkovJunior) | 先定必要路线与交互，再按需用局部邻接补砖，或用概率重写生成拓扑候选。优先借用方法，不默认给项目装 .NET | 前者可能矛盾而无输出；后者可写连通约束，但都不自带本作钥匙、移动、任务语义。WFC [许可证](https://github.com/mxgmn/WaveFunctionCollapse/blob/master/LICENSE)明确把样例图和瓦片排除在软件之外 |
| [LDtk IntGrid](https://ldtk.io/docs/general/intgrid-layers/) / [自动层](https://ldtk.io/docs/general/auto-layers/) | 有瓦片地图项目时，优先借鉴逻辑格、实体、装饰分层；实际用编辑器才导入固定版本的[导出格式](https://ldtk.io/json/)。不重写编辑器 | Schema 描述数据，不能执行自动层。用项目指定的图块和铺砖规则出画面；碰撞从语义层派生，实走窄口、斜角和单向落差 |
| [Ink](https://github.com/inkle/ink) | 有大量对话、变量与分支交叉时，离线 `inklecate` 编译，锁定与 JS 运行库匹配的版本。少量选择沿用类型化数据 | 另测带前置的选择可达、外部函数、结局、旧存档续读。编译成功不说明每条线都能玩到，脚本不能成为第二份经济结算 |
| [Celeste 公开源码](https://github.com/NoelFB/Celeste) | 学输入缓冲、容错和状态转换，按本作固定步与动作锁定独立设计。不是完整可装控制器 | 测边界前后各一拍、只消费一次、受击/暂停后过期。仓库 MIT 仅适用代码，不含商业游戏和资产 |
| [PixelOE](https://github.com/KohakuBlueleaf/PixelOE) | 有高清稿转像素时作可选对照。在同一母图、尺寸、透明处理与最终色板下，仅替换现有 [forge_hd_pixel](../../tools/asset-pipelines/forge_hd_pixel.py) 的像素化阶段。上游标注旧 CLI 将弃用，优先锁定 API 和后端 | 看细轮廓、关键符号、相邻帧抖动和同屏可读性，比较人工修图量。若只让放大图锐利，不纳入。非像素项目不走此路 |
| [pngquant](https://github.com/kornelski/pngquant) | 默认继续用[本仓 OKLab 与索引图集](../../tools/asset-pipelines/README.md)。包体确有压力时仅作为普通颜色 PNG 的离线压缩候选；上游 GPLv3+ / 商业双许可，分发前另审 | 限制颜色数不等于锁定指定角色色。不能盲压索引数据、法线、遮罩和距离场；逐项复查透明边、信号色和解码后通道 |
| [Material Maker](https://rodzill4.github.io/material-maker/doc/command_line.html) / [IPAdapter Plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus) | 有大量重复 PBR 材质再从受控 `.ptex` 模板批量导出。后者上游已宣布仅维护，降为可替换的美术工作站工具，不绑定 SDK | 命令行导出不保证无缝与物理正确；用重复拼接和旋转光源检查。参考条件不保证主体一致；代码、模型权重、参考图与输出用途分开核权 |
| [Game-icons](https://github.com/game-icons/icons) | 有大量通用状态符号时最轻的素材试点。离线按意图选图，保留作者与来源，按本作风格简化，入现有资产清单。遵循[站点说明](https://game-icons.net/about.html)与单图许可，按 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) 等适用条款署名、链接许可并说明改动 | 同尺寸检查易混淆图标，统一外框不能修复语义冲突。独特角色、招牌技能仍应专门设计 |
| [Effekseer](https://github.com/Effekseer/Effekseer) / [Shader 教材](https://github.com/lettier/3d-game-shaders-for-beginners) / [jsfxr](https://github.com/chr15m/jsfxr) | 现有像素特效、音频与表现总线优先。非像素复杂特效有编辑需求再评估导出或运行时。教程只借技术思路，复古音效工具仅适合指定风格 | 特效播放有集成和性能成本，Panda3D/GLSL 不是 Pixi 直接插件。教材许可只覆盖列明的代码文件。验混战信息、帧耗、减动态与静音，不能用统一滤镜或声音掩盖规则不同步 |
| [OR-Tools CP-SAT](https://developers.google.com/optimization/cp/cp_solver) | 离散预算、互斥与前置约束多到枚举不划算时，首选试点的外部求解器。仅输出满足已声明约束的候选。金额、帧等用明确整数单位 | `FEASIBLE` 不是最优，`UNKNOWN` 不是无解，`MODEL_INVALID` 是建模失败，`INFEASIBLE` 也只针对该模型。随机掉落尾部、平衡与打法变化由正式规则另验 |
| [Optuna](https://github.com/optuna/optuna) | 先用现有[网格和自适应搜索](../../packages/sim-tools/src/balance/adaptiveSearch.ts)。高维、昂贵、重复调参出现实测瓶颈时，让它提候选，仍由 TS 跑同版实验 | 相同仿真预算、相同调校集比较达标率和成本。冻结候选后才验留出集；[并行采样不保证复现](https://optuna.readthedocs.io/en/stable/faq.html#how-can-i-obtain-reproducible-optimization-results)。不能替代不对称设计目标 |
| [Mesa](https://github.com/projectmesa/mesa) / [OpenSpiel](https://github.com/google-deepmind/open_spiel) / [Gymnasium](https://github.com/Farama-Foundation/Gymnasium) | 分别等多主体经济假设、明确的对抗博弈、已有强化学习消费端再接。当前先复用多策略、[隐藏信息重采样](../../packages/sim-tools/src/balance/searchPolicy.ts)和低投入探针 | Mesa 原型非正式账本，均衡结论受收益与信息集限制；Gymnasium 是交互接口而非会找漏洞的智能体，任务终局与预算截断须分开。均不值得平行维护第二套游戏规则 |

### 可选的算法试点：用正式规则找能改变决定的反例

首作先手工对照两条合法操作。只有反复需要寻找绕过、软锁或替代解，才优先于地图生成器考虑自动搜索。现有[内容校验](../../packages/sim-tools/src/contentValidator.ts)查 ID、引用、依赖环等；[逐关验证](../../packages/game-cli/src/playableVerification.ts)重放给定路线，不主动找其他解；[批量模拟](../../packages/sim-tools/src/batchSim.ts)的 `unreachableContentIds` 是样本中未见，不是数学不可达。直接再加生成器只会增加待验候选。

**用折轨破阵做工具对照，不重开游戏立项。** [测试中的标准路线](../../tests/playableVerification.test.ts#L14)从种子 101 开始，只用移位和冲撞，已有断言为第 12 步胜利。与此同时[机器人对磁吸加 30 分](../../games/rail-breach/src/dev/adapter.ts#L42)，这是选招偏好，不是玩家得分。任何一条都不能证明磁吸好不好玩。可用这组材料校准能否区分「无磁吸也有胜路」「磁吸在一些局面能解困」和「玩家会发现这手」。

1. **先找一条反例**。不把现成答案喂给搜索。从普通入口用合法动作、正式结算与种子，在给定状态数、动作数和回合预算内，找禁用 `pull` 的胜路。对照组可用全部正常操作。不允许借重开换种子、注入终态或用 `climax` 演示档。结果保留可交给 `verify playable` 的输入和关键检查点；无需重现测试的特定 12 步。搜索范围内未找到时保留已知路线作漏检证据，绝不倒推磁吸必需。
2. **再找有用的时刻**。从正常游玩可达且磁吸合法的同一局面，比较允许和禁用磁吸的最佳已知续局，按相同敌方行动轮次看能否避伤、改变激光误伤目标、保留多少电量和后续行动。按[正式结算](../../games/rail-breach/src/core/railBreach.ts#L479)，磁吸扣两点电但不结束回合，不能只比较相同步数。用实际胜负、船体和局面差异，不把机器人的加分写进收益。某处可用但不必要，是战术选择的可能证据，不是缺陷。再拿未筛选场次和新手观察查机会频次与主动使用。
3. **交回项目验收**。将正常入口的两种操作作为开发期回放与实机对照，复核普通路线能否看出哪里发生了改变。再用目标外部项目自己的代表动作，从实际发行包执行相同意图，核对操作反馈、失败恢复与版本。内部夹具只证明工具能找和重放，不证明另一个游戏成立。

**算法范围**：有限、离散、可列举动作的题先在项目用小型有界搜索。去重键须保留所有影响后继和目标的状态（如充能、敌人、时间、随机状态和是否用过目标动作），不能用 UI 摘要或局部回放检查点。预算耗尽、遗漏动作、状态等价性未经确认均只报未知。只有完整有限图与正确转移才可从目标反向标记哪些可达非终局再也到不了目标；先排除项目允许的失败、重试和明确恢复路线。不把正常败局叫软锁。实时、随机或隐藏信息项目优先用受限策略和合法回放，分开标记全知搜索和玩家可见信息。发现单个反例可推翻全称断言，不能估计真人遇见它的概率。

### 专用工具与现有工作流的连接约定

- **输入**：用现有交接写目标、边界、反例与判断标准。地图只增加必要的地形、实体与规则标记；数值沿用[实验候选对象](../../games/p1-2d-outpost/balance/first-purchase.json) `{ id, overrides }`，将参数预算和互斥关系交给候选生成器，分策略、分位数、覆盖率等实测约束仍归 Balance Lab；美术沿用 Visual Bible。不另建全局脚本语言，不将所有项目规则翻译成通用 DSL。
- **执行**：优先现有 TS 纯规则与离线管线。第三方工具按项目固定版本和依赖，离线只产生候选，不直接覆盖已采纳的资产/参数。沿用[资产来源清单](../../packages/sim-tools/src/assetManifest.ts)或现有实验、回放产物，按需记录输入摘要、参数、种子、工具/后端、候选和失败原因。需要运行库时由游戏显式选装；`core` 和 `./pure` 不依赖 Python、Node、Electron 或渲染器。第二个独立用例成立后才抽共享接口。
- **复核**：候选按实际消费顺序过结构与授权、正式规则、起点与回放、目标包实机、真人评价。只跑适用项；声明要测但没做的是缺证。生成失败退回参数或模型，规则失败给触发输入和最早分歧，呈现失败给同版片段；玩家理解却没兴趣则重审关系，不让优化器无限重抽。失败候选不自动入库，缺工具不假报通过。
- **是否值得长期保留**：在同一项目、同一组留出案例与同等成本下对比原流程。关卡看能否多找一个能重放的真实问题、是否误杀允许的替代解；美术看达到相同交付标准的返修与闪烁；数值看同等规则执行次数下的合格候选和留出表现。只有指标变漂亮、流程更重而不改制作决定，就不接入。小规模商店先枚举，CP-SAT 只在预算组合复杂时替换候选生成，不改 Balance Lab 对正式规则的判断。

## 跨维度制作与选型

[框架方向](../FRAMEWORK.md)已经将分区探索、第三人称冒险、房间解谜和有限规模经营纳入目标。用户这次明确将 2.5D 列为一等支持对象，并将中体量 3D 从远期可能性提到当前选型范围。[旧技术评估](rust-runtime-architecture-decision.md)的「轻量 3D」前提不再限制选型，但未据此批准换引擎、改技术栈或承诺任意设备性能。中体量同时考验多批次制作、跨版本进度和运行负载，不等于一个高模、万人同屏或无缝开放世界。

### 先解除会把项目带错方向的默认值

- [外部项目脚手架](../../scripts/game-kit-sdk.mjs#L310)和[整屏 UI 手册](../../.agents/skills/game-design/references/art-ui.md#反-web--反-ai-味硬红线写代码前先过)已分开通用要求和可选工艺。桌游、手绘和矢量界面不再无条件要求像素框；显式像素 UI 仍需 `--pixel`。项目规则只在新建时生成，既有项目不被重写。
- [素材处理](../../tools/asset-pipelines/README.md)用 `style_anchor.sprite_mode` 区分 `smooth` 和 `pixel`，独立于 UI 与投影。明确选定的精灵可以覆盖全局工艺。旧规范如声明过像素毛边或漂色阈值，仍按原像素路径；不将透明笔触误当成所有项目的缺陷。
- [TS 资产清单](../../packages/sim-tools/src/assetManifest.ts#L117)和 [Python 离线校验](../../tools/asset-pipelines/validate_asset_manifest.py#L94)对模型一律要求纹理和碰撞代理，检查的是填报字段，不能证明 GLB 内真有指定动作。建议按用途验证：纯色无碰撞布景能入库，承诺可挡路的门必须有匹配的阻挡数据，承诺特定动作的角色必须能从交付资源解析并播放该片段。不得用假贴图、假碰撞体或同名空动作满足校验。两端沿用同一组正反例，授权和交付物核对仍必需。

### 2D 与 2.5D：先选空间，再选画法

| 需要成立的操作 | 推荐起点与上游材料 | 最有区分力的检查 |
| --- | --- | --- |
| 手绘、纸片、矢量 UI、逐帧角色 | 不换掉 PixiJS。用 [AssetPack](https://pixijs.io/assetpack/docs/guide/pipes/overview/) 对照图集、多分辨率、字体与分组清单，制作清单管来源，加载清单管分包。[帧动画](https://pixijs.com/8.x/examples/sprite/animated-sprite-jet)可直接试；需要大量换装和动作混合时再评估 [Spine Pixi](https://en.esotericsoftware.com/spine-pixi)，先核对[特定运行时许可](https://esotericsoftware.com/spine-runtimes-license) | 近看半透明笔触和裁边，实机缩放看接缝、脚底滑动、锚点跳动、字体和混战读图。逐帧、骨骼、换皮都不拥有攻击结算权，不把最近邻与锁色当成非像素美术的入库条件 |
| 等距经营、斜投影战棋，规则仍在格子或离散楼层 | PixiJS 足够时不引入 3D。需要等距或六边格时参考 [Tiled 坐标与投影](https://doc.mapeditor.org/en/stable/manual/maps/)和[对象层](https://doc.mapeditor.org/en/stable/manual/layers/)，矩形 IntGrid 项目仍可用 LDtk。一个项目只保留一份权威地图 | 等距对象位置并非屏幕像素。缩放、平移、遮挡后再点格，查选中对象、脚底排序、楼层和寻路。桥上桥下不能只靠屏幕 Y 排序 |
| 平面动作配 3D 布景，或固定斜视角下有真实高差、跨层遮挡 | 用单个 Three.js 世界，按需求选[正交或透视](https://threejs.org/manual/pages/cameras.html)，角色可用模型或面片。平面约束留在规则；[射线拾取](https://threejs.org/manual/pages/picking.html)只提名目标，不替规则判断可达。不要为 2.5D 固定叠两套引擎 | 站桥下不得隔层拿桥上物品；前景淡出只改善视线，不能开通道路。横版验证边界急转、跳起看落点、受击时能看到下一次威胁 |

**优先吸收的方法**：[Itay Keren 的 Scroll Back](https://media.gdcvault.com/gdc2015/presentations/Keren_Itay_ScrollBack.pdf)把镜头拆成跟随窗口、前视与边界处理；[The Level Design Book](https://book.leveldesignbook.com/process/blockout)先用真实角色尺寸和移动能力做可走的空间草模，核对[尺度](https://book.leveldesignbook.com/process/blockout/metrics)及[视线](https://book.leveldesignbook.com/process/blockout/massing/composition)后再量产美术。把问题写进项目交接：哪一刻应看见落点？门能过但相机过不去怎么办？美术替换后同一路线再验。资料用于指导判断，不当成引擎依赖或可搬运资产。

**给 AI 的非像素创作入口**：手绘保留 [Krita 帧序列](https://docs.krita.org/en/reference_manual/render_animation.html)与时序；矢量图标、可变尺寸标牌可用 [resvg-js](https://github.com/thx/resvg-js) 将可审阅 SVG 按目标字号、字库与倍率离线光栅化，再分包。要本地化的正文保留为文本。需要三维模型表现二维动画时，借鉴 [GDC：Guilty Gear Xrd 美术技术](https://media.gdcvault.com/gdc2015/presentations/Motomura_Junya_GuiltyGearXrd.pdf)中法线、明暗交界、线宽、关键姿势和有限动画的联动。用本作角色在最终镜头下试转身、停顿和遮挡；不要把「风格化」简化成全屏滤镜，或把抽帧当成模拟降频。

### 中体量 3D：哪些技术已经验证，哪些还没有

[骨骼实验](../../experiments/3d-spike/src/main.ts#L179)加载的是[程序生成的模型](../../experiments/3d-spike/scripts/generate-rigged-glb.mjs#L126)，两根骨骼、一个 `Walk`，`HeroMat` 用 `baseColorFactor` 而没有贴图。若如实申报为空纹理数组，现行资产校验会拒绝它。这是静态推断，并非本轮执行失败。另一个[三分区实验](../../experiments/p1-3d-explorer/src/main.ts#L136)使用上下起伏的胶囊角色和基础几何。不要把两项拼成「真实骨骼人群已跨区压测」。

[验收脚本](../../experiments/p1-3d-explorer/scripts/verify-p1-3d.mjs#L173)在装卸一个分区 20 次前后比较几何和纹理计数，**结束后**才另取 60 个 `requestAnimationFrame` 间隔。[历史记录](../RELEASE_DELIVERY_RECORD.md)及本地 `experiments/p1-3d-explorer/test-results/p2-3d-perf-report.json` 只能支持对应切片。后者记载 1280×720、一次渲染计数 5 次绘制，不能外推为切区不卡、所有内存零泄漏、整帧 GPU 耗时或任意中体量项目的发行性能。

**后端取舍**：首条实测路径延续隔离的 Three.js，沿用项目独立依赖和[共享运行时](../FRAMEWORK.md)。这只是已有接入成本最低的比较起点。若工作主要花在自建场景、动画和材质工具，再按症状选一个对照：[Babylon.js 节点材质](https://doc.babylonjs.com/toolsAndResources/nme)与[动画分组](https://doc.babylonjs.com/features/featuresDeepDive/animation/groupAnimations)，或 [PlayCanvas 资产导入](https://developer.playcanvas.com/user-manual/editor/assets/import-pipeline)与[动画状态图](https://developer.playcanvas.com/user-manual/animation/state-graphs)。共用同一批源资产、玩法输入、交付目标、设备和画质，比较新增房间/换角色的返工、首屏、峰值、包体与维护负担。若原生平台或内容编辑确成硬限制，再独立评估成熟原生引擎。不要先造跨引擎场景树、同时维护多套生产后端或给 2D 包装入 3D 依赖。

| 投入节奏 | 推荐上游 | 接到本仓的方式与反例 |
| --- | --- | --- |
| 优先试：离线资产加工 | [Blender 后台脚本](https://docs.blender.org/api/current/info_tips_and_tricks.html)与[glTF 导出](https://docs.blender.org/api/current/bpy.ops.export_scene.html)、[Khronos glTF-Validator](https://github.com/KhronosGroup/glTF-Validator)、[glTF Transform](https://gltf-transform.dev/cli) | 创作源保留可编辑文件与稳定 ID，导出 GLB 和必要的交互标记；验证格式、读回实际骨架、动画、挂点与材质，比对项目要求。先 `inspect` 再针对性去重、分包或压缩。处理前后必须保留可交互节点、ID 与动画，交付包离线加载、播放并实走。格式合规不代表本作能用 |
| 有瓶颈才加：网格与材质 | [Meshopt](https://gltf-transform.dev/modules/extensions/classes/EXTMeshoptCompression)、[KTX2](https://threejs.org/docs/pages/KTX2Loader.html.md)、[GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) | 几何、动画、贴图分别判断。校验同版加载器及本地解码资源，测下载/磁盘大小、首次解码、驻留和画质。合批后能否单独开门？简化后是否误删挂点？法线与遮罩有没有按颜色图误处理？不把减包当成帧率提高 |
| 优先学习：人物、镜头和动作 | [Godot TPS 示例控制器](https://github.com/godotengine/tps-demo/blob/master/player/player.gd)、[Three 动画系统](https://threejs.org/manual/pages/animation-system.html) | 学相机相对输入、移动转向、瞄准侧移、起跳落地与混合的关系，不移植整个项目。先规定角色位移的唯一来源；若有根运动参与判定，将位移曲线带进固定模拟步，不能一边由碰撞控制器移动、一边再按渲染动画位移。混合中断、低帧与读档不重复触发命中 |
| 按需选装：碰撞 | [Rapier 角色控制器](https://rapier.rs/docs/user_guides/javascript/character_controller/)、[确定性前提](https://rapier.rs/docs/user_guides/javascript/determinism/) | 斜坡、台阶、移动平台和滑墙需求出现再试。由模拟适配器在固定步查询，纯规则接收结果；无头与实机执行同一逻辑。锁版本、初值、创建移除顺序；加载完成顺序不能改变物理结果。若无法保证则记录结果或快照并限定复现承诺 |
| 按需选一：可行走区域 | [navcat](https://github.com/isaac-mason/navcat)、[recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js)、[glTF Transform 与 Recast 的联用样例](https://github.com/donmccurdy/glTF-Transform-Recast-Config) | 地面导航可先比纯 JS、可序列化的 navcat；需要既有 Recast 数据、Detour 临时障碍或群体能力时再选 WASM。联用样例是自定义 CLI 配置，不是默认命令。用可信行走面和阻挡体离线烘焙，不从所有装饰网格盲推；绑定关卡版本、半径、层高、台阶、坡度与门状态。路径能算出不等于控制器能走通，更不证明任务可解 |
| 开发期诊断 | [Chrome Performance](https://developer.chrome.com/docs/devtools/performance/reference)、[Spector.js](https://github.com/BabylonJS/Spector.js)、[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | 分别定位主线程长帧和 WebGL 绘制/状态切换；只有测出静态场景射线查询昂贵，才考虑 BVH 加速相机遮挡、拾取。单帧抓取不能代替连续测量，WebGL 工具不冒充 WebGPU 证据，调试器不进发行包 |

### 不依赖画风的两项增量

- **从「能走到」进到「为何站在那里」**。用 [Game AI Pro：Tactical Position Selection](https://www.gameaipro.com/GameAIPro/GameAIPro_Chapter26_Tactical_Position_Selection.pdf) 的方法：按敌人职责生成候选位置，先剔除不可达、缺射界、与队友抢位的位置，再用掩体、暴露和目标距离做取舍，调试时能解释某点为何落选。用同一布局关门或撤掉掩体，观察玩家是否有理由换行动。2D 可用格子，3D 可用导航面，复用的是设计和诊断方法，不是同一个寻路器。
- **把故障缩成能重放的几步**。[fast-check 的命令式模型测试](https://fast-check.dev/docs/guides/model-based-testing/)适合「拾取 → 切区 → 取消 → 存读档」一类顺序问题。小模型只记归属、唯一性等独立条件，不复刻整个游戏。保存缩减后的实际合法输入和必要调度信息，交已有回放复核。抽样不能证明没有漏洞，缩减不保证全局最短；与上文专查无磁吸胜路的目标搜索互补。

### 按项目选用的验证样本，不要求首轮并做

1. **去偏时验证选项隔离**。新建非像素 2D 项目，用手绘或矢量角色、半透明特效和多语言 HUD，在目标缩放下验动作衔接与选取；不需要像素九宫格，不加载 Three.js、物理或导航。用现有像素项目反证专门检查没有被削弱。若原版入口已能满足需求，不为每种风格另建模板。
2. **有立体空间需求时再做**。外部项目优先。没有指定作品时，可用「窄门连到上下两层的桥，守卫绕行，拾取后折返」作为工程试题。2.5D 只取本作需要的层级、投影、选取与前景遮挡。中体量 3D 专项再测自由第三人称、转角运镜、楼梯与门、角色换动作、跨区取消和存读档。若有方位提示，参考 [Web Audio 空间化](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Web_audio_spatialization_basics)，比较转身、镜头绕转、静音与视觉替代。只切镜头不能代替真实平面约束或中体量负载测试。
3. **用第二批内容验证生产能力**。加相邻区、换角色或重新导出桥梁，旧档返回时唯一物品不重生；故意断开挂点、改错动作名、遗漏解码器、保留过期导航，诊断能指出实际资源和原因。比较改动文件、返修及重导成本。对目标机器记录冷启动、跨区过程中、密集战斗或经营峰值、长时往返的帧间隔分布、尖峰、资源驻留与释放。低高画质不改变规则。再在同版无开发桥的实际包重走核心路线；一次成功不宣布整个品类已支持。

## 已实现与验证边界

- **P0 已实现**：新 SDK 项目不再指定像素框和像素审计；保留像素专用命令。新增 `gk:prepare-sprite`、`gk:audit-visual`，显式升级时补缺但不覆盖同名项目脚本和本地项目规则。手绘工艺保持原画布、透明度和颜色，混合批次可逐图选择。保留空图、锚点与命中面积检查。没有更改任何外部项目。
- **P1 已交付制作方法与演练**：[两种局面](../../.agents/skills/game-design/references/level-onboarding.md#从一处选择做出第二种局面)、[战术选位与镜头](../../.agents/skills/game-design/references/combat-feel.md)、[整屏构图](../../.agents/skills/game-design/references/art-direction.md#用一段操作定画面)、[非像素资产](../../.agents/skills/game-design/references/art-craft.md#从原稿到可复用的非像素资产)、[动作与取消](../../.agents/skills/game-design/references/art-motion-audio.md#先看动作再加特效)和[产线对照](../../.agents/skills/game-design/references/economy-monetization.md#用场景检验产线瓶颈)已进入原技能，随新建或显式同步发放。没有引入新的运行时或专用后端。
- **可复查的非像素例题**：[潮汐邮局](../../.agents/skills/game-design/examples/tide-post.html)从同一批 6 封信出发，先走两轮。两班都已运走 2 封，4 封分别积在分拣前或装船前。末轮各试不增援、增援分拣、增援装船，早班合计分别为 3、5、3，晚班为 3、3、5。它演示从画面线索到操作与结果的对照，不是《灵境饲兽》的收益模型，也不是正式 2.5D 项目。
- **验证**：9 个相关测试文件 72 项通过（视觉编译、精灵、清单、技能库、外部项目新建与升级及调用方）。`calibrate:fun` 20/20、`calibrate:experience` 16/16 缺陷命中，各自 4、5 个健康对照均无误报。`verify:pixel-font` 通过。以在用项目的旧版 Visual Bible 只读编译至临时目录、`--check`、用框架样图核对源与编译色板均继续走像素路径。
- **实机范围**：Edge 在 1120×810 与 360×720 上操作两班各三种选择，核对图中信封、库存、取消改派、键盘重置及减动态；在 1440×820 以 `ui:audit --require-theme` 查常态和记录展开态，0 项问题。示例使用本机字体，不能替正式游戏认定字库已交付；对它开启 `--pixel` 触发系统字形告警，另用朴素实线按钮验证像素边框告警。证据在本地 `test-results/tide-post/` 和 `test-results/pixel-font/`。

## 决策与下一步

P2 用获得授权的真实项目复核第二批内容。优先在《灵境饲兽》同版实际画面与规则中核实搬运和吞吐是否会改变选择，再观察玩家能否独立辨认；也可由新作提供非像素生产对照。未升级或启动在用项目、未进行真人试玩，尚不能宣布产出质量或玩家偏好提高。3D 与专用依赖仍按项目触发。
