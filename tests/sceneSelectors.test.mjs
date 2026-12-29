import { describe, expect, it } from 'vitest';
import { composeScenes } from '../tools/asset-pipelines/scene/compose.mjs';
import { lightEdit } from '../tools/asset-pipelines/scene/selection.mjs';
import lamp from '../tools/asset-pipelines/scene/lamp-edit.json' with { type: 'json' };
import { digest } from '../tools/asset-pipelines/selection/scene-view.mjs';

const recipe = { ...lamp, protect: [2] };
function desk() {
  const light = { on: 'lamp', at: [2, -1], radius: [3, 3], power: .2 };
  const lights = [light, { ...light, radius: [2, 2] }, { ...light, power: 0 }];
  return {
    width: 24, height: 24, materials: { wood: { face: '#202020' } },
    themes: { day: {}, night: {} }, variants: { wide: { lamp: 'wide' } },
    lights: { day: lights, night: lights },
    layout: [{ id: 'countertop', at: [0, 0] }, { id: 'lamp', at: [10, 13], on: 'countertop' }],
    draw({ keys, part, pxl: { rect } }) {
      for (const [id, w, anchor] of [['countertop', 24, 0], ['lamp', 3, 1], ['wide', 7, 3]]) {
        part(id, { w, h: w, anchor: [anchor, anchor] }, rect(0, 0, w, w, keys.wood.face));
      }
    },
  };
}

function plan(scene, input = recipe, apply = false) {
  const edit = lightEdit(scene, input, apply, 'source');
  const frames = [];
  for (const frame of composeScenes(scene)) {
    if (frame.theme === edit.period) frames.push(edit.frame(frame));
  }
  const manifest = { lights: scene.lights };
  const ticket = edit.finish(manifest, new Map());
  return { ticket, frames, manifest };
}

describe('scene light edits', () => {
  it('normalizes text to a replayable rule and enforces the existing scene vocabulary', () => {
    const scene = desk();
    const rule = 'select light where power > 0 and some anchoredTo(some supportedBy(id == "countertop"))';
    const { ticket } = plan(scene, { ...recipe, rule });
    expect(ticket.recipe.rule).toEqual(lamp.rule);
    expect(plan(scene, JSON.parse(JSON.stringify(ticket)), true).manifest.lights.night.map(r => r.color))
      .toEqual([lamp.color, lamp.color, undefined]);
    expect(() => plan(scene, { ...recipe, rule: 'select light where power >= 0' })).toThrow(/UNSUPPORTED/);
    expect(() => plan(scene, { ...recipe, rule: 'select light where some supportedBy(id == "lamp")' })).toThrow(/UNSUPPORTED/);
  });

  it('resolves offsets from the foot, marks co-located identities and edits one theme without mutating shared arrays', () => {
    const scene = desk();
    const preview = plan(scene);
    const applied = plan(scene, JSON.parse(JSON.stringify(preview.ticket)), true);
    expect(preview.ticket.views.map(v => [v.variant, v.yes])).toEqual([['base', [0, 1]], ['wide', [0, 1]]]);
    for (const view of preview.ticket.views) {
      expect(view.rows[0]).toMatchObject({ point: [12, 12], anchoredTo: 'lamp', supportedBy: 'countertop' });
      expect(view.rows[2]).toMatchObject({ protected: true, selected: false, clauses: [false, true] });
    }
    for (const [i, { image, marked }] of preview.frames.entries()) {
      for (const x of [12, 16, 20]) expect(marked.get(x, 12)).not.toBe(image.get(x, 12));
      expect(applied.frames[i].image.get(12, 12)).not.toBe(image.get(12, 12));
      expect(preview.frames[i].proposal.px).toEqual(applied.frames[i].image.px);
      expect(preview.ticket.views[i].changed).toBe(image.px.filter((p, j) => applied.frames[i].image.px[j] !== p).length);
    }
    expect(applied.manifest.lights.night.map(row => row.color)).toEqual([lamp.color, lamp.color, undefined]);
    expect(applied.manifest.lights.day).toEqual(desk().lights.day);
    expect(scene.lights).toEqual(desk().lights);
  });

  it('reselects every variant even if a modified target list has a matching outer digest', () => {
    const scene = desk();
    const { ticket } = plan(scene);
    ticket.views[1].yes.pop();
    delete ticket.digest;
    ticket.digest = digest(JSON.stringify(ticket));
    expect(() => plan(scene, ticket, true)).toThrow(/STALE.*wide/);
    expect(scene.lights).toEqual(desk().lights);
  });

  it('rejects recipe drift and moved sources before applying the old decision', () => {
    const scene = desk();
    const { ticket } = plan(scene, structuredClone(recipe));
    scene.layout[1].at[0]++;
    expect(() => plan(scene, ticket, true)).toThrow(/STALE.*base/);
    ticket.recipe.color[0]++;
    expect(() => plan(desk(), ticket, true)).toThrow(/STALE.*digest/);
  });

  it.each([
    [{ variants: ['base'] }, 'UNSUPPORTED'],
    [{ field: 'power' }, 'UNSUPPORTED'],
    [{ rule: { ...recipe.rule, kind: 'placement' } }, 'UNSUPPORTED'],
    [{ color: [1, 2, 256] }, 'INVALID'],
    [{ protect: [3] }, 'INVALID'],
    [{ protect: [1] }, 'PROTECTED'],
    [{ unique: true }, 'AMBIGUOUS'],
    [{ rule: { ...recipe.rule, where: { test: ['power', 'gt', 1] } } }, 'EMPTY'],
  ])('rejects %j with %s', (change, code) => {
    expect(() => plan(desk(), { ...recipe, ...change })).toThrow(code);
  });
});
