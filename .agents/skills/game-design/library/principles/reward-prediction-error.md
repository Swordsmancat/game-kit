---
{
  "formatVersion": 1,
  "id": "reward-prediction-error",
  "title": "奖励预测误差",
  "originalTitle": "Reward Prediction Error",
  "layer": "reinforce",
  "evidence": "moderate",
  "related": ["wanting-vs-liking", "variable-reinforcement", "outcome-uncertainty", "habit-cue"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Schultz, Dayan & Montague (1997) A neural substrate of prediction and reward. Science", "url": "https://www.gatsby.ucl.ac.uk/~dayan/papers/sdm97.html", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Schultz (2016) Dopamine reward prediction error coding. Dialogues in Clinical Neuroscience", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC4826767/", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Koepp et al. (1998) Evidence for striatal dopamine release during a video game. Nature", "url": "https://pubmed.ncbi.nlm.nih.gov/9607763/", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Egerton et al. (2009) The dopaminergic basis of human behaviors: a review of molecular imaging studies. Neuroscience & Biobehavioral Reviews", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC3797507/", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Berridge & Robinson (1998) What is the role of dopamine in reward: hedonic impact, reward learning, or incentive salience? Brain Research Reviews", "url": "https://pubmed.ncbi.nlm.nih.gov/9858756/", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "essay", "title": "Hopson (2001) Behavioral Game Design. Gamasutra", "url": "https://www.gamedeveloper.com/design/behavioral-game-design", "accessed": "2026-12-20"}
  ]
}
---

## 定义

奖励预测误差是「实际得到的奖励」减去「事先预期的奖励」；中脑多巴胺神经元的相位放电编码的是这个差值，而不是奖励本身 [S1,S2]。

## 机制

- **触发**：结果好于预期（意外掉落、比心算更高的结算）是正误差；与预期一致是零误差；低于预期或预期的奖励没来是负误差 [S2]。
- **心理过程**：正误差把预期上调，并强化带来它的动作；负误差把预期下调，让人回避那个动作；零误差时什么也不学 [S2]。
- **前移**：反复配对后，多巴胺反应从奖励本身前移到最早预示奖励的线索上，比如开箱音效、转轴启动 [S2]。
- **感受**：玩家感到的是「惊喜」或「失望」，不是奖励的绝对量；同一份奖励第二次给就不香了，因为它已被预测 [S2]。
- **行为**：为了再次得到正误差，玩家追更大或更新的奖励；奖励被削减时出现挫败，甚至离开 [S2,S6]。

## 证据

- Schultz、Dayan 与 Montague 把灵长类多巴胺神经元的放电与时间差分学习模型的预测误差项对应起来，奠定了这个框架 [S1]。
- 后续综述：人、猴、啮齿类的多数多巴胺神经元编码预测误差；数以百计的人类影像研究在腹侧纹状体等奖励区观测到这类信号 [S2]。
- 唯一常被引用的游戏直接证据：Koepp 等用 PET 发现玩电子游戏时纹状体雷氯必利结合下降，提示多巴胺释放，降幅与成绩正相关、腹侧纹状体最明显 [S3]。
- 那项研究只有 8 名被试，任务是驾驶坦克收集旗子换取金钱奖励 [S4]。
- 原作者团队复核：原报告右腹侧纹状体结合下降约 13.9%；改用解剖定义的脑区后约 7.3%，再做逐帧头动校正后约 5.1%，各分区均不显著，与成绩的相关也消失；作者承认头动可能使原结果偏高 [S4]。
- 同一综述认为任务诱发的多巴胺释放可能相对小且短暂 [S4]。
- 边界：预测误差解释学习与趋近，不解释愉悦；多巴胺几乎耗尽的大鼠对甜味的享乐反应仍正常 [S5]。
- 「奖励削减像惩罚、应逐步调整」来自实践者对行为心理学的转述，不是对游戏的对照实验 [S6]。

## 在游戏里

