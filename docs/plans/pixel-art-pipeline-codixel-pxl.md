# `mankidev/codixel` 与 `crsolver/claude-pxl` 深度评估与框架像素美术管线集成方案

> 状态：**M1 + M2 已落地并全量验收通过（2026-12-22）**
> 适用范围：`game-kit` 离线像素美术管线（`tools/asset-pipelines/`）、统一像素创作技能（`.agents/skills/pixel-art/`）、与现有 `pixelfx` / `pixel_forge.py` / `plugin-pixel-stage` / `game-design` 的分工协同
> 上游固定版本（2026-12-22 同步入仓）：
> - `https://github.com/crsolver/claude-pxl`（`v0.1.0`，commit `21fee41f7ecc`，MIT，34 文件 / 201.9 KB，已剔除 `docs/gallery/`）
> - `https://github.com/mankidev/codixel`（commit `604a9dcbcc4e`，MIT，仅 `core/pixel.js` + `LICENSE` / 91.2 KB，已剔除 71 MB `images/`）

---

## 1. 核心结论：值不值得引入？

**结论：两个仓库都非常值得引入，且二者高度互补，同时与已落地的 `pixelfx` 几乎不冲突。** 如果集成方式得当，可以把 `game-kit` 的像素美术能力从「有动态特效 + 基础色板去缝合」直接补齐为**全链路商业级像素生产栈**。

### 当前 `game-kit` 像素美术栈的真实短板

在已落地 `@game-kit/plugin-pixelfx`（244 个双缓冲特效）与 `@game-kit/plugin-pixel-stage`（HD-Pixel PixiJS v8 光照/自发光舞台）之后，AI 实际制作一款完整像素游戏时，仍存在 **3 个明显短板**：

1. **缺少“代码原生画物件/砖块/场景/小角色”的声明式 DSL**：现有 `tools/asset-pipelines/pixel_forge.py`（工作区未提交的 268 行 Pillow 脚本）仅提供基础图元与简单 2D 骨骼，没有左右镜像、自动描边、可复用 `_parts`、`stamp`/`scatter`/`tilemap`、增量补丁帧动画、低 token 坐标检视（ASCII 标尺）与实时绘制回放预览器。
2. **缺少“复杂生物/Boss 参考图转像素 + 2D 骨骼/脊柱蒙皮”管线**：AI 凭空写代码画复杂生物（巨龙、高精角色、四足动物）极易崩坏。现有 `unify_2d_assets.py` 只做了硬透明裁切 + 最近邻缩放 + OKLab 量化，缺少去背景侵蚀（`removeBg` + `erode`）、全尺寸量化后众数池化缩放（`mode: true` 保住 1px 眼睛/高光）、选区蒙皮骨骼（`Rig` + `ownerMap` + `ruler`）、脊柱弯曲（`bend`/`wave`）、光照感知双色描边（`selout` + `rimLight`）和 1px 消除 L 型拐角（`pixelPerfect`）。
3. **缺少“像素级工艺定量质检门禁”**：现有 `audit_visual_readability.py` 侧重全局对比度、背景饱和度和色板漂移，但不检查像素画自身的工艺缺陷——如 1px 孤立毛刺/突起/空洞（`edgeCheck`）、单色占比过半或色带两头未用满（`colorCount`）、对称/重复部件像素面积失衡（`partAreas`）、以及循环动画逐帧像素变化率过高导致的“沸腾/抖动”（帧间像素变动率 ≤ 20%）。

这两个仓库恰好分别精准击中上述短板：

| 维度 | `crsolver/claude-pxl`（`pxl`） | `mankidev/codixel` | 与现有 `pixelfx` 的关系 |
| --- | --- | --- | --- |
| **核心定位** | **声明式像素美术 DSL 编译器**：写紧凑 `.px.js`/`.px.ts` → 产出 1x PNG、图集 JSON、GIF、**切线空间法线图 `_n.png`**、以及**实时逐操作回放浏览器预览器** | **参考图转像素 + 2D 骨骼/脊柱动画 + 写实自然材质库 + 像素工艺定量审校方法论**（单文件 92 KB `core/pixel.js` + 51 KB 工艺规则） | 三者形成清晰铁三角：<br>• **`pixelfx`**：战斗 VFX / 魔法 / 打击顿帧<br>• **`pxl`**：物件 / 图标 / 地块 / 小角色 / 多层场景<br>• **`codixel`**：参考图转像素 / 复杂生物骨骼与脊柱 / 写实自然环境 / 工艺定量质检 |
| **协议与体积** | **MIT**；全仓 ~2.9 MB，剔除 `docs/gallery/` 后核心源码 + 类型 + 文档仅 **~180 KB** | **MIT**；全仓 **71 MB**（几乎全是 `images/` 演示 GIF），剔除 `images/` 后 `core/pixel.js` 仅 **92 KB**（2022 行） | **全部 MIT 商用安全**，但入仓必须走白名单同步脚本，**严禁提交 `codixel/images/`（71 MB）和 `claude-pxl/docs/gallery/`** |
| **依赖与运行时** | 零外部运行时依赖；TypeScript + Node ≥ 22.18（利用 `stripTypeScriptTypes`，本机 Node v22.19.0 原生兼容，且自带 `scripts/build.js` 可预剥离类型生成纯 JS） | 零外部运行时依赖；纯 CommonJS 单文件，仅依赖 Node 内置 `fs` / `zlib`，浏览器端可挂全局 `P` | 均适合离线资产构建工具链，零 npm 依赖膨胀 |

