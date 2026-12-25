---
{
  "formatVersion": 1,
  "id": "rule-discovery",
  "aliases": ["规律发现", "试探规则", "验证猜想", "反例教学", "知识门槛", "非线性关卡", "知识驱动", "线索顺序", "乱序探索"],
  "symptoms": ["看不出规律", "靠蒙", "靠猜", "背答案", "照攻略", "只会照着", "瞎试"],
  "title": "发现规律、预测与验证",
  "originalTitle": "Hypothesis Discrimination and Diagnostic Intervention",
  "layer": "craft",
  "evidence": "moderate",
  "related": ["mastery-learning", "curiosity-gap", "productive-failure"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Siegel et al. (2021) Children’s exploratory play tracks the discriminability of hypotheses. Nature Communications", "url": "https://www.nature.com/articles/s41467-021-23431-2", "accessed": "2026-12-21"},
    {"id": "S2", "kind": "paper", "title": "Moeller, Sodian & Sobel (2022) Developmental Trajectories in Diagnostic Reasoning: Understanding Data Are Confounded Develops Independently of Choosing Informative Interventions to Resolve Confounded Data. Frontiers in Psychology", "url": "https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2022.800226/full", "accessed": "2026-12-21"}
  ]
}
---

## 定义

当几种解释都符合眼前现象时，能让它们预言不同结果的试探，才有助于区分这些解释 [S1,S2]。

## 机制

- 踩蓝三角，门开了。玩家猜「看颜色」或「看形状」。再踩蓝三角，两种猜法都押开门 [推断]。
- 换踩蓝方块，前者押开，后者押关。门开了，玩家有理由放弃「只看形状」，但还没排除「什么都能开」 [推断]。
- 下一扇门前，玩家绕过近处的红三角去踩远处的蓝圆。能事先押中哪块无效，再主动选对另一块，才更有把握说自己摸到了规律 [推断]。

## 证据

- Siegel 等的 7 项实验共纳入 160 名儿童。首项实验里，两盒摇出的声音相同，16 人中有 81.2% 选择了备选物更容易凭声音排除的盒子。后续实验中，越难分辨，儿童探索得越久 [S1]。
- Moeller 等的积木点灯任务中，57 名儿童面对两个变量时，46% 两次都选对了检验方法，只有 16% 两次都选对且理由相关。识别证据不足与选择有效试探可以分开发展 [S2]。
- 两项研究分别考察辨别线索与选择干预，均未检验电子游戏中的掌握感或乐趣 [S1,S2]。

## 在游戏里

- [拆解:baba-is-you#规则交互] 拆散 WALL IS STOP，墙还在却能穿过。保留墙的外观，只改句子，正好能检验「墙天生挡路」 [推断]。
- [拆解:baba-is-you#反例] 早期构想里冰默认会化。若沿用这版，拿掉一句话后还得猜冰自带什么，空白处也藏着规则 [推断]。
- [拆解:into-the-breach#规则交互] 烟里的敌虫不能攻击。让己方机甲也站进烟里，就能区分「只封敌人」与「封住格内的单位」 [推断]。

## 设计杠杆

- **给一次能分出对错的操作**。先写下最像真的错误解释。若关内全是蓝三角和红方块，就把一块换成蓝方块，允许踩错后退回 [推断]。
- **把检验留给玩家**。门响和门闩移动紧跟踩踏。下一间换位置、撤去指路光，保留同样的门闩反馈，观察玩家能否主动开门或避开机关 [推断]。
- **从中间进入**。列出能引出另一处试探的证据和允许进入的实际条件。先看结果再找原因，或沿一条线跳过另一条，规律仍应自洽。别用读完日志强行保证玩家得出结论。见[通路与推断](../../references/level-onboarding.md#非线性关卡通路与推断分开走) [推断]。

## 过量与误用

- 解谜可以藏答案。若每次试踩都重抽机关条件，前一次结果就失去比较价值。概率规则则需让人有机会在相同条件下多试，单次落空不足以推翻猜想 [推断]。
- 每步都要求口述再操作会提示玩家开始找规律。先观察自然选择，把追问留在单独的试玩环节 [推断]。

## 观测信号

- 分开记第一次碰巧开门、同局重试时只换了哪个条件、换布局后首次选择及开门前的预测。能准确指向会动的门闩，也算行为证据 [推断]。
- 若重试更快，换位后却仍直奔原坐标，或升级后踩什么都能开，就撤回「掌握了颜色规则」的判断。`skill-gap` 也可能来自走位熟练 [推断]。

## 常见误读

- **「反复试说明喜欢探索」**。难辨的证据也会延长探索 [S1]。这里看玩家能否用结果改下一次预测，学习进步何时带来乐趣见 [原理:mastery-learning] [推断]。
