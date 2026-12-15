import type { WorkbenchSurface } from './router';

export interface AtlasInspectorEntry {
  readonly id: string | number;
  readonly label?: string;
  readonly y: number;
  readonly cellW: number;
  readonly cellH: number;
  readonly footX?: number;
  readonly anims: Readonly<Record<string, { readonly cols: readonly number[]; readonly fps: number }>>;
}

export interface AtlasInspectorSurfaceOptions {
  readonly id?: string;
  readonly title?: string;
  readonly imageUrl: string;
  readonly entries: readonly AtlasInspectorEntry[];
  readonly defaultZoom?: number;
}

/**
 * Built-in dev-only pixelated sprite atlas inspector (`?sheet=atlas`).
 * Plays every animation clip on crisp nearest-neighbour canvases with zoom and anchor crosshairs.
 */
export function createAtlasInspectorSurface(options: AtlasInspectorSurfaceOptions): WorkbenchSurface {
  return {
    group: 'sheet',
    id: options.id ?? 'atlas',
    title: options.title ?? 'Sprite Atlas Inspector',
    description: 'Inspect sprite atlas animation frames, FPS pacing, and foot-anchor alignment.',

    mount(root) {
      let rafId = 0;
      let disposed = false;
      let zoom = options.defaultZoom ?? 2;
      let showGuides = true;

      const wrap = document.createElement('div');
      wrap.style.cssText = 'padding:16px;font-family:monospace;color:#e6ecf5;';
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:12px;align-items:center;margin-bottom:14px;';
      const title = document.createElement('strong');
      title.textContent = options.title ?? 'Sprite Atlas Inspector';
      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.textContent = `Zoom: ${zoom}x`;
      const guideBtn = document.createElement('button');
      guideBtn.type = 'button';
      guideBtn.textContent = 'Guides: ON';
      bar.append(title, zoomBtn, guideBtn);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;gap:12px;';
      wrap.append(bar, grid);
      root.replaceChildren(wrap);

      const img = new Image();
      const canvases: Array<{
        readonly canvas: HTMLCanvasElement;
        readonly ctx: CanvasRenderingContext2D;
        readonly entry: AtlasInspectorEntry;
        readonly cols: readonly number[];
        readonly fps: number;
      }> = [];

      const applySizes = (): void => {
        for (const item of canvases) {
          item.canvas.width = item.entry.cellW * zoom;
          item.canvas.height = item.entry.cellH * zoom;
          item.ctx.imageSmoothingEnabled = false;
        }
      };

      zoomBtn.addEventListener('click', () => {
        zoom = zoom === 1 ? 2 : zoom === 2 ? 4 : 1;
        zoomBtn.textContent = `Zoom: ${zoom}x`;
        applySizes();
      });

      guideBtn.addEventListener('click', () => {
        showGuides = !showGuides;
        guideBtn.textContent = `Guides: ${showGuides ? 'ON' : 'OFF'}`;
      });

      img.onload = () => {
        if (disposed) return;
        for (const entry of options.entries) {
          const row = document.createElement('div');
          row.style.cssText = 'padding:10px;border:1px solid #2a3950;border-radius:8px;background:#121926;';
          const header = document.createElement('div');
          header.style.marginBottom = '8px';
          header.textContent = `#${entry.id} ${entry.label ?? ''} (${entry.cellW}x${entry.cellH})`;
          const strip = document.createElement('div');
          strip.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;';

          for (const [animName, spec] of Object.entries(entry.anims)) {
            const box = document.createElement('div');
            box.style.textAlign = 'center';
            const canvas = document.createElement('canvas');
            canvas.style.cssText = 'image-rendering:pixelated;background:#080c14;border:1px solid #1e2a3c;display:block;';
            const ctx = canvas.getContext('2d');
            const cap = document.createElement('div');
            cap.style.cssText = 'font-size:11px;opacity:0.8;margin-top:4px;';
            cap.textContent = `${animName} (${spec.cols.length}f @ ${spec.fps}fps)`;
            box.append(canvas, cap);
            strip.append(box);
            if (ctx) canvases.push({ canvas, ctx, entry, cols: spec.cols, fps: spec.fps });
          }

          row.append(header, strip);
          grid.append(row);
        }
        applySizes();

        const startMs = performance.now();
        const tick = (nowMs: number): void => {
          if (disposed) return;
          const elapsed = (nowMs - startMs) / 1000;
          for (const item of canvases) {
            const { ctx, entry, cols, fps } = item;
            const frameIdx = cols.length > 0 ? Math.floor(elapsed * Math.max(1, fps)) % cols.length : 0;
            const col = cols[frameIdx] ?? 0;
            ctx.clearRect(0, 0, item.canvas.width, item.canvas.height);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(
              img,
              col * entry.cellW,
              entry.y,
              entry.cellW,
              entry.cellH,
              0,
              0,
              entry.cellW * zoom,
              entry.cellH * zoom,
            );
            if (showGuides && entry.footX !== undefined) {
              ctx.fillStyle = 'rgba(255, 80, 80, 0.7)';
              ctx.fillRect(entry.footX * zoom, 0, 1, item.canvas.height);
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      };
      img.src = options.imageUrl;

      return () => {
        disposed = true;
        if (rafId) cancelAnimationFrame(rafId);
      };
    },
  };
}