---

## 2. 逐仓深度拆解：真正的“干货”与必须避开的“坑”

### 2.1 `crsolver/claude-pxl`（`pxl`）

**最值得吸收的 5 项能力**：
1. **高复用声明式像素 DSL**：`mx` 左右镜像、`outline`/`outline8` 自动扩边、`base + swap` 一行换色、`_part` 部件复用、`stamp`/`tile`/`pattern`/`tilemap`/`scatter`（支持 `on`/`clip` 按底层色键约束笔刷）、`group` 定种子随机族、`anim` + `frame()` 补丁帧动画。
2. **极省 Token 的 AI 调试闭环**：`pxl ascii <file> <name>` 直接输出带 `x/y` 标尺的字符色键矩阵（修 1~2 像素无需反复看图），`pxl build --only` 局部增量编译，错误精确定位 `file:line:col` 并带 `"did you mean"` 提示，单个资产报错不阻断其余资产构建。
3. **法线贴图（`_n.png`）自动生成**：`bump("dome" | "bevel" | "luma")` 和小键盘方向网格 `normals(x, y, "789/456/123")` 自动计算浮雕法线并导出通用引擎切线空间法线图（`RGB = normal * 0.5 + 0.5`，平底 `#8080ff`），未来可直接升级 `@game-kit/plugin-pixel-stage` 的 2D 动态点光浮雕感。
4. **分层投影与场景编排**：`layer("shadow", { shade: true }, poly(...))` 沿色带自动压暗形成统一投影；`layers: true` 可逐层导出 PNG，天然适配视差卷轴与 `PixelStage` 分层。
5. **实时浏览器绘画回放（`pxl serve`）**：保存即重编，可在浏览器中逐条操作回放 AI 的绘画过程，非常适合人类主美/策划实时监工和微调。

**必须规避的 3 个坑**：
1. **默认色板与 `visual-bible.json` 割裂**：`pxl` 默认使用 `pico8`（也内置 `sweetie16`/`db16`/`endesga32`），若不桥接，AI 会直接用内置色板画图导致全作色系分裂。**解法**：提供桥接脚本把 `visual-bible.json` 自动编译为可 `include()` 的 `palette.px.js`（含 `pal(...)` 与 `ramps(...)`）。
2. **内置 `lighting()` / `glow()` 会污染漫反射色板并与 `PixelStage` 双重打光冲突**：`lighting.md` 明确说明其光照乘法会“主动脱离调色盘”。**解法**：制定明确规则——**静态标题图/纯烘焙背景**可用 `lighting()`；进入 `@game-kit/plugin-pixel-stage` 动态光照舞台的**角色、道具与可动前景**严禁开启烘焙 `lighting()`，应导出纯漫反射 + `_n.png` 法线 + 独立自发光层。
3. **`node:vm` 沙箱边界**：`src/node/load.ts` 用 `vm.runInContext` 执行 `.px.js`。它只适合**本地可信开发态离线编译 CLI**，**绝对不能**放进游戏运行时或加载不可信用户脚本。

### 2.2 `mankidev/codixel`

**最值得吸收的 5 项能力**：
1. **参考图转像素（Reference-to-Pixel）工业级细节**：`P.removeBg({ tol, flood, erode })` 去底除毛边；**先全尺寸 `P.quantize` 再 `P.resize(..., { mode: true })`** 解决平均缩放把眼睛糊成灰点的经典难题；`P.cleanup` 智能保住孤立高对比像素（眼珠/高光）；`P.smoothEdge` 消除 1px 凸起和 2px 肉瘤；`P.rimLight` + `P.selout` 做光照感知双色轮廓线；`P.pixelPerfect` 消除 1px 斜线 L 型拐角。
2. **2D 骨骼蒙皮与脊柱变形（AI 动画质变点）**：
   - 关节型角色/生物：`P.Rig` + `bone()` + `bind({ joint, paint })` + **`P.ruler()` 网格读坐标** + **`rig.ownerMap()` + `rig.legend()` 权重可视化检查**（先查蒙皮归属再做动画，杜绝肩膀跟着头转）。
   - 长条型生物/部件（龙、蛇、尾巴、披风、触手）：`P.bend(buf, sprite, rest, pose)` + `P.wave(...)` 沿脊柱曲线自然扭动。
   - 肢体运动学与体积：`P.ik` 两段式逆向运动学（膝/肘弯曲）+ `P.solid` 胶囊/椭圆融合受光体。
3. **像素工艺定量审校指标（最适合直接做成框架自动门禁）**：
   - `P.edgeCheck(buf)`：定量检测剪影毛刺（`nubs`）、1px 细条（`strips`）与内部空洞（`holes`）。
   - `P.colorCount(buf)`：检查色带利用率（防止单色占比 > 50% 或明暗两端荒废）。
   - `P.partAreas` / `P.balanceParts`：自动校准重复部件（叶片、花瓣、肢体）在遮挡后的真实可见像素面积。
   - **帧间像素变化率与物理换算**：平静区域帧间像素变化率 > 20% 即判定“动画过快/沸腾”，强制用真实物理速度换算为 `px/frame`。
