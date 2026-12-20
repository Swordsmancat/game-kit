---
{
  "formatVersion": 1,
  "id": "balatro",
  "title": "小丑牌",
  "originalTitle": "Balatro",
  "year": 2024,
  "platforms": ["PC", "macOS", "Switch", "Switch 2", "PS4", "PS5", "Xbox One", "Xbox Series X/S", "iOS", "Android"],
  "scale": "indie",
  "profiles": ["roguelike-deckbuilder"],
  "laws": [3, 5, 2],
  "patterns": ["additive-vs-multiplicative", "rules-as-objects", "dilution-vs-thinning", "pick-one-of-few", "voluntary-greed", "meta-unlock-breadth", "staged-payoff-reveal"],
  "tags": ["构筑", "回合制", "肉鸽", "扑克牌型", "计分攻击", "单人开发"],
  "sources": [
    {"id": "S1", "kind": "wiki", "title": "Balatro - Wikipedia", "url": "https://en.wikipedia.org/wiki/Balatro", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "postmortem", "title": "The Balatro Timeline — LocalThunk", "url": "https://localthunk.com/blog/balatro-timeline-3aarh", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "interview", "title": "Balatro Interview - LocalThunk on an indie take on solitaire with a poker coat of paint - Rogueliker", "url": "https://rogueliker.com/balatro-interview/", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "review", "title": "Balatro review - PC Gamer", "url": "https://www.pcgamer.com/balatro-review/", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "review", "title": "Balatro review - near-infinite poker possibilities - Eurogamer", "url": "https://www.eurogamer.net/balatro-review", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "news", "title": "招人嫉妒的《小丑牌》，真的配拿这么多大奖吗？ - 36氪（游戏葡萄）", "url": "https://36kr.com/p/3234235130560513", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "wiki", "title": "Gameplay loop - Balatro Wiki", "url": "https://balatrowiki.org/w/Gameplay_loop", "accessed": "2026-12-20"},
    {"id": "S8", "kind": "wiki", "title": "Blinds and Antes - Balatro Wiki", "url": "https://balatrowiki.org/w/Blinds_and_Antes", "accessed": "2026-12-20"},
    {"id": "S9", "kind": "wiki", "title": "The Shop - Balatro Wiki", "url": "https://balatrowiki.org/w/The_Shop", "accessed": "2026-12-20"},
    {"id": "S10", "kind": "wiki", "title": "Jokers - Balatro Wiki", "url": "https://balatrowiki.org/w/Jokers", "accessed": "2026-12-20"},
    {"id": "S11", "kind": "wiki", "title": "Poker hands - Balatro Wiki", "url": "https://balatrowiki.org/w/Poker_hands", "accessed": "2026-12-20"},
    {"id": "S12", "kind": "wiki", "title": "Money - Balatro Wiki", "url": "https://balatrowiki.org/w/Money", "accessed": "2026-12-20"},
    {"id": "S13", "kind": "wiki", "title": "Collection - Balatro Wiki", "url": "https://balatrowiki.org/w/Collection", "accessed": "2026-12-20"},
    {"id": "S14", "kind": "wiki", "title": "Hands - Balatro Wiki", "url": "https://balatrowiki.org/w/Hands", "accessed": "2026-12-20"},
    {"id": "S15", "kind": "wiki", "title": "Discard - Balatro Wiki", "url": "https://balatrowiki.org/w/Discard", "accessed": "2026-12-20"},
    {"id": "S16", "kind": "wiki", "title": "Hand Size - Balatro Wiki", "url": "https://balatrowiki.org/w/Hand_Size", "accessed": "2026-12-20"},
    {"id": "S17", "kind": "wiki", "title": "Tags - Balatro Wiki", "url": "https://balatrowiki.org/w/Tags", "accessed": "2026-12-20"}
  ]
}
---

## 入选依据

- 发售首日仅 Steam 就售出 119,000 份，发售前愿望单 208,401 [S2]
- 发售 8 小时毛收入超 100 万美元，首月售出逾 100 万份，至 2025 年 1 月累计超 500 万份 [S1]
- 移动版首周流水 100 万美元、两个月 440 万美元 [S1]
- TGA 2024 获最佳独立、最佳首作独立、最佳移动游戏，并入围年度游戏，是首个入围该奖的单人项目 [S1]
- 第 25 届 GDCA 年度游戏，D.I.C.E. 三项大奖，BAFTA 最佳首作 [S1]
- PC Gamer 91 分，Metacritic PC 版 90 分，OpenCritic 100% 推荐 [S1,S4]
- 上线 3 天卖出 25 万份 [S6]

