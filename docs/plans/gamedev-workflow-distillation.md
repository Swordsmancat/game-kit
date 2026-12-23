# 三套游戏开发工作流对 game-kit 的增量价值

> 2026-12-23 · 用户已决定开始蒸馏三个仓库，明确不改《抽刃弹穹》。本次只处理共享框架、制作手册和验证工具。下文保留选取依据与取舍，落地情况见文末。前期问题见[前次评审 §7](skill-architecture-and-pixel-art-review.md#7-去网页味的-hud-建议是否成立)。

## 取舍原则

以本仓库已经能做的事为起点。只提取能改变制作决定、发现真实漏项或减少重复劳动的机制。保留一位主笔、按问题读取手册、游戏特有逻辑留在游戏内的分工。先在一个可操作片段检验，再决定是否推广。

| 本次核查的源码版本 | 建议保留 | 暂不引入 |
| --- | --- | --- |
| [Awesome GameDev Agent Skills · 2edd54a](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be) | 取用跨屏输入反例、独立复测和针对具体症状的诊断方法 | 整库安装、固定迭代次数、独立的第二套试玩工具 |
| [Game UI Design Workflow · 1ec6046](https://github.com/guiguiyan930-source/game-ui-design-workflow/tree/1ec604638dd1a27198576206eb3e47632725a078) | 优先补齐页面、控件状态、资产与实机行为的对应关系 | 七步审批、并行的规范目录、跨引擎导出 |
| [Claude Code Game Studios · abc0de7](https://github.com/Donchitos/Claude-Code-Game-Studios/tree/abc0de79d6ceb0b5d7aa693945849b3937afbe6a) | 让每条重要承诺指向可复核的观察，保护已认可版本 | 复制工作室层级、自动提交钩子、用单帧一致性裁定操作有效 |

这些判断来自对相关手册、示例和脚本的抽查。上游自报结果仅说明其样本，不能据此预测本仓库的游戏品质或生产效率。保留[现有玩法工作流的收口决定](gameplay-80-framework-redesign.md#最终收口决定2026-12-22-跨会话复盘融合)，不重开大规模离线评比。

## UI 资产与页面状态

[Game UI Design Workflow](https://github.com/guiguiyan930-source/game-ui-design-workflow/tree/1ec604638dd1a27198576206eb3e47632725a078) 最值得借鉴。[页面延展](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/skills/game-ui-extension/SKILL.md)沿玩家路径找缺口，记录入口、主动作、数据、异常、回流。[组件拆解](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/skills/game-ui-component-breakdown/SKILL.md)让动态文字与底图分开，把状态、材质、来源和拉伸范围带到开发。上游的完整七阶段审批和多套文档对局部改版太重，沿用本项目的单一美术规范与现有交接稿。

- [商店页面](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/examples/factory-v2-shop/contracts/screen-contract.yaml)含余额不足和售罄。[购买按钮](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/examples/factory-v2-shop/contracts/component-contract.yaml)和[切图映射](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/examples/factory-v2-shop/mappings/shop-components.yaml)只列常态、悬停和按下。页面状态完全可以由运行时文本、徽标、隐藏或禁用组合表达。缺的是确认每种情况如何显示、允许什么操作、怎样恢复的证据，不能据此断定需要补两张图。
- [切图和导出说明](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/docs/GAME_UI_FACTORY_V2.zh-CN.md)限定在透明或纯色背景检测、人工语义映射与九宫格边距、JSON 交付。[打包器](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/scripts/build_sprite_atlas.py)重建后回到 `packed`，[导出器](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/scripts/export_engine_manifest.py)回到 `generated`。可以借鉴重新生成后重新验收。校验器[检查切片几何](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/scripts/validate_project.py#L310-L342)并[核对部分元数据和文件](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/scripts/validate_project.py#L598-L770)，没有证明每个运行时状态会拿到正确资源，也没有逐项核对所有输出内容。主案例[《云阙列传》](https://github.com/guiguiyan930-source/game-ui-design-workflow/tree/main/examples/guofeng-card-rpg#已知限制)注明图稿约为 1024×1536，目标为 1080×1920。需要在目标视口实看。
- [现有 UI 手册](../../.agents/skills/game-design/references/art-ui.md)已要求相邻状态、焦点、长文案和真实尺寸。[Visual Bible](../../tools/asset-pipelines/visual_bible_schema.json)已有字体、颜色和 `ui_chrome.texture_uri`。[资产工具](../../tools/asset-pipelines/README.md)已有图集、溯源、整帧和字形检查。建议只补项目内的「页面条件 → 可执行动作与反馈 → 控件状态 → 资源或程序绘制 → 真实操作证据」。业务状态留在游戏，主题只管样式。需要切片时显式命名上下左右四边，分清文字安全区、切片边距与图集留边。图标可原尺寸、纹理可平铺，程序绘制保留。先做实际使用的一处，不要求新建七份 YAML。

在商店的[实际图集](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/examples/factory-v2-shop/assets/atlases/shop-ui.json)里，三态均为 311×111，切片顺序为左、右、上、下。直接把四个值传给按上、右、下、左解析的 CSS 会错位。未来若实现，选四边不相等的原创小图，用最窄、正常和加长尺寸实看四角、文字和命中区。将图集内矩形与原图像素对照，避免同尺寸错图漏检。

## 试玩时专门找哪一种失败

第一库的 [Game Loop 试玩手册](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/workflows/game-loop/references/playtesting.md)和[浏览器检查](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/web-engines/web-game-playtest/SKILL.md)最值得保留三种小操作。

1. 先确认目标尚未发生，按玩家能用的方式触发一次，核对规则变化与画面，再在同一页重开并反向验证重置项。另跑一条不触发的路径。防止把本来就成立的断言或纯装饰动画当作操作生效。
2. 把刚结束上一段的按键或鼠标留到下一屏。分别试按住、刚切屏就松、连点、失焦返回和重新单按。核对输入属于哪一层、焦点回哪里、是否重复消费。连续移动、长按连购和一次性确认按各自规则判断。按游戏实际支持的设备取样。
3. 照提示字面操作，在最容易误解的位置试早、准、迟三种输入，再换未调过的局面。遇到「看不清」时借[视觉诊断](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/disciplines/game-visuals/SKILL.md)的做法，先分辨希望出现的光效与移动时的异常闪烁。固定镜头与事件，逐项关闭辉光、粒子或声音，在静止、移动和繁忙场景看关键线索是否仍然成立。

[本地试玩手册](../../.agents/skills/game-design/references/playtesting-critique.md)已有正常入口、合法解、失误恢复和留出样本。[录制工具](../PLAY_EVIDENCE.md)可表达连续输入、条件等待与失焦。[运行时](../../packages/plugin-runtime/src/sceneInput.ts)已有独占输入层、按住去重和失焦清键。建议将前两项作为涉及切屏或输入改动时的反例，单独观察 DOM 焦点和浏览器默认行为。无需新建输入栈或每次重复全部测试。

### 按项目才值得调取的材料

- [关卡检查](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/disciplines/level-design/SKILL.md#3-gating-and-the-critical-path-a-small-graph)将房间和持有的钥匙合成状态，避免把互斥支路的能力凭空合并。若玩法承诺不会卡死，另查每个可达单向落点能否带着当时的物品继续、返回或恢复。消耗品、开门记录需要进入状态。单条合法胜利回放只证明有一条路通，搜索超预算标未知。
- [塔防波次脚本](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/genres/tower-defense/scripts/td_curve_check.py)把持续火力需求与最硬单体需求分列。值得用来定位要复看的波次。模型假设买同一种参考塔，遗漏减速、折路、穿透和升级。[《折路熔阵》的低投入通关反例](../../games/maze-forge/docs/plans/maze-forge.md)仍应以实际规则和多种摆法复现，不能把压力比升为难度门槛。
- [选技能评测](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/evals/GAME-LOOP.md#routing-review)公开了多选与漏选，[计分代码](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/scripts/run-trigger-evals.py#L227-L260)允许部分多选仍通过。410 个题面的结果是 3.0 描述级测试，其中 365 个参与过修改，未测实际自动加载和作品质量。本地已有[触发边界题](../../.agents/skills/game-design/evals/routing.md)。仅在改技能入口时，用留出改写分别看漏读、误读和实际交付。例如「图标按原配方导出」「重设计图标」「战斗中认不出图标」应触发不同工作。

## 保护已认可的改版基线

第三库的[简报](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/docs/templates/game-brief.md)、[改版规则](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/skills/prototype/references/one-shot-4-change.md)与[逐条自检](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/skills/prototype/references/one-shot-2c-self-check.md)把玩家要求、模型补全、希望保留、明确拒绝、暂不涉及及证据分开。尤其值得问两件事。承诺的首次体验在正常入口哪里发生？缩短流程后，被删步骤原来承担的玩家目标现在在哪里完成？后者来自 [UX 设计职责](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/agents/ux-designer.md#key-responsibilities)。[项目自报对照](https://github.com/Donchitos/Claude-Code-Game-Studios/tree/v1.3.0#what-it-has-been-shown-to-do)中三题的简报选择占优，成品继续开发意愿打平，持续扩展仅举一款游戏。没有理由据此增加角色层级。

| 上游可取的做法 | 源码能证明到哪里 | 对 game-kit 的增量建议 |
| --- | --- | --- |
| 同一个输入点分出操作与静默两路 | [one-shot-check.sh](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/scripts/one-shot-check.sh#L421-L466)比较 60 步后末屏摘要，短反馈可能消失，装饰差异也能使画面变化 | 看整个关键窗口，区分实收输入、规则事件、可见结果与后续选择。只按需要取证，允许最终画面相同 |
| 同版跑两遍确认稳定，再对改版找首个差异 | [one-shot-grow.sh](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/scripts/one-shot-grow.sh#L329-L410)有首差定位，`accept` 只要求 `story.tsv` 存在。两次同样失败也可能一致 | 仅对要求确定性的部分核对重复性，须有完整运行、目标结果和无未处理失败。旧版保留，预期差异单列。变更前后各自按版本验证，不放宽同版对照检查 |
| 逐条关联简报与观察 | [简报解析](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/v1.3.0/.claude/scripts/one-shot-check.sh#L179-L238)依赖英文标题与词表，文件或数字存在无法证明手感 | 沿用[设计记忆](../DESIGN_WORKFLOW.md#设计记忆的读写)的决定 ID 与[交接取证](../AUDIT_PROFILES.md#关联交接与证据)。按本次受影响的要求列出已验证、发现不符、未覆盖和待真人判断，不再建英文简报或用正则猜用户偏好 |
| 重新交付前确认产物与试玩版本一致 | 第一库的[可选日志](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/skills/workflows/game-loop/scripts/game_loop.py#L101-L185)在启用后校验单文件摘要并拒绝重复使用同一报告。第二库的[样式规则](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/skills/game-ui-specification/SKILL.md)要求标出依赖过期 | 为实机证据关联实际交付文件及所用主题、样式、字体和图集的内容摘要。区分开发录制和正式产物。在影响范围内刷新证据。一次录制可支撑多条事实，却不能当作两次独立运行 |

[现有回放](../AI_GAME_TOOLS.md)已能找首个不同检查点，[证据关联](../../scripts/play-evidence/acceptance.mjs)可读取决定、重验路线和拒绝重复录制。[证据清单](../../scripts/play-evidence/evidence.mjs)核对的是起点、规则回放、时间线与视频四份记录的完整性。[录制边界](../PLAY_EVIDENCE.md#证据边界)明确指出，表现改了、声明版本和检查点没变时识别不到。新增判断应明确回答这段录像对应哪套交付物、证明了哪一条要求。若构建身份缺失，旧录像仍是历史资料，当前交付标为未核实。禁止自动将最近一次运行视为用户认可。

## 框架蒸馏与验收

范围以用户最新决定为准。取消原建议的游戏试点，不修改游戏、画风、输入或规则，也不以框架测试推断某款游戏体验改善。

- **UI 生产**。在 `dark-amber-pixel` 以原创的非对称小图打通具名边距、编译器和真实 UI Kit。用现有字体验证页检查多尺寸、长中文、状态与四角。字体继续按需准备，保留无图和非像素主题。
- **改版保护**。在既有实机录制和交接工具中区分构建来源、资源变化、运行完整性与决定覆盖。用远征样例和异常路径验证，沿用原来的回放约束和历史记录。
- **专业方法**。把切屏反例、二次游玩、视觉诊断、页面状态到素材的关联、关卡和塔防核查并入原有手册。保持按需查阅，不另建组织或审批流程。

## 落地记录

- **主题与资产**。`compile_visual_bible.py` 支持 `--check`、相对 PNG 纹理、具名四边切片和 `font_grid_px`。`dark-amber-pixel` 使用原创 17×17 `frame.px.js`，生成 `sprites/frame.png`、CSS/TS 变量和资产溯源清单。其它两个预设保持无贴图和原有默认字号。
- **控件与字体**。`plugin-ui-kit` 将服务级主题传给面板和按钮，`pixel-9slice` 使用 CSS `border-image`，保留普通主题回退，像素文字按网格缩放并允许长中文换行。`verify-pixel-font` 现在检查真实 Kit 控件的 Tab、焦点、悬停、按下、禁用、Enter 和指针点击。
- **实机证据**。录制目录记录实际开发页响应资源的 SHA-256、未解析请求、页面错误、脚本完成时序和回放终态。对照会区分同版、资源变化和未核实。格式 1 仍可读。当前 `delivery.kind` 只证明 Vite 开发页，正式静态包不能沿用这份证据。
- **技能方法**。已有 `game-design` 和 `pixel-art` 手册补入页面状态到实机行为、改版保留项、跨屏输入反例、视觉症状诊断、关卡软锁、塔防压力分层和路由留出题。
- **范围决定**。用户明确不修改《抽刃弹穹》，本轮未接入其源码、主题、字体、输入或玩法。原评审中的改装台和红刃试点仅保留为取消的历史建议。

## 验证结果

已运行并通过以下检查。`npm test` 首次以默认 5 秒用例时限运行时有两个并行负载超时。两个失败测试单独以 30 秒时限通过，随后 `npx vitest run --testTimeout=30000` 全仓通过 82 个文件、476 个测试。

- `npm run typecheck`
- `npm run check:boundaries`
- `npx vitest run --testTimeout=30000`
- `npm run verify:pixel-font`
- `node tests/playEvidenceCapture.mjs`
- `npm run build:starter`
- `npm run build:starter:standalone`
- `npm run test:e2e`
- `compile_visual_bible.py --check`
- `validate_asset_manifest.py --check-pixels`
- `library.py validate`

`library.py validate --check-links` 仍被既有 `principles/self-set-goals.md` 的 S1 404 阻断，其余网络不可达项均为原有 403、429、证书或连接警告。此次未改动这些来源，因为它们与三仓库蒸馏无关。

## 引用与再使用

按原理独立表述。Awesome GameDev Agent Skills 见 [Apache-2.0 第 4 条](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/LICENSE#L89-L118)和 [NOTICE](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/blob/main/NOTICE)，若分发其改编内容，保留许可、适用声明并标明修改。另两库原创内容分别见 [UI MIT](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/LICENSE) 和 [Studios MIT](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/main/LICENSE)，复制或分发实质部分时保留版权及许可声明。示例图另查授权，[商店参考图说明](https://github.com/guiguiyan930-source/game-ui-design-workflow/blob/main/examples/factory-v2-shop/references/README.md)明确未保证第三方权利。当前不引入任何外部资产、钩子或代码。