4. **色带边界限定抖动（Band-Edge-Only Dither）+ 色相偏移色带**：`P.hueRamp` / `P.hueRampFrom`（冷暗暖亮色相偏移）配合 `P.band(v, n, x, y, strip)`——只在不同色阶交界窄带做抖动，色带内部保持干净平涂，彻底告别“全图颗粒脏噪点”和“僵硬塑料色块”。
5. **写实自然环境与无缝循环原语**：`P.surface`（高度场岩石/悬崖/苔藓光照）、`P.branchTree`/`P.conifer`/`P.leafFlicker`（微动叶缘）、`P.reflect`（水面倒影波纹）、`P.Gem`（光线追踪切面宝石）、`P.WBuf` + `P.wrapBlit` + `P.blitScaled`（无缝循环视差背景）。

**必须规避的 4 个坑**：
1. **71 MB 图片仓库体积陷阱**：绝对禁止直接 clone 或 submodule 引入 `images/`，同步脚本必须只白名单拉取 `core/pixel.js` 与 `LICENSE`。
2. **第 4 节特效库与已落地的 `pixelfx` 重叠**：`codixel` 中的 `novaSmoke`/`Breath`/`HellFire`/`Flame`/`Smoke`/`beams` 功能远不如已集成的 244 个双缓冲 `pixelfx` 丰富，且缺少 `color`/`light` 分离与 `actTiming`。集成时应**明确禁用 `codixel` 做战斗特效**，统一归口 `pixelfx`。
3. **原 `SKILL.md` 达 51 KB（约 1.3 万 Token）且强锁交互停顿**：原文档极度冗长，且硬性要求“每做一步都停下来问用户”“用户点头前严禁生成游戏文件”，直接照搬会严重挤占上下文窗口，也会打断自动化/批量资产生产。**解法**：只提炼可操作规则（精简至 ~4 KB 参考文档），把交互确认改为遵循 `game-kit` 现有授权边界。
4. **纯离线单文件 CJS，无 TS 类型**：`core/pixel.js` 是 2022 行非模块化的 CommonJS 脚本，混有 `require('fs')`/`require('zlib')`。**严禁进入 `packages/*` 游戏运行时**，只作为离线 `tools/asset-pipelines/` 工具引擎使用。

---

## 3. 推荐集成架构：离线工具链归口 + 单一统一技能（避免三技能打架）

### 3.1 总体架构分层（与 `pixelfx` / `PixelStage` 无缝咬合）

```text
                ┌──────────────────────────────────────────────────────────┐
                │          game-kit 视觉单一事实源 (visual-bible.json)       │
                │   compile_visual_bible.py → themeTokens / palette.px.js  │
                └──────────────┬─────────────────────────┬─────────────────┘
                               │                         │
        ┌──────────────────────▼───────────┐   ┌─────────▼────────────────────────┐
        │ 轨道 A：代码原生声明式资产          │   │ 轨道 B：参考图转像素 + 骨骼/自然材质 │
        │ tools/asset-pipelines/pxl/       │   │ tools/asset-pipelines/codixel/   │
        │ (MIT 净版 claude-pxl, ~180 KB)   │   │ (MIT 净版 core/pixel.js, ~95 KB) │
        │ • 道具/图标/地块/建筑/小角色/场景  │   │ • 复杂生物/Boss 参考图转像素      │
        │ • pxl ascii 标尺 + pxl serve 监工 │   │ • Rig/ownerMap/bend/ik 骨骼动画  │
        │ • 自动导出 _n.png 切线空间法线图  │   │ • surface/branchTree/reflect/Gem │
        └──────────────┬───────────────────┘   └─────────┬────────────────────────┘
                       │                                 │
                       └──────────────┬──────────────────┘
                                      ▼
           ┌───────────────────────────────────────────────────────────┐
           │ 统一交付桥 & 像素工艺定量门禁 (tools/asset-pipelines/)       │
           │ • pxl_cli.mjs:     Visual Bible 注入 + 导出 PixelStage清单  │
           │                    + 自动登记 asset-provenance.json        │
           │ • codixel_cli.mjs: 去底/量化/骨骼检查/打包 + 溯源登记       │
           │ • audit_pixel_craft.mjs: 基于 codixel 算法检查所有像素产出  │
           │   (edgeCheck 0毛刺 / colorCount 色带覆盖 / 帧间变动<=20%)   │
           │ • validate_asset_manifest.py + audit_visual_readability.py│
           └──────────────────────────┬────────────────────────────────┘
                                      ▼
        ┌─────────────────────────────────────────────────────────────────┐
        │ 运行时表现层：@game-kit/plugin-pixel-stage + @game-kit/plugin-pixelfx │
        │ • 静态/动画精灵图集 + 独立自发光层 + (可选 M3) 法线图动态受光       │
        │ • 战斗特效与打击顿帧仍由 @game-kit/plugin-pixelfx 独家负责         │
        └─────────────────────────────────────────────────────────────────┘
```

### 3.2 目录与命令规划（坚持“离线构建工具归 `tools/`，不污染运行时 `packages/`”）

1. **上游合规同步脚本（与 `scripts/sync-pixelfx.mjs` 同范式）**：
   - `scripts/sync-pixel-tools.mjs`（或拆为 `sync-pxl.mjs` + `sync-codixel.mjs`）：
     - 固定两个上游仓库的精确 Commit SHA，写入 `UPSTREAM_PIN.json`；
     - `claude-pxl` 白名单同步至 `tools/asset-pipelines/vendor/pxl/`（仅 `src/`、`bin/`、`scripts/build.js`、`types/`、`LICENSE`、2~3 个精简示例；**硬拦截 `docs/gallery/`**）；
     - `codixel` 白名单同步至 `tools/asset-pipelines/vendor/codixel/`（仅 `core/pixel.js`、`LICENSE`；**硬拦截 `images/` 与任何 >500 KB 二进制**）。
