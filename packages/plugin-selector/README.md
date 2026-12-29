# game-kit 选择语言

给出一个领域和目标表达式，即可得到带结果类型的 JSON 规则。分析阶段只需要词表。需要找出当前命中的对象时，再把规则编译为可复用的只读查询，传入游戏自己提供的状态和关系。`@game-kit/plugin-selector/pure` 可直接在游戏规则层使用。

## AI 语义生成

让 AI 先发现当前项目支持的概念，再把完整目标交给生成器。示例使用仓内《折轨破阵》的开发适配器，距离单位是格。第三条从标准开局只读预览。只生成规则时不会创建游戏局面。

```sh
node scripts/game-kit.mjs inspect --game rail-breach
node scripts/game-kit.mjs selector --game rail-breach
node scripts/game-kit.mjs selector --game rail-breach --intent "找出距离玩家3格内最近的两个敌人" --scenario standard
node scripts/game-kit.mjs selector --game rail-breach --intent "找出瞄准玩家所在格的敌人"
```

- `game_inspect` 展示声明过的 `selectorDomains`。MCP 的 `game_selector` 使用同一套参数。先传 `game`，可加 `domain`。读取 `domains`、`types`、`grammar` 和 `limits` 后传入 `intent`。词表描述了真实可用的类别、属性、枚举、计算依据和关系方向。仓外开发适配器沿用 `--project 目录`。仅加载可信项目。
- 中文规则覆盖词表明确声明的名词、布尔属性、数字比较、单位、枚举、否定、并列条件、关联对象和排序数量。例如“持有稀有钥匙的角色”把“稀有”和“钥匙”放在同一件物品上。关系后面的限定词修饰关联对象。中文括号可以限定“且”“或”和否定的范围。开放式语言可由 AI 提交 `candidate` 表达式。无法判断领域时指定 `domain`，缺少能力时说明缺口，不省略条件。
- `verification` 为 `vocabulary` 时，完整中文短语已由词表规则解析。`coverage.sources` 把原文片段和 UTF-16 起止位置对应到 `rule` 下的路径。并列条件可换序，输出保留原文顺序。AI 遗漏排除条件、改动比较边界或拆错关联对象时，生成器从原目标恢复规则，并在 `revisions` 中保留候选和诊断。`INTENT_MISMATCH` 的位置指向原句，表达式语法错误的位置指向候选。
- `schema-only` 表示自由描述没有完整解析。框架检查合法性、原句中的阿拉伯数字和能独立解释的分句，`coverage.unresolved` 列出仍需核对的内容。生成不会调用技能或写入游戏状态。地图编辑拒绝使用含未核实条件的选区。
- `AMBIGUOUS` 的 `clarification` 给出问题、`term` 和 `options`。在相同请求中传入 `choices`，用 `term` 作键、所选的 `value` 作值。比如词表同时声明了两种“最近”时可传 `--choices '{"最近":"walkDistance"}'`，必须使用当前词表返回的值。也可直接用 `--domain` 指明领域。CLI 与 MCP 的游戏命令在 `error.details` 返回诊断。

独立词表也可用 `--intent`。以下两条演示自动纠错和同一物品约束。

```sh
npm run --silent selector -- --schema packages/plugin-selector/examples/arena.json --intent "选择玩家周围8米内正在燃烧的最近三个敌人" --candidate "select unit where hostile and dist <= 8"
npm run --silent selector -- --schema packages/plugin-selector/examples/arena.json --intent "找出持有稀有钥匙的角色"
```

### 项目接入与模型选择

将项目的 `SelectorLanguage` 实例暴露给开发适配器的 `selectors`。每个类型可附 `terms`，`names` 为别名，`subjects` 把特定称谓绑定到必需的布尔条件。`facts` 的 `unit` 描述数值单位，`derived` 解释计算依据，`values` 定义封闭枚举及别名，`asc` 和 `desc` 描述排序用语。`relations` 为已声明的关联添加用语。具体计算仍由视图读取器实现。需要查看某个场景的命中下标时再提供 `selectorView`，参考[词表与视图](../../games/rail-breach/src/dev/selectors.ts)。

`@game-kit/plugin-selector/generate` 提供 `describeSelectors(language, domain?)`、`generateSelector(language, { intent, domain?, candidate? })` 及 `generateWithModel(language, { intent, domain? }, propose)`。模型回调接收 `intent`、`vocabulary`、`revisions`，返回 `{ domain, expression }` 或 `{ unsupported }`。开放式描述产生无效表达式后，最多再向模型纠正两次。明确不支持、存在歧义或超出预算时停止。调用端保留模型选择权。

