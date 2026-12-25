# 去 Web/AI 味像素 UI 框架底座、门禁与技能闭环升级方案

> 2026-12-23 · 依据会话 `0c92afcb`（`E:\myupgame`《灵境饲兽》实机截图与 165 步执行日志）及 `test-results/pixel-font/1280x720-dpr1.png` 复盘制定，承接 [像素美术验收与 `game-design` 分工复核](skill-architecture-and-pixel-art-review.md#7-去网页味的-hud-建议是否成立)。

## 1. 目标与约束

- **目标**：从 `game-kit` 框架、外部 SDK 脚手架、自动化 UI 门禁与 Agent 技能路由四层同时补齐缺口，让后续项目（包括外部独立仓）从首个可玩原型到正式版本都**不再滑回“深色半透明 CSS 盒子 + 系统/IDE 字体 + 满宽导航条 + SaaS 卡片网格”的 Web/AI 味界面**。
- **硬约束**：
  - `@game-kit/core` 与所有插件的 `./pure` 保持零 DOM / Electron / PixiJS 依赖。
  - 兼容现有全部测试与回归基线（包括 `visualPipelineV2.test.ts`、`verify-pixel-font.mjs`、`uiKitAndJuice.test.ts`、`externalSdk.test.mjs`）。
  - 不内置或强制绑定需商用付费的第三方字库（如 Zpix）；只提供合法的 `@font-face` 编译通路、整数倍九宫格缩放与 CDP 真实字形核验，字库文件由项目按许可自备。
  - 不把所有游戏锁死在单一视觉皮肤上；框架提供结构约束与像素九宫格/器物底座，具体画风仍归各项目 `visual-bible.json` 决定。

## 2. 根因证据（来自 `0c92afcb` 与现有样张）

1. **技能路由断层**：`0c92afcb` 从“出玩法方案”切到“就按这个做”全程 165 步只读了玩法参考（`design-generation.md` / `design-core.md` / `systems-mechanics.md`），**零次读取** `art-ui.md`、`art-direction.md`、`pixel-art/SKILL.md`、`pixelfx/SKILL.md`，也零次运行 `gk:pxl` / `gk:pixelfx` / `gk:pixel-audit`。
2. **外部脚手架零 UI 底座**：`scripts/game-kit-sdk.mjs` 初始化外部项目时未附带 `gk:compile-bible` / `gk:audit-ui` 脚本，也未在选用 `pixel-stage` 时自动接入 `plugin-ui-core` / `plugin-ui-kit`，同时子进程 `npm install` 存在 `npm_config_*` 环境变量泄漏。
3. **像素 UI 底座存在 Mixel 与半成品漏口**：
   - `compile_visual_bible.py` 仅按 `1×` 源像素输出 `--gk-ui-frame-width`，在 `24px`（`2×`）点阵字体旁边形成 `1×` 细边框 mixel（`1280x720-dpr1.png` 中 17×17 铁框缩成极细线条，观感仍偏网页框）；且无法在 `theme.tokens.css` 内直接编译 `@font-face`。
   - `plugin-ui-kit` 中仅 `.gk-panel` 与 `.gk-btn` 支持 `pixel-9slice`，且 `.gk-panel[data-chrome="pixel-9slice"]` 仍叠加矩形 `box-shadow` 破坏透明切角；`.gk-meter`、`.gk-intent-badge`、`.gk-preview-badge`、`.gk-icon-node` 仍退化为纯 CSS 边框，且缺少紧凑型游戏角标组件（`hudBadge`）。
4. **自动化门禁未拦住 Web/AI 味，且缺少一键 CLI**：`auditUiCraft()` 仅查溢出/长按钮/中点串/微字，漏检系统/IDE 字体回退（`JetBrains Mono` / `Microsoft YaHei`）、`pixel-9slice` 主题下的裸 CSS 边框、满宽 HTML 顶栏（如 34px `100vw` 导航条）以及多行文案卡片按钮；且没有可从任意项目一键调用的 `ui:audit`（含 CDP 真实字形抽检与多态截图）。

## 3. 方案设计与取舍

| 层级 | 改动范围 | 关键设计 | 否决的备选方案与理由 |
| --- | --- | --- | --- |
| **Visual Bible 编译器** | `tools/asset-pipelines/compile_visual_bible.py` | 新增可选 `ui_chrome.frame_scale`（正整数，默认 `1` 保兼容；`2`/`3` 同步放大 `--gk-ui-frame-width` 与 `frameScale` 消除 mixel）与可选 `typography.font_faces`（自动生成 `@font-face` 并校验安全路径） | 否决硬编码内置单一 WOFF2 到包体：避免包体膨胀与字库授权耦合 |
| **UI 套件** | `packages/plugin-ui-kit/src/{styles,components,plugin,index}.ts` | 1) 有 `--gk-ui-frame-image` 时去矩形 `box-shadow` 护住像素切角；2) 把 `pixel-9slice` 与 `chromeStyle` 默认透传到 `lagMeter` / `intentBadge` / `previewOverlay` / `iconNode`；3) 新增紧凑游戏角标 `createHudBadge` / `ui.hudBadge` 替代手写 `.stat-chip` | 否决废除 `bevel-cut`/`paper-card`：非像素游戏仍需多画风支持 |
| **反 Web UI 门禁与 CLI** | `packages/cli-guards/src/e2e.ts`、`scripts/audit-ui.mjs`、`package.json` | 1) `auditUiCraft()` 新增 `SYSTEM_FONT_IN_GAME_UI`、`RAW_CSS_BOX_CHROME`、`SAAS_CARD_BUTTON`、`FULL_WIDTH_WEB_BAR` 四项检测（保持默认向后兼容，可按 `pixel` / `strict` / `detectWebSlop` 启用）；2) 新增 `npm run ui:audit`（Playwright + CDP `CSS.getPlatformFontsForNode` 真实字形核查 + 多态点击截图） | 否决仅靠静态正则扫源码：无法捕捉 CSS 字体静默回退与真实视口占比 |
| **外部 SDK 脚手架** | `scripts/game-kit-sdk.mjs` | 1) 暴露 `gk:compile-bible` 与 `gk:audit-ui`；2) 含 `pixel-stage` 时自动挂载 `plugin-ui-core` + `plugin-ui-kit`（若发行包内存在）；3) 清理子进程 `npm_config_*` 泄漏；4) 强化生成项目的 `AGENTS.md` UI 门禁条款 | 否决在 `sdk:init` 强塞完整美术图集：避免不同题材项目被默认暗琥珀风格绑架 |
| **Agent 技能闭环** | `.agents/skills/game-design/{SKILL.md,references/{design-generation,art-ui}.md}`、`.agents/skills/pixel-art/SKILL.md` | 1) 补上“玩法转实机必读 `art-ui.md` + 对应风格技能”的路由硬衔接；2) 在 `art-ui.md` 固化“写代码前资产前置契约 + 反 Web 红线 + 全态截图红队审稿”；3) 在 `pixel-art/SKILL.md` 补齐 UI 器物（九宫格/图标/角标）与整数倍率对齐规范 | 否决拆出独立 UI 代理强制接管玩法：沿用单一主笔负责整段体验的原则 |

