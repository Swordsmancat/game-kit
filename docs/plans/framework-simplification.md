# game-kit 框架精简与优化评估

> 2026-12-23 · **已完成已批准的 P0–P2，见[实施与验收](#实施与验收)**。目标是让 AI 和创作者更快地开新游戏、调试一款游戏、验证并交付同一个版本。沿用[已确认的技术路线](rust-runtime-architecture-decision.md)，以 Steam 2D / 轻量 3D 为主，保留 Web 和独立版隔离。万单位同屏是目标，尚无该负载的验收结论。

## 决策摘要

**用户已确认按最终优化路线实施。** 修复安装、复现、审计和读档，精简单游戏路径与高频工具，解决生命周期问题，对照运行时复用。仅评估 MCP 与 CLI 合并，暂缓物理合包、资产迁移、历史清理及引擎重写，不改《抽刃弹穹》。下列快照记录实施前的静态证据，验收结果另列。

| 顺序 | 建议 | 验收依据 |
| --- | --- | --- |
| 1. 修正安装与数据可信度 | 补齐锁与环境前提；避免重复建局、显式视觉检查漏跑、首次读档失败后自动覆盖 | 隔离安装可还原；实际起点符合请求；显式检查有结果；读失败后操作也不丢旧档 |
| 2. 减少单项目无关工作 | 提前处理目标适配器加载、日常与历史入口分组、录制拷贝、类型检查调度、渠道产物隔离 | 同机对照冷/热启动、加载范围、墙钟与峰值内存；全量发现、实验校准和渠道复核仍可用 |
| 3. 复盘重复实现 | 比较轻量原型与已接入项目，先看音频和时钟。按实际使用渠道修生命周期问题，有数据或资源损失风险时不等目录整理 | 已有接口能否减少手写代码，听感与回放是否保持；切场景后资源归位 |
| 4. 按实测决定结构变化 | 有明确成本再考虑合包、迁目录或改计算路径 | 用同输入下可重复的收益抵消迁移与维护成本，不以包数或行数作为验收 |

## 实施前：实际接入与仓库体量

工作区按[根配置](../../package.json)三个模式下有 `package.json` 的直接子目录计。以下体量引用反重力第 29–30、36、38 步的历史统计，不是本轮重测。总表只数 TS/TSX/JS/MJS/Python/Markdown/JSON 文件，行数不含 JSON，但含注释、文档和生成代码；子目录表另有口径。引用矩阵按带引号的包名匹配，不能识别类型导入、开发分支、间接依赖或生产裁剪。

### 工作区与代码体量快照

| 维度 | 快照 | 解读与限制 |
| --- | --- | --- |
| 工作区清单 | 25 包（含 18 个 `plugin-*`）、2 模板、7 游戏（共 34） | `games/mysteamgame` 是无 `package.json` 的资产目录，不能据此判废；[适配器发现](../../scripts/workspaceAdapters.mjs)另含 11 个 `experiments/` 入口 |
| 根锁文件覆盖 | 仅 20 / 34（18 包、1 模板、1 游戏） | 缺失 7 个包、1 个模板、6 个游戏；`p1-2d-outpost` 声明的 `plugin-feel` 也不在锁内 |
| `packages/` 体量 | 866 文件，92,146 行（`src/` 占 45,282 行） | `plugin-pixelfx/vendor/` 的 46,864 行占 **50.9%**，不是 61% 以上。538 是子表不计 JSON 的文件数，不能用文件占比替代行数占比。`src/` 本身也含生成的目录与分类入口 |
| 评估/调试/校准层 vs 三个基础包 | 19,422 行 vs 2,720 行（约 7.1:1） | 七个工具包只与 `core`、`runtime`、`desktop-host` 比，分母不含音频、UI、渲染、平台等运行时能力。不能推断工具是完整运行时的七倍或应按比例删减 |
| `experiments/` 体量 | 19 目录，417 文件，35,389 行 | 同口径 `games/` 28,493 行；根 51 个脚本中有 17 个指向 `playoffs`。子表的 `playoffs` 24,907 行另含 HTML/CSS，不直接拿来计算占比 |
| `docs/` 体量 | 31 份文档，5,065 行 | 含 7 份历史 `CEILING_UPGRADE_*_BLUEPRINT.md` 及多份与现状脱节的架构/诊断文档 |

### 采用率：重复实现值得查，但不能从引用量推断原因

- `inc-td`、`maze-forge`、`vector-breach`、`slapblade` 的 `src/` 只在开发适配器中直接引用框架。它们能独立接入调试，也各自实现了部分相近的 Web Audio 逻辑。两点同时成立。真人对玩法的 79 分评价没有比较插件接入成本。
- 在七个游戏工作区按第 30 步的非 `dev` 源码文本口径，未直接出现的是 **7/18**：`douyin`、`fairness`、`pixelfx`、`steam`、`steam-ghost`、`tuning`、`tutorial`。第 76 步另计入 `dev-workbench`，但[远征主入口](../../games/p1-2d-outpost/src/main.ts#L3)有该导入，且 `dev-console` 是类型导入。[开发分支](../../games/p1-2d-outpost/src/main.ts#L542)和[历史交付记录](../RELEASE_DELIVERY_RECORD.md#L17)进一步说明，非 `dev/` 文件不等于生产包。**实际发行引用数需按各渠道构建产物核实**，不能用 7 或 8 代替。
- 采用率应按有对应需求的项目作分母：桌面渠道看桌面模板和实际发行项目；离线像素工具看产出的图集；调试工具看开发工作流。先用[折轨破阵](../../games/rail-breach/src/presentation/audioFeelHost.ts#L1)等已接入案例与轻量原型做同任务对照，区分入口不好找、接口不匹配和项目本就不需要。

## 一、第一阶段：安装与数据可信度

以下为实施前的调用路径和决策依据。源码链接的行号可能随修复移动，当前结果以文末验收为准。

### 1. 安装清单与环境前提（最高优先级）

- 同步根 [package-lock.json](../../package-lock.json) 与 34 个工作区记录，单独审核第三方版本漂移；在隔离副本执行干净安装并核对工作区链接、生成路径、模板与游戏构建。
- 根 `engines` 写 `>=22`；锁内 [Electron](../../package-lock.json#L1424) 要求 `>=22.12.0`，[Vitest](../../package-lock.json#L2326) 声明 `^22.12.0 || ^24.0.0 || >=26.0.0`，不能笼统写成支持所有 `>=22.12`。区分依赖范围与[已验版本 22.19.0](../RELEASE_DELIVERY_RECORD.md#L9)。
- 保留 3D 实验隔离：[根类型检查](../../scripts/typecheck-workspace.mjs#L47)显式包含 `experiments/p1-3d-explorer`，其 [package.json](../../experiments/p1-3d-explorer/package.json) 与独立锁在根工作区外。给完整检查准备步骤补上 `npm --prefix experiments/p1-3d-explorer ci`，不要把 `three` 提到根或通用运行时依赖。

### 2. 一次性 `execute` 覆盖顶层 `seed`（最小改动修复）

- **核实路径**：[命令声明](../../packages/plugin-dev-console/src/commandDefinitions.ts#L89)允许顶层传 `seed`、计划内传 `scenario`。但[调度器](../../packages/game-cli/src/dispatcher.ts#L174-L194)用 `plan.seed ?? req.seed` 调 `startSession()` 后，又把原 `req.plan` 直接传给[会话执行器](../../packages/plugin-dev-console/src/sessionManager.ts#L245-L253)。只要 `plan.scenario !== undefined` 且 `plan.seed === undefined`，就会二次建局并用 `scenario.defaultSeed`（如远征 `outpost-opening` 的 `101`）覆盖用户传入的顶层 `seed`（如 `202`）。CLI 与 MCP 共用此路径。
- **建议**：在临时会话路径只应用一次开局参数，不新增跨模块抽象层。除了 `scenario`、`seed`，还要核对 `plan.overrides`：建局时已传给 `createTuningSession`，执行时又会[设置并增加修订号](../../packages/plugin-dev-console/src/sessionManager.ts#L237)。保留计划校验、已有会话显式重开与 `nextRun` 边界。
- **验收**：CLI 与 MCP 覆盖计划内种子优先、顶层种子为 `0`、仅给场景+顶层种子 `202`、两处省略、已有会话调参重开，沿用[会话完整性测试](../../tests/sessionIntegrity.test.ts)。

### 3. `audit` 静默跳过显式视觉检查、覆盖度汇总与 `slapblade` 预警掩盖

| 核实问题 | 影响 | 最小改进与验收 |
| --- | --- | --- |
| [无策略/指标分支](../../packages/game-cli/src/auditCommand.ts#L207)写死 `scope ? auditVisual(...) : null`，4 款轻量新作均走该分支 | 显式传 `--frame` / `--contact-frames` 却未传 `profiles`/`goals` 时直接跳过视觉检查且可返回 `ok: true` | 视觉执行与否直接由 `visual` / `frame` / `contactFrames` 决定，`profiles`/`goals` 只控制诊断范围；交叉验证有无仿真 × 有无范围 |
| [体验汇总](../../packages/game-cli/src/auditCommand.ts#L105-L120)将 `pass` 与 `uncovered` 混合判为 `pass`；[设计记忆](../../scripts/designMemory.mjs#L143)另行手列来源且 `ok` 仅看命中违规数；[低投入通关](../../packages/sim-tools/src/experience/lazyWinProbe.ts#L24)仅由独立测试与校准调用 | 本地报告曾出现 `ok=true`、`experience=pass` 同时 8 项常规仿真 `uncovered`、`progressionCurve` 为空且无偷懒探针，极易误读为“全过” | 保持精简协议结构（避免过度膨胀字段）：统一输出“本次已执行项 / 缺证项 / 策略与种子来源”，让 `designMemory` 直接消费审计输出，缺对应检查时禁令标为缺证而非静默通过 |
| [`slapblade` 观测构造](../../games/slapblade/src/dev/adapter.ts#L303)把 `leadMs` 卡了 `Math.max(450, ... ?? 750)` 下限，再交给 350 ms 阈值检查；[校准脚本](../../scripts/experienceCalibration.ts#L840-L861)混放静态样本与实时规则运行 | 这一路不能检出 `< 350 ms`，不证明历史 928 ms 被抬高或实际游戏有过短窗口。缺失值同样不能作为实测 | 工具区分原始观测、估计和缺失，覆盖低于/等于门槛和无观测。项目适配器另列，遵守[不改《抽刃弹穹》的既有范围](gamedev-workflow-distillation.md#L3)，不随框架修正自动实施 |

### 4. 抖音存档：当前读失败与未来迁移分开处理

- **当前可达的风险**：[存储桥](../../packages/plugin-douyin/src/storage.ts#L77)将读异常当成空档并忽略写异常。[启动](../../templates/douyin-game/src/game/DouyinTemplateGame.ts#L153)按非 `ok` 分支保存初始状态，若下次访问恢复则可能覆盖有效旧档。缺少现场故障数据，不能断言已经丢档。
- **两处修正仍不足够**：即使桥向上抛错、启动只在 `empty` 写入，[后续动作](../../templates/douyin-game/src/game/DouyinTemplateGame.ts#L239)仍会基于默认状态自动保存。[`save()`](../../packages/plugin-runtime/src/versionedSave.ts#L124)重新读取槽位，不记得上次加载失败；这次读到正常旧档就允许覆盖。建议模板在成功恢复或确认空档前禁止所有自动写入，重试成功后先采用恢复状态，并处理保存失败。无需扩展通用存储接口。
- **迁移是未来风险**：[模板](../../templates/douyin-game/src/core/state.ts#L10)当前格式为 1，[未配置迁移](../../templates/douyin-game/src/core/state.ts#L74)；[读取器](../../packages/plugin-runtime/src/versionedSave.ts#L42)拒绝小于 1 的格式。当前不存在合法更低版本，不能触发 `migrated`。将来支持 v1→v2 时，成功迁移也应恢复返回的状态，否则在写入成功时会丢进度。
- **最小反例**：有效档首次读失败 → 存储恢复 → 玩家出击或侧边栏领奖 → 重试恢复，核对原档与进度；另测真空槽、持续失败、写满、损坏、未来版本和带迁移器的旧档。

`replay.run` 的[模式声明](../../packages/plugin-dev-console/src/commandDefinitions.ts#L179)允许 `headless`，但[执行层](../../packages/plugin-dev-console/src/replay.ts#L54)明确报 `UNSUPPORTED_CAPABILITY`。属于体验不一致，优先级低于静默漏检。

## 二、第二阶段：先精简入口，再判断是否迁移文件或合包

### 1. 分开日常入口与复现入口

- 把高频命令按建游戏、单游戏调试、交付、资产处理分组；17 条历史脚本降低入口曝光，保留原始协议与复现命令。`experiments/` 不是全量冷档：[体验校准](../../scripts/experienceCalibration.ts#L30)直接导入历史样本，`p1-3d-explorer` 仍在[交付矩阵](../RELEASE_DELIVERY_RECORD.md#L17)和[注册测试](../../tests/adapterRegistration.test.ts#L36)中。优先让指定游戏的请求少加载；不要直接让默认发现只认 `games/`，导致旧的 CLI/MCP 调用找不到目标。
- `plugin-pixelfx/vendor` 先与 `src/generated` 一起从常规手写源码检索中分开，专项检索和校验仍覆盖它们。[同步器](../../scripts/sync-pixelfx.mjs#L24)及[生成入口](../../packages/plugin-pixelfx/src/generated/fx/holy.ts#L4)依赖当前相对路径。迁到 `third_party/` 不减少总文件、生成引用或 `tsc` 进程；只有过滤后仍有可量化的扫描成本才评估迁移，保留许可、版本固定与离线能力。
- [mysteamgame 资产清单](../../games/mysteamgame/assets/asset-provenance.json)有三项 `selectedInBuild: true` 和源文件路径，不能由缺少 `package.json` 判废，也不能据此声称已经发货。保留原位。空目录没有可观的优化收益。
- 历史蓝图标明适用版本，保留原文与入口。同步 [ARCHITECTURE.md](../ARCHITECTURE.md)、[ASSESSMENT.md](../ASSESSMENT.md)、[ROADMAP.md](../ROADMAP.md) 与 [AUDIT_PROFILES.md](../AUDIT_PROFILES.md) 中过时描述，活动清单和数量以配置、测试与报告为准。

### 2. 合包候选的收益与代价（未批准）

| 候选 | 复核建议 | 依据 |
| --- | --- | --- |
| `game-mcp` → `game-cli/mcp` | 唯一建议优先比较的候选，不急于改名 | [MCP](../../packages/game-mcp/package.json)依赖 CLI，两者 TS 环境一致。合并可少一份配置，但[打包器](../../scripts/gameKitBuild.mjs#L44)按传输方式选择入口，仍需独立 stdio、命令映射和验证。仅省一个清单不足以决定迁移 |
| `plugin-ui-core` 与 `plugin-ui-kit` | 暂保留分层 | [远征](../../games/p1-2d-outpost/src/main.ts#L28)取基础能力，[折轨破阵](../../games/rail-breach/src/main.ts#L6)用主题控件。两个包各有 `./pure`，合包仍需维护这些消费边界 |
| `plugin-steam` 与 `plugin-steam-ghost` | 暂保留可选能力边界 | [Ghost](../../packages/plugin-steam-ghost/src/index.ts#L42)还包含内存、存储、分流和容错后端；两包各分主进程、preload、renderer。合包不会自动解决 UGC 失败隔离 |
| `fairness`、`i18n`、`feel`、`tutorial` | 不按行数合并 | 生命周期与使用场景不同。优先说明适用条件，复用配置生成逻辑，不新增杂项工具包 |

### 3. 削减高频日常开发开销
1. **定向适配器加载**：指定 `--game` 时只实例化目标工厂。[静态导入](../../scripts/workspaceAdapters.mjs#L47)和[缓存签名](../../scripts/gameKitBuild.mjs#L54)仍可能覆盖全部适配器。分测冷启动、热启动和修改无关实验后的重建范围，按需缩小构建输入并按目标隔离缓存。保留全量 `inspect`、MCP、重复 ID 检测与[热缓存测试](../../tests/adapterRegistration.test.ts)。
2. **受限并发 `typecheck` 对照**：[发现脚本](../../scripts/typecheck-workspace.mjs#L21)当前串行检查 46 项（包 25、模板 5、游戏 14、3D 实验 1、根测试 1）。只单列一个 3D 实验，归档 `playoffs` 不会减少这个数。三组合包即使各省一份配置也只是 46→43，不等于等比例提速。比较同机墙钟、峰值内存、错误清单与 DOM 隔离。
3. **双渠道桌面构建产物防互相覆盖**：根两个桌面构建默认写入[同一输出目录](../../packages/desktop-host/src/buildElectron.mjs#L8)。组合验收时在输入相同前提下只编一次渲染端，但为独立版与 Steam 版分别保留独立输出目录、文件摘要与报告映射，避免后建覆盖前建。
4. **`play-evidence` 去二次拷贝与重复启进程**：[tab.mjs](../../scripts/play-evidence/tab.mjs#L28) 录制期改读轻量动作序号与重置标记，首尾再导出完整记录；[compare](../../scripts/play-evidence/index.mjs#L53) 复用[API 调度方式](../../scripts/play-evidence/acceptance.mjs#L83)或单一受限工作进程，保持双路独立复验。
5. **收敛脚手架锚点与模块解析**：[new-game.mjs](../../scripts/new-game.mjs#L45) 减少对 `main.ts` 6 处脆弱文本替换的依赖；[impactGraph.mjs](../../scripts/impactGraph.mjs) 与 [check-boundaries.mjs](../../scripts/check-boundaries.mjs#L213) 复用路径解析，同时明确游戏规则目录外的确定性边界范围。

## 三、第三阶段：运行时采用率复盘与生命周期修复

### 1. 对照已接入与未接入的项目

- **音频**：[音频包](../../packages/plugin-audio/src/index.ts#L15)已直接导出 `scheduleTone` 和 `createAudioEngine`，不必创建 `GameHost`。先比较同一音效的解锁、静音、音高和包络。[本地实现](../../games/slapblade/src/audio/slapAudio.ts#L26)立即起音，[框架实现](../../packages/plugin-audio/src/synth.ts#L114)有渐入和峰值限制。若只是入口难找就改示例；确有重复且能保持听感才提取公共能力。
- **手感、循环、UI**：[运行时纯入口](../../packages/plugin-runtime/src/pure.ts#L13)已提供独立时钟。比较同一任务所需的装配代码、重复状态、暂停恢复和输入回放。按游戏需求选择，不追求每款游戏都用同一组插件。
- **开新项目**：[脚手架](../../scripts/new-game.mjs#L97)以桌面模板为基础。对照一个轻量 Web 原型和桌面项目，若原型总要移除相同的桌面文件，再考虑同一生成器按目标选择，避免维护第三套模板。

### 2. 静态可见的跨层生命周期与缓存风险（按在用渠道推进）

| 位置 | 核实的源码条件 | 最小改动与反例验收 |
| --- | --- | --- |
| [plugin-runtime/src/plugin.ts](../../packages/plugin-runtime/src/plugin.ts#L44) | 输入失焦、场景退出、资源释放塞在同一 `onDispose` 回调，[sceneInput.ts](../../packages/plugin-runtime/src/sceneInput.ts#L178) 抛错会跳过资源释放 | 按资源、场景、输入分别注册 `ctx.onDispose`，复用[宿主逆序执行与错误汇总](../../packages/core/src/plugin.ts#L99)；验证退场抛错时资源仍释放一次且重复销毁安全 |
| [plugin-audio/src/engine.ts](../../packages/plugin-audio/src/engine.ts#L574) | `setScene` 直接清空 `activeBgmSource` 绕过 `stopActiveBgm`，留下已解码循环源；[ensureContext](../../packages/plugin-audio/src/engine.ts#L291) 会在主动 `suspend` 后重新 `resume` | 统一旧源退场并区分主动暂停与手势解锁；覆盖已解码 A→B→无音乐、主动暂停跨多个合成周期、恢复后单一调度 |
| [plugin-pixel-stage/src/stage.ts](../../packages/plugin-pixel-stage/src/stage.ts#L126) + [plugin-pixelfx/src/stageRenderer.ts](../../packages/plugin-pixelfx/src/stageRenderer.ts#L107) | 强引用 `Map` 仅在布局更新或舞台销毁时清理已销毁源，固定窗口连播短特效登记量持续增长 | 在源销毁时同步解除登记，处理共用图集与重复登记；固定窗口连播后登记量回到基线 |
| [plugin-steam/src/steamworksPort.ts](../../packages/plugin-steam/src/steamworksPort.ts#L70) + [steamService.ts](../../packages/plugin-steam/src/steamService.ts#L76) | `steam.init` 后无保护绑定 [UGC](../../packages/plugin-steam/src/steamRemoteUgc.ts#L59)，失败会把整个 Steam 服务拖入离线并漏掉 `shutdown()` | 将 UGC 隔离为独立可选能力，初始化中断必释 SDK；验证 UGC 失败时成就、普通榜与内联 Ghost 仍可用，超长快照报明原因 |
| [desktop-host/src/preloadCore.ts](../../packages/desktop-host/src/preloadCore.ts#L27) + [hostApp.ts](../../packages/desktop-host/src/hostApp.ts#L118) | 主进程独立写显示设置并推 `display:changed`，Preload 读缓存未失效，渲染端后续[设置更新](../../packages/core/src/settings.ts#L81)会回写旧显示值 | 通知 `display:changed` 前失效对应设置键缓存；覆盖 F11→静音 与 改分辨率→切语言 交错后重启双字段均保留 |

## 四、第四阶段：按实测数据投入与性能证据上限

### 低优先级重复清理（需基准与等价对照）
- **PixelFX 纯计算复用**：对齐 [export_pixelfx.mjs](../../tools/asset-pipelines/export_pixelfx.mjs#L40) 与 [plugin-pixelfx/src/pure.ts](../../packages/plugin-pixelfx/src/pure.ts#L59) 的色带、RGBA 与动作时间逻辑，先逐字节对照再谈优化，保留 Node/浏览器独立适配层。
- **TS / Python 资产校验对齐**：用共用正反例对齐 [assetManifest.ts](../../packages/sim-tools/src/assetManifest.ts#L83) 与 [validate_asset_manifest.py](../../tools/asset-pipelines/validate_asset_manifest.py#L38) 对空白 ID 和空骨骼名的差异，不强迫跨解释器互调。
- **UI Kit 稳态跳过冗余写 DOM**：[plugin-ui-kit/src/components.ts](../../packages/plugin-ui-kit/src/components.ts#L95) 在[折轨破阵](../../games/rail-breach/src/main.ts#L616)逐帧驱动时仅在变化字段写 DOM，先用 DOM 变更数验证节省。

### 性能与发行证据的真实上限
历史报告 `games/p1-2d-outpost/test-results/p2-2d-perf-report.json`（120 运动对象，单 Graphics 复用，60 帧，P95/P99 10.1 ms）与 `experiments/p1-3d-explorer/test-results/p2-3d-perf-report.json`（5 draw calls，60 帧，P95 10.1 ms / P99 10.2 ms，与[交付记录](../RELEASE_DELIVERY_RECORD.md)概述差 0.1 ms）仅覆盖 1280×720 短时轻负载，**不能外推 1080p、长局或万单位同屏**。

若进入万单位战场项目，须在同设备、同种子、同镜头下分离测量纯步进、空间查询、渲染提交、GPU、特效、GC 与回放一致性，再依次尝试 GPU 实例化、空间分区/SoA，仅在确认 CPU 热循环超预算时评估按需 Rust→Wasm。同样，现有开发录制仅覆盖 `vite-dev`，现存 Steam 报告仅验原生包缺失时的离线兜底，正式商品必须按目标产物补齐安装升级、签名与真机/在线渠道验收。

## 否决方向与理由

- **否决：把全部插件并回 `@game-kit/core`** —— 会让 Web/独立版误带桌面与 Steam 依赖，破坏纯规则边界与生产裁剪。
- **不按当前引用量或行数删功能、合包、迁目录**。先区分模板、离线资产、实验、开发工具和发行物。检索噪音与构建开销分别衡量，不把它们折算为玩家帧时间。
- **否决：借修 `execute` 种子覆盖新建跨 6 模块的统一请求解析抽象层，或在抖音存储桥发明复杂状态机** —— 过度设计，与精简目标背道而驰。
- **否决：现阶段重写为 Rust 引擎、全局 ECS 或统一 2D/3D 场景树** —— 缺少万单位真实瓶颈数据支撑，违背已定技术路线。

## 实施与验收

用户确认的优化范围已实施。保留 MCP 与 CLI 的独立传输和构建入口：两者已共用命令与调度，合并只省一个配置，仍需两套传输验证，收益不足以支撑公共入口迁移。未改《抽刃弹穹》、未移动资产或清理历史实验。以下是自动化验收，不是玩家对体验的确认。

### 可观察的变化

- **安装与复现**：Node 支持范围与锁内工具匹配，根锁补齐工作区，既有第三方包版本无变化。临时会话只应用一次开局字段，保留已有会话显式重开；本地回放只声明可执行的模式。无仿真与未选范围也执行显式视觉检查；[审计说明](../AUDIT_PROFILES.md)区分请求种子、执行、缺证和未启用项，设计禁令缺证与命中分别呈现。校准标出固定胜负与当前规则来源。
- **宿主与资源**：模板未确认槽位前不允许自动写回，恢复后先接续旧档；桌面显示通知在回调前失效设置缓存。退场抛错不跳过资源释放，销毁纹理同步解除舞台登记，音轨淡出后停止，主动暂停不被合成计时器唤醒。Steam 附件只在首次使用时初始化，初始账户查询失败释放会话。
- **制作路径**：[日常入口](../../README.md#先选当前任务)与[轻量用法](../ARCHITECTURE.md#轻量原型)按任务导航。三款游戏使用 `TonePlayer` 共用立即起音、手势解锁、静音、音高和延时控制，保留音色映射与连击规则，不改变混音引擎的柔和起音。固定时钟已有独立入口，不另造时钟。游戏与实验仍可完整发现。
- **取证与交付**：录制首尾保留完整历史，中途只读动作进度和重置代次；双路比较在一个受限进程内分别创建适配器和调度器。组合渠道检查共用一次渲染构建，保留两套可启动目录及其文件摘要。独立命令不变。

### 本机小样比较

| 观测 | 修改前或对照 | 修改后 | 范围 |
| --- | ---: | ---: | --- |
| 远征定向 CLI 包 | 860,920 B | 371,774 B | 目标构建仅一个游戏适配器，全量发现仍有 18 个；不是玩家发行包 |
| 定向 inspect 强制重建 | 310 ms | 144 ms | 各一次，受机器负载影响 |
| 定向 inspect 缓存命中 | 127 ms | 117 ms | 各一次，不外推稳定收益 |
| 四个小 TS 项目 | 381 ms | 157 ms | 同批串行与 4 路，2 路为 218 ms；单编译器诊断约 36,500 KB，非全机峰值。全仓上限 4 路 |
| 两条远征路线重验 | 241 ms | 70 ms | 同两份记录，两次单独 CLI 与一个工作进程各一次，终态深比较相同 |
| 组合验证桌面渲染端编译次数 | 2 | 1 | 独立版和 Steam 主进程仍分别编译 |

录制拷贝模型：5,000 步、每步观察一次且每步一个检查点，旧式两数组累计复制 25,005,000 个元素引用，新路径中间采样不复制历史数组。这个模型不是端到端帧率测量。

### 验收证据与限制

- Node 22.19.0、npm 11.17.0：在临时隔离副本跑根和 3D 的 `npm ci`，34 份工作区链接及依赖一致；重新生成的 74 个 TS 路径匹配，桌面模板和折路熔阵独立构建通过。npm 提示 esbuild 安装脚本待审核，未自动放宽策略。
- `npm run check` 通过 46 个 TS 项目与 65 个边界入口；`npm test -- --testTimeout=30000` 通过 82 文件、492 用例。另对开局工厂计数，一次性 202 仅建局一次，已有会话从 0 重开为 303，参数按边界生效。
- `calibrate:fun` 对应判据检出 20/20，4 个原版零误报；`calibrate:experience` 检出 16/16，5 个健康样本零误报。未调整门槛，也未把《抽刃弹穹》预警采样下限当作已修复。
- `build:starter`、`build:starter:standalone`、`test:e2e` 全过（3 项，含原生调整尺寸后切语言、F11 后静音和跨重启）。`verify:p3` 独立启动两份产物，共 14 个文件摘要复核一致。验证机缺少 Steam 原生包，实际只验离线；隔离注入 SDK 故障验证 UGC 不可用时普通榜和成就仍工作、启动中断只关闭一次。
- `node tests/douyinStorageCapture.mjs` 验证暂时/持续读失败、恢复、Web 侧边栏模拟、写满与重启；模板 Web/小游戏构建、包检查及启动冒烟通过，非抖音真机。`node scripts/verify-pixel-light.mjs` 的 Edge/WebGL2 验证固定窗口销毁 128 个短纹理源后残留 0、共享监听器从 1 解绑到 0，存活源缩放正确。三款音频复用游戏均通过生产构建与 Edge 入口交互，未做真人盲听。
- `node tests/playEvidenceCapture.mjs` 通过快速输入、失焦、取消和超时等 7 条轨迹。两次真实开发页录制初次因 Vite 缓存文件响应摘要不同而正确拒绝作同版结论；同一热缓存下重录，商人和工程师两条路线各 146 个资源一致，独立重验通过。另验终点检查点缺失、版本错误与重复录像。结果仅指开发环境，不是发行证明。

后续由项目渠道触发 Steam 在线与抖音真机验收；不以本轮结果承诺大规模负载或商店可发行性。

## 后 P2 最优性复核与拉动式演进边界（2026-12-23，基于 `713268b`）

**复核结论**：工程可靠性与防踩坑底座已进入高性价比区间，**不再主动空转大改框架**；后续能力统一由真实商业作品（优先《抽刃弹穹》M1 商业切片）反向拉动。

### 已顺手补齐的 3 项极轻收尾
1. 补齐 [README.md](../../README.md#模块总览) 对全部 25 个工作区包的覆盖，消除文档入口与仓库实际的漂移。
2. 修复 [plugin-audio/src/engine.ts](../../packages/plugin-audio/src/engine.ts) 中 `resume()` 在无 `state` 的小游戏上下文且需重启合成音轨时漏调 `ctx.resume()` 的边缘路径，并补单测回归。
3. 同步 [scripts/new-game.mjs](../../scripts/new-game.mjs) 生成的 `build-electron.mjs` 支持 `GAME_KIT_ELECTRON_OUT`，与 `starter-game` 双渠道输出目录隔离保持一致。

### 留待真实作品拉动的结构性缺口（不提前空建）
- **商业分发最后一公里**：`desktop-host` 正式打包分发（免安装目录 / 安装包 / Steam Depot 与升级烟测）、Steam 玩家云存档与真机在线联调 → 随首个对外试玩/提审作品落地。
- **手柄与键位重绑**：`@game-kit/plugin-runtime` 补齐 Gamepad 模拟量输入、热插拔、提示切换与改键持久化 → 随《抽刃弹穹》动作手感与 Steam Deck 支持落地。
- **原型建项目与统一偷懒门禁**：`new:game` 补轻量原型模式并减少 `main.ts` 字符串锚点、`game-kit audit` 接入 `analyzeLazyWinProbe`（以及开启《抽刃弹穹》迭代时同步去掉其适配器的 450 ms 预警下限掩盖） → 随下一轮新原型或作品迭代顺势合入。
- **零散低优先级优化**：CLI `--json` / `--experiment` 路径定向打包、`pixelfx` 离线/实时纯计算合并、UI Kit 稳态跳过冗余写 DOM、TS/Python 资产字段对齐与 TS Project References 增量检查 → 出现可测量痛点时再按数据投入。
