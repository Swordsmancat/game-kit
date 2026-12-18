# `game-kit` V2 上限升级设计蓝图（Design · Balance · Art Engine）

> **定位与承接**：本蓝图承接已落地的 [`docs/AI_QUALITY_GATES_PLAN.md`](AI_QUALITY_GATES_PLAN.md)（P0/P1 下限门禁，提交 `310dc95`）与 [`docs/CEILING_UPGRADE_BLUEPRINT.md`](CEILING_UPGRADE_BLUEPRINT.md)（V1 Ceiling Engine，提交 `7996b01`）。
>
> V1 阶段已将工程稳定性、边界隔离、无头复现与事后体检体系建设至 90+ 水位，但仓库存在显著的**“工程极强、创作生产杠杆偏薄”**偏科。V2 蓝图将 100% 增量投入聚焦于**设计、数值、美术与 UI** 三大决定玩家口碑的维度，目标是在核心甜区品类中**全方位代差领先普通 AI 制作游戏**，将自主产出的稳定基线从 **68–75 分**抬升至 **76–82+ 分**（配合 3 次人类品味闸门冲击 **82–88 分**独立精品线）。
>
> **品类甜区**：强规则、强系统、小闭环 2D 游戏（回合策略/经营、卡牌构筑、自走棋、解谜战棋、轻量 2D 动作），兼顾 Web、Electron 桌面端（独立版/Steam）与抖音小游戏（`templates/douyin-game` / 软件渲染）。不覆盖长剧情演出、大地图手工箱庭或重型逐帧动画动作大作。

---

## 一、V1 现状审计与 V2 目标水位

### 1.1 各维度能力对比与 V2 目标

| 维度 | 普通 AI Vibe-Coding | V1 当前基线（已合入） | V2 升级目标 | 核心杠杆转变 |
|---|---|---|---|---|
| **工程与稳定性** | 35–50 分 | **90–95 分** | 保持 90–95 分（不加冗余工程） | 冻结底层，严守纯 TS 与跨端降级边界 |
| **美术与 UI（最大短板）** | 35–50 分 | **55–65 分** | **78–85 分** | 从“事后像素质检 + 暗角”升级为“**Visual Bible 单一事实源 + 去缝合生产线 + 2D 生命感原语 + 游戏级 UI 器物库**” |
| **数值与经济** | 30–45 分 | **75–80 分** | **82–88 分** | 修复硬编码契约失配，从“裸统计验尸”升级为“**前置骨架建模 + 去偏剥离协同 + 红队破局 Bot + 感知公平数学**” |
| **玩法设计** | 40–55 分 | **70–75 分** | **78–85 分** | 从“纯文档清单”升级为“**正交交互矩阵 + `previewAction` 前置结果预演 + 意向白盒与 15 秒高光锚点**” |

### 1.2 现状盘点与协作边界（杜绝与 V1 重复造轮子）

| 领域 | V1 已有底座 | 代码实测暴露的 V1 短板 | V2 增量落点（零重复建设） |
|---|---|---|---|
| **美术规范与色板** | `visual_bible_schema.json`、`build_indexed_atlas.py` | 规范只给质检读，代码里仍硬编码颜色；图集吸附用 RGB 欧氏距离易脏灰；无外部素材去缝合工具；只偏重暗黑像素单一风格 | 1. 升级 `visual_bible_schema.json`（v2）+ 新增 `compile_visual_bible.py`（一键编出 CSS/TS/调色盘）<br>2. 新增 3 套商业视觉容器母版（`tools/asset-pipelines/presets/`）<br>3. `build_indexed_atlas.py` 切 **OKLab 感知色距** + 新增 `unify_2d_assets.py` 四步去缝合脚本 |
| **2D 舞台与表现力** | `plugin-pixel-stage`（双空间分层、`lightPass`、`emissive`、`atmospherePass`）、`plugin-feel`、`plugin-audio` | `atmospherePass` 只有纯色矩形+暗角；`layers.ts` 预留了 `reflection` 未实现；缺少接触阴影、挤压拉伸、单体闪白、轻量粒子与纸纹颗粒 | 在 `packages/plugin-pixel-stage/` 增量补齐**2D 生命感 4 件套**（零自定义 WebGL Shader，软件渲染/小游戏全兼容） |
| **UI 与反 AI 味** | `plugin-ui-core`（`el`/`button`/`fitText`/`popover`）、`cli-guards`（AST 词禁扫描 + `verifySceneVisuals`）、`build_vlm_rubric_pack.py` | `plugin-ui-core` 只有裸 HTML 控件，AI 默认产出暗黑网页后台味；`auditCommand.ts` 未串起视觉与 UI 审校 | 1. 新增 opt-in `@game-kit/plugin-ui-kit`（9-slice 器物框/按钮、双层滞后血条、Delta-Only Tooltip、结果预览徽章）<br>2. 扩展 `@game-kit/cli-guards` 反 AI 味 UI/文案默认规则集<br>3. 落地 `game-kit audit --visual` 端到端闭环 |
| **数值诊断与攻防** | `sim-tools`（`pacingDiagnostics`、`adaptiveSearch`、`humanizedPolicy`、`diagnosis`、`economy`）、`auditCommand.ts` | `auditCommand.ts` 硬编码读 `hull/bag/doctrine/score`（且 `hull` 当压力方向反了）；`analyzeSynergyLift` 有幸存者偏差；手写固定 Bot 抓不出逃课套路；缺感知公平数学 | 1. 扩展 `GameAdapter` 上限诊断标准契约，消除硬编码<br>2. 升级 `pacingDiagnostics.ts`（分层/剥离去偏协同 + 4 项体感指标）<br>3. `sim-tools` 新增轻量红队破局 Bot（`redTeamPolicy.ts`）<br>4. 新增 opt-in 纯数学插件 `@game-kit/plugin-fairness` |
| **设计与白盒协议** | `AGENTS.md`、`FEATURE_BRIEF_TEMPLATE.md`、`.agents/skills/game-design/`、`experiments/` 自动发现 | 文档强但落代码易退化为线性加减；零美术白盒看不出爽点；缺策略类核心的前置结果预演模式 | 1. 规则交互矩阵 + 正交原型协议写入 Brief 模板与 Skill<br>2. 固化纯内核 `previewAction` 契约与 `GameAdapter` 接线<br>3. 定义“意向白盒”标准与 15 秒高光 `?repro=` 锚点 |