2. **统一 CLI 封装（根 `package.json` 暴露，所有预览默认输出 `.local/` 不污染 Git）**：
   - `npm run pxl:init-palette -- --bible <visual-bible.json> --out <art/palette.px.js>`：把 Visual Bible 编译为 `pxl` 原生 `pal()` + `ramps()` 预设文件；
   - `npm run pxl:build -- <file.px.js> [--only ...] [--out ...] [--provenance ...]`：编译资产、把 `_preview/` 导流至 `.local/pxl-previews/`、生成兼容 `PixelStage` 的 TS 清单并自动更新 `asset-provenance.json`；
   - `npm run pxl:ascii -- <file.px.js> <asset>`：低 token 坐标像素矩阵检查；
   - `npm run pxl:serve -- <file.px.js>`：启动浏览器实时逐操作绘画回放器；
   - `npm run pixel:audit -- <png-or-sheet> [--frames ...] [--max-delta 0.2]`：基于 `codixel` 核心指标（`edgeCheck` + `colorCount` + 帧间像素变动率）执行定量像素工艺门禁，同时覆盖 `pxl`、`codixel` 与手工/外部像素 PNG。
3. **与既有 Python 管线的协同与边界**：
   - `compile_visual_bible.py`：仍是全仓色彩唯一事实源，新增输出可直接给 `pxl` 与 `codixel` 消费。
   - `unify_2d_assets.py` / `build_indexed_atlas.py`：保留给通用 2D / 索引调色板替换场景（尤其是外部 CC0/itch.io 现成素材批处理）。
   - `pixel_forge.py`（当前工作区未提交文件）：集成 `pxl` + `codixel` 后，新像素项目推荐优先用 `pxl`（声明式物件/场景）与 `codixel`（参考图/骨骼/写实材质），`pixel_forge.py` 可保留作纯 Python/Pillow 轻量备选，无需强删。

### 3.3 Skill 组织方案：合并为 1 个顶层 `.agents/skills/pixel-art/`（而非并列塞 3 个技能）

**为什么不分别建 `.agents/skills/pxl/` 和 `.agents/skills/codixel/`？**
- 两个仓库都会在用户说“帮我画个像素角色/场景/道具”时同时触发，造成意图路由冲突；
- `codixel` 原版 `SKILL.md` 高达 51 KB，每次触发都会浪费大量上下文并触发过度停顿；
- 最终用户关心的是「我要做像素美术」，而不是先自己判断该用 `pxl` 还是 `codixel`。

**推荐的 Skills 布局（清晰二分，零冲突）**：
- `.agents/skills/pixelfx/`（已落地）：**专攻像素 VFX、法术、打击特效与 `act` 顿帧演出**。
- `.agents/skills/pixel-art/`（新建，渐进式披露）：**专攻像素角色、生物、道具、图标、地块、图集与场景制作**，内部结构精炼：
  - `SKILL.md`（~3~4 KB）：清晰决策树——
    - 小/中尺寸精灵、图标、地块、建筑、多层场景、法线图 → 走 **轨道 A（`pxl` DSL）**；
    - 复杂有机生物/Boss 参考图转像素、2D 关节骨骼/脊柱弯曲动画、写实自然地貌/水/树/宝石 → 走 **轨道 B（`codixel` `core/pixel.js`）**；
    - 火焰/爆炸/斩击/光束/天气/受击特效 → 直接转交 **`.agents/skills/pixelfx/SKILL.md`**；
    - 强制统一守则：先绑 `visual-bible.json`、先看 1× 原图 + 放大网格图、过 `pixel:audit` 定量门禁（0 毛刺/空洞、色带利用充分、循环帧变动率可控）、自动登记 `asset-provenance.json`、最终回实机画面复验。
  - `references/pxl-dsl.md`：精简整理 `claude-pxl` 核心语法、反伪噪点铁律（No filler noise）、`pxl ascii` 补丁迭代法。
  - `references/pxl-lighting-normals.md`：仅在需要烘焙光照或 `_n.png` 法线贴图时按需加载，明确标注与 `PixelStage` 动态光照的防重打光边界。
  - `references/codixel-ref-and-rig.md`：精炼提纯 `codixel` 最核心的参考图转像素（全尺寸量化 + `mode: true`）、`Rig`/`ownerMap`/`ruler`/`bend`/`ik`、色相偏移 + 边界限定抖动、物理运动速度换算与自审清单（彻底剔除冗余 VFX 与死板停顿话术）。
- 在 `.agents/skills/game-design/references/{art-direction,art-craft}.md` 中补充轻量路由，指向 `.agents/skills/pixel-art/SKILL.md`（并继续坚守「非像素画风一票否决」）。

---

## 4. 备选方案对比与否决理由

