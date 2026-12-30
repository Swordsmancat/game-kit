---
name: local-art
description: 在 game-kit 或外部项目用本地 ComfyUI 离线生图、以图改图、批量优化图标、生成角色动作、排查缺失权重和显存、比较与续跑。适用于本地模型、Krea 2、FLUX.2 Klein、M_Pixel、MiniMax H3Anim 和 gk:art。仅做审美讨论或纯像素手绘不需要启动推理。
---

# 本地生图与既有项目改图

## 从项目起步

- 先读目标项目已有的美术规范、资源加载方式和用户要求。用户指定本地时，不调用在线生图服务、不上传素材。保留原件，只在项目工作目录出候选。不要把权重、临时服务或试验目录放进发行包。
- 在项目根运行 `npm run --silent gk:art -- models`。若没有该脚本，查看项目 `.game-kit.json` 的 `frameworkRoot`，从项目目录调用 `python "<frameworkRoot>/tools/asset-pipelines/local_art.py" models`。后续用同一入口替换 `npm run gk:art --`。框架目录由本机安装决定，不能从游戏目录名推断。解释器在部分系统为 `python3`。`GAME_KIT_ART_HOME` 指向包含 `env/`、`ComfyUI-0.50.0/`、`weights/` 的共享安装。外部项目沿用这一份。
- `ready` 只表示找到了配方所需的本机文件。缺失时列出具体文件和已有候选。不要静默改用云端、下载大权重或改变画风。若用户只问流程，读现有记录即可。
- 改项目美术时，从正常入口看真实游戏。用同机位常态和繁忙时的一帧定位最值得改的素材。先排除采样、遮挡与光照问题。取独立原图做参考，避免把界面、字和效果烘进场景。原尺寸太小可提供放大稿，保持画面比例和透明边界。首次只试一个重点对象，比较时固定背景、视角和显示大小。

## 从母稿到同屏返修

横版新作或成套试制，优先从这里开始。下列命令前加 `npm run --silent gk:art --`，或在框架根用 `python tools/asset-pipelines/local_art.py`。每次输出到新目录。离线处理无需权重；生成原画按用户指定的媒介和宿主授权进行。

1. `direction --look "色组与母题" --light "主光方向与暗部色" --hero "剪影、握法与识别色" --scene "地标、地面与远景" --icon "镂空与点色" --foot 110,280 --out work/brief`。换成具体设计，可只给一种资产。默认 640×360、角色高 96、图标 32、朝右。朝左用 `--facing left`。键色与主体冲突改 `--key green` 或 `blue`。`--source-size` 用预期场景生图尺寸。先读输出的 `*-prompt.txt`，把设计冲突改掉再送图像工具，保留实际指令、原图和回执。相机、明暗组、背光方向在同一套里保持一致。`--action` 给单次动作写参考图指令，指定预备、接触、回收，附上选定母稿。
2. `master hero-raw.png --height 96 --colors 48 --key magenta --out work/hero`。图标用 `--height 28 --canvas 32x32 --colors 24`。透明稿用 `--key alpha`。看 `review.png` 与原大 `sprite.png`，失去关键颜色时用原稿取样 `--protect RRGGBB`，可重复。锁定脸、握点和镂空；局部错形用 `retouch`。已有合格原生稿直接沿用，项目色板约束走下节 `concept`。
3. `idle work/hero/sprite.png --frames 8 --plan parts.json --out work/breath`。按实际像素定位可动部位，计划示例见 `tools/asset-pipelines/README.md`「横版同屏制作」。不带计划可先出基础呼吸；题目要求耳、围巾、重物要分别标，检查连接处，切勿用整图起伏替代。出招另走 `pose`，支点、握点、惯性、触敌帧要明确。用 `set` 绑定同一母稿和动作图集，`transitions` 看切换。
4. `backdrop scene-raw.png --size 640x360 --colors 48 --actor work/hero/sprite.png --foot 110,280 --out work/bg`。先看原图尺寸和实际脚线。`--keep X,Y,W,H` 在原图保护地标，`--light X,Y,W,H` 在目标图保光。检查 `scene.png` 和 `world.png`。人物后亮线抢眼时调 `--stage`，远港太碎调 `--far`，禁用全图抹黑。移动镜头另走 `stage`。
5. `dailies work/hero/sprite.png --idle work/breath --backdrop work/bg --icon work/item/sprite.png --direction work/brief/direction.json --out work/look1`。先看 `world.png`，再看 `motion.apng`、`seam.png`、`icon.png` 和告警帧。脚滑或重物同步上浮改 `lockY` 和部件权重；轮廓与地标相切改站位或画面；局部偏色改母稿。换母稿后重出待机与同屏。复看加 `--previous work/look1 --note "具体问题和修法" --out work/look2`，用前后图、差分和原速动作判断是否有效。无告警仍需看图。离线观感、用户认可、游戏实机证据分开。

