---
{
  "formatVersion": 1,
  "id": "loss-aversion",
  "title": "损失厌恶、禀赋与沉没成本",
  "originalTitle": "Loss Aversion, Endowment Effect and Sunk Cost",
  "layer": "reinforce",
  "evidence": "contested",
  "related": ["open-loops", "habit-cue", "productive-failure", "outcome-uncertainty", "dark-patterns", "machine-zone"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Kahneman & Tversky (1979) Prospect Theory: An Analysis of Decision under Risk. Econometrica", "url": "https://ideas.repec.org/a/ecm/emetrp/v47y1979i2p263-91.html", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Tversky & Kahneman (1992) Advances in prospect theory: Cumulative representation of uncertainty. Journal of Risk and Uncertainty", "url": "https://link.springer.com/article/10.1007/BF00122574", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Brown, Imai, Vieider & Camerer (2024) Meta-analysis of Empirical Estimates of Loss Aversion. Journal of Economic Literature", "url": "https://ideas.repec.org/a/aea/jeclit/v62y2024i2p485-516.html", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Gal & Rucker (2018) The Loss of Loss Aversion: Will It Loom Larger Than Its Gain? Journal of Consumer Psychology（作者稿）", "url": "https://statmodeling.stat.columbia.edu/wp-content/uploads/2018/06/Loss-of-Loss-Aversion.pdf", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Kahneman, Knetsch & Thaler (1990) Experimental Tests of the Endowment Effect and the Coase Theorem. Journal of Political Economy", "url": "https://ideas.repec.org/a/ucp/jpolec/v98y1990i6p1325-48.html", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "paper", "title": "Roth, Robbert & Straus (2015) On the sunk-cost effect in economic decision-making: a meta-analytic review. Business Research", "url": "https://link.springer.com/article/10.1007/s40685-014-0014-8", "accessed": "2026-12-20"}
  ]
}
---

## 定义

人按相对参照点的得失而不是最终总量来评价结果，同等大小的损失通常比收益分量更重（损失厌恶）；由此衍生出「到手的东西卖价高于买价」（禀赋效应）和「已经投入就更倾向继续」（沉没成本效应）[S1,S5,S6]。

## 机制

- **触发**：游戏先给玩家一个参照点——已有的连胜、已养的角色、已攒的进度、今天的签到格——再让它面临被拿走的可能 [推断]。
- **心理过程**：价值函数以参照点为零点，损失一侧比收益一侧更陡 [S1]；已拥有的东西被当成参照点的一部分，放弃它被编码为损失 [S5]；已投入的时间、精力或金钱让人更倾向继续原来的路线 [S6]。
- **感受**：「不能白费」「不能断」「不能亏」，是一种怕失去的紧张，不是乐趣 [推断]。
- **行为**：为保住已有的东西上线、续费、重试或拒绝止损；在面临确定损失时反而更愿意冒险 [S2]。

## 证据

- 前景理论：价值定义在得失上而非最终资产，价值函数对收益凹、对损失凸，且损失一侧更陡；低概率被高估，可同时解释买保险和赌博 [S1]。
- 累积前景理论把损失厌恶和边际递减敏感性列为两条基本原则，并确认四重风险态度：高概率时对收益规避风险、对损失寻求风险，低概率时相反 [S2]。
- 元分析汇总 1992–2017 年 150 篇文章的 607 个损失厌恶系数估计，均值 1.955，95% 可信区间 [1.820, 2.102]；研究设计特征很少能解释估计差异 [S3]。
- 争论：Gal 与 Rucker 综述认为现有证据并不支持「损失普遍比收益更有分量」，许多被当作证据的现象混淆了得失与「行动还是不行动」[S4]。
- 同一综述指出小额赌注下效应可反转；得失不放在一起比较时，中小额度的损失并不被评得更重 [S4]。
- 循环论证问题：禀赋效应既被当作损失厌恶的证据，又被损失厌恶拿来解释 [S4]。
- 禀赋效应：随机发给一半被试咖啡杯，愿意接受的卖价远高于愿意支付的买价，成交量始终低于预测；有市场学习机会后仍然存在，而纯代币市场成交符合预测 [S5]。
- 沉没成本：Arkes 与 Blumer 把它定义为一旦投入金钱、精力或时间就更倾向继续；元分析汇总 98 个效应量，确认效应存在，但大小取决于决策类型（继续投入还是使用已买的东西），使用型决策里随时间推移会减弱，年长者更少受影响 [S6]。
- 适用边界：上述证据主要来自金钱赌局和实物交换实验 [S4,S5]；游戏内虚拟物、连续签到等情境缺少直接实验，向游戏的迁移属于推断。

