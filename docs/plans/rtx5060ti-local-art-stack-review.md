# RTX 5060 Ti 16GB 本地出图清单复核

**状态**　[底模原版与挂微调权重](#底模原版与挂微调权重)对照已完成。跨模型改图不参与该比较。

## 本轮用户验收

用户看过本轮《日井驿站》对照后，只认可 [FLUX 3 Image Klein 原版车站背景](../../.local/hd-pixel/sunwell-adapters/F-scene.png)可用。该图为 896 × 512 文生首稿，未挂 LoRA。其他背景、所有角色、道具和动作样张均未通过，包括 FLUX 3 原版的非背景样张。用户未逐项说明淘汰原因。

撤回先前对 Krea 背景、FLUX 3 角色和 Black Magik 道具等样张的推荐。下文保留构图、网格对齐和姿势等观察，供回看差异。单张背景获认可，尚未验证跨场景稳定性，也未更改游戏资源或默认配置。

**问题**　用户给出一份 5060 Ti 16GB 的本地主力清单，问分析是否合理。随后确认两款都没在本机跑过，并要求先试。

## 结论

16 GB 上已能串行使用三款静图模型。[早期日井驿站的模型取舍](retro-diffusion-workflow-integration.md#539-模型取舍与本地权重)保留为历史记录。本轮本地样张的可用范围以上述用户验收为准。

## 试跑约定

- 只做本机评估，不改游戏资源，不把结果当正式选型。
- Qwen-Image 2.1 的 [研究许可](https://huggingface.co/Qwen/Qwen-Image-2.1/blob/main/LICENSE) 把非商业限定为研究和评估。这次试跑按评估处理，输出不进商业包。
- 先避开 int8-convrot。同款 5060 Ti 上 [ComfyUI #17098](https://github.com/Comfy-Org/ComfyUI/issues/17098) 报告过 Qwen-Image 2.1 官方 int8 模板出纯噪点。Qwen 首试用 Comfy-Org 的 bf16 扩散模型、bf16 文本编码器和专用 VAE。
- 用户已接受 FLUX Kommunity 许可。本机 `hf auth whoami` 现为已登录，带凭证请求 `flux2-vae.safetensors` 返回 200，大小 336211292。
- 四个仓库里只下 `black-forest-labs/flux-3-image-klein-comfy`。另外三个是 Diffusers 分片或单独的提示词扩写模型，本机 ComfyUI 工作流不用。首张图用蒸馏版 bf16：`flux3-image-klein-bf16.safetensors`、`qwen3vl_4b_bf16.safetensors`、`flux2-vae.safetensors`。完整版 bf16 留到首张能出图之后。int8-convrot、nvfp4 和提示词扩写模型这次先不下。扩写模型会改写提示词，对照时关掉。
- 对照用已有机修师参考图 `.local/hd-pixel/roster-landscapes/reference/pilot.png`。先各出一张文生图；能跑通再做一次小改动。

## 本机已核对

- GPU：`NVIDIA GeForce RTX 5060 Ti`，16311 MiB，驱动 581.80。
- 隔离环境：PyTorch `2.11.0+cu128`，CUDA 12.8，ComfyUI 0.50.0，`comfy-kitchen` 0.2.45。ComfyUI 源码已有 `flux3` 和 `qwen_image21` 节点。
- 内存约 64 GiB。页面文件已分配 77824 MB。E 盘可用约 648 GB。
- `gk:art models`：只有 `krea2-turbo` 和 `minimax-h3` 就绪。
- Qwen 的 Comfy 权重可直接下载：bf16 扩散模型 14.2 GB，bf16 文本编码器 17.5 GB，VAE 676 MB。官方模板默认是 int8-convrot，这次不用。
- FLUX 3 蒸馏版 bf16 三个文件已在本机，字节数与仓库一致。

## 清单里站得住的部分

- FLUX 3 Image Klein 存在。蒸馏版 int8-convrot 文件 5.83 GB，nvfp4 5.28 GB，`qwen3vl_4b_int8_convrot` 4.86 GB，VAE 用 `flux2-vae`。蒸馏版文档写 4–16 步、CFG 1。完整版模板默认是 50 步。许可是 FLUX Kommunity，含关联方年化收入低于 500 万美元才有商业输出资格。权重仓库需要先接受许可。模板要求 ComfyUI 0.41.0 以上；本机 0.50.0 满足版本，但没装权重。
- 参考图默认缩到约 1 MP、布局框要走开提示词扩写，和 [ComfyUI 文档](https://docs.comfy.org/tutorials/flux/flux-3-klein)一致。框外像素不保证不动，这一点早先已记在 5.22。
- Z-Image-Turbo 是 6B、Apache 2.0、8 步，官方写可进 16GB。中英文字是模型卡上的能力，不是本机测过的游戏 UI。
- HiDream-O1-Image 的代码和 Comfy 打包标 MIT。FLUX.2 Klein 4B 的 Apache 2.0 与早先记录一致。
- Ideogram 4.6 的公开权重走非商用协议，年收入低于 100 万美元有商用例外；超过后要另签。GGUF Q4_K_M 5.8 GB、Q8_0 10.1 GB 见官方页。
- Qwen-Image 2.1 研究许可限非商业。
- Ming-Image-0.2-Design-Layer 是 MIT，官方验证配置是单卡 80 GiB。不适合当 16GB 本地主力。
- Retro Diffusion Aseprite 扩展现在是 v2，一次性 65 美元，最低 8 GB 显存；开发日志写 11GB+ 可让模型在两次生成之间保留。作者写明扩展不能做动画，网站和扩展不是同一套模型。
- Nano Banana 3 的官方文档写了原生透明和 3–6 层拆分。三方价目页写每张约 0.0336 美元，未对官方价目表逐项核完。

## 不能直接采纳的部分

- 「主力放本地」和已有用户决定冲突。日井驿站 19 套配置、114 张首图里，直出保住了圆包、站台和跳跃高点；Krea 2 Turbo 改动作表时加了帽子、丢了腾空。新模型没有同题结果，不能用显存能装下推翻这条。
- 「优先 int8-convrot，再测 nvfp4」和本机风险相反。[ComfyUI #17098](https://github.com/Comfy-Org/ComfyUI/issues/17098) 在同款 5060 Ti、Windows、`cu130` 上仍是 open。报告人把 DiT 从 int8_convrot 换成 fp8 后输出恢复；5090 上未复现。本机是 `cu128`、ComfyUI 0.50.0、kitchen 0.2.45，不是该 issue 的环境。
- Z-Image「5060 Ti 上约 19–25 秒/张」没有对上本轮查到的测量。一份 16GB 实测在 RTX 5080 上是 1024² 约 2–6 秒；另一份在 OCuLink 外接的 5060 Ti 上只证明能跑完，没有给出这个秒数。BF16 文件合计可以超过 16GB，能跑完不等于常驻显存。
- 「FLUX.2 Klein 4B 约 13 GB、LoRA 资源多」是早先模型卡上的显存说法。本项目已试过并停用，权重已删。FLUX.2 的 LoRA 不能套到 FLUX 3。
- Ideogram「整体显存约 11.2 GB / 15.4 GB」本轮没有独立测到。LoRA 的 11.0 GB、约 1.5 秒/步来自 OmniChar 在 L40S 上按卡容量封顶的测量，不是这张 5060 Ti。训练产物仍受底模收入门槛约束。
- 「页面文件调到 40 GB 以上」对这台机器已经满足：内存约 64 GiB，页面文件已分配约 76 GB。
- 「深度/法线和像素对齐视差层继续调 API」没有本机成品证据。Nano Banana 3 的透明和拆层不等于游戏可用的法线、深度或像素对齐视差。框架里法线仍是另一条已有流程。
- Ming 权重「约 52.9 GB」本轮没有核到文件体积；能确认的是官方按 80 GiB 验证。
- Seedream 5.5 本轮未核。

## 若要重开本地选型

试跑只回答这两款在本机能不能出图、画面是否可用。没有和现有直出稿的同题对照，不改 5.39 的主选。

**进度**　两款都在本机跑通。Qwen-Image 2.1 文生图 129 秒，改围巾 99 秒。FLUX 3 蒸馏版 bf16 文生图 68 秒，改围巾 46 秒，都是 16 步、CFG 1，提示词扩写关闭。结果在 `.local/hd-pixel/flux3-trial/t2i.png` 和 `edit.png`。

## 同题对照

用户要求对比本地模型。能直接比的只有 Qwen-Image 2.1 和 FLUX 3：同一段机修师提示、同一种子 2761、都是文生图，没有传入参考图。

- 复看原图，Qwen 和 FLUX 3 都画了长款工装裤和开口扳手。FLUX 3 画面中腿带下的裤管一直延伸到靴口，上次误读为短裤。护目镜中间的小装饰不足以辨认为文字。
- 两张改图都把红围巾改成了蓝围巾，并保住各自原来的人物。FLUX 3 另有背包带、腰包和腿带。
- Krea 2 Turbo 仍是本机唯一就绪的旧静图模型。现有机修师图 `.local/hd-pixel/roster-landscapes/turbo/pilot.png` 是另一段像素提示，并且传入了参考图，不能和上面两张文生图排名。FLUX.2 Klein、M_Pixel 的权重已删。MiniMax H3 是动画模型，不参加静图比较。
- 这次对照不改 [5.39](retro-diffusion-workflow-integration.md#539-模型取舍与本地权重) 的主选。Qwen 仍限研究评估。

## 早期换色试验（不计入微调对照）

实测的是把一款的输出图作为另一款的输入，未评估权重合并。指令都是只把红围巾改成蓝，并保住原图的人物、衣服、装备和白底。

- FLUX 3 改 Qwen 图：围巾改成蓝色，长裤、夹克、扳手和白底保住了。89 秒。结果在 `.local/hd-pixel/flux3-trial/edit-from-qwen.png`。
- Qwen 改 FLUX 3 图：围巾改成蓝色，长裤、护目镜和额外装备都还在。144 秒。结果在 `.local/hd-pixel/qwen21-trial/edit-from-flux3.png`。
- 这次只要求换色，不能据此判断能否纠错。16 GB 上先后换模型。含 Qwen 的组合仍只按研究评估，不进商业包。
- 这次组合不改 [5.39](retro-diffusion-workflow-integration.md#539-模型取舍与本地权重) 的主选。

## 日井驿站本地复测

另存[本轮题目](../../.local/hd-pixel/sunwell-local/brief.json)，不改[原实验](retro-diffusion-workflow-integration.md#538-日井驿站--未精修模型对照)。每格只看首份成功输出，不挑图、不补绘。沿用 2761，三套原生配方步数分别为 Krea 2 Turbo 8、FLUX 3 Image Klein 16、Qwen-Image 2.1 25，CFG 1。相同种子不能保证跨模型噪声一致。

- 文生图用原信使 768²、车站 896×512、跳跃 1024×512 提示和画幅。Krea 这三张核对 SHA-256、种子与提示后沿用原档。新增三款同题 512² 道具图，缩至 32² 看提手和向右开口的青色月牙。历史直出首图只供参照。
- 定向返修分别取三张信使首稿，把腰包换成红色长方急救包，正面一个白色加号。三款都改三张，含同模型对照。Krea 用强度 0.53 的重绘，另两款用原尺寸参考条件。看是否换对、有没有多出第二个包、脸和姿势是否保住。
- 跳跃先按 4×2 原格切，看跨格、朝向、起落与动作变化。另用原实验 H3 八格底稿比较给定动作后的改绘。只评离线素材，未接入游戏。
- 观察到 FLUX 文字跳跃首稿带黑线且大部分格重复站姿。追加同源[纠错题](../../.local/hd-pixel/sunwell-local/repair.json)，三款模型都修这一张，去掉所有框线，按格重排动作，第五格必须双脚离地。与给定 H3 姿势的改绘分开观察。
- Krea 强度 0.53 把 FLUX 信使改成黑发，于是三张都加测工具默认的 0.35，保留两档。仅改变重绘强度和输出路径。

### 先看游戏尺寸

[可切换同屏](../../.local/hd-pixel/sunwell-local/index.html)只做离线取景。站台按 640×360 居中裁切，人物按白底分离后等高 96，脚线分别取 Krea 307、FLUX 295、Qwen 299。图标整幅缩至 32²，保留原留白。自动分离会影响浅色边界，所有结论可回看原件。

- 信使。FLUX 双脚分开，手、腰包和披风能同时读出来，身体略转向观众。Krea 大色块醒目，侧身双腿重叠，手边铜包挤成一小团。Qwen 正侧面和手部清楚，披风缩成连帽上衣，包更像棕色皮包。
- 车站。[早期构图对照](../../.local/hd-pixel/sunwell-local/stage-choice.png)中，同一人物脚底中心从 x=228 换到 430，Krea 中央仍有空间，代价是两侧建筑裁边且缺少铁轨。FLUX 穹顶、拱门、铁轨最全，右侧橙披风和红墙贴在一起。Qwen 站台完整，太阳很低，天空大片近白，取样原图 (420,64) 为 RGBA (251,248,248,255)。
- [纯文字八格](../../.local/hd-pixel/sunwell-local/jumps.png)。Krea 加帽、上下贴边，FLUX 有黑线且七格接近站姿，Qwen 第三格出现弧线，第五格接近直立，第六格再次下蹲。三套都不能直接当一次完整原地跳跃。原先选中的直出首稿仍有更清楚的蓄力、伸展、抱膝、落地。直出原件为不同分辨率，画幅归一只用于查看。
- [H3 给姿势后改绘](../../.local/hd-pixel/sunwell-local/poses.png)。按原试验第 1、6、12、17、23、28、34、39 帧排格，未新跑 H3。FLUX 留住青发、圆包和第五格收腿，但第三格提前离地，第六格仍悬空。Krea 加帽、第五格变直立。Qwen 第五格直立、第六格蹲、第七格又腾空。H3 底稿第五格发梢已触顶，不能把它当作完美动作。若要保住起落时机，保留原姿势定帧，单独修局部。

- [图标及等高对照](../../.local/hd-pixel/sunwell-local/icons.png)。原留白下，FLUX 的月牙开口朝右且主体最大。Krea 暗边最硬，开口偏右上。Qwen 留白较多，去白边后统一缩至高 28，月牙和提手同样可辨。三张都容易看成挂坠，若要让人认出是包，应加包盖和扣带。

### 组合能修到哪一步

[跳跃纠错对照](../../.local/hd-pixel/sunwell-local/repairs.png)从同一张 FLUX 原稿出发。Krea 0.58 仍留黑线，换了服装，没补出高点。FLUX 自修去掉了线，也补了第五格收腿，但第二格就腾空，第三、四格又站直。Qwen 去掉了线，先蹲再跃，第七格落地蹲下，八格最接近一次跳跃。仍有第五、六格重复，首末格脚底高度不一致。能纠错不等于直接交付。

按 256 方格原位切片，忽略两侧各 10 列，取 RGB 最低通道小于 120 的像素至少 4 个且不足整行宽度 85% 的最后一行。Qwen 纠错版的轮廓下缘依次为 223、222、219、206、182、183、227、234。首末相差 11 像素。该值只是图上轮廓，不能替代游戏中的脚底锚点或跳跃曲线。黑线另以三通道均低于 150 且占整行或列超过 85% 做提示，仍需回看图。

以上为独立试验。Krea 降至 0.35 后在 FLUX 信使上恢复青发与手位，衣色仍变。三档来源与返修样张另存于[试验输出记录](../../.local/hd-pixel/sunwell-local/results.json)，不据此判断 LoRA 效果。

## 底模原版与挂微调权重

用户指定比较同一底模关闭、开启 LoRA 或 DoRA。使用本机[日井驿站历史原件](retro-diffusion-workflow-integration.md#538-日井驿站--未精修模型对照)，八个底模、十组搭配。每组分别比较文字生成、同图改绘，各测角色、车站、跳跃表，共 60 对，Krea 两个微调共用同一底模首稿，实际 108 张。所有输入记录、图片 SHA-256、种子、原图尺寸与提示已核对。按 PNG 嵌入工作流还原适配器前的模型和文本编码器连线，排除输入、输出文件名后，60 对计算图一致。未加触发词，未各自调参。Klein 跳过六个调制键，仅代表当时的加载效果。

历史对照使用存档，旧静图适配器未恢复。FLUX.2 的 Limbicnation 不能算作 FLUX 3 的成绩。Qwen 2.1 仅研究评估，检索到的 [MiniDF](https://huggingface.co/drguilhermeapolinario/mndf-pixel-qwen-image-2.1) 针对斜视城市地图，且作者提示训练数据条款问题，未当作本题的横版微调。此次另取的两款模型专用权重见下方补测。

[原版与微调对照页](../../.local/hd-pixel/sunwell-adapters/index.html) · [含原图离线包](../../.local/hd-pixel/sunwell-adapters.zip) · [参数及文件哈希](../../.local/hd-pixel/sunwell-adapters/evidence.json) · [现有三款原版](../../.local/hd-pixel/sunwell-adapters/current.png)。当前三款中的 Krea 沿用存档原图，另两款的同题原稿为本轮新跑。原版指不挂额外适配器，底模本身可能已经蒸馏或微调过。

| 对照 | 明显收益 | 代价与取舍 |
| --- | --- | --- |
| Krea 2 Turbo / RAW + Side-view ×1 | 两套文字信使都拉开双脚。RAW 同图改绘的轮廓、圆包和长靴更明确 | Turbo 改短披风，同图车站右下出现黑角 |
| Krea 2 Turbo / RAW + Envy 128 DoRA ×1 | 轮廓和砖石分块更强，Turbo 的文生站台更有像素质感 | Turbo 人物头身比变化，RAW 文生人物顶边、底边太紧。两套文生跳跃大部分是站姿，不能靠加它解决时序 |
| FLUX.2 Klein 4B + Limbicnation ×1 | 对同图人物和建筑影响小 | 转向、黑线仍在。加载不完整，无法判断完整适配的上限 |
| DreamShaper 8、AOM3A1B、Counterfeit 2.5、MeinaMix V11 各挂 M_Pixel ×0.58 | 四套改绘人物都更简练，AOM 纯文字从多人变成单人 | AOM 朝向错。四套改绘站台都增加纵深铁轨，八格出现多种发色或服装。需锁住同一人和横向地面时保留原版 |
| NoobAI XL 0.5 + Pixelated ×0.92 | 已有动作表改绘时，人物大形比原版连贯，杂点更少 | 脸、圆包细节损失，文生背景仍是纹样。仅作研究对照 |

**历史观察**　10 组微调都没有凭文字直接产出可交付的完整跳跃。原实验只有单种子和固定强度，不能当作模型全面排名。

**历史核验**　Edge 通过 16 个历史视图各八格、现有三款原版、播放与窄屏检查。原离线包 126 个文件 CRC 通过，包内 108 张历史首稿哈希与来源记录一致。

## FLUX 3 与 Qwen 2.1 的微调补测

用户要求两款都补原版和微调版对照。沿用 2761 和原版推理参数，比较信使、车站、跳跃表、道具，以及三张同源参考图。原版已有原件就复用，改动只限加载适配器和输出文件名。按 PNG 内嵌工作流、权重文件、加载日志与画面变化交叉核实。下载的权重隔离在 `.local/hd-pixel/sunwell-new-loras/weights/`，不随样张分发。

Qwen 使用 [Sharm Pixel Art V2](https://huggingface.co/ethanzxv/Sharm-QwenImage2.1-PixelArt-V2-20261130)，FLUX 3 使用 [Black Magik 的分尺寸版本](https://blackmagikstudios.itch.io/pixelart-loras)。[交互对照](../../.local/hd-pixel/sunwell-adapters/index.html)可切换原图、同图改绘和跳跃切片。[本轮参数和哈希](../../.local/hd-pixel/sunwell-adapters/new-pairs.json)单列附加题。

### FLUX 3 Image Klein + Black Magik

蒸馏版 BF16、16 步、CFG 1、Euler / simple、强度 1。作者包内说明建议 flowmatch、28 步、引导 3.5。本轮保持本机蒸馏版原参数，另用作者建议的网格提示格式做两对附加题。两份权重通过原压缩包条目的 CRC 检查，每份 516 个张量。SHA-256 为本机存档值。

| 权重 | 用法 | SHA-256 |
| --- | --- | --- |
| `klein_pixel_32.safetensors` | 512 方图，最近邻缩至 32 | `079518b1e595ebd4aab7bd69d1d871dd673326d27bd5d61e37d6a0477251b2ff` |
| `klein_pixel_48.safetensors` | 768 方图，最近邻缩至 48 | `0b6e22096bb1c811a999c9b50433aee2b4a7c16e53da29cfb9fe032c5993e4a6` |

- [原题对照](../../.local/hd-pixel/sunwell-adapters/F-compare.png)里，32 格铜包仍有向右的月牙和可分辨的提手。每隔 16 像素的格线占横、纵向相邻 RGB 绝对差总和的比例从 5.70% / 6.86% 升到 66.56% / 68.10%。只说明颜色变化更集中于格线。网格提示反而让两版都把圆包画成方包。
- 48 格信使的披风、靴子轮廓更整齐，铜包与手的细节有损失。同图改绘对原信使改动很小。
- 横版车站与八格表用 48 格权重，均超出建议尺寸。文生站台丢失铁轨与窗格，文生跳跃除第二格外基本都在站立。这两题不能代表单体精灵的效果。

### Qwen-Image 2.1 + Sharm Pixel Art V2

本机 BF16、25 步、CFG 1、Euler / simple、强度 1，沿用原题。与作者的小画幅、20 步、CFG 3 评测条件不同。33,589,568 字节，SHA-256 `e897d8af0e78a201c6ca3e83db3f6b72b91c67446b915c3c8dc2131396b546fc`。256 个张量组成 128 对，七次带权重推理都记录 128 处补丁。作者未确认训练图权利，只作研究评估。

- 文生信使的靴子、包和盔甲增加纹理，披风变成肩巾。同源信使改绘的站姿保住了，星纹和指节更难辨。
- 铜包缩到 32 像素后原版月牙清楚，微调版像青色旋涡。文生空站多了一个人，给参考图改绘仍丢了大部分天空、落日与钟面。
- 两种跳跃表都没有保住第五格高点，同图第三、四格加入脚下速度线。

### 补测结论与核验

本轮 14 对主对照、2 对 FLUX 网格提示附加题，共 32 张，复用 10 张原版，新增 22 张。16 对分别核对了种子、底模、采样参数、提示、输入文件哈希及去掉适配器后的计算图。FLUX 3 九次带权重推理每次 258 处补丁，Qwen 七次每次 128 处，日志未见漏载，所有对照输出像素均有变化。Edge 实测 20 个视图逐格切换、播放、三款原版和窄屏布局通过。更新后的离线包 163 个文件通过 CRC 校验，140 张成对样图 SHA-256 与记录相符。

- [FLUX 最近邻缩图](../../.local/hd-pixel/sunwell-adapters/F-native.png)与 [Qwen 最近邻缩图](../../.local/hd-pixel/sunwell-adapters/Q-native.png)保留原尺寸和 6 倍放大。Black Magik 32 原题比附加题更符合圆包设定。48 格附加题的脸和手过于简化。两项均未通过用户验收。
- FLUX 同图车站两版均去掉了钟。给定动作参考后，FLUX 两版都能读出蹲下、腾空、落地，差别小于与纯文字版本的差别。尚未验证逐帧锚点、循环接缝或引擎内播放。
- 后续若继续评估本地背景，建议以获认可的车站为参照，先检查 FLUX 3 原版换场景后的表现。该项尚未开展。
