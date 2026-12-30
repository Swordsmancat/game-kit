# 余火溪谷 · 独立 HD-2D 林溪样景

用户要求做一版可看的林溪样景，与第十八批树冠跨模型优化分开。沿用[参考片分析与框架核对](retro-diffusion-workflow-integration.md#林地与营火的像素光影参考)，参考斜阳、树影、湿地和近火的光色关系。场景、角色和素材原创。

V1 到 V3 的样景保持独立。用户选定 V3 后，框架增加了[可选画法与两套可操作示例](#v3-的框架接入)。直接使用见 [Pixel World 接入说明](../../packages/plugin-pixel-world/README.md#林间归火)。

## 独立试作的范围和选择

源码只在 `experiments/ember-creek/`，构建与浏览器取证在 `test-results/ember-creek/`。单独入口、端口、类型检查和出图。不导入 `moon-sun` 实验，不修改第十八批、共享插件、SDK 或游戏默认画法。第十二批美术基准和第十八批验收独立。

沿用 Pixel World 的材质写入、纹理裁切、风摆和太阳深度渲染方式。低机位和俯视共用同一座林溪营地，在实验内用透视相机、深度重建和定向雾处理近大远小与散射。重点看树隙、岸草、溪面反光是否有一致光向，人物走动时前景与远林是否有空间层次。营火和手中火把独立，靠近木墙检查光线遮挡。天气切换检查日光、湿地与火色。

## 看样景

首版已完成，待美术选稿。[直接漫游](http://127.0.0.1:5376/?tour) · [手动预览](http://127.0.0.1:5376/) · [离线单页](../../test-results/ember-creek/index.html) · [无界面实机录像](../../test-results/ember-creek/tour.mp4)。本地服务停止后可以直接打开离线单页。浏览器需要 WebGL 2 和浮点颜色缓冲。

`P` 从溪边涉水，到营地入夜，进棚再绕到墙后。移动和拖动可随时接管。`WASD` 或点击地面行走，拖动转镜，滚轮推拉。`1` 溪畔、`2` 俯视、`3` 营地、`4` 棚后、`5` 贴水，`0` 回到起点。`N` 切昼夜，`R` 切晴、雨、雨后，`F` 和 `T` 分别控制营火和火把，`H` 显示操作。为看清构图，控制条闲置后隐藏。

按空格定格后，用 `C` 比较冷雾与暖雾、原先双向减弱与迎光增强。材质、时刻、透视镜头不随对照改变。冷雾档只复用了原散射的方向响应，不代表默认插件完整画面。`G` 光束、`M` 雾量、`B` 泛光、`L` 棚屋挡光均可分开检查。[溪畔](../../test-results/ember-creek/stream.png) · [冷雾对照](../../test-results/ember-creek/cold.png) · [关闭光束](../../test-results/ember-creek/no-rays.png) · [俯视](../../test-results/ember-creek/overhead.png) · [贴水](../../test-results/ember-creek/bank.png) · [雨中](../../test-results/ember-creek/rain.png) · [雨后](../../test-results/ember-creek/wet.png) · [夜营](../../test-results/ember-creek/camp.png)。

## 选择与证据

- 树木、草丛、溪岸、游侠和棚屋为本实验原创。营火和火把复用仓内 Pixelfx 的 `fire/campfire` 和 `fire/torch`，取火焰、烟和亮光层，灯架和木料由场景提供。Three.js 与 Pixelfx 许可及署名随离线页打包。构建读取 47 个源文件，依赖检查排除了其他实验目录。
- 暖雾与斜射光随视线变化。阴影和 36 次空气取样共用太阳深度图，按场景深度截止。取景保留暗色近树和中景游侠，收窄屋后林隙后，溪面上方能分出多条斜光。水面多渲染半宽半高的镜像视图，换取真实林隙、角色和岸线倒影。镜像着色简化，水纹与湿地高光为近似。夜色沿用同一投影方向，未模拟完整天体轨迹。
- Edge 从离线页实测自由行走、换向、拖镜、五个机位、天气、明暗、独立火源、漫游到达和手动接管。回看实录时前景枝叶和灯柱会短时遮住人物的一部分。营地镜头已拉远保留脚底。390 × 225 窗口复查帮助和控制栏分开，点击天气后下一帧开始降雨。
- 在棚内定格，切棚后，关闭营火与泛光。[挡光](../../test-results/ember-creek/blocked.png)、[不挡光](../../test-results/ember-creek/leak-control.png)和[熄灭火把](../../test-results/ember-creek/extinguished.png)取同一时刻。墙背区域左上角 (200,149)，310 × 130 像素。开启遮挡时火把亮灭差异为 0 像素，关闭遮挡后相对开启有 36,410 像素变化。屋顶区域 (230,25) 至 (485,79) 左闭右开，分别为 0 和 13,721。只覆盖这座棚的后墙、两片屋顶与四根立柱几何近似，未对通用模型或所有位置作保证。
- [实测记录](../../test-results/ember-creek/review.json)使用桌面 Edge、RTX 5060 Ti、800 × 450 内部分辨率。稳定机位连续 31 个浏览器动画帧间隔，中位数 10.0 ms、P90 10.1 ms。此为短样本，受浏览器刷新节奏影响，不能视作 GPU 耗时或低端设备结论。无浏览器报错。MP4 为实机画布录制后按最近邻放大至 1600 × 900，约 15.7 秒，无音轨。

## 复查

从仓库根目录运行以下命令。取证脚本直接打开离线单页。录像命令输出 `tour.webm`。

```sh
node_modules/.bin/tsc -p experiments/ember-creek/tsconfig.json
node experiments/ember-creek/build.mjs
node experiments/ember-creek/review.mjs
node experiments/ember-creek/film.mjs
python -m http.server 5376 --bind 127.0.0.1 --directory test-results/ember-creek
```

## 与参考片对比后的优化建议

**V2 已试做，用户决定保留为独立像素画风，当前不采用。** 目标是让角色的动作、林隙的光与水面倒影在连续镜头里相互呼应。保留红围巾、黄昏与冷青小灯的配色、同一套三维场景和透视相机。沿用独立目录，继续与第十八批的树冠跨模型验证分开。无框架接入或替换美术基准的决定。

### 最值得先试的镜头

参照[原片 01:22–01:25](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=82)，人物停步、坐下时机位压低，近岸香蒲上移，树干间的金光和水面倒影一起展开。原片在同一地点完成这个变化。首版[实录](../../test-results/ember-creek/tour.mp4)约 0–6 秒从低机位开始，人物涉水后镜头抬高，旋即入夜。贴水、斜光、营地、两处火焰同时出现，缺少从暗水看到亮口的过程。

优先做一段独立的岸边停留镜头。暂定 6 秒，前 2 秒俯视走到岸边，中间约 1 秒角色收步、镜头沿岸下降，后 3 秒稳定看光与水。先只改相机，固定太阳、时刻、风相、角色动作和光源开关。沿溪取景，让棚屋退到画外或最边缘。把焦点从水边脚点移向上游亮口，人物留在亮带一侧，手中火把避开天光与营火。然后单独试收火把、坐下、脚边余波。手动移动立即恢复操作。保留首版全景作为介绍场地的镜头。

**尺度证据。** 以头顶到脚底的竖向高度除以场景有效宽度，排除手持物、黑边和播放器控件。用户提供的低机位图中坐姿约 148 / 2090，约 7%。首版[贴水](../../test-results/ember-creek/bank.png)站姿约 105 / 800，约 13%。两者姿态和窗口宽高比不同，仅说明人物在当前构图中占的空间较多。先在同一站姿下试约 9%–10% 的取景，人物仍是原身高。若缩图后围巾、朝向和岸线分不开，先改背景衬色或位置，再定尺度。原片约 853 格宽是从截图节距推算，不能认定为引擎分辨率。首版 800 格宽，人物主体约 40 个源像素高，贴水时单格放大约 2.6 倍。镜头定下后再试细一档的人物和多朝向动作。

### 其余差距与次序

| 优先级 | 可见现象与判断 | 下一次单独改变什么 | 反例和验收 |
| --- | --- | --- | --- |
| 1 · 林隙与溪水 | [00:21](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=21)水道暗，低机位时倒影靠近亮口，前景香蒲切断亮带。首版中段反光碎，空气金亮但水面偏褐，前景也有亮斑。 | 同一处林隙保留一条斜穿的暗影。镜像保留远方雾光，只让主要亮带的边缘被细波切碎。沿岸种少数成丛高香蒲，草根压暗，近景和远景留出高度差。 | 用同一帧比较俯拍、低拍和横转。俯拍能看见暗水，低拍亮带与林隙对齐，转离后滑出视野。关光束后草影仍在，关泛光后水中仍有亮口。 |
| 2 · 人物与岸草 | 俯视时草挡到腰，涉水后停步仍有周期圆环。角色与树叶的格距差异在近景很明显。 | 脚点附近压低少量草，水边以脚落点触发扩散波，停下后余波衰减。行走按朝向区分侧身、背身和斜向。保留红围巾，削弱整片脸和衣服统一提亮，补受光一侧的发梢和肩部。 | 同姿势穿过明暗交界，检查手、脚、杖尖是否连续。停下、转向、再起步时检查波纹和镜像。前草可以遮脚，避免持续遮住脸和握点。 |
| 3 · 营地与雨 | [00:05](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=5)和[02:31–02:35](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=151)中，棚内暖墙和火烟可读，雨后门前有竖向反光。首版火堆位于屋檐外，亮度集中在地面。末段看墙背适合验收，观赏时结尾显空。 | 保持外置火堆，先试向檐下靠近半步、给后墙和柱内侧少量暖反光，烟由火根向上变宽并随风偏。门槛外用少量不连续积水接火色。展示路线停在人物与火同框处，绕墙保留为检查路线。 | 固定机位分别看黄昏、降雨和夜色，避免把天气与时间同时改掉。熄火后墙面和积水退色，关泛光仍能看到光落在材料上。复做已有墙背和屋顶反例。 |

### 选稿边界

先留相同动作、同一时刻的原镜头与新镜头短片，再在入选镜头上改林隙、水面和岸草。按缩小后的明暗主次、原尺寸人物与环境的颗粒差、正常速度下视差与反光是否连贯来判断。保留手动游玩的视野和遮挡检查。暂缓全局拉高曝光、增加光束层数、普遍加密草丛和全屏升分辨率。它们无法改变火光与角色的重叠，也不能形成一段由动作带出的机位变化。首版代码和实录保持原状。

## V2 · 林隙斜阳

[六秒溪畔](http://127.0.0.1:5377/) · [漫游到夜营](http://127.0.0.1:5377/?tour) · [轻量画质](http://127.0.0.1:5377/?low&tour) · [离线单页](../../test-results/ember-creek-v2/index.html) · [绕墙看火把](http://127.0.0.1:5377/?wall)。新源码在 `experiments/ember-creek/v2/`，产物在 `test-results/ember-creek-v2/`。V1、第十八批和框架默认画法保持独立。用户决定保留这套像素画风，当前不采用。后续参考《REPLACED》研究电影感，另行判断。

**从岸边看上游。** 约两秒走到溪边，坐下时鞋尖触水一次。镜头从俯视降至贴水，停在[岸边](../../test-results/ember-creek-v2/seated.png)。人物靠右，林隙和倒影在中间，前景香蒲压住亮带下缘。木棚仍在画面右侧，白天熄火并压暗小灯，把点火留到傍晚。长漫游在第六秒后起身，经过[浅滩](../../test-results/ember-creek-v2/ford.png)，[转向上游](../../test-results/ember-creek-v2/crossing.png)，走上岸，停在[夜营](../../test-results/ember-creek-v2/camp.png)。绕到屋后仅用于检查挡光。

**怎么操作。** `1` 重播，`P` 长漫游，`X` 坐下或起身。移动、点击地面或拖镜可接管，`Q E` 旋转，滚轮推拉。`2` 俯视，`3` 营地，`4` 绕墙，`5` 贴水，`6` 全景，`0` 首版贴水机位。空格定格，`H` 看帮助，`J` 切换画质并重开。`N` 昼夜，`R` 晴、雨、雨后，`F` 营火，`T` 火把。闲置时隐藏控制栏，移动鼠标或轻点唤回。

### 怎样比较

[14.8 秒实机漫游](../../test-results/ember-creek-v2/tour.mp4) · [六秒同动作对照](../../test-results/ember-creek-v2/cameras.mp4)。对照左侧固定在首版机位，右侧是下降镜头。两侧均为 V2，分别实录，按起点对齐，帧间时刻略有差别。两段 MP4 均为无声画布录制，30 帧每秒。漫游按最近邻放大两倍至 1728 × 972，对照保留两个 864 × 486 原生画面。两段已完整解码并抽帧复看。两版镜头都留作对照，当前不作为正式画风。

- [同机位对照图](../../test-results/ember-creek-v2/comparison.png)左为首版，右为 [V2 原机位](http://127.0.0.1:5377/?compare)。同一位置、朝右站姿，场景时钟固定在 1.65 秒，开启营火和手中火把。两版人物画稿、材质和内部格数不同，首版用最近邻放大至同宽。V2 站姿高 1.32 米。新游侠站姿 60 格、坐姿 38 格，八向行走，围巾和发梢分开受光。新贴水机位下[站姿](../../test-results/ember-creek-v2/standing.png)约占有效画宽的 10%，坐姿约占 6%。
- [同动作固定机位](http://127.0.0.1:5377/?fixed)沿用首版贴水镜头，使用 V2 的人物、环境、光源开关和路线。在新镜头里，先看到暗水，机位降下后金色倒影才展开。保留暗前景和林间亮口，未增加高档空气采样次数。两岸沿湿度、离水距离、树根、岩面和步道分布蕨叶、草穗、灌木、幼树、野花、香蒲和碎屑。沿用首版老树、地形、木棚与 Pixelfx 两种火焰，新增水花复用 Pixelfx 的 `water/splash`。离线页内含 Three.js 和 Pixelfx 的许可与署名。
- 岸边同一时刻[从上方看](../../test-results/ember-creek-v2/from-above.png)、[横转](../../test-results/ember-creek-v2/side.png)、[关光束 G](../../test-results/ember-creek-v2/no-rays.png)、[关泛光 B](../../test-results/ember-creek-v2/no-bloom.png)、[关倒影 V](../../test-results/ember-creek-v2/no-reflection.png)。关光束后仍可见草叶阴影，关泛光后水中仍有金色，关倒影则露出暗色河床。`Z` 可关近景模糊，`M` 调雾量。
- 夜营定格后依次看[下雨](../../test-results/ember-creek-v2/rain.png)、[雨后](../../test-results/ember-creek-v2/wet.png)、[关闭泛光](../../test-results/ember-creek-v2/wet-unbloomed.png)和[再熄火](../../test-results/ember-creek-v2/unlit.png)。保留原来的火堆位置，避免改变首版场地和通路。门槛至棚内用近似反光，火边有炭红、偏转的烟柱和檐下陶罐。湿地高光由水洼和两段火光近似，明暗切换沿用同一太阳方向。

### V2 复查

[Edge 实测记录](../../test-results/ember-creek-v2/review.json)覆盖入座、涉水、停步余波、夜营、绕墙、手动接管、点击、换向、转镜、缩放、天气和[小窗口操作](../../test-results/ember-creek-v2/compact.png)。同一次长漫游中鞋尖触水一次，涉水再触发五次。停步后未继续增加脚步波。内嵌窗口有时约一秒才调度一帧，已将自动路线按短步推进。实测节流下仍在场景时钟 13.46 秒抵达夜营，触水共六次。节流时仍会跳帧，建议在桌面浏览器或录像中看动作。

- [棚后挡光](../../test-results/ember-creek-v2/blocked.png)、[关闭遮挡 L](../../test-results/ember-creek-v2/leak-control.png)、[熄灭火把](../../test-results/ember-creek-v2/extinguished.png)均在关闭泛光和营火后定格。木板背后补了连续内衬，封住高低接缝。后墙从 (216,161) 取 335 × 140，屋顶从 (249,27) 取 275 × 58。开遮挡时，火把亮灭两区变化均为 0 像素。关闭遮挡后分别有 42,503 和 15,900 像素变化。仅覆盖当前几何和取样区。
- 桌面 RTX 5060 Ti 上精细档 864 × 486、[轻量档](../../test-results/ember-creek-v2/low.png) 640 × 360，各采 31 个浏览器动画帧间隔，中位数均为 10.0 ms，P90 均为 10.1 ms。轻量档减半空气采样、降低太阳深度图和镜像分辨率，默认关闭近景虚化。读数受刷新率影响，不足以判断低端设备性能。大幅横转时近处树枝仍可遮住部分河道。

在仓库根目录运行。浏览器需支持 WebGL 2 和浮点颜色缓冲。录制命令生成原尺寸 `tour.webm` 和 `fixed.webm`。

```sh
node_modules/.bin/tsc -p experiments/ember-creek/v2/tsconfig.json
node experiments/ember-creek/v2/build.mjs
node experiments/ember-creek/v2/review.mjs
node experiments/ember-creek/v2/film.mjs
python -m http.server 5377 --bind 127.0.0.1 --directory test-results/ember-creek-v2
```

## 参考 REPLACED 的电影感

**决策边界。** 用户反馈 V2 仍欠电影感，保留作暂不采用的像素画风。以下是对照研究和建议，未制作下一版。V2 的录像、可操作场景及框架各批次继续独立保存。

### 公开制作方法和可见证据

- [摄影师 Jaime Delmonte 与导演等人的访谈](https://bonus-action.com/feature/replaceds-director-taught-himself-everything-from-scratch-to-make-the-most-beautiful-pixel-art-game-of-the-year-i-just-got-a-keen-eye-on-things/)提到机位逐处手工安排，过渡过于抢眼就会偏离目的。Konstantin Brailov 谈到教堂告别时把对称构图、深影、彩光和移动速度一起调。[导演实机讲解](https://www.youtube.com/watch?v=EimYM1xxBys)的[文字摘录](https://80.lv/articles/check-out-13-minute-in-depth-gameplay-overview-for-replaced)还提到树、车、灌木和岩石的摆放与镜头一起设计，构图动态回应游戏事件。手工选机位仍可响应玩家。
- [光照开发日志](https://steamcommunity.com/games/1663850/announcements/detail/3665421577809975924)介绍自制体积光和局部密度控制，可安排尘、雾和光柱。示例是开发中效果。[云层开发日志](https://steamcommunity.com/games/1663850/announcements/detail/3725097444911723668)说明先用单通道输入控制云形与构图，再加入噪声和厚度变化。[技术访谈](https://gamingbolt.com/replaced-interview-inspirations-for-art-style-ranged-and-melee-combat-exploration-and-more)提及 Unity 自定义渲染管线，以及在关卡布局时给戏剧性布光留空间。公开资料没有给出一套可直接套用的镜头或曝光参数。
- [导演在 Xbox Wire 的说明](https://news.xbox.com/en-us/2026/04/14/replaced-combat/)把人体重量、手绘逐帧动作、特定终结动作的运镜和灯光变化结合起来。[Epic 访谈](https://store.epicgames.com/news/the-inspirations-and-innovations-of-replaced?lang=en-US)强调玩家眼前的目标和未解信息赋予画面意义。这里借用关键动作带动眼睛的办法，林溪仍然可以安静。
- **看图判断。** [桥上远景](https://bonus-action.com/wp-content/uploads/2026/04/REPLACED-screenshots-13.webp)把太阳放在右侧吊塔后，左侧小人背后是灰色空隙，头肩没有压在梁柱和灯点上。[官方废墟图](https://playreplaced.com/wp-content/uploads/REPLACED_Screenshot_04.jpg)用一道顶光把人物抬起的手和上方缺口联系起来。[雾中草地](https://bonus-action.com/wp-content/uploads/2026/04/REPLACED-screenshots-1.webp)里近草模糊，两人轮廓清晰，远处细节融入大块冷雾。这些是构图观察，无法据此还原引擎参数。

### 林溪的关键差距

[六秒对照](../../test-results/ember-creek-v2/cameras.mp4)已能看到从暗水到斜阳的变化。[实录](../../test-results/ember-creek-v2/tour.mp4)和 `experiments/ember-creek/v2/direction.ts` 显示镜头约在 1.83 秒启动，游侠约 2 秒停步，1.97 至 2.52 秒屈膝，约 2.4 秒鞋尖触水，3.25 秒到达贴水机位。水纹最小、动作最细的时候正赶上整幅画快速变化。停稳后，亮口与溪水相连，游侠却靠在暗灌木和棚屋下方，衣服轮廓容易与背景合并。入夜时火堆自动亮起，游侠到达前已经能看清营地。需要优先让人看清他为什么停，以及下一眼为什么转向那里。

### 下一镜提案 · 先见水里的灯

想让人感到一个走累的人终于发现了可以歇脚的地方。先拿同一场地验证，保留红围巾、上游余晖、青色檐灯和自由行走。只在靠岸停留这段采用专门取景，手动转镜或离开立即交回控制。下列时长是试拍值。

1. **走近，约 0–2 秒。** 低一些的侧后机位沿岸小幅横移，前景树干掩住棚屋，近草快移，远林缓移。上游留金色反光，人物背后借一段浅灰水面或薄雾衬出头肩，把亮草穗移到两侧。缩小去色后也要看得清最后一步。
2. **坐下，约 2–3 秒。** 稳住相机，先收步，再撑地、落胯、伸脚，围巾晚一点落下。在冷暗的浅水里留一小截青色灯影，鞋尖把它打散。若自然反射角看不到灯，先调檐灯悬挂位置和岸线取景，或用湿石接灯光。避免贴一块跟屏幕走的亮斑。
3. **发现，约 3–6 秒。** 灯影重新连起来，游侠先抬头，镜头晚半拍顺着视线侧移，棚柱从近树后露出，亮出同色小灯。等到下一段入营再把最暖的光交给火堆。先在同一暮色下试，避免靠全景昼夜切换说明时间流逝。若只想保留独处的安静，就在水纹消退处停住，把露出檐灯留给玩家起身走动。

**最小对照。** 保留原六秒 A。B 只延后下降，先看清鞋尖和第一圈波，锁定姿态、天气、光源和起止机位。若已能看出人物在看什么，就保留较小改动。仍看不清时再单试侧后取景和人物背后的明暗分离，最后加灯影与抬头。先看无声原速，再看灰度缩图，最后试走过不停、停下回头和主动拖镜。若只感到运镜变大、观众看不出灯影与檐灯的关系，或操作时丢失脚点，放弃该次改动。可另试停步后脚步声收住、鞋尖一声水响、入营后才听清柴火。

暂不把宽幅黑边、全屏色差、加重泛光和景深列为优先项。它们改变整幅画的质感，无法拆开动作与运镜的时序。林溪能自由转向，《REPLACED》的横向活动空间更利于控制剪影，先验证一个可打断的靠岸镜头。参考依据限于公开截图、开发日志、访谈及演示文字摘录，未实玩《REPLACED》。

## V3 · 林间归火

[有声实机短片](../../test-results/ember-creek-v3/tour.mp4) · [可操作预览](http://127.0.0.1:5378/) · [留在岸边](http://127.0.0.1:5378/?bank) · [离线单页](../../test-results/ember-creek-v3/index.html) · [轻量档](http://127.0.0.1:5378/?low)。预览默认静音自动开始，按 `P` 或点「有声重播」从头开启声音，`U` 单独开关。`1` 留在岸边，`X` 坐下或起身，`WASD` 或点击地面接管，拖动或 `Q E` 转镜，滚轮推拉，空格暂停，`H` 查看操作。画面下方的控制栏会自动收起。浏览器需要 WebGL 2 与浮点颜色缓冲，离线页无需服务。

用户选择试做一版 V3 看效果。保留前两版，不改框架和其他实验。源码在 `experiments/ember-creek/v3/`。沿用同一座林溪和手绘像素游侠，主镜头改用 2.35∶1 重新取景。全程同一暮色。先跟随游侠沿岸走近，鞋尖打散檐灯的倒影，水面重新平静后游侠抬头，镜头再交代光源，最后走到营火边。手动移动、拖镜可接管。

[六秒运镜对照](../../test-results/ember-creek-v3/timing.mp4)左右均使用 V2 原场景，同一动作时钟按 30 帧每秒逐帧绘制，左侧 1.83 秒开始下降，右侧改到 2.93 秒。后者让触水时的背景稳定下来，仍看不清鞋尖，且两边都提前交代了营地。因此 V3 进一步靠近，先把灯放在画外。原先靠中的近树在转镜时遮住檐灯，现已移向左侧，在树干右边同框留出倒影、游侠与灯。是否采用留待看片。

### 看动作和光

- [近岸收步](../../test-results/ember-creek-v3/stand.png)后镜头稳住，游侠向后[撑地](../../test-results/ember-creek-v3/brace.png)，落胯、伸腿、靴尖下压，围巾晚一点落下。实录场景时钟约 3.52 秒[触水](../../test-results/ember-creek-v3/contact.png)，[灯影散开](../../test-results/ember-creek-v3/broken.png)，[重新聚合](../../test-results/ember-creek-v3/reflection.png)。约 4.8 秒开始[抬头](../../test-results/ember-creek-v3/look.png)，5.56 秒后相机才顺着视线退开。[檐灯入画](../../test-results/ember-creek-v3/reveal.png)后再起身，[走过浅滩](../../test-results/ember-creek-v3/crossing.png)，[坐到火旁](../../test-results/ember-creek-v3/camp.png)。约 14.6 秒落座，场景继续运转。
- 低处的冷雾沿溪展开，林隙留一段斜阳，前景树干和垂枝压暗。水下虚像与机位的连线穿过水面，得到青色反光中心，再由细波与落脚波共同打散。近岸关掉[倒影](../../test-results/ember-creek-v3/without-reflection.png)后亮斑消失，关掉[光束和泛光](../../test-results/ember-creek-v3/unbloomed.png)后仍可见。反光、雾区和靠近时变旺的营火都是美术近似。大幅自由转镜会改变灯影落点，可能被岸线或近树挡住。稳定的取景只针对这条路线。
- 原创 Web Audio 环境声随脚步材质、离水距离、风雨、坐姿和火堆距离变化。没有配乐。沿用 V2 原创衣装、植被、三维场地和 Pixelfx 火焰、水花，新增低头、抬头、掌心和靴尖姿态。离线页保留 Three.js 和 Pixelfx 的许可与署名。

### V3 实机复查

[实录状态](../../test-results/ember-creek-v3/sequence.json)和[操作取证](../../test-results/ember-creek-v3/review.json)来自 Edge。主路线靠岸触水一次，涉水五次。留岸、转镜、起身再坐、走过不停、换向、点击、打断坐姿、暂停、天气、明暗、火把、缩放、声音开关、轻量档和[小窗口操作](../../test-results/ember-creek-v3/compact.png)通过。棚后关闭泛光与营火，比较[正常挡光](../../test-results/ember-creek-v3/behind.png)、[关闭遮挡](../../test-results/ember-creek-v3/leak.png)和[熄灭火把](../../test-results/ember-creek-v3/no-torch.png)。墙面区域 (250,127) 至 (603,237)、屋顶 (294,15) 至 (600,70) 左闭右开，正常挡光时火把开关均为零像素变化，关闭遮挡后分别变化 34,254 和 16,633 像素。

主片为真实画布和同一浏览器混音录制，精细档 940 × 400，最近邻放大至 1880 × 800。已解码 H.264 全部 504 帧及双声道 AAC，视频 16.8 秒。首圈水纹在录像约 3.60 秒，水声瞬态约 3.65 秒。对照片无声，共 180 帧。复看了两段抽帧与灰度缩图。时序和音频数据不代表真人对情绪或混音的判断。取景、美术和声音尚未得到用户选稿确认。

在仓库根目录复查，录制需要 PATH 中的 `ffmpeg` 或设定 `FFMPEG` 指向可执行文件。`timing.mjs` 输出并排帧序列，供最后一条编码命令使用。

```sh
node_modules/.bin/tsc --noEmit -p experiments/ember-creek/v3/tsconfig.json
node experiments/ember-creek/v3/build.mjs
node experiments/ember-creek/v3/review.mjs
node experiments/ember-creek/v3/film.mjs
node experiments/ember-creek/v3/timing.mjs
ffmpeg -y -framerate 30 -i test-results/ember-creek-v3/timing/%03d.png -vf format=yuv420p -c:v libx264 -crf 16 -preset veryfast -movflags +faststart test-results/ember-creek-v3/timing.mp4
```

本地预览用 `python -m http.server 5378 --bind 127.0.0.1 --directory test-results/ember-creek-v3`。打开后可用 `?at=3.93`、`?at=7.43`、`?at=15.56` 在对应时刻暂停。页面控件使用独立样景的非像素浏览器样式。`npm run ui:audit -- --url http://127.0.0.1:5378/ --require-theme --click '[data-code=KeyH]' --expect-visible '#guide' --fail-on-uncovered` 覆盖初始画面和操作面板，两态均无报告问题。

## V3 的框架接入

**用户决定。** 用户反馈 V3「感觉好多了」，随后明确同意开始接入，并希望保留这次的画风。将「林间归火」作为 Pixel World 的可选林地画法和调色台配方，保留旧项目默认画法。制作方法进 `game-design`，镜头和水面交互用两个现有场景验证。V2 作为独立画风参考保留，轮廓和表面归属研究仍独立验收。

**基准修正。** 用户指出新版已有分辨率调节。首次接入使用了当前插件，但两个池塘入口沿用了第七批基础布景，林下追光也沿用一倍密度。三处只验证到 480 × 270。[第八批对照页](../../experiments/moon-sun/eighth/compare.ts)已有精修布景和三档控制。本次把已选定的画法和操作移入正式入口，保留后续研究独立验证。窗口大小、截图尺寸与滚轮变焦均不能证明高清档生效。

### 高清场景与分辨率

**当前选稿。** 用户对照[第八批和第十二批高清画面及开销](retro-diffusion-workflow-integration.md#第八批和第十二批高清性能对比)后暂定第八批。森林池塘保留 1440 × 810、三档切换、四天气、单灯调节、转镜、缩放、全屏与自由行走。第十二批九项全开仍可手动选择。独立的归火预设、既有配方、实验和游戏保持原样。

**已实施。** 运行 `npm run pixel:world -- --host 127.0.0.1 --port 5390` 打开[森林池塘](http://127.0.0.1:5390/?style=pond)、[归火涉水](http://127.0.0.1:5390/?style=pond&look=ember)或[林下追光](http://127.0.0.1:5390/?style=passage&look=ember)。`npm run verify:pixel-world` 生成[离线入口](../../test-results/pixel-world/index.html)，从场景菜单选择森林池塘。见[操作与复用](../../packages/plugin-pixel-world/README.md#高清池塘与逻辑分辨率)。

- 森林池塘默认暂停在第八批雨夜 F72。点「第八批」展开画法，选「九项全开」看第十二批，按 `0` 返回。点「林间归火」可在原机位、原天气和原单灯设置下比较[高清原稿](../../test-results/pixel-world/pond-1440.png)与[归火画法](../../test-results/pixel-world/pond-ember-1440.png)。直接打开归火入口仍套用九项全开、雨后和单灯预设。选择「临水举灯」或「涉水寻光」换路线。
- `world.setDensity(1 | 2 | 3)` 同时改变逻辑画幅和渲染时的每米格数。三档 F72 分别为 33、66、99 px/m。换档保留原画布、机位、姿态、灯光和水波。小窗口会缩小显示。第三档是第一档九倍的逻辑像素量，低端设备帧耗尚未评测，项目自行选档。
- [调色台](http://127.0.0.1:5391/#world)新建「高清池塘」保存 `art: 'eighth'`。切到第十二批或导入旧高清配方时保留 `art: 'hd'`，单灯配方保存在 `base.art`。省略 `art` 的池塘配方仍使用旧布局。旧版调色台不识别新增的 `eighth`。密度独立于配方。导出 PNG 使用显示画布大小。

**同帧核对。** Edge 下正式预览与离线版的雨夜 F72 [480](../../test-results/pixel-world/pond-480.png)、[960](../../test-results/pixel-world/pond-960.png)、[1440](../../test-results/pixel-world/pond-1440.png) 在 1440 × 810 显示区域与[第八批原图](../../test-results/pixel-environment/density/)逐字节一致。正式预览另核对高清晴日、手动切换到第十二批的晴日和雨夜及按 `0` 返回第八批，各自与审片参照一致。调色台已验[新建高清池塘](../../test-results/pixel-studio/pond-choice-fresh.png)、切换、撤销、配方导入、旧版单灯配方复原及 [390 像素宽布局](../../test-results/pixel-studio/pond-choice-narrow.png)。性能记录测的是独立实验页，未对正式入口重新计时。

### 第八批的框架复用范围

**用户决定。** 已确认将第八批可复用能力纳入框架，包含能力盘点、通用化、AI 技能与工具、跨场景和仓外 SDK 验收。森林池塘暂用第八批。保留其他游戏的现有画法和分辨率，不发布 SDK。

**游戏选型决定。** 用户确认按运行时划分[两套像素游戏方案](../FRAMEWORK.md#渲染与资产方向)。二维用 Pixel Stage，直接使用手绘图集或搭配 Pixel B 离线制作分层。三维用 Pixel World。将 Pixel B 单列成第三套会把素材生产和运行时选择混在一起。新项目先看是否需要实时三维几何，再选素材工具，已有项目沿用当前方案。

| 范围 | 已有能力 | 游戏需要提供的内容 |
| --- | --- | --- |
| [世界与镜头](../../packages/plugin-pixel-world/src/world.ts) | 像素对齐、三档逻辑密度、相机射线和可见灯芯拾取 | 按设备选档，设置镜头、地形和场景。使用第八批基础画法可省略 `brush` |
| [池塘](../../packages/plugin-pixel-world/src/pond.ts)与[灯光](../../packages/plugin-pixel-world/src/localLights.ts) | 四天气、水面灯影、湿石、触水波纹、单灯开关和滤色 | 指定水面与岸线范围、石材标记、遮挡体和灯具，按游戏事件提交触水位置与时间 |
| [调色台配方](../../tools/asset-pipelines/pixel-studio/worldPond.js) | 保存与校验第八批、第十二批和旧布局选择，保留天气及单灯调整 | 绑定项目里的表面和灯具。`art: 'eighth'` 记录示例画法选择，JSON 不含模型和布景 |

**实现方案。** 沿用前三批的可选林地材质、局部高光与树冠遮挡，第四至七批的水岸、单灯、配方与定镜分层继续各自使用。在现有插件提取第八批天气、灯型、地表过渡和石材几何，用一个可选的场景入口组合地形、植被、水域与灯位。断环坐标、[石阶路径](../../packages/plugin-pixel-world/example/hd/steps.ts)、柳树造型、提灯动作和运镜留在示例。第九至十二批保留密度对照和可选九项画法。第十三至十八批沿用分开检查灯芯与落光、按投影尺寸取舍细节、真实缺口与遮挡、转镜回位和换件后重验的经验。第十九至二十三批成本与改善不匹配，不进入默认渲染。

**已实现。** [天气与灯型](../../packages/plugin-pixel-world/src/weather.ts)供预览、调色台与新地图共用。第八批使用七档光照、白天减弱局部灯、夜间冷天光与较弱湿石高光。草地和岩面染色先于草根与反弹光取样。原池塘与新图共用[石材](../../packages/plugin-pixel-world/src/masonry.ts)和[布景合批](../../packages/plugin-pixel-world/src/props.ts)。[场景入口](../../packages/plugin-pixel-world/src/landscape.ts)按同一地形组合岸线、树冠、草花、灯位与水面，地形高度可用顶点表或函数。保留原低层入口与 `./pure` 边界。独立池塘配方可迁移光色、风、水面和材质风格。跨图单灯需要匹配 ID 与保护要求。

**制作交接。** [溪谷水磨坊](../../packages/plugin-pixel-world/example/mill/mill.ts)只用包根和 Three.js。入水点、轮缘与窗灯构成观察重点。水轮叶片经过水位时触发一次波纹。桥和石路引向磨坊，前景树让出近岸灯，远景树冠围住屋脊。可从[搭建新场景](../../packages/plugin-pixel-world/README.md#搭建新场景)复制修改。[随 SDK 同步的技能](../../.agents/skills/pixel-art/references/pixel-world.md)涵盖两套方案的选型、分层构图、光色复用和实机检查。

**隔离验收通过。** `npm run verify:pixel-landscape` 打包临时 `0.1.0-landscape` 候选，仓外新建项目、离线安装七个框架包并比对完整性，执行 `gk:pixel-landscape -- --init mill`，验证重复创建不会覆盖，使用已安装声明检查，再用项目 Vite 构建。Edge 运行生产包。[验收报告](../../test-results/pixel-landscape/verification.json) · [晴日](../../test-results/pixel-landscape/sun.png) · [雨中](../../test-results/pixel-landscape/rain.png) · [雨后](../../test-results/pixel-landscape/after.png) · [雨夜](../../test-results/pixel-landscape/night.png) · [窄屏](../../test-results/pixel-landscape/narrow.png)。临时项目随验收清理，未推进正式 SDK 版本。

- 导入第八批雨夜配方、拒绝越界湿度、分别熄灭和恢复五盏灯、三档拾取和回放复位均恢复到对应原图。水面点击改变 208 个像素，岸上点击无变化。检查了单帧、连续播放和水轮入水。转镜回位有 3 个像素的蓝通道各差 1/255，同机位重绘也观察到两种读数。新场景只接受逐通道差值不超过 1 且差异面积小于 0.01% 的回位图，保留实测差异。原池塘验收口径不变。
- Edge 159.0.4402.78，RTX 5060 Ti，ANGLE D3D11。雨夜固定机位，显示区 1440 × 810，每档预热五帧，`EXT_disjoint_timer_query_webgl2` 测 12 次单帧推进。480 × 270、960 × 540、1440 × 810 的 GPU 中位数分别为 0.385、0.475、0.739 ms。仅对应该场景绘制，未测移动端、完整游戏帧率或长期负载。
- 40 个 TypeScript 项目、Pixel World 和 SDK 的 64 项相关测试、两种 starter 构建、3 项 E2E、调色台与 Pixel World 浏览器回归通过。原池塘全屏返回首次并行验收出现一次失配，单独复现时与原图一致，独立重跑原脚本通过。第八批和第十二批池塘雨夜同一 1440 × 810 区域均与改前留图逐像素一致。磨坊生产包[界面检查](../../test-results/pixel-landscape/ui/ui-audit-report.json)覆盖初始、雨夜和熄灯，零问题。

**使用边界。** 组合入口适用于一个水平水位和一张静态地形。急转弯处可能需要手排石块。独立场景验证了技术复用，审美取舍仍由用户决定。下一款游戏按自己的路线、遮挡、设备与性能预算验证，无需继续整景算法实验。

### 画法与配方

[接入说明](../../packages/plugin-pixel-world/README.md#林间归火)给出了初始化和复用方式。`woodland: {style:'ember'}` 启用[林间归火](../../packages/plugin-pixel-world/src/ember.ts)，同时提供 `emberLook` 初始光色。近处枝叶压暗，远林与低处薄雾降低反差，叶尖透光，石面斑驳。人物朝光一侧留一格亮边，水底压暗让出反光。局部光峰值压缩后写入原八位缓冲。贴近水面时降低手灯亮度，避免盖住岸灯的青色倒影。灯的位置、强度搭配和接触时机由场景自己决定。

[像素调色台](http://127.0.0.1:5391/#world)用 `npm run pixel:studio -- --port 5391` 启动。在 Pixel World 页点「套用林间归火」一起换画法和光色。只点「归火画法」保留手调的灯光，同一姿势和机位即可比较。林地、密林和池塘配方可以存入可选的 `style`，旧配方省略此项就沿用原画法。旧校验器无法读取含新键的配方。现有林地调用 `world.woodland.setStyle` 可原位切换画法，保留光色。

### 制作方法与示例

- [美术统筹](../../.agents/skills/game-design/references/art-direction.md#让视线跟着角色发现目标)、[动作与声音](../../.agents/skills/game-design/references/art-motion-audio.md)和[像素美术](../../.agents/skills/pixel-art/SKILL.md)已纳入这次选稿。先确定观众要看清的动作和接下来要找的目标。给脚点留出背景，让动作先改变环境，人物的反应再把视线带向光源。无声原速看动作与后果，开声查同步，再用同帧关反光、灰度缩图和主动打断复核。战斗和精确操作优先保住预警、目标与脚点。宽画幅、配色、停顿长度留给作品选择。
- [林下追光](../../packages/plugin-pixel-world/example/passage.ts)在 F91–111 保持取景，等[挥剑](../../test-results/pixel-world/ember-swing.png)收势再退到[回望](../../test-results/pixel-world/ember-reveal.png)。可关「稳镜回望」看[同帧原机位](../../test-results/pixel-world/ember-original-camera.png)。拖镜、滚轮或 Q / E 接手镜头，角色继续走。WASD 接手走位。主动跳帧或重播才重新取景。系统减少动态效果时默认关闭这段运镜。镜头编排留在示例，不给游戏增加时间轴依赖。
- [森林池塘](../../packages/plugin-pixel-world/example/bank.ts)从岸边走到浅滩。第 1.875 秒[落脚](../../test-results/pixel-world/ember-contact.png)，待波纹散去才举灯，随后连续涉水四次。创建[池塘](../../packages/plugin-pixel-world/src/pond.ts)时传入 `ripples: true`，再用 `pond.contact({x,z,time,strength})` 提交落脚，只有水面范围内的接触才生效。最多保留六道世界坐标波纹，每道持续 1.25 秒。接受的落脚同时经 Feel 和 Audio 触发水声，位置决定声像。默认静音，点「水声」再「从头播放」。调色台仍保留原有临水举灯路线。

### 验证与边界

- Edge 实机对照覆盖三档各点选四盏灯、断电、换色、增益、四种天气、九项画法逐项开关、全屏换档与 Esc 返回、转镜缩放、自由行走、挥剑、选帧恢复、接触前打断、暂停、重播和窄屏。涉水近景略拉远并抬高取景点，复查了[转身](../../test-results/pixel-world/hd-wade-1.6.png)、[落脚](../../test-results/pixel-world/hd-wade-2.23.png)和[连续涉水](../../test-results/pixel-world/hd-wade-5.24.png)，让高处的兜帽和落脚后的水圈都留在画内。
- 固定触点，分别切换波纹和[灯影](../../test-results/pixel-world/ember-without-glints.png)。三倍逻辑密度、480 × 270 显示画布下，[读回](../../test-results/pixel-world/verification.json)中灯影受扰超过阈值的像素在 0.18 秒为 1,165，转镜后 0.28 秒为 1,247，1.26 秒为 0。时刻和机位都变了，数量只用于确认扰动出现并消退。
- Edge 的 Web Audio 输出采样在五次落脚均有信号，岸上、落脚前接管和静音重播无新增水声，重新启用后首次触水恢复。减少动态效果时复核了原机位。采样能确认发声与事件对应，听感和不同设备的延迟仍需实听。
- `npm test -- tests/pixelWorld` 的 7 个文件共 35 项通过，包含跨帧落脚、岸线过滤、清空旧波和旧配方。`npm run typecheck` 的 40 个项目、两个 starter 构建和 3 项端到端测试通过。`verify:pixel-world` 与 `verify:pixel-studio` 通过，含画法单独切换、撤销、旧版和高清配方回读。两景 `ui:audit` 抽查零项。[调色台审查](../../test-results/pixel-studio/audit-hd/ui-audit-report.json)未通过，初始和高清状态均报告原有的「Pixel World 实时」「复制单灯改稿单给 AI」文案偏长及顶部通栏。

用户认可的是 V3 整体观感。只有 V2 的下降时机做了单变量对照，尚无用户对迁移后画面的选稿结论。保留[原正交路径](../../packages/plugin-pixel-world/src/world.ts)以沿用像素对齐、拾取与遮挡。低雾和迎光雾色按高度、焦面距离与光向近似，水面只处理局部灯影。[V3 实验](../../experiments/ember-creek/v3/render.ts)的透视视差、全景镜像、浮点缓冲、景深和棚屋挡光仍独立。若具体项目需要辨认水中景物或近景视差，再单独评估镜像或透视，复核拾取、低档设备开销与回退。