```mermaid
flowchart LR
  subgraph SSoT["单一事实源（Authoring Layer）"]
    VB["visual-bible.json (v2)"]
    MATRIX["规则交互矩阵 + 数值骨架模型"]
  end

  subgraph Compile["离线编译与去缝合（tools/asset-pipelines）"]
    COMP["compile_visual_bible.py"]
    UNIFY["unify_2d_assets.py / OKLab Atlas"]
  end

  subgraph Core["纯 TS 确定性内核（src/core/）"]
    RULES["applyAction + previewAction"]
    FAIR["@game-kit/plugin-fairness (opt-in)"]
  end

  subgraph Pres["单向表现层（跨端 / 小游戏安全）"]
    STAGE["plugin-pixel-stage (生命感4件套)"]
    UIKIT["@game-kit/plugin-ui-kit (游戏器物UI)"]
    FEEL["plugin-feel + plugin-audio"]
  end

  subgraph Verify["闭环审校与人类品味闸门"]
    SIM["sim-tools (去偏协同 + 红队Bot + 体感诊断)"]
    VIS["audit --visual (CV + 反AI味UI + VLM包)"]
    GATE["3+1 人类品味闸门"]
  end

  VB --> COMP
  VB --> UNIFY
  COMP -->|"theme.tokens.css"| UIKIT
  COMP -->|"themeTokens.ts"| STAGE
  UNIFY --> STAGE
  MATRIX --> RULES
  FAIR --> RULES
  RULES -->|"纯状态 + FeedbackEvent + ActionPreview"| FEEL
  RULES --> UIKIT
  FEEL --> STAGE
  RULES --> SIM
  STAGE --> VIS
  UIKIT --> VIS
  SIM --> GATE
  VIS --> GATE
```

---

## 二、架构铁律（继承 V1 五条 + V2 新增三条创作红线）

### 继承 V1 工程铁律（不可突破）
1. **下限硬门禁 vs 上限仅诊断**：负向门禁（崩溃、边界、退化熵、无解、像素毛边/遮挡/反 AI 味硬伤）负责 Pass/Fail；所有 V2 新增上限指标（去偏协同、首次质变、爆发集中度、拐点敏感度、红队差距）**一律保持 `advisoryOnly: true`**，严禁合成单一总分自动淘汰。
2. **`@game-kit/core` 永久冻结**：所有感知公平原语放入独立 opt-in `@game-kit/plugin-fairness`，绝不污染 `@game-kit/core`。
3. **运行时与离线彻底隔离**：`plugin-tuning` 保持纯运行时参数层；仿真、红队搜索、去偏诊断全部留在 `@game-kit/sim-tools`（100% 零 DOM / 零 Node I/O）。
4. **单向数据流**：`src/core/` 只输出纯状态、`FeedbackEvent` 与纯推导 `ActionPreview`，表现层（`plugin-feel` / `plugin-pixel-stage` / `plugin-ui-kit`）只消费不反哺。
5. **跨端与软件渲染安全**：所有 2D 生命感增强、材质纹理与 UI 器物必须兼容 `templates/douyin-game` 与 `isSoftwareRenderer === true`，**不引入高阶自定义 WebGL Shader 与 2D 法线贴图**。

### V2 新增三条创作铁律
6. **单一视觉事实源（Visual SSoT）**：正式进入 Phase 2 后的游戏，禁止在渲染与 UI 代码中散写未注册的硬编码色值或裸系统字体；舞台、粒子、光照与 DOM UI 必须消费同一份 `visual-bible.json` 的编译产物。
7. **反网页后台味硬红线**：正式游戏主界面禁止退化为“1px 细线矩形 + CSS 渐变悬停 + 系统黑体 + 后台黑话文案 + 多中点串香肠（`·` > 1）”，必须通过游戏器物原语与 `@game-kit/cli-guards` 反 AI 味检查。
8. **先结构与骨架、后堆内容**：新立项在编写大批量道具/卡牌/关卡前，必须先通过正交交互矩阵审查、数值骨架脚本复算与意向白盒闸门 1，严禁用词条数量掩盖单调机制。

---

## 三、支柱 A：美术与 UI 生产中枢（第一优先级，解决最大短板）

> **核心目标**：让游戏在“3 秒商店页截图测试”中第一眼就脱离 AI/Web Demo 廉价感，使零散 CC0 资源、AI 生图、2D 舞台与 DOM UI 天然长成同一款商业作品。

### A1. `visual-bible.json` v2 单一事实源 + 3 套商业视觉容器母版

**落点**：`tools/asset-pipelines/visual_bible_schema.json`、`tools/asset-pipelines/compile_visual_bible.py`、`tools/asset-pipelines/presets/`