**动作交接**　用 `transitions` 报告保留出招与收势的帧号、规则步长、脚底、握点和武器端点。把 `geometry` 超差、离开实色和缺标分开处理。改握柄后回到母稿重出相关姿态。用[三套同屏参考与实机复验](../pixel-art/SKILL.md#三套同屏参考与实机复验)对照实际画面，再把规则确认的接触点交给 [pixelfx](../pixelfx/SKILL.md#固定步与暂停)。离线缩图和动作用本地文件即可，无需启动模型。

### 已给角色与背景两张原画

保留原画色块和清晰边界时优先试 `backdrop --sampling majority --colors 48`。只加所需的 `--size`、`--focus`、`--keep`、`--actor`、`--foot` 和 `--out`。先在原尺寸裁框收色，再按每格的多数色缩小。不要叠加下文的压暗、提亮、细节、保色或调色参数。`original.png` 为清理前的多数色图。用同一动作放回背景，确认招牌、灯芯、地面细边及暗处主体；必要时用 `--patch`。原画小于目标尺寸时另选采样方式。

直接使用 `master --key alpha --height 96 --canvas 128x112 --colors 48`、`idle --plan` 和 `backdrop`。按题目换尺寸。先读框架 `tools/asset-pipelines/README.md` 的「动作细节与局部光」。不再生成图片。核对实际 `sprite.png`，在原生坐标里找脚、手、装备、松件和小光源。调整 `--focus` 或取原画的精确裁框，脚底和实际道路对齐。候选先看原速、再慢放，动得太齐或细节看不到要回看局部连续帧。

- 区分短促的耳尖反应、飘带传递、重尾缓动、握持部位滞后。给松件加 `phase` 和 `curve`，给有重量的部分留停顿；`delay` 在根和梢之间逐步推迟。别把全身套同一条波。打亮金属边、灯芯或眨眼用 `accents` 在跟随动作的局部换母稿里的颜色。用真实像素取色。包含发光物时只动火芯和边缘反光，避免整个灯罩跳色。盯住变化很小的部位，核查 `motion.json` 端点和实际像素是否真的在动。
- 悬挂的硬物把外壳与连接处分开处理。给 `weight` 框写 `travel`，按每帧相对母稿的 `[dx,dy]` 整数位移安排滞后与回摆。若靠近另一只手、胸甲或杖杆，要检查它们有没有被带走。用 `accents` 让局部高光跟随外壳。
- 背景保留原画最有意思的局部。用 `--relief` 留住墙体、招牌、骨架的明暗转折。按实际灯或逆光开口用 `--glow` 在收色前给环境加局部受光，暗场有冷暖之分，明场保住落日与草地的距离。不让小灯吞掉轮廓。相同取景对照 `original-world.png` 与 `world.png`，最后 `dailies` 用同一母稿看循环。

小面积标志和亮芯可能在收色后与周围同色。把 `original.png` 与 `scene.png` 对照。两层合并时，从原图分别取代表色给 `backdrop --protect RRGGBB`，并用 `--light` 保护小区域。实看光源形状和远景层次是否都保住。

原画已经有明确像素边时，用相同裁框试 `backdrop --sampling nearest`，对照默认 `lanczos` 的细线、台阶和轮廓。非整数缩小要检查斜线断笔。暗景出现横带先看 `--stage 0`。有用户选稿时，固定选中的角色与动作逐帧只换背景，再看各自完整版本。背景、动作和整体分开记，允许两版都不选。

暗部几层岩壁被合并或天空色阶不足时，保持采样和裁框不变，试 `--palette-fit area`。按像素面积收色可能丢掉很小的亮点，必要时从原画用 `--protect` 单独留色。已有背景偏好时，先按原构图做对照，保留胜出的旧背景与新动作组合。构图补画与收色分开选，不能用填满留白来代替改善背景。

人物和环境放在一起后再处理最显眼的一处问题。若持灯角色脚边没有受光、渡口读不出水面或招牌字形断裂，按场景材质和光源画少量成组细节。用 `backdrop --patch paint.png` 合入同尺寸二值透明层，保留修前、修后和绘制层，用修后的场景重出 `dailies`。不要直接覆盖审查目录里的图。

交付前把道具局部和整身一起看。对着底色能否辨出手指包住杆、提梁穿过手、前臂进袖口？先合并胸口和袖口的零碎色块，靠接触边分开前后，再点一个材质高光。动作有疑似分离时，先按帧找小块的实际坐标，检查脚踝和膝盖，脚底没动也可能断腿。先保留一套尺寸和配准都正确的文件，再另存局部返修。

## 批量重绘前，先比一件

- 明确像素画风的独立 PNG：`npm run gk:art -- plan public/sprites` 只读，不推理。限本批目录，按实际情况加 `--bible art/visual-bible.json`、`--pilot wolf/idle.png`。默认优先提示浅色易损件；实际主角、常见和难处理的不一致时，指定最能改变决定的一件。已有脚本能处理就不要重写。
- 加 `--out work/plan.json` 留源图摘要，可在各 `items` 填独立 `prompt`。动态角色按实际播放顺序加 `--sequence walk wolf/walk0.png wolf/walk1.png --loop walk`，另列待机切行走等实际边。升级形态、方向分别列，不按文件名猜动作。静帧不需要序列。
- 已有改稿：`finish work/plan.json --pilot --candidates edits --out work/first`。需要本地推理才用 `batch work/plan.json --pilot --type character --dry-run`，确认配方、授权和模型后去掉 `--dry-run` 加 `--out work/one`，再 `finish work/plan.json --pilot --run work/one --out work/first`。生成默认还原原稿画布与透明度，核对浅色边、被截留的轮廓与落脚，不把保留遮罩说成原始模型输出没变化。
- 按项目约定审稿后，同配方 `batch` 把 `--pilot` 换成 `--rest`、输出换成 `work/rest`，用 `finish work/plan.json --run work/one --run work/rest --out work/review`。可用 `--palette` 指定母稿或角色色板。手工改稿用同路径的 `--candidates edits` 代替两处 `--run`。新稿保留在 `sprites/`；不自动覆盖、批准或重跑。
- `continuity work/plan.json --candidates work/review/sprites --out work/poses` 对比明确声明的姿态与接缝。缺帧先补齐；只有待机换了、其他帧未变时复看实际切换，局部偏色用 `chroma`，图集时序用 `transitions`。`review.json` 和拼板仅是离线材料。授权接入后通过项目正常入口，用 `gk:audit-ui -- --url <URL> --sprite-review work/review/review.json` 核对响应字节，再查真实绘制、遮挡、命中与原速动作。读 `incomplete`，不能用已下载或 UI 零违规宣称整体验收。

## 概念图缩小、局部修稿与实机试装

- `grid` 看到 `unresolved` 或 `master` 为空就保留诊断。已有透明插画可用 `concept hero.png --height 34 56 --palette approved.png --palette actor.json --outline 211B35 --out work/compare`。高度包含一圈可选描边。色板按输入继承，描边须已在其中。无透明度时先核对 `matte`，明确纯色底可加 `--key`。比较 `comparison*.png` 的原尺寸、放大和标记图，众数可能吃掉眼神和羽片。
- `retouch work/compare/sprites/mode/34.png --palette work/compare/palette.json --region eye 8 6 4 3 --protect pupil 9 7 1 1 --out work/area`。用本图的实际坐标。只改 `selection.json` 的 `runs`，或回传等大 PNG，执行 `retouch --selection work/area/selection.json --patch edited.png --out work/revised`。改剪影需显式 `--redraw`。对照 `difference.png`、`revision.json`、`review.json` 和真实命中。区域变化或 `STALE` 重新取框，保护冲突不要擅自取消保护。
- 用 `sprite-review --sprite hero_walk.png work/revised/sprites/34.png --palette work/compare/palette.json --out work/actor` 明确游戏相对路径，多帧重复 `--sprite`。对有审稿接口的游戏，`gk:audit-ui` 配合 `--sprite-review work/actor/review.json --sprite-scene scene.json`。本机 `--sprite-preview` 仅用于独立浏览器临时试装，不能证明正式资源已更新。看 `spriteScene.gaps`、`violations`、`unplanned`，未测不算通过。格式见框架 `tools/asset-pipelines/README.md` 的「概念图转原生像素角色」。

## 现成素材与离线制作

直接用项目 `gk:art` 或上面的 Python 路径，命令带 `--help` 查参数。当前 Python 需 Pillow、NumPy、SciPy，地图还用框架 Node 依赖。无需先检查权重。完整示例见框架 `tools/asset-pipelines/README.md` 的「离线角色与地图」。每次输出到新目录。

- `grid hero.png --out master` 查叠格、1× 轮廓和同框标尺。已知原生画稿指定 `--pitch 1 1`。拟合不稳保留原图。整段同画布用 `--grid-from master/grid.json`，可用 `--palette` 指定视觉母版或母稿。
  原图经最近邻复制时留意 `grid.replication`。`estimated` 仍要检查眼睛、握柄和封闭空隙。`--key FF00FF` 在边界有纯品红时可清理封闭品红底，人物也有纯品红时加 `--keep-enclosed` 并用 `--key-point X Y` 指定要清的孔。
- `sheet strike.png --cols 4 --rows 3 --key FFFFFF --out slices` 检查原表跨格、触边、空帧和碎片。透明稿省略 `--key`。先看 `overlay.png`，归属含糊时填写 `assignments.json`，用 `--fix` 在新目录重出。`--timing` 保留时长，`--align` 只复用历史整帧平移，结果可交 `cut`。
- `matte hero.png --out keys` 按透明母稿排除冲突底色。彩底给 `--key magenta|green|blue`，白底务必 `--key white --mask 既有透明版`。先看 `checks/` 深浅底，核对后用 `--protect 帧 X Y W H` 保护发丝和高光、`--hole 帧 X Y` 清封闭白底。已有透明帧用 `--key alpha`；`--stabilize` 仅供对照。
- `chroma run --parts parts.json --out colors` 先查指定遮罩或取样框的 OKLab 偏色。`frames` 逐帧改选区，`exclude` 排除受击闪白、换装等有意变化。只在确认后加 `--apply` 另出候选，严格像素稿带 `--palette`，回看变色位置、越板和明度变化。
- `cut <atlas或动画> --direction right --gait --out run` 先看原速、首尾与支撑脚。`--select` 手选输入帧。`--contact 9@360` 让播放位置 9 落在 360 ms。`--hold` 锁持续时间，所有位置从 0 起。手工核对小道具，空告警不保证正常。
- `repair run --frame 14 --roi 103,52,11,10 --out review` 只示范选区格式。按实际帧查看相邻放大，再传 `--selection review/selection.json --patch region.png` 回贴到新的 `--out`。默认替换含透明，叠画用 `--overlay`。选稿变更重取框。
- `pose --example knight` 给出可改的 `plan.json`。先关键姿态再按 `between` 补画，`--plan` 生成相邻参考、临时色和握点指引，`--returns` 收回独立 PNG。外部生成需遵守用户的工具与授权选择。`turn --example guard` 或 `cart` 看八向人物、推车和拆件，改 `model.json` 后可用 `--model` 重出。`street` 生成可行走的小街区，`--before`、`--plan`、`--after` 检查选择器地图的改动。以上命令加 `--out <新目录>`。
- `set actor.json --master master/grid.json --add run --pick fixed --out pack` 关联候选和选稿。只导出显式选择，开 `pack/index.html` 看原速和目标尺寸。切换候选、时序或修补后检查 `currentPackage`。仅凭已有授权和实际证据记录用户选择或实机结论，不把机器检查、代理偏好和人审混在一起。
- `transitions pack --plan rules.json --out joins` 只查游戏允许的切换。方案写 `tickHz`、`moves` 和 `edges`。例如 `{"from":"run","to":"attack","exits":[0,9],"entries":[0]}` 选最后可见的跑步帧，也可用 `windowTicks:[首步,结束步)` 指定可取消窗口。用 `index.html` 切路径、到切换点、倒退一步看原速和叠图。点位缺失不推断，不为对齐动作改游戏命中规则。
  换武器可在各动作里声明 `geometry`，如 `[{"points":["grip","tip"],"lengthPx":46,"tolerancePx":1.5,"slots":[0,1]},{"points":["heel"],"at":[114,158]}]`。按实际长度和支撑期填值。检查离开实色、超差和未测帧，分别看动作内和切换处。透视缩短或已经离手的帧不套持械长度。
- `damage --example cart --out damage` 生成破灯、裂篷、断轮的组合。用 `--plan` 换成同画布的完好稿和逐件损坏稿。检查正反序、冲突区、透明断口和暴露的内层；重叠冲突给优先级或联合稿。单方向对照不代表全部方向。
- `rooms --example ferry --out rooms` 从双地图开始，改 `plan.json` 后用 `--plan` 检查世界坐标、门宽、材质和出口。看 `rooms.png`，区分拓扑相连和按真实足底扫掠能通过。
- `tiles --example --out river` 生成共享角点的不透明地块。按 `plan.json` 改材质、变体和角点。`--plan river/plan.json --atlas edited.png` 复查手绘地块，先看 `scene.png`，再看 `review.png` 和 `report.json`。
- `stage --example --out quay` 生成多层与窄屏遮挡反例。将实际二维镜头范围、缩放、目标画幅、HUD、脚印和禁区写入 `--plan`。看每个画幅最不利的 `view-N-check.png`，另存候选位置后再验。不可自动改游戏碰撞或缩小敌人。

## 按需求选命令

```bash
npm run gk:art -- enhance hero.png --model krea2-turbo --strength 0.35 --prompt "Keep the brass goggles and open wrench. Broader sunlit folds." --dry-run
npm run gk:art -- enhance hero.png --model krea2-turbo --strength 0.35 --prompt "Keep the brass goggles and open wrench. Broader sunlit folds."
npm run gk:art -- enhance background.png --type scene --width 1280 --height 720
npm run gk:art -- batch assets/items --type icon --model flux2-klein --retries 1
npm run gk:art -- animate hero.png --action run --frames 39 --out .local/art/hero-run --prompt "Run right, keep the sword in the same hand."
npm run gk:art -- aseprite .local/art/hero-run --out .local/art/hero-run.aseprite
npm run gk:art -- aseprite run.png --out .local/art/run.aseprite --tag run
npm run gk:art -- compare
```

- 以上示例路径要替换为真实素材。`--dry-run` 读图和配方，无推理或文件写入。输入单帧 PNG、JPEG、WebP。默认按原宽高比取长边，人物 1024、场景 1280、图标 512。明确尺寸需同时指定宽高，为不小于 64 的 16 倍数。输入按比例居中，以白色填充透明和空白区域。静图结果是待去底的候选，不能假设模型保留原透明度。固定 `--seed` 和原图，比较时每次只改一个变量。优先查看对照拼图和有疑点的局部，避免整批大图回传。
- 默认 `krea2-turbo` 适合保留结构的小改动，8 步。`krea2-raw` 用于慢速细节对照，52 步。两者及 M_Pixel 的 `--strength` 取值大于 0 且不超过 1。人物和图标默认 0.35，场景 0.45。改动过大时调低，按真实观感决定。`flux2-klein` 用参考条件进行语义编辑，4 步，不接受强度。`m-pixel` 为 DreamShaper 8 加 M_Pixel，另有 `m-pixel-aom`、`m-pixel-counterfeit`、`m-pixel-meina`。这些仅用于像素风比较，采用单次采样。
- 若画面含可走平台、墙体或可交互物，优先只重绘独立远景，保留前景与碰撞对应的原图层。合并图试稿先叠回原版检查接触边、出口和遮挡。试片中场景强度 0.45 曾让整段栈桥消失。发现漂移时分层或减小强度重做，不为迁就生成图改碰撞。
- `animate` 使用 MiniMax H3 FL2VA 和 H3Anim。传一张完整单人图，保留运动空间。`run`、`idle` 默认 73 帧循环，`attack` 默认 56 帧播放一次。默认 512 方图，宽高至少 256 且是 32 倍数。帧数取 `5 + 17k`，24 fps。短试片可用 256 方图和 22 帧。5 帧仅够验证接口，可能看见手臂重影和不完整的步态。全序列原速查看落脚、持械手、攻击时刻、首尾衔接和深浅底遮罩，不自动猜选帧或实际命中点。
- H3 即使只生成 5 帧也要载入完整模型。本机 RTX 5060 Ti 16 GB 上一次 256 方图、5 帧试跑耗时约 521 秒。CLI 的 `--timeout` 默认每项 1800 秒。给外层执行器留出服务启动和导出时间，避免它先杀掉任务。`resume` 不会从中断的采样步继续。
- 从零起稿可在常驻服务运行时调用框架的 `python tools/asset-pipelines/hd_pixel.py generate "..." --out <全新文件名>.png`，该入口固定用 Klein。不要覆盖已有文件。

## 转入 Aseprite

`sheet`、`matte`、`chroma --apply`、`cut`、`repair` 和完整的 `pose` 输出中有 `atlas.json` 的目录都可直接导入。逐帧毫秒数优先。带返修时隐藏 `Source` 留底，显示 `Base` 和 `Repair`，回读时分别检查原层与合成层。

`aseprite` 读取已完成的 `animate` 目录、该动作的 `atlas.json` 或单个 PNG / APNG。需要 Pillow 和本机 Aseprite，可用 `ASEPRITE_BIN` 指定，无需模型服务。`--out` 为全新 `.aseprite` 文件，目录须支持硬链接。默认标签取清单动作名或图片文件名主干。APNG 跳过静态封面，保留重复帧和累计时长。`Source` 存原件，局部改图优先另建层。

使用 MCP Live 时先核对当前会话、文档路径与修订号。小范围预览需指定帧和画布坐标。确认整帧与局部一致后再批量修改，另存副本。撤销针对最近一次操作，遇到人工编辑先重新读取状态。回读工程时核对标签、每帧毫秒数、选区外与未改帧。PixelForge-H3 可供统一色板和导出，先保留未稳帧版本。快速动作要先看腿、武器和围巾，联动遮罩的稳帧可能删掉只占一帧的轮廓。

## 服务、批量和失败恢复

计划中断恢复时用常驻服务，退出自启隔离进程会清除临时输出。任务号在提交前落盘。对已提交、结果未知或下载未完成的项，`resume` 先查原端口的队列与历史。能恢复就下载到原尝试目录，`unknown` 保留任务号，不自动重复推理。未发送或明确失败的项可以重新制作。

默认只访问 `127.0.0.1:8195`，端口空闲时命令自行启动隔离进程，完成后关闭，批量共用一次。反复试图可在独立终端 `npm run gk:art -- serve --motion`，需要动画才开 `--motion`，操作完成后在该窗口按 Ctrl+C 退出。不要终止别人启动的服务。端口冲突时给服务和命令都加同一 `--port 8196`。显存不足先减尺寸、帧数，串行处理，必要时新开 `--low-vram` 服务或直接给制作命令加该参数。它关闭节点缓存并启用低显存模式，速度可能下降。已有服务不会自动切配置。

`--out` 指定未存在的独立目录，默认在项目 `.local/art/` 下新建。`batch` 递归取目录内图片，子目录同名图由序号区分。选干净的输入目录。命令结果列出 `run` 路径和 `comparisons`。每项在独立尝试目录保存 `source.png`、`reference.png`、`workflow.json` 和 `result.png`，动画还附独立帧、`sheet.png` 和 `atlas.json`。输入副本、参数、文件大小与来源说明见 `run.json`。常驻服务另有本机输入与输出副本。

`compare` 无参数处理默认目录中最近一次制作。指定目录运行 `npm run gk:art -- compare <run>`。对照每页至多四项，动画另有 `compare-motion-001.apng`。批量部分失败先交可看的成功项，查记录中的 `error`。只对连接问题和超时用 `--retries 1`，排查超时前确认队列里有无已提交的同一任务。修正源文件或环境后 `npm run gk:art -- resume <run>` 只重做未成功项。未完成项重新读取原路径，成功项保留快照。更改模型、设定或成功项时另开一批。不要同时续跑同一目录。

## 接回项目与切换模型

用原件和新稿做一次相同镜头的对比，保留角色脚底和握点、场景可走边界、UI 文字和点击范围。先查本项目已有脚本。外部项目可用 `gk:prepare-sprite` 和 `gk:audit-visual` 按 Visual Bible 处理；像素项目再用 `pixel-art`、`gk:pixel-audit`、Aseprite，动作特效交 `pixelfx`。没有游戏入口时只能报告离线对照。选定后按授权范围替换，保留可恢复原件。记录素材、模型与许可。Krea 商用有收入条件，H3 地域限制涉及输出，核对 `models` 给出的许可和其他输入权利。

新模型先看现有配方能否覆盖。同家族在框架 `tools/asset-pipelines/art_models.py` 登记独立 ID、组件、许可和采样参数。新架构按其本机节点图实现加载、编码、采样、解码和 SaveImage，保持 `reference.png` 和结果约定，用小图实跑并核对对照。只换文件名无法切换架构。若用户只要求接入别处已生成的图，直接沿用项目导入流程，无需再次生成。
