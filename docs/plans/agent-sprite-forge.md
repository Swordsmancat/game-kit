# Agent Sprite Forge 对 game-kit 的增量价值

**状态**　用户确认的九批框架能力已落地，离线验证完成。见[第六至九批交付结果](#第六至九批交付结果)。参考 [Agent Sprite Forge 1.1.3，提交 76e432e](https://github.com/0x0funky/agent-sprite-forge/tree/76e432ef1901038731ef4404508fe63ab9468342)，在原 `gk:art` 入口独立实现。未安装上游技能，未调用生成模型、替换游戏素材、修改游戏规则、同步到仓外或对外发布。以下为工具验证，尚无人审选稿或指定项目的实机验收。

## 五批交付结果

[使用手册与可复现命令](../../tools/asset-pipelines/README.md#离线角色与地图) · [重击审片](../../test-results/sprite-forge/review/knight/index.html) · [机修师审片](../../test-results/sprite-forge/review/mechanic/index.html) · [风铃渡街区](../../test-results/sprite-forge/street/index.html)。样片和证据在本机 `test-results/sprite-forge/`，不会随 SDK 分发。工具中的帧位置从零开始。示例中的选稿是技术对照。

| 批次与入口 | 实测 | 判断与限制 |
| --- | --- | --- |
| 一 · `grid` | [同高 116 px 对照](../../test-results/sprite-forge/grid/compare.png) · [方法和揭盲](../../test-results/sprite-forge/grid/compare.json)。B1 横纵格距约 7.95、8.10，母稿 129×126。B2 约 7.55、7.18，母稿 136×143。17×17 已知原稿按 6×4 倍放大后逐像素还原，平滑图返回 `unresolved`。B2 锁格复用无差，复用 B1 色板未改透明度。 | 目检网格稿钳口内沿较清楚，直接最近邻缩小的镜片高光更饱满。B2 需手标两处封闭白底，恢复稿同高时窄 3 px。保留原稿与候选，格距估计没有人工标注真值。 |
| 二 · `cut`、`repair` | [原速跑步](../../test-results/sprite-forge/motion/final/gait.apng) · [接触对照](../../test-results/sprite-forge/motion/final/timing-420.png) · [扳手差分](../../test-results/sprite-forge/motion/final/fixed/repair.png) · [逐帧记录](../../test-results/sprite-forge/motion/final/evidence.json)。73 帧内检出 `[30,48)`，18 帧共 750 ms，估计完整步幅 571.43 源像素，评分 0.825。挥击 56 取 28，位置 12 对应源帧 20，示例接触从 500 改至 420 ms，像素、顺序及 1167 ms 总长不变。 | 支撑期偏差中位数 6.4 px/帧。首尾帧差相对普通帧差中位数为 0.995，原选为 0.864，未证明自动候选更好。白底试片保留原背景。快速挥击位置 11–13 被提示，跑步第 15 帧钳口漏报。按历史选框叠回 25 像素，框外、其余 17 帧与时长不变。 |
| 三 · `pose` | [重击原速](../../test-results/sprite-forge/pose/layered/result.apng) · [轨迹](../../test-results/sprite-forge/pose/layered/trajectory.png) · [手和剑刃精修](../../test-results/sprite-forge/pose/before-after.png)。原创隼盔骑士 14 个关键姿态、9 个补帧，共 1530 ms。位置 14 于 847 ms 接触，剑尖连续两帧保持在 `[172,140]`。一次局部返稿只改该帧 34 像素。 | 重击先抬剑、踏步、下压，剑尖停住时手和披风继续跟进。示例用代码逐帧绘画和遮罩内补绘。可交回外部 PNG，外部模型的风格保持率未测。 |
| 四 · `turn` | [守卫八向行走](../../test-results/sprite-forge/turn/guard/action.apng) · [邮车十六向](../../test-results/sprite-forge/turn/postcart/views.png) · [拆装](../../test-results/sprite-forge/turn/postcart/break.apng)。[守卫](../../test-results/sprite-forge/turn/guard/measurements.json) 12 帧 800 ms，96 个姿态和方向组合中握点均在身体与锤柄上。两例底色、法线、发光、布光四层复合差异均为零，[邮车](../../test-results/sprite-forge/turn/postcart/measurements.json) 与守卫法线长度最大误差均小于 0.00628。 | 同一几何独立投影各方向，保留单侧装备、背面、灯位和隐蔽表面。按指定分件与位移拆装，未模拟刚体碰撞。 |
| 五 · `street` | [通行报告](../../test-results/sprite-forge/street/report.json) · [桥头受阻](../../test-results/sprite-forge/street/blocked-check.png) · [树冠遮挡](../../test-results/sprite-forge/street/canopy-check.png)。足底半径 0.4，四向步长 0.25。原图 4 个目标均可达，摊车堵桥只剩面包铺。树冠变更时 5128 个可达格及连接不变，新增遮挡 278 格，恢复可见 8 格。 | Edge 从正常入口实走，验证方向键、点击寻路、摊位距离 1.25 的互动、渡口、切换和断路反馈。通行查整步扫掠，遮挡取站姿面部一点与前景像素。未覆盖目标游戏的连续移动、跳跃或实际角色轮廓。 |

### 选稿、编辑器与回收

- `set` 给一名角色维护一份本地清单，按母稿、动作方向和候选内容摘要选稿。切换、时序、补丁和输出变更会使旧交付失效，旧包可回看。机器检查、代理意见、用户选择和实机证据分开，后者需显式注明选稿版本及来源。游戏可使用 `moves.json` 和 `art_playback.mjs`。按碰撞后路程推进步态，瞬移不累计。视觉接触按游戏给定时刻采样，无标记、受击或取消不猜时间，真实命中由规则决定。
- [工程回读](../../test-results/sprite-forge/editor-readback.json)覆盖[机修师扳手](../../test-results/sprite-forge/mechanic/fixed.aseprite)、[变时挥击](../../test-results/sprite-forge/mechanic/swing.aseprite)与[骑士重击](../../test-results/sprite-forge/review/strike.aseprite)。Aseprite 导出的三份合成画面与两份隐藏原层逐帧 RGBA 差异均为零，标签和逐帧毫秒数一致。另用擦除和半透明补丁测原层隔离。Edge 实测两套审片页，覆盖原速推进、逐帧、改接触点、中断、撞墙、瞬移、换动作、目标画格高度和握点叠图。
- `run.json` 在发出推理请求前保存任务号。断线恢复查原服务历史、队列和下载状态。回环 HTTP 与 WebSocket 测试覆盖未发送、回执丢失、排队、结果未知、提交后断开和下载失败，已发送的示例各只提交一次。未运行模型推理。自启服务退出后临时输出可能消失，跨进程取回需保留常驻服务。
- 定向验证为 `python -m unittest discover -s tools/asset-pipelines -p 'art_*_test.py' -v` 26 项、`npm test -- tests/localArt.test.mjs` 6 项、`npm test -- tests/externalSdk.test.mjs -t 'adopts local art'` 1 项，均通过。

**下一次使用时**　由具体游戏提供实际镜头、动作判定窗口和移动距离，再用下方实机交接项复测。历史样片未获选稿认可。尚无同质量条件下的人工返修计时或生成成本对照，不能据此承诺节省工时。以下保留方案取舍与验证设计。

## 第六至九批交付结果

**用户决定**　第二轮八项全部蒸馏。沿用[离线制作入口与复现命令](../../tools/asset-pipelines/README.md#离线角色与地图)。样片和实测数据留在本机 `test-results/sprite-forge/round2/`，不分发历史素材。[同镜头和场景总览](../../test-results/sprite-forge/round2/review.png) · [去底与色度总览](../../test-results/sprite-forge/round2/mattes.png) · [审片页桌面和窄屏](../../test-results/sprite-forge/round2/players.png)。以下帧位置从 0 开始。

| 入口 | 本轮实测 | 使用限制 |
| --- | --- | --- |
| 六 · `sheet` | [跨格原表](../../test-results/sprite-forge/round2/sheet/strike/overlay.png) · [取帧报告](../../test-results/sprite-forge/round2/sheet/strike/report.json) · [原速挥击](../../test-results/sprite-forge/round2/sheet/strike-cut/result.apng)。机修师四张原表 44 帧，沿用原平移与时长，归属不依赖旧裁框。硬格会把挥击位置 6 的 78 个前景像素划进位置 7，伸出 8 px。新稿原点 (967,469) 的扳手尖归位置 6，邻帧同一源点透明。历史裁框内共 1,468,041 像素 RGB 零差异，四表无待分配件。 | 无需额外分件框不等于不需人工站位。八连通和占比判断不懂工具换手或多画一件。粘连用 `--fix`，出画只报告。 |
| 六 · `matte` | [三底](../../test-results/sprite-forge/round2/keys/keys.png) 中骑士绿底风险较低，仍提示复核。白鹭 960×1056 原稿与 821×907 旧遮罩直接配对被拒；按同源偏移 (78,76) 裁齐。[两处浅色区](../../test-results/sprite-forge/round2/egret-restored/checks/0000.png) 人造误删 512 像素，明确保护后恢复原 RGB 与旧透明度，框外不变。[日井跳跃](../../test-results/sprite-forge/round2/jump/matte.json) 39 帧共 1625 ms，原片和遮罩在位置 18–22 触顶，稳定仅改位置 20 的两个透明度值，128 阈值轮廓不变。 | 恢复案例验证指定选区，不是自动找回 512 个真实漏删点。白底须旧遮罩。触顶需回原片判断是否重做，不能补画出框部分。 |
| 七 · `transitions` | [机修师](../../test-results/sprite-forge/round2/mechanic/index.html) 跑接挥击、取消、收势回跑 45 对；[骑士](../../test-results/sprite-forge/round2/knight/index.html) 再出招和中断 15 对。60 Hz 示例中机修师 420 ms 接触首次出现在步 26，比给定步 25 晚一步；骑士 847 ms 在步 51。骑士 8→22 中断，脚跟不动，握点跳 56.569 px，剑尖跳 131.643 px。 | 示例窗口不代表游戏规则；机修师没有逐帧标注，只报告画面差，点位未测。受击切换用边界用例验证，不声称有机修师受击原片。 |
| 七 · `chroma` | 机修师跑步 18 帧、750 ms，[两块取样框](../../test-results/sprite-forge/round2/chroma-parts.json)。[限定原色板](../../test-results/sprite-forge/round2/chroma-fixed/chroma.json) 改上衣 10 点、裤子 21 点；框外和透明度不变，框内无越板。色度离散分别 0.013709→0.013704、0.010041→0.009876，最大相邻色差均不变。 | 该片本就没有越过默认门槛的突变。固定框不能代替逐帧部件遮罩，未证明肉眼有改善；默认只诊断，需明确 `--apply` 才改。 |
| 八 · `damage` | [邮车八态](../../test-results/sprite-forge/round2/damage/preview.png) 由完整稿和 3 份局部差分组合，正反顺序一致，重开计划重出 8 张 PNG 均相同。另测擦除、半透明、冲突拒绝、优先级及联合稿恢复原色。 | 仅验证邮车一个方向，不推到其他方向。自定义稿只生成要求的组合和必要底稿。 |
| 八 · `rooms` | [风铃渡接驳船埠](../../test-results/sprite-forge/round2/rooms/rooms.png)，半径 0.4、步长 0.25，接缝和外部出口分别有 7、9 条可扫过的采样通道。重开计划报告相同。错位、材质、薄墙、门后窄路、合法出口与三房间反例均已检查。 | 房间关系连通和实际通行分开。只验给定采样、圆脚印和地图内路径，外部不作为绕路。 |
| 九 · `stage` | 2 种画幅共 16 个镜头组合；其中 4 个窄屏样本有遮挡。[最坏镜头](../../test-results/sprite-forge/round2/stage/view-1-check.png) 480×360、缩放 1.5，鱼叉按钮压住铜铃蟹矩形 57×41 px，占 9.27%。仅在副本把示例站位 [38,35] 改为 [19,35]，[同镜头](../../test-results/sprite-forge/round2/stage-same-camera/view-1-check.png) 交叠归零，[16 组重测](../../test-results/sprite-forge/round2/stage-replay/report.json) 通过。 | 只比较指定二维镜头和矩形，不以遮挡率冒充玩家辨识度，不改游戏碰撞。 |
| 九 · `tiles` | [草地、河岸与石路](../../test-results/sprite-forge/round2/tiles/scene.png) 三材质、四变体共 324 块，地图 448 条共边零不匹配；按同计划重读图集复现同一拼图。另测断岸、缺角、暗缝、未使用变体和合法内部纹理。 | 不透明方格，复查按原计划保护边与岸线，刻意改边也会提示。 |

**交接验收**　[裁块与选区对照](../../test-results/sprite-forge/round2/checks.json) · [工程回读](../../test-results/sprite-forge/round2/editor-readback.json) · [Edge 记录](../../test-results/sprite-forge/round2/browser.json)。`sheet`、`chroma --apply` 和 `matte` 导入 Aseprite 后，三组 69 帧合成层、两组 57 帧原层 RGBA 零差异，标签与逐帧时长一致。Edge 从两套本地页面实测原速帧推进、五条路径、选帧对、最大跳变、切换点前后步进、叠图、锚点、浅深底、375 px 布局和画布截图；五段代表 APNG 均解码。`python -m unittest discover -s tools/asset-pipelines -p 'art_*_test.py' -v` 74 项、`npm test -- tests/localArt.test.mjs` 6 项、`npm test -- tests/externalSdk.test.mjs -t 'adopts local art'` 1 项通过。

**下一次使用**　项目给出实际规则窗口、镜头、脚印和获准素材后，从正常游戏入口复查，尤其是取消前后、窄屏 HUD 与移动中遮挡。尚无同质量计时或玩家接受度结论，不默认开自动修色与稳定。

## 第二轮增量建议

以下保留实施前的取舍和对照设计，交付范围与结果以上节为准。

### 先解决已发生过的问题

| 建议 | 可借鉴的具体方法 | 本仓增量与验证 |
| --- | --- | --- |
| 1. 切图前找跨格部件 | [sheet_qc](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/sheet_qc.py#L1-L24) 在原始大图上检查跨格、空格、触边、浅色碎点，再按连通部件归属切帧。 | `grid` 恢复单图格距，`cut` 接已经分好的帧。中间可增设原表预览，标出跨线部件、所属帧和外伸量。用[既有四张原表 44 姿势](retro-diffusion-workflow-integration.md#527-晴空机修师动作试制)的挥击第 7 帧完整扳手作基准。另测两人轮廓相连、悬空碎片和已经出画的刀尖。归属含糊时要求指定范围，不能从空白补回已裁掉的像素。 |
| 2. 去底前选底色，去底后查误删 | [软遮罩流程](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/references/matte.md#L15-L54) 用母稿排除冲突的品红、绿、蓝底。[视频工具](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/video2dsprite.py#L4-L23) 提供原片触边检查、柔边、溢色处理、封闭空隙与跨帧透明度稳定。 | 保留现有 H3 去底和 `grid --key-point`。先用[白发、浅衣误删](retro-diffusion-workflow-integration.md#524-白鹭同源模型对照)与[跳跃原片和遮罩](retro-diffusion-workflow-integration.md#538-日井驿站--未精修模型对照)做前后叠图，查白边、手臂空隙、高光、靴尖和铜包。对白底旧片只测已有遮罩和人工保护区，不能直接套用上游彩底法。新片才先试选底色。 |
| 3. 动作之间的衔接审片 | [build_animation_clips](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/build_animation_clips.py#L29-L51) 声明入口帧、衔接、事件及停顿，出转向叠图、相邻动作预览和固定步误差报告。 | `set` 能换片，尚缺按游戏允许的切换时机连续检查。选跑步两侧支撑帧分别接挥击、出招前取消、受击打断、恢复跑步。找出脚底、握点和武器端点跳变最大的切换对。以游戏真实频率和事件为准，不照搬固定前摇阈值，不默认混帧或改变伤害规则。缺锚点显示未测。 |
| 4. 按部位测跨帧偏色 | [colour_lock](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/colour_lock.py#L1-L31) 从母稿分高度带取色，在 OKLab 中尽量保留明度，只对近似静止区域做时间平滑，比较突变和区域色度离散。 | 现有整图限色和共用色板能约束颜色集合，同一件靴子仍可能逐帧换色。先按手套、围巾、靴子分组出报告，优先用已知部件遮罩。举手、翻滚会跨高度带，缺可比区域时跳过。用剑光、刻意闪白和换装作反例。若要修色，保留原帧和透明度，严格像素稿仍需回到指定色板。 |

### 由项目需求决定的扩展

- **可组合的受损外观**。[breakable_parts](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/breakable_parts.py#L1-L21) 给每件画一张损坏稿，只提取局部变化。`turn` 已能拆出完整零件，增量是留下断口、露出内部、按任意顺序保留损坏。邮车试破灯、裂篷、断轮三项，完整底图加三处独立修改可组合八种状态。上游对[重叠区](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/breakable_parts.py#L321-L328)给警告，后改覆盖先改。本仓应检查两种顺序，冲突区需要明确优先级或联合稿。只验证单视角时不能推及所有方向和动作。
- **跨房间检查**。[validate_chunks](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/validate_chunks.py#L1-L28) 先匹配边界门的位置、宽度和材质，再拼接步行网格。`street` 现验一张图。可把风铃渡与第二张地图相接，验证门偏一格、门后有墙、宽门后窄路和合法世界出口。要沿用角色足底半径，分开报告房间关系连通与角色能否穿过。
- **镜头和战斗布局预检**。[validate_parallax](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/validate_parallax.py#L1-L21) 在给定二维平移、缩放模型下检查镜头极值、重复接缝和多画幅露底。[validate_stage](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/validate_stage.py#L1-L24) 检查脚印、地面、禁区、UI 和角色框。项目只测实际支持的比例及 HUD，给出最坏镜头和建议位置，复用[真实投影采样](../PLAY_EVIDENCE.md#目标事件与逐帧几何)复看。不要自动缩小首领或移动碰撞体，三维旋转镜头另验。
- **地形拼缝验证**。[autotile_build](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/codeart2d/scripts/autotile_build.py#L1-L26) 让相邻边由共享角点决定，纹理变体只改内部。可先用街区河岸、石路和草地测试同一邻接关系下的不同变体及转角。现有画法无需更换，先查漏边、断岸和跨格明暗突变。

**建议首个对照**　旧原表沿用目前原序、脚底与时长，比较按格裁切、按部件归属和历史人工裁切。记录扳手完整性、相邻帧污染、需手工划框的数量与工时。同步比较浅深底的透明版。这个对照只检验切图和遮罩，无法检出原稿本身画错钳口、换手或多出一把扳手。若切图并非目标项目的主要成本，优先用动作衔接检查复用已切好的帧。

## 它交付什么

[五个技能](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/tools.md)把代理的判断、外部模型的绘制和本地脚本的处理串起来。`generate2dmedia` 选服务、记录调用。`generate2dsprite` 管母稿、姿态、道具和精灵。`video2dsprite` 把动作片段切成可播放的帧。`generate2dmap` 管分层地图、碰撞和场景。`codeart2d` 支持代码绘图、自动图块和特效。

- [连续片段](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/sprite-sets.md)从同一母稿按动作出片，去底、对齐、找循环或重排时间，交付透明帧、图集、时间与事件。也能接现成视频。
- [关键姿态](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/moves-things-directions.md)可跳过视频，让图像模型先画关键帧，再看相邻姿态补中间帧。另有按简模多视图绘制可转动物件、用五向绘制加三向镜像制作八向小人的流程。
- [可玩页面](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/playable-games.md)覆盖 HD-2D 首领战、横版街道和俯视地图。前两类的立体布光需要 Blender。工具处理场地、光照和运动，敌人、剧情与具体规则由作品脚本提供。单文件 HTML 和录屏证明的范围与正式游戏发行不同。

## 本仓已有依据

- [现有选择](retro-diffusion-workflow-integration.md#539-模型取舍与本地权重)保留 M03 直出为静图主选、Krea 2 Turbo 为本地备用。H3 只作连续动作试验。候选整理应能接已有图片、片段及 Aseprite 稿，不绑定生成服务。
- [历史动作复核](retro-diffusion-workflow-integration.md#59-两版角色交付复核)出现独立缩放导致身体忽大忽小、速度变了步频没变、刀光和刀尖分离。按图集排列查帧差看不出这些失配。
- [机修师](retro-diffusion-workflow-integration.md#531-本地像素角色动画工作流与候选模型)已有跑步 73 帧取 18 帧、挥击 56 帧取 28 帧的记录。[局部返修](retro-diffusion-workflow-integration.md#537-aseprite-返修与-pixelforge-h3-实测)已能只改跑步第 15 帧的扳手，回读其余帧、原层和时长。另一路自动稳帧曾削掉靴子。上述均为历史样片，不能据此认定本次建议有效。
- [直出对照](retro-diffusion-workflow-integration.md#533-晴空机修师直接生图对照)里，B1、B2 都是 1024 方图。按要求的 8 倍网格检查，分别有 3,138 和 2,931 个格子内部至少一通道极差超过 12。这个结果否定了严格整数倍复制。本次因此同时比较自适应格距和直接缩小。

## 两项优先对照的设计依据

### 一　让一段动作可选、可改、可复验

**先分清画了什么和怎样播放。** [art_motion.py](../../tools/asset-pipelines/art_motion.py)保留原序、原帧号、去底帧和 24 fps 图集。[art_aseprite.py](../../tools/asset-pipelines/art_aseprite.py)从图集帧率累计取整，导入 APNG 时可保留变帧时长。[Aseprite 回导](../../tools/asset-pipelines/README.md#局部返修)已有标签、切片和逐帧时长。[像素审计](../../tools/asset-pipelines/audit_pixel_craft.d.mts)可查重复、突跳、闪烁和首尾变化。增量在于让这些步骤共用同一份动作选择，能从播放中的失误追到源稿。

| 环节 | 上游可取之处 | 本仓建议 |
| --- | --- | --- |
| 固定身体尺度 | [register_clip.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/register_clip.py#L1-L29) 记录输入变换并整段逆变换 | 母稿记下身体参照、朝向、脚底和握点。跳跃向上留白，挥击向侧面扩框。保留蹲伏与腾空，不能逐帧按包围盒拉回同高。 |
| 跑步 | [gait_loop.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/gait_loop.py#L1524-L1564) 估算近地像素相对身体的位移，另查半周期和左右腿交替 | 候选附地线、腿部放大、首尾叠影与置信度。衣摆遮脚、拖地武器或没有完整循环时允许不给结论。游戏中可按碰撞后实际行走距离推进步态，撞墙停止，瞬移不累计。 |
| 挥击 | [retime.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/retime.py#L510-L587) 保留关键姿态，分段重排时长。[播放函数](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/references/runtime/forge-runtime.mjs#L517-L614) 可向游戏的打击时刻对齐 | 创作者标出蓄力、接触、收势。游戏给出攻击生效窗口，表现层对齐。无标注时显示待定，不沿用默认百分比。挥空按招式时序播放，取消或受击中断听从规则。只有真实命中才播放命中特效。 |
| 局部返修 | [pixel_motion.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/pixel_motion.py#L488-L530) 标坏帧并交出重画清单。[painted_motion.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/painted_motion.py#L1-L60) 用临时色区分肢体，按前后姿态补画，可单独放大手部 | 已有连续片先以逐帧切片或标记截出手、握柄、钳口的相邻帧。缺标记时允许人工框选。用独立 Aseprite 层回贴，限定帧和范围。新画动作才试临时色，交付检查残色。原稿、选区外、未选帧及未要求变更的时长保持不变。 |

**最小落点**　延伸 `gk:art` 的离线审片与 Aseprite 导入。现有 `atlas.json` 继续描述原片，另存编辑选择，记录母稿和原片摘要、动作与方向、源帧到播放位置的映射、逐帧时长、循环、事件、锚点及返修层。动作源只存一份。导给编辑器和游戏的清单从同一份选择生成。只有图集时保留旧行为。不把上游整套格式加入 `core`。

[上游动作集](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/video2dsprite/scripts/sprite_set.py#L1-L33)区分选稿、审稿和重做，[索引](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/shared/forge_index.py#L246-L297)把其他候选或窗口的旧包列作 `previousPackage`。本仓可沿用[选区预览与过期拒绝](../../tools/asset-pipelines/README.md#只改选区保留上轮选稿)的规则。改帧序、时长或补丁后，旧包可回看，不能充当当前交付。机器通过、代理审过、用户选中和实机通过分别记录。

### 二　把直出像素图还原成可编辑的 1× 母稿

[forge_pixelgrid.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/shared/forge_pixelgrid.py#L344-L415) 用边缘变化估算横纵格距和起点，按局部偏移修正网格，取格子内部颜色的中位数。[pixel_look.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/pixel_look.py#L1-L53) 把已定角色放在画面一侧作尺寸和笔触标尺，再在旁边画新角色或新朝向。对齐后可以只取变化部分。

建议在直出稿进入项目色板前增设可选的网格读取。输出原稿叠格、拟合把握、1× 候选及局部差异。明确网格的动画用同一格距和原点，避免逐帧重新估计。没有稳定格子的厚涂、平滑手绘和普通 H3 原片继续原流程。已有 1× 手修图直接保留。对齐失败要能退回原图，不默认补眼、替头、腐蚀轮廓或改身体比例。格点工整不能替代对像素造型的判断。

## 其他方法与采用条件

| 优先顺序 | 具体借鉴与落点 | 值得做时如何判断 |
| --- | --- | --- |
| 现在可用于审稿 | [场景风格指引](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/references/own-look.md) 把地点内容与画法分开。[跨代理试验](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/worlds-2026-12-24.md) 检查范例物件、灯光参数和措辞被照搬。 | 画风未定时，在同一小景里保留人物、入口和一次操作，改变轮廓、材质明暗、细节聚集区，按出场高度同看。把选中稿的画法记入 Visual Bible。让新会话做第二个地方，查是否误抄第一个地方的道具。不强制抽签、稿数或多轮确认。 |
| 有长批次时 | [调用台账](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmedia/scripts/media_ledger.py#L1-L15) 区分未发送、已发送但结果未知和明确失败。旧版在执行返回后才落盘。 | [art_comfy.py](../../tools/asset-pipelines/art_comfy.py) 在提交前分配任务号，[art_jobs.py](../../tools/asset-pipelines/art_jobs.py) 保存尝试记录。先查历史和队列再恢复，未知状态不自动重复提交。 |
| 有俯视关卡时 | [top_down.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dmap/scripts/top_down.py#L1-L37) 先画地形规划，再分别画地面和摆件。[forge_nav.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/shared/forge_nav.py#L1-L66) 让碰撞、路线检查与预览复用阻挡数据。 | 在[二维地图编辑](../../packages/plugin-selector/README.md#连续指令与地图编辑)的预览上比较改动前后。使用游戏给的脚印、碰撞与交互距离，检查移摊后窄路、柜台后互动点、出口。只换树冠不能改通行。可视化叠图另查画面与碰撞错位。俯视寻路结论不外推到跳跃。 |
| 有多向或可破坏物件时 | [solid_forms.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/solid_forms.py#L1-L37) 给几何体的正交视图上色，由同一几何派生多方向、法线和碎片。[eight_ways.py](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/skills/generate2dsprite/scripts/eight_ways.py#L1-L43) 让关节模型控制姿势。 | 先用已有分件几何试一个非对称推车，查背面、轮轴、灯位和拆件断口。单侧持械角色需独立方向或显式修正。几何决定表面朝向，画上去的铆钉不会自动有浮雕。已有 Pixel B 和 Pixel World 各自保留。 |

**暂不引入**　上游五个技能依赖相对目录。直接安装会并存两套出图与导出入口。`pxl`、Codixel、Aseprite、PixelFX、[分层二维场景](retro-diffusion-workflow-integration.md#546-分层像素场景制作)与[实时世界](../../packages/plugin-pixel-world/README.md)已覆盖大量基础制作。浏览器演示可借鉴从同一入口操作和录像的方式。游戏沿用既有固定步、回放和发布体系。跨引擎导出、透明视频合成与 Blender 烘焙等到明确目标项目需要再评估。

## 离线对照与项目验收口径

离线对照结果见上方五批交付。以下保留原始基准和实机验收范围。历史试片只用于本地对照，不随 SDK 分发。

| 对照 | 现有基准 | 观察项与反例 |
| --- | --- | --- |
| 跑步与挥击 | [原片取帧](../../.local/hd-pixel/h3-pilot/provenance.json)中跑步第 34–51 帧、挥击人工选出的 28 帧。此文件从 1 编号，工具内部从 0 编号。 | 同一原片分别看原选和新候选，目标大小下先看原速，再查首尾和支撑期足底相对地面位移。对照半步误选、腾空、特意停顿。挥击只改接触时间，核对帧序和总时长，不能把运动峰值当命中。 |
| 定点返修 | [已有返修记录](../../.local/hd-pixel/ase-trial/evidence.json)的跑步成片第 15 帧扳手，18 帧合计 750 ms。 | 隐去答案，先看能否把钳口问题排入待审，再单测指定区域返修。回读原层、其余 17 帧、框外像素、标签和时长。用有意挥动弧线、单帧靴尖和围巾作误报对照。改选片段后旧补丁须重新核对。 |
| 网格还原 | [直出留档](../../.local/hd-pixel/direct-pilot/record.json)的 B1、B2 与现有同高缩图。另取已知 1× 的自有精灵作可逆对照。 | 对已知整数放大样本逐像素比回原图。对直出稿统一出场高度和色板条件，盲看眼睛、镜片和钳口负形，记错格、修图耗时与弃稿原因。无格手绘不能被强制吸附。 |
| 实机交接 | 仅在目标游戏确定后复用[事件与逐帧几何](../PLAY_EVIDENCE.md#目标事件与逐帧几何)。 | 从正常入口做变速、撞墙、转身、出招命中、挥空和中断。对齐实际投影后的脚底、握点、武器端点与战斗事件。换画稿前后同输入的规则结果保持一致。 |

**项目决策条件**　分别记录原速偏好、误报与漏报、实际修帧数、人工分钟、额外生成次数及回读差异。只改善统计却损伤轮廓或时序就停用该自动处理。审片有用但自动判别不可靠时，保留人工定位与可回放编辑。正式项目是否默认启用自动处理，取决于该项目的同质量清稿对照。

## 证据与许可边界

- [上游 0.4 复盘](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/validation-2026-10-06.md)在同批 42 个候选上重调质检后，24 个好稿未被误拒，18 个坏稿仍漏过 9 个，包含重复或变形的剑。这是同批校准结果。没有独立样本的泛化结论。
- [1.1 试验](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/validation-2026-12-27.md)记录了手脱柄、三只手、比例和格距错误。[已知限制](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/docs/known-limitations.md)说明坏帧修复贯通案例仅一次挥击，多数导出仅检查解析，真机、模型和画风覆盖有限。页面自动走通不足以证明好玩或攻击可读。
- [代码许可 MIT](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/LICENSE)。若复制或实质改编代码，固定提交、保留版权与许可声明并检查依赖。[第三方说明](https://github.com/0x0funky/agent-sprite-forge/blob/76e432ef1901038731ef4404508fe63ab9468342/THIRD_PARTY_NOTICES.md)将 pixelfx 列为外部可选项，另有字体例外。模型条款、输入和产物使用权逐项核实。此处仅借鉴方法，未复制代码或分发素材。
