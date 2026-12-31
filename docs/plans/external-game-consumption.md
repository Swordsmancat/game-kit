# 框架与游戏项目解耦方案（外部多项目引用 + 双向反哺同步）

> 2026-12-23 · **已实施并完成端到端验收（本地离线 `.tgz` 优先 + 仓内历史考题游戏清仓）**。目标：让 `e:\game-kit` 保持纯粹干净的框架仓库，每个商业游戏在外部独立建仓并按版本引用 `@game-kit/*` SDK；支持多项目并行推进、项目经验反哺回框架、以及框架新版本向多项目一键同步；后续稳定后可将同一套编译产物直接发布至云端 npm / GitHub Packages。

## 结论

**新游戏选兼容的本地版本包，已有游戏保留自己的锁包。** 日常操作见[命令速查](#日常多项目协同命令速查)与[已有项目接入](#已有项目接入与回退)。维护者从命令行发布完整版本须明确 `--version`；普通建项无需发版。下方选型与首批打包数字是历史记录，不能作为当前模板的兼容清单。

## 实施前的差距（历史快照）

1. **包导出直指 TS 源码且标为 `private: true`**：[packages/core/package.json](../../packages/core/package.json) 等 25 个包当前 `exports` 指向 `./src/index.ts`，依赖同仓 [workspaceAliases.mjs](../../scripts/workspaceAliases.mjs) 和根 `tsconfig.paths.json`。外部独立仓库无法直接按标准 `node_modules` 消费编译产物与类型声明。
2. **适配器发现仅扫框架仓内目录**：[workspaceAdapters.mjs](../../scripts/workspaceAdapters.mjs#L13) 写死扫描 `repoRoot/games` 和 `repoRoot/experiments`，尚不支持读取外部游戏目录的 `package.json#gameKit.devAdapter`。
3. **资产与审计脚本挂在框架根 `package.json`**：`pxl:*`、`pixelfx:*`、`pixel:audit`、`game-kit` 等命令需统一收口进可安装的 CLI bin（如 `npx game-kit ...`），默认作用于调用者的 `process.cwd()`（或 `--project <dir>`）。
4. **AI 技能与规则随框架仓库存放**：`.agents/skills/`（`game-design`、`pixel-art`、`pixelfx`）和架构红线存放在 `e:\game-kit`；独立游戏仓库需要通过同步命令或全局技能目录同步更新，才能保证多项目共享最新的技能演进。
5. **框架内残留历史考题游戏耦合**：[experienceCalibration.ts](../../scripts/experienceCalibration.ts#L30) 直接导入 `games/slapblade/src/dev/adapter`，且 `games/` 下堆放了 7 个历史验证项目，使框架仓与业务项目混杂。

## 三种引用与同步架构对比

| 方案 | 外部项目引用方式 | 多项目并行 & 同步 | 优缺点与建议 |
| --- | --- | --- | --- |
| **A. 版本化分发包（推荐底座）** | 外部仓库按语义版本依赖 `@game-kit/*`（托管于私有 npm registry 如本地 Verdaccio、GitHub Packages 或版本化 tarball 仓库），包内提供编译好的 `dist/*.js` + `.d.ts` | 各项目独立锁版本（A 项目稳锁 `0.3.x` 提审，B 项目试跑 `0.4.x`）；升级靠 `npm update` | 隔离最彻底、CI 与换机可复现；需补统一包构建与发版脚本 |
| **B. 本地路径直连（`file:` / `GAME_KIT_ROOT`）** | 外部仓库直接指向本地 `E:\game-kit` 源码 | 改动即时生效，但所有并行项目被迫共享同一份本地工作区 HEAD | **否决作为主力方案**：一个项目改框架 API 会瞬间破坏其他并行项目，且换机不可复现 |
| **C. 混合最佳实践（强烈推荐）** | **日常一律用方案 A 锁死版本号**；仅在某项目现场开发待反哺的框架能力时，临时用 `package.json#overrides`（指向本地 `file:E:/game-kit/packages/...`）联调，验证完毕发新版本后切回版本号 | 兼得“多项目零干扰 + 换机可复现”与“反哺联调零摩擦”；配合 `game-kit sync-skills` 同步 `.agents/skills/` | **综合最优解**，与 Unity UPM / 商业中台插件工作流一致 |

## 推荐分阶段落地路线

### 阶段 1 · 框架包可分发化 + 外部项目 CLI
- 为所有对外包补齐统一构建脚本（`npm run build:packages` 产出 `dist/*.js` + `dist/*.d.ts`，`exports` 同时兼容 `development` 源码条件与默认编译产物），核验每个包的 `dependencies` / `peerDependencies` 零漏报；
- 统一暴露可执行 CLI（`@game-kit/cli` 或 `@game-kit/game-cli` bin）：
  - `game-kit init <slug>`：在任意外部目录初始化干净的游戏仓库（不含框架源码、不硬编码 `E:\game-kit` 相对路径）；
  - `game-kit inspect / execute / audit / replay`：支持外部单项目模式（自动读当前项目 `package.json#gameKit.devAdapter`）；
  - `game-kit pxl / pixelfx / pixel-audit`：把离线资产管线透传给外部项目；
  - `game-kit sync-skills`：将框架内 `game-design`、`pixel-art`、`pixelfx` 技能同步至外部游戏仓库或用户级技能目录（记录同步版本哈希）。

### 阶段 2 · 框架仓库“清仓瘦身”
- 将 [experienceCalibration.ts](../../scripts/experienceCalibration.ts) 对 `games/slapblade` 的外部导入替换为框架内自包含的校准夹具，切断框架测试对 `games/*` 的反向依赖；
- 移除或迁出 `games/` 下全部历史考题/验证游戏（git 历史永久保留），使 `e:\game-kit` 只保留 `packages/`、`templates/`、`tools/asset-pipelines/`、`.agents/skills/` 与框架级自测。

### 阶段 3 · 多项目并行与反哺闭环实测
- 在 `e:\game-kit` 之外新建真实商业项目仓库（例如 `e:\games\<project-a>`），走干净安装、构建、审计与技能同步；
- 验证一次完整“项目反哺框架 → 框架发补丁版 → 另一外部项目一键升级同步”闭环。

## 否决方向与理由

- **否决：继续在 `e:\game-kit/games/` 内直接堆叠多个商业游戏** —— 导致框架仓与业务代码、锁文件、构建检查互相绑架，无法独立发版或并行推进。
- **否决：让多项目长期直接硬链接同一份未版本化的本地源码** —— 破坏并行隔离与可复现安装。

## 已拍板决策（2026-12-23）

1. **先本机离线优先，稳定后再发云端**：采用本机版本化 `.tgz` 发版仓库（`.local/sdk-releases/<version>/`），零常驻服务、离线秒级安装；产物结构为标准 npm 包（去除了 `"private": true`，内置 `dist/*.js` + `dist/*.d.ts` 与严格版本号），后续稳定后可直接 `npm publish` 至 GitHub Packages / 私有 npm registry，无需改任何源码。
2. **同步清理框架仓内历史考题游戏**：将 `games/{slapblade,maze-forge,vector-breach,inc-td,mag-storm,mysteamgame}` 及其 5 个单游戏测试清出当前工作树（完整保留于 git 历史提交 `a64e9c6`），框架仓 `games/` 仅保留 `p1-2d-outpost` 与 `rail-breach` 两项最小内部集成回归夹具（见 [games/README.md](../../games/README.md)）。

## 初次落地工程清单（历史版本）

| 能力 | 实现文件 / 命令 | 说明 |
| --- | --- | --- |
| **本地 SDK 打包发版** | [scripts/pack-local-sdk.mjs](../../scripts/pack-local-sdk.mjs)<br>`npm run sdk:pack [-- --version 0.2.0]` | 对外 22 个 `@game-kit/*` 包统一编译 `.d.ts`（TS 7）+ ESM `dist/*.js`（esbuild），剥离 `private`，锁定包间版本并打包为标准 `.tgz` + `manifest.json` + `latest.json`（~5s 全量打包，3.08 MB） |
| **外部游戏脚手架 / 升级 / 联调 / 技能同步** | [scripts/game-kit-sdk.mjs](../../scripts/game-kit-sdk.mjs)<br>`npm run sdk:init -- <dir> ...`<br>`npm run sdk:upgrade -- --project <dir>`<br>`npm run sdk:link -- --project <dir> --pkgs ...`<br>`npm run sdk:unlink -- --project <dir>`<br>`npm run sdk:sync-skills -- --project <dir>` | 在 `e:\game-kit` 之外初始化全屏无 Web 壳外部独立游戏项目（自动注入 `overrides` 锁定传递依赖 `.tgz`、零 `workspaceAliases` 耦合、同步 `.agents/skills/{game-design,pixel-art,pixelfx}`）；反哺联调期用 `sdk:link` 秒级切本地开发包，验证后 `sdk:unlink` / `sdk:upgrade` 切回版本包 |
| **外部单项目 CLI 适配** | [scripts/workspaceAdapters.mjs](../../scripts/workspaceAdapters.mjs)、[scripts/gameKitBuild.mjs](../../scripts/gameKitBuild.mjs)、[scripts/game-kit.mjs](../../scripts/game-kit.mjs) | 新增 `discoverExternalAdapterManifest(projectDir)` 与 `--project <dir>` 路由，外部项目内直接运行 `npm run gk:inspect` / `gk:audit` / `gk:pxl` / `gk:pixelfx` / `gk:pixel-audit` |
| **校准套件解耦与清仓** | [scripts/experienceCalibration.ts](../../scripts/experienceCalibration.ts)、[games/README.md](../../games/README.md) | 用自包含的 `calibrateHealthyMultiGateActionFixture()` 替换原 `games/slapblade` 外部导入，保持 16/16 坏例全拦截、0/5 误报；移除 6 个历史考题游戏并同步更新 `package-lock.json` |
| **自动化回归测试** | [tests/externalSdk.test.mjs](../../tests/externalSdk.test.mjs) | 覆盖打包、外部初始化、技能同步、外部 `--project` `inspect`/`audit`、以及 `0.9.0-test -> 0.9.1-test` 升级闭环 |

## 实测验收证据（2026-12-23）

1. **仓外独立目录全闭环 E2E**（在系统临时目录 `demo-balatro`，含 `audio,pixel-stage,pixelfx,feel` 插件，全程 32s）：
   - `sdk:pack --version 0.1.0`（4.9s，22 包 3080.9 KB）→ `sdk:init --install`（8s，39 包，零报错）；
   - 外部目录内 `npm run typecheck`（双 `tsconfig` 含核心零 DOM 隔离）、`npm run build`（Vite 生产构建）、`npm run gk:inspect`、`npm run gk:audit`、`.agents/skills/` 同步均一次通过；
   - `sdk:link --pkgs plugin-runtime --install`（411ms）→ `typecheck` → `sdk:unlink --install`（423ms）通过；
   - `sdk:pack --version 0.1.1` → `sdk:upgrade --version 0.1.1 --install`（1s）→ `typecheck` 通过。
2. **框架全仓回归门禁**：`npm run check`、`npm test`（含 `tests/externalSdk.test.mjs`）、`npm run calibrate:fun`、`npm run calibrate:experience`（16/16 拦截，0/5 误报）、`npm run build:starter`、`npm run build:starter:standalone`、`npm run test:e2e` 全部执行验证（以本次验收记录为准）。

## 已有项目接入与回退

**已有 `package.json` 用 `sdk:adopt`，不再初始化。** 准备可信的本机 npm 项目和已打包制品。`--version` 取 `.local/sdk-releases/<版本>/manifest.json`，可另传 `--release-root` 指定本地制品根。若缺清单、选中包、传递包或 tarball 摘要不符则中止，不因预览或升级隐式打包。下例假定游戏已有 `src/dev/adapter.ts`，其工厂返回 `id: 'harbor'`：

```powershell
$p = 'E:/games/harbor'
$a = @('--project', $p, '--version', '0.2.0', '--pkgs', 'dev-console', '--slug', 'harbor', '--adapter', 'src/dev/adapter.ts', '--scripts', 'inspect,audit,execute,replay')
npm run sdk:adopt -- @a
# 审核 changes、conflicts、peers。确认后才应用，并按需安装。
npm run sdk:adopt -- @a --apply --install
npm --prefix $p run gk:inspect
```

- `--pkgs` 选择开发依赖，`--plugins` 选择运行依赖，逗号分隔；`core`、`sim-tools` 和 `dev-console` 等短名均可用。只声明选定的直接包，现有直接包及依赖闭包一并锁定 `overrides`。预览的 `peers` 提示需由项目满足的非 SDK 同伴依赖，不擅改 Pixi、Vite 等版本。只接包时可省去 `--adapter`、`--scripts`；不会生成替代规则或假适配器。
- `--scripts` 仅添加点名的命令（如 `inspect,audit,execute,replay,pixelfx`，可带 `gk:`）。规则命令需要项目内的适配器文件，已有配置优先于默认入口。预览只核实文件位置，不执行项目代码，应用后仍要 `gk:inspect` 及实际操作复验。原有同名脚本内容不符、ID、路径、依赖组、覆盖项或版本不符时整批停止；删除冲突选项或在项目内处理后重试，不提供强行覆盖。预览冲突返回 1，应用失败返回 2。
- `--apply` 才写 `package.json` 和 `.game-kit.json`。若只改声明，锁文件及安装目录维持原状；明确加 `--install` 才运行 npm 并更新锁。已有项目的安装禁用生命周期脚本，游戏依赖的原生构建或补丁须按项目流程单独执行。复跑同一接入不再改写已匹配的配置；不要在 npm workspace 子包或其他包管理器的项目中用该命令代管根锁文件。
- 应用前在目标 `.local/sdk-backups/before-*/` 留存原始清单、已有 npm 锁文件、关联文件和 `absent.json`。保留原 `.tgz`，不要用新内容重打同一版本。失败时恢复原文件；安装目录不是事务的一部分。手动回退时先核对后续本地修改，按备份恢复原有文件并撤销本次新增的声明，按游戏原流程从锁文件重装。不要将备份或项目私有数据提交到框架。

### 升级、联调与技能分开决定

完整 `sdk:pack` 成功后版本不可覆盖。`--only` 子集只生成隔离候选，需使用打印出的 `--release-root`，不更新正式 `latest`。普通 `--project inspect/audit` 是工作区分析，不证明已安装 SDK。用 `node scripts/sdk-consumption.mjs --project DIR` 分开核对工作区与实际锁包消费，参见[使用与验收边界](framework-distillation.md#使用与验收边界)。

```powershell
npm run sdk:upgrade -- --project $p --version 0.2.1 --dry-run
npm run sdk:upgrade -- --project $p --version 0.2.1 --install
npm run sdk:link -- --project $p --pkgs core --install
npm run sdk:unlink -- --project $p --version 0.2.1 --install
npm run sdk:sync-skills -- --project $p --dry-run
npm run sdk:sync-skills -- --project $p
```

- `upgrade` 与 `unlink` 不读取或同步技能。只有 `adopt` 默认预览；其余变更命令按示例显式 `--dry-run` 预览，`link` 会立即打开发包。`upgrade` 不传版本时选本地 `latest`，正式使用建议点名版本。联调中不能用升级代替退出；`unlink` 必须指定版本，按目标版本重锁现有 SDK 依赖，不承诺恢复用户后来改过的文件。`link` 是本次构建快照，不是源码热链接。
- `sync-skills` 单独比较 `.agents/skills/.game-kit-skills.json` 的上次文件摘要。增改或移除只作用于框架文件，不删除本地增补；已修改或主动删除的受管文件出现冲突时停止整批同步。旧项目没有摘要时，不把同名不同内容的文件当成可覆盖的框架副本。先备份和逐项合并，再显式同步；也可继续保留本地版本。技能来源与 SDK 版本分别追踪。

### 第二批验收边界

[外部 SDK 回归](../../tests/externalSdk.test.mjs)使用临时制品与独立目录，覆盖首次预览零写入、直接与传递依赖锁定、重复应用不重装、升级和指定版本退出联调。冲突和不完整制品不触碰项目，npm 安装失败可恢复原始清单与锁文件。新旧技能来源分开，项目自改的同名文件阻断整批同步，项目额外文件保留。另用 `0.2.0` 制品在临时工程串联 `sdk:adopt`、`gk:inspect` 和[移仓重建](commercial-slice.md#第二批已有项目接入与返修)。未操作在用商业游戏。

## 日常多项目协同命令速查

**建项目不等于发版。** 从框架根目录选一个已存在、满足模板和所选插件的版本。省略版本会读本机 `latest.json`，不保证是工作区源码。不知道是否兼容时不要删除、覆盖或降级旧包。以下 `<…>` 替换为实值。

```powershell
npm run sdk:init -- E:\games\harbor --version <已有版本> --install
npm --prefix E:\games\harbor run typecheck
npm --prefix E:\games\harbor run build
```

`sdk:init` 写项目前先在隔离目录核对模板与所选包。检查需要本机离线依赖可用。缺少制品、依赖或声明时先看具体缺项，不要把离线环境未准备好误判为游戏损坏。`templateCheck: "isolated-sdk"` 不代替项目本身的 `typecheck` 和 `build`。是否安装见 `installed`；这两个项目检查没有运行时会标 `not-run`。已有游戏仍可按自身 API 和原锁包验收，不以当前模板的兼容性为升级依据。

**没有合适的包，先隔离试用。** 默认模板需要核心、运行时、音频和开发依赖。`--only` 自动带上传递依赖，输出独立的候选目录，按终端打印的 `--release-root` 和 `--version` 建新目录。选了额外插件就把相应包加进 `--only`，在 `sdk:init` 时指定 `--plugins`。项目锁文件引用实际制品，仍在使用时别移走它。

```powershell
npm run sdk:pack -- --only core,plugin-runtime,plugin-audio,plugin-dev-console,sim-tools --version 0.0.0-trial
npm run sdk:init -- E:\games\harbor-trial --release-root <候选根目录> --version 0.0.0-trial --install
```

**已有项目先保留原版。** 用[接入与回退](#已有项目接入与回退)处理 `adopt`、升级和联调。只有维护者决定发版时才用 `npm run sdk:pack -- --version <未使用的新版本>`，完整打包会更新对应库的 `latest`；勿把旧版本号当刷新命令。升级包与同步技能是不同决定。

| 你要确认什么 | 用哪份证据 |
| --- | --- |
| 开发中的改动是否符合项目登记的检查 | `gk:verify`，使用工作区框架别名；不是成品 |
| 游戏安装了什么 | 项目自身的类型检查、构建和运行；`node scripts/sdk-consumption.mjs --project DIR` 补查适配器实际加载的 SDK 入口，不覆盖其他运行入口、类型导入或业务结果等价 |
| 场景实际用了哪些像素能力 | [核对项目包、指定入口与画布](../FRAMEWORK.md#核对游戏实际用到的渲染能力)。新脚手架用 `gk:pixel-inspect`，已有项目可从框架只读检查。`adopt` 按需选择 `--scripts pixel-inspect`。技能同步不修改依赖、脚本或绘制代码 |
| 玩家拿到哪个版本 | 对实际输出目录跑[无开发桥验收](framework-distillation.md#使用与验收边界)，桌面、安装升级和在线渠道各验自己的发行物 |

新项目按需选择 `ui-kit`、`pixel-stage`、`pixelfx`，不从插件猜画风。`gk:prepare-sprite` 和 `gk:audit-visual` 使用 [2D 资产管线](../../tools/asset-pipelines/README.md)。框架脚手架生成的项目显式升级补齐缺失的这两个命令，保留项目同名脚本及自写规则；通过 `adopt` 接入的项目显式选脚本。`sdk:sync-skills` 不会重写项目的 UI 约定；如旧约定无条件要求 `--pixel`，先由项目确认 UI 工艺再调整。工具脚本直连本地框架，不随 `.tgz` 一起冻结。

## 已知边界与后续云端发布路径

- **当前本机约束**：`gk:inspect` / `gk:audit` / `gk:pxl` 等脚本路径当前指向本机 `E:/game-kit`；将来切云端发版时，仅需将 `pack-local-sdk.mjs` 产出的 `.tgz` 发布到 GitHub Packages / 私有 npm registry，并把 `game-cli` 补成一个独立可安装 bin 包，外部项目的 `package.json` 即可完全脱离本机路径，实现跨机 `npm ci` 还原。
