# 从镜头选择制作路线

游戏方案按运行时分两套。先看项目已有画面、操作空间和目标设备。交接时写清选用哪套、哪次操作需要它，再说明素材怎么制作。

| 游戏方案 | 画面需求 | 检查 |
| --- | --- | --- |
| 二维 · Pixel Stage（PixiJS） | 固定角度下平移、缩放或分层视差，精灵、灯光和水面可实时响应 | 看底色是否已烘光，灯区、遮罩和动作支点是否同源，移动时图层边缘是否露空 |
| 三维 · Pixel World（Three.js / WebGL 2） | 绕行看背面，或按真实地形和物体位置计算遮挡、投影与水影 | 从正常入口检查落脚、灯芯和水影。允许转镜时转到侧后，检查物体被挡住后再次露出的画面 |

**二维素材可选 Pixel B。** 已有手绘精灵和图集时直接用 Pixel Stage。需要从模型预制固定角度的日夜建筑、换件或动态环境分层时，用 `pixel:b` 或 `gk:pixel-b` 离线出图，交付源、原色表和选区，保留受光与遮挡关系。镜水庭院用 Pixel B + Pixel Stage，溪谷水磨坊用 Pixel World。仅委托出图时直接交付素材，无需引入游戏运行时。

沿用项目既有选择。先分清图层、模型和相机能提供什么。只有一张烘焙图时，补齐被遮挡的底图和模型后才能换角度。二维特效按 `pixelfx` 工艺走，三维水面、灯和植被已有遮挡与时钟，避免重复叠一层雨。

## 用 Pixel World 公开接口做一张本作的图

1. **先定要看清的一拍。** 例如水轮叶片触水时，应同时看清轮缘、入水点和窗灯。前景留一处遮边，让出动作区域。中景放主要动作和局部亮点。远景用坡面、树冠或屋脊指方向。换一张图先重画路线与轮廓，避免只替换原示例颜色。
2. **取可编辑源。** 框架 `npm run pixel:world` 打开 `/mill/`。`npm run pixel:landscape -- --init art/mill`，仓外用 `npm run gk:pixel-landscape -- --init art/mill`。新目录包含 `mill.ts`、`preview.ts`、`index.html`。确认安装的 `@game-kit/plugin-pixel-world` 导出 `createPixelLandscape`，并有匹配的 `three` 和 `@types/three`。只同步技能不会升级运行时。正常启动项目 Vite 后访问 `/art/mill/`，`npx vite build art/mill --base ./` 可独立构建。接到游戏时换成项目的世界、时钟和输入，勿在插件外再建一套渲染循环。
3. **从地形确定材质。** `createPixelWorld({host, woodland:{}})` 或已有插件服务搭配 `createPixelLandscape`。`terrain.heights` 用顶点或高度函数。河道或池塘用 `createPixelShoreHeight`，负距离入水，零点在岸，水位与 `water.level` 一致。`tint:{}` 加第八批的冷色，雪或沙地改 `grass`、`rock` 和区域 `mask`。调高度后查湿痕、草根和水线。`vegetation.mask` 留出道路，项目自己布树。用有种子的 `path` 铺坡路，转折处留真实断口。窗棂、石材倒角已经清楚时减少二次描边，轮廓按最终投影宽度判断。
4. **灯具只照亮有用的地方。** `build` 返回有稳定 ID 的 `fixtures` 和挡光体 `blockers`。用 `createPixelLamp` 选入口、路灯、主灯或手灯。发光玻璃与灯架分开，重复件合批。先关主灯看动作轮廓，再看亮灯时玻璃、墙脚和水影能否一起变化。移动灯保持原对象，更新位置后再 `land.render(time)`。水花只在接触时发一次 `pond.contact`，使用同一秒钟时间轴。回放先清旧波纹。
5. **复用选稿。** 第八批适合冷色环境与局部暖光。先 `createPixelWeather('after')`，需要更冷暗的近林再单独试 `woodland:{style:'ember'}` 配 `emberLook`。旧场景不强开新画法。独立 `pixel-world/pond-v1` 交 `land.applyLook`。有 `pixel-world/local-lights-v1` 时，先按源灯 ID 和保护项校验，明确目标图的对应关系，再对目标图做 `validatePixelLocalLightLook` 和 `locals.apply`。缺少映射时保留原稿，单独导出环境配方。第十二批九项要有对应部件与材质绑定，不能只复制 `art` 字段。

## 只用实机判断

固定动作时刻与构图，先以 480 × 270 排大形，试 `world.setDensity(2)` 和 `3` 时保持 `view.pixelsPerMetre`。小屏先保证动作、缺口与可见灯芯能分开。原速看风、雨、灯光、转镜和触水，再单帧看穿插和回位。换模型时复核材质分组、叶冠与树干归属、背面和拾取，不能凭一张正面图认定通用。晴日、雨中、雨后、雨夜各留同一机位，单独熄灯并复原，尝试无效配方和岸上落点。

框架 `npm run verify:pixel-landscape` 从仓外候选包构建水磨坊，`test-results/pixel-landscape/verification.json` 包含浏览器、设备、计时方法与原始样本。在目标设备复测项目最忙的真实镜头，预热后分档看 GPU 时间、整帧时间和抖动。计时扩展不可用时注明同步读回成本。密度翻倍使逻辑像素量变成四倍。60 Hz 的整帧约 16.7 ms，30 Hz 约 33.3 ms，还要给逻辑、界面和合成留余量。桌面样例不证明手机达标，技术通过也不代表用户选稿。
