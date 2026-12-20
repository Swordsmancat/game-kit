---
{
  "formatVersion": 1,
  "id": "motivation-diversity",
  "title": "玩家动机差异",
  "originalTitle": "Player Motivation Diversity (Bartle Player Types, Yee Motivation Components)",
  "layer": "need",
  "evidence": "moderate",
  "related": ["self-determination", "fun-taxonomy", "intrinsic-motivation", "social-pressure"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Bartle (1996) Hearts, Clubs, Diamonds, Spades: Players Who Suit MUDs. Journal of MUD Research", "url": "https://mud.co.uk/richard/hcds.htm", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "book", "title": "Bartle (2009) Understanding the Limits of Theory. In Bateman (ed.) Beyond Game Design", "url": "https://mud.co.uk/richard/BeyondGameDesign09.pdf", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "interview", "title": "GDCuffs interview: Richard Bartle (Game Developer, 2018)", "url": "https://www.gamedeveloper.com/design/gdcuffs-interview-richard-bartle", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Yee (2006) Motivations for play in online games. CyberPsychology & Behavior", "url": "https://pubmed.ncbi.nlm.nih.gov/17201605/", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Yee (2005) Motivations of Play in MMORPGs. DiGRA 2005", "url": "https://dl.digra.org/index.php/dl/article/download/239/239", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "data", "title": "Quantic Foundry: Gamer Motivation Model", "url": "https://quanticfoundry.com/gamer-motivation-model/", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "data", "title": "Yee (2015) How We Developed The Gamer Motivation Profile v2. Quantic Foundry", "url": "https://quanticfoundry.com/2015/07/20/how-we-developed-the-gamer-motivation-profile-v2/", "accessed": "2026-12-20"}
  ]
}
---

## 定义

玩家从游戏里得到乐趣的来源因人而异，且可以拆成若干相对独立的动机维度来测量，如成就、社交、沉浸 [S4]。
- 推论：「好玩」不是一个量，同一个设计对不同玩家的吸引力不同，设计必须先选定受众。

## 机制

- **匹配**：玩家带着各自偏重的动机进入 → 某些元素正中下怀 → 「这游戏懂我」→ 留下，并把时间花在匹配的系统上。
- **错配**：对某一动机得分低的玩家，会把对应内容当作负担而不是中性背景，低分与高分一样有信息 [S5]。
- **组合而非单选**：动机成分之间相关很弱，一个玩家可以同时高成就、高社交 [S5]。
- **行为不等于动机**：同一个行为可出自完全不同的理由，聊天多的人不一定是来社交的 [S2]。
- **群体生态**：多人世界里各类玩家互相需要；为一类人加内容会改变其他人的体验，不一定让总人数变多 [S2]。

## 证据

- Bartle 1996：从一个商业 MUD 的资深玩家于 1989–1990 年间的长篇论坛争论里归纳出成就者、探索者、社交者、杀手四类，由「行动/互动」与「世界/玩家」两条轴张成 [S1]。
- 同文：多数玩家对四类都有所偏好，只是各有一个主导风格，且会随心情在类型间漂移 [S1]。
- Bartle 2009 自述适用范围：模型只适用于为乐趣而玩虚拟世界的人，不适用于其他类型的游戏；研究玩家心理宜改用带数据的分类，如 Yee 的动机模型 [S2]。
- 同文承认缺陷：杀手象限混了两类人，没有解释类型漂移，没有覆盖沉浸，也没有接上外部理论 [S2]。
- Bartle 2018 访谈：写这篇的主要用意是说明「玩家不止一种」，四类只是例子 [S3]。
- Yee 对约 3000 名 MMORPG 玩家做问卷因子分析，得到 10 个子成分，归为成就、社交、沉浸三大成分 [S4,S5]。
- 同研究：三大成分之间相关很弱（r < .10），不支持一种动机压制另一种；Bartle 的探索者被拆成「机制」与「发现」两个互不聚类的成分，分别归入成就与沉浸 [S5]。
- 同研究：男性在成就各成分上得分更高，女性在关系成分上更高 [S5]。
- Quantic Foundry 用 14 万以上玩家的数据做因子分析，得到 12 种动机、两两成对、再聚成三大组 [S6]。
- 其 v2 数据按美加、印尼、欧盟分地区分别做因子分析，因子数与构成一致 [S7]。
- 局限：样本都是自愿参加的在线自评问卷；因子结构依赖初始题库，可能漏掉动机 [S5,S7]；Quantic Foundry 是市场研究公司的商业模型 [S6]。

