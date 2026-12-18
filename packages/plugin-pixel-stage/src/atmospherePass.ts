import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { PixelStage } from './stage';
import type { StageLayout } from './viewport';

export interface AtmospherePassOptions<TLayer extends string = string> {
  /** Global subtractive color-grade tint hex (e.g. `0x1b2436`). Default: `0x000000` (neutral). */
  readonly tintColor?: number;
  /** Global tint overlay opacity (`0..0.6`). Default: `0`. */
  readonly tintAlpha?: number;
  /** Edge vignette opacity (`0..0.85`). Default: `0.28`. */
  readonly vignetteAlpha?: number;
  /** Edge vignette RGB hex. Default: `0x05080f`. */
  readonly vignetteColor?: number;
  /** Inner clear radius fraction (`0.2..0.85`). Default: `0.52`. */
  readonly vignetteInnerRadius?: number;
  /** Target stage layer name. Default: `'lighting'`. */
  readonly layerName?: TLayer;
}

export interface AtmospherePass {
  setTint(color: number, alpha: number): void;
  setVignette(alpha: number): void;
  /** Brief tint pulse for high-impact feedback (no-op when `stage.reducedMotion` is enabled). */
  pulseTint(color: number, peakAlpha: number, durationMs?: number): void;
  destroy(): void;
}

function rgbCss(hex: number, alpha: number): string {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
}

function createVignetteTexture(color: number, innerRatio: number, size = 256): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const inner = Math.max(0.15, Math.min(0.85, innerRatio)) * half;
    const grad = ctx.createRadialGradient(half, half, inner, half, half, half * 1.15);
    grad.addColorStop(0, rgbCss(color, 0));
    grad.addColorStop(0.65, rgbCss(color, 0.35));
    grad.addColorStop(1, rgbCss(color, 1));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return Texture.from(canvas);
}

/**
 * Lightweight subtractive visual container pass (global tint + radial edge vignette).
 * Uses basic Pixi primitives only (no custom WebGL shaders, no 2D normal maps) so it stays
 * full-speed in mini-games and software renderers.
 */
export function createAtmospherePass<TLayer extends string>(
  stage: PixelStage<TLayer>,
  options: AtmospherePassOptions<TLayer> = {},
): AtmospherePass {
  const layer = stage.getLayer((options.layerName ?? 'lighting') as TLayer);
  const root = new Container();
  const tintRect = new Graphics();
  const pulseRect = new Graphics();
  const vignetteTex = createVignetteTexture(
    options.vignetteColor ?? 0x05080f,
    options.vignetteInnerRadius ?? 0.52,
  );
  const vignetteSprite = new Sprite(vignetteTex);

  let tintColor = options.tintColor ?? 0x000000;
  let tintAlpha = Math.max(0, Math.min(0.6, options.tintAlpha ?? 0));
  let vignetteAlpha = Math.max(0, Math.min(0.85, options.vignetteAlpha ?? 0.28));
  let pulseColor = 0xffffff;
  let pulsePeak = 0;
  let pulseRemainingSec = 0;
  let pulseDurationSec = 0;
  let width = 1;
  let height = 1;

  root.addChild(tintRect, vignetteSprite, pulseRect);
  layer.addChild(root);

  const redrawStatic = (): void => {
    tintRect.clear();
    if (tintAlpha > 0) {
      tintRect.rect(0, 0, width, height).fill({ color: tintColor, alpha: tintAlpha });
    }
    vignetteSprite.width = width;
    vignetteSprite.height = height;
    vignetteSprite.alpha = vignetteAlpha;
  };

  const syncLayout = (layout: StageLayout): void => {
    width = Math.max(1, Math.round(layout.displayWidth));
    height = Math.max(1, Math.round(layout.displayHeight));
    redrawStatic();
  };

  syncLayout(stage.getLayout());
  const unsubResize = stage.onResize(syncLayout);
  const unsubTick = stage.onTick((dtSec) => {
    if (pulseRemainingSec <= 0) return;
    pulseRemainingSec = Math.max(0, pulseRemainingSec - dtSec);
    pulseRect.clear();
    if (pulseRemainingSec > 0 && pulseDurationSec > 0) {
      const ratio = pulseRemainingSec / pulseDurationSec;
      pulseRect.rect(0, 0, width, height).fill({ color: pulseColor, alpha: pulsePeak * ratio });
    }
  });

  return {
    setTint(color, alpha) {
      tintColor = color;
      tintAlpha = Math.max(0, Math.min(0.6, alpha));
      redrawStatic();
    },
    setVignette(alpha) {
      vignetteAlpha = Math.max(0, Math.min(0.85, alpha));
      vignetteSprite.alpha = vignetteAlpha;
    },
    pulseTint(color, peakAlpha, durationMs = 140) {
      if (stage.reducedMotion || peakAlpha <= 0 || durationMs <= 0) return;
      pulseColor = color;
      pulsePeak = Math.max(0, Math.min(0.5, peakAlpha));
      pulseDurationSec = durationMs / 1000;
      pulseRemainingSec = pulseDurationSec;
      pulseRect.clear().rect(0, 0, width, height).fill({ color: pulseColor, alpha: pulsePeak });
    },
    destroy() {
      unsubTick();
      unsubResize();
      root.destroy({ children: true });
      vignetteTex.destroy(true);
    },
  };
}
