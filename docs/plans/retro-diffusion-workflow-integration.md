# `game-kit` 高精度 2D 像素美术工作流

**当前选型**　优先 GPT Image 2 Codex 直出，本地静图仅留 Krea 2 Turbo 原版，连续动画保留 MiniMax H3 试验能力。见 [5.39 的选择与权重清单](#539-模型取舍与本地权重)。此前各节的安装情况按试验当时记录。

用户已要求搭建本地高精度二维像素工作流并查看实际效果，参考《INARI: The Seven Daughters》和《潜水员戴夫》。Windows、RTX 5060 Ti 16GB 和 Aseprite 1.3.18.7 已用于本机试作。第 2–4 节保留可选的接入设计。第 5.6 节评估《潮汐驿》，第 5.7–5.8 节记录两次被否决的人物试作。[两版角色交付复核](#59-两版角色交付复核)保留用户对造型和动作的要求。

## 1. 先做一段能改的高精二维画面

建议以 **Aseprite 原尺寸逐帧角色、Krita 分层场景、`game-kit` 实机合成**为主。需要本地 AI 时先加 ComfyUI 与 FLUX.2 klein 4B，承担设定变体与选区返修。把预算优先留给主角定稿、关键动作和一处场景地标。首轮可只用二维图层完成，暂缓三维模型、自动动画服务和插件采购。

### 1.1 参照作品给出的制作依据

- **《INARI》的高速动作**。[1HP Studio 访谈](https://minimap.net/magazine/dev-interview-inari)强调精细流畅的像素画和配套动画、特效。[官方介绍](https://www.kickstarter.com/projects/1hpstudio/inari)说明投掷、瞬移与落点的关系。我们用动作前后的姿态方向、重心和落点可读性来验收。公开资料不足以确认其绘图软件、角色像素高度、帧率或具体绑定方法。
- **《潜水员戴夫》的层次与生命感**。[导演黄载皓访谈](https://softwareengineeringdaily.com/articles/developing-dave-the-diver-with-jaeho-hwang-and-minsuk-cha/)确认戴夫是 2D 像素角色，海底背景和部分巨型鱼类使用 3D。[美术负责人郑基烨接受采访](https://www.gameabout.com/news/articleView.html?idxno=84685)时谈到观察纪录片并用 Spine 表现鱼的游动。当前用远近色阶、视差、前后遮挡和独立生物循环表现空间，镜头大角度绕行与生物朝纵深转体需要额外绘制。
- **可照着执行的二维工序**。[Tribute Games 在 2026 年公开的流程](https://80.lv/articles/scott-pilgrim-ex-tribute-games-on-pixel-art-pipeline-animation-and-collaborative-work)从角色概念稿开始，做原尺寸站姿排表，再画主角动作关键草稿、制作动画、到引擎标注逐帧数据。团队用 Aseprite、Photoshop 和自研工具。这里选用 Krita 管理分层母稿，沿用仓库的导出和合成能力。[《动物井》作者的渲染拆解](https://blog.playstation.com/2022/07/20/how-animal-well-taps-into-ps5-hardware-to-elevate-2d-pixel-art-platforming/)另提供了分层合成与手修法线的参考。

[上轮五组试作](inari-hd-pixel-visual-spike.md#83-复核结论)里，剪影没有回答人物内部细节能否成立，渲染演示也没有验证同一角色的完整动作。新一轮应保留脸部朝向、衣料分块、持械手和武器的可见关系，先审无光效的彩色人物，再看整屏运动。

### 1.2 工具优先级与工作文件

| 制作环节 | 建议用法 | 留给下一次修改的内容 |
| --- | --- | --- |
| 人物定尺与定稿 | 在同一地平线画主角、配角和一个有尺寸感的道具。Aseprite 原尺寸修头发外轮廓、面部亮面、衣褶转折、手和武器之间的负形 | 分层 `.aseprite`、原尺寸站姿排表、材质色阶、握点和落脚线。站姿缺少个性时先重画设定，必要时委托像素画师定稿 |
| 动作 | 用 [Aseprite 时间轴](https://aseprite.org/docs/animation/)与洋葱皮先画关键姿态和时长，再补过渡。大角度扭身、手臂跨过身体、刀刃透视变化单独重画 | 按动作标 Tag，分前臂、武器、身体和衣摆。仅同图同位置用[链接帧格](https://aseprite.org/docs/linked-cels/)。保留每帧原点、手部附着点与动作事件时刻 |
| 场景 | [Krita 图层与蒙版](https://docs.krita.org/en/user_manual/layers_and_masks.html)保存构图与局部返修。分别画远景大形、中景地标、交互平面、前景遮挡及独立的环境循环。需缩图的层单独用 `forge_hd_pixel.py` 起稿，在最终网格重整色块 | 保留 `.kra`、无角色底图和各层 1× 透明 PNG。远景收窄明暗跨度，对比集中在手、道具和活动路线。滚动时画足被遮住的区域。长地图可再评估 [Tiled 图像层和视差因子](https://doc.mapeditor.org/en/stable/manual/layers/)，尚未验证框架导入 |
| 局部生命感 | 鱼鳍、衣摆、招牌或倒影各做独立循环。先用现有二维变形或逐帧方式。重复动作多时才比较 PixelOver 或 Spine 的返修收益 | 肢体与附件分层，记录固定端、关节和摆动相位。若旋转打碎像素轮廓，改用替换帧。[Spine Essential 不含网格变形](https://esotericsoftware.com/spine-meshes) |
| 实机合成 | `pixel-stage` 先合成无光原图，再给有方向变化的表面加法线，灯芯等单独发光。核查自动法线是否把衣服花纹误当凸起。特效沿用 `pixelfx` | 保留基础色、必要的法线和发光层、同机位无光与最终图、原速片段。游戏判定由核心规则决定，动画对齐事件 |

#### AI 与额外工具的使用边界

- **母图与局部修改**。首选 [ComfyUI 的 4B 蒸馏版模板](https://docs.comfy.org/tutorials/flux/flux-2-klein)。[BFL 模型卡](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B)列出约 13 GB 显存、多参考编辑及 Apache 2.0 许可。16 GB 有试用空间，峰值要按本机工作流测量。把认可的原创角色设定、姿态草图或场景结构作为输入，生成结果另存一层，仅通过蒙版合入指定区域。避免每帧独立重新生成造成身份与纹理跳动。[Krita AI Diffusion](https://docs.interstice.cloud/edit-models/)的 Klein 支持标为实验性，[复用 ComfyUI 服务](https://docs.interstice.cloud/comfyui-setup/)需要额外节点，首轮可以直接导入图层。
- **低成本像素起稿**。[独立 RD Flow 64](https://github.com/Retro-Diffusion/rd-flow-64)支持 Windows、CLI 和 ComfyUI。约 6.8 GB 总下载量，固定 64×64，可透明，`--palette` 直接接受 `.gpl`，无需先买 Studio。只测试静态图。[独立权重许可 §2–5](https://huggingface.co/Retro-Diffusion/rd-flow-64/blob/main/LICENSE.md)允许预生成图片用于商业游戏，限制模型商用和提供付费服务，禁止拿输出训练模型。仅在制作端单独使用，不把权重、推理调用或下载器塞进游戏或分发的 SDK。与付费扩展许可分开记录。
- **分层动画**。[PixelOver 的 Aseprite 工作流](https://docs.pixelover.io/tutorials/aseprite_workflow/)从 0.19.2 起可导入分层、标签与时间，支持 [2D 骨骼](https://docs.pixelover.io/tutorials/bones_animation/)及[改 3D 骨骼和挂武器](https://docs.pixelover.io/tutorials/edit_3dmodel_bones_pose/)。它需要拆件、补画、摆姿势。导入忽略瓦片图层，混合模式变普通，标签只正放，非统一时长会取整。自动重载只更新画面，新增动作需重导。导出到新文件，保留原工程。按[商店](https://deakcor.itch.io/pixelover)标价 19.99 美元，调研时促销 12.99 美元。[免费版](https://docs.pixelover.io/manual/licenses/)可保存和预览，付费版才能导出，商用还需满足输入素材授权。
- **二维源稿对照**。[Burrito 的 Sickle Warrior](https://immortal-burrito.itch.io/sickle-warrior)标注 CC0，作者列出 Aseprite 源文件、待机、行走、跳跃、攻击与冲刺攻击。可先用它测多帧往返和局部返修。下载后需核对实际分层、帧时长与标签，缺少的动态握点由试验另设。场景交付参考 [Hi-Bit Parallax Landscapes](https://jye9.itch.io/hi-bit-parallax-landscapes-6-detailed-scenes-640x360)，作者说明原生 640×360、分层循环、程序生成，允许游戏商用和修改，禁止独立素材包再分发。二者均只核对了公开说明，未下载或认可画风。
- **留待多方向项目再评估**。[Quaternius 基础角色](https://quaternius.com/packs/universalbasecharacters.html)与[配套动作库](https://quaternius.com/packs/universalanimationlibrary.html)标注 CC0，免费部分可供三维动作迁移测试。当前优先纯二维，暂缓 [Blender 后台渲染](https://docs.blender.org/manual/en/latest/advanced/command_line/render.html)。
- **云端动画备选**。用户仍选本地。若未来接受上传素材和计费，[PixelLab 骨架编辑](https://www.pixellab.ai/docs/tools/animate-with-skeleton)值得作为动作返修对照。插件文档要求至少 Tier 1，可复用姿势、冻结满意帧并只重绘指定区域。另一个 [Skeleton v3 Beta API](https://www.pixellab.ai/pixellab-api)支持逐帧骨架、单张参考、3–15 帧，8 帧报价示例约 0.0513 美元，未含订阅、重试或修图。两个入口的功能与费用分开判断。[条款](https://www.pixellab.ai/termsofservice)允许合规商用，未经书面许可不得拿输出训练，部分服务会存图，自动化限定官方 API。

### 1.3 先不纳入主流程的候选

[像素风 LoRA](https://huggingface.co/adirik/pixel-art-lora-flux.2-klein-4B)的训练说明指向 4B Base、512×512，未证明与蒸馏版组合可用或跨帧稳定。若母图转像素成为瓶颈，可用 [XPixel CLI](https://github.com/rhinoc/xpixel-flux2)与 `forge_hd_pixel.py` 处理同一张原创设定图。作者重点展示 32–64 px，使用多倍网格再提取 1× 像素。完整透明流程需要额外步骤。[模型卡](https://huggingface.co/rhinoc/xpixel-flux2)标注权重 CC BY-SA 4.0，并说明生成图可自由使用。看轮廓、手指与武器连接、发梢和清稿时间，单张表现不足以决定动画方案。

云端 [PixelLab Edit Animation Pro](https://www.pixellab.ai/docs/tools/edit-animation-pro)可以按文字批改已有动作。在 81–256 px 帧框下每批最多 4 帧，跨批一致性待测。此限制只适用于该编辑工具。若允许云端，才用同一组动作对照换装与换武器成本。

[SpriteKiln](https://github.com/brunocpf/spritekiln)提供的本地动画流程使用 Wan 2.2 14B，作者在 48 GB Apple 平台测过，明确提示 NVIDIA 未测以及快速动作可能掉武器。暂作动作草稿候选。[moviepix](https://github.com/Hoopakid/moviepix)的项目说明尚未发布权重。[AnimGPT v3](https://huggingface.co/ihor-umanets/pixelsprite-animgpt-v3)限 16–32 px 且权重非商用。暂不为这些工具增加框架依赖。

### 1.4 首次验证与采用条件

以下尺寸和镜头是提案，原作规格与本机成效均未据此推定。

1. **先验文件往返**。用有权使用的多帧源稿在独立输出目录试导。覆盖不同帧时长、两个动作标签和移动握点。对照源稿与引擎的动作顺序、时刻和握点。审计失败时检查正式目录是否保持不变。第 5 节的问题解决前不自动发布。
2. **做一个原创角色的两种景别**。先试 640×360 逻辑画面、人物站高约 48–56 px，帧框为挥刀留出余量。另画同一人的胸像或手部特写，分别设计眉眼、手势、材质色块。普通镜头看职业和动作，特写看表情与细节。若普通镜头仍显粗，改试 960×540 与约 72–84 px 站高，保持画面占比，再比较 1080p 同屏效果和逐帧清稿成本。前者可按整数倍覆盖 720p 与 1080p，后者需另定 720p 显示策略。
3. **让角色完成一次有后果的动作**。示例为港口修缆工跨步割断绷紧的缆绳。先审无特效的彩色待机、压身蓄力、接触和收势，再补过渡。原速对照割中和挥空两次，割中后缆绳回弹、浮标漂走，挥空时绳仍绷紧。特写单独试一段握紧再松手，检查人物标志和用色能否跨景别保留。
4. **同一镜头验空间**。恢复分层码头、独立水面循环、近景遮挡、HUD 和光效。以相同路径横移，比较常态与最拥挤的一拍。若手、刀尖或绳索消失，先调主角身后的明度与遮挡。若静止清楚、移动闪烁，查采样、图层取整、视差接缝和相邻帧纹理。正常入口原速检查，静帧只审单帧工艺。
5. **做两次独立返修**。从同一版本分别换武器、提前接触时刻。核对握点、支撑脚、重心及已完成图层。记录改动帧数、人工分钟、重生成次数和费用。只有用户认可目标镜头效果、改动局限在预期范围且节省清稿时间时，才建议扩展到同类动作。若关键姿态本身不成立，优先修订、采购可改编源稿或委托关键帧。

### 1.5 与 `game-kit` 的分工

保留模型版本、工作流、种子、自有参考及其授权、色板、分层稿和人工改动，按资产编号关联。若需要自动化，使用 [ComfyUI 本地接口](https://docs.comfy.org/development/comfyui-server/comms_routes)提交已审工作流，结果先放在候选目录。用 [Aseprite CLI](https://aseprite.org/docs/cli)或 Lua 处理帧标签、批量导出与检查。单个工具生成的帧不会自动获得正式资产身份。游戏只读取验收后的图集、通道、时间和附着点，运行时无需联网或推理。

## 2. Retro Diffusion 的可选云端能力与本地扩展

1. **官方 REST API v2**：
   - Base URL：`https://api.retrodiffusion.ai/v2`（参考 `Retro-Diffusion/api-examples`）
   - 鉴权：请求头 `X-RD-Token: rdpk-...`（从 `retrodiffusion.ai/app/devtools` 创建，支持环境变量 `RD_API_KEY`，严禁硬编码进仓库）
   - 费用安全：支持免费**费用预估（dry-run cost check）**，失败请求自动退款。
   - 核心参数与端点：
     - `/v2/inferences`：[官方 API 示例](https://github.com/Retro-Diffusion/api-examples)列出 `reference_images`（Core/Pro 最多 9 张、Lite 1 张）与 `input_palette`（约束输出用色）。参考图引导风格与内容，不保证跨帧身份或姿态准确；
     - **2D 动画**：输入起始关键帧输出多帧循环动画（base64 GIF / 帧序列）；
     - **无缝地块（Tileset）**：生成 Wang-style 拼接地图瓦片；
     - **像素贴图低模 3D（`/v2/lowpoly/generate` & `/v2/lowpoly/assets/{id}/animate`）**：异步生成带像素贴图的 3D 模型并自动绑骨做动画（可与 *Dead Cells* 式 3D→像素+法线流程衔接）。
2. **官方托管 MCP Server**：`https://mcp.retrodiffusion.ai/mcp`（可直接配置为 Agent 的 MCP 工具）。
3. **Retro Diffusion 为 Aseprite 提供的第三方扩展**：本地模型与 Cloud API 分开。编辑器可手工编辑动画，不等于本地模型自动生成动画。`aseprite -b` 是 Aseprite 自身的 CLI，不需要该扩展即可导出。

---

## 3. 既有双入口设计（云端部分保留为选项）

下图和子命令为设计范围。当前已实现的本地功能以第 5 节为准。第 1 节的独立 RD Flow 64 可以直接使用现有 `.gpl`，不依赖下面的云端客户端。

保持 `@game-kit/core` 与运行时插件零新增依赖，全部集成落在 `tools/asset-pipelines/` 离线工具层与 `.agents/skills/pixel-art/` 技能文档层：

```mermaid
flowchart LR
  VB["visual-bible.json"] -->|"1. 导出色板 PNG / .gpl"| PAL["palette.png + palette.gpl"]
  PAL -->|"路径 A: 自动化 CLI"| RDAPI["rd_cli.py -> Retro Diffusion API v2"]
  PAL -->|"路径 B: Aseprite 插件手修"| ASE["Aseprite (.aseprite) + aseprite -b 批量导出"]
  RDAPI -->|"PNG / GIF 拆帧"| RAW["art/rd-raw/ (保留原件与种子)"]
  ASE -->|"PNG 条带 + JSON"| RAW
  RAW -->|"2. 入库与三通道烘焙"| PIPE["unify_2d_assets.py / forge_hd_pixel.py"]
  PIPE -->|"diffuse + _n.png + _emissive.png + _flash.png"| AUDIT["pixel:audit + asset-provenance.json"]
  AUDIT --> STAGE["@game-kit/plugin-pixel-stage + plugin-pixelfx"]
```

### 3.1 模块 1：`tools/asset-pipelines/rd_cli.py`（Retro Diffusion API v2 命令行客户端，仅依赖 Python 标准库 + Pillow）
提供 5 个幂等、带预算保护的子命令（暴露为 `npm run rd:*`）：
- `rd:palette` 若需接入，可复用 `aseprite:palette` 生成的 `palette.png` 与 `palette.gpl`。同色板下的实际用色与明暗层次仍需同屏检查。
- `rd:cost`：免费预估本次生成费用，超预算自动中止；
- `rd:gen`：调用 `/v2/inferences` 生成单图/角色基准图/场景部件，支持 `--bible`（自动附带 `input_palette`）、`--ref <img1> <img2>`（自动编码 `reference_images`）、`--style`、`--size WxH`、`--out`；
- `rd:anim`：基于已审核通过的角色基准帧生成循环动作 GIF，自动拆帧拼成水平等宽雪碧图条带，输出预览到 `.local/rd-previews/` 并跑 `pixel:audit --frames N` 检查防沸腾/重复帧；
- `rd:tileset`：生成无缝 Wang 地块并自动校验边缘接缝。
- **自动溯源与安全**：API Key 仅读环境变量 `RD_API_KEY`（或 `.env.local`，已 gitignore）；每次成功产出自动写入/更新 `assets/asset-provenance.json`（记录模型、style、seed、prompt 摘要与生成时间）。

### 3.2 模块 2：`tools/asset-pipelines/sync_aseprite.py`（Aseprite 插件交互工作流桥接）
专门服务「在 Aseprite 里用 Retro Diffusion 插件出图 + 人工精修」的混合制作流：
- 从 `visual-bible.json` 导出 `.gpl` 色板文件，在 Aseprite 中载入作为参考。载入色板不等于强制索引色，导出时需要吸附应另外开启 `--snap-palette`；
- 扫描 `games/<game>/art/aseprite/*.aseprite`，调用本机 `aseprite -b` 命令行（支持 `ASEPRITE_BIN` 环境变量或自动探测常见安装路径 / Steam 路径）批量导出：
  - 按 Tag 分动作导出水平雪碧图 + JSON 帧时长/支点元数据；
  - 自动调用 `bake_normal_map`（`_n.png`）、`extract_emissive_mask`（`_emissive.png`）与受击白闪（`_flash.png`）；
  - 自动执行 `pixel:audit` 工艺门禁，零错误后同步到 `src/assets/sprites/` 并生成强类型 TS 清单。

### 3.3 模块 3（可选）：接入官方 MCP Server (`https://mcp.retrodiffusion.ai/mcp`)
- 如用户希望在对话中直接交互式呼出 Retro Diffusion 试稿（不经 CLI 命令行），可在 Antigravity MCP 配置中登记官方托管端点 `https://mcp.retrodiffusion.ai/mcp`；
- 试稿定版后，仍统一通过 `unify_2d_assets.py` / `forge_hd_pixel.py` 与 `pixel:audit` 走正式入库流程，避免草稿直进游戏。

### 3.4 技能路由更新（`.agents/skills/pixel-art/SKILL.md`）
轨道 E 接收 Aseprite 精修稿，来源可以是手绘、授权素材或本地生成。轨道 A（`pxl` DSL）继续用于 UI 九宫格、图标和小机关，特效沿用 `pixelfx`。

---

## 4. 关键权衡与风险

| 权衡项 | 推荐选择 | 否决选项与原因 |
| --- | --- | --- |
| **API 接入 vs 纯 Aseprite 手动** | **选定 B，仅本地 Aseprite** | 批量云端生成可另行评估，当前不增加付费 API 依赖。 |
| **凭据与计费护栏** | 若另选云端，先估价并限制单次预算 | 无限制批跑 API 可能产生额外费用。 |
| **MCP 还是 Python CLI** | 当前只用 `sync_aseprite.py` 桥接本地文件 | 托管 MCP 和 `rd_cli.py` 均非已选流程的前置条件。 |

---

## 5. 决策确认、落地证据与本地模型选型（2026-12-26）

### 5.1 用户确认与本机实测环境
- **选定组合**：**方案 B（仅本地 Aseprite 插件流，不走云端付费 API）**。
- **本机实测环境**：
  - `Aseprite 1.3.18.7-x64`：`E:/SteamLibrary/steamapps/common/Aseprite/Aseprite.exe`（`npm run aseprite:check` 自动探测成功）；
  - GPU：`NVIDIA GeForce RTX 5060 Ti`（`16311 MiB`，此项为显存探测，不是模型推理测试）。

### 5.2 首次单帧试验与本轮修复前的限制

复核 Antigravity 会话 `4a4094b0-8d02-4eeb-96d9-5db6e3e04250` 第 423、432、447、450、457 步。第 447 步色板头断言失败，修正后第 450 步 `tests/asepritePipeline.test.ts` 两项通过、类型检查 36 个项目通过、边界检查 49 项通过。这是当时的输出，本次未重跑。

- 已验证：导出 `.gpl` 与色板 PNG；用 Pillow 画单张 16×16 测试图，经真实 `Aseprite -b` 转 `.aseprite` 再走 `aseprite:sync`，检查了尺寸、自发光像素、各通道文件、清单标记和作者、许可字段。见[测试](../../tests/asepritePipeline.test.ts)。没有运行生成模型；成功不代表已购买、安装或激活 Retro Diffusion。
- [桥接脚本](../../tools/asset-pipelines/sync_aseprite.py)读取帧时长、Tag 区间和方向，输出整张水平条带，并非每个 Tag 独立出图。每个 Slice 只取 `keys[0]`，移动握点的后续位置丢失。单帧用例没有验证动作时长、标签、动态附着点或游戏播放。
- `--audit` 可报告失败并返回非零，但贴图和清单在审计前已写出。测试未开启该选项。`--provenance` 写入 `file`、`sourceFile` 等，缺少[现有校验器](../../tools/asset-pipelines/validate_asset_manifest.py)要求的 `id`、`source`、`rawFile`、`outputPath`；默认工具名也不能证明图由哪个模型生成。不能称为“合格后才入库”或“溯源验收通过”。

### 5.3 本地离线像素模型选型

| 路线 | 证据与限制 |
| --- | --- |
| Retro Diffusion Studio v2 | [官方商店](https://retrodiffusion.ai/store/aseprite-extension)列出一次性 65 美元、本地 16–256 px 静图、参考和局部编辑。[安装指南](https://retrodiffusion.ai/app/guide/aseprite)已有步骤，[产品介绍页](https://retrodiffusion.ai/aseprite-ai-plugin)仍显示候补登记，实际下载与激活未验证。[扩展许可](https://retrodiffusion.ai/extension-license)要求关联账号并激活。自动动画与地块产线走云端。当前不作为搭建前提。 |
| ComfyUI + SDXL + 像素 LoRA | 可评估的本地静图方案。[SDXL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) 和例如 [nerijs/pixel-art-xl](https://huggingface.co/nerijs/pixel-art-xl) 分别标注 Open RAIL++-M、Open RAIL-M。核对具体权重；未测分辨率、采样步数、附加网络和耗时，不能承诺 2–4 秒/张或跨帧一致。 |
| FLUX.1 | [schnell](https://github.com/black-forest-labs/flux/blob/main/model_licenses/LICENSE-FLUX1-schnell) 为 Apache 2.0；[dev 许可 §1–2](https://bfl.ai/legal/non-commercial-license-terms)限制模型及其衍生版本的用途，另允许合规输出用于商业用途。不能把输出许可当作无条件免费商用部署权；量化不消除原许可。 |

### 5.4 本地制作进度与证据

- 工具和样片隔离在 `.local/hd-pixel/`。本机 [Krita 5.3.5](https://download.kde.org/stable/krita/5.3.5/krita-x64-5.3.5.zip.sha256) 使用便携版，安装包已核对 SHA-256。`harbor/tidepost.kra` 由七张 640×360 图层组成。实际打开再导出的合成图与原图层合成的预乘 RGB 最大差为 0。
- [Aseprite 桥接测试](../../tests/asepritePipeline.test.ts)四项通过。多帧导出保留移动 Slice、帧时长和正反向标签，逐帧烘焙法线。审计失败时整批不发布，成功后按文件替换，不承诺断电时整批回滚。新来源记录通过 `validate_asset_manifest.py --check-pixels`。
- 原创港口信使采用本地逐帧绘制。`harbor/hero/courier.aseprite` 保存 15 个图层、25 帧、待机与割缆动作、逐帧握点。首版未通过轮廓检查，精修后按原门槛复验通过，接触帧零基序号为 15。环境与角色的底稿保留在 `harbor/scene.py` 和 `harbor/hero/courier.py`。重新绘制前另存手修版。
- `harbor/variant.py` 通过 `aseprite_variant.lua` 另存 `variants/courier-brass.aseprite`。仅替换 `Weapon` 图层的三种钢刃颜色，并将编辑器第 13 帧从 95 ms 改为 55 ms。割缆接触从动作开始后的 390 ms 提前至 350 ms。隐藏武器层后两版逐像素一致，原稿哈希、图层列表、标签、握点和整体透明轮廓均保持。这次验证的是改色和调时，换成长柄武器涉及双手握法，需要另画关键帧。
- 本机使用隔离 Python 3.13、PyTorch 2.11.0+cu128、ComfyUI 0.50.0、Klein 4B 蒸馏版 BF16、Qwen 3 4B FP4 和 XPixel 0.1.0。环境、两种权重布局、工具和样片共约 25.3 GiB。两种 Klein 文件均与官方 SHA-256 一致，`pip check` 无缺失。实际设备是 RTX 5060 Ti。ComfyUI 提示部分优化算子需要 CUDA 13，现有环境已成功推理。保留系统的 CPU 版 Python 环境和驱动。
- ComfyUI 参考编辑使用原创 `identity.png`，得到 `portrait.png`。768×768 首次执行 57.24 秒，后一次 14.54 秒。1280×720 港口文生图执行 28.46 秒。均为本次任务日志，未控制缓存、显存占用和并发。Edge 另从界面运行两张工作流，历史记录均为成功、1024×1024。局部返修用 Aseprite 和 Krita，未安装 Krita AI Diffusion 插件。
- XPixel 以 `--size 96` 转方形肖像，受总面积 96×64 及偶数网格限制，实际输出 `portrait-78.png` 为 78×78。特写保留了白头巾、深色马尾和红围巾，服装领口与站姿仍需统一。另测透明 PNG 得到 RGBA，罗盘得到 64×64。主要角色动作、帧时长和握点由可编辑二维稿控制，没有用模型逐帧重生。
- `harbor/sunset.kra` 用 `harbor-concept.png` 经 `forge_hd_pixel.py` 缩至 640×360 的底图，叠加集市、栈桥和前景，共四层。Krita 重导合成误差为 0。`harbor/tidepost.kra` 保留可分别移动的七层版本。两版共用同一角色与动作，夕照版远景是一整张图，不能单独移动水面与钟楼。
- `node .local/hd-pixel/harbor/build.mjs` 打包本地 PixelStage 预览。`python .local/hd-pixel/harbor/capture.py --record` 使用系统 Python 的 Playwright、Pillow 和 PyAV 及 Edge。已实测切换割中和挥空、暂停、步进、重播、切换背景和开关光效。`impacts/hit-spark` 通过 `pixelfx:check`。原生画面 640×360，站姿可见高度 63 px。导出 720p 无声视频 5.4 秒共 324 帧和 1080p 静帧，视频采样率不代表游戏性能。当前为独立美术样片，未改游戏逻辑，未做真人验收。

### 5.5 本机使用

以下路径相对于 `.local/hd-pixel/`，工具、模型和样片只保存在本机。跨机器迁移需另备本地依赖与模型。通用命令见[资产工具使用说明](../../tools/asset-pipelines/README.md#11-本地高精-2d-像素工作流)。

1. 打开 `harbor/tidepost.html` 直接看动作。单击切换割中与挥空，`B` 换背景，`F` 开关光效，空格暂停，右方向键逐帧，`R` 重播。也可看 `harbor/tidepost.mp4` 和 `harbor/portrait-comparison.png`。
2. 双击 `Start-ComfyUI.cmd`，浏览器打开 [本机工作台](http://127.0.0.1:8195/)，按 `W` 在工作流列表选择 `01 Tidepost - concept` 或 `02 Tidepost - reference`，按 `Ctrl+Enter`。首页的默认示例可能提示缺模型，请切到已配置的工作流。图片在 `ComfyUI-0.50.0/output/game-kit/`。退出时在启动窗口按 `Ctrl+C`。
3. 将 PNG 拖到 `Drop-PNG-XPixel.cmd`，在原件旁得到 `.pixel.png`，已有同名输出时不会覆盖。Krita 便携入口为 `krita/bin/krita.exe`。Aseprite 打开 `harbor/hero/courier.aseprite` 可逐帧修改。
4. 下一项美术决定是人物的实机细节与景别。先审 `harbor/plain.png`、`harbor/cut.png` 和特写对照。若需要更细的常规镜头，再做同占屏比 960×540 原生稿对照。当前没有把增加画布密度的收益当成已验证结论。

### 5.6 稳定产出的证据与缺口

**当前判断**　可以用本地工具制作和返修原创高精像素样片。尚无依据承诺能在可预测的工时内，连续交付达到两款参照作品完成度的角色、动作和场景。第 5.4 节的导出测试、工程往返和模型耗时分别只覆盖对应工序。缺少经认可的美术样板、独立的第二批新内容和完整返工记录。

- **角色跨镜头**　`harbor/identity.png` 和 `portrait-78.png` 保留了白头巾、马尾与红围巾。`portrait.workflow.json` 的节点 4 明确要求象牙白水手外套，站姿与胸像的衣领和大色块并未使用同一套服装约束。不能据此判定模型画错，也没有验证同装跨镜头稳定性。先把两种景别的领口、围巾位置、袖型和材质色阶定在同一张设定表上。
- **《INARI》式高速动作**　`harbor/hero/motion.json` 记录 8 帧待机，其余为同一次割缆。`shot.js` 中割中与挥空共用一套动作，改变人物位置和绳索、浮标、火花的反馈。动作来自可编辑的程序逐帧稿。还缺急停转身、腾空落地、被打断等独立动作在同一角色上的原速衔接，也没有多人遮挡时的方向和落点辨识证据。
- **《潜水员戴夫》式空间**　两版港口共用栈桥、人物与前景。夕照远景合并成一张底图，尚未验证跨场景移动、独立生物循环与前后穿插。原作的混合技术见第 1.1 节。纯二维可先在侧视镜头下检验景深，保留水面、远岸和生物的独立运动。

**建议的下一次验证，尚未实施**　先在正常镜头选定一张满意的人物和一个完整动作。保持占屏比与色板不变，按同一设定另做一次转身起跳、落地收刀的连续表演，再让另一名体态不同的角色在另一处有前景遮挡的场景完成同类动作。原速先看无光效版的朝向、支撑脚和握点，再开光效检查拥挤时的落点。做一次真正改轮廓的换件并重导，记录所有候选、采用数、重画帧数、清稿与返修工时。只有第二批也达到认可的画面标准、成本落在事前约定的预算内，才建议扩大同类资产制作。若问题是固定镜头下脸或手分不清，再做 960×540 对照。

### 5.7 《INARI》级精细人物制作专项攻关实证（2026-12-26）

**首版未通过。** 以下候选选择来自当时的制作方自评。第 199 步声称已能稳定出目标级静态关键帧，第 200 步用户否决，第 210 步指出造型、动作和融合三项差距。存档和数据仅供复盘。

为攻克第 5.6 节指出的最高难度瓶颈（高精度人物造型、跨姿态一致性与 64px vs 88px 密度抉择），在 `.local/hd-pixel/inari-char/` 中全程使用本机已部署的 **FLUX.2 Klein 4B + XPixel 0.1.0 + Aseprite 1.3.18.7 + PixelStage + PixelFX** 完成了原创东方机械神社刺客「绯刃·朔（Akane）」的全流程实测（零付费 API、零改动 `packages/` 与 `games/`）：

#### 1. 密度与画布实测结论（`02-density/density_comparison.png`）
- 试作比较 `32×64` 放大 3 倍与 `44×88` 放大 2 倍，搭配 `outline 2/3` 和 30 色 OKLab 色板。两种网格放大后的高度分别为 192 和 176 像素，不能当成严格等高对照。
- 制作者选择了 `88px`、`outline=3` 和 30 色，未获用户认可。单帧常驻 XPixel 转换约 4–7 秒。网格纯度和推理时间均不能评定造型。

#### 2. 跨姿态控制 A/B 对照与关键技术发现
- **双参考人偶（`Master + 灰人偶剪影`）被否决**：FLUX.2 的 `ReferenceLatent` 会将第二张灰人偶视为场景物体直接画进画面（`03-poses/probe/slash_A_dualref.png` 出现悬浮灰头与多余手臂），且推理耗时翻倍（~60s vs ~32s）。
- 单参考用同一母图和不同姿态提示词独立生图，站姿 `768×1024`、跑/蓄力/跃 `1024×1024`、宽幅突刺斩 `1152×896`。红围巾和马尾保留，尚未解决姿态之间的身体尺度和刀形变化。
- **修复上游 XPixel 宽幅挤压隐患**：发现上游 `xpixel/lattice.py` 的 `plan_lattice_grid` 在 `gw * gh > 96 * 64` 时只递减长边导致宽幅斩击被横向压扁（`1.27:1` 被压成 `80×76`）；在 `stage4_pixelate_and_pack.py` 中新增 `safe_target_long` 预约束面积后，宽幅斩击恢复精确比例 `86×68`（零变形）。

#### 3. 完整 8 帧动作集、生产采纳率与工艺门禁（实测日志）
- **生成采纳率**：母图定稿 `1/3`（`master_s303.png`，热启动 10.3s/张）；跨镜头特写 `1/1`（100%）；7 帧核心动作（待机呼吸、高速忍跑双相、居合低姿蓄力、宽幅瞬移突刺斩、低姿斩击急停收势、空中折膝下劈）共生成 12 张、目检淘汰 5 张（多腿、双发圈、背杆与断刀伪影）、最终锁定 **7/12（58.3%，均值约 1.7 次抽卡/帧，热启动 15–35s/张）**。
- **统一色板与 Aseprite 工程**：全部 8 帧统一吸附至 `01_idle` 提取的 **30 色 OKLab 主色板**，对齐至 `112×96` 脚底基线（`foot_anchor`）与逐帧 `blade_tip` 挂点，经 Aseprite Lua CLI 自动打包 `04-sprites/aseprite/akane.aseprite`（含 `idle`/`run`/`slash`/`air` Tags）并通过 `sync_aseprite.py` 烘焙 `_n.png`、`_emissive.png`、`_flash.png` 与 `akane.manifest.ts`。
- **`audit_pixel_craft.mjs` 门禁实测与如实记录**：经针孔修复与孤立杂点清理后，8 帧的 **`SURFACE_SPECKS` 全部 8/8 归零通过**，`SILHOUETTE_HOLES` 从 8–23 降至 6 帧为 0、2 帧为 1；但 `SILHOUETTE_NUBS`（16–26）与 `SILHOUETTE_STRIPS`（2–6）仍持续报出——经逐像素核查系 `codixel` 的 4 邻域 `edgeCheck` 将 1px 细长刀尖、锐利围巾尾与动漫发梢判为毛刺/细条，若强行腐蚀会钝化武器与剪影，后续针对高精动漫像素角色需在门禁或后处理层明确区分“刻意细尖”与“轮廓脏点”。

#### 4. 实机 PixelStage 验收与剩余缺口
- **实机产物（`.local/hd-pixel/inari-char/05-stage/`）**：原生 `960×540`（1080p 精确 2×）可交互 WebGL 预览 `inari_akane.html`（`A/D` 跑、`Space` 跳、`J`/单击瞬移斩、`F` 开关光效、`P` 开关立绘、`Tab` 自动演示），配套 5 张 1080p 无报错实机截图（含无光效素图 `01_plain_idle_1080p.png`、跨镜头立绘 `02_lit_idle_portrait_1080p.png`、瞬移残影双通道斩击 `04_lit_blink_slash_1080p.png` 等）与 60fps 录屏 `inari_akane.mp4` / `inari_akane.gif`。
- 首版交付后用户要求先看参考作品实机，后指定 Bilibili。两次试作的动作和返修证据见第 5.9 节。

### 5.8 《INARI》官方实机画面逐像素拆解与路线重构（2026-12-26）

第 263 步参考 [Bilibili 预告片](https://www.bilibili.com/video/BV1v1k2zjEb4/)的六张截图。放大板 `.local/hd-pixel/inari-ref/inari_forensic_zoom.png` 标注裁自 `847×520` 页面截图，站姿局部还裁掉了头顶。可以参考冲刺时压低的躯干、披风与腿之间的空间、远景明暗，以及命中前后的动作方向。单凭这些截图无法确认原作的逻辑分辨率、头身比、倾角、帧率或动画软件。下列数值均为试作设置。

第 264 步用户选择纯二维路线 B，暂不安装 Blender。
1. **路线 A（暂缓）**：Blender 风格化 3D 简模动画 → 低分无抗锯齿像素 + 物理法线离线渲染；
2. **路线 B（已落地实机验证 · `.local/hd-pixel/inari-v2/`）**：纯 2D 无黑边雕塑风重构（不装 Blender）：
   - 原生画面 `480×270`，主角设计站高约 40 px，白发、红白披风、暗色躯干与银色绑腿。装甲敌兵 4 帧。
   - 主角精灵表共 18 帧，含 6 帧待机、8 帧冲刺、2 帧空中、1 帧蜷身和 1 帧制动。运行时另用 Verlet 链绘制披风和头发。
   - **《INARI》式 Smear 爆发与双场景融合**：手工像素化白热粉红锯齿 Smear 球 + 地面白色弯月斩 + 巨大细红环 + 绿色十字锁定标 + 红色 `[XX]` 处决标记 + 墙面细点血溅与滴落 + 脚底白色像素扬尘 + 双场景切换（暗红工业神社双层战室 + 落日佛塔城垛，远景由本机 FLUX.2 生成并统一降阶至 `480×270`，近景平台/齿轮/红管/枫叶为原生像素）；
   - **交付证据**：可交互 1080p WebGL 预览 `inari_v2.html`、`inari_v2.mp4`（60fps 312 帧）、`inari_v2.gif`、6 张 1080p 实机截图与逐项同框对照板 `side_by_side_vs_inari.png`（左为 B 站官方 `BV1v1k2zjEb4`，右为本版实机）。
   - **真人审稿否决（2026-12-26）**：用户实看 `inari_v2` 后明确判定**「角色制作太难看了，而且动作也没有流畅感。」**——路线 B 的代码参数化精灵同样**未通过**验收。

### 5.9 两版角色交付复核

**结论**　Antigravity 会话 `b30c85bf-1309-4e58-9f1b-488de2f9113d` 第 199–210、263–264、324–331 步记录了两次交付和否决。两版均在用户认可人物造型与动作前就完成了整屏包装。首版独立生成姿势，第二版改用程序画角色。都没有按第 5.6 节的建议，先用同一角色在目标镜头下把一个动作做完整再扩量。以下证据来自本机 `.local/hd-pixel/` 下的最终图集、当次 Edge 捕获、脚本与审计输出。本次未重跑构建或复测实时性能，动作评价采用用户反馈。

- **首版**　`inari-char/stage4_pixelate_and_pack.py` 分别裁切并缩放各姿势，按脚底对齐。`stage4_polish.py` 处理针孔和杂点，Aseprite 按单层整帧导入。`04-sprites/atlas/akane.png` 的出刀姿势里头和躯干相对站姿明显缩小。`05-stage/showcase.js` 的自动演示每 115 ms 交替两张跑姿，突刺图集时长 110 ms，实际从 1850 到 2280 ms 保持同一姿势，后跳全程 780 ms 共用一张图。刀尖按靠右亮色像素估计，刀光实际采用人物固定偏移。`04_lit_blink_slash_1080p.png` 中蓝弧悬在刀尖右上方。7/12 是制作者挑选候选图的比例，用户未通过首版。
- **第二版造型**　`inari-v2/build_sprites_v2.py` 用渐细胶囊和多边形生成身体。`assets/sprites_v2_review.png` 的跑姿中，肩、肘、手相对胸口的位置固定，腿部伸缩摆动，暗色四肢在交叠时难分。`slash_brake` 从横坐标 51 向右画 16 px、角度 −5° 的刀，刀尖超出宽 64 px 的帧框。第 272 步集中调整耳朵、敌兵与爆发图，第 304 步修改披风和场景等，未重画支撑、蹬地与出刀过程。
- **第二版动作**　`inari-v2/inari_v2.js` 的两段自动奔跑位移速度不同，均每 68 ms 换姿，脚部没有按地面位移固定支撑点。起跳和投掷共用两个空中姿势。瞬移最初 85 ms 隐藏角色，随后显示同一张制动姿势。手动投掷物从固定坐标 `(224,186)` 出发，按 K 人物直接移到 `x=376`，爆点在 `x=346`。自动演示另有滑行，手动操作没有相同的过渡。`capture_v2.py` 用 `?at=0`、`renderAt(t)` 按 60 Hz 取样自动演示，无法据此推断实时操作帧率或人体动作质量。
- **验收**　第 319 步主角和敌兵工艺检查分别返回 `FAIL` 53 项、12 项，均为轮廓细节提示，允许有意的尖角。第 324 步列出的几项运动警告未触发。按图集排列检查差分无法验证实机播放顺序、脚底打滑、刀尖和落点。第 330 步把失败外推到所有程序绘制和独立关键帧方法，证据不足。[开发团队访谈](https://minimap.net/magazine/dev-interview-inari)谈到两名美术及动画与特效的配合，未指明用 Aseprite 逐帧手绘。

**用户已选方向**　第 331 步选方案 2，先审 AI 静态角色，再以连续动作生成辅助并精修。首稿反馈见第 5.10 节，当前候选见第 5.11 节。连续动作工具尚未选定。暂不重复独立抽图直接串播或同一套参数化人物试作。

**建议**　先保留白发与红披风的明暗分区，用原创人物在实际出场大小审站姿和低姿冲刺。确认后只做一段起跑、触地、出刀、制动，再把实机速度和足底接触、肩胯变化、手与刀尖轨迹对齐。关光效看原速和慢放，再比较手动命中与挥空。通过后再扩场景和角色。用新工具前先确认能否减少改坏已认可造型的帧数。

### 5.10 白鹭静态候选

**首稿未通过**　用户反馈「现在的人物感觉没有像素艺术的感觉。像素艺术应该不只是将图转为色块，应该还有美学的调整」。以下首稿仅留作对照。白鹭是暂用名。资产在本机 `.local/hd-pixel/egret/`，未替换旧试作或写入游戏。`review.png` 同时看放大细节、浅底 2 倍、暗底原大。`size-960.png` 和 `size-1080p.png` 为无场景的占屏预览，未在游戏中运行。

- **选稿**　`concepts.png` 保留五张本地 FLUX.2 Klein 4B 母图。前两张刀刃错位，第三张偏正面，第五张较直立。选第四张 `concepts/swell.png` 的低重心、向后卷起的披风和持刀方向。生成图与提示词、种子 3287 和流程图放在 `concepts/`。
- **改绘**　按第四张构图在原生格点用自定义色板、逐行像素和轮廓绘制。重新安排侧脸与额发、护腕、握刀手和靴底，给膝盖与刀刃留空隙。后手增加一只铜铃与红穗，披风用金线鹭羽呼应耳侧圆扣。`redraw.png` 左为去底缩图，右为改绘稿。未用 XPixel 直出作为终稿。
- **文件**　`egret.aseprite` 含 19 个可分别编辑的图层，固定帧框 144×112，人物含披风和武器可见范围 115×96。`atlas/egret.png` 透明单帧，`atlas/egret.manifest.ts` 保留握点、刀尖、铜铃与前靴底挂点。后续动作可按需扩大帧框，保持人体比例和支撑线。
- **已验范围**　Aseprite 读取后整图逐像素一致，隐藏刀与铃的合成也与去掉这两层的参考相同。四个挂点位置一致且落在实体上。带 `--audit` 的导出和 `pixel:audit --check-specks` 通过。这里只验证单帧工艺和可编辑性，未验证运动、换件后的遮挡、量产或用户审美。

### 5.11 白鹭造型重绘

**首稿复盘**　把首稿涂成单色，头发像圆帽，后手和腰连成一片，披风下缘把手臂与背部之间的空隙填满。压成四档灰度，耳扣、腰扣、腕部、铜铃和两靴上反复出现的小亮块抢走了目光。原图里朝后掠的发尖也在修边时变钝。工艺检查只能定位可疑像素。为了清空提示而填掉有方向的尖角，会削弱造型。

**本轮取舍**　暂停连续动作。以白发、朱红披风和持刀方向为起点，重新设计风向、支撑腿和持刀手之间的关系。原尺寸先看剪影能否读出朝向和重心，再看大明暗能否把目光带向脸和刀，最后才决定哪些地方值得用单像素强调。只做无特效静态候选，保留首稿对照。

**第二稿仍未通过**　用户认为比之前好一些，放大后脸部问题很大，肢体动作也很怪，要求参考《星之海》。上轮采用两张本地 FLUX.2 Klein 4B 习作的后手方向和刀势，在空白网格重画。两稿可见高度均为 96 像素，重绘后宽度从 115 增至 153 像素。左侧披风和后手向后伸，右侧弧刀往前送，人物占用的水平空间更大。

- **形与色**　发束、披风分叉和衣摆都朝后。后手脱离腰部，前臂与膝盖之间留一块空隙。移除大耳盘、手铃和靴扣，减弱腰结。最亮的象牙白集中于额发与刀刃，朱红披风翻面用酒红，深靛衣料受光转为灰蓝。暗靴和浅绑腿做过同底比较，选局部灰蓝绑腿来分出胫骨和脚踝。首稿与重绘前景分别使用 51 色、23 色。色数是本次取舍的结果，不能用作美感门槛。
- **审稿顺序**　本机 `.local/hd-pixel/egret/plume/` 中，`sizes.png` 是暗底 2 倍、浅底原大，`compare.png` 是左旧右新同高 4 倍，`value-study.png` 同列查看剪影、四档灰度和着色。`review.png` 为单独放大稿。`size-960.png` 与 `size-1080p.png` 为无场景占屏预览。
- **制作与验证**　`work/poise.png` 与 `work/rush.png` 留作姿态参考，`work/plume.json` 留存原生格点与色板。`egret.aseprite` 是 176×112 单帧、16 层可编辑稿。`atlas/egret.png` 是透明导出。Aseprite 回读全图、单独关刀、单独关披风三种合成与各自绘制底稿像素一致，刀柄、刀尖、前脚和后脚挂点一致。`sync --audit` 与 `pixel:audit --check-specks` 均通过。

### 5.12 白鹭的脸和战斗站姿

**资料与证据**　[《星之海》官网角色演示](https://seaofstarsgame.co/)列出 Valere、Zale 等人的战斗待机、跑步和攻击。[创意总监 Thierry Boulanger 在开发问答中](https://lordsofgaming.net/2022/03/sea-of-stars-hands-off-demo-developer-qa/)谈到逐帧手绘、动画投入和维持招牌造型的取舍。没有找到团队对眼睛画法或统一头身比的规定。以下为对官网演示的画面观察。

- **脸**　[Valere 待机](https://seaofstarsgame.co/wp-content/uploads/2020/03/moongirl-combat-idle-1x-1.gif)和 [Zale 待机](https://seaofstarsgame.co/wp-content/uploads/2020/03/sunboy-combat-idle-1x.gif)能同时看到双眼。靠观众一侧的眼形较宽，眼上缘深，下面用少量亮色交代方向。发际阴影包住额头，嘴鼻很省。发型、脸朝向和目光可以分开读。白鹭第二稿的单眼与刘海相接，鼻尖和嘴各有突出的台阶，侧脸向下收得过快。
- **持械与重心**　[Valere 跑步](https://seaofstarsgame.co/wp-content/uploads/2020/03/moongirl-running-1x-1.gif)里肩、肘和步幅一起变。[Zale 出招](https://seaofstarsgame.co/wp-content/uploads/2020/03/sunboy-attack-1x-1.gif)能看出先沉肩、挥出、抬臂、回到防备的区别。待机中两脚相对稳定，膝盖弯曲，躯干有余地上下动。第二稿把向后伸手、后腿蹬直和向前送刀挤在一帧里，像在起跑，手臂缺少肘部转折。
- **证据边界**　官网这两名角色的六段展示 GIF 各有六帧，240×240 文件按最近邻还原成 80×80 再放大三倍后逐像素相同。这是展示文件的网格，不能据此断言正式游戏的帧数、制作分辨率或流程。只在内存中观察示例，创作使用白鹭自己的格点与配色。

**大头试稿已停用**　尝试把头胸转向斜前方，双眼、双膝和持刀手放大。用户否决并提供五张 GIF，当前造型依据改为下节。保留上面对动作的观察，放弃大头、圆脸、双眼正面和蹲马步的做法。

### 5.13 白鹭侧身持刀

**用户指定基准**　以五张新 GIF 为造型与表演依据。第 1、3 张是 600×580，第 2 张为 800×800，后两张为 1000×1000。各自时长为 5.1、3.92、5.8、5、5 秒。按画幅等比看，人物从发顶到鞋底约占一半高度，不含武器和飘带。第 3 张头发到下巴约占人物高度的六分之一到五分之一，头饰和发尖会影响估计。她的脸靠刘海下的单眼、短颊线和一小片肤色定向。手臂垂落，刀在胯侧，躯干相对安静，外层衣料单独起伏。

**创作取舍**　以第 3 张为侧身和低持刀的主要参考，取第 1 张外轮廓的迎风变化。保留原创白鹭的白发、朱红和鹭羽细节。避免把五套装饰叠在一起。原件仅作观察，不打包进工程。先交孤立黑底角色，检查头部放大、脚底、握点、轮廓和循环，未授权替换游戏内容。

**候选未通过**　用户认为已有改善，和参考仍差很多。对照结论见下节。文件位于本机 `.local/hd-pixel/egret/reeds/`。`egret.gif` 为黑底版，`egret-clean.gif` 为无余烬版。`egret.png` 与 `egret-1x.png` 分别是第 7 帧的黑底放大版和透明原大版。`face.png` 将同一帧的侧脸按最近邻放大 12 倍。前手低持刀，另一只手扶鞘。两条红绸和带羽纹的下摆分别起伏。眨眼、发梢、手腕和刀尖错开变化。

**源件**　`egret.aseprite` 为 168×104、50 帧、每帧 100 毫秒的 `idle`。人物 23 层，`Cinders` 是单独的第 24 层，默认隐藏。`cinders.mjs` 与 `fx/` 保留独立余烬的配方和图集。人物默认导出到 `atlas/egret.png` 与 `atlas/egret.manifest.ts`。挂点在单帧内取值，`ground` 为 (84, 99)，`foot`、`rear_foot` 表示两只脚，`grip`、`tip`、`sheath`、`eye` 随对应部位移动。候选未接入游戏。

**已核对**　Aseprite 按默认可见层和全部层分别回读，前者与纯角色、后者与带余烬的合成稿逐帧 RGBA 一致。两个 GIF 各 50 帧、总长 5 秒，解码后逐帧与放大稿一致。在 Edge 原速回放带余烬版，16 次截帧均匹配源帧，覆盖眨眼与一轮结束后重新播放。7 个挂点按关键帧展开后与原稿坐标一致。含循环接缝，两脚保持原位，刀尖相邻帧最大移动 1 格，两手与刀柄、刀鞘逐帧重合。`pixelfx:check` 通过。`validate_asset_manifest.py --check-pixels` 检查 1 项、0 问题。以上只说明独立资产的导出与定位情况，无法证明画面好看或动作自然。

### 5.14 白鹭与五张参考的对照

**范围**　用户要求直接比较。本轮保留人物和工程原件。把五张 GIF 依次缩到近似等高查看，再以第 3 张为主要对照，保留原始时序取帧。对照小图只供本机审稿，存于 `.local/hd-pixel/egret/critique/`，不作为游戏资源。`stance.png` 对齐鞋底，左边为第 3 张首帧的原图裁切，右边为白鹭首帧。`heads.png` 按参考顺序排列，最右为白鹭。参考的显示像素有抖色，放大局部按估计格距合并色块。格数用于比较，不能据此推断创作文件的尺寸或画法。

**主参考里能看到的差异**

1. 站姿。按第 3 张大约 3×3 显示像素一格、白鹭 4×4 一格估算，首帧发顶到脚底约 91 格和 97 格。两者体量接近。第 3 张前脚探出、后脚落在胯下，两脚最外沿约 29 格。白鹭约 42 格，前腿由胯到脚跟近乎一根斜杆，后腿直，双臂也向两侧撑开。角色显得紧。缩腿宽或放大画布都解释不了这个差异。
2. 持刀手。第 3 张前臂到腰胯之间有一条上窄下宽的背景，大部分约 2–5 格。袖口、手指和握柄的先后关系很清楚。白鹭前臂压着腰封，手腕、金边、刀柄和亮白下摆交在一起。手和刀没有相对滑动，观者仍然很难读出肘、腕和用力方向。上一轮把填合缝隙和检查单一轮廓看得过重。要保留能交代姿态的负形。
3. 脸和发型。五张参考在不同朝向下都能从发际的缺口找出眼睛。第 3 张额发垂下，浅色脸颊、深色眼睛和后脑暗面分开，侧发在脸外形成尖角。白鹭的刘海、上眼线和鬓发沿一条斜线交叠，后脑是完整的圆弧，缩小后像戴着硬壳。白鹭左向侧脸与参考略偏向观者的脸也有差别。
4. 明暗和质地。第 1 张用浅旗和暗衣分层，第 2 张用金发、蓝白裙摆和深腰区分大形，第 4 张有红衣与金属的局部对比，第 5 张用宽袖围住明亮的脸。白鹭头发、裸肩、手套、腿和外衣都有顺轮廓的连续色带，两条红绸与下摆又向同一侧展开。缩小后肩和裙边像两条凸起的亮边，腰部的装饰比手更抢眼。
5. 待机节奏。第 3 张在约 2.6 秒时多出亮蓝长袖，发梢、身后衣料和粒子也出现明显变化。第 1 张的旗面翻动会改变缺口形状，第 4 张水花沿身侧绕行，第 5 张圆镜和袖口有不同朝向。白鹭手脚稳定，但大部分时间靠两条红绸沿相似曲线摆动，额发和肩部变化小。参考里的变化来自轮廓和遮挡交替。无需照搬变装或魔法效果。

**建议顺序**　先单看静帧的重心、握刀手、眼睛和衣料明暗。若造型通过且用户要求动态，再用三张关键姿态检验风吹起、翻面、回落时的剪影变化，最后补间。

### 5.15 白鹭持刀静帧

**范围**　用户要求先看一张静态效果。以第 3 张参考的低持刀姿态为主，保留白发和朱红发扣，去掉飘带、火星和金边。旧版保留在 `reeds/`，新稿仅供审看，没有制作动画或接入游戏。

**本机文件**　`.local/hd-pixel/egret/still/` 下的 `preview.png` 为黑底最近邻 5 倍预览，`atlas/egret.png` 为 132×108 透明原图，`egret.aseprite` 为 20 层单帧源件。图中人物从发顶到鞋底高 98 格。后脚收回胯下，双脚外沿间距从约 42 格收至 32 格。前臂和腰之间留出 3–4 格，手指压过深色刀柄。用前额浅色发束框出单眼，收暗后脑，白衣按折面分明暗。

**核对与反馈**　已看原大、放大、纯剪影和主参考对照。Aseprite 默认图层和隐藏刀身、刀柄后的回读结果均与对应底稿逐像素一致。六个挂点与原始坐标一致，两脚均落在第 102 行（从 0 起算）。透明导出与底稿一致，`pixel:audit` 通过。用户认为与参考仍差很多，本稿未通过。

### 5.16 白鹭静帧与第 3 张参考的对照

**本机对照**　`.local/hd-pixel/egret/critique/still-vs-03.png` 左侧为用户第 3 张 GIF 首帧原尺寸裁切，保留原有抖色和粒子，右侧为本次透明图叠黑底后按最近邻放大 3 倍。上排脚底对齐，左侧人物高约 273 显示像素，右侧 294，没有拉伸至等高。下排按各自上排再放大两倍。四块裁图已对照输入核过像素。另有 `still-edge-review.png`，左侧为首次轮廓检查前留存的图层合成，右侧为修边交付稿。只供本机审稿，未改角色、工作流代码或游戏。

**最早的偏差**　前臂和腰之间已经留出空隙，双脚也已收窄，人物依然显得僵。参考的头略朝观者转，近肩压在胸前，浅色胸衣、深腰带和偏向一侧的衣摆交代了身体的转向。持刀手低于扶鞘手，刀和鞘有不同斜率。白鹭的两个手部挂点在第 53 和 52 行，双臂往两侧撑开，刀和鞘几乎接成一线。参考前腿由大腿向膝、再向脚踝换了方向，白鹭从胯到踝仍接近一条长斜线。上次把重心问题过多归结为站距和手臂空隙。

**脸与明暗**　参考的刘海在眼周分束，眼上缘、脸颊和下垂鬓发各有清楚边界。白鹭浅发和皮肤合成一个亮面，眼睛像孤立的深点，嘴颊和发尾粘连。参考的明暗切换顺着关节、衣片和前后遮挡发生，白鹭前臂、腿和刀上还有顺着外缘铺开的连续色带。GIF 抖色不作为仿画纹理依据。

**流程判断**　早期曾用本地 FLUX.2 习作取构图再重画，见 5.10、5.11。本轮辅助构图调用中止，最终人物在空白网格以代码逐行布色分层，再由 Aseprite 回读导出。前后几稿共同的问题是对照时已看见姿态差异，仍沿用这套形体去补局部。首次检查前两手就近乎等高。为清除单格提示所作的修整又填掉了头顶卷发的缺口，合上了前靴鞋跟的空隙。修边加重了僵硬感，无法解释此前的姿态和脸形。现有证据能确认导出保真，无法证明稳定产出目标画风，也未验证换模型的效果。

**建议，未实施**　暂停沿用这份分层稿修饰和做动画。下一轮保留相同出场尺寸，先用少量大色块画完整姿态，与原帧并排看肩胯转向、握刀手与扶鞘手的高差、前膝转折和眼神。若只看这些色块仍显得双臂外撑、直腿或面朝错误方向，退回重画轮廓。姿态成立后再精画脸和手、拆层、导出。逐处判断单格提示是否破坏了有意的发尖、留白和落脚关系。若新的原画办法仍无法达到目标，优先考虑请像素角色画师完成首张样板，后续工具据此做分层和动作验证。

### 5.17 白鹭两条出图路线实测

**用户选定**　先试专业像素模型和二次元原画加像素重绘。两组均在本机 ComfyUI 运行，围绕白发、红发绳、靛色围巾、白衣、低持刀的白鹭试作。仅比较静态人物，暂不做动画或游戏集成。第 3 张 GIF 首帧裁去字样与外围粒子，作为本机姿态引导输入，也保留纯文字组。原参考与带引导的产物仅用于试验，未核实参考的发行许可。

**材料**　`.local/hd-pixel/egret/duet/compare.png` 上排按脚底对齐第 3 张 GIF 首帧原色裁片与两张 92 格高、最近邻放大 3 倍的透明稿，下排为上半身再放大 2 倍。`sprite/`、`anime/` 保留原画和 ComfyUI 工作流，`pose-study-local.png` 是姿态输入。`A-candidates.png`、`B-candidates.png` 保留未筛选的两组图，`A-process.png`、`B-process.png` 记录入选图的处理。

**A 角色像素模型**　[FLUX.2 Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) 加 [Limbicnation 角色像素 LoRA](https://huggingface.co/Limbicnation/pixel-art-lora)，两张模型卡均列 Apache 2.0。适配器选 `0ac8e5c` 的 ComfyUI 版，校验 SHA-256 后存于本机 ComfyUI 的 `models/loras/limbicnation-klein-sprite-0ac8e5c.safetensors`。强度 1.0，Euler 4 步。2 张纯文字，6 张常规引导，2 张强化低刀位描述，另有 3 张关闭适配器对照。首批有抬刀、反向和假棋盘底，追加的 `level-4106` 多出一侧膝盖，选 `sprite/level-3621.png`。原始输出为 896×896 RGB，经过去底、清边、区域众数与均色结合的缩色采样，得到 `A-sprite.png`，90×92、51 色，未逐点重画。回眸和刀势最接近目标，缩小后面部、护手与深靴的明暗挤在一起。

**A 的对照**　`A-control.png` 比较 2761 和 4106，`A-control-3621.png` 比较入选的 3621。入选对照的参考文件字节、种子、提示词、尺寸和采样设置一致。开关 LoRA 的图片确有差异，明显变化在腰下衣片和局部线条。关闭时已能形成相似姿态，未证明姿态改善主要来自 LoRA。这里测的是一款像素专项适配器，无法推及所有原生像素模型。

**B 原画加重绘**　同一基础模型做 2 张纯文字、6 张带引导的二次元原画。选 `anime/pose-4106.png`，1024×1024。保留回眸和前膝，去掉多余的一条腿与投影，调整护手。用原画的大色块起稿，沿原格修眼睛、发束、衣摆转折、握柄、膝踝和鞋底。`B-redraw.png` 为 76×92、45 色。眼睛、袖手和浅色衣摆在黑底更清楚，脸转得更正，双腿距离也比参考宽。原画修形与精修投入更多。两张选稿来自不同种子、提示词和加工过程，仅比较此次完整路线，不能归因于单个变量或据此估算量产成功率。

**验证和判断**　检查 1 倍、同高放大与局部对照，回读 8 张 PNG 及 6 块排版裁图逐像素一致。透明稿均为二值透明、单个八连通主体，B 修掉腰封和柄尾两处封闭针孔。`pixel:audit --check-specks` 两张均未通过默认轮廓检查，尖端、细线、三面或四面被包围的凹口分别为 A 5/1/11、B 27/17/28。复核后两张都没有四面封闭的单格洞。保留发绳、刀尖与鞋跟处细节，未放宽工具阈值。两张均为审稿图，不进入游戏。后续选择见 5.18。

### 5.18 白鹭静帧后续选择

**用户反馈**　「B方案的效果太差了。A方案的还算可以。」停止沿用 5.17 的二次元原画加全身重绘稿。A 留作比较基准，未定稿。用户问是否有更优路线。以下为本地静帧提议，未安装新工具、出图或制作动画。

**两处差距**　`duet/sprite/level-3621.workflow.json` 的提示词同时要求背部大半朝向观者、头回转和视线向左。原图已接近侧脸，肩背占比大。第 3 张参考里能看见近肩与浅色胸衣的前后关系，脸也略朝观者。改变视角需要在母图上处理。另一个问题在 `duet/A-process.png` 可见，原图里的琥珀眼、指节和金色护手到了 92 格后难分。5.17 的模型开关对照只能说明该种子下两版姿态接近，不能据此断定参考输入或 LoRA 各自的贡献。

**优先建议**　保留 A 的窄站姿、支撑腿、前臂与腰间的空隙、持刀手高度和刀尖落点。分两次比较，每次都用原 A 作基准，发顶至鞋底 92 格，脚底和底色对齐。

1. 固定 `sprite/level-3621.png` 的去底稿与裁切，先比较旧缩色与 [PixelOE](https://github.com/KohakuBlueleaf/PixelOE) 的局部对比度轮廓扩张。先只在眼睑与刘海、手指与护手交界试，检查原尺寸能否看出视线和手握刀柄。尤其防止把睫毛扩成黑团、填死指缝或加粗刀刃。保留更清楚的局部，其他区域沿用原 A。该方法不改变头肩视角。
2. 沿用较好的缩图方式，以 A 母图为底，只改头、颈、近肩和上胸的遮挡。让近肩稍向前，露出一小块胸衣，脸略朝观者，仍由刘海下的单眼交代视线。生成结果只在蒙版内合回，下半身与武器不动。若颈肩脱节、变成正脸或失去放松感，退回原 A。1 倍先看全身和神态，再以 3 倍核对发束、眼睑、手和刀的遮挡。只在放大后更细不算改善。

**备选与取舍**　若同图缩色仍使脸手失真，可用本机 [XPixel](https://github.com/rhinoc/xpixel-flux2) 单独处理包含握柄和护手的窄幅人物，刀身另层按原握点合回。[网格规划](https://github.com/rhinoc/xpixel-flux2/blob/main/src/xpixel/lattice.py)在该尺寸限制总面积为 96×64，整张 90×92 超限，不能以缩小后再放大冒充同格对照。还要检查重新生成是否改变脸、握点和刀刃连续性。若候选在母图阶段就缺乏目标神态，优先请擅长这一比例的像素角色画师定一张原尺寸样板，再评估复用。暂无实测表明新工具或更换 LoRA 能超过 A。

### 5.19 白鹭 Civitai 候选

**范围**　用户问 Civitai 是否有合适的模型。本轮查阅 27 个候选条目的公开模型元数据，选看与人物相关的作者样张。目标仍为第 3 张参考的自然回眸、窄站姿和低位持刀，A 留作比较基准，B 停止。以下为选型建议，未下载新权重、未上传素材、未出新图。作者样张只用来观察造型。部分生成详情需登录，无法确认实际底模、叠加的其他 LoRA 和后期修改，不能据此估算白鹭的出图成功率。

| 用途 | 模型版本与证据 | 值得看与待验证的地方 |
| --- | --- | --- |
| 首试像素密度 | UnirionGames 的 [Perfect PixelArt x8 16bit Style v1.0](https://civitai.com/models/1776030?modelVersionId=2010080) · [动作样图](https://civitai.com/images/88264688) · [许可字段](https://civitai.com/api/v1/models/1776030) | 侧脸、袖口、裙摆与膝盖用大色块交代动作。作者推荐 1024×1024、8 倍格、`pixel art 16bit style`、强度 1.0–1.1。按此换算为 128×128 画布，人物占高约 72% 才接近 92 格。需检查网格对齐、眼神和刀柄。 |
| 另试侧身握持 | YeiYeiArt 的 [Street Fighter III / Pixel Art，Illustrious XL 版](https://civitai.com/models/1460934?modelVersionId=1652109) · [侧身持长柄样图](https://civitai.com/images/69544077) · [许可字段](https://civitai.com/api/v1/models/1460934) | 侧脸、指节压住武器的关系和屈膝清楚。触发词 `SF3XL`，强度从 1 开始。保留 `full body, from side`，避免 `fighting stance` 引导成大跨步。作者说明训练含原游戏精灵。只试原创造型，另核查成稿相似性。 |
| 造型参考 | FP_plus 的 [Kqnpixel Artist Sprite Style v1.0](https://civitai.com/models/1969812?modelVersionId=2229577) · [短发低持剑样图](https://civitai.com/images/101139758) · [许可字段](https://civitai.com/api/v1/models/1969812) | 在看过的例子里最接近希望保留的轻松感。剑从胯后横出，眼睛和发束分开，站姿较窄。样图较正面，握剑手被遮住，未证明能画好回眸和握柄。该 LyCORIS 作者提示角色尺寸不稳定，未勾选销售生成图，未查到原画师授权，暂不作为商用首选。 |

**底模与许可**　前两项 `allowCommercialUse` 含 `Image`。按 [Civitai 说明](https://education.civitai.com/guide-to-licensing-options-on-civitai/)，作者选择、底模许可及第三方作品权利分开核对。建议用官方 [Illustrious XL v0.1](https://huggingface.co/OnomaAIResearch/Illustrious-xl-early-release-v0) 作统一起点，[FAIPL 1.0-SD](https://freedevproject.org/faipl-1.0-sd/) 的 Output 条款不主张输出权利。以上三个适配器无法直接加载到原 A 的 FLUX.2 Klein 4B。可沿用本地 ComfyUI，16 GB 显存下单张起试，峰值未测。[Konan 的 Pixelated](https://civitai.com/models/1991418?modelVersionId=2254160) 有[合适的全身例子](https://civitai.com/images/102536217)，但其训练底模 [NoobAI XL 0.5](https://huggingface.co/Laxhar/noobai-XL-0.5#model-license) 的附加条款明确禁止商业化模型生成的产品，不选该组合作为商业制作起点。[High Resolution Pixel Art](https://civitai.com/models/2606611) 针对 Klein 9B，与已装 4B 不匹配。

**后续决定**　用户认为其余候选与目标差距较大，未采纳 x8、SF3XL 等建议。仅试下节两款。

### 5.20 白鹭指定模型实测

**用户选定**　只试 Konan 的 [Pixelated — Another Pixel Art Style v1.0](https://civitai.com/models/1991418?modelVersionId=2254160) 与 metalmouse 的 [M_Pixel 像素人人 v3.0 现代像素](https://civitai.com/models/44960/mpixel?modelVersionId=52870)。以第 3 张 GIF 的站姿为目标，A 留作比较基准。仅本机单帧研究，不作商用或入库，不制作动画。

**试作设置**　Pixelated 按作者的原始训练版本选 [NoobAI XL 0.5](https://huggingface.co/Laxhar/noobai-XL-0.5#model-license)，仅限试稿，该底模的附加条款禁止生成产品商业化。M_Pixel 指定 `pixel_f2.safetensors`，配套底模由制作者选择 [MeinaMix V11](https://civitai.com/models/7240/meinamix?modelVersionId=119057)。两款都保留纯文字和 A 去底母图引导稿。先看眼神、握刀手与放松的重心，保留原图后再看 92 格。不同底模、尺寸与采样设置下只比较两套流程的观感。

**对照条件**　材料在 `.local/hd-pixel/egret/civitai/`。每组以同样顺序展示两张纯文字、四张 A 去底母图引导和两张参考构图引导。第三类把 5.17 的姿态色块换成白底，观察头和肩能否转到目标方向。低重绘 `light-3621` 对照同种子 `pose-3621`，只将第一遍去噪从 0.56 降到 0.42。`turn-2761` 则强调侧脸和单眼，同时更换种子。选片以全身读形为先，不把外观相近归功于单一参数。

**M_Pixel 实测**　`M-Pixel-v3/` 保留初次与二次采样、原始工作流。`M-first-candidates.png` 和 `M-candidates.png` 分别汇总两遍。权重 0.50 至 0.62，DPM++ 2M Karras，24 步，CFG 6.5。首遍 512×768 或 640×704，放大 1.5 倍后去噪 0.4、12 步。两张纯文字都偏离目标刀位，构图引导两张均朝画面右方。A 引导的 `light-3621` 转回左方，双眼仍可见，握刀手前后重复金色护手。选 `turn-2761`（权重 0.58，去噪 0.53），单眼向左、发髻、前臂空隙与刀向都能保留。放大时的绿眼和腰饰缩到 92 格后只剩深浅变化，脸比参考更侧，右端刀鞘与靴子压在黑底上偏暗。

**来源与复核**　两款 LoRA 的 SHA-256 前缀分别为 `68827ccef3e3` 和 `dc9de8c8bae8`，MeinaMix V11 为 `54ef3e3610ee`，均核对了完整 SHA-256。Pixelated 的训练记录写明 NoobAI XL ε 0.5。文本编码器和 U-Net 从 [ModelScope v0.50](https://www.modelscope.cn/models/atonyxu/noobai-xl/files?Revision=v0.50) 获取，VAE 取自 [Laxhar](https://huggingface.co/Laxhar/noobai-XL-0.5/tree/main/vae)，四项均与 Laxhar 对应文件的完整 SHA-256 一致。M_Pixel 的训练记录为 `AOM3A1B`，这次使用的 MeinaMix 是兼容的自选底模。两组均使用本机 ComfyUI 0.50.0。

**Pixelated 实测**　`Pixelated/` 保留 1024×1024 原图和工作流，`P-candidates.png` 为首批 8 张。权重 0.90 至 0.98，Euler ancestral，26 步，CFG 5.5。纯文字的一张扶刀过高，另一张缩成较大的头、抬起刀尖。A 引导的低重绘 `light-3621` 保留靛围巾、红发绳和窄站姿，缩图时眼睛近似闭合，后腿与黑底难分。`turn-2761` 的红色发束扩大，衣摆换成绿色。选构图引导 `study-3621`（权重 0.93，去噪 0.54），脸略朝观者，眼睑、肩前白衣与前膝转折接近参考。缺点是围巾呈暗红褐色，扶鞘手不清，护手和指节挤在一起。另一张 `study-2761` 站距变宽，红色覆盖了一侧眼睛。

**缩图口径**　保留原图。取主体轮廓，区分发丝、浅衣、刀面和臂腰之间的背景，清除白边。常规版本沿用 A 的区域众数与均色混合采样，调色板上限 52 色，透明度二值化，人物高 92 格。未重画五官或修正武器。Pixelated 的 `study-3621` 横纵边缘强度都在整幅约 105 个周期处出现主峰。按实测间距与偏移取各格中心 3×3 像素的中位色，去透明边框后正好高 92 格。`P-native.png` 留存未缩色的取样结果，`P-sprite.png` 清白边、缩色。`P-resample.png` 将常规采样与格心取样并排，眼神在两版均成立，后者前腿边缘较干净。主板用格心版。

**变化来源**　`M-control.png`、`P-control.png` 各保留 `turn-2761`、`light-3621` 的开关对照。核对每一对的引导图字节、提示词、种子、采样与放大设置一致。关掉适配器仍有相近的低刀位和转头，开启后发束、衣褶和刀刃变为阶梯色块，服装和配色也会变化。`same-guide.png` 同排使用同一幅 A 母图与对应提示，仍有不同分辨率和底模的影响。主板上的两张新稿来自不同引导，且 `study-3621` 未做关适配器对照，不能将回眸的改善单独归因于 Pixelated。

**占比试验**　Pixelated 另做 `grid-3621`。相对 `pose-3621` 只将 A 的引导高度从 896 降至 784 像素。主周期由每边约 120 格变为 128 格，格心取样后人物由 106 格降至 100 格，没有达到预期的 92 格。见 `P-angles.png`，不能只靠固定画幅占比保证目标格数。

**交付与检查**　`compare.png` 按脚底对齐第 3 张参考、A 和两款入选稿，附面部及原大预览。`details.png` 对照去底稿、眼睛和握刀手。21 份工作流包含两组各 8 张、4 张关闭适配器的对照及 1 张额外占比试验。`runs.json` 记录权重哈希和输入对应关系，`inputs/` 保存 ComfyUI 工作流引用的 17 份同名引导图。回读全部输出、M 的 10 张初次采样图，核对 PNG 内的工作流参数、输入 SHA-256 及审稿板裁片。`P-sprite.png` 为 89×92、51 色，`M-sprite.png` 为 83×92、49 色。两张均是二值透明的单一八连通主体，没有四面包围的单格洞。`pixel:audit --check-specks` 两张均未通过默认轮廓检查。凸点、细线、凹口依次为 Pixelated 14、0、14，M_Pixel 5、2、7。保留发丝和刀尖等原始细节供审，未放宽阈值。

**用户审稿**　「我觉得 M_Pixel v3.0 会更好一点。原 A 方案也不错。」白鹭后续选型优先考虑 M_Pixel v3.0，原 A 保留为候选和比较基准。用户尚未指定单张定稿。Pixelated 的 `study-3621` 比 A 多露出面部和肩前衣片，可供研究回眸，暂不优先推进。

**后续决定**　试过 5.21 的融合稿后，用户明确更喜欢这里的原版 M_Pixel `turn-2761`。以 [M-sprite.png](../../.local/hd-pixel/egret/civitai/M-sprite.png) 为后续视觉基准。

**使用边界**　[Pixelated](https://civitai.com/api/v1/models/1991418)、[M_Pixel](https://civitai.com/api/v1/models/44960) 和 [MeinaMix](https://civitai.com/api/v1/models/7240) 的 Civitai 元数据均将 `Image` 列入 `allowCommercialUse`。MeinaMix 标记 `allowNoCredit: false`，作者 Meina。适配器选项不能解除 NoobAI 的限制。参考 GIF 未核实发行授权，A 亦曾受其引导。试稿均仅限本机评估。

### 5.21 白鹭 A 与 M_Pixel 融合静帧

**已否决，仅供复盘。** 用户反馈「我觉得还是原来的 M_Pixel 更好一点。融合稿太难看了」。停止推进融合稿，不将它作为新图的角色参考。以下为当时试验记录，技术检查结果不代表用户认可。

**用户方向**　沿用 A 的窄站姿、低位持刀、支撑腿与刀尖落点，结合 M_Pixel v3.0 的白发、蓝围巾、青绿腰带和像素色块。仅做本地静帧试验，保留原稿，许可边界同 5.20。

**作者参数**　按用户补充的 [M_Pixel 人物说明](https://civitai.com/models/44960/mpixel?modelVersionId=52870) 使用 `pixel`，权重 0.5，512×768，高清修复 1.5 倍，重绘 0.4。首轮图生图去噪也选 0.4，仍用 MeinaMix V11，A 去底母图作输入。种子 2761、3621、4106。此前已生成的 640×704 组仅作过程留档。首批 `blend` 有两张发色漂移，`hybrid` 组加强白发、回眸和琥珀眼提示，保持采样参数不变。

**选稿与修绘**　两组共 6 张，高清修复后为 768×1152。选 `hybrid-4106` 的银白发髻、蓝围巾和青绿腰带。它的头转得偏正，缩到 92 格后手指、刀柄与重复的护手挤在一起。沿用 A 的刀尖与下身轮廓，逐格修成侧望的单眼，补红发带、红鞘，保留一道金色护手，分开手指与柄芯。融合稿在原大下比 A 更容易看清手和刀的分界，腰带与靴子上的亮点也更密。以上为制作者判断，用户尚未定稿。

**本地对照**　`.local/hd-pixel/egret/fusion/` 下的 [compare.png](../../.local/hd-pixel/egret/fusion/compare.png) 从左至右为 A、上轮 M_Pixel 和融合稿，脚底对齐，含 3 倍与原大两排。[details.png](../../.local/hd-pixel/egret/fusion/details.png) 中列改用本轮修绘前的缩图，供核对眼神与握刀手。[candidates.png](../../.local/hd-pixel/egret/fusion/candidates.png) 收录上述 6 张。透明稿 [egret.png](../../.local/hd-pixel/egret/fusion/egret.png) 与 [egret.aseprite](../../.local/hd-pixel/egret/fusion/egret.aseprite) 保留在同目录。`runs.json` 索引引导、模型哈希和工作流，含另存的早期 3 张。工作流只能重现生成部分，手修以分层源档为准。

**核验与边界**　核对 9 份工作流、18 张两阶段输出、输入 SHA-256 与对照板的 12 个裁片。成稿 90×92、52 色、1,744 个不透明像素，单一八连通主体，无半透明。自顶端第 0 行起计，第 52 至 91 行的透明轮廓与 A 逐格相同。Aseprite 重开 8 层单帧导出与透明稿逐像素一致。`npm run pixel:audit -- .local/hd-pixel/egret/fusion/egret.png --check-specks --json` 通过，凸点、细线、凹口均为 0。仅验证静帧，未接入游戏。MeinaMix V11 作者 Meina 要求署名，A 的参考 GIF 发行权仍未核实。

### 5.22 白鹭新模型选型

**范围**　保留原版 `turn-2761` 的 [83×92 缩图](../../.local/hd-pixel/egret/civitai/M-sprite.png)、[母图](../../.local/hd-pixel/egret/civitai/M-Pixel-v3/turn-2761.png) 和[工作流](../../.local/hd-pixel/egret/civitai/M-Pixel-v3/turn-2761.workflow.json)。工作流记录 MeinaMix V11、M_Pixel 强度 0.58、种子 2761、首遍去噪 0.53、放大 1.5 倍后重绘 0.4。用户偏好针对原图，不能从中推导某一参数优于作者推荐值。A 保留为旧稿，停止融合。选型依据是本机 RTX 5060 Ti 16 GB、ComfyUI 0.50.0 和这张原稿。以下为公开资料和作者样例评审，未安装或试跑新模型，未上传角色。原参考的发行授权边界仍见 5.20。

**建议先试的三个用途**

| 任务 | 候选及证据 | 试法与风险 |
| --- | --- | --- |
| 找更合适的像素画风 | [Krea 2 Turbo](https://www.krea.ai/krea-2-open-source) 配 molbal 的 [Pixel Art Side-view v1，1024 版](https://civitai.com/models/2988089?modelVersionId=3387947) | [作者双人持械图](https://civitai.com/images/144858593)能读出侧脸、前臂和长兵器的方向，另一张[林中场景](https://civitai.com/images/144858586)里人物占比很小。先试单人、平底、低刀、放松窄站。触发 `pixelart-sideview`，权重 1.0，1024 方图按 8×8 取格得到 128 格画布。人物占高约 72% 才接近 92 格。严格侧面会遮掉回眸，需同时看眼睛与肩的朝向。 |
| 保留原人，只动一处 | [FLUX 3 Image Klein 蒸馏版](https://bfl.ai/blog/flux-3-image-klein) 5.6B，INT8，16 步 | [官方说明](https://docs.bfl.ai/flux_3/flux3_image_klein)支持多参考和布局框。用原 M 母图单独编辑鞘尾，检查脸、前臂间隙和低刀有无改动。布局框不保证框外像素不动。若需要原格不变，最终只合入指定区域。缺少已证明适合白鹭的三代像素 LoRA，旧的 Klein 4B 和 M_Pixel 适配器不能直接套用。 |
| 保留角色，换成指定动作 | [Spritely Pose v5](https://civitai.com/models/2982439?modelVersionId=3381038) 配 [Qwen-Image-Edit-2509](https://huggingface.co/Qwen/Qwen-Image-Edit-2509)，[作者举剑示范](https://civitai.com/images/144606280) | 第一张放彩色骨架，第二张放白底角色。权重 1，先用单帧版，1024 方图。作者附本地工作流和持剑骨架。示范展示了姿势变化，仍需检查握点、刀长和回眸。底模 Apache 2.0，[适配器许可](https://spritely.studio/model-license)允许商用输出，发布作品需署名 `Spritely (spritely.studio)`，不能转发模型或作为托管服务提供。 |

**单人画风备选**　[Envy Krea 2 Pixel Art 128](https://civitai.com/models/2942217?modelVersionId=3331592) 的[全身骑士](https://civitai.com/images/142949663)手脚完整、轮廓清楚，[黑衣人物](https://civitai.com/images/142949664)则明显大头。若 Side-view 偏场景或只给正侧脸，再单独换这款。用 `k2-pixel128.safetensors`、`pixel art` 和 1024 方图。[Sint Pixel 的 Krea 版](https://civitai.com/models/3050706?modelVersionId=3469260)偏短身粗轮廓。[Krea2 Pixel Sprites](https://civitai.com/models/3084674)擅长单人待机，但[作者选项](https://civitai.com/api/v1/models/3084674)未列销售生成图。均不列第一批。Side-view 和 Envy 的[许可字段一](https://civitai.com/api/v1/models/2988089)与[许可字段二](https://civitai.com/api/v1/models/2942217)均含 `Image`，仍受底模条款和第三方权利约束。

**部署与授权**　下列数字是文件大小或官方条件，本机峰值、耗时与可用率均待测。

- [Krea 2 本地模板](https://docs.comfy.org/tutorials/image/krea/krea-2)提供文生图和单独的风格参考流程。按[模型目录](https://huggingface.co/Comfy-Org/Krea-2/tree/main/diffusion_models)，Turbo FP8 scaled 为 13.14 GB、INT8 ConvRot 为 13.49 GB、NVFP4 为 7.67 GB，另有 [FP8 文本编码器](https://huggingface.co/Comfy-Org/Krea-2/tree/main/text_encoders) 5.24 GB 与 VAE。16 GB 先按单张、分阶段装卸准备，不能按主模型文件大小许诺整套常驻。Side-view 作者列出 INT8 ConvRot 可用，优先该组。参考风格用独立适配器，不能假设会锁定角色。[Krea 社区许可 §2.3、4.2](https://www.krea.ai/krea-2-licensing)要求商用主体连同关联实体过去 12 个月合计收入低于 100 万美元，否则需另行授权。应有适当内容审核，可用人工审核。
- [FLUX 官方](https://bfl.ai/blog/flux-3-image-klein)称 INT8 可低至 8 GB 显存，完整流程另有 [9B 提示词扩写模型](https://huggingface.co/black-forest-labs/flux-3-image-klein-pup)。应按官方工作流分阶段运行，另测图片编辑显存。[ComfyUI 权重](https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy)需接受许可。[FLUX Kommunity](https://huggingface.co/black-forest-labs/flux-3-image-klein/blob/main/LICENSE.md)商业输出资格要求含关联方的年化总收入低于 500 万美元，并须遵守内容审查等条件。[FLUX 3.1 Image](https://bfl.ai/blog/flux-3-1)有更新的服务入口，本次没找到相应的本地 Klein 权重。
- [Qwen 2509 的 ComfyUI 权重](https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/tree/main/split_files/diffusion_models)仅 FP8 扩散模型就有 20.43 GB，需卸载部分权重到内存或验证更低位量化能否配合 LoRA。本机暂排在后面。

**其他新模型的取舍**

| 候选 | 适用范围和暂缓原因 |
| --- | --- |
| [Qwen-Image-2.1](https://huggingface.co/Qwen/Qwen-Image-2.1) | 7B 视觉生成部分支持 RGBA。透明通道不会自动限定色板、二值边缘和像素网格。[研究许可](https://huggingface.co/Qwen/Qwen-Image-2.1/blob/main/LICENSE)限非商业研究或评估，商用模型需另取许可。[Consistency LoRA 作者](https://huggingface.co/ausboss/Qwen-Image-2.1-Consistency-LoRA)报告可能忽略转头和换姿势。可研究定姿换色，暂不用于动作生产。 |
| [Ideogram 4.6 Dev](https://ideogram.ai/models/4.6-dev) 与 [MiniMax-H3-Image](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image) | 前者 NF4 下载 14 GB，官方整模示例为 24 GB 显卡，[许可](https://ideogram.ai/legal/ideogram-4-6-non-commercial-model-agreement)有低于 100 万美元营收的商用例外。后者 33.1B，原版 DiT 文件 66.28 GB，另需编码器，受[社区许可](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE)限制。未找到足以为白鹭优先承担这些开销的像素角色样例。 |
| [Iris-3B](https://huggingface.co/speridlabs/iris-3b) 配 [Sharm Iris Pixel Art V1.1](https://huggingface.co/ethanzxv/Sharm-Iris-PixelArt-V1.1-20261201) | 作者实际测试了 96×96、96×160，原生小画幅有价值。[96 格弓手](https://huggingface.co/ethanzxv/Sharm-Iris-PixelArt-V1.1-20261201/blob/main/benchmark/images/lora/character_03_96x96/seed_123.png)手与弓的关系不清。适配器未见明确许可，作者标明 9,904 张训练样本权利状态均未知。仅列研究线索。 |
| [FLUX.2 Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) 与 [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) | 前者已试出 A，已有 XPixel 整图面积限制见 5.18。后者 6B、Apache 2.0，有[六倍像素格 LoRA](https://civitai.com/models/2481158)，未见优于原 M 的同角色控制证据。 |
| [RD Flow 64](https://huggingface.co/Retro-Diffusion/rd-flow-64)、[azyg0s/pixelart-50m](https://huggingface.co/azyg0s/pixelart-50m) | Retro Diffusion 已公开前者，固定 64×64、可指定色板，模型限制商用，允许生成图商用，禁用输出训练。后者为 MIT、32×32 RGBA 的单个居中图标模型。均不足 92 格。另有 [RD Native](https://retrodiffusion.ai/aseprite-ai-plugin) 宣布本地 16 至 256 格，但页面仍是候补登记。 |
| [Wan 2.2](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B)、[Wan 3.0](https://www.alibabacloud.com/en/news/product/video-generation-model-wan30-officially-launched-nsb)、[LTX-2.5](https://huggingface.co/Lightricks/LTX-2.5) | 属于视频候选。Wan 2.2 TI2V 5B 为 Apache 2.0，官方命令举例需至少 24 GB。Wan 3.0 查到 API，未在[官方目录](https://huggingface.co/Wan-AI/models)找到对应权重。LTX [团队说明](https://huggingface.co/Lightricks/LTX-2.5/discussions/6)社区许可营收门槛为含关联方年收入低于 1,000 万美元。均不解决本次单帧审美选择。 |

**后续决定**　用户同意按推荐做下一步，执行下节的画风对照。局部修改和动作控制仍为独立备选。

### 5.23 白鹭 Krea 2 双组实测

**用途修正**　上轮以 M 成图引导 Krea，观察的是保留 M 构图的能力。它让 Krea 多看了一次对手的结果，不能据此排列模型优劣。用户要求所有模型从同一原图出发，比较改看 5.24。

**试作口径**　用户保留原 M_Pixel，否决融合。两款 Krea 2 Turbo LoRA 各自单独加载，统一 1024 方图、同组提示和种子，触发词分别为 `pixelart-sideview` 与 `pixel art`。先看纯文字全身角色，保留原图，按 8 倍网格取样后统一人物高 92 格，与原 M 脚底对齐看黑底、浅底和原大。先看单眼回眸、发髻与蓝围巾、前臂留白、低刀和放松的重心，再看刀鞘与靴子能否从暗底读出。首轮不手修、不拼接、不叠第二款角色 LoRA。原 M 是图生图选稿，作为审美参照。新图是否比原 M 好留给用户判断。

**运行条件**　RTX 5060 Ti 16 GB，ComfyUI 0.50.0，按[官方文生图模板](https://raw.githubusercontent.com/Comfy-Org/workflow_templates/main/templates/image_krea2_turbo_t2i.json)使用 [Krea 2 Turbo INT8 ConvRot、Qwen3-VL 4B FP8 和 Qwen Image VAE](https://huggingface.co/Comfy-Org/Krea-2/tree/main)。三件底模组件和两款适配器均按发布文件比对完整 SHA-256。每次一张，适配器强度 1，Euler / simple，8 步，CFG 1。文生图用 2761、3621、4106。另加同参考图对照，将原 M 去底母图等比缩到高 736，置于 1024 方形灰底，通过 VAE 编码作初始图。两款各用 2761 / 0.58 和 3621 / 0.72。种子和去噪同时变化，只横向比较相同条件。

**兼容性**　Side-view 挂载 256 层。[Envy 发布文件](https://huggingface.co/e-n-v-y/Krea-2-Pixel-Art/blob/main/k2-pixel128.safetensors)原样加载时挂载 120 层，但日志显示全部 120 个 `.magnitude` 字段被跳过。原样组仅用于诊断。按 [AI Toolkit 的 DoRA 输出轴](https://github.com/ostris/ai-toolkit/blob/0ac1c820c2c52ee21a0244e5e17569b06ad0b92d/toolkit/models/DoRA.py)和本机 ComfyUI `comfy/lora.py`、`comfy/weight_adapter/base.py` 另存兼容副本，将 `.magnitude [out]` 映射到 `.dora_scale [out,1]`，张量数据逐字节相同，源文件不动。ComfyUI 此路径按原权重行范数归一化，训练端按加入低秩更新后的行范数归一化，不能承诺与训练端逐值相同。

**文生图观察**　[六张原始构图](../../.local/hd-pixel/egret/krea2/text-candidates.png) · [同种子 2761 的 92 格对照](../../.local/hd-pixel/egret/krea2/text-92.png) · [Envy 导入方式对照](../../.local/hd-pixel/egret/krea2/envy-diagnostic.png)。兼容副本运行时未再出现上述字段警告，三个种子的画面细节均有变化。以副本结果参加比较。Side-view 的人物修长，白发小髻、低刀和左飘蓝巾都出现了，但两腿大多重叠，前臂贴身，像正侧身执勤。4106 的靴子间露出一线底色。Envy 的单眼、握柄和两腿更容易分辨，头更大，围巾三张均向右。六张刀尖都比握刀手低。单独用文字时，两款都没保住原 M 的斜向刀势与松弛站姿。这一判断只限这组角色描述和种子。

**取格**　每块 8×8 取各通道中位数，留存 128 方格、去底裁切原格和 92 格透明稿。直接最近邻缩放会在部分样本中造成断点。新图改为按像素实际覆盖面积重采样，覆盖 45% 及以上视作前景，按主色 52%、均色 48% 混合，单图最多 52 色、无抖动、二值透明。保留 M 原有的 83×92、49 色像素。并排放大时统一用最近邻。

**同参考图观察**　[交互审稿页](../../.local/hd-pixel/egret/krea2/compare.html) · [两款各两张母图预览](../../.local/hd-pixel/egret/krea2/guide-candidates.png) · [2761 同高](../../.local/hd-pixel/egret/krea2/compare.png) · [3621 同高](../../.local/hd-pixel/egret/krea2/guide-3621-92.png)。2761 组均保住向左的刀尖上挑、蓝巾和分开的双腿。Side-view 的红鞘更清楚，肩胸却转得偏正，青色短裤变为白色外摆。Envy 的眼睛、发髻和前臂留白更接近原 M，青裤有大块变白，右侧刀鞘看不清。3621 组里 Side-view 的手臂更贴腰，Envy 转向了右侧。没有关闭适配器的同引导对照，不能将站姿改善归功于适配器。原 M 来自上轮选稿，三栏用于选画风，不作通用模型排名。

**建议与待定**　保留原 M 作为白鹭基准。原稿在 92 格仍能分清回头、肩背转折、青色短裤、手与刀柄，左右轮廓也更舒展。两张新稿中优先看 Envy 的 `guide-2761`。下一步由用户决定是否更换基准。待造型确定，再单独测试同角色换动作。没有替换原稿、制作动作或接入游戏。

**核验**　[运行索引](../../.local/hd-pixel/egret/krea2/runs.json)收录 6 张正式文生图、4 张同参考图、3 张 Envy 原样导入诊断图，另存引导输入。核对 13 份 PNG 的内嵌参数、工作流、文件哈希和 39 张派生图。5 对工作流除触发词、适配器文件及输出名外条件一致。原 M 透明稿、母图及工作流哈希均未变。6 张审稿板的 43 个图块与对应来源一致。Edge 实测 5 组条件 × 3 种视图、3 种底色和 35 个本地链接，检查了宽屏与窄屏布局。此次在本机单张从提交到取回约 75 至 118 秒，含不同程度的模型装卸。

**轮廓限制**　[默认审计结果](../../.local/hd-pixel/egret/krea2/pixel-audit.json)保留原 M 和 10 张候选的 `pixel:audit --check-specks --json` 输出。11 张均为 92 格高、二值透明、单一八连通主体，均未通过默认轮廓检查。凸点、细线、凹口依次为原 M 5、2、7，Side-view 引导 2761 为 11、4、11，Envy 引导 2761 为 7、1、9。另查四面包围的透明单格，Side-view 两张引导稿分别有 1、2 处，Envy 文生图 3621 有 2 处。保留原始结果供审美判断，未放宽检查或逐格修稿。

**授权边界**　[Side-view / molbal](https://civitai.com/api/v1/models/2988089) 和 [Envy 128 / _Envy_](https://civitai.com/api/v1/models/2942217) 对应条目都将 `Image` 列入 `allowCommercialUse`。仍需满足 5.22 的 Krea 社区条款。原 M 的上游参考 GIF 发行授权未核实，沿用该图的试验仅限本机评估。

### 5.24 白鹭同源模型对照

**用户修正**　所有组合用同一原图，不用 M_Pixel 成图作引导。对照输入取自用户偏好的 `turn-2761` 工作流 `LoadImage`，与 [A 白底稿](../../.local/hd-pixel/egret/civitai/guide-A-640x704.png) 逐字节相同，640×704，SHA-256 `ff11cf04b27b10894a62c3c9aef2bbb9d284396ac3b620469847b43eb3cf171f`。A 是 5.17 中的 FLUX.2 角色稿，已包含造型与姿势。这次判断谁更适合把这张 A 画成白鹭，不推及其他画风、随机成功率或动作一致性。原 GIF 的权利边界仍见 5.20。

**固定分组**　种子 2761、3621 均跑以下八种组合。MeinaMix V11 单用和加 M_Pixel v3.0（0.58），Krea 2 Turbo 与 RAW 各自单用、配 Side-view、配 Envy 128 幅值兼容副本（两款分别 1.0）。不跨架构加载适配器。每组首遍去噪参数 0.53。M 两路保留原采样设置和高清修复 1.5 倍、0.4，2761 复用上次核对过 PNG 内嵌工作流和输入哈希的两张母图。Krea 读取同一文件后等比缩放、补白至 1024 方图，六路共用含两个触发词的完整提示，控制组也保留相同文字。白发小髻、单只琥珀眼、蓝巾、白衣青腰带、深色短裤与低刀方向沿用原需求。跨底模的提示写法、分辨率、采样和噪声日程有差异，比较完整出图流程。同一种子不等于不同架构上使用完全相同的噪声。

**新模型适用范围**　[Krea 2 推理说明](https://github.com/krea-ai/krea-2#usage)和[官方引导公式](https://github.com/krea-ai/krea-2/blob/main/sampling.py)中 `cond + guidance × (cond − uncond)` 对应 ComfyUI 的 `CFG = guidance + 1`。Turbo 用 8 步、CFG 1，RAW 用 52 步、CFG 4.5。均选 Comfy-Org 的 INT8 ConvRot。[FLUX 3 Image Klein](https://docs.bfl.ai/flux_3/flux3_image_klein) 支持图像编辑，本机无三代权重，[官方 Hugging Face](https://huggingface.co/black-forest-labs/flux-3-image-klein-comfy) 请求返回 401，另一[官方 ModelScope 入口](https://www.modelscope.cn/models/black-forest-labs/flux-3-image-klein-comfy)也需访问许可。未替用户接受条款。缺测不计名次。[azygod/pixelart-50m](https://huggingface.co/azygod/pixelart-50m) 官方仅支持 32×32 RGBA 图标文生图，另作同源加噪起步的非官方小图实验，不放大假充 92 格候选。

**32 格独立实验**　[实图](../../.local/hd-pixel/egret/same-source/pixelart-50m/compare.png) · [参数与哈希](../../.local/hd-pixel/egret/same-source/pixelart-50m/settings.json)。使用发布的 49.8M 权重和 [CLIP ViT-B/32](https://huggingface.co/openai/clip-vit-base-patch32) 文本编码器，均经 SHA-256 校验。原生文生图按[作者采样代码](https://huggingface.co/azygod/pixelart-50m/blob/main/pixelart/model.py)用 30 步 Heun、CFG 4、区间 0 至 0.75，两个种子都得到正面小图标。另将同一张 A 去底、等比补边缩到 32 方格，按流匹配公式从 `(1−t)A + tε` 积分至零，试 0.15、0.30、0.53，仍用相同的 30 步和各自种子。这是自选采样实验，没有模型提供的参考图编码器，t 不能与其他模型的去噪值直接类比。

**预处理影响**　[首轮保留的黑色透明区实验](../../.local/hd-pixel/egret/same-source/pixelart-50m/black-matte.png)出现大量黑线。两张官方文生图输出在量化前，透明区的 RGB 均值在模型的 `[-1,1]` 范围内接近 0。将透明区从黑色对应的 −1 改成 0，保留可见像素后，大片杂线消失。0.15、0.30 时四张主体的可见格数都与输入同为 177，眼神和握刀手难分。0.53 时两张的刀刃都断开。结论限于白鹭的小图试验，可用它试背包图标，暂不选作全身角色底模。

**审稿口径**　按同一算法从每张母图估计前景外接框，保留自身底色，区域主色 52% 和均色 48% 混合，缩至人物高 92 格、最多 52 色，按脚底线对齐。母图不改动。自动去白底会吃掉白发和浅色衣片，故屏幕对照使用统一新取样的白底图，原 M 旧透明稿仅留档。检查构图、悬浮色块与取样损失时切到完整母图。此处不据透明精灵的轮廓审计评判白底图。

**同源实测结论**　[2761 全组](../../.local/hd-pixel/egret/same-source/matrix-2761.png) · [3621 全组](../../.local/hd-pixel/egret/same-source/matrix-3621.png) · [交互盲看页](../../.local/hd-pixel/egret/same-source/compare.html) · [运行索引](../../.local/hd-pixel/egret/same-source/runs.json)。原版 M_Pixel 仍是这张 A 稿在 92 格下最完整的结果。蓝巾、青色短裤、前臂留白、回头轮廓和刀鞘关系最稳定，两个种子也都能读出。它继续作为白鹭基准。

在新模型中，**Krea 2 Turbo 单用**是本次最平衡的选择。两枚种子都保住白发、红发带、低刀、红鞘和背身角度，8 步出图约 79 至 105 秒。Side-view 和 Envy 128 改变了轮廓和服装细节，却没有稳定地超过 Turbo 单用。Side-view 的刀身深色断点较多，Envy 的头部略大。两款适配器都退出首选。

Krea 2 RAW 的母图细节更多，2761 的脸、发髻、护手和肩背关系清晰，适合需要继续人工精修的高分辨率母稿。它在 92 格下刀刃更浅，边缘细碎色点更多，单张约 477 至 536 秒。此次静帧交付仍选 Turbo，而不是 RAW。

**FLUX 3 Klein 没有参加排名**　官方 ComfyUI 权重仓库和 ModelScope 入口都要求访问许可。本机没有三代权重或有效会话，Hugging Face 请求返回 401。未用已有的 FLUX.2 Klein 冒充三代，也没有替用户接受许可。下一次要测它，需要用户先在官方页面取得可下载权限，再用同一 A 稿接入专用图像编辑工作流。

**pixelart-50m 不适合作为白鹭全身模型**　它按官方设计输出 32×32、单个居中图标，纯文字实验生成正面小图标。同源加噪在 0.15 与 0.30 还能保留轮廓，但眼睛和握刀手无法读取，0.53 已出现断刀。它可以保留为背包、药水和装备图标候选，不进入白鹭角色排名。

**验证结果**　16 个同源工作流、16 张母图、17 张统一 92 格图和 6 张对照板通过哈希与参数回读。输入 A、原 M 母图和原工作流没有变化。Edge 实测交互页的双种子、母图、同高放大、92 格原大、盲看揭晓、54 个链接和窄屏布局。默认 `pixel:audit --check-specks --json` 对 17 张统一图通过 10 张。MeinaMix 无 LoRA 的 2761 有 44 个 `SURFACE_SPECKS`，RAW 六张均有该项，未通过改图隐藏问题。其余 M_Pixel、Turbo 和 Turbo 两款适配器组通过。服务已停止，模型与运行索引保留在本机。

**最终选型**　白鹭继续使用原版 M_Pixel。若必须从新模型起步，选 Krea 2 Turbo 单用。RAW 留作高分辨率母图研究，Side-view 和 Envy 128 不进入首选，FLUX 3 Klein 等待授权，pixelart-50m 转向道具图标。

### 5.25 黄昏港口背景同源对照

**比较对象**　用户要看 M_Pixel v3.0、Krea 2 Turbo 和 MeinaMix + M_Pixel 的同一张背景。5.24 中的「原版 M」已经是 MeinaMix V11 加 `pixel_f2.safetensors`。M_Pixel v3.0 是 LoRA，无法独立出图。为让第一、三张有可解释的差异，第一张选 [AOM3A1B](https://huggingface.co/WarriorMama777/OrangeMixs/blob/ec9df50045e9687fd7ea8116db84c4ad5c4a4358/Models/AbyssOrangeMix3/AOM3A1B_orangemixs.safetensors) 作为底模。发布文件的 SHA-256 `5493a0ec491f5961dbdc1c861404088a6ae9bd4007f6a3a7c5dee8789cdc1361` 与 M_Pixel 训练元数据 `ss_new_sd_model_hash` 完全相同。第二张 Krea 2 Turbo 单用，第三张沿用 MeinaMix V11。两组 M_Pixel 权重均为 0.58。仅本地研究，沿用 5.20 和 5.24 的来源记录，[OrangeMixs 发布页](https://huggingface.co/WarriorMama777/OrangeMixs#licence)另列 CreativeML OpenRAIL-M 和上游来源声明。

**试验设定**　复用 5.4 的 [1280×720 港口母图](../../.local/hd-pixel/harbor/harbor-concept.png)，SHA-256 `30758eace3d9bcd62792ab0e19ceb3f0c50c77bb748c67980fe545c198b1b495`。三路直接读取同一文件，固定正向提示、种子 2761 和首遍去噪 0.66。两组 M 仅更换底模，首遍 896×504、DPM++ 2M Karras、24 步、CFG 6.5，放至 1280×720 后以去噪 0.4 再采 12 步。Turbo 直接在 1280×720 用 Euler、simple、8 步、CFG 1。保留原图、工作流，再用相同方式缩至港口预览的 640×360，观察钟楼表盘、左侧灯笼、中间水面与远山。跨架构只比较各自流程在这个镜头的结果。

**同源结果**　[三张全景与钟楼局部](../../.local/hd-pixel/harbor/background-comparison/compare.png) · [含底稿的四图板](../../.local/hd-pixel/harbor/background-comparison/with-source.png) · [工作流、提示和权重索引](../../.local/hd-pixel/harbor/background-comparison/runs.json)。底稿由 FLUX.2 Klein 4B 生成。两张 M 各用对应底模内置的 VAE。三张预览均经 `forge_hd_pixel.py` 用 Lanczos 缩至 640×360，不抠色、不吸附色板、不修图。局部为母图从 (786, 16) 起截取的 260×360 区域。

| 组合及母图 | 这张图保留和改变了什么 |
| --- | --- |
| [A · AOM3A1B + M_Pixel](../../.local/hd-pixel/harbor/background-comparison/aom-m.png) | 水面开阔、远山层次柔和，商船靠左。暮色偏灰，塔楼缺表盘，右侧檐下有紫黑色块。 |
| [B · Krea 2 Turbo](../../.local/hd-pixel/harbor/background-comparison/turbo.png) | 右塔两个朝向都有表盘，远处梯田、帆船、中央落日和倒影清楚。左侧灯笼移到近景，体量明显增大。 |
| [C · MeinaMix V11 + M_Pixel](../../.local/hd-pixel/harbor/background-comparison/meina-m.png) | 暗屋檐、橙色长云和蓝绿水面反差最强。太阳挪到右上角，表盘消失，近处两条船与远处的塔改变了水道轮廓。 |

**单变量复核**　两套底模内置 VAE 的张量哈希不同。[A 改用 C 的 VAE](../../.local/hd-pixel/harbor/background-comparison/aom-shared-vae.png) 单独留档，不替换主对照。两遍编码、解码都换用 MeinaMix V11 的 VAE，扩散模型、文本编码器仍取自 AOM3A1B。晚霞和水面的橙青色恢复，檐下紫黑块消失，船货和楼阁也发生变化，仍无表盘。灰色观感不能单归因于 M_Pixel 或 AOM3A1B 的画风。

**判断与边界**　保留原稿港口地标和中央视线时，制作者首选 B。偏重深色剪影和暖色晚霞时可选 C。只看了一个镜头、一个种子，这一判断不改变白鹭角色的选型。未接入游戏或取得用户定稿。实装前再按项目色板、角色位置和光照复验。

**核验**　[ModelScope 镜像](https://www.modelscope.cn/models/TheKernelZ/abyssorangemix3AOM3_aom3a1b)与发布权重及训练记录的完整 SHA-256 一致。核对了 6 个权重、原稿与实际输入、4 条流程的 PNG 内嵌参数和 2 张板共 10 处无损贴图。主对照三张 640×360 原色预览的 [场景审计](../../.local/hd-pixel/harbor/background-comparison/pixel-audit.json) 均超 256 色。A 局部对比度中位数 0.101，低于 0.110。B 与 C 高饱和亮区分别占 5.80% 和 6.02%，高于 0.50%。保留原始观感供选图，三张均未达到项目像素场景入库要求。

### 5.26 人物与场景跨题材对照

**用户方向**　增加不同游戏人物和背景的样本，用 Krea 2 Turbo 比较多种底模搭配 M_Pixel v3.0。允许放开 MeinaMix V11。此次选择不纳入 MeinaMix，也不把 5.24 的白鹭或 5.25 的港口结论外推到新题材。

**制作者试验设定**　FLUX.2 Klein 4B 独立绘制三位角色、三处场景，固定每行唯一原稿。晴空机修师与云上海港看扳手开口、飞空艇和日光下的远近层次。霜岭守卫与雪线哨堡看厚重体型、双端斧、石桥和暖色门洞。提灯猫使与月下鸟居看猫脸、尾尖、灯笼提杆及暗部水面。每张原稿派生四张图，保留全部结果。每题使用一个种子，观察跨题材表现，不据此估算多次抽样成功率。

**候选路线**　Krea 2 Turbo 单用。三条 M_Pixel 路线分别选训练底模 [AOM3A1B](https://huggingface.co/WarriorMama777/OrangeMixs)、插画底模 [DreamShaper 8](https://civitai.com/models/4384?modelVersionId=128713) 和动漫底模 [Counterfeit 2.5](https://huggingface.co/gsdf/Counterfeit-V2.5)。沿用 5.20 的 M_Pixel v3.0 和 5.24 的 Turbo 权重。考虑到 5.25 的偏色，三条 M 路线统一在编码和解码时用同一个 [Stability AI ft-MSE VAE](https://huggingface.co/stabilityai/sd-vae-ft-mse-original)，LoRA 模型和文本端权重均为 0.58。模型发布页分别列出授权，DreamShaper [作者仓库](https://huggingface.co/Lykon/DreamShaper)标为 `other`，Counterfeit 标为 CreativeML OpenRAIL-M，ft-MSE 标为 MIT。仅本地选型，未作商用许可判断。

**比较方法**　同题同文件、同正向提示、种子 2761。人物首遍去噪 0.53，场景 0.60。Turbo 直接按原稿尺寸用 Euler、simple、8 步、CFG 1。M 路线用 DPM++ 2M Karras、24 步、CFG 6.5，人物 672×768、场景 896×504，放至 896×1024 和 1280×720 后再采 12 步、去噪 0.4。三条 M 路线之间仅替换底模和保存名。跨架构比较的是完整流程，模型的噪声日程和提示编码有差异。

**看图入口**　[四种画法 · 三处旅途](../../.local/hd-pixel/roster-landscapes/compare.html) 支持盲看、揭晓、展开底稿、查看母图和工作流。进入「同屏试放」后，可以固定人物切换四张背景或固定背景更换四个人物。画面均为本地静态试放，未接入游戏。固定列序为 A · Krea 2 Turbo，B · AOM3A1B，C · DreamShaper 8，D · Counterfeit 2.5，后三列均加 M_Pixel v3.0。

[人物与底稿](../../.local/hd-pixel/roster-landscapes/characters.png) · [场景总览](../../.local/hd-pixel/roster-landscapes/landscapes.png) · [同路线试放](../../.local/hd-pixel/roster-landscapes/stages.png) · [固定背景换人物](../../.local/hd-pixel/roster-landscapes/fixed-background.png) · [参数、SHA-256 和输入文件名](../../.local/hd-pixel/roster-landscapes/runs.json)

**审稿口径**　白底人物沿用 5.24 的等高 92 格、最多 52 色取样。背景沿用 5.25 的 640×360 原色缩图。另对母图提取连通前景并保留轮廓包围的浅色区，生成仅用于试放的透明层。机修师、守卫、猫使分别取 76、88、56 格高，按每张背景的实际落脚位置调整。固定同一背景时，各列人物的中心横坐标和脚底线相同。自动去底、独立取色和静态站位有误差，不用于判定实机光照、动画或可通行性。底稿自带的双端斧、雪堡右下伪字分别作为形体和瑕疵参照。

| 题材与独立四图板 | 人物观察 | 背景观察 |
| --- | --- | --- |
| [云上海港](../../.local/hd-pixel/roster-landscapes/landscape-dock.png) · [试放](../../.local/hd-pixel/roster-landscapes/stage-dock.png) | A 保住护目镜、红围巾和开口扳手。B、C 的工具接近细棒，D 保住了金属工具轮廓，三者都丢了护目镜。 | A 能读出红条飞艇、浮岛、机库与吊机，中景增加几处小剪影。B 平台中央开阔。C 物体质感强，飞艇接近热气球。D 多出中间的门架。 |
| [雪线哨堡](../../.local/hd-pixel/roster-landscapes/landscape-pass.png) · [试放](../../.local/hd-pixel/roster-landscapes/stage-pass.png) | C 的脸、握斧手和红靴容易辨识。D 的胸甲、护手和双端斧形体清楚。A 肩甲暖色丰富，腰间细节偏密。 | B 桥面平直、山谷留白大，适合突出守卫。A 的暖门、城垛和雪峰细节更强。C 积雪与石块丰富，容易和重甲争夺视线。D 在门前多出高杆。 |
| [月下鸟居](../../.local/hd-pixel/roster-landscapes/landscape-shrine.png) · [试放](../../.local/hd-pixel/roster-landscapes/stage-shrine.png) | A 保住猫脸、斜挎包和提灯姿势。B 的围巾与绿衣对比鲜明，C 眼睛变绿，D 脸部更拟人。 | A 保留横向石路与灯笼。B 有鲜明的水面倒影，石路只剩落脚石。C 的门和岸边趋向写实，D 多了水中石柱和细杆。 |

**制作者建议**　需要读出职业、道具和场景地标时优先 A。重甲角色先看 C、D，横向雪桥先看 B。在固定 B 的雪桥上比较过四人，C 的深红靴和暖色脸部更突出，D 的铁靴、胸甲和护手统一。若以这三张稿为依据，云港和月下优先 A 同路线，雪堡优先尝试 C 人物配 B 背景。没有要求统一底模，也未认定任何组合已经定稿。

**来源与验收**　新增权重来自 [DreamShaper 镜像](https://modelscope.cn/models/digiplay/DreamShaper_8)、[Counterfeit 镜像](https://modelscope.cn/models/AI-ModelScope/Counterfeit-V2.5) 和 [VAE 镜像](https://modelscope.cn/models/stabilityai/sd-vae-ft-mse-original)，完整哈希分别与作者发布记录一致。记录 11 个权重文件，6 张底稿、24 张候选和 18 张首遍图均已核对内嵌工作流，10 张板的 75 处裁块与来源相符。Edge 实测 42 组视图与混搭、100 条本地链接、乱序揭晓、站位微调和窄屏布局，未观察到加载或脚本错误。[像素审计](../../.local/hd-pixel/roster-landscapes/pixel-audit.json) 中 12 张候选人物白底缩图均通过细点检查。12 张背景均超过 256 色，部分还出现大平区、局部低对比、过亮或暗块提示。保留原色便于选图，入库前仍需统一色板和实机同屏复验。

### 5.27 晴空机修师动作试制

**用户复核**　用户更喜欢 Turbo 原图，指出修整后的头与身体衔接、手部均不自然。停止沿用分层拼接、头部角度替换和 63 色缩图。下方修整版仅保留为试验记录。当前方案直接播放四张原画表里的 44 个姿势，仅裁切、按整帧平移对齐和定时。透明版独立处理白底，不能以像素审计结果代替人体结构和连续动作的视觉判断。

**当前入口**　[原图直接播放](../../.local/hd-pixel/pilot-motion/original/index.html) · [全彩四联动图](../../.local/hd-pixel/pilot-motion/original/actions.png) · [云港原速视频](../../.local/hd-pixel/pilot-motion/original/harbor.mp4) · [原画动作包](../../.local/hd-pixel/pilot-motion/original/mechanic-original.zip) · [裁框、位移与时长](../../.local/hd-pixel/pilot-motion/original/frames.json)

直接沿用原生成顺序和四组时长。播放器默认从四张原图读取裁块，支持按相同进度切换白底、透明深底和云港。单帧 352×304，脚底锚点 (160, 288)。触地时仅平移整帧对齐靴底，挥击第 7 帧跨格的扳手取全。透明帧保留全部 RGB，只增加透明度。四联预览让短动作在末帧稍停以便同屏循环，单组 APNG 和播放器采用每帧原时长。保留原图中多扳手、工具消失及换手的现象，深色底上部分轮廓可见细白边。后续如需处理工具，先保留当前版作对照，用户未要求重画或接入游戏。

**原画验证**　[验收数据](../../.local/hd-pixel/pilot-motion/original/review.json) 中 44 帧裁块共 1,468,041 个像素，白底与透明版 RGB 逐像素对照原表相同。8 段 APNG 解码结果、时长与单帧相符。Edge 原速观察到连播的 52 个时序位置及回环，含首尾待机，另测逐帧 44 个姿势、三种背景、四分之一速与 375 像素窄屏，未见脚本或资源错误。云港视频解码 528 帧，抽核 77 个画面。ZIP 共 116 个文件，CRC 通过。

#### 历史试制 · 修整版已停用

用户更喜欢 Krea 2 Turbo 的整体效果，希望试一套人物动作。制作者选择 5.26 的机修师与云港，面向右侧，试做待机、跑步、跳跃和挥扳手。保留护目镜、红围巾、单把开口扳手和同一持械手。先按支撑脚、肩肘与握点绘制动作，再用 Turbo 图生图对照，检查在原速下的接缝与动作连续性。仅做本地样片，无游戏接入或战斗判定。

[连播与原帧对照](../../.local/hd-pixel/pilot-motion/index.html) · [原速视频](../../.local/hd-pixel/pilot-motion/dock.mp4) · [四联动图](../../.local/hd-pixel/pilot-motion/actions.gif) · [接缝帧表](../../.local/hd-pixel/pilot-motion/seams.png) · [整包](../../.local/hd-pixel/pilot-motion/mechanic-motion.zip)

| 动作 | 帧数 | 时长 | 观察位置 |
| --- | ---: | ---: | --- |
| [待机](../../.local/hd-pixel/pilot-motion/turbo/idle.png) | 8 | 1.28 秒 | 双脚固定，围巾回摆，第 6 帧闭眼。 |
| [奔跑](../../.local/hd-pixel/pilot-motion/turbo/run.png) | 12 | 0.60 秒 | 每帧前进 9 格，第 6、12 帧腾空。按身高约 1.7 米、站姿高 107 格估算为 2.86 米/秒。 |
| [跳跃](../../.local/hd-pixel/pilot-motion/turbo/jump.png) | 12 | 1.14 秒 | 第 3 帧蹬地，4 至 8 帧腾空 0.60 秒。预览单独沿抛物线横移 48 格、最高抬升 43 格。第 9 帧触地，第 10 帧压低。 |
| [挥扳手](../../.local/hd-pixel/pilot-motion/turbo/strike.png) | 12 | 0.98 秒 | 第 4 帧停顿蓄力，第 5 帧过顶，第 7 帧向前挥出，第 9 帧压腕后回收。 |

**直出与修整的区别**　四张输入表使用上一轮 Turbo 机修师头部、外套与扳手，分层绘制四肢，按脚踝解算膝盖。每组单独用 Turbo 图生图，种子 2761，Euler、simple、8 步、CFG 1，待机去噪 0.34，其余 0.385。能保留蹬地、提膝、过顶和压腕的大姿势。跑步第 1、2 帧和跳跃第 10 帧出现第二把扳手，跑步第 5 帧工具消失，挥击第 7 帧扳手伸过格线 8 像素。审片页按连通轮廓取原帧。整张重绘直接切格不适合这套动作。

**采用的办法**　按原稿姿势固定外轮廓、脸、手和工具，在服装与靴子内部按颜色匹配叠入重绘明暗。六个头部角度分别校正瞳孔与镜片，保留闭眼。统一为 63 个可见色，用 codixel 清理轮廓。建议把大幅姿势和道具握点留给动作稿，Turbo 用于静态设定和局部细化。这轮仅有一个人物、一个方向和一组参数，后续选型先评估是否喜欢修整版的动势与脸部细节。

**资产与边界**　[图集](../../.local/hd-pixel/pilot-motion/mechanic.png) 每格 160×144，左上原点，脚底锚点 (72, 140)。按[动作数据](../../.local/hd-pixel/pilot-motion/mechanic.json)读取各行有效帧、毫秒时长、握点与钳口。位移和脚影仅在预览中绘制。原速场景在木板上从 x=226 移到 382，脚底 y=298，整段 5.28 秒，末尾切回起点。四联 GIF 适配 1.20 秒同屏循环，待机略加速，跳跃与挥击在结尾多停一拍。场景没有可控角色、碰撞或伤害，尚未验证操作手感及商用许可。[来源与工作流](../../.local/hd-pixel/pilot-motion/asset-provenance.json)

**验收**　[四条像素审计](../../.local/hd-pixel/pilot-motion/pixel-audit.json) 均通过，含细点、待机循环，待机最大相邻帧变化率 4.02%。[导出与播放复核](../../.local/hd-pixel/pilot-motion/review.json) 核对 44 个透明帧与图集、单行图逐像素一致，四周留边、单一连通前景、握点及落脚检查通过。Edge 原速连播、44 帧切换、四分之一速、375 像素宽显示和 58 条本地链接通过。两张 GIF 可完整解码，视频解码 528 帧，核对 77 个画面采样。压缩包 81 个文件通过 CRC 检查。

### 5.28 原画角色的连续动作选型

**目标与决定**　用户认可 Turbo 原画，觉得动画观感弱，要求先核实候选年代，避免沿用几年前的方案。沿用 5.27 的原画播放版作基准。以本地 RTX 5060 Ti 16 GB、ComfyUI 0.50.0 为首选环境。2026-12-27 更新。建议优先看 2026 年下半年发布的动作权重，区分专用新模型、沿用旧底模的适配器和工具更新。此时间窗口是选型建议。用户选择先试 H3 + H3Anim，结果见 5.29。其余候选尚未试跑，未上传素材，未定稿或确认商用许可。

**把画面和时序分开查**　[Krea 官方](https://github.com/krea-ai/krea-2)将 Krea 2 定位为图像生成模型。上一轮制作者先设计步幅、肩肘角度与挥击轨迹，把 12 个姿势排成一张图，再由 Turbo 图生图。模型能看见同一张图上的角色和服装，但这条工作流没有输入帧间时长、支撑脚或持械手约束。给所有格子写同一个提示或用同一种子，无法保证工具轨迹和接触关系。

- [跑步底稿](../../.local/hd-pixel/pilot-motion/source/run.png)与[重绘表](../../.local/hd-pixel/pilot-motion/turbo/run.png)对照，第 1 帧由一把扳手变两把，第 5 帧手上工具消失。第 6 帧又出现在身后。原图已有该问题，颜色与导出检查无法发现它。
- [挥击表](../../.local/hd-pixel/pilot-motion/turbo/strike.png)里第 6 帧工具仍高举，第 7 帧手臂接近水平伸直。[播放表](../../.local/hd-pixel/pilot-motion/original/frames.json)第 6 帧只停 40 毫秒。留白能加快挥击，但此处工具、脸和身体同时移位，可能让人看不清力从哪来。另有 0.60 秒跑一周期后立即起跳的编排，独立跑步循环更适合看接缝。以上是制作者对观感的推断，不能把所有问题归于 Turbo。
- 上轮停用的头部替换、手臂拼接和压色损失了整个人体的协调。保持整个人物原画，观察手与肩、腰与支撑脚的相对位置。增加帧数、反复重绘整表和全段自动补帧都不能决定哪只手该握住工具。

**动作模型与发布时间**　按实际可用的模型权重和功能区分日期。论文录用、仓库活跃时间、文档或展示页更新时间另计。原先按显存门槛排在第一批的 Wan2.2 5B 和 VACE 1.3B 退到历史对照，避免为两个 2025 年方案先搭环境。

| 候选 | 可核实的时间 | 对本项目的意义 |
| --- | --- | --- |
| [Wan-Animate-2](https://github.com/Wan-Video/Wan-Animate-2) | 2026-08-07 发布基础版、蒸馏版与推理代码。[上一代 Wan2.2-Animate](https://github.com/Wan-Video/Wan2.2#-latest-news) 为 2025-09-19 | 有侧面表演视频时优先。官方权重名带 `Wan2.2-Animate-2-14B`，注意第二个 `-2`。新模型直接接收驱动视频，省去人体骨架预处理。[ComfyUI 工作流](https://docs.comfy.org/tutorials/video/wan/wan-animate-2) |
| [MiniMax H3 视频版](https://www.minimax.io/blog/minimax-h3) | 2026-07-31 发布，[08-03 开放权重](https://www.minimax.io/news/minimax-h3-open-source)，[11-26 介绍 H3 家族](https://www.minimax.io/blog/minimax-h3-family) | 只有一张全身图时优先看 H3 图生视频。11 月家族公告包含 Highspeed、Lite 等型号，不能把基础版的发布时间改算到 11 月。 |
| [SCAIL-2](https://github.com/zai-org/SCAIL-2) | 2026-06-09 权重与推理代码，06-13 多参考推理，07-15 换人补光 LoRA，08-06 训练代码，12-20 数据集 | [基于 Wan2.1](https://docs.comfy.org/tutorials/video/zai/scail2) 的专用模型。多参考动作迁移备选。AAAI 2027 是会议届次，12 月更新未发布新动作权重。 |
| [Krea 2 Turbo](https://www.krea.ai/blog/krea-2-turbo) | 2026-06-03 博文，[06-04 产品日志、06-23 放出权重](https://www.krea.ai/docs/changelog) | 保留已认可的静帧，仅作角色母图。 |
| [Wan2.2 TI2V 5B 和 I2V A14B](https://github.com/Wan-Video/Wan2.2#-latest-news) | 2025-07-28 公开权重 | [5B 的 ComfyUI 卸载方案](https://docs.comfy.org/tutorials/video/wan/wan2_2)显存要求较低。A14B 是两款精灵 LoRA 的底模。均退出首选。 |
| [Wan2.1 VACE 1.3B](https://github.com/ali-vilab/VACE#-news) | 2025-03-31 预览，05-14 正式权重，10-17 更新评测数据 | 可用[控制视频与参考图](https://docs.comfy.org/built-in-nodes/WanVaceToVideo)，保留作旧版记录。 |

**适配器与工具**

| 候选 | 可核实的时间和版本 | 取舍 |
| --- | --- | --- |
| [Sint Sprite Motion](https://civitai.com/models/3078912/sint-sprite-motion-game-sprite-animation-cycles-wan-22-i2v) | [Civitai 版本记录](https://civitai.com/api/v1/models/3078912)两份 v1 文件于 2026-12-09 创建，UTC 12-14 17:27 发布，即北京时间 12-15。页面 12-23 更新 | 近期循环 LoRA，底模仍为 2025 年的 Wan2.2 I2V A14B，不能挂在 5B 或 Animate-2 上直接套用。作者提示跑步易碎步、挥击可能缩小，暂不优先。 |
| [FastH3](https://github.com/hao-ai-lab/FastVideo/blob/main/docs/news.md) | 2026-09-15 发布八步 V2，10-06 单卡支持与实验版 Trim，10-21 发布 [Omni 多参考权重](https://huggingface.co/FastVideo/FastVideo-FastH3-Omni-8-Step-V1)。[FastVideo v0.2.5](https://github.com/hao-ai-lab/FastVideo/releases/tag/v0.2.5) 于 12-24 UTC 打包单卡支持等更新 | Omni 可以组合图片和视频参考。其官方配置列出 4090、5090 等设备。Trim 的低显存数字不能套用到 Omni。 |
| [H3Anim](https://github.com/Ercelcan/Comfyui-H3Anim) | [仓库](https://api.github.com/repos/Ercelcan/Comfyui-H3Anim) 2026-11-29 创建和推送 | 本地 ComfyUI 节点，接受首尾图或角色参考，可预览、选帧、去底、导出。单独需要 H3 权重。先看原始片段，保留 Turbo 原色与全身比例。 |
| [pixel-video-sprites](https://github.com/cueqzapper/pixel-video-sprites) | [提交记录](https://api.github.com/repos/cueqzapper/pixel-video-sprites/commits) 2026-10-07 出动画链，10-08 加静帧功能 | 动作使用 Wan2.2 I2V A14B，再以 Krea 做像素重绘。作者用 4090 24 GB。仅借鉴取周期方法。 |
| [Sprite Forge](https://huggingface.co/spaces/multimodalart/sprite-forge/blob/main/README.md) | [提交记录](https://huggingface.co/spaces/multimodalart/sprite-forge/commits/main)与[元数据](https://huggingface.co/api/spaces/multimodalart/sprite-forge)显示 2026-08-17 首版及当日更新 | 基于 H3 的在线工具，借鉴跑姿中段选帧、一次性动作首尾定姿。 |
| [PixelLab](https://www.pixellab.ai/docs/tools/animate-with-skeleton) | 旧骨架工具至少在 [2024-04-24 官方教程](https://www.youtube.com/watch?v=inyHAOkwDlc)已出现。[Skeleton v3 Beta](https://www.pixellab.ai/pixellab-api) 可在 [2026-10-03 接口记录](https://github.com/Shilo/pixellab-pip/blob/main/docs/pixellab/pixellab-skeleton-template-animation-research.md)及 [10-30 实例](https://github.com/gfargo/pixelkiln/blob/main/website/art/pixellab-skeleton/README.md)中核实，未找到官方首发日 | 区分旧插件和新版接口。若允许云端上传，可另评估 v3 的逐帧姿势控制。 |
| [Pixel Animate Adapter](https://huggingface.co/styly-agents/Wan2-2-pixel-animate/commits/main) | 2025-12-10 上传两份权重 | 使用 Wan2.2 I2V A14B。退出首选。 |

**本地可行性证据**　[第三方同显卡实测](https://ai-hardware-zukan.com/wan-animate-2-vram-16gb/)于 2026-09-26 发表，11-04 更新。RTX 5060 Ti 16 GB、96 GB 系统内存、ComfyUI 0.37.1、PyTorch 2.9.1、标准 INT8 + LoRA 六步、CPU 缓存，480×848、81 帧。剔除首次运行后，两种环境各取三次运行的中位耗时，cu128 为 454.6 秒，cu130 为 239.4 秒。原测试用街舞片段，无法据此判定持械效果或本机耗时。[另一台 5080 16 GB 的 FastH3 测试](https://vram16.ullu-egg.com/en/models/minimax-h3-fasth3/)用到约 39–43 GB 系统内存，不能据此推断 Omni 或 H3Anim 在 5060 Ti 上的性能。未更动本机环境。

**建议的两条短对照**

1. **奔跑**。保留 [原画版](../../.local/hd-pixel/pilot-motion/original/index.html) 为对照。只取一张五官清楚、侧面朝右、单手持一把扳手的全身母图，优先评估 H3 图生视频的本地运行条件。用锁定侧视镜头的原地跑短片，从稳定的中段找同一只脚连续两次着地，取中间一整步态，去掉末端重复接触帧。保留左右接地、承重、蹬伸和腾空，目标 8 至 12 个有效姿势。两版同画面尺寸和周期连看三轮，既看原地也看横移时着地脚有没有滑。保留视频原色和完整人物。若持械破坏步态判断，另设一轮扳手扣在腰侧的诊断对照，需单独标明造型差异。
2. **挥击**。先保留第 4 帧蓄力、第 6 帧高举和第 7 帧前伸的意图，试一张向右下方切过的中间姿势，保持总时长和重心方向。另用有权使用的侧面挥工具录像或原创动作参考片，保证握点与钳口路径可见，用 Wan-Animate-2 作对照。不能用一条裸人体骨架推断扳手方向。挥出后看手腕、肩胯和后脚是否共同收势。对满意原画只提出局部返修，若工具错误贯穿多帧就换动作片段，保留原图以便回看。

**选用条件**　先看原速能否一眼读出连续跑和一次有重量的挥击，再慢放看护目镜、头身连接、同一只手握一把工具、前后脚交替、脚底与地面、首尾速度是否连续。比对每种方案的可用帧、返修帧和耗时，不以单张美观或顺滑度单独作结论。未选择新模型作为默认生产工具。

### 5.29 MiniMax H3 与 H3Anim 动作试片

**用户决定**　先试 MiniMax H3 + H3Anim 看效果。当前只做本机试片。沿用上一轮 [Krea 第 7 帧](../../.local/hd-pixel/pilot-motion/original/white/run-07.png)，画面中朝右、单把扳手与支撑腿都可辨。只裁空白、等比放大到 [512 方图](../../.local/hd-pixel/h3-pilot/mechanic-run-pose07.png)。保留完整人物及原色，观察步长、落脚、围巾惯性、扳手与握点。

**试验配置**　独立的本地 ComfyUI 0.50.0 进程只启用 [H3Anim](https://github.com/Ercelcan/Comfyui-H3Anim/tree/d22b8a376db456d385c2b0b1eaf5ccba22f2b69e) 自定义节点，使用原生 H3 图生视频。首轮 [工作流](../../.local/hd-pixel/h3-pilot/stride.workflow.json) 同一姿态作为首尾参考，73 帧，24 fps，8 步，种子 2761。权重取自 [Comfy-Org 打包版](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/7361244d1a5a44bb6d1b3e72b9b2fe3d7bba968e)，使用 [ModelScope 镜像](https://modelscope.cn/models/Comfy-Org/MiniMax-H3)。[H3 社区许可](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE)包含适用地区、公开生成标识与商业使用限制。试片不代表已确认发行许可。

**可看结果**　[对比播放器](../../.local/hd-pixel/h3-pilot/index.html) · [全彩双动作](../../.local/hd-pixel/h3-pilot/actions.png) · [同屏视频](../../.local/hd-pixel/h3-pilot/actions.mp4) · [离线包，含 129 张未选帧原始 PNG](../../.local/hd-pixel/h3-pilot/mechanic-h3anim.zip) · [来源与取帧](../../.local/hd-pixel/h3-pilot/provenance.json)

| 动作 | 模型原片 | H3Anim 透明版 | 本机节点执行耗时 |
| --- | --- | --- | --- |
| 跑步 | [73 帧](../../.local/hd-pixel/h3-pilot/raw.mp4) · [全帧图](../../.local/hd-pixel/h3-pilot/stride-frames.jpg) | [连续第 34–51 帧](../../.local/hd-pixel/h3-pilot/loop.png)，18 帧 0.75 秒 · [图集](../../.local/hd-pixel/h3-pilot/mechanic_run_sheet.png) | 455.0 秒 |
| 挥扳手 | [56 帧](../../.local/hd-pixel/h3-pilot/swing.mp4) · [全帧图](../../.local/hd-pixel/h3-pilot/swing-frames.jpg) | [选取 28 帧](../../.local/hd-pixel/h3-pilot/swing.png)，约 1.17 秒 · [图集](../../.local/hd-pixel/h3-pilot/mechanic_swing_sheet.png) | 529.6 秒 |

**实际设置**　RTX 5060 Ti 16 GB、64 GB 主存、PyTorch 2.11.0+cu128。采用 H3 FL2VA 裁剪版 FP8、Qwen3-VL 32B NVFP4、视频 VAE INT8 和八步 Turbo LoRA。四件共约 41.4 GB，[完整文件 SHA-256](../../.local/hd-pixel/h3-pilot/weights.json) 已核对。两次均 512×512、24 fps、无声。耗时含模型载入、节点采样和原帧写出，各一次，未计下载或离线导出。第二段用[原始定妆图](../../.local/hd-pixel/roster-landscapes/turbo/pilot.png)等比例缩放留出过顶空间，采用[独立的挥击提示及种子 3621](../../.local/hd-pixel/h3-pilot/swing.workflow.json)。两次使用不同母图，不能用来比较母图对运动质量的贡献。

**观察与取舍**　跑步有清楚的承重、腾空、交替伸腿和围巾回弹。H3Anim 按 18 帧寻找循环，原样取连续帧，未混合接缝。扳手随手臂转动时会缩短或改变钳口形状。挥击有上举、压低重心、前劈和收势，模型还画出浅蓝色挥动弧线。原片第 19、40 帧工具很难辨认，部分转腕与手臂有变形。选帧版缩短停顿、跳过两帧，保留原片供复核。两段都只做整帧选取和 H3Anim 去底，未拆件、补绘、重新限色或插帧。浅色弧线在去底后变淡，深底仍可见细边和少量脚下残影。双动作同屏展示将挥击等比放大约 16%，末姿多停 8 帧，单组播放保持各自时长。

**复核范围**　[验收记录](../../.local/hd-pixel/h3-pilot/review.json) 覆盖两段 MP4 共 129 帧解码对照、透明 APNG 与图集共 46 帧逐像素核对、同屏 APNG 36 帧以及视频 144 帧。Edge 原速观察奔跑三轮、挥击一轮，逐个点选 46 帧，检查四分之一速、与旧版同看、白底、深底、云港、375 像素窄屏和 8 个链接。离线包 158 个文件 CRC 通过。当前为美术试片，未接入游戏或验证伤害判定。建议先判断能否接受跑步时的工具形变和挥击节奏，再决定是否将此路线用于更多动作。

### 5.30 机修师像素动画对照

**目标与范围**　用户指出上轮动画缺少像素感，要求试做像素化。5.29 的两段视频以参考图自动匹配风格，H3Anim 去底和选帧保留了连续明暗和半透明边缘。沿用同一组 18 帧跑步和 28 帧挥击，保持 24 fps 和整帧姿态，保留原片供同步对照。原片中扳手的形变属于动作来源。保留 Turbo 的造型和主色关系，不再拆头、拼手或套用已停用的 63 色修整稿。

**本次试验选择**　对照 96×96 和 144×144 两档透明画布。每个动作只设一个固定缩放比例与落脚锚点，两个动作共用从原片材质归纳的色阶。检查眼睛、护目镜、红围巾、钳口、鞋底和弧线，原速与逐帧看过渡，按整数倍最近邻显示。两档尺寸是本轮提案，尚未选定游戏规格。

**查看**　[三版同步播放器](../../.local/hd-pixel/h3-pixel/index.html) · [双动作对照动图](../../.local/hd-pixel/h3-pixel/compare.png) · [同屏视频](../../.local/hd-pixel/h3-pixel/compare.mp4) · [离线包](../../.local/hd-pixel/h3-pixel/mechanic-pixel.zip) · [来源](../../.local/hd-pixel/h3-pixel/provenance.json) · [帧坐标、握点与色阶](../../.local/hd-pixel/h3-pixel/atlas.json)

| 逻辑画布 | 奔跑 18 帧，750 ms | 挥扳手 28 帧，1167 ms | 落脚锚点 |
| --- | --- | --- | --- |
| 96×96 | [透明动画](../../.local/hd-pixel/h3-pixel/run-96.png) · [图集](../../.local/hd-pixel/h3-pixel/run-96-sheet.png) | [透明动画](../../.local/hd-pixel/h3-pixel/swing-96.png) · [图集](../../.local/hd-pixel/h3-pixel/swing-96-sheet.png) | (48, 90) |
| 144×144 | [透明动画](../../.local/hd-pixel/h3-pixel/run-144.png) · [图集](../../.local/hd-pixel/h3-pixel/run-144-sheet.png) | [透明动画](../../.local/hd-pixel/h3-pixel/swing-144.png) · [图集](../../.local/hd-pixel/h3-pixel/swing-144-sheet.png) | (72, 135) |

**实际处理**　从 5.29 的透明选帧按动作固定裁窗，让两段的站姿比例接近。按前景覆盖率采样，保留红围巾、金色外套、铜发、青裤与钢材的配色关系。两档都映射到同一套 [54 色](../../.local/hd-pixel/h3-pixel/palette.png)，取消半透明边缘。逐帧修整眼神、护目镜反光与鞋底，补连挥击第 4、5、13 帧的细柄，按原弧方向整理第 13、14 帧的浅蓝色块。未重新生成、拆件或插帧。三版同看以去底帧为左侧参考，96 格放大 3 倍、144 格放大 2 倍。双动作总览为匹配两次跑步循环延长挥击末姿 8 帧，单项保持各自原速。

**观察与建议**　奔跑可见高度分别为 76–79 和 114–119 格。96 格的围巾和步幅很清楚，脸和扳手开口在转动时易合成一小块。144 格保住更多眼神、镜片反光和工具开口，建议优先看这档。两档仍有源片的扳手长度变化，快速转腕时尤其明显。握点与钳口坐标为试片近似标注，弧线仅保留画面表现。尚未验证游戏镜头、碰撞或发行授权。下一步由用户判断像素密度和造型保真度。

**复核**　[检查记录](../../.local/hd-pixel/h3-pixel/review.json) · [奔跑接缝](../../.local/codixel-previews/h3-pixel/run-144-seams.png) · [挥击收势](../../.local/codixel-previews/h3-pixel/swing-96-seams.png)。四张图集均通过 `npm run pixel:audit` 的细点、动作和相邻帧检查，跑步包含首尾。92 个像素帧均为二值透明、单一连通前景，图集、透明动图和包内独立帧逐像素相符。Edge 对照 46 个时间点共 138 张画布，检查两档整数放大和原寸、跑步三轮、挥击两轮、四分之一速、三种背景与 12 个链接，375 像素窄屏通过本地文件入口切换四种视图。同屏 APNG 36 帧、视频 144 帧及离线包 116 个文件 CRC 通过。

### 5.31 本地像素角色动画工作流与候选模型

**结论与范围**　2026-12-27。用户对两档试片的反馈是「感觉还行」，希望总结流程，了解更新、更好的模型。建议保留[机修师三版对照](../../.local/hd-pixel/h3-pixel/index.html)作为后续比较基准。144 格为制作者建议，96 格保留作粗颗粒对照。仅有一个人物、一个主要朝向、两段动作，未确定全项目规格。图生视频工作流和素材均已保存，像素修整含针对这一人物的逐帧判断，尚无一键复用于任意角色的成品工具。

| 环节 | 实际做法 | 换人物或动作时重新判断 |
| --- | --- | --- |
| 定造型 | 5.26 的机修师以 FLUX.2 Klein 4B 起稿，Krea 2 Turbo 图生图定造型。跑步取 5.27 原画动作表第 7 帧，挥击取全身定妆图。 | 已有可用原画可直接进入动作环节。优先完整人物、清楚的持械手和工具开口，保留头顶与挥出空间。 |
| 生成动作 | 5.29 的 ComfyUI 0.50.0 与 H3Anim 调用 H3 FL2VA FP8 和八步 Turbo LoRA。512×512、24 fps、固定侧视白底、同姿首尾。 | 跑步与单次挥击分开生成。先查原片的脚步、手腕和工具，跨多帧的形变优先换片或加入动作参考。 |
| 取帧去底 | H3Anim 从 73 帧里取第 34–51 帧循环。挥击从 56 帧人工取 28 帧，保留蓄力、下劈与收势。独立调整遮罩，保留原片和帧号。 | 逐个动作选择时长和接缝，避开工具丢失或多出的帧。浅色高光、手臂间负形及脚下残影在深浅两底复查。 |
| 像素修整 | 5.30 对整帧固定裁窗和落脚线，映射到共享的材质色阶，硬透明，修眼神、镜片、鞋底、扳手和弧线。 | 色板跟随角色和场景。54 色是本例的结果。保留关节关系，避免分拆替换头身手。 |
| 导出复核 | Codixel 打包 PNG 图集，附时长、锚点、近似握点和钳口，导出透明 APNG。原寸与整数倍查看，审计轮廓和帧差，用原速、慢放与场景同屏复核。 | 尚需游戏内移动、滑步、命中时刻和动作中断验证。像素审计不能判断握姿是否可信。 |

**资源与耗时**　RTX 5060 Ti 16 GB、64 GB 内存，四个 H3 文件约 41.4 GB。两次节点执行分别约 7 分 35 秒与 8 分 50 秒，含载入、采样、原帧写出，不含下载、选帧或修像素。每项只测一次，不能据此估算量产成功率。详见 [H3 来源和参数](../../.local/hd-pixel/h3-pilot/provenance.json)与[像素帧记录](../../.local/hd-pixel/h3-pixel/atlas.json)。

**发行边界**　[H3 社区许可](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) I.5、V.4 明确将欧盟、英国、韩国、美国排除在适用地区之外，限制也写到了输出与结果。VI.4 不主张输出权利并未解除地域条款。公开披露、商业标识等另见附录 A.12 与 IV。不能假定抠图、转像素或只随游戏下载图集即可解除限制。若面向上述市场，在确认另行授权或换用许可相符的素材路线前，仅将这一支作为本地试片记录。

[Krea 2 社区许可](https://www.krea.ai/krea-2-licensing) §2.3 对模型、衍生物和输出的商业使用均设门槛，按包括共同所有或控制下关联实体的近 12 个月全来源总收入计算，须低于 100 万美元，达到或超过需另行取得企业许可。切换视频模型后仍要独立核对角色原稿、驱动视频与其他权重的授权。

#### 候选核查与取舍

以作者实际发布权重的日期为准。优先看能否让手腕、握点和钳口走在同一条合理的动作轨迹上。以下均为公开资料核查，未下载或实跑新模型。未找到在同一机修师、同一持械动作、本机 16 GB 显存和 144 格成品上胜过当前样片的直接对照。

| 候选与时间 | 可以试什么 | 主要限制 |
| --- | --- | --- |
| [EverWorld-Omni 1.0](https://github.com/everworld-games/EverWorld-Omni/releases/tag/v1.0.0)，[12 月 24 日发布](https://api.github.com/repos/everworld-games/EverWorld-Omni/releases/tags/v1.0.0) | H3 衍生的 33B 模型，同一次生成可组合首尾姿势、角色参考图和动作参考视频。适合试一套造型跨动作复用。 | [ComfyUI 指南](https://github.com/everworld-games/EverWorld-Omni/blob/main/docs/COMFYUI.md)列出 Turbo INT8 文件 31.70 GiB，需考虑分块卸载。文件大小不能当显存需求，未证实本机速度或兼容。沿用 H3 许可。 |
| [MiniMax-H3-Fun-Controlnet-Union 2.0](https://huggingface.co/alibaba-pai/MiniMax-H3-Fun-Controlnet-Union-2.0)，[9 月 22 日上传权重](https://huggingface.co/api/models/alibaba-pai/MiniMax-H3-Fun-Controlnet-Union-2.0/commits/main) | 阿里 PAI 为 H3 训练的附加控制分支，支持边缘、线稿等八类条件和视频局部重绘。可用画好扳手两端的引导片试轨迹，或对原片手腕与扳手做遮罩修补。 | [Comfy-Org 的 INT8 补丁](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/model_patches/minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors)约 4.53 GB。作者示例 40 步、专用 2.0 配置。未证实当前 H3Anim 节点、八步 LoRA 或本机内存可以直接沿用。 |
| [Wan-Animate-2](https://github.com/Wan-Video/Wan-Animate-2)，8 月 7 日 | 直接用驱动视频和角色图迁移动作。[14B 权重页](https://huggingface.co/Wan-AI/Wan2.2-Animate-2-14B)标注 Apache-2.0。适合拿独立授权的角色原画和自制挥击视频，从源头做另一条发行候选。 | 需清晰的动作参考，握点与工具保形待验证。5.28 的同显卡第三方例子用 96 GB 主存、街舞片，本机 64 GB。 |
| [pixelsprite AnimGPT v3](https://huggingface.co/ihor-umanets/pixelsprite-animgpt-v3)，[11 月 21 日上传权重](https://huggingface.co/api/models/ihor-umanets/pixelsprite-animgpt-v3/commits/main) | 可直接生成带方向的像素动作，适合研究小尺寸角色。 | 只支持 16、24、32 格，权重 CC BY-NC 4.0，作者列出大配件可能丢失。与本例尺寸、持械和商业目标均有差距。 |

**如何读新模型的分数**　[EverWorld 团队的 OmniVBench 对照](https://github.com/everworld-games/EverWorld-Omni/blob/main/docs/OMNIVBENCH.md)覆盖 813 例。50 步 Base、6 步 Turbo、50 步 H3 Ref2VA 总分依次为 71.79、70.52、70.43，运动大类为 63.22、59.58、59.81。作者的高分来自 Base，不能套给六步版本。对照用的是多参考 Ref2VA，本机跑的是八步 FL2VA。没有扳手握点、像素返修量或本机耗时结果。

**下一项验证建议**　若以本地画面为主，先取现有 56 帧挥击原片，保持首尾姿势、构图和 144 格导出规格，试 Union 2.0 的局部视频重绘。只遮手套、扳手及必要的运动范围，优先复核原片第 19、40 帧和前后过渡。若轨迹本身有误，再单独对照带扳手的边缘引导片。比较同一只手保持握持、工具可辨的帧数、额外修点帧数、人物变化和总用时。修补不应以牺牲原有重心变化与收势为代价。若以覆盖 H3 排除地区的发行为主，先用与 H3 输出独立的授权输入试 Wan-Animate-2。仅作下一步建议，尚未实施或选定量产模型。

### 5.32 直接出图与本地动画的画质和成本

**用户观察**　用户觉得直接生成的图更好看，提出整套流程的 token 消耗可能更高。现有试片证明本机能交付两个动作。没有同一机修师、同姿势、同显示尺寸的直接生图成品和对应账单，无法判定模型高下或费用倍数。以下是制作建议，未选定新模型或启动新试验。

**可见差异**　[定妆图](../../.local/hd-pixel/roster-landscapes/turbo/pilot.png)上眼神、护目镜高光、手套手指、扳手调节轮和开口都有独立形状。[原片和像素稿同看](../../.local/hd-pixel/h3-pixel/index.html)时，扳手在视频阶段已经会变短，缩图限色又让眼睛、镜片与钳口的可用格数减少。144 格画布里跑步角色实际只高 114–119 格。原画的明暗缩成几颗散点时，手指和衣褶仍在抢脸部的对比。小尺寸需要重新决定哪些轮廓要夸大、哪些纹理要省掉。保留红围巾的方向、落脚和重心变化，单帧审美与动作连续性分别验收。

**实际开销与计量边界**　只计「先试试 MiniMax H3 + H3Anim」和「试试像素化」两次制作请求，按本次对话存档中的工具调用和返回文本逐条统计。前者 128 次、209,310 字符，后者 58 次、100,680 字符，合计 186 次、309,990 字符。含初次搭建、等待、读图相关记录、调试、预览包装和验收，未含前期选型、原画和中间问答。调用数不等于模型请求数，字符数不等于计费 token，无法反映图像输入、缓存折扣、上下文复用或图像生成额度。ComfyUI 本机采样用显卡时间，独立运行不会按帧调用对话模型。此次首制成本不能当成每次复用成本，5.30 仍有逐帧修整。没有直接生成同等成品的计费数据，不能承诺批量一定更省。

**优先顺序建议**　只要人物立绘、场景或关键姿势，先直接出图，按最终显示高度审一张。需要像素稿时先做这一张的目标尺寸版本。已有满意原稿可直接沿用。需要连续动作时才进入 5.31 的动作分支，先审短片，出现明确的持械问题再考虑控制模型。固定的去底、裁切和导出留给本地批处理，回传一张关键帧拼图和有疑点的局部。动作品质选定后再做多档导出和播放器。若要实测成本，分别按一张获选静帧、一个合格动作比较，拆开记录初次搭建与复用时的对话用量、直接生图额度或费用、GPU 时间、重抽和人工返修，避免把一张图与两套动画直接相除。

### 5.33 晴空机修师直接生图对照

**本轮约定**　用户同意比较 5.32 提到的直接生图与本地流程。A 沿用 5.26 的 [Krea 2 Turbo 站姿](../../.local/hd-pixel/roster-landscapes/turbo/pilot.png)。B 直接画小尺寸像素角色，C 直接画高清像素插画，D 直接画一张两行四列的奔跑动作表。三项新请求统一传入 A 的 [FLUX 底稿](../../.local/hd-pixel/roster-landscapes/reference/pilot.png)，不拿 A 成品作新模型的输入。比较以底稿为起点的制作路线，未测无图纯文字生成。

**看图方法**　站姿统一按人物可见高度 116 格与同一脚底线并排，再看高分辨率稿，保留原件和首次结果。静帧比较眼神、护目镜、握扳手的姿势、钳口留白和衣服的明暗分组。D 按原顺序切图，优先看跑姿是否真的交换支撑腿、工具有无换手、接缝是否自然。用 5.30 已有奔跑作为运动参照，独立记录新生成请求、重抽和返修。静帧与动画分开判断，不按工具调用数估算收费。

**成品**　[静帧同看](../../.local/hd-pixel/direct-pilot/still.png) · [原寸](../../.local/hd-pixel/direct-pilot/native.png) · [D 原表](../../.local/hd-pixel/direct-pilot/D-medium-1.webp) · [奔跑同屏](../../.local/hd-pixel/direct-pilot/running.png) · [离线播放器](../../.local/hd-pixel/direct-pilot/index.html) · [完整素材包](../../.local/hd-pixel/direct-pilot/mechanic-comparison.zip) · [提示词、来源与用量](../../.local/hd-pixel/direct-pilot/record.json)。全部保留，未重画、补帧或替换身体部件。结果只覆盖一人一套站姿和一次跑步，尚无用户选稿或游戏内验收。

**站姿观察**　这次生图工具回报的模型为 `gpt-image-2-codex`。B 一次返回两张。工具因疑似边缘杂线自动再绘，B1 有透明通道，B2 白底，分别保留。A 的肩腰比例纤细，低垂扳手厚实。B1 的深红发块把脸框得清楚，金色高光和蓝裤的分区鲜明，缩到 116 格时还能读到目光、钳口和围巾的分叉，建议作为小尺寸主角的首选候选。B2 轮廓更窄，扳手与发梢更细。C 的镜片、发丝和皮革亮边在大图上表现突出，站距和肩宽增大，缩小后裤褶与高光抢眼。优先考虑 C 作大幅展示。前述排序是制作者判断。

**尺寸边界**　[原始 B1](../../.local/hd-pixel/direct-pilot/B-medium-1.png)、[原始 B2](../../.local/hd-pixel/direct-pilot/B-low-2.png) 均为 1024 方图。按提示中的 128 格放大 8 倍检查，白底合成后两张分别有 3,138 和 2,931 个 8×8 区块内部至少一通道极差超过 12，均不满足严格的整数倍复制。展示图对四稿统一去底、等比 Lanczos 缩放，上排高 282 像素，下排高 116 像素再最近邻放大两倍。未限色、修边或修手。直出可用于造型选稿，未验证原生网格与入库工艺。

**奔跑观察**　[八格透明图集](../../.local/hd-pixel/direct-pilot/D-sheet.png)按行读取，固定比例去底，整行对齐脚底线。第 1、5 格的近侧腿在前后之间交换，4、8 格腾空，靴底比接地时高约 22–24 格。8 格的发顶只在 17–19 格之间变化，重心起伏弱。第 2→3、6→7 格钳口在手前后快速换向，近侧臂的位置和握法值得修整。H3 过渡更细，仍有工具伸缩。两段循环同为 750 ms，D 的时间由本次指定，H3 沿用 18 帧原速，两者起步相位和姿势不同。D 适合先拿关键姿势，直接用于动作前先检查换向与承重。本轮不能证明一次出表能取代所有视频动作。

| 成功的生图请求 | 返回图片 | 工具回报总 token | 等待秒数 |
| --- | --- | ---: | ---: |
| B | 2 张，medium、low | 10,910 | 110.1 |
| C | 1 张，medium | 8,055 | 64.4 |
| D | 1 张，medium | 8,591 | 72.5 |

**计量**　成功的三次调用回报输入 25,395、输出 2,161，合计 27,556 token。此前三次后台请求均中止，没有图片或用量返回。时间有重叠。工具的 `cost` 全零无法证明免费。上表未包含主对话、失败尝试、旧底稿、A 和 H3。到素材包复核为止，本轮归档有 49 次已返回的工具调用、56,386 个文本字符。5.32 包含首次搭建、两种动作和两档规格，工作量不同。缺少实际账单，不能换算节省比例。

**交付核对**　[复核记录](../../.local/hd-pixel/direct-pilot/review.json)覆盖 Edge 原速两轮、72 个进度位置的两幅画布与源帧比对、8 格直达、首尾切换、暂停和四分之一速，375 像素本地文件入口通过。透明动画和同屏 APNG 的 8、18、24 帧与各自源帧一致，均为 750 ms，离线包 20 个文件的 CRC 通过。建议先在原寸选择站姿，再决定是否为 D 修扳手和起伏。没有扩展到其他动作。

### 5.34 既有项目使用本地模型改美术

**用户决定**　保留本地模型生图，后续还会使用其他模型。5.33 的直接生图结果作为对照，未选定唯一模型。当前讨论既有项目的处理方法，尚未指定游戏、画风或改动范围，未启动推理、替换素材或改动项目。以下为建议。

**给项目中的 AI 的任务示例**

> 只用本机 ComfyUI 优化这个项目的美术，不调用在线生图。先从正常入口看实际画面，找出最影响观感或操作的一处，说明准备保留什么。用现有原素材做参考，先做一处改动的原版和新版同机位对照。在实际出场大小看常态和遮挡最多的一刻，动画按原速播放。保留原件、源图和生成参数，不改玩法。先交对照，选定再批量替换。

**跨项目共用**　这台机器的 [ComfyUI 启动器](../../.local/hd-pixel/Start-ComfyUI.cmd) 和权重在 `E:\game-kit\.local\hd-pixel`。外部游戏可直接使用该环境，无需复制权重、迁移游戏或给发行包添加推理依赖。工作台地址为 `http://127.0.0.1:8195/`。启动脚本仅监听本机，默认关闭自定义节点。工作流列表里的 `02 Tidepost - reference` 为 FLUX.2 Klein 4B 参考编辑，需换图、提示和保存名。命令行 [hd_pixel.py](../../tools/asset-pipelines/hd_pixel.py) 的 `generate` 也固定使用 Klein，支持 `--reference`，用法见[本地资产管线](../../tools/asset-pipelines/README.md#11-本地高精-2d-像素工作流)。参考图副本会留在本机 ComfyUI 输入目录。

日常改图使用 [5.35 的统一命令](#535-本地生图工具与技能)。需查早期 Krea 2 Turbo 试片时，可复用 [人物 API 图](../../.local/hd-pixel/roster-landscapes/turbo/pilot.workflow.json) 和 [背景 API 图](../../.local/hd-pixel/roster-landscapes/turbo/dock.workflow.json)。把目标原稿副本送到本机 `/api/upload/image`，按实际返回值填写节点 6 输入文件名，改节点 4 提示、节点 11 输出前缀，节点 9 固定种子，按保形要求选择重绘强度。用 `/api/prompt` 提交节点图。上次 0.53、0.60 是机修师、云港的试片值，涉及平台边线和已绑定人物时先试较低强度。两张 API 图不在界面预设列表中。其他模型按各自的工作流和授权使用，不能只替换权重名。游戏侧沿用原资产加载、图集和动画约定。

**一处改动的交付顺序**

1. 从游戏正常入口取同机位的常态和繁忙画面，定位原素材与加载方式。若缩放、滤镜或遮挡已能解释问题，先在预览里隔离这些因素。实机截图用于判断构图、占屏和对比，优先拿独立图层或原图做图生图，避免把 HUD、文字或瞬时特效画进底图。
2. 在原项目的美术工作区另存候选。一次先动最有价值的一处，固定其他图层。角色保留脚底、握点、帧序和时长，背景保留可走边界、分层与远近关系，界面保留文字区、九宫格和各状态。像素风按该作真实格点和色板处理，其他画风沿用原工艺。
3. 在本地预览临时载入候选。同镜头、同倍率比较前后，检查实际操作时的辨识度。只保存必要的拼图或短片，记录输入、模型版本、工作流、提示、种子、重绘强度、返修量和许可。若只做离线合成，注明尚未验证实机。换模型时继续使用相同原稿和验收场景。
4. 选定后按原导出链更新该组资源，保留原清单和原件以便换回，复验一段正常操作和最容易遮挡的情况，再扩展到同类素材。发行前按实际使用的模型与素材逐项核对许可，Krea 和 H3 的边界见 5.31。

**下一步**　确定目标游戏目录或已有工作区，以及想优先改善的一屏。若只给项目目录，可从实机定位首个值得对照的对象。

### 5.35 本地生图工具与技能

**用户决定**　优先把 5.34 的操作做成可复用工具和技能。保留原有环境、素材与模型，不替换实际游戏。目标是在框架根目录和接入命令的外部项目使用 `npm run gk:art -- …`，让其他 AI 助手从 `local-art` 技能读到相同的本地入口。

**已实现**　[统一命令](../../tools/asset-pipelines/README.md#本地模型)与 [local-art 技能](../../.agents/skills/local-art/SKILL.md)共用隔离环境。`models` 盘点配方与缺失组件，`enhance` 改单张人物或场景，`batch` 串行处理图标，`animate` 用本机 H3Anim 生成动作。端口空闲时自动启停服务，连续工作可用 `serve` 复用进程。`--dry-run` 无需启动推理。输出默认写入调用项目的 `.local/art/`，保留原件、输入快照、工作流、参数、各次尝试和失败原因。`resume` 只重新生成未完成项，`compare` 离线重建对照。SDK 新项目带脚本和技能，已接入的旧脚手架按显式升级补缺，已有项目可选 `--scripts art`。技能支持单独同步和保护本地改动。

**选择与边界**　七种静图配方和一种动作配方所需文件在本机齐全。Krea 2 Turbo 为默认参考重绘，RAW 用于细节对照。Klein 采用参考条件，不接受重绘强度。M_Pixel 的四种底模供像素风比较。扩展新架构需适配其节点图和许可。保留旧 `hd_pixel.py` 的 Klein 起稿与 XPixel 入口。静图先出候选，去底、对齐、缩放、游戏内验收和授权核对沿用原项目流程。

**动作实测**　RTX 5060 Ti 16 GB，MiniMax H3 生成 256×256 的 5 帧奔跑。首次被 450 秒外层时限中断。`resume` 保留首次尝试并重做该项，第二次耗时约 521 秒。核对了 5 张 RGBA 帧、图集切片与 24 fps 动画，浏览器可播放[动态对照](../../.local/art-qa/motion/compare-motion-001.apng)。末帧手臂有重影，短序列不足以判断完整步态。此次只验证生产和导出，未验收成品动作。

**静图与恢复实测**　常驻本机服务依次输出 Krea 2 Turbo [人物 448×512](../../.local/art-qa/character/compare.png)、[云港 512×288](../../.local/art-qa/scene/compare.png)、M_Pixel [图标 320×320](../../.local/art-qa/icons/compare.png) 和旧入口 [Klein 参考图 256×256](../../.local/art-qa/klein.png)。核对了原件像素、快照、尺寸和工作流。两张同名图标分处不同目录，首次一张成功一张损坏，修正后续跑跳过 1 项，再次续跑跳过 2 项，离线重建对照成功。Krea 人物改变了朝向和服装，场景强度 0.45 时原可走栈桥消失。对照仅作管线样本，不直接入库。涉及碰撞的前景须保留原层，优先单独处理远景。

**检查范围**　`npm test -- tests/localArt.test.mjs tests/externalSdk.test.mjs` 共 9 项通过，覆盖 SDK 新建、升级、选择接入、脚本冲突、技能同步及离线处理。含中文和空格的临时外部目录可读取同一份安装并预检相对路径。验证了 7 种静图的节点图、3 种动作配置及缺失安装提示。RAW、M_Pixel 其余三种底模和另外两种动作未在本轮做真实推理。未改实际游戏或模型安装。

**下一步**　选定目标项目的一屏，保留可玩层和资源接口，用该项目真实显示尺寸与场景操作判断是否采用，再决定是否批量处理。模型选择保持开放。

### 5.36 Aseprite 与 AI 工作流调研

**范围**　2026-12-28 查阅产品说明、源码与发布记录。保留本机 Windows、Aseprite 1.3.18.7、ComfyUI 与现用模型。以下是候选方案，未安装第三方扩展，未向外部服务提交素材。现有 [`gk:art`](#535-本地生图工具与技能) 能出透明动作帧和图集，[`aseprite:sync`（第 10 节）](../../tools/asset-pipelines/README.md) 能导出已保存的 Aseprite 工程。中间还缺按原时长导入动作和在指定帧上返修的自动化。

**复用现有动作**　[blubs-pixel-nodepack / ComfyUI-PixelForge-H3](https://github.com/japaneserunic/blubs-pixel-nodepack) 的[提交记录](https://github.com/japaneserunic/blubs-pixel-nodepack/commit/93a05eb2aefbc089506ee9b2a1dfa28c1e2ababb)为 2026-08-25。可从现成图像批次接入，做统一色板、去底、锚点对齐和动画导出。仓库仍标注桥接开发中。[Lua 导入脚本](https://github.com/japaneserunic/blubs-pixel-nodepack/blob/93a05eb2aefbc089506ee9b2a1dfa28c1e2ababb/aseprite_extension/pixel-forge-bridge/pf_bridge.lua)读取 `frames.json` 的 `frame_size`、`file` 和 `duration_ms`，创建单层逐帧文档和一个标签。[本机样本](../../.local/art-qa/motion/0001-2/atlas.json) 使用 `meta.cell_width`、`meta.cell_height`、`meta.fps` 与逐帧 `rgba`，无法直接改名导入。可用 [Aseprite 官方 Lua API](https://aseprite.org/docs/scripting/) 直接读现有清单，或转换后走该桥接。首轮保留全部原帧，关闭抽帧、自动截环、去重和时域平滑，以免吞掉接触帧或改变停顿。

**供 AI 助手使用的编辑工具**　MCP 让助手读写真实画布、预览和时间轴，画功仍取决于执行编辑的助手与参考。桥接在本机运行，联网助手仍可能把预览传给模型服务。要求素材完全离线时，使用本地脚本或确认推理端也在本机。

| 候选 | 最适合的操作 | 已核实的限制 |
| --- | --- | --- |
| [greenlogs/aseprite-mcp-live](https://github.com/greenlogs/aseprite-mcp-live) · [0.6.0，2026-10-31](https://github.com/greenlogs/aseprite-mcp-live/releases/tag/0.6.0) | 开源中文方案，作者报告验证过 Windows Aseprite 1.3+。可只回传某帧的一小块 PNG，在新层逐像素修补，整批一次撤销。可另开帧时长和标签功能。 | [实时操作表](https://github.com/greenlogs/aseprite-mcp-live/blob/0.6.0/assets/tools.md)主要支持普通 RGB 层。README 示例仍写 0.5.1，服务和扩展应匹配。同一份文档避免实时和 CLI 同时写。 |
| [Aseprite Studio MCP](https://github.com/HYEXE/aseprite-studio-mcp) · [2026-12-21 预发布版](https://github.com/HYEXE/aseprite-studio-mcp/releases/tag/v0.9.0-beta.5) | 先对比将改哪些像素，设置最多改动数，另存副本。可看洋葱皮和动作标签。 | 作者的实时编辑实测平台为 macOS，Windows CI 不能证明本机实时会话可用。 |
| [Aseprite MCP Pro](https://github.com/youichi-uda/aseprite-mcp-pro) · [v1.3.5](https://github.com/youichi-uda/aseprite-mcp-pro/releases/tag/v1.3.5) | Windows 11 上用与本机相同的 Aseprite 1.3.18.7 做过作者测试，含层、帧、选区、切片和导出。 | 完整服务标价 10 美元，公开仓库只含扩展。[变更记录](https://github.com/youichi-uda/aseprite-mcp-pro/blob/v1.3.5/CHANGELOG.md)提示 1.3.1 至 1.3.4 关闭客户端可能卡住编辑器，需同时更新服务和扩展。 |

**用模型改图和动画**

- [Sarcouy/aseprite-ai-plugin](https://github.com/Sarcouy/aseprite-ai-plugin)（[2026-11-10](https://github.com/Sarcouy/aseprite-ai-plugin/commit/626b14aa64ec80505e5544f886546089d2d54022)）从 Aseprite 输出选区和遮罩，本地 ComfyUI + FLUX.2 Klein 4B 重绘，按原色板缩回并限制回贴区域。可选候选图层。当前安装示例偏 Linux，预设的 FP8 模型与编码器和本机 `gk:art` 不同，仓库未见明确许可。仅作工作流参考，不能假设即装即用或直接纳入框架。四方向行走另需 Klein Base 和专用 LoRA。
- [Grimoire Legacy](https://blackmagikstudios.com/docs/grimoire-legacy/) 可跑自定义 ComfyUI 工作流、选区重绘和导回图层，但安装器另管 Python、ComfyUI 和中间服务。[当前商店](https://blackmagikstudios.itch.io/grimoire)主推独立编辑器。未确认可直接挂接已有 Krea 或 H3 配方，优先保留现有安装。
- [Retro Diffusion Studio v2 商店](https://retrodiffusion.ai/store/aseprite-extension)列出一次性 65 美元，本地静图 16–256 px、蒙版重绘、参考图和 MCP 控制。[安装指南](https://retrodiffusion.ai/app/guide/aseprite)和 [itch.io 迁移公告](https://astropulse.itch.io/retrodiffusion)指向新版，[另一介绍页](https://retrodiffusion.ai/aseprite-ai-plugin)仍显示候补，未验证购买和下载。[许可](https://retrodiffusion.ai/extension-license)区分本地出图和联网计费。助手可在时间轴上编排动画，专用自动动画模型走云端。暂不为本地角色动作采购。
- [PixelLab 骨架工具](https://www.pixellab.ai/docs/tools/animate-with-skeleton)可固定满意帧，只重绘某一帧的手臂。需[联网插件](https://www.pixellab.ai/docs/installation)及至少 Tier 1。支持 16、32、64、128、256 方图，144 格稿需另做适配。[Edit Animation Pro](https://www.pixellab.ai/docs/tools/edit-animation-pro) 是另一工具，144 格一次上限 4 帧。若今后接受云端，再对照单帧修复及分批换装效果。

**建议与下一步**　先用已有 [144 格机修师奔跑](../../.local/hd-pixel/h3-pixel/run-144.png) 测试 18 帧、750 ms 的本地往返，省去重新推理。[Aseprite 原生支持连号图导入](https://aseprite.org/docs/open/)，自动化可走 [CLI](https://aseprite.org/docs/cli/) 和 Lua。[文件格式](https://github.com/aseprite/aseprite/blob/main/docs/ase-file-specs.md#frames)以整数毫秒保存帧时长，24 fps 按累计时间取整后做差，保留整段总时长。先验证不改图时逐帧像素、透明度、标签和时间轴能还原。再选一帧钳口变形，只改扳手与握点附近，保留原层和修正版。检查选区外及其余 17 帧零变化、动作前后衔接与原速观感，比较返修时间和助手回传图量。尚未决定采用哪款插件或投入开发。

### 5.37 Aseprite 返修与 PixelForge-H3 实测

**用户决定**　试验 5.36 提议的 Aseprite 自动导入、MCP Live 局部返修，同时试用 ComfyUI-PixelForge-H3，查看实际效果。使用现有 18 帧机修师奔跑，同一动作、144 格、750 ms。Aseprite 一路从既有 54 色像素片导入作单帧修补，PixelForge 一路从 H3 原始去底帧与同一固定裁窗重新像素化，比较自动色板和项目色板。不重跑动作推理，不改游戏素材。对照需要区分既有人工精修与自动转换的差别。

**导入已实现**　`npm run gk:art -- aseprite .local/hd-pixel/h3-pixel/run-144.png --tag run --out .local/art/run.aseprite` 使用本机 Aseprite 1.3.18.7 批处理，目标必须是新文件。支持 PNG、APNG、已完成的 `animate` 目录或该动作的 `atlas.json`。不要求安装绘图插件或启动模型。输出目录需支持硬链接。以 [18 帧样片和 5 帧任务的回读记录](../../.local/hd-pixel/ase-trial/import-check/report.json) 为准，23 帧原始 RGBA 均一致，标签 `run`，时长分别为 750 和 208 ms。24 fps 按累计毫秒取整，18 帧为 42、41、42 ms 重复六次。

**实时返修实测**　[原工程](../../.local/hd-pixel/ase-trial/base.aseprite) 的副本由 [MCP Live 0.6.0](https://github.com/greenlogs/aseprite-mcp-live/tree/0.6.0) 连接桌面 Aseprite API 42。先核对文档路径、修订、标签和逐帧时长，再读第 15 帧。右钳口仍有空隙，下沿变平，尖端缩短。按第 14、16 帧走向在 `Wrench - F15` 层补轮廓与高光。首次检查发现一个多余突点，去掉后完成一次原子编辑、撤销和重做，分别比对整帧。最终 [分层工程](../../.local/hd-pixel/ase-trial/repaired.aseprite) 只改了 25 个像素，范围为 x=105–112、y=53–60。`Source` 层全部 18 帧、选区以外和其余 17 帧合成图逐像素不变。`aseprite:sync --audit` 通过，导出图和清单的时长与工程一致。[操作与回读证据](../../.local/hd-pixel/ase-trial/evidence.json) 可复核。

单次写入用时 23.76 ms，仅计 MCP 请求往返。各预热一次后交替读取四对，144×144 整帧与 26×21 局部的 PNG 分别为 83,161 与 2,273 字节，往返中位数约 60 与 32 ms。这里用的是插件的无压缩 DEFLATE 预览，和普通压缩 PNG、模型计费或完整返修工时不可互推。

**本机隔离复用**　试验根目录为 `.local/hd-pixel/ase-trial/`。在 `live/aseprite-mcp-live-0.6.0` 目录给服务子进程设置 `ASEPRITE_MCP_PORT=18765` 和 `ASEPRITE_MCP_CAPABILITY_SETS=animation`，以 `../env/Scripts/python.exe -c "from aseprite_mcp.server import create_server; create_server().run(transport='stdio')"` 对接 MCP 客户端。待服务就绪后为另起的 Aseprite 进程单独设置同一端口及 [ASEPRITE_USER_FOLDER](https://aseprite.org/docs/preferences-folder/) 为 `live/profile` 的绝对路径，其中已放同版 MIT 扩展。首次连接停在[授权弹窗](../../.local/hd-pixel/ase-trial/live/loopback-dialog.png)。重开试验副本，仅允许 `ws://127.0.0.1:18765` 连接和指定副本写入后成功。只用本机回环，服务无鉴权，用完关闭。未给脚本完全信任，未改日常编辑器配置或常驻服务。

**PixelForge 实测**　[MIT 节点源码](https://github.com/japaneserunic/blubs-pixel-nodepack/tree/93a05eb2aefbc089506ee9b2a1dfa28c1e2ababb) 单独白名单加载到本机离线 ComfyUI 0.50.0，CPU 模式。H3 第 34–51 帧沿用去底结果，固定裁窗 `[0,-4,512,508]`，脚底基线 135。先统一清掉地面残影，关闭会削弱眼睛的中值与去斑，`PixelForgeQuantize` 用 Lanczos、Lab、无抖动，再用 `PixelForgeSheetPack` 与 `PixelForgeAsepriteExport`。无重定位、抽帧或去重。[复现脚本](../../.local/hd-pixel/ase-trial/forge/trial.py) · [工作流](../../.local/hd-pixel/ase-trial/forge/workflow.json) · [参数及取舍](../../.local/hd-pixel/ase-trial/forge/review.json)。

[自动版](../../.local/hd-pixel/ase-trial/forge/auto.aseprite) 有 53 个可见色，[项目版](../../.local/hd-pixel/ase-trial/forge/palette.aseprite) 命中全部 54 个项目色。两版透明轮廓相同，工程回读与图集的可见色和 Alpha 一致，完全透明处保留的 RGB 不同。仅传 24 fps 会逐帧取整为 756 ms，实测给 `durations_json.durations_frames` 传入逐帧毫秒数乘 24 再除 1000，得到 18 帧、`run` 标签和 750 ms。两组原始输出逐帧均被默认 `pixel:audit` 标出细小突点和凹口。阈值按四邻域计数，不能将每个凹口当成肉眼可见的穿洞。插件的发行许可不涵盖原画与模型。[H3 授权](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE) 单独核对，样片仅用于本地试验。

**追加对照**　用相同输入、项目色板和 `PixelForgeTemporalStabilize`，阈值 10，连接 Alpha。相对未稳帧版，整段 `despike` 有 3,792 个像素位置的透明度改变，`despike_matte` 有 9,738 个，按帧累计。第 3 帧出现[靴子被削掉、腿部断开](../../.local/hd-pixel/ase-trial/temporal.png)。这两种设置都不适合本段快速奔跑，不能据此推断所有素材或模式。保留[复现脚本](../../.local/hd-pixel/ase-trial/forge/stabilize.py)。没有使用上游自动裁切、重定锚点、网格恢复或整套生成预设。

**当前建议**　[同步审片](../../.local/hd-pixel/ase-trial/index.html) · [三版动图](../../.local/hd-pixel/ase-trial/comparison.png) · [钳口近景](../../.local/hd-pixel/ase-trial/jaw.png) · [离线包](../../.local/hd-pixel/ase-trial/mechanic-review.zip)。这段优先沿用 Aseprite 精修版，眼睛、镜片与扳手更易辨认。第 15 帧只有 42 ms，局部补形在暂停和慢放时更容易看清。批量起稿推荐 PixelForge 项目色板，关闭这两种遮罩稳帧，再用 [codixel 修边](../../.local/hd-pixel/ase-trial/forge/clean.mjs)。修边版在整段改变 1,013 个轮廓像素，各帧最低不透明像素位置与修边前一致。[修边工程](../../.local/hd-pixel/ase-trial/forge/clean.aseprite) 经 `gk:art aseprite` 重建，和分层返修稿均通过 `aseprite:sync --audit` 与 `pixel:audit --check-loop-wrap`。修边会削弱细小的工具尖端，镜片、眼睛与浅色鞋沿仍需检查。MCP 在本次试验中执行指定像素编辑，没有另用扩散模型重画。两路起点不同，不能用这组结果判定插件整体优劣。

**验证范围**　浏览器实测覆盖原速两个循环（750、751 ms）、慢放、逐帧首尾切换、局部放大、换底与解压后离线加载。`localArt`、`externalSdk`、`asepritePipeline` 共 14 项测试通过。尚未取得选稿确认，下一步在指定游戏和目标显示尺寸下验证辨识度及落脚。

### 5.38 日井驿站 · 未精修模型对照

**用户看图后的判断**　这轮直出效果最好的是 M03（GPT Image 2 Codex）。本地模型中，用户认为基本只有 M14（Krea 2 Turbo 原版）勉强能用。

**后续出图建议**　角色、场景和八格动作表优先由 M03 直接生成。仅在需要本地出图时考虑 M14，其他本地静图组合留作实验记录。此前对 RAW 材质和适配器风格的观察保留，不再据此推荐它们作为常规选项。连续视频生成和像素转换另行判断。后续清理范围见 [5.39](#539-模型取舍与本地权重)。

**用户决定**　重新用统一条件比较近期和此前选过的方案。文生图逐题使用相同提示。其余方法使用同一套新人物、新场景和新动作。只比较模型直出，不能用精修结果参与选型。5.37 的两个起点不同，旧图不进入本次对照。

**预先约定**　[完整提示与种子](../../.local/hd-pixel/sunwell/brief.json)。新人物为青发、橙斗篷、圆铜包的沙漠信使。新场景为带月牙穹顶和石拱门的日落车站。新动作为原地垂直起跳再落回原位。独立绘制两张原始输入，所有参赛模型都不能贡献另一组的底稿。文生图分别做角色、场景、4×2 动作表。参考图组共用角色和车站文件，全身动作沿用同一角色文件。输出保留首份成功结果，不挑图、不补绘、不拼接、不高清修复。统一正向提示，额外负面提示留空，可设置时种子为 2761。模型间原生采样、编码和参考机制不同，同种子不等于同噪声。每格一次，只用于首轮方向判断。

**分组**　FLUX.2 Klein 与 Limbicnation，Krea 2 Turbo / RAW 与 Side-view、Envy 128，DreamShaper 8、AOM3A1B、Counterfeit 2.5、MeinaMix V11 各带或不带 M_Pixel，NoobAI XL 0.5 带或不带 Pixelated。pixelart-50m 单列 32 格能力边界。动作表是静态模型出的一张图，原生视频只有已接入的 H3。PixelForge-H3、H3Anim 去底和 Aseprite 导入各自单列为流程对照。未授权权重和仅调研的付费候选不作实测结论。

**输入与计数**　[信使](../../.local/hd-pixel/sunwell/refs/hero.png)与[车站](../../.local/hd-pixel/sunwell/refs/scene.png)为独立 SVG 底稿。另纳入此前直出工具回报的 `gpt-image-2-codex`，按一次请求的返回顺序收第一张，多返回的文件全部附上。可使用单图设定人物的 Klein 两路和直出工具另交单站姿转动作表，与同一站姿起步的 H3 对看。为让普通重绘模型也处理同一动作，单列动作表改绘，所有参赛者使用 H3 白底原片从头到尾等时间隔取整的第 1、6、12、17、23、28、34、39 帧，整帧缩至 256 格后排成 4×2。此组已有姿势条件，只评价改画后的保真与风格，不能拿来证明从零生成动作的能力。H3 自身不参与此组。

**动作原件**　[H3 白底原片](../../.local/hd-pixel/sunwell/motion/raw.png) · [同段自动去底](../../.local/hd-pixel/sunwell/motion/result.png) · [共同八格动作表](../../.local/hd-pixel/sunwell/refs/jump.png) · [仅给站姿的直出八格](../../.local/hd-pixel/sunwell/pose/direct/jump.webp) · [已有八格再改绘](../../.local/hd-pixel/sunwell/image/direct/jump.webp)。MiniMax H3 FL2VA 由同一站姿约束首尾，512 方图，8 步，39 帧，24 fps，1.625 秒，单次节点执行含装载约 650 秒。第 19–23 帧发梢触顶，自动去底结果最上排分别有 21、22、20、20、14 个像素的 Alpha 大于 127，白底原片也能看到发梢截断。靴底最低像素从首帧 y=444 升至第 21、22 帧 y=314，末帧回到 444。此数值含屈膝影响，仅说明轮廓变化。直出工具仅看站姿时增加了举手动作，给动作表时跟随原来的弯臂姿势。八格表在网页上等时播放，时间为展示约定。

**条件差异**　沿用既有本地采样步数。Klein 参考条件与其他模型的潜空间重绘分列，后者人物、车站、动作表强度分别为 0.53、0.60、0.58。相同提示没有另加 Side-view 等专用触发词。Limbicnation 在本机记录到 63 处模型补丁，同时有 6 个调制键未加载，结果只代表本机组合。首批文本任务与后续批次显存驻留设置不同，未作推理速度排名。直出工具只可核对提交内容、返回文件和工具回报，无法确认内部提示改写、采样种子及尝试数。

**转换与工具**　[四路同屏动画](../../.local/hd-pixel/sunwell/boards/motion.png) · [逐帧轮廓记录](../../.local/hd-pixel/sunwell/motion/measurements.json) · [PixelForge 记录](../../.local/hd-pixel/sunwell/convert/record.json) · [Aseprite 回读](../../.local/hd-pixel/sunwell/convert/aseprite/roundtrip.json)。XPixel 设长边 96，受面积限制方图实际为 78 方格，车站为 96×54，整张跳跃表为 96×48。分别对照同格 Lanczos 缩图、PixelForge 自动色板和固定色板。后者用两张原创底稿自动提取 54 色。XPixel 小图的深色轮廓和鞋子清晰，逐帧重绘时手指与发梢有散点。PixelForge 另做 96、144 两档完整动画，无锐化、去斑、调色或手工清边。

在 144 格固定色板上仅增加稳帧，`despike`、`despike_matte` 相对关闭时全片分别改动 2,759、5,685 处透明度。第 27 帧各移除 433、538 格前景，增加 279、325 格，腿部和铜包破碎。[关闭](../../.local/hd-pixel/sunwell/convert/palette/full-27.png) · [despike](../../.local/hd-pixel/sunwell/convert/despike/full-27.png) · [despike_matte](../../.local/hd-pixel/sunwell/convert/despike_matte/full-27.png)。本片不建议打开两档稳帧。Aseprite 原样导入人物和场景各一张、去底跳跃与两组 144 格跳跃各 39 帧，重新打开导出后 119 帧 RGBA 零差异，三段各 1,625 ms。MCP 无额外模型，在本轮不做返修。

**逐组观察**　[盲看与揭晓](../../.local/hd-pixel/sunwell/index.html) · [六题总览](../../.local/hd-pixel/sunwell/boards/overview.png)。下面使用同一批文件的固定编号。先按原始画幅查看，再按游戏中的目标显示尺寸复核。角色看朝向、剪影、圆包和手，车站看地标、中央视线和连续站台，动作看八格、方向、腾空和落脚。以下是制作者目检，不是用户投票。

| 编号与配置 | 同词生成 | 同图改绘 |
| --- | --- | --- |
| M03 · gpt-image-2-codex | 披风向后展开，手和包分开。月牙、低日与两侧建筑齐。八格有下蹲、明显腾空和落地。 | 仍能读到铜包星纹与长靴扣带，车站保留钟、信号杆和直站台。八格姿势能与原片对应。原图仍有非整数网格和细碎色阶。 |
| M02 / M07 · Klein 4B，关闭 / 开启 Limbicnation | 两组人物偏简化，站台保留，八格中途转身。 | 两组信使与建筑差别小，动作表加了黑分隔线，部分格转向或改成静站。只给站姿也出现反向，单图造型比动作可靠。 |
| M14 · Krea 2 Turbo | 人物接近满高，青发与橙衣醒目。拱门右侧出画，前景仍是连贯横向平台。 | 铜包和披风都在，站台和日落清楚。八格加帽，后半段没有保住高点。 |
| M11 · Turbo + Side-view | 脚间有空隙，斗篷缩短。车站色块简化，保留中央留白。 | 手与包分离，但披风较短。站台右下角出现黑三角。跳跃变成几段相似的小跳。 |
| M17 · Turbo + Envy 128 | 人物头大、站距窄。穹顶有亮边，动作表变成戴帽小人重复站蹲。 | 车站保留拱门和穹顶，增添灯柱，右下角有缺口。人物保留圆包，动作表增加帽子。 |
| M08 · Krea 2 RAW | 人物在白底占比小，车站颜色平缓。八格大多重复站立，有黑线。 | 人物发丝、靴子和圆包层次细，车站饰边和远山分明。八格脚下出现横线，手臂与身体粘连。 |
| M18 · RAW + Side-view | 姿势比底模舒展，五官和边缘较软。平台右侧完整。八格仅有一小段屈膝。 | 圆包、长靴与头发轮廓清楚，地板和石拱连贯。八格中多处站立，脚下出现短线。 |
| M13 · RAW + Envy 128 | 青发、披风和金包醒目，发顶与鞋底贴画边。车站构图简明。八格是重复站姿。 | 人物保留留白，但胸肩转向观众。站台和拱门完整。第四格抬脚，原有第五格最高点却站了回来。 |
| M01 / M04 · DreamShaper 8，关闭 / 开启 M_Pixel | 关时兜帽和圆环抢眼，开时出现蓝色披风，动作表只有四人且有文字。 | 关时方包，右拱下加人，动作仍有腾空。开时上衣变厚，车站改成正对铁轨，动作格换服装。 |
| M05 / M10 · AOM3A1B，关闭 / 开启 M_Pixel | 关时同图三个人，开时一个人朝左。场景新增列车与界面。 | 关时发束与披风分明，拱下无人，保留了腾空。开时铜包难认，八格变成不同发色和工具的站姿。 |
| M16 / M15 · Counterfeit 2.5，关闭 / 开启 M_Pixel | 关时人物融入场景，开时变成灰底小人，动作表带角色选择界面。 | 关时铜包旁多出方包，保留站台和信号杆。开时服装和发型简化，站台转为透视轨道，多出人和招牌。 |
| M19 / M09 · MeinaMix V11，关闭 / 开启 M_Pixel | 关时出现圆环，开时白底有字。动作表分别是多排人物与四名不同角色。 | 关时车站有完整侧面拱门与平台。开时轮廓清晰，但圆包变成衣摆，八格出现多种发色。此前白鹭的偏好不直接外推。 |
| M12 / M06 · NoobAI XL 0.5，关闭 / 开启 Pixelated | 关时误出界面和条纹。开时人物有青发橙衣，车站仍是纹样。 | 开启后保住粗像素的八格大姿态，表情和铜包细节丢失。底模的商业使用限制仍适用。 |

**小图边界**　pixelart-50m 的[官方三题记录](../../.local/hd-pixel/sunwell/tiny/record.json)中，正文依次为 69、72、80 个词元，每题只留下前 22 个，第三题未读到跳跃要求。场景只剩独立穹顶图标。[同图加噪起步](../../.local/hd-pixel/sunwell/tiny/input/)是非官方诊断，先等比缩至 32 方格，补透明边，按三题名义强度做 Heun 积分。人物出现杂色，动作变成两排小点。均不进入常规图像排名。

**动作观察**　只给站姿时，按 4×2 固定等分，M03 首格与末格的深色轮廓下沿分别在格内 y=415、414，第五格升至 y=273。M02、M07 同题出现转向，M13 的文字动作表画满八格却几乎没有移动。连续动作可看 H3 原片，自动像素转换可看 PixelForge 144 格、不加稳帧。H3 是本轮唯一的原生视频模型，无法据此比较其他视频模型。

**交付与核验**　[离线包](../../.local/hd-pixel/sunwell/sunwell-comparison.zip) · [全部记录](../../.local/hd-pixel/sunwell/records.json) · [校验记录](../../.local/hd-pixel/sunwell/verification.json) · [文件哈希](../../.local/hd-pixel/sunwell/hashes.json)。19 套静图配置含底模和适配器开关。文生与同源各三题共 114 份首图，另有只看站姿的三张动作表、H3 原片、小图和转换。直出工具 7 次请求共返回 14 张，额外 7 张未替代首图。两次切换到 Envy 时人物文生任务显存不足，卸载后按原参数补齐两张，均按首次成功文件计。Klein 参考人物首次已保存，按嵌入的输入哈希复核并保留原件。核对本地静图与 78 帧 H3 原片及去底帧内嵌记录。Edge 覆盖 18 个视图、盲选导出和重开、A/B、放大、慢放、1,045 个画布帧号检查及 375 像素布局，原速两圈 1,643、1,628 ms。离线包 1,037 个文件通过 CRC，哈希清单覆盖除自身外的 1,036 个文件。解压后从本地入口再测，原速两圈 1,649、1,620 ms。浏览器测试选择无用户评分含义。

**边界与下一步**　FLUX 3 无访问许可，Retro Diffusion、PixelLab 等仅调研或需购买的候选未测。旧的拒选方案不纳入。NoobAI XL 0.5 仅试稿，涉及 H3 帧的结果需复核地域限制，Krea 2 收入门槛见 5.31。此轮不能代表多种子稳定性、商用许可或游戏内表现。下一次制作具体素材时，先看 M03 在目标显示尺寸下的角色辨识度和动作连贯性。

### 5.39 模型取舍与本地权重

**用户决定**　看过日井驿站原图后，用户认为直出效果最好，本地基本只有 Krea 2 Turbo 勉强能用。按用户要求，保留实验和历次选择记录，删除其他不用的本地模型。静图主选 M03（GPT Image 2 Codex），本地备用 M14（Krea 2 Turbo 原版）。M03 通过直出工具使用，无本地权重。MiniMax H3 与 H3Anim 只保留作连续动作试验，尚未选为正式动画方案。像素处理保留 PixelForge 和 Aseprite。

**选择依据**　[日井驿站 19 套配置的未精修对照](#538-日井驿站--未精修模型对照)以相同提示和相同输入各测信使、车站、跳跃表，得到 114 张首图。M03 同时保住了圆包、站台和跳跃高点。M14 静态造型可辨，但改绘动作表时加了帽子，后半段丢了腾空姿势。结论只覆盖这轮首稿。[模型与实验清单](sunwell-models.json)独立保存了原提示词、编号、输入与离线包哈希，以及清理前每份权重的相对路径、字节数和 SHA-256。原图、动作、工作流和参数仍在[本地实验包](../../.local/hd-pixel/sunwell/sunwell-comparison.zip)中，离线查看无需模型。

| 当时的选择 | 对照证据 | 这次的取舍 |
| --- | --- | --- |
| 白鹭 A，FLUX.2 Klein 4B + Limbicnation，`level-3621` | [5.17 的站姿与低刀位](#517-白鹭两条出图路线实测)曾获认可，日井驿站动作中途转向。 | 保留造型基准，停用 Klein 与适配器。 |
| 白鹭 M，MeinaMix V11 + M_Pixel v3.0，`turn-2761` | [用户偏好的原稿](../../.local/hd-pixel/egret/civitai/M-Pixel-v3/turn-2761.png)优于融合稿。在新题中圆包和发色不稳定。 | 保留原稿和参数，停用四款 SD 1.5 底模及 M_Pixel。 |
| 晴空机修师，Krea 2 Turbo 原版 | [5.27 的原画](#527-晴空机修师动作试制)比拼接修整稿更符合用户偏好。 | 仅保留 Turbo 原版与所需编码器、VAE，停用 RAW、Side-view、Envy 128。 |
| MiniMax H3 + H3Anim | 用户选择试做机修师连续动作。日井驿站跳跃第 19–23 帧发梢触顶。 | 保留动画模型及其专用 8 步 LoRA，后续检查画幅与落脚。 |

**清理范围**　另停用 NoobAI XL 0.5 与 Pixelated、pixelart-50m 和 XPixel。XPixel 逐帧转换在发梢和手指产生散点，依赖第二份 Klein 和专用适配器。两种 Klein 布局都纳入清理。保留配方、许可证、环境、源码和样片。清理后旧的 `hd_pixel.py generate`、`pixelate` 和 `Drop-PNG-XPixel.cmd` 需要恢复相应权重才能运行。复现历史结果时按清单核对版本、许可和哈希，沿用对应试验的原始工作流。

**清理与核验结果**　已从 `.local/hd-pixel/` 删除清单中的 25 个权重和缓存文件，共 51,075,387,891 字节。磁盘可用空间实测增加 47.57 GiB。NoobAI 的加载索引另存到 `retired-models/NoobAI-XL-v0.5/`。保留的 7 个组件共 56.25 GiB，包含 Turbo 与 RAW 曾共用的文本编码器和 VAE。`gk:art models` 仅 `krea2-turbo` 和 `minimax-h3` 就绪。两者以信使参考图进行 `enhance` 和 39 帧 `animate` 预检均通过，未重新推理。日井驿站 1,036 个文件的 SHA-256 全部匹配，离线包哈希未变，包内 1,037 项 CRC 通过。白鹭 A、M 原图、机修师跑步原帧和 H3 两份试验包仍在。

### 5.40 较弱模型通过对话绘制和编辑 Aseprite

**问题与判断**　目标是让能力或上下文有限的语言模型也能操作画布，包括不能看图、只能处理文字的模型。优先试局部修图和小图标。角色、场景与动作设计仍按 5.39 由直出工具起稿。工具选择取决于模型能否读图、能否可靠输出结构化参数、是否需要看着编辑器同步操作。能调用 MCP 的客户端可直接连接，只有文本输出时可让模型返回固定格式的图案数据，由受控脚本校验后交给 [Aseprite CLI](https://aseprite.org/docs/cli/) 和 [Lua](https://aseprite.org/docs/scripting/) 执行。后一种转换尚未接入本项目。

| 适用任务 | 项目与已查接口 | 边界 |
| --- | --- | --- |
| 可读图模型修现有动画 | [greenlogs/aseprite-mcp-live 0.6.0](https://github.com/greenlogs/aseprite-mcp-live/blob/0.6.0/assets/tools.md) 读取局部 PNG，通过 `apply_operations` 在新层批量写入，可检查修订号，整批一次撤销。 | 本机已有隔离试装，当前会话未挂载。5.37 在桌面版完成过 25 像素修补。实时接口主要用普通 RGB 层、像素和矩形，逐点编排对小模型负担较大。 |
| 只看文字，或希望在编辑器里圈出要改的部分 | [sloplink/aseprite-mcp v0.7.0](https://github.com/sloplink/aseprite-mcp/releases/tag/v0.7.0) 的[调用说明](https://github.com/sloplink/aseprite-mcp/blob/main/instructions.md)支持把选区读成字符行与色板，再按偏移只写变化行。支持部件印章、镜像、增量帧和剪影预览。 | 新候选首选。需要 Node 20+、本地 stdio 客户端和该项目配套扩展。`.` 表示跳过，擦除要显式映射透明色。保留默认关闭的任意 Lua，使用副本。 |
| 希望模型通过数字发现错误 | [ZhangDongyang800/Aseprite_MCP](https://github.com/ZhangDongyang800/Aseprite_MCP#tools) 提供 `inspect` 的覆盖率、包围盒、色数与孤立像素统计，`apply_operations` 支持 `dry_run`、批处理和事务。 | 预检只校验操作。`paint_grid` 读取 Lua 数据文件，不能当作任意输入的安全沙盒。统计看不出手势和造型是否合理。 |
| 按配方批量做图标、道具动效 | [MJSchut/aseprite-mcp](https://github.com/MJSchut/aseprite-mcp#animation-recipes) 支持字符图、描边、着色、分层轨道和可重放的 JSON 动画配方。 | 直接操作文件，避免和桌面端同时写同一稿。只需本地配方时不调用联网 `generate`。预设适合闪光、悬浮和眨眼，复杂挥击仍要设计姿势。 |
| 希望工具代算明暗和色阶 | [light-vp/pixelart-mcp](https://github.com/light-vp/pixelart-mcp) 用 Pillow 在本地生成 PNG，有自动色阶、按形状着色、字符网格和镜像，附[分任务对照方案](https://github.com/light-vp/pixelart-mcp/blob/main/benchmarks/BENCHMARKS.md)。 | 经 `gk:art aseprite` 导入 PNG 可作为单层底稿，无法由此还原独立图层。更适合小物件。完整工具说明较长。 |

**工作流建议**　限定一个副本、一帧、一块矩形、固定色板。读目标帧与相邻帧的同一块区域。只让模型交变化行或已定义的换色、平移、镜像参数。助手或脚本核对行宽、色键、目标和修订号，写到独立层。导出后检查实际像素差分、标签与帧时长，检查通过再另存。部分工具只提供其中几步，范围限制和验收仍需客户端或脚本执行。实时与批处理分开使用，不覆盖原稿。只在本机运行桥接也不能保证聊天模型在本机推理。

**证据与未决项**　[本机回读](../../.local/hd-pixel/ase-trial/evidence.json)和[扳手局部图](../../.local/hd-pixel/ase-trial/jaw.png)证明编辑范围可控，未测试较弱模型自行决策。[Miranda 的实际对照](https://ljvmiranda921.github.io/notebook/2025/07/20/draw-me-a-swordsman/)中，Qwen3 32B 用基础线条、填充等工具做四帧挥剑，三次取优仍未画出可辨认动作。该个案没有比较这里列出的新工具。[像素网格研究](https://arxiv.org/abs/2611.02540)也观察到高分辨率下逐格生成质量可能下降。通用[像素画技能](https://skills.sh/omer-metin/skills-for-antigravity/pixel-art-sprites)提供绘制指导，不能单靠它建立实时连接。本轮只核对既有材料与公开文档，未安装或启动新服务。

**建议的最小对照**　同一个小模型、相同指令和工具调用上限，分别用现有 Live 和 sloplink，先画一个 16×16 的六色黄铜挎包，再用机修师第 14、16 帧作参考，只修第 15 帧扳手钳口。不给已修好的第 15 帧。各保存首次交付，记录调用次数、无效参数和越界改动。要求其余 17 帧、原始层和时长不变，最后在原大、放大及原速下盲看。工具能执行和模型能画好分别判断。

### 5.41 同模型 low 档的五组绘画实验

**用户要求**　当前 GPT-6.3 Astra 统一使用 `low` 思考程度，比较 greenlogs Live、sloplink、light-vp、MJSchut、PXL + Codixel。这个档位仍是同一模型，不代表小参数模型的成绩。

**首稿协议**　[题目、工具参数、版本和输入哈希](../../.local/hd-pixel/low-draw/study/protocol.json)在绘制前冻结，SHA-256 `e8a132cb5de885d4ca7b5128c837785e84e9c2588909f829e6c3f93979b6c2e3`。每组一个独立上下文，一次提交整组原生绘制指令，运行器统一执行。每幅画布最多 12 次绘制请求，单批笔画按接口约束。可编排部件，不可另用绘图库、图像模型或临摹其他组。禁用看图后返修、挑选和人工补画。执行环境出错只能重放原提交，单列错误。此轮检验首次用原生画笔表达设计的能力，不比较多轮自主改图与编辑器操作效率。

**六题**　六色黄铜挎包 16×16、青绿药水瓶 24×24、铁箍木箱 32×24、沙漠信使站姿 32×40、由各组自己的信使生成四帧待机（每帧 150 ms），最后修同一机修师第 15 帧的扳手。前五题留一格边距，无半透明，除挎包外每题最多 16 色。修补只给原始 14–16 帧的同区域和颜色表，16×16 的透明补丁新层放在原点 (100,49)，最多改 32 像素。底层、其他 17 帧及总长 750 ms 保持不变。原动作来自 MiniMax H3，仅限本地审片。

**统计**　按组记录模型用量、制稿耗时与实际后端调用。五组共 30 题，分别报告输出缺失、尺寸色数和动作约束、越界情况。视觉可读性与技术检查分开，单轮不推断稳定性。

**交付**　[盲看与揭晓](../../.local/hd-pixel/low-draw/study/index.html) · [五组六题动图](../../.local/hd-pixel/low-draw/study/overview.png) · [原图、指令与 Aseprite 工程离线包](../../.local/hd-pixel/low-draw/low-draw-comparison.zip) · [逐题参数与规格](../../.local/hd-pixel/low-draw/study/metrics.json) · [逐帧回读](../../.local/hd-pixel/low-draw/study/roundtrip.json)。选择界面用固定编号，每题单独保存，浏览器测试选择不作用户意见。

**实测口径**　五组均由 `magpie/codex/gpt-6.3-astra:low` 独立制稿，每组读取 6 次、提交 1 次。共享题干、未修图和色表，接口说明随组变化。运行器按提交依次建图、调用原生工具和导出。Greenlogs 0.6.0 与 Sloplink 0.7.0 各连接一份独立的桌面 Aseprite 1.3.18.7。Light-vp 用 `pixel_batch`，MJSchut 2.3.0 在 Windows 上配置 `ASEPRITE_MCP_WORKER=0`，每次调用分别启动批处理进程。PXL 一次构建九张图，再调用 Codixel 拼接待机条带、合成第 15 帧。各组都用同一个脚本生成可编辑工程，这一步不计入各组绘制耗时。版本及输入校验值见首稿协议。

| 组 | 实际主要操作 | 源码 Token | 制稿秒 | 绘制 / 后端总调用 | 执行毫秒 | 技术规则未通过 | 修补差异像素 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A · Sloplink | 34 次分件字符图 | 1,706 | 90 | 34 / 52 | 562 | 0/6 | 15 |
| B · Light-vp | 44 个 `paint_grid` 操作组成 9 批 | 1,765 | 90 | 9 / 18 | 727 | 2/6 | 8 |
| C · PXL + Codixel | 原生 DSL、贴图与合成 | 1,888 | 83 | 1 / 2 个本地进程 | 352 | 1/6 | 7 |
| D · Greenlogs Live | 872 个矩形与 90 个像素操作 | 3,347 | 101 | 9 / 27 | 301 | 0/6 | 12 |
| E · MJSchut | 34 次 `draw` 的字符行 | 1,818 | 97 | 34 / 52 | 6,568 | 0/6 | 19 |

源码 Token 按 `js-tiktoken` 1.0.21 的 `o200k_base` 对提交文件计数。没有分组的输入、缓存、推理和计费明细，不能推算总费用。制稿秒取各组任务返回的独立耗时，五组并行。四组 MCP 的 149 次调用均成功，PXL 与 Codixel 两次进程也都成功。总调用含建图、绘制与必要的导出，未计工具发现、探针和统一封装。不同后端的批次大小、进程启动与绘制能力不同，耗时仅代表这次配置。三组自选了字符行。Light-vp 未用自动着色，MJSchut 未调用动画预设，Greenlogs 只给像素与矩形。不能据此给整个项目或自主多轮操作排名。

**首稿表现**　30 题均有可读产物，缺图率 0%。可测规则通过 27 题，未通过率 10%。B 的站姿和待机右靴尖均落到 (31,36)，C 的木箱右边在 (31,15) 多一格。三题都保留原样。五组挎包均使用约定的六色。五组待机都有四张不同的图，首帧等于各自站姿，底部六行不动。所有组均保住扳手下方手套，改动限定在规定框内，原始层和其余 17 帧未变。范围限制由统一叠层保障，不证明各模型能独立维护整个工程。

**目检与建议**　A 角色侧脸与长靴容易读，箱子有两排铆钉，铜包扣件突出。该组提交最短，适合先试对话式图标和小角色制作。B 药水瓶反光强、铁箍厚重，动作中右靴贴边。C 头身较细、上臂与衣领色块靠得近，适合已有框架的批量构建。D 包扣星光和披风轮廓醒目，适合沿用当前 Live 做局部补画。E 的瓶体、液面与木板材质分明，扳手开口更宽。本轮没有足够证据更换高精度人物起稿方向。若继续，优先对同一素材单独比较自动明暗和预设动画，再判断是否值得常驻新插件。尚未做用户盲选。

**核验**　20 份静图工程重开后导出与首稿像素一致。10 份动画工程回读 110 帧，另核对 90 帧原始层，标签和时长保留。Edge 通过本机回环逐像素核对 110 个画面，文件入口覆盖六题、60 个原图及工程链接、双图、原大、切换底色、变动层、逐帧、慢放、入选导出与 375 像素布局。离线包 164 项通过 CRC，解压后哈希全通过。两次原速循环测得待机均为 600 ms，跑步均为 750 ms。可见[核验记录](../../.local/hd-pixel/low-draw/study/checks.json)。实验窗口和本地监听已关闭，未变更日常配置。

### 5.42 潮港集市的两组扩样

用户反馈上轮几张首稿看不出日常绘制与批量资产的画面差别。沿用 Sloplink 与 PXL + Codixel，双方都画同一套日常素材，也都用程序出整组店铺。模型保持 `magpie/codex/gpt-6.3-astra:low`，每种工具按货品、人物和店铺分三个独立上下文。每份指令提交一次，按原文执行，不精修、不筛图。

[固定题目与工具版本](../../.local/hd-pixel/low-harbor/gallery/protocol.json) 的 SHA-256 为 `1035458e9677def197e7efaa2a3fb1bf5a5894e01a51456b165553ebb20bbdca`。每组 6 个 20×20 图标、4 件 32×32 道具、4 位 40×48 小角色、12 间 48×40 摊铺。三种结构与四类生意交叉组合，要求货物和招牌都发生形体变化。共用 25 色，每幅至多 18 色，留一格透明边。技术检查和目检分开，分组会话与上轮不同，不跨轮比较总耗时。

[逐件对照与剪影](../../.local/hd-pixel/low-harbor/gallery/index.html) · [图标与道具](../../.local/hd-pixel/low-harbor/gallery/cargo.png) · [人物](../../.local/hd-pixel/low-harbor/gallery/cast.png) · [十二间铺子](../../.local/hd-pixel/low-harbor/gallery/shops.png) · [原图、绘制指令和八份 Aseprite 图集](../../.local/hd-pixel/low-harbor/tide-market.zip) · [逐项记录](../../.local/hd-pixel/low-harbor/gallery/results.json) · [校验和轮廓重合度](../../.local/hd-pixel/low-harbor/gallery/checks.json)。

| 首稿 | 图标 | 道具 | 人物 | 店铺 | 店铺不同剪影 |
| --- | ---: | ---: | ---: | ---: | ---: |
| X · Sloplink | 5/6 | 4/4 | 4/4 | 8/12 | 12 |
| Y · PXL + Codixel | 6/6 | 4/4 | 4/4 | 12/12 | 12 |

分数为满足尺寸、留白、色数、透明度、色板及指定底线的份数，仅表示技术规格。52 张全部出图。X 飞鱼尾部在最右一列占 4 格，四张瓦顶铺的右檐都在最右列第 13 至 17 行（从 0 计）占 5 格，后者是同一模板偏差。所有素材保留原样。两组都通过三种结构和四组货物的循环生成店铺，招牌、货物与摊位骨架分别复用。X 经 MCP 建图 26 次、写字符图 57 次、导出 26 次，Y 由 PXL 分三次构建，Codixel 一次拼四套图集。调用粒度不同。

**看图区别**　同画布两张图片不透明区域的交集除以并集，罗盘为 98.25%，四间瓦顶铺为 95.68% 至 96.03%，飞鱼为 65.90%，小提琴为 70.71%，狐狸邮差为 74.41%。它反映轮廓和摆放位置，无法评判美感。X 给邮差加了绿帽，包贴在身前，Y 露出两只耳朵、把包向下放并在信封上点了红蜡。两组都能完成独立道具和同系列批量变体，画面没有显示出足以按用途硬性拆分的差异。上轮分工建议只保留为工作流偏好。批量交付可沿用已有 PXL + Codixel，确需在 Aseprite 内实时编辑时用 Sloplink。用户还未选择偏好的造型。

**核验**　六份首次提交指令和冻结题目哈希一致。图集拆回 52 张与原图逐像素一致，8 份 Aseprite 图集重开导出均无像素差异。Edge 复测分类、原大、剪影、深色底、上下换位、按键翻页、入选记忆、下载和 375 像素宽布局。离线包 92 项经 CRC 和清单核验，解压后复测通过。测试选择未计入任何用户评价。

### 5.43 三维建模与等距像素渲染

**判断与范围**　用户提出让 GPT-6.3 Astra 建模，按统一规则向正交投影填充像素，并报告巴黎圣母院试作有很高的像素稳定性、观感接近《Witchbrook》。当前没有该模型、原图或运动序列，尚不能判断相似程度与动态表现。建议优先用于固定视角的建筑街区、室内、机械和多状态资产。单张图标仍可用 PXL 或 Sloplink。人物的表情和动作需要独立验证。已安装 Sculta 并用原创礼堂试作两种离线像素渲染，见 5.43.1–5.43.2。既有游戏管线未切换。

**为何值得试**　同一份可编辑几何能固定开间、比例、遮挡和构件位置，尤其适合尖拱、飞扶壁、塔楼等有重复规律的建筑。要保留这种稳定性，应让模型编写可复用的构件、材质标签和绘制规则，保存版本后交给程序执行。每次重新生成几何、逐张让图像模型猜最终像素，都会重新引入不确定性。上轮二维程序生成同样可复现，加入三维的额外价值在多个面、视角和状态共享空间关系。单张固定立面的收益可能抵不过建模成本。

**可执行的美术规则建议**

1. 先选实际镜头下的人高、门高和街宽，再定世界单位映射到多少逻辑像素。全街共用投影、格点原点、材质色阶和光向，每件物体保留占地与锚点，禁止分别缩放到铺满画布。若追求常见的横走两格、竖走一格的地面斜边，正交相机水平转 45°，从水平俯视 30°，地轴投影斜率为 ±sin(30°)。严格等距投影的俯角约 35.264°，地面边线与水平夹角约 30°，两种投影要分清。
2. 保留部件和材质 ID、深度、法线和覆盖率。先判每格可见的部件和遮挡，再按材质明暗色阶填色。宏观轮廓和遮挡边优先，砖缝只留局部暗示，石材与玻璃分别处理。把玫瑰窗外环、主分瓣、门洞等识别特征列为应保留的图案。密度不足时用简化图案替换细窗棂，必要时加粗主线，防止所有细线竞争同一格。固定图案用表面坐标与稳定种子定位，不随屏幕滑动。
3. 固定相机优先离线分层导出，按需要拆屋顶、墙面、前景遮挡、窗光和阴影。展示时按逻辑像素对齐、整数倍最近邻放大。镜头要平移时对齐共同投影原点，避免各部件独立取整。若需自由旋转或连续缩放，才另外评估实时像素渲染中的边缘明灭、阴影阈值跳变和纹理闪烁。像素密度决定可分辨的细节上限，细节的取舍由构件设计和填充规则决定。

**公开依据与旧试验**　[OpenAI 的 GPT-Ada 演示](https://openai.com/index/animating-worlds/)介绍了通过代码与专业 3D 工具分别编辑角色、环境和相机。不能由此推断其他模型有相同制作能力。[《Witchbrook》官方学院美术流程](https://www.witchbrook.com/dev-blog-back-to-school/)展示灰盒、覆画、像素画师完成成稿与季节光照的[三阶段对照](https://www.witchbrook.com/assets/blog/school-exterior.gif)。[《Factorio》制作记录](https://www.factorio.com/blog/post/fff-146)展示三维分层渲染、手绘蒙版和自动输出。它们支持将结构与最终像素表现分开控制，未证明自动填色可以达到同等画质。[旧 C 组](inari-hd-pixel-visual-spike.md#83-复核结论)只验证过基础几何角色的实时像素化，用户不认可其细腻程度。建筑的按材质、按部件填充未在该试验中验证。

**最小验证建议**　使用同一原创街角，放入有圆花窗的石墙、木铺、细栏杆、树冠和一个固定尺寸的路人。在同一镜头与像素密度下比较常规缩小限色与按材质和部件填充，再用第二档像素密度复查。在游戏原大看门窗能否分辨、人物是否突出、相接模块是否断线。相同输入重导比较像素；只替换一扇窗检查其余位置与预期的光影影响区；匀速平移后对齐重叠区检查静物跳点。另看夜间亮窗能否保住窗框。记录每次需要额外修饰的部位和耗时，再决定哪些规则可推广至整条街。

#### 5.43.1 建模工具选型 Blender 与 Sculta

**用户决定**　等距像素场景的三维建模选用 [Sculta](https://github.com/wrong-nebula/sculta)。此前因为 Blender 同时覆盖街区布置、人工修形与分通道渲染，曾建议单工具路线选 Blender。现在按用户选择以 Sculta 为唯一建模工具，保留下面的能力对照供查阅。无需并行维护 Blender 版本，游戏运行时无需加载建模工具。

**安装与接入**　用户要求安装并查看建模效果。[v0.5.1 的 Windows x64 原生包](https://github.com/wrong-nebula/sculta/releases/tag/v0.5.1) 已解压至 `.local/hd-pixel/sculta/0.5.1/`。7,083,116 字节的压缩包与 GitHub 发布摘要 `34cb428eb7bfc8f0e9391e2efd12511395beeaa3183711d9cf2ead05947faf47` 一致。`sculta.exe --version` 与 `doctor --json` 通过，使用便携 CLI。`sculta-mcp.exe` 随包提供，未注册服务，未修改全局 PATH 或游戏依赖。`--scene` 保留整组构件，省略时默认仅导出最后操作的部件。内部使用 Z 向上，GLB 导出自动换成 Y 向上并换算为米。后续像素渲染端可根据节点和材质名识别部件，在固定的正交相机和像素密度下计算深度、法线与可见范围，再按材质规则填色。

| 目标 | Sculta v0.5.1 | Blender |
| --- | --- | --- |
| 尖拱、花窗、柱头、檐口 | 二维轮廓带孔挤出、截面扫掠、放样、径向阵列。用 `assert` 检查尺寸和间隙，严格模式出错自动回退 | Python 直接定义网格、曲线截面与布尔修改器。能保留可改曲线和未应用的修改器，需在脚本中安排尺寸检查 |
| 钟楼与街区复用 | 支持部件分组、轴心和实例。CLI 多部件导出要写 `--scene`，默认只导出最后操作的部件。大批放置需留意单次脚本的数量限制 | 数据块、集合和几何节点可嵌套实例。能在工程中区分改共享网格和替换单个实例。应用修改器、实例实体化或导出前需保留原始工程 |
| 曲面、树、人物和人工修形 | 支持曲线、细分与形变，官方将有机雕刻、绑定、关键帧交给其他工具 | 同一工程可继续造型、雕刻、布置植被、绑定，也可从多个机位检查模型 |
| 交给像素填充 | 适合单向输出带名称、材质和分组的 GLB。回读再导出会重算法线与切线，部分贴图、相机和动画不保留。自带 `iso` 预览自动取景，无法据此核对跨物件的固定像素密度 | 可直接从场景使用几何、材质与对象信息，Cycles 可输出深度、法线、对象和材质索引。导出 GLB 会三角化，GPU 实例扩展对父子关系和材质变种有限制 |

**关键技术判断**　[Sculta 源码架构](https://github.com/wrong-nebula/sculta/blob/v0.5.1/docs/explanation/architecture.md)说明主要工作表示为双精度多面体网格。根据[语言与格式表](https://github.com/wrong-nebula/sculta/blob/v0.5.1/docs/reference/language-and-formats.md)，STEP 导出可为受支持且有标记的曲面保留解析信息，其余部分可退回平面分片。保存 `.sculta` 脚本作为可编辑源稿，GLB 用于单向交换。分别命名石框、玻璃、金属和墙体，保持原点、单位、轴向与部件标识稳定。封闭性按需要检查单件，避免把整座楼并成一个无法独立选取构件的实体。

**上游数据的适用范围**　[项目自报对照](https://github.com/wrong-nebula/sculta/blob/v0.5.1/README.md#benchmarks)中 GPT-6.2 Astra low 在六个尺寸题上的 Blender 与 Sculta 首次均为 4/6、三次内均为 6/6。累计输出分别 5,787 与 950 Token，总 API Token 分别 9,914 与 6,798。六题为法兰、三通、外壳、螺母、杯和碗。[另一个拱桥题](https://github.com/wrong-nebula/sculta/blob/v0.5.1/bench/tasks.py#L365-L374)只要求在长方体上切半圆通洞并倒角。尚无依据将此效率或几何通过率推给 GPT-6.3 Astra low 的整座学院。Windows 可选 [Sculta x64 原生包](https://github.com/wrong-nebula/sculta/releases/tag/v0.5.1) 或 [Blender 便携版](https://docs.blender.org/manual/en/latest/getting_started/installing/windows.html)。仓库标题的 1.2 MB 与此版约 7.08 MB 的 Windows 压缩包口径不同。

**Blender 官方依据**　[后台脚本](https://docs.blender.org/manual/en/latest/advanced/command_line/arguments.html#python-options)、[网格 API](https://docs.blender.org/api/current/bpy.types.Mesh.html#bpy.types.Mesh.from_pydata)、[截面扫掠](https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/curve/operations/curve_to_mesh.html)、[实例](https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/instances.html)、[布尔求解器](https://docs.blender.org/manual/en/latest/modeling/modifiers/generate/booleans.html)、[glTF 限制](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html#gpu-instances)、[分通道输出](https://docs.blender.org/manual/en/latest/render/layers/passes.html)。

**暮钟学院 · 钟塔礼堂**　[旋转查看两个版本](../../.local/hd-pixel/sculta/vesper/index.html) · [Sculta 原生预览](../../.local/hd-pixel/sculta/vesper/academy-native.png) · [正交视角及细节](../../.local/hd-pixel/sculta/vesper/vesper.png) · [改窗对照](../../.local/hd-pixel/sculta/vesper/window-study.png) · [原始模型](../../.local/hd-pixel/sculta/vesper/academy.glb) · [核查数据](../../.local/hd-pixel/sculta/vesper/audit.json) · [可编辑离线包](../../.local/hd-pixel/sculta/vesper-hall.zip)。三维试作为完整建筑外观，含钟塔、双坡屋面、八瓣玫瑰窗、尖拱窗、石柱、分层檐口与入口台阶。窗饰和玻璃是独立几何，玻璃用有色微发光材质。未制作室内、折射与投射彩光，也未做像素填充。

**复现与实测**　从仓库根目录执行 `python .local/hd-pixel/sculta/vesper/academy.py --cli .local/hd-pixel/sculta/0.5.1/sculta.exe` 可生成两个版本。Python 标准库负责配置和排列构件，Sculta `eval --strict --scene --no-fs` 根据 `.sculta` 文件完成实体建模、GLB 导出与原生 PNG。初稿留在本地 `studio/initial/`。原生预览发现入口有部分台阶陷入基座，两版共用修正后的踏步位置。查看器用 Three.js 0.180.0 加载实际 GLB，合并相同材质用于显示，灯光和环境遮蔽与原生预览不同。插件和第三方模型均未用于建模。

- 两版各有 1,517 个命名部件、29 种材质和 94,000 个三角形。高度 17.632 米。Sculta 报告各部件均封闭，非流形边为 0。导出三角形未发现退化或整片重复。相邻装饰允许搭接，未检验全部零件的相交体积，不能据此认定整楼是单个可打印实体。
- 南侧中央窗洞由 2.030 米增至 2.436 米，只有中窗及所在墙段的 52 个节点发生几何变化。按命名节点比对世界坐标，其他 1,465 个节点的顶点集合无偏移，材质分配一致。分别检查内外窗边、墙体切面和射线穿透。取距窗心 1.075 米处，原版射线穿过两层墙面，改后仅中窗无交点，另两窗保持不变。正门与圆窗洞口也可穿透。
- 两版重导 GLB 分别与各自原件逐字节相同。固定查看器环境遮蔽降噪采样后，本机 Edge 两次独立启动的 12 个同机位静帧逐像素一致。已检查旋转、缩放、六个视角、隐藏装饰、白模、材质分区、线框、390 像素宽布局和切换版本。离线包 21 项通过 CRC 和解压哈希检查，浏览器下载两组 GLB 与 `.sculta` 均匹配原件。未验证跨设备、连续运动或游戏内性能。

#### 5.43.2 钟塔礼堂的两种像素填色

**用户决定**　用上面的礼堂实测缩小限色和分材质像素填充两种方法，依据实际图像再选。试作沿用同一 GLB、光向、正交投影和候选色板。以 45° 水平角、30° 俯角取得 2∶1 地轴，按每米 8、16、24 个逻辑像素观察密度变化。密度是这次的对照条件，尚未选定游戏镜头。重点看原大门窗、屋面和表盘，另用局部放大、改窗和平移查稳定性。

[离线同步查看器](../../.local/hd-pixel/sculta/pixels/results/index.html) · [日间对照](../../.local/hd-pixel/sculta/pixels/results/day-pair.png) · [夜间对照](../../.local/hd-pixel/sculta/pixels/results/night-pair.png) · [上 A 下 B 的五倍细节](../../.local/hd-pixel/sculta/pixels/results/details-5x.png) · [改窗对照](../../.local/hd-pixel/sculta/pixels/results/edit-4x.png) · [尺寸与差分](../../.local/hd-pixel/sculta/pixels/results/measurements.json) · [像素与查看器检查](../../.local/hd-pixel/sculta/pixels/results/verification.json) · [本地工程包](../../.local/hd-pixel/sculta/vesper-pixels.zip)

**对照做法**　两版从同一套三维表面数据起步。每米采样 96 格，计算正交可见面、平行光投影和近邻遮蔽。日间与夜间各保留同方向的主光，入夜降低环境亮度，增加背光玻璃和门灯。统一 64 色候选色板、透明轮廓、原点与最近邻整数显示。两版共用轮廓去毛刺，保住尖塔并简化了个别透空和屋脊细齿。没有在导出 PNG 上补画。

- **A 缩小限色**　取[日间](../../.local/hd-pixel/sculta/pixels/results/lighting-day.png)或[入夜](../../.local/hd-pixel/sculta/pixels/results/lighting-night.png)的完整光照图，用 Lanczos 缩小后在 OKLab 匹配最近色。石柱、台阶、屋面压条与灯光衰减连贯。阴面的玫瑰窗受石框遮挡，缩小后颜色偏灰，钟针和刻度容易混在一起。
- **B 分材质填色**　结合可见覆盖率、部件权重、深度、法线和受光选色。瓦片按坡面分行，石缝按墙面错开，钟针和小金属件优先留色。初稿花窗仍受深窗框遮挡，成图在窗洞内用窗面坐标重画八瓣和花心，保留外框和遮挡。彩窗和钟针更清楚，代价是简化钟面刻度、压低部分石框厚度感，瓦面亮点也更密。玫瑰窗和门灯规则依赖本楼的构件与尺寸，不能由本例推断任意模型都能自动得到同样效果。

| 每米逻辑像素 | 同机位原大图，左 A 右 B | 本次目检 |
| --- | --- | --- |
| 8 | [日间](../../.local/hd-pixel/sculta/pixels/results/day-8-1x.png) · [入夜](../../.local/hd-pixel/sculta/pixels/results/night-8-1x.png) | 160 × 176。大形保留，钟面和尖拱窗的细纹都很拥挤。适合远观。 |
| 16 | [日间](../../.local/hd-pixel/sculta/pixels/results/day-16-1x.png) · [入夜](../../.local/hd-pixel/sculta/pixels/results/night-16-1x.png) | 320 × 352。B 的花瓣、指针在原大已能区分。A 的柱脚和门廊更柔和。1.7 米直立物在这个俯角下投影约 24 像素，供选镜头时参考。 |
| 24 | [日间](../../.local/hd-pixel/sculta/pixels/results/day-24-1x.png) · [入夜](../../.local/hd-pixel/sculta/pixels/results/night-24-1x.png) | 480 × 528。A 的屋面和尖拱窗细线更完整，B 的花窗仍醒目。适合建筑近看，需要更大屏幕空间。 |

**实测边界**　两版 × 三档密度 × 日夜 × 原窗与加宽窗，24 张透明 PNG 都通过项目 `auditPixelCraft` 的建筑角色和孤立像素检查。各对轮廓逐像素相同。两次独立构建的 38 个输出文件一致。将中窗加宽 20% 后，12 组差分均局限于含相邻柱与光影余量的中央开间框，16 像素／米时框为 `[84,148) × [168,288)`，日间 A 改变 1,845 格，B 改变 1,577 格。Edge 原大画布与 24 张 PNG 的主体逐像素一致，抽查 8 个下载、拖动、局部、复位、390 像素视口。夜间宽窗 2× 平移抽取 13 帧，两版位移同步，对齐后各自主体差异为零。这验证了离线精灵整像素平移，未测实时重投影、自由旋转、连续缩放或游戏内动态受光。

**复现**　离线包内打开 `pixels/results/index.html` 即可比较。使用 Python 3.13、NumPy、SciPy、Pillow 运行 `python pixels/render.py` 可从包内两份 GLB 重建图片和查看器，另附的 `verification.json` 为本次项目检查记录。混合版、人物同屏与街区量产均未验证。

#### 5.43.3 复用分材质填色

**用户偏好与范围**　用户更喜欢 B，并同意用一间矮而宽的魔法书店验证复用。A 留作光照对照。每米 16 像素是试作建议，尚未锁定项目规格。此次只做离线资产试作，框架与游戏保持原状。

**现成能力**　[透明成图](../../.local/hd-pixel/sculta/pixels/results/sprites/)已可按效果选用。16 像素／米的[日间](../../.local/hd-pixel/sculta/pixels/results/sprites/B-academy-day-16.png)和[入夜](../../.local/hd-pixel/sculta/pixels/results/sprites/B-academy-night-16.png)均为 320 × 352，按左上角计，世界原点在 `(160,272)`。同一落点换图无需重新对齐。原窗与加宽窗共用了绘制规则，已验证同一建筑的局部返修。并排放多栋时还需另外处理楼间投影、遮挡与人物通行。

**原版限制与已做的拆分**　[投影](../../.local/hd-pixel/sculta/pixels/raster.py)仍使用 Sculta 米制 Y 向上 GLB、固定画幅、采样密度和光源取景。原版把礼堂的屋坡、灯位和花窗坐标写在填色代码中。现在[构件参数](../../.local/hd-pixel/sculta/pixels/finishes.py)提供屋坡和瓦片间距、花窗局部坐标和图案、灯位、窗组、门板轴向和补充材质色阶。[填色](../../.local/hd-pixel/sculta/pixels/paint.py)沿坡面铺瓦，从可见窗面取样，按模型中的灯位重新计算受光。[建模代码](../../.local/hd-pixel/sculta/vesper/academy.py)共用尖拱窗、门廊、灯具和花窗造型。原礼堂两种填色、两种窗宽、三档密度及配套输出共 38 个文件重导后逐字节一致。展平 PNG 仍不能单独还原材质和遮挡。

**建议的复用单位**

| 归属 | 保留什么 | 新楼要做什么 |
| --- | --- | --- |
| 整条街的画法 | 正交投影、统一像素密度和原点规则、共用色板与明暗阶、可见面选择、轮廓清理、阴影与日夜规则 | 以模型边界加留白决定画布和阴影范围，保留原点相对坐标。不得逐楼缩放到满框。 |
| 材质和构件 | 石材砌缝、瓦片搭接、木纹、玻璃、铜件的画法。花窗、钟面、灯具等同时保留可复用造型和小尺寸图案 | 构件声明材质用途、局部原点、方向、尺寸和必要参数。屋瓦沿实际坡面铺，花窗在自身窗面画，灯光随灯移动。重复窗可共用图案，局部纹理变化绑定稳定构件标识。 |
| 单楼数据 | Sculta 造型、构件实例、分组、材质对应关系和需要替换的部位 | 建模生成 GLB 时同步给出一份按稳定名称关联的描述。例外数据留在建筑里。未识别的用途明确列出，避免悄悄套错颜色。只有新增材质或独特图案才扩充画法。 |

**接已有 `pxl scene` 的边界**　先在离线渲染中保留可见部件、材质、明暗、深度、法线和覆盖率。投影与遮挡用完后，只把需要独立编辑的墙段、屋面、窗饰和灯具等输出成带锚点的分件。经配方转换成[材质色键与摆放数据](../../.agents/skills/pixel-art/references/pxl-dsl.md#5-分层场景与改稿)，沿用 5.46 的主题、换件、预览和分层 Aseprite 交付。无需把 1,517 个实体逐一变成图层，也无需游戏运行时加载 Sculta。原始 B 图作为回归参照，先核对合成还原，再开放调色。

- `pxl scene` 只绘制一次基础分件。单纯换色交给主题，随昼夜变化的受光范围、局部遮蔽交给对应的光照层或离线重烘。同一盏灯只算一次。保留 B 中钟针、花瓣等高优先级部件的独立色键，即便它们暂时同色。
- 可见面图只记录最前方的像素。要揭开屋面、挪走灯具或更换不同形状的窗框，需从三维源另出完整底层或重算受影响遮挡。改窗洞尺寸连同墙段一起重烘，单换花纹可在原窗洞内换件。二维摆放顺序无法解决互相穿插的几何，必要时在三维阶段共同求可见面。

**月叶书店试作**　[书店模型与参数](../../.local/hd-pixel/sculta/bookshop/shop.py)把礼堂南墙的尖拱窗转 90° 装上东山墙，把八瓣日纹改成六瓣月纹。书架、梯子、条纹篷、摊灯、月牙书招及盆栽为新造型。另配 10 组材质色阶，仍从同一套 64 色中取色。首版屋顶实心部分盖住了月窗，在 Sculta 原生图也可见，已退到墙内。陡坡夜景出现的孤立杂点通过调整屋脊截面、瓦片搭接与铺石间距解决。两处都在三维源上修正，无屏幕补画。

**试作结果**　[并排查看器](../../.local/hd-pixel/sculta/bookshop/results/index.html) · [书店日夜](../../.local/hd-pixel/sculta/bookshop/results/bookshop-24.png) · [原大同尺度](../../.local/hd-pixel/sculta/bookshop/results/pair-day-16.png) · [Sculta 原生图](../../.local/hd-pixel/sculta/bookshop/results/shop-native.png) · [透明原图](../../.local/hd-pixel/sculta/bookshop/results/sprites/) · [完整工程](../../.local/hd-pixel/sculta/moonleaf-books.zip)

先把礼堂专属参数拆出，同时给造型与填色增加了六瓣月纹和补充色阶的支持。此后固定投影、填色与构件参数模块，制作第二栋期间三份文件的 SHA-256 均未变。新楼仍需建模、配置分组与材质并处理穿插。书店原版由 1,293 个命名实体组成，未按楼名或画面位置补图。两栋共用 45° 方位、30° 俯角和米制坐标。每米 16 像素时，画布 320 × 352，锚点 `(160,272)`；每米 24 像素时，画布 480 × 528，锚点 `(240,408)`。查看器的局部取景与书店单独对照裁掉了空白，下载保留原画布。

| 仅改变一项 | 16 像素／米 | 24 像素／米 |
| --- | --- | --- |
| 主坡瓦片和压条换赤铜色 | 日夜各改变 10,659 格，掩膜外 0 格 | 日夜各改变 23,972 格，掩膜外 0 格 |
| 坡角从 38.26° 改到 47.32° | 可见瓦行从 18 增至 21 | 同样从 18 增至 21 |
| 两侧窗洞从 1.37 米加宽 20% | 白昼改变 1,229 格，入夜 1,204 格 | 白昼改变 2,779 格，入夜 2,734 格 |
| 两盏门灯连支架上移 1.12 米 | 旧位 126 格与拆灯版对应构件全部一致 | 旧位 294 格与拆灯版对应构件全部一致 |

[测量数据](../../.local/hd-pixel/sculta/bookshop/results/measurements.json)按可见实体和 PNG 逐格比较。每行瓦及其金属搭边在坡面上的取样中位数均在对应行内。原坡最上排仅露出金属搭边，屋脊挡住瓦面。门灯旧位露出石墙、拱门和窗框，白天与拆灯版颜色完全一致。夜间仍受新灯位的散光影响，旧位分别有 66、164 格与拆灯版颜色不同，检查遮挡时应比较可见构件。换色不波及招牌小屋顶、屋脊或灯罩。

[项目与浏览器检查](../../.local/hd-pixel/sculta/bookshop/results/verification.json)覆盖 28 张图，全部通过 `auditPixelCraft` 的建筑及孤立像素检查，最高孤立杂点占比 0.138%。Edge 的 28 张画布和下载文件均与原图相符，另核查 20 组差分、同步拖动、局部放大和 390 像素视口。解压工程独立重建，57 个产物逐字节相同。直接打开 `bookshop/results/index.html` 即可离线比较。重建需另备 Sculta 0.5.1、Python 3.13、NumPy、SciPy、Pillow，包根目录运行 `python bookshop/build.py --cli path/to/sculta.exe`。工程与输出保存在本地 `.local`，未纳入游戏包。

**判断与边界**　用户认为书店效果可以。同风格固定机位下，石材、青瓦、窗件和灯光可沿用。原大第一眼主要靠书招、条纹篷与书架辨认书店。门廊和整块浅石底座仍接近礼堂，远侧门灯在宽窗版贴近彩玻璃。尚未计量节省的工时，未验证任意 GLB、其他屋脊方向、跨楼投影、角色遮挡或自动适配画幅。两栋与人物同屏的尺度、通行和遮挡留作场景接入时单独验证。未改框架或游戏。

#### 5.43.4 跨画风与外部三维模型

**问题与结论**　用户询问能否随游戏类型更换 B 的画法，以及能否任选外部模型做成指定像素风。用户确认的两组离线实验已完成。[离线对照查看器](../../.local/hd-pixel/sculta/atelier/results/index.html) · [源模型、绘制代码、原图和许可](../../.local/hd-pixel/sculta/moonleaf-atelier.zip)。同一书店能画出五种风格。四件外部静态 GLB 在逐件指定材质和比例后，能用原版 B 与书店同屏。四件均来自 Kenney，尚不能据此推断任意来源、任意模型均可自动转换。

**画风可以改到什么程度**　目前[构件参数](../../.local/hd-pixel/sculta/pixels/finishes.py)和[书店配置](../../.local/hd-pixel/sculta/bookshop/shop.py)可改屋坡、窗饰、灯位、材质对应色阶等。换主坡瓦色已验证。整体色板及索引、石墙砖缝疏密、投影后的轮廓清理、细线可见性、明暗分档与局部光照大多仍写在[填色程序](../../.local/hd-pixel/sculta/pixels/paint.py)里。若要做成可切换的画风，建议把项目的色板、各材质的暗中亮用色、边线、阴影形状、最小色块、纹理密度和细节优先级分开配置，保留原 B 作为回归基准。不同画法可有自己的材质规则。画风参考图用于确定这些选择，现有程序不会读一张图自动推断画法。

| 同一书店的示例用途 | 在目标尺寸优先保留 | 可主动省略或压低 |
| --- | --- | --- |
| 温暖的经营街区 | 招牌、营业灯、入口、不同货品的色块 | 石缝、屋顶过密的反光 |
| 低色数的策略地图 | 屋顶剪影、类别标识、阵营颜色、占地边界 | 单本书、窗棂、细碎投影，用几块明暗面代替 |
| 暗黑动作场景 | 拱门暗部与窄边光，给人物和危险提示留出明度与颜色 | 大片高亮玻璃、接近预警色的装饰灯 |

先定镜头下的像素尺寸与人物比例。若想把写实高楼画成短胖玩具屋，仍需改几何或重画轮廓。切换俯视、侧视或自由机位还要改投影和遮挡，并检查原来被挡住的面。角色要另处理脸、手、武器和动作中的逐帧稳定性。建筑静帧的结果不能替代这些检查。

**外部资产的实际门槛**　[当前读取与投影](../../.local/hd-pixel/sculta/pixels/raster.py)依赖 Sculta 的米制、Y 向上标记，假设每个网格只有一个几何分段，并按特定缓冲布局、节点变换与材质字段读取。没有通用场景树变换求值、UV 贴图采样、透明裁切或骨骼动画求值。相机和光照范围固定。B 按可见节点、材质名和构件坐标绘制，窗花和瓦片依赖局部参数。给外部文件改后缀或补一个标记都不能补齐这些信息。即使模型成功打开，未知材质也可能失去原来的图案和明暗。

- **优先挑选**轮廓、比例接近目标，屋顶、墙、玻璃和招牌可按物体、材质槽或面区分的静态模型。一个网格有多个可分材质也有用。模型面数和贴图分辨率本身不能说明好坏。
- **只有一张贴图时**，保留招牌等有用图案需要读取 UV 对应的颜色或制作区域遮罩。原贴图烘焙过光影时避免重复受光。若先在 Blender 渲染再缩小限色，可以快速判断轮廓和色块，不能据此声称有 B 的分材质控制或可独立改窗、移灯。
- **建议的接入方式**是用 Blender 或成熟 glTF 读取工具先展开场景变换、统一轴向、比例和落点，按实际边界留画幅与阴影余量。把原材质槽、物体或面组映射为石、木、玻璃等，另标需保留的窗花、招牌、灯位和屋坡方向。先看纯色分区图，显眼标出未识别区域，再套画风。只保存每个模型的映射与必要修正。材质名可辅助猜测，不能只凭颜色把蓝窗当成蓝瓦。外部资产先核对来源及改作、使用和分发许可。

**已确认的实验范围**　第一组固定[月叶书店模型](../../.local/hd-pixel/sculta/bookshop/results/shop.glb)和机位，比较精细 HD-Pixel 原版 B、明亮治愈经营、暗黑奇幻地牢、复古 16-bit RPG、极简强轮廓策略五种画法。第二组固定 B，使用有明确许可的外部建筑、家具、车辆和机械道具各一件，对照原始配色、转换结果和书店同屏，记录各件额外加工。采用原来的 16 与 24 像素／米、45° 方位与 30° 俯角，固定日间基准，标明各风格修改的光色。书店基准模型 SHA-256 为 `efa0336204f7113c2cf41c34fb3295530f6d2b3a562a663b0405406b7714af74`。只做离线试作，不改框架和游戏。

**实验一实测**　[同尺度五版](../../.local/hd-pixel/sculta/atelier/results/styles-16.png) · [24 像素／米](../../.local/hd-pixel/sculta/atelier/results/styles-24.png) · [屋面、书架与月窗](../../.local/hd-pixel/sculta/atelier/results/details.png) · [绘制规则](../../.local/hd-pixel/sculta/atelier/styles.py)。每档共用同一张可见面、深度与光照采样结果，透明轮廓完全相同。原版 B 重新渲染与上轮日间两张 PNG 逐字节一致。其余四版重新安排材质、轮廓、色块和光照，保留月窗的构图。均为静帧。16-bit 指视觉取向，未模拟具体硬件限制。

| 24 像素／米 | 实用色数 | 主坡相邻格异色率 | 仅换色无法还原的最小比例 | 原大观察 |
| --- | ---: | ---: | ---: | --- |
| 精细 B | 56 | 41.2% | 0% | 细瓦、书脊和金属压条保留最完整 |
| 治愈经营 | 46 | 22.3% | 51.8% | 鱼鳞状陶瓦、奶油墙与绿篷，入口变亮，浅色窗棂对比减弱 |
| 暗黑奇幻 | 44 | 30.9% | 60.5% | 冷色石材、断续的瓦面反光、暖窗与灯影，暗部书架较难逐本辨认 |
| 复古 16-bit | 27 | 22.4% | 46.7% | 大块绿色瓦片、分档阴影、紫黑边线，招牌清楚，书摊对比偏强 |
| 极简策略 | 20 | 3.4% | 52.6% | 主坡改为蓝色大面和金色菱纹，屋缘内收粗线，牺牲书脊、细窗格和瓦片 |

**如何判断画法是否改变**　同一主坡掩膜内，统计水平及垂直相邻格中异色的比例，描述色块细碎程度。另对原版每种颜色找到目标图中对应位置最常出现的颜色，允许多个原色映到同一目标色。这样已把单一全局调色板替换的误差降到最低。剩下仍不相符的格数除以 90,473 个不透明格即上表第三个数值列。两项都不代表画质评分。尚未证明同一新画法能无修改地跨模型复用。

**实验二实测**　[原配色与 B 对照，16 像素／米](../../.local/hd-pixel/sculta/atelier/results/external-16.png) · [24 像素／米](../../.local/hd-pixel/sculta/atelier/results/external-24.png) · [16 档街景](../../.local/hd-pixel/sculta/atelier/results/street-16.png) · [24 档街景](../../.local/hd-pixel/sculta/atelier/results/street-24.png) · [外部模型适配](../../.local/hd-pixel/sculta/atelier/external/build.py) · [逐件来源、缩放、贴图和材质映射](../../.local/hd-pixel/sculta/atelier/results/external.json)。原件来自 Kenney 以下四个资源包，原页和包内许可均为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。保留四份原许可、GLB 和所需外部贴图。

| 模型与原始资源 | 原材质槽 | 人工基础映射 | 24 档画布 | 额外处理与原大观察 |
| --- | ---: | ---: | ---: | --- |
| 青瓦住宅 · [City Kit Suburban 2.0](https://kenney.nl/assets/city-kit-suburban) `building-type-d` | 1 | 7 | 280 × 284 | 入口转 180°。从贴图色格和面朝向拆出主坡、雨篷与窗，按坡度排瓦。青瓦和绒红门篷与书店呼应，侧墙和窗框细节明显更少。 |
| 软垫长椅 · [Furniture Kit 2.0](https://kenney.nl/assets/furniture-kit) `benchCushion` | 2 | 2 | 50 × 52 | 直接指定木架与绒红坐垫。原件偏窄，三轴分别乘 5.4、2.9、3.6，改变了原比例。16 档能分辨红垫和靠背，木纹很弱。 |
| 顶灯出租车 · [Car Kit 3.1](https://kenney.nl/assets/car-kit) `taxi` | 1 | 8 | 110 × 80 | 读取车身和四轮的节点变换。贴图区分车漆、玻璃和轮胎，再按高度分离顶灯、按节点分轮毂。车身金色较抢眼。 |
| 街角扭蛋机 · [Mini Shop 2.1](https://kenney.nl/assets/mini-shop) `gacha-machine` | 2 | 6 | 31 × 57 | 保留内层扭蛋，按法线选玻璃可见面，两层罩体统一用铜绿色阶，另标旋钮。16 档只有 21 × 38，罩体和内件容易读成一块。 |

映射数只计手工指定的材质名或贴图色格，不含旋转、定标及按高度、法线和节点细分的规则。未计人工用时。四件均未增面或重建部件。外部适配器读取这批模型的场景节点、材质槽与色格贴图，给已有 B 提供可辨别的区域。原配色图用相同机位、定标和裁切重新打光，保留边缘覆盖率，透明罩只做单层透明合成。未复现完整 PBR 与折射。B 成品用原色板和二值透明。小件在对照板逐行整数放大，在街景按原大摆放。地面、绿化和近似接触阴影由[街景脚本](../../.local/hd-pixel/sculta/atelier/street.py)补绘，没有改动五件单图的可见像素。

**核验与复现**　[色数、细节与图像哈希](../../.local/hd-pixel/sculta/atelier/results/measurements.json) · [核验报告](../../.local/hd-pixel/sculta/atelier/results/verification.json)。解压后打开 `atelier/results/index.html`，可切换两档、任意两种书店画法、外部单件和街景。书店预览裁去顶部空白，下载保留完整 PNG。重建时在解压根目录运行 `python atelier/build.py --out regenerated`。实测 Windows、Python 3.13.7、NumPy 2.5.0、SciPy 1.18.0、Pillow 12.3.0，直接使用包内 GLB，无需联网或重装 Sculta。其他系统的文字字体可能影响对照板。

- 两档共 12 张建筑和 6 张道具用对应角色及 `--check-specks` 检查，两张整街按 `scene` 默认阈值检查，均通过。五件素材逐图核对落点、边界和全部可见像素，两档均无缩放、遮挡或改色。
- 场景检查依赖画幅。初稿连续草地过大，书店金边与车漆也占用较多亮色。补全街对面、过街线和花园步道，压低花草亮色后，16、24 档最大连续色块占 1.60%、1.70%，高饱和亮色占 0.456%、0.471%。将成品裁回原近景，亮色占 0.668%、0.690%，仍超 0.50% 门槛。若实际游戏采用紧镜头，应另调车漆与装饰亮度并在游戏画幅复测。
- 系统 Edge 验证本地文件入口、390 像素宽布局、背景切换、原大到 8 倍的六档缩放、同步拖动与居中。28 幅画布的透明度和完全不透明区域 RGB 均与对应原图相符，28 个下载逐字节一致，无页面错误。解压到独立目录重建的 38 个输出逐字节一致。最终包 72 项，CRC 与文件内容通过，含单独的核验报告。

**判断与下一步**　优先选轮廓合适、材质槽或色格可分的静态模型。长椅最容易配材质，玻璃叠层和同色异材更依赖专门处理。书店换画法和外部模型复用 B 已分别成立，两者交叉复用仍待验证。未测写实贴图、扫描件、骨骼和动画。用户认为目前的两项试作已足够，未指定新增画风或要求继续扩样。本轮未改框架或游戏。

#### 5.43.5 离线填色与实时三维像素渲染

**问题与结论**　用户询问书店 B 与 VulcanForge 的 Godot 演示及 t3ssel8r 的技术有何区别。应分开两个决定。一是瓦片、窗棂、树叶和阴影在像素格中如何画。二是哪些信息留到游戏运行时，哪些在制作时就算成图片。三者都可以利用三维形状决定像素外观。B 在制作时处理可见面并交付单件 PNG，两部演示在三维场景中呈现角色、地形和光影。现有 B 可以继续用作固定视角素材和美术参考。用户没有要求迁移引擎或开始实时化。

**证据与区别**

| 对象 | 可核查的做法 | 能推到哪一步 |
| --- | --- | --- |
| 月叶书店 B | [三维投影与光照](../../.local/hd-pixel/sculta/pixels/raster.py)按 96 像素／米从相机和太阳方向分别求深度。[填色](../../.local/hd-pixel/sculta/pixels/paint.py)在 16 或 24 像素／米的每一格中，结合覆盖、位置和部件优先级选可见面，保护窗棂、书脊等细线。按实际坡面排瓦，按受光、遮蔽和材质选色阶。 | 单件日夜、改窗和移灯均为离线重算。模型仍在源工程中。[这张街景](../../.local/hd-pixel/sculta/atelier/street.py)把独立精灵按锚点合成，地面阴影近似补绘。游戏可平移画面和移动单件，已导出的 PNG 不含背面或整条街的遮挡关系。 |
| [VulcanForge 的 Godot 演示](https://www.youtube.com/watch?v=5chwqmVVho8) | 作者说明使用 Yūgen 地形、AtPlayerSaturn 光束插件，其余素材、动画和着色器自制或深改。[预览一](https://i.ytimg.com/vi/5chwqmVVho8/hq1.jpg)、[二](https://i.ytimg.com/vi/5chwqmVVho8/hq2.jpg)、[三](https://i.ytimg.com/vi/5chwqmVVho8/hq3.jpg)可见角色、训练靶、草地、树影和斜光。 | [Yūgen 本人](https://www.youtube.com/watch?v=TV3QyGNMAwo)说明地形工具受 t3ssel8r 启发。[插件](https://github.com/ToumaKamijou/Yugens-Terrain-Authoring-Toolkit)提供分块高程、地表绘制、草叶实例等。[AtSaturn](https://www.patreon.com/SaturnsMind/posts/procedural-quad-137356340)发布过四边形光束插件。原片说明未给出实际插件版本、相机算法、描边方式或内部分辨率，无法确认两者着色器实现相同。 |
| [t3ssel8r 公开的 Unity 工程](https://www.youtube.com/watch?v=ERA7-I5nPAU) | 示例用 Blender 制作模型，导入时烘焙几何细节。引擎绘制草叶和树叶精灵，[着色器](https://www.youtube.com/watch?v=ZsMHY4LDyRE)按受光改变边缘颜色，并生成苔藓。[地形工具](https://www.youtube.com/watch?v=mZjSmJ3dxHw)把低分辨率高度图用 Marching Squares 转为台地与斜坡网格。 | [相机演示](https://www.youtube.com/watch?v=NutO1jzuVXU)以 640 × 360 渲染整幅画面。先将相机对齐低分辨率像素格，在放大显示时补回偏移，减少平移时的细线跳动。该数值属于本次演示，和 B 的每米像素数是两种单位。它也不保证旋转、运动物体或细小高光绝无闪烁。 |

**同一张阴影图可以回答不同问题**　B 从太阳方向投影建筑，比较屋瓦、墙面等可见表面的深度，决定该格是否受直射光。结果用于选色，当前成品未保存可供整街查询的太阳深度图。[God Rays 原片](https://www.youtube.com/watch?v=fSNdZ82I-eQ)说明，t3ssel8r 将四边形投到场景中，采样太阳视角的阴影图来表现空气中可见的明暗光带，保留硬边，并按镜头角度、时段和雨量调节。作者明确说此效果不用射线投射或光线追踪。[粒子照明](https://www.youtube.com/watch?v=0xJqzUHJ2fI)另用相机深度和法线处理局部光，其可选屏幕空间阴影才会沿深度图步进。两种效果应分开理解。

**运行时风格还包括时间**　[夜景演示](https://www.youtube.com/watch?v=VEP4INri_1U)把动态灯光叠加到基础着色上，降低灯位与强度的更新频率，并将亮度分档。[角色动作](https://www.youtube.com/watch?v=1FrIBkuq0ZI)保留关键姿势，在引擎中按武器轨迹生成挥砍拖影。稳定的平移、刻意跳帧的动作、分档的光照可以同时存在。此前 B 两次出图一致的检查只覆盖固定状态。

**项目取舍**　若镜头只跟随角色平移，且书店造型固定，保留 B。可按需从同一模型额外输出未烘焙底色、材质、深度、法线与自发光，运行时在可见面上给提灯选色，避免把已有直射光加两遍。仅有当前视角的图层无法恢复墙后几何。若必须绕楼、动态揭顶、让阳光穿过会摆动的树冠并投到人物与墙面，则需保留能解释这些遮挡的三维几何，可先用简化遮挡体，也可为完整场景做实时渲染。模型、材质语义和色阶均可沿用，逐格投票、细线清理与动态采样要重新设计和验证。只做低分辨率缩放无法还原这些控制。

**证据边界**　依据现有代码、试作结果、作者说明、字幕、插件文档及公开视频预览图。未取得两个完整游戏工程，未实测其连续帧稳定性或目标设备开销。后续用户决定见下节。

#### 5.43.6 保留 B 与可选实时像素世界

**用户决定**　保留离线方案 B。同时吸收 t3ssel8r 公开的相机、光照、植被、地形和动画思路，提供后续项目可选的实时像素渲染系统。沿用上节的一手资料，代码和样景独立制作。

**已实现**　[工具与选型](../../tools/asset-pipelines/README.md#三维模型的两条像素路线) · [插件接入](../../packages/plugin-pixel-world/README.md) · [日晷林地源码](../../packages/plugin-pixel-world/example/) · [本机离线演示](../../test-results/pixel-world/index.html)。固定角度用 `npm run pixel:b`，二维舞台仍可用 `pixel-stage`。三维分支沿用 Three.js 和 WebGL 2，由 GameHost 按需注册 `@game-kit/plugin-pixel-world`。新打包的 SDK 选择 `--plugins pixel-world` 后才为游戏加入 Three.js 及其类型。纯数据与 GPU 层分开，光效和动画不判定玩法。未升级既有仓外游戏，也不要求把 B 的 PNG 搬进三维运行时。

- 书店 B 的投影、材质规则、样本 GLB 与数据配方在 [pixel-b](../../tools/asset-pipelines/pixel-b/) 中独立保存，旧实验仍在原处。默认生成的日夜两档共四张透明图与 §5.43.3 的书店原图逐字节相同。对任意 GLB 的适配范围仍见 §5.43.4。
- 实时管线在视平面对齐格点，显示阶段补偿小数偏移。太阳和相机两次绘制均计算同一风动和蒙皮。表面颜色、轮廓权重、法线、自发光与深度用于分档照明和受光描边。太阳深度同时用于地面投影和 24 层受遮挡的光束。局部灯和萤火使用同一批可见面数据。每视区最多 16 盏局部灯，不逐灯绘制阴影。
- 按高度格生成台地、坡面、岩壁，可编辑并按实际三角形查高度。植被按种子、遮罩和高程布置。姿势轨道支持定帧、保持、插值和循环，拖影从刀刃两端的历史位置生成。示例展示提灯游侠、风动草木、日晷和池塘；是渲染样例，未加入关卡或碰撞系统。

**验证**　`npm run pixel:world` 从 Vite 正常入口打开，`npm run verify:pixel-world` 可重建离线演示、[实机画面](../../test-results/pixel-world/controls.png)、[出剑帧](../../test-results/pixel-world/sweep.png)及[读回数据](../../test-results/pixel-world/verification.json)。系统 Edge 验证暂停、逐帧、日夜、旋转、灯光、风、光束、抬高／降低和还原地形、390 像素宽布局及卸载。独立 4 倍放大斜视相机测试，连续七个位置各有 6,912 个目标像素，每次位移四分之一逻辑格，重心移动一个显示像素。改变太阳方向后 4,320 个像素的红通道差值超过 35。WebGL 错误 0，退出后残留画布 0。

`npm run check` 的 37 个类型项目和 50 个边界入口通过。首次全仓测试有两项既有用例超过 5 秒，未改断言或超时；`npm test -- --maxWorkers=3` 通过 117 文件、873 项，含插件、SDK 打包与选用隔离。`build:starter`、`build:starter:standalone` 及 `test:e2e` 三项均通过。未测低端 GPU、移动真机、抖音或正式游戏场景的性能，亦未证明任意旋转时细线绝不跳动。

**后续选用**　框架能力已交付。游戏采用哪条路线取决于固定机位、跨物体遮挡、场景规模和目标硬件。正式采用实时路线前，用该游戏的实际镜头、角色尺寸和最密集画面复测帧时、遮挡与轮廓稳定性。尚未收到对新样景的美术评价。

#### 5.43.7 手动调色与布光

**用户决定**　保留两条路线，并为 B 离线绘制和 Pixel World 都提供可以自己动手改颜色、改光照的工具。

**已实现**　`npm run pixel:studio` 打开[本机调色台](http://127.0.0.1:5198/)。[操作说明](../../tools/asset-pipelines/README.md#手动调色与布光) · [实时配方接入](../../packages/plugin-pixel-world/README.md#复用调色台配方)。新建仓外 SDK 项目用 `npm run gk:pixel-studio`。两个页签各有草稿、原版对照、撤销重做、还原、PNG 与配方文件。草稿仅存在当前浏览器和地址，跨项目应保留 JSON。两条路线光照模型不同，不套用同一张成品滤镜，不互相导入。源模型、材质定义和原有游戏不自动改写。

- [方案 B](../../test-results/pixel-studio/offline.png) 按原材质与受光计算索引图。点建筑选色格，既能改一格也能整排联动；同格跨材质共用。可调直射光、接触暗部、夜间门灯与窗光。`--model`、`--recipe` 可指定匹配的模型与材质，沿用 §5.43.4 的适配边界。调色即时重映射，光照变化需等 Python 重算。`npm run pixel:b -- --look <配方.json> --out <新目录>` 批量出图。浏览器单张导出不带预览底色。[改色实机](../../test-results/pixel-studio/red.png)
- [Pixel World](../../test-results/pixel-studio/world.png) 使用日晷林地的真实几何、相机和光照。定帧或播放时调直射、环境、局部灯的颜色与强度，日照、太阳方向、光束、明暗分档、描边、亮度与饱和度。有[落日琥珀](../../test-results/pixel-studio/sunset.png)、[蓝调月夜](../../test-results/pixel-studio/moon.png)与青灰薄雾预设。`applyPixelWorldLook(world.lighting, look)` 应用到游戏。它只调整受光和显示，不替换模型材质、灯位或镜头，不含场景编辑器。

**验证**　Edge 从调色台入口改色、调灯、对照、还原、撤销重做、导出后重新导入，复核错误配方不覆盖现状、刷新保留草稿、两页隔离与 390 像素宽度。B 未指定配方的四张图仍与原基准文件逐字节一致；改色改光后下载的日夜两档透明图与同配方 CLI 批量出图逐像素 RGBA 相同。实时分支调灯色和太阳方向可见变化，重载与回读同姿势一致，播放时连续帧不同，PNG 有效。`npm run verify:pixel-world`、`npm run check`、`npm test -- --maxWorkers=3`（873 项）、两种 starter 构建与 3 项 E2E 均通过。本次未替已有仓外项目升级 SDK，未在具体游戏关卡内做美术验收。

#### 5.43.8 方案 B 优先由 AI 改稿

**用户纠正**　B 的手动调色很难上手，不知道从哪里调。后续先让 AI 动手，用户用画面和自然语言表达方向，不把学会调 64 个色格当前提。Pixel World 不在本次改动内。

**取舍**　书店的屋瓦、绿植和书脊会共用同一套色格。只给色板贴标签、加更多滑杆或让 AI 模拟点鼠标都不能保证局部不串色。保留原光照和材质计算，根据 GLB 可见面的归属在着色后分区。由当前助手理解自然语言；工具负责列出实际部件、执行可重复的结构化调整、生成同机位日夜候选，统计改动和检查指定保护区。以原配方或上次选稿为起点，输出完整可回读的配方。调色台先看部件与候选，再选是否精修。无新增模型或联网需求。

**已实现**　[面向 AI 的工作流](../../.agents/skills/pixel-art/SKILL.md#色板与光照) · [命令和配方规则](../../tools/asset-pipelines/README.md#方案-b-由-ai-改稿) · [样例改稿单](../../tools/asset-pipelines/pixel-b/shop-edits.json)。`pixel:b -- --inspect` 查询模型可见部件、所用材质、位置、昼夜主色与当前调整。`--edits` 在一次模型投影中生成 1–6 个独立候选；`--look` 可以接着用户选定的一稿往下改。每个方向有完整配方、两档日夜透明图和相对于本轮起点的分部件像素变化数。`protect` 指定部件发生变化则拒绝整轮。新稿不覆盖非空目录。

[调色台](http://127.0.0.1:5198/)原来的共享色板收进高级手调。可[点选部件并检查范围](../../test-results/pixel-b-review/range.png)，复制含当前配方的改稿单到聊天；也可直接说修改意图。用 `--review` 或导入 `review.json` [看原稿与候选](../../test-results/pixel-b-review/review.png)。网页不代替对话助手，不会发送用户输入。按识别到的可见面改色并保留材质明暗，分区后成品总色数可能超过 64；没有分区规则的兼容模型按材质分组，重合材质要先补配方规则。

**验证**　[书店日夜对照](../../test-results/pixel-b-review/compare.png) · [改稿包](../../test-results/pixel-b-review/review.json)。书店可选 17 个部件。陶红、靛蓝两稿白天只改屋瓦与屋脊，夜里另改长窗玻璃；书本、盆栽、月窗和墙体零变化。靛蓝稿作为[下一轮起点](../../test-results/pixel-b-next/compare.png)时四图逐字节一致，只提亮夜窗后两档白天零变化。刻意让全局光照影响受保护墙体，已拒绝且无文件写入。默认图及上版手调配方各四张仍逐字节一致。错误部件、色码、数值、重复稿名拒绝，局部覆盖可独立清除。

Edge 实测点选、范围、复制、载入候选与续改、撤销、对照、刷新、错误来源拒绝、旧配方、高级手调、切换实时页及 [390 px 布局](../../test-results/pixel-b-review/narrow.png)。网页四张陶红稿、范围预览时导出的原稿、旧配方夜景与 CLI 的 RGBA 逐像素相同。示例为工具验证，不是用户选定的画风。下一次按用户指定资产和意图出稿，不要求手动调参。

#### 5.43.9 离线与实时像素画风升级

**范围**　保留 §5.43.6 的双路线和 §5.43.8 的 AI 优先改稿。以下是研究与建议，授权试作的具体范围和结果以 §5.43.10 为准，不替换当前可复现基准。

**先做什么**　离线 B 优先把已在书店试过的材质画法交给 AI 选择，实时 Pixel World 优先区分不同材质的受光、边缘和细节。共同约定「暗部往什么色走、什么东西最亮、哪里要省笔」，分别实现。不要把两套配方合成一个全局滤镜。

- [书店五版局部](../../.local/hd-pixel/sculta/atelier/results/details.png)里，瓦片的形状和密度、书脊的分组、窗花的亮暗取舍一起变了。§5.43.4 的 24 档同模型实验中，即使用每个原色对应的最佳单一目标色，治愈经营版仍有 51.8% 的不透明像素无法复现。这个数字说明全局换色的表达边界，不是画质分，也不衡量现有分部件调色。正式 [B 填色](../../tools/asset-pipelines/pixel-b/paint.py)已经按坡排瓦、按墙排石、按窗孔画图案；[分部件调色](../../tools/asset-pipelines/pixel-b/looks.py)作用在取色阶段，不能让 AI 直接把直瓦换成鱼鳞瓦。历史试作依赖书店节点，不能当成通用预设。
- [林地实机入口](http://127.0.0.1:5197/)已有受光描边、草木风动、光束、投影和动态灯。当前[表面数据](../../packages/plugin-pixel-world/src/material.ts)保留了底色、描边量、法线与自发光；[照明](../../packages/plugin-pixel-world/src/lighting.ts)按统一档数计算直射、天空和局部光，后段没有石、铜、草叶等身份。[样景](../../packages/plugin-pixel-world/example/valley.ts)还把多种构件按几何形状合批。若要用材质专属的明暗色、边线和笔触，既要能标出它们，也要能在着色时用到，不能只改调色台。

**B：让 AI 改画法，不只改颜色**

1. **把纹样从颜色中拆开。** 保留原始 `Grid` 选面、深度、法线、日照和部件保护。在索引落色前按模型局部坐标绘制。先试主坡一种材质：取[原版石板](../../.local/hd-pixel/sculta/atelier/results/sprites/hd-24.png)与[经营版弧口瓦](../../.local/hd-pixel/sculta/atelier/results/sprites/cozy-24.png)两种瓦形，试作时统一成原版青色阶和光向（历史图颜色不同），保留屋脊，不改外轮廓。`roof` 还包含脊饰，不能把整张部件遮罩都刷上瓦。先验证这一笔，再抽取可供不同房屋复用的坡面方向、搭接、错列和缺口规则。只有材质名、没有坡向或可用坐标时让 AI 报缺项，不贴屏幕空间花纹冒充适配。
2. **把细节留给识别点。** 月窗、书摊和门口优先。24 px/m 看见瓦口、少量短铜光、书架前沿；16 px/m 仍单独画，阴坡合并连续暗瓦，远排书先成组再留几道书脊，去掉一般石缝，不抹掉月牙负形和窗棂。对拱、圆框这类有明确路径的线检查台阶长短和断点；不全图磨皮、锐化或加一圈黑。小尺寸若读不出店种，先改书摊、招牌的比例和遮挡，不能靠调亮硬救。
3. **夜景先画光落在哪里。** 现有窗光有屏幕高斯扩散，门灯按最近灯位、法线、距离和遮蔽估算。把灯芯、窗玻璃、受光的门框与台阶分开；先用允许受光的部件、法线朝向和深度断层约束色阶，处理不了墙角遮挡再按灯位离线求可见性。要求「只亮玻璃」就不许改墙；要求「灯照到门槛」才把门槛列入允许变化区。压住长排窗的最高亮度，给月牙和进门落脚处留暖亮色。
4. **留可撤销的精修。** 用模型局部锚点和材质内的加亮／压暗／留白遮罩补门框、窗花、招牌，不改末张 PNG；精确到像素的例外按机位、密度和源版本单列，锚点或轮廓失效要报告。若只需固定机位和预制光照，仍交透明成品。要移动提灯才另交未受光底色、修整法线、发光遮罩；地面投影与建筑本体分开，需同一光向，避免相交阴影重复压黑。不要拿日间成品再打一遍光。

**AI 操作提案**　沿用现有查询、保护、独立候选和选稿续改；查询再列出哪些面支持哪些笔法、当前分档和锁定范围。例：「保留青绿色，瓦变圆，阴面安静一些，月窗和书不要动。」AI 先交同色不同瓦的原大对照与保护区差分，再按选择调色，而不是请用户调瓦宽或阈值。图案改变不是修改 GLB，改屋顶剪影、掀起屋角或换门拱比例则回模型。现有 `pixel-b/v1` 不认识新笔法，旧配方与默认图保持原路径，新选项另做版本处理；第一轮不动旧稿，不把未支持字段当可用命令。

**Pixel World：让景物有各自的画法，保证动起来也成立**

在当前 Chromium 样景切换昼夜、视角、光束与局部灯。日间初始构图里，小径通向拱门金环，左侧橙树与大片绿树有明确区分，右下只露出一小片水。保留这条视线和橙树，不把最花成本的倒影当成第一步。以下顺序是制作建议，非性能实测；截图不证明连续帧稳定或存在闪烁。

1. **先解决林地的主次。** [草木生成](../../packages/plugin-pixel-world/src/vegetation.ts)已经有树冠分团、朝上修过的法线、草花成片与实例化。下一步是让草根从落点拿地表色和坡面朝向，根部贴地，草尖才跳亮；近处成簇破边，远处压缩明暗，收掉逐叶高光。按种植点预取，不需要移植其他引擎的虚拟纹理系统。树木分出压低横展、细高和偏冠三种轮廓，亮叶只长在朝阳的团块边；场景布置让出游侠与拱门之间的路。正交镜头下远景不会自动变小，用相对焦点的深度控制对比，以实际投影尺寸和缩放档控制纹理细度，别按透视距离硬切。
2. **让石、铜、叶、人物分别选色。** 首先只在样景给实例或顶点带材质类别，灯杆金属与石柱不因共用方块就同样受光。先实现简单的分材质亮暗对照：石材亮面暖灰、背面偏紫且少高光；黄铜从深红棕跳到短金边；苔与草在背光处偏青，游侠与提灯保持可读。再考虑按材质和光档查离散色带。颜色决定不能只看一张底色：绿斗篷不能因接近草色而跟着调。沿用已有深度差、法线差和受光边，凸角顺光提亮、凹面接缝压暗，远处减线，不对所有三角形加黑框。避免改变无标记模型与旧 `pixel-world/v1` 的外观。
3. **只为必要数据付费。** 现有两张 RGBA 表面缓冲的通道已分给底色、描边、法线和自发光。只影响局部纹样的在几何阶段做；若照明阶段确需类别，先在试作路径比较重编码法线或额外分类缓冲的精度和开销，不直接挤掉描边／发光，也不按物件拆成大量绘制调用。色带预制时约定色域，避免给已经是显示色的样本再做一次转换。先测无新缓冲的草地贴色版，分材质再单开对照。
4. **氛围按镜头加。** 远林压对比、略向天空色靠拢，保留树下暗锚点；大块缓慢的云影只调直射，让地面、树冠与光束共用同一个世界位置和时钟，不让雾盖住角色。夜间让日晷和手灯分别承担地标和近身照明，先收萤火的照地范围，灯体仍可动。现有局部灯并不逐灯计算遮挡；若实景隔墙串光，先给关键手灯做限定遮挡，不给所有灯加阴影贴图。
5. **水面先做岸，后做镜。** 当前水是带分拍波纹的平面。先从地形与水位关系得到浅岸、深水、岩边反色与少数断续的水平亮线，地形修改后一起更新；不能从已经被不透明水面覆盖的最终深度推断水底。水面成为主景才试限定反射对象的低分辨率镜像相机，再分段扰动，限制亮度。多一次绘制有成本，须防岸外漏反射、递归和背面错误；当前小水角不必全景重画。

**动态与 AI 审稿**　现有[视图与太阳投影取整](../../packages/plugin-pixel-world/src/world.ts)继续保留。对照时保存镜头、场景种子、时间、姿态和灯位，不把这些塞进光照配方。AI 从相同起点交静帧和相同输入的原速片段，按材质／灯组改稿。保护「角色材质不变」检查输入；光影联动仍会改变最终像素，不能声称和 B 一样整块 RGBA 不变。若要求「角色观感不变」，还要同姿势检查明度、轮廓和背景反差。

- 固定姿态、太阳、风与灯，慢平移、慢转、拉远分别看日晷细环、草尖和剑身，平移对齐位移后查局部跳点。单看现有 [平移读回](../../test-results/pixel-world/verification.json)不能推出转动也稳定。固定相机后逐一恢复风、日照、提灯和挥剑，区分有意动作、阴影跳档和纹理爬动。保留整数倍率对照，再看目标窗口的实际倍率。
- 静景笔触用世界或模型局部坐标，移动角色用局部锚点或 UV。角色若在纯平移中破碎，先试只给表现根节点一次对齐，武器、手灯和残影共同跟随，不逐骨骼取整，不改逻辑、碰撞或输入。旋转时细环反复断掉优先改最小投影宽度、简化副环，勿承诺任意角度无跳变。日照慢变跳档先区分投影边和色带阈值，再分别试有限采样或过渡带，不全屏加时间模糊。
- 原景、仅改草、再加分材质照明、最后加氛围依次比较。同机位、分辨率、实例数、灯数和预热条件记录帧时中位数、P95、绘制次数与新增缓冲；以目标设备预算决定是否启用，不用另一引擎或开发机代测。风动和主、影两遍必须同步。

**画风和试作顺序（建议）**

| 方向 | 书店 B | 日晷林地 Pixel World | 主动舍弃 |
| --- | --- | --- | --- |
| 月窗与日轮 · 染色玻璃绘本（首选） | 青瓦铺大色块，月窗、招牌和铜扣像嵌上去的彩片；门灯只暖近处 | 叶团分青绿阴面和黄绿亮面，暖石拱围一圈断续金光；游侠的手灯在阴处最清楚 | 每片瓦、每片叶都同样精细；金属整圈泛白 |
| 雨后珐琅 | 深靛瓦保留几道顺坡湿亮边，干檐与湿石路分开，暖窗落在门前 | 低处冷湿，岸边断光，少数水面接住金环倒影，树下仍保留黑位 | 全图加蓝、全材质一起镜面、整屏泛光 |
| 限色木版画 | 屋面留大块空色，月牙和书页用负形，阴面局部顺坡排线 | 树群近似剪影，草和岩石共享少数暗色，红旗和提灯用点色 | 细窗格、逐叶高光、满屏抖色。运动时若排线游移先去掉它 |

先选第一支是为了用已有月窗和日轮检验同一套美术语言，**不是**给所有游戏定风格。两条线各有一组前后对照，不比较不同题材谁更漂亮。具体交付与先后见[升级大纲与实施路线](#54310-升级大纲与实施路线)。

**一手资料与取舍**

- [Wube：Factorio 美术工作流](https://www.factorio.com/blog/post/fff-146)及[拆分树影](https://factorio.com/blog/post/fff-227)：渲染输出链接到可返修的局部明暗遮罩，阴影分层处理。借鉴非破坏性流程，不采购同套软件。
- [Tiffany Inglis：Pixelating Vector Line Art](https://src.acm.org/binaries/content/assets/src/2012/tiffany-inglis.pdf)：低分辨率曲线的毛刺、台阶和缺口。仅用于有路径的线稿，不是整幅 GLB 自动重绘算法。
- [Motion Twin：Dead Cells 的场景色彩](https://www.gamedeveloper.com/production/art-design-deep-dive-giving-back-colors-to-cryptic-worlds-in-i-dead-cells-i-)：视差背景灰度图配渐变映射、手绘法线与可读性分工。[Arc System Works：GDC 2015 第 17–24 页](https://media.gdcvault.com/gdc2015/presentations/Motomura_Junya_GuiltyGearXrd.pdf)：主动设计法线、受光阈值和阴影色。借鉴可控的明暗，不照搬角色独立光源。
- [Epic：风格化草地](https://dev.epicgames.com/community/learning/talks-and-demos/XayP/fortnite-simple-stylization-techniques-in-unreal-engine-5)与 [David Holland：3D Pixel Art Rendering](https://www.davidhol.land/articles/3d-pixel-art-rendering/)（[草地](https://www.davidhol.land/articles/3d-pixel-art-rendering/3d-pixel-art-grass_hu_c7d5cd6a1b4e1476.webp) · [水面](https://www.davidhol.land/articles/3d-pixel-art-rendering/3d-pixel-art-water_hu_4eac11b4e5bee1b2.webp)）：地表颜色、法线和草根受光，凸角、云影与正交倒影，亦有光束逐层处理成本的反例。外链是作者效果，不是本仓输出。
- [ProPixelizer：相机与物件分别对齐](https://propixelizer.github.io/docs/usage/eliminate-pixel-creep/)与 [Lucas Pope：全屏抖色经验](https://blog.playstation.com/archive/2019/10/17/lucas-pope-on-return-of-the-obra-dinns-art-style)：单独处理运动物体与根节点，图案在全屏和运动中另验。不能把相机平移通过外推到全部姿势。

#### 5.43.10 升级大纲与实施路线

**第一批选稿已确认。** 用户保留[月叶书店 B0 原建筑＋B3 局部夜灯（右）](../../experiments/moon-sun/selected/book/compare-night-16.png)和日晷林地 W3（[日](../../experiments/moon-sun/selected/grove/w3-day.png)／[夜](../../experiments/moon-sun/selected/grove/w3-night.png)）。这是后续制作的对照基准，不改 §5.43.6–8 的默认画面、调色台、B 的 AI 改稿或仓外游戏。注意[书店旧审稿页](../../test-results/moon-sun/book/index.html)展示的是整栋 B3，不是选稿。[林地交互页](../../test-results/moon-sun/index.html) · [实验源](../../experiments/moon-sun/)。

**大纲**　先用同一条美术要求做出两组能挑选的成品对照，再把有效画法变成可返修、可复用的工具。示例要求：「暗部连成大块，暖亮色留给入口、金属短边和提灯。」B 负责固定机位的笔触、留白与局部精修；Pixel World 负责转镜时仍可辨的材质、空间与动作；AI 负责按意图改稿、保护、比较和续改。共享的是美术要求和看图方法，**不共用运行时、配方或成品滤镜**。保留手调和旧项目行为，不换引擎、不引入新模型、不升级仓外游戏。

**建议分两次交付。** 第一批交能看、能动、能单独取舍的改前改后；第二批只把通过的项目接入正式工具，并用第二个场景和一次真实返修验收。可只留下其中一条路线或其中一步。技术检查说明改动可靠，不能代替用户选画风。

##### 第一批：看得见差别吗

**0 · 固定基准。** 从当前入口重新出图和录制。原稿与候选各用独立目录，记录输入文件版本、画幅和复现方式。书店沿用同一 GLB、材质配方、45° 方位与 30° 俯角，锁定光向、青色阶、画布和锚点。林地固定种子、地形、时钟、镜头路径、日照、灯位与动作采样时刻；同机同窗口录两遍原版，分清自然帧时波动与改版开销。历史五版说明画法可变，不当作本次单因素对照。

**林地实测基准**　开工时隔离保存原版 `src` 和 `example`，从这份源构建 [W0 昼夜基准](../../test-results/moon-sun/reference/frames.json)。[六秒路线](../../experiments/moon-sun/route.ts)先走近拱门，转镜看日轮，3.5 秒开始挥剑，最后拉远。种子 327，昼夜日照 0.83／0，逻辑画面 480 × 270，整数放大到 960 × 540。每段 24 fps 共 144 帧，按场景时钟取样，动画速度不随编码速度变。首帧与挥剑帧保留 PNG，WebM 用来看时序。另做日间独立计时：系统 Edge 156、RTX 5060 Ti、各预热 24 帧再取 144 个 `requestAnimationFrame` 间隔。[首次](../../test-results/moon-sun/reference/initial-timing.json)和[复测](../../test-results/moon-sun/reference/timing.json)中位数均 10.0 ms、P95 均 10.1 ms；开场 57 次绘制，场景中 3,411 个实例、11 盏局部灯。这是本机呈现节奏，不能据此推算 GPU 单帧耗时或目标设备上限。

**1 · 两条线可并行。** 每条线先做最小改动，再做叠加版。编号仅供审稿，不是新增命令。先在独立试作路径验证，不先设计通用参数编辑器。

| 对照 | 具体改动和入口 | 必须保住的东西 |
| --- | --- | --- |
| B0 → B1 | `npm run pixel:b` 重出原版。沿 [paint.py](../../tools/asset-pipelines/pixel-b/paint.py) 的可见坡面坐标，只把主坡直瓦改成错列弧口瓦 | 青色阶、明暗方向、屋脊、招牌小屋顶、月窗、书架及外轮廓。按实际坡面判定，不能只用 `roof` 部件名 |
| B1 → B2 | 只收主坡阴面碎线，近处留下几处亮瓦口。16 和 24 px/m 各自安排笔触，不缩图 | 月牙开口、书招、书摊和台阶在街景原大仍可辨；不同时改门灯和墙色 |
| W0 → W1 | `npm run pixel:world` 打开日晷林地。在[植被生成](../../packages/plugin-pixel-world/src/vegetation.ts)时让草根继承落点地色与坡面朝向，草尖保留亮色 | 种植位置、密度、风、地形与镜头不变；橙树、小径、游侠仍清楚。不要靠减草或调亮整景取胜 |
| W1 → W2 | 从[样景构件](../../packages/plugin-pixel-world/example/valley.ts)标出石、铜、叶，沿[表面写入](../../packages/plugin-pixel-world/src/material.ts)到[照明](../../packages/plugin-pixel-world/src/lighting.ts)传递类别，分别试暖石、短金边、青绿暗叶 | 太阳和灯不动，人物材质不改。保持合批、描边和自发光；比较新增缓冲的代价。转镜看金环，夜间看手灯与剑身 |

**2 · 同屏选稿，第一批到此可独立交付。**

- **书店看图包**：三版各交 16／24 px/m 的日、夜透明原图，共 12 张；附同尺度街景、可切换对照、主坡差分及可复现输入。先看原大，再放大定位。B1/B2 对 B0 的非主坡 RGBA 差异必须为零，透明轮廓和锚点一致；若差分越界先修选面，不扩保护范围掩盖问题。
- **林地实机包**：三版同机位昼夜各一帧，附相同路径的原速片段和可操作入口。沿小径走入树阴 → 缓转露出日轮 → 提灯挥剑 → 拉远；白天与夜间分别复看。另固定角色和风只动镜头，固定镜头再恢复动作，查草尖爬动、日轮断线、武器脱节和阴影跳档。记录设备、内部分辨率、显示倍率、预热条件、帧时中位数与 P95、绘制次数及新增缓冲。录片与计时分开；没有目标硬件和帧预算只报相对变化，不宣布性能达标。
- **逐项取舍**：先不看说明，能否找到书店入口、游侠和行进路线？第二眼是否记住月窗、金环？分别记录更喜欢的版本、必须保留的一处和需要退回的一处。若只喜欢叠加版中的第二步，补做「原版＋第二步」确认它是否可独立保留。放大才见效则不推广；动起来更乱则撤掉造成问题的那一步；若根因是剪影或遮挡，回到模型与构图。可保留原稿，不强行选新稿。

##### 第一批实物与验收结果

**月叶书店**　[日间街景三稿，左至右 B0/B1/B2](../../test-results/moon-sun/book/compare.png) · [B2 夜间](../../test-results/moon-sun/book/B2/street-night-24.png) · [保护区差分及输入版本](../../test-results/moon-sun/book/evidence.json) · [12 张透明图工艺检查](../../test-results/moon-sun/proof/craft.json)。B0 由现有 CLI 出图；B1 在同一青色阶内错列铺弧瓦，16 档九排、24 档十二排；B2 沿用 B1，压低檐口和投影区的纹理密度。此角度只有南坡能看到大片瓦面，并未虚构另一面背光坡。街景是分开绘制的静态衬景，原大贴入书店，未模拟街坊之间动态投影。

- 日夜两档，B1/B2 对 B0 的主坡外 RGBA 和全图透明度变化均为 0；B2 对 B1 的收暗区外也为 0。24 档白天 B1 对 B0 改动 14,849 格，B2 对 B1 仅改 3,526 格。B2 在色阶量化后只将八邻同色的孤点并回收暗区，24 档夜间孤点占比从 0.166% 降至 0.103%，未放宽 0.15% 上限。12 张均通过建筑与孤点检查。
- **局部改稿的用途**：B2 的「差分 → 与 B1 比较」可隔离第二次修改。原版 B 未新增命令或通用画法字段。首轮能证明局部改瓦可控，不能证明整栋书店更好看。

**日晷林地**　[三稿昼夜同尺度](../../test-results/moon-sun/grove/compare.png) · [W2 日间片](../../test-results/moon-sun/grove/w2-day.webm) · [夜间片](../../test-results/moon-sun/grove/w2-night.webm) · [取样与相机读回](../../test-results/moon-sun/grove/frames.json) · [实机对照与解码](../../test-results/moon-sun/grove/review.json) · [首轮独立帧时](../../test-results/moon-sun/reference/first/timing.json)。W0 是原样景，W1 取实际落脚三角面的插值地色和朝向，W2 再按来源标出石、黄铜和绿叶，未改变橙树或人物材质。插件加了可选着色入口，样景默认不开；画法仍留在试作目录。两段 W0 的逐帧 PNG 序列摘要分别与开工时隔离的昼、夜原版相同。

| 本机单视图 | 日间帧间隔中位数 / P95 | 开场绘制次数 | 比 W0 新增首帧几何上传 | 比 W0 新增表面附件 |
| --- | --- | --- | --- | --- |
| W0（首尾各测一次） | 10.0 / 10.1 ms | 57 | 0 | 无 |
| W1 | 10.0 / 10.1 ms | 57 | 12,720 B | 无 |
| W2 | 10.0 / 10.1 ms | 57 | 153,303 B | R8，482 × 272，131,104 B |

- 上表不是总显存占用，不含驱动及 CPU 副本。三版实例和灯数相同。两侧实机同时绘制的「分屏对照」不计入单视图数据。六段视频各 144 帧，逐帧核对时间戳；三版昼夜起始、挥剑共 12 个定帧，实机与录制源 PNG 的 RGB 一致。视频编码用于看动作，不作像素色值基准。
- 冻结风、灯与姿势，横移 1–6 个显示像素，对齐后统计任一通道差值大于 24 的像素，每次 W0/W1 至多 4 个，W2 为 0；三版回原位均零差异。另在固定机位恢复动作，实机复看转镜、挥剑和拉远。仍有轻微像素变化，平移结果不能代表任意转角。三条金环中最细一条在拉远时不总是连续，非整数显示倍率也会影响线宽；本轮保留几何，不把这项列为已解决。
- **审美建议**：W1 收掉路边草根的杂色，画面变化较轻；W2 树荫更青，金环和橙树更突出，夜间石拱更冷。建议先开 W2，分屏左侧从 W0 切至 W1，单看材质的贡献。按「看挥剑」或拖进度条后换稿，姿势不变；也可自由走动。实测左右拖动、相机、缩放、昼夜、键盘、视频切换、390 px 窗口和两页互跳；两页主题与操作审计无违规。未作真人偏好或低端设备验证。

**复现**　框架依赖、系统 Edge 与 B 现有 Python 依赖之外，影片编码使用 PyAV（此机 19.1.0，含 `libvpx-vp9`）。根目录运行以下命令，保留 `test-results/moon-sun/` 下相对路径；`reference/` 为本轮留存原版，不依赖它才能打开。演示页面会重建，CLI 的 `--out` 应指向实验专用目录，不要指向用户资产。

```sh
npm run pixel:b -- --out test-results/moon-sun/book/B0
python experiments/moon-sun/book/build.py
node experiments/moon-sun/capture.mjs --timing
node experiments/moon-sun/capture.mjs
node experiments/moon-sun/review.mjs
python experiments/moon-sun/contact.py
```

实验 TypeScript 单独检查通过。插件变更后 `npm run check`、`npm test -- --maxWorkers=3`（117 文件、873 项）、`build:starter`、`build:starter:standalone`、`test:e2e`（3 项）、`verify:pixel-world` 均通过。两页分别见[书店审计](../../test-results/moon-sun/proof/book-audit/ui-audit-report.json)和[林地审计](../../test-results/moon-sun/proof/world-audit/ui-audit-report.json)。

##### 第一批反馈与取舍

**用户反馈**　「感觉 B0、B1、B2 区别太小了。W2确实会好看一些」。书店没有选出胜稿，不再建议从这组三稿中强选 B2。林地保留 W2 作为后续对照的优先参考；偏好针对组合效果，不能据此认定草、石、铜、叶各项都应独立推广。

**书店补稿 B3「檐下暖光」，已获授权**　第一批把色阶、主光、门窗和石墙都锁住，差别集中在瓦口。下一次只对照 B0 和一版「檐下暖光」，检验把最强明暗对比从大屋面移到店面，是否更能让人一眼找到入口、认出书店。沿用 B0 的直瓦、模型、机位和街景，不叠加弧瓦，不用全图调色。白天把屋顶亮纹收成几组，檐影压住上半墙，留出亮的书摊与门框；夜间让橱窗暖光落到门槛和头两级台阶，保留月窗轮廓，避免整面墙泛黄。

**判据**　先看 16 px/m、1×、无版本说明的同景日夜图。先问能否分辨，再问哪张更像一家想走进去的书店。只在放大后能分辨、入口反而更难找，或只拉大了反差却不更喜欢，都保留 B0。若新版获选，再拆出贡献最大的改动画法，不直接把整套效果推广到其他建筑。

##### 同步补稿：檐下暖光与穿林日色

**用户已确认**　制作 B3 整栋书店，同步沿 W2 继续试做 W3。书店单独看 B0/B3 的原大街景和透明图；林地只把 W2 作为直接比较基准。首轮原稿与校验摘要留存，保持正式默认画面和仓外游戏不变。未授权下面的第二批通用工具接入。

**林地验收方向**　同一树位长出不规则分层树冠和成簇叶尖，逆光处透亮；远林随空间深度退色，角色与日轮仍清楚；云影沿日照方向投射，树冠真实遮光，石拱下部有地面反色；石头、铜、叶和草有自己的明暗档及亮边。对照固定种子、游侠路线、原灯光与 6 秒原速片，观察开场、转镜、挥剑和拉远，另查平移、回位与资源开销。若只会整体变灰、碎闪或遮住入口，修对应光层或树冠，不把全屏调色当作升级。

**本次交付**　[看书店](http://127.0.0.1:5201/book/) · [看林地](http://127.0.0.1:5201/) · [可离线解压的完整 ZIP](../../test-results/moon-sun-b3-w3.zip)（91 个文件，逐一比对交付目录，首轮压缩包仍留存）。复现沿用本节前面的命令。以上是审稿页，不改变原项目默认示例。

- **[B0 与 B3 的原大昼夜对照](../../test-results/moon-sun/book/storefront.png)**　两列分别为原稿、檐下暖光。进入书店先隐藏画稿名，可切昼夜再揭晓，点图看单稿、差分或下载原图。B3 [按构件和原生格点绘制](../../experiments/moon-sun/book/warmth.py)，保留直瓦，把亮瓦组织成连续几组，以檐影压住上墙，木门、书脊和窗玻璃分别处理。窗内书影与门缝落光是固定机位的画法，不是动态光线模拟。16 档日夜分别改动 20,387、19,099 格，24 档分别为 45,628、43,025 格。夜间门槛、平台及头两级有落光；下三级、踢面、月窗、书招、门五金、遮阳篷和透明轮廓均保持原稿。[四帧按部件差分](../../test-results/moon-sun/book/evidence.json) · [16 张透明图建筑与孤点检查](../../test-results/moon-sun/proof/craft.json)。B0–B2 的 12 张透明原图摘要与首轮一致。取舍在于压暗的屋面是否仍足够清楚、门口是否比原稿更吸引人，不能按差分面积判定。
- **[W2 与 W3 的原大昼夜对照](../../test-results/moon-sun/grove/daybreak.png)**　[白天原速片](../../test-results/moon-sun/grove/w3-day.webm) · [夜间原速片](../../test-results/moon-sun/grove/w3-night.webm) · [挥剑](../../test-results/moon-sun/grove/w3-day-swing.png) · [拉远](../../test-results/moon-sun/proof/wide.png)。林地打开为 W3，开分屏即左 W2、右 W3，左右可拖。保留树位、树根和主干，按种子创建[倾斜与分叉的分层叶簇](../../experiments/moon-sun/crowns.ts)，叶尖单独接逆光，橙树不套绿色阶。[光色](../../experiments/moon-sun/daybreak.ts)按正交镜头中距焦点的深度退远林的色彩；云影由太阳方向和同一场景时钟投到表面和光束，叶簇参与原有太阳投影。反色取自这张静态地形的局部底色、高度和日照遮挡，是近似一次反射，不是全局光照。石材分冷暖切面，黄铜用窄反光，草与地面共用受光档位。此处按固定场景生成反色贴图，未接运行中地形编辑。

| 同轮单视图（Edge 156、RTX 5060 Ti） | 日间帧间隔中位数 / P95 | 首帧几何上传 | 开场绘制 | 比 W2 新增纹理 |
| --- | --- | --- | --- | --- |
| W2 前测 | 31.2 / 31.9 ms | 9,226,545 B | 57 | 无 |
| W3 | 31.1 / 32.1 ms | 4,503,565 B | 57 | 88 × 88 RGBA8，30,976 B |
| W2 后测 | 31.3 / 32.1 ms | 9,226,545 B | 57 | 无 |

**证据和局限**　[本轮帧时](../../test-results/moon-sun/grove/timing.json)与首轮的呈现节奏不同（本轮 W0 也是 31.3 ms），只比较同一轮，不推断 GPU 加速或低端表现。W3 换用较少的树冠顶点，未减少灯或草实例；两版均 3,411 个实例、11 盏灯。冻结时钟，横移 1–6 个显示像素对齐后，W3 有少量细微变化，单通道变化超过 24 的像素为 0，回位零差异。该指标不代表所有角度，拉远细环仍可能断续。W0–W2 六条轨迹各帧 PNG 拼接摘要与首轮一致。[全部八段解码](../../test-results/moon-sun/grove/review.json)各 144 帧、24 fps，16 个实机起始及挥剑定帧与录制源 RGB 一致。

**验证**　实验 TypeScript、`npm run check`、两种 starter 构建、E2E 3 项和 `verify:pixel-world` 通过。`npm test -- --maxWorkers=3` 首轮 871/873 通过，`pixelfxRebuild` 与 `personaRegression` 各有一项超时；两文件用 `--maxWorkers=1` 原超时设置重跑 10/10 通过。`review.mjs` 在 Edge 从离线入口验证同姿势切换、原速播放、分屏拖动、镜头、控制、390 px 窗口、书店揭晓与下载。两页在 5201 的 `ui:audit --require-theme` 均无违规；没有用自动化结果代替用户选稿。

##### 补稿反馈与取舍

**用户评价**　B3 整体提升仍不大，屋顶像被云挡住了一部分；夜间房子亮灯的效果不错。W3 比 W2 更好看一些。该偏好针对整幅观感，尚未分辨林地各层的贡献，也未指定任何正式默认值。

**屋面原因**　[B3 的直瓦画法](../../experiments/moon-sun/book/warmth.py)用瓦行与列号组成斜向分界 `sweep`，跨过 `sky` 边界时，白天底色一次提高近四档。反光带横跨同一平面，边界没有对应的遮挡物。它是固定画出的反光，不是林地的动态云影。建议不沿用这条跨瓦面分界，不再以增加瓦纹或反差作为整栋升级目标。

**用户确认保留右稿和 W3。** [原大街景 16 px/m](../../experiments/moon-sun/selected/book/compare-night-16.png) · [24 px/m](../../test-results/moon-sun/book/night-lamps/compare-night-24.png) · [门窗和台阶 2×](../../test-results/moon-sun/book/night-lamps/entry-2x.png)。左侧 B0，右侧 B0 只取 B3 的长窗玻璃、局部受光的窗侧与门框、门底、门槛、平台和头两级踏面。灯具、月窗、书架、屋顶、其余墙面和街景均保留 B0。整栋 B3 不入选。林地保留 W3 的组合效果，W2 只作对照，未单独认定某层必需。

**留存与复现**　[选稿目录](../../experiments/moon-sun/selected/)独立于 `test-results`，保留书店两档昼夜透明图、选区、原大对照与[输入摘要和锚点](../../experiments/moon-sun/selected/book/evidence.json)，以及 W3 昼夜首帧。林地动态表现按上面的 `capture.mjs` 与[原路线](../../experiments/moon-sun/route.ts)复现，不以首帧代替转镜验收。书店按上面的命令得到 B0/B3 后，白天取 B0；夜里同档 `shop-night-*.png` 以 B0 为底，按 [16 档](../../experiments/moon-sun/selected/book/eligible-16.png) 或 [24 档](../../experiments/moon-sun/selected/book/eligible-24.png) 的白色选区直接取 B3 原像素，再按原锚点放回 B0 街景。与 B0 比较，两档分别只改了 2,845 和 6,308 格；选区外、透明度、屋面、街景背景均零变化，白天原图及街景文件逐字节相同。[两张夜间透明图建筑与孤点检查通过](../../test-results/moon-sun/book/night-lamps/craft.json)。这些选区只用于同版书店复现，不是其他建筑的灯光规则。

##### 第二批：能否交给 AI 反复使用

**3 · 跨场景对照，两路均经用户确认保留。** [暮钟与风车 · 离线入口](../../test-results/moon-sun-transfer/index.html) · [完整 ZIP](../../test-results/moon-sun-transfer.zip) · [实验源](../../experiments/moon-sun/transfer/)。用户授权两条路线并行，分别验收。本次只验证换景，不替换第一批选稿、正式工具、引擎和游戏默认画面。

- **B：钟塔礼堂的夜间入口。** 用 §5.43.2 已有夜景作底，保留原有门灯，避免重复加亮。按长窗、门框、门槛与邻近踏面的实际关系选受光面；比较原窗和加宽窗，换窗后光区应随之变化。交 16／24 px/m 原大前后图与差分，白天、屋面、钟面、玫瑰窗和夜间受光区外不变。可补模型标注，不贴书店掩膜，不按楼名或截图坐标特判。瓦面方案未入选，不再安排改瓦验证。
- **W3：逆光坡地。** 同一路线对照 W2/W3，昼夜各看走入树阴、转镜、挥剑与拉远，检查人物、小径、武器是否仍清楚。换光向，抬高、降低、还原地形，检查草根、树影与地面反色是否随重建更新、回位后是否残留旧光。交原速片和同机帧时对照。只适合静态地形的部分保留限制，不默认推广。

两项独立取舍。跨场景效果成立且可局部返修的部分，再考虑接入；只在一栋楼或一个镜头成立的留作局部修饰。

**钟塔礼堂 · 门窗与近阶**　[在线对照](http://127.0.0.1:5202/#hall) · [原窗 16](../../test-results/moon-sun-transfer/hall/normal-16-pair.png)／[24](../../test-results/moon-sun-transfer/hall/normal-24-pair.png) · [加宽窗 16](../../test-results/moon-sun-transfer/hall/wide-16-pair.png)／[24](../../test-results/moon-sun-transfer/hall/wide-24-pair.png) · [输入、保护及工艺检查](../../test-results/moon-sun-transfer/hall/evidence.json)。每组左为礼堂原夜景，右为局部夜灯，手机窄窗上下排列。点图放大、拖动同步平移。选「改动范围」看相对各自夜稿的实际变化。

- [窗洞取光](../../experiments/moon-sun/transfer/hall/light.py)从同族 GLB 构件量出两瓣窗、横档、门底及门宽，向内的窗侧和窗台按距离选色；保留原有灯具，门口按门缝、门柱遮蔽和原灯贡献裁剪平台及头两级踏面。侧窗不穿过墙角照正门。不把已有亮度当作底色重复叠灯。
- 16／24 px/m 原窗夜景分别改 2,232／5,232 格，宽窗改 2,259／5,277 格。中窗玻璃变化从 274／651 格变为 358／778 格，未加宽的窗台多接到 5／12 格光。另两窗及正门落光的改动位置和颜色一致。白天和原夜景文件与各自基准相同；新夜景选区外、透明度、屋面、钟面、玫瑰窗、杆件、下三级与踢面零差异。12 张原尺寸成图通过建筑与孤点检查。
- **适用限制**：验证的是固定视角、已标注同族构件和一次窗宽改变。书店与礼堂共用的是光落在哪里的画法，不是万能识别器。另见[跨建筑只读复选](semantic-selectors.md#跨建筑夜间入口只读验证)：两栋夜窗玻璃能准确重选；仅按几何选择礼堂入口会把已有门灯覆盖的部分也算入，16／24 档分别多选 316／722 格。应分开表示「能受光的面」和「这次灯光允许改的部分」，不能直接整阶提亮。

**风车山径 · 逆光与坡地**　[在线实机](http://127.0.0.1:5202/#ridge) · [左 W2 右 W3，上白天下夜间挥剑](../../test-results/moon-sun-transfer/ridge/pass.png) · [原坡、抬高、降低、侧光](../../test-results/moon-sun-transfer/ridge/edit.png) · [独立计时及地形反例](../../test-results/moon-sun-transfer/ridge/measurements.json)。两版使用同一条弯道、风车、角色和路灯，种子 734。原速片：[W2 日](../../test-results/moon-sun-transfer/ridge/w2-day.webm)／[夜](../../test-results/moon-sun-transfer/ridge/w2-night.webm) · [W3 日](../../test-results/moon-sun-transfer/ridge/w3-day.webm)／[夜](../../test-results/moon-sun-transfer/ridge/w3-night.webm)。同一帧切换或拖分界线，看树阴里的小径、转镜中的风帆和挥剑。坡地特写固定相机，切换原坡与上下各一米，再切逆光、侧光；原速片只录原坡逆光。

- [山坡](../../experiments/moon-sun/transfer/ridge.ts)按同一落点种植，编辑后重建地形，只重种受影响岸坡及插值边缘。[两版共用首轮草根取样](../../experiments/moon-sun/paint.ts)，W3 在网格更新后[重新采样地面反色](../../experiments/moon-sun/transfer/pass.ts)。反色仍为覆盖 44 m 方形范围的 88 × 88 贴图近似，按编辑整图更新，非全局光照，也未测持续笔刷或大世界分块。
- [独立检查](../../experiments/moon-sun/transfer/probes.mjs)：两版每次检查 2,849 丛草的高度、法线与底色，133 丛随坡移动，水平落点不变；临时取消局部树花批次的太阳投影会改变画面，恢复投影、切换光向再切回均回到基准。W3 抬高／降低分别更新 89／95 个反色采样点；刻意换回旧贴图，保持新几何，分别有 4,224／4,852 个显示像素不同。恢复原坡后反色与整帧均零差异。首轮林地 W3 日夜首帧与留存 PNG 字节一致。

| 本轮单视图 | 日间呈现间隔中位数 / P95 | 开场绘制 | 实例 / 局部灯 | 首帧几何上传 | 地面反色纹理 |
| --- | --- | --- | --- | --- | --- |
| W2 | 31.2 / 31.9 ms | 81 | 3,044 / 9 | 6,425,416 B | 无 |
| W3 | 31.2 / 32.1 ms | 81 | 3,044 / 9 | 3,730,668 B | 30,976 B |

Edge 156，RTX 5060 Ti，480 × 270 逻辑像素，960 × 540 输出。分别预热 24 帧，单视图下取日间路线 144 个 `requestAnimationFrame` 间隔，录制另跑。仅比较这一轮的呈现节奏，不代表 GPU 耗时、编辑延迟或低端设备达标。W3 树冠几何上传较少并不证明每帧更快。

**复现和交付校验**　使用 §5.43.2 本机 `sculta/pixels` 旧渲染器、两份 GLB 及 `results/sprites` 基准，首批 W3 留存帧，原 Python 依赖、PyAV、系统 Edge 与仓库依赖。从根目录依次运行：

```sh
python experiments/moon-sun/transfer/hall/build.py
node node_modules/typescript/bin/tsc -p experiments/moon-sun/tsconfig.json
node experiments/moon-sun/transfer/record.mjs
node experiments/moon-sun/transfer/review.mjs
python experiments/moon-sun/transfer/pack.py
```

通过实验类型检查、Edge 离线入口交互（换窗、两档密度、同步放大、昼夜、分屏、转镜、改坡、换光、恢复、播放、390 px 窄窗切页）、[主题审计](../../test-results/moon-sun-transfer/proof/audit/ui-audit-report.json)和[逐帧解码与实机定帧核对](../../test-results/moon-sun-transfer/ridge/review.json)。4 段影片各 144 帧、24 fps；16 张实机起点、转镜、挥剑、远景与录制源 RGB 相同。ZIP 内 58 个文件逐一核对，解压后打开 `index.html`；压缩包供看稿，不含本地模型工程。以上不是用户选稿或真机性能结论。

**4 · 接回既有入口。用户已授权正式接入夜灯版和 W3。** 沿用已选的书店局部夜灯、礼堂原窗与宽窗和 W3 组合，不改旧稿和游戏默认值。框架内离线与实时各自显式启用，仓外沿用 SDK。语义选择器独立的受光关系试验不作为正式接口，不推广未验证的整栋自动识别。

- **B**：沿用[受控改稿 S4](semantic-selectors.md#s4-改稿结果)已验过的范围、过期拒绝与恢复规则。区分「只提亮夜窗玻璃」与「连门框和台阶一起受光」，前者不得改变已有落光，后者需单独声明受光面。缺标注、失效锚点或触碰保护区时报告且不写坏已有输出。结合 [S5](semantic-selectors.md#s5--接回工具与回归验收) 延续[现有 AI 改稿](../../tools/asset-pipelines/README.md#方案-b-由-ai-改稿)的 `--inspect`、`--edits`、`--look` 与 `--review`，新能力显式版本化，旧 `pixel-b/v1` 不解释新字段。
- **Pixel World**：通过可选材质标记与绘制规则启用，不从 RGB 猜物件。保持 `pixel-world/v1` 只管原有照明与显示，场景标记、相机和动作另存。用「只收铜环高光，保留石拱和游侠材质」返修，复看同姿势及转镜。检查未授权材质输入不变和角色仍可读，不承诺受光联动后的整块像素相同。
- **交付体验**：用户说意图 → AI 查询支持范围并给出候选 → 用户看图或短片选稿 → AI 以上次选择为起点续改。沿用 `npm run pixel:studio` 做对照、恢复和高级手调；扩展两页各自的读写，不让旧页静默丢失新设置。同步使用说明、示例和 AI 操作指引。先共享美术规则，等出现跨场景重复操作再决定是否需要共享数据结构。

**5 · 验收和回退。** 从空目录重建选稿，验证旧配方、默认四图、网页与 CLI 一致性、错误输入拒绝、二次改稿和撤销。实时从正常入口复走第一批路径，复核未标记旧场景、旧配方、地形编辑、销毁和 `npm run verify:pixel-world`；插件变更执行仓库规定的类型检查、测试、两种 starter 构建与 E2E。以目标设备和项目预算决定是否启用；预算未定则维持可选。交付选稿源、复现步骤、前后对照、适用范围和未验项。回退用原配方与未启用新画法的旧路径，不覆盖源 GLB、旧稿或已交付游戏。

**后续按需求排队。** 固定机位确需移动光源才做分层重打光；水成为主景再做岸线、倒影和雨后材质。雨后珐琅、限色木版画仍是不同方向的后续题。

##### 夜灯与穿林日色正式接入

**已完成第 4–5 步。** 用户保留两批的夜灯版和 W3，并授权正式接入框架。旧游戏、默认输出和 SDK 默认发布版本不切换；选稿认可不等于已验收某款游戏或某台设备。两条路线的光照和配方分开，均不依赖实验渲染器。

- **固定视角**　[局部夜灯命令](../../tools/asset-pipelines/README.md#局部夜灯) · [书店](../../tools/asset-pipelines/pixel-b/shop-night.json) · [礼堂](../../tools/asset-pipelines/pixel-b/hall-night.json) · [仅改玻璃](../../tools/asset-pipelines/pixel-b/night-glass.json)。在 `pixel-b/edits-v2` 中使用 `--inspect` 提供的 `pixel-b/night-v1` 分区。保持 `--select`、核对范围、`--edits` 提交、`--look` 续改和 `--review` 选稿流程。玻璃、饰件、窗侧和近阶分别控制。灯光计算只作用于对应开口的实际受光范围，不按整块石材提亮。不再使用第一批掩膜拼图。回退选上轮 `look.json` 或未加夜灯的起始稿。
- **可动镜头**　[Pixel World 接入与示例](../../packages/plugin-pixel-world/README.md#可选画法穿林日色)。`npm run pixel:world` 选择「穿林日色」或在示例地址加 `?style=woodland`。启用 `woodland` 后，按材质标记绘制，地形重建后更新反色；重种受影响的植被由场景负责。仅收铜环反光用 `setBrassHighlight`，不调整全景曝光。回退用原版选项。`pixel-world/woodland-v1` 包含 `lighting` 和 `brassHighlight`，不把画法塞进 `pixel-world/v1`，也不接管游戏时间和镜头。
- **调色台**　`npm run pixel:studio` 两页都能导入、导出、撤销、恢复和对照。[礼堂夜灯](../../test-results/pixel-production/hall-live.png)点分区开关或「全部点亮」，[W3](../../test-results/pixel-production/world-studio.png)调铜环、切光色，暂停后可在相同时刻和视角比较。AI 改稿依照[像素美术指引](../../.agents/skills/pixel-art/SKILL.md#色板与光照)。

**验收证据**

| 对照 | 结果与复现范围 |
| --- | --- |
| [离线四图 × 三组](../../test-results/pixel-production/offline.json) | 从新目录经正式 CLI 预览、提交、玻璃续改、原稿重出。书店、礼堂原窗和宽窗各两档昼夜，默认、选稿、预览、回放分别逐像素对齐。玻璃改到 112% 时已有落光和白天零差异。[书店改稿](../../test-results/pixel-production/shop/review/compare.png) · [礼堂改稿](../../test-results/pixel-production/academy/review/compare.png) · [宽窗改稿](../../test-results/pixel-production/wide/review/compare.png)。旧 v1 靛蓝、S5 主坡预览提交和 v2 夜窗续稿共 12 张 PNG 与 S5 文件逐字节相同。 |
| 局部隔离与旧稿 | `tools/asset-pipelines/pixel-b` 下 `python -B -m unittest test_selection test_night` 共 13 项通过，`PIXEL_B_HALL_DIR` 指向本机 `.local/hd-pixel/sculta/vesper`，含 `academy.glb`、`wide.glb`。覆盖标注、错绑、保护、过期和续改。外部模型无此目录时不宣称验证礼堂。 |
| [同轨迹复现](../../test-results/pixel-production/motion.json) | Edge 156，960 × 540。正式 `createGroveWorld` 原版与 W3 复走[林地时钟](../../experiments/moon-sun/route.ts)，`createPixelWorld({host, woodland:{}})` 加 `world.woodland.planting` 复走[山径](../../experiments/moon-sun/transfer/ridge.ts)原坡。三组各日夜两段，每段 144 帧，合计 864 帧 PNG 串联摘要与[林地留存](../../test-results/moon-sun/grove/frames.json)、[山径留存](../../test-results/moon-sun-transfer/ridge/measurements.json)全相同。[白天转镜](../../test-results/pixel-production/grove-day-60.png) · [夜间挥剑](../../test-results/pixel-production/ridge-night-90.png)。 |
| 正常入口与调色台 | `npm run verify:pixel-world` [通过](../../test-results/pixel-world/verification.json)，铜环收光在两机位分别变化 59、58 个显示像素；地形、投影、还原、释放通过。`npm run verify:pixel-studio` 通过，含原尺寸 RGBA、选区无标记导出、续改重放、撤销、光色预设保留高光、非法混合配方拒绝与 390 px 窄窗。另在[实时示例](../../test-results/pixel-production/world-live.png)切换画法、移动和挥剑，礼堂导出两档、撤销入口修改及拒绝宽窗旧稿后均与选稿相同。[开发服务器](../../test-results/pixel-production/live.json)仅浏览器自动请求的 `favicon.ico` 返回 404。 |
| 框架与仓外 | `npm run typecheck`、`npm test -- --maxWorkers=2`（118 文件，884 项）、两种 starter 构建通过。`npm run test:e2e` 首轮 Electron 重启用例超过 30 秒，独立重跑原命令 3/3 通过，未更改测试。`npm run sdk:pack -- --out test-results/pixel-production/sdk --version 0.4.0-pixel.1` 生成[隔离验证包](../../test-results/pixel-production/sdk/0.4.0-pixel.1/manifest.json)，共 23 包。仓外新建临时项目离线安装、类型检查、插件读取调色台导出的 W3、`gk:pixel-b` 查稿并提交夜灯通过。仓外离线工具仍由框架路径提供，模型不是运行时依赖。没有发布到远端或改写现有游戏。 |

**边界**　礼堂配方和书店预设限已支持的窗组、门洞与机位，不等于识别任意建筑。W3 当前一块地形、88 × 88 反色图、高度 −2 至 6 米；非持续笔刷或大世界方案。目标游戏采用时按设备帧预算复测，不将选稿设为全局默认。单独的[受光关系研究](semantic-selectors.md#受光关系独立建模验证)不是启用这两套选稿的前置条件。

##### 接入之后：从样景到可用场景

**第三批已获授权：末班灯街、林下追光两路并行试作。** 保留用户认可的局部夜灯和 W3。正式入口复现 864 帧说明与选稿一致，不代表遮挡、连续转镜、复杂布光或低端性能都合格。后续的[分区色阶映射](semantic-selectors.md#原色板内的分区色阶映射)也已接入，44 张限色稿通过工艺检查。无需再造选色器或把已通过的换窗测试当成新建筑验证。下列是拟验证问题，不是已观察到的故障。

**优先，两条独立试作，不先改框架默认值**

1. **W3 · 林下追光。** 同一段游侠从亮路走进树荫、被前景树冠短暂遮挡、绕过石拱，在灯后挥剑并拉远。先拍当前版，分别冻结风、光和人物慢转镜，区分遮挡、细线断续、明暗跳档。若确有问题，分别试只让挡住人物的近景枝叶局部让出视线、只简化远处铜环副线。保持树影、实墙遮挡和角色材质；不全屏泛光、不透墙显示目标。给同输入日夜原速对照、无遮挡反例和相机回位定帧。看人物朝向、脚下可走边界和剑尖能否连续读出；若基准已经清楚，保留原版。
2. **B · 末班灯街。** 在固定角度街角用书店作对照，加入一栋不同窗距、门廊有遮挡的新铺面。先用已有构件词表和标注出图；再比较「全街营业」与「邻店打烊、只留目的地入口」两种灯序。用同一时刻的夜景作底，区分取消附加暖光和真正熄灭原有灯具，不能把前者冒充后者。看原大能否从街口找到目标，再查新铺面要手工声明哪些信息。16／24 px/m 均检查门廊遮挡、亮窗与台阶的关系，白天、非目标铺面和保护项保持不变。缺少遮挡或独立灯组能力先指出限制，不按楼名与屏幕坐标补例外。若只重复旧模板，不算迁移成功。

**依需求推进**

- **想看最大外观差异：雨后珐琅。** 选一处水面真正占构图的桥头，先做干燥与雨停后同构图两版。B 只给露天石板和积水留断续窗影；W3 先试岸线接触、风车或灯影随视角变化。檐下仍干、桥墩挡住反光；不追求整景镜面。画面选择与运行开销分开判断。
- **想提高 AI 返修效率：可复用的同镜头改稿单。** 先拿「只调这三扇窗中间一扇」和「只收某一座日晷的铜环反光」验现有分区、材质标签是否够用。两件同材质物体必须能区分，选错、失效或重名时先停在预览。复用现有选择能力，不合并离线和实时配方。镜头、光向、动作时间与种子作为独立对照条件，B 验范围外 RGBA，W3 验未授权输入和同姿势片段。
- **准备落地游戏：先定设备预算。** 在目标窗口和设备分测稳定游玩、首次入场、连续改坡。记录帧间隔 P95、超预算帧、编辑到呈现的延迟与显存估算；分别开关光束、投影、植被以定位瓶颈。只有实测需要才做质量档、局部更新或地形分块；与全量重建比对接缝和回退。暂不更换引擎，不把本机帧间隔换算成 GPU 耗时。

**本批范围**　两条路线在 `experiments/moon-sun/third/` 分开制作，共用看稿入口。末班灯街交白天、黄昏、营业夜景、邻铺打烊与单窗返修；林下追光交同输入昼夜、遮挡处理开关、自由操控、原速片与独立计时。两路分别看稿，不改框架默认值、现有游戏或 SDK。雨后桥头暂不安排。目标设备未指定，不作性能达标承诺。

##### 第三批交付：夜行手记

**两路试作完成，用户确认三项均保留。** [在线入口](http://127.0.0.1:5203/) · [本地入口](../../test-results/moon-sun-third/index.html) · [完整离线看稿包](../../test-results/moon-sun-third.zip) · [可复现源码](../../experiments/moon-sun/third/)。解压后打开 `index.html`，实机需要 WebGL 2，也可直接看四段原速片。本批不修改正式插件、出图工具、游戏、SDK 和已选画风。

**B · [末班灯街](http://127.0.0.1:5203/#street)**　[白天、黄昏、营业、打烊](../../test-results/moon-sun-third/street/hours.png) · [中窗改色](../../test-results/moon-sun-third/street/repair.png) · [门廊遮挡图](../../test-results/moon-sun-third/proof/porch.png) · [核对记录](../../test-results/moon-sun-third/street/evidence.json)。以左侧书店的已选透明图为基准，新建右侧[铜摆钟表铺模型](../../test-results/moon-sun-third/street/clock.glb)和[开口标注](../../test-results/moon-sun-third/street/clock.json)。三组橱窗间距不同，有遮挡的深廊、挑檐、门灯和立式钟牌。先看两店营业，再看钟表铺打烊，判断此时想走向哪一扇门。

- [钟表铺](../../experiments/moon-sun/third/street/horology.py)复用正式 B 模型投影、开口量测和夜灯画法。三窗由构件归属分别开关，8 种组合两档均核对，每扇只切换它自己的玻璃、陈设、边框和窗台，门灯另算。单窗组状态是独立的预烘焙结果，不是对整幅图叠加亮度。打烊另关玻璃自发光、灯芯、门框和近阶受光与街面光斑，不熄书店。仅撤局部夜灯试色时，灯芯仍有 36／89 格亮着；完整打烊后两档均为零。黄昏是独立混色稿，不是实时太阳轨迹。
- [单窗返修与门廊](../../experiments/moon-sun/third/street/build.py)用三组窗心排序找中窗，按可见玻璃和原色号改为薄荷青，16／24 px/m 实改 267／724 格。遮挡处、目标外、恢复原稿、书店差异均为零。打烊共变 5,100／11,752 格，其中路面 1,012／2,282 格，入口踏面与踏鼻 381／859 格。门廊构件挡住的 17／44 格地面未被照亮。非目标街面和钟表铺屋顶、钟塔等保护区不变。关灯不等于材质全黑，金属和表盘仍可反光。
- **边界**：新铺仍手工声明窗组、窗台、门和平台。独立灯组、择窗、门廊遮挡和路面光斑由试作脚本实现，不能推断正式 B 已对任意建筑自动分灯。门廊使用指定遮挡件的包围盒与光线相交，不是通用的全街光照求解。

**W3 · [林下追光](http://127.0.0.1:5203/#woods)**　[左原版、右枝叶让路，上昼下夜](../../test-results/moon-sun-third/woods/passage.png) · [镜头序列](../../test-results/moon-sun-third/proof/route.png) · [读回与计时](../../test-results/moon-sun-third/woods/measurements.json)。[白天原版](../../test-results/moon-sun-third/woods/day-base.webm)／[让路](../../test-results/moon-sun-third/woods/day-clear.webm) · [夜间原版](../../test-results/moon-sun-third/woods/night-base.webm)／[让路](../../test-results/moon-sun-third/woods/night-clear.webm)。实机先停在「穿枝」，从头播放可见亮径、入荫、遮挡、绕拱、挥剑和拉远。可拖分屏、转镜、缩放，按 WASD 或选自由行走接手，Q/E 转向，空格挥剑。退出自由行走回到接手前的镜头。

- [局部视线处理](../../experiments/moon-sun/third/woods/glade.ts)在日晷林地增加 16 株树和路旁石构。只对前方树冠局部按游侠躯干、剑尖和相机深度让出空间，边缘随枝叶位置而变。树干、实体石构、人物材质与太阳投影不参与剔除。范围围绕该角色制作，尚未证明多角色、不同武器或别的机位都合适。
- [同姿势反例](../../experiments/moon-sun/third/woods/probes.mjs)：第 46 帧（1.92 秒）原版完全遮挡。只从主相机移除角色时，画面差异由零恢复为日间 4,124、夜间 4,128 个显示像素，与不画树批次时一致。第 0、28、143 帧两版整图无差异。石拱反例中有墙时只读到 448 个差异像素，移除树仍为 448，移除石墙后为 4,124。两时段太阳深度图、关掉处理及相机回位均零差异。这是可见性指标，不替代实际辨认动作的判断。
- [白天细线](../../test-results/moon-sun-third/woods/turn.png)／[夜间细线](../../test-results/moon-sun-third/woods/night-turn.png)：拉远后固定姿势慢转 25 个角度，以光照前逻辑像素八连通计算。剑身全部连通；铜环副线含挂件分 2–5 段。管半径 0.028 → 0.037 米的独立试验，17 个角度连通，另 8 个分两段。未完全解决，不混入让路版和影片。
- Edge 156、RTX 5060 Ti、480 × 270 逻辑画面，960 × 540 输出。日夜两版共四组，分别预热 24 帧后独立测 144 个 `requestAnimationFrame` 间隔，中位数均 10 ms，P95 均 10.1 ms。不是 GPU 耗时，不包含双画面、录制或低端设备实测。

**复现验证**　沿用上批 Python、PyAV、仓库依赖、系统 Edge 和书店留存图。从根目录执行。`record.mjs` 独立重录并测量，计时期间不要同时运行其他画面测试。

```sh
python -B experiments/moon-sun/third/street/build.py
node experiments/moon-sun/third/woods/record.mjs
node node_modules/typescript/bin/tsc -p experiments/moon-sun/tsconfig.json
node experiments/moon-sun/third/build.mjs
node experiments/moon-sun/third/review.mjs
python -B experiments/moon-sun/third/pack.py
```

实验类型检查和[离线交互检查](../../test-results/moon-sun-third/proof/review.json)通过，含桌面与 390 px 窄窗、两档全部灯组组合、改色与差分、受光图、缩放拖动、切页、同帧分屏、自由行走、挥剑、回位、原速播放与暂停。桌面窄视口不是手机真机。[在线主题审计](../../test-results/moon-sun-third/proof/audit/ui-audit-report.json)九种状态零违规。[原大画面核对](../../test-results/moon-sun-third/proof/matches.json)中 24 张实机定帧与录制源 RGB 一致，四段影片均完整解码，各 144 帧、24 fps。ZIP 70 个文件逐一核对，含钟表铺 GLB 与材质标注；复现源使用仓库中的实验脚本。

##### 第三批正式接入

**用户决定**　保留独立橱窗与整店打烊、局部枝叶让路、加宽远景铜环三项，授权接入框架。沿用原版、已选夜灯与 W3，新增能力分别显式选择。旧游戏不自动切换，也不代用户升级仓外项目或发布 SDK。下述验收以第三批独立试作作参照，不把看稿认可当成正式入口验证。

**已正式接入并验证。** [钟表铺与街景调色台](http://127.0.0.1:5290/) · [林下追光实机](http://127.0.0.1:5197/?style=passage) · [实时配方页](http://127.0.0.1:5290/#world)。正式渲染和绘制工具不读取试作目录和验收图。

- **末班灯街**　[命令与改稿单](../../tools/asset-pipelines/README.md#末班灯街橱窗门灯与整店打烊) · [正式街景](../../test-results/night-walk-release/shop-live.png) · [打烊](../../test-results/night-walk-release/final-closed/street-night-24.png) · [中窗薄荷青](../../test-results/night-walk-release/final-pane/street-night-24.png)。`npm run pixel:studio -- --clock` 中逐区供电、切换街景和单体；`npm run pixel:b -- --clock --street --out <新目录>` 出图。用 `--inspect` 查 `pixel-b/circuits-v1`，沿用 v2 预览、回执、保护、续改和撤销。窗组熄灯时暂停玻璃色阶，重新营业后恢复；入口断电还会撤去门灯、近阶与路面落光。三个橱窗均关闭不等于打烊。默认仍是原书店。三联橱窗和门廊按标注解析；街面布局只为随附模型和配方制作，黄昏为合成稿。
- **林下追光**　[可复用 API](../../packages/plugin-pixel-world/README.md#可选画法林下追光) · [正式示例](../../test-results/night-walk-release/passage-live.png) · [调色台](../../test-results/night-walk-release/passage-studio.png)。`npm run pixel:world` 选「林下追光」，「穿枝」看枝叶让路，「回望」看加宽副环。`pixel-world/woodland-v2` 分别保存 `crownCutout`、`wideRing`，不把位置、动作或机位写进画法。前者只在受控植被的主视图内让路，最多四个世界坐标关注点。后者将日晷副环管半径 0.028 m 改为 0.037 m，几何会投出自己的阴影。游戏单独决定是否启用；原版和 W3 v1 保留原义。可单独关一项或恢复原配方。

**正式入口核对**

| 项目 | 结果与限制 |
| --- | --- |
| [离线 RGBA 对照](../../test-results/night-walk-release/offline.json) | 16、24 px/m 各对照白天、黄昏、营业、打烊、单窗改色、门廊受光图，12 张与选稿相同。书店与钟表铺采用各自的黄昏和夜间路面强度，加入独立回归。含礼堂原窗、宽窗的 `python -B -m unittest test_selection test_night test_circuits` 共 21 项通过。 |
| [实机同帧与独立供电](../../test-results/night-walk-release/live.json) | 从正式调色台逐一开关三窗，两档各 8 种组合原尺寸一致。实时关闭宽环以隔离枝叶处理，日夜 × 两种遮挡 × 六个姿势共 24 帧均与试稿一致。宽环另验，不将原来未加粗的录像当作新副环的对照。 |
| [实时读回](../../test-results/pixel-world/verification.json) | `npm run verify:pixel-world` 通过。第 46 帧角色可见贡献由零恢复到昼 4,124、夜 4,128 个显示像素，枝叶处理导致的太阳深度差为零；石墙保留遮挡。宽环在 25 个角度中 17 个连通，另 8 个仍分两段。自由行走、挥剑、地形编辑、旧配方、非法参数、释放均核对。 |
| 调色台与框架 | `npm run verify:pixel-studio` 通过，含供电、休眠配色恢复、原大 PNG 与 CLI 回放、两个实时开关、调光、撤销、重新载入、错误输入和 390 px 窄窗。`npm run typecheck`、`npm test -- --maxWorkers=2`（137 文件、1,043 项）、两种 starter 构建和 `npm run test:e2e`（3 项）通过。验证时系统盘空间耗尽，浏览器临时目录改用工作盘；未清理用户文件。 |
| 仓外消费 | `npm run sdk:pack -- --version 0.4.0-night.1 --out test-results/night-walk-release/sdk` 生成[隔离验证包](../../test-results/night-walk-release/sdk/0.4.0-night.1/manifest.json)，共 24 包。临时仓外项目离线安装并通过类型检查，运行时读取 v2、切换副环，`gk:pixel-b -- --clock --street` 按打烊配方导出与正式结果逐字节一致。未覆盖默认 SDK 版本或发布到远端。 |

**采用边界**　选稿与框架验收已闭环；多角色重叠、不同武器身高、实际游戏机位、其他街区的光照与目标设备帧预算由采用项目另验。

##### 第四批：雨后桥头

**用户确认开始第四批试作。** 按此前「雨后珐琅」方向，让水面、桥墩和门前湿石成为主体，观察水体、倒影、湿润材质和雨夜灯光。继续沿用两条已选路线，不以全屏染蓝、全材质镜面或泛光替代受光和遮挡。先交原图、实机和可单独判断的对照，不改正式插件、配方、既有游戏或 SDK。

- **固定机位 B**：在店铺前布置桥、石岸和水道，分别绘制 16／24 px/m 晴日、阴雨、雨后与雨夜。比较同夜干地、熄灯，查露天路面、檐下干区、桥墩和水面边界。受光变化要能定位到具体物件。
- **实时 W3**：沿桥走一段，转镜看岸线、浅水与灯影，再停步挥剑。分开切换湿面、倒影与桥灯，确认遮挡、回位与原速动作；效果对照和单画面计时分开。固定画面与实时场景共享方向，不强求同模型、渲染方式或配方。
- **验收**：两路共用看稿页，提供同角度对照、原尺寸与窄视口、实机定帧与原速片、关闭效果的反例及复现说明。技术验证与用户看稿分开。

**第四批首稿已评。** 保留四种天气，湿石以本稿为对照；固定机位倒影距离与 W3 动态水体待改稿。以下是首稿及其技术证据，不代表改稿已实施或获准正式接入。[完整看稿页](http://127.0.0.1:5204/) · [本地入口](../../test-results/moon-sun-fourth/index.html) · [离线 ZIP](../../test-results/moon-sun-fourth.zip) · [试作源码](../../experiments/moon-sun/fourth/)。默认雨夜；切换两页沿用天气。解压再打开 `index.html`，实时页需 WebGL 2。

**B · [石岸街景](http://127.0.0.1:5204/#canal)**　[四时同景](../../test-results/moon-sun-fourth/canal/seasons.png) · [雨夜原图](../../test-results/moon-sun-fourth/canal/night-24.png) · [只去湿面](../../test-results/moon-sun-fourth/canal/dry-24.png) · [熄灯](../../test-results/moon-sun-fourth/canal/unlit-24.png) · [区域图](../../test-results/moon-sun-fourth/canal/mask-24.png) · [逐档记录](../../test-results/moon-sun-fourth/canal/evidence.json)。选「雨夜 · 干石板」后放大檐下；换「雨夜 · 熄灯」后拖分界线看拱桥与窗影。晴日、阴雨、雨后与雨夜是独立构图一致的定帧，不声称是连续天气模拟。

- 使用月叶书店留存稿、正式钟表铺与开口标注、[新桥几何](../../experiments/moon-sun/fourth/canal/bridge.py)和石岸庭院。16、24 px/m 分别计算 704 × 480 和 1056 × 720 原图。[投影](../../experiments/moon-sun/fourth/canal/reflections.py)将可见窗灯按高度投向路面或河道，再按水纹、石面粗糙度与遮挡打断。前景雨使用仓库附带的 [PixelFX 雨层](../../packages/plugin-pixelfx/vendor/src/fx/weather/rain.js)，见[许可](../../packages/plugin-pixelfx/vendor/LICENSE)。
- 仅去除倒影时，水面分别变化 16,056／37,622 格，石面 8,095／20,035 格；桥身、桥墩和檐下均为零。只撤湿面时 50,001／112,665 格变化，水面与墙体不变。另将书店灯芯样本横移一投影米，使原本会落在桥墩的候选由 146／420 格增至 376／1,011 格，遮挡后漏光均为零。该反例移动的是投影源样本，不是搬动整个模型。

**W3 · [提灯过桥](http://127.0.0.1:5204/#river)**　[同帧四景](../../test-results/moon-sun-fourth/river/seasons.png) · [过桥与挥剑](../../test-results/moon-sun-fourth/river/crossing.png) · [同机位分屏](../../test-results/moon-sun-fourth/proof/live-split.png) · [测量记录](../../test-results/moon-sun-fourth/river/measurements.json)。6 秒原速片：[晴日](../../test-results/moon-sun-fourth/river/sun.webm)／[阴雨](../../test-results/moon-sun-fourth/river/rain.webm)／[雨后](../../test-results/moon-sun-fourth/river/after.webm)／[雨夜](../../test-results/moon-sun-fourth/river/night.webm)。点「拱顶」转镜、逐项关闭桥灯、倒影和湿面；看「檐下」与桥外路面，或接手自由行走。WASD 移动，Q/E 转向，空格挥剑，Esc 回到接手前的镜头。导出的是当前实机画面，不含分屏和界面。

- [水面与石板](../../experiments/moon-sun/fourth/river/current.ts)使用世界位置、相机方向、灯位、岸线、桥墩和桥面阶梯形状。水色按离岸距离分层，雨纹只落在无遮盖水面。湿润层只写指定朝上的石材，排除西侧屋檐。不是全场景镜像，也不是通用逐灯阴影。
- [反例](../../experiments/moon-sun/fourth/river/probes.mjs)：关闭 10 盏固定灯保留角色手灯；同姿势转镜 −0.39 到 +0.62 弧度，拱心灯影重心在水面移动 2.83 米。独立求交的桥墩遮挡 244 格，漏光零，另有 1,065 格灯影仍可见。雨后第 0 帧湿面使 9,295 个露天样本改变，2,120 个檐下样本未变；阴雨第 72 帧检查 3,921 个桥下水样本，无雨纹漏入。这些为光照前逻辑采样，并非最终显示像素。
- 四段均为同一镜头、人物姿态与手灯轨迹。Edge 156 / RTX 5060 Ti，480 × 270 逻辑、960 × 540 输出，各预热 24 帧，分别测单画面 144 个 `requestAnimationFrame` 间隔，四组中位数 10 ms、P95 10.1 ms。每组追踪 37 项资源，结束残留零。未测 GPU 单帧、双画面额外开销或低端设备。开关效果不改变角色移动和动作。

**复现**　下列命令现生成第二轮看稿页，含首稿的同镜头重绘；上一轮页面与证据保留在 `moon-sun-fourth`。沿用前轮仓库依赖、Python、PyAV、系统 Edge。固定机位制作还调用 Node 生成前景雨。独立计时期间勿并发运行其他视觉测试。

```sh
python -B experiments/moon-sun/fourth/canal/build.py
node experiments/moon-sun/fourth/river/record.mjs
node node_modules/typescript/bin/tsc -p experiments/moon-sun/tsconfig.json
node experiments/moon-sun/fourth/build.mjs
node experiments/moon-sun/fourth/review.mjs
python -B experiments/moon-sun/fourth/pack.py
```

实验类型检查和 [Edge 离线交互](../../test-results/moon-sun-fourth/proof/review.json)通过，含桌面与 390 px 窄视口、切页、开关、同帧分屏、放大、转镜、播放、自由行走、挥剑、回位和保存。窄视口不是手机真机。[像素检查](../../test-results/moon-sun-fourth/proof/matches.json)中，10 张原大街景和分区图、24 张实机定帧与源图 RGB 一致；7 组分屏除交互分隔条外两侧相符。四段 24 fps 影片各 144 帧全部解码。[在线主题审计](../../test-results/moon-sun-fourth/proof/audit/ui-audit-report.json)12 种状态零违规。ZIP 56 项逐一核对，含 Three.js 和 PixelFX 许可说明。

**用户看稿反馈**　① 固定街景的水中倒影离灯源太远，真实感存疑。② 湿石板「感觉还可以」，下轮沿用本稿强度与檐下干区，不据此认定整个材质方案已定稿。③ W3 动态水体还有优化空间，具体不适点未指定。④ 晴日、阴雨、雨后与雨夜四种氛围都值得保留。

**B：先校正落点，再画碎光。** [首稿雨夜](../../test-results/moon-sun-fourth/canal/night-24.png)的窗灯、岸灯和桥灯共用 [Echo.image](../../experiments/moon-sun/fourth/canal/reflections.py)。它将基点限制在岸线入水一侧，再叠加灯相对街面投影高度的 1.48 倍。后退的窗灯因此也能在河里形成完整亮带，高处的桥灯也可能被推远。1.48 不是所有灯相对正确位置的误差倍数。上一轮遮挡与移灯测试验证了范围和跟随，没有验证镜像落点。

- 拟以平静水面为几何基准：对每个发光点，将世界高度按 `2 × 水位 − 灯高` 镜像后用原相机投影；水位为街面下 1.58 米。只在水面可见且灯到反射点的路径未受挡时画主亮斑。镜像落在石岸内或被桥挡住时，允许看不到主影，不搬到第一行水面。再依波纹拆成短亮片，弱化远端拖尾，保留暖光和深色间隙。避免整层统一上移，否则高低灯及不同退距仍会错位。
- 对照方案：雨夜同机位、同雨纹、同曝光，分别看书店退后窗、岸边低灯、拱顶高灯。先单灯对平水镜像，再对照首稿与带波纹改稿；复查 16／24 px/m、熄灯、桥墩遮挡和湿石不变。反例是被岸墙完全挡住的窗仍在河心出现一条完整金带。

**W3：把波纹运动与镜头转动分开检查。** [当前水面](../../experiments/moon-sun/fourth/river/current.ts)以灯高和视角确定中心，不能照搬 B 的修法；部分波峰纹理由镜头朝向构造的坐标采样，同时影响碎光形状。转镜带动纹理是待查假设，不是用户已报告的故障。建议先冻结同一拍只转镜，以桥墩为参照看水纹是否跟镜头扫动；再固定镜头只走时间，最后原速看上桥、转镜、挥剑。若前者成立，水流和波峰按河道坐标运动，视角只决定反光的落点、方向和强弱。比较雨后与雨夜，保留桥下无雨纹、桥墩遮光、手灯跟随和人物轮廓。

###### 第二轮：水镜与涟漪

**用户确认第二轮精修，并允许检查其他优化点。** 在同一组模型、天气和镜头下做 B 同构图新旧稿和 W3 同轨迹原速对照，再分别选稿。首稿单独留存，保持湿石与檐下干区；额外检查转镜时波纹是否滑动、开关有无误改，以及分屏中能否同时检查细节。不改正式框架、游戏或 SDK。

**B · [同天气分屏](http://127.0.0.1:5205/#canal)**　[新旧全景](../../test-results/moon-sun-ripples/canal/revision.png) · [岸灯](../../test-results/moon-sun-ripples/canal/quay.png)与[退后橱窗](../../test-results/moon-sun-ripples/canal/window.png)局部从左至右是首稿、未打散的镜像光点、二稿。点「岸灯」拖分界线，选择「雨夜 · 镜像落点」只取消灯影的波纹处理。晴日、阴雨、雨后、雨夜可在对照中直接切换。

- [镜像投影](../../experiments/moon-sun/fourth/canal/mirror.py)按水位反转灯高，查反射方向的三角形深度、视线穿过街面时的岸边位置和可见水区。只对通过的亮点作局部破碎和衰减。岸墙与暗面轮廓也按反射方向取样。使用原相机可见的发光样本，允许玻璃采样容差；没有重建不可见面的完整光照，波峰为绘制近似。
- [两档实测](../../test-results/moon-sun-ripples/canal/evidence.json)：按原世界坐标镜像后独立重投影，比较**波纹和裁切前**的候选行，不能解读为最终画面中所有亮斑的位移。24 px/m 窗格平均绝对偏差由 115.925 降至 0.298 px，桥灯及岸灯由 19.512 降至 0.252 px。16 px/m 分别由 76.760 降至 0.312 px、13.094 降至 0.254 px。
- 24 px/m 的 4,670 个窗格样本中 3,045 个未越过岸墙，单独投影这组时无光带。综合遮挡后仍有 988 个可见窗格样本；248 个门灯样本均被岸墙挡住，但湿石仍有门灯反光。两档四种天气的首稿与二稿水区之外 RGB 变化均为零。首稿的“书店灯横移仍有水中亮带”不再是验收条件：灯本身受岸墙遮挡，不能为保留亮带挪动光源。

**W3 · [同轨迹实机](http://127.0.0.1:5205/#river)**　[雨后与雨夜对照](../../test-results/moon-sun-ripples/river/revision.png) · [四天气](../../test-results/moon-sun-ripples/river/seasons.png) · 双画面原速片（左首稿，右二稿）：[晴日](../../test-results/moon-sun-ripples/river/sun-pair.webm)／[阴雨](../../test-results/moon-sun-ripples/river/rain-pair.webm)／[雨后](../../test-results/moon-sun-ripples/river/after-pair.webm)／[雨夜](../../test-results/moon-sun-ripples/river/night-pair.webm)。

- [河流](../../experiments/moon-sun/fourth/river/flow.ts)按世界坐标沿河道流动，在桥墩两侧分流并形成背水涡与断续泡沫。浅滩石粒相对河底固定，波纹改变其折射偏移。晴日浅水较清，阴雨水流更急，雨后仍有零星落水，夜间以暖色灯芯为主。雨圈局部打散高光；桥影与岸边树色用轮廓近似，不是完整场景镜像或流体求解。
- 分屏保持相同时间、光源开关、人物和镜头。拖动「转镜」只换视角，点「定镜观水」停住角色，让水、风雨继续运动；「返回定帧」回到原来一拍。拖柄移开拱心，保存画面不含比较线；录像按标准镜头，非当前自由行走的录屏。
- [实机测量](../../test-results/moon-sun-ripples/river/measurements.json)：晴天第 72 帧关倒影后转半圈，重投影误差在 0.01 格以内的 10,266 个共有水面样本 RGB 全部一致；阴雨同帧的 3,921 个桥下水样本没有雨圈漏入。桥墩独立求交的 232 格全部挡住，另有 920 格可见。雨夜三角度，拱心灯反射的红色增量重心距平水理论点 0.063、0.065、0.168 米。仅测这盏未被挡住的灯，不推及全部遮挡角度。
- 「迎雨挥剑」第 98 帧只推进环境半秒，镜头、角色、骨骼和手灯位置不变，38,813 个水面样本变化，回位后差异零。四种天气第 72 帧首稿与二稿的非水面变化均为零，雨后檐下 2,120 个样本不受湿面开关影响。以上为光照前材质采样，非最终截图像素。
- Edge 156 / RTX 5060 Ti，480 × 270 逻辑、960 × 540 输出，单画面每种天气预热 24 帧、记录 144 个回调间隔，中位数 10.6 ms、P95 11.1 ms，均未超过 24 fps 单帧预算。每轮追踪 37 项资源、释放后无残留。不是 GPU 耗时；未测双画面开销与低端真机。

**二稿已交付。** [看稿入口](http://127.0.0.1:5205/) · [离线页面](../../test-results/moon-sun-ripples/index.html) · [完整 ZIP，267 MiB](../../test-results/moon-sun-ripples.zip)。解压后打开 `index.html`；实机需要 WebGL 2。按上方复现命令生成，无需覆盖旧目录。实验类型检查、[Edge 离线操作](../../test-results/moon-sun-ripples/proof/review.json)与 [17 状态主题审计](../../test-results/moon-sun-ripples/proof/audit/ui-audit-report.json)通过。含 390 px 窄视口、定镜进退与接续播放、同步转镜、自由行走、回位和单画面导出。审稿工具的下拉框和时间轴置于画外，不作为游戏 HUD 交付。

[像素与影片核对](../../test-results/moon-sun-ripples/proof/matches.json)：34 张原大画面、32 张首稿归档及 25 组分屏对照通过；首稿归档 RGB 一致。四种天气的独立片和双画面片共 8 段，逐段解码 144 帧并核对时间戳；双画面每帧对齐相机、骨骼与手灯，另抽 6 个关键时刻对照左右片源。离线包 98 项逐一比对，含许可。

**二稿反馈**　用户：「新版效果不错」。这是对整体观感的正面评价，未单独指定 B 近岸暖光或 W3 水流、转镜灯影还需调整。保留二稿作为后续视觉对照，沿用四种天气和湿石，暂不追加调图。正式接入框架另行确认。

###### 第四批跨场景验证与接入顺序

**两组跨场景试作已完成并收到画面反馈，正式接入另定。** 继续用已有 Pixel B 和 Pixel World 作为底座；在试作目录让原桥头与新场景共用各自的绘制逻辑，不为新场景复制一套，也不提前承诺公开接口。以 `moon-sun-ripples` 的二稿原图、实机帧和轨迹为回归依据，另存新一轮结果。正式工具、游戏与 SDK 不在本轮授权内。

- **B 固定机位**：[镜像计算](../../experiments/moon-sun/fourth/canal/mirror.py)可沿用，但直接取[桥头的水位、投影原点与岸线](../../experiments/moon-sun/fourth/canal/bridge.py)，遮挡还假定有一面竖直岸墙。建议用礼堂前的浅水庭院，去掉桥，改水位和池沿退距。把一盏灯从池边移到矮墙后，核对可见时碎光随灯走、完全被挡时不硬补亮带。两档密度复看湿石、檐下干区与不受影响的建筑。水位、轮廓、遮挡和发光位置来自场景，不按建筑名字分支。
- **W3 实时**：直接用[日晷林地现有池塘](../../packages/plugin-pixel-world/example/valley.ts)，无需另造一座桥。池面在 `Y = -0.32 m`；[二稿水面](../../experiments/moon-sun/fourth/river/flow.ts)按 `Y = 0` 计算反射，以 `|Z| < 1.83 m` 排除桥下雨圈，[遮挡与降雨](../../experiments/moon-sun/fourth/river/current.ts)还依赖双墩、桥阶和屋檐。原样移植会让无桥的池塘也有一条避雨带。用静水、曲岸和不同水位验灯影与转镜，查无桥影、无墩后尾流、无遮挡处可落雨；只换水位再恢复。回桥头确认分流、遮雨与手灯跟随仍在。

**接入条件**　每条路线独立判断。原桥头四天气和湿石不退步，新场景只换场景数据便能完成上述返修和恢复，不改绘制算法、不在成图上补丁。B 交两档原图，W3 交同轨迹原速片和定镜对照。通过后再按授权将公共部分显式接入 B 出图与调色台、Pixel World 可选材质；桥型、灯位、特定岸线与构图留在样景。旧配方、默认画法和已有游戏不切换。正式入口须独立复现两景并核对关闭效果后的旧输出；不把试作验证当作发布或 SDK 升级。

**《两处静水》看稿反馈**　用户对礼堂庭院「满意」，对森林池塘评价「还可以」，认为四种天气都值得保留。这是对画面的认可，不是对操作、关卡或正式接入的验收。[镜水庭院](http://127.0.0.1:5206/#court) · [森林池塘](http://127.0.0.1:5206/#pond) · [本地入口](../../test-results/moon-sun-waters/index.html) · [离线 ZIP，224.5 MiB](../../test-results/moon-sun-waters.zip)。解压后打开 `index.html`，实机需 WebGL 2。两页切换保留天气，「同天气桥头」是上一轮留档；下面的回归数字来自本次重新渲染。审稿工具的时间轴、下拉框和下载链接留在画外，不是游戏 HUD。

**B · 雨中礼堂 · 镜水庭院**　[四天气](../../test-results/moon-sun-waters/court/seasons.png) · [雨夜原大](../../test-results/moon-sun-waters/court/night-24.png) · [移灯前后局部](../../test-results/moon-sun-waters/court/lamp.png) · [证据与来源](../../test-results/moon-sun-waters/court/evidence.json)。点「矮墙移灯」再点「移灯到墙后」，或开「移灯对照」拖动分界线。另可在左侧选干石板、熄灯、无水中倒影。庭院按礼堂模型、池沿、回廊与灯位制作，和桥头共用[镜像与深度判断](../../experiments/moon-sun/fourth/canal/mirror.py)、[水纹、湿石与雨效](../../experiments/moon-sun/fourth/canal/water.py)。

- 16／24 px/m 分别重绘。左灯从池边移到矮墙后，原来可见的 87／197 个镜像候选均被墙面挡住，单灯在水中不再产生亮点。右灯的 368／911 个亮斑像素、檐下、礼堂均未改变；移回后从源重绘，全图 RGB 零差异。
- 24 档关闭倒影只改了水中 70,781 个像素；檐下 14,460 个铺地像素没有湿面或落雨差异。庭院水位 −0.42 m，桥头 −1.58 m。另将庭院水位降低 0.25 m，东灯候选投影平均下移 10.360 px，理论值 10.392 px。候选行在波纹和遮挡之前计算，不能当最终碎光的位移。
- 限制：两景均用同方向的正交相机、水平水面和明确池沿。建筑暗部为源图采样，灯影取原相机可见发光面；未验证任意镜头、斜岸或不可见光源的完整反射。

**W3 · 日晷林地 · 森林池塘**　[四天气](../../test-results/moon-sun-waters/pond/seasons.png) · [游侠路线](../../test-results/moon-sun-waters/pond/route.png) · [常水位和低水位](../../test-results/moon-sun-waters/pond/tide.png) · [实机测量](../../test-results/moon-sun-waters/pond/measurements.json)。在「临水」点「水位对照」或「降低水位」，看岸石、浮叶和灯影，再切「举灯挥剑 → 定镜观水」。自由行走可用 WASD、Q/E 和空格。四组双画面原速片左低右常：[晴日](../../test-results/moon-sun-waters/pond/sun-pair.webm)／[阴雨](../../test-results/moon-sun-waters/pond/rain-pair.webm)／[雨后](../../test-results/moon-sun-waters/pond/after-pair.webm)／[雨夜](../../test-results/moon-sun-waters/pond/night-pair.webm)。单画面影片为常水位标准路线，不是自由行走录屏。

- [实景](../../experiments/moon-sun/waters/pond/grove.ts)使用已有林地地形与池塘。[水面](../../experiments/moon-sun/fourth/river/flow.ts)共用波峰、雨圈、浅滩、灯影和[湿面处理](../../experiments/moon-sun/fourth/river/current.ts)。无桥时不编译桥影、桥下避雨、桥墩分流和尾流。池塘用[实际地形与树冠三角面](../../experiments/moon-sun/waters/pond/bank.ts)生成俯视高度与暖色分布，树影为近似，不另绘一遍完整镜像场景。
- 第 72 帧由 −0.32 m 降至 −0.78 m，固定灯红色增量重心移动 0.429 m，姿势与视角未动。恢复后材质和最终画面差异均为零。石构求交挡住 78 个候选，无漏光；另一个角度前景树遮去 2,080 个亮斑采样。遮挡时剩余亮点的重心不代表平水镜像点。
- 阴雨在原桥面坐标带内有 728 个采样受雨圈影响，桥头同帧 3,921 个桥下样本无雨圈。晴天关倒影后定时转镜半圈，11,735 对共有水面采样中 1 对有微差，无单通道差超过 3/255。第 98 帧只推进环境半秒，水面 15,901 处变化，姿势不动，回位零差异。上述为光照前读回。另验停步、到岸受阻、反向走开、攻击、转向与返回路线。
- Edge 156 / RTX 5060 Ti，480 × 270 逻辑、960 × 540 显示，每天气预热 24 帧，单画面测 144 个 `requestAnimationFrame` 间隔，中位数 10 ms，P95 10.1–10.2 ms。每组追踪 58 项场景资源，销毁后无残留。非 GPU 单帧，未测双画面开销或低端真机。

**回归与交付检查**　[核对表](../../test-results/moon-sun-waters/proof/matches.json) · [桥头重绘](../../test-results/moon-sun-waters/proof/river/measurements.json) · [离线操作](../../test-results/moon-sun-waters/proof/review.json) · [21 状态主题审计](../../test-results/moon-sun-waters/proof/audit/ui-audit-report.json)。桥头 B 两稿各四天气两档共 16 张 RGB 一致；W3 二稿四种天气共 576 帧的 PNG 序列与姿态摘要均匹配，另核对两稿 48 张定帧。新页 60 张原大画面、19 组分屏两侧与源图相同，另验单画面导出、定镜进退、转镜、行走与 390 px 窄窗。8 段 VP9 各 144 帧、24 fps，逐帧核对时间戳，抽六处与源图比较，实际打开雨夜两段确认原速播放。主题审计无问题，离线包 109 项逐一核对，含许可。没有用户试玩、选稿或低端性能结论。

**判断与下一步**　这两组已能在不改算法的情况下移灯或降水位并恢复。B 的固定水面反射与湿石、W3 的静水与流水材质是否接入分别决定，与礼堂能否作为可玩场景分开。未验证“只给任意新地图换个配方就能出图”：礼堂需要自己的池沿和遮挡标注，池塘需要岸线数据、树冠采样与遮挡处理，桥型与阶梯尺寸仍在桥景分支。正式接入时应由样景提供这些数据，不把特定桥宽、岸灯、游侠骨架或两处天气色板当成框架默认值。

**复现**　保留前轮 `test-results/moon-sun-ripples` 作为只读对照。沿用原仓库依赖、Python、PyAV、系统 Edge 与本机礼堂 `.local/hd-pixel/sculta/vesper/academy.glb`。原始模型不随看稿包分发。顺序执行（尤其计时阶段不要并发其他视觉测试）：

```sh
python -B experiments/moon-sun/waters/court/build.py
node node_modules/typescript/bin/tsc -p experiments/moon-sun/tsconfig.json
node experiments/moon-sun/waters/build.mjs
node experiments/moon-sun/fourth/river/record.mjs --bridge-check
node experiments/moon-sun/fourth/river/record.mjs --pond
node experiments/moon-sun/fourth/review.mjs --bridge-check
node experiments/moon-sun/fourth/review.mjs --waters
python -B experiments/moon-sun/waters/pack.py
```

###### 镜水庭院从看稿到可玩场景

**用户已确认制作固定方向的可玩试作。** 保留 B 的正交取景、玫瑰窗、整片倒影和四天气。用分层像素图表现，用独立的地面、高度和物件数据判定行走与交互。范围包括多方向人物、行走与转身、阶高、动态遮挡、受光与水中倒影、避雨、坐凳、临水、开门进出、镜头跟随与局部放大、可分别查看的碰撞和遮挡。实现限于实验目录；不引入战斗、背包和任务，不扩建框架或升级游戏。自由转镜需另做背面和立体花木，暂不采用。

**现有依据**　[庭院布局](../../experiments/moon-sun/waters/court/terrace.py)已有池沿折线、墙、灯、台阶、柱列和长椅；[离线合成](../../experiments/moon-sun/waters/court/painting.py)能区分礼堂台阶面、廊下受雨范围与可见水面，[花木](../../experiments/moon-sun/waters/court/orchard.py)含按机位绘制的前后景。[看稿区域图](../../test-results/moon-sun-waters/court/mask-16.png)是[构建脚本](../../experiments/moon-sun/waters/court/build.py)在成图上混色标示的可见区域，柱后地面被遮掉，湿石与檐下都可能可走。不能按颜色取通行规则，也不能从成图抠回被挡住的底图。现有移灯是离线重绘对照，不是游戏里可拖动的光源。

**首段取舍与制作顺序**（按探索场景举例，不指定游戏类型或输入）：

1. 用实际角色和目标视口试走东侧回廊、池边石路与门阶，保留直接进门和走到水边再折返两种意图。入口拟接回廊画外端；核实净宽、台阶接缝和停步转身空间，先移挡路的摆设或局部加宽路面，不先横跨池心铺桥。全景适合交代位置；若人物太小，先试局部取景，扩大场景时把出入口与邻图对齐。
2. 同一套地面坐标标出可走面、阶高、池沿禁入边、柱脚与灯座占地、檐下范围、门槛、出生及返回点。按脚底和角色宽度判定，不拿整张人物图撞墙。只有点地移动或自主寻路确有需要时再建路径数据。四天气和两档像素密度共用这套空间关系。
3. 从源重出干净底图、可遮人的近柱与矮墙、门扇及必要的发光与倒影分件。保留被遮挡的地面，按脚点、所在高度和前后关系合成；只在持续遮住角色处局部让景。门口的光作用于角色，不对已上色的整景重复布光。雨丝从底图移出，按天气播放；檐下停的是角色淋雨和地面溅点，远处仍下雨。水面只在池内动；若人物或提灯需入镜，按水面高度投影后裁掉被池沿遮住的部分。
4. 游戏规则决定门能否开启、是否触发换景及返回状态；画面响应门扇、落光和脚步。室内分图可保留外景构图，室内本身另制。可选的第二个检验是单独开关一盏庭灯，核对灯体、湿石与水中亮斑同变，不能用目前整景熄灯图冒充。场景专属门槛和走法留在游戏，不先扩建通用编辑器。

**镜水庭院行走试作已交付，反馈见[水面与环境动态](#镜水庭院的水面与环境动态)。** [本机游玩](http://127.0.0.1:5207/) · [单文件离线版](../../test-results/moon-sun-stroll/index.html) · [雨夜全景](../../test-results/moon-sun-stroll/proof/night.png) · [近景观水](../../test-results/moon-sun-stroll/proof/shore.png) · [坐下避雨](../../test-results/moon-sun-stroll/proof/bench.png) · [礼堂内](../../test-results/moon-sun-stroll/proof/chapel.png)。单文件内含画面、数据和 PixelFX 许可，不用启动服务器。庭院取 24 px/m，角色约 40 像素高。从礼堂和东庭灯之间起步，便于直接上阶或走向池岸。

- `WASD` 或方向键走，`Shift` 快走，`E` 互动。鼠标或触屏点地面寻路，点物件会走近再互动。可点水面看提灯倒影、到紫藤回廊三张椅子上坐下，或在阴雨、雨后、雨夜开关两侧庭灯。晴日庭灯不供电。点门上五级台阶进礼堂，点祭台鸣钟，点地毯下端的门槛回到庭院。进出保留灯和天气，门外需要重新操作才会进入。
- `1 / 2 / 3` 或滚轮切全景、跟随、近景，`H` 收起外框，`Esc` 恢复。`C` 显示[碰撞与可通行面](../../test-results/moon-sun-stroll/proof/collision.png)，`O` 查[当前遮挡](../../test-results/moon-sun-stroll/proof/overlap.png)。`M` 开关合成的雨声、脚步、门响和钟声，默认静音。`R` 回到初始雨夜。
- [从源绘制](../../experiments/moon-sun/stroll/plates.py)沿用两处静水的礼堂、庭院、湿石与镜像，晴日基础层与上一轮 24 档原图匹配。分离雨丝，导出物件高度、接触面、门扇、植被标记及两盏灯组合的差分图，运行时采样水波和雨圈。人物按脚点和遮挡表合成，大片遮挡时局部透出剪影。共用[地面坐标和碰撞](../../experiments/moon-sun/stroll/src/core/ground.ts)，走路、动作、切图独立于天气绘制。[八向 96 帧](../../test-results/moon-sun-stroll/proof/traveler.png)含每帧灯芯位置。[室内](../../experiments/moon-sun/stroll/chapel.py)为专门绘制的固定视角地图，祭台阶梯是不可通行陈设。
- [路线复测](../../test-results/moon-sun-stroll/proof/routes.json)覆盖晴日 11 段、另三天各 15 段，共 56 段点选，另测方向移动、贴岸、坐下起身、拒绝穿柱、走到西侧后折返、上下门阶与返回后停留。[Edge 156 离线验收](../../test-results/moon-sun-stroll/proof/check.json)记录 18 个画面状态，包括[灯前](../../test-results/moon-sun-stroll/proof/front.png)与[灯后](../../test-results/moon-sun-stroll/proof/post.png)、[熄灯](../../test-results/moon-sun-stroll/proof/lantern-off.png)与[重新点亮](../../test-results/moon-sun-stroll/proof/lantern-on.png)、开门与室内椅背。触控模拟从全景点池水并退出观水，另查 390 × 844、390 × 225、844 × 390 布局。未观察到页面错误或外网请求。

[庭院实机连续录像](../../test-results/moon-sun-stroll/stroll.webm)从全景开始，经临水、熄灯、亮灯、回廊落座，回到礼堂开门。直接录制游戏画布，未录外框和声音。VP9，1056 × 720，完整解码 552 帧，末帧时间 19.049 秒，时间戳递增。室内另见实机截帧。重新录制的帧数取决于设备。

**复现**　保留上文的本地礼堂 GLB、Python 依赖、Node 与系统 Edge。从仓库根目录依次运行下列命令。离线游玩只需 `index.html`。

```sh
python -B experiments/moon-sun/stroll/plates.py
python -B experiments/moon-sun/stroll/traveler.py
python -B experiments/moon-sun/stroll/chapel.py
node node_modules/typescript/bin/tsc -p experiments/moon-sun/stroll/tsconfig.core.json
node node_modules/typescript/bin/tsc -p experiments/moon-sun/stroll/tsconfig.json
node experiments/moon-sun/stroll/routes.mjs
node experiments/moon-sun/stroll/build.mjs
node experiments/moon-sun/stroll/review.mjs
node experiments/moon-sun/stroll/film.mjs
```

**试作范围**　只开放池北侧石路、两翼与廊下、门阶和室内，近景围墙外与水池不可走。人物倒影以投影和可见水面近似，遮挡按固定机位处理。空间边界、站位与交互由本景提供。未验证任意地图自动转换、实时自由转镜或低端设备性能。正式项目仍需核对礼堂源模型和衍生图的使用与分发范围。

###### 镜水庭院的水面与环境动态

**用户反馈与范围**　用户认可现有制作路线，礼堂室内「可以」。对室外的反馈是「有但是不多，水面没有动态的感觉，环境也没有动态的感觉」。先处理认可过的静态场景进入游戏后的样式，暂不评价角色和移动手感。保留四天气、正交构图、青绿色屋顶、玫瑰窗与彩色水影。用户已确认制作水面和环境专项，提供原版、仅水面和完整环境三种定镜与正常游玩。仅限庭院试作，暂不接入框架。

**判断基准**　[雨夜原稿](../../test-results/moon-sun-waters/court/night-24.png)和[行走版全景](../../test-results/moon-sun-stroll/proof/night.png)中最醒目的水面形状是中央青橙窗影、左侧连续金色窗影与右侧孤立的庭灯倒影。先让人停在默认全景就能看出一阵风和一片水如何变化。关掉声音、不移动相机、不触发观水，也应成立。静帧用来保护构图与色阶，动感要看原速连续画面。

**本轮看稿反馈**　用户评价水面「好多了」，能感觉到风穿过庭院，确认动态画面仍保留原静态像素画的精致感。以本轮完整环境作为固定机位的画质参照。该反馈仅覆盖庭院环境表现。框架接入、角色与操作手感分别判断。

**动态试作**　[同机位对照](http://127.0.0.1:5208/) · [单文件离线版](../../test-results/moon-sun-motion/index.html) · [直接游玩](http://127.0.0.1:5208/?play) · [上一版](../../test-results/moon-sun-stroll/index.html)。默认 C 雨夜，静音、固定全景、隐藏人物。暂停可在同一时刻切换版本和天气，左右方向键逐帧前后看。「东灯亮」可单独熄灭右侧庭灯，晴日禁用。「进入游玩」回到可走动的庭院，「定镜对照」返回观察。

| 原速无声定镜 | 观察位置 |
| --- | --- |
| [雨夜 A · 原版](../../test-results/moon-sun-motion/night-A.webm) | 记住两侧灯影与中央花窗水影的形状，保留原来的水纹和雨。 |
| [雨夜 B · 仅水面](../../test-results/moon-sun-motion/night-B.webm) | 看右灯下方的金色亮带怎样断开再合上，再看青橙花窗水影、雨圈与睡莲。岸上沿用 A。 |
| [雨夜 C · 完整环境](../../test-results/moon-sun-motion/night-C.webm) | 从右廊紫藤看向池面，再看左侧树冠。留意灯下斜雨、塔旗、岸边花草和风停后的回摆。 |
| [雨后 C · 完整环境](../../test-results/moon-sun-motion/after-C.webm) | 没有持续降雨，单看檐滴间隔、水面余波和枝叶。 |

**原版为什么看起来静**　上一轮[实机录像](../../test-results/moon-sun-stroll/stroll.webm)包含走动和推近，可以查最终画面，缺少同天气长时间定镜对照。结合用户观感、已验收的实机截帧和绘制路径，优先排查以下三处。

- [成图的水](../../experiments/moon-sun/stroll/src/weather.ts)按短横段从同一行取色，整段小幅左右偏移并微调亮度。原稿的碎光、暗缝和池底已经合在一起，波峰很难让原来断开的窗影重新连上。雨圈在取色后叠上去，经过金色灯影时不会改变反射取样。更大的三圈波纹只在观水时出现。近看有细节，全景缺一块能连续追踪的变化。
- [可动标记](../../experiments/moon-sun/stroll/plates.py)只选了部分前景。紫藤与浮叶在同一标记内取相邻一像素，取到边界外就跳过。花穗外缘无法离开原来的剪影，大片左侧树冠没有参与。单纯加快会让花纹闪得更勤。
- [雨丝](../../experiments/moon-sun/stroll/rain.mjs)只取 PixelFX 的前层。空中雨线、[水面与石板落点](../../experiments/moon-sun/stroll/src/weather.ts)各走自己的时间。庭灯的[光晕](../../experiments/moon-sun/stroll/src/view.ts)会轻微变化，无法替代一滴雨从亮处落下到扰动水面的连续过程。[旧检查](../../experiments/moon-sun/stroll/review.mjs)按两帧间变化的颜色通道数判断局部更新，不能判断方向、轮廓、因果或变化是否醒目。

**先做一池可辨认的静水**　保留清晰的镜像位置，让运动穿过它。优先把右侧庭灯、旁边的暗水和一组睡莲放在同一镜头里，再扩到中央玫瑰窗和左侧长窗。右灯可以独立熄灭，特别适合区分水本身在动、灯在闪和亮点漂移。

| 层次 | 在全景里要能看到的变化 | 制作方法与限制 |
| --- | --- | --- |
| 平时的水 | 一段明暗相间的短波斜过暗水，先后经过相邻的亮斑。靠墙处少，开阔处更清楚 | 按池面坐标推进几组有方向、有长短的波。池底菱纹保持原位，只受微弱折射。池沿压住波纹，水体没有持续流向。 |
| 反射 | 东灯正下方的亮带短暂分成几笔，暗缝走过去，亮带再合上。玫瑰窗的青和橙偶尔错开，仍能辨出花窗 | 固定投影和遮挡，让同一局部波面决定横向偏折、取哪一行、亮片的宽度与断续。短亮片成簇出现、收短、消退，保留暗间隙。用现有色阶和像素簇，不滚动整张纹理，不随机逐点闪白。 |
| 雨点 | 少数大滴落进亮带，一点亮起，暗弧把光切开，近亮远暗的弧线向外展开，光在环后合拢 | 重点落点先改变局部反射，再补少量亮边。普通细雨只做小扰动。按池面透视压扁波环，截在池沿和叶缘。石板接雨留短促碎点，檐下保持干燥。 |
| 浮物 | 波经过时，睡莲一侧先抬起，花头略迟一点落下，叶缘的暗线跟着走 | 分开叶簇及其水下暗部，按所在波面轻微倾斜回落，限制漂移。叶片遮住水纹，与旁边的水保留接触。 |

**一阵风带起庭院**　以雨夜从右向左的一阵风为试稿，方向顺着现有斜雨。平时只保留小波和细雨。风起时右廊外侧几串紫藤先偏，雨丝在东灯光里显亮，池面局部变粗，左边铜山毛榉的外缘随后翻出较浅的一簇叶。风歇时细枝先回，花穗越过垂线再停，池面多留一段余波。下一阵改变间隔、强弱和覆盖范围。风向与到达时刻可以共享，植物、水纹和雨滴各自保留惯性。波纹按水面传播，不必和风走得一样快。

- 紫藤保留吊点，中段弯曲，末端摆幅最大。树冠从迎风边缘挑几簇受光叶片和枝梢，枝干与大块暗部稳定。先做这两块，塔旗、前景细花只在主次仍清楚时增补。石柱、墙、屋瓦、窗框和灯座不变形。
- 雨保留稀疏远层和有落点的近层。只给少数能追踪的近滴绑定起点、途经灯光、落点和余波。屋檐滴水落在檐外的石板，雨线和溅点尊重遮挡。无需把全屏雨滴都模拟成独立物体。
- 四天气沿用[原稿](../../test-results/moon-sun-waters/court/seasons.png)的光色。晴日看微波上的天光与叶簇翻面，阴雨看斜雨掠过和水面变碎，雨后看渐平的水影与间歇檐滴，雨夜优先看彩窗碎光和灯下雨线。避免通用粒子铺满四景。

**如何从静态稿进入游戏**　按会发生的变化决定导出内容。固定建筑和地面继续沿用 B 的像素画法。只重出会露底或改变形状的局部，并保留原画作为可切回的对照。

1. [庭院绘制](../../experiments/moon-sun/waters/court/painting.py)合成前已有水色、池底、建筑暗影与各光源投影。[镜像](../../experiments/moon-sun/fourth/canal/mirror.py)可在按水纹取样前保留暗影和亮带强度，分别保留东西灯、长窗与花窗冷暖色。继续使用原来的水位、遮挡与湿石数据。重新计算露在可动叶片下的水面和反射，避免沿用含睡莲孔洞的旧水面遮罩。
2. [原花木](../../experiments/moon-sun/waters/court/orchard.py)已有花串起点、长度、叶簇和浮叶位置。按组输出局部透明图、支点和干净背景，必要时从原绘制程序补出被挡住的廊柱或水面。用少量关键姿态定义弯折和受光，运行时按风的位置错开播放。保留前后遮挡，不拉扯整张成图。
3. 先沿用现有固定机位和绘制入口。离线准备不随时间变的投影与遮罩，运行时只处理池面与可动局部。[森林池塘](../../experiments/moon-sun/fourth/river/flow.ts)可借用同一波峰改变灯影宽度、断续与落雨响应的做法。庭院保留自己的像素色阶与镜像位置，不引入桥墩、水流或自由转镜。是否需要 GPU 加速留给实测，暂不抽公共接口。

**本次实现与取舍**　[水面分层](../../experiments/moon-sun/stroll/pool.py)保留池底、建筑暗影、长窗与玫瑰窗、两盏灯的投影，拆出 14 组浮叶。[水波](../../experiments/moon-sun/stroll/src/pool.ts)按局部波面重新采样，重点雨圈在取样时扰动反射。B 与 C 共享水面落点，B 保留旧版空中雨线，C 才将[近雨、落点与溅水](../../experiments/moon-sun/stroll/src/showers.ts)连起来。部分雨丝仅表现远景。沿用原构图，[分组花木](../../experiments/moon-sun/stroll/vegetation.py)和塔旗随[阵风](../../experiments/moon-sun/stroll/src/breeze.ts)从右往左先后响应。只处理这一固定机位，保留原版入口，未改公共框架。

**验证与限制**

- [四天气同刻截图与录像记录](../../test-results/moon-sun-motion/proof/compare.json)取自离线页面。暂停在 1.80 秒逐像素比较，四种天气的 A/B 在填实浮叶孔洞后的池区之外差异均为零。雨夜 C [熄东灯](../../test-results/moon-sun-motion/proof/east-off.png)时池内有 1,551 个像素改变，池外有 11,312 个，横坐标小于 700 的区域无变化。[复亮](../../test-results/moon-sun-motion/proof/east-restored.png)与[原帧](../../test-results/moon-sun-motion/proof/east-on.png)完全相同。结论限于这些采样时刻。
- 四段均由页面暂停后按每秒 30 帧步进画布录制，1056 × 720，VP9，无声。每段完整解码 300 帧，时长 10 秒，时间戳符合原速。另在浏览器看过实时全景和雨夜 C 成片。录制帧率不代表设备实时帧率。
- 两套类型检查和 56 段点选路线通过。[Edge 离线游玩](../../test-results/moon-sun-motion/proof/check.json)覆盖贴岸观水、灯前后遮挡、落座、开关灯、进出礼堂和触控模拟。[界面检查](../../test-results/moon-sun-motion/proof/audit/ui-audit-report.json)覆盖 7 个状态，未报告问题。另查 390 × 844、844 × 390、390 × 225、768 × 600、1366 × 920 两种模式的画布与按钮，未发现越界。未在低端手机实测。

**复现**　先按[行走试作](#镜水庭院从看稿到可玩场景)准备庭院、人物和室内资源。沿用同一套依赖，录制另需 Edge 的 VP9 编码支持和 Python 的 PyAV。下列命令在仓库根目录执行，输出到 `test-results/moon-sun-motion/`。观看只需打开该目录的 `index.html`。

```sh
python -B experiments/moon-sun/stroll/pool.py
python -B experiments/moon-sun/stroll/vegetation.py
node experiments/moon-sun/stroll/build.mjs --motion
node experiments/moon-sun/stroll/compare.mjs
node experiments/moon-sun/stroll/review.mjs --motion
```

**迁移后保留的看稿方法**　先在默认全景原速看完雨夜，再用雨后复核。阵风方向、强度与节奏由场景选择。

- 看第一眼能否说出哪片水正在变、风从哪里来。若只看见雨丝，先单看水，若只能看出亮度起伏，回去修亮带断开和恢复的形状。若水像河，锁住池底和反射中心，减弱同向搬移。若像噪点，先合并碎光和延长持续时间。
- 熄东灯，右侧金色光带消失，水上的波仍能经过，左灯和玫瑰窗保持各自来源。停风后树叶、垂花与水面分先后复位。晴日再看没有灯雨时的明暗与浮叶，阴雨再查雨线会不会遮住主体。
- 最后看实际游玩尺寸下的全景与跟随镜头，窄屏另看。暂停几处核对色阶、建筑轮廓、灯位与池沿，动态检查露底、双影、穿岸和循环跳变。只有局部放大才看得清的变化不足以解决本次反馈。

###### 固定机位动态场景接入判断

**第四批已接入**　[制作与游戏使用](../../tools/asset-pipelines/README.md#固定机位动态场景) · [验收命令](../../scripts/verify-pixel-environment.mjs) · [两景实测](../../test-results/pixel-environment/paired/verification.json) · [仓外复验](../../test-results/pixel-environment/isolated/verification.json)。本地结果按需重建，预览用 `npm run pixel:studio` 的「动态场景」。

**用户确认接入框架，范围为固定方向的正交像素场景。** 用户已认可庭院的水面改善、阵风可感知与动态时的原画品质。接入 Pixel B 可选分层导出、二维环境播放、调色台预览与配方重导。保留静态出图、游戏原有画法和配方默认值。选用此流程的游戏可平移、跟随和放大画面。自由转镜的 [Pixel World](../../packages/plugin-pixel-world/README.md) 水体沿用[独立评估](#第四批跨场景验证与接入顺序)。不升级现有游戏或发布 SDK。

**从试作到公共能力**　[桥头与庭院](#第四批跨场景验证与接入顺序)曾在 16、24 px/m 共用离线镜像、湿石与雨效。原试作依赖既有看稿图、庭院画幅和行走状态，按水中孔洞识别浮叶还会误选桥墩。正式工具从随附店铺或指定礼堂模型、各自的地形和标注重出。导出时明确浮叶与花头、水面受雨区和桥下保护区，记录灯位、檐线、支点及原画还原层。游戏只传表现时刻、配方与可选的涟漪列表。风向传播按实际画幅计算。调色台和 PixiJS 使用同一个二维合成器，游戏可按需挂载到像素层。

| 归属 | 交付给制作者的能力 | 边界 |
| --- | --- | --- |
| [Pixel B 出图与调色台](../../tools/asset-pipelines/README.md#三维模型的两条像素路线) | 从有标注的源图层和模型导出可选的场景清单与配套图层，记录版本、画幅与密度、投影、水域与岸线、反射和独立灯组、干湿遮挡、可动部件支点及背后底图。能预览四天气、单灯和同刻对照，支持从源返修。 | 继续支持原有 PNG。场景提供水位、灯位、遮雨区、浮物与固定障碍的明确区分。单张合成图缺少被遮住的内容，不能保证自动还原。 |
| 二维环境播放 | 由游戏传入表现时间、天气、灯组状态和局部扰动，让水波、倒影、雨圈、风与花木按同一时刻合成。[Pixel Stage 环境播放器](../../packages/plugin-pixel-stage/src/environment/player.ts)按需挂载，复用像素层、时钟、减弱动态和资源释放机制。 | 现有[精灵倒影](../../packages/plugin-pixel-stage/src/reflectionPass.ts)保留原行为。环境使用 Canvas 2D 合成后更新 PixiJS 纹理，成本见下表。渲染不改模拟，无需三维渲染器。 |
| 样景与游戏 | 庭院保留色阶、构图、风向、灯位、檐口、植被与四天气节奏。游戏继续决定行走、碰撞、交互和进出室内。 | 不将角色、关卡、看稿控件或整套庭院资源加入核心。礼堂模型与衍生图的再分发范围需单独核实，外发示例可用权利明确的素材。 |

**正式入口验收**　`npm run verify:pixel-environment -- --model <匹配的 Vesper Hall GLB> --out <新目录>`。省略模型时只验随附桥头。两景均为 1056 × 720、24 px/m。此前的 16 px/m 静态验证不能作为动态版的密度覆盖。

- [调色台](../../test-results/pixel-environment/paired/court-studio.png)支持暂停、逐帧、原版静态底板、仅水面和完整环境。1.8 秒时与已看稿的[完整环境帧](../../test-results/moon-sun-motion/proof/compare.json)逐像素比较，晴日、雨中、雨后、雨夜各有 6、1610、1319、1632 个像素不同，整幅 760320 像素。晴日差异集中于右上花瓣，其余三幅每通道最大差分别为 8、2、8。雨夜与雨后另取第 0、54、103、142 帧，对应每通道最大差分别不超过 9 和 2。旧试作的原版和仅水面带有其他动画，正式对照则隔离静态层和水域，不能用旧 A、B 帧判等。看稿认可限于先前试作。
- [庭院连续采样](../../test-results/pixel-environment/paired/court-motion.png)可见花穗移动、灯影断合及雨圈。[桥头连续采样](../../test-results/pixel-environment/paired/bridge-motion.png)中桥墩轮廓固定，桥旁水面和灯影变化。两景四天气下，仅水面模式未改池外像素。桥头在露天水面传入涟漪有效，在桥下保护区传入无变化。移动西灯后，[桥头岸线](../../test-results/pixel-environment/paired/bridge-hidden/projection.json)与[庭院矮墙](../../test-results/pixel-environment/paired/court-hidden/projection.json)分别挡住全部 148、197 个投影样本，另一灯投影通道逐像素不变。移回后清单、配方、投影记录及全部 PNG 与初始导出逐字节一致。
- 调色台切换天气、关灯复亮、参数调整、原配方同刻对照、撤销与重做、导出 PNG、配方导回与错误值拒绝通过。重打包保留原层像素。Pixi 原尺寸回读与合成画布一致，已检查倒放定位、暂停恢复、减弱动态、双实例隔离、销毁与重挂。旧调色台回归和 21 项旧出图测试通过，包含单独补跑的两份外部礼堂 GLB 对照。
- `--sdk <候选 manifest.json>` 创建临时仓外项目并安装候选包。`0.5.0-env.1` 实测由 `gk:pixel-b` 调用所关联框架工具生成桥头，与仓内清单及图层逐字节相同。仓外项目类型检查通过，按安装包 `dist` 构建播放器，完成两景 WebGL 播放、回读与释放。制作端依赖关联框架与 Python，运行端只用已导出的资源。未发布候选，也未改动现有游戏。

**编辑器与框架回归**　默认启动仍为方案 B，切入「动态场景」前没有场景请求。首次进入自动生成桥头，往返原页复用缓存并保持暂停。Edge 与 Chrome 已实测暂停换景，Chrome 在同一时刻切到移灯版再返回，画面恢复一致。[调色台界面检查](../../test-results/pixel-environment/audit/ui-audit-report.json)的六个状态均已覆盖。游戏 HUD 审计每个状态各报一次既有通栏和 `Pixel World 实时` 标签过长，共 12 条，退出码为 1。保留制作用工具栏和原有标签，不将调色台作为游戏 HUD 交付。

`npm run typecheck` 40 个项目、`npm run check:boundaries` 52 个入口、两种 starter 构建及环境与舞台 10 项定向测试通过。`npm run test:e2e` 的 Web 路径通过，两个 Electron 用例超过 30 秒。单独以 90 秒上限重跑两个用例通过，包含窗口重建、重启和设置保留。

**全仓默认时限未过。** `npm test -- --maxWorkers=2` 共 1,131 项，首轮 1,092 通过、29 失败、10 跳过。12 个失败文件中有 6 个按原时限串行重跑通过。另 6 个涉及 SDK 打包和仓外项目、项目验收、浏览器试玩与回归。仅在补充运行的内存中将这些文件的用例与钩子限时延至 240 秒、两个命令行子进程限时延至 120 秒，39 项全部通过。仓库中的测试、断言和时限未改。补测覆盖了首轮失败和跳过的功能，未证明标准时限下稳定通过。

**同机短测**　Edge 156、RTX 5060 Ti，原画尺寸，预热 6 帧后采 30 帧。单位为毫秒。帧间隔含浏览器调度，绘制时间含 CPU 合成与纹理更新请求。Pixi 提交中位数均为 0.1 ms，未同步等待 GPU 完成。

| 工作区构建 | 静态 / 完整绘制中位数 | 静态 / 完整帧间隔中位数 | 静态 / 完整帧间隔 P95 |
| --- | --- | --- | --- |
| 雨后桥头 | 0.8 / 9.4 | 10.0 / 10.1 | 10.3 / 11.4 |
| 镜水庭院 | 0.9 / 9.3 | 14.3 / 14.9 | 17.7 / 30.5 |

每次全图更新的 RGBA 数据为 3,041,280 字节，浏览器堆快照约 62–76 MiB，含验证页与读回缓存。仓外复验两景完整绘制中位数 9.5、9.1 ms，帧间隔 P95 为 11.6、11.3 ms。采样波动明显，不能据此承诺稳帧或推算独占显存。具体游戏采用前需在目标设备复测实际镜头、同屏角色与其他负载。当前限制为有标注的固定视角、水平水面、最多两组独立环境灯。新场景要提供自己的遮挡与干净底图。低端设备、自由转镜及流水分流未验。

###### 第五批：从新场景起稿到局部返修

**用户已确认实施，并要求降低验证次数和耗时。** 沿用第四批本地提交 `523b29c` 和 `3e2759c` 的场景与证据。取消单独的庭院第三灯位实验、桥头重复移灯和额外的「雨棚渡口」试作。本轮使用既有实景，完成后集中验收。继续限定固定机位、水平水面和四天气，保留已认可的水面、风感与像素细节。角色、手感和自由转镜另议。

**实施范围**　[项目入口](../../tools/asset-pipelines/pixel-b/environment/project.py)区分场景源和已画好的运行时分层。项目保存可复用的模型、材质、锚点和手修稿。桥头允许自定岸线与布局，庭院保留已绘好的礼堂、长廊、固定机位和水池。操作与交付见[固定机位动态场景](../../tools/asset-pipelines/README.md#固定机位动态场景)。

- 用项目里的模型、材质、画幅、机位、水位、物件标识和锚点描述布局。几何能确定的灯心、湿石受光区、可见倒影、檐滴与遮雨范围由工具推导。明确浮叶、固定柱和花木支点，保留跟随物件或固定在世界位置的手修层。
- 沿用 [Pixel B 选区和保护检查](../../tools/asset-pipelines/pixel-b/selection_ticket.py)及 `pxl scene` 的物件绑定思路。AI 改物件时更新来源与关联层，调风力或波速时只改显示配方。调色台支持看来源、看差分、同刻重载和恢复。游戏继续读取 `scene.json`、PNG 和 `look.json`。
- 先处理确实反复手填的位置。缓存、素材库扩建和大场景优化随实际需求推进。第四批完整绘制约 9 ms 的短测可供参考，等有目标设备或实际卡顿再专门测性能。

**本批交付与验证**　已用随附雨后桥头完成一次局部改稿。只改西灯的平面落点 `[63,269] → [77,225]`，保护东灯。灯心与湿石雨点区移动，岸墙挡住全部 148 个原本可见的西灯投影样本，水面定向雨点少一处。东灯的 148 个投影样本、光照通道和可见选区保持。四天气及开关灯组合共 12,162 个不同像素，差分外接矩形 `[44,251,173,565)`。提交复用已审图层，原稿与改稿各自的最终运行时 PNG 均与目检版本逐字节相同。

- 在调色台实际播放，点选物件、设置保护、复制改稿单、查看差分，切换和恢复时保持暂停时刻。Edge 实测导出暂时不可读时保留画面，同路径换稿后可重载并回到上一版。另验证已有礼堂模型能导出庭院 25 个可见物件，共用笔刷后核对 21 组花木归属。未另做庭院移灯或新地图实验。
- `python -B tools/asset-pipelines/pixel-b/test_environment.py` 3 项与 `npm test -- tests/pixelEnvironment.test.ts` 4 项通过。小尺寸用例覆盖遮雨、柱体、浮叶、花木支点、两种手修、来源失效与直接或间接保护冲突。原测试的浮叶与柱体投影相交，修正落点后保留相交处作为反例。
- [本机项目源](../../test-results/pixel-environment/fifth/art/source.json) · [改稿单](../../test-results/pixel-environment/fifth/west.json) · [交付目录](../../test-results/pixel-environment/fifth/bridge/scene.json)。从根目录执行 `npm run pixel:studio -- --environment test-results/pixel-environment/fifth/selection/original/scene.json --environment test-results/pixel-environment/fifth/bridge/scene.json`。首项是原稿，第二项可看差异。项目源可直接另存搭景，改稿单只接受有版本依据的物件移动。运行时格式保持不变。未发布 SDK，未做新游戏或目标设备验收，未取得用户对本批画面的审美确认。

**后续**　随下一幅实际场景复用上述入口。制作中不分阶段跑回归，不做例行多版对照。动态变化看一段正常速度的实机画面，静态改动只看必要帧。默认只交结论和一个可看入口，不另外制作拼板、长录像或独立测评报告。

直接相关检查和仓库规定的必检项集中到最终改动后执行，已有有效结果复用。只有发现具体问题、改动了共享逻辑或用户明确要求时，才扩大相关覆盖。发现失败先定位，修复后只复查受影响的用例及必要反例。耗时的无关失败单列说明，不围绕同一超时反复重跑。

###### 第六批：整景局部改稿与实时灯光

**用户已确认，并要求同步优化动态 Pixel World。** 第五批已本地提交 `3ca79da`。定镜复用已有建筑选区、色阶和分区供电，用一次改稿把窗面、湿石和水面表现一起改对。保留四天气、既有项目和手修层。用户要求减少重复验证，本批不安排独立新地图、连续看稿或性能专项。

**实时方向选择**　Pixel World 已有全局日照、灯火色调、铜环高光与枝叶让路。此次选择按稳定标识单独调节场景灯具，联动光源、光晕与发光表面，转镜和播放时保留调整，其他灯和移动光源继续独立工作。共用调色台的选取、保护、改稿单和同刻对照方法，按实时场景自身的配方保存，保持旧画法默认输出。沿用已有日晷林地和密林路线，和定镜改稿合并验收。

**已实现并集中验收。** [调色台](http://127.0.0.1:5299/) 的定镜页第一项为原稿，第二项为审稿后应用的雨夜改稿。同页切换 Pixel World 可调实时灯具。使用说明见[整景改窗](../../tools/asset-pipelines/README.md#在整景里改一扇窗)和[单灯调整](../../packages/plugin-pixel-world/README.md#可选单灯调整)。从根目录运行 `npm run pixel:studio -- --port 5299 --environment test-results/pixel-environment/sixth/base/scene.json --environment test-results/pixel-environment/sixth/bridge/scene.json` 可重开本机对照。

1. **实例与选稿。** 运河建筑可引用项目内 `look.json`，v2 校验模型和材质来源，v1 保留原有部件与色板校验。相同几何按实例保存局部色阶和分区供电，按指定天气生效。省略外部配方时沿用默认画法。`--inspect` 和调色台按可见像素提供部件、玻璃、供电区和配方摘要。可保护整件或指定部件，点击目标复制改稿单，以 `--select` 预览再用 `--edits` 应用。选区与手修层冲突时报告位置，不覆盖源稿。
2. **直接与关联变化。** 切换供电重新计算可见发光面、入口落光、湿石碎光、光晕和受遮挡的水面灯影。复用运河原有三通道，仅在各天气暖色倒影不同时写入 `pool.glassBySky`，此时需配套 Pixel Stage。旧场景和庭院彩色通道保持原解释。未增加运行时灯组，未开放任意彩色动态反射。差异显示未受波纹扰动的信号，按时刻变化的最终画面由实机对照。
3. **原稿与投影复用。** 从上次导出的 `project/source.json` 续改自动核对项目、画法、配方和文件摘要，独立源可用 `--reuse`。原稿缺乏依据时重绘，单个建筑缓存失效时重新投影该建筑。移动或有自定义动态植被图集时重新合成各天气。应用时核对改稿单与预览文件，复制已审候选。未测整体提速比例。
4. **实时单灯。** 按灯具标识绑定照明、光晕与发光材质，点击时按可见深度拾取，延用游戏管理的灯位和运动。调色台能选石拱西灯、东灯、日晷和游侠提灯，独立调通电、滤色、强度并锁定。`pixel-world/local-lights-v1` 包裹已有配方，对照时保留全局光色、姿势与镜头。保护锁定单灯参数，全局光照仍会改变其外观。

**集中验收证据**

- [原稿投影](../../test-results/pixel-environment/sixth/base/projection.json)显示钟表铺三扇窗通向水面的可见样本均为零。选择湿石覆盖最充分的中窗，执行[雨夜改稿单](../../test-results/pixel-environment/sixth/window.json)，保护左右窗、门灯、东岸灯与书店。[调色台关联差异](../../test-results/pixel-environment/sixth/studio.png)共 9,008 个变化像素，其中直接 2,770，关联 6,238，含湿石 3,717。水面变化为零，符合遮挡。四种岸灯组合中的 98,922 个保护像素均无变化。实际水面重叠光源分离由小尺寸合成用例覆盖，未以本景声称看到了中窗水面倒影。
- 原稿 22 张运行时 PNG 与第五批原稿逐字节一致。此次复用原稿、书店投影和 16 层，最终仅 `night.png` 内容变化。原稿与应用版各 22 张图均与对应预览一致。Edge 中正常播放、点击中窗、保护、复制改稿单、分看差异；在 0.76 秒切换前后，晴日相同，恢复原稿后雨夜相同。
- [实时画面](../../test-results/pixel-environment/sixth/world.png)与[本机单灯配方](../../test-results/pixel-environment/sixth/single.json)。Edge 点击东西两灯，西灯断电并保护，东灯滤色 `#98DDFF`、强度 120%。同机位对照和撤销、重做恢复相应图像，改动锁定西灯的导入被拒，正确文件可导入。密林从 F98 播放至 F143 后[转动镜头](../../test-results/pixel-environment/sixth/turn.png)，提灯保持断电，随后可重新通电。
- `python -B -m unittest test_facade test_environment` 8 项、关联的 8 个 Vitest 文件 39 项、工作区 40 个项目类型检查、两种 starter 构建和 3 项 E2E 通过。仅定向运行 Vitest。未验证低端设备预算、未发布 SDK、未取得用户对本批画面的审美确认。下一次真实项目按需启用单灯或建筑选稿，需分天气灯影时同步更新播放器。

###### 第七批：让灯影跟着提灯走

**用户已确认实施，已完成集中验收。** 第六批已本地提交 `4e7a0d825d`。本批把森林池塘试作中的静水、雨圈、湿石与第六批单灯控制接起来。Pixel B 在改稿前提示一扇窗的光能否到达水面。保留两条管线各自的配方与渲染方式。用户尚未对本批画面选稿。

**希望看见的变化**　雨夜，游侠提灯走到池边。石板上先出现一段短反光，越过岸石后，水面亮带随步伐和波峰断续。转镜时水纹留在池中，灯影随视角改变。只关提灯，提灯照出的亮带消失，岸灯与日晷继续发光。雨停后雨圈收住，石板保留湿润反光。

**为什么先做这一项**　用户此前认可[森林池塘及四种天气](#第四批跨场景验证与接入顺序)。[正式水材质](../../packages/plugin-pixel-world/src/material.ts)已有基础波纹，[池塘试作](../../experiments/moon-sun/waters/pond/grove.ts)验证过水位、遮挡与转镜。但[试作光照](../../experiments/moon-sun/fourth/river/current.ts)单独维护灯表与暖色亮带，切天气时还会重设灯强。照搬会产生两份状态，难以保证第六批的断电、滤色与保护在倒影中一致。第六批桥头也表明，灯窗可见和灯影能越过岸墙是两件事。

| 优先顺序 | 交付内容 | 取舍与边界 |
| --- | --- | --- |
| 1 · Pixel World 静水和湿石 | 在现有林地显式启用池塘。场景提供水平水位、岸线或地形、受湿石面与遮挡体。波纹和雨圈按世界坐标生成，晴日、雨中、雨后、雨夜分别控制水色、雨势与湿润度。 | 先支持静水和已标注的石面。复用岸线、遮挡采样，几何或水位变化时才更新。保留原版和 W3 默认值，暂缓桥墩分流、整景镜面重绘与新地图。 |
| 2 · 单灯联动 | 固定岸灯和移动提灯从同一组实时灯具读取位置、有效光色、强度和供电。根据水位、镜头与遮挡形成断续灯影及短湿光，保留重叠处的其他光。 | 只让明确指定的灯参与反射，避免满屏萤火亮点。天气预设不改写单灯参数。光晕被前景挡住与光源到水面的路径被挡住分别处理。 |
| 3 · 调色台和 AI 返修 | 在现有入口增加临水姿势、天气、倒影和湿石控制。单灯可选、可锁、可导入导出。改稿单记录目标、保护项、天气和复看姿势，原稿与候选在相同时刻、镜头和动作下切换。 | 复看信息与游戏配方分开。普通调灯、切天气无需重新建场景。旧配方可读，关掉新效果可回原画法。 |
| 4 · Pixel B 选窗提示 | 从同版本导出读取各天气的可见发光面、通过遮挡的水面样本和湿石候选范围，选窗时显示并写进 AI 改稿单。区分断电、射线被挡、没有接收面及证据不足。 | 复用已有投影，缺记录时提示未知，不为选窗重绘。候选覆盖不等于最终差分，重叠光源和波纹会改变结果。暂缓任意彩色反射及更多运行时灯组。 |

**一次集中验收**　沿用森林池塘的一段雨夜临水动作，边走边转镜，停下单独切换提灯，核对遮挡、邻灯、雨圈、同刻恢复和配方回读。其余天气与重叠光源用小用例检查。Pixel B 用第六批中窗“湿石有变化、水面为零”和已有可见岸灯作对照，优先读存量数据，缺少必要标注才补算。只交一个调色台入口，不新增多版录像、独立样景或性能专项。若实机出现帧时问题再定位，未指定目标设备前不承诺性能档位。

**接入方式**　新增可选 `pixel-world/pond-v1` 记录天气、倒影、湿石与降雨强度，继续用 `pixel-world/local-lights-v1` 保存灯具和保护项。复看机位与时刻只进制作工具。按已有林地和桥头合并验收，未授权发布 SDK 或切换已有游戏。

**制作入口**　打开[调色台](http://127.0.0.1:5300/#world)，选「森林池塘 · 临水」。[森林池塘](../../packages/plugin-pixel-world/README.md#森林池塘与湿石)共用原林地的地形和游侠，增加三盏岸灯和遮挡石柱。初始停在雨夜 F72。可选六个姿势或拖到任意动作帧。单灯返修保留其他灯，导入池塘候选后可同刻看导入前的配方。改稿单附上天气、目标、保护要求、镜头与帧号。游戏配方不保存复看机位与时刻。

切到「动态场景」查看[选窗提示](../../tools/asset-pipelines/README.md#在整景里改一扇窗)。第一项为本批原稿，第二项为中窗断电候选，第三项为缺少标注的第六批原稿。选灯时只读同版 `lightHints`，核对导出清单与画面文件。旧稿仍可编辑，缺证据时显示未知。重开同一组本机材料可运行 `npm run pixel:studio -- --port 5300 --environment test-results/pixel-environment/seventh/base/scene.json --environment test-results/pixel-environment/seventh/preview/scene.json --environment test-results/pixel-environment/sixth/base/scene.json`。

**集中验收结果**

- [雨夜临水实屏](../../test-results/pixel-environment/seventh/pond.png)和[材质读回记录](../../test-results/pixel-environment/seventh/verification.json)来自调色台的同一段动作。Edge 中单独熄灭提灯，F32 影响 197 个石面采样点，水面为零。F72 影响 2,815 个水面采样点。F98 影响 3,699 个水面和 200 个石面采样点。两处水中亮带的红光重心距几何镜像点约 0.05 米、0.075 米。这些计数取自延迟光照前的材质缓冲，包含保护边，不是最终 PNG 的差异像素数。
- 转镜约 0.94 弧度，北灯仍有 522 个水面采样点受影响。按石柱实际包围盒独立求交的 87 个遮挡点均未漏光。逐灯复电恢复原材质，未动邻灯。雨夜 F72 从斜上方点灯位中心会碰到不发光的外壳。按实际材质差异定位到 17 个可见灯芯像素，点击其中一个能选中游侠提灯。可直接用列表选择被遮住的灯。
- 已核对播放时转镜、四天气往返、雨圈、湿光和水中倒影分别关闭、保护冲突拒绝、改稿单、配方回读和同刻对照。切天气前后保持同一画布与灯具参数。切换原稿和导入的滤色候选时，各自恢复到与切换前一致的画布截图。重叠灯、水位和地形重建、共享材质与释放另由小用例覆盖。
- [桥头中窗实屏](../../test-results/pixel-environment/seventh/bridge.png)和[改稿前记录](../../test-results/pixel-environment/seventh/inspect.json)显示雨夜中窗 728 个发光样本全部被岸墙阻挡，湿石候选 3,717 像素。西岸灯有 148 个水面样本。旧生成器缺少逐窗遮挡记录，保留第六批项目源，按新版重出一次原稿后再读缓存。沿用第六批中窗断电要求和保护项，更新原稿版本。[候选差异](../../test-results/pixel-environment/seventh/preview/editor.json)复用原稿与 16 个图层，湿石实际改变 3,717 像素，水面为零。断电提示归零，旧稿提示未知，AI 改稿单含四天气依据。候选与结果在这个例子相符，不能推及所有叠光场景。
- `python -B -m unittest test_environment test_facade` 12 项、7 个定向 Vitest 文件 32 项、40 个项目类型检查、两种 starter 构建通过。starter E2E 首轮 2 项通过，Electron 跨重启用例在 30 秒超时，单独复跑该项通过。未修改 starter。没有跑全仓测试、低端设备性能专项或发布 SDK。下一次实际项目可按光源与接收面选稿，性能预算按项目设备另验。

###### 第八批：森林池塘精修

**候选已完成实机对照并提交，视觉效果未获认可。** 第七批已本地提交 `28e17fd911`。用户认为 Pixel World 整体观感仍逊于 Pixel B。第八批只做一份林地美术候选，保留 W3、森林池塘、四天气和移动提灯。原稿按第七批配方绘制，不变更正式默认值。

**对照依据**　沿用同版调色台的[临水 F72](../../test-results/pixel-environment/seventh/pond.png)与[雨后桥头](../../test-results/pixel-environment/seventh/bridge.png)。桥头中窗的青色是编辑选区。两景都在雨夜，但内容、机位和逻辑画幅不同，林地为 480 × 270，桥头为 1056 × 720。林地在相似的预览宽度下像素更粗。两张图能帮助挑选先改的位置，不能由此断言实时渲染的画质上限。动态观感需看原速转镜。

| 画面问题 | 实屏观察 | 建议先改的地方 |
| --- | --- | --- |
| 主体与灯光 | 桥头的暖色集中在窗格、门阶和几处短倒影，桥洞和屋面保持连贯暗部。临水的左下路面、上岸两盏灯同时很亮，手灯容易融进脚边的亮石。 | 收窄固定灯照亮的地面，保留灯芯。把人物手边的背景留暗，让视线从兜帽落到提灯，再顺着倒影入水。用灯灭时仍看得清脚下路的画面控制暗部。 |
| 地点辨识度 | 书店圆窗、钟楼和拱桥的轮廓各有区别。临水镜头里日晷只剩边角，岸灯轮廓重复，右侧树冠占去很大一块画面。 | 在靠近游侠的石阶里嵌一段断开的铜环，沿用日晷的长短刻度。让一端没入水中，另一端被苔草遮住。给树冠边缘留出缺口，保持前景纵深。 |
| 材质的细节 | 桥头的瓦、窗框、砌石各有走向。林地近处能看出连续的平直岸壁、规整石块和成团圆冠。 | 只细化提灯照到的一小段岸线。石板做错缝、缺角、积水短边，草沿缝隙生长，叶片在受光边缘成簇。远处保留整块冷色，避免细节铺满画面。 |

**[沉入水中的日晷 · 实时对照](http://127.0.0.1:5301/)**　打开即停在雨夜临水 F72。按 `C` 或点右上角切换，保留动作、机位、天气和单灯调整。点「播放」沿原路线举灯挥剑、回望、走到全塘。拖动画面转镜，滚轮缩放，点灯芯选灯。默认选中游侠提灯，可单独断电或全部熄灯。自由行走时用 WASD 或方向按钮，空格举灯挥剑。复位回到当前稿的雨夜 F72。

**本稿的取舍**　固定 480 × 270 逻辑画幅、镜头、角色姿势和灯位。收窄岸灯，保留琥珀色灯芯，减弱晴日的补光。提灯玻璃略向外鼓起，光晕收窄。半沉的铜环沿用日晷长短刻度，环心换成暗色玄武岩，外侧错缝石阶保留湿光。青苔、碎石、蕨叶和树根在崖边分组。近景柳枝向两侧分叉，露出一段水面和树干，远树仍用 W3。沿用[第七批场景](../../packages/plugin-pixel-world/example/pond.ts)和[局部照明](../../packages/plugin-pixel-world/src/lighting.ts)，[美术候选](../../experiments/moon-sun/eighth/art.ts)只在对照页启用。单纯压低曝光会同时损失灯芯和角色，提高分辨率也不能解决亮部争抢，本批都未采用。没有新增天气、地图和后期滤镜。

**实机证据与局限**

- [原稿](../../test-results/pixel-environment/eighth/before.png)与[精修](../../test-results/pixel-environment/eighth/after.png)共用第七批路线。将第七批调色台截图的画布区域 `(0,214,976,549)` 与新入口原稿画布分别按最近邻还原到 480 × 270，129,600 个 RGB 像素一致。
- 在同尺寸 Edge 截图的左下区域 `x∈[0,260), y∈[240,480)`，按显示 RGB 计算的亮度 `0.2126R + 0.7152G + 0.0722B > 200` 的像素由 27,518 减为 772。单独[关掉提灯](../../test-results/pixel-environment/eighth/hand-off.png)后，这块仍为 772，手边及水中对应亮带的两个局部取样区均降为零个高亮像素。该观察衡量亮部面积，不代表真人注视点或美术偏好。
- [全熄灯](../../test-results/pixel-environment/eighth/blackout.png)仍能看见石路、断环和岸线。[举灯挥剑](../../test-results/pixel-environment/eighth/raised.png)时剑光有一瞬遮住手灯，[转镜](../../test-results/pixel-environment/eighth/turn.png)可从侧面看清铜环与倾斜的断口。沿用旧动作。远侧部分崖面仍能看出平直切面。当前尺度可以读出主轮廓，尚未做更高分辨率对照，未验证低端设备性能。
- Edge 实际入口跑过日晷到临水、F72 至 F143，覆盖播放中切稿、暂停切回、四天气、单灯调色和断电、转镜缩放、行走挥剑及复位。F72、F98、自由行走暂停态切回后截图一致。仓库 40 个项目类型检查、两种 starter 构建和 3 项 E2E 通过。调完试稿灯光和石面后，场景类型检查、6 个定向测试文件 27 项和 Edge 对照通过。调整窄屏灯名宽度后重新打包，Edge 在 320、390、992 像素宽度均能切稿，未见横向溢出，桌面画面与调整前逐像素一致。

**复看**　`node experiments/moon-sun/eighth/build.mjs` 生成[离线单页](../../test-results/pixel-environment/eighth/index.html)，可直接打开。`node experiments/moon-sun/eighth/review.mjs` 重建单页并刷新对照截图。

###### 第八批反馈与画面诊断

**用户反馈**　第八批已本地提交 `b7b59e96cb`。用户仍觉得画面「脏脏的」，距离 Pixel B 还有点远。保留第八批作对照，尚未决定将这套画法用于其他场景。

**画面判断**　上次解决了左下岸灯照白路面的问题，却在主角周围增加了一圈密集的亮边。高亮面积只能说明有多少地方很亮，无法说明兜帽、靴子、手灯是否能从背景里分离。

- [雨夜临水](../../test-results/pixel-environment/eighth/after.png)里，铜环在兜帽两侧露出，剑尖与芦苇重叠，灯芯、刻度和湿石互相挨着。右侧柳树暗面和池心有整块颜色，人物周围反而最碎。[全部断电](../../test-results/pixel-environment/eighth/blackout.png)后仍有亮弧和石缝，[雨后](../../test-results/pixel-environment/eighth/weather-after.png)没有雨丝时也能看到细碎的草尖和切面。两张图各自改变了部分条件，无法拆出每层的单独贡献。
- [第八批石阶](../../experiments/moon-sun/eighth/steps.ts)的短湿边宽 0.034 米，铜边宽约 0.09 米。按 F72 每米 33 像素估算，投影缩短前分别只有约 1 和 3 个逻辑像素。刻度、叶尖、石块倒角在相近尺度上重复。[表面颗粒](../../packages/plugin-pixel-world/src/material.ts)、[轮廓与局部灯光](../../packages/plugin-pixel-world/src/lighting.ts)和[湿石反光](../../packages/plugin-pixel-world/src/pondShader.ts)再叠上去，冷灰、黄褐、青绿在很小的范围内反复交替，容易显花、显灰。颗粒固定在物体空间，现有静帧不能证明发生了动态闪烁。
- [Pixel B 桥头](../../test-results/pixel-environment/seventh/bridge.png)也有密集细节。屋瓦顺坡成排，拱券顺着桥洞，铺石按行错缝，背景树林压成大块。其[桥面与墙体](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py)先按材质和砌块选色阶，再局部混入灯光。人眼能先看见屋顶、桥洞和道路，再读纹理。两图的内容、机位、逻辑画幅不同，无法凭此判定实时渲染上限或提升分辨率的独立收益。

###### 第九批：森林池塘

**已撤回第九批美术。** 用户认为上一次更好看，要求恢复第八批并保留提高分辨率的能力。以下是退稿时的历史证据，当前试验见[第八批分辨率对照](#第八批分辨率对照)。

**试过的取舍**　环心和步道改用整块冷石，清理草丛和碎石，亮铜只留在入水断口。柳冠按枝簇分明暗，降低颗粒和描边，统一石材和树叶色阶。湿石减少反光，波纹沿同一方向展开。画面亮点减少的同时也损失了石阶、枝叶和湿光的细节。没有证据把用户偏好归因于其中某一项。

**同帧判断**　[第八批](../../test-results/pixel-environment/ninth/before.png)与[第九批](../../test-results/pixel-environment/ninth/after.png)都在雨夜临水 F72，480 × 270，每米 33 像素。原稿与第八批留存图的 129,600 个逻辑像素逐一相同。新稿的剑尖落在整块石面上，靴子和手灯下方能看见连续的明暗分界，亮铜留在右侧断口。[全部熄灯](../../test-results/pixel-environment/ninth/blackout.png)后仍能沿左岸大石走到环心，断口有一条反射天空的亮边。[单关提灯](../../test-results/pixel-environment/ninth/hand-off.png)后，对应的两笔暖色水光消失。晴天的剑尖和受光石板明度较近，[雨后](../../test-results/pixel-environment/ninth/weather-after.png)仍能看出左侧草地的直边和远岸大切面。[挥剑](../../test-results/pixel-environment/ninth/raised.png)时原有剑光仍短暂盖过手灯。

为检验细碎亮点是否减少，取 Edge 截图实际画布的 960 × 540 像素，去掉截图顶端的一行外框，每个 2 × 2 色块还原为一个逻辑像素。以左上角为原点，统计 `x∈[100,230), y∈[60,160)` 内的游侠、武器和石阶。亮度用显示 RGB 的 `0.2126R + 0.7152G + 0.0722B`。若中心比上下左右至少三个相邻像素各亮 24 或更多，计一个点。算入剑尖、灯芯、雨丝、叶尖等有意的亮笔。这是局部对比度抽样，无法单独衡量美术品质或玩家偏好。

| F72 的同一区域 | 第八批 | 第九批 |
| --- | ---: | ---: |
| 雨夜 | 603 | 142 |
| 雨夜全部熄灯 | 544 | 127 |
| 雨后 | 782 | 173 |

**历史对照**　[第八批 960 × 540](../../test-results/pixel-environment/ninth/dense-before.png)与[第九批 960 × 540](../../test-results/pixel-environment/ninth/dense.png)的画面内容不同，不能用这两张图单独判断分辨率的影响。保留[退稿离线页](../../test-results/pixel-environment/ninth/index.html)作为历史记录。

###### 第八批分辨率对照

**用户决定**　恢复第八批的美术，保留提高分辨率的能力，单独对照像素密度。已撤回第九批专属布景和着色，恢复 `b7b59e96cb` 的石阶、铜环、草叶、灯光、雨圈和倒影。原有[第七批与第八批对照](http://127.0.0.1:5301/)保持原画幅。

**[打开三档实时预览](http://127.0.0.1:5302/)**　初始为第八批雨夜临水 F72，展示新增的 1440 × 810。点右上角或按 `1`、`2`、`3` 选档，`C` 循环。右下角可全屏。三档按相同比例增加逻辑画幅和每米像素数，保持取景、动作、灯位和显示尺寸。窄窗口会缩小显示，建议全屏观察。[三档局部对照](../../test-results/pixel-environment/density/detail.png)按下表顺序从左至右排列，取自每张 1440 × 810 实屏的相同区域 `x∈[334,658), y∈[181,475)`。

| 按键与雨夜实屏 | 每米像素数 | 同帧观察 |
| --- | ---: | --- |
| `1` [480 × 270](../../test-results/pixel-environment/density/f72-480.png) | 33 | 兜帽和铜环的轮廓有明显阶梯，人物脸部和脚边刻度容易挤成一块。 |
| `2` [960 × 540](../../test-results/pixel-environment/density/f72-960.png) | 66 | 眼睛、帽檐、刻度和湿石接缝分开，剑刃和雨丝仍有可辨认的像素台阶。 |
| `3` [1440 × 810](../../test-results/pixel-environment/density/f72-1440.png) | 99 | 灯罩、剑缘和水纹更连贯，树冠和石板的三维切面也更容易辨认。 |

**反馈修正**　前两档之间人物的五官和刻度更容易分开。用户认为第三档已经没有像素感，不再以继续加密作为主要优化方向。第三档仅作对照，框架默认值未改。最高档是原稿九倍的逻辑像素量，未测低端设备帧率，尚未选定常用档位。

**复看与验证**　`node experiments/moon-sun/density/build.mjs` 生成[离线页](../../test-results/pixel-environment/density/index.html)，`node experiments/moon-sun/density/review.mjs` 重建并拍摄三档实屏。Edge 上低、中两档与第八批各自的留存画面完全一致。1440 × 810 全屏三档与各自同尺寸窗口截图逐像素相同。已验证四个可见灯芯点选和断电、[四天气中的雨后](../../test-results/pixel-environment/density/after.png)、其余三种天气、[举灯挥剑](../../test-results/pixel-environment/density/raised.png)、转镜缩放、播放中切换、自由行走及复位，覆盖 320 和 390 像素窄屏。原七八批入口九个视图与存档一致。场景与工作区 40 个项目类型检查、27 项 Pixel World 定向测试、两种 starter 构建和三项 E2E 通过。

###### 高清画幅与像素感

**诊断**　从上面的三档对照能判断临水镜头中哪些边缘变清楚了。之前据此推荐更高分辨率，混淆了细节辨识度与像素画风格。用户喜欢第八批的丰富度，认为 1440 × 810 已经失去像素感。保留第八批原画面和已有的三档切换。

**画幅和物体所占的格数要分开看。** [Pixel B 桥头导出参数](../../test-results/pixel-environment/seventh/base/scene.json)是 1056 × 720、24 像素/米。[池塘镜头](../../packages/plugin-pixel-world/example/pond.ts)在 F72 为 33 像素/米，[预览](../../experiments/moon-sun/eighth/compare.ts)同时放大画幅与每米像素数。以相机横轴为准，桥头横跨 `1056 ÷ 24 = 44` 米，临水三档始终横跨 `480 ÷ 33 ≈ 14.55` 米。最高档每米占 99 格，为桥头的 4.125 倍。两边的资产比例和机位不同，这个比值描述投影尺度，不能推算偏好或直接把临水改成 24 像素/米。

**像素如何留下来。**

- [桥头夜景底图](../../test-results/pixel-environment/seventh/base/night.png)里，书店檐线、铺石和墙脚的斜边方向一致。[固定正交相机](../../tools/asset-pipelines/pixel-b/raster.py)使沿地面两条坐标轴的直线投影为横二竖一，转角和砖行容易沿网格重复。实时镜头可任意转动，斜率随视角改变。
- [建筑绘制](../../tools/asset-pipelines/pixel-b/paint.py)以 96 像素/米的投影为输入。输出到 24 像素/米时，每格从 4 × 4 的候选中按覆盖和部件权重选可见面，钟针、窗棂优先，砖缝让位，光照只在同一部件相近深度内平均。屋瓦按行错缝，整片选色，亮边只出现在部分瓦唇。高采样精度在这里用于决定每一格的归属。
- [桥体](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py)按材质和砌块在七档底色中选色，再混合局部灯光。全图仍有柔光和反射。[树丛](../../tools/asset-pipelines/pixel-b/environment/garden.py)直接在最终网格上画大片树冠、相互遮盖的叶团和上沿的短亮笔。细节服从物体的形状与方向。
- [池塘 1440 实屏](../../test-results/pixel-environment/density/f72-1440.png)中，脸部、兜帽切面和剑缘更清晰，细密的反光与叶尖仍有重叠。Pixel World 已有最近邻显示、相机对齐和光照分档。[光照合成](../../packages/plugin-pixel-world/src/lighting.ts)仍会按每个采样点的深度和法线判断边缘，再叠加局部照明、反弹光和空气透视。画幅加密时模型和光影被描得更细，一格宽的边缘相对物体变薄。这个差异不能单靠关抗锯齿、全屏限色或再删一批细节解决。

###### 第十批局部像素绘制

**已确认试作**　以第八批雨夜临水 F72 为原稿。保留全部美术内容和实时交互，在人物脚下的铜环、湿石和周围植被试验像素取舍与材质画法。同帧固定逻辑画幅、显示尺寸、机位和灯光。铜边、主刻度和靴子轮廓优先，石缝在接触处收短，湿光沿石面分组。利用高精度采样选择代表面，比较静帧的轮廓、原速转镜的细线稳定性和断电后的材质辨识度。保留第八批分辨率对照，镜头远近另设对照，避免把构图变化当作画法收益。

**实屏对照**　[实时页](http://127.0.0.1:5303/)与[离线页](../../test-results/pixel-environment/tenth/index.html)默认第十批。`C` 同帧切换，`1` 第八批，`2` 第十批。两稿固定 480 × 270。第八批[原稿](../../test-results/pixel-environment/tenth/night-original.png)与[原三档页低档](../../test-results/pixel-environment/density/f72-480.png)在 1440 × 810 显示下逐像素相同。[新稿](../../test-results/pixel-environment/tenth/night.png)改变 56,286 个显示像素，占 4.83%。[局部原寸对照](../../test-results/pixel-environment/tenth/detail.png)与[转镜动图](../../test-results/pixel-environment/tenth/turn.webp)均为左八右十。动图固定 F72，两稿同样拖动 48 次，每次横移 4 个显示像素，纵向累计 42 像素，取相同矩形裁切。49 对实屏按约 24 帧/秒编排，两端停留。逐帧解码与原始拼图的 RGB 一致，播放速度不代表设备帧率。

**本批画法**　仅对[断环及旁边的地表](../../experiments/moon-sun/eighth/steps.ts)启用[局部采样](../../packages/plugin-pixel-world/src/detail.ts)。每格按 3 × 3 覆盖、中心位置和部件优先度选一个表面，保留该点的深度、颜色和法线。人物、剑、雨和水仍按原始深度遮挡。局部层限于非发光的固定景物，启用后材质标记的最高位用于区分两层，双方可用编号为 0 至 127。原有场景默认不开启。低分辨率的灯芯点选也使用同一遮挡结果。

[材质画法](../../experiments/moon-sun/tenth/dial.ts)区分铜轨、凹槽、整点、短刻度、绿锈和嵌石，湿石保留原有反射和遮挡，在石面方向上间断取亮，叶根至叶尖分色。第一版湿石过蓝，断电时铜边偏亮，已降低蓝色偏移并按实际受光压暗铜色。对照[全部熄灯](../../test-results/pixel-environment/tenth/blackout.png)、[雨后](../../test-results/pixel-environment/tenth/after.png)和[全塘](../../test-results/pixel-environment/tenth/wide.png)，左侧短刻度更易分辨，手灯照到的右下缘仍接近白色。转镜时一格宽的短刻度和叶尖仍有跳格，主弧线在采样画面中保持可辨。本次未改树冠、水面、角色或镜头路线，未验证全场景套用的观感。

**复现与代价**　`node experiments/moon-sun/tenth/review.mjs` 重建并检查离线页，追加实时页地址可检查本地服务。Edge 159 上 F72 同步绘制并读回一个显示像素，两边各 32 次，[原始计时](../../test-results/pixel-environment/tenth/timing.json)中位数分别为 0.90 和 1.45 毫秒，均值分别为 1.12 和 1.43 毫秒。批次间有波动，包含浏览器事件和读回等待。没有测低端设备或整场景加密，不能用这些数字预测游戏帧率。

**已验证**　Edge 实时页验证了六个机位、四个可见灯芯点选与断电、四天气、全部熄灯、[举灯挥剑](../../test-results/pixel-environment/tenth/raised.png)、转镜缩放、播放中切换至路线终点、自由行走、复位、全屏及 320 和 390 宽度。禁网离线页与实时页同帧相同，滤色与亮度在切换和恢复通电后保持。第七八批页与三档分辨率页分别复测。画廊和工作区 40 个项目类型检查、27 项 Pixel World 定向测试、两种 starter 构建及 3 项 E2E 通过。

**用户反馈**　第十批与原稿区别不明显。保留两版用于对照，暂不把局部画法扩至全景。

###### 实时像素画算法调研

**目标与诊断**　希望正常观看时保留 Pixel B 的清楚细节和像素感，同时保留实时转镜、举灯、天气和植被摆动。第十批刻度等小物的取舍只改变了雨夜 F72 的 4.83% 显示像素，无法检验占画面大块的水面和树冠能否改观。这个数字只描述变化范围。比较原稿与新稿后，优先调查单个物体内部哪些像素应该共享颜色、各类材料的边缘应该怎样画。用户本次要求联网调研，预览、代码和默认值保持不变。

**取舍**　保留第八批的布景密度、暗部层次和冷暖关系。Pixel B 让窗棂、钟针比砖缝更容易留下来。池塘也可以给不同形状分优先级，先让倒影、树冠向光面和背光面形成相连的色块，再把细节留给断点、水波、叶缘和灯芯。[Pedro Medeiros 的像素簇示例](https://saint11.art/pixel_art_articles/article2/)说明了大形与单像素点缀如何共存。手绘经验只提供观察标准，三维运动时的效果仍需验证。第九批整体简化和提高到 1440 × 810 的方向都没有得到用户认可。第十批的局部采样可以保留给细刻度，暂不铺满全景。

| 试验顺序 | 已核对的公开资料 | 针对池塘的提案与风险 |
| --- | --- | --- |
| 1 水面 | [David Holland 原文与动图](https://www.davidhol.land/articles/3d-pixel-art-rendering/#water)把反射和水纹分开。波纹中心固定在水面，短线在画面上保持横向。作者描述一次纹理采样。[liggiorgio 的独立复现](https://gamedev.stackexchange.com/questions/213251/recreating-a-3d-pixel-art-water-effect)对 Voronoi 单元内的方向做两次采样，沿相机在水面上的投影比较点积符号，用到中心的距离和分区相位控制线段伸缩。它只复现波纹。 | `pondShader.ts` 已有世界坐标、水波、雨圈和灯光反射。保留灯位、遮挡、亮度来源和雨圈，先把大片暗水与倒影分清。用原有波动控制倒影在哪几行断开，少量横纹在断口附近伸缩，避免单纯加白点。转镜时检查纹路会不会贴屏滑行，熄灯后对应暖纹必须消失。 |
| 2 树冠 | [树木制作与四向对照](https://github.com/riverfjs/stylized-tree/blob/main/README.zh-CN.md)和[叶片着色器](https://github.com/riverfjs/stylized-tree/blob/main/godot/shaders/leaf_cards.gdshader)在叶片卡片中心求光影，叶形另行摆动。默认三档，阈值附近有窄过渡。[Dylearn 的草地示例](https://github.com/DylearnDev/Dylearn-3D-Pixel-Art-Grass-Demo)还给出风和角色扰动。 | `willow.ts` 和 `woodlandCrown.ts` 已有分簇和自定义法线。沿用枝叶数量和轮廓，试让同一小簇共享主光明暗，亮片集中在迎光边与缺口。细枝和柳条仍会动。近灯下保留局部遮挡，观察整簇是否随提灯突然跳色，反例是树冠变成一串亮球。 |
| 3 材质色阶 | [PixelLight 源码](https://github.com/SalvaPixel/PixelLight/blob/HEAD/shaders/light.gdshader)按材质、光色和亮度档查表。它是二维示例，最亮光源获胜。[ProPixelizer 色表工具](https://propixelizer.github.io/docs/usage/palette-tools/)支持逐物体选表。[GDC 技术讲义第 16–18 页](https://media.gdcvault.com/gdc2015/presentations/Motomura_Junya_GuiltyGearXrd.pdf)解释法线噪声如何在分档后放大，以及怎样局部调阈值。 | `lighting.ts` 里部分入射光已分档，后续反光和灯色仍可产生中间色。先在叶片或湿石上保留多灯贡献，合成表面受光后按材质选择冷暖色阶，雾、灯晕和发光灯芯单独合成。检查重叠灯光是否突然换色、湿石能否与铜环分开。避免把全景压到同一张色表。 |

**其他算法的适用范围**　[Pixelat3D](https://sol.sbc.org.br/index.php/sbgames/article/view/45414)研究纹理优先级、视角与距离相关的细节选择及描边，摘要报告 62 人研究在多数条件下偏好其方案。可借鉴关键形状优先的思路，不能据此认定本场景的 3 × 3 采样或风格已经获认可。[ProPixelizer 描边](https://propixelizer.github.io/docs/usage/outlines/)适合物体重叠处的轮廓与窄亮边。先留给剑、岸石等局部，不给每片叶子画边。[Pixelated Image Abstraction](https://cragl.cs.gmu.edu/pixelate/)联合选择特征和调色板，可用单帧研究取舍，不能保证连续转镜稳定。[Texel Splatting](https://arxiv.org/html/2603.14587)主要解决透视纹素投影问题，当前正交池塘优先级低。以上为资料链接和方法分析，未引入第三方素材或代码。

###### 五种画法同帧试验

**试验范围**　用户提出五种画法都试。此前水面优先是因为有可比较的动态参考，不能据此排除其余四项。选择在独立试验页同时比较像素簇、横向水纹、材质色阶、叶簇法线、选择性描边。原稿已经有分档照明、叶片法线和深度边缘，关闭某项回到第八批对应画法。保留原稿、第十批入口和框架默认行为，试作不代表决定采用。

**怎么比较**　固定 480 × 270、镜头、灯位、天气、人物与时间。五项各自与第八批比较，再从全开逐个关掉，区分单项收益和叠加副作用。先看 F72 全图，再看 F98、F143 及相同的连续转镜、举灯和熄灯过程。先在正常观看尺寸下判断能否一眼分辨水纹与倒影、看清树冠亮暗和游侠手灯，再放大排查闪点、遮挡与色阶跳变。只在局部放大时可辨、减少了原有层次、运动时爬动或把注意力从手灯引走，都不宜推广。

**初次对照**　五项均可独立切换。雨夜的灯影按行反复明灭，亮暗间隔过于整齐。晴天黄绿叶片和受暖灯照射的叶片都可能红分量高于蓝分量，直接用色差判定会把前者染成棕色。调整水纹疏密和局部相位，改由灯具实际贡献选择暖色。

**可看的版本**　[实时试验页](http://127.0.0.1:5304/)与[离线页](../../test-results/pixel-environment/eleventh/index.html)默认全开。点击单个按钮可以叠加或取消。按 `0` 回第八批，`1` 至 `5` 单独看一项，`6` 全开，`C` 在上次组合和原稿间同帧切换。手机先选第八批再点一项可单看。保留[第十批旧入口](http://127.0.0.1:5303/)。对照来自同一份实时场景，五种方法按本场景独立实现，未移植外部项目或引入新素材。

[原稿与全开并排](../../test-results/pixel-environment/eleventh/pair.png) · [同帧转镜动图](../../test-results/pixel-environment/eleventh/turn.webp) · [全开大图](../../test-results/pixel-environment/eleventh/all.png) · [仅关闭材质色阶](../../test-results/pixel-environment/eleventh/without-palette.png)。并排图均为左八右全开。动图固定 F72，从临水原位开始，两侧按同样路径拖动 24 次。每帧取 1440 × 810 实屏，以最近邻回到 480 × 270，25 对画面无损编码，已核对解码结果。动图只比较转镜，播放速度不代表游戏性能。

| 单项实屏 | 具体改变 | 本次观察与取舍 |
| --- | --- | --- |
| [1 像素簇](../../test-results/pixel-environment/eleventh/clusters.png) | 在地表、湿石与叶片内部，按材质、深度、法线和近似色筛选相邻像素。细小高光和点缀缺少邻域支持时不合并 | 单看较轻，配合色阶更明显。近岸稀疏草尖仍有碎点。 |
| [2 横向水纹](../../test-results/pixel-environment/eleventh/water.png) | 水面用世界坐标选最近波纹中心，向镜头横轴展开短线，依局部相位和灯影遮挡打断反光 | 雨夜两条亮带最容易比较，举灯时能读出水纹方向。熄灯后保留雨圈、去掉灯影。优先保留。 |
| [3 材质色阶](../../test-results/pixel-environment/eleventh/palette.png) | 在多灯受光后查分材质的八档颜色，留一部分原色。雾、光晕在其后叠加 | 晴天树冠仍为黄绿。雨夜全开时，西岸灯下暖色面积偏大，和手灯争夺视线。建议同时看关闭这项的版本。 |
| [4 叶簇法线](../../test-results/pixel-environment/eleventh/canopy.png) | 按枝叶三角形的连接关系分组，共享法线，区分上层和背光面，保留原风摆与形状 | 右侧柳树的叶团更清楚，远镜有些区域也更平。倾向保留，注意暗部体积。 |
| [5 选择性描边](../../test-results/pixel-environment/eleventh/ink.png) | 识别游侠、水面及原有材质标记，结合深度差只在前侧形成暗线或亮边 | 有助于分开角色和岸石，不能区分共享同类标记的每一块石头。单项对全景影响小。 |

**验证与边界**　运行 `npx tsc -p experiments/moon-sun/tsconfig.json --noEmit` 和 `node experiments/moon-sun/eleventh/review.mjs` 可复核，后者可追加实时页地址。Edge 159 [实测记录](../../test-results/pixel-environment/eleventh/verification.json)中，F72 全部 32 种组合各有不同输出。全关与新建第八批及留存原稿一致，禁网离线与实时页的原稿、五单项、全开共七张一致。全开 F72 与原稿有 73.97% 显示像素的 RGB 不同，其中占全图 24.22% 的像素至少一个通道相差 16/255 或更多。仅描述覆盖和幅度，不代表喜欢程度。

全开与原稿还比较了[举灯挥剑](../../test-results/pixel-environment/eleventh/raised.png)、[全塘](../../test-results/pixel-environment/eleventh/wide.png)、[晴天](../../test-results/pixel-environment/eleventh/sun.png)、[断电](../../test-results/pixel-environment/eleventh/blackout.png)等场景。四处可见灯芯切换、四天气、路线、自由行走、转镜缩放、全屏、320 和 390 宽度检查及旧对照入口回归通过。未将每种组合扩展到每个天气机位，未测低端设备性能。新增着色逻辑只随试验页构建，未改正式渲染包。下一步由画面偏好决定采用哪些项，未确认全开为默认画风。

###### 五种画法与分辨率联动

**反馈与判断**　用户仍觉得第十一批缺少 Pixel B 的像素感，希望在五个开关旁同时选分辨率。此前的变化面积只回答了改动覆盖哪里。对照[桥头夜景](../../test-results/pixel-environment/seventh/base/night.png)与[临水全开](../../test-results/pixel-environment/eleventh/all.png)，两边都有短横倒影和成团的叶子。桥头的檐口、窗格、桥栏与石阶按同一组方向反复出现，亮线在关键的转角接起来，暗面能留出成片的空处。池塘的草尖、碎石、湿光和铜环刻线挤在靴边，单个轮廓能看见，连起来的方向少。场景题材和相机不同，这组对照不能单独分离每个因素的贡献。

[桥头建筑](../../tools/asset-pipelines/pixel-b/paint.py)在投影到目标格时按部件决定保留窗棂还是砖缝，地面轴线在固定机位形成 2∶1 的台阶。[第十一批](../../experiments/moon-sun/eleventh/lighting.ts)的像素簇只能合并同类、近色、法线和深度相近的邻点。底色归并后仍有逐点照明，材质八档仍混有原色，随后叠加灯晕。描边区分表面类别，无法单独指定一枚刻度压过一根草。五项对局部色光有效，未重排轮廓和细节的优先顺序。

**接近同一尺度再看**　[两盏岸灯](../../test-results/pixel-environment/eleventh/bridge-pond.png)左为 Pixel B 桥头夜景底图，每米 24 格。右为第十一批全开[临水 F72 拉远四格滚轮](../../test-results/pixel-environment/eleventh/f72-25ppm.png)，沿相机横轴每米 `33 − 4 × 2 = 25` 格。两边各取 160 × 140 个逻辑格，按三倍并排。左边灯罩有完整的亮面，灯下湿光沿砖行截断。右边灯罩的亮边、竖草、石缝和灯脚同时出现许多短线。拉远后这些短线挤得更近。两边题材、灯罩造型、视角和天气合成不同，仅用来观察类似尺度下仍存在哪些差异。拉远会改变构图，与下方保持构图的分辨率开关分开比较。

**使用方式**　[同页切换](http://127.0.0.1:5304/) · [离线页](../../test-results/pixel-environment/eleventh/index.html) · [桌面实屏](../../test-results/pixel-environment/eleventh/viewer.png) · [窄屏实屏](../../test-results/pixel-environment/eleventh/phone-320.png)。点顶部三档或按 `R` 循环，按 `C` 在相同分辨率下对照原稿与上次组合。原有 `0` 至 `6` 选稿不变。默认仍为 480 × 270 全开。复位回到雨夜 F72，保留分辨率和画法。全屏可用 `R` 和 `C`。分辨率改变真实绘制网格并同比调整每米像素，不改变取景范围、灯光与时间线。未改画法和框架默认值。

[同帧局部](../../test-results/pixel-environment/eleventh/density-detail.png)从左到右是 [480 × 270](../../test-results/pixel-environment/eleventh/all.png)、[960 × 540](../../test-results/pixel-environment/eleventh/all-960.png)、[1440 × 810](../../test-results/pixel-environment/eleventh/all-1440.png)。同为 1440 × 810 显示区域，第一档兜帽边的台阶最大，第二档眼睛、提灯和铜环细节分开，第三档更加显出兜帽和靴子的多边形切面。若继续追近桥头画法，建议先选一处岸灯和接触地面，让灯罩、灯脚和一段石板迎光边连贯，旁边草尖和湿石反光适当让位，再转镜复查。此项是建议，未改场景。

**验证**　`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`、`node experiments/moon-sun/eleventh/review.mjs http://127.0.0.1:5304/` 通过。Edge 159 [实测](../../test-results/pixel-environment/eleventh/verification.json)在 F72 的三档各 32 种组合共 96 张输出可区分，三档全关逐像素匹配独立分辨率页。另测禁网离线三档全开匹配实时页，原稿匹配原留存图，三档各四个灯芯可选。已核对局部组合跨档恢复、天气、断电、镜头、播放、自由行走、全屏快捷键、320 和 390 宽度及旧入口。`npm run ui:audit` 对 1366 × 768 的对照工具栏[抽查五个状态](../../test-results/pixel-environment/eleventh/audit/ui-audit-report.json)，无问题。工具栏沿用网页控件。未测真机触控、低端设备性能或每种天气下的全部组合。

###### 第十二批：部件、色块、线条与材质

**用户决定**　四项都试，尚未选定画风。沿用森林池塘的自由转镜、三档分辨率、五种既有画法、天气与灯光，另开试验入口。以第十一批五项全开的同一帧为直接基线，保留第八批对照与旧入口。不改变框架或游戏默认画法。

**试验设计**　在同一格的多个可见候选间按覆盖率和部件优先级选择完整表面，观察游侠五官、剑尖、灯罩和铜边。按实际石块、衣料与叶团组织色块，保留明暗面和灯色。检查轮廓邻近几格的走向，整理单格缺口、毛刺和阶梯。按石、铜、布、木的不同走向安排纹理。每一项单独加到第十一批，再从合并稿分别关闭。检验临水、挥剑、走动、天气、断电和转镜，不用画面差分面积代替选稿。

**可操作版本**　[实时试验页](http://127.0.0.1:5305/) · [离线页](../../test-results/pixel-environment/twelfth/index.html) · [原第十一批](http://127.0.0.1:5304/)。默认 480 × 270，九项全开。顶部前五项是第十一批，后四项是本批。点击任意画法可叠加或取消，`6` 至 `9` 各自在第十一批五项全开的基础上加一项。`C` 在第十一批和最近的自选组合之间切换，`R` 循环三档。`0` 回第八批，`1` 至 `5` 单看原五项。只看[新增四项](../../test-results/pixel-environment/twelfth/four-only.png)可点第八批，再逐个点右侧四项。

[同帧全景](../../test-results/pixel-environment/twelfth/pair.png) · [游侠、岸灯与柳树](../../test-results/pixel-environment/twelfth/detail.png) · [同步转镜](../../test-results/pixel-environment/twelfth/turn.webp)均为左十一右十二。全景和动图由 1440 × 810 实屏按最近邻取回 480 × 270，局部图按显示像素裁切。动图由 F72 原位及 12 次连续拖动组成，已逐对核对无损解码，停顿时间不代表帧率。

| 单项与实屏 | 能看到什么 | 取舍 |
| --- | --- | --- |
| [6 部件优先](../../test-results/pixel-environment/twelfth/priority.png) | 中心和四个子格分别取得实际可见面。按部件覆盖和权重选一份完整颜色、法线、深度、灯芯编号。游侠眼睛、剑尖与灯沿较容易保住 | 单项在近景更好辨认。高档要额外绘制两倍宽高的表面，未测低端设备代价。 |
| [7 物体色块](../../test-results/pixel-environment/twelfth/blocks.png) | 按连接关系、实例和服装关节分组，用共同底色与受光档组织叶团、石面和衣料。右侧柳树暗部连在一起，远岸较清楚 | 全景影响最容易看出。暗面体积会减少，西岸灯下仍有大块暖斑。 |
| [8 线条规整](../../test-results/pixel-environment/twelfth/lines.png) | 沿边向两侧各看两格，补单格缺口、收毛刺，优先保住剑和五官。仅为有连续走向的边缘补暗线或亮边 | 初稿灯罩内部接缝过亮，已收掉同类罩片之间的亮线。转镜时芦苇和部分刻度依然会跳格。没有强行锁定所有斜率。 |
| [9 材质笔触](../../test-results/pixel-environment/twelfth/materials.png) | 石板有错断的层纹，铜面有分段亮痕，木柱与树干有长短木纹。衣料纹理随关节移动，帽子改成两道收尖的短折痕 | 中档衣料与湿石比低档容易分辨。原有湿光仍可盖住一部分纹理。 |

**本次判断**　先看 `7` 在柳树、墙面和地上的变化，再开 `6` 看游侠和灯沿。九项全开在雨夜的实际变化偏局部，仍能看出模型切面。连续转镜中剑和兜帽保持可辨，芦苇交错处仍较碎。保留[480](../../test-results/pixel-environment/twelfth/all.png)、[960](../../test-results/pixel-environment/twelfth/all-960.png)、[1440](../../test-results/pixel-environment/twelfth/all-1440.png)三档供选稿。四项只在第十二批试验构建中生效，部件标记依赖当前模型和原配色，尚未作为通用渲染能力接入。用户未决定保留哪些项。

**验证**　`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`、第十一批与第十二批 `review.mjs` 均通过。Edge 159 [第十二批记录](../../test-results/pixel-environment/twelfth/verification.json)中，固定第十一批五项全开，三档分别走遍新增四项的 16 种组合，每档均有 16 个不同结果。三档下的第八批和第十一批基线与各自独立预览一致。原第十一批复测 96 种组合通过。抽查新旧混选、四个灯芯点选与断电、滤色与亮度、四天气、全熄、挥剑、转镜、缩放、播放、行走、全屏以及 320、390 宽度。禁网离线页每档六张截图匹配实时页，12 次灯芯选择通过。`npm run ui:audit` 在 1366 × 768 下六个[工具栏状态](../../test-results/pixel-environment/twelfth/audit/ui-audit-report.json)无问题。未穷举九项任意混合的全部组合，未做手机真机或性能验收。复现时先生成第八批与第十一批离线页，再运行 `node experiments/moon-sun/twelfth/review.mjs`，可追加实时页地址。

###### 第八批和第十二批高清性能对比

**当前采用。** 用户看过两版晴日、雨夜同帧对照和性能数据后，暂选第八批高清。普通森林池塘预览和调色台新建高清池塘采用第八批，保留第十二批供手动切换。独立实验页和旧配方继续保留。见[正式入口与配方](ember-creek.md#高清场景与分辨率)。

**结论。** 森林池塘在 RTX 5060 Ti 上，第十二批九项全开比第八批高清每次重绘多用约 1.3–1.6 毫秒 GPU 时间。对照用[第八批三档页](../../test-results/pixel-environment/density/index.html)和[第十二批独立页](../../test-results/pixel-environment/twelfth/index.html)，都选 1440 × 810、临水 F72。晴日、雨夜各两张画布截图与第二十三批审片页的「原版」「十二批高清」对应 PNG 逐字节一致。仅补测已有页面，整景优化仍止于第二十三批。

[逐次计时与页面校验值](../../test-results/pixel-environment/eighth-vs-twelfth-gpu.json)。Edge 159.0.4402.78，WebGL 2，ANGLE D3D11，`EXT_disjoint_timer_query_webgl2`。每轮交替页面顺序，激活拖动后回到原点，预热五次并同步。原位重绘八次，再连续微转八步，每步 0.007 弧度。各取单次 GPU 毫秒中位数。逐帧组每次等查询返回再提交下一次，两轮各条件 16 次。连续组一次提交 16 个独立计时的重绘后统一取结果，四轮各条件 32 次。

| 逐帧等待 | 第八批 | 第十二批 | 增加 | 耗时倍数 |
| --- | ---: | ---: | ---: | ---: |
| 晴日原位 | 1.197 | 2.640 | 1.443 | 2.20 倍 |
| 晴日微转 | 1.123 | 2.597 | 1.473 | 2.31 倍 |
| 雨夜原位 | 1.153 | 2.723 | 1.570 | 2.36 倍 |
| 雨夜微转 | 1.099 | 2.670 | 1.570 | 2.43 倍 |

| 连续提交 | 第八批 | 第十二批 | 增加 | 耗时倍数 |
| --- | ---: | ---: | ---: | ---: |
| 晴日原位 | 0.679 | 2.008 | 1.329 | 2.96 倍 |
| 晴日微转 | 0.738 | 1.999 | 1.261 | 2.71 倍 |
| 雨夜原位 | 0.688 | 2.034 | 1.346 | 2.96 倍 |
| 雨夜微转 | 0.684 | 2.044 | 1.359 | 2.99 倍 |

第二十三批页按「原版」另测逐帧原位晴日 1.492 毫秒、雨夜 1.352 毫秒。画面相同，独立页面和后续实验页的耗时仍有差异。倍率受提交间隔、页面和设备影响，比较时使用同轮、同条件的独立版本。未测整机帧率、CPU 或手机。本次未拆分九项各自开销。

###### Pixel B 的直接复用边界

**反馈与判断**　用户看过第十二批仍觉得区别不大，询问为什么不能直接用 Pixel B。前几批优先保留池塘模型、实时光照和转镜，分别试了局部画法。固定机位可以直接用 B 已支持的场景和图层。自由转镜可以沿用原模型数据、色表和选色规则，需要针对当前视角重算可见面、遮挡与反射。现有 B 没有接收任意池塘画面并自动重画的入口。第十三批选择保留自由转镜，先移植桥头绘制规则。

**实际分工**　[建筑 Grid](../../tools/asset-pipelines/pixel-b/paint.py#L86) 按部件权重归并材质票，再从同一节点、深度接近的样本汇总日照与遮蔽。源密度为每米 96 格，目标每米 24 格时每格有 4 × 4 个样本。这个数字只适用于该建筑路径。[桥头灯](../../tools/asset-pipelines/pixel-b/environment/bridge.py#L49) 分开建出玻璃、铁肋、黄铜和顶盖，直接投到目标网格。[桥与灯](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L308) 先按材质在七级色阶中选底色，点亮的玻璃再按朝向直接指定两种亮色。另有[铺地砖行](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L187)和[湿石](../../tools/asset-pipelines/pixel-b/environment/water.py#L116)分别安排接缝、亮边与反光强弱。[树冠](../../tools/asset-pipelines/pixel-b/environment/garden.py#L30) 在成品网格上用椭圆和亮点组成叶团。复制建筑投票并不会自动得到桥头的灯与树。

**第十二批的边界**　[五点采样](../../experiments/moon-sun/twelfth/coverage.ts#L32) 在候选部件不同时改选一份表面。[物体底色](../../experiments/moon-sun/twelfth/surfaces.ts#L30)和[受光后色块](../../experiments/moon-sun/twelfth/lighting.ts#L12)都保留了原色贡献，后者跳过玻璃等部件，随后仍叠加光晕。[线条处理](../../experiments/moon-sun/twelfth/lines.ts#L14) 只改局部边缘。它们没有重画树冠外形，也没有让桥头的灯罩与铺地规则决定池塘的出图。之前[近似尺度的岸灯对照](../../test-results/pixel-environment/eleventh/bridge-pond.png)仍混有造型、投影与场景差异，不能量出各因素贡献。

**判断顺序**　同一盏灯先看玻璃能否读成完整亮面、铁肋能否分开、灯脚与砖缝有无被湿光吃掉。固定机位接近时再短转镜检查遮挡和跳格，随后用池塘原灯看换造型后能否保留改善。若固定角度仍差很多，先分开对照部件覆盖、底色和湿光合成。

###### 第十三批：同一盏岸灯的三路对照

**用户决定**　开始第十三批。取 Pixel B 桥头西岸灯与湿石，先比较 A 原程序、B 现有 Pixel World、C 移植 B 画法的实时版，再看实时转镜与池塘上的迁移。保留第十二批与框架默认值。用户此前认为仅调分辨率和局部开关都不足以恢复 B 的像素感。

**输入**　采用原桥头内侧西岸灯的坐标、零件、投影、日照方向、每米 24 格和雨夜，隔离店铺、其他灯和植物，将水线移到近景之外，以便露出灯脚与湿石上的完整光带。A 在构建时调用原程序生成亮灭两张参考图，B 与 C 从同一份三角形、材质编号和机位实时绘制。比较固定机位时分开看灯具与铺地，避免大面积地面掩盖灯罩误差。A 不跟随转镜。

**[桥头三路对照](http://127.0.0.1:5306/) · [离线页](../../test-results/pixel-environment/thirteenth/index.html)**　从左到右依次为 A 原程序、B 现有 Pixel World、C 实时移植。`L` 同步开关灯，横拖 B 或 C 同步转镜，方向键每次 1°，`R` 复位。B 使用现有插件的林地画法与湿石着色，采用日间色板作未照明底色，沿用池塘灯具参数。C 按原七级色表、玻璃朝向、铺地砖行和湿石规则选色，从当前镜头深度和可见玻璃生成倒影与光晕。两套布光模型不同，未单独分离每个参数的贡献。

[点亮](../../test-results/pixel-environment/thirteenth/on.png) · [断电](../../test-results/pixel-environment/thirteenth/off.png) · [两路实时画法微转](../../test-results/pixel-environment/thirteenth/turn.webp) · [分区统计](../../test-results/pixel-environment/thirteenth/comparison.json)。固定机位下，按 A 的部件遮罩在 144 × 175 逻辑网格逐点比较，三个颜色通道都相同才计入。玻璃属于灯具的一部分。

| 比较区域 | C 点亮与 A 同色 | C 断电与 A 同色 |
| --- | ---: | ---: |
| 整盏灯 | 838 / 878 | 826 / 878 |
| 其中的玻璃 | 148 / 148 | 136 / 148 |
| 湿石 | 24,233 / 24,322 | 24,322 / 24,322 |

灯具差异全部落在中心棱线的一列，点亮的湿石每通道最大偏差为 3（满量程 255）。微转时铁肋遮住的玻璃面和湿石上的倒影一起变化。原程序只有固定机位参照，其他角度仅观察动态表现。这里验证了同模型下选色和反光可以接近原程序，数值不能外推到池塘。

**[森林池塘](http://127.0.0.1:5306/pond/index.html) · [离线页](../../test-results/pixel-environment/thirteenth/pond/index.html) · [独立第十二批](../../test-results/pixel-environment/twelfth/index.html)**　保留池塘模型、角色动作与实时灯具。默认临水 F72、480 × 270、全景适配。`1` 第十二批，`2` [灯具与湿石](../../test-results/pixel-environment/thirteenth/pond/lamps.png)，`3` [全景适配](../../test-results/pixel-environment/thirteenth/pond/canal.png)。`C` 在第十二批和上次选择间切换，`R` 循环 480 × 270、960 × 540、1440 × 810。可点灯芯、改光色、换天气和自由行走。

- 第二档保留直接套用距离衰减的结果。俯视时灯顶大片变橙，灯芯和顶盖难分。第三档按受光面朝向削弱背光处的暖色，保留暗顶和亮铜边。水上暖光聚成较宽的短段，岸边的细亮线减少。
- 第三档还将 Pixel B 原程序绘制的叶团明暗索引固定在树冠表面，保留风动与人物遮挡。水面取运河四套天气色表和波纹规则，波纹沿岸固定，倒影仍按当前视线求取。大角度转镜会看到斜向波纹。现有树冠、灯具轮廓和游侠造型仍然可辨，不能将这份适配等同于原程序对整幅画面的重绘。
- [灯与水面同帧裁图](../../test-results/pixel-environment/thirteenth/pond/lamp-water.png)和[同步转镜](../../test-results/pixel-environment/thirteenth/pond/turn.webp)均为左十二右十三。动图取起点与六个连续拖动位置再回放，12 帧无损解码与实屏裁区一致，间隔不代表渲染帧率。用户认为第十三批不如第十二批原版好看。保留试验结果，停止以这份全景适配为候选基准。

**验证与范围**　`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit` 通过。Edge 159 检查桥头亮灭、转镜与复位，池塘三档分辨率切回第十二批时与独立版本逐图相同。抽查四处灯芯点选与开关、滤色与亮度、全熄、四天气、转镜、挥剑、播放、行走输入、窄屏和双向跳转。`ui:audit --require-theme` 的[桥头](../../test-results/pixel-environment/thirteenth/ui-audit/ui-audit-report.json)与[池塘](../../test-results/pixel-environment/thirteenth/pond/ui-audit/ui-audit-report.json)各四个状态均零问题。未测真机性能，未获用户选稿，未改框架默认画法。

复现时先运行 `node experiments/moon-sun/twelfth/build.mjs` 生成独立基线，再运行 `node experiments/moon-sun/thirteenth/review.mjs` 构建两页并采集桥头截图，`python experiments/moon-sun/thirteenth/measure.py test-results/pixel-environment/thirteenth` 计算分区数据，`node experiments/moon-sun/thirteenth/pond/review.mjs` 采集池塘截图。仅生成两页可运行 `node experiments/moon-sun/thirteenth/build.mjs`。

###### 第十二批高清与 Pixel B 原版

**用户决定**　回到第十二批，以高清版和 Pixel B 原版作画面对照。取第十二批九项全开的临水 F72、1440 × 810 实屏，参照一直用于讨论高清像素感的 Pixel B《雨后桥头》完整原图。第十三批单灯的同色率只反映那盏灯的移植精度，不能代替对整幅画的判断。不改游戏、框架默认画法或原试验入口。

**[高清对照页](http://127.0.0.1:5305/hd/) · [本地页](../../test-results/pixel-environment/twelfth/hd/index.html) · [离线包](../../test-results/pixel-environment/twelfth/hd.zip)**　解压后打开 `hd/index.html`。左为[第十二批原大实屏](../../test-results/pixel-environment/twelfth/hd/night.png)，右为[Pixel B 原图](../../test-results/pixel-environment/seventh/base/night.png)。默认对照夜景，可切晴天，点上图查看完整像素。上方为等比例缩览和取景框，下方为局部。原第十二批实时页保留三档，进入后选 `1440 × 810` 和「九项全开」可复现高清基准。

**尺度约定**　[岸灯与湿石](../../test-results/pixel-environment/twelfth/hd/lamp-night.png)、[水面](../../test-results/pixel-environment/twelfth/hd/water-night.png)、[晴天树冠](../../test-results/pixel-environment/twelfth/hd/canopy-sun.png)均从两幅原图各取 480 × 320 格。池塘沿相机横轴每米 99 格，桥头原图 1056 × 720、每米 24 格。同样 480 格各覆盖约 4.85 米和 20 米，物件所占的格数不能直接拿来评价描绘质量。

[同宽十米](../../test-results/pixel-environment/twelfth/hd/scale-night.png)另取同帧高清远景。保持 1440 × 810，将池塘镜头滚轮拉远九格至下限，每米 16 × 3 = 48 格，截取 480 × 320。桥头取 240 × 160，最近邻放大两倍。两边沿相机横轴均为十米。俯角、模型、布光和场景仍不同。池塘夜景含雨线和雨圈，桥头是原程序底图，未叠加动态天气层。晴天用于排除雨线的干扰，不计算两张不同场景的相似率。

**实屏观察**　十二批的游侠、提灯和断环在近景有明确的前后关系，水上已有分段的暖色横纹。十米对照里，池塘北灯的灯顶占了大块暗面，玻璃只露出一条亮边。桥头灯有完整的发光面，亮色在湿石上沿砖行断开。晴天仍能看见池塘右侧树冠上的大块平面、尖角和细碎边缘，桥头的叶团用一层层圆弧分开明暗。镜头和造型都会影响这些差异，现有证据无法分配各自贡献。暂缓先改树冠的建议，先检查原模型上的像素处理。

**核对**　Edge 159 从第十二批独立入口采集，夜景 F72 与 `verification.json` 里 `high/511` 的留存截图一致，桥头两张原图均匹配 `seventh/base/export.json`。两种时段各四个局部在 1440 宽桌面逐像素匹配裁图区，另看 390 宽布局和本地离线打开。[UI 抽查](../../test-results/pixel-environment/twelfth/hd/audit/ui-audit-report.json)五个状态零问题。离线包 16 个文件通过完整性检查。

###### 高清像素的规整度

**反馈**　用户强调 Pixel B 的像素看起来规整、干净，认为 Pixel World 的像素化算法差距更大。保留第十二批高清九项全开作为基准。此前强调树冠造型，依据是剪影差别。这无法解释非植被表面同样出现的线宽、碎色和软边问题。第十三批单灯还原只能说明该灯在固定机位下的画法可复现。

**源码与原图**　[Pixel World 的帧缓冲](../../packages/plugin-pixel-world/src/world.ts#L57)使用最近邻采样、关闭抗锯齿，[相机](../../packages/plugin-pixel-world/src/camera.ts#L18)按投影网格取整。原大实屏已避开非整数显示缩放。影响观感的下一层是哪些格连成线、哪些格共享颜色，以及后续合成保留多少边界。

- **线条**　Pixel B [固定投影](../../tools/asset-pipelines/pixel-b/raster.py#L26)让地面坐标轴在屏幕上形成横二竖一的台阶。[建筑](../../tools/asset-pipelines/pixel-b/paint.py#L86)按覆盖和优先级选材质，再汇总同部件相近深度的光照。第十二批[五点选择](../../experiments/moon-sun/twelfth/coverage.ts#L23)在五点同部件时只取中心，发生竞争时仍取一份完整表面。[线条修正](../../experiments/moon-sun/twelfth/lines.ts#L15)只修局部缺口和短台阶。长边方向随镜头变化，不应在自由转镜时把所有斜线强行改成 2∶1。
- **色块**　[晴天岸石](../../test-results/pixel-environment/twelfth/hd/lamp-sun.png)无需借助雨线就能看出砖行与碎石的差别。Pixel B [砖行和灯具](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L187)指定何处画接缝、哪段接亮，按材质选档，仍保留局部湿光和灯晕。第十二批[受光面](../../experiments/moon-sun/twelfth/lighting.ts#L12)分档时保留每格色相与部分原色，之后还有灯晕、[空气透视](../../packages/plugin-pixel-world/src/woodlandRamp.ts#L27)和光束。同一明暗档内仍可能有许多相近色。仅靠限制整屏颜色数无法决定这些颜色应在哪些地方连成一块。
- **线宽**　[夜间池塘](../../test-results/pixel-environment/twelfth/hd/night.png)同时出现硬边短横纹和宽软雨圈。[短纹](../../experiments/moon-sun/eleventh/water.ts#L10)按一行像素确定厚度，[雨圈外缘](../../packages/plugin-pixel-world/src/pondShader.ts#L84)在距中心线 0.012 至 0.047 米间连续衰减。F72 沿相机横轴每侧过渡宽约 0.035 × 99 ≈ 3.5 个高清格，低档约 1.2 格。此为公式推算，实际可见宽度受投影、强度与叠色影响。桥头底图未叠动态雨，不能把雨圈差异当作两套雨效的同条件比较。

**试验依据**　固定第十二批 F72、1440 × 810、模型、光源、天气和构图，逐项检查相同受光档的共色、接缝和点亮区域、短折返与薄件、按格宽分档的雨圈。静帧看体积和轮廓，微转检查细线跳变与剑尖、眼睛丢失。若只改善水面或削平体积，缩小采用范围。单项和组合结果见下节。

###### 第十四批：高清像素绘制

**用户决定**　以第十二批 1440 × 810 九项全开为基准，保留模型、构图、角色、色调和实时转镜。不沿用第十三批的整景改色。分别试像素覆盖与归属、严格色板索引、像素簇重组、轮廓台阶规整、统一像素笔触。各项独立开关，保留整组与基准的同帧切换。未选定应用到框架的组合。

**入口与取景**　[实时开关](http://127.0.0.1:5307/)默认临水 F72、高清、雨夜、五项全开。点击叠加或关闭，键盘 `0` 恢复第十二批，`1`–`5` 各在原版上单加一项，`6` 全开，`C` 在基准与上次组合之间切换，`R` 换分辨率。[三图对照](http://127.0.0.1:5307/compare.html)依次为第十二批、第十四批、Pixel B《雨后桥头》原版。岸灯、水面、树冠各裁 480 × 320 原像素，池塘每米 99 格，桥头每米 24 格。选「同宽十米」时池塘拉远到每米 48 格，桥头取 240 × 160 并最近邻放大两倍。桥头沿用第七批保留的原程序底图，未叠动态雨。只有两份池塘实屏的镜头、模型和光照可逐像素比较。

**实现与取舍**　[试验源码](../../experiments/moon-sun/fourteenth/)单独构建，未改框架默认画法。轮廓先决定可见部件，天气笔触在原材质上确定。保留原光束与雾气合成，在它们之后才选最终色号，避免加法合成重新打散索引色。再整理同面色簇，最近邻呈现。三个档位保持相同视野。高清指逻辑画布，窗口缩览时屏幕格与逻辑格可能不等大。

| 键 | 单项 | 规则与边界 | 雨夜单开相对基准变化的像素数 |
|---|---|---|---:|
| 1 | [像素归属](../../experiments/moon-sun/fourteenth/coverage.ts) | 中心及四个子格按覆盖与部件优先级选面。仅相同部件、法向和深度相符的采样参与[直射、天光和局部灯汇总](../../experiments/moon-sun/fourteenth/integrate.ts)，保留灯具编号和中心水纹 | 31,602 |
| 2 | [色板索引](../../experiments/moon-sun/fourteenth/palette.ts) | 以第十二批晴日与雨夜颜色为基准，13 组各 14 色，另加 24 个滤光色。以原始 RGB 与材质选出一个色号。强滤色仍受色板限制 | 1,065,503 |
| 3 | [像素簇](../../experiments/moon-sun/fourteenth/finish.ts) | 只替换同面近色中有多数邻格支持的碎点。保留贯穿线、强反差、细件、发光点和水纹 | 8,792 |
| 4 | [轮廓台阶](../../experiments/moon-sun/fourteenth/stairs.ts) | 沿真实遮挡边界向两侧各跟踪最多五格，多个跨度都支持才修正一格。保护薄件、开口、拐角和高光，不强制固定斜率 | 2,741 |
| 5 | [像素笔触](../../experiments/moon-sun/fourteenth/strokes.ts) | 雨圈按投影格宽画断弧，保留扩散时序。雨线、水纹、湿石亮点与描边按宽度和强度分档。低档雨滴受原几何宽度限制，可不足一格 | 143,206 |

**实屏结果**　每帧 1,166,400 格。相邻同色率逐对统计整帧横竖相邻 RGB 完全相同的比例。孤立格只计四个正邻都不同色的内部像素，包含刻意保留的单点。两者只量颜色连续性，不能直接作为画质分数。各项影响有重叠，变化像素数不可相加。

| F72 | 第十二批色数 | 第十四批色数 | 相邻同色率 | 孤立格数 |
|---|---:|---:|---|---|
| 雨夜 | 32,323 | 170 | 71.10% → 82.38% | 91,113 → 31,995 |
| 晴日 | 80,678 | 166 | 64.09% → 83.00% | 112,843 → 30,200 |

雨夜单开色板已有 81.47% 相邻同色率，再开像素簇为 82.18%。全开只关像素簇有 33,514 个孤立格，开启后减少 1,519 个。最明显的连续性改善来自最终选色。[水面](../../test-results/pixel-environment/fourteenth/water-night.png)的宽软圈改为细断弧，[晴天湿石](../../test-results/pixel-environment/fourteenth/lamp-sun.png)的分区更整。代价是暗水出现更明确的色带，雨线缩览偏淡。十米同宽看，桥头砖缝与灯柱的长直线仍比池塘的碎石和斜切边规则。

**动作和边界**　[左十二、右十四的八帧微转](../../test-results/pixel-environment/fourteenth/turn.webp)固定 F72，每次横转 0.007 弧度。逐帧可辨眼睛、剑尖和提灯，回到起始角度复现相同画面。细亮边仍会随角度换格。在 415 × 270 的人物裁区，按固定屏幕格统计相邻两次亮度变化均超过 32 且方向相反的次数，左 16,821，右 16,423。该计数包含物体移过像素造成的正常变化，无从证明所有视角都消除闪烁。没有移动真机或帧率数据。

**复核**　在保留第十二批独立页面和第七批 `base` 桥头底图的工作区，`node experiments/moon-sun/fourteenth/review.mjs` 构建并通过 Edge 正常入口取帧，`python experiments/moon-sun/fourteenth/measure.py` 生成[读数](../../test-results/pixel-environment/fourteenth/continuity.json)、裁图和无损动图。`test-results/pixel-environment/fourteenth/` 可直接打开 `index.html` 与 `compare.html`。`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`、[浏览器检查](../../test-results/pixel-environment/fourteenth/verification.json)与两页 `ui:audit --require-theme` 通过。三档雨夜和高清晴日切回基准均与独立第十二批一致。高清检查了单开和各关一项、自选组合、四种天气、四灯拾取、滤色与亮度、熄灯、转镜、举剑、播放和行走。320 与 390 宽为浏览器窗口检查。

**反馈**　用户认为第十四批仍没有 Pixel B 那么规整、干净。五项全开保留作实验对照。第十二批高清继续作为美术基准。

###### 按物体结构画线与分色

**第十五批决定**　用户已确认试做区域分色、边缘归属、整段轮廓、投影细节分级和跨帧笔触锚定。限石板、三盏岸灯与池塘断环，保留第十二、十四批独立对照。拱门上的旋转日晷和角色沿用原画法。保留模型、整体色调、高清原生密度、转镜和交互。尚未决定扩大范围或合入框架。

**判断与边界**　复用第十四批已验证的[晴日 F72](../../test-results/pixel-environment/fourteenth/sun.png)与[同宽十米](../../test-results/pixel-environment/fourteenth/inspection-scale.png)。晴天没有雨圈干扰，左下岸灯到日晷的石阶仍有真接缝、片内短斜纹、亮边和草尖相交。桥头砖面也有变化，但能沿一行砖往前读。两图地形、机位、原生密度不同，十米图中的桥头还放大了两倍。这是观察线索，不能据此把差距都归给光栅化。雨夜单开色板已有 81.47% 相邻同色率，全开为 82.38%。同色率不区分一条刻意保留的整线与几段无关短划。

**哪一步可能产生多余的线**

- Pixel B 的[铺地](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L187)用同一行号、砖号和砖内位置指定整砖明暗、错缝、接缝、哪段边接光。阴影与灯光另有贡献。无需把池塘换成方砖，也可以让同一块石头的边与明暗共用坐标。
- 池塘的[石板](../../experiments/moon-sun/eighth/carving.ts#L33)有外圈、收进的顶面和真实倒角。[石面笔触](../../experiments/moon-sun/twelfth/materials.ts#L10)又按独立的斜向网格生成暗纹和短亮边。它锚定在场景里，但没有跟随每块石头的边界。[第十一批轮廓](../../experiments/moon-sun/eleventh/lighting.ts)按大类判断，[第十二批](../../experiments/moon-sun/twelfth/lighting.ts)按部件再判断，[第十四批笔触](../../experiments/moon-sun/fourteenth/strokes.ts)仍在后一套规则内工作。两套可以先后命中，实际重合范围未测。关闭第十四批的「像素笔触」会回到旧规则，不能单独排除这些来源。
- [像素簇](../../experiments/moon-sun/fourteenth/finish.ts)主要合并相近颜色，明确保留两侧有支撑的细线。[台阶规整](../../experiments/moon-sun/fourteenth/stairs.ts)沿实际深度边向两侧各检查最多五格。面内画出来的假缝可同时满足前一项的保护条件和后一项的跳过条件。继续扩大邻域会威胁真实细节。

**试验设计**　保留 F72、1440 × 810、实时正交转镜、原模型、灯光、色调和角色动作。仍用三维深度决定谁遮挡谁。针对选中材料替换旧笔触，避免在已有线条上再画一层。以下是选取这五项的依据，未选定合入框架。

1. **每条边只做一次绘制决定。** 在[石板和铜轨生成](../../experiments/moon-sun/eighth/steps.ts#L27)时保留原有多边形、真实缺口、弧段、内外缘、刻度的关系。为同一段可见边指定归属，分别允许留空、暗缝或一段向光亮边。几何倒角已经读得清时，取消该处额外描边。石面按顶面、倒角、侧面与受光区取原有材质档，保留跨面的投影和局部灯光。裂纹只从真实缺口或选定的边引出，避免整张面另铺一套假接缝。防止消掉石板之间的层次或把天然石头画成规则砖墙。
2. **对整条投影路径分配像素。** 原模型已有石板顶点和日晷圆弧参数，在生成三角形前保留。转镜时投影这些路径，共用端点，直线按实际斜率均匀分摊横竖步长。弧线在极值、转折和真实断口处分段，对同向弯曲段的台阶次序做受限调整，权衡反折、偏离原投影和内外缘厚度。沿原路径确定刻度与亮边位置，再按深度裁掉遮挡，防止一根芦苇挡住中间就让两段亮边重新起算。可用局部可见部件和深度约束落笔，不改灯芯拾取。首轮限刚性路径，不从全屏读回追线，不强制所有斜线变成 2∶1。参考 [Inglis 的 Superpixelator 第 3、5 节](https://src.acm.org/binaries/content/assets/src/2012/tiffany-inglis.pdf)，其输入是矢量线，论文也指出独立处理多条线会相互冲突。铜轨内外缘联动和遮挡裁切是本项目提案。
3. **按投影尺寸选择细节。** 若远景仍碎，按笔画在屏幕上的宽度和间隔给材质细节分级。优先留灯芯、外沿、主刻度和真实断口，先合并贴在一起的副刻度、内侧光丝与叶面反光。保留植被轮廓、缺口和风动。正交相机看投影尺寸与朝向，单看相机距离会误判。细节位置固定在原部件，转镜检查显隐和重新露出时的跳变。参考 [Pixelat3D 的优先级和纹理细节选择](https://doi.org/10.5753/sbgames.2026.25718)及 [Kalnins 等人的轮廓笔触连续性研究](https://gfx.cs.princeton.edu/pubs/Kalnins_2003_CSS/index.php)。论文没有验证本场景的收益或帧率。

**最小对照与反例**　同帧保留第十二批和第十四批全开。先只改西岸灯脚附近的一组石板，用第十四批原色板和固定光源，分别去掉面内假缝、去掉重复描边，再比较合并两项并补回结构亮边。旁边的石板保持原状。看一块石头能否读出完整顶面和厚度、暗缝是否沿真实接触处延伸、提灯扫过时亮区能否跨过砖缝而不抹掉边界。若画面只变空或变平，停止扩大删减。只有在轮廓本身仍有不必要的长短折返时，再用铜环做整段投影试验，比较同一条弧的内外缘、刻度和缺口。近景、十米同宽和连续微转各保留一种观察，重点看遮挡前后亮边位置、靴子与芦苇是否仍分离、转回原角度是否复现。若图形都干净而整体仍杂，另查植被和碎石的疏密。此时再讨论造型，不预先换模型、降低分辨率、沿用第十三批整景调色或继续压低总色数。

**第十五批实屏与操作**　[实时页](http://127.0.0.1:5308/)默认第十五批全开，临水 F72、雨夜、1440 × 810。按 `C` 在第十四批和上次组合间切换，`0`、`7`、`6` 分别看第十二、十四、十五批。点五项可组合，按 `1` 到 `5` 在第十四批上单开，按 `R` 换密度。切晴日看左下石板，滚轮拉远看刻度，拖动转镜看芦苇与铜环交接处。[三图对照](http://127.0.0.1:5308/compare.html)可换基准、昼夜、两倍局部和十米同宽。另有[西岸局部试验](http://127.0.0.1:5308/?west=1)。

| 画法 | 保留和取舍 |
| --- | --- |
| 区域分色 | 石板顶面、倒角、侧面分开取色，去掉片内斜向网格，保留真实切角、受光、投影和大块湿痕。侧面压暗、向光倒角提亮，避免删线后失去厚度。灯罩、柱身和铜轨按原部件取色。 |
| 边缘归属 | 选中面退出旧轮廓和额外折痕。相接顶面由较近的一侧画暗缝，同深度按固定部件号决定。能靠倒角、侧壁和凹槽读出的边留空。 |
| 整段轮廓 | 从真正的石板内缘、灯具八角边、五段断环开始。直线沿长轴分步。铜轨内外缘共用角度，按投影极值、斜率和弯向分段。只在离原曲线不超过 0.8 格时调整一格台阶。只处理刚性路径，没有照搬整套论文算法。 |
| 细节分级 | 按投影长度、法向宽度和间隔先减副刻度、内侧细光和细小灯罩折片，留下主刻度、断口和灯芯。F72 雨夜每米 99 格，开关此项画面相同。拉远至每米 48 格，高清画布不变，在十四上单开改动 607 格，从十五全开关掉改动 330 格。 |
| 笔触锚定 | 石边按原始线段位置、铜轨按原角度定亮段。视图不变时复用整段投影，每帧按可见部件和深度裁切。遮挡不会给后半段另定起点。仍有随视角改变的正常换格。 |

**西岸隔离与取舍**　[从左到右为第十四批、只改分色、只改边缘、五项全开](../../test-results/pixel-environment/fifteenth/west.png)。晴天只处理西岸灯和灯脚周围 1.58 米内以中心计的石板，右方从横坐标 490 起与第十四批逐像素一致。四幅同一裁区的短明暗段依次为 13,508、12,977、12,169、11,817。单改边缘时明暗短线减少，但部分板面和侧边连成一片。全开后以整面倒角交代厚度。单开分色也改变了湿痕和材质明暗，这组数据不能直接推算旧描边重叠次数。

**高清同帧读数**　与第十四批全开比较。沿横纵两个方向，统计两端亮度反向跳变均超过 24、内部无同等跳变、长度 1～3 格的短段。[裁区和原始计数](../../test-results/pixel-environment/fifteenth/continuity.json)含草尖、刻度和有意保留的细边，只用于定位。各区包含周围景物且有交叠，不相加计算全屏收益。

| F72 裁区 | 晴日十四 → 十五 | 雨夜十四 → 十五 |
| --- | ---: | ---: |
| 石板 | 8,185 → 5,954（−27.3%） | 5,152 → 3,588（−30.4%） |
| 西岸灯 | 4,413 → 3,473（−21.3%） | 3,694 → 2,626（−28.9%） |
| 断环 | 14,477 → 11,575（−20.0%） | 9,892 → 8,090（−18.2%） |

**画面判断**　[晴日](../../test-results/pixel-environment/fifteenth/paired-sun.png)左下几块顶面更完整，灯脚下能读出厚度。[雨夜](../../test-results/pixel-environment/fifteenth/paired-night.png)主刻度更醒目，提灯仍能跨缝照亮相邻踏面。代价是部分石面更素，细湿痕减弱。[同宽十米](../../test-results/pixel-environment/fifteenth/inspection-scale.png)下原模型的不规则铺法和草石交叠仍比桥头密，桥头是原图放大两倍。不能据此判定已经追平 Pixel B。建议保留局部候选，先确认这份石面明暗和断环刻度是否合适。第十二批继续作美术基准。

**转镜与遮挡**　[八帧微转](../../test-results/pixel-environment/fifteenth/turn.webp)与[提灯经过断环](../../test-results/pixel-environment/fifteenth/cross.webp)均左十四、右十五。固定 F72 每步 0.007 弧度，转回首角度两版均逐像素复现。断环 360 × 290 裁区按同一屏幕格计连续两次亮度反向变化均超过 32 的次数，从 16,130 降到 14,020。该数含正常位移。F60、64、68、72、76 五个取样可见剑、芦苇和靴子遮住身后的铜轨，露出部分仍由原断口和刻度定位。未证明任意机位无闪烁。另以 344°～423° 的下沉弧作几何检查，三档每米像素、三档俯角与 24 个方位共 216 个投影，裁切前两轨的连续格均八邻接。

**复核与交付**　[试验入口源码](../../experiments/moon-sun/fifteenth/viewer.ts)与[浏览器记录](../../test-results/pixel-environment/fifteenth/verification.json)。已有独立第十二、十四批页面及第七批桥头底图时，运行 `node experiments/moon-sun/fifteenth/review.mjs` 和 `python experiments/moon-sun/fifteenth/measure.py` 可重建离线页、裁图、无损动图和读数。`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`、两页 `ui:audit --require-theme` 均通过。Edge 从正常入口核对三档雨夜及高清晴天与两版独立页面一致，验过五项单开和逐项关闭、组合复原、四灯拾取和调节、四种天气、拉远、转镜、挥剑、播放、行走及 320、390 宽窗口。对照页收拢控件后另验换图、放大、窄屏和返回实时页。两页是审片工具。没有移动真机、帧率或用户选稿结论。

###### 第十六批：投影与成组明暗

**反馈与边界**　用户认为第十五批只稍有改善，仍不及 Pixel B 规整干净，已确认实施第十六批。第十二批高清继续作美术基准，第十五批是本次直接对照。原模型、整体色调、角色动作、可操作灯具与自由转镜均保留。暂不将第十三批的全景配色、固定机位或降低输出密度作为解决方案。实验在 `experiments/moon-sun/sixteenth/` 独立进行，不改变框架默认画法。

**为什么局部数字好看，整屏仍相似**　[第十五批读数](../../test-results/pixel-environment/fifteenth/continuity.json)中晴日相对十四批有 56,492 / 1,166,400 格变化，约 4.84%，雨夜约 4.86%。这是 RGB 不同的格数，不能代表感知收益。近景每米 99 格时细节分级没有减笔。三个裁区短段减少并不能解释整幅画。[晴天池塘原图](../../test-results/pixel-environment/fifteenth/sun.png)里，左下石板顶面已成块，剑尖旁的芦苇、板缝里的细叶仍相互穿插，右侧冠面的大切角和细黑线同时存在。[桥头原图](../../test-results/pixel-environment/fifteenth/bridge-sun.png)书摊和瓦片很密，但重复边沿同一组方向排列，旁边有连续铺地。树冠的亮部沿一团叶子的上缘聚集。由此提出两个可分开验证的解释，分别是长边能否反复用同一种像素台阶，以及相邻小物能否合成可辨的一块明暗。不同场景的截图不能确定两者贡献。

**先排除比较条件**

- [桥头相机](../../tools/asset-pipelines/pixel-b/raster.py#L26)方向为 `(√(3/8), 0.5, √(3/8))`，对应方位 45°、仰角 30°，地面 X、Z 轴投影斜率绝对值均为 1/2。[临水 F72](../../packages/plugin-pixel-world/example/pond.ts)方位 −0.27、仰角 0.85 弧度，约 −15.5°、48.7°。由[相机基向量](../../packages/plugin-pixel-world/src/camera.ts#L20)推算，两轴斜率绝对值约 0.21 与 2.71。只对沿轴直线成立，实际斜铺和弧面还有自身角度。平移已经按格取整，不能靠重复吸附恢复不同斜率的规律。已有十米同宽图仍是 48 格/米对 24 格/米放大两倍，纵向压缩也不同。
- [桥头晴天](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L320)停用灯光贡献和湿石，池塘[晴天同样关闭湿石](../../packages/plugin-pixel-world/src/pond.ts#L130)，但[局部灯增益](../../experiments/moon-sun/eighth/art.ts)还保留 `1−0.57×0.97 ≈ 0.447`。先用现有「晴日」「全部熄灯」看色块交界，再恢复灯具，避免把额外亮带都归于光栅化。熄灯仅用于诊断。
- 建议同一池塘固定 F72、同一注视点与 99 格/米，只切原镜头和 45°/30° 检查机位，观察拱门基座与岸灯直边，并用弧形断环作反例。再固定镜头只换下述画法。若需直接比较算法，沿用第十三批的同源思路，让桥头原网格中一段连续的灯柱、铺地和桥栏进入实时画法，在每米 24 原生格、原投影与同光源下对照。地面若由程序生成，需共享原有铺地参数。另做高清镜头验证。保留任意角度，检查机位不自动吸附。单灯复现已经做过，无需重做。

**优先算法与适用范围**

1. **按物体组安排明暗和轮廓，优先试。** [Pixel B 叶团](../../tools/asset-pipelines/pixel-b/environment/garden.py#L40)先给一团选明暗档，再沿朝上的边布置小亮簇。[现有树冠](../../experiments/moon-sun/eleventh/canopy.ts)已按三角形连通关系修正法线，但[同一柳枝](../../experiments/moon-sun/eighth/willow.ts)的主扇、肩叶与垂枝可以各自断开。建议在生成时记录所属枝条、草丛或石阶组，深度仍逐面判定，绘制时用组的朝向和受光确定主亮面、背面与少量亮尖。同组内部降低次要轮廓对比，保留剪影、真实空隙、根部接触、主茎、花头和跨物体遮挡。先做西岸灯至剑尖的草石交接和右侧垂柳。另拿无植被的拱门石座作对照，避免把所有问题归给树。借鉴 [Kolliopoulos 等，Segmentation-Based 3D Artistic Rendering](https://www.dgp.toronto.edu/~alexk/segegsr.pdf) 的物体分组、深度和重要性，优先用模型已有层次，避免每帧在全画面跑谱聚类。
2. **在组内按投影间距选择装饰。** 参照 [Markosian 等，Art-Based Rendering with Continuous Levels of Detail](https://cs.brown.edu/people/jhughes/papers/Markosian-ARW-2000/main.htm)，把主茎、缺口、花和候选亮尖固定在原始表面。两根草各自够宽却投影重叠时，优先保留剪影和主茎，把次要亮尖并入本组中间色。用稳定的部件排序和尺寸过渡控制显隐，避免每帧重新抽取或让遮挡重排笔触。与十五批在远处减副刻度的差别在于近景也检查邻近笔触是否抢同一小块空间。不可改交互深度或把草簇画成平板。
3. **有证据再简化投影。** 单独看太阳可见性，若叶隙细影确实割裂大面，按 [DeCoro 等，Stylized Shadows](https://gfx.cs.princeton.edu/pubs/DeCoro_2007_SS/index.php) 的思路，先对同一接收面内的阴影边界距离场做有限平滑，再取硬阈值参与光照。约束深度、法线和接收面，保留靴底、灯脚与阶沿接触影，排除角色、提灯、雨线、水纹。不能直接模糊成图。若主要碎线来自几何或材质，此项应跳过。距离场随光源或视角重算的成本待测。上述三篇提供方法依据，没有验证当前 WebGL 场景的效果或耗时。

**第十六批实施与审片**　[实时入口](http://127.0.0.1:5309/) · [四图对照](http://127.0.0.1:5309/compare.html) · [本地离线页](../../test-results/pixel-environment/sixteenth/index.html) · [审片页原图](../../test-results/pixel-environment/sixteenth/comparison.png)。实验已完成，保留作技术对照。默认原机位、晴日临水 F72、1440 × 810、99 格/米、四项全开。`C` 同帧切回第十五批或恢复上次组合，`V` 换构图起点，`R` 换分辨率，`0` 到 `3` 依次选十二、十五、仅组明暗、十六全开。两机位保留缩放与注视点，都能转镜、行走、调灯。重按机位清除拖动偏角。四图页同一行固定机位，左列十五批，右列默认仅成组明暗，可换全开。支持雨夜、点图同步放大、同机位左右联动平移和查看原图。

- [成组与投影间距](../../experiments/moon-sun/sixteenth/planting.ts)在场景准备期按枝扇的起点和连续顶点区间收拢主叶、肩叶与垂枝。按种植根与实例位置区分草丛、石缝酢浆草和芦苇，岸壁切面按共享顶点归回同一石块。枝叶团、草尖和受光石面使用[分档分色](../../experiments/moon-sun/sixteenth/plant.ts)。没有改原几何、地形采样、花头、杆茎、拾取或太阳投射体。落叶色树保留原画法。分组依赖这套模型的构造顺序，不能直接套到任意导入网格。
- [内部轮廓与太阳阴影](../../experiments/moon-sun/sixteenth/light.ts)按相邻组和深度判定外缘，避免重复描同一簇。次要亮尖与优先级更高、空间最近的笔触比较投影间距和自身宽度，连续降低亮色权重。近邻是静态预选，不能覆盖所有投影重叠。简影只在光照阶段对同接收面做十字邻域截断有符号距离近似，保留硬边，地面和石面排除近接触遮挡。只改地面和石块时晴天成图仅变 120 格，检查太阳图后把同叶团内的细影也纳入。未用整屏距离场或成图模糊。去掉了试稿中大块粘连的暗叶和过亮的重复圆斑。
- [分组图](../../test-results/pixel-environment/sixteenth/layer-groups.png) · [基础色](../../test-results/pixel-environment/sixteenth/layer-pigment.png) · [太阳可见性](../../test-results/pixel-environment/sixteenth/layer-shadow.png) · [局部灯光](../../test-results/pixel-environment/sixteenth/layer-lamps.png) · [晴日熄灯](../../test-results/pixel-environment/sixteenth/sun-dark.png)。[柳冠](../../test-results/pixel-environment/sixteenth/willow.png)、[剑尖](../../test-results/pixel-environment/sixteenth/sword.png)、[石岸](../../test-results/pixel-environment/sixteenth/bank.png)均从左至右排十五、仅组明暗、十六全开。[八步微转](../../test-results/pixel-environment/sixteenth/orbit.webp)与[雨夜穿行](../../test-results/pixel-environment/sixteenth/cross.webp)左十五、右十六全开，取实机局部帧往返播放。

**读数和取舍**　[原始证据和计量边界](../../test-results/pixel-environment/sixteenth/evidence.json)。固定 F72，晴日原角度全开改变 247,155 / 1,166,400 格（21.19%），标准角度 31.77%，雨夜原角度 22.95%。用十六批导出的同一组号和深度图对齐三种画法，比较植被、石料的相邻灰度差均值。组号仅用于局部比较，雨夜沿用晴天空间取样，包含雨线干扰。

| 画面 | 第十五批组内 / 外缘 | 仅组明暗组内 / 外缘 | 全开组内 / 外缘 |
| --- | ---: | ---: | ---: |
| 晴日原机位 | 4.88 / 37.82 | 3.76 / 34.48 | 3.73 / 34.40 |
| 晴日标准投影 | 3.73 / 34.67 | 2.96 / 32.68 | 2.86 / 32.44 |
| 雨夜原机位 | 3.60 / 24.12 | 3.02 / 23.13 | 3.12 / 22.56 |
| 雨夜标准投影 | 2.87 / 18.01 | 2.56 / 17.20 | 2.54 / 16.65 |

- [晴天原角度](../../test-results/pixel-environment/sixteenth/sun-full.png)的同组相邻灰差下降 23.67%，外缘下降 9.05%。[雨夜](../../test-results/pixel-environment/sixteenth/night-full.png)仅组明暗比全开更能保住部分边缘。右侧垂柳的主亮面、下翻暗面和垂枝容易分开，芦苇仍有实体交叉。前后景软化会损失细叶反差，不能据此推定已达到桥头观感。
- 冻结晴日，每步旋转 0.007 弧度，八步重投影得到 2,002,485 对组内样本。灰差均值 0.7200 → 0.6185，超过 32 级的占比 0.7043% → 0.5973%。已剔除明显遮挡、轮廓和陡面，不能据此排除所有细枝闪动。第十五批近直长边中，按 X 扫描的两格台阶占比为原机位 36.64%、标准角度 44.93%，按 Y 扫描为 33.74%、29.63%。机位改变了入选的边，不能称所有方向都更整齐。[标准机位](../../test-results/pixel-environment/sixteenth/sun-iso.png)前景遮挡池面，[拉到最远](../../test-results/pixel-environment/sixteenth/far-iso.png)右下露出地表边界。保留原缩放范围，建议标准机位只作对照。
- 简影使太阳可见性图横纵单格段从 11,079 降至 10,171，最终成图相对关闭简影仅改变 729 格。关闭亮尖间距变化 1,711 格，关闭组内轮廓变化 33,598 格。这些差分不是独立收益，不能相加。[转镜计时](../../test-results/pixel-environment/sixteenth/timings.json)在本机 RTX 5060 Ti、Edge 高清晴日下，正反两轮各六次，事件处理到单像素同步读回中位数为十五批 5.8 ms、全开 6.3 ms、仅关闭简影 5.9 ms。包含同步成本，不能推算播放帧率或移动真机性能。

**验证与边界**　[浏览器记录](../../test-results/pixel-environment/sixteenth/verification.json)。`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit` 通过。已有独立十二、十五批页面时，`node experiments/moon-sun/sixteenth/review.mjs` 与 `python experiments/moon-sun/sixteenth/measure.py` 可重建离线页、原图、动图和读数。Edge 逐像素对齐两个独立基准的高清晴天与三档雨夜，验过四项单开和分别关闭、四灯拾取和调光、四种天气、两机位远近、微转和回位、穿行、挥剑、播放、行走及 320、390 宽窗口。审片页 4× 放大已限定在独立裁窗，复验换图、2× 与 4×、同机位平移、窄屏、返回。两页 `ui:audit --require-theme` 均通过。工具栏仍按审片需要保留，未当作游戏 HUD 验收。未修改框架默认值。

###### 从三维可见面到像素画的形状

**第十六批后的反馈**　用户仍觉得画面不如 Pixel B 规整干净，更像像素风格化，要求从底层算法重新判断有没有最优解。暂停在第十六批开关组合中选稿。第十二批高清仍是池塘的美术基准，Pixel B《雨后桥头》是目标参照，第十六批是现有技术对照。

**源码和现有证据**　[第十六批基础色](../../test-results/pixel-environment/sixteenth/layer-pigment.png)中，右侧树冠的尖角、剑尖旁芦苇与断环穿插的形状在最后调色前就已存在。[第十六批植被](../../experiments/moon-sun/sixteenth/plant.ts#L45)共享部分分色和受光方向，外缘仍沿原模型。[内部轮廓](../../experiments/moon-sun/sixteenth/light.ts#L11)在已有边界上改颜色。[桥头](../../test-results/pixel-environment/fifteenth/bridge-sun.png)的[叶团](../../tools/asset-pipelines/pixel-b/environment/garden.py#L30)直接在成品格上用相互覆盖的椭圆生成外形、暗底和沿顶的亮簇，[铺地](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L187)由砖行、砖号和砖内坐标布置错缝与亮边。桥头用不同方法画不同物件。已有[同源岸灯对照](../../test-results/pixel-environment/thirteenth/on.png)验证过特定规则可实时重现。两幅全景的题材、构图、尺度和照明有别，不能据此断言一个环节解释全部差距。

**能否求最优**　查到的算法各有明确的输入、目标和范围，没有一种能保证任意三维场景在任意角度同时满足精确投影、指定画风和稳定运动。举例说，两条暗灯肋和中间一道亮缝要在同一行读成暗、亮、暗，至少占三格。转镜后若只剩两格宽，必须选择扩大、合并或舍去某个特征。给定允许的画法、优先级和代价，可以求其中的最优解。选择哪道缝值得保留，需要物件用途和美术意图。即使网格缩放完全准确，也没有替作者作出这个选择。[Aseprite 的 Pixel-perfect](https://aseprite.org/docs/context-bar/#pixel-perfect-mode)处理画笔笔迹，范围更小。

**已有反证**　[第十四批](#第十四批高清像素绘制)把晴日全帧的颜色从 80,678 种收至 166 种，用户仍觉得不够规整。第十五批已给部分刚性物体分配整段边线，第十六批已在着色前分组。继续把问题归结为缺少调色板、描边或分组会重复旧实验。第十六批[微转计量](../../test-results/pixel-environment/sixteenth/evidence.json)要求两帧都在同组内部，排除了大量剪影与新显露区域，组内跳变减少不能证明轮廓好看或稳定。反过来，第十三批[同一盏点亮岸灯](../../test-results/pixel-environment/thirteenth/comparison.json)在同模型、同投影和同密度下，实时移植与原版有 838 / 878 格完全同色，玻璃 148 / 148 格相同。移植 B 的特定画法有直接证据，套用整景色调已被否决。

**可借用的方法**

| 问题 | 资料与适用边界 |
| --- | --- |
| 怎样画一整条线或一个几何形状 | [Inglis 的 Pixelating Vector Art](https://hdl.handle.net/10012/8136)从矢量路径和几何图元出发，兼顾格点瑕疵与形状特征。可用于共享端点的灯肋、铜环和窗格。没有决定哪个物体更重要。 |
| 怎样从形状安排像素簇 | [Medeiros 的手绘示例](https://saint11.art/pixel_art_articles/article2/)从大色块画向细节，也保留有意义的单像素。[Gerstner 等](https://cragl.cs.gmu.edu/pixelate/journal.html)联合选择特征映射和色板，并支持人工约束。后者输入为静态图像，可作单帧参照。 |
| 怎样让三维物体提供位置而让笔触决定外形 | [Kowalski 等，第 4 节](https://cs.brown.edu/people/jhughes/papers/Kowalski-ARO-1999/paper.pdf)按屏幕需要控制草木笔触密度，锚回三维表面。可借用它支持外形重画的做法，原论文研究插画风格。 |
| 怎样让笔触跟随运动 | [Active Strokes](https://gfx.cs.princeton.edu/pubs/Benard_2012_ASC/index.php)用二维曲线跟踪动画三维场景中的线条。[Feature-Aware Pixel Art Animation](https://doi.org/10.1111/cgf.13038)联合优化二维关键帧序列中的特征线。后者可利用未来帧，自由镜头只能依据已知状态作判断。 |
| 有无直接替换的三维算法 | [Pixelat3D](https://sol.sbc.org.br/index.php/sbgames/article/view/45414)以优先级和纹理细节分级配合描边。[Voxify3D](https://yichuanh.github.io/Voxify-3D/)以六个正交视图优化体素资产。两者的公开结果都没有验证当前池塘在转镜中达到桥头画法。 |

**建议先允许绘制规则决定哪些格属于物件**　保留三维模型、动作、光源、相机、碰撞和交互。为枝团保存稳定的枝点、范围、朝向和前后层次，为灯肋保留共用端点、玻璃开口与主次。投影后在目标格上生成一组候选实心形状。叶团从暗底、向光块和少数边缘亮叶开始，灯罩同时安排外框和内孔。一个候选可以在局部轮廓范围内增减覆盖，区别于第十三批在树面贴叶团色号、第十五批沿边落笔和第十六批在既有叶面换色。

- 先保证关键孔隙、真实遮挡、接触点和可交互部件。需要缩进轮廓时，必须预留背后可见面的颜色与深度。外扩笔触仍测前景深度，不能穿过人物和灯杆。影子、倒影、拾取与新外形错位是具体风险。
- 对有冲突的相邻形状一起比较候选。优先保住用来辨认物体的关系，再比较偏离投影、意外断线、碎块和相对上帧重投影的无效变化。上一帧只参考同一部件仍可见的部分。有限组合可枚举，简单线段可用动态规划。完整画面不作全局最优承诺，速度待测。
- 同一形状先分整片明暗，再允许局部灯、接触影等切开色块。不同材料保留不同细节密度。不能靠擦掉所有小亮点或把所有斜线拉成 2∶1 获得干净画面。

###### 第十七批：柳冠与灯罩的像素造型

**用户决定**　确认实施三版实验，限右侧临水垂柳和三盏池岸灯罩。固定第十六批晴日 F72、1440 × 810、原机位、色阶、布光和世界坐标。先看单色剪影，再看完整受光。对照 A 第十六批原稿、B 同一套新笔触裁在原投影内、C 允许这套笔触重画局部外形。后两版只切覆盖限制。原模型继续决定动作、投射太阳阴影与场景交互。实验在 `experiments/moon-sun/seventeenth/`，不替换框架默认值。

**判断方法**　看正常尺寸下叶簇能否读成有前后的几团，柳条与叶隙是否保留，灯肋间是否仍有发光面。若只有可改外形的一版改善，才有理由继续改覆盖规则。若两版相当，选代价更低的做法。若都不足，单独检查造型与布景疏密。静帧成立再检查微转、反转、远近、遮挡后再显露、雨夜提灯和帧耗时，另记外轮廓跳格、开口消失及点击错位。任何出现贴屏滑动、轮廓穿帮或识别度下降的结果均不宜推广。是否接受局部轮廓偏离原投影仍待选稿。

**实现范围**　九个原有柳枝分叉各自带一组随风摆动的落笔点，在目标分辨率上画重叠的椭圆叶团、暗底和亮顶。收窄边缘小团，让垂枝沿原枝条的弯曲方向延伸，用长短错开的尖叶避免串珠感。岸灯按灯位和当前投影，在同一列一起安排八角檐的前后交点、灯肋、透光处和托盘。B 保留原投影中没有被新笔触盖住的格，玻璃和灯肋允许互换，其他物体不能被覆盖。C 让原来的叶面与灯罩退出相机可见性计算，原枝干、水面和其他物体照常写深度，再让笔触竞争这些格。两版使用同一套笔触与原有受光、调色板和灯光编辑器。原模型仍投射太阳阴影。局部新画的外缘并未同步重画投影和水中倒影。

**已实现，待选稿**　[实时页](http://127.0.0.1:5310/)默认展示 C。`1`、`2`、`3` 同帧切换 A、B、C，`0` 回到第十二批，`C` 键在 A 与最近的新稿间切换。可只改柳冠或只改灯罩，拖动转镜、滚轮缩放，点发光玻璃选灯。[三版审片页](http://127.0.0.1:5310/compare.html)支持柳冠、三盏灯与整图同步切换剪影、晴日、雨夜和分区，原图、2×、4× 可核对边缘。[离线实时页](../../test-results/pixel-environment/seventeenth/index.html)和[离线审片页](../../test-results/pixel-environment/seventeenth/compare.html)同目录。第十二批高清仍是美术基准，未改变框架或旧版入口。

**审片结论**　先看 [柳冠剪影](../../test-results/pixel-environment/seventeenth/willow-mask.png)和[灯罩剪影](../../test-results/pixel-environment/seventeenth/lamp-mask.png)，再看[晴日整图](../../test-results/pixel-environment/seventeenth/sun-c.png)与[雨夜整图](../../test-results/pixel-environment/seventeenth/night-c.png)。近图与动图按 A、B、C 排列。F72 晴日原机位的部件占位统计如下。玻璃在剪影图留空，在分区图有独立颜色。比较物体占位时按灯框与玻璃并集计算。

| 指标 | A 第十六批 | B 限原轮廓 | C 重画外形 |
| --- | ---: | ---: | ---: |
| 柳叶可见格 | 66,046 | 66,046 | 70,720 |
| 柳叶包围的空隙格 | 178 | 178 | 351 |
| 灯罩玻璃格，西／北／东 | 140／142／140 | 595／595／595 | 595／595／595 |
| 微转时柳叶同格往返占比 | 10.044% | 10.044% | 11.847% |
| 微转时西灯整体同格往返占比 | 1.937% | 1.937% | 4.871% |
| 微转时西灯玻璃同格往返占比 | 11.959% | 3.323% | 3.323% |
| 转镜与单像素同步读回中位数 | 5.9 ms | 5.9 ms | 5.9 ms |

- [柳冠受光](../../test-results/pixel-environment/seventeenth/willow.png)与[微转](../../test-results/pixel-environment/seventeenth/willow-turn.webp)。A 与 B 的柳冠及整灯占位逐格相同。B 已能分出亮顶和背光面，临水外缘仍被原有尖角切断。C 的柳冠新占 9,468 格、让出 4,794 格，左侧轮廓呈成组弧线，两束垂叶间能看到水面。右侧与其他树木相交处仍有原模型的切角。雨夜末端对比弱，细叶转镜时有跳格风险。横向单格边段由 735 降到 688，竖向由 745 升到 754，不能据此笼统称所有边都更规整。
- [晴日西灯](../../test-results/pixel-environment/seventeenth/lamp.png)、[雨夜西灯](../../test-results/pixel-environment/seventeenth/lamp-night.png)与[微转](../../test-results/pixel-environment/seventeenth/lamp-turn.webp)。B 和 C 的三处发光面各自连成一块，九帧中各为 595–600 格。C 进一步改动罩檐和托盘，西灯整体往返占比更高。仅为保证开口，B 已足够。三盏灯新增发光区分别可选中本灯，东灯[被柳冠遮住](../../test-results/pixel-environment/seventeenth/covered-turn-c.png)时玻璃为 0 格，点该处未选中后方灯，回位后恢复整帧并能重新点中。
- [测量明细](../../test-results/pixel-environment/seventeenth/evidence.json)和[计时样本](../../test-results/pixel-environment/seventeenth/timings.json)。固定 F72，方位每步增加 0.007 弧度，共八步。同格往返按连续三帧在同一坐标发生两次占位翻转、除以各窗口第一步变化数计算，未补偿镜头运动。细叶划过、遮挡及视差也计入，不能直接当成闪烁率。本机 Edge、RTX 5060 Ti，正反顺序各六个同步样本，精度不足以证明成本相同，不能换算播放帧率或外推移动端。

**验证与复现**　[浏览器记录](../../test-results/pixel-environment/seventeenth/verification.json)。已有独立十二、十六批页面时，`node experiments/moon-sun/seventeenth/review.mjs` 和 `python experiments/moon-sun/seventeenth/measure.py` 重建离线页、原图、动图和读数。`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit` 通过。Edge 逐像素对齐两个独立基准的高清晴日与三档雨夜，检查反转中点和回位、[拉远](../../test-results/pixel-environment/seventeenth/far-c.png)、[拉近](../../test-results/pixel-environment/seventeenth/near-c.png)、两机位、四天气、拾取、灯色与通断、行走、播放及[雨夜举灯挥剑](../../test-results/pixel-environment/seventeenth/strike.png)。两页均验过 320、390 宽布局，审片页还验过四种画面、五种取景、同步变焦平移和返回。[实时页 10 个状态](../../test-results/pixel-environment/seventeenth/audit/ui-audit-report.json)和[审片页 9 个状态](../../test-results/pixel-environment/seventeenth/audit-compare/ui-audit-report.json)的 `ui:audit --require-theme` 均为零问题。

**建议与待决**　推荐把 C 的柳冠作为造型候选，灯罩保留 B 的覆盖限制。这个组合是分项判断，查看器没有将其作为第四版。审片先决定柳冠的圆弧和细垂叶是否比 B 更符合目标，再决定是否继续处理转镜下的细叶稳定性。两类局部样本不足以证明整幅图达到 Pixel B，也不足以支持全场景统一改写轮廓；其余树木、铺地、芦苇与构图未改。若两版都不合适，优先单独检查原始造型和布景密度。

###### 第十七批之后：换场景和模型要改什么

**用户反馈与判断**　用户认为垂柳的感觉不错，追问换场景、材质和模型是否需要重写。这是对垂柳观感的肯定，未指定 B 或 C，未选灯罩或授权推广。第十七批验证了同一个模型转动镜头时可以重画外缘。要把同样的画法用到新模型，当前仍需为模型找出落笔位置，有时还要重写造型。先前建议直接向更多物件扩展，遗漏了这项成本。建议先验证迁移，再决定扩展范围。

**当前边界，按源码核对**　[Pixel World](../../packages/plugin-pixel-world/README.md#内容与时钟)已提供正交相机、深度、基础材质和受光。外部 GLB 可按材质组转换到 `world.paint`，支持贴图、硬透明裁切和蒙皮，尚不覆盖任意透明混合和完整 PBR。[第十七批合成](../../experiments/moon-sun/seventeenth/coverage.ts)把笔触的底色、法线、深度和部件信息交给后续处理，有复用价值。当前仍按柳冠、灯框、玻璃分支，且[借用灯号的高位](../../experiments/moon-sun/seventeenth/study.ts)区分画法，不能直接替换框架的拾取接口。

| 改动 | 当前要动哪里 | 建议的复用边界 |
| --- | --- | --- |
| 搬走同一棵柳树，换地方再种两棵 | [取枝点](../../experiments/moon-sun/seventeenth/willow.ts)按世界坐标找第一棵，原来的[生成器](../../experiments/moon-sun/eighth/willow.ts)也按位置决定树型。换位置会影响选中对象和几何生成 | 树种、局部形状随资产保存。场景只放实例、变换、光照和风。不同实例可共用同一份形状 |
| 同一树型从绿叶换成秋叶 | 新笔触内写了六个固定叶色，换模型底色不能自动改变这套色阶 | 色阶、亮面比例等交给复用的材质预设。换色不改取形和遮挡 |
| 换五组分枝的树，或重新导出顶点顺序不同的模型 | 当前按顶点排列、分组和特定弯曲系数反推枝条，分枝数不等于九时抛错。南岸已有五组分枝和铜色变体 | 从分组、局部尺寸和实际方向取形。已知枝条曲线才画垂叶。树的外形由输入几何决定 |
| 换灯名、方灯或发光窗 | [选物件](../../experiments/moon-sun/seventeenth/shapes.ts)依赖 `pond-` 和空间距离。[灯罩](../../experiments/moon-sun/seventeenth/lamps.ts)按固定尺寸画出八角檐和托盘，三盏灯共用同款 | 复用保持发光开口连通、框线不吃掉亮面的规则。方圆、尺度、孔洞取自模型，八角檐和提环归灯具资产 |

**建议的分工，未实施**　沿用[离线分材质填色](#5433-复用分材质填色)区分画法、构件与实例的经验，实时版另验连续运动和前后遮挡。目标是普通模型可直接得到基础像素效果，已支持的画法换资产不写专用绘制代码。不能承诺缺少分件信息的任意模型自动达到垂柳特写的细节。

1. **基础渲染**沿用 Pixel World。按深度、法线、材质边界和屏幕尺度组织色块与轮廓，默认保留原几何。没有可靠分区时也能画完整，列出未识别部件。保留独立的对象身份，绘制规则不挤占灯号。覆盖范围有变时共同检查深度、拾取、太阳投影和水面倒影的偏差。
2. **造型与材质分开**。一团叶子需要范围和朝向，一根垂枝需要有序路径，一道亮窗需要边框与开口的相邻关系。颜色和材质名不能单独推断这些结构。按这些可重复的几何关系共享笔触，材质决定色阶、受光与细节密度。按屏幕尺寸决定何时合并细节。只有现有规则表达不了的结构或光学行为才评估新算法。
3. **资产准备**。程序生成树木时，在已有 `bough`、`trail` 构造处同步保留局部范围、曲线和风摆权重，免去从成品三角形倒推。导入外部模型时优先使用现有节点、材质槽与连通分组，预先生成可重复使用的局部数据。只有一张混用贴图时可选加区域遮罩或分组。无法可靠识别垂枝时保留原形。逐枝手填坐标、逐盏重画路径，哪怕放进配置也计作定制工作。

**最先验证的反例**　建议先做一组换件对照。以池边九组分枝的垂柳保住已获肯定的层叠叶团与垂叶，再冻结绘制代码和预设。先换位置、复制实例、单换秋色，再换南岸五组分枝的树。同一生成器只能证明参数变化可覆盖。另用未参与调校、拓扑不同的分材质树模型换到第二个场景，先看无额外标注的输出，再单列必要的材质映射、遮罩和手工修正。用不带垂枝的树检查是否乱长柳条，用同色非植被检查是否误套叶团。按无标注、只映射、逐件定制分别记录实际工时和改动。新模型需要改绘制代码、依赖顶点序号或手放每一笔，便不能算通用画法。能加载但只走基础材质也不能算造型迁移成功。

对照原尺寸剪影和受光，复看自由转镜、风摆、遮挡再显露和往返时的轮廓稳定性。灯具另用不同外形验证开口与拾取。第十七批的单景计时和往返占比不外推。以上是第十七批后的静态判断，树冠实测见下节。

###### 第十八批：树冠画法的跨模型复用

**用户确认实施**　保住第十七批垂柳的观感，验证七项变化。移走原树、同屏多实例、仅换秋色、现有五组分枝的树、不同拓扑的外来树、把外来树换到第二个场景、同色非植被反例。完成第一套画法后冻结代码，不为新树写专门的绘制函数，也不手放每一笔。允许替换模型、配置材质和做必要的分区映射。沿用独立实验入口，框架和游戏默认画法不变。

**实测结论**　七项换件已完成。树冠画法可以在本次四种树型、两个场景间复用。第一棵外来树暴露出导入和调色的准备成本。补齐并冻结这两处后，第二棵外来树只需登记文件，沿用原材质槽，在两处场景都画出了叶团。两棵外来树来自同一个模型包。尚未验证混用贴图、其他作者的模型或整套场景的通用画法。第十七批 C 保留作对照，新柳冠的观感待选。

[同帧审片](http://127.0.0.1:5311/compare.html) · [实时池塘](http://127.0.0.1:5311/) · [第二棵树在山道](http://127.0.0.1:5311/?case=ridge&model=default) · [离线包](../../test-results/pixel-environment/eighteenth/canopy-18.zip)。解压后用 `compare.html` 同步看原尺寸、剪影、夜景和微转，用 `index.html` 自由转镜、切换模型和材质。实时页 `C` 切原网格与重绘，`M` 看树冠剪影。审片页的「原树对照」左侧是第十七批 C。

**实施选择**　池塘垂柳以第十七批 C 为造型参考。先按材质选出叶面，通过共享边分组，在模型局部坐标里取叶团的范围、朝向和垂枝路径。只在顶点相碰的面保持分开。实例共用这些数据，场景负责位置、比例、方向、光照和风。外来样本取自 [Kenney Nature Kit](https://kenney.nl/assets/nature-kit) 2.1，保留作者的 OBJ、MTL、[CC0 许可](../../experiments/moon-sun/eighteenth/assets/License.txt)和[来源校验记录](../../experiments/moon-sun/eighteenth/assets/source.json)。

**换件前冻结**　[冻结清单](../../experiments/moon-sun/eighteenth/freeze.mjs)包括三角形分组、取形、实例放置、两套色阶和共享笔触、覆盖、收尾代码。首次接入外来模型前记录 SHA-256 `665449a508a22dcc9e4c22a931940fadcc4ad34e903eb6740073a6a7981a673e`，构建时核对。模型、格式解码、关卡摆放、相机和审片控件另计。

**首次换件暴露的边界**　第十七批 C 独立页面和重建版在 F72 晴日、部件和雨夜逐像素一致。第一版九组柳枝识别为 9 团、15 条垂枝，五组树为 5 团、6 条。初次布景漏掉原池塘外围两棵南岸树，背景遮挡随之改变，不能拿该帧判断新旧观感。另有两项实质失败。

- `tree_thin.obj` 有 162 个叶面三角形，12 条叶片边界边均与树皮共边，形成三个接口。按材质拆开后叶面有孔，[直接导入](http://127.0.0.1:5311/?case=import&seams=raw)为 0 笔，仍能看到原网格。[接缝处理](../../experiments/moon-sun/eighteenth/seams.ts)只在取形副本上闭合相邻材质共用的平面环。屏幕上的原网格、太阳投影和水面倒影仍用原模型，未保证后两者逐格跟随新轮廓。
- [初次秋色](../../test-results/pixel-environment/eighteenth/initial-autumn.png)改了六个底色，原林地受光又套上绿叶色阶，51,157 个可见格里仅 10 格红通道高于绿通道。补齐外围树后重做[旧调色对照](http://127.0.0.1:5311/?case=autumn&grade=classic)。相同剪影的 63,849 格里仍只有 10 格偏红。[林地调色](../../experiments/moon-sun/eighteenth/lighting.ts)遵守材质染色强度后为 61,214 格。

**二次冻结与复测**　补齐场景名册、材质分区和调色后，接入层连同首轮指纹的 SHA-256 为 `166465ffd51fb9b964cbf58e08a1f43de2125567f23a115d78baee10f94ab8a5`。两次指纹均通过最终构建核对。随后接入事先指定的 `tree_default.obj`。[关闭接缝处理](http://127.0.0.1:5311/?case=import&model=default&seams=raw)时，它被误判为 1 条垂枝、13 笔。自动闭合 1 处接口后，两场景均识别为 1 个叶团、64 笔、0 条垂枝。两棵外来树都没有新增逐树绘制函数、手填落笔点或手绘遮罩。

| 换件 | 实机结果，高清 1440 × 810，F72 |
| --- | --- |
| [移到西岸](http://127.0.0.1:5311/?case=move) | 原树和移位后的树均为 9 团、15 条垂枝、280 笔。位置改变，局部形状不变 |
| [两棵同屏](http://127.0.0.1:5311/?case=pair) | 两个实例各 280 笔，比例和朝向各自生效，合并后可见 97,710 格 |
| [单换秋色](../../test-results/pixel-environment/eighteenth/home-autumn.png) | 两版树冠剪影逐格相同，冠内 62,143 格变色，冠外 0 格变色 |
| [南岸五组分枝](http://127.0.0.1:5311/?case=five) | 5 团、6 条垂枝、133 笔。检验同一生成器改变参数 |
| [池塘外来树](../../test-results/pixel-environment/eighteenth/base-import.png) | `tree_thin` 自动闭合 3 处接口，2 团、90 笔、0 条垂枝。自动选槽与手选 `leafsGreen` 一致，关闭分区为 0 笔 |
| [风车山道](../../test-results/pixel-environment/eighteenth/base-ridge.png) | 两棵外来树分别沿用池塘的 90 笔、64 笔。山道可见 24,065、28,291 格，光照、构图和遮挡随场景变化 |
| [同色路牌](http://127.0.0.1:5311/?case=control) | `enamel` 与树叶底色同为 `#29c9ab`。路牌生成 0 笔，原有 34,289 格树冠的剪影和颜色无变化 |

**原尺寸与运动**　[第十七批 C 与新柳冠](../../test-results/pixel-environment/eighteenth/reference-home.png)都保留了探向水面的两束细垂叶和中间的空隙。新画法的亮面更集中，部分叶尖仍有切角。可见面积从 70,720 格变为 63,849 格，减少 9.72%，剪影交并比 0.794。外来树呈层叠的圆叶团，暗部层次接近。建议先看两版垂叶间的水面和亮叶占比，再看外来树是否保住原树型。

- [柳冠微转](../../test-results/pixel-environment/eighteenth/home-turn.webp)和[外来树微转](../../test-results/pixel-environment/eighteenth/import-turn.webp)沿用第十七批口径，固定 F72，每步 0.007 弧度，共八步。连续两步同格占位往返占比为柳冠 12.015%、外来树 6.070%，第十七批 C 为 11.847%。该数含视差和细枝划过，没有证据表明柳冠跳格减少。
- 固定池塘相机，F72 到 F75 相邻帧的[柳冠风摆](../../test-results/pixel-environment/eighteenth/home-wind.webp)剪影变化为 894、679、810 格，[外来树](../../test-results/pixel-environment/eighteenth/import-wind.webp)为 43、107、59 格。转镜时东灯可见玻璃从 595 格到[完全遮住](../../test-results/pixel-environment/eighteenth/home-covered.png)，遮住时不能点到后灯，回位后恢复显示和拾取。
- **反序导出的限制**　保留面绕序和顶点属性，反转 `tree_thin` 的顶点存储和三角形提交顺序。两景晴日树冠剪影及冠内颜色差异均为 0 格。[池塘树皮](../../test-results/pixel-environment/eighteenth/import-bark.png)仍变了 1,082 格，[山道树皮](../../test-results/pixel-environment/eighteenth/ridge-bark.png)变了 1,706 格。旧材质按三角面遍历顺序分配颜色编号，整帧在晴日和夜间均未逐像素复现。

**换件成本**　首轮冻结到接入层冻结的文件时间相隔 12 分 43 秒，包含 OBJ 与材质接入、山道布景、试验和修正。第二棵沿用自动分区，额外标注为零。手选映射为一个材质槽。两棵均无逐枝定制，未测美术人员操作工时。[本机切换计时](../../test-results/pixel-environment/eighteenth/switch.json)取三轮中位数，手选槽 310 ms、恢复自动 290 ms、切到第二棵树 280 ms，包含页面重载、场景重建和 F72 后两次动画帧回调。Edge、RTX 5060 Ti 固定画面同步采样中位数，原网格与重绘分别为柳冠 6.25 / 6.00 ms、池塘外来树 6.30 / 6.30 ms、山道外来树 4.60 / 4.45 ms。样本不足以推断播放帧率或移动端成本。

**验证与复现**　[浏览器记录](../../test-results/pixel-environment/eighteenth/verification.json) · [逐格测量](../../test-results/pixel-environment/eighteenth/metrics.json) · [实景检查](../../test-results/pixel-environment/eighteenth/audit/ui-audit-report.json) · [审片检查](../../test-results/pixel-environment/eighteenth/audit-compare/ui-audit-report.json)。保留独立第十七批离线页。在仓库根目录用 `python -m http.server 5311 --bind 127.0.0.1 --directory test-results/pixel-environment/eighteenth` 提供静态页，再运行 `node experiments/moon-sun/eighteenth/review.mjs http://127.0.0.1:5311/` 和 `python experiments/moon-sun/eighteenth/measure.py`。最终复测通过，涵盖基准、换件、转镜回位、风摆、遮挡拾取、缩放、播放、行走、挥剑和 320、390 宽布局。`npx tsc -p experiments/moon-sun/tsconfig.json --noEmit` 通过。两页 `ui:audit --require-theme` 分别覆盖 11 和 10 个状态，均为零问题。

**实验归档**　第十七、十八批保留独立入口和证据。用户纠正了后续方向，停止以树冠选稿、增加树模型或逐类扩充画法推进整体像素化。框架和游戏默认效果维持原状。

###### 全场景像素化与底层着色器

**第十九批已完成独立实验。用户反馈整体看起来和此前区别不大。** 用户确认的方向是让 Pixel World 用同一套底层算法把完整三维场景实时画成规整、干净的高清像素画。以第十二批 1440 × 810 为池塘美术基准，以 Pixel B 原版为观感参照，保留自由转镜、角色动作、动态灯光和天气。第十八批回答了同一种资产的画法能否复用，无法回答整屏的像素怎样组织。以正常尺寸全景和运动为主。

**结论**　两景已共用同一着色器。风车山道的墙面、草地亮暗和路灯周边更成片。池塘晴日改善较小，雨夜的孤格和窄色条略增，微转也没有一致收益。保持框架默认画法。未把本次结果视为用户已认可的美术方向。

[实时切换](../../test-results/pixel-environment/nineteenth/index.html) · [同帧审片](../../test-results/pixel-environment/nineteenth/compare.html) · [池塘微转](../../test-results/pixel-environment/nineteenth/pond-turn.webp) · [山道微转](../../test-results/pixel-environment/nineteenth/mill-turn.webp) · [离线包](../../test-results/pixel-environment/pixel-world-19.zip)。实时页 `1–4` 切画法，`C` 与原版同帧切换。审片页可以对照第十二批、任意两层、分屏拖线或按 `[` `]` 逐步看微转。动图左原版、右综合版。

**实验范围**　独立入口 `experiments/moon-sun/nineteenth/`。池塘用第八批布景和框架原有光照作为技术对照，第十二批独立页面保留为美术对照。第二景预先选定已有的风车山道，使用原建筑、窗格、旋转风帆和灯具，禁用第十七、十八批的局部重绘。先诊断池塘，固定整景着色参数后复测山道。渲染算法不接收场景名。

**现有能力与疑点**　[材质的片元着色器](../../packages/plugin-pixel-world/src/material.ts)已输出底色、法线、自发光和可选材质标记。[渲染流程](../../packages/plugin-pixel-world/src/world.ts)保存深度，按逻辑像素格绘制，执行全屏光照、光束和最近邻呈现。[全屏光照着色器](../../packages/plugin-pixel-world/src/lighting.ts)对日照、天光和每盏局部灯分别用 `cut()` 分档，再叠色，周围四格的深度和法线参与轮廓判断。不同光源的分档边界可能在同一表面上交错，形成狭窄色条。这个解释需要和底色纹理、几何剪影的影响分开测。

第十一批在部分材质内合并近似底色，第十二批依赖部件分色，第十四批在单格内汇总子采样光照并试过最终色板，晴日整帧从 80,678 色减到 166 色，用户仍觉得不够规整。第十六批共享部分植被组的明暗。下一次要隔离的变量是**跨相邻逻辑像素，怎样共同决定连续受光区域的明暗档位**。继续增加对象专用分支、在成图上压色和单改分辨率都不能回答它。

**第十九批分层初测**　用同一池塘和 F72 相机，取每格显示亮度 `0.2126R+0.7152G+0.0722B`。横向或纵向两侧都比中心亮超过 24 级，或都暗超过 24 级，计一次，去掉边框。晴日底色 8,690 格，连续受光 15,895 格，换回逐光分档 15,763 格。雨夜依次为 8,843、17,062、17,149 格。两种受光均保留原材质响应、折角亮边和近接压暗，未合成外轮廓、光晕、雾与光束。分档后的窄亮暗纹中，晴日 12,541 格、雨夜 13,869 格同时命中深度边、折角或近接掩膜。真实的细线和高光也计入，重合不能证明因果。逐光分档没有造成之前猜测的大幅净增。因此保留合光对照，重点增加定向保边采样和整景边线对照，不继续只调灯光阈值。

**原验证设计**　沿用 WebGL 2 延迟着色。普通材质只需常规表面输入，未标记材质也参加。着色器不读取模型名称、资产类别、场景坐标特例、手工分组或预画轮廓。保留原有真实可见面、深度和拾取。

1. **先求连续光照。** 在现有分档之前保存太阳、天光与局部灯合成的漫反射光，保留冷暖比例，底色和自发光分开。用同一套风格色阶把连续亮度映射到相邻两档。光晕、雾和光束另行合成，单独观察它们是否重新引入碎色。
2. **让邻格参与选档。** 对每格比较向上和向下两种取舍，代价由偏离原亮度的误差及与相邻格分档不一致的代价组成。按深度重建邻点，结合偏离当前切平面的距离、法线夹角、底色差和连续光照梯度决定权重。平坦面上接近阈值的格子倾向连成片。遮挡、折角、材质断开和强光影边界截断传播。先用两张缓冲交替做有限次局部更新，记录每步成本和是否出现交替跳色。无需每帧回读整张图，也不假设局部迭代能求全局最优。
3. **同时检查边与运动。** 第一轮固定原有轮廓，以免把改线收益归给光照。若碎线在无光底色或深度图中已经出现，转向全屏覆盖采样和边缘归属，按深度断层与边缘方向决定台阶、线宽和单侧落线。若问题只在运动中出现，单独验证重投影下的选档稳定性。新显露区域、光源突变和缺少可靠运动信息的表面不沿用旧档，防止拖影。禁止靠抹掉细轮廓取得更低的跳变数。

**同帧对照与停止条件**　保留第十二批高清原图用于美术比较。技术对照从同一套 Pixel World 通用输入出发，关闭对象专用重绘，固定模型、镜头、网格、底色、光源和轮廓。依次比较现有分光源分档、合光后逐格分档、合光后邻格共同选档。后两者共用色阶。保留无光底色、连续受光、档位、边缘和最终整帧，找出碎点、短线和窄色带最先出现的位置。

先看晴日和雨夜全景，再看缓慢转镜、回位、举灯扫过、熄灯和遮挡再显露。冻结同一套着色器和参数，用未参与调校、以建筑和硬表面为主的整景复测，不为该景补模型规则。检查大块明暗能否连贯、主体与背景能否分开、细线和接触影能否保留、运动时是否跳色或拖尾，另记 GPU 用时与缓冲成本。只有局部放大有变化、整景变平、第二景需专门重调或运动恶化，都不能据此推广。若碎片主要在几何或底色阶段产生，停止迭代光照参数。像素总色数、孤立格数只能辅助定位。

**实际实现**　[独立实验](../../experiments/moon-sun/nineteenth/)只在打包时替换全屏着色步骤。没有修改框架、布景、模型或之前的实验。池塘初测后锁定着色管线和参数，摘要 `6bcf0ab9cccb24a0889f13ae9b1fbb4fdbcda6f77c686280042ec2f11e920a8c`。山道首次运行前即在验收入口校验摘要，覆盖实验着色源码、设置和接入文件，未覆盖框架依赖或相机脚本。两景没有各自的着色参数表。

- 原版保留框架光照。合光分档和邻格选档共用原轮廓、同一连续受光结果及 OKLab 亮度 0 至 15 档。连续受光图已乘底色，含原材质响应、近接和折角。自发光按原权重回填，光晕、空气透视与光束放到最后。分层页可看底色、深度、法线、连续受光、原版分档表面、深度边与折角、分档表面、边线强度。
- 邻格选档按深度重建两点，以切平面偏离、法线差、底色、发光和光照差限制四邻影响。对亮度上下档比较量化误差与相邻不一致代价。两次交替更新棋盘的奇偶格。综合版另加沿等亮线的四扇区低方差采样、色度分档和冷暖对比。轮廓在近侧沿切线检查支撑，缩减孤立短线，长边允许向内加一格。保留原来的几何覆盖与深度，无法修复光栅化时已经缺失的细节。
- 暂停拖镜时重投影上一帧的档位，只对临界格生效，拒绝深度、法线、颜色不符和明显发光表面。播放时间、像素密度或昼夜变化会失效，不混合上一帧颜色。松手后从当前输入重画，消除回位路径差异。没有运动向量，无法证明动态模型逐点稳定。

**整景结果**　[原始量测与定义](../../test-results/pixel-environment/nineteenth/metrics.json)。以下为 Edge、F72、1440 × 810 原图。箭头从原版到综合版。这里统一使用 Pillow 的 8 位灰度，与初测的加权亮度及单格判据分开。孤格需相对上下左右同时亮或暗超过 24，窄条宽 1 至 3 格、两端反向跳变都超过 24，横竖独立计数。平区为完整 5 × 5 窗口内灰度极差不超过 8。细线、反光和接触影也会被计入，三项均不能单独作为美术评分。

| 场景 | 孤格 | 窄条 | 窄条变化 | 平区占比 |
| --- | ---: | ---: | ---: | ---: |
| 池塘晴日 | 3,843 → 3,323 | 52,149 → 47,579 | −8.8% | 40.11% → 39.95% |
| 池塘雨夜 | 2,857 → 2,969 | 36,609 → 36,720 | +0.3% | 44.34% → 43.57% |
| 山道晴日 | 2,447 → 2,284 | 38,845 → 34,012 | −12.4% | 35.82% → 37.96% |
| 山道入夜 | 1,243 → 1,013 | 21,276 → 16,575 | −22.1% | 52.22% → 53.22% |

**最有用的分离结果**　池塘晴日成图的 47,579 条中，按同起点、方向和宽度首次过阈，底色 11,295、连续受光 14,322、过滤分档 1,299、最终合成 20,663。最后一组有 14,236 条与轮廓重合，最后一步也包含光晕、雾等，不能全部归因于轮廓。山道晴日有 17,695 条在连续受光时就已出现。仅把合光逐格改为邻格选档，晴日池塘窄条 50,879 → 50,951、山道 37,217 → 36,936。单靠选档的作用有限。

用同一综合版逐项关闭开关复核。关闭连续轮廓后，晴日池塘窄条回升至 50,866、山道至 36,701。关闭定向保边后，两景平区占比分别降至 38.15% 和 34.17%。关闭色度和冷暖调整后反而只剩 47,035 和 33,052 条。原尺可见池塘灯罩、剑刃、窗格、风帆、灯脚暗部仍可辨，山道草地部分高光过亮，屋顶仍有碎斑，雨夜池边碎线未消失。不能将整套组合的结果都记在邻格选档上。

**动态复核**　固定 F72，晴日偏航每步增加 0.007 弧度，正向八步。统计同屏同格连续两步灰度变化均大于 32 且方向相反的次数。池塘 199,746 → 199,869，山道 118,397 → 109,437。相对前七步大跳变的比例分别为 23.12% → 22.43%、19.36% → 19.49%。改用大于 16 后，两景次数均增加，池塘 391,649 → 498,791，山道 251,370 → 315,379。综合版关闭历史选档时大于 32 的次数为 200,055 和 109,216。历史影响小且方向不一。这是同屏位置的压力测试，未经运动补偿，混入视差、遮挡和细线移动。不能据此断言拖影消失或转镜改善。

两景原版、综合版和关闭历史的镜头都经历微转、大角度转出和回位，松手图与起始图完全相同。池塘雨夜另测大角度转过遮挡再回位，以及 F54、66、72、78、90、104 的提灯移动。各帧熄灯会改变画面，重新点亮均还原对应帧。池塘实测三档密度、四种天气、单灯、全灭、染色、亮度、点选、行走和挥剑。山道沿用晴日和入夜。两景均验证拖镜、缩放、播放、复位及 320、390 像素视口。窄屏属于桌面模拟，未测移动设备性能。

**成本与复现**　[Edge 验收及原始 GPU 样本](../../test-results/pixel-environment/nineteenth/verification.json)。RTX 5060 Ti，ANGLE D3D11，WebGL 2 计时查询，晴日 F72 每模式预热后交替顺序测六次。下表为触发一次整帧重绘的 GPU 中位毫秒数，不含显示器呈现，不能直接换算稳定帧率。综合版在原着色位置执行六次全屏绘制，含历史写入。十张 RGBA8 附件含守卫边共 46,836,160 字节，约 44.67 MiB，仅计算实验另分配的颜色附件，切回对照时保留供再次切换。

| 场景 | 原版 | 合光分档 | 邻格选档 | 综合版 |
| --- | ---: | ---: | ---: | ---: |
| 森林池塘 | 1.491 | 1.589 | 1.633 | 2.306 |
| 风车山道 | 1.220 | 1.381 | 1.439 | 1.765 |

执行 `node experiments/moon-sun/twelfth/build.mjs` 准备独立美术基准，已有时可跳过。`node experiments/moon-sun/nineteenth/review.mjs` 构建离线页面并从正常入口取证，`python experiments/moon-sun/nineteenth/measure.py` 用 Pillow 和 NumPy 生成统计与动图。输出在 `test-results/pixel-environment/nineteenth/`。池塘原版在晴日、雨夜均与独立页原版同帧一致。类型检查通过，实景和审片页的主题与交互审计各零问题。两张动图逐帧核对左右原图，四组阶段归因加总均与成图一致。

###### 表面归属、轮廓阶梯与运动连续性

**用户确认实施第二十批**　同格多表面怎样分配、连续斜线和曲线怎样形成规整台阶、镜头运动中怎样保住结构并减少反复跳动。沿用整景、自由转镜和高清目标，不增加按模型名或物件类别绘制的规则。独立入口 `experiments/moon-sun/twentieth/`。20-A 提取覆盖候选，20-B 结构选面，20-C 规整连续轮廓，20-D 跨帧跟踪，20-E 两景复测。保留原版、第十九批和第十二批池塘美术参考，不改默认渲染。

**为什么第十九批看起来变化小**　[实验入口](../../experiments/moon-sun/nineteenth/hook.mjs)在场景已经写入几何缓冲后接管光照。[轮廓](../../experiments/moon-sun/nineteenth/compose.ts)能加深或减弱已选表面内的一两格，[历史](../../experiments/moon-sun/nineteenth/history.ts)能影响临界明暗档。二者都无法把一格从背景重新分给前景。模型剪影、开口、交叠关系及大部分块面结构仍由原采样决定。窄条数可以因降低亮度反差而减少，不能据此判定几何边更规整。第十九批是整景着色试验，未验证整景形状重排的上限。

**对外部分析的复核**

- 有依据的部分。只有两格就不能在同一行放下三段独立的暗、亮、暗。仅凭几何和颜色无法唯一推断作者想留哪段。Pixel B 的[建筑选样](../../tools/asset-pipelines/pixel-b/paint.py#L86)按材质累计经部件权重和中心距离修正的可见样本票，再取完整样本。同一部件近深度的光照才一起汇总。[叶团](../../tools/asset-pipelines/pixel-b/environment/garden.py#L40)和[铺地](../../tools/asset-pipelines/pixel-b/environment/bridge_scene.py#L187)还各有构形规则。它能提供参考，不能从一幅桥头图推断通用着色器的上限。
- 需要修正的部分。外部分析把第十九批当成待做。实测池塘晴日连续受光 15,895 格、逐光分档 15,763 格命中初测的单格反差判据，无法把主因归给逐灯分档。色数对比只能否定少色就足够。99 与 24 格/米改变特征预算，场景、物件和投影也不同，不能据此推出必须降分辨率。固定 45°/30° 有利于地面主轴，不能整齐化任意朝向。普通直线即使斜率无理，也能让取整误差有界、长短步均匀分布。自由转镜会使离散结果换格，换格与反复闪动需要分开计量。局部单次着色的限制也不等于整个 GPU 渲染流程的限制。
- 不重复的工作。[第十二批](../../experiments/moon-sun/twelfth/coverage.ts)与[第十四批](../../experiments/moon-sun/fourteenth/coverage.ts)已有中心加四个子样本、部件权重与同面判定。[框架细节层](../../packages/plugin-pixel-world/src/detail.ts)能在局部对指定刚性网格按角色作 3 × 3 选样。[第十四批轮廓](../../experiments/moon-sun/fourteenth/stairs.ts)沿边各查五格，[第十五批](../../experiments/moon-sun/fifteenth/raster.ts)能依据预先提供的直线和弧段排步。缺口在于自动从整景生成可跨帧对应的边界，并在选面前让整段共同决策。

**建议的第一项验证**　先找出还有多少形状可以改变。用现有两景、同一相机和固定的着色设置，输出每格的可见表面候选及其覆盖分布，单独标出有竞争的格子。区分几何遮挡、同面材质分界与受光边。只允许从采到的候选中改选时，只有一个候选的格子无法换面。这是该采样条件下的改动范围上界，漏采细线仍需更密的离线参考检查。若主要碎形在单一表面内部，边缘工作只能改善剪影，需另查面内材质和明暗分区。先以无光、等色的面和轮廓看清变化，再看原尺完整着色，避免把换色当成换形。

**20-A 先导取证**　两景均先做覆盖诊断。发现光照法线有意随地面倾斜，会把同一张薄片内部误判成断面。改用投影位置的片元导数还原几何法线，保留原光照法线用于着色。晴日 F72 实时 3 × 3 子样本的几何竞争面积为池塘 125,310 格（10.74%）、山道 143,650 格（12.32%）。5 × 5 检出而 3 × 3 没检出的分别有 23,832 和 25,118 格，反向为 227 和 359 格。两组格点并不嵌套，密采样也可能漏细线。按现有可见候选重新选面，能动的主要是边界，不能期望大部分单一表面内部自动变形。两个场景均参与先导诊断，后续冻结同一算法复测，不把山道称为未见场景。

1. **同格归属。** 每条子采样射线先独立决定最近可见面，背景也参与。按稳定的实例与局部连续表面聚合，结合平面偏差与法线，避免把共材质的前后两层合在一起，也避免让同一平面上的三角剖分制造缝。以覆盖占比为基准，近似平票时看两侧是否延续成细线、是否会误封开口、是否有可靠的上一帧对应。相邻格联合选择可行的边界。禁止选中完全不可见的面。没有足够证据时回到覆盖基准，保留确定性平票规则。输出胜出样本的深度、法线、底色、发光和拾取身份，避免看得见灯却点到背景。此规则面向不透明和裁切表面，半透明效果单独合成。
2. **整段阶梯。** 在相同两侧表面的候选带内连接轮廓。先检测转角、交叉、遮挡、极值和曲率变号。直线按实际斜率均匀分配余数。横向十格、纵向四格可排成 `2、3、2、3`，不强迫所有边宽二高一。曲线只在弯向和主轴一致的段内抑制不必要的反折，两侧共同保护线宽、孔隙和端点。比较若干条可行路径的覆盖损失、轮廓偏差和断裂代价。短线和交叉处证据不足就保留原形。自然边的真实尖角应留下。若所有合法选法都无法改掉大形，是否允许超出原覆盖移动轮廓需要另行决定。
3. **跨帧连续。** 自第一项就保留面身份和连续投影位置。刚性边可借物体变换和原路径位置预测。曲面外轮廓随视点改变，要在当前可见边上重新匹配方向、位置与两侧表面，不能依赖不变的三角形编号。仅在当前候选近似等价时延续旧选择和台阶起点。遮挡、新显露、断开合并、切镜或缺少可信运动信息时使用当前帧。形变需上一帧顶点位置或可靠运动向量。保留停镜可重复性，同时测松手瞬间有没有整段跳回。禁止用旧 RGB 混色掩盖换格。

**验证与停止条件**　相同输入保留原版、第十九批、纯覆盖、覆盖加整段约束、再加历史五条对照。后三条共用子样本及着色设置。用窄杆、孔隙、斜线、弧和交叠遮挡作可判定样例，两景检验完整画面。固定参数后以另一场景复测。对照停镜、分数格平移、单向慢转、反向回位、局部运动、遮挡显露和点灯。按可匹配的边记录多余换面、断线、误封孔隙、偏离投影和延迟跟随，另报匹配覆盖率和失配区域。运动补偿后仍要检查同一结构，不因剔除轮廓得到好数字。若只在放大裁图中改善、靠丢细线减少跳变、拾取错位或明显拖尾，停止推广。GPU 时间、附件开销与正常观看是否可辨同时记录。尚未验证 WebGL 2 下整段求解成本，先以离线同输入对照判断收益，不预设每帧读回或切换后端。

**研究依据**　[Inglis 的矢量线像素化](https://src.acm.org/binaries/content/assets/src/2012/tiffany-inglis.pdf)讨论像素段斜率次序及曲率反折。[Coherent Stylized Silhouettes](https://gfx.cs.princeton.edu/pubs/Kalnins_2003_CSS/kalnins2003css.pdf)传播路径参数并在当前帧重新匹配剪影。[Active Strokes](https://gfx.cs.princeton.edu/pubs/Benard_2012_ASC/index.php)从散乱线样本连接和跟踪三维场景轮廓。它们分别支持上述子问题的研究价值，均未证明本工程能实时得到 Pixel B 的整景观感。

###### 第二十批实测与取舍

**范围**　[独立实验](../../experiments/moon-sun/twentieth/)只在打包时把选面插入几何和光照之间。两景沿用各自原有资产、动画、自由镜头、灯光和天气，通过相同的着色器和参数。第十二批高清池塘只作美术参照。原版、十九批综合、纯覆盖、结构选面、整段台阶、跨帧版分开显示。后四种共用十九批静态着色。原版与上批保留各自绘制流程，跨帧版不叠加十九批的明暗历史。未改动框架默认画法。

**选面和轮廓**　每格九个独立深度结果，按实例、投影位置和几何法线聚合，只保留覆盖最多的两片及中心样本的访问位置。同票优先中心，再按离中心距离和确定顺序取样。三面交界且无多数时保中心。只有一片表面的小缝或薄片才查两侧横截面和纵向、斜向支撑。初版会把 0.65 格和 1.2 格的杆身错认成背景缝，现要求外侧回到同一表面，并保护已占多数的窄结构。胜者的颜色、法线、深度、材质及可点选身份共同写回，未混合新旧颜色。

从有竞争的格沿两侧各走至多 24 格，检查两侧连续性并积分横截面覆盖。把可追踪段投影到正交的一次和二次基底，在斜率、弯曲、残差和偏移有限时用拟合位置决定取整。可用跨度至多 49 格。交点、换面和骤转会截断，不能据此推断任意长度全局最优。沿切面测试的容差也可能截短曲面轮廓。

**时间处理**　记录上一帧获选的身份、深度、法线、子格坐标和刚体变换。在当前帧的两个真实可见面上分别回投，检查上帧相邻关系、法线、切平面误差和相对位移。缺少可信形变信息的动态网格在时间推进时不沿用。早期逐格历史让扰动直线重新多出 2 个异常台阶，弧线从 165 增至 186。改为仅处理短于 9 格且覆盖为 5 对 4 的近似平票，不动已保护的薄结构和长段。第一轮实景仍发现延迟。平移一整格后，池塘有 2,232 处、山道有 2,567 处起始边界未到对应实例。为此改为按当前投影运动方向限制历史，只对逆向变动和极微小位移保留旧选择。停镜使用确定性当前解。

**受控试验**　[原始选择统计](../../test-results/pixel-environment/twentieth/fixture.json)与[对照图](../../test-results/pixel-environment/twentieth/fixture.png)。程序按射线解析生成已知深度、实例和边界，共用实景 GPU 选面、拟合与历史代码。每个宽度在 0 到 2 格再返回间隔 1/8 格采 33 帧，每帧观察 40 行。0.4 格的细杆和狭缝在纯覆盖下各缺 1,320 行，0.65 格分别缺 476、459 行。结构版均为 0，1.2 格基准也未断。0.4 格被画成一格宽，连续性以偏厚为代价。斜率 0.21 的直线原本就能排成四、五格步长。加 0.17 格正弦扰动，非四、五格的完整步从 174 降至 0。受扰圆弧由顶向外变长的异常步从 291 降至 165，仍有残留。相对受扰投影的最大误差由约半格增至 0.66 格。移动前板的测试同时检查遮住、露出及前板残留。短边相机在 ±0.035 格之间往复九帧，输入本身有微动，不能当作单向慢转。

**整景判断**　[实时页](../../test-results/pixel-environment/twentieth/index.html)按 C 在上一批和当前画法之间切换。[同帧审片](../../test-results/pixel-environment/twentieth/compare.html)默认比较十九批综合与本批，可按 F 切换，S 分屏，微转用方括号逐步查看，页末展开受控样例。两景均用 F72、1440 × 810，每景晴日和夜景各一组。[原始度量](../../test-results/pixel-environment/twentieth/metrics.json)。竞争格是九条射线至少见到两个表面的格子。成图差异是相对十九批任一 RGB 通道改变的格数，含选面影响到的相邻描边与光照。台阶改选是诊断图上最终由拟合改选的格数。窄条沿横纵分别数宽一到三格且两端反向灰差大于 24 的段，包含有用细节。

| 画面 | 竞争格占比 | 台阶改选 | 成图差异 | 灰度窄条，十九批 → 本批 | 强反差孤格，十九批 → 本批 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 池塘晴日 | 10.74% | 159 | 4,538（0.39%） | 47,579 → 47,165 | 3,323 → 3,218 |
| 池塘雨夜 | 11.33% | 188 | 5,043（0.43%） | 36,720 → 36,326 | 2,969 → 2,883 |
| 山道晴日 | 12.32% | 40 | 9,915（0.85%） | 34,012 → 33,055 | 2,284 → 2,017 |
| 山道入夜 | 12.32% | 40 | 8,196（0.70%） | 16,575 → 16,160 | 1,013 → 920 |

晴日原版的窄条内部，按面积去重后池塘 43.89%、山道 43.44% 与竞争格重合。过半条内像素不具备当前的换面条件，不能由此认定其余都来自照明。晴日仅按面积选面时窄条更少，池塘 46,907、山道 32,557，但受控细杆和狭缝也会消失。不能按窄条最少选优。原尺观察，人物、提灯、芦苇和风车窗格可读，屋顶碎斑、山道草地强光和池岸交叠碎边仍在。相对十九批整幅构形变化小，未取得用户观感认可。

**资源代价**　高清含守卫边为 1442 × 812。按每个颜色附件与深度各四字节估算，九采样四个颜色附件及深度、五个逻辑尺寸中间附件和选面额外通道合计约 231.15 MiB。再计保留的十九批着色与其对照历史附件约 275.82 MiB。未计原始场景、变换表、其他密度缓存和驱动开销，非实测显存峰值。5 × 5 密采样仅用于诊断，内存更高。

**移动时是否更稳**　[实例追踪与时序统计](../../test-results/pixel-environment/twentieth/motion.json)。受控短边九帧中相邻两步换面又换回 56 → 7 次，不能直接外推到任意转镜。受控前板每个宽度有 32 处从完全被挡变为完全显露，未见残留前板，确定为单一底面的新显露格未见选错。整景另外用两种运动检验。

- **已知平移。** 锁定 F72，相机每步向右移动 1/8 格共八步，投影整体左移一格。追踪首帧逐行的每条实例交界 A|B，期望 B 穿过 A 所在格，把过程中相邻两步出现 B→A 计为反走。保留单格、交叉和第三实例经过的情况。相同实例内部折面不在此统计内。表中箭头为无历史的整段版 → 跨帧版。

| 场景 | 追踪边界 | 反走次数 | 平移结束仍未到 B | 松手后仍未到 B | 松手发生实例变化的格数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 45,031 | 225 → 198 | 16 → 20 | 16 → 16 | 0 → 15 |
| 山道 | 59,423 | 1,152 → 1,088 | 2 → 6 | 2 → 2 | 0 → 29 |

- **自由微转。** 锁定 F72，每步偏航 0.007 弧度共八步。竞争格中双侧几何匹配占比的逐帧均值为池塘 49.64%、山道 38.15%，包含匹配后保留当前选择的格子。挥剑机位推进一帧仅 35.84%、9.84%，形变和遮挡依然限制可用历史。逐个屏幕位置看连续两步灰差均大于 32 且反向的次数，整段版 → 跨帧版为池塘 198,972 → 199,372、山道 107,684 → 107,811。改用 16 仍小幅增加。第八步松手时，池塘 2,628 格、山道 2,800 格 RGB 改变，灰差超过 24 的分别为 719、336 格。松手后与同机位无历史图完全相同，反向回位及大角度遮挡再回位后也还原。屏幕固定格统计混有真实移动和视差，不能证明转镜时更稳。即使精确回位，也不能宣称松手无跳动。

**运行时间**　[池塘样本](../../test-results/pixel-environment/twentieth/pond-verification.json)和[山道样本](../../test-results/pixel-environment/twentieth/mill-verification.json)。Edge，RTX 5060 Ti，ANGLE D3D11，`EXT_disjoint_timer_query_webgl2`。晴日预热后交替正反顺序各模式测六次，转镜另测连续八步并核对末帧和普通拖动一致。单位为一次重绘的 GPU 毫秒中位数，不含显示器呈现，未测手机性能。

| 场景 | 原版 | 十九批 | 纯覆盖 | 结构选面 | 整段台阶 | 跨帧版静止 | 微转整段版 | 微转跨帧版 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 1.363 | 1.917 | 4.474 | 4.545 | 5.414 | 5.478 | 5.137 | 5.162 |
| 山道 | 1.157 | 1.660 | 3.833 | 3.742 | 4.801 | 4.728 | 4.676 | 4.835 |

**验证与复现**　[离线包](../../test-results/pixel-environment/pixel-world-20.zip)解压后打开 `index.html` 或 `compare.html`。[池塘](../../test-results/pixel-environment/twentieth/pond-turn.webp)与[山道](../../test-results/pixel-environment/twentieth/mill-turn.webp)动图左原版右本批，八步后倒放。逐帧核对左右原图。晴日与夜景原版和上批综合图同独立十九批对应帧逐像素一致。实测两景自由旋转、滚轮、播放、挥剑及回位，池塘另测三档密度、四种天气、自由行走、熄灯、调色、亮度及直接点选西岸灯。F66、72、78、90、104 五帧的提灯关闭后画面分别改变，再开均与停镜图一致。连续切动作时曾截到上一个运动结果，最终采集分别保留运动帧和停镜帧，在 GPU 完成且浏览器呈现后取图。实景与审片交互、320 和 390 像素宽视口、两页主题审计通过。未做人类盲测。

在仓库根目录执行 `npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`。`node experiments/moon-sun/twentieth/trial.mjs` 构建独立页并输出受控几何数据，`python experiments/moon-sun/twentieth/fixture.py` 评分。`node experiments/moon-sun/twentieth/review.mjs` 构建并采集两景，`python experiments/moon-sun/twentieth/measure.py` 输出画面统计和动图，`python experiments/moon-sun/twentieth/motion.py` 复核同帧、动图和实例运动。依赖此前保存的十二批独立页和十九批基准 PNG。复验本次发布的原始离线页可保留包内 `fixture-input.json`，执行 `node experiments/moon-sun/twentieth/review.mjs --frozen`，按页面摘要校验。框架同期接入画法配置，已另用当时的新源码构建和检查两景四种模式，重绘后的晴日 F72 与本次对应图一致，未改并行框架代码。

**决定与下一步**　按整景收益和成本停止推广，保留为独立研究页。细杆与开口的连续性、有限轮廓的台阶规律、已知平移的反走均有可复核改善。九采样主要成本发生在选面之前，真实转镜的稳定收益仍不足。下一项建议先对固定同一表面内部的材质色块、光照块和描边分别统计，再试整片连通区的分组与跨帧对应，继续保留高清和自由镜头。是否允许超出实采候选改变轮廓尚未决定，本批未做，未启动下一批。

###### 第二十一批面内像素簇

**用户确认实施。** 在同一表面内生成连续色块，规整明暗及材质边界，跟踪运动中的色块。沿用高清 1440 × 810、自由转镜、缩放、点灯、天气和角色运动，池塘和风车山道共用参数。独立目录 `experiments/moon-sun/twenty-first/`。以第二十批作为几何与着色对照，不改框架默认或作品资产。

**判断方法。** 上批发现过半窄条内部格没有采到竞争面，但相邻格仍可能落在其他实例或折面。这次逐段要求条内和两端全部几何连通，再区分底色已有、受光后出现、与描边重合及其他成分。先确认面内能改到的范围，再试区域颜色分组、边界处理和运动回投。保留各阶段同帧对照，成图变化量与实际细节改善分开记录。不能用跨面串色、吞掉细线、降低逻辑分辨率或上一帧残影换取小色块减少。

**先导试验，未采用。** 直接取局部连通多数色，保护自发光分量超过 0.05 的区域。池塘晴日成图中，面积 1–4 格的小块从 57,352 降到 49,223，但沿行列完整连通、灰差大于 24 的窄条从 5,344 增到 5,452。山道也从 6,081 增至 6,120。单独优化小块总数会在区域内部引入新的短边。改为约束相邻边长和色块接触，保留直线和斜线；低强度自发光混合的表面也应参与测量，强发光体继续隔离。先导与后续的有效区域不同，分别对照各自的上一批基准。

**跨帧先导，未采用。** 仅排除逆着位移的候选，仍允许横移时上下相邻色阶延长旧块。相机右移一格分八步，池塘晴日初始 63,407 处同面色阶分界，反走次数从 6,714 降至 4,794，但八步后还没到目标色的边界从 913 增至 5,420。山道从 1,717 增至 9,330。这是拖住边界造成的假改善。改用回投点距最近格心的剩余位移，并检查前后两帧沿运动方向的支撑和当前反侧的颜色。

**第二十一批实测与取舍。** [池塘实景](../../test-results/pixel-environment/twenty-first/index.html) · [风车山道](../../test-results/pixel-environment/twenty-first/index.html?scene=mill) · [同帧与微转](../../test-results/pixel-environment/twenty-first/compare.html) · [离线包](../../test-results/pixel-environment/pixel-world-21.zip)。上一批和本批在同一位置的原始像素见[局部图](../../test-results/pixel-environment/twenty-first/detail.png)，左二十批，右二十一批。上行山道晴日左上角 (624,672)，下行池塘雨夜 (335,216)，各取 160 × 100 格，最近邻放大三倍。选取变化集中的区域，整幅差异小于这些局部。

**实现范围。** 两景同一参数，沿用第二十批 3 × 3 选面与几何历史。保留第十九批连续合光和调色板，在合光分级之后、轮廓、发光、雾及光束之前重选现有色阶。`previous` 为二十批，`groups` 加分组，`clean` 再规整边界，`stable` 在此基础上启用色阶历史。后两版停镜时逐通道完全一致。实景用 C 对照二十批，审片默认上批与跨帧，微转默认规整与跨帧。P 播放或暂停，原尺和两倍可同步平移。未改变场景资产、框架默认和旧批次。

- **表面与分组。** 利用获选子采样的位置重建几何。排除背景和发光分量大于 0.6 的格，要求相同实例、几何法线点积至少 0.94、三维间距至多 4 格、在两侧法线上的偏离至多 0.26 格。诊断红绿分别表示向右、向下连通，蓝为有效格。投票再检查材质标签、底色差、发光差与 OKLab 色阶距离。每行沿可通行的边左右各走最多四格，按同行最常见色阶的实际支持数，向上下各最多四行汇总。只选已有色阶，检查近邻接触、局部周长和直斜线，限制强反差改色。属于有限邻域近似，无全图唯一色块编号。伪色区分实例和色阶，可重复使用。
- **边界。** 用两侧各三格的双色交界支撑纠正突起和反折，遇到断面、第三色或支撑不足时停止。能处理同一材质内的纹理色阶、阴影和明暗交界。硬材质标签、过大的底色差或不同实例不允许互相借色。没有改写几何轮廓。
- **运动。** 在覆盖旧几何之前，把当前获选表面经实例矩阵投回前帧。检查实例、法线、深度、位移和前帧相邻同色支撑。仅当当前边界沿回投剩余位移方向也有同一候选、反侧仍支持当前色、邻域有共同历史且色阶代价足够小时改选。历史只读前一帧未跟踪的规整结果，不累积 RGB。大转角、缩放、时间跳变、日光或风力切换不沿用，发生形变的对象在时间推进时拒绝刚体回投。停止后重新计算。这里跟踪的是投影后局部色块的对应关系，未建立可跨遮挡持续存在的对象编号。

**面内碎条的范围。** [测量与口径](../../test-results/pixel-environment/twenty-first/metrics.json)。F72 行列分别计宽 1–3 格、两端反向跳变均大于指定灰差、内部不越阈的条。每条都要通过内部及两端的全部同面连接。对上一批严格面内窄条，按同起点、长度、方向依次检索底色、连续合光和描边强度图，不要求亮暗极性相同。首次重合只作线索，不能证明某层造成该条。其余包含量化、混合和未能单独解释的成分。

| 二十批 · 灰差 >24 | 全屏条数 | 严格面内 | 占全屏条数 | 底色重合 | 合光重合 | 描边重合 | 其余 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘晴日 | 47,165 | 5,462 | 11.58% | 16 | 2,813 | 2,069 | 564 |
| 池塘雨夜 | 36,326 | 5,688 | 15.66% | 14 | 4,320 | 757 | 597 |
| 山道晴日 | 33,055 | 6,235 | 18.86% | 11 | 5,653 | 221 | 350 |
| 山道入夜 | 16,160 | 3,186 | 19.72% | 9 | 2,821 | 129 | 227 |

上批数的是条内部的格子是否有几何竞争，本表数的是整条是否连两端同面。两种分母不能相减。晴日面内强窄条与无光底色直接重合的极少，简单整理材质贴图的覆盖面有限。未通过严格条件的部分还包括折面、细节、强发光和真实遮挡，不能统称为几何噪声。

**成图变化。** 由二十批到本批停镜。1–4 格小块按同面四邻 RGB 各通道差至多 8 的连通块计数。反折取十二条邻边都连通的 3 × 3 窗口，统计连续三行或三列同极性强边回折一格的情况。最后一列为同面右、下邻对灰差绝对值之和的净损失，含正常纹理。四组图排除区的 RGB 改动均为零。

| 条件 | 全图变色 | 面内小块 | 面内窄条 >12 | 面内反折 >12 | 面内窄条 >24 | 面内对比净损失 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘晴日 | 1.40% | 58,626 → 53,655 | 14,539 → 13,125 | 619 → 574 | 5,462 → 5,451 | 3.40% |
| 池塘雨夜 | 1.35% | 49,420 → 44,954 | 15,341 → 12,250 | 1,081 → 577 | 5,688 → 5,002 | 5.58% |
| 山道晴日 | 2.15% | 69,926 → 64,636 | 19,738 → 16,814 | 759 → 673 | 6,235 → 6,123 | 4.09% |
| 山道入夜 | 1.31% | 45,051 → 42,612 | 12,286 → 9,898 | 555 → 485 | 3,186 → 2,953 | 4.85% |

分组本身会增加局部反折。晴日灰差 >12 的池塘和山道面内反折在分组后分别为 802 和 1,334，加入边界规整才低于基准。晴日池塘全屏灰差 >24 的窄条反而从 47,165 增至 47,235，面内强反折也从 185 增至 190。原尺下主角、建筑和大明暗关系很接近，放大可见草地、石阶一些小色斑合并，也有纹理和高光减弱。没有盲测或用户审美验收。

**受控反例。** [WebGL 实测](../../test-results/pixel-environment/twenty-first/fixture.json)。单一平面分别只变明度、只变色度。各扫八个相位，斜率 1/4，测试干净斜线与叠加振幅 0.93 格扰动的斜线。两组均得到同一结果，逆向台阶 477 → 7 → 0，偏离干净参考的格数 876 → 241 → 241，分别为输入、分组和规整。干净线、单格直线与缝、斜线内部和不同实例的窄嵌条未改色。两组各 512 个同面孤点全部消失。设计刻意留下的单格点缀也可能被删，不能把小块越少当作越好。

**运动。** [逐步数据](../../test-results/pixel-environment/twenty-first/motion.json) · [池塘微转](../../test-results/pixel-environment/twenty-first/pond-turn.webp) · [山道微转](../../test-results/pixel-environment/twenty-first/mill-turn.webp)。无损动图左二十批右本批，0–8 步后倒放。下表单独隔离色阶跟踪，箭头为 `clean` → `stable`，几何历史两侧都开启。晴日锁定 F72，右移相机八次，每次 1/8 格。只取首帧同面水平相邻的异色阶 A|B，B 应向左经过 A，反走为相邻两步 B→A。保留第三色经过。松手变化另数全屏描边前色阶。

| 场景 | 追踪边界 | 反走次数 | 第八步未到 B | 松手后未到 B | 松手变化格数 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 63,386 | 6,712 → 5,055 | 922 → 878 | 917 → 917 | 26 → 1,300 |
| 山道 | 94,204 | 11,566 → 8,480 | 1,718 → 1,645 | 1,703 → 1,703 | 70 → 2,413 |

微转每步偏航 0.007 弧度。可处理格中匹配比例逐帧平均为池塘 89.49%、山道 88.59%，挥剑推进一帧为 70.36%、69.14%，包括匹配但未改选。固定屏幕格连续两步灰差 >16 且反向，二十批 → 规整 → 跟踪分别为池塘 497,542 → 483,816 → 482,790，山道 312,472 → 301,673 → 299,513。改为 >32，池塘 199,372 → 199,481 → 199,419，山道 107,811 → 107,577 → 107,576。与视差、遮挡和真实运动混在一起，不能证明自由转镜普遍更稳。微转第八步松手时，规整 → 跟踪的 RGB 改动格数为池塘 2,675 → 5,391，山道 2,843 → 7,797，其中灰差 >24 为 718 → 738、337 → 359。两版松手后逐像素相同。历史有明确的重新归位成本。

**成本与验证。** [池塘计时](../../test-results/pixel-environment/twenty-first/pond-verification.json) · [山道计时](../../test-results/pixel-environment/twenty-first/mill-verification.json) · [审片检查](../../test-results/pixel-environment/twenty-first/gallery-verification.json)。Edge WebGL 2，RTX 5060 Ti，ANGLE D3D11，1440 × 810。`EXT_disjoint_timer_query_webgl2` 单次重绘毫秒中位数，静止预热后正反顺序交替六次，转镜另测八步，计时末帧与手动拖动一致。受采样波动影响，不能据微小反序判断哪一步加速。五张含守卫格 RGBA8 缓冲估算再加 22.33 MiB，另有上批约 231 MiB 选面及原着色缓冲。未测手机性能。

| 场景 | 原版 | 二十批 | 分组 | 规整 | 跨帧静止 | 微转二十批 | 微转规整 | 微转跨帧 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 1.255 | 5.681 | 5.647 | 6.220 | 6.264 | 5.190 | 5.937 | 5.506 |
| 山道 | 1.075 | 4.925 | 5.398 | 5.701 | 5.784 | 4.972 | 5.657 | 5.711 |

两景日夜原版及上批版与独立二十批相同图逐像素一致。实测转镜、反向、大角度遮挡再回位、缩放、动作、播放、暂停和切景。池塘另测天气、行走、挥剑、三档分辨率、单灯拾取、总开关、滤色和亮度。提灯 F66、72、78、90、104 五帧重新点亮后与停镜原图逐像素一致。两页各七个主题审计状态通过，另测 320、390 像素宽视口、分屏、同步放大、逐步对齐和自动回放。离线包 255 文件通过 CRC 和逐文件比对，含实景、审片、两景 PNG、无损动图和测量结果，解压后直接打开 `index.html` 或 `compare.html`。

复现从仓库根目录运行 `npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`。在 `experiments/moon-sun/twenty-first/` 下执行 `node trial.mjs`、`node review.mjs`、`python -B measure.py`、`python -B motion.py`。需要已保存的二十批日夜原图和其中的十二批参照。`node review.mjs --frozen` 可重新采集已打包实景。当前 `index.html` SHA-256 为 `a25aaa57caa7aa6ca49518d15cb0025b74a2a388fef03362699d2778b7b870ec`。

**决定和下一步。** 保留为独立研究页，不接入框架默认。面内中等反差碎条和平移反走有收益，正常尺寸的整景差异依然小，强反差窄条多数不满足同面条件。下一步建议先把剩余强边按真实物体遮挡、同实例折面、内外描边与光照交界分开，原尺检查哪些短边影响主体可读性。只有能保住细线和真实纹理时，再试在着色前合并连续的明暗分区。未决定允许跨实例改形，未启动下一批。

###### 第二十二批跨面强边与明暗分区

**用户确认实施。** 继续做整景通用底层算法，保留两景、1440 × 810、自由视角、缩放、日夜、天气、点灯及动作。第二十一批综合版为同机位对照。独立目录 `experiments/moon-sun/twenty-second/`。不改作品素材、旧批实验或框架默认。不按树、建筑或角色名称写规则，不允许跨实例改写几何归属。

**先定作用范围。** 上批严格面内的强反差窄条只占晴日总条数的 11.58% 和 18.86%。先给每对相邻像素记录实例、几何连续性及深度断差，区分同面、折面、近接、遮挡候选和背景。再分别关掉最终描边、接触与折痕、主光投影和局部灯光，核对原有强边、碎条哪些消失、哪些新增。几何和着色证据允许重叠，近接不等于同一物体。按实际覆盖率选择明暗分区和跨面处理方式，分别验证是否牺牲长边、单格结构、亮点和运动稳定。

**先导结果与选路。** 四种单独关项均用真实渲染重新合成，核对两景晴日和夜景的框架原版、第二十一批综合版均与独立原图逐像素一致。晴日池塘 47,235 条强窄条中，20,986 条穿过不同实例且有视深断差，关描边后该组有 61.8% 不再以原位置、宽度和极性出现。山道 32,888 条中同类为 19,376 条，其中关描边影响 43.0%，关主光投影影响 41.7%。山道仅同一连续面的一组 6,123 条中，有 93.2% 对主光投影敏感。关投影同时让池塘增加 16,689 条、消失 11,755 条，不能用全局减光取代明暗组织。池塘雨夜同实例近折面有 67.5% 对接触和折痕项敏感。

据此在材质计算前先组织主光可见区，再独立试跨面接缝处的描边及接触关系。保留局部灯、投影、深度和轮廓，不把跨实例色彩平均混在一起。分别对比只改光、只改接缝和两者合用。长边保留和局部纹理损失与碎条变化同时检查。

**首轮取舍。** 在光源视角直接利用投影深度图、接收面朝向和相对格点支撑，先确定明暗，再计算材质响应。首版综合处理的晴日池塘、山道强窄条分别从 47,235、32,888 降至 41,178、28,314，但旧长边原位连续保留率只有 86.88%、82.05%。接缝图还把连续斜坡的大块区域标成接触项。仅凭相邻视深差不足以区分斜坡和接缝。剔除同一连续面，并提高长轮廓的保护权重，复测净损益。不能用成图变化面积选优。

剔除连续斜面后，山道晴日变色面积从 19.19% 降至 5.56%，长边原位保留从 82.05% 升至 85.33%，强窄条 28,690。两景晴日微转灰差 >32 的反向跳变次数均下降。但单格投影在台阶转折处两侧支撑未必正好相对，异色短轮廓也可能被弱化。继续保护跨过中心的斜向支撑、强色差与强发光邻面，另用独立图案核对。

**交付与判断。** [森林池塘](../../test-results/pixel-environment/twenty-second/index.html) · [风车山道](../../test-results/pixel-environment/twenty-second/index.html?scene=mill) · [同帧审片](../../test-results/pixel-environment/twenty-second/compare.html) · [局部三倍图](../../test-results/pixel-environment/twenty-second/detail.png) · [离线包](../../test-results/pixel-environment/pixel-world-22.zip)。实景按 C 在第二十一批和当前画法间切换，1–5 选原版、上批、只调整明暗、只处理跨面、综合。审片可分屏、定位、同步放大和逐步回放。池塘另附第十二批高清独立参照。正常尺寸下，人物、建筑、轮廓层次和大块亮暗仍很接近。局部草地的点状投影减少，部分石缝、高光及小叶片也变淡。仍有密集的锯齿和碎色。保留独立研究，不替换默认渲染。未做盲测，未获用户审美确认。

**最终算法。** 两景相同参数。保留原有几何采样、历史匹配和色阶分组。明暗处理在材质响应之前，接缝分别作用于连续光照和最终描边。只读周边几何，不转移其他实例的颜色、深度或归属。

- [主光分区](../../experiments/moon-sun/twenty-second/zones.ts)用受光面的平面斜率换算 5 × 5 投影深度图中各点的接收深度。中心在内圈属少数且外圈也不同意，或内圈有至少七格不同意时，才翻转可见性。沿任一轴两侧都有同类支撑就保留，允许细影拐一格。低入射角、背光与强发光沿用单次投影。这个范围只处理局部主光边界，不重画大块光型，也不改局部灯的分布。
- [相邻关系](../../experiments/moon-sun/twenty-second/geometry.ts)用实例、法线、重建后的空间距离及离面距离区分连续面、折面与深度跳变。[跨面衔接](../../experiments/moon-sun/twenty-second/seams.ts)沿近侧轮廓双向各找最多四格，允许一格台阶。在近色、缺少支撑的短边减轻重复描边，浅接缝适当减弱接触暗色和折痕。底色差大或强发光的交界保留，单格细杆和长边保护外侧描边。内侧第二道线、相邻接触项和后续分组仍可变化。
- [九种诊断](../../experiments/moon-sun/twenty-second/pipeline.ts)包括底色、几何、四种单独关项、投影分区、接缝和改动。改动图显示着色决策，含随后量化成同色的格。最终 RGB 差异另从截图计算。

**静帧。** [全屏指标](../../test-results/pixel-environment/twenty-second/metrics.json) · [几何分组和关项对照](../../test-results/pixel-environment/twenty-second/survey.json)。F72，1440 × 810。灰度为 Pillow L。窄条宽 1–3 格，两侧灰差 >24 且方向相反，内部相邻灰差 ≤24。按行、列分别计，含真实纹理。变色指任一 RGB 通道改变。长边要求同极性的强边邻对连续至少八行或列，每步允许一格横移。原位保留先取同位置、同极性且仍超阈的交集，再找长边，轻微挪动或一处变淡也能切断整段。净对比损失为全图水平、垂直邻对绝对灰差总和的降幅。

| 场景 | 上批强窄条 | 只改明暗 | 只改接缝 | 综合 | 减少 | 变色 | 长边原位保留 | 净对比损失 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘晴日 | 47,235 | 45,968 | 44,840 | 43,585 | 7.73% | 3.08% | 92.41% | 3.19% |
| 池塘雨夜 | 35,595 | 33,876 | 31,154 | 29,422 | 17.34% | 3.49% | 86.24% | 5.89% |
| 山道晴日 | 32,888 | 30,284 | 32,148 | 29,542 | 10.17% | 5.02% | 87.76% | 4.37% |
| 山道入夜 | 15,872 | 14,791 | 14,702 | 13,622 | 14.18% | 4.24% | 87.63% | 4.63% |

**收益集中在哪里。** 所有宽度按所跨相邻关系中优先级最高的一类唯一归组，异实例且有深度跳变的组优先于近接、同实例和同面。综合版池塘晴日少了 6,505 条旧窄条，也出现 2,855 条新窄条。净减少的 3,650 条中，同实例近折面贡献 1,566，连续面贡献 1,049，异实例深度跳变贡献 673。山道晴日连续面净少 1,703 条，异实例近接反增 158 条。异实例深度跳变组两景晴日仅从 20,986 降至 20,313 和 19,376 降至 18,481，降幅 3.21% 和 4.62%。直接关闭描边会影响很多边，本批能安全减弱的范围小得多。灰差 >12 和 >24 下，逐类旧数减消失加新增均与独立全屏计数相符。

**细节反例。** [WebGL 受控图](../../test-results/pixel-environment/twenty-second/fixture.json)用同一着色器独立检查明暗和权重。光暗互换各扫八个相位，扰动斜边偏离理想边界的格数各从 591 降至 278。干净半平面、单格直线与缝、台阶折线、斜线内部、强发光点均无翻转。平面和每格视深变化 3.125 格的斜面上，孤点各 64 个都被消去，斜面内部的接缝权重未变。美术有意留下的孤立投影也可能丢失。近色短接缝选点的描边与接触权重为 15、77，满值 255。强色差与强发光对照均为 255、255，长线和单格杆为 255、77。实景强发光标记包含水面，不能等同灯具。池塘晴日、雨夜分别有 16、31 个标记格最终 RGB 变化，山道均为 0，四组均无标记格灰差 >24。

**运动。** [平移及松手记录](../../test-results/pixel-environment/twenty-second/motion.json) · [池塘无损微转](../../test-results/pixel-environment/twenty-second/pond-turn.webp) · [山道无损微转](../../test-results/pixel-environment/twenty-second/mill-turn.webp)。左上批、右本批。逐帧核对 0–8 再 7–1 共 16 帧，倒放不计统计。晴日冻结 F72，微转每步偏航 0.007 弧度，统计同一屏幕格连续两步都超阈且方向相反的次数。平移每步 1/8 格，共八步。首帧两版同时有同极性灰差 >24 的水平邻对 A|B，按各自灰度记录左格更接近 B 后又退回 A 侧的次数。与上批描边前的同面色阶跟踪口径不同。

| 场景 | 微转反向 >16 | 微转反向 >32 | 共同平移邻对 | 平移反走 | 其中退回灰差 >24 | 微转松手 RGB 改变 | 其中灰差 >24 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 482,790 → 460,278 | 199,419 → 185,806 | 66,084 | 1,772 → 1,907 | 829 → 727 | 5,391 → 5,414 | 738 → 702 |
| 山道 | 299,513 → 282,623 | 107,576 → 93,720 | 48,098 | 1,571 → 1,536 | 783 → 783 | 7,797 → 8,255 | 359 → 360 |

池塘平移反走总数增加，退回灰差 >12 的次数为 1,371 → 1,367，新增集中于小幅变化。松手后仍偏 A 的邻对为池塘 82 → 82、山道 99 → 98。反向拖回和大角度遮挡回位均与起点逐像素相同。微转包含视差、遮挡与真实运动，部分改善可能来自反差减弱，不能推断任意自由镜头更稳。

**成本与验收。** [池塘计时](../../test-results/pixel-environment/twenty-second/pond-verification.json) · [山道计时](../../test-results/pixel-environment/twenty-second/mill-verification.json) · [审片检查](../../test-results/pixel-environment/twenty-second/gallery-verification.json)。Edge WebGL 2，RTX 5060 Ti，ANGLE D3D11。`EXT_disjoint_timer_query_webgl2` 单次重绘毫秒中位数。静止预热后正反交替六轮，转镜另测八步。山道转镜计时较低，样本少且有波动，不据此判定加速。新增一张含守卫格的 RGBA8 纹理，4,683,616 字节，约 4.47 MiB。仍依赖此前约 231 MiB 的选面、22.33 MiB 的分组和原有着色缓冲。未测手机硬件。

| 场景 | 原版 | 二十一批 | 只改明暗 | 只改接缝 | 本批综合 | 转镜上批 | 转镜本批 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 1.750 | 5.859 | 6.139 | 6.264 | 6.296 | 5.671 | 6.088 |
| 山道 | 1.171 | 5.592 | 5.854 | 6.029 | 5.898 | 5.951 | 5.562 |

两景日夜原版和第二十一批综合与上批保存帧逐像素相同。验过拖动、反向、遮挡回位、缩放、动作、播放暂停、切景、C 切换及诊断恢复。池塘另验三档分辨率、天气、行走挥剑、灯具拾取、开关、滤色和增益，提灯 F66、72、78、90、104 复亮与停镜原图相同。两页分别通过七个主题审计状态，无违规。另验 320、390 像素宽视口、分屏、联动缩放与定位、前进和循环回放。离线包 226.4 MiB，含两页、243 张 PNG、两张无损 WebP 和七份 JSON，共 254 个文件，CRC 和逐文件 SHA-256 相符。解压后直接打开 `index.html` 或 `compare.html`。

复现从仓库根目录运行 `npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`。在 `experiments/moon-sun/twenty-second/` 依次执行 `node trial.mjs`、`node review.mjs`、`python -B measure.py`、`python -B motion.py`、`python -B survey.py`。依赖前两批保存的原图、NumPy 和支持动画 WebP 的 Pillow。`node review.mjs --frozen` 可重采已打包页面。本批 `index.html` SHA-256 为 `ef17d55d30f6c4b78b8cff00a568f8a8d4493dfd21af5ac44ecdf97a6c9ff5d2`。

**待决定。** 建议先在同一批微转帧中分辨能稳定追踪的遮挡轮廓与时隐时现的短边，再决定是否给连续轮廓统一安排线宽和断续。对照保留强结构线的版本，同时看原尺、平移小幅反走和长边损失。继续扩大局部消点范围可能进一步抹掉亮缝与纹理。未决定改变几何归属或进入下一批。

###### 第二十三批跨帧轮廓与明暗形状

**用户确认实施。** 沿用第二十二批综合版对照。先追踪跨帧轮廓，再根据稳定结构与短暂碎边的实测差异试验连续轮廓的线宽、台阶和断续，独立尝试改变明暗区边界形状。继续做整景通用算法，森林池塘与风车山道共用参数，保留高清 1440 × 810、自由转镜、角色动作、天气、调灯及缩放。独立 `experiments/moon-sun/twenty-third/`，不改旧批、游戏或框架默认。

**验收设计。** 近侧和远侧同时核对实例、位置、方向和深度，避免用同一屏幕格的明暗反转代替轮廓身份。只积累连续匹配时长，未匹配可能是遮挡或新出现，不能直接判为噪点。先用相同八步微转测覆盖，再比较只改轮廓、只改明暗、综合和关闭轮廓历史的综合版。保留长边、薄杆、窄缝和发光细节为反例。对照旧批独立原图，单列平移反走幅度、松手跳色、运动和 GPU 成本。

**先导结果。** 逐帧把当前可见近侧和远侧的实际采样点投到上一帧，核对两侧身份、朝向、法线和离面距离。每个方向最多记八帧。匹配时长与同一对实例的轮廓长度分开测，最长方向至少八格记长边。激活拖动后连续八步，每一步独立计当帧可见的近侧格。剔除两侧夹紧的细线和强发光保护格后，池塘长边、短边连续两次及以上匹配的比例为 77.34%、68.88%，山道为 67.33%、61.46%。短边也有大量稳定结构，不能按长度整组抹去。另保留不使用轮廓历史的综合版对照，检验历史实际带来的变化。

**第一轮取舍。** 以最长 15 格的跟踪段估计局部台阶，近侧内部减轻第二道线。以接收面外推 11 × 11 光源投影，检查实心区域与细线。初版山道晴日碎条从 29,542 降到 26,889，但长边原位保留只有 83.99%，描边诊断显示 95,598 格减弱、59 格增强，还出现整段斜坡。原因是没有记录轮廓的格并不都属于轮廓内侧。改为核对真实外侧边的方向、深度和相邻近侧身份才调整第二道线，并加强明暗边界中窄影和孔隙的保护。

**追踪反例。** 收紧内侧描边后，开启轮廓历史相对关闭时，山道微转灰差 >32 的反向变化反增 7 次，灰差 >16 反增 262 次。松手时全屏 RGB 变动 16,906 格，上批为 8,255。按失配程度普遍减淡短线会在松手时恢复很多本来稳定的线。取消普遍减淡，只让历史影响两侧都有支撑、局部出现方向反折的段，失配时避免把描边内移到新面。

**交付与结论。** [实时演示](../../test-results/pixel-environment/twenty-third/index.html) · [同帧审片](../../test-results/pixel-environment/twenty-third/compare.html) · [三倍局部](../../test-results/pixel-environment/twenty-third/detail.png) · [离线包](../../test-results/pixel-environment/pixel-world-23.zip) · [独立实现](../../experiments/moon-sun/twenty-third/)。原尺看，山道草地的投影较连贯，池畔芦苇间的重复暗线变轻，个别细亮缝也变淡。角色、风车和前景的整体轮廓接近上批。微转时主要改善来自当前帧的轮廓和明暗处理，历史单独带来的变化很少。保留对照入口供审片，未进入框架默认流程，未获人工美术验收。

**最终处理。** [追踪](../../experiments/moon-sun/twenty-third/tracking.ts) · [连续段](../../experiments/moon-sun/twenty-third/paths.ts) · [描边](../../experiments/moon-sun/twenty-third/ink.ts) · [明暗](../../experiments/moon-sun/twenty-third/shapes.ts)。同一对近远实例沿切向最多检查左右各七格，取最长段，等长时固定方向，避免历史改变方向。用两侧各三格估算台阶偏移，连续段有支撑且存在局部反折时，允许将一部分描边向近侧内移一格。运动中匹配不足三帧的双侧反折只减淡，不内移。历史不提供颜色，不改变几何归属。主光投影用接收面外推的 11 × 11 邻域判断明暗区域是否有足够支撑，约束窄线、亮缝和宽区。本批处理有界连续段和局部明暗区，未做跨整幅的轮廓拟合或连通域重绘。

**连续性。** [逐步计数](../../test-results/pixel-environment/twenty-third/paths.json) · [池塘第八步](../../test-results/pixel-environment/twenty-third/pond-sun-history-turn-8.png) · [山道第八步](../../test-results/pixel-environment/twenty-third/mill-sun-history-turn-8.png)。等长时固定方向后，每步只记当前可见格，八步相加。连续指至少连续匹配两次，首次指仅匹配到上一帧。诊断图分别用青、金、紫表示连续、首次和未匹配。未匹配可能来自正常遮挡变化。两景超过六成短边连续匹配，缺乏按短边长度统一淡出的依据。

| 场景与边型 | 连续 | 首次 | 未匹配 | 连续占比 |
| --- | ---: | ---: | ---: | ---: |
| 池塘长边 | 229,975 | 25,365 | 42,310 | 77.26% |
| 池塘短边 | 112,095 | 17,815 | 34,414 | 68.22% |
| 池塘细线和保护格 | 68,113 | 8,864 | 13,153 | 75.57% |
| 山道长边 | 249,212 | 36,271 | 84,944 | 67.28% |
| 山道短边 | 135,195 | 27,294 | 59,589 | 60.88% |
| 山道细线和保护格 | 66,922 | 9,673 | 18,116 | 70.66% |

**静帧。** [完整计量](../../test-results/pixel-environment/twenty-third/metrics.json) · [池塘描边变化](../../test-results/pixel-environment/twenty-third/pond-sun-ink.png) · [山道明暗变化](../../test-results/pixel-environment/twenty-third/mill-sun-shadows.png)。F72，1440 × 810。同位置、同机位的原版与上批综合均与上批存图逐像素相同。强反差碎条为宽 1–3 格、两端灰差 >24 且方向相反、内部未越阈的水平或竖直条。反折为三行同极性强边左右左或右左右，转置再计。长边原位保留要求同位置、方向、极性且交集仍连续至少八格，允许每步侧移一格。挪位或稍微变淡也可能打断长边。对比度净损按全图右、下相邻灰差绝对值总和计算。

| 画面 | 上批碎条 | 只改轮廓 | 只改明暗 | 综合 | 减少 | 反折前 → 后 | 原位长边保留 | 对比度净损 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [池塘晴日](../../test-results/pixel-environment/twenty-third/pond-sun-final.png) | 43,585 | 41,395 | 42,650 | 40,454 | 7.18% | 1,222 → 1,000 | 90.78% | 1.92% |
| [池塘雨夜](../../test-results/pixel-environment/twenty-third/pond-night-final.png) | 29,422 | 28,486 | 28,420 | 27,498 | 6.54% | 1,278 → 1,025 | 91.75% | 1.80% |
| [山道晴日](../../test-results/pixel-environment/twenty-third/mill-sun-final.png) | 29,542 | 28,871 | 27,840 | 27,176 | 8.01% | 1,024 → 844 | 87.59% | 4.11% |
| [山道入夜](../../test-results/pixel-environment/twenty-third/mill-night-final.png) | 13,622 | 13,066 | 12,781 | 12,226 | 10.25% | 491 → 393 | 88.70% | 3.03% |

晴日池塘只改轮廓时原位长边保留 93.04%，只改明暗为 97.66%。山道相应为 95.51%、92.01%。两景造成长边损失的主要环节不同。四帧综合版分别有 3.27%、3.42%、4.79%、4.21% 的格子变色。强发光中心格中，池塘晴日、雨夜有 1、3 格 RGB 变化，山道两帧均为零，四帧均无灰差 >24 的变化。

**与上批断边分类衔接。** 四帧 `links` 与上批逐像素一致。沿用 [上批 events 与六类优先级](../../experiments/moon-sun/twenty-second/survey.py)，对每条碎条覆盖的所有邻对取最高类别，横竖分别计数，各类加总与上表一致。下表只列跨不同实例且视深差超过 2.85 格的一类。它含真实细节，实例也不等于逻辑物件。山道晴日该类仍占剩余碎条近三分之二，异实例近接一类还从 1,510 增至 1,595。

| 场景 | 上批 | 只改轮廓 | 只改明暗 | 综合 | 减少 | 占综合全部碎条 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘晴日 | 20,313 | 19,320 | 20,057 | 19,072 | 6.11% | 47.14% |
| 池塘雨夜 | 11,786 | 11,515 | 11,513 | 11,263 | 4.44% | 40.96% |
| 山道晴日 | 18,481 | 18,025 | 17,669 | 17,222 | 6.81% | 63.37% |
| 山道入夜 | 8,241 | 7,828 | 7,909 | 7,497 | 9.03% | 61.32% |

**运动。** [原始统计](../../test-results/pixel-environment/twenty-third/motion.json) · [池塘微转](../../test-results/pixel-environment/twenty-third/pond-turn.webp) · [山道微转](../../test-results/pixel-environment/twenty-third/mill-turn.webp)。无损 WebP 左为上批，右为本批，0–8 再 7–1 循环，每帧 120 毫秒。统计只用正向八步，晴日 F72 每步 0.007 弧度。同屏格连续两步灰差均 >32 且方向相反计一次。未补偿视差和遮挡，细节变少也会降低计数。

| 场景 | 上批 | 只改轮廓 | 只改明暗 | 综合关历史 | 综合开历史 | 综合比上批减少 | 单独开历史减少 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 185,806 | 181,295 | 180,877 | 176,419 | 176,374 | 5.08% | 45 次 |
| 山道 | 93,720 | 92,891 | 88,006 | 87,174 | 87,162 | 7.00% | 12 次 |

开启历史相对关闭仅少 0.026%、0.014%，灰差 >16 也只分别少 24、16 次。微转松手时任一通道变动的格数仍由 5,414、8,255 增到 6,170、9,703。灰差 >24 的变动从 702、360 降至 679、353。反向拖回起点松手时，池塘从 585 增至 590，山道从 127 降至 126。两景反拖与大角度遮挡回位的最终画面都与各自起点逐像素一致。

每步右移 1/8 格，共八步。仅统计本次两版起点共有的同极性强边，分母与上批对照组不同。某格更接近右侧亮度后又退回左侧亮度算反走，可能受到第三色干扰。池塘平移松手的强跳色增加，保留 `motion.py` 的警告。

| 场景 | 共用强边 | 反走前 → 后 | 退回灰差 >24 | 末步仍落后 | 松手灰差 >24 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 63,187 | 1,887 → 1,834 | 702 → 564 | 93 → 99 | 25 → 29 |
| 山道 | 45,848 | 1,619 → 1,565 | 777 → 683 | 126 → 125 | 29 → 29 |

**成本与验收。** [池塘实测](../../test-results/pixel-environment/twenty-third/pond-verification.json) · [山道实测](../../test-results/pixel-environment/twenty-third/mill-verification.json) · [审片实测](../../test-results/pixel-environment/twenty-third/gallery-verification.json) · [WebGL 反例](../../test-results/pixel-environment/twenty-third/fixture.json)。Edge WebGL 2、RTX 5060 Ti、ANGLE D3D11。GPU 查询中位数，静止重绘六次，转镜八步，单位毫秒。历史和轮廓缓冲各 9,367,232 字节，共新增 17.87 MiB，仍需原有选面和着色缓冲。未测手机硬件。

| 场景 | 原版 | 上批 | 只改轮廓 | 只改明暗 | 综合 | 转镜上批 | 转镜综合 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 池塘 | 1.217 | 6.243 | 6.591 | 6.594 | 7.266 | 6.478 | 6.690 |
| 山道 | 1.131 | 6.098 | 6.648 | 6.331 | 7.237 | 6.208 | 6.689 |

受控图案中连续追踪时长 1、2、3，替换身份或改变深度后回到 1。直边、细杆、强发光中心保留原描边，失配反折不向内移。明暗互换各测四相位，干净斜面、单格折线、直细线和宽区均零误改，小块各从 68 格降到 20 格。这不能保证实景所有小块都应删除。

两景已验日夜、缩放、微转、反拖、遮挡回位、动作、播放暂停、换景、C 切换和诊断恢复。池塘另验天气、三档分辨率、行走挥剑、调灯拾取、增益、滤色、单灯及全灭，提灯 F66、72、78、90、104 五帧开关后复亮一致。审片页已验切换、分屏、联动放大、定位、逐步与循环、追踪开关对照和返回。窄屏检查 320、390 像素宽。[实时页七状态](../../test-results/pixel-environment/twenty-third/audit/ui-audit-report.json)和[审片页八状态](../../test-results/pixel-environment/twenty-third/audit-compare/ui-audit-report.json)主题审计零违规。离线包 227.5 MiB，含两页、273 张 PNG、两张无损 WebP、七份 JSON，共 284 个文件，CRC 与逐文件 SHA-256 均相符。解压后直接打开 `index.html` 或 `compare.html`。

复现从仓库根目录运行 `npx tsc -p experiments/moon-sun/tsconfig.json --noEmit`。在 `experiments/moon-sun/twenty-third/` 依次运行 `node trial.mjs`、`node review.mjs`、`python -B paths.py`、`python -B measure.py`、`python -B motion.py`。依赖上批存图、NumPy 和支持动画 WebP 的 Pillow。`node review.mjs --frozen` 可采集既有页面。`index.html` SHA-256 为 `2a882af5771309f0d2c36976adc71ca9be8bf7cfd615364a007ce55549049850`。

**用户决定到此结束。** 用户对比原版后认为整景改善有限，性能成本过高。整景渲染优化止于第二十三批，不启动第二十四批，不把实验画法设为框架默认。保留已有实验和对照。长边挪位与真实中断的区分、更长段拟合和历史取舍不再列为待办。

**「原版」的含义。** [实时页](../../experiments/moon-sun/twenty-third/viewer.ts)的 `1` 对应 `stock`，沿用框架原有渲染。森林池塘使用[第八批精修布景](../../experiments/moon-sun/eighth/compare.ts)的高清档 1440 × 810，审片页的「十二批高清」是另存的美术参照。风车山道使用[原山道场景](../../experiments/moon-sun/nineteenth/mill.ts)和框架原画法。两景从第十九批起沿用这个技术对照。按 `C` 默认对照的是第二十二批。

###### 林地与营火的像素光影参考

**外部作品分析，未改画法或选稿。** [异星田园风的演示](https://www.bilibili.com/video/BV1N7ULzoEGN/)自述为 3/4 俯视、八向移动的 HD-2D 像素生存游戏，火是主要光源和玩法中心。细节依据用户给的七张截图，动态依据原片的分段抽帧。浏览器播放流为 576 × 360，只用于判断变化。未见工程，无法认定引擎、资产生成方式、内部缓冲区尺寸或具体着色器。

**像素格测量。** 补充的四张截图原文件为 2132 × 1305，去掉左右黑边的视频有效宽度约 2090 像素。在每张图的相同区域，将水平相邻颜色差的 RGB 向量长度取 1.3 次方，按列平均、去均值后看频谱。场景最明显的间隔约 2.45 像素，右下角游戏帮助文字约 3.26 像素。按[投稿元数据](https://api.bilibili.com/x/web-interface/view?bvid=BV1N7ULzoEGN)的 2560 像素宽折回，约为每 3 像素一格和每 4 像素一格。人物、茅檐、岸草和投影边缘的场景格位置吻合，提示与署名另有节距。这支持多种素材共用场景采样格的推断。平台转码和截图缩放都会引入其他周期，不能反推素材原图大小。复现相同构图密度时，可以先试横向约 853 个场景格、640 个 UI 格，各自按最近邻采样放大再合成。两层都要避免细线随镜头微动而闪烁。

**像素的形状。** 人物红头带、眼睛和肩披用相连的实色块。草屋先有一层层暗檐，再在每层里画下垂的短亮笔。针叶树以深绿为底，上沿一簇簇黄绿受光叶分出层次。许多草和苔藓只在暗部内部小幅变色。缩小仍能读出大块阴影、亮带和前后遮挡，放大才看见叶尖。像素格控制边界，颜色仍能在很多格之间渐变。

| 取景 | 观察依据 | 可尝试的画法 |
| --- | --- | --- |
| [00:05 营地](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=5) | 屋外亮、檐口暗，棚内火芯近白，后墙和地面变橙。烟越过屋顶，前栅栏仍深。左边青灯和右下发光物只在附近染色。 | 天光、火光和局部自发光分开。先画墙、地面和人物各自受的光，再叠火焰、火星、烟与小范围辉光。栅栏保留遮挡。 |
| [00:21 捕鱼](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=21) | 亮带斜穿两岸，左下泥地上的草影可辨，草尖朝光一面金黄。水道大部灰暗，提篮后有白色水花。 | 树冠空隙控制直射光。阴影区留下较冷的环境光，近地保留草叶的投影和根部暗色。水花按事件叠到水面。 |
| [01:06 蜂巢](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=66) | 树下草地、树干和人物多在阴影中。远树融进棕金雾，蜂巢周围少量亮点改变位置。 | 给叶团留暗底与迎光面，逆光时强调受光的薄叶。远处减小明暗反差，前景保持遮挡。局部亮点不需要照亮整片森林。 |
| [01:22–01:25 打水漂](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=82) | 坐下时镜头从俯视向低角度靠近，近草变大，树冠和树干相对位移，远处亮口、斜光束和水面亮带展开。岸边香蒲仍是深剪影。 | 为树和岸保留深度。在同一片遮挡下，地表只看落点能否见光，空气沿视线累积受光的雾。水面按视角混入亮口和树影的倒映，用小幅波纹打散。 |

**三个动态对照。** 判断视角影响用 01:22 起的连续变化，单比捕鱼和打水漂的两张静图会混入位置差异。判断局部光用以下三段。

- [02:20–02:22 点火](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=140)中，暗棚内的小火星发展成明火，附近墙面和地面转暖，树丛仍暗。
- [02:31–02:35 变天](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=151)时，同机位的林间金光退去，雨中棚内仍暖，门前湿地出现竖向亮斑。随后界面和暗角也发生变化，不能把后续全部变暗归给天气。
- [09:23–09:27 火把照岩壁](https://www.bilibili.com/video/BV1N7ULzoEGN/?t=563)时，以岩画和中央立柱为参照，橙亮区从左侧鹿形附近移到右侧掌印，又回到中间和左侧。可见暖光跟随火把改变位置。用带距离衰减的点光照亮岩壁，或对岩壁做局部受光遮罩，都能产生类似效果。片段未证明动态阴影贴图、全局光照或某一种反射算法。

**如何复现和辨别。** 画面符合有空间深度的场景搭配像素角色。低多边形地形、带透明裁切的枝叶片和面向镜头的角色精灵是一条可行路线。让草尖受光、树冠挡光和雾中光束共享太阳方向与遮挡。地表计算环境光加上可见的直射光和局部光。雾中可以沿视线分段检查哪些位置能看见太阳，累积到最近的不透明表面为止。这样草影可以锐利，光束边缘仍柔和。有固定机位时也可以用分层遮罩近似，切低机位时需同步处理前景遮挡和视差。

全屏降分辨率无法自行安排叶团和屋檐。泛光能扩散亮部，却无法独自决定棚内哪面墙受光、哪根树干挡光。若用于池塘，保持第十七批的形状对照与光照对照独立。可另固定树和镜头，分别关掉地表投影、空气散射、辉光，观察地面草影、空中光束、火边柔光是否分别消失。关掉辉光后，后墙受光应仍在。第十二批高清基准和现有实验范围不变。

**当前框架能做到哪一步**

建议沿用 [Pixel World](../../packages/plugin-pixel-world/README.md) 的 Three.js / WebGL 2 渲染路径。现有功能足以搭建带动态日照、光束、提灯和水面的俯视森林。要达到参考演示的逆光纵深、低机位水面和棚内烟火，需要针对场景制作素材并扩展部分着色与合成。这个判断基于当前代码和存量验收，尚未制作同构图样景，也没有目标设备帧率结论。第十二批高清和第十七批造型实验均不计为插件默认效果。

| 对照片段 | 框架已具备 | 需要验证或扩展 |
| --- | --- | --- |
| 01:06 树下采集 | [相机与绘制](../../packages/plugin-pixel-world/src/world.ts#L75)可调内部分辨率、每米像素数、俯角和方位，最近邻放大。支持硬透明裁切、植被随风、[叶尖透光和远雾](../../packages/plugin-pixel-world/src/woodlandRamp.ts#L4)。 | 先布置有空隙的树冠、密疏不同的岸草和可辨认的角色。改变逻辑宽度时按比例调整每米格数以保持取景，否则比较混入变焦。比较行走和慢转时的细叶跳格。 |
| 00:21、01:22–01:25 斜射光和低机位 | [24 层光束](../../packages/plugin-pixel-world/src/lighting.ts#L145)与地面共用太阳深度图，受前景深度裁切。 | [当前增益](../../packages/plugin-pixel-world/src/world.ts#L188)按太阳与视线夹角的余弦绝对值减弱，朝光源看与背光源看对称。林地白天远雾偏青。先试暖色远雾和朝太阳方向更强的散射，保留前景剪影。正交镜头能降低、推近，但同尺寸物体没有近大远小。低角度还会扩大太阳阴影覆盖，需查细草投影。只有确实缺透视时再改投影、深度重建和拾取。 |
| 00:05、02:20、09:23 营火和移动火把 | [局部灯](../../packages/plugin-pixel-world/src/lighting.ts#L69)按表面朝向和距离照亮物体，每视图最多 16 盏，灯晕可被前景遮住。 | 普通墙面尚无逐灯遮挡，灯晕也不是整屏高亮扩散。先让火把经过木柱和实墙，观察墙背。对关键灯补遮挡，给烟雾加随场景深度裁切的半透明合成。 |
| 01:25 溪水和 02:34 雨后湿地 | [池塘材质](../../packages/plugin-pixel-world/src/pondShader.ts#L82)已有浅滩、碎波、树冠近似倒影、选定灯影、湿石与雨圈。 | 目前不反射完整远景。先用太阳方向、视角和林隙遮挡控制一条暖色亮带，再用已有波纹打散。只有倒影确需辨认具体景物时再评估额外反射渲染。 |

[现有 Edge 记录](../../test-results/pixel-world/verification.json)覆盖平移和太阳阴影变化。[池塘记录](../../test-results/pixel-environment/seventh/verification.json)中，转镜后北灯有 87 个水面采样点受石柱遮挡，未见漏光。它只证明池塘专用反射路径在该例有效，不能推及普通墙面。`woodland` 与自定义 `atmosphere`、`surfaceRamp` 互斥，要保留现有林地画法需在林地内部提供可选变化，或在独立样景同时提供自定义材质和大气。

**建议的最小对照，未实施。** 在同一段原创林溪、同一套树和同一时刻，用现有画法拍俯视与压低机位两段。再只调整远雾和光束的方向响应，观察人物走过亮带时，地面草影、空气光束与水上亮带能否对应同一处树隙，角色暗面能否保留。随后移火把绕过岸边木墙，确认遮挡和背面漏光。先用同一批素材区分布景、光照与镜头的差距，暂不更换引擎或改写全部光照。方案独立于池塘造型选稿。

#### 5.43.11 Sculta 内核借鉴

**源码研究，未实施。** 对照与本地建模工具同版的 [Sculta v0.5.1](https://github.com/wrong-nebula/sculta/tree/v0.5.1)。最值得学的是如何让一次小修改有明确的对象、可检查的影响范围和可信的结果。沿用 §5.43.1 的离线建模与 §5.43.10 的两条制作路线；不改变第一批选稿和第二批授权状态。本次未运行上游、未测本机性能。

**内核里值得复用的做法**

1. **局部重算要能证明接缝正确。** [LocalPatch](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/boolean.rs#L3239-L3267) 对适用的并集、差集只重建切具附近的面，冻结边界，未移动的点映回原顶点。[拼回前](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/boolean.rs#L3727-L3794)检查接缝顶点无丢失、每条缝边恰好被反向使用两次、相邻面绕顶点形成单个闭环。边界有疑问时[扩大邻域或退回整件算法](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/boolean.rs#L9559-L9695)。已确认旧网格无自交时，[只需重验涉及新面的组合](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/boolean.rs#L12468-L12500)；[几何指纹](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/mesh.rs#L1507-L1543)约束旧结论的复用，仍有遍历成本。[严格模式](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/scene.rs#L2546-L2578)把检查超预算和发现自交分开报告，两者都不能当作通过。
2. **用关系找对象。** [面数据](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/mesh.rs#L615-L628)保存来源、标签、操作与材质；[选择器](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/selector.rs#L12-L58)组合坡度、法线、标签等条件。[接缝选择](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/selector.rs#L495-L524)检查相邻两面是否恰有一面来自目标操作，并排除近乎共面的边。它表达的是“刚切出的洞口”，不是固定边号。几何改变后仍要检查匹配范围，不假设 GLB 自动携带这些内核语义。
3. **缓存计算，不缓存错误的身份。** [操作缓存](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/op_cache.rs#L88-L124)把连续重跑脚本时会变化的操作号按相对关系编码，[命中后重映射](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/op_cache.rs#L175-L242)回本轮编号，避免后续选错接缝。命中仍会复制网格，不是零开销。[预览缓存](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/scene/preview.rs#L60-L145)按预算复用法线、拓扑、绘制命令和投影，遇到实例、材质或平滑条件不适合时走其他路径。[导出测试](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/scene.rs#L4642-L4673)在修改、删除、切单位和回滚后对照冷导出字节。
4. **把失败变成可操作的信息。** [断言](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-lang/src/pipeline.rs#L2706-L2739)与建模共享[事务](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/scene.rs#L2287-L2355)。部分 Pipe 错误会在[禁用文件导入的副本](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-lang/src/lib.rs#L118-L157)上试改；[修复建议](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-lang/src/repair.rs#L55-L158)须越过原错误行，后面仍有错就一起报告，不直接改用户稿。[同步状态](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/scene.rs#L581-L598)分别标出场景、预览和导出版本。注意[快照](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/scene.rs#L2224-L2246)共享网格，但复制部件表、实例等，不能把整个快照当成 O(1)；[多文件导出](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-mcp/src/main.rs#L629-L659)在求值成功后逐项执行，不属于同一原子事务。
5. **先定义像素归属，再做加速。** [软件光栅器](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/render.rs#L354-L415)把屏幕顶点对齐到 1/16 像素，用整数边函数和左上规则让共边上的采样点只归一个三角形；常规路径逐行累加商和余数，另有宽整数路径。[两种实现逐行比对](https://github.com/wrong-nebula/sculta/blob/v0.5.1/crates/sculta-core/src/render.rs#L683-L735)，并查共边是否恰好覆盖一次。它解决覆盖判定，不保证转镜时细线不闪，也不解决重叠面等深时选谁。

**性能证据边界。** [上游局部布尔对照](https://github.com/wrong-nebula/sculta/blob/v0.5.1/bench/results/csg_bench_localized.json)中 `chain40_holes` 从 328.71 ms 到 90.13 ms，两版报告的体积和亏格相同，面数不同。[脚本](https://github.com/wrong-nebula/sculta/blob/v0.5.1/bench/csg_bench.py)取进程内严格求值中位数，排除启动；这是两份 Sculta 构建的比较，不代表与 Blender 的倍率、像素烘焙速度或逐顶点等价。

**给 game-kit 的优先级（建议，不新增命令）**

- **先把“只改这里”做成可检查的条件。** [现有 B](../../tools/asset-pipelines/pixel-b/revisions.py)已有按部件查询、保护、四帧差分和检查通过后写出；`protect` 是指定不许动的部件，不保证所有未列对象不动。[书店配方](../../tools/asset-pipelines/pixel-b/shop.json)的 `roof` 覆盖屋瓦与屋脊，而[试作](../../experiments/moon-sun/book/scallops.py)还按节点、材质、坡面法线、轮廓排除选区，[逐帧检查范围外差分](../../experiments/moon-sun/book/build.py)。先用书店与礼堂或不同坡角检验这种选法，缺方向、空选区、匹配歧义直接报告。仅在有重复需求时把选面、允许变化的时段和范围外零差异接回 `--inspect`、`--edits`；不按楼名硬编码，不先建新语言。光源移动另算投影和受光范围，不能沿用换色的零外溢要求。
- **再让续改能认出过期结果。** [调色台](../../tools/asset-pipelines/pixel-studio/review.js)已检查模型与材质配方。建议再明确本轮选稿、画法版本与各预览、导出物的对应关系。误把全局窗光当作局部玻璃改色时，先报告哪一帧、哪些部件越界；只在副本重验通过后给建议，绝不删保护项。游戏侧已有[命令共享](../../packages/game-mcp/src/server.ts)、[快照分支和断言](../AI_GAME_TOOLS.md)，可借鉴“试过再建议”，不用重建控制台。
- **最后按实测优化。** [预览](../../tools/asset-pipelines/pixel-b/preview.py)已按密度留存网格，同轮候选按光照共用索引。若跨轮重算明显昂贵，先量投影、填色与导出各阶段耗时和内存，再决定是否跨轮复用。换色可复用可见面；换窗洞、机位或影响阴影的几何需重算相关通道，不能只裁旧包围框。对照全量重建的 RGBA、部件归属和锚点，另测撤销、改坡、移灯。[现有光栅器](../../tools/asset-pipelines/pixel-b/raster.py)已有半开扫描线，先查共边穿像素中心、反转绘制顺序是否漏填或双填，再决定是否改算法。

**边界与后续。** [上游许可](https://github.com/wrong-nebula/sculta/blob/v0.5.1/Cargo.toml)为 GPL-3.0-or-later，保留独立离线工具，不搬源码进 SDK，不因基准数字改写引擎。主坡局部换色、夜间长窗续改及刻意越界反例已在 S4 独立验证，不代表选用新瓦法，也不证明灯光可跨建筑复用。

##### 语义选择器的底层设计

框架层的完整提案、灯潮巷光源关系和验收反例见[语义选择器设计与 S5 正式工具验收](semantic-selectors.md#当前交接)。S0–S4 已在隔离目录验证查询和改稿，S5 已接入场景、离线 B 与调色台。书店主坡映射仅覆盖指定机位和密度下的可见像素。画风选用和其他建筑的适配仍单独判断。

### 5.44 code-pixel-art 的场景制作取舍

**判断**　建议吸收 [IsakWong/code-pixel-art 16998dd](https://github.com/IsakWong/code-pixel-art/tree/16998dd0915ab8553f6912006c492fa7ebdcfa3d) 的场景制作和审图方法，先给 5.43 的原创街角增加一份纯二维对照。用户认可上游样张的观感，尚未选择工具。本次看了公开原图、效果图、单件、布局和源码，未安装、重绘或实测交互。现有 5.41–5.42 是受限首稿实验，不能和完成度很高但制作轮次未知的展示图直接排名。

**画质从哪里来**　[夜猫街原图](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/neonroof/preview/moon/scene.png)里，两栋暗楼之间留出月亮和电车的空间，冷色唱片店和暖色面馆分占两侧，伞和猫在亮窗前读得出剪影。楼缝、台阶、店招和河面色线在关光时就成立。[布局](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/neonroof/map.json)里虽有提示词，[构建脚本](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/neonroof/scene.py)实际读取已画好的[分层像素行](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/neonroof/scenery/ramen.pixelspec.json)，按锚点逐件合成。[预览器](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/viewer/neonroof-fx.js)还为灯牌、窗户逐区指定了坐标、光色和强度。样张证明这种做法能完成精细场景，不能推断换个题目就能一次画到同一水平。

| 优先级 | 上游可借鉴之处 | `game-kit` 的取舍 |
| --- | --- | --- |
| 优先试 | [种子铺布局](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/seedshop/map.json)记录物件的平面位置和离地高度、桌面范围及桌脚接触点。[拼装脚本](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/seedshop/scene.py)输出可见受光面高度与透光窗格，[预览器](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/viewer/seedshop-fx.js)按高度投窗光，限制桌上小件的阴影。 | 固定视角先用二维分件。只为需要落物、投影或透光的部位加数据。三维方案可从模型导出相同信息。若更换视角或大量调整遮挡让手工标注负担过大，再比较建模成本。 |
| 优先试 | [钟乳洞](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/grotto/scene.py)按绘制顺序从水面扣掉桥墩和浮标，得到[可见水面](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/grotto/preview/water.png)。[离线预览](https://github.com/IsakWong/code-pixel-art#offline-viewer-and-example-files)可拆看单件、原色和光影。 | 按需从同一份摆放数据生成遮罩。灯区跟随部件，避免搬店铺后还得修改屏幕坐标。原大同机位切换单件、关光底稿和合成图，另在实际游戏中检查移动、遮挡和可读性。 |
| 随返修试 | [主题与材质](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/references/workflow.zh-CN.md)区分整盘映射、按材质换色和单件变体。[猫](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/neonroof/objects/cat.pixelspec.json)与[售货机](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/examples/neonroof/objects/machine.pixelspec.json)也共用了 `@steel.occlusion`。 | 在 `visual-bible.json` 现有色阶上给需要独立改色的部件分配不同色键，即使初始 RGB 相同。共用同一材质名会联动。展平后无法靠颜色还原归属。 |
| 暂缓 | 可写分层 Aseprite，重开比对合图与切片。原生编辑对链接帧、复杂混合和瓦片有限制。 | 借鉴分层整景回读，保留[已有 PXL 场景、部件、换色和补丁帧](../../.agents/skills/pixel-art/references/pxl-dsl.md)及 [Aseprite 批导](../../tools/asset-pipelines/README.md)。暂不引入第二套工程配置、PixelSpec 运行库或同名 `pixel-art` 技能。 |

**许可**　[上游 NOTICE](https://github.com/IsakWong/code-pixel-art/blob/16998dd0915ab8553f6912006c492fa7ebdcfa3d/pixel-art/NOTICE.txt)对自研代码和文档文字采用 MIT，复用须保留相应声明。原创示例 PixelSpec、布局、材质、图片、色盘和预览包内副本允许随工具评估。将其或改编版用于其他项目、分发或销售需另行授权。第三方内容各依原许可。用自有素材独立制作，不把上游预览数据装入 SDK。

**后续范围**　用户已选择三维建模方向，先按 5.45 比较三种二维制作方式。三维建模、镜头平移、移动灯具、单独改木材颜色与跨题稳定性不在这次对照内。

### 5.45 灯潮巷的三种二维画法

**用户指定的三组**　① 现有 PXL + Codixel。② 用同一工具吸收 code-pixel-art 的材质、分件布景和光影方法。③ 纯 code-pixel-art，使用原版 PixelSpec 渲染和分层源稿，按其场景范例编写布局、合成和光影。第③组仅在本机隔离使用上游工具，不把其技能覆盖到项目，也不分发范例素材。

**试验设置**　[统一画题与工具版本](../../.local/hd-pixel/tidemill/brief.json)的 SHA-256 为 `06acec39dfea9273b0944a3fca2f68e54b6155dd4159d259dd98944cd77e1b9c`。三组均指定 `magpie/codex/gpt-6.3-astra:high`，独立上下文，各画一幅原创 320×224、2∶1 等距港口街角。原色至多 64 色。画面元素、视角、光向、配色方向与换窗任务相同，色值与构图细节分别设计。每组最多两轮看图返修，保留生成指令和原尺寸单件。分别比较白天原色、加光、夜景和星芒圆窗换月牙。核对重复导出像素、改动区域和单件落点。独立造型和制作耗时会影响结果，单次成图只评这一批作品。此轮与 5.41、5.42 的 low 档首稿条件不同。

[离线交互对照](../../.local/hd-pixel/tidemill/review/index.html) · [日夜拼图](../../.local/hd-pixel/tidemill/review/tidemill.png) · [三组原图、源文件、分层工程与重导包](../../.local/hd-pixel/tidemill/tidemill.zip) · [像素和素材记录](../../.local/hd-pixel/tidemill/review/metrics.json) · [浏览器核验](../../.local/hd-pixel/tidemill/review/browser.json)。三组各完成两轮美术调整。对照页可隐藏名称、切原大、放大、按住空格对照，并查看信使、柜台灯、船、两版窗与真实差分。默认并排适宽，核对像素时用原大或整数放大。

| 作品 | 原色色数 | 星窗换月窗的变化像素 | 原色 / 加光的框外变化 | 重导完全一致 | 绘制与合成源码字节 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ① 现有 PXL + Codixel | 63 | 455 | 0 / 0 | 10/10 | 39,017 |
| ② 吸收场景方法 | 61 | 703 | 0 / 0 | 10/10 | 43,506 |
| ③ 纯 code-pixel-art | 61 | 392 | 0 / 0 | 10/10 | 52,237 |

各组换窗在原色图和白天加光图中变化数量相同。三幅原色图的实际改动位置都和独立窗件的差分一致。窗户画幅和纹样不同，变更多寡没有优劣含义。源码只计每组五份自编文件，排除依赖与生成稿，不能换算为工时或模型费用。三组信使和柜台灯的不透明像素与原色整景全部对齐。② 的窗与船各有 26、2 像素被前景覆盖，③ 的窗有 83 像素被覆盖，换纹样的区域均完整露出。

**目检与制作取舍**

- **①** 温室密集的青色玻璃格、石岸上的梯子和有层次的渠水把商铺放进了码头。蓝白信使站在亮石板前易认。夜里招牌和倒影突出，信使下半身与暗地面分离较弱。PXL 绘制七层街景和可替换小件，Codixel 负责水体与光影。窗、路灯及倒影有针对这一构图的坐标。单一固定镜头已能完成精细场景。
- **②** 星窗、柜台、条纹篷与海鸥形成明确的前后关系，夜里仍能分辨主路、信使衣摆和驳岸。窗盘较大且亮度高，做可玩场景需留意对人物的干扰。PXL 先保留材质与明暗编号，Codixel 合成时按昼夜解析，独立记录摆放、接触和[遮罩](../../.local/hd-pixel/tidemill/hybrid/out/masks/)。37 个提灯阴影像素均在台面遮罩内，7,063 个倒影标记均在可见水面内。仍有固定环境光区，尚未验证搬动店铺后的全部投影。
- **③** 远景降对比，店门前留出亮石地，拱门到柜台的通行空间最清爽。夜里店内暖光和港口冷水明显分区，船身暗部细节减少。自写 Python 编排 16 份原创分层 PixelSpec 字符行，经上游原版 `draw` 使用 16 套材质和一个主题出稿，按布局合成 15 层原色整景。昼夜与水面光效由本景脚本另写，未使用 PXL 或 Codixel。两份整景 [星窗](../../.local/hd-pixel/tidemill/spec/out/base.aseprite)与[月窗](../../.local/hd-pixel/tidemill/spec/out/swap.aseprite)由桌面 Aseprite 批量重开导出，与对应原色图逐像素一致。工程保留原色分层，后加光影在合成脚本中。

**结论与边界**　对用户已选的三维建模方向，建议优先借鉴②的材质角色、分件落点和受光范围，把③的分层交付用于需人工精修的画面。保留①给独立小件或固定构图。三组都能完成局部换件，未体现必须为画质更换绘图工具的理由。题目统一但没有锁死构图，①②的圆窗在左立面，③在右立面。本次只覆盖离线静态画面与返修，未比较三维成图、游戏帧率、动态遮挡或制作者用时，用户尚未选图。若要验证三维接入价值，下一步在同一模型导出部件与材质编号、深度和受光范围，再看换件与平移。

**核验**　离线包共 251 项，CRC 与清单哈希通过。解压到独立目录，实际调用 `python reproduce.py` 从原始生成代码重制三组，15 张整景和 15 张单件的尺寸与 RGBA 全部一致。原版工具只附所需代码、格式和许可，未附上游范例。系统 Edge 从文件入口核对五种画面和按住对照、三组放大、原大、单件、下载、桌面与 375 像素布局，无页面错误。未在框架内安装同名技能或修改游戏。

### 5.46 分层像素场景制作

**用户决定**　用户认可灯潮巷第②组，要求吸收这些能力。保留三维建模方向和已有 PXL + Codixel。第 5.45 节为对照当时的记录。

**实施范围**　沿用 `pxl` 的离线入口，支持材质角色与主题、锚点和分件换装、台面接触阴影、可见水面反射、分层 Aseprite 输出与回读、离线整景和单件对照。把第②组的原创底稿做成可复制的制作范例，核对与原有样张的差异。上游示例、同名技能、第二套绘制运行库和游戏运行时改动均不纳入。

**已实现**　[制作说明和桌灯配方](../../.agents/skills/pixel-art/references/pxl-dsl.md#5-分层场景与改稿) · [灯潮巷源稿](../../tools/asset-pipelines/scene/examples/tidemill/scene.mjs)。框架运行 `npm run pxl:scene -- --example tidemill`，外部项目运行 `npm run gk:pxl -- scene --example tidemill`。加 `--init art/harbor` 单独复制源码。输出在调用方 `.local/pxl-previews/` 下的新目录，也可用 `--out` 指定新目录。

**取舍**　PXL 保留每个像素的材质与明暗角色，Codixel 按主题合成。共享明暗角色适合全局返修，初始同色且需分别调色时分开声明。每次换件按原落点重算，投影只落在指定表面的可见部分，水面等所有前景放完再取遮罩。绑定落点的光源随物件平移，示例另保留固定的环境光。单帧分层工程保留被挡住的分件、阴影和倒影，光晕另看 `lit.png`。这样便于手修原色。改过的工程不会反向生成绘制代码。

**灯潮巷验收**　[离线交互预览](../../.local/pxl-previews/tidemill/preview.html) · [原图、遮罩、4 份工程和配方](../../.local/pxl-previews/tidemill-scene.zip) · [场景清单](../../.local/pxl-previews/tidemill/scene.json)。压缩包 89 项已核对 CRC 和文件内容，含 `art/harbor` 下 5 个原创源文件。预览无需安装工具，重建配方需上述 `game-kit` 命令。

- 实际运行 `--example tidemill`，再用 `--init` 在另一个工作目录复制源码、以文件入口重建。两份输出 84 项逐字节一致。与 5.45 第②组对照，5 张整景、5 张单件、4 张既有遮罩尺寸与 RGBA 一致。白天与夜间的原色和加光换窗均改变 703 个像素，窗件矩形外为 0。
- 每份工程含 18 个摆放件、3 个投影层和 1 个倒影层。4 份经本机 Aseprite 批量重开导出，分别与 `base.png` 逐像素一致。提灯投影 37 像素全部在台面，7,063 个倒影标记全部在可见水面。将提灯落点从 `(117,120)` 移至 `(121,122)`，投影跟随，22 个投影像素仍在台面，灯和桌面的单件图保持原样。仅改 `walnut.body` 时有 7 件变色，海面单件保持原样。
- 系统 Edge 从本地文件核对[桌面](../../.local/pxl-previews/tidemill-proof/desktop.png)和[375 像素宽度](../../.local/pxl-previews/tidemill-proof/phone-diff.png)，包括空格看原色、主题、换窗、差分、单件、遮罩、缩放和两种下载，未见网络请求或页面错误。桌灯示例与单主题色板输入也已实际生成，已有目录拒绝覆盖，错误灯具引用不会发布半份结果。`sceneComposition`、`sceneAseprite`、`pixelArtTools` 及 `session0c92afcbUpgrades` 中的 `pxl_cli` 用例共 12 项通过。

**边界与下一步**　范围为固定视角、二值透明、单帧普通混合的二维离线场景。用户认可灯潮巷第②组画面，另在 5.43.2 的三维礼堂试作中更喜欢 B。两项试验尚未接通。分件、材质和遮挡复用的建议见 [5.43.3](#5433-复用分材质填色)。未验证游戏运行性能、动态遮挡或换机位。
