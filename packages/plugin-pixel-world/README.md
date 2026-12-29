# 像素世界：选择与接入

固定角度的书店、道具或预制日夜用 [B 离线出图](../../tools/asset-pipelines/README.md#三维模型的两条像素路线)。二维精灵与法线光用 `pixel-stage`。镜头绕行、场景物体互相投影、角色走上坡面等情况可选本插件。两条运行时路线独立，不用为同一场景同时创建 PixiJS 和 Three.js。

## 看实际效果

在框架根目录 `npm run pixel:world`。`WASD` 行走，拖动改变镜头方向，滚轮变焦，空格挥剑。日照滑杆同时改变光向和色温。可关风、光束或局部光。点暂停，再按挥剑、单帧，看蓄力和刀光。选地形笔刷后点地表，修改高度、重新种植并更新投影。笔刷只修改地面和植被，不搬动固定遗迹、水面和道具。还原地形可撤销全部地形修改。

默认打开原版。在同一地址加 `?style=woodland`，或从「原版」切到「穿林日色」，查看 W3 的树冠、草根、石铜色阶、移动云影和远处薄雾。切画法会重新打开场景。按暂停，拉低「铜环高光」，转动镜头检查日晷；拉回 100 恢复选稿，不重建场景。把画法切回原版即可回退。

加 `?style=passage` 或选「林下追光」，在更密的林地对照两项新画法。仅这个示例预先打开两项。初始停在 F46「穿枝」，单独切换「枝叶让路」；选 F143「回望」，单独切换「加宽副环」并拖动慢转。调日照可对照夜景。两个按钮都不切场景、不重置姿势。「从头播放」按 24 帧/秒走完 144 帧，在回望处停下。随时按 WASD、空格或点「自由行走」接手，绕开树干、石碑和拱柱；再次点「自由行走」回到接手前的路线帧。「回到原位」回 F46。

`npm run verify:pixel-world` 使用系统 Edge 生成 `test-results/pixel-world/index.html`（可离线单独打开）、实机图和读回报告。浏览器需 WebGL 2。演示仅有场景内的简单行走限制，不提供通用碰撞规则、关卡或战斗判定。

## 复用调色台配方

在框架根目录运行 `npm run pixel:studio`，打开 [Pixel World 调色页](http://127.0.0.1:5198/#world)。初始为日晷林地定帧。拖动旋转、滚轮变焦，可播放或暂停。点色块或输入 HEX，白色表示保留原有光色，强度按原亮度的百分比调整。日照控制昼夜基础光，方位偏转和太阳高度相对原来的日照轨迹调节。灯火影响场景已有局部灯的照明和光晕，不会替换发光模型材质。亮度与饱和度在光束合成后调节。对照原版会暂停动作，保持同一姿势和镜头。

导出 `pixel-world-look.json`，把文件放入游戏的资源目录。在场景就绪或切换配方时应用一次：

```ts
import { applyPixelWorldLook } from '@game-kit/plugin-pixel-world';
import look from './pixel-world-look.json'; // 使用支持 JSON 导入的构建配置，也可传入 JSON.parse 的结果

applyPixelWorldLook(world.lighting, look);
```

下一次 `world.render(time)` 生效。参数不含镜头、灯位、场景物件和时间；游戏继续管理它们。若游戏每帧另写 `sun`、`daylight`、`rays` 等字段，会覆盖配方里的对应值。错误版本、色码和越界参数会在修改场景前抛错。离线方案 B 的色板不能作为实时配方导入。更多操作见[调色台说明](../../tools/asset-pipelines/README.md#手动调色与布光)。

## 可选单灯调整

在调色台的「单灯调整」选石拱西灯 `arch-west`、东灯 `arch-east`、日晷芯与刻度 `dial` 或游侠提灯 `ranger`。也可点击画面中可见的灯芯，转镜后仍按灯具 ID 编辑。光晕、落光和遮住灯芯的树叶不会选中后方灯具。断电同时撤去这盏灯的照明、光晕和自发光，灯罩仍接受环境照明。游侠提灯跟随手部，剑光与萤火虫各自保留。白色滤色保留原色，强度为原强度的 0–200%。断电后仍可调色，再通电时生效。

- 旧林地和密林路线调整单灯后，「对照原版」在同一姿势、镜头和全景配方下暂时撤去全部单灯调整。[池塘路线](#森林池塘与湿石)可单独对照选中的灯或导入前的原稿。切换光色预设也会保留单灯设置。「还原此灯」只清除所选灯的调整。撤销、重做、导入、导出和整套重置沿用调色台操作。
- 「保护」锁住这盏灯当前的供电、滤色和强度。导入文件不能移除或更改现有锁定项，先明确解除保护才可替换。全景灯火、日照、邻灯和遮挡仍可改变该处画面。另选要修改的灯，填要求后「复制单灯改稿单给 AI」，保留完整起始配方、目标 ID 和保护列表。改稿返回的完整 JSON 可直接导入。
- 只有使用单灯调整或保护时才需要 `pixel-world/local-lights-v1`。`base` 是完整的 `pixel-world/v1`、`pixel-world/woodland-v1`、`pixel-world/woodland-v2` 或 `pixel-world/pond-v1`。`lights` 只列调整过的灯，每项都写齐 `id`、`power`、`tint`（`#RRGGBB` 乘色）和 `intensity`（0–2）。`protect` 是受保护 ID 数组。旧配方格式与默认演示不变，游戏按需绑定。

例如在已创建的 `world` 中给两盏共享材质的灯分别命名。灯位与原始颜色仍由游戏提供：

```ts
import { Mesh, BoxGeometry } from 'three';
import { createPixelLocalLights, validatePixelLocalLightLook, applyPixelWorldLook,
  type PixelLocalLightLook } from '@game-kit/plugin-pixel-world';

const glass = world.paint({ color:0xffda75, emissive:1 });
const shape = new BoxGeometry(.3,.4,.3);
const fixtures = ['arch-west','arch-east'].map((id, i) => {
  const light = { x:i*3-1.5, y:1, z:0, color:0xff9e40, intensity:1.4, radius:3.8, halo:.92 };
  const mesh = new Mesh(shape, glass);
  mesh.position.set(light.x,light.y,light.z);
  world.scene.add(mesh);
  return { id, light, emitters:[mesh] };
});
world.lighting.lights = fixtures.map(f => f.light);
const local = createPixelLocalLights(world, fixtures);
const ids = fixtures.map(f => f.id);
let previous: PixelLocalLightLook | undefined;
function load(input: unknown) {
  validatePixelLocalLightLook(input, ids, previous);
  if (input.base.kind !== 'pixel-world/v1') throw new Error('本例只打开原版林地');
  applyPixelWorldLook(world.lighting, input.base);
  local.apply(input.lights);
  previous = input;
}
// load(JSON.parse(text))，随后照常 world.render(time)
```

- 只改灯时可直接 `local.apply([{ id:'arch-west', power:false, tint:'#ffffff', intensity:1 }])`。每次按完整列表替换，未列出的灯恢复原状，`local.apply([])` 全部恢复。整份列表先校验，未知或重复 ID、越界值、非法色码和多余字段均会报错。`protect` 用于校验外部改稿，传入上份已校验的配方才会检查锁定值。游戏主动切换存档、撤销或重置时可独立校验目标配方。林地配方按下两节先启用对应画法，再应用 `input.base.lighting` 和单灯列表。
- 每个世界绑定一次，灯具 ID 使用英文字母或数字开头，可含 `-`、`_`、`.`。保持 `light` 对象身份，照常更新它的位置、闪烁和颜色，允许重排 `world.lighting.lights`。本地强度和滤色在原始光与全景灯火之上相乘。每个 `emitters` 网格须由同一世界的 `world.paint` 绘制且只属于一盏灯。可共享材质与几何，绑定时按灯分离颜色和自发光。一个批次若还包含剑刃等无关部件，先拆出发光表面，见[游侠提灯](example/ranger.ts)。仅有落光的灯可省略 `emitters`。
- `world.pickLight(event.clientX, event.clientY)` 在绘制后、下一次更新姿势前使用，返回可见发光网格所属的 ID，未命中返回 `undefined`。仅在点击时为一个逻辑像素重绘并同步读回，保留蒙皮、风、树冠裁切和深度遮挡。最多可拾取 254 个不同 ID，同一视图同时发光仍限 16 盏。提前解绑用 `local.dispose()`，恢复原材质并释放独立材质。保留到场景退出时由 `world.dispose()` 统一释放。

## 森林池塘与湿石

在调色台的 Pixel World 页选「森林池塘 · 临水」。初始停在雨夜 F72，选中游侠提灯。选 F0 后播放可从日晷走到池边。拖动动作帧保留镜头偏移，选「举灯挥剑」或「全塘」会回到对应机位。拖动画面转镜，观察水纹位置与碎光方向。用「池塘效果已开」切回基础画法，场景、天气光照和动作保持原位。

- 晴日石面干燥，雨中与雨夜有雨丝和雨圈，雨后保留湿光。水中倒影、石面湿光和雨量各调 0–200%。天气同步调整太阳方位、高度、日照、光束和风，保留滤色、强度和供电。点亮或关闭提灯可分别检查灯芯、地面和水面。北灯旁的石柱会截断部分灯影。
- 池塘另有 `pond-west`、`pond-north`、`pond-east` 三盏岸灯。换到其他路线前需解除岸灯保护。离开时只移除专用岸灯的调整，可撤销。单灯改稿单包含天气、动作帧、视角、目标、保护项和配方。复看信息留在改稿单里，导入配方不会跳帧。
- 导入池塘候选后立即点「对照原版」，查看导入前的池塘稿。继续编辑后，对照只还原所选且未保护的已调灯。无此项时对照池塘效果与基础画法。面板会标明当前对照范围。

游戏中给水平水面单独传 `world.paint({water:true})`，在启用 `woodland` 或自定义 `surfaceRamp` 的世界，用 `world.paint({surfaceTag:'attribute'})` 和 `surfaceTag` 属性区分石材与其他表面。只有标记匹配、朝上、位于水位以上和采样范围内的面接收湿光。参照[林地布景](example/pond.ts)绑定一次，保留同一批活动灯具对象。

```ts
import { createPixelPond, validatePixelPondLook, applyPixelWorldLook } from '@game-kit/plugin-pixel-world';

// bounds、blockers 均为世界坐标 Box3。lights 只传需要生成倒影的光源。
const pond = createPixelPond(world, { surface, stone, stoneTag, terrain, crown, bounds, blockers, lights });
function setLook(input: unknown) {
  validatePixelPondLook(input);
  applyPixelWorldLook(world.lighting, input.lighting);
  world.woodland?.setBrassHighlight(input.brassHighlight);
  pond.apply(input.pond);
}
function draw(time: number) {
  // 此前已更新角色、手灯位置和 world.lighting.lights
  pond.update();
  world.render(time);
}
```

`pixel-world/pond-v1` 包含 `lighting`、`brassHighlight` 和 `pond`。后者包含 `weather`（`sun`、`rain`、`after`、`night`）、`enabled` 和三个 0–2 倍率 `reflection`、`wetness`、`rain`。使用单灯外层时先校验整份，给 `setLook` 传 `base`，再调用 `local.apply(input.lights)`。游戏管理风力，调色台四天气依次使用 0.82、1.53、0.52、1.13。

水位取自水平网格。岸线和可选树冠从地形与静态三角面采样。修改水位、地形或树冠几何后调用 `pond.rebuild()`，转镜和调灯无需重建。水面只近似反射选定光源和树冠。地形采样与显式遮挡盒负责灯到接收面的路径，镜头前的遮挡由场景深度处理。提前解绑用 `pond.dispose()`，否则随世界释放。

## 可选画法：穿林日色

不传 `woodland` 时沿用原渲染路径；也可以继续传项目自己的 `surfaceRamp` 或 `atmosphere`。这两项不能和 `woodland` 同时使用。单独启用选稿用 `createPixelWorld({host, woodland: {}})`，通过宿主接入时给 `createPixelWorldPlugin` 传同样的选项。

原版照明配方仍为 `pixel-world/v1`。林地稿用独立的 `PixelWoodlandLook`：`{ kind: 'pixel-world/woodland-v1', lighting: 原版完整配方, brassHighlight: 1 }`。两种格式都拒绝未知键；不能把画法或高光塞进旧配方。先校验再建场景，示例如下：

```ts
import { createPixelWorld, createPixelTerrain, createPixelGrove, woodlandTag,
  validatePixelWoodlandLook, applyPixelWorldLook } from '@game-kit/plugin-pixel-world';
import { Mesh, TorusGeometry } from 'three';

function openWoods(host: HTMLElement, input: unknown) {
  validatePixelWoodlandLook(input);
  const world = createPixelWorld({ host, woodland: { brassHighlight: input.brassHighlight } });
  applyPixelWorldLook(world.lighting, input.lighting);
  const ground = createPixelTerrain({ columns: 3, rows: 3, originX: -8, originZ: -8,
    cellSize: 8, heights: [1,1,1, 0,.2,0, 0,0,0] }, world.paint);
  const planting = world.woodland!.planting(ground);
  const grove = createPixelGrove({ seed: 17, trees: [{ x: 3, z: -2 }], density: 4,
    bounds: { minX: -8, minZ: -8, maxX: 8, maxZ: 8 }, heightAt: ground.heightAt }, world.paint, planting);
  const ring = new Mesh(new TorusGeometry(1, .08, 6, 48),
    world.paint({ color: 0xffc548, emissive: .62, surfaceTag: woodlandTag.brassRing }));
  ring.position.y = 2;
  world.scene.add(ground.mesh, grove, ring);
  world.render(0);
  return world; // 后续由游戏提供 render(time) 的时钟；退出时 world.dispose()
}
```

- **局部返修**：`world.woodland!.setBrassHighlight(.4)` 下次绘制生效；`world.woodland!.brassHighlight` 可读回。范围 0–1，仅控制 `woodlandTag.brassRing` 的反光带和闪点，不改变底色、自发光、灯位或其他材质。示例只给三个铜环这个标记；其余铜饰为 `brass`，石拱为 `stone`，游侠不标记。材质不按 RGB 推断。未标记表面沿用普通材质响应，但也受到全景云影、地面反色和远雾影响。
- **混合批次**：`world.paint({surfaceTag:'attribute'})` 从几何的 `surfaceTag` 读取逐顶点或逐实例的非归一化字节值，同一三角形各顶点标记保持一致。0 为无标记。种植自动标记地表、草、普通树冠和透光叶尖；自定义树色保留原色。见[林地场景](example/valley.ts)。
- **编辑与成本**：每个世界绑定一块地形，同一 `planting` 可用于其多个植被块。编辑 `ground.rebuild()` 后按原种子重建受影响的植被并释放旧几何与实例缓冲，保留共享材质。下一帧按新三角网更新反色，换光、转镜和调整高光不用重采样。启用时增加一张 R8 标记缓冲；绑定地形后增加 88 × 88 RGBA 贴图，覆盖整块地形（日晷林地 44 × 44 米），高度按 −2 至 6 米截取。这是整图更新的局部反光近似，不是全局光照；尚未验证大世界、连续笔刷或低端设备预算。`world.dispose()` 一并释放内部贴图。

## 可选画法：林下追光

`PixelWoodlandLookV2` 使用 `{ kind: 'pixel-world/woodland-v2', lighting: 原版完整配方, brassHighlight: 1, crownCutout: true, wideRing: true }`。两个开关都是必填布尔值，彼此独立。`validatePixelWoodlandLookV2` 拒绝缺项、未知字段和非法照明、高光。原版与 `woodland-v1` 的格式及默认画法不变，不自动升级。下面假设已按上节创建 `world`、`ground` 并启用 `woodland`：

```ts
import { applyPixelWorldLook, createPixelCrownCutout, createPixelGrove,
  createPixelSecondaryRing, validatePixelWoodlandLookV2, woodlandTag,
  type PixelCrownFocus } from '@game-kit/plugin-pixel-world';

validatePixelWoodlandLookV2(input);
const sight = createPixelCrownCutout(world, ground);
const trees = createPixelGrove({ seed: 17, trees: [{x: 1, z: 2}], density: 4,
  bounds: { minX: -8, minZ: -8, maxX: 8, maxZ: 8 }, heightAt: ground.heightAt },
  world.paint, sight.planting);
const secondary = createPixelSecondaryRing(world.paint({ color: 0xffe195,
  emissive: .62, surfaceTag: woodlandTag.brassRing }), input.wideRing);
secondary.mesh.position.y = 3.7;
world.scene.add(trees, secondary.mesh);
world.woodland!.setBrassHighlight(input.brassHighlight);
applyPixelWorldLook(world.lighting, input.lighting);

// 游戏先更新动画，再传脚底和这一帧的剑尖世界坐标；无武器时省略 bladeTip。
function draw(time: number, actors: readonly PixelCrownFocus[], crownCutout: boolean) {
  if (crownCutout) sight.setFocus(actors);
  else sight.clear();
  world.render(time);
}
// draw(time, [{ foot, bladeTip }], input.crownCutout)
```

- **枝叶让路**：同一组植被块及其重种都传 `sight.planting`，不参与的块仍用 `world.woodland!.planting(ground)`。`sight.setFocus([{foot, bladeTip}, …])` 每次按值替换全部关注点，坐标为米制 `{x,y,z}`。最多 `PIXEL_CROWN_FOCUS_LIMIT`（4）人，超限抛错；没有关注点、传空数组或 `sight.clear()` 时关闭。只围绕指定位置，不修改角色材质，不保证旁人不会刚好从同一缺口被看到。示例从当前蒙皮剑尖取值，不按朝向猜测。身形范围按游侠设计，其他身高、武器和多角色重叠需在本作实际机位复看。
- **遮挡边界**：只有主相机中、比躯干或剑尖连线靠前超过 0.14 米的树冠部分会让路。分叉以上的枝叶独立标记，不占用颜色标签；自定义树色不会被重映射。主干、花草、石墙和太阳投影保留。开启能力的树花批次每顶点多一个字节，片元开销随关注点数量增加，不增加绘制批次。`world.dispose()` 自动释放专用材质；中途永久撤下这些植被块时，先移除并释放它们的几何及实例缓冲，再 `sight.dispose()`，不影响普通植被。
- **副环**：`createPixelSecondaryRing(material)` 创建半径 1.05 米的独立圆环，管半径默认 0.028 米。`secondary.setWideRing(true)` 改为 0.037 米，`false` 还原。仅换此网格的几何并释放上一份，保留材质、父级与姿势；主环、内环、镜头和其他细线不变。新几何也投射自己的阴影。不要与其他网格共用这份几何。仍挂在场景中时统一由 `world.dispose()` 释放，提前移除则自行释放 `secondary.mesh.geometry`。加宽能减少拉远转镜时的断线，不保证每个角度都连通。

完整同姿势对照见 [林下追光](example/passage.ts)。`createPassageWorld(host)` 创建密林但默认关闭两项；`grove.setEffects(input)` 只应用这两个开关，照明与高光另按上例设置。`const p = grove.stage(46)` 定位镜头和人物，之后可调镜头，再 `grove.ranger.update(p.time,p.moving,p.attack)`、`grove.draw(p.time)`。切换开关再画同帧，不重建场景。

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
- **材质与光**：给每个场景网格指定 `world.paint({ color, map, ink, grain, emissive })`。普通 Three 材质不会写齐所需缓冲。可用 `GLTFLoader` 载入模型后按原材质分组替换，保留骨骼。颜色是 sRGB 十六进制，颜色贴图按 Three.js 标注色域。支持顶点色、实例色、硬透明裁切、蒙皮；未实现任意透明混合和 PBR。`ink`、`grain`、`emissive` 用 0–1。`lighting.sun` 是指向太阳的向量，Y 为正。`daylight` 取 0–1，`bands` 是正整数，`rays` 控制光束，`mistFloor/mistCeiling` 限制薄雾高度。`lighting.lights` 最多 16 个位置灯，`radius` 与 `halo` 是米。太阳投影覆盖相机周围，局部灯按可见面法线和距离衰减，不为每个灯另算阴影。光束为按层采样的近似。游戏负责更新时段和灯位。
- **地形与植被**：`heights` 为沿 +X 排列、逐行向 +Z 的顶点高度。相邻落差不超过 `rampThreshold` 时接坡面，否则建台地和崖壁。多次 `setHeight` 后 `rebuild()` 一次，`heightAt` 才切换到新表面。共享边的左右分块要用同一排高度与阈值。`createPixelGrove` 按给定树位和草地密度、遮罩、种子采样。编辑地形后重建受影响的植被块；风由顶点 `sway` 控制，根部为零。太阳和主相机共用位移。
- **动作**：`createPoseTrack(keys, {fps,loop})` 用秒采样，返回相邻姿势和插值比例。`hold` 保持姿势，`step` 在下一键跳变。`createBladeTrail` 接受同一坐标系下的刀根与尖端，采样时 `add`，每帧 `update`，瞬移或中断时 `clear`。见 [提灯游侠](example/ranger.ts)。游戏可用自己的固定步事件和表现时钟替代示例计时，绝不根据拖尾碰撞判伤。
- **所有权**：`./pure` 只含相机数学、地形、种植与姿势采样。每个世界独立占用画布和 WebGL 上下文。宿主退出时清理观察器、画布、渲染目标、着色器、场景中仍挂载的网格几何、骨架和实例缓冲。提前移除的对象由调用方释放；外部贴图由资源持有方释放。跨世界共享资源应在退出前解除挂载。

原理来源与 B 的边界见[技术对照](../../docs/plans/retro-diffusion-workflow-integration.md#5435-离线填色与实时三维像素渲染)。未使用参考作者的代码、游戏模型或动画。
