# 轨道 A 进阶：`pxl` 法线贴图（`_n.png`）与烘焙光照边界

> 仅在资产需要**切线空间法线贴图**或**纯静态烘焙光照场景**时读取。完整参数见 `tools/asset-pipelines/vendor/pxl/lighting.md`。

## 1. `game-kit` 防双重打光硬规则

`@game-kit/plugin-pixel-stage` 在运行时自带动态 2D multiply 光照层与 `emissiveOverlay` 自发光层。而 `pxl` 的 `lighting()` 与彩色 `glow()` 会把光照直接乘法烘焙进漫反射像素（主动脱离 `visual-bible.json` 调色盘）。

因此必须严格区分两类资产：

| 资产用途 | 是否允许使用 `pxl` `lighting()` | 正确导出方式 |
| --- | --- | --- |
| **动态游戏实体**（角色、怪物、可移动道具、受实时点光照射的地块） | **严禁**开启 `lighting()` | 导出纯漫反射 PNG + 可选 `bump`/`normals` 生成的 `_n.png` 法线图；发光部分单独导出自发光层或交由 `loadIndexedSpriteAtlas` / `pixelfx` 处理 |
| **纯静态背景 / 标题插画 / 剧情过场 CG**（不叠加实时 multiply 光照） | **允许**使用 `lighting()` + `glow()` | 用 `solid`/`wall`/`unlit` 分层与 `lamp` 烘焙出 Terraria 风格纵深光照 |

## 2. 法线贴图（`_n.png`）生成（推荐用于砖墙、道具、立体角色）

只要精灵或场景调用了 `bump()` 或 `normals()`，`npm run pxl:build` 会自动在同目录伴生导出 `<name>_n.png`（引擎通用切线空间编码：`RGB = normal * 0.5 + 0.5`，绿通道朝上，平面为 `#8080ff`）：

```js
// 砖块按单块倒角（非 "b" 的灰缝自动作为边缘）
sprite("brick_wall", { w: 32, h: 24 },
  pattern("_brick", 0, 0, 32, 24),
  bump("bevel", { on: "b", w: 2, depth: 1.2 }))

// 球状/饱满体（史莱姆、果实、木桶）
sprite("orb", ..., bump("dome", { depth: 1.5 }))

// 从已有手绘明暗推导浮雕高度
sprite("boulder", ..., bump("luma", { depth: 1.8 }))

// 小键盘方向手绘法线（8上 2下 4左 6右 7/9/1/3斜角 5正对镜头；qwe/asd/zxc 柔和倾角；0清除；.跳过）
sprite("crate_face", `...`, normals(0, 0, `
  7888889
  4555556
  1222223`))
```

法线会随 `stamp`、`flip`、`rot`、`mx`/`my` 正确旋转翻转；上层若覆盖无发线像素会自动清零该处法线。

## 3. 静态场景 Terraria 风格烘焙光照（仅限静态背景/CG）

```js
sprite("lantern", `...`, lamp(2, 2, { r: 44, color: "#f4b942", power: 1.1, z: 8 }))

scene("title_cavern", { w: 240, h: 135, bg: "k" },
  layer("sky", { unlit: true }, ...),          // 远景天空不受光
  layer("backwall", { wall: true }, ...),      // 室内背墙：透灯光但挡天光
  layer("terrain", { solid: true }, ...),      // 实体墙地：阻挡光线并逐格衰减
  layer("props", stamp("lantern", 80, 92)),
  lighting({ cell: 4, smooth: false, block: 0.4, sky: 0.85, ambient: 0.04, emit: "yY" }),
  glow("yY", { r: 7, strength: 0.45 }))        // 发光光晕置于 lighting() 之后
```
- 光线叠加采用逐通道取最大值，不易过曝；
- 若画面过暗，优先提高灯源 `r` 再调 `power`；
- 要严格保留调色盘时，用 `glow(keys, { ramp: 2 })` 放在 `lighting()` 之前，避免色外溢。
