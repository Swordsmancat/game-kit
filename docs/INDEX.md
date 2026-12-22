# 进行中的方案

| 范围 | 方案 | 当前状态 | 下一步 |
| --- | --- | --- | --- |
| 框架与 `game-design` 技能 | [AI 玩法 80 分根因复盘与框架重构方案](plans/gameplay-80-framework-redesign.md) | 6 维体验硬检（13/13 校准）+ 7 条硬否决 + 红队自升维已提交（`b593662`）；「塔防」零指导考题已完成自主闭环 | 等待真人对 `games/maze-forge`（`http://localhost:5180/`）的盲测终审结论。 |
| 塔防自主考题（`maze-forge`） | [折路熔阵 · 零人工指导塔防自主验收记录](../games/maze-forge/docs/plans/maze-forge.md) | 6 维体验硬检全绿 + 完成隔离红队盲玩挑刺与 v1.1 自主升维（0 报错） | 交付 `http://localhost:5180/` 由真人冷启动盲测是否跨过 80 分核心玩法线。 |
| 增量塔防（`inc-td`） | [增量塔防 Phase 1 双原型对决与四阶段计划](../games/inc-td/docs/plans/incremental-td.md) | 暂停扩写（已提取 3 项盲区回灌框架校准靶场） | 保留作为 Phase 1 历史实测样本。 |
| 框架与创作工具 | [玩家的自定目标与落选创意](plans/game-design-judgment.md#玩家怎样有了自己的打算落选案有多大机会) | 已找到雪橇三案的可玩对照，登记十八案描述对照 | 分开核对真人改手、旧作保留票和不同写法下的模型选择。 |

## 相关入口

- [六款游戏的对照结果](plans/game-design-judgment.md#六款游戏的正式结果)已揭盲结案。两版评价逐款相同，五款都不选、一款并列。本批不再征集试玩。

- [开放选题研究与三案短片段盲测结论](plans/game-concept-selection.md#三案短片段盲测结论)已结案。原型遗漏关键选择，本次比较无效，不再征集答卷。

- [框架路线与验收条件](ROADMAP.md)列出建设建议。核对渠道支持情况时查[发行物交付记录](RELEASE_DELIVERY_RECORD.md)。
- [AI 质量门禁计划](AI_QUALITY_GATES_PLAN.md)列出设计和验收要求。当前使用方式见[诊断与验收](AUDIT_PROFILES.md)。
- [创作与验证工作流](DESIGN_WORKFLOW.md)说明如何查询项目决定、验证证据和历史实验协议。

## 维护方式

每个活跃主题只保留一行。沿用已有文档，新增主题的存放位置见[仓库规则](../AGENTS.md#maintaining-plans-across-sessions)。单款游戏在范围栏写明游戏名，链接从本页出发指向游戏内的方案。重要取舍、否决原因和验证结果写回正文。结案或被替代时在原文标明结果或新入口，再从上表移除。
