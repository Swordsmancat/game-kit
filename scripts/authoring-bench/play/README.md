# 第七、八题实机验收

固定答案用于校验判题器。独立试跑需另开会话，只交付 `prepare` 输出的题面、截图和新副本，避免答题者读取参考实现或判题器。两道题都允许从正常入口实测。只判可信的本地代码，临时副本不提供安全沙箱。

```sh
node scripts/authoring-bench/play/index.mjs --out test-results/play-reference.json
node scripts/authoring-bench/play/index.mjs prepare occlusion --project .local/layout-a
node scripts/authoring-bench/play/index.mjs grade occlusion --project .local/layout-a --out test-results/layout-a.json
node scripts/authoring-bench/play/index.mjs prepare combat --project .local/fight-a
node scripts/authoring-bench/play/index.mjs grade combat --project .local/fight-a --out test-results/fight-a.json
```

在框架根目录运行。默认跑两份固定答案，也可用 `reference occlusion` 或 `reference combat` 单跑。Windows 默认使用 Edge，其他平台默认 Playwright Chromium，可用 `E2E_CHANNEL` 指定。`--out` 放在答题目录外，使用新文件。通过返回 0，答案未通过返回 1，参数或运行异常返回 2。

`prepare` 只创建新目录。返回 `task`、`prompt`、`allowed`、`baseline`、`project` 和 `frames`。第七题按原项目的相对路径放在 `.local/` 下一层，可用仓库的 Vite 启动。答题过程中保持框架和原版灯塔源码不变。第八题从空 HTML 起步，不附截图。

`grade` 只在副本中运行，核对允许改动、验收过程写入和反向还原后的文件字节。每轮单独保存判卷结果，带上 `--model ID --arm before|after --pair ID --session ID --protocol ID --metrics FILE` 即可按[独立会话规则](../README.md#独立会话对照)追加到同一答卷，首次成功或三次后停止。用父命令的 `compare` 比较同题独立记录。固定答案与普通判卷不计入配对统计。

`test-results/authoring-play/` 下按题和轮次分目录。固定答案报告的 `cases[].artifacts` 或答卷的 `attempts[].artifacts` 指向对应证据。`checks` 给出各项结果和文件路径。点击从浏览器测得的屏幕坐标发出，不强制点击或注入游戏状态。

## 第七题　武器遮挡

取现有《守潮灯塔》源码副本，只在副本样式里引入悬浮战报回归。题面用每次准备时从入口实时截取的画面，覆盖窄屏、矮横屏和宽屏对照。解题必须让战报和武器同时可见且不相交。只让鼠标穿透会留下视觉遮挡。判卷需要核对真实命中、点击到换装再到伤害的完整路径，也要保留开火、重启和解锁条件。

`before.json` 和 `after.json` 记录八个视口的战报和按钮位置、命中采样与原尺寸截图路径。最小屏取 320×600 和 640×360，另查 820 与 821 像素分界、宽而矮的 960×480、普通手机与桌面。修复前窄屏和矮横屏应能实际拦下点击，桌面及 821×720 保持可用。修复后逐件换装、向中路射击，核对流火 80、回钟 60、潮矛 100。中、中、西、西开火后换回钟打中路，四杀时破晓仍锁定，东路第五杀解锁，再以破晓打中路造成 180。保留空射、重来和重新锁定对照。固定答案让战报回到原有自适应布局。

## 第八题　空白战斗

参考作《蚀日镜》用一次敌袭同时决定回击倍率和反击代价。收进镜子会挤破容量，高倍率回照如果没能击杀就要承受同样猛烈的一击。两条胜路分别检验提早出手和带伤留到末轮。连续吸收、固定交替和有血却拖到日落都要能输。用独立规则核对每个可达分支，再在实机核对关键路线与重来。规则和实机通过都不能证明玩家觉得有趣。

在固定答案报告里打开 `checks.browser.standalone` 对应的 `combat.html` 可离线游玩。`rules.json` 记录纯规则分支，`standalone.json` 记录固定答案的桌面、手机和离线重放，独立答卷的浏览器记录为 `combat.json`。各输入间无需计时。C 表示纳光，R 表示回照。

| 输入 | 必须看到的结果 |
| --- | --- |
| `CRCCR` | 第五击正好打掉剩余 9 命，免受本次反击，尚余 3 命 |
| `CCRCCCR` | 先扛过溢光，最后一击获胜，尚余 2 命 |
| `CCCCC` | 持续接光，第五击耗尽生命 |
| `CRCRCR` | 固定交替，第六击被反击击倒 |
| `CCCRCRC` | 第七击结束仍有 1 命，金乌剩 4 命，超时失败 |

固定答案已在 Edge 通过上述桌面和窄屏路线、重启及离线胜路。另用无浏览器的 Node 进程遍历 78 次动作，含禁用动作，共有 4 条胜路和 12 条败路。首屏按主题检查无告警，取景沿用剪纸金乌、日轮和镜片。最像网页的一处是底部并排操作区，采用斜切镜面和随局势更新的伤害预告。浏览器尺寸验证没有覆盖实体手机触摸和真人理解度。
