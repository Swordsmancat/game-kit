import { describe, expect, it } from 'vitest';
import { createSelectorLanguage, SelectorDiagnostic } from '@game-kit/plugin-selector/pure';
import { generateSelector } from '@game-kit/plugin-selector/generate';
import {
  spatialAdjacent, spatialAtEdge, spatialDomain, spatialFaces, spatialGap, spatialInside, spatialKinds,
  spatialOccluded, spatialView, type SpatialRow,
} from '../packages/plugin-selector/src/spatial';

const language = createSelectorLanguage({ domains: { [spatialDomain]: spatialKinds } });
const board = { width: 20, height: 20, near: 2 };
const house = { id: 'h', type: 'building', x: 2, y: 2, width: 4, height: 3, facing: 'south', opaque: true, marked: false };
const river = { ...house, id: 'r', type: 'river', x: 8, y: 0, width: 2, height: 20, opaque: false };
const tree = { ...house, id: 't', type: 'tree', x: 12 };

describe('map geometry', () => {
  it('distinguishes shared sides, corners, overlap and diagonal separation', () => {
    const side = { x: 6, y: 4, width: 1, height: 1 };
    const corner = { ...side, y: 5 };
    expect(spatialAdjacent(house, side)).toBe(true);
    expect(spatialAdjacent(side, house)).toBe(true);
    expect(spatialAdjacent(house, corner)).toBe(false);
    expect(spatialAdjacent(house, { ...side, x: 5.5 })).toBe(false);
    expect(spatialGap(house, corner)).toBe(0);
    expect(spatialGap(house, { ...side, x: 9, y: 9 })).toBe(5);
  });

  it('includes a shared boundary from inside and excludes a box straddling it', () => {
    const inner = { x: 3, y: 3, width: 1, height: 1 };
    expect(spatialInside(inner, house)).toBe(true);
    expect(spatialAtEdge(inner, house)).toBe(false);
    expect(spatialAtEdge({ ...inner, width: 3 }, house)).toBe(true);
    expect(spatialInside({ ...inner, width: 3.01 }, house)).toBe(false);
    expect(spatialAtEdge({ ...inner, width: 3.01 }, house)).toBe(false);
  });

  it('uses explicit facing with south down, including diagonals but excluding coincident centers', () => {
    const diagonal = { ...house, x: 4, y: 4 };
    expect(spatialFaces(house, 'south', diagonal)).toBe(true);
    expect(spatialFaces(house, 'east', diagonal)).toBe(true);
    expect(spatialFaces(diagonal, 'north', house)).toBe(true);
    expect(spatialFaces(diagonal, 'west', house)).toBe(true);
    expect(spatialFaces(house, 'south', { ...diagonal, x: 4.01 })).toBe(false);
    expect(spatialFaces(house, 'north', diagonal)).toBe(false);
    expect(spatialFaces(house, 'east', { ...house, x: 3, width: 2 })).toBe(false);
  });

  it('clips the center segment in both directions and counts a grazing third body', () => {
    const a = { x: 0, y: 0, width: 2, height: 2, opaque: true };
    const b = { ...a, x: 8 };
    const middle = { ...a, x: 4, y: 1 };
    expect(spatialOccluded(a, b, [a, b, { ...middle, opaque: false }])).toBe(false);
    expect(spatialOccluded(b, a, [middle])).toBe(true);
    expect(spatialOccluded(a, b, [{ ...middle, y: 1.01 }, { ...middle, x: 9 }, { ...middle, x: -3 }])).toBe(false);
    expect(spatialOccluded({ ...a, y: 8 }, a, [{ ...a, y: 4 }])).toBe(true);
    expect(spatialOccluded(a, { ...b, y: 8 }, [{ ...a, x: 5, y: 3 }])).toBe(true);
    expect(spatialOccluded(a, { ...b, y: 8 }, [{ ...a, x: 5, y: 2.99 }])).toBe(false);
    expect(spatialOccluded(a, { ...a }, [{ ...a }])).toBe(false);
  });
});

