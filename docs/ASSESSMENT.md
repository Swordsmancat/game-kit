# game-kit 框架评估与风险基线

**可以用现有基底启动一款 2D 单机游戏。** 最适合起步的是按动作结算的策略、卡牌、回合制或轻量经营项目。实时 2D 要先验证输入与模拟时序。中等体量 2D 尚缺持续生产和交付证据，3D 还需建立渲染与资产路径。

本报告记录 `0.1.0` 的源码与测试用例静态审阅结果。下文的测试覆盖指仓库中存在相应用例，未据此推定测试已通过、性能已达标或已有作品上架。后续建设见[框架方向](FRAMEWORK.md)和[实施路线](ROADMAP.md)。

## 现有基础能支撑什么

| 领域 | 可以沿用的能力与证据 | 仍需要证明的部分 |
| --- | --- | --- |
| 插件组合 | [GameHost](../packages/core/src/plugin.ts) 提供类型化服务、依赖顺序检查、失败回滚与逆序销毁。[宿主测试](../tests/pluginHost.test.ts) 覆盖正常启动、缺失服务与重复注册 | 启动中途销毁、异步资源晚到、反复切换场景后的清理 |
| 玩法规则 | [模板动作](../templates/starter-game/src/core/actions.ts) 从状态与动作产生新状态和事件。[规则测试](../tests/starterCore.test.ts) 比较相同种子的逐回合结果 | 长流程复现、实时固定步进、存档恢复后继续得到一致结果 |
| 2D 表现 | [像素舞台](../packages/plugin-pixel-stage/src/stage.ts)、[图集](../packages/plugin-pixel-stage/src/spriteAtlas.ts)和[音频](../packages/plugin-audio/src/engine.ts)提供图层、缩放、调色、混音和场景音乐 | 同一段真实玩法中联动输入、动画、音效与暂停。舞台的 `onTick` 只提供渲染帧回调 |
| UI 与内容 | 已有 [UI 原语](../packages/plugin-ui-core/src/index.ts)、[本地化](../packages/plugin-i18n/src/index.ts)、[引导](../packages/plugin-tutorial/src/index.ts)和[离线资产工具](../tools/asset-pipelines/README.md) | 多界面焦点、批量内容引用、资源归属、授权记录与跨版本兼容 |
| 进度持久化 | [桌面文件存储](../packages/desktop-host/src/userDataStore.ts)采用临时文件写入再重命名。[档案库](../packages/plugin-meta-profile/src/profileStore.ts)保护坏档并回读验证旧键迁移 | 一局游玩从保存到恢复的全流程、写入失败后的奖励一致性 |
| 平台与发行 | [桌面宿主](../packages/desktop-host/src/hostApp.ts)、[Steam 插件](../packages/plugin-steam/src/desktopPlugin.ts)和[异步对局提供方](../packages/plugin-steam-ghost/src/providers/steamGhostProvider.ts)已有独立边界 | [构建脚本](../packages/desktop-host/src/buildElectron.mjs)生成主进程和预加载入口。仍需验证可分发包、离线行为、升级和原生依赖隔离 |
| AI 工作流 | [插件脚手架](../scripts/new-plugin.mjs)、[研发工作台](../packages/plugin-dev-workbench/src/router.ts)、[文案与截图工具](../packages/cli-guards/src/index.ts)已有可复用入口 | 新游戏初始化、跨会话交接、回放定位、预算检查和真实发行物验收 |

### 模板对结论的限制

当前唯一的[启动模板](../templates/starter-game/src/main.ts)装配了本地化、UI 与 Steam 渲染端服务。执行回合后只取 `outcome.state` 刷新页面，未消费 `outcome.events`。它保存设置，声明了[存档槽位](../templates/starter-game/src/gameConfig.ts)，尚未示范恢复局内存档。

[浏览器烟测](../templates/starter-game/e2e/smoke.spec.ts)覆盖启动、执行回合、切换语言、刷新后保持语言以及截图。[截图辅助函数](../packages/cli-guards/src/e2e.ts)等待字体和可见图片解码，无法判断 WebGL 场景是否已经画出正确的一帧。桌面有启动探针，[IPC 测试](../tests/desktopHost.test.ts)使用进程内总线。真实窗口切换、发行包启动和 3D 内容负载仍需分别取证。

## 优先处理的风险

以下均为代码路径推断，建议先将对应操作写成可重复的验收用例。编号与[实施路线](ROADMAP.md)中的首批工作对应。

| 编号 | 风险与依据 | 建议处理和复验 |
| --- | --- | --- |
| R1 | [显示模式判断](../packages/desktop-host/src/displayController.ts)在带边框和无边框之间切换时要求重建窗口。[宿主](../packages/desktop-host/src/hostApp.ts)重新加载页面，而模板启动时初始化新局。仅在内存中的进度可能丢失 | 优先保留原渲染进程。确需重建时，先移交局内状态并确认恢复，再释放旧窗口。在真实 Electron 中推进一局，按 F11 往返，比较当前状态与下一次动作结果 |
| R2 | [成就结算](../packages/plugin-meta-profile/src/plugin.ts)先修改内存档案，忽略 `store.save()` 的布尔结果，随后可能同步 Steam。写入失败时本地与平台可能分歧 | 明确本地提交成功的时点，失败可见且可重试。分别注入本地写入失败和平台离线，重启后核对奖励只发一次，既有坏档仍受保护 |
| R3 | [插件宿主](../packages/core/src/plugin.ts)允许 `setup()` 异步等待，`dispose()` 可在等待期间先执行清理。晚到的初始化有机会重新发布服务或将宿主标记为已启动 | 明确销毁优先与晚到资源的归属。暂停异步初始化，发起销毁后放行，断言不再启动后续插件、服务不可见、资源只释放一次 |
| R4 | [新插件脚本](../scripts/new-plugin.mjs)会同步路径，仍提示手工加入[根类型检查](../package.json)。[像素舞台配置](../packages/plugin-pixel-stage/tsconfig.json)给整个包提供 DOM 类型，单靠该检查无法约束 `./pure` | 从工作区发现检查目标，检查纯入口的传递依赖。隔离用例中新增插件并引入越界依赖，检查应指出包、文件和依赖链 |

## 哪些证据会改变判断

- **中等体量 2D** 需要一款包含完整开局、游玩、结算、继续和重开的作品，能够批量添加内容，旧进度可升级，关键场景可复现，可交付实际安装包。
- **中等体量 3D** 需要独立样例在指定设备上完成带动画角色、交互、遮挡、分区加载和存读档的可玩流程，提供帧时间和资源释放实测。仅成功显示模型不足以说明可承载中等体量。
- **AI 全程开发** 可以用跨会话任务检验。一个没有历史会话的 AI 能根据仓库入口增加跨系统内容，独立发现一处回归，交付复现记录、修复证据和可运行产物。体验和美术质量仍需真人试玩判断。
- **小游戏平台** 要求单独验证。浏览器构建可用只说明 Web 路径成立。微信、抖音分别以目标平台构建、真机运行及生命周期验收为准。