| 方案 | 优点 | 缺点与否决理由 | 结论 |
| --- | --- | --- | --- |
| **A. 原封不动把两仓 clone 为两个独立 Skill** | 零开发量 | `codixel` 拉入 71 MB GIF + 51 KB 超重提示词；与 `pixelfx` 特效重叠；`pxl` 默认 `pico8` 破坏 Visual Bible；两技能触发冲突 | **否决** |
| **B. 只集成 `claude-pxl`，放弃 `codixel`** | 轻量干净，纯 TS | 面对复杂生物/Boss/参考图转像素、2D 骨骼蒙皮和像素毛刺定量检测时能力仍空白 | **次选（若预算极紧可先做 M1）** |
| **C. 把两者包装成 `packages/plugin-*` 运行时包** | 表面与 `plugin-pixelfx` 对称 | `claude-pxl` 含 `node:vm`，`codixel` 为 92 KB 含 `fs/zlib` 的 CJS；两者本质是**离线编译器**，放进 `packages/` 违反框架最小运行时原则 | **否决** |
| **D. 离线 MIT 净版内置至 `tools/asset-pipelines/vendor/` + Visual Bible 桥接 + 定量工艺门禁 + 统一 `pixel-art` 技能** | 总增量仅 **~280 KB** 纯代码（零外部依赖、100% MIT 干净）；精准补齐声明式像素画、参考图转像素、骨骼/脊柱动画、法线图与定量门禁；与 `pixelfx` 零冲突且上下文轻量 | 需编写同步脚本、Visual Bible 桥接、定量审计 CLI 与精炼技能文档 | **推荐采纳** |

---

## 5. 分阶段实施路线（待拍板后执行）

1. **阶段 M1：净版工具链入库 + Visual Bible 桥接 + 工艺定量门禁**
   - 编写 `scripts/sync-pixel-tools.mjs`，固定 SHA 拉取 MIT 净版 `claude-pxl`（无 `docs/gallery/`）与 `codixel/core/pixel.js`（无 `images/`）至 `tools/asset-pipelines/vendor/{pxl,codixel}/`，硬校验体积与禁止路径。
   - 实现 `tools/asset-pipelines/pxl_cli.mjs`（含 `visual-bible.json` → `palette.px.js` 生成、`build`/`ascii`/`serve` 封装、`.local/pxl-previews/` 隔离、`asset-provenance.json` 自动登记）。
   - 实现 `tools/asset-pipelines/audit_pixel_craft.mjs`（基于 `codixel` 的 `edgeCheck`、`colorCount`、`partAreas`、帧间像素变动率检测），可作为独立 CLI 或接入资产门禁。
2. **阶段 M2：统一技能 `.agents/skills/pixel-art/` + 测试验收**
   - 落地精炼版 `.agents/skills/pixel-art/SKILL.md` 及 3 份按需参考手册，更新 `game-design` 路由与 `tools/asset-pipelines/README.md`。
   - 新增自动化测试 `tests/pixelArtTools.test.ts`（合规与禁大图校验、Visual Bible → `pxl` 编译 + `_n.png` 法线图产出 + `validate_asset_manifest.py` 联检、`codixel` 参考图量化/`Rig`/`bend`、以及 `audit_pixel_craft.mjs` 正反样本拦截），并跑通全仓验证套件。
3. **阶段 M3（可选远期演进）：`@game-kit/plugin-pixel-stage` 动态法线图光照扩展**
   - 当具体 HD-Pixel 商业项目需要点光源与砖墙/角色立体浮雕实时联动时，再为 `plugin-pixel-stage` 扩展消费 `pxl` 产出的 `_n.png` 切线空间法线图，避免过早抽象。

---

## 6. 证据与核查记录

- **已核查 `crsolver/claude-pxl`（`main`, v0.1.0）**：
  - `LICENSE`：MIT（2026 crsolver）。
  - `package.json` & `bin/pxl.js` & `scripts/build.js`：确认零运行时依赖，Node ≥ 22.18 原生 type-stripping，自带 `build.js` 可生成纯 JS `dist/`。
  - `src/index.ts`、`src/node/load.ts`、`src/node/output.ts`、`src/core/normals.ts`：确认 `src/core/` 无 Node API，`load.ts` 使用 `node:vm`，`normals.ts` 支持 `dome`/`bevel`/`luma` 及小键盘手绘法线并导出标准切线空间 `_n.png`。
  - `SKILL.md`、`reference.md`、`lighting.md`：确认反伪噪点规则、`pxl ascii`、`pxl serve`、以及 `lighting()` 会脱离调色盘的设计特征。
- **已核查 `mankidev/codixel`（`main`）**：
  - `LICENSE`：MIT（2026 mankidev）。
  - 仓库根目录与 `images/`：确认 71 MB 体积主要来自 27 个演示 GIF/PNG，核心代码仅 `core/pixel.js`（92,274 字节，2022 行，仅 `require('zlib')` 与 `require('fs')`）。
  - `README.md` & `SKILL.md`（完整 348 行，51,403 字节）：确认包含参考图转像素、`Rig`/`ownerMap`/`ruler`/`bend`/`ik`/`solid`、色相偏移 + 边界限定抖动、`edgeCheck`/`colorCount`/`partAreas`/帧间像素变动率量化审校、以及与 `pixelfx` 重叠的第 4 节特效。

## 7. 已拍板决策、`pixel_forge.py` 定位与落地交付清单

