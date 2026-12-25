---
{
  "formatVersion": 1,
  "id": "game-feel",
  "aliases": ["打击感", "操作手感", "输入延迟", "镜头预判", "动量", "惯性", "碰撞反馈", "土狼时间", "预输入", "输入缓冲", "操作容错", "边角修正", "擦边吸附"],
  "symptoms": ["没分量", "轻飘飘", "刹不住", "不跟手", "按了没反应", "手感差", "停不下来车", "吞键", "按不出起跳", "跳不起来", "吸错格子", "总差一点点"],
  "title": "反馈与手感",
  "originalTitle": "Game Feel / Juiciness",
  "layer": "experience",
  "evidence": "contested",
  "related": ["cue-hierarchy", "direct-manipulation", "cognitive-load", "curiosity-gap", "self-determination", "productive-failure"],
  "sources": [
    {"id": "S1", "kind": "book", "title": "Swink (2008) Game Feel: A Game Designer's Guide to Virtual Sensation, Chapter 1 Defining Game Feel. CRC Press（课程站托管的第一章）", "url": "http://mycours.es/gamedesign2014/files/2014/10/Game-Feel-Steve-Swink-chapter-1.pdf", "accessed": "2026-12-20"},
    {"id": "S2", "kind": "essay", "title": "Swink (2007) Game Feel: The Secret Ingredient. Gamasutra", "url": "https://www.gamedeveloper.com/design/game-feel-the-secret-ingredient", "accessed": "2026-12-20"},
    {"id": "S3", "kind": "talk", "title": "Jonasson & Purho (2012) Juice It or Lose It. GDC Europe, Independent Games Summit (GDC Vault)", "url": "https://www.gdcvault.com/play/1016487/Juice-It-or-Lose", "accessed": "2026-12-20"},
    {"id": "S4", "kind": "paper", "title": "Juul & Begy (2016) Good Feedback for bad Players? A preliminary Study of 'juicy' Interface feedback. FDG/DiGRA", "url": "https://jesperjuul.net/text/juiciness.pdf", "accessed": "2026-12-20"},
    {"id": "S5", "kind": "paper", "title": "Hicks, Gerling, Dickinson & Vanden Abeele (2019) Juicy Game Design: Understanding the Impact of Visual Embellishments on Player Experience. CHI PLAY（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1145/3311350.3347171", "accessed": "2026-12-20"},
    {"id": "S6", "kind": "paper", "title": "Kao (2020) The effects of juiciness in an action RPG. Entertainment Computing（OpenAlex 摘要）", "url": "https://api.openalex.org/works/doi:10.1016/j.entcom.2020.100359", "accessed": "2026-12-20"},
    {"id": "S7", "kind": "paper", "title": "Kao, Ballou, Gerling, Breitsohl & Deterding (2024) How does Juicy Game Feedback Motivate? Testing Curiosity, Competence, and Effectance. CHI（合著者主页摘要）", "url": "https://nickballou.com/publication/2024-kao-et-al-juicy/", "accessed": "2026-12-20"},
    {"id": "S8", "kind": "essay", "title": "Maddy Thorson · Celeste & Forgiveness", "url": "https://www.maddymakesgames.com/articles/celeste_and_forgiveness/", "accessed": "2026-12-25"},
    {"id": "S9", "kind": "paper", "title": "Pichlmair & Johansen · Designing Game Feel. A Survey（预印本）", "url": "https://arxiv.org/html/2011.09201v1", "accessed": "2026-12-25"}
  ]
}
---

## 定义

手感是「在模拟空间里实时控制虚拟物体，并由润色强调交互」时玩家感到的体验；juiciness 指一次动作触发大量冗余的视听反馈 [S1,S4]。润色指不改变底层模拟、只人为强化交互的效果，如尘土粒子、碰撞声、镜头震动、挤压拉伸 [S1]。

## 机制

- **触发**：输入后立刻有回应，化身在空间里撞上东西，再被粒子、声音、震动放大 [S1]。
- **心理过程**：意图、输入、看到结果、修正，这个循环快到低于意识层，像开车转弯时的微调 [S1]；润色给出轻重软硬的线索，玩家把它们拼成「这个世界的物理」[S1]。
- **感受**：操控本身的审美快感；熟练后化身像身体的延伸，撞墙时说的是「我撞了」[S1]。
- **行为**：没有目标的操控很快变腻；挑战把玩家推向更多动作，手感随技能从笨拙变顺手 [S1]。
- **成立条件**：反馈要绑在「动作→结果」上，并随成功程度分级，才会提升胜任感和好奇；与成败脱钩的放大反而削弱动机 [S7]。

## 证据