1. **Schema 向下兼容升级（`formatVersion: 2`，同时兼容 `v1`）**：
   - 保留 v1 的 `style_anchor`、`palette_tokens`、`readability_gates`、`hitbox_ratios`。
   - 新增 4 个生产级语义区块：
     - `layers_60_30_10`：显式绑定背景退让（60%）、交互主体（30%）、高光与危险预警（10%）的色板 Token、明度/饱和度区间。
     - `typography`：主标题字体、正文字体、等宽数字字体（`tabular-nums`）、字号阶梯与最小可读字号。
     - `ui_chrome`：边框风格（`pixel-9slice` / `bevel-cut` / `paper-card`）、圆角/切角像素、表面纹理路径（可空）、主/次/危险按钮 Token、压沉位移（`pressOffsetPx`）。
     - `atmosphere`：接触阴影颜色与透明度、阴影偏移方向、全局微调色（tint）、暗角参数、平铺质感噪点/纸纹透明度（`grainAlpha <= 0.08`）。

```json
{
  "formatVersion": 2,
  "preset": "tabletop-print-card",
  "style_anchor": { "art_style": "tactile-print-board", "light_direction_deg": 315, "ppu": 32 },
  "palette_tokens": {
    "bg_table": { "hex": ["#1c2a24", "#24362e"], "max_saturation": 0.30, "max_luminance": 0.28 },
    "surface_card": { "hex": ["#efe6d2", "#dfd1b4"], "max_saturation": 0.25 },
    "ink_primary": { "hex": ["#1f1b18", "#3a322c"] },
    "accent_gold": { "hex": ["#d99b26", "#f2c14e"] },
    "alert_crimson": { "hex": ["#c83e3b", "#f05d5e"] }
  },
  "ui_chrome": {
    "style": "paper-card",
    "cornerPx": 6,
    "borderPx": 2,
    "pressOffsetPx": 2,
    "surfaceToken": "surface_card",
    "inkToken": "ink_primary"
  },
  "atmosphere": {
    "contactShadowColor": "#0c120f",
    "contactShadowAlpha": 0.38,
    "vignetteAlpha": 0.24,
    "grainAlpha": 0.05
  }
}
```

2. **单一事实源编译器（`tools/asset-pipelines/compile_visual_bible.py`）**：
   - 输入 `visual-bible.json`，自动输出三份产物并由构建/检查追踪一致性：
     - `src/ui/theme.tokens.css`（CSS Custom Properties：`--gk-bg-*`、`--gk-surface-*`、`--gk-ink-*`、`--gk-accent-*`、`--gk-alert-*`、`--gk-font-*`、`--gk-press-offset`）
     - `src/visual/themeTokens.ts`（强类型只读十六进制数值常量与光照/阴影配置，供 PixiJS/Canvas 直接引用）
     - `art/compiled.palette.json`（供 `build_indexed_atlas.py` 与 `unify_2d_assets.py` 直接消费）

3. **内置 3 套低资产高质感视觉容器母版（`tools/asset-pipelines/presets/`）**：
   打破 V1 只偏向“暗黑像素”的局限，按甜区品类提供 3 套可直接克隆改色的商业基底（每套包含 `visual-bible.json` + 128×128 无缝平铺微质感贴图 + 推荐光照/UI 配置）：
   - `dark-amber-pixel`：HD-2D 暗夜琥珀像素风（点光源 + 自发光 + 接触阴影 + 漂浮尘埃，适合肉鸽/地牢/像素战棋）。
   - `tabletop-print-card`：印刷桌游/羊皮纸牌触感风（低饱和绒面桌台 + 暖纸卡片 + 极轻纸纹 + 清晰深墨描边 + 实体卡影，适合卡牌构筑/经营/自走棋）。
   - `tactical-high-contrast`：极简高对比平面战术风（明晰网格 + 硬朗切角 + 强剪影双色阵营 + 动态意图连线，适合解谜战棋/轻量策略）。

---

### A2. 2D 资产四步去缝合管线（从“只会质检”升级到“统一炼成”）

**落点**：升级 `tools/asset-pipelines/build_indexed_atlas.py`，新增 `tools/asset-pipelines/unify_2d_assets.py`

1. **`build_indexed_atlas.py` 感知色距升级**：
   - 将现有第 41 行的原始 RGB 欧氏距离替换为纯 Python 实现的 **OKLab 感知色距**（零额外第三方依赖，仅用标准 `math` + Pillow），避免暗部脏灰与暖色漂移。
   - 新增可选 CLI 参数：`--color-space oklab|rgb`（默认 `oklab`）、`--dither none|bayer2`（极克制 2×2 有序抖动）、`--outline-color #RRGGBB`（自动 1px 轮廓描边增强剪影辨识度）。

2. **新增 `tools/asset-pipelines/unify_2d_assets.py`（四步去缝合自动化）**：
   面向 Kenney / itch.io / Game-icons / AI 生图等异源 2D PNG，按 `visual-bible.json` 批量标准化：
   - **Step 1 边缘净化与裁切**：清除半透明毛边（alpha 阈值硬裁或可配边缘收缩 1px）、按语义角色统一脚底居中或质心锚点。
   - **Step 2 PPU 整数倍规格锁**：强制最近邻整数倍缩放或固定像素网格对齐，杜绝同屏混合分辨率（如 16px 配 64px）。
   - **Step 3 OKLab 色板重映射 + 60-30-10 分层约束**：
     - 标记为 `role: bg/tile` 的素材自动执行背景降饱和与对比度收敛（强制压到 `max_bg_saturation` 以下）；
     - 标记为 `role: actor/item/icon` 的素材吸附至前景主色板并保住亮暗阶。
   - **Step 4 辅助贴图衍生**：按需自动输出配套**单体受击白闪贴图/掩码**与**轮廓描边版**，并自动追加来源溯源条目至 `asset-provenance.json` 与 `LICENSES.txt`。

