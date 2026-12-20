import type { Analysis } from '../../../../game'
import { goal, hands, points, rules, span, star } from './game'
import type { State } from './game'

export function family(move: string): string {
  return move.split('-', 1)[0]!
}

// Exactly five public trits. Only the route phase and time left affect future rewards.
function position(s: State): number {
  let key = s.left * 8 + s.phase
  for (const n of s.shells) key = key * 3 + n - 1
  return key
}

const plans = new Map<number, { move: string; value: number }>()

function plan(s: State): { move: string; value: number } {
  const key = position(s)
  const known = plans.get(key)
  if (known) return known
  let best = -1
  let move = ''
  let immediate = -1
  for (const action of rules.moves(s)) {
    const next = rules.apply(s, action)
    const gain = next.score - s.score
    const value = gain + (next.left ? plan(next).value : 0)
    if (value > best || (value === best && gain > immediate)) {
      best = value
      immediate = gain
      move = action
    }
  }
  const result = { move, value: best }
  plans.set(key, result)
  return result
}

// Estimate the value of ready strings, allowing only one harvest per hand.
function progress(s: State): number {
  if (!s.left) return s.score
  let ready = 0
  let largest = 0
  let growing = 0
  for (let i = 0; i < s.shells.length; i++) {
    const count = span(s.shells, i)
    if (count) {
      ready += points(count)
      largest = Math.max(largest, points(count))
      i += count - 1
    } else if (s.shells[i] === 2 && i !== star(s.phase)) growing++
  }
  return s.score + (s.left === 1 ? largest : largest * 0.94 + (ready - largest) * 0.55 + growing * 1.4)
}

function pressure(s: State): number {
  const needed = goal - s.score
  if (needed <= 0) return 0
  if (!s.left) return 1
  // Loss of potential score if the star cuts a ready group, or of a half-grown pearl.
  const i = star(s.phase)
  let loss = s.shells[i]! - 1
  if (loss === 2) {
    let first = i
    while (s.shells[first - 1] === 3) first--
    const n = span(s.shells, first)
    loss = points(n) - points(i - first) - points(first + n - i - 1)
  }
  const pace = Math.max(0, goal - progress(s)) / s.left
  return Math.min(1, pace / (2 * goal / hands) + loss / points(4))
}

export const analysis: Analysis<State> = {
  strategy: s => s.left ? plan(s).move : null,
  progress,
  redraw: s => s,
  pacing(s) {
    const count = s.last?.count ?? 0
    return { pressure: pressure(s), output: points(count), synergyTriggered: count >= 2 }
  },
  anomaly(s) {
    if (s.shells.length !== 5 || s.shells.some(n => !Number.isInteger(n) || n < 1 || n > 3)) return '蚌珠数越界'
    if (!Number.isInteger(s.left) || s.left < 0 || s.left > hands) return '余手越界'
    if (!Number.isInteger(s.startPhase) || s.startPhase < 0 || s.startPhase > 7 ||
      s.phase !== (s.startPhase + hands - s.left) % 8) return '海星偏离路线'
    if (!Number.isInteger(s.best) || s.best < 0 || s.best > 5) return '最长连收越界'
    if (s.score % 3 !== 0 || s.score < points(s.best) || s.score > (hands - s.left) * points(s.best)) return '分数与连收不符'
    const event = s.last
    if (!event) return s.left === hands ? null : '上一步缺失'
    const bite = star(s.phase - 1)
    if (s.shells[bite] !== 1 || event.lost < 0 || event.lost > 2) return '啃珠后未归一'
    if (event.count > s.best || event.count < 0 || event.from < 0 || event.from + Math.max(1, event.count) > 5) return '本手采收范围错误'
    if (!event.count && event.grown !== 1 << event.from) return '养珠位置错误'
    for (let i = 0; i < 5; i++) {
      const n = s.shells[i]! + (i === bite ? event.lost : 0)
      const grew = event.grown & (1 << i)
      if (i >= event.from && i < event.from + event.count) {
        if (n !== 1 || grew) return '采后未归一'
      } else if (grew ? n < 2 : event.count && n !== 3) return '余波与珠数不符'
    }
    return null
  },
}
