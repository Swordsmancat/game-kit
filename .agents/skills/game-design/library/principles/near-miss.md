---
{
  "formatVersion": 1,
  "id": "near-miss",
  "aliases": ["差一点", "险败", "失败进度"],
  "symptoms": ["只差一步", "差一点就赢", "就差一刀", "只剩一丝血", "总差最后一步"],
  "title": "差一点效应",
  "originalTitle": "Near-Miss Effect",
  "layer": "reinforce",
  "evidence": "contested",
  "related": ["wanting-vs-liking", "variable-reinforcement", "productive-failure", "machine-zone", "dark-patterns"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Reid (1986) The psychology of the near miss. Journal of Gambling Behavior", "url": "https://link.springer.com/article/10.1007/BF01019932", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Kassinove & Schare (2001) Effects of the near miss and the big win on persistence at slot machine gambling. Psychology of Addictive Behaviors", "url": "https://pubmed.ncbi.nlm.nih.gov/11419232/", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Clark et al. (2009) Gambling near-misses enhance motivation to gamble and recruit win-related brain circuitry. Neuron", "url": "https://pubmed.ncbi.nlm.nih.gov/19217383/", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Barton et al. (2017) The effect of losses disguised as wins and near misses in electronic gaming machines: a systematic review. Journal of Gambling Studies", "url": "https://pubmed.ncbi.nlm.nih.gov/28421402/", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Pisklak, Yong & Spetch (2020) The near-miss effect in slot machines: a review and experimental analysis over half a century later. Journal of Gambling Studies", "url": "https://link.springer.com/article/10.1007/s10899-019-09891-8", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "paper", "title": "Larche, Musielak & Dixon (2017) The Candy Crush Sweet Tooth: how near-misses in Candy Crush increase frustration, and the urge to continue gameplay. Journal of Gambling Studies", "url": "https://pubmed.ncbi.nlm.nih.gov/27435416/", "accessed": "2026-12-20"}
  ]
}
---

## 定义

差一点效应指外观上接近成功的失败（老虎机两个樱桃加一个柠檬、只差一两步过关）比普通失败更能促使人继续玩；在纯机会游戏里，这种失败不含任何关于下次胜率的信息 [S1,S5]。

## 机制

- **触发**：失败画面与成功高度相似，且离成功的距离看得见 [S5]。
- **心理过程**：近失调动了与真赢重叠的纹状体和脑岛奖励回路 [S3]；在技能任务里它是有用的反馈（投篮越投越近），在机会游戏里则是借用了这套学习信号 [S5]。
- **感受**：比彻底落空更不愉快、更挫败、更唤醒 [S3,S6]。
- **行为**：再玩一次的冲动上升 [S3,S6]；这一效应只在玩家自己操控下注的试次里出现 [S3]。
- **分工**。[模式:near-miss-retry] 区分实际差距与再次练习的机会。本条区分继续的冲动、行为和感受。

## 证据

- Reid 区分了近失的短期与长期作用，并指出部分彩票和老虎机被设计成近失多于随机水平 [S1]。
- Kassinove 与 Schare：180 名大学生玩四轮模拟老虎机，近失频率对消退期坚持呈倒 U 形，30% 组最坚持，15% 与 45% 组较低；早期大赢无显著作用 [S2]。
- Clark 等 fMRI：近失比完全落空更不愉快，却提升再玩欲望，并激活对真赢有反应的纹状体与脑岛；只在玩家自己操控时出现 [S3]。
- Barton 等系统综述纳入 51 项人类实验：近失促使继续玩，但对情绪和下注的作用不一致；伴随皮电升高与奖励相关脑区活动 [S4]。
- 失败重复：Reid 对早期研究的两次复制均未达显著；Ghezzi 等三项实验只有一项有主效应；Kassinove 与 Schare 对偏态数据用参数统计也受质疑 [S5]。
- Pisklak 等在鸽子和人类的严格消退实验中都没有发现近失让人多玩的效应 [S5]。
- 分歧所在：近失对主观冲动和生理唤醒的作用较一致；对实际坚持多久、多下多少注的作用证据不一 [S4,S5]。
- 手游：《Candy Crush》常玩者中，差一两步过关的近失最唤醒、最挫败，引发的继续玩冲动最强；测的是自评冲动，不是实际时长 [S6]。

