import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HD_PIXEL_LAYERS,
  DEFAULT_HD_PIXEL_VIEWPORT,
  FloatingTextLayout,
  artToSim,
  computeStageLayout,
  createBannerStagger,
  createHighlightTracker,
  isPixelLayerSpec,
  resolveViewportConfig,
  screenToSim,
  simToArt,
  simToNativeLayer,
  simToScreen,
} from '@game-kit/plugin-pixel-stage/pure';

describe('@game-kit/plugin-pixel-stage/pure', () => {
  it('computes exact integer and fractional fill layouts and round-trips coordinates', () => {
    const hd = computeStageLayout(1920, 1080, 'fullscreen');
    expect(hd.scale).toBe(1);
    expect(hd.pixelExact).toBe(true);
    expect(hd.offsetX).toBe(0);
    expect(hd.offsetY).toBe(0);
    expect(hd.worldRect).toEqual({ x: 60, y: 90, width: 1800, height: 900 });

    const uhd = computeStageLayout(3840, 2160, 'fullscreen');
    expect(uhd.scale).toBe(2);
    expect(uhd.pixelExact).toBe(true);

    const p720 = computeStageLayout(1280, 720, 'embedded');
    expect(p720.pixelExact).toBe(false);
    expect(p720.displayWidth).toBe(1280);
    expect(p720.displayHeight).toBe(720);

    // Coordinate round-trips: sim -> art -> sim and sim -> screen -> sim
    const art = simToArt(600, 300, DEFAULT_HD_PIXEL_VIEWPORT);
    expect(art).toEqual({ x: 960, y: 540 });
    expect(artToSim(art.x, art.y)).toEqual({ x: 600, y: 300 });

    const letterboxed = computeStageLayout(1920, 1200, 'fullscreen');
    expect(letterboxed.offsetY).toBe(60);
    const scr = simToScreen(letterboxed, 300, 150);
    const back = screenToSim(letterboxed, scr.x, scr.y);
    expect(back.x).toBeCloseTo(300, 5);
    expect(back.y).toBeCloseTo(150, 5);

    const native = simToNativeLayer(letterboxed, 600, 300);
    expect(native).toEqual({ x: 960, y: 540 });

    // Custom viewport dimensions work independently of 1920x1080
    const customVp = resolveViewportConfig({ artWidth: 640, artHeight: 360 });
    expect(customVp).toEqual({
      artWidth: 640,
      artHeight: 360,
      worldOriginX: 0,
      worldOriginY: 0,
      worldWidth: 640,
      worldHeight: 360,
      simWidth: 640,
      simHeight: 360,
    });
    expect(computeStageLayout(1280, 720, 'fullscreen', customVp).pixelExact).toBe(true);
    expect(DEFAULT_HD_PIXEL_LAYERS.filter(isPixelLayerSpec).map((l) => l.name)).toEqual([
      'backdrop',
      'floor',
      'groundMark',
      'units',
    ]);
  });

  it('places floating text labels without overlapping previously reserved regions', () => {
    const layout = new FloatingTextLayout({ width: 640, height: 360, cellSize: 8 });
    layout.reset(20);

    const p1 = layout.place(320, 180, 48, 20, 0);
    const p2 = layout.place(320, 180, 48, 20, 0);
    const p3 = layout.place(320, 180, 48, 20, -1);

    expect(p1).not.toBeNull();
    expect(p2).not.toBeNull();
    expect(p3).not.toBeNull();
    // p1 and p2 must not sit at the exact same spot
    expect(p1!.x !== p2!.x || p1!.y !== p2!.y).toBe(true);
    // p3 fans left from x=320
    expect(p3!.x).toBeLessThan(320);
  });

  it('staggers overlapping overhead banners with topLimit fallback and anti-jitter hysteresis', () => {
    const stagger = createBannerStagger({
      boxWidth: 34,
      boxHeight: 51,
      gap: 1,
      poleStub: 6,
      footClearance: 2,
      hysteresis: 4,
    });

    // Two banners at identical x: second stacks above first
    const stacked = stagger.place(
      [
        { key: 1, x: 400, topY: 300 },
        { key: 2, x: 400, topY: 300 },
      ],
      80,
    );
    expect(stacked.get(2)!.top).toBe(stacked.get(1)!.top - 52);

    // Move banner 2 just 35px right (boxWidth 34 + 1px gap < hysteresis 4px) -> stays staggered!
    const stillStacked = stagger.place(
      [
        { key: 1, x: 400, topY: 300 },
        { key: 2, x: 435, topY: 300 },
      ],
      80,
    );
    expect(stillStacked.get(2)!.top).toBe(stillStacked.get(1)!.top - 52);

    // Move banner 2 beyond boxWidth + hysteresis (39px) -> unstacks cleanly
    const unstacked = stagger.place(
      [
        { key: 1, x: 400, topY: 300 },
        { key: 2, x: 439, topY: 300 },
      ],
      80,
    );
    expect(unstacked.get(2)!.top).toBe(unstacked.get(1)!.top);

    // Near topLimit, blocked banner drops below blocker instead of crossing limit
    const clamped = stagger.place(
      [
        { key: 1, x: 400, topY: 140 },
        { key: 2, x: 400, topY: 140 },
      ],
      100,
    );
    expect(clamped.get(1)!.top).toBe(100);
    expect(clamped.get(2)!.top).toBe(152);
  });

  it('tracks highlight progress and expires completed flashes', () => {
    const hl = createHighlightTracker();
    hl.start(7, 1000, 200);
    expect(hl.any(1050)).toBe(true);
    expect(hl.progress(7, 1100)).toBeCloseTo(0.5);
    expect(hl.progress(7, 1200)).toBeNull();
    expect(hl.any(1200)).toBe(false);
  });
});
