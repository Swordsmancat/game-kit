---
{
  "formatVersion": 1,
  "id": "peak-end",
  "title": "峰终定律与节奏",
  "originalTitle": "Peak-End Rule / Duration Neglect",
  "layer": "craft",
  "evidence": "moderate",
  "related": ["productive-failure", "near-miss", "reward-prediction-error", "habit-cue"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Kahneman, Fredrickson, Schreiber & Redelmeier (1993) When More Pain Is Preferred to Less: Adding a Better End. Psychological Science（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1111/j.1467-9280.1993.tb00589.x", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Fredrickson & Kahneman (1993) Duration neglect in retrospective evaluations of affective episodes. Journal of Personality and Social Psychology（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1037/0022-3514.65.1.45", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Redelmeier & Kahneman (1996) Patients' memories of painful medical treatments: real-time and retrospective evaluations of two minimally invasive procedures. Pain（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1016/0304-3959(96)02994-6", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Redelmeier, Katz & Kahneman (2003) Memories of colonoscopy: a randomized trial. Pain", "url": "https://pubmed.ncbi.nlm.nih.gov/12855328/", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Alaybek, Dalal, Fyffe et al. (2022) All's well that ends (and peaks) well? A meta-analysis of the peak-end rule and duration neglect. Organizational Behavior and Human Decision Processes（RePEc 摘要）", "url": "https://ideas.repec.org/a/eee/jobhdp/v170y2022ics0749597822000334.html", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "paper", "title": "Gutwin, Rooke, Cockburn, Mandryk & Lafreniere (2016) Peak-End Effects on Player Experience in Casual Games. CHI（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1145/2858036.2858419", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "paper", "title": "Horwitz, McCarthy & Sen (2024) A Review of the Peak-end Rule in Mental Health Contexts. Current Opinion in Psychology", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC11343653/", "accessed": "2026-12-20"}
  ]
}
---

## 定义

人在事后评价一段经历时，主要依据最强烈的时刻（峰）和结尾（终），而几乎不计它持续了多久（时长忽视）[S2,S5]。

## 机制

- **触发**：一段经历结束，玩家要回答「刚才那局怎么样」「还要不要再来」[推断]。
- **心理过程**：事后评价不是逐秒累加，而像对几张情绪「快照」加权平均，峰和终的权重最高 [S2]。
- **感受**：同样的过程，结尾好一点，整体就被记得好一点；更长的不适只要收尾较轻，反而被记得更轻 [S1]。
- **行为**：要不要重复，按记住的而不是经历过的来决定 [S1,S4]。
- **在游戏里**：一局、一天、一次会话结束时玩家的状态，决定了他带走的印象和下次是否回来 [推断]。

## 证据

- Kahneman 等：一只手在 14°C 水里浸 60 秒；另一只手同样 60 秒后再多浸 30 秒，水温缓升到 15°C；多数人选择重复更长的那次 [S1]。
- Fredrickson 与 Kahneman 用愉快和厌恶的影片片段做两项研究（32 人、96 人）：时长对事后评价的影响很小，从记忆评价时更小 [S2]。
- Redelmeier 与 Kahneman 实时记录结肠镜（154 人）和碎石（133 人）的疼痛：事后总评与峰值和最后 3 分钟强相关，过程长并不被记得更糟 [S3]。
- 随机对照：682 名结肠镜患者，一半在结尾加一段低痛时间；加长组事后评价更轻，后续回来复查的比例略高（OR=1.41）[S4]。
- 元分析 174 个效应量：峰终效应大（r=0.581），跨边界条件稳健；与整体平均分的效应相当，强于开头、低谷、趋势和波动；时长效应几乎为零 [S5]。
- 游戏实验：在三消和点击反应等休闲游戏里只调整难度顺序，玩家对「挑战」的回忆稳定受峰终影响；乐趣、享受和重玩意愿有时显著、有时不显著，但从未反向 [S6]。
- 边界：也有研究里整体平均比峰、终更能预测回忆；提示语、情绪类型和回忆跨度都会改变效应大小 [S7]。

