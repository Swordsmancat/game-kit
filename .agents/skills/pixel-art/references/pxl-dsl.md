# 轨道 A：`pxl` 声明式像素美术 DSL 速查

> 精简摘编自 `tools/asset-pipelines/vendor/pxl/{reference.md,SKILL.md}`（MIT，crsolver）。完整选项查阅同目录原文档。

## 1. 为什么优先用 `pxl` 写代码原生像素画
- **零重复手敲像素**：对称物体只写左半（`mx: true` 或 `mx: "c"` 奇宽中轴），外框交给 `outline: "k"` 自动扩 1px，换色一行 `base + swap`，重复细节做成 `_part`（下划线开头不导出）配合 `stamp` / `tile` / `pattern` / `tilemap` / `scatter`。
- **定义与渲染分离**：所有 `sprite` / `scene` / `anim` / `sheet` 在顶层声明，构建时才求值，可任意互相引用。
- **低 Token 调试**：微调 1~3 个像素时先跑 `npm run pxl:ascii -- <file> <name>` 读字符矩阵和 x/y 标尺，不必反复加载大图。

## 2. 标准模板（先绑定 `visual-bible.json` 色板）

```js
// 先执行 npm run pxl:init-palette -- --bible <visual-bible.json> --out palette.px.js
include("./palette.px.js")

// 对称精灵：只写左半，自动镜像并包 1px 暗墨外框
sprite("slime", { mx: true, outline: "k" }, `
  ....ggg
  ..ggGGg
  .ggGwGg
  gggkwgg
  GGGGGGG`)

// 一行换色变体
sprite("slime_crimson", { base: "slime", swap: { g: "r", G: "R" } })

// 可复用部件（"_" 开头不单独导出）
sprite("_rivet", "wk\nkk")
sprite("crate", { w: 16, h: 14, outline: "k" },
  rect(0, 0, 16, 14, "B"),
  hline(0, 4, 16, "k"),
  stamp("_rivet", 2, 2),
  stamp("_rivet", 12, 2),
  shade([0, 10, 16, 4], 1))

// 补丁帧动画（每帧只写相对于底图的改动，"_" 擦除像素）
anim("slime_idle", { base: "slime", fps: 6 },
  frame({ ms: 400 }),
  frame({ ms: 200 }, grid(3, 3, "kk")))

// 分层场景（shade: true 层自动沿色带压暗形成统一投影）
scene("courtyard", { w: 160, h: 96, bg: "a" },
  layer("floor", { y: 64 }, rect(0, 0, 160, 32, "s")),
  layer("props", stamp("crate", 32, 50), stamp("slime_idle", 76, 56, { rdelay: true })),
  layer("shadow", { shade: true }, poly([30, 64, 52, 64, 56, 67, 28, 67], "k")))

sheet("props_atlas", ["slime*", "crate"], { pad: 1 })
```

## 3. 核心原语与后处理顺序

- **颜色语法**：单字符色键（来自 `pal`）、`"#hex"`、`"."` 跳过保留底层、`"_" ` 擦除为透明。
- **后处理固定顺序**：`mirror (mx/my)` → `swap` → `flip` → `rot` → `outline / outline8`（四周各扩 1px）→ `crop`。
- **图形原语**：`px` `rect` `box` `line(x0,y0,x1,y1,c,w)` `hline` `vline` `circ` `ring` `ellipse` `poly` `fill` `wire(x0,y0,x1,y1,sag,c,{hang,every})` `text`（内置 3×5 像素字）。
- **明暗与纹理**：
  - `grad(x,y,w,h,"abc",dir,soft)`：色带间可控抖动渐变；
  - `dither(x,y,w,h,c1,c2,density)`：Bayer 4×4 抖动；
  - `shade(where, steps, density)` / `light(...)`：沿 `ramps(...)` 暗/亮一阶；
  - `clip(region, ...items)`：按圆 `[cx,cy,r]`、矩形 `[x,y,w,h]`、多边形或函数裁切绘制区域。
- **复用与笔刷**：
  - `stamp` / `tile` / `pattern` / `tilemap`；
  - `scatter("_leaf*", x, y, w, h, 30, { on: "g", clip: true, rflip: "xy" })`：用微部件按底层色键限制撒点画有机纹理（树叶、草簇、石块、锈斑）；
  - `group("rocks", ["rock_a", "rock_a", "rock_b"])` + `reseed: true`：按位置定种子变化且移动一个不打乱其他。
- **动画导出**：`anim(...)` 导出水平条带 `anims/<name>.png` + Aseprite 风格 `anims/<name>.json` + `.gif`；在场景中 `stamp` 动画会自动让场景变成循环动画（`frame: n` 可冻结帧，`rdelay: true` 错峰播放）。

## 4. 像素画防脏铁律（No Filler Noise）

- **严禁为了“显得不平”而往墙面/地板/衣物乱撒 `noise` 噪点**——随机杂点看起来像廉价脏点，不像材质。
- 表面上的每一笔纹理都必须说得出物理成因，并落在成因该出现的位置：
  - **结构线**：木板缝、错缝砖行、瓷砖接缝、铆钉；
  - **风化与磨损**：窗台/屋檐下垂雨渍、贴地飞溅污垢、金属托架下锈流、顺木纹剥落；
  - **叙事杂物**：管道、通风口、角落裂纹、贴纸。
- 干净平色块远胜满屏随机噪点。`noise` 仅允许稀疏用于本身呈颗粒状的材质（碎石、沙砾、沥青、粗石），且 3/4 透视斜面上的笔触必须顺着斜面倾斜。
