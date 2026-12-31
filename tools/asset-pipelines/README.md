# Asset Pipelines

跨项目通用的离线资产构建、去缝合与质量审校工具。按所选路线安装依赖。

## 横版同屏制作

用同一套造型、色组、光向和站位制作横版背景、角色与物品。下面用 `npm run --silent gk:art --`，也可直接用 `python tools/asset-pipelines/local_art.py`。需要 Python、Pillow、NumPy 和 SciPy。命令只处理本地文件，输出目录必须为新目录。已有定稿可从相应步骤开始。

```sh
npm run --silent gk:art -- direction --look "Indigo harbor, teal shingles, brass fittings" --light "Warm forge on the right, blue ambient shadows" --hero "Rabbit smith with a bent ear, red scarf and a two-handed hammer with a cyan core" --scene "Tide forge on a pier, crescent vane over the chimney, distant ships" --icon "Brass key with a clear bow hole, emerald and two teeth" --action "Raise the hammer, strike the anvil and recover" --foot 100,280 --out work/brief
```

从 `work/brief` 选用 `hero-prompt.txt`、`scene-prompt.txt` 和 `icon-prompt.txt`，按原定媒介分别出一张图。保留实际使用的指令与原始文件。`action-prompt.txt` 要配选定的角色参考图使用。默认请求的场景画布是 1536×1024，居中裁到 640×360 时上、下各去掉 80 个源像素。`direction.json` 记录左、上、右、下边界。非默认构图调整 `--source-size`、`--size`、`--height`、`--foot`、`--facing`，按实际返回的图重新找脚线。键色与角色冲突时制图前换成 `--key green` 或 `blue`。收到透明原画则下一步用 `--key alpha`。

```sh
npm run --silent gk:art -- master hero-raw.png --key magenta --height 96 --colors 48 --out work/hero
npm run --silent gk:art -- master icon-raw.png --key magenta --height 28 --colors 24 --canvas 32x32 --out work/item
npm run --silent gk:art -- idle work/hero/sprite.png --frames 8 --out work/breath
npm run --silent gk:art -- backdrop scene-raw.png --size 640x360 --colors 48 --actor work/hero/sprite.png --foot 100,280 --out work/bg
npm run --silent gk:art -- dailies work/hero/sprite.png --idle work/breath --backdrop work/bg --icon work/item/sprite.png --direction work/brief/direction.json --out work/look1
```

**母稿**　先看 `sprite.png` 的脸、握把、镂空和小面积识别色。观察 `review.png`，必要时用 `--protect RRGGBB` 指定原画上的点色，可重复。项目锁定色板时沿用 `concept`，局部修正用 `retouch`。确定原稿后保留 `master.json` 与 `palette.json`。示例颜色数只用于起稿。

**待机与出招**　基础呼吸后，在实际 `sprite.png` 原生坐标标注松件和重物。例如下面的围巾从颈部向左伸出，锤子跟随握点。将示例改成该角色的 `parts.json`，用 `idle ... --plan parts.json --out work/breath2` 复做。`lockY` 起及以下固定，`box` 为左、上、宽、高，根部和梢部都在可见部件内。`delay` 按帧计，`swing` 表示梢端的水平、垂直振幅。

```json
{
  "fps": 8, "direction": "right", "lift": 2, "lockY": 83,
  "parts": [
    {"name":"scarf", "box":[0,33,28,20], "root":[26,40], "tip":[4,42], "swing":[0,2], "delay":1.5},
    {"name":"hammer", "box":[52,49,20,25], "root":[55,60], "weight":0.65, "delay":0.75}
  ]
}
```

`idle.png` 是横条，`result.apng` 用于看原速，`atlas.json` 可直接进入动作管理。出招用 `pose --plan work/strike.json`，把计划中的 `reference` 设为 `hero/master.json`，`size` 与母稿画布相同。长武器要提前用 `master --canvas` 留空间。`points.grip`、`points.tip` 定握点和武器弧线。画好预备、接触与回收再按 `prompts.json` 回填，用 `cut` 定触敌时刻。`set work/actor.json --master work/hero/master.json --pick work/breath2 --out work/package` 建立选稿，出招图集另加 `--pick`。绑定母稿的动作会拒绝串稿，普通 PNG 参考仍可用作风格提示。用 `transitions` 观察起手与返回待机。

**同屏与返修**　`--foot` 指可见包围盒水平中心与脚底下一行。`backdrop` 的 `--focus 0.5,0.5` 居中取景；`--keep X,Y,W,H` 保护源图地标，`--light X,Y,W,H` 保护目标画面灯区。先比较 `original-world.png` 和 `world.png`，地标被裁先移裁框，远处过碎或人物后反光抢眼再分别调 `--far`、`--stage`。不要在更换站位的同时断言收色改善。单图不提供地图通行或视差证据。

`dailies` 使用 `backdrop` 与 `idle` 中同一母稿的文件摘要，拒绝混用旧稿。先看原大 `world.png` 与明暗两底的 `icon.png`，再看固定取景 `motion.apng` 和末、首、次帧的 `seam.png`。按 `dailies.json` 找到告警位置；脚底两行也可能含衣摆。换稿后重做受影响的输出，复审命令带 `--previous work/look1 --note "围巾遮住手指，减小摆幅" --out work/look2`。比较 `before-after.png`、`difference.png` 和两版动作。静态差分全黑时仍可能有动画或图标变化。只有实机入口可验证操作、遮挡与碰撞，选稿由人或获授权的制作者记录。

### 动作细节与局部光

**保留原画色块的背景**　`backdrop scene.png --sampling majority --size 640x360 --colors 48 --actor hero.png --foot 120,338 --out work/plate`。先在原始裁框上取色和索引，再按每个目标格内最多的颜色落笔，同票取较暗色。只清理缺少同色邻居的低反差孤点。`original.png` 是清理前的投票结果，`scene.png` 是清理与可选 `--patch` 后的背景。原图不能小于输出。保留 `--focus`、`--keep` 与站位预览。这个模式不做自动调光或二次收色，不搭配 `--stage`、`--far`、`--detail`、`--lights`、`--light`、`--glow`、`--relief`、`--protect` 或 `--palette-fit`。单像素细线可能在投票时丢失，先看实图再考虑补画。未指定采样方式时仍使用 Lanczos。