## 核心玩具

从 8 张手牌里挑至多 5 张凑扑克牌型打出，牌型给「筹码 × 倍率」，5 个小丑槽里的被动件逐个改写这道乘法，分数一路翻滚直到计分板着火 [S1,S2,S10,S16]。
- 底座是人人都懂的 52 张扑克和牌型高低；作者说扑克外皮"主要是上手工具"，玩法本质是"带扑克外衣的独立版接龙" [S1,S3]。
- 所有成长件只做三件事：加筹码、加倍率、乘倍率；目标分按底注指数上涨，逼玩家从加法件走向乘法件 [S8,S10]。
- "小丑创造新规则"：它们不只给分，还常怂恿玩家去冒傻风险 [S5]。

## 循环

- **30 秒**：看 8 张手牌 → 选至多 5 张 → 出牌或弃牌；每关默认 4 次出牌、3 次弃牌 [S1,S14,S15,S16]
- **5 分钟**：一个底注 = 小盲 → 大盲 → Boss 盲，每关后结算（盲注赏金 + 剩余出牌每次 $1 + 每 $5 存款 $1 利息）再进商店 [S8,S12]
- **一局**：8 个底注共 24 关，击败第 8 底注的终局 Boss 即胜；可续打无尽模式，到第 39 底注目标分溢出为 NaN 而无法再赢 [S1,S8]
- **局外**：赢局解锁新牌组与逐级加难的赌注（作者承认借自《杀戮尖塔》的进阶），达成条件解锁其余 45 张小丑 [S1,S2,S10]

## 招牌时刻

PC Gamer 评测者被提前预告的 Boss 盲要 200,000 分；他恐慌地卖掉除核心外的全部小丑，换钱连刷商店祈祷翻盘，最后一手打出 212,000 分，"震惊地笑出声" [S4]。15 秒短视频版本：计分板一张张跳筹码、一个个小丑连乘倍率，最后一下分数燃起火焰越过红线 [S2,S6]。

## 决策结构

- **出牌 vs 弃牌**：贪＝花弃牌去钓同花、顺子等高底数牌型（同花 35×4，对子 10×2）[S11]，代价是弃牌只有 3 次、出牌用完未达标即整局结束 [S1,S15]；稳＝立刻打出现成对子，代价是每多用一手、结算时少拿 $1 [S12]。
- **花钱 vs 存钱**：贪＝存到 $25 吃满每关 $5 利息，代价是当下小丑栏偏弱，可能被下个 Boss 卡死 [S12]；稳＝见好就买，代价是失去复利，后期连刷商店（$5 起每次 +$1）没钱 [S9]。
- **打盲 vs 跳盲**：小盲、大盲可跳过换标签，如击败 Boss 后得 $25 的 Investment Tag、下一张商店小丑免费且变负片的 Negative Tag [S17]；代价是放弃这关赏金和一次商店，Wiki 社区经验是连跳多关通常不值 [S1,S17]。
- **槽位分配**：5 个槽要在加倍率、乘倍率、赚钱件之间取舍；评测原话"无论投资什么，你总在忽略另一样"，买最好的小丑，牌型等级就落后 [S4,S10]。
- **元策略**：作者观察到高手的打法转向"降低风险"——构筑要够强，又不能被某个 Boss 规则一招废掉 [S3]。

## 规则交互

- Four Fingers 把同花与顺子的成型张数从 5 改成 4；配上按打出顺子累积加成的小丑，评测者很快打出上万分 [S4,S10]
- Pareidolia 改写了「人头牌」的判定（所有牌都算人头牌），于是"重触发所有打出人头牌"的 Sock and Buskin 变成重触发整手计分牌 [S10]
- Blueprint 复制右侧小丑的能力，把小丑栏的左右顺序从无意义变成构筑变量 [S10]
- Baron 让手里留着的每张 K 给 ×1.5 倍率，Mime 再重触发全部手牌能力，"不打出去的牌"反成主要乘数源 [S8,S10]
- Joker Stencil 每个空小丑槽给 ×1 倍率，把 5 格上限从"越满越强"改写成"越空越强" [S10]
- Throwback 每跳过一个盲注 ×倍率 +0.25，把"放弃商店"的跳关变成成长来源 [S10,S17]