## 在游戏里

- 星露谷物语把农场、镇子社交、矿洞战斗、钓鱼并联，全部争同一天的时钟与体力 [拆解:stardew-valley#核心玩具]；不同动机的玩家各有主线，又被同一份预算绑在一起 [推断]。
- 合成大西瓜没有养成和解锁，只有技巧积累和社交排行 [拆解:merge-watermelon#循环]，主动放弃了收集与成长动机，换来极窄而纯的受众面 [推断]。
- 潜水员戴夫白天射鱼、夜里经营寿司店，导演认为「抓到鱼就想到寿司」是吸引轻度玩家的关键 [拆解:dave-the-diver#核心玩具]；动作与经营两类动机通过同一条鱼互相导流。
- 羊了个羊的核心是极简三消，留人的却是省份排名和羊皮肤 [拆解:sheep-a-sheep#循环]，竞争与归属动机被嫁接到很薄的玩法上。
- 库外例子：主打社交的虚拟宠物世界 GoPets 发现一棵带目标的果树吸引了最活跃的付费玩家，补上烹饪、种田等成就型玩法后收入翻倍 [S2]。

## 设计杠杆

- **主动机**：先选一到两个核心动机做深，其他动机做调料；完全去掉某一类，其他类的体验也可能变淡 [S2]。
- **并联与共享预算**：多条玩法线共用时间或体力 → 不同动机的玩家互相「路过」对方的内容；各自独立 → 各玩各的。
- **入口深度**：某类内容藏得太深，匹配它的玩家在找到之前就流失。
- **可选与强制**：社交、竞争做成可选，低社交玩家不被劝退；做成通关门槛，会筛掉一整类人。
- **受众信号**：商店页、素材、前几分钟展示的动机，决定进来的是哪类人。

## 过量与误用

- **什么都要**：为每种动机各堆一套系统，焦点丢失、认知负荷上升，每类人都只得到浅的那一层 [推断]。
- **给个人贴类型标签**：强迫二选一的第三方 Bartle 测试只是在复述模型的假设，并没有验证它 [S5]。
- **从行为日志反推类型**：「聊天多＝社交者」是把结果当原因 [S2]。
- **按动机分群收割**：对逃避现实动机高的玩家 [S5] 做定向付费或时长诱导，是在利用脆弱性，见 [原理:dark-patterns] [推断]。

## 观测信号

- 试玩时附一份动机量表，按动机分组比较留存、时长分布和退出快照，看设计是否命中目标人群。
- 各子系统的时间占比；某系统几乎无人使用，说明没有匹配人群或入口太深。
- 跨系统的 `action-entropy`：全体玩家只走一条线，说明其他线没有对上任何人的动机。
- 低分群体的流失点：低社交玩家集中在强制组队处退出，就是错配。

## 常见误读

- **「玩家分四种，每人属于其中一种」**：Bartle 本人说多数玩家对四类都有偏好、会漂移 [S1]；Yee 的数据显示动机成分弱相关，玩家是多维组合 [S5]。
- **「Bartle 类型适用于所有游戏」**：Bartle 明确把它限定在为乐趣而玩虚拟世界的人 [S2,S3]。
- **「看行为就能判断类型」**：模型讲的是为什么做，不是做什么 [S2]。
- **「好游戏应当让所有人都觉得好玩」**：乐趣来源本身就分成多个独立维度 [S4,S6]；做深一个受众，通常比讨好所有人更可行。
