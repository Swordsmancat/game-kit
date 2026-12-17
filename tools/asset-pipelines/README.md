# Asset Pipelines

跨项目通用的离线 Python 资产构建脚本，无任何特定游戏硬编码，全部通过 CLI 参数驱动：

## 1. CC0 音频采集与响度标准化 (`import_cc0_audio.py`)

从 JSON 注册表拉取 Kenney / OpenGameArt 的 CC0 音频，自动转单声道、重采样、去头尾静音或做无缝循环交叉淡化、按总线目标 RMS/峰值归一化、输出 `.aud`（防浏览器下载器拦截 `.wav`）、生成 `LICENSES.txt` 与候选试听 `manifest.json`（可直接配合 `@game-kit/plugin-dev-workbench` 的 `createAudioAuditionSurface` 盲听对比）。

```bash
python tools/asset-pipelines/import_cc0_audio.py \
  --registry scripts/audio/audio_sources.json \
  --out-dir src/ui/assets/audio \
  --candidates-dir scripts/audio/candidates/audio \
  --cache-dir .local/audio-cache \
  --game-name "My Next Game"
```

## 2. 索引调色盘像素图集构建 (`build_indexed_atlas.py`)

将 AI 生成或手绘的原始动画帧按语义调色盘吸附、可选水平重心稳像（消除走路帧左右漂移）、自动紧裁、打包图集并输出兼容 `@game-kit/plugin-pixel-stage` `loadIndexedSpriteAtlas()` 的 TS 清单。

```bash
python tools/asset-pipelines/build_indexed_atlas.py \
  --spec art/atlas.spec.json \
  --raw-dir art/raw \
  --out-png src/sprites/units-px.png \
  --out-manifest src/sprites/unitsPxManifest.ts
```

## 3. 多分辨率 Windows 图标打包 (`build_icon.py`)

自动裁去透明边距，居中叠加底色，打包 `256/128/64/48/32/16` 六档尺寸 `.ico` 供 Electron Builder 使用：

```bash
python tools/asset-pipelines/build_icon.py \
  --src art/emblem.png \
  --out build/icon.ico \
  --bg "#050609" \
  --resample nearest
```

## 4. 资产来源清单与 2D/3D 质量校验 (`validate_asset_manifest.py`)

校验导入清单中的来源、许可、原文件、导入参数与产物映射，以及 2D（透明边缘、锚点、动画帧/片段）与 3D（尺度、材质、纹理、骨骼、片段名、碰撞代理）质量门禁，并可核对打包产物仅包含已选中资产：

```bash
python tools/asset-pipelines/validate_asset_manifest.py \
  --manifest assets/asset-provenance.json \
  --dist-dir dist/assets
```
