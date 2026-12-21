---
{
  "formatVersion": 1,
  "id": "direct-manipulation",
  "title": "直接操纵与推演外化",
  "originalTitle": "Direct Manipulation and Epistemic Action",
  "layer": "craft",
  "evidence": "moderate",
  "related": ["cognitive-load", "game-feel", "meaningful-choice"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Hutchins, Hollan & Norman (1985) Direct Manipulation Interfaces. Human–Computer Interaction", "url": "https://hci.ucsd.edu/hollan/direct-manip.pdf", "accessed": "2026-12-21"},
    {"id": "S2", "kind": "paper", "title": "Maglio, Wenger & Copeland (2008) Evidence for the role of self-priming in epistemic action: expertise and the effective use of memory. Acta Psychologica", "url": "https://pubmed.ncbi.nlm.nih.gov/17434134/", "accessed": "2026-12-21"}
  ]
}
---

## 定义

直接操纵让人对着所见对象表达意图，缩短从想法到操作的距离 [S1]。当玩家动手是为了弄清一件事，动作本身就承担了部分推演 [S2]。

## 机制

- 一件弯形工具看着塞不进缺口，转一下再转回来，局面没变，却看清了卡住的是哪一角。把脑内旋转外化成眼前的吻合与冲突，玩家便能凭这次观察去挪旁边的物件 [推断]。
- 这种「直觉」有成本。试摆、看清、还原若比心算还费劲，玩家就可能跳过试探，直接查数值或沿用旧摆法 [推断]。

## 证据

- Hutchins 等从意图与界面操作之间的距离、能否像操作对象本身那样操纵表征，解释直接感。论文给出理论分析，未报告拖拽相对按键的普遍优势 [S1]。
- Maglio 等的 4 项实验发现，看过同一形状的多个朝向比只看一个朝向反应更快，收益随预览与测试间隔而变。按作者的模型估计，处理能力收益超过《俄罗斯方块》额外旋转的时间成本 [S2]。
- 这些实验围绕形状识别展开，摘要未给统一效应量。证据限于相关任务，不能从中推定在经营或算术玩法中也能复现，更未测出乐趣增幅 [S2]。

## 在游戏里

- [拆解:backpack-battles#前 60 秒] 拿起物件便能旋转、看星格落在哪。把快攻小件挪到 Goobert 的星格里，出手还能推动回血 [拆解:backpack-battles#规则交互]。能否挨上靠摆，值不值得挤掉另一件仍要判断 [推断]。
- [拆解:baba-is-you#规则交互] 推散 WALL IS STOP 就能穿墙。拆错了可以撤销 [拆解:baba-is-you#决策结构]。这让「究竟哪句话在挡我」成为能亲手验证的猜想，即使操作对象是抽象词语 [推断]。
- [拆解:slay-the-spire#反馈与美术签名] 用不同刀剑代指伤害区间的版本反而更费解，最终改回精确数字。要判断格挡够不够，先把刀形翻译成数值就多绕了一步 [推断]。

## 设计杠杆

- 先写下玩家正心算的关系。若在算「这根管子拐过去接得上吗」，让他转动管子，端口对齐时扣响，松开前可退回原位。只显示接通了哪段，留给玩家决定是否值得占掉岔口 [推断]。
- 若在算「还差多少才够」，保留精确差额。若凑数本身就是题目，只让玩家移动算符、看清分组，把求值留给他 [推断]。

## 过量与误用

若拖动时只亮总分最高的位置，玩家可以逐格扫到推荐答案，连管子通向哪都不用看。若一次试放就扣稀缺材料，先明确提交时点，避免把试探误当成交 [推断]。

## 观测信号

- 观察一次转回原位后，下一手是否针对刚发现的冲突。换个缺口，请玩家在提交前指出哪端会接通。`action-entropy` 升高也可能只因频繁纠错 [推断]。
- 固定布局与操作，比较转动中可见端口关系和放下后才可见两版。若前者只增加来回扫格，换布局后预判仍错、误接也没少，就撤回「试摆帮助理解连接」的判断 [推断]。

## 常见误读

「越像真实物体越直觉。」按键旋转也能替人试方向。反过来，拖着砝码去选固定倍率，若仍要翻表查每个砝码的值，原来的换算一步也没省 [推断]。
