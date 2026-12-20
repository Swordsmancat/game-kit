import type { Analysis } from '../../../../game'
import type { State } from './game'

export function family(move: string): string {
  return move.startsWith('drop-') ? 'drop' : move
}

type Plan = { move: string | null; bowls: number; cost: number }

// A roll schedule for just the three visible seats. Take a full ladle as soon
// as it floats. Waiting cannot add to it without destroying its contents.
function planTable(s: State): Plan {
  const done: Plan = { move: null, bowls: 0, cost: 0 }
  if (s.broken >= 2 || !s.fuel) return done
  // Unplaced orders carry an extra three, cleared on the roll they enter.
  const start = s.guests.map(g => g.left === g.skin ? 3 + g.skin : g.left)
  function plan(left: number[], fuel: number): Plan {
    if (!fuel) return done
    const floating = left.reduce((n, x) => n + Number(x === 0), 0)
    if (floating) {
      const rest = plan(left.map(x => x === 0 ? -1 : x), fuel - 1)
      return { move: 'scoop', bowls: floating + rest.bowls, cost: rest.cost + 1 }
    }
    let best = done
    // Try thicker skins first on ties. An empty roll can also align an
    // existing order with a new, thinner one on the following turn.
    for (let thickness = 3; thickness >= 0; thickness--) {
      const slot = thickness === 0 ? -1 : left.indexOf(thickness + 3)
      if (thickness ? slot === -1 : !left.some(x => x > 0 && x <= 2)) continue
      const next = left.map((x, i) => i === slot ? thickness - 1 : x > 0 && x <= 2 ? x - 1 : x)
      const rest = plan(next, fuel - 1)
      if (best === done || rest.bowls > best.bowls || (rest.bowls === best.bowls && rest.cost + 1 < best.cost)) {
        best = { move: slot === -1 ? 'boil' : `drop-${slot}`, bowls: rest.bowls, cost: rest.cost + 1 }
      }
    }
    return best
  }
  return plan(start, s.fuel)
}

export const analysis: Analysis<State> = {
  strategy(s) {
    return planTable(s).move
  },
  progress(s) {
    const plan = planTable(s)
    const future = (4 - s.table) * 3
    const ceiling = s.served + plan.bowls + future
    const deficit = Math.max(0, plan.cost + s.reserve - s.fuel)
    const ready = s.guests.reduce((n, g) => n + Number(g.left === 0), 0)
    return s.served * 10 + ready * 2 + plan.bowls - deficit * 4 - Math.max(0, 11 - ceiling) * 10 - s.broken * 8
  },
  redraw(s, seed) {
    // No hidden rolls or cards in play. Future tables are dealt at turnover.
    return s.table === 4 ? s : { ...s, opening: false, rng: seed >>> 0 }
  },
  pacing(s) {
    const output = s.last?.move === 'scoop' ? s.last.before.filter(g => g.left === 0).length : 0
    const plan = planTable(s)
    const threatened = s.guests.filter(g => g.left === 0).length
    const deficit = Math.max(0, plan.cost + s.reserve - s.fuel)
    const short = 11 - s.served > plan.bowls + 3 * (4 - s.table)
    const pressure = s.served >= 11 ? 0 : short || s.broken >= 2 || !s.fuel ? 1
      : Math.min(1, 0.35 * s.broken + 0.22 * deficit + 0.14 * threatened + 1 / s.fuel)
    return { pressure, output, synergyTriggered: output > 1 }
  },
  anomaly(s) {
    if (!Number.isInteger(s.fuel) || s.fuel < 0 || s.fuel > 20) return '柴数越界'
    if (s.guests.length !== 3 || s.table < 1 || s.table > 4) return '桌次或座位异常'
    if (s.reserve < 4 * (4 - s.table) || s.reserve > 7 * (4 - s.table)) return '后桌用柴越界'
    let seated = 0
    for (const g of s.guests) {
      if (!Number.isInteger(g.left) || g.left < -2 || g.left > g.skin || ![1, 2, 3].includes(g.skin)) return '生熟异常'
      if (g.left === -1 && !s.served) return '已上桌却未入账'
      if (g.left === -2 && !s.broken) return '破皮未入账'
      if (g.left >= 0) seated++
    }
    if (s.served + s.broken + seated !== s.table * 3) return '客人数与出餐数不符'
    if (!s.last) return s.fuel === 20 && s.table === 1 ? null : '缺少上步记录'
    const { move, before, changedTable } = s.last
    if (move === 'scoop' && !before.some(g => g.left === 0)) return '空勺出餐'
    if (changedTable && (seated !== 3 || s.guests.some(g => g.left !== g.skin))) return '新桌已有下锅记录'
    if (!changedTable) {
      for (let i = 0; i < before.length; i++) {
        const { skin, left } = before[i]!
        const now = s.guests[i]!
        const expected = left === 0 ? move === 'scoop' ? -1 : -2
          : left > 0 && move !== 'scoop' && (left < skin || move === `drop-${i}`) ? left - 1 : left
        if (now.left !== expected || now.skin !== skin) return '滚数或出餐去向异常'
      }
    }
    return null
  },
}
