# Balance Skeleton Template（写代码前数值骨架复算模板）

> 在进入 Phase 3 批量编写内容表与数值常量前，先用 ≤60 行短脚本（TS/Python）精确复算以下四张骨架表并落盘，**严禁边写代码边拍脑袋填数字**。

## 1. 行动次数与整数拐点表（HTK / Action Breakpoints）

围绕“整刀/整回合/连续行动次数”设计升级阈值，禁止用无感觉的线性微调淹没选择：

| 目标档位 | 基础血量/护甲 | 初始输出 | 目标行动数（HTK） | 跨越整刀阈值所需增量 | 备注（哪类构筑可跨此拐点） |
|---|---|---|---|---|---|
| 前期杂兵 | `<HP>` | `<DMG>` | 2 刀 | `+<delta>` → 1 刀清场 | 爆发流前 2 回合破冰 |
| 中期精英 | `<HP>` | `<DMG>` | 4 刀 | `+<delta>` → 3 刀 | 蓄势/连锁流中段拐点 |
| 章节 Boss | `<HP>` | `<DMG>` | 10–12 刀 | 跨系统质变 → 6–8 刀 | 迫使玩家在安全与贪婪间取舍 |

## 2. 动态复利现金流表（Dynamic Cashflow Trace）

顺着一次获利走到“下一次真正能花掉它的回合”，验证不存在前期卡死或中后期无上限雪球：

| 阶段 / 回合 | 期初余额 | 本阶段期望收入 | 关键消费门槛（商店/升级） | 结余率 | 风险检查（囤积 / 断链） |
|---|---|---|---|---|---|
| Turn 1–2 | `<gold>` | `<income>` | `<cost>` | `<ratio>` | 首件核心机制能否在 Turn 2 落地？ |
| Turn 3–5 | `<gold>` | `<income>` | `<cost>` | `<ratio>` | 转向其他流派的沉没成本是否过高？ |
| Late / Boss | `<gold>` | `<income>` | `<cost>` | `<ratio>` | 领先是否免除后续全部代价？ |

## 3. 核心构筑凑齐率与坏运气尾部（Combo & P90/P95 Drought）

- **脚本复算公式**：明确卡池/商店大小 `N`、核心拼图数 `K`、单局刷新次数 `R`，计算至少凑齐核心 2 件套的概率与 P90/P95 等待次数。
- **感知公平防线**：若 P95 连空超过体验底线，明确引入 `@game-kit/plugin-fairness` 的 `drawFromBag` / `rollPrd` / `rollWithPity` / `applyLastStandGrace`，并在 `sim-tools` 中复查 `analyzeDroughtTail`。

## 4. 职责波次与红队攻防预设（Role Waves & Red-Team Check）

- **职责波次预算**（禁用纯指数乘血量）：每波必须显式拆分为 `压力制造者` + `规则干扰者` + `节奏惩罚者`。
- **四线仿真验收基线**（接入 `GameAdapter.extractPacing` / `extractBuildTags` / `classifyArchetype` / `isWin`）：
  1. `random`（地板）：确保不是纯随机；
  2. `humanized-softmax`（普通直觉玩家）：检验容错与公平性；
  3. `heuristic`（设计师预期熟练打法）：检验节奏曲线与首次质变时机；
  4. `red-team-lookahead`（`createLookaheadRedTeamPolicy`）：自动挖掘逃课打法与隐藏超模组合，导出反例种子复盘。