用户已确认全部三项决策并落地 M1 + M2：
1. **范围**：按方案 D 一次性落地 MIT 净版 `pxl` + `codixel/core/pixel.js` + Visual Bible 桥接 + `audit_pixel_craft` 定量门禁 + 统一顶层技能 `.agents/skills/pixel-art/`。
2. **源码入仓**：剔除所有演示图/视频后的净版纯源码（合计 293.1 KB）直接随仓提交，由 `scripts/sync-pixel-tools.mjs` 与 `UPSTREAM_PIN.json` 保障合规与可复现同步。
3. **`tools/asset-pipelines/pixel_forge.py` 分析与处置结论**：
   - **定位与独特优点**：纯 Python + Pillow 参数化 2D 矢量骨架索引像素引擎（`PixelPalette`、`PixelCanvas`、`axis`/`segment` 局部骨变换、`MaxFilter(3)` 自动 1px 暗墨描边、一键生成**伴生白色受击闪图集** `to_hitflash_rgba` 与锚点紧排 TS 清单 `pack_indexed_atlas`）。与 `codixel` 对**既有位图**做旋转蒙皮不同，`pixel_forge.py` 在骨骼局部坐标系下直接光栅化图元，旋转肢体/刀刃时**零位图旋转锯齿**；且已被 `games/slapblade/scripts/build_slapblade_art.py` 实际依赖。
   - **处置方案**：**完整保留 `pixel_forge.py`**，将其作为 `.agents/skills/pixel-art/SKILL.md` 中的**轨道 C（Python 参数化矢量骨架 + 伴生白闪图集）**与轨道 A（`pxl` 声明式物件/地块/场景/法线图）、轨道 B（`codixel` 参考图转像素/位图骨骼与脊柱/写实材质）形成互补，所有三条轨道的产出统一接受 `npm run pixel:audit` 定量门禁检验。

### 落地文件清单
- 上游合规同步脚本：`scripts/sync-pixel-tools.mjs`（白名单同步，硬拦截 `images/`、`docs/gallery/`、所有图片/视频/字体扩展名与 >256 KB 文件；自动为 `codixel` 生成 `"type": "commonjs"` `package.json` 与 `pixel.d.ts` 使 ESM 导入零摩擦）
- MIT 净版离线工具库：
  - `tools/asset-pipelines/vendor/pxl/`（34 文件，201.9 KB，含 `LICENSE`、`UPSTREAM_PIN.json`）
  - `tools/asset-pipelines/vendor/codixel/`（`LICENSE`、`core/pixel.js`、`core/pixel.d.ts`、`package.json`、`UPSTREAM_PIN.json`，91.2 KB）
- 框架桥接 CLI 与定量门禁：
  - `tools/asset-pipelines/pxl_cli.mjs`（+ `.d.mts`）：`init-palette`（`visual-bible.json` → `palette.px.js`）、`build`（预览自动隔离至 `.local/pxl-previews/`，自动写入 `asset-provenance.json`）、`ascii`、`list`、`serve`
  - `tools/asset-pipelines/audit_pixel_craft.mjs`（+ `.d.mts`）：基于 `codixel` 的定量工艺门禁（`edgeCheck` 剪影毛刺/细条/空洞、`colorCount` 色带覆盖与防色数膨胀、半透明毛边检测、动画 strip/grid 防重复帧与防沸腾帧间变动率）
  - 根 `package.json` 新增 `pixel-tools:sync`、`pxl:{init-palette,build,ascii,list,serve}`、`pixel:audit`；更新 `tools/asset-pipelines/README.md` 第 9 节
- 统一顶层创作技能与路由：
  - `.agents/skills/pixel-art/SKILL.md`
  - `.agents/skills/pixel-art/references/{pxl-dsl,pxl-lighting-normals,codixel-ref-and-rig}.md`
  - 更新 `.agents/skills/game-design/references/{art-direction,art-craft}.md` 交叉路由
- 自动化测试：`tests/pixelArtTools.test.ts`（4 项测试覆盖 MIT 与零媒体体积合规、Visual Bible → `pxl` + `_n.png` + 预览隔离 + `validate_asset_manifest.py` 联检、`codixel` 去底/骨骼/轮廓、`auditPixelCraft` 正反样本门禁）

### 实测验证结果（2026-12-22）
- `npm run pxl:ascii -- tools/asset-pipelines/vendor/pxl/examples/basics.px.js slime`：正常输出带 x/y 标尺的字符色键矩阵
- `npm run typecheck`：46/46 自动发现 TS 工程通过
- `npm run check:boundaries`：65/65 纯模块/边界入口通过
- `npm test`：82 个测试文件、449 项测试全绿（含 `tests/pixelArtTools.test.ts` 4/4）

### 后续可选演进（M3）
- 当某款 HD-Pixel 项目需要动态点光源与 `pxl` 导出的 `_n.png` 切线空间法线图实时联动时，再为 `@game-kit/plugin-pixel-stage` 增加轻量法线受光 shader。

---

## 8. 补充评估与定向蒸馏落地：`xikhar/pixelcore`（v0.3.0，MIT）— **不引全仓，第一层 + 第二层（D1–D6）已全量蒸馏落地**

> 调研基准：`https://github.com/xikhar/pixelcore`（commit `main` / v0.3.0，MIT，3,431 stars，2026-12-22 核查 `README.md`、`SKILL.md`、`CHANGELOG.md`、`assets/engine/`、`scripts/`、`references/`）。

