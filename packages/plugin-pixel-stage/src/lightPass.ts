import { Container, Graphics, RenderTexture, Sprite, Texture } from 'pixi.js';
import type { PixelStage } from './stage';
import type { StageLayout } from './viewport';

export interface PointLight {
  /** Position in logical art pixels. */
  readonly x: number;
  readonly y: number;
  /** Horizontal radius in art pixels. */
  readonly radius: number;
  readonly color: number;
  /** 0..1 intensity added over ambient. */
  readonly intensity: number;
  /** 0..1 flicker amplitude (0 for steady light). */
  readonly flicker?: number;
  /** Vertical / horizontal radius ratio (default: 0.62 for 3/4 ground plane). */
  readonly squash?: number;
}

export interface LightPassOptions<TLayer extends string = string> {
  /** Base ambient tint (for `'multiply'` pass) or `0x000000` (for `'add'` glow pass). */
  readonly ambient: number;
  readonly lights: readonly PointLight[];
  readonly blend?: 'multiply' | 'add';
  /** Target stage layer name (default: `'lighting'`). */
  readonly layerName?: TLayer;
}

export interface LightPass {
  setLights(lights: readonly PointLight[]): void;
  setAmbient(ambient: number): void;
  destroy(): void;
}

function createFalloffTexture(size = 256): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const a = Math.pow(1 - t, 2.2);
      g.addColorStop(t, `rgba(255,255,255,${a.toFixed(3)})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

/**
 * Native-resolution 2D light-map pass (`multiply` shadows or `add` atmospheric haze)
 * aligned to the hybrid pixel stage.
 */
export function createLightPass<TLayer extends string>(
  stage: PixelStage<TLayer>,
  options: LightPassOptions<TLayer>,
): LightPass {
  const renderer = stage.app.renderer;
  const lightingLayer = stage.getLayer((options.layerName ?? 'lighting') as TLayer);
  const falloff = createFalloffTexture();
  const scene = new Container();
  const ambientRect = new Graphics();
  scene.addChild(ambientRect);
  const lightRoot = new Container();
  scene.addChild(lightRoot);

  let ambient = options.ambient;
  let lights: readonly PointLight[] = options.lights;
  let sprites: Sprite[] = [];

  const rebuildSprites = (): void => {
    for (const s of sprites) s.destroy();
    sprites = lights.map(() => {
      const s = new Sprite(falloff);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      lightRoot.addChild(s);
      return s;
    });
  };
  rebuildSprites();

  let rt: RenderTexture | null = null;
  let rtWidth = 0;
  let rtHeight = 0;
  const output = new Sprite(Texture.EMPTY);
  const blend = options.blend ?? 'multiply';
  output.blendMode = blend;
  lightingLayer.addChildAt(output, blend === 'multiply' ? 0 : Math.min(1, lightingLayer.children.length));

  const redrawAmbient = (): void => {
    if (rtWidth <= 0 || rtHeight <= 0) return;
    ambientRect.clear().rect(0, 0, rtWidth, rtHeight).fill(ambient);
  };

  const ensureTarget = (layout: StageLayout): void => {
    const w = Math.max(1, Math.round(layout.displayWidth));
    const h = Math.max(1, Math.round(layout.displayHeight));
    if (rt && rtWidth === w && rtHeight === h) return;
    rt?.destroy(true);
    rt = RenderTexture.create({ width: w, height: h });
    rtWidth = w;
    rtHeight = h;
    output.texture = rt;
    redrawAmbient();
  };

  const draw = (layout: StageLayout, elapsed: number): void => {
    ensureTarget(layout);
    const sc = layout.scale;
    lights.forEach((l, i) => {
      const s = sprites[i];
      if (!s) return;
      const f =
        stage.reducedMotion || !l.flicker
          ? 1
          : 1 + l.flicker * (0.6 * Math.sin(elapsed * 7.3 + i * 1.9) + 0.4 * Math.sin(elapsed * 13.1 + i));
      s.position.set(l.x * sc, l.y * sc);
      s.width = l.radius * 2 * sc * (1 + (f - 1) * 0.25);
      s.height = l.radius * 2 * (l.squash ?? 0.62) * sc * (1 + (f - 1) * 0.25);
      s.tint = l.color;
      s.alpha = Math.max(0, Math.min(1, l.intensity * f));
    });
    renderer.render({ container: scene, target: rt!, clear: true });
  };

  draw(stage.getLayout(), 0);
  const unsubTick = stage.onTick((_dt, elapsed, layout) => draw(layout, elapsed));
  const unsubResize = stage.onResize((layout) => draw(layout, 0));

  return {
    setLights(next) {
      lights = next;
      if (sprites.length !== lights.length) rebuildSprites();
    },
    setAmbient(nextAmbient) {
      ambient = nextAmbient;
      redrawAmbient();
    },
    destroy() {
      unsubTick();
      unsubResize();
      output.destroy();
      scene.destroy({ children: true });
      rt?.destroy(true);
      falloff.destroy(true);
    },
  };
}
