# 像素世界：选择与接入

固定角度的书店、道具或预制日夜用 [B 离线出图](../../tools/asset-pipelines/README.md#三维模型的两条像素路线)。二维精灵与法线光用 `pixel-stage`。镜头绕行、场景物体互相投影、角色走上坡面等情况可选本插件。两条运行时路线独立，不用为同一场景同时创建 PixiJS 和 Three.js。

## 看实际效果

在框架根目录 `npm run pixel:world`。`WASD` 行走，拖动改变镜头方向，滚轮变焦，空格挥剑。日照滑杆同时改变光向和色温。可关风、光束或局部光。点暂停，再按挥剑、单帧，看蓄力和刀光。选地形笔刷后点地表，修改高度、重新种植并更新投影。笔刷只修改地面和植被，不搬动固定遗迹、水面和道具。还原地形可撤销全部地形修改。

`npm run verify:pixel-world` 使用系统 Edge 生成 `test-results/pixel-world/index.html`（可离线单独打开）、实机图和读回报告。浏览器需 WebGL 2。演示是渲染样例，不提供碰撞规则、关卡或战斗判定。

## 复用调色台配方

在框架根目录运行 `npm run pixel:studio`，打开 [Pixel World 调色页](http://127.0.0.1:5198/#world)。初始为日晷林地定帧。拖动旋转、滚轮变焦，可播放或暂停。点色块或输入 HEX，白色表示保留原有光色，强度按原亮度的百分比调整。日照控制昼夜基础光，方位偏转和太阳高度相对原来的日照轨迹调节。灯火影响场景已有局部灯的照明和光晕，不会替换发光模型材质。亮度与饱和度在光束合成后调节。对照原版会暂停动作，保持同一姿势和镜头。

导出 `pixel-world-look.json`，把文件放入游戏的资源目录。在场景就绪或切换配方时应用一次：

```ts
import { applyPixelWorldLook } from '@game-kit/plugin-pixel-world';
import look from './pixel-world-look.json'; // 使用支持 JSON 导入的构建配置，也可传入 JSON.parse 的结果

applyPixelWorldLook(world.lighting, look);
```

下一次 `world.render(time)` 生效。参数不含镜头、灯位、场景物件和时间；游戏继续管理它们。若游戏每帧另写 `sun`、`daylight`、`rays` 等字段，会覆盖配方里的对应值。错误版本、色码和越界参数会在修改场景前抛错。离线方案 B 的色板不能作为实时配方导入。更多操作见[调色台说明](../../tools/asset-pipelines/README.md#手动调色与布光)。

## 按需启用

新游戏用包含本插件的 SDK 版本，`npm run sdk:init -- <目录> --plugins audio,pixel-world --install`。若只有旧包，先按框架 SDK 流程用新版本号 `sdk:pack`。现有项目按 `sdk:adopt` 选择 `pixel-world` 并核对 peer。Three.js 和 `@types/three` 使用相同的 0.174 系列。下例在有明确尺寸的容器内，画出一段坡面和树：

```ts
import { createGameHost } from '@game-kit/core';
import { createPixelWorldPlugin, PIXEL_WORLD_SERVICE, createPixelTerrain, createPixelGrove } from '@game-kit/plugin-pixel-world';

const host = createGameHost({ appId: 'grove' });
host.use(createPixelWorldPlugin({ host: document.querySelector<HTMLElement>('#scene')! }));
host.use({
  id: 'garden', requires: [PIXEL_WORLD_SERVICE],
  setup(ctx) {
    const world = ctx.require(PIXEL_WORLD_SERVICE);
    const ground = createPixelTerrain({ columns: 3, rows: 3, originX: -8, originZ: -8,
      cellSize: 8, heights: [1,1,1, 0,.2,0, 0,0,0] }, world.paint);
    world.scene.add(ground.mesh, createPixelGrove({ seed: 17, trees: [{ x: 1, z: -1 }], density: 4,
      bounds: { minX: -8, minZ: -8, maxX: 8, maxZ: 8 }, heightAt: ground.heightAt }, world.paint));
    let frame = 0;
    const draw = (ms: number) => { world.render(ms / 1000); frame = requestAnimationFrame(draw); };
    frame = requestAnimationFrame(draw);
    ctx.onDispose(() => cancelAnimationFrame(frame));
  },
});
await host.start(); // 退出场景时 await host.dispose()
```

## 内容与时钟

- **镜头**：米制、Y 向上。改 `world.view` 的 `x/y/z` 焦点和 `yaw/elevation` 弧度，俯角取正，上限小于 π/2。`pixelsPerMetre` 控制密度，`width/height` 控制内部画幅（默认 480 × 270）。容器按比例适配。为了平移稳定，在视平面取整，放大时补回不足一格的偏移。非整数显示倍率仍会出现宽度不一的显示像素。`world.ray(clientX,clientY,raycaster.ray)` 在渲染后使用，坐标含显示补偿。拾取只产生意图。
- **材质与光**：给每个场景网格指定 `world.paint({ color, map, ink, grain, emissive })`。普通 Three 材质不会写齐两张缓冲。可用 `GLTFLoader` 载入模型后按原材质分组替换，保留骨骼。颜色是 sRGB 十六进制，颜色贴图按 Three.js 标注色域。支持顶点色、实例色、硬透明裁切、蒙皮；未实现任意透明混合和 PBR。`ink`、`grain`、`emissive` 用 0–1。`lighting.sun` 是指向太阳的向量，Y 为正。`daylight` 取 0–1，`bands` 是正整数，`rays` 控制光束，`mistFloor/mistCeiling` 限制薄雾高度。`lighting.lights` 最多 16 个位置灯，`radius` 与 `halo` 是米。太阳投影覆盖相机周围，局部灯按可见面法线和距离衰减，不为每个灯另算阴影。光束为按层采样的近似。游戏负责更新时段和灯位。
- **地形与植被**：`heights` 为沿 +X 排列、逐行向 +Z 的顶点高度。相邻落差不超过 `rampThreshold` 时接坡面，否则建台地和崖壁。多次 `setHeight` 后 `rebuild()` 一次，`heightAt` 才切换到新表面。共享边的左右分块要用同一排高度与阈值。`createPixelGrove` 按给定树位和草地密度、遮罩、种子采样。编辑地形后重建受影响的植被块；风由顶点 `sway` 控制，根部为零。太阳和主相机共用位移。
- **动作**：`createPoseTrack(keys, {fps,loop})` 用秒采样，返回相邻姿势和插值比例。`hold` 保持姿势，`step` 在下一键跳变。`createBladeTrail` 接受同一坐标系下的刀根与尖端，采样时 `add`，每帧 `update`，瞬移或中断时 `clear`。见 [提灯游侠](example/ranger.ts)。游戏可用自己的固定步事件和表现时钟替代示例计时，绝不根据拖尾碰撞判伤。
- **所有权**：`./pure` 只含相机数学、地形、种植与姿势采样。每个世界独立占用画布和 WebGL 上下文。宿主退出时清理观察器、画布、渲染目标、着色器、场景中仍挂载的网格几何、骨架和实例缓冲。提前移除的对象由调用方释放；外部贴图由资源持有方释放。跨世界共享资源应在退出前解除挂载。

原理来源与 B 的边界见[技术对照](../../docs/plans/retro-diffusion-workflow-integration.md#5435-离线填色与实时三维像素渲染)。未使用参考作者的代码、游戏模型或动画。