### 8.1 真实形态核查
- `pixelcore` **不是**轻量像素资产工具，而是一套**完整独立的 WebGL2 像素引擎 + 45~90 分钟计时审图生产体系**：
  - `assets/engine/` 包含 **146 个 ES 模块**（仅 `gfx/renderer.js` 即 185 KB），自带 `app`、`ui`、`audio`、`phys`、`world`、`anim`、`fxkit`、`live`、`paint` 全套框架；
  - `references/` 达 **925 KB**（16 份文档），`scripts/` 达 **750 KB**（仅 `round.mjs` 即 273 KB），且强依赖本地 Chrome/Chromium Headless WebGL2 渲染与强制 `round.mjs --handover` 计时预算流程；
  - 核心范式明确为 **“No sprite sheets, no pre-drawn bitmaps”**（全程序化延迟 2D 光照 + LUT 色板吸附）；
  - **画廊事实核验**：其 README 展示的 11 张作品中，仅 2 张动态循环（`glasshouse-afternoon`、`clocktower-interior-dusk`）是引擎实际渲染产物，下方 9 张高精细场景/UI/角色图 README 原文已明确标注为**图像生成模型（Image Model）以引擎渲染为风格参考生成的静态图再做像素对齐**，并非引擎实时算光产出。

### 8.2 否决整仓集成的 3 个硬理由
1. **与 `game-kit` 架构全面冲突**：其自带的 `app`/`phys`/`ui`/`audio`/`world`/`gfx` 与 `@game-kit/core`（DOM-free 确定性规则层）+ `@game-kit/plugin-pixel-stage`（PixiJS v8）+ `plugin-audio`/`ui-kit`/`feel` 全面重叠且理念相反（反 sprite-sheet、渲染与逻辑耦合在页面主循环内）。
2. **上下文与工程维护负担过重**：925 KB 参考文档 + 750 KB 编排脚本 + 强锁 45~90 分钟流程，且其 Skill 触发词覆盖几乎所有 2D/像素/平台跳跃/UI/动画请求，放进 `.agents/skills/` 会与现有 `game-design`、`pixel-art`、`pixelfx` 产生严重路由冲突。
3. **已有更契合的轻量替代栈**：框架已落地总计仅 ~293 KB 的 `pxl` + `codixel` + `pixel_forge.py` + `pixelfx`，零 Chrome 依赖、毫秒级离线出图，且天然契合 `visual-bible.json` 与 `PixelStage`。

### 8.3 全量可蒸馏优点矩阵（按投入产出比与架构适配度分 3 层）

深入核查 `checks.md`、`style.md`、`translate.md`、`gfx/palette.js`、`gfx/passes/lut.js`、`gfx/shaders/lut.glsl.js`、`paint/form-likeness.js`、`anim/readable.js` 后，将 `pixelcore` 所有可蒸馏能力分为三层：

#### 第一层：立刻可集成（零架构冲突、纯代码总量 < 400 行、ROI 极高）

| 编号 | 可蒸馏能力 | `pixelcore` 源码出处 | 解决 `game-kit` 的什么真实痛点 | 集成落点 |
| --- | --- | --- | --- | --- |
| **D1** | **像素噪点双指标（`specks` vs `ditherField`）+ 整帧构图健康度** | `references/checks.md §2`、`scripts/look.mjs` | 现有 `audit_pixel_craft.mjs` 只查剪影边缘毛刺，未检平区孤立杂点（`specks ≤ 0.15%`）、3×3 棋盘格脏抖动（`ditherField ≤ 0.25%`）、最大纯色块（`largestFlat ≤ 2.5%`）、死黑无细节块（`dead8 ≤ 15%`）与高光过曝（`hot ≤ 0.5%`） | 扩展 `tools/asset-pipelines/audit_pixel_craft.mjs`（新增 `--mode scene` 及 `specks`/`ditherField` 默认检测） |
| **D2** | **循环动画防闪烁/突跳/伪运动统计（`PULSE` / `LARGE STEP` / `FAINT MOVER`）** | `references/checks.md §7`、`scripts/record.mjs` | 现有帧间变动率仅看最大值，易漏掉「周期性整屏闪色 `PULSE`（≥8% 像素同步跳变）」「单帧异常突跳 `LARGE STEP`（≥6× 中位数）」及「原地 1px 抖动不构成有效位移的 `FAINT MOVER`」 | 扩展 `tools/asset-pipelines/audit_pixel_craft.mjs` 的多帧 `transitions` 统计与判定 |
| **D3** | **归一化形状相似度去重检查（`regionSign` + `signLikeness`）** | `assets/engine/paint/form-likeness.js`（~120 行零依赖纯 JS） | 捕获 AI 做地块/怪物/props 变体时常见的「换噪点或镜像复制同一轮廓（相似度 ≥ 0.88）」廉价模板感 | 蒸馏为 `audit_pixel_craft.mjs --mode twins`（支持检查图集/多精灵目录的重复孪生体） |
| **D4** | **角色 1× 可读性尺度规则 + 地面脚底自适应对比线 + 反 AI 像素失误直修手册** | `anim/readable.js`、`references/style.md §3, §10, §12, §13, §16`、`translate.md §2` | 补齐实测工程铁律：角色最低身高与 24px 面部阈值（`FACE_MIN_H`）、深浅地面自适应 1px 脚底对比线（防暗地吞腿）、**“闪火焰不闪投射光”**（指导 `PixelStage` `PointLight.flicker` 调参防整墙沸腾）、反默认像素套路（禁世界黑框/枕头阴影/假光环圆盘/默认赛博朋克）、多输入权威表与 20 条常见失误直修表 | 提纯为 ~4 KB `.agents/skills/pixel-art/references/pixel-critique.md` 挂入 `pixel-art` 技能；并在 `audit_visual_readability.py` 中按需补充局部 `colorDistance`（< 0.12 隐身警戒） |

#### 第二层：中长期可选升级（面向旗舰 HD-Pixel 商业项目，纳入 M3）

