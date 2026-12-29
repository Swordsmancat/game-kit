# 轨道 B：`codixel` 参考图转像素、2D 骨骼/脊柱动画与写实材质指南

> 精简提纯自 `mankidev/codixel`（MIT），核心库内置于 `tools/asset-pipelines/vendor/codixel/core/pixel.js`（已剔除 71 MB 演示媒体与与 `pixelfx` 重叠的旧特效段）。

## 1. 按项目色板转换合法参考

批量生图前，沿用已认可的同屏画面或选定一张共同设定图。探索稿可并行，正式制作前按[制作交接](../../game-design/references/production.md#写给制作者的交接)在同一场景核对视角、比例、材质和细节密度。

优先查现有参考的来源和许可。缺少可用底图时可原创姿态或用 `pixel_forge.py` 逐帧造型。使用 `compile_visual_bible.py --out-palette` 的 `allColors` 时先把 `#RRGGBB` 转成 RGB 三元组。以下示例按 `games/<game>/scripts/` 的脚本位置导入，`source` 为 `P.Buf`。

```js
import P from '../../../tools/asset-pipelines/vendor/codixel/core/pixel.js';
import { readFileSync } from 'node:fs';

const { allColors } = JSON.parse(readFileSync(new URL('../art/compiled.palette.json', import.meta.url), 'utf8'));
const palette = allColors.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
const { buf: indexed } = P.quantize(source, palette.length, { palette });
```

### 参考图转像素 5 步管线
1. **去底与裁边**：`P.removeBg(buf, { tol: 48, flood: true, erode: 1 })` + `P.trim(buf, 1)`。若主体内部镂空（双腿间）也含背景色，设 `flood: false`；若背景杂乱，先用独立抠图工具得到透明底 PNG。
2. **保细节像素化**：
   - 常规主体：`P.resize(buf, targetW)` → `P.quantize(buf, colorCount, { palette, dither: true })` → `P.cleanup(buf, { tol: 20 })` → `P.smoothEdge(buf)`；
   - **含小眼睛或高光的角色**。先用 `gk:art concept` 同色板比 Lanczos 和众数。`P.quantize` 在全尺寸按加权 RGB 选色，`P.resize(buf, targetW, undefined, { mode: true })` 按覆盖投票，少数高光仍可能消失。用 `retouch` 对比局部，保留原图并在真实选帧里复核。
   - **动作**。大幅姿态变化先画清支撑、关节和接触点。`P.Rig` 或 `P.bend` 适合连续形变，整数行移可做局部波动。连续查看动作，格点整齐也可能动作僵硬。
3. **光照感知轮廓与高光（顺序不可反）**：
   先 `P.rimLight(buf, ramp, { dir: [-1, -1] })` 提亮迎光内缘一阶，再 `P.selout(buf, litColor, shadeColor, { dir: [-1, -1] })` 加双色轮廓（轮廓取自精灵自身色带的中/暗色，不用纯黑）。**若主体要做骨骼动画，描边留到动画帧渲染完成后再统一加。**
4. **多图拼接主体**。全尺寸拼装并绑骨骼，按上面的项目色板统一量化各帧，保留只在出招时出现的预警色，最后逐帧 `mode: true` 缩放。
5. **1px 线清理**：内部叶脉/裂纹/细线画入蒙版后用 `P.pixelPerfect(mask, w, h)` 去除所有 L 型拐角像素，且整条线用单一固定色（比邻域暗一阶），避免跨色带变成虚线。

## 2. 2D 骨骼蒙皮（`P.Rig`）与脊柱变形（`P.bend`）

### 关节型角色/生物（`P.Rig`）
```js
// 1. 先用 P.ruler 输出带坐标刻度的网格图，严禁凭空猜关节坐标！
const grid = P.ruler(sprite, 6, { step: 8 });
P.save(grid, '.local/codixel-previews/ruler.png');

// 2. 定义父子骨骼（父骨在前，joint 控制接缝重叠防开裂，paint 修正误绑区域）
const rig = new P.Rig(sprite)
  .bone('body', null, 32, 60, 8, 52)
  .bone('head', 'body', 34, 22, 32, 4)
  .bind({ joint: 2, paint: { head: [[20, 0], [50, 0], [50, 26], [20, 26]] } });

// 3. 动画前必看权重归属图 ownerMap()，先修错绑再动！
const own = P.ruler(rig.ownerMap(), 6, { step: 8 });
rig.drawBones(own, 0, 0, {}, { scale: 6 });
P.save(P.sheet([own, rig.legend()]), '.local/codixel-previews/owners.png');

// 4. 用 P.ease 曲线驱动关键帧并导出游戏图集
const pose = { body: { a: 0, dy: -1 }, head: 0.18 };
rig.draw(frameBuf, x, y, pose);
```
> **小图防锯齿诀窍**：若目标精灵小于 64px 或关节转角很大，先在高清原图上用 `P.Rig` 旋转出各帧，再逐帧统一调色盘缩成像素，避免小像素旋转断线。

### 长条柔性体（龙/蛇/尾巴/披风/触手：`P.bend` + `P.wave`）
- `P.wave(restPts, t, amp, wavelength, { from: 0.2 })` 生成头部稳、尾部摆幅渐增的行波脊柱；
- `P.bend(dstBuf, sprite, restPts, posedPts)` 沿脊柱曲线扭曲像素；
- 动物四肢与体积：用 `P.solid(buf, [P.cap(...), P.ell(...)], cols)` 融合受光体，用 `P.ik(hipX, hipY, footX, footY, upper, lower, dir)` 解算两段式膝/肘关节。

## 3. 像素着色与写实自然材质精华

- **色相偏移 + 边界限定抖动**：用 `P.hueRamp(n, { hue, shift: 60 })`（暗部偏冷蓝紫、亮部偏暖黄橙，两端略降饱和度），着色用 `P.band(v, n, x, y, strip)`——**色阶内部全平涂，仅在相邻两阶交界窄条做抖动**，杜绝满屏颗粒感。
- **扁平物 vs 立体物**：树叶/布料/旗帜/翅膀薄膜绝不按球面圆顶打光（会像充气塑料），应按折痕/叶脉高度沟槽打细微斜坡光，且重复部件用 `P.balanceParts` 校准遮挡后的真实可见面积。
- **自然环境原语**：
  - 山石/悬崖/土地：`P.surface(buf, { height: P.rockHeight(...), cols, moss })`（高度场法线受光 + 裂纹压暗 + 顶面青苔）；
  - 树木与微动叶缘：`P.branchTree` / `P.conifer` + `P.leafFlicker(still, windMoved, frames)`（仅树冠边缘零星像素微动，绝不整棵树平移）；
  - 水面倒影：`P.reflect(buf, { y0, y1, t, T, cols })`；切面宝石：`new P.Gem({ size, cols, sigma }).frames(n)`；
  - 无缝视差背景：`P.WBuf` + `P.tile` + `P.loopNoise` + `P.wrapBlit` + `P.blitScaled`（保持像素颗粒清晰而镜头平滑滚动）。

## 4. 物理运动速度换算与定量自审（出图必查）

1. **先算真实速度再动笔**：写清每像素代表多少米、每帧多少秒，把真实速度换算为 `px/frame`；噪声纹理移动速度为 `timeSpeed / noiseScale`，水面波纹与烟雾细节一般 **< 1 px/frame**，超过即显“沸腾”。
2. **无缝循环整周期**：卷动背景每循环恰好移动整数周期，摆动频率与步态周期能整除总帧数；预览帧表必须把**末帧与首帧并排**，且额外放**连续 4 帧**检查微步跳变。
3. **每次改动先定量核查再给人看**：
   - 运行 `npm run pixel:audit -- <png>` 检查：`P.edgeCheck`（0 毛刺/细条/空洞）、`P.colorCount`（色带分布充分，无单色垄断、无抗锯齿色数爆炸）、相邻帧像素变化率（平静循环 ≤ 20%，无 0% 冻结重复帧）；
   - 同时核对 1× 原尺寸与放大图，以及与上一版的并排对照（确保修复一处缺陷时没有把原本好的光影/结构修没）。
4. **交付规范**：预览帧表用 `P.sheet` 存 `.local/codixel-previews/`；正式入游戏图集用无标签无棋盘格的 `P.pack(frames, { cols, pad })` 导出并登记 `asset-provenance.json`。
