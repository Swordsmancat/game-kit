# 《INARI》气质 HD-Pixel 视觉规范与技术验证方案

> **状态**：已归档，五组实验目录已清理。第 1–4 节是当时的目标与方案，第 5–8 节是历史证据与复核；[当前结论](#83-复核结论)取代当时的主观评分和上限推断。下列试玩命令和文件路径仅作历史定位。
> **范围**：框架能力验证（HD-Pixel 上限摸底 / 渲染管线与美术生产栈实测）  
> **参考对标**：《INARI: The Seven Daughters》（核心管线对标：现代高完成度 HD-Pixel）与《九日（Nine Sols）》（仅借鉴东方奇幻 × 机械气质与高对比凌厉战斗反馈，不采用其手绘赛璐璐全动画管线）

---

## 1. 目标、约束与边界

### 1.1 验证目标
用**最小可交互单屏切片**验证 `game-kit` 现有像素生产栈与 WebGL 渲染管线能否稳定达到接近《INARI: The Seven Daughters》的视觉上限，明确回答 5 个硬问题：

1. **现代电影级像素质感**：`640×360` 整数倍率画布 + 轨道 D（母图转三通道 `_n.png` / `_emissive.png`）+ `@game-kit/plugin-pixel-stage` 实时法线受光与自发光 Bloom，在真实 Edge WebGL 渲染下能否做到“像素主体锐利 + 光影层次电影化”且不出现 mixel 糊边？
2. **高帧率动态与物理摆动**：用 **6~8 帧强剪影核心姿态 + 运行时像素格吸附 Verlet 弹簧链（狐尾/围巾）+ 瞬移残影池**，能否在 60fps 跑跳、急停、苦无瞬移中跑出接近高帧率手绘动画的丝滑动态？
3. **凌厉战斗打击感**：复用 `@game-kit/plugin-pixelfx` 双通道（`color` + `light`）特效与 `@game-kit/plugin-feel` 的顿帧、相机微脉冲、氛围闪色，在一击必死节奏下的斩击与瞬移张力是否达标？
4. **高密度同屏可读性**：在“暗调机械神社背景 + 动态点光 + 灰烬粒子 + 狐尾甩动 + 瞬移斩击 + 敌人致命起手预警 + 高速弹道”同时同屏时，能否通过 `audit_visual_readability.py` 与 `pixel:audit` 定量门禁，且肉眼 0.2 秒内清晰辨识敌我与危险？
5. **性能与降级边界**：1080p 满载实时法线光照、点光与 Bloom 下帧率是否稳定 60fps，且在软件 WebGL 下降级后仍保住主体轮廓与预警可读性？

### 1.2 目标设备与硬约束
- **目标设备**：PC 桌面端 16:9（主测 `1920×1080` 与 `1280×720`，覆盖 DPR `1` 与 `2`）。
- **架构纪律**：遵守仓库 `AGENTS.md` 边界——确定性移动/瞬移/判定留在 DOM-free 的 `src/core/`；像素渲染、法线光照、物理柔体尾巴、残影、VFX 与顿帧全部作为单向表现层消费状态与事件，不反写模拟结果；验证期先不污染 `@game-kit/core`，新增的轻量弹簧链与残影验证模块先置于切片内部，确认通用价值后再评估是否回流 `@game-kit/plugin-pixel-stage`。
- **明确非目标**：本方案不是完整商业 ACT 立项，不做多关卡、完整剧情、长线数值或 20+ 种敌人量产；所有投入聚焦于**1 个代表性战斗屏幕的视觉上限实证**。

---

## 2. 视觉规范（Visual Specification）

### 2.1 视觉主张与核心母题
- **题材融合**：**东洋神域 × 工业青铜蒸汽朋克**——残破木构鸟居、石灯笼、符纸与巨型咬合青铜齿轮、铆接暗钢桁架、高压蒸气管同屏并置。
- **核心视觉母题**：**「冷暗青铜深渊托起一缕白银剪影与猩红白热刃光」**。
  - 背景退守低饱和冷墨蓝与氧化暗青铜（60%）；
  - 可交互结构、平台边缘与主角素衣/银甲构筑清晰中景与明度支点（30%）；
  - 高饱和猩红、朱红预警与白热核心仅留给主角视觉锚点（围巾/狐尾尖/苦无链路）、瞬间斩击与致命威胁（10%）。
- **主动舍弃的一处“单看好看但破坏主次”的元素**：**背景建筑严禁挂大面积高饱和红灯笼或红色长幔**。原因：在一击必死高速动作节奏中，纯红必须独占“主角瞬移印记 / 致命弹道与起手预警”语义通道；环境光源统一改为低饱和冷青磷火（`fx_spirit`）或微弱冷灰月光，确保战斗爆发瞬间零误读。

### 2.2 分辨率、像素密度与混合分层预算

| 参数 | 推荐基准 | 原因与约束 |
| --- | --- | --- |
| 逻辑像素画布 | **`640×360`**（16:9） | `1080p` 精确 **3×**、`720p` 精确 **2×** 整数倍率无 mixel；细节密度足以支撑《INARI》级服饰/兵器/建筑雕花，又不陷入低清复古感 |
| 单位像素密度 (`ppu`) | `32`（标准地块 `32×32px`） | 对齐现有 `dark-amber-pixel` 工具链习惯，方便瓦片与碰撞格对齐 |
| 主角逻辑高度 | **`44~52px`**（约屏高 12%~14%） | 明显高于复古 24px，可清晰表现狐耳/面具、长围巾、苦无握姿与冲刺拉伸剪影，同时仍处于可控精修帧预算内 |
| 敌人 / 机关尺寸 | 杂兵 `44~50px`；大型机械机关/Boss `96~144px` | 主角与杂兵体量可一眼区分，巨型齿轮/门柱构成强烈纵深压迫 |
| 主体动画策略 | **6~8 帧强剪影关键姿态** + **60fps 运行时弹簧链与残影** | 避免纯 AI 长序列逐帧漂移；靠蓄力压低 → 极端拉伸英雄帧 → 收刀势配合柔体物理和双通道特效实现电影级动态 |

**分层渲染架构**（直接映射 `@game-kit/plugin-pixel-stage` 的 `DEFAULT_HD_PIXEL_LAYERS`）：

| 层级 | 渲染空间 (`space`) | 内容与职责 |
| --- | --- | --- |
| `backdrop` | `pixel` | 3 层视差：远景暗月与巨型慢转青铜齿轮（低对比剪影）、中景残破神社重檐与蒸汽管道、近景桁架柱（均含 `_n.png` 与微弱 `_emissive.png`） |
| `floor` | `pixel` | 玩家脚下可行走石桥/钢板顶面（边缘提亮 1 阶确保落点清晰） |
| `reflection` | `native` | 桥面湿润积水/暗青铜微倒影（`createReflectionPass`，低透明度防抢戏） |
| `groundMark` | `pixel` | 落脚接触阴影（`createContactShadowLayer`）、斩击焦痕、苦无插地裂纹 |
| `units` | `pixel` (`sortable`) | 敌人、苦无锚点、主角本体精灵、**运行时像素格吸附狐尾/围巾弹簧链**、瞬移残影精灵 |
| `fx` | `native` | 双通道 `pixelfx` 的发光平面（`light`）、苦无瞬移激光引导线、高光速度线 |
| `lighting` | `native` | `NormalLightFilter`（主体切线空间受光）+ `LightPass`（暗部 multiply 压光 + 局部点光）+ `EmissiveOverlay`（`glowRoot` 锐利还原 + `bloomRoot` 柔和泛光）+ `AtmospherePass`（冷墨暗角、微颗粒、命中闪色脉冲） |
| `weather` | `native` | 极稀疏慢速飘落灰烬与微尘（严格限制屏幕占比，绝不形成糊屏噪点） |

### 2.3 Visual Bible v2 草案（`eastern-clockwork-pixel`）

以下 JSON 严格符合 [`tools/asset-pipelines/visual_bible_schema.json`](../../tools/asset-pipelines/visual_bible_schema.json)，获批后可直接作为切片的 `visual-bible.json` 喂给 `compile_visual_bible.py` 与 `pxl:init-palette`：

```json
{
  "formatVersion": 2,
  "preset": "eastern-clockwork-pixel",
  "style_anchor": {
    "art_style": "hd-pixel-eastern-clockwork",
    "sprite_mode": "pixel",
    "light_direction_deg": 315,
    "ppu": 32
  },
  "palette_tokens": {
    "bg_abyss": {
      "hex": ["#090c14", "#111624", "#1a2234"],
      "role": "bg",
      "max_saturation": 0.38,
      "max_luminance": 0.22
    },
    "surface_bronze": {
      "hex": ["#1c2128", "#2b3036", "#424344"],
      "role": "surface",
      "max_saturation": 0.34,
      "max_luminance": 0.36
    },
    "border_iron": {
      "hex": ["#4b5568", "#6d788f", "#929eb5"],
      "role": "surface"
    },
    "actor_ivory": {
      "hex": ["#b4c0d4", "#dde6f2", "#f6f9ff"],
      "role": "actor",
      "min_luminance": 0.55
    },
    "ink_parchment": {
      "hex": ["#e8e1cf", "#b4ac98"],
      "role": "ink"
    },
    "accent_crimson": {
      "hex": ["#8f1d2c", "#d92b42", "#ff6b7a"],
      "role": "accent"
    },
    "alert_vermilion": {
      "hex": ["#e6392e", "#ff7a3d", "#fff2d6"],
      "role": "alert"
    },
    "fx_spirit": {
      "hex": ["#277e88", "#5ad4d0", "#d8fffc"],
      "role": "fx"
    }
  },
  "layers_60_30_10": {
    "background_60": ["bg_abyss", "surface_bronze"],
    "foreground_30": ["actor_ivory", "border_iron", "ink_parchment"],
    "accent_alert_10": ["accent_crimson", "alert_vermilion", "fx_spirit"]
  },
  "typography": {
    "display_font": "\"Fusion Pixel 12px Monospaced SC\", monospace",
    "body_font": "\"Fusion Pixel 12px Monospaced SC\", \"Noto Sans SC\", sans-serif",
    "mono_font": "\"Fusion Pixel 12px Monospaced SC\", monospace",
    "min_px": 12,
    "font_grid_px": 12,
    "scale": { "xs": 12, "sm": 12, "md": 24, "lg": 36, "xl": 48 }
  },
  "ui_chrome": {
    "style": "pixel-9slice",
    "corner_px": 0,
    "border_px": 2,
    "press_offset_px": 2,
    "frame_scale": 2,
    "surface_token": "surface_bronze",
    "surface_alt_token": "bg_abyss",
    "border_token": "border_iron",
    "ink_token": "ink_parchment",
    "accent_token": "accent_crimson",
    "alert_token": "alert_vermilion",
    "texture_uri": null
  },
  "atmosphere": {
    "ambient_hex": "#1d2438",
    "tint_hex": "#101626",
    "tint_alpha": 0.14,
    "vignette_hex": "#05070d",
    "vignette_alpha": 0.36,
    "contact_shadow_hex": "#04060b",
    "contact_shadow_alpha": 0.50,
    "grain_alpha": 0.03,
    "grain_texture_uri": null
  },
  "readability_gates": {
    "min_halo_contrast": 0.20,
    "max_bg_saturation": 0.38,
    "max_alpha_fringe_ratio": 0.05,
    "max_palette_drift_ratio": 0.12,
    "halo_padding_px": 12
  },
  "hitbox_ratios": {
    "player_hurtbox": [0.35, 0.55],
    "player_attack_hitbox": [1.05, 1.30],
    "enemy_hurtbox": [0.90, 1.15],
    "solid_collider": [0.85, 1.00]
  }
}
```

### 2.4 四轨资产生产分工（严格按 `pixel-art` 与 `pixelfx` 路由）

| 资产类别 | 选定轨道 | 具体产线与关键输出 |
| --- | --- | --- |
| 远中景神社鸟居、巨型青铜齿轮、背景断壁 | **轨道 D：`forge_hd_pixel.py`** | 用统一品红底（`#FF00FF`）高精概念母图 → 下采样到逻辑像素高度 + OKLab 吸附至上述色板 + 自动烘焙 `_n.png`（切线空间法线）与 `_emissive.png`（冷青磷火/缝隙微光） |
| 地面平台瓦片、铁栏、机关开关、极简 HUD 器物（1HP 魂火图标、苦无槽、像素九宫格） | **轨道 A：`pxl` DSL** | 由 `pxl:init-palette` 导出色板后编写 `.px.js`，同步产出 1× PNG、`_n.png` 与九宫格边界 |
| 主角（处刑者）与机械傀儡核心动作帧 | **轨道 B/C：`codixel` + `pixel_forge.py`** | 主角首期做 **6 个强剪影状态**：`idle`（4 帧呼吸）、`run`（6 帧前倾高速奔跑）、`jump/fall`（2 帧）、`throw_kunai`（3 帧）、`blink_slash`（3 帧极致拉伸英雄帧 + 收刀）、`death`（2 帧）。输出逐帧**命名附着点**（`tail_root`、`scarf_root`、`hand_blade`）与自动白闪图集 |
| 狐尾 / 长围巾实时柔体摆动 + 瞬移残影 | **运行时轻量组件（本次新验）** | 基于 `tail_root` / `scarf_root` 附着点驱动 6~8 节约束弹簧链（Verlet 距离约束 + 惯性阻尼 + 微风正弦扰动），每帧吸附至逻辑像素格绘制粗细渐变的像素尾巴（尾尖带猩红高光与自发光）；瞬移时沿起点→落点插值采样 4~6 枚单色冷白/猩红衰减残影 |
| 瞬移、斩击、弹反、幽火、一击必杀漫画冲击帧 | **`pixelfx` 双通道库** | 直接复用并套用本作 `visual-bible.json` 色带改色：`arcane/blink-out`、`arcane/blink-in`、`melee/sword-slash`、`melee/double-slash`、`impacts/crit-hit`、`impacts/impact-frame`、`impacts/parry`、`fire/spirit-flame`（按 `color` 进 `pixel` 层、`light` 进 `bloomRoot`） |

---

## 3. 技术验证切片方案（Technical Verification Spike）

### 3.1 单屏可交互验证场景
不写完整关卡流，只构建**1 个高密度可交互横版神社青铜桥场景**，用最核心的“苦无 → 瞬移斩”闭环检验动静两态表现：

- **可操控动作（4 键闭环）**：
  1. `A / D` 高速跑动与急停（验脚底落地、加速/急停时狐尾与围巾的惯性甩动、视差平滑滚动）；
  2. `Space` 跳跃与落地尘埃（验空中姿态剪影与落点接触阴影）；
  3. `鼠标左键 / J` 朝指针方向投掷高速苦无（钉入墙面或机械傀儡，在主角与苦无之间拉出极细高对比猩红灵线，并在钉入点挂动态点光）；
  4. `鼠标右键 / K` **Blink 瞬移斩**：触发 `arcane/blink-out` → 沿连线生成 5 枚渐变残影 → 瞬间抵达苦无处并触发 `melee/double-slash` + `impacts/crit-hit` + 75ms 顿帧 + `AtmospherePass.pulseTint` + 狐尾高速滞后甩出。
- **场景压力元素**：
  - 1 名周期性蓄力（0.45s 亮朱红预警线 + 蓄力闪光）并发射 2 枚高速能量弹道的机械傀儡敌，以及 1 处持续燃烧的 `fire/spirit-flame` 幽火石灯笼与慢速旋转远景青铜齿轮。
- **同机位调试对照开关（仅切片内诊断热键，验证用）**：
  - `1`：开关 `NormalLightFilter` 2D 实时法线光（对比“平涂像素” vs “受光浮雕感”）；
  - `2`：开关 `EmissiveOverlay` Bloom 与 `LightPass` 暗部压光；
  - `3`：开关运行时弹簧链狐尾/围巾与瞬移残影（直观验证“少关键帧 + 运行时柔体”带来的帧率错觉提升）；
  - `4`：一键冻结并导出同帧的 `final.png` + `pixel-base.png` + `frame-meta.json`，直喂 `audit_visual_readability.py`。

### 3.2 实施阶段规划（获批后执行）

| 阶段 | 交付物 | 核心验证点 |
| --- | --- | --- |
| **S1 · 视觉母版与暗调场景** | 落盘 `visual-bible.json`、`compile_visual_bible.py` 编译产物、轨道 D 神社/齿轮三通道背景（漫反射 + `_n.png` + `_emissive.png`）、轨道 A 桥面瓦片与极简像素 HUD | 静态同屏构图、3× 整数缩放零 mixel、60-30-10 明度阶层与实时法线受光成立 |
| **S2 · 主角核心姿态 + 运行时柔体链与残影** | 主角 6 态强剪影图集（含 `tail_root`/`scarf_root`/`hand_blade` 附着点）+ 像素格吸附 Verlet 弹簧链组件 + 瞬移残影池 | 跑跳/急停时狐尾与围巾无断节、无抖动沸腾，60fps 观感流畅且轮廓清晰 |
| **S3 · 苦无瞬移斩闭环 + 双通道 VFX/Feel** | `src/core/` 极简确定性动作循环 + 机械傀儡预警弹道 + 改色 `pixelfx` 双通道烘焙图集 + `@game-kit/plugin-feel` 顿帧/震屏/闪色接线 | 瞬移斩击、命中顿帧与一击必杀漫画爆发帧节奏锐利，发光层在暗景不脏、亮处不过曝 |
| **S4 · 自动化门禁与实机 A/B 复盘** | Edge WebGL 实机截图包（常态 / 瞬移爆发 / 满屏弹道压力帧 / 开关对照帧）+ 连续动态帧条带 + 门禁审计报告 | 给出清晰结论：哪些效果已达商业标准、哪些短板需后续补强或人工精修 |

### 3.3 验收标准与定量门禁（Evidence Gates）

所有结论必须基于**当前运行切片的真实 Edge WebGL 截屏与命令输出**，不以概念母图或黑底预览图代验收：

1. **规范编译一致性**：`python tools/asset-pipelines/compile_visual_bible.py --bible <path> ... --check` 零漂移通过。
2. **精灵与动画工艺门禁**：`npm run pixel:audit` 对主角/敌人/瓦片执行单精灵毛刺/空洞/脏点校验与动画防沸腾检查，全部通过。
3. **同屏可读性与零 mixel 门禁**：
   ```bash
   python tools/asset-pipelines/audit_visual_readability.py \
     --mode frame --image final.png --meta frame-meta.json \
     --pixel-base pixel-base.png --pixel-scale 3 --require-hud \
     --bible visual-bible.json
   ```
   要求：背景饱和度 ≤ `0.38`，实体光晕对比度 ≥ `0.20`，像素主体层 mixel 比例为 `0`，HUD 与玩家/敌弹零遮挡。
4. **法线光照链路基线**：`npm run verify:pixel-light` 保持通过，且切片内开关热键 `1` 的前后截屏可肉眼确认苦无/斩击点光对桥面与主角边缘的真实法线响应。
5. **动态主观复核（人工看图）**：并排检查常态帧、瞬移爆发帧、最拥挤弹道帧以及 6 帧连续动态条带，重点确认：① 0.2 秒内能否定位主角、苦无锚点与敌人红光弹道；② 狐尾物理链是否自然跟随而非生硬折线；③ 画面是否呈现《INARI》式电影氛围而非“黑底贴亮片”。

---

## 4. 关键权衡、已否决方案与风险

| 决策项 | 采纳方案 | 已否决方案及原因 |
| --- | --- | --- |
| **画风技术路线** | 锁定《INARI》式 **HD-Pixel 混合管线**（像素主体 + 现代 WebGL 光影/双通道 VFX） | **否决照抄《九日》高清手绘赛璐璐全动画**：与本仓库既有像素工具链错位，纯 AI 生成高清手绘长序列动作的跨帧稳定性与修图成本远高于可控阈值 |
| **逻辑画布分辨率** | 默认 **`640×360`**（3×@1080p） | **否决 `320×180`**（主角仅 ~22px，退回复古低清像素，放不下狐尾、服饰层次与精细武器）；备选 `480×270`（4×@1080p）保留为降本选项 |
| **高帧率动态实现方式** | **少而精核心姿态（6~8 帧）+ 运行时弹簧链柔体 + 残影 + 双通道 VFX + 顿帧** | **否决纯 AI 批量直出 24fps 逐帧精灵表**：跨帧五官/衣褶漂移与闪烁严重，返工成本极高 |
| **物理链条归属** | 验证期内先作为切片本地纯 TS 表现模块实现 | **否决先引入重型 2D 物理引擎或直接改动 `@game-kit/core`**：违背核心极简约束，百行级 Verlet 距离约束已足够满足像素柔体需求 |

### 主要已知风险
- **风险 1（主角动作上限）**：即使有弹簧链与残影兜底，主角 6 帧关键姿态的**剪影美感与人体动态张力**依然直接决定整体观感上限——如果首轮程序化/辅助生成的角色轮廓发僵，必须把主要精力花在打磨主角 6 帧剪影本身，而不是继续堆粒子和泛光掩盖。
- **风险 2（轨道 D 场景与轨道 B/C 角色的笔触融合）**：高精母图转出来的背景容易比代码画出的角色更“油画/写实”，导致背景和角色像两套美术。对策：轨道 D 下采样时强制开启 OKLab 严格色板吸附 + 适度降阶，并用 `audit_visual_readability.py` 与同屏并排目检做风格统一校准。
- **风险 3（WebGL 性能与软件渲染差异）**：多精灵同时挂 `NormalLightFilter` 叠加 `EmissiveOverlay` Blur 可能在中低端显卡上拉高帧时。对策：合并静物层法线渲染、限制单帧活跃点光 ≤ 4 盏，并保留 `EmissiveOverlay` 对软件渲染器自动关闭高开销 Blur 的既有机制。

---

## 5. 首版切片与取证（已执行，未通过原定验收）

### 5.1 已落地切片与运行方式
- **切片目录**：`experiments/inari-visual-spike/`（用户确认方案 A+A+A：`640×360` 整数 3×@1080p，不污染 `packages/` 与 `games/`）。
- **本地实时试玩命令**：
  ```bash
  npx vite experiments/inari-visual-spike
  ```
  操控：`A/D` 移动、`Space` 跳跃、`左键/J` 投掷苦无、`右键/K` Blink 瞬移斩；热键 `[1]` 法线光、`[2]` 光影与泛光、`[3]` 物理狐尾/围巾与残影。
- **母图来源说明（透明记录）**：本次执行时 `image-generator` 服务端返回 `HTTP 503 (gemini-nano-banana-3 capacity)`，未生成外部概念图；遂改用 **2× 超采样程序化建筑母图**（`scripts/build_scenery_plates.py`）完整走通轨道 D（`forge_hd_pixel.py` 品红抠图 → 下采样 → OKLab 吸附 → 自动烘焙 `_n.png` 与 `_emissive.png`）。若后续 `image-generator` 恢复，替换 `art/raw/` 即可无痛重烘同管线母图。

### 5.2 实机 Edge WebGL 证据与定量结果
硬件环境：真实系统 Edge WebGL 2.0（`NVIDIA GeForce RTX 5060 Ti D3D11`，非软件渲染），视口 `1920×1080`（`scale = 3`，`pixelExact = true`）。

- **截屏证据包**（均产自 `node experiments/inari-visual-spike/scripts/capture_and_audit.mjs`）：
  - 常态氛围帧：`experiments/inari-visual-spike/test-results/01-idle.png`
  - 苦无 Blink 瞬移斩爆发帧：`experiments/inari-visual-spike/test-results/02-blink-burst.png`
  - 忙场弹道可读性压测帧：`experiments/inari-visual-spike/test-results/03-busy-combat.png`（同帧像素底图：`03-busy-combat-base.png`）
  - A/B 关光影对照帧：`experiments/inari-visual-spike/test-results/04-ab-no-lighting.png`
  - 6 张间隔采样的冲刺狐尾/围巾条带：`experiments/inari-visual-spike/test-results/05-motion-strip.png`
  - 完整 JSON 实测报告：`experiments/inari-visual-spike/test-results/verification-report.json`

| 验证项 | 实测结果 | 结论 |
| --- | --- | --- |
| `tsconfig.core.json`（DOM-free 纯模拟）+ `tsconfig.json` + `vite build` | **0 error**，147ms 完成打包 | ✅ 通过 |
| `compile_visual_bible.py --check` | **OK**（含 9-slice `hud_frame.png` 内联编译） | ✅ 通过 |
| `npm run verify:pixel-light` | **6/6 通过**（RTX 5060 Ti WebGL 2.0） | ✅ 通过 |
| 控制台 / 页面异常 | `consoleErrors: []`，`pageErrors: []` | ✅ 通过 |
| 像素底图色板纪律（`03-busy-combat-base.png`） | 仅 **30 色**，`paletteDriftRatio = 0`，5 个实体色偏全为 `0`，HUD 遮挡 `0` | ✅ 通过 |
| 像素底图 Mixel 网格（`pixel-scale = 3`） | 震屏取整后从 `41.57%` 降至 `0.29%`（141/48788 格） | 未达零异常门槛 |
| 忙场合成帧定量门禁（`03-busy-combat.png`） | `bgMeanSaturation = 0.447`（阈值 0.38）；`localHaloContrast`：kunai `0.190`、bolt `0.135~0.149`、hero `0.094`、sentinel `0.021`（阈值 0.20） | 背景饱和度和五项实体对比度均未通过 |
| 1080p Headless Edge rAF 帧率 | 平均 `30.34ms/帧`（估算 `33 fps`，30 个间隔） | 未证实稳定 60 fps；无逐项开关计时，无法定位瓶颈 |

### 5.3 取证能回答什么

Antigravity 会话 `4a4094b0-8d02-4eeb-96d9-5db6e3e04250` 第 167、191、204 步：

- 同一轮命令退出码为 0，但报告为 `auditPassed: false`。底图色板没有漂移，不代表合成画面通过。五个实体的局部对比度均低于门槛，背景饱和度超标，混合像素格（mixel）也未归零。第 191、204 步之间，网格异常从 41.57% 降到 0.289%，值得保留整数倍率震屏处理；不能据此宣称所有边缘合格。
- 截图脚本用 `stageScenario` 设置场景，动作条带每次 `stepFixed(5, 1)` 后取一张，非相邻六帧。另从 `idle` 设置后步进、恢复播放测短时 rAF，不是满载持续帧率，更不是 0.2 秒内真人辨识测试。也没证明 720p、各 DPR 和软件降级全部达标。
- 仍可用同一镜头分别开关压暗、法线与泛光检查主次和耗时。没有这样的逐项对照，不能把对比度或帧率单独归因于某个滤镜。

### 5.4 真人审稿否决与核心结论（2026-12-25）

用户直视 1080p 实机截图后的明确判定：**「这完全不一样啊。差距太大了。」**

第 76、77、82 步的三次生图失败均为 HTTP 503，对象是远景、鸟居和齿轮。第 83 步改用程序生成场景；角色另由 `pixel_forge.py` 构建。没有测试到专业模型生成角色动画，也不能把角色问题都归咎于背景生图失败。保留“不要用后期掩盖造型不足”的判断，不把首版推成工具能力上限。

## 6. 路线 A 与路线 B 实机对照验证（2026-12-25 已完成）

应用户要求同步完成了两条真正可落地路线的 1080p Edge 实机切片（均 0 报错、均可 4 键实时操控）：

### 6.1 路线 A：`experiments/spike-a-commercial-pixel/`（CC0 商业级手绘像素 × `game-kit` HD-Pixel）
- **素材与许可溯源**（已登记 `experiments/spike-a-commercial-pixel/assets/asset-provenance.json`）：
  - Ansimuz · *GothicVania Cemetery Pack*（`CC0-1.0`，`https://opengameart.org/content/gothicvania-cemetery-pack`）
  - Ansimuz · *GothicVania Church Pack*（`CC0-1.0`，`https://opengameart.org/content/gothicvania-church-pack`）
- **接入与验证**：`384×216` 精确 `5×@1080p` 整数倍率；通过 `forge_hd_pixel.py` 自动烘焙法线与血月/天使/幽灵自发光图；挂载 `@game-kit/plugin-pixel-stage`（仅 3 路精选 `NormalLightFilter`）、`LightPass`、`EmissiveOverlay`、`AtmospherePass`、双通道 `pixelfx`、`@game-kit/plugin-feel` 与突刺残影。
- **实机证据**：`experiments/spike-a-commercial-pixel/test-results/a-01-idle.png`、`a-02-blink-burst.png`、`a-03-busy-combat.png`、`a-04-raw-no-hd.png`。
- **验证边界**：外部素材可接入并截帧。相较首版同时换了题材、角色、场景、分辨率和光效，不能单独归因于素材来源，也没有上架品质验收。第 399 步原作者自己撤回了早先对混搭效果的肯定。

### 6.2 路线 B：`experiments/spike-b-ink-silhouette/`（100% 零图片纯代码 · 浮世绘墨影剪影《墨影赤月》）
- **构建产物**：**0 张外部图片**，Vite 构建仅 1 个 `23.55 kB` JS；完全依赖代码原生强项——6 段浮世绘暮色天空、赤月晕染与飘云、5 层空气透视（远山/五重塔/明神鸟居）、体积月光光束、交互弹簧摇曳竹林、实时波纹镜湖倒影、平滑 Bézier 弯月交叉刀光、Verlet 柔体狐尾/红巾与红印章 HUD（`壱`）。
- **实机证据**：`experiments/spike-b-ink-silhouette/test-results/b-01-idle.png`、`b-02-blink-burst.png`、`b-03-busy-combat.png`。
- **验证边界**：剪影与倒影画面可运行，不能回答角色细节是否接近目标，也没有生产成本对照。

### 6.3 历史运行方式
- 试玩路线 A：`npx vite experiments/spike-a-commercial-pixel`
- 试玩路线 B：`npx vite experiments/spike-b-ink-silhouette`

---

## 7. 两条升级假设与实际覆盖

第 332–333 步讨论并选择两条实验路径。其一是用着色器、流体和程序化植被改善剪影场景；其二是用专门制作的角色资产配合代码驱动，候选包括拆件骨骼、3D 动画转精灵和专用像素模型。实际第二条只做了基础几何模型的实时像素化。没有测试生成式 3D 模型、拆件动画或像素模型，不能用 C 的结果替它们下结论。第 332 步对商业作品的技术占比和质量打分无量表或来源，不作为选型依据。

---

## 8. 路径 1（B2）与路径 2（C）2.0 实机升级验证（2026-12-25 已完成）

用户要求路径 1 与路径 2 同时落地验证，两套切片均已在 Edge WebGL 2.0（`1920×1080`）完成零报错出图：

### 8.1 路径 1（B2）：`experiments/spike-b2-glsl-ink/`（零图片 WebGL2 GLSL + 2D 流体）
- **核心模块**：`src/fluid/fluidGrid.ts`（96×54 半拉格朗日 2D 欧拉流体速度+薄雾+涡度约束求解器）、`src/render/webglPost.ts`（GLSL 宣纸纤维肌理、水墨墨边微扰、流体雾场散射、波纹镜湖倒影、黑泽明局部抽色与径向冲击波）、`src/main.ts`（L-System 古松与前景虚化 Bokeh 松枝、fBm 崎岖远山、流体耦合 Verlet 柔体）。
- **实机证据**：`b2-01-idle.png`、`b2-02-blink-kurosawa.png`、`b2-03-busy-fluid.png`（0 报错，打包仅 `34.6 kB`）。
- **结论**：B2 仍以剪影呈现人物。验证了环境效果的实现，不是精细角色对照。

### 8.2 路径 2（C）：`experiments/spike-c-deadcells-3d2px/`（*Dead Cells* 式 3D → HD-Pixel + 物理真法线）
- **核心模块**：`src/pipeline/pixel3dRenderer.ts`（Three.js 四通道离屏渲染：`480×270` 最近邻 Albedo+Depth、物理真 3D Normal、Emissive → 4× 整数像素合成着色器，含自动 1px 深度描边、法线倒角亮边、4 阶色相偏移明暗与原生 Bloom）、`src/scene/buildWorld3d.ts`（3D 骨骼主角、Boss、倒角齿轮、明神鸟居）。
- **实机证据**：`c-01-idle-pixel.png`、`c-02-blink-pixel.png`、`c-03-busy-pixel.png`、`c-04-physical-normals.png`（完整物理真法线图）、`c-05-oblique-3d-pixel.png`（22° 3D 斜侧视角像素化）。
- **结论**：第 347、355、358、379、386 步支持实时渲染、法线缓冲显示、换视角与截图。没有证明外部 GLB 导入、动作重定向、逐帧离线导出与回放、零闪烁或持续 60 fps。实验模块随目录清理，不能视作框架现有导入器。

### 8.3 复核结论

第 219 步否决首版，第 391 步对 B2 与 C 的反馈是「效果看起来还是完全没有《INARI》/《九日》级细腻角色，也没有死亡细胞的样式。」第 400 步要求清理。**停止重复同类试作是合理决定，不是对所有 AI、代码或低模路线的否决。**

- **美术目标**：[《INARI》](https://store.steampowered.com/app/3910680/INARI_The_Seven_Daughters)的东方蒸汽朋克动作场景与[赤烛对《九日》的说明](https://shop.redcandlegames.com/projects/ninesols)所述手绘场景、角色动画是不同制作目标。不能反推特定动画软件、骨骼方案或原作帧率。B/B2 用剪影避开人物内部细节，C 主要测试了渲染方法；都没有在相同尺寸和动作下反复修订同一个角色。
- **事实纠正**：第 395 步称《死亡细胞》靠 Blender 精雕肌肉和衣褶，与 [Motion Twin 美术师 Thomas Vasseur 的原文](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)相反。他先画二维像素设定，用 3ds Max 建简模和骨骼，角色屏高约 50 px；用尽量少的关键姿态确定时机，低分辨率无抗锯齿渲染，逐帧导出 PNG 与法线。简模不等于随意拼图元；采购精雕模型既非必要条件，也不保证动作好看。
- **技能定位**：`pixel-art` 可以直接制作小尺寸精灵、道具、UI 和关键姿态，也能统一资产与检测工艺。第 29、397、399、410 步的“接近 80%–90%”“覆盖 70%–100%”“永远做不到”“慢十倍”均无对照数据。外采、专用模型、人工精修是可选路径，而非实验证明的唯一解。
- **证据范围**：复核依据为原会话、当时的捕获脚本、命令报告和归档静帧，非当前构建复测或真人动态试玩。`03-busy-combat.png`、`a-02-blink-burst.png`、`b-01-idle.png`、`b2-01-idle.png`、`c-03-busy-pixel.png` 各代表一种当时状态，不能替代整段动作验收。

若重启，只比较**同一原创角色、同一镜头、同一动作**：先在目标约 48–50 px 下关闭特效，审待机、蓄力、接触、收势的轮廓、重心、握点与出刀方向，再以原速看衔接，最后恢复背景和光效验证忙场。记录修帧量与用户接受度，再决定是否需要外部资产。未授权新试作。工具接入另见[本地 Aseprite 桥接复核](retro-diffusion-workflow-integration.md)。
