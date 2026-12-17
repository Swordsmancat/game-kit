# game-kit 框架评估与当前基线

**现有基底可直接用于 2D 单机 Web / Desktop（独立版与 Steam）游戏的立项与持续迭代；3D 路径已通过独立 WebGL2 实验切片验证，暂保留在 `experiments/` 隔离演进。**

本报告基于当前代码库与自动化实测结果更新（已替代早期 `0.1.0` 静态审阅基线）。后续建设与验收标准见[框架方向](FRAMEWORK.md)与[实施路线](ROADMAP.md)。

## 已验证的能力与实测证据

| 领域 | 现有底座与落点 | 已落地的自动化验证 |
| --- | --- | --- |
| 插件容器与边界守卫 | `@game-kit/core`、`scripts/typecheck-workspace.mjs`、`scripts/check-boundaries.mjs` | 启动中销毁、启动失败回滚、逆序销毁均由单测覆盖；自动发现全部 TS 工程（含 `experiments/p1-3d-explorer`）及纯入口/规则层边界 |
| 运行时原语与跨槽一致性 | `@game-kit/plugin-runtime`（`sceneInput`、`clockPlayback`、`resourceScope`、`versionedSave`、`settlementLedger`） | 弹窗独占焦点栈、固定步进时钟、引用计数资源作用域（含异常全量释放）、版本化防覆写存档与 `v1→v2` 迁移、跨槽幂等结算账本均有单测与 E2E 覆盖 |
| 离线校验、模拟与复现 | `@game-kit/sim-tools` + `tools/asset-pipelines/validate_asset_manifest.py` | 320 条目 2D 内容跨表校验、2D/3D 资产来源双向打包校验（防漏打包与未选中泄漏）、50 种子无界面批量模拟、统一 `?repro=` 复现工作台 |
| 2D 完整垂直切片 | `games/p1-2d-outpost`（接入 `plugin-runtime`、`plugin-audio`、`plugin-pixel-stage`、`plugin-meta-profile`、`plugin-i18n`、`plugin-ui-core`、`plugin-dev-workbench`） | 完整开局→决策→商店→事件→动画中途退出重进→结算→重开、20 次策略/实时像素舞台切换峰值采样、生产包工作台裁剪与无存储降级全通过 |
| 桌面宿主与窗口往返 | `@game-kit/desktop-host` + `templates/starter-game` | 真实 Electron 实机验证 `F11`、`Alt+Enter`、设置切换与无边框重建往返保持局内进度；`starter-game` 已启用防覆写版本化存档 |
| 3D 隔离实验切片 | `experiments/p1-3d-explorer`（共享 `@game-kit/plugin-runtime/pure`） | 无界面复现、Three.js WebGL2 三分区往返 20 次零泄漏、共享纹理引用计数、相机遮挡拉近、生产包 `__EXPLORER_3D__` 零泄漏验证通过 |

## 早期 P0 风险（R1–R4）处置状态

| 编号 | 原风险 | 当前状态 |
| --- | --- | --- |
| R1 | 桌面窗口切换重建丢失局内进度 | **已关闭**：`templates/starter-game/e2e/electron-display.spec.ts` 在真实 Electron 中验证 `F11`、`Alt+Enter`、设置与无边框重建全链路保留状态 |
| R2 | 跨局档案写入失败导致本地与平台分歧 | **已关闭**：`plugin-meta-profile` 保护坏档不覆写；`@game-kit/plugin-runtime` 提供 `reconcileCrossSlotSettlement` 跨槽幂等对账与重试 |
| R3 | `GameHost` 异步 `setup()` 与 `dispose()` 竞态 | **已关闭**：`GameHost` 处置销毁优先与晚到资源清理，`SceneManager` / `ResourceScope` 具备异常全量回滚 |
| R4 | 新插件手工维护类型检查与纯入口越界 | **已关闭**：`npm run check` 自动发现工作区 TS 工程与纯入口/核心目录的传递依赖与非确定性调用 |

## 当前尚未闭环的边界（下阶段按真实项目触发）

| 领域 | 当前限制 | 触发补齐时机 |
| --- | --- | --- |
| 真机分发与商店链路 | `npm run verify:p3` 已验证 Web 生产包、Electron Standalone（零 Steam 原生依赖）与 Steam 离线降级，但尚未包含签名安装包（Electron Builder）、真实 Steam 客户端在线成就/排行榜联调 | 首个作品准备对外发包或提审 Steam 时 |
| 小游戏与异步存储宿主 | `@game-kit/core` 当前仅提供同步 `HostStorageBridge`，尚无微信/抖音小游戏宿主适配器与 IndexedDB 异步持久化层 | 明确立项微信/抖音小游戏或大存档 Web 项目时 |
| 3D 渲染插件化 | 3D 仍位于 `experiments/p1-3d-explorer`（已纳入根 `typecheck` 与 `check:boundaries`），未抽离为通用 `@game-kit/plugin-three-stage` | 立项正式 3D 作品且出现跨项目复用需求时 |
| 真人手感与长期美术验收 | 自动化测试仅能证明逻辑确定性、零崩溃与无遮挡，不能替代真人在目标设备上的手感与美术可读性试玩 | 每款游戏进入 Play & Polish 阶段时 |
