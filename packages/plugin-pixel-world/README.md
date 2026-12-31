# 像素世界：选择与接入

**Pixel World** 是框架的三维像素游戏方案，适合镜头绕行、物体互相投影或角色走上真实坡面。若只需二维精灵、法线光和分层视差，选 **Pixel Stage**，可直接用手绘素材或搭配 [Pixel B 离线出图](../../tools/asset-pipelines/README.md#三维模型的两条像素路线)。两套方案各自独立，无需为同一场景同时创建 PixiJS 和 Three.js。

## 看实际效果

在框架根目录 `npm run pixel:world`。`WASD` 行走，拖动改变镜头方向，滚轮变焦，空格挥剑。日照滑杆同时改变光向和色温。可关风、光束或局部光。点暂停，再按挥剑、单帧，看蓄力和刀光。选地形笔刷后点地表，修改高度、重新种植并更新投影。笔刷只修改地面和植被，不搬动固定遗迹、水面和道具。还原地形可撤销全部地形修改。

默认打开原版。在同一地址加 `?style=woodland`，或从「原版」切到「穿林日色」，查看 W3 的树冠、草根、石铜色阶、移动云影和远处薄雾。切画法会重新打开场景。按暂停，拉低「铜环高光」，转动镜头检查日晷；拉回 100 恢复选稿，不重建场景。把画法切回原版即可回退。

加 `?style=passage` 或选「林下追光」，在更密的林地对照两项新画法。仅这个示例预先打开两项。初始停在 F46「穿枝」，单独切换「枝叶让路」；选 F143「回望」，单独切换「加宽副环」并拖动慢转。调日照可对照夜景。两个按钮都不切场景、不重置姿势。「从头播放」按 24 帧/秒走完 144 帧，在回望处停下。随时按 WASD、空格或点「自由行走」接手，绕开树干、石碑和拱柱；再次点「自由行走」回到接手前的路线帧。「回到原位」回 F46。

`npm run verify:pixel-world` 使用系统 Edge 生成 `test-results/pixel-world/index.html`（可离线单独打开）、实机图和读回报告。浏览器需 WebGL 2。演示仅有场景内的简单行走限制，不提供通用碰撞规则、关卡或战斗判定。

## 晴坡同景对照

`npm run pixel:world` 打开 `/meadow/`，加 `?paused` 定格或 `?view=pair&paused` 打开同帧拖动对照。这个独立试景只含一棵树、一块带凹缝的石头和一片草坡。A 调用现有种植器与普通石材，B 可选树、石和草。按 A、B、C 切换原版、试作、拖动对照。按「全开」恢复整套试作。在 A 上只勾一项能单独看它，在 B 上逐项关闭可看缺少该项的效果。新草簇可以单独关闭根部受光，观察树影是否切进同一丛草。两版共用时钟、树位、坡面、岩石的基本轮廓和太阳。B 的岩石还会改变切面起伏。转到侧面观察树冠高低与亮斑，反转日向看石棱与暗缝，再看草坡影缘的叶片和花枝。

拖动整图转镜，滚轮缩放，拖动对照时左右移动分隔线。「环视」连续转镜，「单帧」推进 1/24 秒，「复位」恢复起始镜头、日向和时间。试作不改变其他场景。运行 `npm run verify:pixel-meadow`，在 `test-results/pixel-meadow/` 生成可以独立打开的 `index.html`、实机图和对照记录。

## 晴汀水面

`npm run pixel:world` 后打开 `/meadow/?water`。A 为现有晴天池塘，B 在同一处浅滩试画水面。B 全部取消勾选后可单看水深分色和投影，再逐项打开镜面倒影、水下折射、短横波和入水细边。保留倒影切换短横波看叶影边缘，切换折射看浅滩光斑，切换细边看石脚白沫的聚散。按 C 或打开 `/meadow/?water&view=pair&paused` 拖动对照。镜头、日向和时间操作与晴坡相同。点水产生涟漪，暂停时用「单帧」推进，「复位」清空涟漪。运行 `npm run verify:pixel-water` 在 `test-results/pixel-water/` 生成离线交互页、实机图和对照记录。此试景不影响 `/mill/` 或森林池塘。

## 搭建新场景

在 `npm run pixel:world` 的地址打开 `/mill/`，加 `?paused` 可停在第一帧。拖动转镜、滚轮缩放，点亮窗或灯芯开关单灯，点河面试涟漪。选雨夜后逐帧看水轮叶片触水。这个[水磨坊](example/mill/mill.ts)只从包根和 Three.js 导入，构图、房屋、河道与时钟都归项目。

`/mill/` 和新建的仓外磨坊默认使用第 6 档「水轮拨水」。点「画法对照」或打开 `/mill/?study=crafted&paused`，按 `1` 到 `4` 选择原版、仅树、仅水、树与水。按 `5` 看晴坡的树石草和晴汀的水面，按 `6` 看修剪后的前景和沿轮板移动的白沫。两档共用同一座磨坊和木轮。暂停后可转镜、单步、点水再切换，手动涟漪会保留。运行 `npm run verify:pixel-mill` 生成离线页 `test-results/pixel-mill/index.html`、同帧对照图和检查记录。

沿河道流动可在 `water.flow` 或 `createPixelPond` 的 `flow` 提供 `depth`（河床隐没的深度，单位米）、`velocity(x,z,out)`（把世界 XZ 流速写入 `out.set(vx,vz)`，每轴上限 2 米/秒）以及可选的圆形入水截面 `obstacles`。水纹只影响显示。改河道或障碍后调用 `pond.rebuild()`，仅换树冠网格可调用 `pond.refreshCrown()` 保留触水波。将 `flow.enabled` 改成 `false` 可对照静水，省略 `flow` 可省掉流向图。

仓内用 `npm run pixel:landscape -- --init art/mill`。已装本版 `@game-kit/plugin-pixel-world`、`three` 和 `@types/three` 的仓外项目用 `npm run gk:pixel-landscape -- --init art/mill`。目标必须是新目录。启动 Vite 后打开 `/art/mill/`，单独构建可用 `npx vite build art/mill --base ./`。在框架执行 `npm run verify:pixel-landscape` 可复验临时仓外安装、类型、生产构建、浏览器操作和三档计时。报告在 `test-results/pixel-landscape/verification.json`。

```ts
import { createPixelLandscape, createPixelShoreHeight, createPixelWorld } from '@game-kit/plugin-pixel-world';

const world = createPixelWorld({ host, woodland: {}, view: { pixelsPerMetre: 28 } });
const heights = createPixelShoreHeight(() => .35, {
  level: 0, depth: .8, width: 1.4,
  distance: (x,z) => Math.abs(z - Math.sin(x*.7)) - 1.8,
});
const land = createPixelLandscape(world, {
  terrain: { columns: 97, rows: 97, originX: -12, originZ: -12, cellSize: .25, heights, tint: {} },
  vegetation: { seed: 21, density: 22, trees: [{ x: -3, z: -4, color: 0xd97532 }] },
  painted: { rocks: [{ x: 1.4, y: .06, z: 2.1, size: .85, yaw: .4 }] },
  water: { level: 0, ripples: true }, weather: 'after',
});
world.setDensity(2);
land.render(0);
```

### 画法与拨水

- `painted: {}` 让这张静态地图使用叶簇、草花根部受光与水面合成。省略 `painted` 保留原版植被与池塘。草、叶各有一张锚点表，每张最多 65,536 簇。树色分绿、金、红三组。`treeShape` 可按树位调整宽高、朝向、上枝偏移和低冠姿态，见[磨坊布景](example/mill/mill.ts)。`rocks` 接收石心、大小和朝向，入水截面另填 `water.flow.obstacles`。这套画法占用表面标签 9 和 17–27。
- 通过 `land.render(time)` 绘制，倒影会增加一次镜像绘制，采样水位以上 16 米内的景物。将天气配方的 `pond.reflection` 设为 `0` 可省下该次绘制。没有 `water` 时可单用岸景。折射采样可见的河床，画外或被遮挡的细节无法还原。只有需要同帧切换时才传 `painted.originalDensity`，它会保留原版植被，调用 `land.painted?.setEnabled(false)` 切回。原版的 `crown` 和 `cutout` 不作用于叶簇。
- `createPixelWheelSpray(world, { x, y, z, level, radius, vanes, speed, paddleWidth, paddleDepth, paddleThickness, flow })` 用米、秒和弧度。轴心在水位上方，轮缘部分入水，轮轴沿 Z，水下轮板朝 +X 转。将返回值的 `mesh` 加到 `world.scene`，每帧先设 `spray.mesh.visible = !!land.painted?.waterEnabled`，再用 `wheel.rotation.z = spray.draw(time)` 同步轮缘和泡沫。角度零点对应第一片轮板沿 +X。连续拨水不消耗点水的波纹名额。

### 布景与生命周期

- 每个新 `woodland` 世界组合一次，宿主插件可直接用 `PIXEL_WORLD_SERVICE`。在自己的渲染循环内，先更新角色、灯位和 `land.cutout?.setFocus(...)`，再 `land.render(秒)`。触水事件调用 `land.pond?.contact({x,z,time,strength})`，回放跳转前 `clearContacts()`。独立创建的世界退出时 `world.dispose()`，宿主插件由宿主释放。
- `terrain.heights` 支持原有顶点数组或世界坐标函数。`createPixelShoreHeight` 的负区挖低，零为岸，正区接回原有陆地。沿河用到中心线的距离减半宽，池塘用到中心的距离减半径。用足够密的网格和合适的 `rampThreshold` 避免将缓坡切成断崖。`tint: {}` 选用第八批草地、岩面过渡，也能传 `grass`、`rock` 和 `mask`。省略 `tint` 保持原色。草根和反弹光在上色后采样。
- `vegetation` 继承 `createPixelGrove` 的固定种子、树位、草花密度和分布遮罩，过滤水面及以下的位置。可用 `crown` 替换树冠。`water` 可省略，旱地只应用天光和风。组合入口对一张静态地图使用同一水平面，露出的区域由实际地形决定。需要动态重种、多块独立接收面或自定义水网格时分别用地形、植被和 `createPixelPond` 接口。
- 在 `build({terrain,masonry})` 中放置建筑与灯具。用 `createPixelMasonry()` 的 `block`、`flag`、`path` 制作缺角岩块、石阶与碎石路，最后 `world.scene.add(batch.mesh(masonry))`。路径以米为单位，`heightAt` 返回 `undefined` 可留出禁铺区域。急转角处石块可能相交，近景转弯可手排。反复使用的梁柱等用 `createPixelProps` 合批，每种形状使用独立几何体。灯芯单独建网格，返回 `{fixtures, blockers}`，最多 16 盏灯。`createPixelLamp(role,x,y,z)` 支持 `entry`、`entryWarm`、`path`、`pathWide`、`pathDim`、`beacon`、`hand`。动态灯持有同一对象，单灯开关与滤色用 `land.locals.apply`。
- `land.setWeather('sun' | 'rain' | 'after' | 'night')` 使用第八批光色、风与水面参数。也可编辑 `createPixelWeather('night')` 返回的独立对象，再交给 `setWeather`。低层接入用 `applyPixelWeather(world, preset, pond)`，兼容原色用 `createPixelWeather('night','classic')`。第十二批笔触与归火材质不会随天气自动开启。
- 磨坊可导入调色台的独立 `pixel-world/pond-v1`。`land.applyLook(input)` 先校验，再应用原配方的光色、天气、铜环高光和可选归火画法。`art` 只在原池塘表示示例布局与笔触。单灯文件含项目 ID，跨图先确定映射与保护要求，按[单灯调整](#可选单灯调整)另验。不要直接把旧 ID 套到新图。

## 高清池塘与逻辑分辨率

运行 `npm run pixel:world` 选「森林池塘」，或打开 `?style=pond`，默认停在第八批高清、雨夜临水 F72。直接打开 `?style=pond&look=ember&route=tour` 用同一举灯路线看归火版，`?style=pond&look=ember` 则从岸边走入浅滩。两个归火入口保留九项全开。播放时也可以换画法，暂停后可以对照同一帧。

- 点 480×270、960×540、1440×810 或按 `R` 循环。也可在地址加 `&density=1`、`2` 或 `3`。高清池塘和归火入口初始选第三档。所有场景都保留当前动作、构图和灯光，窗口显示大小不变。全屏后用 `Esc` 返回。小窗口显示会缩小，查看原大时请留足画幅。
- 点击顶部的「第八批」展开画法面板。选「九项全开」查看第十二批，按 `0` 回到第八批。前五项控制像素簇、横向水纹、材质色阶、叶簇法线和选择性描边，后四项控制部件优先、物体色块、线条规整和材质笔触。`1`–`5` 单看前五项，`6`–`9` 在前五项上各加一项，`C` 对照第十一批与最近的自选组合。画法和归火光色可以独立切换。
- 选择晴日、雨中、雨后或雨夜，点击灯芯选灯，也可以直接选灯名。通电、滤色、强度只改所选灯。「灯火」临时关闭全部灯，恢复时保留每盏灯的编辑。「回到原位」只重置路线与机位，「复位」一并恢复当前画风的天气和灯光。
- 在「临水举灯」和「涉水寻光」间切换，拖进度条或选关键帧停住。拖镜、滚轮和 Q / E 可在原路线中调整机位，涉水时会接手。按 WASD 或点「自由行走」接手走位，点「挥剑」或在画面内按空格出剑。「返回路线」回到接管前的动作帧。静音、暂停和选帧不会重发水声。

项目可在 `world.render(time)` 前调用 `world.setDensity(1 | 2 | 3)`，以创建时的 `width`、`height` 为一倍。相机的 `view.pixelsPerMetre` 保持一倍单位，避免重复乘倍率。第三档的逻辑像素量是一倍的九倍，部件优先还需额外采样，项目按设备预算选档。复用精修场景见 [正式入口](example/bank.ts)、[布景与天气](example/hd/art.ts)、[材质绑定](example/hd/prepare.ts)。布局、画法和密度分开选择。原项目没有开启 `brush` 时沿用原渲染流程。

## 林间归火

运行 `npm run pixel:world`，点「林间归火」。切换场景保留这套画法，选「原版」退出。也可以直接打开下列地址。

- `?style=passage&look=ember` 在林下追光点「从头播放」。游侠站定后从 F91 到 F111 保持取景，等挥剑收势再退开。关掉「稳镜回望」可同帧看原镜头，或用 `&shot=original` 直接打开对照。稳镜播放时拖镜、滚轮或 Q / E 会交还镜头，角色继续走。WASD 接管走位。主动选帧或重播才重新取景。系统减少动态效果时默认跟随脚点，保留当前朝向。复用见 [镜头采样和交接](example/passage.ts)，动作时间独立于镜头。
- `?style=pond&look=ember` 进入森林池塘的涉水路线。默认静音，打开「水声」再「从头播放」。在岸上接管、走下浅滩、停步或转镜，看水波留在落脚处。「灯影」和「灯火」可分别切换。空格暂停，单帧检查落脚和余波。「回到原位」清掉旧波，回到岸上暂停。调色台保留原临水举灯路线。

调色台新建「高清池塘」采用第八批，在 `pixel-world/pond-v1` 保存 `art: 'eighth'`。可在「池水与岸石」切换到第十二批，继续用 `art: 'hd'` 表示九项全开。未指定 `art` 的池塘配方继续使用原布景。旧版调色台不识别 `eighth`。逻辑分辨率是查看偏好，不影响配方。单灯调整的场景选择保存在 `base.art`。

在 `npm run pixel:studio` 的 Pixel World 页，「套用林间归火」同时选画法和初始光色。「归火画法」单独切换材质、大气和明暗处理，保留当前光色、铜环、单灯设置、天气、镜头与姿势。用撤销退回整份先前配方。`woodland-v1`、`woodland-v2`、`pond-v1` 可在 `lighting` 同级保存 `style: 'ember'`，省略时沿用原画法。原版 `pixel-world/v1` 只管光色。导入单灯配方时从 `base` 读取画法。旧版校验器会拒绝含新键的配方。

```ts
import { createPixelWorld, woodlandTag } from '@game-kit/plugin-pixel-world';

const world = createPixelWorld({ host, woodland:{ style:'ember' } });
const coat = world.paint({ color:0xa04232, surfaceTag:woodlandTag.actor });
const water = world.paint({ water:true, color:0x339798, surfaceTag:woodlandTag.water });
```

`createPixelWorldPlugin` 接收相同选项。建世界时自动套用 `emberLook`，明确传入的 `lighting` 字段优先。重载配方时按对应版本校验，建世界时传 `woodland:{style:look.style, brassHighlight:look.brassHighlight}`，再 `applyPixelWorldLook(world.lighting, look.lighting)`。已建林地可用 `world.woodland.setStyle('ember')` 与 `world.woodland.setStyle(undefined)` 原位切换画法。该方法保留自定义光色，如需切换整套预设再应用相应灯光配方。切换不会替项目布灯或改动作。

用林地种植生成叶尖、草地标记，石材和铜器沿用下文标记。`woodlandTag.actor` 在人物朝光源一侧留窄亮边，发光物分开绘制。`woodlandTag.water` 压低水底亮度，保留碎光。雾量按相对焦面深度和世界高度近似，低雾集中在世界 Y 约 0–2.6 米。林隙投影与光束共享太阳深度图，近处压暗，远处降低反差。沿用正交投影、原像素对齐与八位缓冲，保留原有拾取方式。独立样景的透视视差、全景镜像、景深和棚屋挡光未随画法启用。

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

### 让实际触水打散灯影

给 `createPixelPond` 的选项加 `ripples:true`，先 `pond.apply` 启用水面。参考 [涉水路线](example/wade.ts) 和[水声](example/pondSound.ts)。在游戏确认脚掌落下或其他物体入水时提交一次，传世界米制坐标、与 `world.render` 同源的秒数和 0–1 力度。画面刷新、转镜和静止时不用重复提交。

```ts
function land(x: number, z: number, time: number, strength: number) {
  const hit = { x, z, time, strength };
  if (pond.contact(hit)) sound.play(hit);
}
```

岸上、水面网格外、零力度、未启用时返回 `false`。保留最近六次触水，每道波在 1.25 秒内衰减，灯影只在波经过时局部破碎。静音、改光和转镜不清波。重播前 `pond.clearContacts()`，跨帧走过多个落点时按原时间顺序提交。禁用池塘或重建地形采样会清空旧波。示例音色由 Feel 和 Audio 生成，插件不要求音频依赖。

## 可选画法：穿林日色

不传 `woodland` 时沿用原渲染路径；也可以继续传项目自己的 `surfaceRamp` 或 `atmosphere`。这两项不能和 `woodland` 同时使用。单独启用选稿用 `createPixelWorld({host, woodland: {}})`，通过宿主接入时给 `createPixelWorldPlugin` 传同样的选项。

原版照明配方仍为 `pixel-world/v1`。林地稿用独立的 `PixelWoodlandLook`：`{ kind: 'pixel-world/woodland-v1', lighting: 原版完整配方, brassHighlight: 1 }`。两种格式都拒绝未知键；不能把画法或高光塞进旧配方。先校验再建场景，示例如下：

```ts
import { createPixelWorld, createPixelTerrain, createPixelGrove, woodlandTag,
  validatePixelWoodlandLook, applyPixelWorldLook } from '@game-kit/plugin-pixel-world';
import { Mesh, TorusGeometry } from 'three';

function openWoods(host: HTMLElement, input: unknown) {
  validatePixelWoodlandLook(input);
  const world = createPixelWorld({ host, woodland: { style:input.style, brassHighlight:input.brassHighlight } });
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

### 树形和叶色

`createPixelGrove` 和 `createPixelLandscape` 按种子和种植点长出高冠、偏冠或双梢。改 `trees[i].color` 可换叶色，树形和摆动保持原样。根系还会采样树干周围的地面，跨过陡坎、空洞或水边禁种区的根会收住。分块种植时，让相邻块共用同一个世界坐标高度函数，地形编辑后也要重种根系触及该处的树。

自建树可以继续传 `crown`。`batch.limb` 生成有厚度的木枝，叶面用正的 `sway`，木料用零。直接复用 `sight.planting.cutoutMaterial` 的自建网格，在树冠上设置 `crownMask = 1`，区分普通绿叶 `woodlandTag.leaf`、透光叶尖 `woodlandTag.tip` 和保留自选底色的 `0`。同一三角形保持一致的材质和枝叶归属。叶纹来自摆动前的位置，叶缘缺口也会投影。角色让路只切相机视野。自建网格的外形、独立树干材质和根拱仍由项目控制。

在示例的 `?style=passage&density=3` 看穿枝和回望，切到 `?style=pond&density=3` 检查临水垂柳。新增的 128 × 128 双通道叶纹由树木材质持有并随其释放，沿用原有合批。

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
