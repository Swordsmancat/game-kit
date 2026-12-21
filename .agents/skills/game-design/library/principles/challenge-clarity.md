---
{
  "formatVersion": 1,
  "id": "challenge-clarity",
  "title": "理解、决策与执行的难度拆分",
  "originalTitle": "Challenge Clarity: Understanding, Deciding and Executing",
  "layer": "craft",
  "evidence": "practitioner",
  "related": ["cognitive-load", "meaningful-choice", "productive-failure"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Andersen et al. (2012) The Impact of Tutorials on Games of Varying Complexity. CHI", "url": "https://grail.cs.washington.edu/projects/game-abtesting/chi2012/", "accessed": "2026-12-21"},
    {"id": "S2", "kind": "paper", "title": "Zhang, Daw & Maloney (2013) Testing Whether Humans Have an Accurate Model of Their Own Motor Uncertainty in a Speeded Reaching Task. PLOS Computational Biology", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC3662689/", "accessed": "2026-12-21"}
  ]
}
---

## 定义

把同一手的挑战拆成理解成本（能否预测动作后果）、决策成本（如何权衡后果）和执行成本（能否按计划做成），找出玩家想练的那一项 [推断]。

## 机制

- 同样是撞上礁石，误以为松手会刹车的人可能觉得船不听话，下一次还会松手。知道船会滑、想抄近路的人可能觉得险得值得，再试时会提前转向 [推断]。
- 选择也受自己估计的准头影响 [S2]。若玩家认定自己转不过去，连试都不试，设计好的近路就从他的选择里消失了 [推断]。

## 证据

- Andersen 等在 3 款游戏中比较 8 种教学设计，覆盖逾 45000 名玩家。最复杂的一款游玩时长最多增加 29%，较简单的两款未见参与度显著改善。时长无法说明哪条规则被学会 [S1]。
- Zhang 等先测限时触屏落点，再让人只选较易命中的目标。约半数人的选择相当于把自身误差方差估成实际的 4 倍以上。该任务分开测了判断和动作，未检验游戏乐趣 [S2]。
- 两项研究考察不同任务，均未直接验证这套三分法或其跨品类可重复性，故按实践框架使用 [S1,S2]。

## 在游戏里

- [拆解:slay-the-spire#反例] 原型里敌方下一手不可见，攻防靠猜。改为精确意图后，玩家敢趁安全回合打高费能力牌 [拆解:slay-the-spire#决策结构]。看懂威胁后，何时放弃眼前输出换后劲才值得琢磨 [推断]。
- [拆解:baba-is-you#前 60 秒] 开局能直接推石头碰旗，下一关却没有现成的 WIN。玩家已经会推，难的是想到墙也能成为胜利条件。后期有评论抱怨词义含糊 [拆解:baba-is-you#反例]。给出词义能保留推理，标出该把 WIN 接在哪个词后面就泄了题 [推断]。

## 设计杠杆

- **理解**　让船在安全水面松手滑过浮标，露出惯性。保留原弯道和转向速度，看看玩家能否预判下次停在哪 [推断]。
- **决策**　固定船速和弯道，改变顺流绕行所需时间。若赶时间和保船身总该走同一边，先重查路线代价 [推断]。
- **执行**　让玩家先指出想切入的位置，练习时只放宽转向输入的容许时差。若练的正是入弯时机，正式段保留窄窗口，缩短失手后重试的路程 [推断]。

## 过量与误用

把推理题的未知规律直接写出，或把竞速的入弯交给自动驾驶，都可能删去玩家想磨练的本领。先说清打算让人靠什么变好，再决定给多少帮助 [推断]。

## 观测信号

- 取失败前的画面，分别让玩家指出船会滑到哪、想走哪条线及理由，再看实际转向点。能指对却反复错过时，优先查执行窗口。预测已准却仍不愿冒险，就撤回「没看懂」的解释 [推断]。
- 首个核心动作时间缩短后再换弯道。若看懂后总能照搬同一手，且 `dominant-option` 也提示一路占优，便要重查「保住了决策挑战」的判断。策略间的 `skill-gap` 单独无法定位真人卡在哪 [推断]。

## 常见误读

「三项各打分就能相加。」放宽转向窗口还会改变哪条路值得走。复验时分开记录选路变化和选定路线后的失手，别把两者都算作手变稳了 [推断]。
