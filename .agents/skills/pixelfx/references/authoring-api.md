# `pixelfx` 编写契约、绘图 API 与品质标杆

> 精简摘编自 `packages/plugin-pixelfx/vendor/docs/AUTHORING.md`（MIT，Patch & Hugo Duprez）。完整细节直接查阅该原文档。

## 1. 特效模块契约

每个特效是一个独立 ESM `.js` 文件，零外部图片依赖，仅从 `pixelfx` 核心导入工具函数：

- **纯时间函数特效（推荐用于循环与确定性图形）**：导出 `meta` 与 `draw(p, t, o)`（可选 `drawBack(p, t, o)`），仅由时间 `t` 决定当前帧，天然无接缝循环。
- **物理仿真特效（火花弹跳、碎屑翻滚、烟雾上升）**：导出 `meta` 与 `create(o)` 返回 `{ update(dt, o), draw(p, t, o), drawBack?(p, t, o) }`。核心运行时自动按 ≥120 Hz 固定子步驱动，确保任意帧率下物理一致。
- **坐标系约定**：
  - 全部使用局部坐标（相对 `meta.origin`）。
  - 方向性特效（斩击、射弹、吐息）默认**朝右**（运行时由 `flip` / `angle` 镜像旋转）。
  - 地面特效站在 `y = 0` 上；角色包裹类特效（护盾、中毒、结冰）围绕 `o.actor` 轮廓绘制。
  - **绝对禁止 `Math.random()`**：所有随机量必须源自 `new Rng(o.seed)` 或核心 `rand` 工具。

## 2. 常用 Painter API（写入 `color` 与 `light` 双缓冲）

| 调用 | 作用 |
| --- | --- |
| `p.px(x, y, c)` / `p.dot(x, y, c, a)` | 单像素实心 / Bayer 4×4 抖动半透明 |
| `p.blend(x, y, c, a)` | 单像素真 alpha 混合 |
| `p.disc(x, y, r, c, a)` | 真半透明柔边圆盘（烟/雾/尘，支持 `(d, angle) =>` 函数） |
| `p.line(x0, y0, x1, y1, c, a)` / `p.polyline` / `p.beam` | 1px 线 / 折线 / 粗胶囊光束 |
| `p.circle` / `p.ellipse` / `p.ring` / `p.rect` / `p.poly` / `p.tri` | 填充几何形体（`c`/`a` 可传坐标着色函数） |
| `p.arc(x, y, r, w, a0, a1, c, a)` | 弧形色带，宽度 `w` 支持 `(u) =>` 渐细（极适合刀光） |
| `p.shade(x0, y0, x1, y1, fn)` | 区域逐像素着色器，`fn(x, y, out)` 可直接写 `out.c / out.a / out.l / out.k` |
| `p.glow(x, y, r, c, k)` / `p.glowLine` / `p.glowRing` / `p.light` | 写入 `light` 叠加发光缓冲（离线导出自动进 `.light.png`，实时自动进 `emissiveOverlay`） |
| `p.sprite(rows, pal, x, y, opts)` / `p.text(str, x, y, c, opts)` | 字符画微精灵 / 像素字（`mini` 3×5、`big` 5×7） |
| `p.mask(m, x, y, c, a)` / `p.outline(m, x, y, c, a)` | 角色轮廓蒙版与 1px 描边 |

## 3. 核心仿真与工具（`src/core/index.js`）

- **仿真粒子器（`sim.js`）**：`Particles`、`Bits`（翻滚碎屑）、`Lights`（爆发闪光衰减）、`Blazes`、`GRAVITY`（950 px/s²）、`sparkle`、`flare`、`band`、`crystal`。
- **数学与缓动**：`clamp`、`lerp`、`seg`、`smooth`、`bump`、`ease.*`、`TAU`、`Rng`。
- **噪声与循环**：`noise`、`noise2`、`fbm`、`loopNoise`、`tileNoise`、`tileFbm`、`cycle`、`burst`、`stream`。
- **色板与色带**：`PAL`、`RAMP`、`ramp`、`fit`、`at`、`blend`、`mix`、`scale`、`hex`、`rgb`、`luma`、`WHITE`。

## 4. 十条硬核品质标杆（精修自检清单）

1. **用线条与光塑形，不用大块平涂**：1px 亮边、光环、拖尾与火星为主，最热核心留白，深色留在阴影边缘。
2. **光无处不在**：核心紧亮 + 外围弱 k 大柔光 + 火星带点光 + 地面漫反射光斑。
3. **半透明体积感**：烟雾、水汽、扬尘用 `SMOKE`/`VAPOUR`/`DUST` 或 `p.disc`，顶部受光、先膨后散，绝不用棋盘抖动假装烟雾。
4. **真实物理运动**：火花随速度拉长、受重力坠落并弹跳；碎屑翻滚落地消散；火焰上升冷却成烟；用阻力做出「快冲慢飘」。
5. **分阶段编排**：蓄力收拢 → 1~2 帧白热英雄帧爆发 → 扩散 → 驻留闪烁 → 碎裂/消融 → 干净长衰减。
6. **前后纵深**：地面圆环做成扁椭圆并拆成 `drawBack`（角色后）与 `draw`（角色前）；后排火焰/冰锥亮度压低。
7. **快攻慢收节奏**：重击 0.3~0.8s 干净利落带余韵，大型法术 2~4s 让烟尘与星点充分散尽。
8. **1× 原尺寸清晰可读**：唯一主焦点，禁止形状内部碎噪点。
9. **原创合规**：通用母题可参考技法，严禁照抄特定商业游戏的专属角色、Logo 或原帧。
10. **门禁全绿**：不越界溢画、One-shot 末帧归空、Loop 首尾无缝、定种子确定性、单帧 ≤ 2ms（`npm run pixelfx:check`）。
