---
{
  "formatVersion": 1,
  "id": "cognitive-load",
  "aliases": ["可读性", "视觉拥挤", "信息过载", "认知负荷"],
  "symptoms": ["看不清", "看不过来", "眼花", "被挡住", "太乱", "信息太多", "找不到自己", "分不出", "混在一起", "背景太亮", "遮住", "谁先出手"],
  "title": "认知负荷与可读性",
  "originalTitle": "Cognitive Load Theory / Working Memory Capacity / Hick–Hyman Law / Signifiers",
  "layer": "craft",
  "evidence": "moderate",
  "related": ["game-feel", "productive-failure", "curiosity-gap"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Sweller (1988) Cognitive Load During Problem Solving: Effects on Learning. Cognitive Science（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1207/s15516709cog1202_4", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "paper", "title": "Cowan (2010) The Magical Mystery Four: How is Working Memory Capacity Limited, and Why? Current Directions in Psychological Science", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC2864034/", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Miller (1956) The magical number seven, plus or minus two: Some limits on our capacity for processing information. Psychological Review（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1037/h0043158", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Proctor & Schneider (2018) Hick's law for choice reaction time: A review. Quarterly Journal of Experimental Psychology（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1080/17470218.2017.1322622", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Norman (2008) Signifiers, not affordances. ACM Interactions（作者主页版）", "url": "https://jnd.org/signifiers-not-affordances/", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "paper", "title": "de Jong (2010) Cognitive load theory, educational research, and instructional design: some food for thought. Instructional Science", "url": "https://link.springer.com/article/10.1007/s11251-009-9110-0", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "paper", "title": "Juul & Begy (2016) Good Feedback for bad Players? A preliminary Study of 'juicy' Interface feedback. FDG/DiGRA", "url": "https://jesperjuul.net/text/juiciness.pdf", "accessed": "2026-12-20"}
  ]
}
---

## 定义

认知负荷理论认为工作记忆容量有限，任务占用的心智资源一旦超过容量，学习与表现就会受损 [S1,S6]；成人能同时保持的独立组块约 3–5 个 [S2]。

## 机制

- **触发**：屏幕上需要同时记住、比较、换算的东西变多：几个敌人的下一步、几种资源、看不见的规则 [推断]。
- **心理过程**：中央工作记忆只能同时保持约 3–5 个组块 [S2]；手段—目的式的摸索解题占用大量容量，挤掉了形成图式（真正学会）所需的资源 [S1]。备选项越多，选择反应时随不确定性增加 [S4]。
- **感受**：超载时觉得「看不懂」「乱」，注意被界面本身吃掉，而不是花在取舍上 [推断]。
- **行为**：停顿、乱点、只用最显眼的选项；熟练后元素被组块化，同一画面变得轻松 [S2,S3]。
- **分工**：可读性的目标是把有限容量留给决策，而不是留给解码界面 [推断]。

## 证据

- Miller 指出即时记忆跨度严重受限，并强调组块和重新编码能「拉伸」这个瓶颈 [S3]。
- Cowan 综述：在阻止默念复述和分组的条件下，成人中央存储上限约 3–5 个组块，跨材料和任务相近；只允许复述时能多记一些 [S2]。
- Sweller 用计算模型和实验支持：常规解题需要大量处理容量，因而不利于图式获得 [S1]。
- Hick 定律把选择反应时与备选项数量（不确定性）联系起来，是少数公认的心理学定律之一；刺激—反应相容性、练习、极大选项集和序列依赖都会改变它 [S4]。
- de Jong 指出：工作记忆有限不受质疑，受质疑的是内在、外在、相关三类负荷能否区分、能否相加；许多研究并未直接测负荷，而从测验成绩反推，自评多用单题量表 [S6]。
- 同一综述指出：对新手有用的信息对熟手可能是负担（专家反转效应），哪些负荷算「多余」取决于学习者 [S6]。
- 游戏里的直接证据很少：Juul 与 Begy 的多汁版三消得分更低（不显著），作者认为符合冗余反馈增加负荷的预测 [S7]。

## 在游戏里

