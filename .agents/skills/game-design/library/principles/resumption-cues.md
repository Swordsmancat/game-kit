---
{
  "formatVersion": 1,
  "id": "resumption-cues",
  "title": "中断后找回目标与重读局面",
  "originalTitle": "Task Resumption, Contextual Cues and Reconstruction",
  "layer": "craft",
  "evidence": "moderate",
  "aliases": ["桌面陪伴", "低注意力", "桌面伴侣", "切回来", "挂机回来", "离线回来", "失焦返回", "中断恢复", "恢复上下文"],
  "symptoms": ["回来就忘了", "忘了刚才", "接不上", "一回来就", "不知道刚才发生了什么", "不敢离开", "必须盯着", "得一直盯着"],
  "related": ["open-loops", "cognitive-load", "self-set-goals"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Hodgetts & Jones (2006). Contextual cues aid recovery from interruption: the role of associative activation. J Exp Psychol Learn Mem Cogn", "url": "https://pubmed.ncbi.nlm.nih.gov/16938050/", "accessed": "2026-12-25"},
    {"id": "S2", "kind": "paper", "title": "Labonté & Vachon (2021). Resuming a Dynamic Task Following Increasingly Long Interruptions: The Role of Working Memory and Reconstruction. Frontiers in Psychology", "url": "https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2021.659451/full", "accessed": "2026-12-25"},
    {"id": "S3", "kind": "paper", "title": "Altmann & Trafton (2007). Timecourse of recovery from task interruption: data and a model. Psychonomic Bulletin & Review", "url": "https://pubmed.ncbi.nlm.nih.gov/18229478/", "accessed": "2026-12-25"}
  ]
}
---

## 定义

中断后，情境线索能帮助提取被搁置的目标；任务仍在变化时，还要根据当前环境重建局面 [S1,S2]。

## 机制

- 离开前打算把手艺人派往缺料的染坊。回来还能认出那块靛蓝招牌，想起自己在等什么。若店铺已按产量自动重排，按旧位置点下去就可能选错 [推断]。
- 人能认出染坊，缺料却可能早被商队解决。要看此刻门前是空筐、正在卸货，还是成品堵门，才能决定继续、改派或安心搁置。记对了旧计划也可能做错下一手 [推断]。

## 证据

- Hodgetts 与 Jones 在伦敦塔问题实验中发现，中断前有机会准备可缩短恢复用时；改变此前用于记忆的视觉线索会妨碍提取。这不是要求玩家先填一张离开计划 [S1]。
- Labonté 与 Vachon 的动态追踪任务分析了 110 人。目标在遮挡期间持续移动；工作记忆容量与恢复后的准确度有关，视觉搜索能力与更快恢复的关系在 15、30 秒条件下得到支持，5 秒条件的整体回归模型不显著。这是个体差异研究，不是对提示样式的操纵 [S2]。
- Altmann 与 Trafton 采样超过 13,000 次中断，恢复后的前 10 次响应仍在逐渐加快。次数不是人数；这些研究没有给出商业游戏的合格秒数，也没测喜欢或留存 [S3,S1,S2]。

## 在游戏里

- [拆解:into-the-breach#核心玩具] 推开威胁建筑的敌人后，弹道预览跟着变。若此刻暂停，回来可从当前射线核对那栋楼还需不需要救，不必重演刚才所有步骤 [推断]。
- [拆解:dave-the-diver#规则交互] 芥末见底会断餐，受训员工能代补。若从别的工作转回厨房，旧的缺料警报不能代替此刻的存量和员工动作 [推断]。
- **反例**：[拆解:slay-the-spire#规则交互] 符文圆顶以失去意图信息换取能量。恢复时可以保留已公开的行动记录，不应补回玩家用来交换的隐藏信息 [推断]。

## 设计杠杆

- **先保身份，再更新状态**。镜头跟回同一条船，保留原来的旗号。货已送达就让空船归航，未送达则保留货和阻塞原因。不能只回放一段「出发了」的旧消息 [推断]。
- **给恢复留一个不用出手的答案**。让暂时排队与永久失去去处有所区别。旁观的人可以继续看船走，不强制看报告、收奖励或确认已读。详见[桌面陪伴](../../references/economy-monetization.md#桌面陪伴) [推断]。

## 过量与误用

- 提供能查回的事实，不替人选择目标。把所有历史事件依次弹一遍会延迟接手，把之前想做的事设成强制任务会妨碍改主意 [推断]。
- 若离开期间会真的丢货，先查这个代价是否符合承诺。把倒计时做得更醒目，解决不了「不敢离开」 [推断]。

## 观测信号

- 对照连续看与中间没看的同一段。先给状态未变的局面，再给目标没变但问题已经自行解决的局面。观察首次查找、实际处置和随后是否撤销。两边都找错，先查常态可读性；只在状态变化时照做旧计划，查变化是否留下痕迹 [推断]。
- 首击更快却误派更多，撤回「恢复更好」。`idleGaps` 只说明缺少输入；知道不用动、没发现异常、暂时没空和纯观赏都可能留下相同记录。原因需在[无提示试玩](../../references/playtesting-critique.md#无提示试玩)中另查 [推断]。

## 常见误读

- 「会回来」见 [原理:open-loops]；「回来能接上」看恢复；「愿意继续」还得问当时的打算。用户切回某个窗口，不等于已经开始看游戏 [推断]。