默认离线。仅独立命令显式传入 `--model 模型名` 时才向 `GAME_KIT_SELECTOR_ENDPOINT` 指定的 Chat Completions 完整地址发送词表、目标和纠错记录。地址应为 HTTPS 或本机回环 HTTP，鉴权可用 `GAME_KIT_SELECTOR_API_KEY`。服务需支持 JSON 输出。`--rows` 数据始终留在本地。

可以通过管道把游戏词表直接交给独立生成器。下例离线修复了边界和排序数量。要使用已配置的模型，把 `--candidate` 及其参数替换为 `--model 模型名`。

```sh
node scripts/game-kit.mjs selector --game rail-breach | node scripts/selector.mjs --schema - --intent "找出距离玩家3格内最近的两个敌人" --candidate "select enemy where distance < 3"
```

## 语义动作与可复用指令

`inspect --game rail-breach` 的 `actions[].semantic` 给出项目允许的短语、目标领域、种类、数量和动作参数。`selector --game rail-breach` 的 `domains` 给出目标的稳定键。只有项目声明的动作可以通过语义指令执行。《折轨破阵》开放拉取、方向撞击、坐标移动和结束回合。重开局只在原调试接口可用。

先在一个终端运行 `node scripts/game-kit.mjs daemon --port 47831`。以下命令在另一个终端连接同一个本地进程。`climax` 是便于验证磁能和敌人位移的构造场景。

```sh
node scripts/game-kit.mjs session start --port 47831 --game rail-breach --session rail --scenario climax
node scripts/game-kit.mjs selector --port 47831 --session rail --intent "距离玩家最近的一个敌人" --output enemy.json
node scripts/game-kit.mjs semantic preview --port 47831 --session rail --context enemy.json --intent "把其中拉近" --output pull.json
```

查看 `pull.json` 的 `data.preview`。`steps[].targetIds` 是稳定 ID，`selector` 是选取规则，`effects` 按动作排列，项目没有提供效果时为 `null`。`plan.steps` 给出具体输入。此例的目标是敌人 1，横坐标从 2 变为 1，磁能从 2 变为 0。确认这些结果后执行下一条命令。

```sh
node scripts/game-kit.mjs semantic apply --port 47831 --session rail --approve pull.json --request-id pull-1 --include-repro
```

- 预览不改变局面、调参、事件或重放记录。也可直接预览“把距离玩家最近的一个敌人拉近”。最近的敌人被挡时返回 `INVALID_ACTION`，`error.details` 保留目标与原因。要求先排除不可用目标时用“拉近可拉取的敌人中最近的一个”。不确定、超量、没有稳定键或未经词表核实的选区不能提交。
- `selector --session` 返回的 `context` 只约束第一步的目标。`--scenario` 生成独立开局，不能与 `--session` 混用。执行后需要重新选择。可以用 `--expected-revision` 指定读写版本。每个会话的当前版本保留最近 8 份非空预览。重置、写入、关闭会话或退出进程都会使旧预览失效。提交时重新编译并比对整份预览。网络重试沿用原 `requestId` 与相同载荷。
- MCP 在同一个服务进程中通过 `game_session` 启动会话，`game_inspect` 查看声明，`game_selector` 用 `session` 和 `intent` 选取当前对象。`game_semantic_preview` 接收 `session`、`intent` 或 `program` 与 `args`，可传 `context` 和 `choices`。`game_semantic_apply` 只需 `session` 和 `approve`，后者直接传刚才的 `data.preview`。两者分别具有读和写权限。MCP 传 JSON 对象，CLI 可读取文件或上一次的完整 JSON 输出。

### 顺序、条件与参数

文本支持“先向右撞击，然后结束回合”“如果存在可拉取的敌人，则拉近最近的一个可拉取的敌人”和分号分隔的动作。每一步按前一步的推演结果选择目标。一个批量动作在该步开始时统一计算各目标参数，再按选区顺序逐个检查合法性。后一步遇到非法操作，整段预览失败，前面的动作也不会提交。

[可运行的组合指令](examples/rail-combo.json)为方向参数声明了枚举。示例从 `standard` 普通开局向右撞击，随后在有可拉取敌人时再拉取。下面两次调用都只预览，第二次从输出文件读取未填参的 `data.program`，重新绑定当前局面。

```sh
node scripts/game-kit.mjs session start --port 47831 --game rail-breach --session combo --scenario standard
node scripts/game-kit.mjs semantic preview --port 47831 --session combo --program packages/plugin-selector/examples/rail-combo.json --args '{"direction":"right"}' --output combo.json
node scripts/game-kit.mjs semantic preview --port 47831 --session combo --program combo.json --args '{"direction":"right"}'
```