## 在游戏里

- [拆解:balatro#招牌时刻]：最后一手越过目标线，计分板逐项滚动后燃起火焰，峰和终叠在同一刻 [推断]。
- [拆解:stardew-valley#反馈与美术签名]：每天睡后先弹当日收益明细、再存档进入新一天，结算屏就是每一天的「终」。
- [拆解:dave-the-diver#规则交互]：氧气见底不是死亡，而是只保留一件物品，满载的收获可以在最后几秒归零；一趟下潜的终能抹掉整趟的好 [推断]。
- [拆解:merge-watermelon#招牌时刻]：合成大西瓜时暗屏、撒彩带、喝彩，是一局的峰；但一局总以果堆越线失败收尾 [推断]。
- [拆解:sheep-a-sheep#招牌时刻]：一局的终是满槽失败页，上面是复活广告、省份排名和好友墓碑；失败结尾被设计成社交展示和续命入口 [推断]。
- [拆解:vampire-survivors#循环]：一局到时限清场、收割者登场，结尾是固定而可预期的仪式，而不是在混战中被慢慢耗死 [推断]。

## 设计杠杆

- **结尾状态**：让一局停在结算、成就或新解锁上，而不是停在挫败或空等上 [S1,S4]；结算页逐行发钱、逐项回顾，就是在塑造终 [推断]。
- **峰的设计**：每局至少一个看得见的峰；峰的强度比持续时间更影响记忆 [S2]。
- **时长**：回忆几乎不计时长 [S5]；拉长一局不会让它被记得更好 [推断]。
- **收尾难度**：最后一段的难度顺序会改变玩家对整局挑战的回忆 [S6]。
- **失败的终**：失败结尾躲不掉时，在失败页放进度、学到的东西或下一局的钩子 [推断]，见 [原理:productive-failure]、[原理:open-loops]。
- **会话的终**：把自然停点放在一轮的结算处，让玩家在高点离开，而不是被强制打断 [推断]。

## 过量与误用

- 只修结尾、不修过程：整体平均体验的效应与峰终相当 [S5]，过程差靠结尾补不回来。
- 用虚高的结尾掩盖空洞的过程，例如结算页灌满无用奖励，长期玩家会识破 [推断]。
- 把终点做成付费或续命入口，利用的是结尾的情绪强度 [推断]，见 [原理:near-miss]、[原理:dark-patterns]。
- 医学里加长结尾是为了让患者愿意回来复查 [S4]；同样的技术也能让人「记错」体验，判据是它是否也改善了真实体验 [推断]。

## 观测信号

- 退出快照：玩家在什么状态下离开，失败后立刻退出与结算后退出各占多少 [推断]。
- `burstConcentration`：高潮是否全挤在一局开头，后段塌缩就是虎头蛇尾 [推断]。
- `pacing-curve`：一局最后一段的强度在上升还是塌缩 [推断]。
- 「再来一局」率按结尾类型分组：险胜、险负、惨败各自的续玩率 [推断]。
- 局后访谈：让玩家说出「这局记得最清楚的一刻」，看它是不是设计者想要的那个峰 [推断]。

## 常见误读

- **「时长完全不重要，所以过程无所谓」**：时长的效应几乎为零，但整体平均体验的效应与峰终相当 [S5]。
- **「峰终定律就是结尾要好」**：峰同样重要；而且有研究里平均分比峰、终更能预测回忆 [S5,S7]。
- **「游戏里已证明改结尾能提高乐趣」**：唯一的直接实验里，挑战回忆稳定受影响，乐趣和重玩意愿的结果不稳定 [S6]。
- **「冷水实验说明人喜欢痛苦」**：受试者是在两段都痛的经历之间选择，选了结尾较轻的那段，说明的是记忆的加权方式 [S1]。