## 心理机制

- **熟悉的扑克当底座**：作者说扑克外皮"主要是上手工具" [S3] → 对子、同花这些牌型早已是玩家脑中的现成组块，省下的工作记忆全部留给小丑怎么改写计分 [原理:cognitive-load]
- **一环一环结算**：计分板逐张跳筹码、逐个小丑连乘，分数够高时燃起火焰 [S2,S6] → 每次出牌都有带节拍的视听回报，按下出牌这个动作本身就好玩 [原理:game-feel]
- **不先给最终分**：选牌时只显示牌型，最终分在滚动中揭晓 [S6] → PC Gamer 评测者面对 200,000 分的 Boss 打出 212,000 分，"震惊地笑出声" [S4]；超出预期的那一手强化了"再试一次大胆构筑"的冲动 [原理:reward-prediction-error]
- **小丑改写彼此**：Pareidolia 让所有牌都算人头牌，Sock and Buskin 随之重触发整手 [S10] → 几条小规则互相改写，每局都可能撞出没见过的组合，越玩越深 [原理:emergent-depth]
- **商店与刷新**：商店卡牌随机、小丑稀有度 70/25/5%，刷新从 $5 起越刷越贵 [S9,S10] → 关键小丑时有时无，评测者在 Boss 前连刷商店"祈祷翻盘" [S4] [原理:variable-reinforcement]
- **赢局解锁**：赢局解锁新牌组和更高赌注，达成条件才解锁其余 45 张小丑 [S1,S10] → 收藏页里未解锁的小丑和下一档赌注是一串没做完的事，打完一局就想开下一局 [原理:open-loops]

## 节奏与数值骨架

- **sessionMinutes**：约 30–60 分钟 [推断]。依据：一局 24 关、每关至多 4 手再加一次商店 [S8,S14]；Eurogamer 评测者一局打到"一个小时"时还在面对大额盲注 [S5]。
- **firstSpikeMinute**：约第 3–8 分钟 [推断]。每局首家商店必出一个小丑包，第一张改写计分的小丑在第 1–2 关后入手；第 1 底注末的 Boss（禁某花色、必须出 5 张等）第一次改写出牌规则 [S8,S9]。
- **contentPool**：约 213–258 项。全收集为 150 小丑、22 塔罗、12 星球、18 幻灵、32 优惠券、24 标签 [S13]；新档只有 105 张小丑可出现 [S10]；另有 28 种 Boss 盲 [S8]。
- **decisionsPerMinute**：约 3–6 个 [推断]：每手一次"选哪几张 + 出还是弃"，每次商店 3–6 个买、卖、刷新、开包选择。
- 底注目标基数：300 → 800 → 2,000 → 5,000 → 11,000 → 20,000 → 35,000 → 50,000，8 个底注涨约 167 倍 [S8]
- 盲注倍数：小盲 1 倍、大盲 1.5 倍、Boss 2 倍，The Wall 4 倍，终局 Violet Vessel 6 倍；Boss 赏金 $5、终局 $8 [S8]
- 牌型底数：高牌 5×1、对子 10×2、同花 35×4、同花顺 100×8；星球牌每升一级给对子 +15 筹码 +1 倍率 [S11]
- 资源整数：出牌 4、弃牌 3、手牌 8、每手至多 5 张、小丑槽 5；起始 $4，利息每 $5 给 $1、$25 封顶 [S1,S10,S12,S14,S15,S16]
- 商店：2 张随机卡 + 2 个补充包 + 1 张优惠券，卖出回收半价；小丑稀有度 70/25/5% [S9,S10]
- 加乘刻度：加法件 +4（Joker）到 +15（Gros Michel，每关 1/6 自毁）倍率；乘法件 ×1.5（Polychrome 版本）到 ×3（Cavendish，1/1000 自毁）[S10]

## 前 60 秒