版本 1 的 `steps` 顺序执行。`when.exists` 是选取短语，`when.not` 反转存在判断，`when.domain` 可指定领域。`after` 只引用前面步骤的唯一 `id`。条件不满足或前置步骤已跳过时，`steps[].reason` 为 `condition` 或 `dependency`。全跳过的预览不可提交。每次最多 32 步、256 个具体动作。

`${name}` 只出现在 `intent` 和 `when.exists`，取值限于 `parameters` 声明的数字、布尔值和枚举键。未声明、多余、缺失、越界和类型不符的参数都会被拒绝。替换后不再拆分命令。长期保存 `data.program`，下次传入新 `args` 并重新预览。

### 项目接入

在已有 `ActionSpec` 添加 `semantic`。以下装备示例要求 `gear` 词表声明 `weapon.key`、数字事实 `attack` 和“稀有”条件。项目的 `selectorView` 用调用方传入的版本作 `id`，每件武器的稳定键写入 `weaponId`。

```ts
const semantic = {
  aliases: ['调整攻击力'],
  patterns: ['把{target}的攻击力{value}', '将{target}的攻击力{value}'],
  target: { domain: 'gear', kind: 'weapon', parameter: 'weaponId', maxTargets: 8 },
  parameters: { value: { type: 'number', relativeTo: 'attack', min: 0, integer: true } },
} as const;
```

`maxTargets` 默认 1。没有额外参数时，别名可直接接目标。带参数时，用 `patterns` 明确每个槽位和字面分隔符。`relativeTo` 指向目标自己的数值事实。“把所有稀有武器的攻击力提高 10%”会逐件计算新值，100 和 80 分别得到 110 和 88。还可使用 `减半`、`减少一半`、`设置上限50`、`+2`、`-10%`、`乘以2`、`除以2` 和 `设为20`。上限只降低超限值。整数槽拒绝小数结果，项目自行决定取整策略。禁止任意脚本和复合算式。

`ActionSpec.validate` 检查参数。项目用 `isLegalAction` 或 `listAvailableActions` 判定当前输入，也可以由 `previewAction` 单独返回明确的合法性和预计影响。实际执行使用同一个 `GameAdapter.applyAction`，沿用原有调参边界、版本、差异与重放。独立生成器可从 `@game-kit/plugin-selector/generate` 导入 `describeSemanticActions`、`prepareSemanticProgram` 和 `bindSemanticAction`。单独绑定只产生候选输入，完整的会话校验和显式提交由 `SessionManager` 负责。

## 连续指令与地图编辑

`@game-kit/plugin-selector/generate` 的 `selectInContext(language, view, turn, context?)` 接受一句新指令和上次返回的 `context`。游戏命令 `selector` 加 `--scenario` 后也可使用。所引用的范围默认为上一轮结果，`--save-as riverbank` 命名一次选区，`--from riverbank` 可在后续指令中回到该范围。`--from root` 从整个视图重新选择。上下文最多 32 轮，只保存可重放的指令，拒绝跨领域、跨版本、缺失引用和不完整结果。空选区仍为空。关系查询可访问当前视图内的其他对象，根对象候选受上轮选区限制。

以下命令用[示例地图](examples/map.json)完成三轮选择和一次提交。每次 `--output` 使用独立文件。`--context` 和 `--approve` 可以直接读取上次的完整输出。

```sh
node scripts/game-kit.mjs selector-map --map packages/plugin-selector/examples/map.json --intent "找出地图上靠近河流的建筑" --save-as riverbank --output bank.json
node scripts/game-kit.mjs selector-map --map packages/plugin-selector/examples/map.json --context bank.json --intent "从这些建筑中选出屋顶朝南的" --output south.json
node scripts/game-kit.mjs selector-map --map packages/plugin-selector/examples/map.json --context south.json --intent "把其中面积最大的三个标记出来" --output preview.json
node scripts/game-kit.mjs selector-map --map packages/plugin-selector/examples/map.json --context south.json --intent "把其中面积最大的三个标记出来" --approve preview.json --output edited.json
node scripts/game-kit.mjs selector-map --map edited.json --intent "已标记的建筑"
```

MCP 使用 `game_selector_map`，空参数返回词表、权限和地图样例。传 `map` 与 `intent`，后续带上 `data.context`。编辑先查看 `data.preview.targets` 与 `data.preview.changes`，再用原请求加 `approve: data.preview` 取得 `data.map`。下一轮以新地图重新查询。MCP 不接收文件路径，不会覆盖项目文件或存档。