- Swink 的定义和原型拆分（输入、响应、情境、润色、隐喻、规则）来自设计实践与案例分析，不是实验结论 [S1,S2]。
- 综述按目的区分运动调校、反馈放大与意图辅助。《蔚蓝》的离台起跳、落地预输入和擦角微移属有意支持操作的开发实例，不是通用容错时长或效果量 [S8,S9]。
- Jonasson 与 Purho 的演讲在台上把一个无聊的游戏逐步加满粒子和欢呼，是示范，不是测试 [S3]。
- Juul 与 Begy 做了机制相同的两版三消，46 人各玩一版：多汁版质量评分略高、得分更低、易用性没有更高，各项差异均不显著 [S4]。
- Hicks 等两项研究（40 人、32 人）：视觉润色稳定提升画面吸引力，只在特定情况下影响胜任感等体验 [S5]。
- Kao 用 3018 人比较无、中、高、极端四档：无和极端两档的游玩时长、体验、内在动机和表现都显著低于中、高两档 [S6]。
- Kao 等预注册实验 1699 人：反馈随成功程度变化提升了所有动机，单纯放大反馈反而降低它们，作者推测放大损害了能动感；好奇是享受最强、也是唯一的游玩时长预测因子 [S7]。
- 「越多汁越好」的朴素版本没有得到支持；有支持的是适量、与成功挂钩、因果看得懂的反馈 [S6,S7]。

## 在游戏里

- [拆解:balatro#反馈与美术签名]：计分不直接出结果，一张牌一个小丑地滚动结算，分数够高计分板着火；被放大的正是「这手为什么这么大」的因果链 [推断]。
- [拆解:merge-watermelon#反馈与美术签名]：每次合成「啪」地喷果汁，多重合并是一串连续爆破音，合成大西瓜时暗屏撒彩带：反馈强度随结果分级 [推断]。
- [拆解:grab-goose#反馈与美术签名]：摇手机「颠锅」让整锅物件物理翻动，只换视角不换解法，是纯粹的身体手感 [推断]。
- [拆解:stardew-valley#反馈与美术签名]：体力见底时每挥一次工具角色就抖动冒汗，手感反馈同时承担资源预警，不用弹框。
- [拆解:vampire-survivors#反馈与美术签名]：满屏弹幕里玩家仍能一眼找到自己；放大的混乱没有盖住「我在哪」这条信息 [推断]。
- [拆解:into-the-breach#反馈与美术签名]：回合制、没有实时控制，按 Swink 的定义不属于完整手感 [S1]；它的爽来自预演清楚的因果，说明「反馈好」不等于「手感好」[推断]。

## 设计杠杆

- **响应映射**：从静止到全速的加速、惯性、按住时长、地面与空中状态的区分，决定「飘」「紧」「硬」[S1,S2]。
- **输入灵敏度**：鼠标式连续输入表达力高也更复杂；二值按钮靠时间、组合和状态的响应也能做出细腻操控，反之高灵敏输入也能被系统压平 [S2]。
- **情境**：物体间距与化身速度的比例给运动以意义；没有可参照的空间，就感觉不到在动 [S1,S2]。
- **帮玩家完成，而非代选**：区分早按、晚按和位置略偏 [S8]。用[边界输入](../../references/combat-feel.md#按了没反应还是替我做主了)试一次本该救回的操作和一次有意反向操作；会改变落点或是否成交的帮助属于规则，不是粒子或声音 [推断]。
- **润色剂量**：从无到适量提升体验，到极端反而下降 [S6]；先做对因果，再加量 [推断]。
- **分级**：反馈强度随结果好坏变化，而不是每次满格 [S7]。
- **润色与模拟一致**：只有声音粒子、没有模拟交互，玩家会感到「看见了幕后」的违和 [S1]。

## 过量与误用

- 冗余反馈分散注意：多汁版三消得分更低（不显著），作者认为符合冗余增加认知负荷的预测 [S4]，见 [原理:cognitive-load]。
- 极端剂量在时长、动机、表现上全面变差 [S6]。
- 与成败无关的「无条件庆祝」削弱能动感 [S7]；用烟花和转轴掩盖空洞的随机开奖，是给可变奖励化妆 [推断]，见 [原理:variable-reinforcement]、[原理:dark-patterns]。
- 大幅镜头震动、高频闪光有晕动和光敏风险，要给关闭或减弱选项 [推断]。

## 观测信号

- 首个核心动作时间和 `action-entropy` 能定位反复尝试的片段；探索、纠错和寻找失灵按键都可能产生这些输入。看动作实际成立几次，另问当时想做什么 [推断]。
- 操作后频繁出现 `idleGaps`，看接着是反复补按、改手还是主动欣赏结果。对齐实际响应和玩家预期后再判断因果是否清楚 [推断]。
- 关掉润色后只掉「好看」评分、不掉胜任感，与研究一致 [S5]。若表现也掉，单独恢复方向、触点或时机线索，排除节奏变化与练习效应 [推断]。
- 「没打击感」不能定位工种。先比命中和挥空；若单打清楚、混战失读，转查 [原理:cue-hierarchy]；若没命中，先对输入和实际判定 [推断]。

## 常见误读

- **「越多汁越好」**：一项动作角色扮演游戏实验中两个极端档位更差 [S6]，不能据此画出通用剂量曲线；另一项实验中单纯放大反馈降低了动机 [S7]。
- **「手感就是特效」**：润色只是三块积木之一，实时控制和模拟空间先决定手感；拿掉动画功能不变，只是更难让人信服 [S1]。
- **「多汁让游戏更好上手」**：直接测试里多汁版的易用性评分没有更高，得分反而更低 [S4]。
- **「多汁的效果已被证实」**：现有研究的样本、类型和操纵方式各不相同，结论互相冲突 [S4,S5,S6,S7]。
