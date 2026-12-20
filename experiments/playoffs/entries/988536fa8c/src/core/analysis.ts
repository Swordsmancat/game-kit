import type { Analysis } from '../../../../game'
import type { Fork, Lane, State } from './game'
import { current, finish, limit, margin, rules } from './game'

export function family(move: string): string {
  return move === 'upper' || move === 'lower' ? 'route' : move
}

function bestRoom(fork: Fork, size: number): number {
  const extra = fork.obstacle === 'gap' ? Math.max(fork.upper, fork.lower) : Math.min(fork.upper, fork.lower)
  return margin(fork, size + extra)
}

// The forecast shows both snow totals for the next crossing in this slope.
function clearance(s: State, lane: Lane): number {
  const fork = current(s)
  const size = s.size + fork[lane]
  const now = margin(fork, size)
  if (s.cleared % 2 || now < 0) return now
  return Math.min(now, bestRoom(s.slope.second, size))
}

export const analysis: Analysis<State> = {
  progress(s) {
    if (s.cleared === finish) return finish
    const spare = limit - s.steps - (finish - s.cleared)
    if (spare < 0) return -1
    const trapped = s.cleared % 2 && bestRoom(s.slope.second, s.size) < 0
    return s.cleared - (trapped ? 1.1 : 0) + spare / (2 * limit)
  },
  strategy(s) {
    if (!rules.moves(s).length) return null
    return clearance(s, 'upper') >= clearance(s, 'lower') ? 'upper' : 'lower'
  },
  redraw(s, seed) {
    // Seed is consumed only when entering a new slope. Retries keep both forks.
    return s.cleared >= finish - 2 || s.steps === limit ? s : { ...s, rng: seed >>> 0 }
  },
  pacing(s) {
    const spare = limit - s.steps - (finish - s.cleared)
    const failing = Number(clearance(s, 'upper') < 0) + Number(clearance(s, 'lower') < 0)
    const pressure = s.cleared === finish ? 0 : spare < 0 ? 1 : failing / 2 + (1 - failing / 2) / (spare + 1)
    const roll = s.last
    if (!roll || s.cleared <= roll.cleared) return { pressure, output: 0, synergyTriggered: false }

    const fork = current(roll)
    const bridged = fork.obstacle === 'gap' && roll.size < fork.width
    let planned = false
    if (roll.cleared % 2) {
      const { first, entry } = roll.slope
      const otherSize = entry + first.upper + first.lower - (roll.size - entry)
      planned = margin(first, otherSize) >= 0 && bestRoom(fork, otherSize) < 0
    }
    // Width actually spanned over open air or pushed through the stone doorway.
    return { pressure, output: fork.obstacle === 'gap' ? fork.width : s.size, synergyTriggered: bridged || planned }
  },
  anomaly(s) {
    if (!Number.isInteger(s.cleared) || s.cleared < 0 || s.cleared > finish) return '关数越界'
    if (!Number.isInteger(s.steps) || s.steps < s.cleared || s.steps > limit) return '步数与进度不符'
    const { first, second, entry } = s.slope
    if (first.obstacle === second.obstacle) return '同段关口未交替'
    for (const f of [first, second]) {
      if (f.upper === f.lower || Math.min(f.upper, f.lower) < 0 || Math.max(f.upper, f.lower) > 3) return '岔路雪量异常'
    }
    const canPass = (snow: number) => margin(first, entry + snow) >= 0 && bestRoom(second, entry + snow) >= 0
    if (!canPass(first.upper) && !canPass(first.lower)) return '段首无解'
    if (s.cleared < finish && s.cleared % 2 === 0 && s.size !== entry) return '段首体型异常'
    if (s.cleared % 2 && (margin(first, s.size) < 0 || (s.size !== entry + first.upper && s.size !== entry + first.lower))) return '首关身宽异常'
    const roll = s.last
    if (!roll) return s.steps === 0 && s.size === 2 ? null : '缺少上一步'
    const fork = current(roll)
    const size = roll.size + fork[roll.lane]
    if (margin(fork, size) >= 0) {
      if (s.cleared !== roll.cleared + 1 || s.size !== size) return '通过关口后进度或身宽不符'
    } else if (s.cleared !== roll.cleared - roll.cleared % 2 || s.size !== roll.slope.entry) {
      return '失手后未回段首'
    }
    return null
  },
}