---

### A3. `@game-kit/plugin-pixel-stage` 2D 生命感 4 件套

**落点**：`packages/plugin-pixel-stage/src/`（新增独立小模块，单文件 ≤ 200 行，严格兼容软件渲染与小游戏）

1. **`contactShadow.ts`（统一接地阴影）**：
   - 自动在 `groundMark` 层为注册实体绘制按 `visual-bible` 方向轻微偏移的柔边椭圆接触阴影，随实体跳跃高度缩放与变淡——彻底消灭 2D 贴纸漂浮感。
2. **`spriteJuice.ts`（弹簧形变与单体受击闪白）**：
   - 纯数学二阶阻尼弹簧（`pure` 可单测）+ Pixi 容器驱动：一键触发**挤压拉伸（Squash & Stretch）**、受击微颤、待机呼吸微动（`idleBob`）、以及**单体 60ms 闪白（`hitFlash`，仅改目标精灵 tint/叠加，绝不全屏刺眼白闪）**。
   - 完整响应 `stage.reducedMotion`（开启时关闭剧烈形变与抖动）。
3. **`particlePool.ts`（零分配轻量对象池粒子器）**：
   - 预分配固定上限（默认 128 个，软件渲染模式下自动降档至 48 个）的基础几何/小纹理粒子池，内置 3 种开箱即用发射模式：
     - **环境生命感**（慢速浮尘/火星/雪点，铺在 `weather` 层）；
     - **受击/破防爆发**（短生命周期方向性火花，铺在 `fx` 层）；
     - **资源飞入 HUD 轨迹**（二阶贝塞尔弧线从世界坐标飞向目标资源位，抵达触发 `plugin-feel` 计数滚动与音效）。
