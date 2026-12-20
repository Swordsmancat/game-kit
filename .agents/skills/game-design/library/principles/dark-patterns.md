---
{
  "formatVersion": 1,
  "id": "dark-patterns",
  "title": "操控性设计与监管红线",
  "originalTitle": "Dark Patterns in Game Design and Regulatory Limits",
  "layer": "boundary",
  "evidence": "practitioner",
  "related": ["variable-reinforcement", "near-miss", "loss-aversion", "social-pressure", "open-loops", "gaming-disorder", "machine-zone"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Zagal, Björk & Lewis (2013) Dark Patterns in the Design of Games. Foundations of Digital Games", "url": "https://ri.diva-portal.org/smash/get/diva2%3A1043332/FULLTEXT01.pdf", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "news", "title": "Microtransactions can move popular online games closer to online gambling（King & Delfabbro 2018 Addiction 社论新闻稿）- EurekAlert!", "url": "https://www.eurekalert.org/news-releases/524539", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "paper", "title": "Zendle & Cairns (2018) Video game loot boxes are linked to problem gambling: Results of a large-scale survey. PLOS ONE", "url": "https://pubmed.ncbi.nlm.nih.gov/30462669/", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Spicer et al. (2022) Loot boxes, problem gambling and problem video gaming: A systematic review and meta-synthesis. New Media & Society（作者稿）", "url": "https://www.open-access.bcu.ac.uk/14466/1/Spicer_Loot_Boxes_Problem_Gambling_2021.pdf", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "regulation", "title": "文化部关于规范网络游戏运营加强事中事后监管工作的通知（文市发〔2016〕32号）", "url": "https://www.mct.gov.cn/whzx/ggtz/201612/t20161205_695627.htm", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "regulation", "title": "国家新闻出版署关于进一步严格管理 切实防止未成年人沉迷网络游戏的通知（国新出发〔2021〕14号）", "url": "https://www.nppa.gov.cn/xxfb/tzgs/202108/t20210830_666285.html", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "regulation", "title": "消費者庁 インターネット上の取引と「カード合わせ」に関するQ&A", "url": "https://www.caa.go.jp/policies/policy/representation/fair_labeling/faq/card/", "accessed": "2026-12-20"},
    {"id": "S8", "kind": "regulation", "title": "Belgian Gaming Commission (2018) Research Report on Loot Boxes（英译本）", "url": "https://www.skadden.com/-/media/files/publications/2019/08/video-gaming-egaming-law-update/fn12_onderzoeksrapportlootboxenengelspublicatie.pdf", "accessed": "2026-12-20"}
  ]
}
---

## 定义

黑暗设计模式是设计者有意使用、让玩家在不知情或未同意的情况下承受违背其自身利益的负面体验的模式；Zagal 等把它分为时间、金钱和社会资本三类 [S1]。

## 机制

- **触发**：游戏利用玩家对时间投入、花费或人际后果的预期偏差——不知道要花多少时间、不清楚花了多少钱、不知道自己的社交关系被拿来做什么 [S1]。
- **心理过程**：借用正常的心理机制而让它偏离玩家利益：可变奖励与近失推动重复购买，损失厌恶推动按时上线，互惠与攀比推动拉人和付费 [S2,S1]。
- **感受**：当下是冲动或焦虑，事后是「浪费了时间」「后悔花钱」「被利用了」[S1]。
- **行为**：按游戏的时间表上线、反复小额消费、拉朋友入坑；长期看损害信任与口碑 [推断]。
- **判定要点**：同一个模式黑不黑取决于语境——是否为推进所必需、多数玩家是否只能被动接受 [S1]。

## 证据

- Zagal 等的最终定义：设计者有意使用、对玩家造成违背其利益且多半未经同意的负面体验 [S1]。
- 时间类：刷（Grinding），以重复枯燥的任务换进度，让玩家无谓地耗时间；约玩（Playing by Appointment），要求玩家在游戏规定的时间上线，例如作物成熟后不及时收就枯萎作废 [S1]。
- 同一文献：约玩若不是推进必需（只是额外奖励），黑暗性就被消解；判断问题包括玩家能否预估所需时间、是否会觉得「浪费了时间」[S1]。
- 金钱类：付费跳过（体力增长跟不上需求而被迫付费）、预装内容另行收费、货币化竞争（诱使玩家为名次花本来不会花的钱）；社会资本类：社交传销、冒名代发 [S1]。
- 局限：这是设计框架，不是实证测量；它给出判断问题，没有给出各模式造成伤害的效应量 [S1]。
- King 与 Delfabbro 的社论称部分内购系统在玩家已在财务和心理上投入后才暴露长期成本，称之为掠夺性变现，手法包括信息披露不足、无法回避的推销、操纵奖励结果 [S2]。
- Zendle 与 Cairns 调查 7,422 名玩家：开箱花费与问题赌博严重度相关（η²=0.054），明显强于其他内购的相关（η²=0.004）；无法判断因果方向 [S3]。
- 系统综述：13 篇出版物中 12 篇报告开箱与问题赌博正相关，平均 r=0.27；与问题游戏 r=0.40，但只有六项调查；证据多为横断面，因果方向未定 [S4]。