## 在游戏里

- [拆解:stardew-valley#核心玩具]：作物不浇水不会死，只是停长——惩罚是「慢」而不是「失去」，刻意绕开了损失框架。
- [拆解:stardew-valley#可借的结构]：失败只扣一部分资源且封顶、不删档，让贪的代价可见又承受得起。
- [拆解:into-the-breach#决策结构]：早期的付费修理方案让玩家不敢拿机甲挡刀，被砍掉；已有血量一旦变成长期资产，玩家就开始护着它而不是用它。
- [拆解:slay-the-spire#循环]：胜负都攒分解锁新内容，把一局失败的损失部分转成收益。
- [拆解:sheep-a-sheep#循环]：失败无法存档、只能从头再挖；[拆解:sheep-a-sheep#决策结构] 的复活入口正好放在「眼看要失去这一局」的瞬间。
- [拆解:xianyu-zhi-wang#节奏与数值骨架]：离线收益封顶、超出部分作废，不上线就是在「损失」本该到手的产出。

## 设计杠杆

- **参照点**：同一个数值变化，写成「少拿」还是「被扣」，玩家感受不同；先给后收会把中性设计变成损失 [S1,S5]。
- **失败代价的形态**：变慢、少拿、部分扣除且封顶，比清零更能让人继续冒险；清零让人保守甚至离开 [推断]。
- **所有权**：命名、养成、亲手组装会抬高玩家对物件的估价，让拆、卖、替换都变得难 [S5]；想让玩家多试构筑，就降低每个物件的拥有感或给退还 [推断]。
- **沉没成本的去向**：把已投入转成可带走的东西（解锁、熟练度、局外货币），玩家可以放心止损；把它锁在「只有继续才不白费」里，就是在利用它 [S6]。
- **确定损失 vs 赌一把**：面临确定损失时人更愿冒险 [S2]；在这里提供付费续命，会把风险寻求变成消费 [推断]。

## 过量与误用

- **连续签到断档清零、物品过期、离线产出作废**：用失去威胁逼人按游戏的时间表上线，属于时间类黑暗模式，见 [原理:dark-patterns]。
- **沉没成本陷阱**：累计充值档位、「再抽几次就保底」把已投入变成继续投入的理由 [推断]。
- **先给后收**：赠送限时特权再提醒「即将失去」，人为制造参照点 [推断]。
- **防御性玩法**：损失太重时玩家只做最安全的选择，决策空间塌缩，乐趣下降 [推断]。

## 观测信号

- 断档或失败后的流失：清零型惩罚后次日留存骤降，说明损失框架在赶人走 [推断]。
- 失败后到下一局首个核心动作的间隔：部分扣除时短、清零时长或不再回来 [推断]。
- `action-entropy` 随持有物价值上升而下降：玩家开始护着东西，不再尝试 [推断]。
- 回访集中在过期或封顶时点之前：说明是在躲损失而不是来玩 [推断]。
- 退出快照与访谈：玩家说「不想断」「舍不得」多于「想玩」，是警报 [推断]。

## 常见误读

- **「损失的痛苦是收益快乐的两倍，这是铁律」**：元分析均值 1.955 是经济学、心理学、神经科学等 607 个估计的平均 [S3]；Gal 与 Rucker 认为证据不支持损失普遍更重，小额时还可能反转 [S4]。游戏里的小额得失不能直接套用这个倍数 [推断]。
- **「禀赋效应证明了损失厌恶」**：二者被循环引用，禀赋效应也可能来自对「行动」的回避 [S4]；能确定的是到手的东西更难放手 [S5]。
- **「沉没成本越高，玩家越忠诚」**：效应存在，但大小因决策类型而异，有的会随时间减弱 [S6]；被困住的人留下来，不等于他满意 [推断]。
- **「损失厌恶就是留存工具」**：它同样会让玩家过度保守、怕试新东西，甚至因为太怕失去而干脆不开始 [推断]。