## 4. 实施进度与验证证据

- [x] 完成 `0c92afcb` 会话与 `E:\myupgame` 代码、截图及 `game-kit` 现有 UI 底座排查。
- [x] 升级 `tools/asset-pipelines/compile_visual_bible.py` 与 `visual_bible_schema.json`（新增正整数 `ui_chrome.frame_scale` 与自托管 `typography.font_faces` 编译及安全校验）。
- [x] 升级 `@game-kit/plugin-ui-kit`（去 `pixel-9slice` 透明切角背后的矩形 `box-shadow`、全控件继承 `chromeStyle` 与 `pixel-9slice`、新增紧凑游戏角标 `createHudBadge` / `ui.hudBadge`）。
- [x] 升级 `@game-kit/cli-guards` `auditUiCraft`（新增 `SYSTEM_FONT_IN_GAME_UI`、`RAW_CSS_BOX_CHROME`、`SAAS_CARD_BUTTON`、`FULL_WIDTH_WEB_BAR`）并新增实机 Edge + CDP 审核入口 `scripts/audit-ui.mjs`（`npm run ui:audit`）。
- [x] 升级 `scripts/game-kit-sdk.mjs`（新增 `gk:compile-bible` / `gk:audit-ui`、`pixel-stage` 自动携带 `plugin-ui-core` + `plugin-ui-kit`、清理子进程 `npm_config_*` 泄漏、强化外部 `AGENTS.md`）与 `.agents/skills/{game-design,pixel-art}` 路由和反 Web 红线。
- [x] 全套回归与实机验证全部通过：
  - `npm run check`：36 个工程 `typecheck` 通过 + 49 个 `check:boundaries` 通过。
  - `npm test`：78 个测试文件 / 480 项测试通过（含新增的 `frame_scale`/`@font-face` 编译测试、`hudBadge` 与 `pixel-9slice` 样式测试、`0c92afcb` 同构 Web 味 DOM 反例 vs 干净像素 UI 对照测试、外部 SDK 脚手架断言以及 `funCalibration`）。
  - `npm run build:starter`、`npm run build:starter:standalone`、`npm run test:e2e`（3/3 通过）与 `npm run verify:pixel-font`（Edge 156，4 组分辨率/DPR 全通过）。
  - 实机 Edge + CDP 冒烟验证 `scripts/audit-ui.mjs --pixel --click "#btn-build"` 对复刻 `0c92afcb` 的 HTML 样页在常态与抽屉展开态共计拦截 28 处缺陷，涵盖 `MISSING_THEME_TOKENS`、`SYSTEM_FONT_IN_GAME_UI`、`RAW_CSS_BOX_CHROME`、`FULL_WIDTH_WEB_BAR`、`VERBOSE_BUTTON`、`SAAS_CARD_BUTTON` 与 `CDP_SYSTEM_FONT_GLYPHS`（实测抓出回退到 `Microsoft YaHei` / `Arial` 的真实字形数）。