## 在游戏里

- [拆解:xianyu-zhi-wang#节奏与数值骨架]：挂机满固定时长才出宝箱、离线收益封顶且超出作废，接近 Zagal 等的「约玩」；[拆解:xianyu-zhi-wang#决策结构] 的盐罐要免费玩家全天多次上线才收满，是以时间换货币的刷。
- [拆解:xianyu-zhi-wang#节奏与数值骨架] 记录了各档宝箱出红将的概率；在国内运营时，凡是付费可得的随机内容，这类概率都属于必须公示的信息 [S5]。
- [拆解:sheep-a-sheep#决策结构]：道具要分享到群聊或看广告才拿得到；[拆解:sheep-a-sheep#不可搬的外皮] 记录该作曾因「欺骗误导强迫用户」被工信部通报。
- [拆解:merge-watermelon#不可搬的外皮]：结算页旁的礼物抽奖入口因话费券陷入诈骗质疑，拆解明确列为不应照搬。
- [拆解:backpack-battles#反例]：《The Bazaar》排位要门票、完整奖励要订阅、普通模式不给进度，被玩家视为付费墙；《背包乱斗》一次买断。

## 设计杠杆

- **是否推进必需**：限时、限次、随机内容只作额外奖励时基本无害；一旦挡在主进度上就变黑 [S1]。
- **成本透明**：让玩家能预估需要多少时间、花了多少钱、能得到什么 [S1]；随机内容公示全部可得物和概率 [S5]。
- **获取路径**：随机道具同时提供兑换或直接购买的确定路径 [S5]。
- **停点与时间表**：回访时点由玩家选，错过只是少拿不是作废 [推断]，见 [原理:loss-aversion]。
- **社交授权**：以玩家名义发出的任何内容都要经玩家明确同意 [S1]。

## 过量与误用

- **中国（含抖音小游戏）**：付费随机抽取不得要求直接投入法定货币或游戏虚拟货币；须公示可能抽到的全部道具与概率，公示须真实；须公布抽取结果并保存记录不少于 90 日；须提供获得同等性能道具的其他方式 [S5]。该通知 2017 年 5 月 1 日起施行，其上位办法的现行效力需按最新监管口径核对 [推断]。
- **中国未成年人**：所有网络游戏企业（含平台）只能在周五、周六、周日和法定节假日 20 时至 21 时向未成年人提供服务；必须接入实名验证，不得以游客模式等任何形式向未实名用户提供服务；2021 年 9 月 1 日起施行 [S6]。
- **日本**：「卡片配对」（集齐特定组合才给奖励）无论金额一律禁止，理由是让人对中奖率产生错觉——前几张很快集齐，越到后面越难；该规定适用于付费扭蛋的「コンプガチャ」，新的运用基准 2012 年 7 月 1 日施行 [S7]。
- **比利时**：博彩委员会 2018 年认定《守望先锋》《FIFA 18》《CS:GO》的付费开箱同时具备游戏、下注、机会、输赢四要素，属于博彩、违反博彩法、可被刑事追诉，并建议原则上禁止未成年人购买含付费开箱的游戏 [S8]。
- **Steam 全球发行**：同一套付费随机机制在不同市场合法性不同，按地区关闭或改造是常见做法 [推断]。

## 观测信号

- 回访时点贴着过期、封顶、倒计时，而不是新内容：说明是在躲损失 [推断]。
- 付费集中在挫败、近失或即将失去之后的瞬间 [推断]。
- 消费高度集中在少数玩家且单人金额持续攀升，结合深夜时段，是高风险信号 [推断]，见 [原理:gaming-disorder]。
- 退款、投诉、差评里出现「被骗」「后悔」「不知道花了这么多」[S1]。
- 分享和邀请的发起量远大于受邀方的留存，说明社交位在消耗人情 [推断]。

## 常见误读

- **「限时、每日任务、体力都是黑暗模式」**：Zagal 等明确说按真实时间生长本身并非坏事，只有错过即作废且为推进所必需时才变黑 [S1]。
- **「概率公示了就合规」**：中国的规定还要求不得直接用法定货币或虚拟货币抽取、公布结果并留存记录、提供确定获取路径 [S5]；日本的配对奖励即便公示概率也全面禁止 [S7]。
- **「研究已证明开箱导致赌博问题」**：现有证据是稳定的相关，平均效应中等，但多为横断面，因果方向未定 [S3,S4]。
- **「开箱每次都给东西、又不是玩游戏的必要条件，所以不算赌博」**：比利时报告指出《守望先锋》的箱子每次固定给四件、从不落空，开箱不是参与游戏的必要条件也不能排除博彩性质，最终仍认定其付费开箱违法 [S8]。