- [拆解:into-the-breach#反馈与美术签名]：曲射、直射、近战三种线，一格地块只带一种效果，为可读性砍掉焦痕等表现；先定「一屏看懂所有威胁」，再反推内容 [推断]。
- [拆解:slay-the-spire#反馈与美术签名]：意图曾用小剑、弯刀、斧头等图标表示伤害区间，结果比直接给数字更累，最终改回精确数字。
- [拆解:baba-is-you#节奏与数值骨架]：作者发现关卡初始生效规则一多，就迅速难以负荷，这是设计上最大的限制之一；生效与失效的文字用颜色区分，见 [拆解:baba-is-you#反馈与美术签名]。
- [拆解:sheep-a-sheep#反馈与美术签名]：亮的能点、暗的被压；遮挡是有意的谜题，难点在「下面压着什么」，而不在看不懂 [推断]。
- [拆解:vampire-survivors#可借的结构]：只走位、全自动攻击，把执行负荷压到最低，心智全部留给构筑与路线。
- [拆解:balatro#前 60 秒]：点选几张牌，左侧立刻显示会按哪种牌型计分，但不直接给最终分数；查表交给界面，估算留给玩家 [推断]。

## 设计杠杆

- **同时追踪数**：玩家必须同时记住的独立威胁或规则，以约 4 个为上限设计 [S2]；超过就要组块化：分类、合并图标、按位置分组 [推断]。
- **选项数**：每次选择的备选越多越慢 [S4]；少选一压低负荷，练习后可以放宽，因为练习会改变选择时间 [S4]。
- **信号物**：给可交互物、危险、状态一个可感知的信号，玩家靠看而不是靠记 [S5]。
- **外部化**：把需要记住的东西画在场上：意图、弹道预演、计数器 [推断]。
- **逐步引入**：从简单到复杂排序，能控制内在负荷 [S6]。
- **可关的提示**：新手提示对熟手是冗余，要能随熟练度隐去 [S6]。
- **区分难在哪**：难在决策是玩法，难在解码界面是缺陷 [推断]。

## 过量与误用

- 简化过头：所有判断都被自动化或明示，负荷降到零也就没有可玩的思考 [推断]，见 [原理:emergent-depth]、[原理:meaningful-choice]。
- 冗余特效挤占注意，表现下降 [S7]，见 [原理:game-feel]。
- 故意制造负荷：倒计时闪烁、复杂定价、多层货币，让玩家在超载中仓促付费，属于操控 [推断]，见 [原理:dark-patterns]。
- 遮挡信息是谜题材料，但玩家若无从推断，失败就只能归于运气 [推断]，见 [原理:productive-failure]。

## 观测信号

- 首个核心动作时间：开局拖长，说明玩家在解码界面而不是在玩 [推断]。
- 首屏 `idleGaps`（≥10 秒无操作）集中在新元素首次登场处 [推断]。
- `action-entropy`：超载时动作分布塌缩到最显眼的一两个按钮 [推断]。
- 决策用时随选项数增长的斜率，练习后应变平；不变平说明选项本身难以区分 [S4]。
- 试玩复述：让玩家说出场上有哪些威胁，漏掉的个数就是超载程度 [推断]。

## 常见误读

- **「人能记住 7±2 个东西」**：这是允许复述和分组时的表现；排除这些策略后，中央容量约 3–5 个组块 [S2]。Miller 本人的重点是组块和重新编码能拉伸瓶颈 [S3]。
- **「Hick 定律说明选项越少越好」**：它描述的是选择反应时，受相容性和练习影响 [S4]；有意义的选择需要足够的备选，见 [原理:meaningful-choice]。
- **「affordance 就是按钮看起来能按」**：Norman 说他引入设计的是「可感知的」affordance，后来被广泛误用；设计者该提供的是信号物 [S5]。
- **「认知负荷可以精确测出三种」**：三类负荷的区分和测量仍受批评，许多研究并未直接测负荷 [S6]。
- **「降低负荷就是降低难度」**：负荷是解码与记忆的成本，难度可以留在决策里 [推断]。
