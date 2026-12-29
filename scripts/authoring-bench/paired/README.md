# 直接编辑与内容工具配对题

从仓库根目录运行。每题为两组各准备一个新目录，核对 `baseline` 一致，给独立操作者相同的 `prompt`、`game`、`document` 和各自的 `project`。两组都可以读项目，只交付指定 JSON 的实际改动。直接组自行写入，工具组用 `content` 预览后批准提交。每次调整独立提交，保留终稿供评分。草稿、命令输入和报告放在项目外。

```sh
node scripts/authoring-bench/paired/index.mjs prepare prices --project .local/prices-direct
# 写入第一轮后
node scripts/authoring-bench/paired/index.mjs checkpoint prices --project .local/prices-direct
# 写入第二轮后
node scripts/authoring-bench/paired/index.mjs checkpoint prices --project .local/prices-direct
# 第三轮完成后由评测者运行
node scripts/authoring-bench/paired/index.mjs grade prices --project .local/prices-direct
```

也可以用 `node scripts/authoring-bench/index.mjs paired` 替代上述命令前缀。所有题目的检查点规则对两组相同。

| TASK | 交付与检查点 | 独立验收 |
| --- | --- | --- |
| `weapons` | 一次调整所有稀有武器 | 逐件攻击，用普通武器对照守卫反击 |
| `links` | 一次新增敌人和出场并改现有引用 | 分别击杀两处新敌人检查分裂，另从开局回放合法胜法 |
| `prices` | 前两轮各写后立即 `checkpoint` | 从每轮快照重新载入规则、购买并倒序恢复 |
| `save` | 一次调整罗盘 | 用改价前的存档续玩，另验新局、重开、v1 读入迁移及 v2 回写重读 |
| `conflict` | 首读或首次预览后、写入前 `checkpoint` 一次，再重读或重新预览后提交 | 检查点实际写入另一处价格变动，验收连购和撤回后保留他人改动 |

`prepare` 在项目旁创建 `<项目目录>.paired` 保存题目、基准和检查点日志。两者一起保留，操作者不得改动日志或调用评分。价格检查点只记录当时的文件指纹及内容原字节，错价也会被记录。检查点次数固定，重新试验用新目录。

`grade` 输出 JSON，通过退出 0，失败退出 1。`scope` 逐轮对比指定 JSON 的完整结构与其他文件字节，沿用基准对工具交易日志的排除规则。越界或缺少检查点时跳过玩法执行。`behavior` 在隔离副本加载新模块，`restore` 在副本逐轮逆向写回文档并对比整份项目字节，原提交和日志保持不动。失败原因见 `diagnostics`。这里验证的是可观测快照、玩法和逆向恢复，未验证工具收据撤销。首次读取、预览、批准与单次写入过程需另据独立会话记录核对，脚本不采集会话指标。

## 计入返工的配对统计

两个操作者分别使用 `before` 和 `after`。同轮五题共用一个 `--pair`，每份答卷使用独立的 `--session`。同题两侧必须采用相同模型、底稿和协议。按[作者成本口径](../README.md#记录作者成本)传入每次交卷的增量，未取得的指标保留为空。命令中的模型和会话参数用真实记录替换。

```sh
node scripts/authoring-bench/index.mjs paired grade prices --project .local/prices-direct --model MODEL --arm before --pair r1 --session A --protocol shared --metrics .local/cost-a.json --out .local/a.json
node scripts/authoring-bench/index.mjs paired grade prices --project .local/prices-tool --model MODEL --arm after --pair r1 --session B --protocol shared --metrics .local/cost-b.json --out .local/b.json
node scripts/authoring-bench/index.mjs paired compare .local/a.json .local/b.json --out .local/prices-result.json
```

重交时保留原身份参数，加 `--retry 上次报告`，并用新的成本文件和输出路径。若已封存的中间轮次有误，同会话从相同底稿另建副本重做，保留第一次的检查点。单份最多三次，首次通过后停止。首次交卷前的失败命令、校验拒绝、重读和纠正均计入该次作者成本。`attempts` 保留每次提交与实测判卷时间，`summary.totals` 累加作者成本。配对报告列出首交和三次内结果、双方的 `gradingMs` 与未匹配原因，`rounds.paired` 只汇总条件相同且完整的五题。未执行的规则或回退检查耗时为 `null`。统计 `cliCommands` 时，两组均计入 `checkpoint`，封装进函数的命令按实际调用次数计。
