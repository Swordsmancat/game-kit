---
{
  "formatVersion": 1,
  "id": "expressive-range",
  "title": "程序化内容的表达范围与有效变化",
  "originalTitle": "Expressive Range of Content Generators",
  "layer": "craft",
  "evidence": "practitioner",
  "aliases": ["程序化生成", "程序生成", "程序化内容", "随机地图", "随机关卡", "地图生成", "关卡生成", "种子分布", "有效变化", "生成器", "内容复用", "持续内容", "重玩价值"],
  "symptoms": ["每局都一样", "换个种子", "换了种子", "千篇一律", "随机得没区别", "每关都差不多", "全是重复关", "后面越来越重复", "关卡量不够"],
  "related": ["emergent-depth", "mastery-transfer", "meaningful-choice", "rule-discovery"],
  "sources": [
    {"id":"S1","kind":"book","title":"Shaker, Smith & Yannakakis · Evaluating Content Generators, Procedural Content Generation in Games, ch. 12","url":"https://www.pcgbook.com/chapter12.pdf","accessed":"2026-12-25"},
    {"id":"S2","kind":"essay","title":"Darius Kazemi · Spelunky Generator Lessons, Part 1: Generating the Solution Path","url":"https://tinysubversions.com/spelunkyGen/","accessed":"2026-12-25"},
    {"id":"S3","kind":"essay","title":"Red Blob Games · Breadth First Search: multiple start points","url":"https://www.redblobgames.com/pathfinding/distance-to-any/","accessed":"2026-12-25"}
  ]
}
---

## 定义

表达范围描述生成器能产出哪些类型的内容，以及产出怎样偏向某些类型。先选与目标相符的观察维度；种子总数、精选截图和一次通关都答不了这个问题 [S1]。

## 机制

- 每张图都变，若所有可见的近路都更快、更安全，玩家仍可闭眼走近路。反过来，一座桥偶尔停航，赶时间和运重物的人就可能对同一条路有不同打算 [推断]。
- 内容从候选到实际遇见会经过筛选、投放和玩家选路。遇到的局面比生成的少，要找出差异发生在哪一层，再决定是否值得补做素材 [推断]。

## 证据

- Shaker 等讨论用生成结果的分布看热点、空白与可控性，提醒不要用输入参数本身衡量输出。案例中的线性与宽松程度是平台关卡的观察维度，不是跨品类量表；玩家更投入要另做体验研究 [S1]。
- Kazemi 的解析把房间出口保证与后续放置陷阱等过程分开。它演示一条骨架如何产生，不证明每间房、每种角色都能无伤到达 [S2]。
- 多源广度优先搜索能给出到最近起点的步数与归属。对需要同时运送两件货的任务，单件距离不能代替携带状态与操作约束 [S3] [推断]。

## 在游戏里

- [拆解:dave-the-diver#反馈与美术签名] 蓝洞的可获取物变化，[拆解:dave-the-diver#决策结构] 氧气与负重约束上浮。若要查哪次生成真改变了打算，比较相同装备和菜单下最早值得丢弃什么、为何改潜水路线，而不是数鱼种 [推断]。
- [拆解:slay-the-spire#决策结构] 精英奖励、失血和后续战斗构成选路理由。[拆解:slay-the-spire#规则交互] 前几场削弱敌人的效果会改变哪些精英值得追。比较不同图上带着该效果能否赶到，而非只看精英总数 [推断]。
- 反例：[拆解:into-the-breach#反例] 若目标只盯着会走的角色，盘面再挤仍可能只考挪开。不把这个废案说成生成算法失效 [推断]。

## 设计杠杆

- 先保留一对条件明确的对照。相同输入换景应该仍能做到；只改阻挡关系，记录旧策略第一次偏离及还能否补救。再拿这种差异检查其他种子 [推断]。
- 给每张图保留种子、规则版本、约束和一条合法完成记录。比较常见、罕见、筛掉与重复出现的局面。多解不只记第一条；不限定步数时，不把最短路线的特征说成必需 [推断]。
- [关卡方法](../../references/level-onboarding.md#程序生成先保能玩再看有效变化)给出空间与非空间例子。[借一湾风](../../examples/lantern-bend.html)用同一阵风送两盏灯，固定石头数量，比较靠岸先后和拿掉挡灯后需要的阵数 [推断]。

## 过量与误用

追求每种情况一样常见，可能把罕见惊喜变成固定轮换。每局强迫换打法则会夺走重复练习和自主表达的机会。做风景时评构图、探索和辨认，本来就不必改变路线 [推断]。

## 观测信号

- 将同一批候选按可解、适合本段、投放、实际到达分别保留分母。每次改变一个生成条件，对照出现偏向和意外失去的内容 [S1] [推断]。
- `dominant-option` 或 `action-entropy` 能帮忙定位集中片段，不能代替对路线代价的比较。换种子后先看当时可见的线索与首次主动改手，已经知道答案的重放单列 [推断]。

## 常见误读

「有解就是好题。」解法可能靠背板，也可能从入口开始就没有第二种有意义的打算。「换一块石头没有新内容。」若它让原先的救命支点变成障碍，重新判断的理由已经变了。玩家能否发现并喜欢这种变化仍未知 [推断]。
