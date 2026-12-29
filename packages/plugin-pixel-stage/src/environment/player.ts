import { Sprite, Texture } from 'pixi.js';
import type { PixelStage } from '../stage';
import type { PixelEnvironmentLook, PixelEnvironmentMode, PixelEnvironmentScene, PixelRipple, Pixels } from './model';
import { EnvironmentRenderer } from './renderer';
import { layerSizes, validatePixelEnvironmentLook, validatePixelEnvironmentScene } from './validate';

export interface PixelEnvironment {
  readonly scene: PixelEnvironmentScene;
  readonly canvas: HTMLCanvasElement;
  /** Reconstruct a frame at an absolute time in seconds. No game state or previous frame required. */
  draw(time: number, look?: PixelEnvironmentLook, mode?: PixelEnvironmentMode, ripples?: readonly PixelRipple[]): void;
  destroy(): void;
}

const noRipples: readonly PixelRipple[] = [];

async function response(url: string | URL, signal?: AbortSignal): Promise<Response> {
  const result = await fetch(url, { signal });
  if (!result.ok) throw new Error(`Pixel B: ${result.status} loading ${url}`);
  return result;
}

/** Decode each native layer once. A shared scratch surface is discarded before the first frame. */
async function loadLayers(scene: PixelEnvironmentScene, base: string, signal?: AbortSignal) {
  const scratch = document.createElement('canvas');
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Pixel B requires a 2D canvas');
  const art = new Map<string, Pixels>();
  const sizes = layerSizes(scene);
  scratch.width = Math.max(...Array.from(sizes.values(), size => size[0]));
  scratch.height = Math.max(...Array.from(sizes.values(), size => size[1]));
  ctx.globalCompositeOperation = 'copy';
  const queue = sizes.entries();
  async function worker() {
    for (const [key, [w, h]] of queue) {
      const url = new URL(scene.files[key]!, base);
      const png = await (await response(url, signal)).blob();
      const bitmap = await createImageBitmap(png, { colorSpaceConversion: 'none' });
      try {
        if (bitmap.width !== w || bitmap.height !== h) throw new Error(`Pixel B: expected ${w}×${h} for ${key}`);
        ctx!.drawImage(bitmap, 0, 0);
        art.set(key, ctx!.getImageData(0, 0, w, h).data);
      } finally {
        bitmap.close();
      }
    }
  }
  // Bound concurrent bitmap allocations even on a large atlas.
  await Promise.all([worker(), worker(), worker()]);
  scratch.width = scratch.height = 0;
  return art;
}

export async function loadPixelEnvironment(url: string | URL, signal?: AbortSignal): Promise<PixelEnvironment> {
  const manifest = await response(url, signal);
  const scene: unknown = await manifest.json();
  validatePixelEnvironmentScene(scene);
  const art = await loadLayers(scene, manifest.url, signal);
  signal?.throwIfAborted();
  return createPlayer(scene, new EnvironmentRenderer(scene, art));
}

function createPlayer(scene: PixelEnvironmentScene, kernel: EnvironmentRenderer | undefined): PixelEnvironment {
  const canvas = document.createElement('canvas');
  canvas.width = scene.width;
  canvas.height = scene.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Pixel B requires a 2D canvas');
  let frame: ImageData | undefined = ctx.createImageData(scene.width, scene.height);
  return {
    scene, canvas,
    draw(time, look = scene.look, mode = 'full', ripples = noRipples) {
      if (!kernel || !frame) throw new Error('Pixel B environment destroyed');
      if (!Number.isFinite(time) || time < 0) throw new RangeError('Expected nonnegative environment time');
      validatePixelEnvironmentLook(look, scene.lamps.length);
      if (mode !== 'original' && mode !== 'water' && mode !== 'full') throw new TypeError('Invalid environment mode');
      for (const {x, y, age, radius} of ripples) {
        if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(age) && age >= 0 && age <= 1 &&
          Number.isFinite(radius) && radius > 0 && radius <= Math.max(scene.width, scene.height))) {
          throw new RangeError('Invalid Pixel B ripple');
        }
      }
      kernel.paint(frame.data, time, look, mode, ripples);
      ctx.putImageData(frame, 0, 0);
    },
    destroy() {
      if (!kernel) return;
      kernel = undefined;
      frame = undefined;
      canvas.width = canvas.height = 0;
    },
  };
}

export interface PixelEnvironmentLayer {
  readonly sprite: Sprite;
  playing: boolean;
  look: PixelEnvironmentLook;
  mode: PixelEnvironmentMode;
  readonly time: number;
  /** Draw immediately. Set playing=false to keep control of the clock and interactive ripple sources. */
  draw(time: number, ripples?: readonly PixelRipple[]): void;
  destroy(): void;
}

/** Transfers ownership of the player to one pixel-space layer. Destroying the stage also releases it. */
export function mountPixelEnvironment<TLayer extends string>(
  stage: PixelStage<TLayer>, player: PixelEnvironment,
  options: { layerName?: TLayer; playing?: boolean } = {},
): PixelEnvironmentLayer {
  const parent = stage.getLayer(options.layerName ?? 'backdrop' as TLayer);
  const texture = Texture.from(player.canvas, true);
  stage.trackPixelSource(texture.source, 'nearest');
  const sprite = new Sprite(texture);
  parent.addChild(sprite);
  let time = 0;
  const layer: PixelEnvironmentLayer = {
    sprite, playing: options.playing ?? true, look: { ...player.scene.look }, mode: 'full',
    get time() { return time; },
    draw(seconds, ripples) {
      player.draw(seconds, layer.look, stage.reducedMotion ? 'original' : layer.mode, ripples);
      time = seconds;
      texture.source.update();
    },
    destroy() {
      if (!sprite.destroyed) sprite.destroy({ texture: true, textureSource: true });
    },
  };
  const stop = stage.onTick(dt => {
    if (layer.playing && !stage.reducedMotion) layer.draw(time + dt);
    else if (reduced !== stage.reducedMotion) layer.draw(time);
    reduced = stage.reducedMotion;
  });
  let reduced = stage.reducedMotion;
  sprite.once('destroyed', () => {
    stop();
    player.destroy();
  });
  layer.draw(0);
  return layer;
}
