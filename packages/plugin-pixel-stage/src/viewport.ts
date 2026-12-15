/**
 * Pure orthographic coordinate and fill-scale layout helpers for a hybrid pixel + native-resolution stage.
 * Zero DOM or PixiJS dependencies so unit tests and headless simulations can import it directly.
 */

export interface StageViewportConfig {
  /** Logical art canvas width in art pixels (default: 1920). */
  readonly artWidth: number;
  /** Logical art canvas height in art pixels (default: 1080). */
  readonly artHeight: number;
  /** Playfield / world origin X inside the art canvas (default: 60). */
  readonly worldOriginX: number;
  /** Playfield / world origin Y inside the art canvas (default: 90). */
  readonly worldOriginY: number;
  /** Playfield / world width in art pixels (default: 1800). */
  readonly worldWidth: number;
  /** Playfield / world height in art pixels (default: 900). */
  readonly worldHeight: number;
  /** Simulation space width mapped linearly onto `worldWidth` (default: 1200). */
  readonly simWidth: number;
  /** Simulation space height mapped linearly onto `worldHeight` (default: 600). */
  readonly simHeight: number;
}

export const DEFAULT_HD_PIXEL_VIEWPORT: StageViewportConfig = {
  artWidth: 1920,
  artHeight: 1080,
  worldOriginX: 60,
  worldOriginY: 90,
  worldWidth: 1800,
  worldHeight: 900,
  simWidth: 1200,
  simHeight: 600,
};

export type StageMode = 'embedded' | 'fullscreen';

export interface StageRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StageLayout {
  readonly mode: StageMode;
  readonly viewport: StageViewportConfig;
  readonly containerWidth: number;
  readonly containerHeight: number;
  /** Screen pixels per art pixel. */
  readonly scale: number;
  /** True when scale is a whole number so pixel art lands on exact integer screen pixels. */
  readonly pixelExact: boolean;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly worldRect: StageRect;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export function resolveViewportConfig(partial?: Partial<StageViewportConfig>): StageViewportConfig {
  if (!partial) return DEFAULT_HD_PIXEL_VIEWPORT;
  const artWidth = partial.artWidth ?? DEFAULT_HD_PIXEL_VIEWPORT.artWidth;
  const artHeight = partial.artHeight ?? DEFAULT_HD_PIXEL_VIEWPORT.artHeight;
  const worldOriginX = partial.worldOriginX ?? 0;
  const worldOriginY = partial.worldOriginY ?? 0;
  const worldWidth = partial.worldWidth ?? artWidth - worldOriginX * 2;
  const worldHeight = partial.worldHeight ?? artHeight - worldOriginY * 2;
  const simWidth = partial.simWidth ?? worldWidth;
  const simHeight = partial.simHeight ?? worldHeight;
  return { artWidth, artHeight, worldOriginX, worldOriginY, worldWidth, worldHeight, simWidth, simHeight };
}

export function computeStageLayout(
  containerWidth: number,
  containerHeight: number,
  mode: StageMode,
  viewport: StageViewportConfig = DEFAULT_HD_PIXEL_VIEWPORT,
): StageLayout {
  const safeW = Math.max(1, Math.floor(containerWidth));
  const safeH = Math.max(1, Math.floor(containerHeight));
  const scale = Math.min(safeW / viewport.artWidth, safeH / viewport.artHeight);
  const displayWidth = Math.round(viewport.artWidth * scale);
  const displayHeight = Math.round(viewport.artHeight * scale);
  const offsetX = Math.floor((safeW - displayWidth) / 2);
  const offsetY = Math.floor((safeH - displayHeight) / 2);

  return {
    mode,
    viewport,
    containerWidth: safeW,
    containerHeight: safeH,
    scale,
    pixelExact: Number.isInteger(scale),
    displayWidth,
    displayHeight,
    offsetX,
    offsetY,
    worldRect: {
      x: offsetX + viewport.worldOriginX * scale,
      y: offsetY + viewport.worldOriginY * scale,
      width: viewport.worldWidth * scale,
      height: viewport.worldHeight * scale,
    },
  };
}

export function simToArt(
  simX: number,
  simY: number,
  viewport: StageViewportConfig = DEFAULT_HD_PIXEL_VIEWPORT,
): Point2D {
  return {
    x: viewport.worldOriginX + (simX / viewport.simWidth) * viewport.worldWidth,
    y: viewport.worldOriginY + (simY / viewport.simHeight) * viewport.worldHeight,
  };
}

export function artToSim(
  artX: number,
  artY: number,
  viewport: StageViewportConfig = DEFAULT_HD_PIXEL_VIEWPORT,
): Point2D {
  return {
    x: ((artX - viewport.worldOriginX) / viewport.worldWidth) * viewport.simWidth,
    y: ((artY - viewport.worldOriginY) / viewport.worldHeight) * viewport.simHeight,
  };
}

export function simToScreen(layout: StageLayout, simX: number, simY: number): Point2D {
  const art = simToArt(simX, simY, layout.viewport);
  return {
    x: layout.offsetX + art.x * layout.scale,
    y: layout.offsetY + art.y * layout.scale,
  };
}

/**
 * Maps simulation coordinates into a native-resolution layer whose container already sits at
 * `(layout.offsetX + camOffsetX, layout.offsetY + camOffsetY)`.
 */
export function simToNativeLayer(layout: StageLayout, simX: number, simY: number): Point2D {
  const art = simToArt(simX, simY, layout.viewport);
  return {
    x: art.x * layout.scale,
    y: art.y * layout.scale,
  };
}

export function screenToSim(layout: StageLayout, screenX: number, screenY: number): Point2D {
  const artX = (screenX - layout.offsetX) / layout.scale;
  const artY = (screenY - layout.offsetY) / layout.scale;
  return artToSim(artX, artY, layout.viewport);
}
