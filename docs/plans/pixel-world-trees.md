# Pixel World 树木与水面渲染

用户希望升级树木和水面，以《逆猎》河岸为实际使用例。已认可的[水磨坊画法](#水磨坊画法接入框架)随 SDK 0.6.0 发布。当前判断见[逆猎首潮与动态场景复用](#逆猎首潮与动态场景复用)。沿用[第八批的复用边界](ember-creek.md#第八批的框架复用范围)与[停止整景实验的决定](retro-diffusion-workflow-integration.md#第二十三批跨帧轮廓与明暗形状)。

## 第一轮实景和成因

- 日晷林地普通入口的树像一圈圆团，底部分叉高度相同。[常规种植](../../packages/plugin-pixel-world/src/vegetation.ts)以中心和等距分布的多圈封闭体叠冠，枝干横截面始终水平，平伸时会变薄。林地风格另有[叶簇](../../packages/plugin-pixel-world/src/woodlandCrown.ts)，大块斜面和数片薄叶还会露出来。
- [《逆猎》河岸](../../../mysteamgame/docs/plans/riverbend/pixel-world.md)种子 264，右下的金树和中间近岸的绿树能看见放大的尖片和整片亮色带。`riverWorld.ts` 只用空树表种草。`mangroves3d.ts` 自建树冠、根拱、主干和退潮障碍，其中树冠批次使用 `createPixelCrownCutout(...).planting.cutoutMaterial`。只改种植器不能覆盖该画面。根拱和遮住幼兽时的木料处理归游戏。

## 第一轮取舍

优先让前景看见分枝托起成组枝叶，暗面留大色块，明暗交界和外轮廓有疏密。用真实三维枝条和偏心、错层的叶簇改善内建树形。把小尺度叶片放在树冠材质中，让使用该材质的自建树也受益。保持树位、比例、种子、投影、昼夜、风、角色视线和自选秋色。保留旧场景的定制树冠入口。避免视口噪声、全屏后处理和每叶一个绘制批次。

## 工作区实现与复看

[同机位拖动对照](../../test-results/pixel-world-trees/index.html) · [局部原图](../../test-results/pixel-world-trees/detail.png) · [框架用法](../../packages/plugin-pixel-world/README.md#树形和叶色)。本机画面和采样记录位于 `test-results/pixel-world-trees`。`npm run pixel:world` 打开日晷林地，加 `?style=passage&density=3` 看穿枝、转镜和回望，`?style=pond&density=3` 看临水垂柳。

- [树干与枝条](../../packages/plugin-pixel-world/src/timber.ts)沿弯折方向维持截面和木纹。根在树的中段和末端取地面高度，遇到地面缺失或落差过大时收住。第一稿跨下日晷旁陡坎的两条长根已去除。两处采样不能覆盖两点之间更小的地形孔洞。
- 普通和林地种植共用错层枝组与不对称树冠。树势由种子和树位决定，去掉按秋色和日晷地图坐标强制改变树形的规则。绿叶、叶尖和自选色继续分开受光。换色不改变几何、摆动和叶缘缺口。
- [叶簇](../../packages/plugin-pixel-world/src/foliage.ts)由原创像素叶片组合成 128 × 128 双通道贴图。根据风吹前的位置与朝向取色和法线，太阳和相机共用边缘缺口。小亮点过密的试稿已收掉，保留厚冠内部的遮光。普通花草和树仍在原有批次里。
- 日晷林地的整圈亮带被分成了树梢、枝叶和暗部。近景树梢在部分角度仍有棱角。池塘的定制垂柳保留原造型。《逆猎》使用 `hunt.html?seed=264`，两份隔离 Vite 实例分别加载游戏安装的 0.5.1 和工作区插件。对照拍摄未开始移动的 1080p 河岸和 720p 带界面首屏。金色和绿色树冠都能看到成簇的叶纹，前景仍有游戏网格决定的大尖叶。改这部分剪影需另改游戏的 `plume` 和 `blade`。没有替换游戏依赖、修改游戏源码或发布 SDK。

## 验证与边界

- 插件 TypeScript 检查、`npm test -- tests/pixelWorld` 的 10 个文件 50 项、`npm run verify:pixel-world` 的 [Edge 回归](../../test-results/pixel-world/verification.json)通过。新增换色、斜坡与陡坎、空洞和水平枝侧视厚度用例。穿枝 F46 日夜开启视线处理后游侠差分均为 4,128 像素，与隐藏树木时相同。两次太阳深度差异均为零。另从示例播放到 F143，复看[穿枝后](../../test-results/pixel-world-trees/tour-52.png)、[转向](../../test-results/pixel-world-trees/tour-68.png)和[拉远](../../test-results/pixel-world-trees/tour-139.png)。主干仍能遮住角色的一部分。拖动页的九组图、三种显示方式、拖动与窄屏布局已在 Edge 验证。
- [河岸 GPU 样本](../../test-results/pixel-world-trees/gpu.json)为 Edge 159、RTX 5060 Ti、D3D11，1920 × 1080。按旧、新、新、旧顺序，每轮独立页面预热 16 帧，WebGL 计时查询包围游戏正常绘制回调，取 30 帧。各 60 帧的中位数为 4.22 和 4.25 毫秒，P95 为 5.53 和 5.50 毫秒。差值小于轮间波动。只对应河岸静止首屏，未测完整一局、内建树换模的 GPU 增量或移动端。

工作区 40 个项目的 `npm run typecheck`、`npm run build:starter`、`npm run build:starter:standalone` 和 `npm run test:e2e` 的 3 项用例均通过。对照页使用独立端口，以免占用 Starter 的 5193。

## 第二轮调研 · 树木与水面

**目标镜头**为幼兽贴着近岸绿树，穿过根拱游向河汊。正常游玩尺寸能看出树枝的走向，水纹绕开落水的根脚，在背水面平息。中间保留一段安静的冷色水面，让暖白幼兽、红鳃、冲线和退潮前后的通路一眼可辨。用[游戏当前美术要求](../../../mysteamgame/docs/plans/riverbend/pixel-world.md)校准，框架另看转镜和静水。

### 先核对能用什么

- 框架的[水面着色](../../packages/plugin-pixel-world/src/pondShader.ts)已包含岸边亮线、沙石、天空碎光、雨圈、触水波、树冠和灯影。变量 `flow` 是标量噪声。水面扰动没有沿河输运的二维速度。[岸线图](../../packages/plugin-pixel-world/src/pondMap.ts)四通道分别存岸距、地面高程、静止树冠顶高与暖色标记。当前浅水色主要由岸距决定，水深和离岸距离可以分开使用。树影来自两个假定高度的取样，和太阳投下的阴影分属两种效果。
- 《逆猎》的[流域](../../../mysteamgame/src/ui/creature/hunt/basin.ts)已有带半径的河道折线、分汊、湖泊、根洞和岩石。东北段另取旧岸表，横向支路有两种生成结果。没有完整的水流速度场。[地形换算](../../../mysteamgame/src/ui/creature/hunt/riverSite.ts)已处理俯视压缩，计算流向应先转到世界坐标。
- [游戏水面接入](../../../mysteamgame/src/ui/creature/hunt/riverWorld.ts)的 `bindTide` 逐字查找 `float edge=bankAt(pos).r;`，找不到会在初始化时报错。退潮沿用已缓存的河床和当前水位反算岸距。原游戏仍用旧包时不受工作区编辑影响，换包时必须先验这条路径。`stroke` 已从尾部发出触水事件，游戏也会在撞击、跌落等瞬间发波，两者目前复用圆形波前。

- [游戏画面](../../../mysteamgame/src/ui/creature/hunt/stage.ts)还会调用 [wildFx 的 current](../../../mysteamgame/src/ui/creature/hunt/wildFx.ts)。蓄势、冲刺、逃虾和银色鱼群已有朝向明确的亮浪。普通游动可扰动倒影，强白浪与橙红线仍由这些提示控制。上游有独立画法，应单独核对适用范围。

### 可直接看的参考

| 来源 | 借鉴的做法 | 适用边界 |
| --- | --- | --- |
| Helena Hansen · [Lush Tree](https://gamesartist.co.uk/lush-tree/) · [成图](https://gamesartist.co.uk/wp-content/uploads/2024/10/11_Green_tree-2000x1579.jpeg) | 先在枝端排大小不同的体块，合出树冠外壳，再顺外壳法线排叶。整树先有偏重的一边，叶片才有落点 | 作者作品约十万三角形，且用展示灯布光。只借造型顺序，密度由游戏实际像素决定 |
| [SpeedTree 叶片光照](https://docs9.speedtree.com/modeler/doku.php?id=lighting-leaves-and-fronds) · [Parent Puffiness](https://docs9.speedtree.com/modeler/doku.php?id=leaf_mesh_generator) · [Asa Jin 的叶簇剪影](https://80.lv/articles/setting-up-trees-bushes-and-flowers-for-a-stylized-3d-environment) | 把一簇枝叶的外形画在一张裁切面上，按枝组的锚点控制法线，让大片叶子共享明暗 | 同一整棵树只用一个球心会抹平分枝。先按主枝分组，叶尖再做小偏转 |
| David Holland · [3D Pixel Art Rendering](https://www.davidhol.land/articles/3d-pixel-art-rendering/) · [树、水、石脚同屏](https://www.davidhol.land/articles/3d-pixel-art-rendering/3d-pixel-art-water_hu_4eac11b4e5bee1b2.webp) | 大片安静水色、少量短横波、石脚细亮边。波纹的落点留在世界里，笔画横向可读。正交镜像另画一遍场景 | 作者说明了叶片朝向相机的实例开销、折射与描边的渲染顺序问题。这里借形状与疏密，保留《逆猎》偏深的河水和树种 |
| [Valve · Water Flow in Portal 2](https://advances.realtimerendering.com/s2010/index.html) · [Three.js / GLSL 图解](https://johnsietsma.com/posts/flow-maps/) · [流向图交互演示](https://soyouwannagame.dev/watch/flow-maps/) | 地图记录局部方向与速度，两层短动画相差半个周期交替淡入淡出，隐藏复位。演示的 `Two copies` 和 `Show flow map` 可分看两层与流向 | 纹理变形只表达局部流动。想沿整条支汊漂走的物体需要沿流场单独移动 |
| [绕石分流交互演示](https://soyouwannagame.dev/watch/dynamic-river-flow/) · [《暗黑破坏神 IV》GDC 2024 水体拆解，PDF 第 22–32 页](https://media.gdcvault.com/gdc2024/Slides/GDC%20slide%20presentations/Aikman_Aaron_H2O_in_H3LL.pdf#page=22) | 前者在石缘削掉指向石内的速度，增强沿边流动。后者分开处理滞留泡沫、湍流、角色扰动，并让亮斑避开主玩法区 | 前者没有蓄水，后者用流速和倾斜水面法线控制泡沫。当前水面是水平面，只取速度、障碍与岸距，不靠深度突变生成整圈白边 |
| [《对马岛之魂》主创谈风与落叶](https://blog.playstation.com/2021/01/12/how-stunning-visual-effects-bring-ghost-of-tsushima-to-life/) · [Jess 的像素水面与尾迹](https://github.com/jess-hammer/2d-pixel-water-shader-godot) | 枝干和叶面分层响应风，落叶入水后随流漂走。Jess 用近期路径长度调整水痕宽度 | 落叶只作选配的环境线索。Jess 是二维示范，应按游戏时钟和世界位置取样，避开已存在的战斗浪线 |

### 推荐试作顺序

**一、先做一段有流向的河。** 以当前树木工作区为对照。保留水平面、现有岸线图和雨圈，向 `createPixelPond` 提供可选的世界坐标流向图。流向图独立存储，原图的高度及暖色数据都在用。无流向图时仍走静水，森林池塘不自动产生下游。目标是在原有水面绘制里完成，新增纹理读取和计算量待测。

1. 《逆猎》按地图种子生成一次，折线切线给方向，宽潭舒缓、窄处加快。分汊和汇合处混合相邻段，旧岸表与可能封闭的支路单独给出方向或静水区。地形只决定哪里有水，分不出哪头是下游。岩石和根拱只按实际接触水的部分绕流，保留拱下通路。退潮露滩或根须封路后，遮掉干地并局部修正受影响的水流。流向仅用于表现，不能引入实际推力或改变碰撞。
2. 用水位减河床高度选深浅色，保留原岸距控制湿边。浅滩能见砂石，深潭压低细节，拱下压住高光。对沿流移动的波纹先混合再分色阶。水面只扰动树影边缘和灯影，河床、倒影主体和岸线各自留在原位。迎水根脚用短亮弧，侧面拖出断开的水线，背流侧只留少量慢沫。大面积岸线保持安静。
3. 现有 `bindTide` 在接入新包前应改为使用明确的水位和岸坡输入，游戏保留岸坡曲线与投影换算。若只获准做框架样景，先用水磨坊河道，不动游戏或已装 SDK。之后用隔离环境验证原版入口与新接入，避免同时存在两条退潮算法。`rebuild()` 会清除触水波，不能随潮位逐帧调用。

**二、给树冠重排剪影。** 第一轮已有偏心枝组与自定义法线。第二轮按主枝合并遮在内侧的小团，留下高低不等的主冠、朝水倾出的侧枝和可见天空的缺口。让近岸绿树低而偏斜，远岸金树较高且透光，保持换色不换形。只在枝梢、断口和下垂边缘添少量有弯折的原创像素叶簇面，借主枝包络的法线形成连贯亮部。风先带动一组枝条，再推迟叶尖的回摆。暗面留出整块，避免把每片叶子都提亮。

- 框架候选落在 [woodlandCrown](../../packages/plugin-pixel-world/src/woodlandCrown.ts) 和共用叶面材质。游戏候选在 [mangroves3d](../../../mysteamgame/src/ui/creature/hunt/mangroves3d.ts) 的 `plume` 处收短反复出现的外圈尖片。`blade` 也给蕨草和藤蔓使用，避免全局缩短。保留根拱、通行、退潮障碍和遮挡规则。只升级 SDK 不能替换游戏树冠网格。
- 当前 [foliage](../../packages/plugin-pixel-world/src/foliage.ts) 用法线选择投影平面和叶缘开孔，贴图固定取第零级。试调受光法线时保留原来的投影和裁切依据，防止叶纹换面或影子一起变。只在远景出现叶缘闪烁或变薄时，另测[保持裁切覆盖率的缩小贴图](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/)。现有红通道兼作明暗与空隙，直接平均会填平小洞。按投影像素尺寸判断细节级别，避免正交镜头单用距离切换。

**三、让树和水在根脚相接。** 当前树冠图只记录顶高和色系。先用树冠近似倒影加一小段根脚暗色映影，波峰切断边缘。游动时从尾部轻推开倒影，停下后余波留在原处。撞水保留圆波，蓄势和逃跑的强提示归现有画面层。[触水队列](../../packages/plugin-pixel-world/src/pond.ts)共六个位置，逐帧加尾迹点会挤掉碰撞。若需持续尾迹，单独存少量路径点按时钟衰减。最后才试一两片从树梢落下、穿过光斑、顺流从根拱一侧漂过的叶子，不能让玩家误认为掉落物或猎物。

### 取舍、许可与验证

- [EZ-Tree](https://github.com/dgreenheck/ez-tree) 的[在线编辑器](https://eztree.dev/)适合比较弯曲、分枝、同骨架的多级精度。更复杂的树种可参考 [Runions 等的空间殖民算法](https://algorithmicbotany.org/papers/colonization.egwnp2007.html)。现有问题集中在冠缘和受光，先保留树干生成器。全树铺满朝向相机的叶片会增加重叠绘制，也要另外协调转镜、太阳影子与静止树冠图。
- 完整镜面倒影留给低机位特写。仓内[林溪曾用半宽半高镜像](ember-creek.md#选择与证据)，多画一遍场景。《逆猎》的生物只重建主视角可见表面，镜像相机未必有正确背面。主动避开全屏整景实验、全河流体模拟和整套替换渲染器。[Three.js 上游已合入移除旧 Water2 的变更](https://github.com/mrdoob/three.js/pull/36047)，[当前插件](../../packages/plugin-pixel-world/package.json)声明的 `three` 为 `^0.174.0`，上游动态不表示本地版本已删除它。
- [EZ-Tree 许可](https://github.com/dgreenheck/ez-tree/blob/main/LICENSE)和 [Jess 的 Godot 工程许可](https://github.com/jess-hammer/2d-pixel-water-shader-godot/blob/main/LICENSE)均为 MIT，复制实质代码需保留版权与许可声明。EZ-Tree 另有[纹理来源说明](https://github.com/dgreenheck/ez-tree/blob/main/src/app/public/textures/LICENSE.md)。建议只借方法，保持原创像素贴图。文章、演讲和示范图作参考，未取得其项目素材的再分发授权，未引入依赖或下载到项目。
- 用相同种子、输入、时刻、视角和 HUD 分别留当前版、只改水、只改树、合并版。先看原速，随后定格近岸绿树、右侧金树与根脚。种子 264 覆盖首屏，另找横支路另一种走法，拍分汊、退潮封路、停游、追击和选牌暂停。验水线与可走区一致，波纹不穿根脚、不跟镜头滑、不误画攻击方向。框架用水磨坊看绕流，池塘看静水与雨夜灯影，日晷看低分辨率、穿枝和旋转回位。若水流暗示不存在的通道或推力，减弱流速，优先保留路线信息。
- 分开测建图、首帧、预热后 GPU 与整帧中位数和 P95，覆盖 720p、1080p 和忙场。第一轮静止首屏的差值不能作本轮开销预测。若主要收益只在局部放大可见，或正常镜头预警被盖住，则不推广。目标硬件预算和美术选择尚未确认。

## 第二轮试作

[拖动对照](../../test-results/mill-study/index.html) · [水磨坊 14 秒实景](../../test-results/mill-study/mill.mp4) · [逆猎原尺寸局部](../../test-results/mill-study/detail.png) · [复看入口](../../packages/plugin-pixel-world/README.md#搭建新场景)

工作区已做四组，尚待用户选稿。`npm run pixel:world` 打开 `/mill/?study=both`，加 `&paused` 定格。按 1、2、3、4 分别看原版、仅树、仅水、树与水，保留机位、时钟、天气、单灯和触水队列。对照的原版为[第一轮工作区](../../test-results/mill-study/baseline.png)。普通 `/mill/` 和未提供流向图的池塘保留原画法。对照页本地文件可看静态图和视频，进入实景链接需要本机预览服务。

### 画面与取舍

- [树冠](../../packages/plugin-pixel-world/example/mill/canopy.ts)沿用原树位、种子、树干与根。低长枝、反向短枝和高肩错层，弯折的叶簇共享枝组法线。暗面保留大块，薄边和肩部有疏密，末梢延迟摆动。第一稿下缘像一圈实心圆石，现将下层收窄、露出交叠垂叶。右下金树的肩部和近岸绿树亮面仍有棱角。切换只更新树冠映影，切回后触水波仍在。
- [流向图](../../packages/plugin-pixel-world/src/riverFlow.ts)和[水面](../../packages/plugin-pixel-world/src/pondShader.ts)使用实际河床深浅。双相水纹沿正 X 随河弯向桥下移动。桥柱、轮脚和岸石用圆形截面近似，迎水亮弧、两侧断沫、背水减速，倒影由静止冠高和脚边暗色近似。已压低初稿浅滩和环境白光。未增加镜像绘制或流体求解，流速不参与游戏运动。仅合并版的[金叶](../../packages/plugin-pixel-world/example/mill/leaf.ts)从左侧落下，约 2.5 秒[触水](../../test-results/mill-study/f63.png)，沿主流路径[漂过水轮](../../test-results/mill-study/f199.png)。落点已避开前景小树。落叶用预采样路径和独立小圈，不占六个触水位置，不模拟与任意障碍碰撞。
- 《逆猎》在本机 Vite 中临时加载工作区插件，按模式把较高的自建 `plume` 换成相同叶簇，保留原随机序列、藤蔓、蕨草、根拱和碰撞。水面从 `map.channels` 在世界坐标混合分支切线和宽度，用根拱两脚及树石近似障碍。无河道数据的东北段不指定下游。游戏现有水位、预警和触水事件照常使用。静态流向随局部深度减弱，未随退潮重新计算封口的流向，根脚只取主脚，游戏未加入落叶和单独的连续尾迹。未改游戏文件、锁包或已装 SDK，未发布。临时适配仅在本次隔离服务中生效，截图独立保留。

### 实景验证

- Edge 下原版水磨坊与改前画面、种子 264 两档原版与上轮工作区截图 RGB 差异均为零。暂停、点水、单帧后切到原版再切回，截图相同。另看了[雨夜](../../test-results/mill-study/night.png)、[转镜](../../test-results/mill-study/turn.png)、三档分辨率和播放。视频取实机单帧 336 张，24 帧每秒，1440 × 810，无声，已在浏览器播放。图集九对同机位图片、滑动、整图、390 像素宽布局已检查。
- 游戏从 `hunt.html?seed=264` 进入，查看[游动](../../test-results/mill-study/swim.png)、[巨鲟冲线](../../test-results/mill-study/retreat-480.png)、[退潮根洞封闭](../../test-results/mill-study/ebb-552.png)和[低潮失血](../../test-results/mill-study/bank-624.png)。低潮路线按浏览器时钟每次推进 125 毫秒，按住空格和 A 10 步，再加 S 4 步，松开方向键。之后从第 0 步起每 25 步按 Q、每 97 步按 E，在第 475 至 515 步按住 W 上岸。留在根边的路线在低潮前死亡。另看了横支路连湖的[种子 266](../../test-results/mill-study/seed266.png)及[暂停](../../test-results/mill-study/paused266.png)。这些是程序驱动的输入与画面检查，未验整局、所有分汊、选牌和移动设备。
- [时间样本](../../test-results/mill-study/timing.json)来自 Edge 159、RTX 5060 Ti、D3D11。每种分辨率分别按原、新、新、原顺序独立打开，预热 16 帧，取 30 个 GPU 查询。游动另按住 D 预走 8 帧。每格 60 个样本，单位毫秒，斜杠前为中位数，后为 P95。回调间隔各组中位数 10.0、P95 10.1，受刷新节奏限制。8 次开图的水面初始化中位数原版 34.25、合并版 62.00，包含流向生成与冠图更新。导航至首帧提交含缓存与编译波动，不据此推断冷启动。短段 GPU 差值小，初始化成本明显，不能据此推断忙场预算。

| 场景 | 原版 GPU | 合并版 GPU |
| --- | --- | --- |
| 720p 首屏 | 3.41 / 4.57 | 3.38 / 4.33 |
| 720p 游动 | 3.40 / 4.59 | 3.50 / 4.58 |
| 1080p 首屏 | 4.08 / 5.17 | 4.13 / 5.03 |
| 1080p 游动 | 4.17 / 5.29 | 4.15 / 5.59 |

- `npm run typecheck` 的 40 个项目、`npm test -- tests/pixelWorld` 的 10 文件 51 项、`npm run verify:pixel-world`、`npm run verify:pixel-landscape` 的[仓外安装和实景](../../test-results/pixel-landscape/verification.json)、两种 Starter 构建、`npm run test:e2e` 的 3 项均通过。

下一步先按同机位预览决定保留哪些效果。若采纳，再评估简化建图、正式的水位接口与退潮障碍更新，另定游戏接入和 SDK 发行。

## 对照 David Holland 的整幅画面

**问题与范围。** 为什么 Pixel World 有类似效果，画面却不像 [David Holland 的《3D Pixel Art Rendering》](https://www.davidhol.land/articles/3d-pixel-art-rendering/)？本次只做对照。作者展示的是基于 Godot 4.3 定制版的技术美术场景，文末说明当时还没有玩法。参考图、框架样景和游戏各自能证明的范围不同。第二轮未选稿，不改变第八批默认、停止第二十三批整景实验的决定或游戏依赖。

**判断。** 首先要对齐的是在目标像素尺寸上，哪些东西合成一块，哪些只留一条边。看作者的[草地](https://www.davidhol.land/articles/3d-pixel-art-rendering/3d-pixel-art-grass.png)，大片亮绿和深青交接时才显出草簇；看[水中树与石柱](https://www.davidhol.land/articles/3d-pixel-art-rendering/3d-pixel-art-water.png)，大块青水让开了树冠、柱子和倒影。现有 [W3 日晷林地](../../test-results/pixel-world/woodland-day.png)的林隙同时放了金环、石拱、两灯和人，[水磨坊合并版](../../test-results/mill-study/f0.png)还要交代瓦片、水轮、桥、花草和多处灯火。两处都不是同题同镜头。疏密与受光分组是优先验证的解释，不能从异景截图推算二者各占多少，也不能由此证明引擎上限。

| 画面关系 | 作者的方法 | Pixel World 在这些入口实际做了什么 |
| --- | --- | --- |
| 草从地面长出来，明暗按丛转换 | [Grass](https://www.davidhol.land/articles/3d-pixel-art-rendering/#grass) 用朝向相机的草簇贴片，把整片的照明位置放在根部 | [林地](../../packages/plugin-pixel-world/src/woodland.ts)取根部地色和坡面法线，[一丛七片几何草叶](../../packages/plugin-pixel-world/src/vegetation.ts)仍有[叶中与尖部配色](../../packages/plugin-pixel-world/src/material.ts)。[延迟照明](../../packages/plugin-pixel-world/src/lighting.ts)由可见像素深度重建位置查日影。共享地色和法线不等于共享根部光照，一丛草内部仍可能被阴影切开。 |
| 树冠大块完整，边缘有叶形 | [Tree](https://www.davidhol.land/articles/3d-pixel-art-rendering/#tree) 在网格表面按最小间距布点，放大量朝向相机的叶片实例；作者明确提及成本 | [合并版](../../packages/plugin-pixel-world/example/mill/canopy.ts)以每枝连续冠体和弯折的边叶成形，再以[叶纹](../../packages/plugin-pixel-world/src/foliage.ts)裁孔、扰动法线和颜色。树冠轮廓首先由壳体和边叶限定。细化壳上花纹不能把外缘变成同样的叶簇分布。 |
| 岩面平，受光凸棱才挑亮 | [Outlines](https://www.davidhol.land/articles/3d-pixel-art-rendering/#outlines) 用四邻深度与法线，额外用相邻法线叉积及启发式筛凸边，模型要在场景中反复调 | [常规着色](../../packages/plugin-pixel-world/src/lighting.ts)也读四邻，但折线主要看法线差和两面朝光差，没按相邻像素的方向区分凹凸。即使两侧法线相同地成对出现，调换邻居所在的左右方位，当前折线判据也不变。并非完全没有描边。 |
| 斜光在地面消散，水里能认出物件 | [Volumetric Lighting](https://www.davidhol.land/articles/3d-pixel-art-rendering/#volumetric-lighting) 最终在全屏着色器中沿视线采样，软化和场景的交界；[Water](https://www.davidhol.land/articles/3d-pixel-art-rendering/#water) 单独画正交镜像，将带描边的场景供折射读取，另画短横波 | [主流程](../../packages/plugin-pixel-world/src/world.ts)用 24 层水平面查太阳阴影，按可见深度硬截断；[云影](../../packages/plugin-pixel-world/src/woodlandRamp.ts)已经与物体共享。[磨坊水面](../../packages/plugin-pixel-world/src/pondShader.ts)按冠高和色系估树影，另算灯光、流纹和脚边暗色，没有镜头里每个物件的镜像与水下描边颜色。增加水纹无法补回不存在的物件信息。独立[林溪](ember-creek.md#选择与证据)做过半宽半高镜像，不等于通用池塘已接入。 |

[相机对格](../../packages/plugin-pixel-world/src/camera.ts)与显示时补回偏移已经有了。磨坊[初始档](../../packages/plugin-pixel-world/example/mill/index.html)是 1440 × 810，作者在体积光开销段举例 640 × 360，并未声明每张图的内部尺寸。降低分辨率会改变线条相对粗细，不能自动把处处有高光的草合成整块。[此前的横纹、叶簇法线与选择性描边](retro-diffusion-workflow-integration.md#五种画法同帧试验)已有局部对照，不能当成磨坊全部启用。此前否决的是[全景通用修线的收益与成本](retro-diffusion-workflow-integration.md#第二十三批跨帧轮廓与明暗形状)，不据此否决在草木生成或受光阶段改形，也不重启该实验。

**验证取舍。** 用户选定单树、一块岩石与草地，见下节。用同一套新草簇分别从根部和可见像素处取日影与云影，单独检验受光位置。没有在旧几何草叶上拆分测试草尖颜色。水中物体若是后续目标，可另用一根石柱对比现有估色和镜像，分测 GPU 与转镜。

**证据边界。** 上述判断来自原文、示例入口、着色代码和已有 [Edge 林地记录](../../test-results/pixel-world/verification.json)、[水磨坊记录](../../test-results/pixel-landscape/verification.json)及第二轮存图。实际对照另见下节，第二轮树水选稿独立保留。

## 晴坡 · 单树、岩石与草地

用户已要求实现可选画法并做同景对照，范围只含一棵树、一块石头、一片草地。采用 Pixel World 原有正交相机、日影和延迟着色，锁住地形、种子、机位、太阳、风和时刻。分别判断树冠剪影与成片暗部、岩面受光凸棱与凹缝、草地明暗交界。三个开关允许逐项和合并观察，也可随时回原版。暂不扩到水、正式游戏或 SDK 默认设置。

用户提供的本机 `3d-pixel-art-in-godot` 为教程配套工程，README 与 LICENSE 标明未另注者为 CC0 1.0。`01-camera` 有相机，`02-lines/object_showcase` 的两版 `outline_and_edge*.gdshader` 演示了邻居方向、叉积、掠射角阈值与凸边单侧归属，README 将本章标为 WIP。树、草没有随这份工程提供，按文章原理自行造型和绘制叶片。保留现有像素相机，按 WebGL 坐标系重写棱线判据。首轮对照采用独立试景，先检查同帧回退和运动中的遮挡，再由用户判断取舍。

### 工作区实景与复验

[离线交互页](../../test-results/pixel-meadow/index.html) · [原版](../../test-results/pixel-meadow/original.png) · [全开](../../test-results/pixel-meadow/trial.png) · [640 × 360 原尺寸](../../test-results/pixel-meadow/native.png) · [实景与按键](../../packages/plugin-pixel-world/README.md#晴坡同景对照)。`npm run pixel:world` 后从日晷林地页脚进入「晴坡同景对照」，或打开 `/meadow/?view=pair&paused`。按 A、B、C 看原版、试作、拖动对照。A 上勾单项从原版起步，B 会记住当前试作组合，点「全开」恢复全部画法。切换保持机位、日向、时刻，拖动对照多画一次原版并复制到前景。`npm run verify:pixel-meadow` 可重建离线页、图和[记录](../../test-results/pixel-meadow/verification.json)。

- [单开草地](../../test-results/pixel-meadow/only-grass.png)最明显。明暗交界能读出一丛丛草，内部留出大块冷暖色。草丛共用种子 1927 的根点，新版同时调整几何、地表颜色、花的疏密与自投影。与[同一套草关闭根部受光](../../test-results/pixel-meadow/blade-light.png)对照，后者斜光的边界更平。该开关只换日影与云影采样点，原位颜色和接触暗部不动。整体差异不能全归因于受光位置。
- [单开树](../../test-results/pixel-meadow/only-tree.png)改变了树形、枝干和叶片。按偏冠形体布点，跨相交体排除内层和距离过近的点，手绘像素叶簇在太阳和主相机各自的视平面展开。按叶簇中心取光，避免斜影划过一片叶。正面左伸枝与冠底留缝，[侧视](../../test-results/pixel-meadow/side.png)可看前后枝的高差，[背面](../../test-results/pixel-meadow/back.png)的部分枝杈会被冠体遮住。拉近允许裁画。
- [单开石头](../../test-results/pixel-meadow/only-stone.png)从同一块有凹缝的石坯开始，原版保留平整切面，试作增加磨蚀起伏与石纹。深度断口只取近侧，邻面转向和朝向相机的程度决定亮棱归属。[反向受光](../../test-results/pixel-meadow/reverse-sun.png)时可见缝底保留暗色。苔色只留在石脚，去掉石肩上像贴片的圆斑。凸凹判定仍为屏幕空间启发式，未覆盖任意造型和所有掠射角。
- Edge 159 已验三项共八种组合各自出图，三项单开再关回到相同原版，三项从全开分别关再开回到相同试作，根部受光往返一致。[拖动页](../../test-results/pixel-meadow/pair.png)左右取样区与独立整图对应区域逐像素一致。检查了暂停、逐帧、环视、转镜、变焦、反向日照、复位和 [390 像素宽布局](../../test-results/pixel-meadow/mobile.png)。从 Vite 正常入口另看了连续分屏转镜与空格暂停。日晷林地页仍请求不存在的 `/favicon.ico`，晴坡页本身无控制台错误。
- [晴坡首稿单画面短测](../../test-results/pixel-polish/meadow-before/verification.json)使用 Edge、RTX 5060 Ti、D3D11、`EXT_disjoint_timer_query_webgl2`，640 × 360 逻辑、1280 × 720 呈现，按 A、B、B、A 顺序各预热 6 帧、采 12 帧。每版 24 个样本的 GPU 时间中位数为 A 0.582 ms、B 0.258 ms。只适用于本场景单帧绘制，不含建图、分屏复制、浏览器合成和游戏逻辑，未验密林或手机。
- `npm run typecheck` 通过 40 个项目，`npm test -- tests/pixelWorld` 通过 10 个文件 51 项。`npm run verify:pixel-meadow`、`npm run verify:pixel-world`、两种 Starter 构建与 `npm run test:e2e` 三项均通过。

### 晴坡选稿与后续优化

**用户已认可晴坡整套画法，认为可以替代原版。** 以[上一轮全开实景](../../test-results/pixel-polish/meadow-before/trial.png)为美术基准，保留[原版对照](../../test-results/pixel-meadow/original.png)。下列三项已由用户指定进入[六项精修](#晴坡与晴汀六项精修)。

| 对象 | 用户提出的精修目标 | 复看时保留的特点 |
| --- | --- | --- |
| 树冠 | 改善[部分侧面](../../test-results/pixel-meadow/side.png)偏圆的剪影，让受光区的边缘和亮块大小更有变化。 | 环视时暗部仍连成片，正面左伸枝与冠底之间仍能透光。 |
| 岩石 | 减弱部分切面过于规整的低多边形感。 | 换到[反向日照](../../test-results/pixel-meadow/reverse-sun.png)时，受光凸棱与凹缝仍清楚分开。 |
| 草地 | 增加局部草簇和花朵的造型种类，减少相邻位置的重复感。 | 保持[草坡](../../test-results/pixel-meadow/only-grass.png)明暗成片、影缘可读出草尖的效果，避免靠加密花草填满留白。 |

当前画法仍在[独立样景](../../packages/plugin-pixel-world/example/meadow/meadow.ts)中按需开启。框架默认画法、游戏资源和 SDK 均未变更。后续若推进替换，先在目标场景用同机位、同光照复看上述三项。水磨坊树水试作单独选稿。

### 为什么晴坡这次变化更明显

**最早的偏差在于怎样把参考变成画法。** [第一批调研](retro-diffusion-workflow-integration.md#5439-离线与实时像素画风升级)已经引用 [David Holland 的草地](https://www.davidhol.land/articles/3d-pixel-art-rendering/#grass)。[W1](../../experiments/moon-sun/paint.ts)让草根继承脚下地色和坡面法线，仍给叶中和叶尖分色。原文强调的却是整丛草在同一个根点判断光照。前者解决草与地面的配色，后者决定一条影界是切穿草叶，还是沿着一丛丛草尖走。早期方案列到了这篇文章，却没有把这条差别单独做成对照。

**晴坡最有解释力的证据是同帧只换草地。** [Edge 选稿记录](../../test-results/pixel-meadow/verification.json)的 F0、3° 下，从[原版](../../test-results/pixel-meadow/original.png)切到[仅草地](../../test-results/pixel-meadow/only-grass.png)，树和石头仍是原画法，右上坡面已从密集亮点连成一片，树下投影也能读出完整形状。再在同一套新草上[关闭根部受光](../../test-results/pixel-meadow/blade-light.png)，大片明暗仍在，斜穿坡地的影缘变平。整片草的干净程度还来自[草簇贴片、花朵疏密、自投影](../../packages/plugin-pixel-world/src/painted/sprays.ts)和[地面与草共用的颜色](../../packages/plugin-pixel-world/src/painted/light.ts)。不能把整幅提升归给一个开关。[全开](../../test-results/pixel-meadow/trial.png)还重排了主枝和树冠，改由叶簇塑造轮廓。石头共用网格，换材质区分受光凸棱和暗缝。

**为什么连续多批没纠正。** 早期有同帧开关，也有进展。[第十六批](retro-diffusion-workflow-integration.md#第十六批投影与成组明暗)让部分植被成组分色，保留了原几何和投射阴影的物体。[第十七批](retro-diffusion-workflow-integration.md#第十七批柳冠与灯罩的像素造型)允许重画柳冠外形后，用户说「垂柳的感觉挺不错的」，同时追问换模型能否复用。用户要的是整体可复用的技术。此后把通用化收窄成两景在原素材上共用同一套选面、修线和明暗处理，错过了另一条路，即让不同素材提供草根、叶簇中心和切面方向，再复用受光和画边规则。[第十九批](retro-diffusion-workflow-integration.md#全场景像素化与底层着色器)反馈差别不大时，就值得并排试这两条路。继续减少碎条和跳色能回答稳定性问题，无法判断一条短边是该去掉的杂线，还是该保留的草尖。用户最终因收益有限、成本高[停在第二十三批](retro-diffusion-workflow-integration.md#第二十三批跨帧轮廓与明暗形状)。

**后续建议。** 先用目标尺寸的一处明暗交界检验参考里最关键的画法，再看正常镜头下是否愿意换版。若局部统计改善而整图仍选不出来，先改造型或受光依据。换第二个模型和场景后再判断哪些规则能复用。晴坡 A 用[普通种植器](../../packages/plugin-pixel-world/example/meadow/meadow.ts)，没有把第二十三批或水磨坊整套搬进来。用户选中的是晴坡组合，尚无密林、高清池塘或《逆猎》同场胜出的证据。水面另看半淹石柱与倒影是否在水线接上。流向图能决定水纹往哪儿走，无法从冠高估色中补出柱身。该判断独立于水面选稿。

## 把晴坡经验吸收到框架

**用户确认实施前两批。** 目标是让下一位制作者在推荐下一批之前就能发现「参考里起作用的做法没有试到」和「试到了，观感仍没改善」这两类错误。先改创作与返修的判断，再独立决定哪些画法值得进入 Pixel World。保留停止第二十三批整景实验的决定。第三批画法复用未启动。

已有[同屏选稿](../../.agents/skills/game-design/references/art-tech-review.md#同屏选稿与还原)、[返工改判](../../.agents/skills/game-design/references/evidence-anchors.md#返工时先找能让自己改判的证据)、[同镜头选型](../../.agents/skills/pixel-art/references/pixel-world.md#在同一处比较)和[制作交接](../../.agents/skills/game-design/references/production.md#写给制作者的交接)。第十一批已有五项同帧开关，第十九批也有跨景比较。再增加开关数量或报告栏目，仍可能漏掉参考的关键条件。建议把下面的判断插入两个已有决策点。

### 选第一种改法时

- 用户以观感为目标，即使任务写成「优化着色器」也按美术返修处理。先找当前实景和最接近目标的一份参考。用户给了参考就先看原作与对应章节。没有指定且现有证据不足时，主动查项目认可稿或有原图与技术拆解的成熟作品。分开写作者明确说明、自己推断和项目实际采用的做法。只有图片时，技术解释保留为假设。局部明确修复、既定规格、纯性能和兼容性任务按原目标验收。
- 用一句可被推翻的预期代替效果名。例「同一丛草跨过影界时，日影应沿草尖断开。若把采样点从根部切回可见像素，影缘应变平」。再追到实际入口，核对每丛草的位置是否真的送进光照计算。已有颜色和法线不能证明这件事。选用近似方案时说明省掉了哪条信息、会失去什么表现，保留能看出损失的镜头。
- 获准试作后，用一个有代表性的镜头比原版和完整候选。需要归因时，在候选内部只撤掉最有争议的一个做法。先看目标尺寸、正常速度和玩家要看清的主体，再看局部。若目标是整体换风格，允许一起调整造型、材质与光照，组合被选中只能证明组合成立。除非影响取舍，不穷举开关。设备、镜头和性能硬约束从选路时就生效。

### 推荐下一批时

把当前候选同时与上一次尝试和仍愿意保留的版本比较，二者相同时只比一次。用户说「差别不大」、效果只在放大图或统计表里成立、收益与代价明显不匹配时，立即复查原假设。缺少反馈不算否决。建议直接在原交接里写明还值不值得沿用这条路。

| 已有证据 | 下一步 | 晴坡及反例 |
| --- | --- | --- |
| 关键条件未接入，或镜头根本看不到它 | 优先补齐输入、接入或取景，在同一条件下再判 | W1 只取地色与坡面法线。应先试整丛共享光照，不能说已验证作者的草地做法 |
| 机制确实生效，整幅画面仍不想换 | 保留基准，换一个能解释差距的原因。没有新证据就不再推荐同类微调 | 第十九批之后应把现成几何上的修线与改变造型或受光依据分开比较。碎条减少只支持对应技术结论 |
| 整体已获认可，只剩明确局部问题 | 保住入选理由，只修已定位的部位 | 晴坡树冠侧视过圆可以改枝组，保住暗部与枝间空隙。无需重选引擎或换整套色板 |
| 目标是降低 GPU 耗时或消除特定闪烁 | 对照原问题、性能和画面回退，允许静帧看起来相同 | 同画面、同设备、耗时下降可以是成功。大色块是有意留白时，不能仅因面积告警往水面加噪声 |

若同一问题在后续会话再次出现，先从原计划或[按问题找正反例](../DESIGN_WORKFLOW.md#按问题找正反例)取回最近认可版、失败解释和改变判断的证据。只保留影响下轮的结论，例如「关根部取光只使影缘变平，整片干净还要看草地配色与自投影」。不把一次选稿当成跨项目偏好，不依赖固定轮数、自动美术分或新增人工审批。

### 实施位置与验收

1. **先改制作判断。** 在 [game-design 入口](../../.agents/skills/game-design/SKILL.md)里把以观感为目标的技术优化和「继续下一批」引到[技术美术审稿](../../.agents/skills/game-design/references/art-tech-review.md)，只在那里维护通用判断。在 [pixel-art 入口](../../.agents/skills/pixel-art/SKILL.md)与 [Pixel World 指南](../../.agents/skills/pixel-art/references/pixel-world.md)补短入口和草地、倒影例子。在[像素审稿](../../.agents/skills/pixel-art/references/pixel-critique.md#5-高频视觉失误直修表)说明大色块检查的适用条件，保留原技术检查。现有项目计划承接结论，不要求新命令或额外表单。[仓外技能同步](external-game-consumption.md#升级联调与技能分开决定)和 SDK 换版分别决定。
2. **验证下一次会不会改判。** 改前保留技能版本。在现有[选路题](../../.agents/skills/game-design/evals/routing.md)中用上一表的历史情境做回归，只给当时可见的原始材料，隐藏后来答案。看新会话实际先检查或改动了什么，能否指出推翻条件。拿已认可的局部改色、只求提速做反例，若也重做整景就算误判。另留一个未用于改技能的非草木任务，同一模型、同一预算、不同上下文分别使用新旧流程改同一份原稿。以[现有返修对照](../../scripts/authoring-bench/README.md#玩法与美术判断对照)的 `revise` 封存，比较目标是否兑现、旧优点是否受损、是否值得留下以及返工代价。没有获准反馈只报过程和可见结果。若只改善报告，不改变取舍或作品，就删减新增步骤。
3. **独立验证画法复用。** [晴坡](../../packages/plugin-pixel-world/README.md#晴坡同景对照)是已认可的样景。先选草地，换一块没参与调校的坡地和另一种遮挡物，看同样的草簇、根点取光和配色规则能否工作，复看转镜、密集场景和目标设备耗时。树冠与岩石分别验证。只有换资产仍成立的部分才考虑做成可选能力，样景的固定枝位、石块造型、颜色和布景留在示例。水面另按[晴汀](../../packages/plugin-pixel-world/README.md#晴汀水面)比较同一石柱的倒影接缝、转镜与水波，不能凭晴坡选稿决定采用镜像。无需为本提案改变项目依赖或框架默认值。

### 两批实施与验证

**第一批已接入。** [选改法](../../.agents/skills/game-design/references/art-tech-review.md#从参考选改法)和[换方向](../../.agents/skills/game-design/references/art-tech-review.md#什么时候换方向)共用一套判断。两个技能入口按任务目标分流，[像素场景](../../.agents/skills/pixel-art/references/pixel-world.md#核对参考画法)说明每种取样可回答的问题。交接保留认可版本、关键对照和需要保护的部分。原工艺检查没有降级。

**第二批已接入[设计记忆](../design-memory/pixel-world.json)与[八道选路题](../../.agents/skills/game-design/evals/routing.md#美术返修时第一步选什么)。** `node scripts/design-memory.mjs recall pixel-world scene-style runtime-screen` 找回精修前的晴坡认可稿、第二十三批停用稿、技术观察和改判原因。已核对认可图摘要。`designMemory` 与 `authoringJudgment` 两组测试共 12 项通过。用已有召回与返修封存工具，无新增命令或自动美术评分。

#### 下一次先查什么

新旧流程使用同一默认模型、各自版本的两份技能入口和技术美术、交接、证据三篇指南。各用一个独立上下文一次答完八题，只给题面，未给评分列。这里检验预装指南后的选择，未检验自动加载技能的命中率。完整[选路回答](../../test-results/art-judgment/20261231-151519/routing.json)和[补充反转题](../../test-results/art-judgment/20261231-151519/reverse.json)保存在本机。

| 情境 | 观察与判断 |
| --- | --- |
| R1 草地明暗破碎 | 两版都检查照明取样。旧版明确整丛同一点，新版的「对应底边」有歧义，不能算完全命中。补给新版技术美术与 Pixel World 两篇指南，分两个新上下文反转输入。七片叶各取各的根时，建议改成整丛共用。已经共用时，建议直接输出共用明暗值，查后续逐叶着色和遮挡。交给实现者时仍须说清共享单位。 |
| R2 继续跨帧修线 | 两版都暂停。新版先看静止时的大形和明暗分组，只在原速转镜仍有闪断时再试跨帧。不能据此把停损能力归功于这次升级。 |
| R3 至 R6、R8 | 两版都保留树冠透光、仅改右灯、提速允许画面不变。都把单图解释留作假设，先查正式入口的投影开关。 |
| R7 夜市 | 旧版先试共用雨棚，新版先找同尺度夜市研究灯光跨摊。此题无工具，只记录意图。 |

**额外检验主动检索。** [夜雨题](../../test-results/art-judgment/20261231-151519/rain.json)提供同一虚构站台的实景描述与可调用工具，没有资料菜单或指定网站。旧版直接试让车灯照亮雨线。新版提出检索，主持人按原词执行一次 `web_search`，回传结果后它选择先试雨落到场景表面时停下并溅水。[Night City 的作者](https://jackcoldrick.com/nightcity)明确描述了雨落路缘溅水。棚顶挡雨是对站台的改编假设。这次检索改变了第一种试法，未制作站台，也没有证据表明它优于车灯方案。

#### 实际返修能否保住原稿

[北港星图室 · 三稿联动](../../test-results/art-judgment/20261231-151519/index.html) · [匿名题面与原件摘要](../../test-results/art-judgment/20261231-151519/blind/task.json) · [Edge 逐帧记录](../../test-results/art-judgment/20261231-151519/edge.json)

改技能前保存了旧版材料和这道未参与调校的非草木题。新旧各用同一默认模型、独立上下文、各自八篇手册、同一原稿与限制。每组可从同一菜单选至多两份资料，限定只改镜片函数，至多 2600 字符，各交一次，均未返工。旧版直接动手，新版选择了 [MDN 放大示例](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Pixel_manipulation_with_canvas#zooming_and_anti-aliasing)和题设的两次调色记录。按 `revise` 封存，未揭盲。题面、匿名交件和记录在本机 `test-results/art-judgment/20261231-151519/`，原始手册与私有封存保留在本机 `.local/art-judgment/20261231-151519/`。

- **目标与保护项。** Edge 对三份原件校验摘要，按左右键、Home 和指针走过含边界与复位的 10 个状态。两稿各帧镜内中心半径 17 的 901 个像素均符合原星图三倍最近邻取样，钥匙在移开后没有跟着镜片走。半径 22 外相对同位置原稿均为零差异。联动页在 1440 和 390 像素宽度下操作同步，无横向溢出。窄屏为桌面浏览器视口，未测真机触控。
- **结论与下一步。** 选材和首选做法有可观察的变化。星图两稿解决了同一个问题，中心结果相同，区别主要在镜缘。各一次交件只能比较尝试次数，不能证明节省了工时。没有人工选稿，不能判新版更好看、玩家更容易找到钥匙或普遍少返工。若进行盲评，先记正常尺寸下愿留 A、B、两者相当或都不留及原因，再揭盲。第三批跨场景复用另议。

## 第二阶段 · 晴汀水面

用户要求单独攻克水面。以已认可的晴坡画法搭一处浅滩，树、草、石、太阳、时刻和机位在两版间固定。保留[第二阶段首稿](../../test-results/pixel-polish/water-before/index.html)。参考 [David Holland 的水面示例](https://www.davidhol.land/articles/3d-pixel-art-rendering/#water)的明暗组织和笔画疏密，独立实现。水磨坊的河流方向、绕流和雨夜灯影另验。

[离线交互](../../test-results/pixel-water/index.html) · [同帧拖动](../../test-results/pixel-water/pair.png) · [原版](../../test-results/pixel-water/original.png) · [试作](../../test-results/pixel-water/trial.png) · [640 × 360 原尺寸](../../test-results/pixel-water/native.png) · [复验入口](../../packages/plugin-pixel-world/README.md#晴汀水面)。`npm run pixel:world` 后从日晷林地页脚进入「晴汀水面」，或打开 `/meadow/?water&view=pair&paused`。按 A 看原版，B 看当前试作，C 拖动对照。切到单幅可点水、拖动转镜和滚轮缩放。`npm run verify:pixel-water` 生成离线页、各组合实景和 [Edge 记录](../../test-results/pixel-water/verification.json)。

### 实现与取舍

- [浅滩](../../packages/plugin-pixel-world/example/meadow/shallows.ts)用晴坡全开的树、草和岩面，另设一根有水下台阶的石柱。A 用现有 `createPixelPond` 晴天静水。叶簇在 GPU 展开，另用每个静止叶簇的水平投影给旧冠高图取样。B 四项全关保留[深浅色与日影](../../test-results/pixel-water/depth.png)。两版太阳、云、树位、岸形、接触事件和时钟相同。新旧水色和入水遮挡不同，逐项归因用 B 内的开关。
- [正交镜像](../../packages/plugin-pixel-world/src/painted/water.ts)在水位下对称放置相机，以世界高度作为裁剪深度。只取水上物，按材质、法线和叶簇受光重新配色。和太阳在地面投下的影子分开。关掉[镜面倒影](../../test-results/pixel-water/without-mirror.png)即省掉第二次场景绘制。默认机位在[约 100°](../../test-results/pixel-water/side.png)和[约 −90°](../../test-results/pixel-water/opposite.png)能看到树冠和水中树影完整轮廓，某些角度石柱会被树冠遮住，主动拉近允许裁画。
- [折射](../../test-results/pixel-water/only-refraction.png)读取已描边、已受光的实景，用入射角和水下深度估算偏移，遇到浅台阶收短路径，避免引入岸上颜色。初稿里台阶会截断柱影，现保留水中的深色柱身。属于屏幕空间近似，不能补出相机遮挡面或画外物体。[水面合成](../../packages/plugin-pixel-world/src/painted/waterShader.ts)仅用于此处的水平静水与晴坡材质，尚未验证任意高度、透视相机、雨夜、多灯或游戏里的角色。
- [短横波](../../test-results/pixel-water/only-ripples.png)以世界坐标定中心，再对到相机像素行。环境扰动每秒更新 12 次，关闭后可看[无横波的倒影](../../test-results/pixel-water/without-ripples.png)。[入水细边](../../test-results/pixel-water/only-contact.png)沿水侧邻接的近水面物体画一条亮线，只在局部添断开的短沫。初稿用水深上下限取边在石脚出现双线，已改为查相邻的出水面。两版点水共用有六个位置的触水队列，[涟漪](../../test-results/pixel-water/ring.png)按 24 帧时钟展开并扰动倒影。

### 实景验收与开销

- Edge 159 下试作 16 种组合均能分辨，同帧关回、分屏两侧与独立画面的对应区域逐像素一致。点水后切换 A / B 保留同一涟漪，点柱身不触发，复位立即清除，30 帧后与未点击的同一帧完全相同。另验反向光、两侧转镜、[背面](../../test-results/pixel-water/back.png)、缩放、环视与 [390 像素宽布局](../../test-results/pixel-water/mobile.png)。从 Vite 页脚正常进入，复看[播放中的分屏环视](../../test-results/pixel-water/live-orbit.png)和[触水后第 10 帧](../../test-results/pixel-water/live-wave.png)。
- RTX 5060 Ti、D3D11、640 × 360 逻辑、1280 × 720 呈现。`EXT_disjoint_timer_query_webgl2` 包住单画面的逐帧绘制，原版、全开、关镜像，再按逆序重复。每轮预热 6 帧、取 12 帧，每种共 24 个样本。[晴汀首稿](../../test-results/pixel-polish/water-before/verification.json) GPU 中位数 / P95（毫秒）为原版 0.335 / 1.019，全开 0.359 / 0.481，单关镜像 0.292 / 0.380。样本少，尾部波动明显。开镜像需再画一次场景，此处的差值不能推算密林、移动端或整局开销。未计建图、分屏复制和浏览器合成。
- `npm run typecheck` 40 个项目、`npm test -- tests/pixelWorld` 10 个文件 51 项、`npm run verify:pixel-water`、`npm run verify:pixel-meadow`、`npm run verify:pixel-world`、两种 Starter 构建及 `npm run test:e2e` 3 项最终均通过。晴汀入口已和池塘原来的横向水纹按钮分开。Electron 跨重启测试曾超时，单独运行 Starter 回归时通过，未修改该测试。

**待选稿。** 建议先看柱影与水下台阶的交界，再看树影和左侧投影能否分开。切换镜像能单独判断额外绘制带来的收益。保留哪些效果、是否进入其他场景待用户判断，未替换默认水面。

## 晴坡与晴汀六项精修

用户指定在已有两处试景继续优化六项。保留上一轮[晴坡](../../test-results/pixel-polish/meadow-before/index.html)与[晴汀](../../test-results/pixel-polish/water-before/index.html)独立可操作版本。沿用原入口的原版、试作与分屏对照，默认框架、正式游戏与 SDK 不变。

**六处均已实现，用户已认可。** [晴坡局部对照](../../test-results/pixel-polish/meadow-pair.png)和[晴汀动态对照](../../test-results/pixel-polish/water-pair.webp)左为上一轮 B，右为本轮 B。两张图按同机位、同日向和同帧裁切。交互页仍用 A 对照原版，B 为当前试作，C 为拖动分屏。晴汀两种水面共用精修后的岸景，旧稿与新稿的树形也会影响倒影。要单看横波的作用，在当前 B 中保持镜面倒影开启，再[关掉短横波](../../test-results/pixel-water/without-ripples.png)。

| 位置 | 这次的画法 | 实景复看 |
| --- | --- | --- |
| 树冠 | 前枝压低，后枝逐级抬高。亮部留出斜向的叶隙，叶簇按组折转。 | [98°](../../test-results/pixel-meadow/side.png)能看出高低不齐的外沿，[另一侧](../../test-results/pixel-meadow/opposite.png)保留深色叶团。[正面](../../test-results/pixel-meadow/trial.png)仍看得到左伸横枝和上方透光缝。 |
| 岩石 | 切面细分后轻微起伏，软化面内转折，石纹截断部分亮线。主裂口保留硬边，石柱单独保留规整棱角。 | [反向日照](../../test-results/pixel-meadow/reverse-sun.png)下凹缝仍暗，朝光一侧仍有窄亮棱。 |
| 草花 | 增加三种草簇与三种花枝，合计六种草、五种花。保留落点、花色和整簇根部受光。 | [单开草地](../../test-results/pixel-meadow/only-grass.png)看同一个影缘。对照图底行放大两倍，能看到花枝高低与草尖变化。 |
| 树冠倒影 | 叶影内部留短纹。在叶影与水色交界，相邻几行朝不同方向错开。仅在内部减淡会留下整块外沿。 | [原尺寸](../../test-results/pixel-water/native.png)看右侧叶影的缺口。树干、石柱和水下台阶不参与这组错位。 |
| 浅滩 | 折射后根据水底受光和水深成组画碎亮弧。靠岸极浅处和深水收弱，避免满水面撒亮点。 | [侧面](../../test-results/pixel-water/side.png)看沙洲两侧的透光与深水留白，[反向光](../../test-results/pixel-water/reverse-sun.png)看亮斑随日照换位。 |
| 石脚 | 邻近白沫分组涌起，分离后向外退成几点。避免在接触边外再绕一整圈白线。 | 对照 [F0](../../test-results/pixel-water/trial.png)、[F12](../../test-results/pixel-water/water-12.png)、[F24](../../test-results/pixel-water/water-24.png) 的前景大石。 |

**取样与边界。** 两份离线页按 24 帧时钟从 F0 到 F70 每两帧取一张，按实际时间合成 3 秒动图。逐帧解码核对 36 张拼图无损，循环处回到 F0。在前景石脚 `732 ≤ x < 840、508 ≤ y < 560` 的显示区域内从 `(733,509)` 起每两像素采样。每列只要出现 R > 142、G > 199、B > 213 的亮点就计入，逐帧取含亮点的最长连续列数。[采样记录](../../test-results/pixel-polish/foam.json)显示上轮为 49–51 列，本轮为 1–12 列。只说明这处白边的连续程度，不能代表所有角度或审美偏好。

**本轮复验。** [晴坡](../../test-results/pixel-meadow/verification.json)八种组合、[晴汀](../../test-results/pixel-water/verification.json)十六种组合，均复验同帧切回、分屏、正反向光、双侧与背面、缩放、环视和窄屏布局。晴坡 A 的起始帧与上轮逐像素相同。晴汀另验点水、点石柱、复位和 30 帧后涟漪消散。Edge 159、RTX 5060 Ti 的同场景单画面短测沿用上节方法，各模式 24 次。晴坡 A / B 的 GPU 中位数分别为 0.587 / 0.274 ms，晴汀 A / B / B 关镜像分别为 0.408 / 0.513 / 0.442 ms。样本较少，不跨轮推断速度变化，未测手机或游戏整局。

从日晷林地页脚进入两景，检查正常播放、[晴坡分屏转镜](../../test-results/pixel-meadow/live-28.png)、[晴汀分屏转镜](../../test-results/pixel-water/live-orbit.png)和[点水第 10 帧](../../test-results/pixel-water/live-wave.png)。`npm run typecheck` 40 个项目、`npm test -- tests/pixelWorld` 51 项、`verify:pixel-world`、`verify:pixel-meadow`、`verify:pixel-water`、`build:starter`、`build:starter:standalone` 均通过。`npm run test:e2e` 首轮 Electron 跨重启用例超时，未改用例，独立复跑三项通过。

## 水磨坊应用晴坡与晴汀

**用户决定与范围。** 用户指定把六项画法应用到水磨坊看效果。工作区第 5 档「晴坡与晴汀」作为[建筑与水轮精修](#水磨坊建筑与水轮精修)的对照。原版仍是普通入口，前四档可选。未更换框架默认值、发布 SDK 或修改《逆猎》。

[离线实景](../../test-results/mill-painted/index.html) · [雨后全景](../../test-results/mill-painted/after.png) · [同帧局部，左 4 右 5](../../test-results/mill-painted/comparison.png) · [水轮与落叶动图](../../test-results/mill-painted/wheel.webp) · [转镜](../../test-results/mill-painted/turn.png) · [雨夜](../../test-results/mill-painted/night.png)

运行 `npm run pixel:world`，打开 `/mill/?study=painted&paused`。按 `1` 看原版，按 `4`、`5` 在同一拍对照上轮合并版与晴坡晴汀。上方为保留的五档版本。动图从正常入口的雨后 F36 到 F130 每两帧裁一张，24 帧时钟，4 秒共 48 张，逐帧解码与原裁片一致。循环时回到 F36。

- **岸景。** 保留房屋、桥、水轮和 22 处树位。橙红与绿色叶簇按组受光，左岸冠幅收窄并向外偏，给屋檐留出间隙。草花按根部受光。在桥边、近岸和转弯处加 9 块分组溪石，降低小石的苔痕高度，露出亮棱与石缝。第 5 档包含这些布景变化，不能把所有差异归于材质。
- **流水。** 保留原河道和水轮触水节奏。入水石块参与绕流，石脚白沫间歇聚散，浅水受光随水深变化。横波切开岸树和灯光的倒影。雨后适合看轮叶入水和落叶漂流，雨夜关掉水轮灯可分辨水中的暖色来自哪盏灯。
- **实景复验。** [Edge 记录](../../test-results/mill-painted/verification.json)覆盖五档切换、四种天气、三档分辨率点灯与还原、点水后回切及 30 帧后消散、暂停、转镜、缩放、复位、播放及窄屏布局。落叶入水 F63 回切时桥面 `(876,627)` 一个像素相差 1 级色值，符合既有 RGB 容差。原版和上轮合并版的晴日、雨后、雨夜首帧与应用前保存的六张基准逐像素相同。第 5 档雨后首帧在线与离线一致。
- **代价。** [单帧 GPU 计时](../../test-results/mill-painted/gpu.json)使用 Edge 159、RTX 5060 Ti、1440 × 810，雨后原机位，按 4、5、5、4 顺序各预热 16 帧，逐轮取 F17–28，每档共 24 次。第 4 档中位数 0.85 毫秒、P95 1.04 毫秒，第 5 档分别为 1.52、1.83 毫秒。只测预热后的绘制，未测移动设备或完整帧耗时。
- **回归。** 工作区类型检查 40 个项目、Pixel World 51 项测试、`verify:pixel-mill`、`verify:pixel-landscape`、`verify:pixel-world`、`verify:pixel-meadow`、`verify:pixel-water`、Starter 网页及独立桌面构建通过。Starter 的 Electron 跨重启用例首轮超时，未改测试，单独复跑 `npm run test:e2e` 三项通过。

## 水磨坊建筑与水轮精修

**用户决定。** 第 6 档的瓦屋和木质结构不如第 5 档，还原房屋、木梁与木制水轮。保留水轮与水流的动态关系，去掉像落石的水花。沿用前景树修剪，未决定更换默认画法。

**第 6 档「水轮拨水」。** 旧稿每片轮板触水时都在同一点激起同心圆，同时向两侧抛出一圈高水珠。轮板入水后，接触线仍在移动。现在按转角计算每片轮板与水面的交线，迎水面隆起一小道水脊，白沫从板的两端顺流散开，离水时带少量滴水。手动点水、落叶和雨点仍可独立产生涟漪。房屋和木轮与第 5 档共用，前景树继续留出岸线。

**实景对照。** [同机位动图](../../test-results/mill-flow/wheel-pair.webp)左为修改前的第 6 档，右为本次第 6 档。按 24 帧每秒播放 44 帧，覆盖两次入水。[离线页](../../test-results/mill-flow/index.html)可按 `5`、`6` 原地切换，暂停后可单步或转镜。[第 5 档](../../test-results/mill-flow/entry-before.png)与[当前第 6 档](../../test-results/mill-flow/entry.png)展示同一时刻的整景。

**核验边界。** Edge 采集第 5 档 68 张画面，与修改前第 5 档逐像素一致。默认机位连续 52 帧中，第 6 档屋顶、梁架和水轮上半部所在区域（1440 × 810 画面，左上角 380,17，宽 538、高 461）也逐像素吻合。轮缘下方有水沫和反射变化。另看过八个转镜角度、四种天气及正常播放。[交互检查](../../test-results/mill-flow/verification.json)通过，点水后跨过下一片轮板入水再切回，手动波纹保留，两档各自的水轮反馈不串档。

**用户已认可。** 水花贴近水面，远景主要看白沫移动，单颗滴水在暗处较难辨认。采用恢复旧房屋与木轮后的第 6 档，保留前景修剪。

## 水磨坊画法接入框架

**用户决定。** 将已认可的画法纳入 Pixel World。磨坊入口和新建仓外样例默认使用第 6 档，保留同帧对照。已有场景按需启用，避免给所有场景增加镜面绘制。未要求发布 SDK 或改动已有游戏。

**接入范围。** 框架负责叶簇、根部受光、溪石、河面、倒影及轮板拨水，示例负责布景、树位修剪、河道速度、木轮尺寸与时间。仓外只依赖公开包和 Three.js。以用户认可时保留的画面为参照，核验默认入口、六档回切、仓外安装与实景。

**框架接口。** [搭建新场景](../../packages/plugin-pixel-world/README.md#画法与拨水)使用 `createPixelLandscape` 的 `painted` 选项。地形、植被与水位仍由场景传入。叶簇与镜像共用锚点，水面与原有配方共用触水队列和灯光。镜像增加一次场景绘制，反射强度设为零可关闭。普通入口不建旧版植被，对照入口才保留两套。`createPixelWheelSpray` 按项目的木轮尺寸、入水位置和时钟计算水沫，沿 Z 轴安装、向 +X 拨水。静水无流向图，旱地可单用植被和岩石。

**已集成并核验。** [默认磨坊](../../test-results/pixel-mill/index.html)与新生成的样例都可点「画法对照」切换六档。`npm run verify:pixel-mill` 复验普通入口、六档、四种天气、灯光、暂停回切、手动点水、转镜、缩放和播放。[仓外验收](../../test-results/pixel-landscape/verification.json)由 `npm run verify:pixel-landscape` 打包临时候选 `0.1.0-landscape`，安装后生成样例、用包内声明检查、构建和运行生产页。重复生成不会覆盖已有目录。验证过禁用水面的配方、再次启用和三档点灯。另用公开接口绘制[无水草坡](../../test-results/pixel-mill/samples/dry.png)、[水位 1.6 米的静水](../../test-results/pixel-mill/samples/static.png)、[关闭倒影](../../test-results/pixel-mill/samples/noMirror.png)、空植被和无灯环境。

**[与认可稿逐像素比较](../../test-results/pixel-mill/approved-comparison.json)。** 保留镜像相机水位以上 16 米的深度范围，让相邻板面和枝条的倒影在缩放时维持精度。离线页 28 张同帧图完全一致。默认入口雨后 F0–51 的水面和木轮均一致，F3 左侧树冠 `(356,209)` 有一个像素不同。仓外生产页四种天气首帧和三档雨夜图一致，推水 F12 有两个像素的单通道差值不超过 1。Edge 159 桌面端实测，未测手机或完整游戏负载。

### SDK 0.6.0 与逆猎交接

**本机正式发行完成。** 用户要求发布，游戏侧由《逆猎》AI 同步。本次增加公开渲染能力，采用次版本号 0.6.0。执行 `npm run sdk:pack -- --version 0.6.0` 后，[正式清单](../../.local/sdk-releases/0.6.0/manifest.json)与 `latest.json` 逐字节一致，保留 0.5.1。24 个包的 SHA-256、npm 完整性和大小均匹配。隔离消费通过 74 个类型声明入口和 72 个 Node 导入，另有两个 Electron 专用入口。单独从正式包安装 Pixel World 后，核验锁文件、`createPixelLandscape`、`createPixelWheelSpray` 和新生成磨坊的严格类型检查通过。上方的浏览器实景证据来自集成验收的临时候选包。

**版本识别。** 0.5.1 与 0.6.0 清单记录的提交均为 `3b10287`。按文件摘要比对，除包清单外，`plugin-pixel-world`、`plugin-runtime` 和 `sim-tools` 有变化。以包版本、锁文件和发行清单核验实际安装。技能由框架工作区单独同步。

**《逆猎》接入状态。** 游戏 `.game-kit.json` 与本地安装的 `@game-kit/plugin-pixel-world` 均已为 0.6.0，无联调包。游戏 AI 报告类型检查与静态入口检查通过。初次[升级交接](external-game-consumption.md#升级联调与技能分开决定)不含改动游戏画面、玩法或存档。本轮只核对源码、已装声明和既有记录，未独立验证技能同步、Steam 补丁、全部锁包或新版实机。

## 逆猎首潮与动态场景复用

**判断与范围。** 0.6.0 保留现有游戏的组合方式，也能从新地形搭出磨坊画法。已有世界无法直接选用同款水面或把同款叶簇种在自制枝干上。建议补齐这两处，再决定首潮采用哪些效果。以下为建议，未实施或决定发行。成功标准是同一只白兽穿过根洞、躲开巨鲟、低潮返回时，仍能看清冲线、封路与可走的深槽。游戏持有地形、潮汐、根拱、角色和碰撞。

### 现有能力与限制

- **树木。** [首潮](../../../mysteamgame/src/ui/creature/hunt/riverWorld.ts)传 `trees: []`，只用种植器种草。[红树林](../../../mysteamgame/src/ui/creature/hunt/mangroves3d.ts)使用框架 [cutoutMaterial](../../packages/plugin-pixel-world/src/vegetation.ts)，能继承共用叶纹，主枝与外轮廓由游戏生成。[磨坊树](../../packages/plugin-pixel-world/src/painted/bank.ts)另按树位生成枝干和叶簇，未将旧树网格换材质。`build` 能放自建物件，原有树冠也可自行绑定让路。新叶簇缺少同样的焦点处理，`originalDensity` 只为回切保留旧植被。
- **水位。** [普通池塘](../../packages/plugin-pixel-world/src/pond.ts)允许调用者移动自己的水平面再 `rebuild()`，会重建岸线、树影与可选流向并清空触水波。首潮为连续退潮直接修改水位变量和旧着色器的岸距计算。[组合入口](../../packages/plugin-pixel-world/src/landscape.ts)只提供初始水位，未返回水面或调水位的方法。[新水面](../../packages/plugin-pixel-world/src/painted/river.ts)按当前水位、可见深度和河床高度算水陆界与浅滩，绕过原材质。无需照搬岸距补丁，也不能据此认定动态退潮已经正确。`flow` 是视觉流向，不能控制水位。
- **画面与开销。** [镜像](../../packages/plugin-pixel-world/src/painted/water.ts)在新水面启用且反射强度大于零时多绘制一次，反射归零仍有合成。首潮[生物](../../../mysteamgame/src/ui/creature/hunt/livingSurface.ts)按主视角可见表面生成，镜像下要查缺面和异常轮廓。此前[游戏临时对照](#第二轮试作)只试过早期叶簇和流向，未验证正式 `painted`。原样段的帧时间不能推算新版性能。

### 建议顺序和反例

1. **先让已有池塘安全改水位。** 普通与新水面共用按世界高度更新的公开入口。分开处理固定河床上的水位变化与地形重建，保持水线、湿石、拾取、触水、雨和镜像一致。对仍在水里的波纹保留余波，露滩后不再触发。普通池塘的浅水带可接收岸坡参数，投影换算留在项目。避免逐档重传全图，流向及障碍改变时核对新露出的岸和封口。在关闭新画法的情况下也应能移除 `bindTide` 的文本替换。
2. **允许已有世界分别选水面和岸景。** 保留 `createPixelLandscape` 供新场景快速搭建。已有地形、池塘、灯光和渲染循环可选用新水面，保留自建树、根洞和原有地表着色。让框架管理绘制顺序、纹理与释放，避免要求调用者绑定内部 `WaterPass`、材质编号和锚点表。镜像可关，能排除只有主视图信息的对象。石头与草地独立选用的优先级低于水位和遮挡。
3. **让自建树也能用新叶簇。** 自定枝端位置、大小、朝向与色组，沿用多焦点让路。分清树冠让路和根拱只透出幼兽躯干两种需求。给指定材质提供局部遮挡处理，保留主体与太阳投影，避免游戏再替换片元着色器文本。另有生物实例平移对顶点模板的依赖，迁移时一起核查。无需把红树林、潮汐规则或生物生成器移进框架。

**下一步与取舍。** 先用 0.6.0 原路径从 `hunt.html?seed=264` 补验 `gk:hunt:live`、穿洞与退潮，留作同输入基准。若实施，先在仓外仅用公开包验证自建河床和动态水位，再用首潮同机位比较原版、仅换水、仅换树，必要时合并。另用种子 266 查另一种分汊。看正常速度的白兽、红鳃、封洞、露滩和点选，比较相同输入的规则结果、720p 与 1080p 忙场帧时间和退潮上传峰值。若画面强化后更难判断通路，保留旧表现。独立静态页只能选风格。[五分钟无提示评审](../../../mysteamgame/docs/plans/riverbend/pixel-world.md#待真人评审)沿用游戏扩面约定，不阻塞技术验证。实际采用范围与性能预算待实机决定。