| 目的 | `edit` 示例或输入方式 |
| --- | --- |
| 标记或取消标记 | `{"op":"mark","value":true}` 或“把其中面积最大的三个标记出来” |
| 修改所选对象 | `{"op":"set","values":{"facing":"north"}}` 或“把树的朝向改为朝北” |
| 生成对象 | `{"op":"create","rows":[{"id":"oak","type":"tree","x":30,"y":2,"width":1,"height":2,"facing":"south","opaque":true,"marked":false}]}`。创建时省略 `intent` 和选区 |
| 删除所选对象 | `{"op":"delete"}` 或“删除树” |

CLI 的 `--edit` 接收 JSON 对象或 JSON 文件。包含操作动词的目标无需再传 `edit`。一次最多处理 128 个目标，禁止修改 `id`、计算属性及 `protectedIds` 中的对象。位置或尺寸越界、版本或选区变化、修改预览内容都会中止整次操作。提交产生新版本的完整地图，原地图由调用者保留。

### 业务方接入

`/pure` 的 `previewEdit(input)` 与 `applyEdit(input, preview)` 接受业务方提供的 `language`、`view`、`kind`、`policy`、`selection` 和 `edit`，仅处理带稳定键的扁平数据记录。业务方在 `policy.fields` 中列出可写字段，按需允许 `mark`、`create` 和 `delete`，配置 `maxChanges`、`protectedIds` 和整批数据校验函数 `validate`。应用时重新校验权限、快照、目标顺序与差异，返回新记录。调用者负责身份和写入权限，预览内容用于核对结果，不能充当授权凭据。跨进程传递时从当前数据和查询重建选区。

### 空间关系

`/pure` 导出 `spatialDomain`、`spatialKinds`、`spatialView(rows, board, revision)` 和独立几何函数。`map/v1` 使用二维轴对齐矩形，右为东，下为南。所有关系都排除自身。可在 `some` 内继续组合目标条件。

| 字段或关系 | 判定规则 |
| --- | --- |
| `near`、`adjacent` | 两矩形最短欧氏间距不超过 `board.near`。相邻须共用一段边，仅碰角或内部相交均不算 |
| `inside`、`atEdge`、`edge` | 完全包含允许贴边。`atEdge` 还要求接触目标边界，`edge` 指接触地图边界 |
| `facing`、`faces` | 前者是四向枚举，后者要求目标中心落在正前方左右各 45° 以内，含对角线、排除同心 |
| `visible`、`occluded` | 两个中心之间的开线段与第三个不透明矩形相交即受阻，擦边计入。朝向另行指定 |

空间关系按需扫描，不预建全部对象对。单次查询最多 100 万次关联行与几何探测，超出时报告 `BUDGET`，不会交付截断结果。自定义关系可用第三个参数 `charge` 统计没有产出关联行的内部探测。

## 从命令行使用

在框架根目录运行。示例的 `distance` 由游戏提供，单位约定为米。

```sh
npm run --silent selector -- --schema packages/plugin-selector/examples/arena.json --describe
npm run --silent selector -- --schema packages/plugin-selector/examples/arena.json --query "select unit where hostile and burning and distance <= 8 order by distance limit 3"
```

第二条输出可保存为 JSON，再用 `--rule 文件` 代替 `--query 表达式`。带双引号的表达式可用 `--query -` 从标准输入读取。多领域词表用 `--domain 名称` 指定，不带名称运行 `--describe` 可列出领域。AI 先读取领域词表，再把口语目标转写为下述表达式。词表缺少所需能力时应说明缺口，保留用户的限制。

加 `--rows 文件` 会查询一份 JSON 数组，返回 `rule` 和 `selection`。关系字段使用嵌套数组，空数组表示确认没有关联对象。以下命令在 Bash 或 PowerShell 中从标准输入读取记录，最近的目标为下标 1。

```sh
echo '[{"id":"A","hostile":true,"distance":6},{"id":"B","hostile":true,"distance":3}]' | node scripts/selector.mjs --schema packages/plugin-selector/examples/arena.json --query "select unit where hostile order by distance limit 1" --rows -
```

查询有未知值时返回码为 2，输出仍包含 `unknown` 下标。输入错误返回码为 1，标准错误输出 JSON。`path` 对应规则树位置，文本输入的 `span` 包含从 1 起算的行列及从 0 起算、结束位置不含在内的 UTF-16 偏移量。

## 表达式

```text
select 角色 where some 持有(种类 == "钥匙" and 品质 == "稀有")
select item where category == "weapon" and rarity == "legendary" and level < 20
select unit where not burning and (distance <= 5 or some carries(category == "torch"))
```

