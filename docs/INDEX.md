# 进行中的方案

| 范围 | 方案 | 当前状态 | 下一步 |
| --- | --- | --- | --- |
| 框架工作流 | [三套游戏开发工作流的增量价值](plans/gamedev-workflow-distillation.md) | **蒸馏已落地**。共享控件、录制资源身份、按需诊断均已接入，不改游戏 | 正式静态包仍需项目自己的发行验收。 |
| 框架技能分工与像素验收 | [像素美术验收与 `game-design` 分工复核](plans/skill-architecture-and-pixel-art-review.md) | **框架修复已验证，HUD 建议已复核**。独立字体样张与实际控件接入分开验收 | 共享控件验收完成后，仍需项目从正常入口单独接入字库与主题。 |
| 框架与 `game-design` 技能 | [AI 玩法 80 分根因复盘与框架重构方案](plans/gameplay-80-framework-redesign.md) | **已收口融合**：构思改写（「排除默认 + 换一条关系 + 三代做深」）+ 7 维底线门禁 + 对抗式偷懒赢法搜索（`analyzeLazyWinProbe`）+ 真人认可样本校准全部落地 | 通过 `sdk:init` 在框架外部独立仓库启动正式商业项目实战检验。 |
| 框架与创作工具 | [玩家的自定目标与落选创意](plans/game-design-judgment.md#玩家怎样有了自己的打算落选案有多大机会) | 已完成十组旧作复判、雪橇规则搜索和文字敏感性对照 | 暂缓继续扩写文本离线实验，成果已并入新构思流程。 |

## 相关入口

- [框架与游戏项目解耦方案（外部多项目引用 + 双向反哺同步）](plans/external-game-consumption.md)已落地验收（`sdk:pack` / `sdk:init` / `sdk:upgrade` / `sdk:link` / `sdk:unlink` / `sdk:sync-skills` + 外部 `--project` CLI）；历史考题与原型游戏（`slapblade` M1、`maze-forge`、`vector-breach`、`inc-td`、`mag-storm`、`mysteamgame`）已于 git 提交 `a64e9c6` 归档并从 `games/` 清出，框架仓 `games/` 现仅保留两项内部集成回归夹具（见 [games/README.md](../games/README.md)）。
- [框架精简与优化：实施与验收](plans/framework-simplification.md#实施与验收)已完成。保留独立包、资产和实验入口；Steam 在线与抖音真机验收随目标游戏进行。

- [架构技术选型评估：当前是否引入 Rust 底层](plans/rust-runtime-architecture-decision.md)已定案（锁定 Steam 2D / 轻量 3D 主攻方向：维持纯 TS/Web/Electron 主干，不重构为 Rust 双层引擎；万人同屏战场按「GPU 实例化渲染 + SoA 布局 + 按需零拷贝 Rust→Wasm 热循环插件」分层应对）。
- [`codixel`、`claude-pxl` 与 `pixelcore` 蒸馏能力集成方案](plans/pixel-art-pipeline-codixel-pxl.md)已全量落地验收（`pxl` DSL + `codixel` 核心 + `pixel:audit` 精灵/场景/去重门禁 + `@game-kit/plugin-pixel-stage` Oklab LUT 色板吸附/有序切光/2D 法线受光滤镜 + `.agents/skills/pixel-art/`）。
- [`patch-gg/pixelfx` 像素特效资产库与创作技能](plans/pixelfx-asset-library.md)已落地 M1+M2 并全量验收通过（MIT 净版 244 特效库 + 双通道导出 CLI + `@game-kit/plugin-pixelfx` + `.agents/skills/pixelfx/`）。
- [六款游戏的对照结果](plans/game-design-judgment.md#六款游戏的正式结果)已揭盲结案。两版评价逐款相同，五款都不选、一款并列。本批不再征集试玩。

- [开放选题研究与三案短片段盲测结论](plans/game-concept-selection.md#三案短片段盲测结论)已结案。原型遗漏关键选择，本次比较无效，不再征集答卷。

- [框架路线与验收条件](ROADMAP.md)列出建设建议。核对渠道支持情况时查[发行物交付记录](RELEASE_DELIVERY_RECORD.md)。
- [AI 质量门禁计划](AI_QUALITY_GATES_PLAN.md)列出设计和验收要求。当前使用方式见[诊断与验收](AUDIT_PROFILES.md)。
- [创作与验证工作流](DESIGN_WORKFLOW.md)说明如何查询项目决定、验证证据和历史实验协议。

## 维护方式

每个活跃主题只保留一行。沿用已有文档，新增主题的存放位置见[仓库规则](../AGENTS.md#maintaining-plans-across-sessions)。单款游戏在范围栏写明游戏名，链接从本页出发指向游戏内的方案。重要取舍、否决原因和验证结果写回正文。结案或被替代时在原文标明结果或新入口，再从上表移除。