## 在游戏里

- [拆解:merge-watermelon#招牌时刻]：两块柠檬无限接近却碰不到、差一颗葡萄合不成西瓜；落点是玩家自己选的，这是技能型近失，玩家说得出下次怎么改 [推断]。
- [拆解:sheep-a-sheep#招牌时刻]：桌面只剩几张、槽位逼满，失败页立刻弹出复活；而 [拆解:sheep-a-sheep#节奏与数值骨架] 的纺锤形牌堆让「剩牌少」多半是遮挡造成的错觉，更接近机会型近失 [推断]。
- [拆解:grab-goose#反馈与美术签名]：进度百分比常驻，失败时直接看到离成功多近，大鹅还在失败时嘲讽激将，把挫败推向「再来」。
- [拆解:grab-goose#反例]：羊被评为「更像随机生成、靠运气过关」，鹅被认为能靠记形状、挖掘和道具时机努力通过；失败能否归因于自己，决定近失被读成「我差一点」还是「被安排了」。

## 设计杠杆

- **技能型 vs 机会型**：近失指向可学的改进（落点、顺序、时机）时它是反馈；纯随机时它只是外观上的「差一点」，信息量为零 [S5]。
- **频率**：太少不起作用、太多也失效，Kassinove 与 Schare 观察到中等频率最坚持 [S2]；但这一结论复制不稳 [S5]。
- **距离可见**：进度条、剩余件数、「只差一颗」的画面让近失被看见、被记住 [推断]。
- **操控感**：让玩家亲手完成最后一步，近失才会提升继续玩的欲望 [S3]。
- **重开成本**：越接近零，近失激起的冲动越容易兑现成再来一局，结构见 [模式:near-miss-retry]。

## 过量与误用

- **人为抬高近失**：让失败刻意落在差一点、频率高于随机，是博彩业的老手法 [S1]；在机会型结果上伪造近失属于操控，见 [原理:dark-patterns]。
- **近失挂付费**：在挫败和冲动同时最高的瞬间卖复活、卖步数 [S6]；对未成年人尤其敏感 [推断]。
- **假技能**：玩家以为差一点是自己的问题，实际是概率或遮挡安排；一旦被拆穿，「不甘」变成「被骗」[推断]。

## 观测信号

- 失败时的完成度分布：多少失败停在接近终点的位置，失败页是否把这个距离显示出来 [推断]。
- 比较接近和远离目标的失败，先核对两组是否有相同重开路径，再看主动再试时有没有改变关键一步。时长差可能来自结算动画或关卡长度 [推断]。
- 退出快照只能定位停止处。是否觉得遗憾、受到欺骗或满意收尾，要另听玩家描述 [推断]。
- `tension` 在一局末段是否形成峰值 [推断]。
- 实验室试玩可测皮电、心率和自评挫败与冲动 [S4,S6]。
- 复活或续命购买高度集中在近失之后：说明近失正在被用来变现，要审查是否越界 [推断]。

## 常见误读

- **「差一点效应已被反复证实」**：主观冲动和唤醒较稳；让人实际多玩的证据复制不稳，严格实验甚至完全没找到 [S4,S5]。
- **「近失越多越好」**：中等频率可能最有效，过多反而失效 [S2]；比频率更要紧的是近失必须可信 [推断]。
- **「差一点让人爽」**：近失比完全落空更不愉快，它提升的是想继续，不是乐趣 [S3]，见 [原理:wanting-vs-liking]。
