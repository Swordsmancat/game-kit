# AI 优先的游戏控制台与数值实验

AI 用同一套命令发现游戏、运行正式规则、保存失败证据、做配对实验。人可以从同一条记录进入开发客户端，接手操作，再把后续动作交回 AI 验证。游戏规则始终留在 `src/core/`，工作台、CLI 和 MCP 都使用游戏适配器。

| 想回答的问题 | 操作与证据 |
| --- | --- |
| 知道文件和要改的值？ | 直接修改后[按差异验收](#直接编辑后验收)。无相应 Git 原稿先留快照；只有需要版本保护、批准或撤销时才走[事务](#通过预览提交与撤销)。 |
| 怎样让 AI 按对象含义生成查询？ | [AI 语义生成](../packages/plugin-selector/README.md#ai-语义生成)支持 `node scripts/game-kit.mjs selector --game rail-breach --intent "距离玩家3格内最近的两个敌人"`。MCP 使用 `game_selector`，先只传 `game` 读取词表。 |
| 怎样继续筛选或编辑二维地图？ | [连续指令与地图编辑](../packages/plugin-selector/README.md#连续指令与地图编辑)用 `context` 或 `from` 限定范围。`selector-map` 和 `game_selector_map` 支持按空间关系查询，先预览，再显式提交并取回新地图。游戏场景查询保持只读。 |
| 怎样让 AI 操作当前局面并保存一套指令？ | [语义动作与可复用指令](../packages/plugin-selector/README.md#语义动作与可复用指令)用 `inspect` 发现已注册短语，`selector --session` 读取当前选区，`semantic preview` 推演整段指令，核对目标和影响后用 `semantic apply` 提交。保存 `data.program` 可在下一局重新绑定。 |
| 只知道玩家看到的名字，怎样找正式数据？ | [按名称找对象](#按名称找对象)用 `content find` 查询当前文件，返回表名、主键、位置和当前值。 |
| 为什么这一局的标价或扣款不同？ | [从画面查来源](plans/framework-distillation.md#使用与验收边界)：哨站开发页加 `?inspectValues=1`，按 F8 点选商品或车队预告，再正常操作核对实收。 |
| 新项目怎样声明自己的复验和编辑器提示？ | [项目选路与 Schema](plans/framework-distillation.md#使用与验收边界)：适配器声明选路，开发模块提供独立判据。`node scripts/content-schema.mjs --project DIR` 只输出结构约束。 |
| 怎样永久改价、增添解锁物品或批量平衡武器？ | [项目内容创作](#项目内容创作)用 `content` 或 `game_content` 查正式来源和引用，预览、提交或撤销。 |
| 是否能用这次开发检查证明正式 SDK 或成品可用？ | 不能。[分别核对](plans/external-game-consumption.md#日常多项目协同命令速查)工作区、实际安装入口、项目自身构建和最终制品。 |
| 同一局面换操作会怎样？ | 下文第 2 节 `snapshot fork` 后分别 `execute`，保留两份 `replay record` |
| 关卡能从正式入口打通吗？ | [逐关回放](#逐关回放)，核对起点、动作、检查点与结算 |
| 加上输入限制还能赶到吗？ | [操作余量](#操作余量)，用同种子对照四条轨迹 |
| 动作、声音和画面在同一时刻发生了吗？ | [录制与对照](PLAY_EVIDENCE.md)，保留原始输入与视听证据 |
| 批量换图后游戏加载的是哪一版？ | [精灵改版](../tools/asset-pipelines/README.md#既有像素精灵改版)：`gk:art plan` 选一件，`finish` 出候选，`continuity` 比姿态；`gk:audit-ui -- --url <URL> --sprite-review <review.json>` 核对实际响应，`incomplete` 列覆盖限制。不能用加载代替实际绘制。 |
| 母图缩小后丢了眼神，飞行时互相挡住怎么办？ | [角色制作与同屏验收](../tools/asset-pipelines/README.md#概念图转原生像素角色)用 `concept` 同色板比两种采样，`retouch` 限区改色或显式重描。`sprite-review` 按运行路径组稿，浏览器加 `--sprite-scene` 看实际姿态、遮挡与拾取。`--sprite-preview` 仅在本地预览临时替换。 |
| 当前玩法适合哪些检查？ | [品类诊断](AUDIT_PROFILES.md)，运行前定范围，分开看硬错误、警告和未覆盖项 |
| 哪些结论已确认，怎样查上次的依据？ | [设计记忆与对照实验](DESIGN_WORKFLOW.md#设计记忆的读写) |

## 项目内容创作

`inspect` 列出已接入项目的 `contentTables`。指定游戏后可见 `content.source` 和表名。`content` 按需返回数量、权限、动作短语和复验建议，`--group` 取一张表及其约束，附加 `--id` 取该行、JSON 指针、正反向引用。只读发现返回 `valid` 和 `issues`，描述的是本次读到的正式文件。关联检查限于项目声明的字段和规则。

### 按名称找对象

知道源文件和目标时，直接编辑后[按差异验收](#直接编辑后验收)。只知道显示名时，可以用普通项目搜索，或在已接入内容源的游戏中查询当前记录。需要批准、版本保护或逐笔撤销时，走[预览和提交](#通过预览提交与撤销)。

```sh
node scripts/game-kit.mjs content find 遗物罗盘 --game p1-2d-outpost
node scripts/game-kit.mjs content find 鬼帆 --group enemies --game beacon-run
```

MCP 通过 `game_content` 传 `{"game":"beacon-run","query":"鬼帆","group":"enemies"}`。`group` 可省略。查询在当前内容表中匹配主键、项目声明的值别名和非引用短文本。`source` 指向文件，`matches` 中每项给出表名、主键、JSON 指针 `pointer`、命中字段 `matched` 和行数据 `row`。指针只对应本次 `revision`。例如 `遗物罗盘` 对应 `src/core/shop.json` 的 `items` 表和 `relic-compass`。

先看 `total`，最多展示 12 项。多个候选时核对 `matched`，例如 `relic` 既能命中罗盘主键，也能命中其他商品共用的图标路径。用正式表名或更完整的名字缩小范围。零匹配时可搜索项目源码或本地化文件。查询本身不修改项目。

### 一次查到对象和改法

需要约束、引用和编辑模板时，用 `content guide TABLE ID`。省略 ID 可查表内样例，省略表名可查项目的表、键、字段和权限。`content --help --group TABLE --id ID` 带游戏或项目时也会返回这份指南。MCP 调用 `game_content`，参数可用 `{"game":"p1-2d-outpost","view":"guide","group":"items","id":"relic-compass"}`。

```sh
node scripts/game-kit.mjs content guide items relic-compass --game p1-2d-outpost
node scripts/game-kit.mjs content guide spawns --game beacon-run
```

如果项目只有一张表，指南也接受源文件名或去掉 `.json` 的文件名。例如 `content guide shop relic-compass --game p1-2d-outpost` 返回 `group: "items"`，模板仍以 `items` 为目标。多表项目须明确表名，写入始终使用正式表名。

`row` 或 `rows` 来自当前文件。先看宿主是否允许写入 `writable`，再看可改字段 `writableFields`、约束 `constraints`、可用引用 `references` 和引用者 `incoming`。复制 `edits` 中相应模板并替换目标值。`update` 模板沿用原值，`create` 样例需再由项目预览校验。`next` 给出预览、批准和撤回方法。表、样例、引用按类最多展示 12 项，字段最多 24 个，过长内容或部分敏感字段会省略。遇到 `omitted` 或 `omittedTables` 时按键再查，完整行列表用 `--group TABLE --view focus`。已熟悉格式时可以直接预览。指南不缓存旧版本，不会自动批准。

### 直接编辑后验收

`content verify` 是只读的开发检查。`environment: "workspace"` 表示规则与浏览器走框架源码别名和隔离的 Vite 配置，哪怕项目自己锁了 SDK。`unchanged` 或 `skipped` 不是执行成功的验收路线。已知目标不用先查 `guide`；只想看核对方式可用 `node scripts/game-kit.mjs content verify --help`。

已接入的可信 Git 项目可以在直接修改后运行一次命令。默认对照该项目在 `HEAD` 下的正式内容文件，以及 `src/` 和 `index.html` 的工作区差异，包含已暂存和未暂存改动及未忽略的新文件。`verification.files` 还可登记其他入口或单个资源，例如 `'docs/plans/riverbend/terrain.webp': ['hunt.terrain']`。这些文件也参加 Git 对照和快照。使用项目内以 `/` 分隔的相对文件名，不能使用通配符、上级路径、目录或链接。命令不会暂存、撤销或提交项目改动。若只要验证本次改动，编辑前先保存快照，避免把原来就有的变更算进去。

```sh
node scripts/game-kit.mjs content verify
node scripts/game-kit.mjs content verify --game beacon-run --view trace
node scripts/game-kit.mjs content verify --game p1-2d-outpost --group items --id relic-compass --fields cost --view summary
```

- **工作区**。省略 `--game` 和 `--project` 时，按已加载的游戏适配器逐个对照 Git。`projects` 保留有差异或出错的项目，`unchanged` 列出没有有效变化的项目，`skipped` 列出未接入内容源的游戏。一个项目失败仍处理其他项目，整条命令以非零退出。没有可验收的内容项目也会失败。MCP 对 `game_content` 传 `{"verify":true}`。
- **单个项目**。指定 `--game GAME` 或 `--project DIR`。工作区默认简报，单项目用 `--view summary` 可保留改动行、字段名、检查结果和证据路径。核对前后值、影响链或耗时时用 `detail` 或 `trace`。
- **限定改动**。上例最后一条要求只更新罗盘售价。MCP 对应 `{"game":"p1-2d-outpost","verify":true,"group":"items","id":"relic-compass","fields":["cost"],"view":"summary"}`。`--group` 指定表，`--id` 可进一步限定记录。`--fields cost,scoreBonus` 要求实际更新的字段并集恰好为所列字段，新增或删除记录也会超出这项约束。未指定字段时按表或行检查。未改动、越界、缺字段、重排行或另有源码差异时，先看 `scope` 和 `changes`，此时尚未启动实机。检查只约束相对原稿仍可见的差异，不能防止并发覆盖，也不保证价格改成了期望值。

独立副本或没有对应 Git 原稿时，用快照记录原始内容和源码摘要。把快照和报告放在项目外，使用新的输出路径。下例中间一步由制作者直接编辑副本。

```sh
node scripts/authoring-bench/index.mjs prepare price --project .local/direct-price
node scripts/game-kit.mjs content snapshot --project .local/direct-price --output .local/direct-before.json
# 修改 .local/direct-price/src/core/shop.json 或项目源码后运行
node scripts/game-kit.mjs content verify --project .local/direct-price --previous .local/direct-before.json --output .local/direct-report.json
```

也可把 `--previous` 指向未改动的内容 JSON 原件，此时 `baseline.kind` 为 `document`，仅比较内容表。快照必须来自同一项目，校验和用于检出意外改写。MCP 用 `game_content` 的 `view: "snapshot"` 取得 `data`，编辑后传 `{game, verify: true, previous: data}`。省略 `previous` 使用 Git。MCP 不接受本地路径作为原稿。直接验收支持只读宿主，不能同时传入编辑、批准或撤销参数。

- 详细结果的 `changes` 按各表的键列出新增、删除和改值，`impact` 包含两版引用影响和计划检查。未限定改动时，仅空白或对象字段顺序不同会返回 `unchanged: true`，不会启动浏览器。`files` 列出内容表之外检测到的源码变化，`reordered` 标记原有行重排。`applied` 为假，直接编辑没有工具事务回执。
- 灯塔战斗源码触发武器解锁、合法胜法和界面检查，入口和样式按文件选择。商店消费逻辑、存档、入口、图标和声音按文件选取以罗盘为代表的实机路径，存档迁移文件另验旧物品重命名及 v1 到 v2 回写。源码检查覆盖指定行为，无法推断每一行代码的业务意图。
- 未覆盖的文件、重排或项目会返回非零和 `unverified`，已登记的其他检查仍执行。缺少原稿或数据不合法时先处理诊断。`verification` 含逐项结果与证据，失败后保留本地编辑。没有登记的根配置和 `src/` 外部资源、无内容适配器的项目需另行验收。

### 保存并复查一次验收

单项目 CLI 可用 `--evidence-dir` 指定尚不存在的目录，放在被验项目的 `src/` 之外。例中使用上面的独立副本和快照。

```sh
node scripts/game-kit.mjs content verify --project .local/direct-price --previous .local/direct-before.json --evidence-dir .local/price-evidence-01 --view summary
```

保留整个目录。先读 `report.json` 的 `checks`，按 `evidence` 相对路径打开对应样本，按 `image` 找截图。命令返回的报告路径指向本机新目录，搬移后从新目录读报告。检查未开始就被拒绝，或没有有效改动时，不创建证据目录。执行中断时看已经写入的检查，以及有阶段记录时的 `progress.json`。进度只表示最近一次观测，最终结论以报告为准。耗时中 `playMs` 可包含导航和截图用时，不能将所有分项直接相加。

### 哪个对象确实验过

`impact.affected` 是依赖影响，`--group`、`--id`、`--fields` 限制文件差异。两者都不能证明实机买到了这件商品。项目自定义检查可在 `verification.scope` 里按检查 ID 声明范围：

| `checks[].scope` | 能支持的结论 |
| --- | --- |
| `target` | 每个本次触发的表与主键必须有实测身份和数值，见 `checks[].targets`。详细报告按触发原因列各自结果 |
| `representative` | 代表性抽查，不承诺每个对象 |
| `aggregate` | 整体条件，如收入总额，不保证逐行正确 |
| `route` | 未声明范围的既有检查，只说明路线执行结果 |

例如 `verification: { fields: { goods: { cost: ['purchase'] } }, scope: { purchase: 'target' } }`。项目 `src/dev/content-checks.mjs` 的处理器收到去重后的 `targets`，前置检查也收到相应目标。一次批量读取可核对多件；读取实际成交记录后，对每个对象调用 `observe('成交价', receipt.price, expectedPrice, { target, observed: { table: 'goods', id: receipt.sku } })`。`target` 来自本次目标，`receipt.sku` 必须来自实际收据或规则结果，期望由独立判据给出。不要把请求中的键复制成结果；键值相同不证明来源独立。数字键与文本键不互换。

缺观测或漏一件为 `unverified`；明确买错对象（即使同价）或金额错误为 `failed`。没有逐行目标的纯文件改动应单独登记整体或代表检查。`--view summary` 保留检查范围和逐对象状态；详查 `coverage` 和对应样本见证据文件。[完整商店用例](../tests/projectVerification.test.mjs)。

### 必验阶段、回放偏差与调参对照

项目的 `src/dev/content-checks.mjs` 可导出 `checkpoints`，按检查 ID 给出非空、无重复的 `{ route, stage }` 数组，或用同步函数按本次变更返回数组。用稳定标识关联实测结果。以下是已有购买检查里登记付款阶段的写法。

```js
const payment = { route: 'shop', stage: 'payment' };
export const checkpoints = { purchase: [payment] };

// 在 purchase 处理器实际取得收据后调用
observe('实际扣款', receipt.paid, expectedPrice, { checkpoint: payment });
```

- `checks[].checkpoints` 列出各路线的必要阶段和样本位置。数值错误为 `failed`，缺少必要观测为 `unverified`，两者都以非零退出。另一条路线同名阶段不能代替。逐行身份仍用 `target` 和 `observed`，可与 `checkpoint` 一起传入。
- 在 `verification.requires` 声明前置检查。后续处理器用 `resultOf('前置检查 ID')` 取得同次运行中成功的直接前置检查的返回值。复用输入或成交收据，需长期保留的内容另放入 `samples`。在实机处理器调用 `compareInputs({ route, stage }, expected, actual)` 比较两组按顺序记录的值。按路线累计输入序号，`diagnosis` 给出最后通过阶段、最后一致输入及首次偏差。只有显示结果错误时，查看观测标签和样本，不能据此断定输入出错。
- 项目用 `runtime.oldRules()` 对同一份代码载入旧表。用 `compareRoutes({ baseline, candidate, replay })` 比较两组路线，`replay` 接收旧路线，用新表重放旧输入。每条路线保留 `name`、`seed`、逐级 `decisions` 和可选 `stop`。完整示例见[对照用例](../tests/pairedRoutes.test.mjs)。`comparison.fixed` 表示沿用旧操作的结果，`adaptive` 表示同种子同策略重新决策。完整样本保留首个目标、输入或选牌分歧与指标变化。缺失、不兼容和中断单列，未完成的路线没有最终差值。哪些变化应当拒绝由项目判定。源码同时变化时，需分别取得对应构建才能对比版本。

### 通过预览提交与撤销

下面用独立副本操作。命令从仓库根目录运行，输出路径须为新文件。只读预览的 `INVALID_PLAN` 语法错误直接显示，不占用预览路径。已生成诊断文件的校验失败需要换新路径。提交前先看 `changes`、`impact` 和 `issues`。同一个预览不能移到另一份项目。

用 `node scripts/game-kit.mjs --help` 查看命令，用 `content --help` 看创作示例，加 `--game` 看该项目的表和权限。帮助不会执行写入。指定单一 `--project DIR` 时可省略 `--game`。CLI 用 `--view`，MCP 用 `view`。`summary` 查看数量与权限，`focus` 查看数据、约束与引用，`detail` 保留完整定义（默认），`trace` 追加各阶段毫秒数。`guide` 和 `snapshot` 是独立只读查询。预览的各档始终显示全部实际变更及诊断。提交时 `focus`、`summary` 只保留摘要和回执。CLI 的 `--human` 只影响终端显示，`content --output` 始终保存 JSON。

```sh
node scripts/authoring-bench/index.mjs prepare price --project .local/outpost-12
node scripts/game-kit.mjs content --project .local/outpost-12 --group items --id relic-compass --view focus
node scripts/game-kit.mjs content preview --project .local/outpost-12 --intent "把远征罗盘的售价改为12" --output .local/price-preview.json
node scripts/game-kit.mjs content apply .local/price-preview.json --project .local/outpost-12 --verify --output .local/price-receipt.json
node scripts/authoring-bench/index.mjs grade price --project .local/outpost-12 --undo .local/price-receipt.json
node scripts/game-kit.mjs content undo .local/price-receipt.json --project .local/outpost-12
```

`impact.affected` 沿原稿和候选的反向引用查找直接和间接受影响对象。`impact.verification` 是预计执行的检查。`--verify` 在提交后用新进程执行，检查结果见 `data.verification`。失败或未覆盖会返回非零状态，此时若 `data.applied` 为真，内容已落盘。保留回执，先看证据，再决定是否撤销。不能在失败后直接重复提交。MCP 可传 `{game, apply: preview.data, verify: true}`，只接受结构化输入。`content` 仍支持重复原请求加 `--approve`。新旧项目和不同版本的预览不要混用。

| 已登记的改动 | 复验范围 |
| --- | --- |
| [新项目的回合或行动奖励](#5-新游戏和-mcp-接入) | 按种子对照配置与纯规则。回合模板检查掷骰、读档和重置，行动模板检查点击、空格和回车后的增量及总分。 |
| 远征商店的价格、解锁、前置物品 | 重新加载、实机买入与扣款、余额不足、重复购买、旧档报价与重开。前置依赖变化时检查关联商品。 |
| 远征收支、结算与存档升级 | 对照多次购买和回合收支，检查提前结算、奖励档位与跨局累计。升级旧档时核对背包、售出状态、旧报价、改名和补偿。检查损坏档和更高版本存档未被覆盖。 |
| 商品图标、交易音 | 图标绑定、解码、透明边缘和可见性。购买前静音、购买后的合成音及 Web Audio 总线信号。 |
| 守潮灯塔的武器、敌人、出场表 | 检查伤害、击杀、解锁、分裂顺序和胜法。组合检查跟踪连续换装与多目标命中。改出场表还会走到失败，检查终局禁止开火、重试焦点、重开和再次开火。难度按新旧胜法分别对照相同输入。 |
| 改动影响显示和点击 | 在桌面、窄竖屏和矮横屏检查文字、颜色、可见区域和多个命中点。只改命中反馈时可以省去通关验收。 |

仅对可信项目执行复验。实机默认使用系统 Edge，可用 `E2E_CHANNEL` 指定已装的 Playwright 浏览器通道。`data.verification.checks` 逐项列出 `passed`、`failed`、`unverified`、原因和证据文件。`data.verification.evidence` 指向系统临时目录的总报告，需长期保存时复制整个报告目录。`data.trace.timingsMs` 记录启动、读取、校验、提交和复验。

看总耗时用 `data.verification.durationMs`。`data.verification.timings` 解释时间花在哪里，各项有重叠，不能直接相加。

- `startupMs` 是服务与浏览器并行启动的总等待时间，`serverMs` 和 `browserMs` 分别记录两者的耗时。`pageCloseMs`、`browserCloseMs` 和 `serverCloseMs` 分别记录关闭所有页面、浏览器和服务的耗时。
- `playMs` 包含新页面进入游戏的 `navigationMs` 和截图的 `screenshotMs`，通关搜索另列 `searchMs`。
- `launches` 和 `browserReuses` 分别计浏览器启动与跨项目复用。`entries` 只计从正常入口进场，`navigations` 还计入重载和回放。`reuses` 计复用页面，`routeReuses` 计直接引用已走过的路线证据，`screenshots` 计截图。

一次工作区验收可共用浏览器进程，各项目使用独立页面与存储。战斗通过游戏内按钮重开并核对初态。分裂路线已验证同一敌人的伤害时，伤害报告用 `evidenceCheck`、`firstSample` 和 `sampleCount` 指向原始样本。商店在图标和视口检查后，可核对开局状态再继续购买。失败页面会关闭。下一次命令重新加载，不沿用旧结论。比较整条命令用时请计外部耗时，避免把共享启动成本算两遍。

有多个 HTML 入口时，在项目 `src/dev/content-checks.mjs` 中给 `runtime.visit` 第三个参数传入 `{ entry: 'hunt.html', query: { seed: 261 } }`，直接加载该入口。可用 `prepare(page)` 在导航前设定视口或 Playwright 时钟。复用页面时，入口或查询参数改变就另开一页。入口只能是项目内的普通 HTML 文件。另把入口文件名与对应的检查登记到 `verification.files`，以便仅修改该页面时也能选中相应检查。

未登记项目、超出 5 次连续结算的商店实机路线、搜索 4,000 个局面仍找不到胜法、难度对照证据不足时，相关项标为未验证。难度对照只描述采样路线。声音验收没有测量实体扬声器。复验覆盖的是本次正式数据编辑，整套发版验收仍须另行执行。

`--edit` 可接 JSON 文件、标准输入 `-`、单个操作或有序数组。`where` 接非空等值条件或 `select weapons where rarity == "rare"` 这类选择器，全部对象要显式写 `select weapons where true`。更新可直接给目标值，也可用 `add` 或 `multiply`。创建用 `rows` 提供完整记录，删除用 `where` 精确限定。一个请求中，后一步基于前一步的候选选对象，所有行合计受 `maxChanges` 限制，重复目标也计数。整批完成后验证引用与项目规则。

```json
{"operation":"update","target":"weapons","where":{"rarity":"rare"},"changes":{"attack":{"multiply":1.1}}}
```

在 `beacon-run` 中也可用 `--intent "把所有稀有武器的攻击力提高10%"`。保存 `data.program`，用 `--program`、`--args` 传入[语义动作](../packages/plugin-selector/README.md#语义动作与可复用指令)相同的类型参数、依赖与条件。只能使用 `content` 返回的项目短语。每一步都重选目标，无法解析或定位时停止。项目通过 `GameAdapter.content` 注册一个版本化 JSON 文件、稳定键和标量字段、读写限制、外键和纯校验函数。`requiredIds` 只保护行的存在，`protectedIds` 禁止对该标识的任何修改。玩法规则仍在项目 `src/core`。

候选失败时不写文件。`data.repair` 仅在修正数值边界或还原错误引用后，重新运行整批规则通过时给出。逐项核对新差异，将 `repair.edit` 作为新请求预览。建议不自动提交。`impact.checks` 是项目推荐的后续检查，验收结果需另看实际复测。

本地 CLI 能提交。MCP 的 `game_content` 使用同一参数结构，默认只读。只在可信项目上启动 `GAME_KIT_CONTENT_WRITE=1 node scripts/game-kit.mjs --mcp --project DIR` 开启提交，重复原请求并附 `approve: data.approval`。撤销单独传 `game` 和 `undo: data.undo`。本地守护进程默认只读。工具请求不能选择文件路径。写入时复查项目、原始字节、范围、候选与策略，锁定单文件后原子替换。历史保留在项目 `.local/game-kit-content/`，请勿提交。发现后续改动时停止撤销。长驻进程与已开局游戏仍使用加载时的规则，需重启后验证，不要把会话覆盖或预览当作新局结果。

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

仓内模板和 `sdk:init` 创建的仓外项目都从 `src/core/rewards.json` 读取 `tables.rewards`。保留主键 `id`，直接编辑奖励数值。仓内精简模板保留配置和纯规则，以下三个 `gk:*` 命令随仓内 `--dev-tools` 和仓外 SDK 模板提供。

| 生成方式 | 固定 ID | 可编辑字段 | 单步动作 |
| --- | --- | --- | --- |
| `new:game` | `roll` | 每点积分 `scorePerPoint`、每点金币 `goldPerPoint` | `{"kind":"roll"}` |
| `sdk:init` | `act` | 单次得分下限 `minScore`、上限 `maxScore` | `{"kind":"act"}` |

在生成的项目目录执行。首次提交前先保存快照，编辑后按行验收。有对应的 Git 原稿时，可省略快照与 `--previous`。仓外项目把下面的 `roll` 换成 `act`。

```sh
npm run gk:content -- snapshot --output ../before-rewards.json
# 编辑 src/core/rewards.json 后运行
npm run gk:verify -- --previous ../before-rewards.json --group rewards --id roll
```

只跑规则时，给 `npm run gk:execute -- --plan -` 的标准输入传入 `{"steps":[{"action":{"kind":"roll"}}]}`。这个命令无需启动游戏页面。模板验收只覆盖上述动作和反馈，新增玩法需提供相应的项目规则和验收路线。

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
