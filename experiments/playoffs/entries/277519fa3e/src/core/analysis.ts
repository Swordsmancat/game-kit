import type { Analysis } from '../../../../game'
import { command, limit, manifest, rules } from './game'
import type { State } from './game'
import { aim, aligned, gate, tolerance } from './orbit'
import type { Sky } from './orbit'

export function family(move: string): string {
  return move === 'send' ? 'send' : 'shift'
}

function accuracy(sky: Sky): number {
  let total = 0
  for (const i of [0, 1] as const) {
    const path = sky.paths[i]
    if (path.hit === 'port') total += 1
    else if (path.hit === 'miss') total += 0.8 / (1 + Math.abs(path.tip.y - sky.chart.ports[i]) / 70)
    else total += 0.08 * path.tip.x / gate
  }
  return total
}

// Compare positions on the current chart only. Try the single-rail fixes
// first, then compare both possible orders of a two-rail correction.
function strategy(s: State): string | null {
  if (rules.end(s)) return null
  const { sky } = s
  if (aligned(sky)) return 'send'
  const { chart, stars } = sky
  let choice: string | null = null
  let best = -1
  for (const [i, rail] of chart.rails.entries()) {
    for (const y of rail.slots) {
      if (stars[i] === y) continue
      const changed = stars.slice()
      changed[i] = y
      const next = aim(chart, changed)
      if (aligned(next)) return command(i, y)
      const value = accuracy(next)
      if (value > best) {
        best = value
        choice = command(i, y)
      }
    }
  }
  if (chart.rails.length === 2 && s.left >= 3) {
    for (const left of chart.rails[0]!.slots) {
      if (left === stars[0]) continue
      for (const right of chart.rails[1]!.slots) {
        if (right === stars[1] || !aligned(aim(chart, [left, right]))) continue
        const first = accuracy(aim(chart, [left, stars[1]!]))
        const second = accuracy(aim(chart, [stars[0]!, right]))
        return first >= second ? command(0, left) : command(1, right)
      }
    }
  }
  return choice
}

export const analysis: Analysis<State> = {
  strategy,
  progress(s) {
    const ending = rules.end(s)
    if (ending) return ending.won ? manifest + s.left / limit : s.delivered - 1
    return s.delivered + accuracy(s.sky) * 0.75 + 0.1 * s.left / limit
  },
  redraw(s, seed) {
    return s.sky.chart.stage === 2 || rules.end(s) ? s : { ...s, seed: seed >>> 0 }
  },
  pacing(s) {
    const output = s.event.kind === 'received' ? 2 : 0
    let synergyTriggered = false
    if (s.event.kind === 'received') {
      const flight = s.event.flight
      // Both parcels would miss on a straight flight. Their shared field
      // brought both inside the clamps on this actual launch.
      synergyTriggered = aligned(flight) && flight.chart.launch.every((y, i) =>
        Math.abs(y - flight.chart.ports[i]!) > tolerance)
    }
    const remaining = (manifest - s.delivered) / 2
    const needed = remaining + (aligned(s.sky) ? 0 : 1)
    const pressure = remaining === 0 ? 0 : Math.min(1, needed / Math.max(1, s.left))
    return { output, pressure, synergyTriggered }
  },
  anomaly(s) {
    const { chart, stars, paths } = s.sky
    if (!Number.isInteger(s.left) || s.left < 0 || s.left > limit) return '步数越界'
    if (![0, 2, 4, 6].includes(s.delivered) || s.delivered > 2 * (limit - s.left)) return '签收数错误'
    const received = s.event.kind === 'received'
    const completedHere = received && !!rules.end(s)
    if (s.delivered !== 2 * (chart.stage + Number(completedHere))) return '站点与签收数不符'
    if (s.event.kind === 'received' && (!aligned(s.event.flight) || s.event.flight.chart.stage + 1 !== s.delivered / 2)) return '未双收却换站'
    if (s.event.kind === 'return' && aligned(s.sky)) return '双收后错误退回'
    if (stars.length !== chart.rails.length || stars.some((y, i) => !chart.rails[i]!.slots.includes(y))) return '星体脱轨'
    if ((chart.stage === 2) !== (chart.ports[0] > chart.ports[1])) return '收件港顺序错误'
    for (const i of [0, 1] as const) {
      const { points, tip, hit } = paths[i]
      if (points[0]?.y !== chart.launch[i] || points.at(-1) !== tip && (points.at(-1)?.x !== tip.x || points.at(-1)?.y !== tip.y)) return '飞行首尾错误'
      if (points.some((p, j) => !Number.isFinite(p.x + p.y) || (j > 0 && p.x <= points[j - 1]!.x))) return '轨迹不连续'
      if ((hit === 'port') !== (tip.x === gate && Math.abs(tip.y - chart.ports[i]) <= tolerance)) return '收件判定偏离航线'
    }
    return null
  },
}