- [x] 打出本地 SDK `v0.1.1`（`npm run sdk:pack -- --version 0.1.1`，22 包共 3088.2 KB），并将 `E:\myupgame` 升级至 `v0.1.1`（含新增 `@game-kit/plugin-ui-core`、`@game-kit/plugin-ui-kit`、`gk:compile-bible`、`gk:audit-ui` 及同步后的 3 个最新技能；`--install` 实测零 `EALLOWSCRIPTS` 报错）。
- [x] 在 `E:\myupgame` 实测 `npm run typecheck && npm run build` 通过，并对现版《灵境饲兽》实跑 `npm run gk:audit-ui -- --url http://127.0.0.1:4179/ --pixel --click "#btn-build" --click "#btn-tech"` 拿到重构前红线基线：**exit 1 / 165 项违规**（常态 28、造物抽屉 59、科技树抽屉 78；CDP 实测分别用系统字 `Microsoft YaHei UI` 绘制 69 / 99 / 549 个字形，全量命中 `MISSING_THEME_TOKENS`、`SYSTEM_FONT_IN_GAME_UI`、`RAW_CSS_BOX_CHROME`、`MIDDOT_SAUSAGE`、`VERBOSE_BUTTON`、`SAAS_CARD_BUTTON`、`FULL_WIDTH_WEB_BAR`、`CDP_SYSTEM_FONT_GLYPHS`）。

## 5. 待决事项与下一步

- `E:\myupgame` 现已具备完整 `v0.1.1` 像素 UI 底座、技能红线与实机门禁；下一步可在 `E:\myupgame` 仓内直接用 `art-ui.md` + `pixel-art` 重构《灵境饲兽》桌面伴侣界面，直至 `npm run gk:audit-ui -- --url <URL> --pixel --click <面板>...` 归零并通过人工红队目检。
