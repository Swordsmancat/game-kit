import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import {
  DEFAULT_HD_PIXEL_LAYERS,
  DEFAULT_HD_PIXEL_VIEWPORT,
  FloatingTextLayout,
  SPREAD_LEVELS,
  artToSim,
  buildPalette,
  buildPaletteLUT,
  computeStageLayout,
  createBannerStagger,
  createHighlightTracker,
  extractVisualBibleColors,
  hexToLinear,
  hexToOklab,
  isPixelLayerSpec,
  litRamp,
  mixRamps,
  nearestPaletteColor,
  oklabToHex,
  rampFrom,
  resolveViewportConfig,
  screenToSim,
  simToArt,
  simToNativeLayer,
  simToScreen,
  spreadThreshold,
} from '@game-kit/plugin-pixel-stage/pure';
import {
  createNormalLightFilter,
  createPaletteSnapFilter,
} from '@game-kit/plugin-pixel-stage';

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

  it('builds Oklab hue-shifted ramps, light-mix ramps, pinned 2D-strip palette LUTs, and 64-level ordered spread thresholds (D5 pure)', () => {
    // Oklab round-trip accuracy
    const sample = 0xd98a2b;
    const [L, A, B] = hexToOklab(sample);
    const back = oklabToHex(L, A, B);
    expect(Math.abs(((back >> 16) & 255) - ((sample >> 16) & 255))).toBeLessThanOrEqual(1);
    expect(Math.abs(((back >> 8) & 255) - ((sample >> 8) & 255))).toBeLessThanOrEqual(1);
    expect(Math.abs((back & 255) - (sample & 255))).toBeLessThanOrEqual(1);

    // Ramp & light-mix generation (warm amber lamp on cool slate stone)
    const stone = rampFrom([0x10141f, 0x3b4863, 0x9aa8bf], 6);
    expect(stone.length).toBe(6);
    const warmLight = hexToLinear(0xffb85c);
    const litStone = litRamp(stone, [warmLight[0] * 1.4, warmLight[1] * 1.4, warmLight[2] * 1.4], {
      fill: [0.1, 0.1, 0.12],
      steps: 5,
    });
    expect(litStone.length).toBeGreaterThanOrEqual(3);
    expect(mixRamps([stone], [warmLight]).length).toBe(1);

    const bibleCols = extractVisualBibleColors({
      palette_tokens: {
        bg: { hex: ['#0e1118', '#171c26'] },
        accent: { hex: ['#d98a2b', '#ffe394'] },
      },
    });
    const palette = buildPalette({ ramps: [stone, litStone], colors: bibleCols });
    expect(palette.length).toBeGreaterThanOrEqual(10);
    expect(palette.length).toBeLessThanOrEqual(256);

    // Nearest palette color lookup & LUT pinning
    expect(nearestPaletteColor(palette, 0x0e1118)).toBe(0x0e1118);
    const lut = buildPaletteLUT(palette, { size: 16 });
    expect(lut.size).toBe(16);
    expect(lut.stripWidth).toBe(256);
    expect(lut.stripHeight).toBe(16);
    expect(lut.data.length).toBe(16 * 16 * 16 * 4);
    expect(lut.paletteRgba.length).toBe(256 * 4);

    // Every exact palette entry's cell is pinned to itself with t=0
    for (let i = 0; i < palette.length; i += 1) {
      const c = palette[i]!;
      const rx = Math.min(15, Math.floor((((c >> 16) & 255) / 256) * 16));
      const gx = Math.min(15, Math.floor((((c >> 8) & 255) / 256) * 16));
      const bx = Math.min(15, Math.floor(((c & 255) / 256) * 16));
      const off = (gx * lut.stripWidth + bx * 16 + rx) * 4;
      expect(lut.data[off]).toBe(lut.data[off + 1]);
      expect(lut.data[off + 2]).toBe(0);
    }

    // Ordered spread threshold covers all 64 levels uniformly across an 8x8 cell block
    const seen = new Set<number>();
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const thr = spreadThreshold(x * 2, y * 2, 2, 0);
        expect(thr).toBeGreaterThan(0);
        expect(thr).toBeLessThan(1);
        seen.add(Math.round(thr * SPREAD_LEVELS - 0.5));
      }
    }
    expect(seen.size).toBe(SPREAD_LEVELS);
  });

  it('constructs, updates, and disposes PixiJS v8 PaletteSnapFilter and NormalLightFilter cleanly (D5+D6 runtime)', () => {
    const prevDoc = (globalThis as Record<string, unknown>).document;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({ getContext: () => null }),
    };
    try {
      const palA = rampFrom([0x0e1118, 0x3b4863, 0xd98a2b, 0xffe394], 8);
      const palB = rampFrom([0x12091c, 0x4c285e, 0xd44b6a, 0xffd2d9], 8);

      const snap = createPaletteSnapFilter({
        palette: palA,
        paletteB: palB,
        size: 16,
        dither: 0.06,
        pixelScale: 2,
        spreadLevel: 0.25,
      });
      expect(snap.filter).toBeDefined();
      snap.setSpread(0.75, { cell: 2, turn: 7 });
      snap.setDither(0.04);
      snap.setPixelScale(3);
      snap.setScrollOffset(12, -8);
      snap.setPalette(palB, { size: 16 });
      snap.setPaletteB(null);
      snap.destroy();

      const normal = createNormalLightFilter({
        normalTexture: Texture.WHITE,
        ambientColor: 0x202838,
        ambientIntensity: 0.3,
        keyLight: { dir: [-0.5, -0.7, 0.5], color: 0xffe4c4, intensity: 1.2 },
        pointLights: [{ x: 16, y: 16, radius: 48, color: 0xff9b3d, intensity: 1.5 }],
        texSize: [32, 32],
      });
      expect(normal.filter).toBeDefined();
      normal.setAmbient(0x1a2030, 0.4);
      normal.setKeyLight({ dir: [0.4, -0.6, 0.6], color: 0x99ccff, intensity: 0.9, wrap: 0.3 });
      normal.setPointLights([
        { x: 8, y: 12, z: 8, radius: 36, color: 0x72e3d4, intensity: 1.2 },
        { x: 24, y: 20, radius: 32, color: 0xe65353, intensity: 1.0 },
      ]);
      normal.setRelief(1.3);
      normal.setLitClamp(0.85);
      normal.setNormalTexture(Texture.EMPTY);
      normal.destroy();
    } finally {
      if (prevDoc === undefined) delete (globalThis as Record<string, unknown>).document;
      else (globalThis as Record<string, unknown>).document = prevDoc;
    }
  });
});
