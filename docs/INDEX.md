# 进行中的方案

| 范围 | 方案 | 当前状态 | 下一步 |
| --- | --- | --- | --- |
| 商业独游框架 | [第四批验收](plans/commercial-slice.md#第四批框架验收) · [使用与交接](PLAY_EVIDENCE.md#给下一位制作者的诊断交接) · [游戏侧交接](plans/commercial-slice.md#给神骸军团游戏侧-ai-的交接) | **四批框架验收完成**。呈现条件、投入收益、诊断交接和投影采样已落地；第一、三批曾在深谷回用 | 游戏接入和复测归游戏侧 AI；分段资源待独立需求，成品随实际发行另验。 |
| 框架工作流 | [三套游戏开发工作流的增量价值](plans/gamedev-workflow-distillation.md) | **蒸馏已落地**。共享控件、录制资源身份、按需诊断均已接入，不改游戏 | 正式静态包仍需项目自己的发行验收。 |
| 框架技能分工与像素验收 | [像素美术验收与 `game-design` 分工复核](plans/skill-architecture-and-pixel-art-review.md) | **框架修复已验证，HUD 建议已复核**。独立字体样张与实际控件接入分开验收 | 共享控件验收完成后，仍需项目从正常入口单独接入字库与主题。 |
| 框架像素 UI 与技能门禁 | [去 Web/AI 味像素 UI 框架底座、门禁与技能闭环升级方案](plans/anti-web-pixel-ui-foundation.md) | **框架与技能层已落地验收**（480 项单测 + 3 项 E2E + Edge/CDP `ui:audit` + `verify:pixel-font` 全过） | 已同步至 `E:\myupgame`（v0.1.1）并实测通过 `gk:audit-ui` 0 违规。 |
| 框架实战复盘与优化 | [会话 `0c92afcb`（970 步实战）框架与工具链优化审计方案](plans/session-0c92afcb-framework-audit.md) | **框架 v0.2.0 已打包；在用项目锁定 v0.1.1**，另有项目自定义舞台与窗口逻辑 | 如需升级，先对照缩放、穿透和多屏行为，不直接删除项目实现。 |
| 框架与 `game-design` 技能 | [AI 玩法 80 分根因复盘与框架重构方案](plans/gameplay-80-framework-redesign.md) | **已收口融合**：构思改写（「排除默认 + 换一条关系 + 三代做深」）+ 7 维底线门禁 + 对抗式偷懒赢法搜索（`analyzeLazyWinProbe`）+ 真人认可样本校准全部落地 | 通过 `sdk:init` 在框架外部独立仓库启动正式商业项目实战检验。 |
| 框架与创作工具 | [Fun Lab 六项实验](plans/game-design-judgment.md#fun-lab-六项框架实验) · [使用与演练](PLAY_EVIDENCE.md#fun-lab六项玩法体验实验) · [守心与反攻](plans/game-design-judgment.md#首选试验我养出来的防线能被我亲手放出去) | 框架六项实验、Edge 阶段采样及仓外回执已验收。未改变《神骸军团》或决定转型 | 待授权后在游戏侧先追一处真实组合，保留未抵达、打空和固定解，再决定是否试守心。 |
| 框架评测与模拟试玩 | [《灵境饲兽》反馈复测](plans/persona-playtest-panel.md#从试玩反馈到改版与复测) · [分档实测](plans/persona-playtest-panel.md#分档与框架验收) · [使用说明](PLAY_EVIDENCE.md#选择日常复测或里程碑) | 九项框架优化已验收。低思考档未显示稳定加速；优先脚本和小范围复测 | 游戏改动待授权；分别验证空台入口、首购按钮及既有陪伴体验。 |

## 相关入口

- [已有游戏接入与回退](plans/external-game-consumption.md#已有项目接入与回退)：`sdk:adopt` 默认只预览。另见[外部特效移仓与复验](../tools/asset-pipelines/README.md#仓外起稿移仓与离线复验)与[界面操作和旧档练习](DESIGN_WORKFLOW.md#预选的是哪一件续玩的又是哪一局)。

- [游戏资料蒸馏四批](plans/game-craft-distillation.md#第四批商业发行与工程可靠性)已完成。第四批接入商店与试玩、组合 QA、存档升级、本地化、设备与发布判断。[雪线末班](../.agents/skills/game-design/examples/snowline.html)与[复验方法](DESIGN_WORKFLOW.md#商店里看到的那一手重开后还能接着做吗)可离线使用。正式包、在线与真机验收随获授权的目标作品进行。

- [数值设计二期：定价、再投资与正式复验](plans/numerical-design.md#二期验收)已完成框架验收。使用[数值设计手册](../.agents/skills/game-design/references/numerical-design.md)、[可执行例题](BALANCE_SKELETON_TEMPLATE.md#可执行例题)、[批量数表与产线推演](AI_GAME_TOOLS.md#数值表与产线推演)、[候选复验](AI_GAME_TOOLS.md#诊断并复验一份候选)和[分组实验与流水](AI_GAME_TOOLS.md#按打法约束分位数和样本)。

- [框架与游戏项目解耦方案（外部多项目引用 + 双向反哺同步）](plans/external-game-consumption.md)已落地验收（`sdk:pack` / `sdk:init` / `sdk:upgrade` / `sdk:link` / `sdk:unlink` / `sdk:sync-skills` + 外部 `--project` CLI）；历史考题与原型游戏（`slapblade` M1、`maze-forge`、`vector-breach`、`inc-td`、`mag-storm`、`mysteamgame`）已于 git 提交 `a64e9c6` 归档并从 `games/` 清出，框架仓 `games/` 现仅保留两项内部集成回归夹具（见 [games/README.md](../games/README.md)）。
- [框架精简与优化：实施与验收](plans/framework-simplification.md#实施与验收)已完成。保留独立包、资产和实验入口；Steam 在线与抖音真机验收随目标游戏进行。

- [是否引入 Rust 底层](plans/rust-runtime-architecture-decision.md)保留当时选型依据：继续 TS/Web/Electron 主干，不重构为 Rust 双层引擎。原「轻量 3D」不是现行上限，目标见[跨维度制作与选型](plans/commercial-slice.md#跨维度制作与选型)。中体量 3D 与万人同屏是不同负载，均需目标游戏实测。
- [桌面打包方案选型对比：现有 Electron vs Tauri vs Pake](plans/desktop-packaging-comparison.md)已完成全景评估（维持现有 Electron 为 Steam 主力游戏默认主干，短期优先补齐 `electron-builder` 分发层；否决 Pake/NW.js/Wails/Neutralinojs；仅在常驻桌面伴侣/挂机类成品遇到内存或包体阻力时，按需在 Tauri v2 与 Electrobun 间评估可选轻量壳）。
- [`codixel`、`claude-pxl` 与 `pixelcore` 蒸馏能力集成方案](plans/pixel-art-pipeline-codixel-pxl.md)已全量落地验收（`pxl` DSL + `codixel` 核心 + `pixel:audit` 精灵/场景/去重门禁 + `@game-kit/plugin-pixel-stage` Oklab LUT 色板吸附/有序切光/2D 法线受光滤镜 + `.agents/skills/pixel-art/`）。
- [`patch-gg/pixelfx` 像素特效资产库与创作技能](plans/pixelfx-asset-library.md)已落地 M1+M2 并全量验收通过（MIT 净版 244 特效库 + 双通道导出 CLI + `@game-kit/plugin-pixelfx` + `.agents/skills/pixelfx/`）。
- [六款游戏的对照结果](plans/game-design-judgment.md#六款游戏的正式结果)已揭盲结案。两版评价逐款相同，五款都不选、一款并列。本批不再征集试玩。

- [开放选题研究与三案短片段盲测结论](plans/game-concept-selection.md#三案短片段盲测结论)已结案。原型遗漏关键选择，本次比较无效，不再征集答卷。

- [框架路线与验收条件](ROADMAP.md)列出建设建议。核对渠道支持情况时查[发行物交付记录](RELEASE_DELIVERY_RECORD.md)。
- [AI 质量门禁计划](AI_QUALITY_GATES_PLAN.md)列出设计和验收要求。当前使用方式见[诊断与验收](AUDIT_PROFILES.md)。
- [创作与验证工作流](DESIGN_WORKFLOW.md)说明如何查询项目决定、验证证据和历史实验协议。

## 维护方式

每个活跃主题只保留一行。沿用已有文档，新增主题的存放位置见[仓库规则](../AGENTS.md#maintaining-plans-across-sessions)。单款游戏在范围栏写明游戏名，链接从本页出发指向游戏内的方案。重要取舍、否决原因和验证结果写回正文。结案或被替代时在原文标明结果或新入口，再从上表移除。
