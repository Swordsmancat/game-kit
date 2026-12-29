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

## 5. 分层场景与改稿

同一机位需要多套色板、独立替换陈设、重算局部投影或分层精修时，用 `pxl scene`。原有 `.px.js` 的 `scene()` 仍适合直接叠层和动画。这里的 `scene.mjs` 是可执行的 Node 模块，仅运行自己编写或已审过的文件。

```bash
# 直接审看灯潮巷。--init 只复制源码，便于保留原版对照。
npm run pxl:scene -- --example tidemill
npm run pxl:scene -- --example tidemill --init art/harbor
npm run pxl:scene -- art/harbor/scene.mjs
# 外部游戏沿用 SDK 的 gk:pxl，目录相对游戏根目录。
npm run gk:pxl -- scene art/harbor/scene.mjs
```

### 按摆件关系改一组灯

在框架中参考 `tools/asset-pipelines/scene/lamp-edit.json`。沿用同一场景及 `--bible`，先加 `--select <灯光改稿单.json> --out <预览新目录>`，打开 `preview.html`，检查灯位、试色和逐条记录。`anchoredTo` 表示灯绑定的摆件，`supportedBy` 表示摆件的承托面。按灯光记录计数，同点灯不合并。灯潮巷柜台的夜间照明应为 #8、#14、#15，保护只画倒影的 #12。一个主题的灯由全部变体共享，只允许改 `color`。核对范围后用 `--edits <预览新目录>/selection.json --out <交付新目录>`，交回 `preview.html`、`scene.json`、分层和 `receipt.json`。遇到 `STALE` 重新预览，说明差异再提交，保留源码和手修稿。

### 从一盏桌灯开始

```js
// art/desk/scene.mjs
export default function desk() {
  return {
    title: '工作台', width: 32, height: 24,
    materials: {
      oak: { ink: '#382637', middle: '#985141', top: '#db9567' },
      lamp: { rim: '#413244', flame: '#fff2ac' },
    },
    themes: { day: {}, night: { oak: { top: '#6c516b' }, lamp: { flame: '#ffbd48' } } },
    draw({ keys: { oak, lamp }, part, pxl: { rect, px } }) {
      part('desk', { w: 30, h: 8 }, rect(0, 0, 30, 8, oak.middle), rect(0, 0, 30, 6, oak.top))
      part('lamp', { w: 5, h: 8, anchor: [2, 7] },
        rect(1, 1, 3, 6, lamp.rim), rect(0, 7, 5, 1, lamp.rim), px(2, 0, lamp.rim),
        rect(2, 2, 1, 3, lamp.flame))
      part('lantern', { w: 7, h: 6, anchor: [3, 5] },
        rect(0, 0, 7, 6, lamp.rim), rect(1, 1, 5, 4, lamp.flame))
    },
    layout: [
      { id: 'desk', at: [1, 13] },
      { id: 'lamp', at: [10, 15], on: 'desk', rise: 7 },
    ],
    variants: { wide: { lamp: 'lantern' } },
    sun: [.68, .32],
    lights: { night: [{ on: 'lamp', at: [0, -3], radius: [9, 8], power: .55 }] },
  }
}
```

- **颜色**　`materials` 在每种材质内按暗到亮声明 `#rrggbb`。`themes` 逐项覆盖，省略时只有 `default`。即使当前颜色相同，需要独立修改的表面也用不同角色。使用 `--bible art/visual-bible.json` 时，入口参数 `{ P, bible }` 提供 Codixel 和已解析的色板，例如 `bible.palette_tokens.surface_stone.hex[0]`。按角色选择色阶，先检查明度顺序。
- **绘制**　同步 `draw` 只画一遍。`part` 使用 PXL 的图元、网格、`stamp` 或画布回调。用 `keys` 取角色色键，支持 `shade` 和 `light` 沿色带移动。透明用 `.` 或 `_`。保留材质编号到合成时，避免直接填十六进制颜色或在分件上先做 RGB 混光。
- **摆放**　`layout` 从后往前。`id` 唯一，`part` 省略时同名。`at` 为场景整数坐标，减去单件内的 `anchor` 得到左上角，默认锚点为 `[0,0]`。换件按 `id` 替换 `part`，允许不同尺寸和锚点。`base` 为保留的原版。名称用字母、数字、下划线或短横线，避开系统保留名与仅大小写不同的名字。
- **接触**　把桌面和立面拆开，投影件用正的脚底高度 `anchor[1]`，指定已放置的 `on` 和投影高度 `rise`。投影按轮廓高度和 `sun` 偏移，只在该时刻仍露出的指定表面沿对应材质压暗最多两阶。`<id>-receiver` 和 `<id>-shadow` 可分别检查承接范围和实际落影。
- **水面与灯**　可加 `water: { surface: 'sea', line: 90, ramp: 'water', hull: 'boat', exposure: { night: 62 } }`。`line` 是水面起始行或逐列行号数组，`hull` 可省。倒影只写最终可见水面。`exposure` 是亮度分档的除数，默认 96。灯光按主题给出椭圆半径和强度，可选 `color: [r,g,b]` 与水面亮纹强度 `reflect`。绑定 `on` 时 `at` 相对该件落点，否则固定在场景上。光晕仅照亮已有像素。
- **交付**　默认在调用目录的 `.local/pxl-previews/` 下新建目录。`--out` 和 `--init` 只接受新目录。`preview.html` 内嵌 PNG，可离线切换主题、按住空格临时切换光照、看单层与遮罩。选变体后用高亮差异核对改动。单层预览保留场景坐标，完整未裁切单件在 `parts/`。`scene.json` 记录图层、落点和相对路径。每个 `frames/<主题>/<变体>/` 有原色 `base.png`、加光 `lit.png` 和单帧 RGBA `scene.aseprite`。后者保留原色分件、独立阴影和水面倒影，回读校验所有图层与原色合图。发送源稿时带上整目录。手修不会自动回写配方。