4. **补全 `reflectionPass.ts` + 扩展 `atmospherePass.ts` 质感叠层**：
   - 兑现 [`layers.ts`](../packages/plugin-pixel-stage/src/layers.ts#L13) 已预留的 `reflection` 层：提供可选轻量化水平倒影（翻转精灵低透明裁剪，无复杂水面扭曲 Shader，满帧安全）。
   - 在 [`atmospherePass.ts`](../packages/plugin-pixel-stage/src/atmospherePass.ts) 增加可选 `grainTexture` / `grainAlpha`（单张 128×128 静态平铺纸纹或微噪点，几乎零 GPU 开销，立刻消除塑料感电子味）。

---

### A4. `@game-kit/plugin-ui-kit` 游戏级 UI 器物组件库（根治 Web/SaaS 味）

**落点**：通过 `npm run new:plugin -- ui-kit` 生成 `packages/plugin-ui-kit/`（`requires: [UI_CORE_PLUGIN_ID]`，严格分离 `./pure` 模型与 DOM 视图；零 React/重框架依赖，纯 TS + CSS Custom Properties 消费 `theme.tokens.css`）

| 组件 | 解决的 AI 痛点 | 核心能力 |
|---|---|---|
| **器物面板与按钮（`createArtifactPanel` / `createArtifactButton`）** | 彻底消灭 `1px 细框 + CSS 渐变 + 居中纯字` 网页味 | 支持 `pixel-9slice` / `bevel-cut` / `paper-card` 三种器物外壳；内置悬停指示标、按压下沉物理位移、材质音效挂钩、短动词单行自适应（复用 `fitText`） |
| **双层滞后计量条（`createLagMeter`）** | 血量/护盾/能量变动生硬无打击感 | 主值即时跳变 + 滞后衰减白/红追尾条（纯数学插值在 `./pure`）+ 危险阈值脉动 + 可选整数刻度分段线（直观呈现 HTK 断点） |
| **Delta-Only Tooltip（`createDeltaTooltip`）** | AI Tooltip 满屏废话、堆满 `+0%` 与后台词 | 基于 `plugin-ui-core` 的 `PopoverManager`，纯函数过滤器自动隐藏 `0` 值与未变字段，仅高亮**相对当前状态的净增量**与触发联动图标 |
| **结果预览徽章（`createPreviewOverlay`）** | 策略操作靠心算、不知后果 | 直接消费内核 `ActionPreview`，在目标单位/资源栏上就地浮现预估增减、斩杀骷髅/破防标记与连锁序号角标 |
| **紧凑意图条（`createIntentBadge`）** | 文本长串解释敌人行为 | 图标 + 单数字呈现敌方意图/危机倒计时，悬停展开 1 句纯玩家语境后果说明 |

---

### A5. 反 AI 味自动审计与 `game-kit audit --visual` 闭环

**落点**：`packages/cli-guards/src/vocabulary.ts`、`packages/cli-guards/src/e2e.ts`、`packages/game-cli/src/auditCommand.ts`、`tools/asset-pipelines/build_vlm_rubric_pack.py`

1. **内置反 AI 味默认规则包（`@game-kit/cli-guards`）**：
   - **文案层（`DEFAULT_ANTI_AI_SLOP_RULES`）**：开箱检测后台开发词泄漏（如 `权重`/`抽取逻辑`/`单机`/`TODO`/`undefined`/`NaN`/`[object`）、中点串香肠（同一短串出现 ≥ 2 个 `·`）、无意义全零占位（`+0%` / `+0 `）。
   - **DOM/UI 层（`auditUiCraft(page)` 扩展 `e2e.ts`）**：在 Playwright 实机截图前自动检测：
     - 文本溢出截断（`scrollWidth > clientWidth + 2` 或 `scrollHeight > clientHeight + 2`）；
     - 主操作按钮字数过长（中文 > 8 字或英文 > 20 字符告警）；
     - 裸默认系统字体检测（未加载游戏主题字体且未应用 `theme.tokens.css` 变量）；
     - 原始黑底/白底无材质控件告警（advisory）。
2. **`build_vlm_rubric_pack.py` 升级（v2 Rubric）**：
   - 在现有 4 维基础上补充 2 维高杠杆审美审查（仅输出缺陷清单，不做自动重绘）：
     - `ui_game_craft`（1–5 分）：界面是否具备世界观器物质感，无网页后台/SaaS 表单感；
     - `depth_and_grounding`（1–5 分）：主体是否具备接触阴影、前后景 60-30-10 分离与焦点层次。
3. **打通 `game-kit audit --visual` 单命令闭环**：
   - 现状 `auditCommand.ts` 只跑无头数值，V2 增加可选 `--visual` 阶段（连接活跃 `?gameKitDev=1` 页面或消费指定截图目录），自动串联：`capture`（含 `frame-meta.json`）→ `audit_visual_readability.py`（像素/局部对比度/遮挡硬检）→ `auditUiCraft`（反 AI 味 UI 检查）→ 生成 5 帧事件 Contact Sheet 与 VLM 质检包路径，汇总进同一份审计 JSON。

---

## 四、支柱 B：数值建模、去偏诊断与红队攻防引擎（第二优先级）

> **核心目标**：消除现有诊断的硬编码失配与幸存者偏差，补齐“写代码前算清曲线”与“自动化红队挖漏洞”能力，让数值深度与体感公平逼近成熟商业工作室。

### B1. 升级 `GameAdapter` 上限诊断契约（修复现有硬编码失配）

**落点**：`packages/plugin-dev-console/src/protocol.ts`、`packages/game-cli/src/auditCommand.ts`

彻底移除 [`auditCommand.ts`](../packages/game-cli/src/auditCommand.ts#L194-L225) 中写死读取 `state.hull`（且方向相反）、`state.bag`、`state.doctrine`、`score > 0` 的脆弱逻辑，改为读取 `GameAdapter` 新增的可选纯声明钩子（未声明时安全降级为 `uncovered` 而非输出误导数字）：

```ts
// packages/plugin-dev-console/src/protocol.ts（增量扩展）
export interface PacingSample {
  /** 外部危机/生存压力（越大越危急，例如 1 - hp/maxHp 或 敌方威胁/防线承受力）。 */
  readonly pressure: number | null;
  /** 玩家当步产出/清场效率/推进力（越大越强）。 */
  readonly output: number | null;
  /** 可选：本步是否触发跨系统连锁/质变事件（用于统计首次质变时机与爆发集中度）。 */
  readonly synergyTriggered?: boolean;
  /** 可选：本步关键爆发值（如单回合总伤害/净收益，用于计算爆发集中度）。 */
  readonly burstValue?: number | null;
  /** 可选：本步是否处于“关键件未刷出/坏运气空窗”（用于统计 P95 旱季长度）。 */
  readonly droughtMiss?: boolean;
}

export interface GameAdapter<TState, TAction, TEvent, TCheckpoint> {
  // ...既有字段保持不变
  readonly extractPacing?: (state: TState, stepIndex: number, history: readonly TState[]) => PacingSample;
  readonly extractBuildTags?: (finalState: TState, history: readonly TState[]) => readonly string[];
  readonly classifyArchetype?: (finalState: TState, history: readonly TState[]) => string | null;
  readonly isWin?: (finalState: TState) => boolean;
  /** 可选：纯内核前置结果预演（同时服务 UI 透明决策与红队前瞻评估）。 */
  readonly previewAction?: (
    state: TState,
    action: TAction,
    params: Readonly<Record<string, ParameterValue>>,
  ) => ActionPreview | null;
}
```

### B2. 去偏协同评估与 4 项体感数值诊断（`packages/sim-tools/src/balance/`）

**落点**：升级 `packages/sim-tools/src/balance/pacingDiagnostics.ts`（全部保持 `advisoryOnly: true`，零 DOM / 零 Node I/O）

1. **去偏协同诊断（消除幸存者偏差）**：
   - **同进度分层共现（Stratified Co-occurrence Lift）**：按对局最终进度桶（`progressTier`）或已投入总成本桶（`spendTier`）分层后再算两两共现提升并加权汇总，避免“顺风活到后期买齐装备”制造的虚假正协同。
   - **单变量反事实剥离（`analyzeCounterfactualAblation`，可选）**：给定一组已成型高分/胜局种子与动作序列，提供 `suppressTag(overrides, tag)` 钩子，在同一批种子上单独禁用某词条/机制重跑，直接测量**因果边际贡献（Causal Delta）**——一眼揪出寄生在强流派里的“假协同真混子”。

2. **补齐 4 项高价值体感诊断器（只输出报告）**：
   - **`analyzeFirstSynergyTiming`（首次质变时机）**：统计触发首次 `synergyTriggered === true` 的进度百分位（P25 / P50 / P90）与从未触发占比——定位“前期坐牢太久”或“缺乏铺垫”。
   - **`analyzeBurstConcentration`（爆发集中度）**：基于每步 `burstValue` 计算 Top-10% 行动占全局总输出的占比与基尼/峰值比，判断是否存在清晰的“蓄势 → 爆发”曲线，而非全程平淡匀速磨血。
   - **`analyzeDroughtTail`（坏运气尾部旱季）**：统计连续 `droughtMiss` 最长连空长度的均值、P90 与 P95，直接量化极端非酋体验，指导何时启用 `@game-kit/plugin-fairness`。
   - **`analyzeBreakpointSensitivity`（整数拐点敏感度）**：复用现有 `runParameterSweep` 样本，扫描相邻步长的一阶差分峰值（`max |Δmetric / Δparam|`），自动标出引起胜率或行动次数**阶跃跳变**的关键整数阈值（如 3 刀杀变 4 刀杀、费用 15→16），让数值围绕真正有意义的拐点设计。

### B3. 轻量纯 TS 红队破局 Bot（`packages/sim-tools/src/balance/redTeamPolicy.ts`）

**落点**：新增 `packages/sim-tools/src/balance/redTeamPolicy.ts`

- **解决痛点**：手写固定规则 Bot 永远测不出设计师没想到的“逃课打法 / 无限刷分 / 极端超模组合”。
- **实现方案（纯 TS、零外部依赖、严格确定性）**：
  - 提供 `createLookaheadRedTeamPolicy(options)`：
    - 接收游戏自身的 `listLegalActions(state)`、`applyAction(state, action)` 与一个极简终局/局势估值函数 `evaluateState(state)`；
    - 在受控预算内（`depth: 1 | 2`、`maxBranchSamples`、`rolloutSteps`、`maxEvalsPerDecision`）执行 **Beam / Rollout 前瞻搜索**，自动寻找最大化目标收益的非常规动作序列。
  - 形成 **四线对照基准**：
    1. `random`（地板）：验证玩法不是纯掷骰子；
    2. `humanized-softmax`（普通直觉玩家）：验证上手宽容度与公平性；
    3. `heuristic`（设计师预期熟练打法）：验证核心循环主干健康度；
    4. `red-team-lookahead`（红队破局者）：若 `red-team` 在得分/胜率上远超 `heuristic` 且动作轨迹偏离预期，直接导出对应种子与操作序列作为**数值漏洞反例报告**。

### B4. 独立 opt-in 感知公平纯数学插件 `@game-kit/plugin-fairness`

**落点**：`npm run new:plugin -- fairness` → `packages/plugin-fairness/`（100% 纯 TS，零 DOM/Node I/O，仅依赖 `@game-kit/core` 的 `Rng`；**绝不进入 `@game-kit/core`**）

提供 4 个可序列化、可完全复现（纯不可变状态转移，天然适配 `repro` 与读档）的商业级体验平滑原语：

```ts
// packages/plugin-fairness/src/pure.ts（核心契约示意）
export interface BagState<T> { readonly remaining: readonly T[]; readonly pool: readonly T[]; }
/** 牌库/商店抽袋：耗尽前不重复，防止连续 N 次刷不出关键类型或连出废牌。 */
export function drawFromBag<T>(state: BagState<T>, rng: Rng): { readonly item: T; readonly next: BagState<T> };

export interface PrdState { readonly misses: number; }
/** 伪随机分布（Dota 式 PRD）：以名义概率 p 计算递增触发率 C*(misses+1)，削平连空与连爆尾部。 */
export function rollPrd(state: PrdState, nominalChance: number, rng: Rng): { readonly hit: boolean; readonly next: PrdState };

export interface PityState { readonly streak: number; }
/** 保底计数器：软保底递增 + 硬保底必出（例如连续 N 次未出核心构筑件必出）。 */
export function rollWithPity(
  state: PityState,
  baseChance: number,
  softStart: number,
  hardCap: number,
  rng: Rng,
): { readonly hit: boolean; readonly next: PityState };

/** 险胜锁血宽容（Last-Stand Grace）：满足阈值条件时将致命一击保留为 1 HP 并消耗一次冷却，制造极强翻盘张力。 */
export function applyLastStandGrace(
  currentHp: number,
  maxHp: number,
  incomingDamage: number,
  graceAvailable: boolean,
  minTriggerRatio?: number,
): { readonly nextHp: number; readonly graceConsumed: boolean; readonly triggered: boolean };
```

### B5. 写代码前数值骨架建模模板（Pre-Code Economy & Curve Check）

**落点**：`docs/BALANCE_SKELETON_TEMPLATE.md` + `tools/balance-models/`（按需极简复算脚本示例）

- 在进入 Phase 3 批量填表前，强制用 ≤ 60 行短脚本先算清并落盘四件事：
  1. **行动次数 / HTK 整数断点表**（前期小怪 2 刀、精英 4 刀、Boss 12 刀，明确哪类升级能跨过整刀阈值）；
  2. **动态复利现金流表**（顺着一次收益走到下一次真正花掉它的回合，核验是否滚雪球失控或资金断链）；
  3. **核心构筑凑齐率与 P90 等待回合**（精确组合概率复算，拒绝心算）；
  4. **职责波次压力预算**（按压力制造者 / 规则干扰者 / 节奏惩罚者拆分威胁，禁用纯指数乘血量）。

---

## 五、支柱 C：防退化玩法设计协议与意向白盒（第三优先级）

> **核心目标**：弥合“Skill 设计理念极高”与“写进代码退化成线性按钮”之间的鸿沟，让 Phase 1 的 3 分钟人类闸门能真正测出好机制的真实潜力。

### C1. 正交多原型协议与结构化规则交互矩阵

**落点**：更新 `docs/FEATURE_BRIEF_TEMPLATE.md`、`AGENTS.md`、`.agents/skills/game-design/references/design-core.md`

1. **正交性硬约束**：
   `experiments/<id>-v1..v3` 三个立项原型必须分别绑定不同的**核心张力轴**（至少覆盖以下正交维度中的 3 个不同组合），禁止换皮同构：
   - **空间/拓扑改写**（站位、相邻传染、路径阻断、地形破坏）
   - **资源双刃剑/过载**（越强越危险、以血/热/污染换爆发）
   - **时序/秩序连锁**（结算顺序改写、蓄势延爆、敌我共享回合时钟）
   - **规则对象化**（把默认前提变成可移动/可牺牲/可交易的实体）
2. **结构化规则交互矩阵（Rule Interaction Matrix）**：
   - 在 Brief 中强制附带一张紧凑矩阵表（行 = 触发源，列 = 被改写系统，格内 = 1 句话可见形态变化）。
   - 在内容表数据模型中推荐新增显式枚举字段 `designKind: 'linear_stat' | 'trigger_rewrite' | 'resource_convert' | 'spatial_rule'`，让 `validateContentPack` 能直接统计并报告“纯线性词条占比”（仅报告给人类审查，不设死阈值刷分）。

### C2. 纯内核 `previewAction`（前置结果预演）标准模式

**落点**：`packages/plugin-dev-console/src/protocol.ts`、`templates/starter-game/`、范例游戏切片

- 规定所有策略/卡牌/战棋类游戏在 `src/core/` 提供纯函数 `previewAction(state, action) -> ActionPreview`：

```ts
export interface ActionPreviewDelta {
  readonly targetId: string;
  readonly field: string;
  readonly before: number;
  readonly after: number;
  readonly lethal?: boolean;
  readonly tag?: 'positive' | 'negative' | 'risk' | 'synergy';
}

export interface ActionPreview {
  readonly legal: boolean;
  readonly reason?: string;
  readonly deltas: readonly ActionPreviewDelta[];
  /** 按触发顺序排列的连锁预览节点（供 UI/舞台高亮连线，玩家行动前一眼看穿多米诺骨牌）。 */
  readonly chainNodes?: readonly { readonly sourceId: string; readonly targetId: string; readonly label: string }[];
  readonly warnings?: readonly string[];
}
```

- **高杠杆价值**：一份纯函数 `previewAction` 同时赋能三条链路——① 玩家悬停零心算看懂连锁（直接对接 `@game-kit/plugin-ui-kit`）；② 敌方意图明牌；③ 供 `sim-tools` 校验“预览结果与真实 `applyAction` 确定性一致”（防止误导玩家）。

### C3. “意向白盒（Expressive Whitebox）”标准与 15 秒高光锚点

**落点**：`AGENTS.md`、`docs/FEATURE_BRIEF_TEMPLATE.md`

修正 V1“零美术白盒”导致爽感被掩埋的问题，将 Phase 1 升级为**意向白盒**：
- **严禁做**：最终精模、商店/局外养成、剧情对话、多章节地图、复杂菜单。
- **必须做（用最低成本表达真实手感）**：
  1. 用 3–4 种高区分度几何剪影 + 接触阴影区分角色/敌人/危险区；
  2. 接入 `plugin-feel` 阶梯连锁（`emitCascade`）+ `plugin-audio` 合成音连击升调，让核心高潮在 30 秒内用**眼和耳**真实感受到爽点节奏；
  3. 若为策略/卡牌类，必须接通 `previewAction` 的基础预演高亮；
  4. 每个白盒附带 1 条直达“**15 秒招牌高光时刻**”的 `?repro=` 场景入口，闸门 1 人类既可从头试玩 2 分钟，也可一键直看该机制的高潮上限。

---

## 六、V2 升级版 3+1 生产流水线（设计 · 数值 · 美术全对齐）

| 阶段 | AI 自主产出（新增 V2 硬交付件） | 自动化门禁与诊断报告 | 人类品味闸门（不可外包） |
|---|---|---|---|
| **Phase 1：正交意向白盒孵化** | 1. 输出正交规则交互矩阵 + ≤40 行 Brief<br>2. 在 `experiments/<id>-v1..v3` 产出 2–3 个**正交意向白盒**（带基础剪影、连锁节奏、合成音效、`previewAction` 与 15 秒高光 `?repro=`） | 跑 `game-kit audit`：P0-1 下限门禁全 Pass + 预览一致性校验 + 初版体感节奏报告 | **闸门 1（3 分钟）**：试玩过检意向白盒，挑出最让人上头的 **1 个机制魂**迁入 `games/<id>`，物理删除其余原型 |
| **Phase 2：Visual SSoT 与容器定调** | 1. 基于 3 套母版产出 2 套 `visual-bible.json` (v2) 并运行 `compile_visual_bible.py`<br>2. 在实机中装配 UI 器物库 + 接触阴影 + 质感叠层，输出 2 套静/动实机样张 | 跑 `game-kit audit --visual`：像素/局部对比度/遮挡硬检 + 反 AI 味 UI 审计全 Pass | **闸门 2（2 分钟）**：2 选 1 锁定全局色板、材质、字体与 UI 气质，后续禁止风格漂移 |
| **Phase 3：数值骨架、完整内容与表现装配** | 1. 先跑数值骨架复算脚本锁 HTK/复利拐点<br>2. 补全反平行协同内容与职责波次，按需接入 `@game-kit/plugin-fairness`<br>3. 用 `unify_2d_assets.py` + OKLab 图集统一全部资产，装配 2D 生命感 4 件套与 `plugin-audio` | 跑 `game-kit audit --visual`：<br>- 下限门禁全 Pass<br>- 去偏协同 / 首次质变 / 爆发集中 / P95 旱季 / 整数拐点报告<br>- 四线对照（含**红队破局 Bot** 反例）<br>- 5 帧事件 Contact Sheet + VLM v2 质检包 | **闸门 3（10 分钟）**：实机试玩完整局并审阅红队反例与诊断报告，下达导演级指令（删无感词条、调连锁拍子、补关键拐点、修审美瑕疵） |
| **Phase 4：盲测打磨交付** | 启用 `@game-kit/plugin-telemetry` 打试玩包，回收 5–10 份前 60 秒行为时间线与停滞卡点，定向修引导与清晰度 | 复跑全套 `audit --visual` + `verify:p3` 渠道验证，确认零回归 | **终局验收**：5–10 名陌生玩家盲测验证前 60 秒顺畅上手与中段复玩欲后发布 |

---

## 七、分阶段落地路线图（按 ROI 排序，严格短会话交付）

每个阶段独立建短会话交付、独立跑完验证命令，不写悬空无靶场的代码：

| 阶段 | 优先级 | 交付内容 | 靶场与验收标准 |
|---|---|---|---|
| **V2-Stage 1：视觉单一事实源与美术去缝合管线** | **P0（最高 ROI）** | 1. 升级 `visual_bible_schema.json` (v2) + `compile_visual_bible.py`<br>2. 落地 3 套视觉容器母版（`tools/asset-pipelines/presets/`）<br>3. `build_indexed_atlas.py` 切 OKLab 感知色距 + 新增 `unify_2d_assets.py` 四步去缝合脚本 | Python 自动化单测全绿（OKLab 色距、去毛边、背景降饱和、CSS/TS 编译产物校验）；实测对异源 PNG 完成一键统一重着色并过 `audit_visual_readability.py` |
| **V2-Stage 2：游戏级 UI 器物库 + 2D 生命感 4 件套 + 视觉审计闭环** | **P0** | 1. `npm run new:plugin -- ui-kit` 落地 `@game-kit/plugin-ui-kit`（9-slice 器物框/按钮、双层滞后条、Delta-Only Tooltip、结果预览徽章、意图条）<br>2. `plugin-pixel-stage` 补齐接触阴影、`spriteJuice`（弹簧形变 + 单体 60ms 闪白）、对象池粒子器、`reflectionPass` 与纸纹/噪点叠层<br>3. 扩展 `@game-kit/cli-guards` 反 AI 味规则 + 升级 `build_vlm_rubric_pack.py` (v2) + 接入 `game-kit audit --visual` | `npm run sync:paths`、`npm run check`、`npm test` 全绿；软件渲染与小游戏降级单测通过；在真实界面中截图验证彻底消除暗黑网页后台味与贴纸漂浮感 |
| **V2-Stage 3：数值契约修洞、去偏诊断、红队 Bot 与感知公平** | **P1** | 1. 扩展 `GameAdapter` 上限诊断与 `previewAction` 契约，清除 `auditCommand.ts` 硬编码<br>2. 升级 `pacingDiagnostics.ts`（分层/剥离去偏协同 + 首次质变/爆发集中/P95 旱季/整数拐点）<br>3. `sim-tools` 新增 `redTeamPolicy.ts` 轻量前瞻破局 Bot<br>4. `npm run new:plugin -- fairness` 落地纯数学 `@game-kit/plugin-fairness` | `packages/sim-tools` 与 `plugin-fairness` 保持 100% 零 DOM / 零 Node I/O（`check:boundaries` 通过）；单测覆盖幸存者偏差对照组、红队 Bot 检出预设漏洞用例、PRD/Bag/Pity 确定性复现 |
| **V2-Stage 4：设计协议升级与首款真 80+ 靶场实战验证** | **P1** | 1. 更新 `AGENTS.md`、`FEATURE_BRIEF_TEMPLATE.md`、`BALANCE_SKELETON_TEMPLATE.md` 与 `game-design` Skill 对齐正交原型、交互矩阵与意向白盒<br>2. **实战验真**：从 `experiments/` 孵化 1 款全新的强规则 2D 策略/卡牌新作，完整走通 V2 Phase 1–4（含 3 套视觉母版之一、UI 器物库、红队数值体检、5 人盲测） | 新作品完成真机 E2E、`audit --visual` 全绿、回收真实盲测时间线并产出复盘，据此微调 V2 工具链边界（不再仅以 `p1-2d-outpost` 工程靶场自证） |

---

## 八、验证清单（每次 V2 阶段交付必跑）

- `npm run sync:paths`（新增 `plugin-ui-kit` / `plugin-fairness` 或子路径导出后必跑）
- `npm run check`（`typecheck` + `check:boundaries`，确保纯入口零 DOM/渲染泄露）
- `npm test`（含新增视觉编译、OKLab 去缝合、UI 器物、生命感降级、去偏协同、红队 Bot、感知公平单测）
- `npm run build:starter` 与 `npm run build:starter:standalone`（确保零破坏既有模板与 Steam 隔离）
- `npm run game-kit -- audit --game <id>`（及带 `--visual` 的实机视觉与反 AI 味验收）
