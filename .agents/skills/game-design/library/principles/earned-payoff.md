---
{
  "formatVersion": 1,
  "id": "earned-payoff",
  "aliases": ["结果归因", "能动感", "亲手触发", "控制感", "自动演出", "连锁反应"],
  "symptoms": ["做了什么", "干了什么", "干了啥", "做了啥", "怎么赢的", "不知道怎么赢", "和我无关", "没参与感", "自动打完", "挂机也能", "只看演出", "没区别", "没起作用"],
  "title": "亲手布置、触发高潮与结果归因",
  "originalTitle": "Sense of Agency and Action–Outcome Contingency",
  "layer": "experience",
  "evidence": "moderate",
  "related": ["peak-end", "game-feel", "meaningful-choice", "self-determination"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Penton et al. (2022) Investigating the sense of agency and its relation to subclinical traits using a novel task. Experimental Brain Research", "url": "https://link.springer.com/article/10.1007/s00221-022-06339-1", "accessed": "2026-12-21"},
    {"id": "S2", "kind": "paper", "title": "Oishi, Tanaka & Watanabe (2018) Feedback of action outcome retrospectively influences sense of agency in a continuous action task. PLOS ONE", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6107221/", "accessed": "2026-12-21"}
  ]
}
---

## 定义

能动感指感到自己在控制行动并引起外界变化，既受结果是否随行动而变的影响，也会被事后的成败反馈改写 [S1,S2]。

## 机制

- 玩家先把几盏灯的引线接到一起，看见还缺哪一段，开始期待整条街一起亮。此时可以点火照亮半条街，也可以等最后一盏接通 [推断]。
- 玩家亲手点火，火星沿刚接的线跑过街角，远处的灯接连亮起。能认出自己补上的那一段，就有机会把整街点亮的惊喜归给前面的布置，下次主动接得更远 [推断]。

## 证据

- Penton 等让光标在手动时冻结或手停时自行移动。控制自评表现后，动作与结果的关联仍影响控制感，最高难度下回归系数偏离零的效应量在初始样本与复验样本中分别为 d = 0.95 和 1.13。单独改变位置的可预测性，结果不稳定 [S1]。
- Oishi 等让参与者把光点送到变色目标，抵达时难以预知的颜色决定成败。成功时自评控制感更高，成败主效应的偏 η² = 0.69。两项研究测的是连续操作中的控制感，均未测长连锁有多爽 [S2,S1]。

## 在游戏里

- [拆解:balatro#规则交互] [拆解:balatro#反馈与美术签名] 有 Baron 和 Mime 时，玩家刻意把 K 留在手里，再打出别的牌。逐项结算让人看见，没打出去的 K 给了倍率，Mime 又让它生效一次 [推断]。
- [拆解:into-the-breach#招牌时刻] 先把虫推进另一只虫的射线，确认先后手，再结束回合。敌人自动开火也能兑现玩家亲手安排的误伤 [推断]。
- [拆解:into-the-breach#决策结构] 反看建筑随机抵抗，玩家漏防也可能保住楼，开发者提到这条规则惹恼过玩家。同样是楼没倒，这次找不到那一步救楼的操作 [推断]。

## 设计杠杆

- **铺垫和触发分开调**。接好一段就让引线接头扣紧。若总是等满再点，给近处一盏即将熄灭的灯，让提前点火能保住它。把握时机也能用松手、换位或提交阵形来做 [推断]。
- **先看见原因，再放大结果**。保留火星跨过最后接头的瞬间，再拉远呈现整街亮灯。熟练后可压缩沿途重复亮灯的时间 [推断]。

## 过量与误用

- 自动演出适合观赏。若布置无论对错都点亮全街，末尾再加一个必按的按钮，也只让人控制开播时间 [推断]。
- 随机掉落可带来惊喜。把抽取结果包装成按得准，诱导玩家付费再试，会让人误判自己能控制什么，见 [原理:dark-patterns] [推断]。

## 观测信号

- 用 `firstSynergyTiming` 找第一次联动，回看触发前玩家动了什么。同一局面固定随机条件，分别去掉关键布置、提前触发，核对哪盏灯少亮。乱接也稳定全亮，就推翻「布置有用」 [推断]。
- 差异确实存在时，再请玩家指出哪一步让火星过街，并换个街角复现。若只记住满屏亮光、下次照旧乱点，先查接头是否被特效盖住。是否满足另问本人 [推断]。

## 常见误读

- **「记得高潮就说明觉得是自己的功劳」**。[原理:peak-end] 讨论事后总评。成功本身也会抬高控制感 [S2]，还要核对玩家指出的原因是否真的改变了结果 [推断]。
