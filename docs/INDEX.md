# 进行中的方案

| 范围 | 方案 | 当前状态 | 下一步 |
| --- | --- | --- | --- |
| 框架与创作技能 | [把模糊反馈接入 game-kit](plans/game-design-judgment.md#把模糊反馈接入-game-kit) · [直接可用的问法](plans/game-design-judgment.md#说不清哪里不对时怎么和-ai-协作) | 三批已获准实施，反馈手册已接入 | 补仓外记忆读写，检查不同回答和真实返修结果。 |
| 框架美术判断 | [两批实施与验证](plans/pixel-world-trees.md#两批实施与验证) · [星图匿名对照](../test-results/art-judgment/20261231-151519/index.html) | 前两批已实施。夜雨题主动检索，星图两稿均通过操作与像素核验 | 保持匿名，待人工比较是否值得保留。跨场景画法复用另议。 |
| 框架本地出图 | [日井驿站本轮验收](plans/rtx5060ti-local-art-stack-review.md#本轮用户验收) | 用户只认可 FLUX 3 原版车站背景。其余背景、角色、道具和动作样张均未通过 | 保留该背景作参考。若继续评估，先检查不同场景下的背景质量是否稳定。 |
| 框架与创作技能 | [逆猎首潮与动态场景复用](plans/pixel-world-trees.md#逆猎首潮与动态场景复用) · [SDK 0.6.0 与逆猎交接](plans/pixel-world-trees.md#sdk-060-与逆猎交接) · [上次同步](plans/riverbend-framework-review.md#本机发行与逆猎同步) · [三批升级实证](plans/riverbend-framework-review.md#三批升级的实测结果) · [商业设计与数值转化](plans/riverbend-framework-review.md#拿到商业游戏的设计和数值以后) · [玩法与美术判断](plans/riverbend-framework-review.md#框架落地与验证) · [像素场景选型](plans/riverbend-framework-review.md#像素场景选型与接入核对) | 《逆猎》已装 0.6.0，沿用原画法。动态水位和自建植被复用建议待决定。《雪线印坊》两组作品已封存 | 先复验首潮穿洞与退潮，再评估分层接入。获准后比较初见偏好与返修保留项，换题复验创作效果。《逆猎》选牌时机研究另行接入。 |
| 框架批量制作 | [AI 批量制作的五层建议复核](plans/framework-distillation.md#ai-批量制作的五层建议复核) | 静态评估完成，未决定实施。优先验证第二批玩法差异与事前改动要求 | 用河图旧解选关、隔离商店错价与漏改对照，先复用已有判卷。 |
| 商业独游框架 | [第四批验收](plans/commercial-slice.md#第四批框架验收) · [使用与交接](PLAY_EVIDENCE.md#给下一位制作者的诊断交接) · [游戏侧交接](plans/commercial-slice.md#给神骸军团游戏侧-ai-的交接) | **四批框架验收完成**。呈现条件、投入收益、诊断交接和投影采样已落地；第一、三批曾在深谷回用 | 游戏接入和复测归游戏侧 AI；分段资源待独立需求，成品随实际发行另验。 |
| 框架工作流 | [三套游戏开发工作流的增量价值](plans/gamedev-workflow-distillation.md) | **蒸馏已落地**。共享控件、录制资源身份、按需诊断均已接入，不改游戏 | 正式静态包仍需项目自己的发行验收。 |
| 框架技能分工与像素验收 | [像素美术验收与 `game-design` 分工复核](plans/skill-architecture-and-pixel-art-review.md) | **框架修复已验证，HUD 建议已复核**。独立字体样张与实际控件接入分开验收 | 共享控件验收完成后，仍需项目从正常入口单独接入字库与主题。 |
| 框架像素 UI 与技能门禁 | [去 Web/AI 味像素 UI 框架底座、门禁与技能闭环升级方案](plans/anti-web-pixel-ui-foundation.md) | **框架与技能层已落地验收**（480 项单测 + 3 项 E2E + Edge/CDP `ui:audit` + `verify:pixel-font` 全过） | 已同步至 `E:\myupgame`（v0.1.1）并实测通过 `gk:audit-ui` 0 违规。 |
| 框架与 `game-design` 技能 | [AI 玩法 80 分根因复盘与框架重构方案](plans/gameplay-80-framework-redesign.md) | **已收口融合**：构思改写（「排除默认 + 换一条关系 + 三代做深」）+ 7 维底线门禁 + 对抗式偷懒赢法搜索（`analyzeLazyWinProbe`）+ 真人认可样本校准全部落地 | 通过 `sdk:init` 在框架外部独立仓库启动正式商业项目实战检验。 |
| 框架与 `game-design` 技能 | [军团 · 从发现沉城到带走沉城](plans/game-design-judgment.md#从发现沉城到带走沉城) · [B 的诊断](plans/game-design-judgment.md#跳过战斗以后还剩什么) | **六种探索乐趣都保留**。世界、能力、极限、遭遇、征服与收获已写入同一段纸面远征，未定模式。 | 看玩家知道钟的用途后还想拿它做什么。驮运是举例，成长与存档范围未定。 |
| 框架评测与模拟试玩 | [《灵境饲兽》反馈复测](plans/persona-playtest-panel.md#从试玩反馈到改版与复测) · [分档实测](plans/persona-playtest-panel.md#分档与框架验收) · [使用说明](PLAY_EVIDENCE.md#选择日常复测或里程碑) | 九项框架优化已验收。低思考档未显示稳定加速；优先脚本和小范围复测 | 游戏改动待授权；分别验证空台入口、首购按钮及既有陪伴体验。 |

## 相关入口

- [经典游戏技术文章四批实施与验收](plans/curated-articles-absorption.md#四批实施与验收)已完成框架回归，含[战斗改时序与转场](../test-results/pixel-combat/index.html)、[河图选关](../.agents/skills/game-design/examples/lantern-bend.html)、[反击之前](../test-results/balance-duel/index.html)、[雪窑换色](../test-results/art-layers/index.html)与[运动审片](../test-results/art-stability/index.html)。下一次实际制作用新内容核实返修工时和玩家辨识。

- [二十条游戏机制的取舍](plans/game-craft-distillation.md#二十条游戏机制的取舍)已接入 `game-design`。[机制冲突](../.agents/skills/game-design/references/playtesting-critique.md#机制放在一起以后) · [失败后再练](../.agents/skills/game-design/references/playtesting-critique.md#再练刚才那一步) · [练习与验收](plans/game-craft-distillation.md#验证结果与边界)。已知问法召回改善，四道改稿题两版首选一致。实际项目效果需结合具体作品判断。

- [二维像素美术三批升级](plans/agent-sprite-forge.md#框架升级)已随本机 SDK 0.5.0 发行。[双场景性能优化](plans/agent-sprite-forge.md#双场景显示性能)开局绘制从每帧 29 次降至 5 次，暂停归零，默认 Edge 仍约 32 次回调每秒。[雪窑与潮钟](../test-results/pixel-combat/index.html) · [仓外使用与重建](../tools/asset-pipelines/README.md#双场景战斗与-sdk)。游戏发行前在直连显示器和目标手机复测呈现帧时间与长时切场。

- [像素游戏选型](FRAMEWORK.md#渲染与资产方向)沿用[确认的两套方案](plans/ember-creek.md#第八批的框架复用范围)。新作或整体升级按[同镜头操作](../.agents/skills/pixel-art/references/pixel-world.md#在同一处比较)比较现有画法、Pixel Stage 与 Pixel World。用 [pixel:inspect](FRAMEWORK.md#核对游戏实际用到的渲染能力)分查本地包、入口和画布。

- [Pixel World 整景渲染实验](plans/retro-diffusion-workflow-integration.md#第二十三批跨帧轮廓与明暗形状)止于第二十三批。用户对比后认为画面改善有限，性能成本过高。保留框架原画法和实验对照。森林池塘「原版」采用第八批高清布景。[第八批和第十二批高清性能对比](plans/retro-diffusion-workflow-integration.md#第八批和第十二批高清性能对比)已补测。另见[晴坡复盘](plans/pixel-world-trees.md#为什么晴坡这次变化更明显)。

- [水磨坊画法接入框架](plans/pixel-world-trees.md#水磨坊画法接入框架)已随[本机 SDK 0.6.0](../.local/sdk-releases/0.6.0/manifest.json)发布。[新磨坊](../test-results/pixel-mill/index.html)默认用第 6 档，其他场景[按需启用](../packages/plugin-pixel-world/README.md#画法与拨水)。[仓外候选包验收](../test-results/pixel-landscape/verification.json)通过。

- [Pixel World 第八批通用化](plans/ember-creek.md#第八批的框架复用范围)已纳入[本地 SDK 0.5.0](plans/riverbend-framework-review.md#sdk-050-与逆猎同步)，已同步《逆猎》开发环境。[水磨坊](../packages/plugin-pixel-world/README.md#搭建新场景)可独立试景。森林池塘和调色台新建高清池塘暂用第八批，保留第十二批、归火和旧配方。按[制作与验收](../.agents/skills/pixel-art/references/pixel-world.md)在目标设备复测。
- [林间归火 · 独立试作](plans/ember-creek.md#v3--林间归火)与[原片分析](plans/retro-diffusion-workflow-integration.md#林地与营火的像素光影参考)保留原始实机证据。框架选用方式见 [Pixel World 使用说明](../packages/plugin-pixel-world/README.md#林间归火)。

- [第七批临水提灯和选窗提示](plans/retro-diffusion-workflow-integration.md#第七批让灯影跟着提灯走)已接入并集中验收。[森林池塘](../packages/plugin-pixel-world/README.md#森林池塘与湿石) · [定镜受光提示](../tools/asset-pipelines/README.md#在整景里改一扇窗)。下次制作可直接按单灯或接收面选稿，具体设备预算留给采用该画法的项目。

- [第六批整景局部改稿与实时灯光](plans/retro-diffusion-workflow-integration.md#第六批整景局部改稿与实时灯光)已接入并集中验收。[Pixel B 改窗与复用](../tools/asset-pipelines/README.md#在整景里改一扇窗) · [Pixel World 单灯调整](../packages/plugin-pixel-world/README.md#可选单灯调整)。运河分天气暖色倒影需要配套 Pixel Stage。

- [第五批固定机位场景制作与局部返修](plans/retro-diffusion-workflow-integration.md#第五批从新场景起稿到局部返修)已接入。桥头移灯、保护、同刻重载和恢复通过。下一幅实际场景可从[项目源与改稿用法](../tools/asset-pipelines/README.md#从项目源搭景和返修)开始，游戏侧沿用原有运行时分层。

- [《灵境饲兽》实战复盘](plans/session-0c92afcb-framework-audit.md#四项优化的交付与证据)与[角色改稿和同屏验收](plans/session-0c92afcb-framework-audit.md#概念图原生改稿与同屏验收)已交付。[既有精灵改版](../tools/asset-pipelines/README.md#既有像素精灵改版) · [概念图、局部修色、重绘与游戏预览](../tools/asset-pipelines/README.md#概念图转原生像素角色) · [青龙、朱雀对照](plans/session-0c92afcb-framework-audit.md#青龙与朱雀的同图对照)。推荐先审 34 高候选，尚未选稿或替换游戏资源。原双版本打包测试超时，发行另验。

- [第四批固定机位动态像素场景](plans/retro-diffusion-workflow-integration.md#固定机位动态场景接入判断)已接入。[Pixel B 分层导出、调色台和 Pixel Stage 用法](../tools/asset-pipelines/README.md#固定机位动态场景) · [庭院与桥头验收](../test-results/pixel-environment/paired/verification.json) · [仓外候选包复验](../test-results/pixel-environment/isolated/verification.json)。旧画法保持默认。具体游戏在目标设备复测，SDK 发布与自由转镜另行决定。

- [框架自我蒸馏 P0–P4](plans/framework-distillation.md#本轮执行记录)已完成。[兼容建项](plans/external-game-consumption.md#日常多项目协同命令速查) · [逐对象与抽查](AI_GAME_TOOLS.md#哪个对象确实验过) · [返工反证](../.agents/skills/game-design/references/evidence-anchors.md#返工时先找能让自己改判的证据)。独立试包和改稿回退已验证，正式发版与商业游戏采用分别决定。

- [框架机制蒸馏：四批交付与验收](plans/framework-distillation.md#四批交付结果)已完成。[反查、项目验收、资产、SDK 和成品用法](plans/framework-distillation.md#使用与验收边界) · [三组定位对照](plans/framework-distillation.md#从症状定位三组对照)。旧报价题能区分存档与新默认，不要求先读取完整报告。商业游戏的接入、版本兼容和发行放行仍按项目确认。

- [直接开发中的定位和验收](plans/semantic-selectors.md#直接开发中的定位和验收)已完成。[按名称找对象](AI_GAME_TOOLS.md#按名称找对象) · [工作区和单项验收](AI_GAME_TOOLS.md#直接编辑后验收) · [九对实操](plans/semantic-selectors.md#不预告文件名的九对操作)。直接编辑后可一次按差异验收。先用 `find` 仅 4 对更快，保留为按需查询。
- [《河湾初猎》验收与调参对照](plans/semantic-selectors.md#河湾初猎接入后的优化建议)已完成。三项旧漏检均已拦截。[按阶段核账与排错](AI_GAME_TOOLS.md#必验阶段回放偏差与调参对照) · [保存证据](AI_GAME_TOOLS.md#保存并复查一次验收)。下一次调参优先用新种子复查逐流的目标分歧。

- [直接验收、工具发现与复杂改稿对照](plans/semantic-selectors.md#直接验收工具发现与复杂改稿对照)三项已实施。[使用指南](AI_GAME_TOOLS.md#直接编辑后验收) · [五题实操](plans/semantic-selectors.md#复杂改稿的三轮实操)。已知文件和目标时直接编辑在 15 对中均更快。需要版本批准或撤销回执时保留内容工具。

- [第三批「夜行手记」已正式接入](plans/retro-diffusion-workflow-integration.md#第三批正式接入)：[独立橱窗、打烊与街景合成](../tools/asset-pipelines/README.md#末班灯街橱窗门灯与整店打烊) · [枝叶让路和加宽副环](../packages/plugin-pixel-world/README.md#可选画法林下追光)。旧配方与游戏默认画法不变，项目按需启用。

- [降低 AI 内容改版成本](plans/semantic-selectors.md#降低-ai-内容改版成本)六项已交付。[工具用法](AI_GAME_TOOLS.md#项目内容创作) · [三轮配对](plans/semantic-selectors.md#三轮独立配对) · [增量复验](plans/semantic-selectors.md#增量复验与计时) · [八道复杂题](plans/semantic-selectors.md#第二批复杂题)。同题五项合计调用中位数从 30 降至 25，实际内容命令增至 25 条。后续优化优先测浏览器启动与页面操作。

- [AI 项目创作与改版验收](plans/semantic-selectors.md#ai-项目创作与改版验收)六项已落地。[内容工具](AI_GAME_TOOLS.md#项目内容创作)、[六题基准](../scripts/authoring-bench/README.md)和[实机对照](PLAY_EVIDENCE.md#正式内容改动的实机对照)可复用。两组各 6 份答卷首次通过，未证实效率优势。

- [语义动作编译器](plans/semantic-selectors.md#语义动作编译器)的六项能力已实现并通过定向验收。[接入与使用](../packages/plugin-selector/README.md#语义动作与可复用指令)包含当前会话选取、只读预览、显式提交、逐目标数值调整和[参数化组合示例](../packages/plugin-selector/examples/rail-combo.json)。

- [语义选择的六项扩展](plans/semantic-selectors.md#语义约束上下文操作与空间关系)已实现。支持原文约束定位、歧义澄清、条件组合、上下文引用、受控编辑和二维空间查询。[连续指令与地图编辑](../packages/plugin-selector/README.md#连续指令与地图编辑)包含 CLI 与 MCP 操作说明。
- [AI 语义生成](plans/semantic-selectors.md#ai-语义生成)已接入 CLI、MCP 与《折轨破阵》开发适配器。[使用指南](../packages/plugin-selector/README.md#ai-语义生成)包含词表发现、离线中文生成、模型候选纠错与只读预览。自由描述标记 `schema-only` 时需复核原意。
- [框架语言分析器](plans/semantic-selectors.md#当前主线--框架语言分析器)已实现。[插件、命令与词表示例](../packages/plugin-selector/README.md)支持受控文本与结构化规则、跨类型关系和稳定排序。分层场景已接入，游戏可独立注册自己的词表。

- [局部夜灯与 W3 穿林日色已正式接入](plans/retro-diffusion-workflow-integration.md#夜灯与穿林日色正式接入)：[离线改稿](../tools/asset-pipelines/README.md#局部夜灯) · [实时场景](../packages/plugin-pixel-world/README.md#可选画法穿林日色) · [调色台](../tools/asset-pipelines/README.md#手动调色与布光)。默认画法不变，具体游戏按设备预算选用。[升级路线与首批选稿](plans/retro-diffusion-workflow-integration.md#54310-升级大纲与实施路线) · [Sculta 内核借鉴](plans/retro-diffusion-workflow-integration.md#54311-sculta-内核借鉴) · [画风研究](plans/retro-diffusion-workflow-integration.md#5439-离线与实时像素画风升级) · [分层场景](plans/retro-diffusion-workflow-integration.md#546-分层像素场景制作)。

- [语义选择器 S0–S5 验收与复现](plans/semantic-selectors.md#当前交接)已完成。[灯光选区](../tools/asset-pipelines/README.md#只改柜台摆件的夜灯)与[书店局部改稿](../tools/asset-pipelines/README.md#只改选区保留上轮选稿)已接入正式工具。默认输出保持一致，浏览器与命令行原尺寸 RGBA 对齐。
- [跨建筑几何基准](plans/semantic-selectors.md#跨建筑夜间入口只读验证)与[受光关系独立建模验证](plans/semantic-selectors.md#受光关系独立建模验证)已完成。[只读对照](../test-results/semantic-selectors/relight-final/index.html)显示原条件 36 组、变化后回放 54 组逐像素一致。仅覆盖两套既有画法。
- [原色板内的分区色阶映射](plans/semantic-selectors.md#原色板内的分区色阶映射)已接入 [Pixel B 命令行与调色台](../tools/asset-pipelines/README.md#原色板内的分区色阶映射)。44 张图与[前轮实验](../test-results/semantic-selectors/night-edits-checked/index.html)的原色板结果逐像素相同，均通过建筑工艺检查。Edge 核对 96 帧通过，旧稿与默认出图不变。

- 像素出图研究：[模型取舍](plans/retro-diffusion-workflow-integration.md#539-模型取舍与本地权重) · [五组首稿](plans/retro-diffusion-workflow-integration.md#541-同模型-low-档的五组绘画实验) · [潮港集市扩样](plans/retro-diffusion-workflow-integration.md#542-潮港集市的两组扩样) · [Sculta 试作](plans/retro-diffusion-workflow-integration.md#5431-建模工具选型-blender-与-sculta) · [礼堂两种填色](plans/retro-diffusion-workflow-integration.md#5432-钟塔礼堂的两种像素填色) · [复用 B](plans/retro-diffusion-workflow-integration.md#5433-复用分材质填色) · [画风与外部模型](plans/retro-diffusion-workflow-integration.md#5434-跨画风与外部三维模型) · [技术对比](plans/retro-diffusion-workflow-integration.md#5435-离线填色与实时三维像素渲染) · [B 与实时像素世界](plans/retro-diffusion-workflow-integration.md#5436-保留-b-与可选实时像素世界) · [code-pixel-art 取舍](plans/retro-diffusion-workflow-integration.md#544-code-pixel-art-的场景制作取舍) · [灯潮巷三组](plans/retro-diffusion-workflow-integration.md#545-灯潮巷的三种二维画法)。

- [方案 B 优先由 AI 改稿](plans/retro-diffusion-workflow-integration.md#5438-方案-b-优先由-ai-改稿)：[查询与改稿命令](../tools/asset-pipelines/README.md#方案-b-由-ai-改稿)已验证局部隔离、昼夜对照与选稿续改。`npm run pixel:studio` 可看稿、复制改稿单或[手调 Pixel World](plans/retro-diffusion-workflow-integration.md#5437-手动调色与布光)。

- [已有游戏接入与回退](plans/external-game-consumption.md#已有项目接入与回退)：`sdk:adopt` 默认只预览。另见[外部特效移仓与复验](../tools/asset-pipelines/README.md#仓外起稿移仓与离线复验)与[界面操作和旧档练习](DESIGN_WORKFLOW.md#预选的是哪一件续玩的又是哪一局)。

- [游戏资料蒸馏四批](plans/game-craft-distillation.md#第四批商业发行与工程可靠性)已完成。第四批接入商店与试玩、组合 QA、存档升级、本地化、设备与发布判断。[雪线末班](../.agents/skills/game-design/examples/snowline.html)与[复验方法](DESIGN_WORKFLOW.md#商店里看到的那一手重开后还能接着做吗)可离线使用。正式包、在线与真机验收随获授权的目标作品进行。

- [数值设计二期：定价、再投资与正式复验](plans/numerical-design.md#二期验收)已完成框架验收。使用[数值设计手册](../.agents/skills/game-design/references/numerical-design.md)、[可执行例题](BALANCE_SKELETON_TEMPLATE.md#可执行例题)、[批量数表与产线推演](AI_GAME_TOOLS.md#数值表与产线推演)、[候选复验](AI_GAME_TOOLS.md#诊断并复验一份候选)和[分组实验与流水](AI_GAME_TOOLS.md#按打法约束分位数和样本)。

- [框架与游戏项目解耦方案（外部多项目引用 + 双向反哺同步）](plans/external-game-consumption.md)已落地验收（`sdk:pack` / `sdk:init` / `sdk:upgrade` / `sdk:link` / `sdk:unlink` / `sdk:sync-skills` + 外部 `--project` CLI）；历史考题与原型游戏（`slapblade` M1、`maze-forge`、`vector-breach`、`inc-td`、`mag-storm`、`mysteamgame`）已于 git 提交 `a64e9c6` 归档并从 `games/` 清出，框架仓 `games/` 现仅保留两项内部集成回归夹具（见 [games/README.md](../games/README.md)）。
- [框架精简与优化：实施与验收](plans/framework-simplification.md#实施与验收)已完成。保留独立包、资产和实验入口；Steam 在线与抖音真机验收随目标游戏进行。

- [是否引入 Rust 底层](plans/rust-runtime-architecture-decision.md)保留当时选型依据：继续 TS/Web/Electron 主干，不重构为 Rust 双层引擎。原「轻量 3D」不是现行上限，目标见[跨维度制作与选型](plans/commercial-slice.md#跨维度制作与选型)。中体量 3D 与万人同屏是不同负载，均需目标游戏实测。
- [桌面打包方案选型对比：现有 Electron vs Tauri vs Pake](plans/desktop-packaging-comparison.md)已完成全景评估（维持现有 Electron 为 Steam 主力游戏默认主干，短期优先补齐 `electron-builder` 分发层；否决 Pake/NW.js/Wails/Neutralinojs；仅在常驻桌面伴侣/挂机类成品遇到内存或包体阻力时，按需在 Tauri v2 与 Electrobun 间评估可选轻量壳）。
- [`codixel`、`claude-pxl` 与 `pixelcore` 蒸馏能力集成方案](plans/pixel-art-pipeline-codixel-pxl.md)已全量落地验收（`pxl` DSL + `codixel` 核心 + `pixel:audit` 精灵/场景/去重门禁 + `@game-kit/plugin-pixel-stage` Oklab LUT 色板吸附/有序切光/2D 法线受光滤镜 + `.agents/skills/pixel-art/`）。
- [`patch-gg/pixelfx` 像素特效资产库与创作技能](plans/pixelfx-asset-library.md)已落地 M1+M2 并全量验收通过（MIT 净版 244 特效库 + 双通道导出 CLI + `@game-kit/plugin-pixelfx` + `.agents/skills/pixelfx/`）。
- [《INARI》气质 HD-Pixel 五组实验复核](plans/inari-hd-pixel-visual-spike.md#83-复核结论)：已结案清理。原型未达角色目标，首版忙场门禁未过；未证明代码上限或外部精模必需。若重启，先固定镜头审同一角色的关键姿态和原速动作。
- [像素美术工作流改进与复测](plans/agent-sprite-forge.md#整套像素美术工作流改进)已完成。五个制作命令、同图复核和 Grok 4.7 high 两道新题已交付。[匿名看图](../test-results/sprite-forge/grok-47-production/index.html) · [制作说明](../tools/asset-pipelines/README.md#横版同屏制作) · [上一轮](plans/agent-sprite-forge.md#grok-47-high-仓库工作流对照) · [代码绘制](plans/agent-sprite-forge.md#grok-47-high-同题对照) · [前五批](plans/agent-sprite-forge.md#五批交付结果) · [第六至九批](plans/agent-sprite-forge.md#第六至九批交付结果)。正式采用前仍需审稿、处理轮廓告警与实机复核。
- [六款游戏的对照结果](plans/game-design-judgment.md#六款游戏的正式结果)已揭盲结案。两版评价逐款相同，五款都不选、一款并列。本批不再征集试玩。

- [开放选题研究与三案短片段盲测结论](plans/game-concept-selection.md#三案短片段盲测结论)已结案。原型遗漏关键选择，本次比较无效，不再征集答卷。

- [框架路线与验收条件](ROADMAP.md)列出建设建议。核对渠道支持情况时查[发行物交付记录](RELEASE_DELIVERY_RECORD.md)。
- [AI 质量门禁计划](AI_QUALITY_GATES_PLAN.md)列出设计和验收要求。当前使用方式见[诊断与验收](AUDIT_PROFILES.md)。
- [创作与验证工作流](DESIGN_WORKFLOW.md)说明如何查询项目决定、验证证据和历史实验协议。

## 维护方式

每个活跃主题只保留一行。沿用已有文档，新增主题的存放位置见[仓库规则](../AGENTS.md#maintaining-plans-across-sessions)。单款游戏在范围栏写明游戏名，链接从本页出发指向游戏内的方案。重要取舍、否决原因和验证结果写回正文。结案或被替代时在原文标明结果或新入口，再从上表移除。