第一条需要项目声明中文词表。后两条适用[示例词表](examples/arena.json)。

- `select 类型 where 条件` 返回指定类型。标识符区分大小写，可用 Unicode 字母、汉字或下划线起头。关键字保留，语法使用小写英文。没有任意属性路径、函数调用或脚本执行。
- `not` 先于 `and`，`and` 先于 `or`。括号改变分组。`where true` 明确选取当前范围内所有记录，可在上一选区里单独排序和截取。布尔字段单独使用等于 `字段 == true`。字符串使用 JSON 双引号和转义，数字必须有限。运算符 `== != < <= > >=` 对应 `eq ne lt lte gt gte`。字符串和布尔值仅支持相等与不等。词表可通过 `types` 进一步限制比较。
- `some 关系(条件)` 进入关联类型，至少有一个关联对象满足括号内全部条件才命中。两个分开的 `some` 允许分别由不同对象满足。子条件结束后恢复外层类型。
- `order by 字段 [asc|desc] [limit 正整数]` 对命中项按数值或字符串排序，默认升序，并列按类型声明的唯一 `key` 升序。字符串按 UTF-16 码元比较。没有稳定键不能排序，没有排序不能截取。重复键报错。排序需要的值缺失时，整次排名不交付。
- 表达式最长 16,384 个 UTF-16 码元，最多 128 个节点，规则树和语法嵌套分别最多 16 层。文本和 JSON 共用类型检查。`version: 1` 规则保留 `domain`、`kind`、`where`，条件树由 `test / some / not / all / any` 及显式的 `{"constant":true}` 组成。排序时再附 `orderBy: [字段, 方向]`，需要截取时附 `limit`。

## 游戏规则层

```ts
import { createSelectorLanguage, consume, type SelectorView } from '@game-kit/plugin-selector/pure';

const language = createSelectorLanguage();
language.register('battle/v1', {
  unit: { key: 'id', facts: { id: 'string', hostile: 'boolean', distance: 'number' } },
});
const closest = language.compile('battle/v1', 'select unit where hostile order by distance limit 1');

type Unit = { id: string; hostile: boolean; x: number };
function targets(units: readonly Unit[], playerX: number, revision: string) {
  const view: SelectorView<Unit> = {
    domain: 'battle/v1', id: revision, rows: { unit: units },
    fact(row, name) {
      if (name === 'distance') return Math.abs(row.x - playerX);
      if (name === 'hostile') return row.hostile;
      if (name === 'id') return row.id;
    },
  };
  return consume(closest.select(view), view).map(i => units[i]!);
}
```

`analyze(domain, input)` 返回只读规则树。`compile(domain, input)` 同时返回 `rule` 与 `select(view, scope?)`，二者都接受文本和反序列化规则。按配置编译一次即可。`scope` 是根记录下标列表，空列表选不到任何对象，重复下标只算一次。`yes` 和 `unknown` 始终引用根记录的原下标。

- `fact(row, name, kind)` 提供属性或计算值。关系在 `relations` 中声明目标类型，例如 `carries: 'item'`，在 `view.links.carries(row, kind)` 返回关联对象的可迭代集合。读取端负责使用当前版本的数据，不要修改状态。
- 返回 `undefined` 表示未知，取反后仍未知。确定为假的合取、确定为真的析取或已有明确命中的 `some` 可消除剩余未知。`consume` 拒绝 `INCOMPLETE` 和 `STALE`，调用方须在任一输入改变后更换 `view.id`，例如采用存档分支与模拟步组成的版本号。
- 领域名由项目维护。语义变化时使用新版本名。每个注册表内同名只允许注册一次，注册时保存词表快照。无需共享全局单例。

## 宿主与工具

需要多个插件共享词表时，使用 `host.use(createSelectorPlugin())`。依赖它的插件声明 `requires: [SELECTOR_SERVICE]`，在 `setup(ctx)` 里用 `ctx.require(SELECTOR_SERVICE)` 获取同一宿主内的语言实例。两个符号都从 `@game-kit/plugin-selector` 导入。

[场景改稿](../../tools/asset-pipelines/README.md#只改柜台摆件的夜灯)可以直接填写表达式。分析 Pixel B 的现有 `pixel-b/v1` 规则时指定 `--schema tools/asset-pipelines/selection/contract.json --domain pixel-b/v1`，将输出的结构化规则交给原有像素工具。该契约只声明数字 `eq / gt` 及字符串、布尔值 `eq`。像素求值仍由 NumPy 批量执行。