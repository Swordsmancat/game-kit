import type { Rules } from '../../../../game'

export const goal = 120
export const hands = 24
const route = [0, 1, 2, 3, 4, 3, 2, 1] as const
const grow = ['grow-0', 'grow-1', 'grow-2', 'grow-3', 'grow-4']
const collect = ['take-0', 'take-1', 'take-2', 'take-3', 'take-4']

export type State = {
  readonly startPhase: number
  readonly shells: readonly number[]
  readonly phase: number
  readonly left: number
  readonly score: number
  readonly best: number
  readonly last: {
    readonly from: number
    readonly count: number
    readonly lost: number
    readonly grown: number // one bit per shell, before the starfish takes its bite
  } | null
}

export function star(phase: number): number {
  return route[phase & 7]!
}

export function points(count: number): number {
  return 3 * count * count
}

function start(seed: number): State {
  let rng = seed >>> 0
  function roll(n: number): number {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return Math.floor(rng * n / 4294967296)
  }
  const shells = [2, 3, 3, 2, 3]
  const phase = seed === 0 ? 0 : roll(route.length)
  if (seed !== 0) {
    // Keep three ripe shells but vary both the gaps and the oncoming tide.
    shells[0] = 1 + roll(2)
    shells[3] = 1 + roll(2)
    for (let i = shells.length - 1; i > 0; i--) {
      const j = roll(i + 1)
      const value = shells[i]!
      shells[i] = shells[j]!
      shells[j] = value
    }
  }
  return { startPhase: phase, shells, phase, left: hands, score: 0, best: 0, last: null }
}

// A contiguous group is one clickable object, including all its shells.
function moves(s: State): readonly string[] {
  const choices: string[] = []
  if (s.left > 0) {
    for (let i = 0; i < s.shells.length; i++) {
      if (s.shells[i] !== 3) choices.push(grow[i]!)
      else if (s.shells[i - 1] !== 3) choices.push(collect[i]!)
    }
  }
  return choices
}

export function span(shells: readonly number[], from: number): number {
  let end = from
  while (shells[end] === 3) end++
  return end - from
}

function apply(s: State, move: string): State {
  if (!s.left) return s
  const from = Number(move.slice(-1))
  if (!Number.isInteger(from) || from >= s.shells.length) return s
  const count = span(s.shells, from)
  if (count ? move !== collect[from] || s.shells[from - 1] === 3 : move !== grow[from]) return s

  const shells = s.shells.slice()
  let grown = 0
  for (let i = 0; i < shells.length; i++) {
    if (i >= from && i < from + count) shells[i] = 1
    else if ((count || i === from) && shells[i]! < 3) {
      shells[i] = shells[i]! + 1
      grown |= 1 << i
    }
  }
  const bite = star(s.phase)
  const lost = shells[bite]! - 1
  shells[bite] = 1
  return {
    startPhase: s.startPhase, shells, phase: (s.phase + 1) & 7, left: s.left - 1,
    score: s.score + points(count), best: Math.max(s.best, count),
    last: { from, count, lost, grown },
  }
}

export const rules: Rules<State> = {
  start, moves, apply,
  end(s) {
    if (s.left) return null
    const won = s.score >= goal
    const finish = s.last?.count ? `末手收了${points(s.last.count)}分` : '末手未采珠'
    return {
      won, score: s.score, chain: { label: '最长连收', value: s.best, unit: '只蚌' },
      title: won ? '满载归航' : '潮水退了',
      detail: won ? `共收${s.score}分，最长连收${s.best}只蚌！`
        : `${finish}，共${s.score}分，还差${goal - s.score}分。`,
    }
  },
}