- **0–10 秒**：新档自动进入教学局，吉祥物 Jimbo 逐个讲解界面 [S7]；盲注选择页列出小盲 300 分、大盲和本底注的 Boss [S8]
- **10–25 秒**：发 8 张手牌，点选几张后左侧立刻显示会按哪种牌型计分 [S11,S16]，但不直接给最终分数 [S6]
- **25–40 秒**：打出一个对子，计分板一张张跳筹码再乘倍率，只有几十分——玩家意识到光靠对子过不了关 [推断]
- **40–60 秒**：用弃牌换出同花，底数从 10×2 跳到 35×4，第 2–3 手越过 300 分；结算页逐行发钱，第一次爽在这里 [S11,S12] [推断]
- **约第 2 分钟**：进入第一家商店，必有一个小丑包，第一次拿到改写计分的被动件 [S9]

## 反馈与美术签名

- 计分不直接出结果：先给牌型，再逐张牌、逐个小丑"一环一环"结算，数字滚动叠加 [S6]
- 分数够高时计分板燃起火焰；这是朋友的提议，作者起初反感，后来认定完美契合 [S2]
- CRT/录像带式复古画面、lo-fi 配乐和俏皮音效 [S1]；评测形容像"调到 1972 年频道的诅咒电视" [S4]
- 每张小丑都是独立手绘像素画，非传奇小丑的画面里都写着"Joker"字样 [S10]
- 吉祥物 Jimbo 兼任教学角色，作者在扩充内容期把他和音效、卡面版本一起加入 [S2]

## 可借的结构

- **底数 × 倍率双轨计分**：成长件只分加底数、加倍率、乘倍率三类；目标线指数上涨，自然把玩家从加法件推向乘法件。换成"食材 × 火候"或"兵力 × 士气"照样成立 [推断]。
- **熟知规则当语法，被动件改写语法**：底层借用玩家早已懂的规则，作者称扑克是"经过数百年演化的共享设计工具" [S1]；新底座需同样具备"数字 + 花色 + 牌型"结构，麻将版《青天井》即一例 [S6]。
- **有限槽位 + 可卖出 + 顺序有意义**：被动件栏既是构筑上限又是可变现资产，Boss 甚至要求"卖掉一张才解除削弱"（Verdant Leaf）[S8,S9,S10]。
- **三段式关卡 + 前两段可跳**：小/大/Boss 节拍固定，跳过换标签把"贪"做成明码标价的按钮 [S8,S17]。
- **规则型 Boss 提前预告**：Boss 规则（禁花色、只能出一手、降牌型等级）提前亮出，专门测试构筑的单点依赖，迫使玩家对冲风险 [S3,S4,S8]。
- **结算即经济**：剩余行动次数和存款利息直接折现，"高效通关"本身就是收入 [S12]。
- **局外扩池不加数值**：赢局和成就解锁新小丑、牌组与更高难度，而非永久属性 [S1,S10]。

## 不可搬的外皮

- 名称与形象：Balatro、Jimbo、各小丑的名字与像素卡面 [S1,S10]
- 扑克/赌场术语外壳（盲注、底注、筹码）：曾让 PEGI 把评级从 3+ 改为 18+、作品一度在部分地区下架，申诉后改为 12+ [S1]
- 塔罗、星球、幻灵三类消耗品的命名体系与卡面 [S1]
- CRT 复古滤镜、迷幻背景与 LouisF 的配乐 [S1,S4]
- 计分板火焰特效的具体表现 [S2]

## 反例

- 《再来一张》：同为扑克牌 + 肉鸽且开发更早，但底座选了 21 点，结果高度依赖运气、节奏难控，玩家反馈"爽感不足" [S6]。缺的是可主动组合的牌型梯子（多张手牌里挑、可弃牌重抽）和加法/乘法分层 [推断]。
- 《非人学园》「小王牌」：把小丑牌玩法嵌进 MOBA 的自走棋养成，配上冗长且无法退出的教程、数分钟匹配和 30 分钟起步的对局，多数玩家没玩进去 [S6]。缺的是"打开立刻就能玩"的即时开局和短单元 [S6]。
- 《英雄联盟》恶魔手契几乎原样搬运玩法，很多玩家直接卡 bug 拿奖励 [S6]；说明只搬计分框架、不给玩家自己的构筑目标，玩法会沦为领奖流程 [推断]。
- 小丑牌自己的早期原型：没有小丑，只能在伪商店里升级扑克牌，作者自评"有所欠缺"，加入改写规则的被动小丑后才成形 [S2,S3]——爆点在规则改写件，而非扑克本身 [推断]。
