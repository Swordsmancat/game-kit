---
{
  "formatVersion": 1,
  "id": "evolving-affordances",
  "title": "连续变化与期待",
  "originalTitle": "Predictive Control, Look-Ahead Fixations and Event Segmentation",
  "layer": "experience",
  "evidence": "moderate",
  "related": ["game-feel", "cognitive-load", "emergent-depth"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Säfström, Johansson & Flanagan (2014) Gaze behavior when learning to link sequential action phases in a manual task. Journal of Vision", "url": "https://pubmed.ncbi.nlm.nih.gov/24695992/", "accessed": "2026-12-21"},
    {"id": "S2", "kind": "paper", "title": "Mennie, Hayhoe & Sullivan (2007) Look-ahead fixations: anticipatory eye movements in natural tasks. Experimental Brain Research", "url": "https://pubmed.ncbi.nlm.nih.gov/17171337/", "accessed": "2026-12-21"},
    {"id": "S3", "kind": "paper", "title": "Zacks et al. (2011) Prediction Error Associated With the Perceptual Segmentation of Naturalistic Events. Journal of Cognitive Neuroscience", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC8653780/", "accessed": "2026-12-21"}
  ]
}
---

## 定义

连续动作中的预测控制指人能预判当前动作何时完成，提前准备下一步 [S1]，在游戏里可用它检查上一步留下的变化能否让玩家提前看出接下来能做什么 [推断]。

## 机制

- 落点变了，原有的运动规律仍在。玩家可以沿着这次偏转预判接触位置，把注意从刚碰到的物体转到即将碰到的物体，提前调整手上的动作 [S1,S2] [推断]。
- 若实际接触点能让人核对刚才的判断，下一次偏转又带来新的接球位置，就可能产生「这一下我接得上」的期待。即使整条轨迹公开也能成立。能预测和盼着动手需分开验证 [推断]。

## 证据

- Säfström 等要求被试把光标在目标内保持指定时长再移向下一处。练习后，移动从等信号转向预判。有人提前看下个目标，也有人等光标离开后才移开视线，以便监控这次离开 [S1]。
- Mennie 等在模型组装中也观察到提前注视，约 20% 的伸手抓取动作之前出现过，平均提前约 3 秒。出现频率随操作顺序变化，这个均值不能用作游戏预告时长 [S2]。
- Zacks 等的 4 个实验让观众预测日常活动影片 5 秒后的画面。跨越观众划分的事件边界时，预测表现都更差。被试在看影片，研究没有操纵游戏里的洗牌频率，也没有测期待带来的愉快程度 [S3]。

## 在游戏里

- 《陷阵之志》把虫子推入另一只虫的射线后，弹道和出手顺序仍可查 [拆解:into-the-breach#招牌时刻]。刚才盯着即将挨打的楼，现在要查挡枪的虫会不会先出手。玩家可以核对完再结束回合 [推断]。
- 《潜水员戴夫》一条鱼入箱后若超载，游速就会下降，氧气仍在消耗 [拆解:dave-the-diver#决策结构]。刚还在瞄下一条鱼，现在得看离出口多远。若照这个速度游不回去，就先丢掉低价鱼 [推断]。
- **反例**。《陷阵之志》早期让敌人只瞄机甲，走开就能解围，加难只好堆满危险格 [拆解:into-the-breach#反例]。瞄准线一直在变，玩家却只需重复找空地。加入不会走开的建筑后，移走自己仍得处理那条射线 [推断]。

## 设计杠杆

- **留一件能追踪的东西**。以挡板接球为例，保留球速和反弹规则，让上一击的触球位置改变回弹方向。球一离板，玩家就能从出射角推测它撞墙后会回到哪一侧 [推断]。
- **把消化时间留在能动手的地方**。若人看懂方向却来不及移板，先拉开墙与挡板的距离，给回程留时间。若落点总被击中闪光盖住，先缩短遮挡。延长不可操作的庆祝动画解决不了这两种问题 [推断] [原理:game-feel]。

## 过量与误用

- 每碰墙都随机重抽方向，出射角就失去了预告价值。若考的是临场反应，可保留突变，给变化后的补救留时间。若考的是预判，就把变向规则提前画在墙上 [推断]。
- 让下一球在结算前强行发出，会把准备动作变成不能停手的压力。回合结束应允许停下，再由玩家发球 [推断] [原理:machine-zone]。

## 观测信号

- 选出球路分别偏左、偏右且需要移板的片段。先看正常游玩中撞墙前是否已朝相应落点移动，再用另一些片段停在离板后，让玩家指出预计落点。能指出却没提前动，先查等待是否更稳妥 [推断]。
- 保持回程球速和落点分布相近，对照反弹可预测与撞墙后才定方向的版本。若提前移板只在可预测版更准，支持玩家利用了前一击。若他们仍说只想等这段过去，就撤回「预判带来期待」的判断 [推断]。
- `pacing-curve` 可帮忙挑出节奏变化处回看。动作间隔本身看不出人在准备、等结算还是走神 [推断]。

## 常见误读

- 「连续变化就要不停刷新。」回合制也能让上一步改写下一步。审稿时把前一击换个方向，检查玩家接下来该看的位置、该做的准备是否随之改变 [推断]。
- 「没提前看下一处就是没预判。」熟练者也会留在当前目标上确认动作完成 [S1]。
