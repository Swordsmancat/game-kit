---
{
  "formatVersion": 1,
  "id": "variable-reinforcement",
  "aliases": ["惊喜奖励", "意外奖励", "随机大奖"],
  "symptoms": ["一直抽不到", "不开出就过不了", "全靠掉落", "开箱动画太长"],
  "title": "可变奖励与强化程序",
  "originalTitle": "Schedules of Reinforcement / Partial Reinforcement Extinction Effect",
  "layer": "reinforce",
  "evidence": "moderate",
  "related": ["reward-prediction-error", "wanting-vs-liking", "near-miss", "outcome-uncertainty", "dark-patterns"],
  "sources": [
    {"id": "S1", "kind": "book", "title": "Ferster & Skinner (1957) Schedules of Reinforcement. Appleton-Century-Crofts (APA PsycNet record)", "url": "https://psycnet.apa.org/record/2004-21805-000", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Harris, Kwok & Gottlieb (2019) The partial reinforcement extinction effect depends on learning about nonreinforced trials rather than reinforcement rate. JEP: Animal Learning and Cognition", "url": "https://pubmed.ncbi.nlm.nih.gov/31368769/", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Thrailkill (2023) Partial reinforcement extinction and omission effects in the elimination and recovery of discriminated operant behavior. JEP: Animal Learning and Cognition", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10524675/", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "essay", "title": "Hopson (2001) Behavioral Game Design. Gamasutra", "url": "https://www.gamedeveloper.com/design/behavioral-game-design", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "news", "title": "Game Developer (2012) There is no Skinner Box, says Bungie user research lead", "url": "https://www.gamedeveloper.com/design/there-is-no-skinner-box-says-bungie-user-research-lead", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "news", "title": "Drummond & Sauer (2018) Gaming or gambling: study shows almost half of loot boxes in video games constitute gambling. The Conversation（作者对其 Nature Human Behaviour 论文的说明）", "url": "https://theconversation.com/gaming-or-gambling-study-shows-almost-half-of-loot-boxes-in-video-games-constitute-gambling-99013", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "paper", "title": "Zendle & Cairns (2018) Video game loot boxes are linked to problem gambling: results of a large-scale survey. PLOS ONE", "url": "https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0206767", "accessed": "2026-12-20"},
    {"id": "S8", "kind": "paper", "title": "Jayemanne et al. (2021) Loot boxes and digital gaming: a rapid evidence assessment. UK DCMS", "url": "https://assets.publishing.service.gov.uk/media/62d197418fa8f50c046c83ea/InGAME_Loot_Box_REA.pdf", "accessed": "2026-12-20"}
  ]
}
---

## 定义

强化程序规定行为在什么条件下得到强化：按动作次数（比率）或按经过时间（间隔），固定或可变；不同程序产生稳定可辨的反应模式 [S1,S4]。间歇强化下习得的行为在奖励停止后消退得更慢，称部分强化消退效应 [S2,S3]。

## 机制

- **触发**：同一个动作有时有奖、有时没有，玩家不知道这一次会不会中，只知道大致平均 [S4]。
- **心理过程**：每一次动作都带着「这次可能中」的非零概率；没中的经历本身也被学进去，成为「继续做」情境的一部分 [S2,S4]。
- **感受**：持续的期待，下一次可能就是大的那次 [S6]。
- **行为**：可变比率下反应稳定而高频，没有固定比率那种奖励后的长停顿 [S4]；奖励停发后仍坚持更久才放弃 [S2,S3]。
- **对照**：固定比率产生「停顿—冲刺」，比率越大停顿越长，停顿长到一定程度玩家就走了 [S4]。

## 证据

- Ferster 与 Skinner 的专著系统比较了各种强化程序下有机体的反应，奠定了这套分类 [S1]。
- 部分强化消退效应在动物的经典与操作条件化中都很确立；Harris 等在大鼠中重现了它，并表明它来自对无奖试次的学习，而非奖励率本身 [S2,S3]。
- 人类研究少得多：Thrailkill 在人类判别操作任务中观测到间歇强化后消退更慢，并指出此前这类人类研究很少 [S3]。
- 「可变比率产生最高的总体活动率」出自实践者对行为文献的转述，作者同时强调这不等于最好 [S4]；他后来明确反对「把玩家放进斯金纳箱」的说法 [S5]。
- Drummond 与 Sauer 分析 22 款游戏：所有开箱都按可变比率运作，约 45% 满足 Griffiths 的五条赌博心理标准 [S6]。
- Zendle 与 Cairns 调查 7,422 名玩家：开箱花费与问题赌博严重度相关（η²=0.054），强于其他内购花费（η²=0.004）；样本来自 reddit 自选、横断面 [S7]。
- 英国 DCMS 委托的快速证据评估找到 15 项相关研究，关联稳定一致并有剂量—反应迹象，但全部是横断面相关研究，方向与因果未知 [S8]。

## 在游戏里

- [拆解:vampire-survivors#反馈与美术签名]：宝箱用老虎机转轴开奖，每次开几件是变的，期待来自可变的那部分 [推断]；[拆解:vampire-survivors#节奏与数值骨架] 里新存档前几个宝箱件数写死，先固定、后随机 [推断]。
- [拆解:backpack-battles#循环]：商店刷新是玩家主动触发的可变比率，每刷一次都可能出现配方缺的那件；刷新价随次数上涨，给这个循环装了刹车 [推断]。
- [拆解:balatro#决策结构]：连刷商店是花钱买随机抽取，但刷不刷、要什么由构筑需求决定，随机结果是下一步决策的材料 [推断]。
- [拆解:xianyu-zhi-wang#节奏与数值骨架]：挂机满时长才出箱是固定间隔，箱子按概率出红将是可变比率；玩家既按点上线、又反复开箱 [推断]。
- [拆解:stardew-valley#循环]：每晚出货结算是固定节拍，钓鱼和矿洞下探的收获是可变的；固定的给规划，可变的给每天的悬念 [推断]。

## 设计杠杆

- **固定 vs 可变**：固定让玩家能规划，但奖励前后有低动机的停顿；可变消除停顿，代价是可规划性和公平感 [S4]。
- **比率大小**：固定比率越大，奖励前的停顿越长；升级所需经验越拉越长，就会出现「没有理由做下一件事」的空窗 [S4]。
- **比率 vs 间隔**：间隔程序的奖励不随努力加快，反应慢而均匀；玩家很擅长分辨哪些结果取决于自己 [S4]。
- **多活动并行**：主活动进入停顿时，由其他活动接手，玩家的注意力被留在游戏内 [S4]。
- **保底与公开概率**：给无奖长尾封顶，降低痛苦和不公感 [推断]。
- **随机服务于决策**：让随机结果成为下一步取舍的原料，而不是终点，见 [原理:meaningful-choice]。
- **惊喜和必需品分开**。沿普通奖励走到下个难关，再让大奖出现在最后一次可用机会之后。若前者根本无法推进，查基础供给。若后者只能看演出，检查能否提前用上或跳过重复揭晓，见[分段揭晓](../patterns/staged-payoff-reveal.md) [推断]。

## 过量与误用

- **付费开箱**：真钱、机会决定结果、有人赢有人输，心理上类同赌博；所分析的游戏都被评为适合未达赌博年龄的玩家 [S6]。比利时、荷兰已认定部分开箱属赌博 [S6,S7]。
- **关联不等于因果**：开箱花费与问题赌博的关联稳定，但不能断定是开箱导致问题赌博 [S7,S8]；评估报告主张纳入消费者保护框架 [S8]。
- **突然停发**：消退伴随挫败与愤怒，骤降的奖励率会被玩家读成不公 [S4]。
- **伦理判据**：实践者给出的底线是设计者真心认为完成这个条件会让玩家更开心，而不只是为了改变行为 [S5]；越界做法见 [原理:dark-patterns]。

## 观测信号

- `droughtTail`：两次奖励之间的空窗长尾越重，越可能在空窗里流失 [推断]。
- `burstConcentration`：奖励过度集中时，其余时段等于一段很长的固定零奖励 [推断]。
- 大奖励（升级、通关）之后的 `idleGaps` 和退出快照尖峰，是固定程序停顿的信号 [S4]。
- 付费随机：高花费玩家的问题赌博筛查分，是需要单独监测的风险指标 [S7]。
- 试玩时玩家开箱只说「再一个」，却说不出想要哪件：随机奖励已和决策脱钩 [推断]。

## 常见误读

- **「游戏就是斯金纳箱」**：斯金纳箱是隔离单一现象的实验工具，不是控制心智的装置，强化不需要箱子也无处不在 [S5]。问题不在有没有强化程序，而在它为谁服务。
- **「可变比率最上瘾，所以越随机越好」**：它在实验中产生高而稳的反应率，但实践者本人强调这不等于最好 [S4]；消退效应主要建立在动物上，人类研究很少 [S3]，而且来自对无奖经历的学习，不是「随机」本身 [S2]。
- **「开箱已被证明会导致赌博问题」**：目前是横断面关联，方向和因果未知 [S8]。反过来「没证据所以无害」也不对，评估者强调证据缺失不等于不存在 [S8]。
