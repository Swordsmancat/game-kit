export type Pair<T> = readonly [T, T]
export type Point = { x: number; y: number }
export type Rail = { x: number; slots: readonly number[] }
export type Chart = {
  stage: number
  rails: readonly Rail[]
  launch: Pair<number>
  ports: Pair<number>
}
export type Route = {
  points: readonly Point[]
  tip: Point
  hit: 'rock' | 'edge' | 'port' | 'miss'
}
export type Sky = {
  chart: Chart
  stars: readonly number[]
  paths: Pair<Route>
}

export const origin = 96
export const gate = 688
export const tolerance = 14
export const radius = 30
const reach = 44
const ceiling = 82
const floor = 452
const center = 267
const solo = [{ x: 390, slots: [171, 267, 363] }]
const rows = [-3, -2, -1, 0, 1, 2, 3].map(i => center + 48 * i)
const duo = [{ x: 255, slots: rows }, { x: 515, slots: rows }]

// Horizontal speed is one. A constant vertical acceleration across a symmetric
// strip gives exactly the same outgoing line as a kick at the strip's center.
function turn(d: number): number {
  return d === 0 ? 0 : Math.max(-0.75, Math.min(0.75, 18 / d))
}

function destination(rails: readonly Rail[], stars: readonly number[], start: number): number {
  let y = start
  for (let i = 0; i < rails.length; i++) {
    const x = rails[i]!.x
    const prior = i === 0 ? start : start + (x - rails[0]!.x) * turn(stars[0]! - start)
    y += (gate - x) * turn(stars[i]! - prior)
  }
  return Math.round(y)
}

// Clip the actual rendered chord at the first surface contact. The approach
// and departure beyond each strip are straight and clear of that star.
function trace(chart: Chart, stars: readonly number[], parcel: 0 | 1): Route {
  let tip = { x: origin, y: chart.launch[parcel] }
  const points = [tip]
  let slope = 0
  function advance(x: number, y: number, cx?: number, cy?: number): Route | null {
    const dx = x - tip.x
    const dy = y - tip.y
    let fraction = 1
    let hit: Route['hit'] | null = null
    if (y <= ceiling || y >= floor) {
      fraction = ((y <= ceiling ? ceiling : floor) - tip.y) / dy
      hit = 'edge'
    }
    if (cx !== undefined && cy !== undefined && x >= cx - radius && tip.x <= cx + radius) {
      const tx = tip.x - cx
      const ty = tip.y - cy
      const a = dx * dx + dy * dy
      const b = tx * dx + ty * dy
      const c = tx * tx + ty * ty - radius * radius
      const disc = b * b - a * c
      if (b < 0 && disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / a
        if (t >= 0 && t <= fraction) {
          fraction = t
          hit = 'rock'
        }
      }
    }
    tip = { x: tip.x + fraction * dx, y: tip.y + fraction * dy }
    points.push(tip)
    return hit ? { points, tip, hit } : null
  }
  for (let i = 0; i < stars.length; i++) {
    const cx = chart.rails[i]!.x
    const cy = stars[i]!
    const left = cx - reach
    const base = tip.y + (left - tip.x) * slope
    const edge = advance(left, base)
    if (edge) return edge
    const kick = turn(cy - base - reach * slope)
    for (let u = 4; u <= 2 * reach; u += 4) {
      const contact = advance(left + u, base + u * (slope + kick * u / (4 * reach)), cx, cy)
      if (contact) return contact
    }
    slope += kick
  }
  const edge = advance(gate, tip.y + slope * (gate - tip.x))
  if (edge) return edge
  const hit = Math.abs(tip.y - chart.ports[parcel]) <= tolerance ? 'port' : 'miss'
  return { points, tip, hit }
}

export function aim(chart: Chart, stars: readonly number[]): Sky {
  return { chart, stars, paths: [trace(chart, stars, 0), trace(chart, stars, 1)] }
}

export function aligned(sky: Sky): boolean {
  return sky.paths[0].hit === 'port' && sky.paths[1].hit === 'port'
}

// Translate and reflect clear flybys to set the addresses. Only the visible
// chart survives generation. A target configuration is never stored as a key.
export function dispatch(stage: number, roll: number): Sky {
  const mirror = roll & 1 ? -1 : 1
  const variation = (roll >>> 1) % 3
  let launch: Pair<number>
  let passing: readonly number[]
  let initial: readonly number[]
  if (stage === 0) {
    launch = [171, 363]
    passing = [center]
    initial = [center - mirror * 96]
  } else if (stage === 1) {
    const spread = 119 + ((roll >>> 6) % 4)
    launch = [center - spread, center + spread]
    passing = [center - mirror * (variation === 0 ? 0 : 48), center - mirror * (variation === 1 ? 96 : 144)]
    initial = [center + (roll & 8 ? -96 : 96), center]
  } else {
    const shift = variation === 1 ? 48 : 0
    const offset = variation === 2 ? 48 : 0
    // The turn begins before the star's centre. Both curved flybys must also
    // clear its surface, even when the projected destination is inside a port.
    const a = variation === 2 ? -96 - offset : -119 + shift
    const b = variation === 2 ? 96 - offset : 86 + shift
    launch = mirror === 1 ? [center + a, center + b] : [center - b, center - a]
    passing = [center + mirror * (shift - 48), center + mirror * (shift - offset)]
    initial = [center + (roll & 8 ? -96 : 96), center + (roll & 16 ? -144 : 144)]
  }
  const rails = stage === 0 ? solo : duo
  const ports: Pair<number> = [destination(rails, passing, launch[0]), destination(rails, passing, launch[1])]
  return aim({ stage, launch, rails, ports }, initial)
}
