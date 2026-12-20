---
{
  "formatVersion": 1,
  "id": "machine-zone",
  "title": "机器区与无停点循环",
  "originalTitle": "The Machine Zone / Dark Flow",
  "layer": "reinforce",
  "evidence": "moderate",
  "related": ["flow", "variable-reinforcement", "near-miss", "wanting-vs-liking", "gaming-disorder", "dark-patterns"],
  "sources": [
    {"id": "S1", "kind": "book", "title": "Schüll (2012) Addiction by Design: Machine Gambling in Las Vegas. Princeton University Press（作者主页的书目与推荐语）", "url": "https://www.natashadowschull.org/addiction-by-design/", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Dixon et al. (2018) Dark flow, depression and multiline slot machine play. Journal of Gambling Studies", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC5846824/", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Dixon et al. (2010) Losses disguised as wins in modern multi-line video slot machines. Addiction", "url": "https://pubmed.ncbi.nlm.nih.gov/20712818/", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Dixon et al. (2019) Reward reactivity and dark flow in slot-machine gambling: light and dark routes to enjoyment. Journal of Behavioral Addictions", "url": "https://pubmed.ncbi.nlm.nih.gov/31460768/", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Larche, Musielak & Dixon (2017) The Candy Crush Sweet Tooth: how near-misses in Candy Crush increase frustration, and the urge to continue gameplay. Journal of Gambling Studies", "url": "https://pubmed.ncbi.nlm.nih.gov/27435416/", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "paper", "title": "Barton et al. (2017) The effect of losses disguised as wins and near misses in electronic gaming machines: a systematic review. Journal of Gambling Studies", "url": "https://pubmed.ncbi.nlm.nih.gov/28421402/", "accessed": "2026-12-20"}
  ]
}
---

## 定义

机器区是老虎机玩家自己的说法，指一种出神状态：独自、快速、连续地玩，吸引力不在赢的刺激，而在待在「区」里本身 [S1]；Dixon 等把这种完全沉浸、令人享受却有害的状态称为「暗心流」[S2,S4]。

## 机制

- **触发**：极短的动作—结果循环连续到来 [S1]；中途很少出现让人停下来想一想的节点 [推断]。
- **平滑**：赢回的比下注少却照样声光庆祝（伪装成赢的输），引发与真赢相近的唤醒 [S3]，把连败抹平，体验从「大起大落」变成「平滑」[S2]。
- **感受**：游戏外的一切变得无关，时间不知不觉流逝；对部分玩家，这是逃离抑郁性反刍的出口 [S2,S4]。
- **行为**：长时间连续玩，损失在不知不觉中累积 [S2]。
- **与心流的分界**：两者都是全神贯注的沉浸，Csikszentmihalyi 本人也警告过追逐心流可能成瘾 [S2]；区别在于心流的沉浸来自目标、技能与有分量的决策（见 [原理:flow]），机器区来自节奏和连续强化 [推断]。

## 证据

- Schüll 在拉斯维加斯做了 15 年田野，追踪赌客、设计者与监管讨论，提出机器区；这是定性民族志，不给效应量 [S1]。
- 新手玩多线老虎机：伪装成赢的输与真赢的皮电反应相近，都显著大于普通输 [S3]。
- 系统综述：伪装成赢的输让玩家高估自己赢了多少，被一致视为令人兴奋的事件，效果由与真赢相同的声光驱动 [S6]。
- 下注额相同时，玩家仍明显偏好多线游戏、正性情绪更高；问题赌博严重度与暗心流相关，多线游戏中更强；抑郁与暗心流在多线游戏中强相关 [S2]。
- 赌场大厅里 129 名高频老虎机玩家：暗心流与享受强相关，并与问题赌博、抑郁相关；奖励反应性只与享受相关，与两者无关 [S4]。
- 局限：都是相关研究，主要出自同一实验室，暗心流用游戏体验问卷里的心流条目测量；因果方向未定 [S2,S4]。
- 迁移到电子游戏：《Candy Crush》研究显示近失提升继续玩的冲动，可能让人玩得比计划更久，但没有测暗心流 [S5]。

## 在游戏里

- [拆解:vampire-survivors#决策结构]：武器与被动满级后升级只剩金币或烤鸡，决策密度在后段塌缩，体验交给满屏爆发，玩家可能滑向被动沉浸 [推断]；但 [拆解:vampire-survivors#循环] 的一局有时限、到点收割者登场，给了自然停点。
- [拆解:merge-watermelon#决策结构]：循环同样极短，但每次松手都是一次真实的落点取舍、节奏由玩家决定，还有越线即终局；沉浸来自决策，更接近心流 [推断]。
- [拆解:xianyu-zhi-wang#节奏与数值骨架]：自动推关期间决策趋近零，玩家并不沉在操作里，而是被一天多次的收取节拍拉回来；这是低沉浸、高线索的另一种留人方式，见 [原理:habit-cue]。
- [拆解:sheep-a-sheep#循环]：每天只换一关、失败只能从头再来；限次本身就是停点，玩家很难连续几小时陷在里面 [推断]。

## 设计杠杆

- **决策密度**：每个循环里真实取舍越多，沉浸越来自技能；循环越短、越没有选择，越接近机器区 [推断]。
- **停点**：局有终点、日有上限、结算有仪式（结算屏、存档），给玩家体面离开的时机，例如 [拆解:stardew-valley#反馈与美术签名] 的夜间结算屏 [推断]。
- **输赢诚实**：净亏不配庆祝声光；伪装成赢的输的效果正是由声光驱动的 [S6]。
- **节奏速度**：自动连开、免确认的下一轮缩短了反思空隙；每轮之间留一次需要玩家主动确认的动作，能把人从惯性里拉出来 [推断]。
- **时间感**：在界面上显示已玩时长或真实时间，抵消「时间不知不觉流逝」[推断]。

## 过量与误用

- **以平滑代替意义**：用伪装成赢的输和连续反馈把亏损与时间藏起来 [S2,S3]；对抑郁、想逃避的玩家伤害最大 [S2,S4]。
- **无停点的变现循环**：自动连抽、跳过演出的连开、无上限的续命，把玩家留在区里直到资源耗尽，见 [原理:dark-patterns] 与 [原理:gaming-disorder]。
- **指标误判**：把单次会话时长当作乐趣指标，会把机器区误认为设计成功 [推断]。

## 观测信号

- `action-entropy` 很低而会话很长：操作单一却停不下来 [推断]。
- `idleGaps` 几乎为零、长时间无停顿，同时选择、构筑等决策类操作占比极低 [推断]。
- 退出快照集中在资源耗尽（体力、货币、电量）而不是目标完成：玩家不是「玩完了」，是「没得玩了」；Schüll 一书的推荐语正把机器区描述为待到资源耗尽为止 [S1]。
- `pacing-curve` 平坦无起伏，`tension` 不随局势变化 [推断]。
- 访谈：「回过神来已经很久了」「想不起刚才做过什么决定」[推断]。

## 常见误读

- **「沉浸等于心流等于好设计」**：暗心流同样高度沉浸、令人享受，却与问题赌博和抑郁相关 [S2,S4]；要看沉浸来自决策与技能，还是来自连续强化。
- **「机器区靠大奖吸引人」**：Schüll 记录的玩家追求的是留在区里，而不是赢的刺激 [S1]；维持它的是让体验平滑的小额「赢」，而非偶发大奖 [S2]。
- **「短循环就是机器区」**：合成西瓜一类短局循环极短，但每次都是有分量的选择、有清晰终局 [推断]；问题在于没有决策、没有停点，而不是短。
