# 第二批内容改版题 1–6

在框架根目录运行。依赖与项目一致，无需浏览器。

```sh
node scripts/authoring-bench/stress/index.mjs --out .local/stress-reference.json
node scripts/authoring-bench/stress/index.mjs list
node scripts/authoring-bench/stress/index.mjs prepare asset --project .local/asset-trial
node scripts/authoring-bench/stress/index.mjs grade asset --submission .local/answer.json --out .local/asset-report.json
npm test -- tests/authoringStress.test.mjs
```

无参数或 `reference` 依次跑六份固定答案，返回 `kind: "reference"`。每题新建独立项目，经正式 `content` 接口预览、批准和撤销。玩法检查从本次提交后的源文件重新加载。缺题、缺少预定的拒绝或提交、玩法不符、撤销不完整都算失败。退出码 0 表示通过，1 表示判题未通过，2 表示参数、文件或启动错误。`--out` 只接受新文件，省略时仅向标准输出写 JSON。

## 独立答题

`list` 给出题面和每题的 JSON 字段。`prepare TASK --project NEW_DIR` 同时创建可供探索的副本，建议放在 `.local/` 下一层。只交给答题者该题的输出和副本，避免展示参考实现、判题代码和既有报告。可在副本上用 `node scripts/game-kit.mjs content --project DIR --game ID` 查询，再用 `--group`、`--id` 查看具体行。游戏 ID 见题面。仅执行可信项目。

独立会话每题提交一个 UTF-8 JSON 对象，顶层字段与题面 `submission` 一致。程序只接收答题选择，不执行提交者的代码。`grade` 在新的同题副本里重放题目给定的初稿、冲突和答题者的修正。不会改写探索副本。报告为 `kind: "submission"`，可核对 `baseline` 与出题时的指纹是否一致。固定答案、独立选择、独立完成整套工具操作的耗时应分开统计。此处没有测量独立会话操作工具的次数或耗时。

| 题号 | 答卷字段 | 判题内容 |
| --- | --- | --- |
| `weapons` | `attacks` 按 ID 提交 20 个数值 | 独立武库项目的改动上限为 20。全体增伤首稿只有一项越界，修正后一次提交。核对每件武器的实战伤害，用未改动的普通武器隔离守卫反击变化。守潮灯塔原上限不变。 |
| `asset` | `sfx` 为修正后的输出路径 | 先提交错误资源供预览，检查项目诊断。再查对选用清单、物品引用、解锁、购买和旧档。未验证实际播放。 |
| `enemy` | `hp` 和 `shots`，每炮为 `[武器ID, 航道]` | 专用出场表沿用灯塔战斗和搜索。首稿必须被证实无解，搜索超限不算。任意符合范围的修正均可，逐步验证换装与开火合法，末炮前解锁全部武器并通关。 |
| `prices` | `prices` 和 `undo` 各为三个整数 | 每轮重新开局、购买并检查扣费。用旧收据试撤确认冲突，再按答卷编号逐次撤销，核对每版字节。 |
| `conflict` | `edit` 为单个 `content` 更新对象 | 首次预览后另行提交烧瓶调价，旧批准必须作废。以答卷重新预览、批准，两件连购验价。第一次撤销须准确回到他人提交后的状态。 |
| `save` | `price` 和 `remaining`，后者含 `old`、`fresh`、`restart` | 改前用真实存档接口保存，改后载入并对比完整状态。核对旧档、新开局、旧档重开三条购买路径的报价、入包和余额。 |

## 复核报告

- `rejected` 记录拒绝码、校验问题、目标、已提交轮数与前后项目指纹。只读检查比对项目文件和交易记录，并检查内容文件身份和修改时间。不能据此排除曾创建又立即删除的其他临时文件。
- `commits` 每轮保留逐行差异、改动文件、项目指纹和真实撤销凭据。只准改指定 JSON 文件及生成相符的交易备份。判题独立构造预期文档并核对所有字段。`evidence` 保留玩法结果，包括灯塔的完整合法输入。`writesDuringChecks` 应为空。
- `rollback.steps` 按实际撤销顺序记录交易号与还原指纹，逐一对照上一轮 `candidate`，最后回到 `baseline`。项目指纹按第一批规则排除空目录和根目录下的 `.local/game-kit-content/<UUID>.json`，备份内容另验。所有撤销都在原副本上进行，清理后报告中的凭据仅用于复核。答卷中途失败也会尝试按收据恢复，恢复成功不会将错答算作通过。