- [拆解:balatro#反馈与美术签名]：计分不直接给终值，而是逐张牌、逐个小丑结算，玩家每一步都在修正对终值的预期；最后计分板起火是一次被拆开铺垫的大正误差，见 [模式:staged-payoff-reveal]。
- [拆解:vampire-survivors#反馈与美术签名]：宝箱开奖借用老虎机转轴与烟花，不同件数配不同音乐；演出本身成了预示奖励的线索，兴奋前移到转轴启动那一刻 [推断]。
- [拆解:vampire-survivors#节奏与数值骨架]：新存档前几个宝箱的件数是写死的，相当于先让玩家建立预期，再放开随机 [推断]。
- [拆解:slay-the-spire#决策结构]：意图显示精确数字后，玩家对敌人下一步的预期被校准，敢在安全回合投资能力牌；惊喜从「被偷袭」移到「构筑兑现」上 [推断]。
- [拆解:xianyu-zhi-wang#招牌时刻]：离线收益是可预期的，铂金宝箱里开出红将是不可预期的；两者叠在同一个早晨的开箱动作里 [推断]。

## 设计杠杆

- **预期基线**：常规奖励稳定可预期，玩家能规划，但单次惊喜为零；基线越高，同样的奖励越平淡 [S2]。
- **惊喜频率**：偶发的超预期奖励产生正误差；给得太频繁，惊喜就变成新基线，只能越给越多 [S2]。
- **线索前置**：给奖励配稳定的预告（音效、光效、转轴），期待提前到线索处 [S2]；线索与结果脱钩，它会被学成噪音 [推断]。
- **分段揭晓**：一次结算拆成多步，误差被拆成多个小峰，玩家每一步都在猜，见 [模式:staged-payoff-reveal]。
- **削减节奏**：掉率、产出、难度的任何下调都是负误差，要渐进；骤降会被读成设计者的不公 [S6]。
- **挂在表现上**：奖励随玩家的具体操作而变，正误差强化的是好操作，而不是「多按几下」[推断]。

## 过量与误用

- **奖励通胀**：为了持续制造正误差，只能每次给得更大 [S2]；最后数字和特效失去意义，节奏全靠更大的爆炸撑 [推断]。
- **伪造正误差**：赢回的少于投入却照样播放庆祝声光，让净亏也像赢，见 [原理:machine-zone] 与 [原理:dark-patterns]。
- **只削不补**：更新砍掉主流收益又不给替代去处，负误差直接变成愤怒和流失 [S6]。

## 观测信号

- 同一奖励重复出现后，领取前后的操作热度逐次变平：`pacing-curve` 上奖励点之后的峰值越来越低 [推断]。
- 惊喜奖励之后下一次尝试开始得更快，首个核心动作时间缩短 [推断]。
- 奖励削减或长时间无奖励之后 `idleGaps` 增多，退出快照集中在削减之后 [推断]。
- `droughtTail` 长尾加重、`burstConcentration` 过高：负误差在长空窗里累积，其余时段近乎零误差 [推断]。
- 试玩访谈里玩家说的是「没想到」还是「又是这个」；后者说明奖励已被完全预测 [推断]。

## 常见误读

- **「多巴胺等于快感」**：多巴胺主要编码预测误差与「想要」，不负责「喜欢」；多巴胺几乎耗尽的大鼠仍会对糖表现出愉悦反应 [S5]。给了期待不等于给了乐趣，见 [原理:wanting-vs-liking]。
- **「游戏像毒品一样冲击多巴胺」**：人类的游戏证据主要来自一项 8 人 PET 研究，复核后效应明显缩小 [S3,S4]；成瘾药物直接经血液作用于大脑、不经与预期比较，持续制造类似正误差的刺激，机制与量级都不能等同 [S2,S4]。
- **「奖励越多越好」**：被完全预测的奖励不产生误差，也就不再驱动学习；多给不如给得出乎意料，削减则要慢 [S2,S6]。
