import type { Rules } from '../../../../game'

export type Lane = 'upper' | 'lower'
export type Fork = {
  upper: number
  lower: number
  obstacle: 'gap' | 'gate'
  width: number
}
export type Slope = { entry: number; first: Fork; second: Fork }
export type Position = { slope: Slope; size: number; cleared: number }
export type Roll = Position & { lane: Lane }
export type State = Position & {
  rng: number
  steps: number
  last: Roll | null
}

export const finish = 8
// Allow two full slope retries or four single-fork mistakes.
export const limit = finish + 4
const lanes = ['upper', 'lower'] as const

export function current(p: Position): Fork {
  return p.cleared % 2 ? p.slope.second : p.slope.first
}

/** Positive values measure clearance in whole snow heaps. */
export function margin(fork: Fork, size: number): number {
  return fork.obstacle === 'gap' ? size - fork.width : fork.width - size
}

function generate(rng: number, entry: number, stage: number) {
  function pick(count: number): number {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return Math.floor((rng / 4294967296) * count)
  }
  function fork(gap: boolean, width: number, light: number, heavy: number): Fork {
    const flip = pick(2)
    return {
      obstacle: gap ? 'gap' : 'gate', width,
      upper: flip ? heavy : light,
      lower: flip ? light : heavy,
    }
  }

  const gapFirst = stage === 0 || stage === 2 || (stage === 3 && pick(2) === 1)
  const bothFit = stage === 1 || stage === 2
  const light = stage === 0 ? 0 : gapFirst && bothFit ? 1 : pick(2)
  const heavy = light + 1 + pick(2)
  const nextLight = gapFirst ? 1 : pick(2)
  const nextHeavy = nextLight + 1 + pick(3 - nextLight)

  // When both fit, only one leaves enough room (or mass) for the second fork.
  const required = gapFirst !== bothFit ? heavy : light
  const target = entry + required + (gapFirst ? nextLight : nextHeavy)
  const slack = pick(Math.min(nextHeavy - nextLight, heavy - light))
  const slope: Slope = {
    entry,
    first: fork(gapFirst, entry + required, light, heavy),
    second: fork(!gapFirst, target + (gapFirst ? slack : -slack), nextLight, nextHeavy),
  }
  return { rng, slope }
}

function start(seed: number): State {
  const opening = seed === 0 ? {
    rng: seed,
    slope: {
      entry: 2,
      first: { upper: 0, lower: 2, obstacle: 'gap', width: 4 },
      second: { upper: 1, lower: 2, obstacle: 'gate', width: 5 },
    } as Slope,
  } : generate(seed, 2, 0)
  return { ...opening, size: 2, cleared: 0, steps: 0, last: null }
}

function done(s: State): boolean {
  return s.cleared === finish || s.steps === limit
}

function apply(s: State, lane: string): State {
  if (done(s) || (lane !== 'upper' && lane !== 'lower')) return s
  const { slope, size, cleared, rng } = s
  const last: Roll = { slope, size, cleared, lane }
  const steps = s.steps + 1
  const crossing = current(s)
  const grown = size + crossing[lane]
  if (margin(crossing, grown) < 0) {
    return { rng, slope, size: slope.entry, cleared: cleared - cleared % 2, steps, last }
  }
  const passed = cleared + 1
  const course = passed % 2 === 0 && passed < finish ? generate(rng, grown, passed / 2) : { rng, slope }
  return { ...course, size: grown, cleared: passed, steps, last }
}

export const rules: Rules<State> = {
  start,
  moves: s => done(s) ? [] : lanes,
  apply,
  end(s) {
    if (!done(s)) return null
    if (s.cleared === finish) {
      return { won: true, title: '滚到山脚啦', detail: `用${s.steps}步越过八道险关，雪怪从2格滚到${s.size}格！` }
    }
    const roll = s.last!
    const fork = current(roll)
    const room = margin(fork, roll.size + fork[roll.lane])
    const cause = room >= 0 ? `只走过了${s.cleared}关` : fork.obstacle === 'gap' ? `跨冰缝还差${-room}格` : `挤石门宽了${-room}格`
    return { won: false, title: '没赶到山脚', detail: `${cause}，${limit}步用完了。选路时也看看下一关。` }
  },
}