describe('map/v1 selectors', () => {
  it('keeps the building as the result and the river as the witness at the exact gap threshold', () => {
    const map = { ...board };
    const rows = [river, { ...house, id: 'far', x: 1 }, house, { ...house, id: 'large', height: 4 }];
    const view = spatialView(rows, map, 1);
    map.near = 0;
    const generated = generateSelector(language, { intent: '找出地图上靠近河流的建筑' });
    const buildings = language.compile(spatialDomain, generated.rule).select(view);
    expect(buildings).toMatchObject({ status: 'complete', yes: [2, 3] });
    const largest = language.compile(spatialDomain, 'select object where facing == "south" order by area desc limit 1');
    expect(largest.select(view, buildings.yes).yes).toEqual([3]);
    expect(language.compile(spatialDomain, 'select object where edge').select(view).yes).toEqual([0]);
  });

  it('separates map edges from containment at another object’s edge and never links an object to itself', () => {
    const inset = { ...tree, x: 3, y: 3, width: 1, height: 1 };
    const touching = { ...inset, id: 'outer', x: 2 };
    const view = spatialView([house, inset, touching], board, 'scene');
    const inside = language.compile(spatialDomain, 'select object where some inside(type == "building")');
    const edge = language.compile(spatialDomain, 'select object where not edge and some atEdge(type == "building")');
    expect(inside.select(view).yes).toEqual([1, 2]);
    expect(edge.select(view).yes).toEqual([2]);
    const adjacent = language.compile(spatialDomain, 'select object where some adjacent(type == "tree")');
    expect(adjacent.select(view).yes).toEqual([1, 2]);
  });

  it('uses out-of-scope blockers from the same revision and updates visibility on the next revision', () => {
    const wall = { ...house, id: 'w', type: 'wall', x: 8, y: 3, width: 1, height: 1 };
    const rows = [{ ...house, facing: 'east' }, tree, wall];
    const before = spatialView(rows, board, 1);
    wall.opaque = false;
    const after = spatialView(rows, board, 2);
    const blocked = language.compile(spatialDomain, 'select object where some faces(type == "tree") and some occluded(type == "tree")');
    const visible = language.compile(spatialDomain, 'select object where some visible(type == "tree")');
    expect(blocked.select(before, [0]).yes).toEqual([0]);
    expect(visible.select(before, [0]).yes).toEqual([]);
    expect(blocked.select(after, [0]).yes).toEqual([]);
    expect(visible.select(after, [0]).yes).toEqual([0]);
  });

  it('rejects invalid geometry, identity, enum values, undeclared fields and attempts to supply derived facts', () => {
    const { marked: _marked, ...missing } = house;
    const bad: SpatialRow[] = [
      missing, { ...house, id: ' ' }, { ...house, type: 'bridge' }, { ...house, facing: 'northwest' },
      { ...house, width: 0 }, { ...house, height: -1 }, { ...house, x: NaN }, { ...house, y: -1 },
      { ...house, x: 17 }, { ...house, height: Infinity }, { ...house, marked: 'true' }, { ...house, opaque: 1 },
      { ...house, area: 12 }, { ...house, edge: false }, { ...house, color: 'blue' },
    ];
    for (const row of bad) expect(() => spatialView([row], board, 1)).toThrow(SelectorDiagnostic);
    expect(() => spatialView([house, house], board, 1)).toThrow(expect.objectContaining({ code: 'DATA', path: 'rows[1].id' }));
    for (const change of [{ near: -1 }, { width: Infinity }, { height: 0 }, { near: NaN }]) {
      expect(() => spatialView([], { ...board, ...change }, 1)).toThrow(SelectorDiagnostic);
    }
    expect(() => spatialView([], board, NaN)).toThrow(SelectorDiagnostic);
  });
});
