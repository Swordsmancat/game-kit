import { materials, themes, brushes, paintSprite } from './paint.mjs'
import { registerShore, tide } from './shore.mjs'
import { registerAtelier } from './atelier.mjs'
import { registerWharf } from './wharf.mjs'

function lampLights(night) {
  const radius = night ? [24, 25] : [15, 14]
  const power = night ? .74 : .41
  return [
    { on: 'lamp', at: [0, -5], radius, power },
    { on: 'lamp', at: [0, -5], radius: [7, 8], power: .43, color: [255, 185, 80] },
    { on: 'streetlamp', at: [0, -40], radius, power, ...(night ? { reflect: 1 } : {}) },
    { on: 'streetlamp', at: [0, -40], radius: [7, 8], power: .43, color: [255, 185, 80] },
  ]
}

const lights = {
  day: [
    { at: [65, 28], radius: [92, 56], power: .12, color: [255, 190, 87] },
    { on: 'window', at: [2, -5], radius: [38, 43], power: .12, color: [255, 221, 125] },
    { at: [66, 163], radius: [96, 49], power: .10, color: [255, 200, 102] },
    { on: 'greenhouse', at: [15, -68], radius: [65, 35], power: .12, color: [128, 246, 255] },
    ...lampLights(false),
  ],
  night: [
    { on: 'window', at: [0, 0], radius: [48, 48], power: .39 },
    { on: 'atelier', at: [-76, -60], radius: [20, 20], power: .43 },
    { on: 'atelier', at: [19, -32], radius: [21, 21], power: .34 },
    { on: 'atelier', at: [42, -44], radius: [18, 18], power: .37 },
    { on: 'atelier', at: [29, -101], radius: [15, 15], power: .38 },
    { on: 'greenhouse', at: [10, -29], radius: [36, 36], power: .28 },
    { on: 'greenhouse', at: [39, -45], radius: [34, 34], power: .21 },
    { on: 'streetlamp', at: [7, 6], radius: [29, 29], power: .38 },
    { on: 'lamp', at: [-5, 23], radius: [24, 24], power: .31 },
    { on: 'wares', at: [-18, -16], radius: [15, 15], power: .46 },
    { on: 'gate', at: [-22, -53], radius: [16, 17], power: .54, reflect: .55 },
    { on: 'messenger', at: [1, -6], radius: [23, 12], power: .21 },
    // These streaks are offset horizontally from their sources.
    { on: 'lamp', at: [-2, -5], radius: [1, 1], power: 0, reflect: .82 },
    { on: 'greenhouse', at: [35, -45], radius: [1, 1], power: 0, reflect: .39 },
    ...lampLights(true),
  ],
}

export default function tidemill({ P }) {
  const sprites = new Map()
  function register(id, [x, y, w, h], anchor, paint) {
    sprites.set(id, { x, y, w, h, anchor, paint })
  }
  registerShore(register)
  registerAtelier(register)
  registerWharf(register)

  // Preserve the street drawing's original position unless an object is placed explicitly.
  function place(id) {
    const { x, y, anchor } = sprites.get(id)
    return { id, at: [x + anchor[0], y + anchor[1]] }
  }
  const layout = [
    place('sea'), place('harbor'), place('quay'), place('gate'), place('greenhouse'),
    place('atelier'), place('window'), place('counter'), place('countertop'), place('wares'),
    { id: 'lamp', at: [117, 120], rise: 15, on: 'countertop' },
    place('goods'), place('cargo'), place('moorings'),
    { id: 'streetlamp', at: [204, 161], rise: 53, on: 'quay' },
    { id: 'messenger', at: [130, 172], rise: 25, on: 'quay' },
    { id: 'boat', at: [271, 203], on: 'sea' },
    place('sparkles'),
  ]

  function draw({ keys, part }) {
    const tools = brushes(keys, P.hash)
    for (const [id, { x, y, w, h, anchor, paint }] of sprites) {
      part(id, { w, h, anchor }, c => paintSprite(c, x, y, tools, paint))
    }
  }

  return {
    title: '灯潮巷 · 观星师的铺子', width: 320, height: 224,
    materials, themes, draw, layout, variants: { moon: { window: 'moon' } },
    sun: [.68, .32],
    water: { surface: 'sea', line: tide, ramp: 'water', hull: 'boat', exposure: { day: 96, night: 62 } },
    lights,
  }
}
