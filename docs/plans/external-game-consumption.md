# 框架与游戏项目解耦方案（外部多项目引用 + 双向反哺同步）

> 2026-12-23 · **已实施并完成端到端验收（本地离线 `.tgz` 优先 + 仓内历史考题游戏清仓）**。目标：让 `e:\game-kit` 保持纯粹干净的框架仓库，每个商业游戏在外部独立建仓并按版本引用 `@game-kit/*` SDK；支持多项目并行推进、项目经验反哺回框架、以及框架新版本向多项目一键同步；后续稳定后可将同一套编译产物直接发布至云端 npm / GitHub Packages。

## 结论

**完全可行，且是支撑“多商业项目并行 + 长期演进”的最合理形态。** 当前仓库核心包职责已经清晰，离“外部项目标准引用”只差 **分发打包、外部项目模式 CLI、技能同步与仓库内历史游戏剥离** 四块工程补齐，无需重写任何现有运行时或工具包。

## 现状差距核查（基于当前仓库）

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

## 已落地工程清单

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

## 日常多项目协同命令速查

```bash
# 1. 在 E:\game-kit 发一个本地版本（首次或反哺改动后）
npm run sdk:pack -- --version 0.1.0

# 2. 在框架外任意目录建商业游戏独立仓（可同时开多个）
npm run sdk:init -- E:\games\my-balatro --title "My Balatro" --plugins audio,feel --install

# 3. 某项目发现需要增强框架：改完 E:\game-kit 后先在当前项目联调验证
npm run sdk:link -- --project E:\games\my-balatro --pkgs plugin-runtime,plugin-pixel-stage --install

# 4. 验证满意后给框架发新版本，其他并行项目按需一键同步（不互相破坏）
npm run sdk:pack -- --version 0.2.0
npm run sdk:upgrade -- --project E:\games\my-balatro --version 0.2.0 --install
npm run sdk:upgrade -- --project E:\games\my-diver --version 0.2.0 --install
```

新项目按需选择 `ui-kit`、`pixel-stage`、`pixelfx`，不从插件猜画风。`gk:prepare-sprite` 和 `gk:audit-visual` 使用 [2D 资产管线](../../tools/asset-pipelines/README.md)。显式升级补齐缺失的这两个命令，保留项目同名脚本及自写规则。`sdk:sync-skills` 只刷新技能，不会重写既有项目的 UI 约定；如旧约定无条件要求 `--pixel`，先由项目确认 UI 工艺再调整。工具脚本直连本地框架，不随 `.tgz` 一起冻结。

## 已知边界与后续云端发布路径

- **当前本机约束**：`gk:inspect` / `gk:audit` / `gk:pxl` 等脚本路径当前指向本机 `E:/game-kit`；将来切云端发版时，仅需将 `pack-local-sdk.mjs` 产出的 `.tgz` 发布到 GitHub Packages / 私有 npm registry，并把 `game-cli` 补成一个独立可安装 bin 包，外部项目的 `package.json` 即可完全脱离本机路径，实现跨机 `npm ci` 还原。
