# Visual Container Presets（低资产高质感视觉母版）

开箱即用的 3 套商业 2D 减法视觉容器母版，全部遵循 `visual_bible_schema.json` (v2) 与 60-30-10 明度/饱和度分层。新游戏进入 Phase 2 时可直接复制任意一套到项目根目录并微调色值，再运行 `compile_visual_bible.py` 生成 CSS/TS/调色盘单一事实源：

| 母版目录 | 视觉范式 | 适用甜区品类 | UI 器物风格 |
|---|---|---|---|
| `dark-amber-pixel/` | HD-2D 暗夜琥珀像素 + 点光 + 自发光 | 肉鸽地牢、像素战棋、生存防守 | `pixel-9slice` |
| `tabletop-print-card/` | 印刷桌游/羊皮纸牌 + 绒面桌台 + 轻纸纹 | 卡牌构筑、自走棋、桌游策略、经营 | `paper-card` |
| `tactical-high-contrast/` | 极简高对比战术网格 + 硬朗切角 + 强剪影 | 解谜战棋、轻量策略、即时战术 | `bevel-cut` |

`style_anchor.sprite_mode` 仅决定精灵加工。暗夜琥珀使用 `pixel`；印刷桌游、战术网格使用 `smooth`。例如像素角色配纸质 UI 可以只改精灵工艺，不用改 `ui_chrome`。未选画风时先用目标镜头试一幅整屏，不必套用预设。

```bash
python tools/asset-pipelines/compile_visual_bible.py \
  --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json \
  --out-css src/ui/theme.tokens.css \
  --out-ts src/visual/themeTokens.ts \
  --out-palette art/compiled.palette.json
```
