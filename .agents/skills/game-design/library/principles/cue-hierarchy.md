---
{
  "formatVersion": 1,
  "id": "cue-hierarchy",
  "title": "同屏反馈的主次与遮蔽",
  "originalTitle": "Cue Hierarchy and Masking",
  "layer": "craft",
  "evidence": "practitioner",
  "aliases": ["视觉可读性", "视觉噪声", "反馈层级", "主识别轮廓", "同屏辨识", "特效主次", "动态混音", "声音遮蔽", "同类声聚合", "声音优先级", "替代线索", "视听编排", "听觉疲劳", "单声道"],
  "symptoms": ["太花了", "特效抢戏", "特效挡住", "找不到自己", "看不清前摇", "分不清敌我", "看不见预警", "听不清警报", "警报被盖住", "听不见提示音", "静音就不会玩", "换皮认不出", "声音糊成一团", "听久了烦", "听久了想关掉"],
  "related": ["game-feel", "cognitive-load", "resumption-cues"],
  "sources": [
    {"id":"S1","kind":"essay","title":"Riot Games · Clarity in League (2021)","url":"https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/","accessed":"2026-12-25"},
    {"id":"S2","kind":"essay","title":"Wube · Friday Facts #396 — Sound improvements in 2.0 (2024)","url":"https://factorio.com/blog/post/fff-396","accessed":"2026-12-25"},
    {"id":"S3","kind":"paper","title":"Wan & Sarter (2024) Attention Limitations in the Detection and Identification of Alarms in Close Temporal Proximity. Human Factors（摘要）","url":"https://pubmed.ncbi.nlm.nih.gov/35012376/","accessed":"2026-12-25"},
    {"id":"S4","kind":"standard","title":"Xbox Accessibility Guideline 103 · Additional cues","url":"https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-103-additional-cues","accessed":"2026-12-25"}
  ]
}
---

## 定义

反馈主次是让最影响眼下行动的信息在其他事件中仍可辨认、来得及用；遮蔽是相近信号妨碍发现或辨认彼此 [S1,S3]。

## 机制

- 收获与故障撞在一起。玩家可能没察觉故障，也可能听出警报却认错机器，还可能认对时已错过停机。三种失败的画面结局可以完全一样 [推断]。
- 重复的动势和声音能传达忙碌。让它们暂时绕开出险位置、收短尾音，把紧急变化绑回具体对象；处理完再让收获成为主角。优先级跟下一手走，不给事件种类排永久座次 [推断]。

## 证据

- Wan 与 Sarter 的两项多任务模拟中，参与者管理无人机配送并回应视听警报。相近警报在同一及不同感官间均出现遮蔽，数量增加时影响加重，尤其在同时发生时。摘要未给通用间隔或游戏效应量 [S3]。
- Riot 讨论同一角色和不同角色之间的层级、换装识别及边界误导；Wube 区分动作短声、重复音聚合和播放资源优先级。是设计实践，不是比较哪种混音最受欢迎的实验 [S1,S2]。
- Xbox 建议关键内容跨感官表达，颜色之外另有形状等依据。它描述要补什么，不证明某次实现已被玩家识别 [S4]。

## 在游戏里

- [拆解:vampire-survivors#反馈与美术签名] 与 [拆解:vampire-survivors#反例]：都可以满屏爆炸。先问玩家还能否找到自己、知道是否存活，再决定减什么，而非把拥挤本身判错 [推断]。
- [拆解:into-the-breach#反馈与美术签名] 用不同线形区分弹道。若为了减噪把线合成同一种，玩家反而难判断挡在哪儿。这里缺的是区别，不是冲击力 [推断]。
- [拆解:stardew-valley#反馈与美术签名] 工具动作伴随冒汗预警。试把收成动效移过头顶，再移开；即使同一条体力栏还在，也要核对临近下一挥时的局部线索 [推断]。

## 设计杠杆

- 先用会改变操作的两种状态对照，写出对象、方向、何时还来得及。换皮保住主轮廓和方向，效果边界不能暗示并不存在的可躲空间 [S1]。
- 同一事件的替代通道应表达同一件事。左右两边都能失火时，视觉给出源头，声音除了方位还可分材质；混成单声道再试。不同事件不因多了通道就能同时抢前景 [S3,S4]。
- 比较同一段的[出货与出险](../../references/art-motion-audio.md#忙场里的声音调度)。只换遮挡层、只换声音、只换受理规则，分别回答看得见、听得出、做得到 [推断]。

## 过量与误用

同类声合并若吞掉了另一个需要单独处理的对象，或让弱化一直不解除，就把信息一起丢了。两处危险都必须处理时保留两处来源；无法兼顾时先问是否本来就要玩家取舍 [推断]。

能识别却[听久了想关掉](../../references/art-motion-audio.md#一声很好听开着半天却想关掉)是另一个问题。分别改同时发声数与整段重复频率，再查调低日常声后还能否保住所需的反馈；不能凭静音操作推断疲劳 [推断]。

## 观测信号

- 对照仅有奖励、仅有险情、两者相撞和左右互换。分别看无险时的误停、有险时的漏停、选错边和正确但过迟。若选对却总晚，先复查开放时刻、设备延迟和输入资格 [推断]。
- 日志能核对发声请求、实收操作与结果，不能回答人听见了什么。先观察再追问依据；重放同一边可以背答案，不能算首次辨认。撤掉嫌疑层仍错时，重查形状含义、教学与真实规则 [推断]。

## 常见误读

「画图标又写字就跨感官了。」两者仍依赖视觉。「再响点就行。」若声音根本没分到播放资源，调音量不会让它出现 [S2,S4]。
