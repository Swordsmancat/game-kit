import { describe, expect, it } from 'vitest';
import { composeScenes } from '../tools/asset-pipelines/scene/compose.mjs';

const colors = {
  glass: { ink: '#220022', face: '#808080' },
  oak: { ink: '#330000', face: '#808080' },
};
const oak = 0xff000033, gray = 0xff808080, glass = 0xff220022;

function desk(x) {
  return {
    width: 5, height: 4, materials: colors, sun: [1, 0],
    themes: { day: {}, night: { glass: { face: '#0088cc' } } },
    draw({ keys, part, pxl: { rect, px } }) {
      part('table', { w: 5, h: 2 }, rect(0, 0, 5, 2, keys.oak.face));
      part('vase', { w: 1, h: 1 }, px(0, 0, keys.glass.face));
      part('lamp', { w: 1, h: 2, anchor: [0, 1] }, rect(0, 0, 1, 2, keys.glass.ink));
      part('wide', { w: 3, h: 3, anchor: [1, 2] }, rect(0, 0, 3, 2, keys.glass.ink), px(1, 2, keys.glass.ink));
    },
    layout: [
      { id: 'table', at: [0, 2] }, { id: 'vase', at: [2, 2] },
      { id: 'lamp', at: [x, 2], rise: 1, on: 'table' },
    ],
    variants: { wide: { lamp: 'wide' } },
    lights: { day: [{ on: 'lamp', at: [0, -1], radius: [1, 1], color: [0, 255, 0], power: 1 }] },
  };
}

describe('PXL scene composition', () => {
  it('shades the actual material when two surfaces share RGB, leaving an occluding vase intact', () => {
    const [day, , night] = composeScenes(desk(1));
    expect(day.base.get(2, 2)).toBe(gray);
    expect(day.masks['lamp-receiver'].get(2, 2)).toBe(0);
    expect(day.masks['lamp-shadow'].get(2, 2)).toBe(0);
    expect(day.base.get(1, 3)).toBe(oak);
    expect(night.base.get(2, 2)).toBe(0xffcc8800);
    expect(night.base.get(3, 2)).toBe(gray);
  });

  it('keeps the foot, light and shadow attached across a larger replacement and a move across the canvas edge', () => {
    const [narrow, wide] = composeScenes(desk(0));
    expect(wide.nodes.get('lamp')).toMatchObject({ x: -1, y: 0, width: 3 });
    for (const frame of [narrow, wide]) {
      expect(frame.base.get(0, 2)).toBe(glass);
      expect(frame.lit.get(0, 1)).toBe(0xff22ff22);
      expect(frame.base.get(4, 2)).toBe(gray);
      expect(frame.base.get(0, 3)).toBe(oak);
    }
    const [moved] = composeScenes(desk(3));
    expect(moved.lit.get(0, 1)).toBe(0);
    expect(moved.lit.get(3, 1)).toBe(0xff22ff22);
    expect(moved.base.get(0, 3)).toBe(gray);
    expect(moved.base.get(4, 2)).toBe(oak);
  });

  it('keeps ripples and reflected light out of a foreground pier, including a gap in the pier', () => {
    const [frame] = composeScenes({
      width: 24, height: 10, materials: colors,
      draw({ part, keys, pxl: { rect, px } }) {
        part('lake', { w: 24, h: 10 }, rect(0, 0, 24, 10, keys.glass.face));
        part('shore', { w: 24, h: 5 }, rect(0, 0, 24, 5, keys.oak.ink));
        part('pier', { w: 3, h: 5 }, rect(0, 0, 3, 5, keys.oak.face), px(1, 1, '_'));
      },
      layout: [{ id: 'lake', at: [0, 0] }, { id: 'shore', at: [0, 0] }, { id: 'pier', at: [10, 5] }],
      water: { surface: 'lake', line: 5, ramp: 'glass' },
      lights: { default: [{ at: [11, 0], radius: [1, 1], power: 0, reflect: 1 }] },
    });
    expect(frame.masks['lake-visible'].get(11, 6)).toBe(0xffffffff);
    expect(frame.lit.get(11, 6)).not.toBe(frame.base.get(11, 6));
    expect(frame.masks.reflection.px.some(Boolean)).toBe(true);
    for (let y = 5; y < 10; y++) {
      for (let x = 10; x < 13; x++) {
        if (x === 11 && y === 6) continue;
        expect(frame.masks.reflection.get(x, y)).toBe(0);
        expect(frame.lit.get(x, y)).toBe(gray);
      }
    }
  });

  it('rejects ambiguous output names and broken placement references before rendering', () => {
    const scene = desk(0);
    const render = changes => composeScenes({ ...scene, ...changes }).next();
    expect(() => render({ variants: { '../outside': {} } })).toThrow(/Invalid variant/);
    expect(() => render({ variants: { BASE: {} } })).toThrow(/Duplicate variant/);
    expect(() => render({ variants: { dusk: { missing: 'wide' } } })).toThrow(/replacement target/);
    expect(() => render({ layout: scene.layout.toReversed() })).toThrow(/earlier surface/);
    expect(() => render({ themes: { day: { oak: { typo: '#000000' } } } })).toThrow(/oak.typo/);
  });
});