多数采样改编自 [Agent Sprite Forge 1.2.1 的 forge_hibit.py](https://github.com/0x0funky/agent-sprite-forge/blob/b04eff2879d7197150dc0cc62ced638d3f0ddeb8/shared/forge_hibit.py)，上游 MIT 声明保留在 `art_backdrop_majority.py`。

原画已有清晰的像素边时，用 `backdrop --sampling nearest` 与默认的 `--sampling lanczos` 做同裁框对照。先在 `original.png` 看细杆、招牌笔画和暗处色带，再看 `scene.png` 是否因收色或局部明暗调整发生变化。最近邻只改变裁切缩放，非整数缩小可能让斜线断开。暗景出现横贯洞壁的亮带时，先试 `--stage 0` 保留原画暗部，再按实际光源补光。两版都用同一张角色和同一段待机比同屏。

已给一张透明角色原稿和一张背景原稿时，跳过生图。`master --key alpha --height 96 --canvas 128x112` 留出动作空间。先按实际母稿填矩形与支点，`idle` 计划可以让耳尖短促地弹一下，尾巴晚些才跟上。下例中松件的 `curve` 每帧一个 -1 到 1 的振幅，循环插值。`phase` 让整件推迟若干帧，`delay` 让波从根部传到末端。省略 `curve` 时用正弦。`weight` 用于重物，1 使其固定，勿把想动的部件包进固定矩形。

```json
{
  "fps": 8, "lockY": 94, "lift": 1, "direction": "right",
  "parts": [
    {"name":"ear", "box":[48,7,13,21], "root":[55,25], "tip":[57,9], "swing":[2,0], "phase":1, "delay":0.5, "curve":[0,0,-0.25,1,0.4,0,0,0]},
    {"name":"tail", "box":[24,64,25,29], "root":[46,68], "tip":[28,87], "swing":[1,2], "phase":2, "delay":1.5}
  ],
  "accents": [{"box":[84,23,4,3], "frames":[2,3], "from":"cc8833", "to":"ffe394"}]
}
```

需要提灯摆动但保持灯格、铃口宽度时，把外壳放进 `weight` 框，给连接处留出几行像素。可加 `"travel":[[0,0],[-1,0],[-2,-1],[-2,0],[-1,0],[0,0],[1,0],[1,0]]`，每帧一对相对母稿的整数偏移，向右、向下为正。它叠加在负重呼吸上，`delay` 只影响呼吸，`weight: 1` 时完全按手写轨迹走。框外连接处会过渡，太近的手臂、衣摆可能被带动。用逐帧图检查抓握和留白。重叠的硬件框必须使用相同参数。

`accents` 按原画布 `[x,y,w,h]` 中的精确颜色选像素，先换色再随部件移动。帧号从 0 开始，换入色也须取自可见母稿。颜色和坐标必须按实图替换。不要在锁脚行换色。逐帧看发亮的区域有无被手或武器盖住。动作审查报大面积闪色时先缩小身体起伏，再给局部不同节拍，不能删掉关键动作来消除告警。

`backdrop --relief 0.65 --glow 170,210,54,42,ff993d,0.32` 会先保留连贯的材质边，再在目标画面坐标 `(170,210)` 加半径 54×42 的琥珀色受光，最后统一收色。`--glow X,Y,RX,RY,RRGGBB,POWER` 可重复，强度和 `--relief` 都在 0 到 1 之间。中心对准实图光源，对照不加光时的同屏，避免灯罩过曝及人物背后的亮斑。两项默认关闭，已烘焙图不要再重复受光。

落日和天光的颜色相近时，即使用 `--light` 保住亮区，收色也可能把它们合成一块。从 `original.png` 分别取太阳和周围天光的代表色，用 `backdrop --protect fffbe8 --protect ffedc9` 在色板内预留两色。预留色也计入 `--colors`。它只固定候选颜色，实际像素仍选近色，不强行在画面上加色。回看 `scene.png`，确认光源边界可读。

大面积天空或相邻暗岩被合并时，试 `backdrop --palette-fit area --stage 0 --far 0`。`area` 细分相近的暗色，按原有面积分配色阶，亮区在拟合色板时不额外加权。小灯芯、眼睛大小的标志色可能丢失，可配合 `--protect`。`--light` 仍保护指定区域不被压平。默认 `balanced` 继续照顾小面积材质和亮部。先用相同的角色、动作、取景和采样对照两版，不同时改构图或补画。

收色后需要补水面倒影、招牌笔画、石台反光等手绘细节时，另存同尺寸的二值透明 PNG。透明处沿用 `scene.png`，不透明处是最终颜色。用原参数重跑 `backdrop`，加 `--patch paint.png` 并换新输出目录。合并后仍受 `--colors` 限制。先看无人景，再把新目录给 `dailies --backdrop`，用 `--previous` 与手修前对照。底稿、光源或取景变化后，先确认补画位置与色板仍然匹配。

### 灰度分层换色

```sh
npm run --silent gk:art -- layers --example snow-kiln --out work/kiln
npm run --silent gk:art -- layers --plan work/kiln/plan.json --out work/kiln-again
```

打开 `work/kiln/index.html`，在 640×360 原大切原彩、灰度底稿、松烟青和晚霞紫。先看林线、窑火和雪道交界，再单看窑屋与遮罩。示例采用 [雪窑原分层](snow-kiln/scenery.mjs)。远山和窑屋各有色阶，窑屋按这张画里偏暖的砖、灯、火位置留出黑色保护区，雪道和近栏整层保护。页面默认原彩。用 `report.json` 的 `views[].scene` 取合成图，`views[].layers` 取同顺序的原尺寸 RGBA。分层大小按每套引用的 PNG 合计，保护层在磁盘只存一份。

自己的 `plan.json` 可以沿用导出的配方。每张 PNG 都是同一画布，路径相对配方，放在配方所在目录或其子目录。下面两层同样亮的雪，可分别偏青、偏紫。用独立 `protect` 层保留演员、道具、碰撞边和 UI。

```json
{
  "layers": [
    {"id":"山", "image":"sky.png"},
    {"id":"屋", "image":"house.png", "gray":"values.png", "mask":"wall.png"},
    {"id":"路", "image":"floor.png", "protect":true}
  ],
  "variants": {
    "日暮": {
      "山":[[0,"#101830"],[90,"#436876"],[255,"#acf4ff"]],
      "屋":[[0,"#150e28"],[80,"#543868"],[255,"#e8caff"]]
    }
  }
}
```

- `layers` 从后到前。`image` 是原彩，`gray` 只供明度，省略时取原图的 Pillow 灰度。重建时沿用导出的独立灰度图。换母稿时同步换灰度图或删掉对应 `gray` 重新生成，复查遮罩。
- 每个候选给所有可改层各写一条色阶，保护层不填。灰度从 0 到 255 严格递增，区间内逐通道线性插值，超出两端取端色。原图的透明度保留。`mask` 使用灰度或非全不透明的 alpha 通道，白色全改，黑色不动，中间值只混合颜色。两种同明度材质要用不同颜色时分层，或先用遮罩保护其中一种。
- 换色和运动诊断都只读本地文件，每次指定新输出目录。离线合成不含游戏额外的受光、攻击或 HUD。选稿前用相同站位、动作和光照回到游戏核对暗处、亮处和繁忙画面。

### 运动稳定性与相邻帧

```sh
npm run --silent gk:art -- stability --example snow-kiln --out work/kiln-motion
npm run --silent gk:art -- stability work/kiln-motion --plan work/kiln-motion/plan.json --out work/kiln-replay
npm run --silent gk:art -- stability work/look1/motion.apng --fixed 2 2 24 24 --out work/corner
```

打开 `work/kiln-motion/index.html`，先关「标差异」看原速，再选区域和「下一处跳变」。这段 16 帧离线合成刻意让瓦脊在 4 → 5 闪白、5 → 6 恢复，远山在 9 → 10 多向左移一格、10 → 11 回位。固定的冰棱和单独跟踪的近栏可作反例。窑火添柴按有意动画排除，转镜没有同点投影记为未测。逐对数据在 `report.json`，审片目录带按原时长排列的 `atlas.json` 和帧，可供重建。

支持按文件名自然排序的单帧 PNG 目录、`gk:art` 图集或含 `atlas.json` 的目录、APNG、动画 WebP 与 GIF。保留逐帧时长，未定时的图用 `--fps` 或图集帧率，缺省 24。`--fixed X Y W H` 快查声明静止的区域。复杂运动用 `--plan`。下例对应三帧，坐标是原生屏幕像素，向右、向下为正。

```json
{
  "jump": 32,
  "tracks": [
    {"name":"铭牌", "mode":"fixed", "box":[4,4,32,12]},
    {"name":"瓦脊", "mode":"pan", "box":[40,85,150,60], "offsets":[[0,0],[-2,0],[-4,0]]},
    {"name":"石柱", "mode":"turn", "samples":[[[90,80],[92,82]],[[97,79],null],[[103,78],[104,80]]]},
    {"name":"灯罩", "mode":"object", "box":[35,21,10,8], "offsets":[[0,0],[3,1],[4,1]], "exclude":{"2":"点灯"}}
  ]
}
```

- `box` 是基准区域 `[左,上,宽,高]`。固定层保持屏幕坐标。平移层给每帧相对基准的**累计画面位移**，按两帧重叠区域比较，新露出的边缘不计。各视差层分别给位移。物体须用自己的框和位移，或像转镜一样给同点采样。
- `samples` 按帧、按固定点序记录同一表面点的屏幕投影。被遮或缺对应时写 `null`，不能把转镜当整屏平移。无投影、无重叠或没有共同可见像素不出稳定结论。`mask` 可指定全画幅可比遮罩，`masks` 如 `{"1":"clear-1.png"}` 再限定该帧。两帧的透明度和遮罩值都大于零才比较。`exclude` 按从零开始的帧序记录原因，排除涉及该帧的所有相邻对。取样范围要避开有意动作和前后景交叠。
- 帧对只查顺序相邻帧。`jump` 是预乘 RGBA 最大通道绝对差阈值，默认 32。按后帧坐标标记峰值和变化范围。有足够内部像素时，额外试 ±2 像素的整数偏移，只有偏移明确且同一片内部区域误差至少下降四分之三才提示漂移。稀疏投影仅报告采样跳变。重复纹理、细小位移和未标注动作仍需复看，不能据此判定美术质量或自动修帧。

## 三维模型的两条像素路线

- **二维 · Pixel Stage** 可直接使用手绘图集。从模型预制固定角度素材时，可搭配 **Pixel B** 离线出图。在框架根目录运行 `npm run pixel:b`，新建的仓外 SDK 游戏运行 `npm run gk:pixel-b`。使用 Python、Pillow、NumPy、SciPy，无需运行三维编辑器。默认使用 [月叶书店](pixel-b/shop.glb) 与 [材质配方](pixel-b/shop.json)，在 `.local/pixel-b/` 生成 16、24 像素／米的日夜透明 PNG，锚点为 `(160,272)` 与 `(240,408)`。已有同名输出会被替换。
- `npm run pixel:b -- --model art/hall.glb --recipe art/hall.json --out .local/hall` 适用于兼容书店命名和缓冲布局的 Sculta 0.5.1 米制、Y 向上建筑。配方控制主坡、窗饰、灯位、门板和材质色阶。渲染保留原来的 45° 方位、30° 俯角及取景范围。未分区的普通 GLB 要先做适配，不能仅改名。日夜 PNG 已烘焙光照。
- **三维 · [Pixel World](../../packages/plugin-pixel-world/README.md)** 适合绕行看背面，也适合固定机位中由地形和物体位置决定的遮挡与跨物体投影。新作或整体升级先[同镜头比较](../../.agents/skills/pixel-art/references/pixel-world.md#在同一处比较)。在框架根目录运行 `npm run pixel:world`。此路线直接用三维几何，不依赖 Pixel B 的输出或 Python。
- 制作新地形和水系时，在上述地址打开 `/mill/`。`npm run pixel:landscape -- --init art/mill` 复制可改的水磨坊，仓外用 `gk:pixel-landscape`。见[搭建新场景](../../packages/plugin-pixel-world/README.md#搭建新场景)和[选型与验收](../../.agents/skills/pixel-art/references/pixel-world.md)。
- 两套选稿都需显式开启。二维分层选[局部夜灯](#局部夜灯)，三维场景选 [W3 穿林日色](../../packages/plugin-pixel-world/README.md#可选画法穿林日色)。已有项目按需选用，已烘焙夜景不能再当作未受光底色。

### 固定机位动态场景

`npm run pixel:studio` 打开「动态场景」，第一次选用时从随附的书店和钟表铺模型生成雨后桥头。只打开旧页签不会生成场景。需要保存资源时，从根目录执行以下命令。仓外把命令换为 `gk:pixel-b` 和 `gk:pixel-studio`，它们调用所关联框架的出图工具。浏览器预览和游戏播放都只需导出文件。

```sh
npm run pixel:b -- --environment bridge --out .local/bridge
npm run pixel:b -- --environment bridge --lamp hidden --out .local/bridge-moved
npm run pixel:studio -- --environment .local/bridge/scene.json --environment .local/bridge-moved/scene.json
```

调色台和游戏使用同一套像素合成。先播放雨夜，暂停后用左右方向键按 1/30 秒前后看。选「原版」检查静态底板，选「仅水面」检查雨圈、灯影和浮叶，再看「完整环境」。切换晴日、雨中、雨后和雨夜，熄灭一盏灯检查灯体、湿石和水中亮带。`--lamp hidden` 从源头移动西灯，区别于关灯。重出时省略该项或传 `--lamp edge` 可恢复。`projection.json` 中的 `clear` 和 `flatPixels` 记录碎光扰动之前的可见投影样本和覆盖像素。镜水庭院用 `--environment court --model <本地兼容的 Vesper Hall GLB>`，需要与随附 `hall.json` 匹配的分区和开口。礼堂模型不随工具分发。

调波幅、波速、碎光、风力、风向和枝叶摆幅，或分别停用水面、倒影、花木、降雨。对照原配方时停在当前时刻，返回调整后再播放。可导出当前原尺寸 PNG 和 `pixel-b/environment-look-v1` 配方。配方保存天气、开关、风与水参数，不保存画面时刻、游戏状态或镜头。将下载的配方放到工作目录，用下列命令重导，`--out` 须为新目录。

```sh
npm run pixel:b -- --environment .local/bridge/scene.json --look pixel-environment-look.json --out .local/bridge-v2
npm run pixel:studio -- --environment .local/bridge-v2/scene.json
```

重打包已有分层时保持图层像素和锚点，重新生成周期波纹图。仅调风或水时，直接导入和保存 `look.json` 即可。旧 `scene.json` 可继续播放，缺少项目源时不能恢复物件的被遮面。不要对已上色的底板再做整景光照。

#### 从项目源搭景和返修

```sh
npm run pixel:b -- --environment bridge --init art/canal
npm run --silent pixel:b -- --environment art/canal/source.json --inspect
npm run pixel:b -- --environment art/canal/source.json --out .local/canal
npm run pixel:studio -- --environment .local/canal/scene.json
```

`--init` 把 `source.json` 与所用模型、材质复制到新目录。镜水庭院用 `--environment court --model <礼堂.glb> --init art/court`。目录可整体移动，外部项目沿用 `gk:pixel-b`。模型、配方与 PNG 使用项目内相对路径和正斜杠。按素材许可保管源件。游戏只带 `scene.json`、`files` 列出的 PNG 及需要的 `look.json`，不发布 `project/`、改稿单和选区。

- `pixel-b/environment-source-v1` 用正交机位 `ortho`，画幅 `width`、`height` 为原生像素，密度 `ppm` 为 16 或 24，`level` 是相对路面的水平水面高度，单位米。`objects` 依次给出唯一 `id`、显示名 `label`、共享 `asset` 和 `at`。`at` 始终用每米 16 格的投影平面坐标，向右、向下为正。换密度无需换算锚点。`locked:true` 禁止改稿移动。
- 桥头的 `terrain:{"kind":"canal","bridge":true}` 保留石桥和原岸线。另起布局时可改成 `{"kind":"canal","shore":[[0,245],[704,306]],"landing":[[0,390],[704,480]]}`，两条折线按横坐标递增，分别定义远岸和近岸，移除原桥及沿岸固定布景。按新岸线摆放物件。庭院保持原画幅、密度、水池、礼堂和长廊，西灯、东灯、常春藤与睡莲可移。
- 运河 `assets` 可复用 `building` 的 `model` 和 `recipe`。支持有配套 Pixel B 材质的 Sculta 米制建筑。`lamp` 按实例顺序占用至多两路开关，位置在岸上。`roof` 和 `post` 的 `size` 按宽、深、高填写米数，`at` 为底面中心。灯心、镜面遮挡、湿石落光、遮雨和檐滴随几何重算。固定柱遮住水面，浮叶会保留下方的干净水层。
- `plant` 与 `pad` 可复用源中 `ivy`、`lily` 和半径，或指定 `image` 和原生像素支点 `anchor`。索引 PNG 的 255 为空，0–83 按 [街景色阶](pixel-b/clock_street/avenue.py) 每组七色。自带图片的 `plant` 另填 `motion` 为 `grass` 或 `vine`，放在水面和开关灯差分之外的固定背景上。`pad` 在可见水面内浮动。
- 顶层可选 `patches` 逐层合入二值透明 RGBA PNG。`{"image":"crest.png","on":"shop","at":[-4,-30]}` 相对物件落点，只覆盖物件可见像素。省略 `on` 时 `at` 固定在场景平面，可用 `sky` 限定单一天气。手修用于最终静态表面，不重算发光与反射，不覆盖动态水面和花木。

调色台点物件查看来源和范围，先点「保护」再选要移动的物件。复制改稿单给 AI，用 `--inspect` 的 `revision` 校对 `base`，只修改 `changes` 中的目标坐标。下面示例把西岸灯移至岸墙后，保留东灯。将 `base` 替换为所用版本，存为 `art/move.json`。

```json
{"kind":"pixel-b/environment-edits-v1","base":"填写 revision","changes":[{"id":"west","at":[77,225]}],"protect":["east"]}
```

```sh
npm run pixel:b -- --environment art/canal/source.json --select art/move.json --out .local/review
npm run pixel:studio -- --environment .local/review/original/scene.json --environment .local/review/scene.json
npm run pixel:b -- --environment art/canal/source.json --edits .local/review/selection.json --out .local/approved
```

`--select` 同时保留原稿和候选。黄色差异是四天气和开关灯组合的底板差异合集，保护检查还包括物件覆盖与受光表面标记。动态波纹随时间产生的差异不在图中。切换场景或重载同一路径的新导出时保留时刻和预览模式，灯组数量相同时沿用当前调节。恢复可返回上一份成功载入的导出。选区和差异不会写进 PNG。`--edits` 校验源文件、改稿单和预览文件后复用候选图层。遇到 `STALE` 从当前源重新预览，遇到 `PROTECTED` 改位置或处理遮挡，保留保护项。后续改稿使用选定版本的 `project/source.json`，所有输出写入新目录。

##### 在整景里改一扇窗

运河场景的 `building` 实例可加 `"look":"looks/clock.json"`，指向项目内已选的单栋 `pixel-b/v1` 或 `pixel-b/v2` 配方。v2 校验原模型和材质来源，v1 沿用部件与色板校验。两栋楼可引用同一份模型，分别保存自己的配方和 `adjustments`。省略 `look` 时沿用场景默认画法。`--look` 仍用于整景天气、风、水和岸灯。

从上一份导出的 `project/source.json` 运行 `--inspect`，或在调色台点一扇可见的窗。选中建筑后可改选部件、玻璃或供电区。先保护邻窗、入口和东岸灯，再选中目标，点「复制改稿单给 AI」。单栋配方以内容摘要表示。用改稿单里的 `base` 和 `protect`，沿用上方预览和应用命令。以下示例只改雨夜中橱窗。

选中橱窗玻璃、供电区或岸灯时，先看当前天气的可见发光像素、通过遮挡的水面样本与湿石候选范围。比如钟表铺中橱窗能照到湿石，通向水面的光路被挡住。要改水中亮带，可先选西岸灯。切换天气或岸灯开关后提示随之更新。复制给 AI 的改稿单也会附上受光依据。

- 同版本 `editor.json` 和 `--inspect` 的 `lightHints.lights` 按 `实例/供电区` 或岸灯 ID 保存各天气的 `visiblePixels`、`waterSamples`、`wetPixels` 和 `wetBounds`。`reason` 区分 `clear`、`unpowered`、`bank`、`geometry`、`noReceiver` 和 `unknown`。水面样本可能重合，湿石候选也会受邻灯与最终合成影响。确认实际改动量仍用候选差异图。
- 旧稿缺少同版本标注时显示未知。点选不重绘。需要新标注时从源稿导出到新目录，保留原稿，按新 `revision` 制作改稿单。

```json
{"kind":"pixel-b/environment-edits-v1","base":"填写 revision","changes":[{"id":"clock","target":"power-middle","sky":"night","power":false}],"protect":["clock/power-left","clock/power-right","clock/power-entry","east"]}
```

- `sky` 精确指定 `sun`、`rain`、`after` 或 `night`。晴日不供电。按 `targets[].skies` 选天气，供电用 `power`，调色用 `ramp`（如 `{"61":46}`），原色号见 `slots[sky]`。同一目标和天气的色号逐项合并，断电保留玻璃配色。关掉窗光会重新合成湿石、光晕和未被挡住的水面灯影。玻璃可以改色，运河动态灯影仍按暖色表现亮度。
- `protect` 接受整件或 `实例/部件`。整栋移动会影响其所有部件。不可见、无效果、手修覆盖和保护冲突会拒绝出稿。导出最多标注 255 个可见部件和灯区。差异栏可分看直接修改和关联变化，包含原位水面信号，实际波纹位置随播放时刻变化。回到对应天气查看。
- 从导出的 `project/source.json` 续改会自动找相邻原稿。独立源可加 `--reuse .local/canal` 指定旧导出。项目源、资产、画法、整景配方和文件记录匹配才可复用，缺少有效记录时重新绘制。`reuse` 列出实际复用的原稿、建筑投影和图层。移动物件或涉及自定义动态植被图集时重新合成各天气。`export.json`、`facade-*.npz` 和差异图只供制作端使用。

转镜项目在同一调色台切换到 Pixel World，按[单灯调整](../../packages/plugin-pixel-world/README.md#可选单灯调整)点选可见灯芯，保护其余灯具并复制实时配方。选[森林池塘 · 临水](../../packages/plugin-pixel-world/README.md#森林池塘与湿石)可在同一姿势下核对移动提灯、湿石和水中碎光。

**自己的分层**　从导出的 `scene.json` 和相邻 PNG 开始。保留 `pixel-b/environment-v1` 的原生画幅、像素密度 `ppm`、水位 `level`、四份天气底板和 `surface`。`files` 用图层名指向同名 PNG，坐标以左上角为原点，向右、向下为正。无水场景可省略 `pool` 及其贴图，无植被可省略 `plants` 及其贴图。无灯组时 `lamps`、`aprons` 填空数组并省略断电差分。完整字段见[场景类型](../../packages/plugin-pixel-stage/src/environment/model.ts)。

| 图层或标注 | 用法 |
| --- | --- |
| `sun`、`rain`、`after`、`night` | 全图原色底板，保留静态镜像，去掉空中雨丝。除晴日外，每种关灯组合提供一张同尺寸 RGBA 差分，如 `night-1`，只在替换像素处 alpha 为 255。最多两组独立灯，`off` 按 `lamps` 顺序取位。 |
| `surface` | R 为到投影接地点的高度差，G 区分露天水面 1、湿石 2、檐下 3、前景 4、建筑 5、树冠 6、受遮雨保护的水面 7，B 的 255 标示额外挡雨区。水域中的固定墩柱始终留在池面之外。 |
| `pool-*` | 自 `pool.top` 向下裁切。`bed` 的 R 为水色强度，零表示非水面，G 为离岸衰减，B 为池底暗纹。四天气同名水层保留未扰动的建筑反射。`glass` 默认按暖光、青光、红光存储。若 `pool.glassBySky` 为真，RGB 依次存雨夜、雨中、雨后的暖光强度，需使用支持该字段的 Pixel Stage。`lamps` 的 RG 为两组灯影，B 的低七位为浮叶组序号（从 1 起），最高位为花头。`waves` 单独使用 512 × 256 周期图。 |
| `vegetation*`、`flag`、`eaves` | 索引图按画序记录各组支点与矩形，255 为空白，`bare` 按晴、雨、雨后、夜顺序压紧被遮区域的原色，`shade` 标出树影和受影区域。檐滴由出发点和落地线决定。塔旗单独给出边界与固定端。 |

**在游戏中使用**　将输出目录放入游戏的静态资源目录，使用包含此能力的 `@game-kit/plugin-pixel-stage` 和兼容的 PixiJS 8，在 `host` 元素就绪后挂载。使用已有舞台时直接传入该舞台即可。无需 Python、GLB 或 Three.js 运行时。

```ts
import { createPixelStage, loadPixelEnvironment, mountPixelEnvironment } from '@game-kit/plugin-pixel-stage';

async function openGarden(host: HTMLElement) {
  const player = await loadPixelEnvironment('./garden/scene.json');
  const { width, height } = player.scene;
  const stage = await createPixelStage({ host, viewport: { artWidth: width, artHeight: height } });
  const layer = mountPixelEnvironment(stage, player);
  layer.look.sky = 'after';
  return () => stage.destroy();
}
```

默认挂在像素空间 `backdrop`，每个实例使用一张原尺寸纹理。游戏可移动和缩放 `layer.sprite`，关闭自动推进用 `layer.playing = false`，再由表现时钟调用 `layer.draw(seconds, [{x, y, age, radius}])`。坐标和半径用原画像素，`age` 为 0–1 的当前进度，每帧传仍在生效的扰动。`stage.reducedMotion` 启用时保留静态底板。单独换景用 `layer.destroy()`，销毁舞台也会释放已挂载的画布和纹理。独立画布用 `player.draw(seconds, look, 'full')` 后显示 `player.canvas`，退出时由调用方 `player.destroy()`。不要让两个舞台共享一个播放器。玩法和碰撞由游戏决定。

`npm run verify:pixel-environment` 从源重出桥头并检查灯位、四天气、同帧寻址、调色台、Pixi 显示和释放。传 `--model <礼堂 GLB>` 增加庭院，传 `--sdk <候选 manifest.json>` 从隔离安装的 SDK 复验。默认结果位于 `test-results/pixel-environment/`。

### 方案 B 由 AI 改稿

**直接说画面目标**，例如「屋瓦试试陶红和靛蓝，花和书脊别跟着变。只在晚上让长窗暖一点」。由对话中的 AI 执行本地工具，不需要你填写色值。也可在调色台点选部件，点「看范围」查看归属，复制改稿单给 AI，内含当前配方。网页不连接模型，不会自动发出内容。AI 返回对比图和 `review.json` 后，可直接看图回复「第二版继续改」，也可在调色台导入看日夜、撤销或导出。点选稿名才应用，保护原有草稿不被静默替换。**本轮原稿**是传给 AI 的起点，**对照原版**始终指工具默认值。

```bash
# 仓外用 gk:pixel-b、gk:pixel-studio；自有模型沿用同一 --model 和 --recipe
npm run --silent pixel:b -- --inspect
npm run --silent pixel:b -- --edits tools/asset-pipelines/pixel-b/shop-edits.json --out .local/pixel-b/round-1
npm run pixel:studio -- --review .local/pixel-b/round-1/review.json
# 选定版本可以原样批量出图；续改时另加 --edits 新改稿单.json，并换空的输出目录
npm run pixel:b -- --look .local/pixel-b/round-1/indigo/look.json --out .local/pixel-b/selected
```

- `--inspect` 返回 24 px/m 下实际可见部件的 ID、名称、左上原点的 `[x,y,w,h]`、材质和日夜常用颜色、当前调整、参数范围与输入示例。按模型节点和材质选择，非全图按色替换。[书店材质配方](pixel-b/shop.json) 的 `parts` 按顺序匹配，`prefixes` 与 `materials` 同时给出时两者均须匹配，列表内任一项即可。未命中按 `material:材质名` 分组。可见面决定归属，不能选到被遮住的面。
- `--edits FILE`（`-` 读标准输入）接收[示例](pixel-b/shop-edits.json)中的 `variants` 数组，每轮 1–6 稿，独立叠加在同一份 `--look` 上。`id` 用小写字母开头、后接小写字母、数字、`-`、`_`，最长 40 字符；`title` 用于界面。`parts` 只写需要改变的字段，`null` 删除已有局部覆盖。`tint` 是目标色相和色彩倾向，不是纯色覆盖；按原亮度从黑经目标色到白保留明暗层次，`amount` 为混合比例 0–1（默认 1）。`brightness`、`saturation`、`contrast` 为 0–2 倍（默认 1）。`day` / `night` 可单独覆盖上述属性。底层仍按 64 色板选阶，分部件调整后成品总色数可超过 64。
- `lighting` 局部填写全局 `sun` 直射、`shadow` 接触暗部、`lamps` 夜间灯照、`windows` 夜间窗光扩散（0–2 倍）。改窗玻璃颜色用 `parts.windows`，不要用全局窗光。`protect` 列出不得改变的部件 ID；任一帧误改、透明轮廓变化、目标不可见或整稿无像素变化则拒绝交付。其他部件是否合意仍看图与 `changes`，不会自动评分。
- 改稿目录须新建或为空，避免覆盖上一轮。`compare.png` 为 16 px/m 昼夜对照；`base/` 与各稿目录有两档日夜透明图和完整 `look.json`；`review.json` 带全套配方与四张图相对本轮原稿的分部件改动像素数，调色台核对模型与材质文件后载入。旧 `pixel-b/v1` 配方仍能复用。命令成功返回 JSON，参数或保护检查失败返回非零退出码和错误说明。

### 只改选区，保留上轮选稿

在框架根目录运行。下例先改书店主坡瓦色，再从陶红稿出发只提亮夜间长窗。每个 `--out` 使用不同的新目录。`--select` 生成预览和 `selection.json`。核对目标、范围、候选与保护项，确认后把这份文件交给 `--edits`。两步使用相同的模型、材质和起始 `--look`。示例均可复制后另存改写。

```bash
npm run pixel:b -- --select tools/asset-pipelines/pixel-b/shop-select.json --out .local/slope-check
npm run pixel:b -- --edits .local/slope-check/selection.json --out .local/slope
npm run pixel:studio -- --review .local/slope/review.json
```

```bash
npm run pixel:b -- --look .local/slope/terracotta/look.json --select tools/asset-pipelines/pixel-b/shop-windows.json --out .local/window-check
npm run pixel:b -- --look .local/slope/terracotta/look.json --edits .local/window-check/selection.json --out .local/window
npm run pixel:b -- --look .local/window/windows/look.json --out .local/window-replay
```

- 预览目录每稿下有 `scope-*.png` 和 `proposal-*.png`。前者用金色标出允许改动的范围，后者是未叠标记的试色图。`selection.json` 逐帧列出命中、实际变化和越界数，提交成功后也会保留一份。只改夜窗时，白天的范围图无金色，试色图等于起始稿。
- [主坡稿](pixel-b/shop-select.json)使用 `pixel-b/edits-v2`。`selections` 中每项有稳定 `id`、显示名 `label`、只读 `rule` 和沿用部件参数的 `style`。主坡取可见主屋覆面、三种瓦材、与指定坡向同向的非补边像素。它比 `parts.roof` 更窄，排除了屋脊、肋条和招牌小屋顶。当前按随附书店模型和材质配方的文件摘要开放此映射。每档重新计算，1–16 个选区必须有命中且不能重叠。同一 `id` 续改时保留原规则，完整替换该选区的样式。
- [夜窗续改](pixel-b/shop-windows.json)用 `scope.part` 和 `scope.period` 限定实际允许变化的像素。玻璃亮度设为 `1.25`，白天及窗外不变。全局 `lighting.windows` 还会照亮附近石墙，越界会报 `SCOPE`。`protect` 始终逐帧检查。
- [查询契约](selection/contract.json)中的 `version` 和 `domain` 表示规则语法和领域词表。带选区的 `pixel-b/v2` 配方保存规则、样式和源文件摘要，`pixel-b/review-v2` 保存本轮原稿与各候选。原有 v1 配方和报告仍可使用。旧工具无法识别 v2 时请使用本仓库的正式入口，勿删字段或改版本号。`STALE` 表示来源或预览内容已变，保留原稿，用新的输出目录重新预览并核对差异。不要修改 `selection.json` 或跨稿复制掩膜。
- 在调色台的「局部改稿」中选「主屋坡面」，点「看范围」会淡化范围外的像素。切换日夜与密度检查底栏像素数。复制改稿单会附上目标规则。单纯查看范围不会改写旧配方。选中稿件后可撤销、导出配方或保存无标记的原尺寸 PNG。高级手调的共享色板和受光始终影响整栋。

### 局部夜灯

**点亮整组和只调整玻璃是两次不同的操作。** [书店夜灯](pixel-b/shop-night.json)在原来的夜景上点亮长窗、横档、窗侧与入口近阶，保留屋顶、原灯具和白天。下例再用[玻璃续改](pixel-b/night-glass.json)把玻璃亮度调到 112%，不重画窗外的落光。每次预览后先核对 `scope-*` 和 `proposal-*`，再提交。两轮都留下原稿，想恢复就用上轮 `look.json` 重出图。

```bash
npm run pixel:b -- --select tools/asset-pipelines/pixel-b/shop-night.json --out .local/night-check
npm run pixel:b -- --edits .local/night-check/selection.json --out .local/night
npm run pixel:b -- --look .local/night/lit/look.json --select tools/asset-pipelines/pixel-b/night-glass.json --out .local/glass-check
npm run pixel:b -- --look .local/night/lit/look.json --edits .local/glass-check/selection.json --out .local/glass
npm run pixel:studio -- --review .local/glass/review.json
```

- `--inspect` 返回 `presets`。只用当前模型列出的 `pixel-b/night-v1` 规则、原 ID 和 `pixel-b/edits-v2` 格式；`style:{}` 表示启用该区画法，并非空操作。`night-glass` 为玻璃，`night-trim` 为书店横档和饰件，`night-returns` 为窗侧与窗台，`night-entry` 为门口与近阶。只用 `night-glass` 就不会另加落光。白天掩膜为空，样式用 `night` 或共享值，不写 `day`。规则与改稿单不可改用旧 `pixel-b/v1`。
- [礼堂夜灯](pixel-b/hall-night.json)在第一轮代替 `shop-night.json`。所有命令（含调色台）另加 `--model art/academy.glb --recipe tools/asset-pipelines/pixel-b/hall.json`，路径换成自己导出的配套模型。原窗和加宽窗可用同一份[礼堂标注](pixel-b/hall.json)，但必须各自从模型重新预览，不能跨用稿件。GLB 不随这份示例配方分发。仅支持与书店或礼堂同构的米制构件：正 X 双窗或正 Z 排窗、正 X 入口。`night` 标注声明开口朝向、窗组、窗台、门洞和平台；实际落光还取决于开口宽度、面向、距离和已有灯光。未标注时不要按亮度、截图坐标或整阶材质替代。
- 在调色台点「局部夜灯 → 全部点亮」或单独选受光区。点亮后可调玻璃亮度，用「看范围」检查已启用的区域。再点单区可还原该区，撤销可找回它的自定义样式。「对照原版」不改配方。浏览器只改草稿；需要带保护项和范围校验的交付仍用命令行预览、提交。

### 原色板内的分区色阶映射

需要限制用色时，在「方案 B → 局部夜灯」点「全部点亮」，再点「套用 3 区色阶预设」，给玻璃、入口及窗侧分别换色。只想改一处，就在「局部改稿」下拉框选已点亮的区域，点「分区色阶」里的单区预设。打开「从 64 色板指定替换」，选择原色号，再点目标色格。列表只显示当前图中选区用到的色号。点回原色取消这一格的替换，「还原本区用色」清除该区当前时段的调色，保留夜灯。撤销可取回套用前的样式。导出的配方可继续改稿或交给 `--look` 重出图。

以下命令沿用上节选好的 `.local/night/lit/look.json`。[分区示例](pixel-b/night-ramps.json)给出三份**独立**候选，任选一稿，也可以把多个目标放入同一稿的 `selections`。续改时只提交这次要改的选区，其他选区沿用上一步。换礼堂模型时沿用上节的 `--model`、`--recipe` 和对应起稿。

```bash
npm run --silent pixel:b -- --look .local/night/lit/look.json --inspect
npm run pixel:b -- --look .local/night/lit/look.json --select tools/asset-pipelines/pixel-b/night-ramps.json --out .local/ramp-check
npm run pixel:b -- --look .local/night/lit/look.json --edits .local/ramp-check/selection.json --out .local/ramp
npm run pixel:studio -- --review .local/ramp/review.json
npm run pixel:b -- --look .local/ramp/glass/look.json --out .local/ramp-replay
```

- `--inspect` 列出当前稿 `palette`、可用示例 `ramps` 和已有选区的 `slots["16"|"24"]["day"|"night"][选区ID]`。两档可能用到不同色号。先选对象，再看它受光后的原色号。颜色相同的其他部件不会跟着换色。
- 在 `pixel-b/edits-v2` 的选区内写 `"style":{"night":{"ramp":{"60":45,"61":46}}}`。键为无前导零的十进制色号字符串，值为整数，均在 0–63 内。每格只映射一次，未列出的原色号保持原样。可用 `style.ramp` 共用整表，`day.ramp` 或 `night.ramp` 整表覆盖该时段。夜灯只在夜晚生效。续改同一选区会完整替换它的样式，需带上想保留的时段和色号。
- 对使用映射的时段，整张图只取当前配方的 64 个色格。`PALETTE` 指出同一时段仍有自由调色的选区或部件。可以在一次改稿中把冲突选区一起换为色阶表，或先从没有冲突的稿件起步。不要为了限色重绘选区外的像素。夜间映射启用时玻璃亮度滑条锁定。高级手调里的共享色板、受光仍作用于整栋。旧稿不指定 `ramp` 时沿用原画法。

### 末班灯街：橱窗、门灯与整店打烊

`npm run pixel:studio -- --clock`（仓外 `npm run gk:pixel-studio -- --clock`）打开铜摆钟表铺。三个橱窗、门灯与入口可分别开关。三个橱窗全灭时，入口和路面仍有光；「整店打烊」才切断四区供电。点「局部改稿 → 中橱窗玻璃 → 套用薄荷青」，再打烊、重新营业，玻璃会恢复选定颜色。「单看钟表铺」导出透明建筑，街景视图导出整幅。书店、街面和建筑各自取色，不把街景再当成建筑底色。

```bash
npm run pixel:b -- --clock --inspect
npm run pixel:b -- --clock --select tools/asset-pipelines/pixel-b/clock-power.json --out .local/clock-check
npm run pixel:b -- --clock --edits .local/clock-check/selection.json --out .local/clock-review
npm run pixel:studio -- --clock --review .local/clock-review/review.json
npm run pixel:b -- --clock --look .local/clock-review/closed/look.json --street --out .local/clock-closed
```

- [关灯](pixel-b/clock-power.json)含整店和逐窗四个候选。使用 `--inspect` 返回的 `pixel-b/circuits-v1` 规则及 ID，`style.night.power` 必须为布尔值。按需组合 `power-left/middle/right/entry`。玻璃用 `glass-left/middle/right` 的 `style.night.ramp`，与开关分开保存。断电时玻璃改色休眠，不要借全局 `lamps` 或 `windows` 假装熄灯。白天不受夜间开关影响。
- [重新营业](pixel-b/clock-open.json)、[中窗改色](pixel-b/clock-mint.json)、[还原中窗颜色](pixel-b/clock-restore.json)沿用同一预览和提交流程。续改必须在两条命令中都加同一 `--look`，每步用新目录。复用旧稿时保留完整 `source`、规则和其他选区。
- 直接 `--clock --out <目录>` 生成 16／24 px/m 日夜透明图。另加 `--street` 在新目录一起生成昼、黄昏、夜间合图，和营业时的受光参考图 `street-receivers-*`（金：入口，橙：路面，青：中窗，紫：前景，蓝：被遮挡的台阶）。黄昏是由同组日夜稿混色的固定时段。单独渲染，不与预览或提交合用。街道与书店按配套[钟表铺模型](pixel-b/clock.glb)及[材质标注](pixel-b/clock.json)布局；其他建筑要自己声明三组侧窗、正门、灯芯、遮挡件和受光面，不能照搬钟表铺街面。

### 手动调色与布光

`npm run pixel:studio`（新建的仓外 SDK 项目用 `npm run gk:pixel-studio`），按终端地址打开 [调色台](http://127.0.0.1:5198/)。仅监听本机，使用前需要安装框架开发依赖。`-- --port 5200` 可改端口。两个页签使用不同配方，草稿自动保存在当前浏览器、当前地址；切换模型时 B 按模型和材质配方路径独立保存。要跨项目或跨浏览器复用请导出 JSON。撤销 / 重做支持 Ctrl+Z / Ctrl+Shift+Z。对照原版时保留当前构图并锁住调节区，返回调整后再导出。全部还原也可撤销。

- **方案 B** 首次计算需 Python、NumPy、Pillow、SciPy。优先用上面的 AI 改稿流程。需要手动精修时，展开「高级手调」，点建筑取色或直接选 64 色板。点色块或输入六位 HEX。整排联动对八个颜色加相同 RGB 差值，超出范围会截断。共享色格会影响多个部件，局部改稿在此基础上计算。保存 PNG 是当前密度、当前时段的原尺寸透明图，不带预览底色或选区标记。导出的 `pixel-b-look.json` 包含颜色与光照参数，v2 另存选区与来源，不含模型文件或固定密度。下面两条命令使用同一模型与材质，后一条按配方重出四张图。

  ```bash
  npm run pixel:studio -- --model art/hall.glb --recipe art/hall.json
  npm run pixel:b -- --model art/hall.glb --recipe art/hall.json --look art/pixel-b-look.json --out .local/hall-tuned
  ```

- **[Pixel World](http://127.0.0.1:5198/#world)**：直接打开此页签不启动 Python。需要 WebGL 2。选「W3 穿林日色」后调整「铜环高光」，切换光色预设时保留画法与高光。画法切换保留当前镜头与时刻。PNG 是当前画布截图。原版导出 [`pixel-world/v1`](../../packages/plugin-pixel-world/README.md#复用调色台配方)，W3 导出 [`pixel-world/woodland-v1`](../../packages/plugin-pixel-world/README.md#可选画法穿林日色)，包含 `lighting` 与 `brassHighlight`，不含镜头、动作和物件布局。
- **[林下追光](../../packages/plugin-pixel-world/README.md#可选画法林下追光)**：在实时页选择密林路线，「穿枝」查看角色与前景，「回望」查看铜环副线。`pixel-world/woodland-v2` 另存 `crownCutout` 和 `wideRing`，布尔值互相独立，不把动作进度或角色坐标写入画法。原版对照保留同一密林布局和姿势，关闭两项并恢复基础光照。只比较一项时单点对应开关。要自己走动和挥剑，用 `pixel:world` 的 `?style=passage`。
- **[林间归火](../../packages/plugin-pixel-world/README.md#林间归火)** 在 Pixel World 页点「套用林间归火」应用冷暗林地、远雾和暮色布光。单点「归火画法」保留当前调光并切换材质和大气。在林地、密林和池塘配方中保留 `style: "ember"`，照明字段仍在 `lighting` 内。可操作的稳镜挥剑与涉水另见 `pixel:world`。
- **[高清池塘与逻辑分辨率](../../packages/plugin-pixel-world/README.md#高清池塘与逻辑分辨率)** 新建高清池塘使用第八批精修布景，首次使用 1440 × 810。在「池水与岸石」可切到第十二批九项全开。第八批保存 `art: "eighth"`，第十二批沿用 `art: "hd"`，未指定画法的旧池塘沿用原布局。所有 Pixel World 场景可选三档逻辑分辨率。切换不改变取景，PNG 按显示画布导出。分辨率独立于配方。
- `npm run verify:pixel-studio` 用系统 Edge 在独立调色台验证两页。默认占用本地端口 5278、5279（可设 `STUDIO_TEST_PORT` 和其后一端口），对照稿与截图在 `test-results/pixel-studio/`。实时示例的地形、动作与资源释放另用 `npm run verify:pixel-world`。

## 1. Visual Bible 单一事实源编译器 (`compile_visual_bible.py`) + 3 套视觉母版 (`presets/`)

校验 `visual-bible.json`（兼容 v1/v2），一键编译出 DOM/UI CSS 变量（`theme.tokens.css`）、Pixi/Canvas 强类型常量（`themeTokens.ts`）以及资产重映射调色盘（`compiled.palette.json`）：

带有 `ui_chrome.slice_px` 的 `pixel-9slice` 预设还会校验相对 PNG 的真实尺寸和四角边界，并将小图内联到 CSS/TS。四边使用具名字段 `top`、`right`、`bottom`、`left`，生成的 CSS 顺序固定为上、右、下、左。可用 `--check` 检查已有产物是否因主题或纹理变化而过期：

```bash
python tools/asset-pipelines/compile_visual_bible.py \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --out-css src/ui/theme.tokens.css --out-ts src/visual/themeTokens.ts \
  --out-palette art/compiled.palette.json --check
```

```bash
python tools/asset-pipelines/compile_visual_bible.py \
  --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json \
  --out-css src/ui/theme.tokens.css \
  --out-ts src/visual/themeTokens.ts \
  --out-palette art/compiled.palette.json
```

## 2. 按精灵工艺准备和检查 PNG

`style_anchor.sprite_mode` 与 UI 框、镜头、物理空间相互独立。每个预设已显式选择。单图用 `--sprite-mode smooth|pixel` 覆盖；`--batch` 列表单项 `spriteMode` 优先于命令行。混合项目在来源清单的 `importParams.spriteMode` 留下同一选择，供 `--check-pixels` 使用。编译后的调色盘用 `spriteMode` 传递显式选择。旧规范没有此字段但声明 `max_alpha_fringe_ratio` 或 `max_palette_drift_ratio` 时沿用像素工艺；两者都没有则保留画布和原色。单独审图且未提供规范时保留原来的硬边检查，审手绘图请明确指定 `--sprite-mode smooth`。

**手绘、纸片和矢量导出**：`smooth` 不裁透明边、不锁色、不降背景饱和度。按原图保留画布与半透明度（白闪也保留）；指定 `--target-size` 才以完整画布等比缩放到正方形内，用 Lanczos 滤波。动画帧要共享原始画布和支点。原图尺寸不同先在创作工具对齐，不能指望批量缩放自行稳像。逐图检查空图、锚点及提供的碰撞面积比，未用的像素色偏与毛边指标为 `null`，不是测得零误差。再用深浅背景和连续实机复查轮廓。

```bash
python tools/asset-pipelines/unify_2d_assets.py --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json --input art/raw/courier.png --out src/assets/courier.png
python tools/asset-pipelines/audit_visual_readability.py --mode sprite --image src/assets/courier.png --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json
```

外部 SDK 用 `npm run gk:prepare-sprite -- ...` 和 `npm run gk:audit-visual -- ...`，换成本项目规范路径。默认 DOM 巡检加 `--require-theme`，按项目字库要求加 `--forbid-system-fonts`；像素 UI 才用 `--pixel`。仅有 DOM 采样不代表游戏画布已验。

**锁色像素精灵**：`pixel` 执行硬 Alpha 清理、紧裁、最近邻缩放（放大取整数倍）、锚点对齐和 OKLab 角色色板重映射；可选轮廓、白闪、接触阴影。索引图集是独立的像素专用步骤，不要接在手绘流程后面。

```bash
python tools/asset-pipelines/unify_2d_assets.py \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --input art/raw/hero.png \
  --out src/assets/sprites/hero.png \
  --role actor \
  --target-size 32 \
  --outline-color "#0e1118" \
  --emit-hitflash src/assets/sprites/hero_flash.png \
  --emit-shadow src/assets/sprites/hero_shadow.png
```

## 3. 索引调色盘像素图集构建 (`build_indexed_atlas.py`)

默认采用 **OKLab 感知色距**（可选 `--color-space rgb`、`--dither bayer2`、`--outline-color`）将原始动画帧吸附至语义调色盘、水平重心稳像、紧裁打包图集并输出兼容 `@game-kit/plugin-pixel-stage` `loadIndexedSpriteAtlas()` 的 TS 清单：

```bash
python tools/asset-pipelines/build_indexed_atlas.py \
  --spec art/atlas.spec.json \
  --raw-dir art/raw \
  --out-png src/sprites/units-px.png \
  --out-manifest src/sprites/unitsPxManifest.ts
```

## 4. CC0 音频采集与响度标准化 (`import_cc0_audio.py`)

从 JSON 注册表拉取 Kenney / OpenGameArt 的 CC0 音频，自动转单声道、重采样、去头尾静音或做无缝循环交叉淡化、按总线目标 RMS/峰值归一化、输出 `.aud`、生成 `LICENSES.txt` 与候选试听 `manifest.json`：

```bash
python tools/asset-pipelines/import_cc0_audio.py \
  --registry scripts/audio/audio_sources.json \
  --out-dir src/ui/assets/audio \
  --candidates-dir scripts/audio/candidates/audio \
  --cache-dir .local/audio-cache \
  --game-name "My Next Game"
```

## 5. 多分辨率 Windows 图标打包 (`build_icon.py`)

```bash
python tools/asset-pipelines/build_icon.py \
  --src art/emblem.png \
  --out build/icon.ico \
  --bg "#050609" \
  --resample nearest
```

## 6. 资产清单与视觉可读性 / VLM 审校 (`validate_asset_manifest.py` / `audit_visual_readability.py` / `build_vlm_rubric_pack.py`)

```bash
python tools/asset-pipelines/validate_asset_manifest.py --manifest assets/asset-provenance.json --check-pixels
# 完整画面的对比度、背景、空白与遮挡
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --bible visual-bible.json
# 纯像素整屏，示例中实际放大 2 倍，场景含 HUD
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --require-hud --bible compiled.palette.json --pixel-scale 2
# HD-Pixel 另提供同一时刻、同一相机、同一尺寸的像素主体底图
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image frame.png --meta frame-meta.json --require-hud --pixel-base base.png --pixel-scale 2 --bible visual-bible.json
# 分数缩放或只验合成画面时，可单独排除留边
python tools/asset-pipelines/audit_visual_readability.py --mode frame --image live-shot.png --meta frame-meta.json --pixel-viewport 12 6 960 540
# 仅审计像素图，示例为带留边的 3 倍视口
python tools/asset-pipelines/audit_visual_readability.py --mode pixel-frame --image live-shot.png --bible visual-bible.json --pixel-scale 3 --pixel-viewport 12 6 960 540
python tools/asset-pipelines/build_vlm_rubric_pack.py --mode pack --game my-game --frames frame.png --out rubric-pack.json
```

- `frame-meta.json` 的 `viewport` 和框均用同一坐标系。脚本按实际截图换算像素。提供 `entities` 中可见的 `player`、`enemy`、`projectile` 或 `pickup` 的 `id`、`role`、`bbox`，并提供 `hud` 中的 `id`、`bbox`。框使用 `x,y,width,height`。只有 `stage`、缺框或视口比例不匹配时无法确认覆盖，报告失败。确实没有 HUD 时显式传 `hud: []`，有界面时加 `--require-hud`。核对主体数量和同帧时刻仍需场景证据。
- `--pixel-viewport X Y W H` 使用截图物理像素，合成帧和同尺寸底图共用。亮度方差、背景饱和度、主体和周围对比度只取有效区域。元数据仍相对整页填写，勿减去留边或重复乘设备像素比。贴边实体按可见部分计，完全在留边内的实体报错。HUD 保留整页坐标，与可见实体求交。
- `pixel-frame` 必须给实际整数倍率，`frame` 加倍率后也做像素检查。格子以有效视口左上角为原点，默认检查每格、零容忍，`--max-mixel-ratio` 可按项目显式指定。1× 只查颜色和空白，`gridChecked` 为 `false`，撕裂比例为空。分数适配另用 `frame` 查最终输出。色数超预算报告 `FRAME_COLOR_LIMIT`，无法自动认定字体。HD 底图要保留按网格绘制的特效主体。光照、天气和最终 UI 在完整画面复核。
- `--bible` 接受原始规范或 `compile_visual_bible.py` 输出的 `compiled.palette.json`。省略时不测色偏。传入空色板或非法色值会使精灵和像素图检查失败。像素图色偏按 RGB 距离超过 48 的像素占比计算，超过直方图容量时标记 `paletteSampled`。联合检查另报各实体框内的色偏。框内包含背景，需按实体贴合取框。暗琥珀预设按自身暗部 HSV 校准，字体栈里的 `Fusion Pixel 12px Monospaced SC` 需要项目按 [OFL 1.1](https://github.com/TakWolf/fusion-pixel-font/blob/master/LICENSE-OFL) 加载对应字体并保留许可，预设未附字库。

### 在 Edge 核对法线光照和中文字形

- `npm run verify:pixel-light` 用实际 WebGL 帧缓冲检查等尺寸、纹理池扩容、精灵变换、裁剪、留边和图集换帧，分别核对法线亮区和两种单位的点光峰值、衰减。查看 `test-results/pixel-light.png` 和 `pixel-light.json` 中的渲染后端及读数。接入方式见[法线手册](../../.agents/skills/pixel-art/references/pxl-lighting-normals.md#在-pixijs-v8-webgl-中接入)。
- `npm run verify:pixel-font` 使用[官方 2026.11.10 字体包](https://github.com/TakWolf/fusion-pixel-font/releases/download/2026.11.10/fusion-pixel-font-12px-monospaced-otf.woff2-v2026.11.10.zip)。将其中 `fusion-pixel-12px-monospaced-zh_hans.otf.woff2`、`OFL.txt` 和 `LICENSES/` 解压到 `test-results/pixel-font/`，或用 `npm run verify:pixel-font -- --font <字库路径>` 指定同一版本。脚本校验字库摘要，按暗琥珀预设在 720p、1080p 和设备像素比 1、2 下检查字形实际来源、键盘焦点与裁切。仅对照组刻意排除「炉」验证回退。截图和 `report.json` 保存在同一输出目录。字库不随框架分发，各游戏仍需单独加载与验收。

## 7. 色相偏移索引像素骨架图集引擎 (`pixel_forge.py`)

跨游戏可复用的确定性 HD-Pixel 像素精灵与图集生产引擎（仅依赖 Pillow）：提供色相偏移材质色带（`PixelPalette`）、2D 骨架局部变换画布（`PixelCanvas`、`axis`、`segment`、`blend`）、自动 1px 暗墨描边（`MaxFilter(3)`）、自动受击白闪伴生图集与强类型 TS 清单打包（`pack_indexed_atlas`），彻底替代粗糙 Canvas 几何占位符。

逐帧握点、喷口和触须尖沿用绘制时的局部坐标，按帧名传给 `attachments`。清单输出相对裁剪后单帧左上角的像素点，`ax,ay` 是原点，`x,y` 是图集排版坐标。舞台上从附着点减去 `ax,ay` 后，与角色共用镜像、缩放及平移。脱离身体的弹体改用战斗事件坐标。

```python
from pathlib import Path
from pixel_forge import PixelCanvas, PixelPalette, pack_indexed_atlas

palette = PixelPalette({'#T': '0e1118 ffe394'})
frames, points = [], {}
for name, tip in [('aim', (-4, -2)), ('fire', (-9, -4))]:
    canvas = PixelCanvas(palette)
    canvas.line('T', (0, 0), tip)
    frames.append((name, *canvas.finish()))
    points[name] = {'tip': tip}
pack_indexed_atlas(frames, palette, Path('body.png'), Path('body.ts'), attachments=points)
```

## 8. 程序化像素特效资产库与双通道烘焙管线 (`pixelfx_cli.mjs` / `export_pixelfx.mjs`)

基于 MIT 净版 `patch-gg/pixelfx`（内置于 `packages/plugin-pixelfx/vendor/`，已剔除非 MIT 字体目录 `gallery/fonts/`，由 `scripts/sync-pixelfx.mjs` 固定 SHA 同步），提供 244 个跨品类程序化像素特效的检索、Visual Bible 自动改色预览、门禁校验与双通道图集烘焙（零外部依赖，仅需 Node ≥ 22）：

```bash
# 检索现成特效与预览接触表（输出到 .local/pixelfx-records/，不污染 Git）
npm run pixelfx:list -- frost
npm run pixelfx:render -- ice/frost-nova --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json --ramp fx_teal

# 离线烘焙双通道图集（color.png + light.png + manifest.ts + 自动登记 asset-provenance.json）
npm run pixelfx:export -- --id ice/frost-nova \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json --ramp fx_teal \
  --out-dir games/my-game/src/assets/vfx \
  --provenance games/my-game/assets/asset-provenance.json

# 新建单游戏定制特效并执行自动质检门禁（越界 / 空尾帧 / 循环接缝 / 随机性 / <2ms 帧预算）
npm run pixelfx:new -- ember-slash --game my-game
npm run pixelfx:check -- games/my-game/art/pixelfx/ember-slash.js
# 仅在核对本项目授权并设置 PROJECT_LICENSE 后导出
npm run pixelfx:export -- --file games/my-game/art/pixelfx/ember-slash.js --license "$PROJECT_LICENSE" --out-dir games/my-game/src/assets/vfx
```

内置 `--id` 沿用库许可。自制 `--file` 必须给出非空许可声明；工具只登记，不判定权属。旧版自制记录中的 MIT 可能由工具填入，应回查原件与授权，不自动迁改。

### 仓外起稿、移仓与离线复验

项目源件用 **Node ≥ 22.15**。从框架运行以下命令，把 `../my-game` 替换为已存在的项目目录。示例假设游戏已有 `art/visual-bible.json` 和 `fx_teal` 色带。`PROJECT_LICENSE` 必须由项目确认（以下为 Bash，PowerShell 使用 `$env:PROJECT_LICENSE`）。

```bash
npm run pixelfx:new -- ember-slash --project ../my-game
npm run pixelfx:render -- --project ../my-game art/pixelfx/ember-slash.js --bible art/visual-bible.json --ramp fx_teal
npm run pixelfx:check -- --project ../my-game art/pixelfx/ember-slash.js
npm run pixelfx:export -- --project ../my-game --file art/pixelfx/ember-slash.js \
  --license "$PROJECT_LICENSE" --out-dir src/assets/vfx --provenance assets/asset-provenance.json \
  --bible art/visual-bible.json --ramp fx_teal --opts '{"light":0.7}' --fps 24 --seed 42
# 移动项目后先只读检查。也可用 --asset pixelfx/ember-slash 只选一条。
npm run pixelfx:verify -- --project ../moved-game --provenance assets/asset-provenance.json
# 审查并信任源件和它的导入后，显式指定文件，才会执行并临时重导。
npm run pixelfx:verify -- --project ../moved-game --provenance assets/asset-provenance.json --file art/pixelfx/ember-slash.js
```

在带 `gk:pixelfx` 的游戏根目录，将 `npm run pixelfx:<命令> -- --project ../my-game` 换成 `npm run gk:pixelfx -- <命令> --project .`，例如 `npm run gk:pixelfx -- verify --project . --provenance assets/asset-provenance.json`。仓外调用默认根是调用目录。不要混用 `--game` 和 `--project`。

- 归档整个 `art/pixelfx/`，包括 ESM `package.json`、按上游提交固定的 `core-<sha>/`、许可和署名；它们随项目移动，不依赖框架相对位置，无需向运行时加包。还要带上色板、来源清单、图集和两个图集清单。预览在项目 `.local/pixelfx-records/`。改编旧源先核实原依赖版本及许可，手动把旧的框架引用改成对应本地核心，另存基线再导出，切勿原地追认。
- `--project` 解析输入、产物和来源。新记录 `pathBase: "project"`，引用用项目内相对路径，不接受逃逸或链接；内置 `--id` 的 `rawFileBase: "library"` 特指固定库根。记录导出器版本、上游提交、源件和色板摘要、实际解析到的相对导入、`--opts`、有效种子与色带、帧率、图层、角色和合成开关。项目特效用相对静态 ESM 导入；不追踪任意文件读取、环境变量、联网或运行期动态加载。自定义 `opts.palette` 优先于色板，`opts.seed` 优先于 `--seed`。显式传 `--provenance` 才会留下重建配方。
- `verify` 输出 JSON，`outputs: available` 只说明登记产物可读，不代表临时重建过或实机效果合格。`inputs: ready`、`rebuild: not-run` 是静态检查；缺源、依赖或色板列 `missing`，只有旧产物时不能宣称可重建。旧记录的 `rawFile`、色板相对框架，输出相对来源清单；按旧规则检查色光图，报 `legacy`，不猜配方、不改旧档。通用像素检查另用 `python tools/asset-pipelines/validate_asset_manifest.py --project ../moved-game --manifest assets/asset-provenance.json --check-pixels`，不代替重导。
- 实际复验要求命令行给出可信 `--file`（内置效果用 `--id`），同一源件有多份配方时加 `--asset pixelfx/<导出名>`。仅将重导产物写入临时目录，逐通道比解码后的 RGBA8 像素、尺寸，核对锚点、帧序、时序、TS、许可、来源和配方，结束清理。`match` 才表示本次重建一致。缺件、旧配方、漂移、重导失败或不符均非零退出。摘要用于发现差异，不证明文件可信；显式加载 JS 不是沙箱，先审查再预览、质检、导出或重导。

> 运行时若需实时动态角度/换色/前后夹层渲染，可挂载可选插件 `@game-kit/plugin-pixelfx`（配合 `@game-kit/plugin-pixel-stage` 与 `@game-kit/plugin-feel`）。详细制作方法见 `.agents/skills/pixelfx/SKILL.md`。

## 9. 声明式像素画 DSL 与像素工艺定量门禁 (`pxl_cli.mjs` / `audit_pixel_craft.mjs`)

基于 MIT 净版 `crsolver/claude-pxl`（`tools/asset-pipelines/vendor/pxl/`，剔除画廊媒体）与 `mankidev/codixel` 核心（`tools/asset-pipelines/vendor/codixel/core/pixel.js`，剔除 71 MB 演示图），由 `scripts/sync-pixel-tools.mjs` 固定 SHA 同步，零外部依赖（Node ≥ 22.18）：

```bash
# 1. 从 Visual Bible 生成 pxl 原生色板与色带（避免默认 pico8 破坏全作色系）
npm run pxl:init-palette -- \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --out games/my-game/art/palette.px.js

# 2. 编译 .px.js/.px.ts（1x PNG + _n.png 法线图 + 图集 JSON + 溯源清单；放大预览自动隔离至 .local/pxl-previews/）
npm run pxl:build -- games/my-game/art/props.px.js \
  --out games/my-game/src/assets/sprites \
  --provenance games/my-game/assets/asset-provenance.json

# 低 Token 字符标尺微调与实时浏览器绘画回放
npm run pxl:ascii -- games/my-game/art/props.px.js slime
npm run pxl:serve -- games/my-game/art/props.px.js

# 3. 像素工艺定量门禁（codixel + pixelcore 蒸馏指标：剪影毛刺/细条/空洞、specks/ditherField 脏点、整帧场景构图、动画防沸腾/PULSE/突跳、孪生复制去重）
npm run pixel:audit -- games/my-game/src/assets/sprites/sprites/slime.png --check-specks
npm run pixel:audit -- games/my-game/art/scene.png --mode scene
npm run pixel:audit -- games/my-game/src/assets/sprites/anims/walk.png --frames 6 --max-frame-delta 0.35 --check-mover
npm run pixel:audit -- --mode twins games/my-game/src/assets/sprites/rock_a.png games/my-game/src/assets/sprites/rock_b.png
```

> 复杂有机生物/Boss 参考图转像素、`P.Rig` 蒙皮骨骼/`ownerMap`/`P.bend` 脊柱弯曲与写实自然材质可直接导入 `tools/asset-pipelines/vendor/codixel/core/pixel.js`。完整决策路由与工作流见 `.agents/skills/pixel-art/SKILL.md`。

### 9.1 分层像素场景

```bash
npm run pxl:scene -- --example tidemill
npm run pxl:scene -- --example tidemill --init art/harbor
npm run pxl:scene -- art/harbor/scene.mjs --out .local/pxl-previews/harbor-v1
```

首条直接生成灯潮巷。第二条复制[可编辑的原创示例](scene/examples/tidemill/scene.mjs)，第三条重建。外部游戏可用 `npm run gk:pxl -- scene --example tidemill`。只运行可信 Node 模块。省略 `--out` 时输出到调用目录的 `.local/pxl-previews/` 下，每次新建目录，避免覆盖手修稿。

[场景配方与最小样例](../../.agents/skills/pixel-art/references/pxl-dsl.md#5-分层场景与改稿)说明如何接入 `--bible`、按材质换色、换件对齐、指定台面投影和可见水面。打开输出的 `preview.html` 查看原色、光照、单件、遮罩和变体差异。每个主题与变体保留一份分层原色 `.aseprite`，写后回读验证，无需安装编辑器。手修时请保留源稿副本。

#### 只改柜台摆件的夜灯

改稿单的 `rule` 可直接填[选择表达式](../../packages/plugin-selector/README.md)，例如 `select light where power > 0 and some anchoredTo(some supportedBy(id == "countertop"))`。使用 JSON 时转义内部双引号。预览会把表达式保存为结构化规则，原有规则仍然可用。先运行 `npm run --silent selector -- --schema tools/asset-pipelines/selection/contract.json --domain pxl-scene/v1 --describe` 查看当前场景词表。

```bash
npm run pxl:scene -- --example tidemill --select tools/asset-pipelines/scene/lamp-edit.json --out .local/lamp-check
npm run pxl:scene -- --example tidemill --edits .local/lamp-check/selection.json --out .local/lamp
```

[灯光改稿单](scene/lamp-edit.json)通过 `anchoredTo` 找到灯绑定的摆件，通过 `supportedBy` 找到其承托面 `countertop`，再要求 `power > 0`。打开第一步的 `preview.html`，用「标记灯位」和「试改色」查看两种变体，再次点击回到原灯光。展开「规则与全部记录」核对逐条件结果。夜间命中零基序号 8、14、15，两条同位记录分别保留。第 12 条只画倒影，受保护。`unique: true` 要求只命中一条。

当前只允许改一个主题的 `light.color`，该主题所有变体共用同一批记录。`selection.json` 绑定场景来源、规则、各变体命中与候选像素。提交重算并比对，过期时请重新预览。成功在新目录写入改色后的 `scene.json`、`lit.png`、预览和 `receipt.json`，保留原色与可回读分层。原始场景模块不变。自有场景把两条命令中的 `--example tidemill` 都换成同一个受信的 `scene.mjs`，有 `--bible` 时两步都带上。

## 10. 本地 Aseprite（+ Retro Diffusion 本地插件 / 手修）批导与三通道烘焙 (`sync_aseprite.py`)

将本地 Aseprite（含 Steam 版，自动探测或通过 `ASEPRITE_BIN` / `--aseprite` 指定）直接接入 `game-kit` 像素产线（仅依赖 Python 标准库 + Pillow）：

```bash
# 1. 检测本机 Aseprite.exe 路径与版本
npm run aseprite:check

# 2. 从 visual-bible.json 导出 Aseprite .gpl 色板（与可选 palette.png），在 Aseprite 内锁色生图/手修
npm run aseprite:palette -- \
  --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
  --out-gpl games/my-game/art/aseprite/palette.gpl \
  --out-png games/my-game/art/aseprite/palette.png

# 3. 批量导出 .aseprite/.ase -> 水平条带 + _n.png 法线 + _emissive.png 自发光 + _flash.png 白闪 + TS 清单（含 Tags/Slices/帧时长）+ pixel:audit 门禁
npm run aseprite:sync -- \
  --input games/my-game/art/aseprite \
  --out-dir games/my-game/src/assets/sprites \
  --bible games/my-game/art/visual-bible.json \
  --emit-normal --emit-emissive --emit-flash --audit \
  --provenance games/my-game/assets/asset-provenance.json \
  --license "Proprietary"
```

> 启用 `--provenance` 时必须显式传入 `--license`，工具不自动推定权属。可选加 `--snap-palette` 对漫反射层做 OKLab 色板对齐。

对多帧角色，清单中的 `slices.grip.keys` 保留每个位置变化。按零基帧号选择最近一个已生效的键，帧内握点为 `bounds` 左上角加相对 `pivot`。同一动作保持统一帧框。`--audit` 失败时整批不发布，已有输出和来源清单保持原样。成功时逐文件替换。

### 局部返修

`aseprite_variant.lua` 用本机 Aseprite 的批处理模式另存新版本。`layer` 选择唯一的 RGB 图层，`replace` 只改完全不透明且颜色精确匹配的像素。`frame` 沿用编辑器从 1 开始的编号，`ms` 设置该帧时长。两组参数可独立使用。目标文件必须尚不存在。

```bash
aseprite -b courier.aseprite --script-param out=brass.aseprite \
  --script-param layer=Weapon --script-param replace=5594a6:bc552d,9de8e6:f99337,fffff1:ffe67c \
  --script-param frame=13 --script-param ms=55 --script tools/asset-pipelines/aseprite_variant.lua
```

## 11. 本地高精 2D 像素工作流

环境和样片放在工作区的 `.local/hd-pixel/`。复制仓库时需要另行准备工具与权重。参考[工作流与实测记录](../../docs/plans/retro-diffusion-workflow-integration.md#54-本地制作进度与证据)。

### 分层场景

按从下到上的顺序传入等尺寸 PNG。默认用便携版 Krita，也可指定 `--krita` 或 `KRITA_BIN`。以 RGBA8 处理，按文件名命名图层，重新打开生成的 `.kra` 并导出同名 PNG 对照合成。手修工程应另存，避免下一次生成覆盖修改。

```bash
python tools/asset-pipelines/krita_layers.py --out harbor.kra sky.png cliffs.png water.png wharf.png
```

### 离线角色与地图

在框架或已配置 `gk:art` 的游戏根目录运行。以下离线命令使用当前 Python，推荐 3.13，安装 Pillow、NumPy、SciPy。`street` 还需要框架的 Node 依赖。无需 ComfyUI、权重和网络。除角色目录清单外，`--out` 都要指向新位置。查看 `npm run gk:art -- <命令> --help`。所有示例以本地有使用权的素材为输入，位置从 0 起。

#### 既有像素精灵改版

先看真实运行画面。若只有缩放后发糊，先查采样和遮挡。确需改版时选一件易暴露问题的代表作：例如浅毛角色、底部贴边的建筑。只把有权使用的、同批原生 1× 独立 PNG 放在输入目录，别选项目根、打包目录、图集或多帧 PNG。非像素项目用 `--bible` 传当前美术规范；`smooth` 会转到通用工具而不生成像素计划。`plan` 仅读本地文件，不开模型；`--out` 才写新计划。示例目录均在游戏根目录下，输出用新路径。

```sh
npm run gk:art -- plan public/sprites --pilot wolf/idle.png --sequence start wolf/idle.png wolf/walk0.png --sequence walk wolf/walk0.png wolf/walk1.png --loop walk --out work/plan.json
```

`inputRoot` 相对清单，`items[].name` 是保留子目录的唯一相对路径。按需在每项填 `prompt`，会追加到共用提示；不要凭文件名猜动作顺序。`sequences` 只填实际会发生的边，例如 `{"name":"walk","frames":["wolf/walk0.png","wolf/walk1.png"],"loop":true}`。静物省略。保留原稿到验收结束，原件变化需重新选基线。可在任意一次正式推理前仅用 `--dry-run` 检查路径、画幅、提示与模型文件。两条路径选一条：

**已有手修或其他工具的改稿**：用相同目录结构，先试一件。`finish` 不推理、不替换。原尺寸透明 PNG 默认保留候选透明度，放大稿估计格距；归格不确定不出该件。已知严格整数放大可用 `--pitch 8 8`，画布尺寸须吻合。`--key FFFFFF` 只清边界连通白底，浅色部分先看 `matte` 或选 `--alpha source` 保留原图透明度。

```sh
npm run gk:art -- finish work/plan.json --pilot --candidates edits --out work/first
npm run gk:art -- finish work/plan.json --candidates edits --out work/review
```

**经授权的本机模型增强**：先预检，再按需运行。只在同镜头核准试稿方向后做余下部分。`--pilot` 和 `--rest` 互斥，两批能合并复查，不用推理第二次。静物可用 `--type icon`。原有 `batch 目录` 不读计划，仍按原方式处理。

```sh
npm run gk:art -- batch work/plan.json --pilot --type character --dry-run
npm run gk:art -- batch work/plan.json --pilot --type character --out work/one
npm run gk:art -- finish work/plan.json --pilot --run work/one --out work/first
npm run gk:art -- batch work/plan.json --rest --type character --out work/rest
npm run gk:art -- finish work/plan.json --run work/one --run work/rest --out work/review
```

计划批次默认在 512 方图上按整数倍最近邻居中、白底留白；可指定 `--pixel-scale 10` 或 `--width` 和 `--height`，放不下则拒绝裁切。`finish` 按记录的格距和偏移还原到原图画布，不按每帧底边重排。生成结果默认清白底后沿用原图透明度，适合只换材质。先看 `lostBeforeMask`、`gainedBeforeMask` 与 `outsideCanvasPx`，不能把强制沿用的轮廓当成模型没漂移；轮廓真的要换时用 `--alpha candidate`，检查边缘和命中。`--palette` 可指定共用 PNG 或角色 Visual Bible。不要以调整倍率掩盖画布错位。原稿、推理回执和候选分开保存，交付时另核素材和模型许可。

`work/review/sprites/` 只有成功件；`compare*.png` 标注可见尺寸，`review.json` 含本次范围和每件文件摘要。漏项、坏图或旧摘要会令 `finish` 退出 1，保留其他可看项；先补齐，不把部分报告交给实机审计。多姿态在正式覆盖前执行：

```sh
npm run gk:art -- continuity work/plan.json --candidates work/review/sprites --out work/poses
```

看 `report.json` 和 `sequence-*.png`。逐姿态比较原稿与候选，再对照相邻切换和循环接缝。支点为底部实像素位置估计，色差用整帧透明度加权的平均色，可能抵消局部色偏；局部用 `chroma`，精确标注和时序用 `transitions`。`mixed-updates` 提醒新旧同用，不表示一定要改。某帧缺失不跨过它连边；未列入序列的不会被计为已检查。所有 `offline` 报告、场景合成和审片图只供选稿。

**实际加载**：由项目授权接入后，开正常入口。仓内用 `npm run ui:audit`，仓外用 `npm run gk:audit-ui`：

```sh
npm run gk:audit-ui -- --url http://localhost:5173/ --sprite-review work/review/review.json --sprite-base ./sprites/ --click "#open" --expect-visible "#gallery" --fail-on-uncovered --out work/live
```

`live-browser` 只核对本次正常操作中完成的成功 GET，逐路径匹配响应字节，不主动补请求。基址相对传入 URL，默认 `./sprites/`，忽略查询参数。原名但不同字节为 `mismatched`，没看到为 `missing`，两者都失败。改名打包、合图、嵌入、GPU 转换需另外核对，不按同名猜。`issueCount` 是 UI 问题数；`incomplete` 另列未见面板、操作中断与未匹配素材。仅未见面板默认提示，加 `--fail-on-uncovered` 才阻断。`--expect-visible` 第 N 项对应第 N 次点击。即使全部匹配，`acceptance` 仍为 `not-evaluated`：用常态和满场同机位实看，点透明边缘，按原速复查每个切换，再由项目决定是否采用、发布。

#### 概念图转原生像素角色

有可靠格距时先用 `grid` 还原原画。报告里 `status` 为 `unresolved` 或 `master` 为空时，别把它当成已经恢复的原稿。允许重新取舍细节的插画可走以下流程。Python 环境同上，另需框架的 Node。保留原稿，输出一律用新目录。示例的尺寸、颜色、坐标和选取门槛需换成本作约定。

```sh
npm run gk:art -- concept art/hero.png --height 34 56 --palette art/approved.png --palette art/actor.json --outline 211B35 --baseline public/sprites/hero_walk_0.png --out work/ideas
```

- 用一张已抠好的透明稿，或显式加 `--key FFFFFF` 去除边界连通底色。封闭底色可重复指定 `--key-point X Y`。先看 `crop.png`。极浅底与白色高光相连、阴影有软透明时先处理遮罩。全尺寸索引化把非零透明度视作实色，不能保留半透明笔触。
- `--palette` 可重复给认可的像素 PNG、角色 Visual Bible、编译色板或命名 JSON，例如 `{"ink":"#211b35","eye":[255,255,249]}`。PNG 只取可见颜色，按 RGB 排序。依输入顺序去重，最多 256 色。可把已认可的描边、眼神和高光与物种色阶组合。导出的 `palette.json` 可继续交给 `retouch`、`grid` 和 `finish`。
- `--height` 是包含可选一圈描边的可见高度，默认外留 `--padding 1`，描边须属于所选色板。最多八档，母图不超过 4,194,304 像素，原生候选每边最多 1024 像素。主体不放大。若目标高度吃掉头尾，命令拒绝发布这一批，需检查去底和构图。
- `indexed.png` 为整张裁后图的共享色板结果，超过 PNG 可容纳的透明索引时保留 RGBA。每档独立从该图生成 `sprites/lanczos/` 和 `sprites/mode/`。前者用 Lanczos 后按加权 RGB 回映，后者用 Codixel 众数。两者共享众数遮罩和描边，只能比较颜色采样。`--baseline` 额外保留旧稿供看图。`concept.json` 记录输入摘要、裁框、尺寸、实际改色格数和相同遮罩面积。
- 看 `comparison*.png` 的原尺寸、整数放大、浅底标记图和 `review.json`。红色是凸点，黄色是细条，青色是单格凹口或孔洞，绿色是声明的区域。`craftPassed` 和 `items[].craft` 使用 `pixel:audit` 的原阈值及 `checkSpecks`。`offPalettePx` 单列越板格数。制作成功可保留带告警候选，不能按退出码代替工艺检查。眼睛高光也是少数色，众数可能把它抹掉。

**只改局部或重绘轮廓**

```sh
npm run gk:art -- retouch work/ideas/sprites/mode/34.png --palette work/ideas/palette.json --region eye 8 6 4 3 --protect pupil 9 7 1 1 --out work/area
npm run gk:art -- retouch --selection work/area/selection.json --patch art/eye.png --out work/fixed
```

原生 PNG 须为单帧、硬透明。按 `inspection.png` 的全画布坐标和色号取框。重复 `--region 名称 X Y 宽 高` 取并集，`--protect` 优先。使用完整等大 PNG 或单选区精确裁片，透明也会替换。也可省略 `--patch`，只编辑 `selection.json` 的 `runs`，如 `[[8,6,2,0],[10,6,1,1]]` 在第 6 行从第 8 格向右画两格 0 号色，再画一格 1 号色。位置和色号从零起，连续段不可相交。

要重画轮廓，选中所需范围，整幅可用 `--region body 0 0 宽 高`，按需加小框追踪眼、鹿角、翼羽。第二步显式加 `--redraw` 才允许改变透明度或用 `null` 色号擦除。检查 `difference.png` 和 `revision.json` 的擦除、新增、亮色与色界变化、估计底部支点。亮色按 RGB 三通道均至少 231 统计，色界按上下或左右两格可见且颜色不同统计。它们只指示复查位置。原稿、快照、色板或选区发生变化应重新取框；保护冲突先修稿，不要移除保护以求通过。

**按游戏路径组稿与实机核对**

```sh
npm run gk:art -- sprite-review --sprite hero_walk_0.png work/fixed/sprites/34.png --sprite hero_walk_1.png art/wing-down.png --palette work/ideas/palette.json --out work/actor
npm run ui:audit -- --url http://127.0.0.1:5173/ --sprite-review work/actor/review.json --sprite-preview --sprite-scene art/scene.json --out work/live
```

`--sprite` 左侧是游戏精灵目录下的相对 PNG 名，可带子目录，右侧是选定稿。保留原文件字节和相对路径，分帧记录工艺和摘要。多方案对照清单包含互斥选项，应先组稿再检查实际加载。仓外把 `ui:audit` 换为 `gk:audit-ui`。正式接入后去掉 `--sprite-preview` 核对真实响应。启用时限同源本机回环地址，检查 `review.json` 相邻 `sprites/` 内每件文件和摘要，在独立浏览器中仅替换游戏自己发起的对应 GET。结果标作 `browser-preview`，不改游戏目录、不证明正式安装。普通响应核验无需改动游戏。

选配 `--sprite-scene` 时，审稿构建需在目标画布提供同步只读的 `gameKitSpriteFrame()`。用本作渲染器当前可见精灵、实际纹理地址、变换后的保守边界、透明命中函数与实际拾取顺序。坐标为从画布左上起的逻辑像素，采样点落在格中心，拾取返回同一套对象 ID 或 `null`。例如项目的拾取器用浏览器客户区坐标时可这样转换。

```js
canvas.gameKitSpriteFrame = () => {
  const rect = canvas.getBoundingClientRect();
  return {
    width, height,
    actors: visibleSprites().map(s => ({
      id: s.id, src: s.image.currentSrc || s.image.src,
      bounds: [s.left, s.top, s.width, s.height],
      contains: (x, y) => hitMask(s, x, y),
    })),
    pick: (x, y) => pickAtClient(rect.left + x * rect.width / width, rect.top + y * rect.height / height),
  };
};
```

以下为 `art/scene.json` 示例，两个姿态都要在采样窗口内出现。用 `--click` 切换状态时可把 `steps` 指向多步，0 为进入时，默认只看最后一步。每步 `samples` 为 1–120，`stride` 为 1–60 个浏览器动画帧，两者默认 1，乘积最多 600。用 `capture: true` 和 `--out` 另存每帧画布 PNG，WebGL 审稿构建需启用 `preserveDrawingBuffer`。大画幅或多目标会影响采样速度，用记录的 `ms` 判断时间间隔。常态和拥挤场景分别留证。

```json
{
  "canvas": "#stage canvas",
  "actors": {"hero": ["hero_walk_0.png", "hero_walk_1.png"]},
  "steps": [0], "samples": 20, "stride": 2, "capture": true
}
```

`ui-audit-report.json` 中的 `spriteScene` 将实际选帧和已加载资源分开。`gaps` 列缺接口、角色缺失、整张出画、姿态未见或未登记，触发不完整及失败。`unplanned` 列出只验响应的图片。`states[].frames[].actors[]` 中 `mask` 是自身实格，`clipped` 指画布或浏览器视口外的格，`overlap` 只统计与其他已列对象在画面内的遮罩交集，重叠多次只计一格。`peers` 按对象分列。`picked` 调用游戏拾取器，`pickShare` 等于 `picked / mask`。可选 `minPickShare` 和 `maxOverlapPx` 限制每帧每个对象，超出写入 `violations` 并失败。数值完整和通过门槛是两件事。半透明特效、DOM 遮挡与玩家误点仍需另看实际画面和操作。

#### 网格和母稿

```bash
npm run gk:art -- grid hero.png --key FFFFFF --out work/master
npm run gk:art -- grid hero-side.png --grid-from work/master/grid.json --key FFFFFF --palette work/master/master.png --out work/side
```

用 `overlay.png` 和 `difference.png` 查边界和取样偏差。`estimated` 是候选，`unresolved` 保留输入，不出母稿。检查 `master.png` 的眼、镜片、手和道具开口。已知倍率可用 `--pitch 6 4 --phase 0 0`，原生稿用 `--pitch 1 1`。`--key` 只去边界连通的近似底色。用 `--stance 顶边Y 原点X 脚底下边界Y` 指定 1× 站姿，`ruler.png` 供同框起稿。只有同画布、同格距和原点才用 `--grid-from`，颜色可取母稿 PNG 或 Visual Bible。整段动作保留起跳、蹲伏和武器运动空间。

#### 从原表取整帧

```bash
npm run gk:art -- sheet strike.png --cols 4 --rows 3 --key FFFFFF --out work/slices
npm run gk:art -- cut work/slices --action strike --fps 12 --out work/strike
```

按行读单张 PNG（每通道最多 8 位）。默认用透明度；`--key` 与 `--key-point` 同 `grid`。不等宽时用 `--x-edges`、`--y-edges` 列出含 0 和图像宽高的全部分界。`overlay.png` 橙色表示跨格、红色待定、粉色触原图边缘、黄色碎片、紫色手调。跨界按八连通部件的前景归属扩展统一画布，不强行缩放或居中，碎片默认保留，出画内容无法补回。`report.json` 看 `overhang`、格外 `outsidePixels`、格内混入 `foreignPixels` 与空帧。

若 `status` 为 `needs-assignment`，先不出帧。保留 `assignments.json` 修订，在 `assign` 里写 `{"component":1,"frame":0}` 指派整件，`frame:null` 丢弃；粘连部件可分多条附 `box:[x,y,w,h]`，须在源图上无重叠地覆盖该件前景。部件从 1 起，帧从 0 起。原命令加 `--fix 已编辑的文件 --out 新目录` 重出。不得跨稿套用。

`--timing` 读 `frames:[{"ms":80},…]` 或 `actions.动作名.frames`，动作名默认文件主干，可传 `--action`。需要复用旧站位时再加 `--align`，顶层给 `cell:[w,h]` 和可选 `pivot`；每帧给 `sourceCrop:[x,y,w,h]` 与 `paste:[x,y]`。只复用平移，不按旧框截断。无时序默认 24 fps，可交给 `cut --fps` 重定。先看原表再决定是否去底，武器形变与切片截断是两类问题。

#### 彩底规划、去底和浅色保护

```bash
npm run gk:art -- matte hero.png --out work/keys
npm run gk:art -- matte green-frames --key green --out work/green
npm run gk:art -- matte white-frames --key white --mask old-rgba --out work/inspect-mask
npm run gk:art -- matte white-frames --key white --mask old-rgba --protect 0 53 21 5 7 --hole 0 64 52 --out work/restored
npm run gk:art -- matte work/restored --key alpha --stabilize --out work/stable
```

先用透明母稿看 `keys.png` 的品红、绿、蓝三底风险。`unsuitable` 时别强行选色。实拍或生成的纯彩底指定 `magenta|green|blue`，清键色并反解窄边混色。`white` 不猜白发与背景，须给同尺寸、同序的 `--mask`；默认沿用旧 RGBA，用 `--mask-channel alpha|gray` 则保留原 RGB。`alpha` 检查已有透明稿。出画内容无法靠扩框修复。

每个 `checks/NNNN.png` 上排为原图、基线与结果深底，下排为变化、基线与结果浅底。红减、青增、黄浅边、紫疑似误删。白底还提示两侧有前景的短浅色缺口，可能是发丝，也可能本就要留空。看 `matte.json` 的触边、空隙、透明度突变及 `pockets.largest`。核过图再按真实位置重复传 `--protect 帧 X Y W H` 恢复原稿、`--clear 帧 X Y W H` 清空，或 `--hole 帧 X Y` 清白底封闭区。`--stabilize` 仅减弱近静止区域的孤立半透明尖峰，不跨过可见阈值，不补单帧靴尖。原速复查遮罩，不把统计当成修好。

#### 动作审片和返修

```bash
npm run gk:art -- cut frames/run --action run --reference hero.png --direction right --gait --out work/run
npm run gk:art -- cut frames/attack --action attack --no-loop --select 0,4-18,22 --mark windup@3 --contact 9@360 --hold 16@130 --duration-ms 800 --out work/attack
npm run gk:art -- repair work/run --frame 14 --roi 103,52,11,10 --out work/inspect
npm run gk:art -- repair work/run --selection work/inspect/selection.json --patch jaw.png --overlay --out work/fixed
npm run gk:art -- aseprite work/fixed --out work/fixed.aseprite
```

`cut` 读 `atlas.json`、帧目录、PNG/APNG、GIF、WebP。从 0 计数，`--select` 指输入位置，范围含两端，可重复。`--mark`、`--contact`、`--hold` 和 `repair --frame` 指选择后的播放位置。接触给出帧首时刻，停帧给出持续毫秒。总长必须容纳停顿及其余帧。`--gait` 只适合侧向原地走跑，步幅为同侧脚完整周期的原画布像素。没有完整证据时保留原序，请手选。原速看 `result.apng`，用 `sequence.png`、`legs.png`、`seam.png`、`diff-sheet.png` 和 `review.json` 查源帧、脚底与突变。局部异常可能漏报，检查转身遮手、工具开口和轮廓。

选框是左上角 `x,y,w,h`，示例要求有第 15 帧且框在画布内。核对 `neighbors.png`，原尺寸补丁默认替换含透明区域，叠画用 `--overlay`。改过源稿或播放选择后重新取框。回看 `repair.png`。图集帧的 `durationMs` 优先，旧图集按 fps 累计取整。返修稿导入 Aseprite 后 `Source` 隐藏留底，`Base` 与 `Repair` 合成可见画面，支持擦除和半透明。不要同时显示原层。普通导入仍为 `Source` 单层。

`pose` 的手部和武器局部返稿也保留第一版还原颜色后的原层。多次局部改稿沿用该层，整帧重绘从新图开始。`--key-point X Y` 可在 `grid --key` 时重复指定封闭背景的取样起点，先核对局部再用，白色高光可能与底色相同。

`grid --key FF00FF` 在图边有不透明纯品红时也清理封闭的品红底。主体有同色装饰就加 `--keep-enclosed`，用 `--key-point X Y` 指定要清的孔。最近邻整倍放大的带噪原稿若满足双轴拟合条件，`grid.replication` 记录复制倍数，格线和局部偏移仍按输入坐标保存。`estimated` 需看原图叠格，已知格距时用 `--pitch`。

#### 局部颜色稳定

```bash
npm run gk:art -- chroma work/run --parts parts.json --out work/colors
npm run gk:art -- chroma work/run --parts parts.json --apply --palette work/master/master.png --out work/recolored
```

`parts.json` 示例：`{"parts":{"glove":{"box":[73,45,12,11],"frames":{"1":{"mask":"glove-1.png"},"2":null}}},"exclude":{"4":"flash"}}`。固定框只取区域，不会跟踪部件。用透明或灰度遮罩、逐帧 `frames` 覆盖框，缺少选区或 `null` 跳过；可见选区不可重叠。外部图相对清单。可加顶层 `master` 与对应部位 `reference` 框或遮罩，以母图为色度基准。刻意闪白、刀光、换装在顶层或部位 `exclude` 指出帧号和原因。

默认仅出 `chroma.json` 与 `part-00.png` 等预览。查 `dispersion`、`maxJump` 与 `--jump`（默认 OKLab 色度差 0.025）标出的相邻突变。`--apply` 只改相邻片段内位置、透明度和明暗相近的局部，保留明度，必要时降低色度；指定角色 Visual Bible 或 PNG 色板后，吸附可能改变明度。看 `before` / `after`、最大明度误差、越板数和改变位置。改色与遮罩候选可继续交给 `cut`、`repair`、`set` 和 `aseprite`，保持时序与已有底稿。

#### 从关键姿态起稿

```bash
npm run gk:art -- pose --example knight --out work/knight
npm run gk:art -- pose --plan work/knight/plan.json --returns painted --out work/polish
npm run gk:art -- turn --example guard --views 8 --out work/guard
npm run gk:art -- turn --example cart --views 16 --out work/cart
npm run gk:art -- turn --model work/cart/model.json --views 8 --out work/cart-8
```

`pose` 的 `plan.json` 记录画布、各关键姿态 `keys`、关节、`grip`、`tip` 和 `durationMs`。`between` 中的 `t` 决定姿态插入点，武器端点沿握点的极坐标弧线引导，可显式覆盖关节。删掉待补绘帧的 `rgba` 后用 `--plan` 出指引。看 `prompts.json`、前后姿态与 `guides/`，按约定文件名提供独立 PNG。临时肢体色必须避开成品色。放大手稿只回贴遮罩内。缺图时只出工作稿，齐全后才输出图集与原速动画。从 `signals.png`、`hands.png`、`trajectory.png` 检查颜色、握持和轨迹。工具不调用图像模型。

`turn` 从同一份关节、分件几何和材质生成各角度，`--detach` 可重复指定碎件名。`turn.json` 记录角度、支点、投影关节和分件索引。行按从南向东的角度，列按动作帧。`sprite_n.png` 法线轴为右、上、向相机。按 `owners.png` 的可见像素归属复合，独立件含被其他部件遮住的表面。检查 `views.png`、`turn.apng`、有动作时的 `action.apng` 和拆件时的 `break.apng`。

#### 组合受损外观

```bash
npm run gk:art -- damage --example cart --out work/damage
npm run gk:art -- damage --plan work/damage/plan.json --out work/rebuilt
```

看 `preview.png` 里的完整邮车与破灯、裂篷、断轮组合。样例用 `turn` 邮车的一处视角，其他方向和动作需另画。`plan.json` 可改：`base` 指完整 PNG，`parts` 把部件名映射到**同一画布上仅该件损坏**的整张 PNG，路径相对清单。`states` 列额外组合，如 `[["lamp","wheel"]]`，省略时追加全损。不会穷举所有子集。

同一像素有不同改法时，写 `priority` 依次列全体部件（低到高），或给 `joints:[{"parts":["lamp","wheel"],"image":"both.png"}]` 指明这组的最终整图。联合稿可恢复底色或擦除。`report.json` 列差分、重叠、冲突与正反序差异。重建任意状态：从完好稿起，依次取 `patches` 中 `parts` 全已损坏的项，在 `xywh` 内按 `mask` 白区直接替换 `image` 的 RGBA，不能用普通半透明叠加。

#### 选稿、审片和游戏时序

```bash
npm run gk:art -- set work/actor.json --master work/master/grid.json --add work/run --pick work/fixed --pick work/attack --out work/pack
npm run gk:art -- set work/actor.json
npm run gk:art -- set work/actor.json --pick work/run --out work/alternate
```

每个角色一份本地清单，含绝对路径，不随游戏发布。`--master` 也可用单帧 PNG。`--add` 仅登记，`--pick` 以动作和朝向为键换稿。换母稿清空选择。选稿和输出保留历史，源或当前包改变后 `currentPackage` 为空。只有有依据时才用 `--record agent|user|runtime --revision <当前摘要> --note "范围、结论和证据来源"`，各类记录独立。机器检查不代表画面或玩法验收。

打开包内 `index.html`，按目标画格高度、原速和浅深底审片。`moves.json`、PNG 图集和 `art_playback.mjs` 可供游戏表现层使用。`walkPhase` 输入碰撞后实际路程，先换算到源格像素，撞墙传 0，瞬移设 `teleported`。`swingTime` 让标记的接触姿态对齐规则给出的时刻，挥空沿用同一时间，取消或无标记返回 `null`。`frameAt` 按逐帧起点查位置。命中反馈只读规则事件。网页循环复看，游戏遵循清单 `loop`。页面和数学测试都不能代替目标游戏验收。

#### 动作切换和中断

用 `set` 选出的包和**项目允许**的切换表。例如已有向右的跑步和挥击，把下例存为 `work/rules.json`，按游戏改频率、位置、事件和窗口：

```json
{
  "tickHz": 60,
  "moves": {
    "run": {"direction":"right"},
    "attack": {"eventTicks":{"contact":22}}
  },
  "edges": [
    {"from":"run", "to":"attack", "exits":[0,9], "entries":[0]},
    {"name":"接触前取消", "from":"attack", "to":"run", "windowTicks":[5,22], "entries":[0,9]}
  ]
}
```

```bash
npm run gk:art -- transitions work/pack --plan work/rules.json --out work/joins
```

- `moves` 的键默认是动作名，可用 `action` 指定实际名称，多个方向要选 `direction`。`tickHz` 必填。`eventTicks` 只比对游戏给的步号。画面按原时长采样，第一步为 0。`report.json` 列出首次采到的步号与偏差、漏采姿势和缺标事件。循环取第一轮。不会把接触当命中。
- `exits` 是最后看见的播放位置，`"*"` 枚举全部能看见的位置；或用 `windowTicks:[首步,结束步)` 指定可切换的步号。第 t 步切换，旧动作只放到 t−1。相同帧对保留窗口内最晚一次。`entries` 从指定姿态帧首开始，默认 `[0]`。受击打断填真实受击动作和允许窗口，不要把受击一律当取消。
- 同画布默认共用左上角。不同时为两者指定 `pivot:[x,y]` 对齐。`offset:[dx,dy]` 为这条边带来的新动作位移，单位为原图像素。默认查脚底、脚跟、脚尖、握点和端点，可在方案顶层写 `"points":["heel","grip","tip"]`。读每帧 `points`，或在动作项中按位置补标 `"points":{"0":{"grip":[42,29]}}`。缺点位标为未测，不从包围框猜。每条边按最大已测点位移选代表，无标注时用预乘色与透明度的缩图差；各点分别最差的帧对见 `worst`。跳变可能是刻意的。
- 打开 `index.html` 切路径与帧对、原速看前后片段，按「到切换点」再退一步检查，叠图只用来诊断。每条边另有代表帧对的 PNG 和 APNG。输出的 `plan.json` 锁定选稿修订；换稿后核对点位和窗口再换修订。具体游戏仍需按实际移动、重定时和事件实机复验。

#### 换武器和重甲交手

在 `transitions` 方案的单个动作中加入 `"geometry":[{"points":["grip","tip"],"lengthPx":46,"tolerancePx":1.5},{"points":["heel"],"at":[114,151],"slots":[0,1,2]}]`。两点查刚性长度，单点查固定位置，原点是未裁切的单帧左上角。分开标不同武器的有效帧和预期长度，明确哪些脚正在承重。省略 `slots` 才查全动作。锚点落在透明处、超差或未标注的帧在审片页列出。`report.json` 的 `geometry` 保存逐帧实测。手部握住了哪个部件、武器透视缩短是否合理仍需看图。

仓库内按上文「在 Edge 核对法线光照和中文字形」备齐 Fusion Pixel 12px 与许可证。运行 `node tools/asset-pipelines/tide-bell/build.mjs`，打开 `test-results/sprite-forge/tide-bell/index.html`，可离线演示和亲自挑战。A / D 移动，J 攻击，K 后撤，L 换武器，R 重战，回车回演示。空格暂停，句点单步，F 切特效，G 切远景视差、水面和前景，H 切局部光和特效发光。按画面下方对应按键也可操作。

#### 双场景战斗与 SDK

`npm run verify:pixel-combat` 创建独立 SDK 候选和临时仓外工程，离线安装后运行制作命令、构建和 Edge 回放。按上文准备 2026.11.10 的 Fusion Pixel 12px 字体与完整许可。结果在 `test-results/pixel-combat/`，`index.html` 可离线打开，`dist/` 为 Vite 产物。`verification.json` 保留候选路径、输入、接触、图层差异和帧间隔。候选不会修改正式版本指针。

构建后用 `node scripts/profile-pixel-combat.mjs` 在 Edge 对比空白页、两场开局与暂停时各 24 帧，另验暂停缩放、单步和恢复。可传入另一份离线 `index.html` 路径作对照。输出中的 `intervalMs` 是浏览器动画回调间隔，`callbackMs` 是回调内同步耗时，包含探针开销。`draws` 统计 WebGL 绘制调用，`canvasPixels` 是作为纹理来源的画布像素总量。它们无法直接测量显卡耗时、总线流量或显示器实际刷新率。

已有新版仓外工程需安装带 `createTransitionClock` 的 `plugin-runtime`、`pixel-stage`、`pixelfx` 和 PixiJS。运行 `npm run gk:pixel-combat -- --init combat`，然后 `npm run dev -- combat`。也可从框架目录用 `npm run pixel:combat -- --init <游戏目录>/combat`，自备字体目录加 `--font-dir <目录>`。输出仅写入新目录，保留 `public/credits.txt`。独立构建用 `npm run build -- combat --base ./`。技能另用 `npm run gk:sync-skills` 同步，遇本地改稿先合并。

两场共用战斗规则。按 M 或点顶部切换《雪窑裂瓷》和《潮钟断甲》。按住 Shift 再按 R 或回车可从暂停状态开始挑战或演示。暂停时可输入招式，句点走一步，Shift 加句点走十步，N 前进到下次交手或最多四秒。先看前甲裂开和反击距离，再在同一帧切 F、G、H，检查重砸尘土、空刺、被打断和接触瞬间。脚线、攻击时序和胜负由项目决定。

按 **Y** 依次看稳击、暴露末步、迎击、撤招、迟撤、连按。按 **T** 保持同一输入帧重放，原锤 `40/22`、延收 `41/22`、迟落 `41/23` 两数分别是总步数与接触步。顶部三个按钮也可点。用 Shift 加 Y 从头原速看当前练习。R 和回车退出练习，沿用所选时序。输入帧从 1 开始，顿帧期间照收命令，最后一次覆盖前面待执行的命令。预输入有九次非冻结判定机会。先看第 66 输入帧有没有裂甲，再看连按第 81 帧的出招能否赶上下一次开放。命中条目末尾为当步特效锚点。`art/joins/index.html` 按 0 起算，三锤接触应在 21、21、22。`art/negative/report.json` 故意把第一锤预期写晚一拍，配合错握点和滑脚检查。

练习中按 M 保留当前输入帧切场。转场时空格暂停或继续，Esc 或点击跳过，系统减动态直接等新场就绪。`@game-kit/plugin-runtime/pure` 的 `createTransitionClock` 提供 `depart`、`wait`、`arrive` 和 `done`，`progress` 是各段线性进度。`pixel-combat/passage.mjs` 按目的地换图案、色带和标题，遮满旧画面才加载一次，完成调用 `ready()`。跳过只省演出，加载完成之前仍遮住舞台。战斗时钟单独推进。

分件使用 `@game-kit/plugin-pixel-stage/pure`。`samplePixelPose` 接收按时间升序的 `[进度,...通道值]`，从 0 到 1，延后通道时保留两端。`cyclePixelPose` 分别指定幅度和相位。`pixelJoint` 解两段肢体，`pixelAnchor` 从关节旋转得到装备端点。`pixelDebris` 按脱落瞬间的位置、归一化进度、横移、向上初速度、终点落差和总旋转弧度求碎片位置。保持画面坐标向右和向下为正。`pixelfx` 默认随舞台更新，固定步可选 `clock: 'manual'`，按实际前进的规则秒数调用 `service.host.advance(dt)`，再从本步接触姿态播放新效果。暂停和顿帧不推进。切场释放宿主，局部重开清空效果。

#### 通行与编辑后果

```bash
npm run gk:art -- street --out work/ferry
npm run gk:art -- street --before work/ferry/before.json --plan work/ferry/plan.json --after work/ferry/candidate-1.json --after work/ferry/candidate-2.json --out work/check
```

首条生成可改的街区与地形配置。`--after` 也接受同一改前版本的 `selector-map` 编辑预览。`--radius` 可覆盖足底半径。用 `index.html` 键盘或点击走动，切换候选与调试图。`report.json` 分开给出各目标、路径和遮挡变化。检查范围为指定起点、采样间距和圆脚印下的四向俯视通行，不外推到跳跃和其他碰撞规则。

#### 跨房间通行

```bash
npm run gk:art -- rooms --example ferry --out work/rooms
npm run gk:art -- rooms --plan work/rooms/plan.json --out work/recheck
```

`rooms` 每项填 `id`、世界坐标 `origin`、`map`、`plan` 和 `doors`。地图及 `street` 计划可内嵌或给相对路径。共用半径、步长和同一套采样格。门用相同 `id` 配对，`side` 为 `east|west|north|south`，`start` 从本房间边缘左或上量起，另填 `width` 与全宽地面 `material`。单端 `external:true` 只能通向图外，验证足底能完全出去，不借图外绕墙。

看 `rooms.png` 和 `report.json`。`topologyConnected` 只表示房间按匹配门相连，`navigationConnected` 才查实际脚印。门的 `matched`、`clearLanes`、`passable`、`reachable` 分别为契合、扫过门槛的通道数、两侧出生点能否经此门互通、从首房间出生点能否抵达并跨过门槛。门后有墙或通道变窄可能使两种连通结论不同。房内互动点仍交 `street` 单测。

#### 镜头、视差和战斗站位

```bash
npm run gk:art -- stage --example --out work/quay
npm run gk:art -- stage --plan work/quay/plan.json --out work/framing
```

示例刻意让窄屏按钮遮住铜铃蟹。替换相对路径 PNG，用 `camera.x/y/zoom` 三组数组给出镜头中心和缩放样本（含极值），逐个组合检查。`views` 给每种输出 `size`、基础倍率 `scale` 与屏幕像素 `hud`。`layers` 从远到近，`origin` 是图像左上角世界位置，`parallax` 为双轴视差系数，`pixelSize` 为每源像素对应的世界尺寸，`repeat` 和 `cover` 取 `none|x|y|xy`。`ground` 与 `forbidden` 为世界矩形；角色 `box` 与 `footprint` 相对 `at`。矩形均为 `[x,y,w,h]`，不含右下边。

看每个画幅最不利样本的 `view-N.png` 和 `view-N-check.png`。`report.json` 给出各层原图补边量、露底、预乘 RGBA 重复边差异、像素倍率、角色裁切与 HUD 遮挡、落脚和禁区。`layout.suggestedAt` 每次只移动一人、固定其他人；`null` 表示没找到合适整数站位。另存候选计划复查，不改游戏规则。只覆盖这些二维镜头，矩形含透明边；接缝提示和 HUD 交叠仍要回实际投影复看。

#### 地形拼接与手绘复查

```bash
npm run gk:art -- tiles --example --out work/river
npm run gk:art -- tiles --plan work/river/plan.json --atlas work/river/atlas.png --out work/check-tiles
```

`plan.json` 的 `corners` 每字符代表一个顶点材质，比成图多一行一列。设材质色阶、岸线、种子、格宽和 `variants`。`coverage: all` 出全部组合，`used` 只出图中用到的组合。`topology.json` 按西北、东北、东南、西南列角点与地块 ID、变体、矩形和摆放。共边取决于共享角点，变体只改内部。原尺寸看 `scene.png`。手改不透明图集后保持布局，用 `--atlas` 查 `review.png` 红标与 `report.json` 的坏边、断岸、透明缺口及亮度差。主动重画岸线也会提示。此检查不代替碰撞验收。

### 本地模型

在框架或已接入 `gk:art` 的外部游戏根目录运行。命令从框架的 `.local/hd-pixel/` 或 `GAME_KIT_ART_HOME` 读取已有 ComfyUI 0.50.0、隔离 Python 3.13 环境（含 Pillow、aiohttp）和本地模型。无需将模型随游戏分发。`models` 只检查本地文件，无需启动服务。用法、模型差异、授权注意事项和换模型步骤见 [local-art](../../.agents/skills/local-art/SKILL.md)。

```bash
npm run gk:art -- models
npm run gk:art -- enhance hero.png --model krea2-turbo --dry-run
npm run gk:art -- enhance hero.png --model krea2-turbo --strength 0.35
npm run gk:art -- enhance background.png --type scene --width 1280 --height 720
npm run gk:art -- batch assets/items --type icon --retries 1
npm run gk:art -- animate hero.png --action run --frames 39 --out .local/art/hero-run
npm run gk:art -- compare
npm run gk:art -- aseprite .local/art/hero-run --out .local/art/hero-run.aseprite
npm run gk:art -- aseprite run.png --tag run --out .local/art/run.aseprite
```

制作默认自动启停离线服务。常驻时在另一个窗口用 `npm run gk:art -- serve`，动画加 `--motion`，按 Ctrl+C 结束。`--low-vram` 用于新起服务。默认端口为 8195。`--out` 指定一个新目录。`compare` 默认取当前项目 `.local/art/` 的最新批次。可传制作目录给 `compare` 或 `resume`，后者按 `run.json` 原参数只重做未完成项。源图不覆盖，动画和单图都需要另行确认游戏内效果。退出码 0 表示操作完成，1 表示有失败项，2 表示命令或环境错误。

`aseprite` 离线导入已完成的 `animate` 目录、该动作的 `atlas.json` 或单个 PNG / APNG。只需 Python、Pillow 与本机 Aseprite，可用 `ASEPRITE_BIN` 指定程序。`--out` 必须是新的 `.aseprite` 文件。动画清单按 `action` 命名标签，图片默认用文件名，可用 `--tag` 指定。保留 `Source` 图层，返修时另起一层。使用上文的 `aseprite:sync` 回导到独立目录后检查帧序、时长和透明边缘。

`run.json` 在提交前保存任务号。`resume` 对已提交、回执不明或下载中断的项先查原服务历史和队列，已完成时取回结果，不自动重发。查不到时留作 `unknown`。自行启动的隔离服务退出后临时历史与输出可能已清理。长任务需要跨进程取回时先启动常驻 `serve`，在同一端口恢复。确认需要重新生成时另开批次。

SDK 新项目随附脚本。旧脚手架项目显式升级可补齐缺失命令。已有游戏通过 `sdk:adopt` 自选脚本时可加 `--scripts art`。`sdk:sync-skills` 仅同步技能，未接入脚本时可在游戏根目录用 Python 直接调用框架的 `tools/asset-pipelines/local_art.py`。

#### Klein 起稿和 XPixel 转换

`hd_pixel.py` 使用 `GAME_KIT_ART_HOME` 指向的独立安装目录，默认 `.local/hd-pixel/`。在一个窗口运行 `serve`。在另一个窗口运行 `generate`，按需要重复 `--reference` 加入有权使用的图片。生成的图片保存在 ComfyUI 输出目录和指定位置，参考图片副本保存在本机 ComfyUI 输入目录。`*.workflow.json` 记录 API 节点图，引用的是该输入目录的文件名。`--port` 放在子命令前，两端保持一致。

```bash
python tools/asset-pipelines/hd_pixel.py serve
python tools/asset-pipelines/hd_pixel.py generate "A brass maritime compass on deep teal, clean graphic shapes" --seed 73 --width 768 --height 768 --out compass.png
python tools/asset-pipelines/hd_pixel.py generate "Change the compass lid to ivory enamel" --reference compass.png --out enamel.png
```

XPixel 单独运行，`--size` 提交 12–96 px 的目标长边。模型按网格和总面积限制调整实际尺寸与比例，正方形目标 96 的实测结果是 78×78。请以导出的 PNG 为准。选择 `--outline 1` 无轮廓、`2` 自然细边或 `3` 硬暗边。带明显透明区域的输入自动使用透明转换。需要释放显存时，先在 ComfyUI 卸载模型或在启动窗口按 Ctrl+C 停止服务。

```bash
python tools/asset-pipelines/hd_pixel.py pixelate enamel.png --size 96 --outline 2 --out enamel.pixel.png
```
