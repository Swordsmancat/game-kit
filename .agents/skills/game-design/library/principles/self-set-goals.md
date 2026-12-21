---
{
  "formatVersion": 1,
  "id": "self-set-goals",
  "aliases": ["自发目标", "自定目标", "自由创作", "自由创造", "个人痕迹", "自由表达", "收手", "无胜负", "无任务", "任务撤掉", "取消目标", "没有奖励", "自己的喜好", "满意离开", "主动结束", "自由建造", "自己想做"],
  "symptoms": ["没任务", "没有任务", "去掉任务", "取消任务", "撤掉任务", "不用做任务", "没有目标", "不给目标", "自己定", "自己决定", "不知道玩什么", "不知道干什么"],
  "title": "自发目标与多重欲望",
  "originalTitle": "Goal Generation, Self-Concordance and Intergoal Facilitation",
  "layer": "need",
  "evidence": "moderate",
  "related": ["self-determination", "motivation-diversity", "intrinsic-motivation"],
  "sources": [
    {"id": "S1", "kind": "paper", "title": "Todd et al. (2025) Novel Goal Creation and Evaluation in Open-Ended Games. CogSci", "url": "https://guydavidson.me/files/minecraft_goal_generation.pdf", "accessed": "2026-12-21"},
    {"id": "S2", "kind": "paper", "title": "Sheldon & Elliot (1999) Goal striving, need satisfaction, and longitudinal well-being: the self-concordance model. Journal of Personality and Social Psychology", "url": "https://pubmed.ncbi.nlm.nih.gov/10101878/", "accessed": "2026-12-21"},
    {"id": "S3", "kind": "paper", "title": "Riediger & Freund (2004) Interference and facilitation among personal goals: differential associations with subjective well-being and persistent goal pursuit. Personality and Social Psychology Bulletin", "url": "https://pubmed.ncbi.nlm.nih.gov/15536236/", "accessed": "2026-12-21"},
    {"id": "S4", "kind": "paper", "title": "Smith et al. (2011) Goal striving, coping, and well-being: a prospective investigation of the self-concordance model in sport. Journal of Sport & Exercise Psychology", "url": "https://pubmed.ncbi.nlm.nih.gov/21451174/", "accessed": "2026-12-21"}
  ]
}
---

## 定义

自发目标是玩家自己提出的「这回我想做到什么」，同一个人的几个目标既能争用时间，也能互相帮助 [S1,S3]。

## 机制

- **想到一件自己的事**。看见山崖和水面，玩家能把熟悉的跳跃和落水拼成「从山顶一跃入水」[S1]。即使早已知道落水会怎样，亲手跳成仍可能值得绕路 [推断]。
- **给它留位置**。目标与个人兴趣、价值越吻合，持续投入往往越多 [S2]。原本只想赶路的人也可能先找起跳点，试过之后自行决定再跳一次还是继续赶路 [推断]。这里追踪同一个人怎样改计划，跨人群的偏好见 [原理:motivation-diversity]。

## 证据

- Todd 等请 50 人看《我的世界》材料后拟定短目标并改写。没有一类覆盖超过 30% 的目标。另有 107 人评价部分目标，研究测到的是受邀构思与预期乐趣，没测自由游玩时主动绕路的比例 [S1]。
- Sheldon 与 Elliot 的模型得到 3 组纵向数据支持。Smith 等追踪 97 名英国运动员，也发现赛季初的自主理由与季中努力相关，后者预测季末达成。两项研究测的是追求理由，不能据此断言自己出题就更投入 [S2,S4]。
- Riediger 与 Freund 的 3 项研究区分了目标间的促进和干扰。促进与投入正相关，干扰与幸福感负相关。日常目标研究没有给出游戏里该让玩家多为难的数值 [S3]。

## 在游戏里

- 《星露谷物语》雨天免浇水，河里又有雨天才出现的鲶鱼。下矿带回的材料能造洒水器 [拆解:stardew-valley#规则交互]。想把清晨都留给钓鱼的人，今天可能忍住不去河边，先下矿替以后的自己腾时间 [推断]。
- 《潜水员戴夫》能用网捕或麻醉活捉，也能用鱼叉快速备货。超载会拖慢回程 [拆解:dave-the-diver#决策结构]。备齐晚餐后，玩家可以给自己加一条「今天只带活捉的鱼回去」，氧气吃紧时也能作罢。若只为多拿鱼肉，同样的换枪动作就不能证明这个目标存在 [推断]。
- **反例**。《Harvest Moon: The Lost Valley》取消村镇中心，商人到家门口，推进剧情还得等角色来访 [拆解:stardew-valley#反例]。在这段流程里，出门顺访某人的机会消失了。单把等待缩短也恢复不了这个绕路理由 [推断]。

## 设计杠杆

- **把愿望放在路上**。例如让沿河送货的人看见桥洞倒映在水里，船过会划破倒影。想拍到完整圆拱的人可以提前收桨靠岸，赶时间的人可以直接穿过。照片能留下，送货照常完成，先别发拍照任务 [推断]。
- **允许改主意**。给靠岸处留回主航道的缺口。若停船总会超时，就把泊位挪近，若满速直行也会自动拍好，就把取景角度交还给玩家 [推断]。
- **给作品一个能留下的停点**。让玩家自己决定何时收笔、保存这版，仍可撤回最后一笔。对照两种起笔方向留下的边界和留白。若保存时自动补齐成同一张图，就丢了选择。若玩家只想看预先编排的演出，则先查是否方便回看，不强塞创作任务 [推断] [原理:direct-manipulation]。

## 过量与误用

- 限时竞速可以只求更快。强制拍齐沿岸景点才能完赛，会挤掉练走线的时间。再把漏拍做成付费补签，个人纪念就成了损失压力 [推断] [原理:dark-patterns]。

## 观测信号

- 先让人自由跑完，再对照转向前后的录像问「当时打算做什么，怎样才算做到了，后来为什么走了？」分开记没看见、想做但来不及、觉得不值得和主动尝试。先问想不想拍照会替人出题 [推断]。
- 保留取景和相册，撤掉额外积分。若看见倒影的人只在有积分时停船，且只说为了得分，就撤回「想留纪念带来绕路」的判断。`dominant-option` 可查模拟策略是否总走同一路，无法判定玩家的理由 [推断]。

## 常见误读

- 「自己接的任务就是自发目标。」自拟描述谁出了题，自主描述为什么愿意做。别人出的题也能真心喜欢，自己立的目标也可能只是怕落后 [S2] [原理:self-determination]。
- 「欲望越多，冲突越强越好。」还要找能兼顾两件事的动作，例如为了以后多钓鱼而先造洒水器 [S3] [推断]。