| 编号 | 可蒸馏能力 | `pixelcore` 源码出处 | 带来的视觉跃升 | 集成落点 |
| --- | --- | --- | --- | --- |
| **D5** | **光照后 Oklab 3D LUT 色板吸附 + 混合色带生成（`litRamp`/`mixRamps`）+ 有序渐进切光（`spreadThreshold`）** | `gfx/palette.js`、`gfx/passes/lut.js`、`gfx/shaders/lut.glsl.js` | 让 `@game-kit/plugin-pixel-stage` 的动态点光在最终输出时可选吸附回严格复古调色盘（消除真彩渐变割裂感与灯光灰环），并在昼夜切光时按固定像素阈值渐进过渡不闪屏 | 作为 `@game-kit/plugin-pixel-stage` 可选后处理 Pass（`createPaletteSnapPass`）与 `./pure` 色带混合工具 |
| **D6** | **轻量 2D 切线空间法线受光 Pass** | `gfx/passes/composite.js` 思路 + 本仓已落地的 `pxl` `_n.png` | 消费 `pxl` 产出的 `_n.png` 法线图让砖墙/角色对 `PointLight` 呈现真实体积明暗，仅需轻量 PixiJS Filter，无需 GI 与 G-Buffer 重引擎 | `@game-kit/plugin-pixel-stage` 可选法线光照扩展（M3） |

#### 第三层：明确否决不集成（防止框架腐化与技能打架）
- **否决**：146 模块独立引擎（`app`/`phys`/`ui`/`audio`/`world`/`anim`/`live`）、273 KB `round.mjs` 与 45–90 分钟强制计时 `HAND OVER` 编排、925 KB 原始参考手册及抢占全局触发的原版 `SKILL.md`。
- **外部独立用法**：若未来确需制作不依赖游戏引擎的纯程序化像素风**宣传海报或 6 秒无缝氛围循环背景**，可在独立临时目录按需使用 `pixelcore` 导出 PNG/GIF，再经 `visual-bible` 统一与溯源登记进入游戏，不合入 `game-kit` 主框架。

### 8.4 第一层 + 第二层（D1–D6）落地清单与实测验证（2026-12-22）
- **第一层（D1–D4）**：
  - `tools/asset-pipelines/audit_pixel_craft.mjs`（+ `.d.mts`）：新增 `measureSpecksAndDither`、`measureSceneMetrics`、`computeRegionSign` / `compareRegionSigns` / `auditTwinSprites`，支持 `--mode sprite | scene | twins`、`--check-specks`、`--dark`、`--calm`、`--check-pulse`、`--check-mover`，可检测 `SURFACE_SPECKS`、`WIDE_DITHER_FIELD`、`SCENE_FLAT_REGION`、`SCENE_OVER_FLAT`、`SCENE_LOW_CONTRAST`、`SCENE_DEAD_DARK_BLOCKS`、`SCENE_HOT_OVEREXPOSED`、`MOTION_PULSE`、`LARGE_FRAME_STEP`、`FAINT_MOVER` 与 `TWIN_SPRITES`。
  - `.agents/skills/pixel-art/references/pixel-critique.md` + `SKILL.md` 路由更新：沉淀多输入源权威表、角色 24px 面部门槛与自适应脚底对比线、“闪火焰不闪投射光”铁律、反 AI 像素套路与高频失误直修表。
- **第二层（D5–D6，集成于 `@game-kit/plugin-pixel-stage`）**：
  - `packages/plugin-pixel-stage/src/paletteLut.ts`（经 `./pure` 导出，零 DOM / 零 PixiJS）：`hexToLinear`、`hexToOklab`、`oklabToHex`、`rampFrom`、`gradeColor`、`litRamp`、`mixRamps`、`buildPalette`、`extractVisualBibleColors`、`nearestPaletteColor`、`buildPaletteLUT`（打包为 2D Strip LUT 兼容所有 WebGL1/WebGL2/ANGLE 后端）、`spreadThreshold`（64 级有序切光阈值）。
  - `packages/plugin-pixel-stage/src/paletteSnapFilter.ts`：`createPaletteSnapFilter`（PixiJS v8 `Filter`，支持世界坐标锚定 Bayer 4×4 抖动与双调色盘有序渐进切光 `setPaletteB` / `setSpread`）。
  - `packages/plugin-pixel-stage/src/normalLightFilter.ts`：`createNormalLightFilter`（PixiJS v8 `Filter`，直接消费 `pxl` 产出的 `_n.png` 切线空间法线图，支持环境光、方向主光 + 至多 4 盏动态点光与 `litClamp` 峰值限幅，可叠加在 `PaletteSnapFilter` 之前）。
  - `packages/plugin-pixel-stage/src/plugin.ts` & `src/index.ts`：已挂入 `PixelStageService`（`createPaletteSnapFilter` / `createNormalLightFilter`）并在 `ctx.onDispose` 自动回收全部 GPU 资源。
- **全仓验收结果**：
  - `npm run typecheck`：46/46 TS 工程通过
  - `npm run check:boundaries`：65/65 纯模块/边界入口通过（含 `@game-kit/plugin-pixel-stage/pure` 新导出的 `paletteLut.ts`）
  - `npm test`：82 个测试文件、452 项测试全部通过（含 `tests/pixelArtTools.test.ts` 5/5 与 `tests/pixelStage.test.ts` 6/6）
  - `npm run build:starter` & `npm run build:starter:standalone`：通过
  - `npm run test:e2e`：2/2 通过
