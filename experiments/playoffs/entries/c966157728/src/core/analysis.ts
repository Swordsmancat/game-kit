import type { Analysis } from '../../../../game'
import { duration, earns, goal, masks } from './game'
import type { Cue, Mask, State } from './game'

export function family(move: string): string {
  return masks.some(mask => mask === move) ? 'mask' : move
}

// Only count the three bills hanging above the stage. Ties favour earlier flowers.
function outlook(cues: readonly Cue[], shadow: Mask): number {
  const next = cues[1]
  if (!next) return 0
  const third = cues[2]
  let best = 0
  for (const face of masks) {
    const extra = third && (face === third.a || face === third.b) ? third.value : 0
    best = Math.max(best, earns(next, shadow, face) + 0.94 * extra)
  }
  return best
}

function strategy(s: State): Mask | null {
  const cue = s.cues[0]
  if (!cue) return null
  let chosen: Mask | null = null
  let best = -1
  for (const face of masks) {
    const score = earns(cue, s.shadow, face) + 0.94 * outlook(s.cues, face)
    if (score > best) {
      best = score
      chosen = face
    }
  }
  return chosen
}

// One double bill in each of beats 3–4, 7–8 and 12. In the middle of a
// two-beat window the just-played bill tells us which one carried the bonus.
function goldLeft(s: State): number {
  const n = s.played
  if (n === duration) return 0
  if (n < 3) return 3
  if (n === 3) return s.last?.cue.value === 2 ? 2 : 3
  if (n < 7) return 2
  if (n === 7 && s.last?.cue.value === 1) return 2
  return 1
}

function missedCapacity(s: State): number {
  const next = s.cues[0]
  return next && next.a !== s.shadow && next.b !== s.shadow ? next.value : 0
}

function anomaly(s: State): string | null {
  if (!Number.isInteger(s.played) || s.played < 0 || s.played > duration) return '拍数越界'
  if (s.cues.length !== Math.min(3, duration - s.played)) return '预告与余拍不符'
  if (!masks.includes(s.shadow)) return '影子无面具'
  if (!Number.isInteger(s.flowers) || s.flowers < 0 || s.flowers > s.played + 3 - goldLeft(s)) {
    return '花数超出演出范围'
  }
  if (s.played === 0 && (s.last || s.shadow !== 'wolf')) return '开场留影异常'
  if (s.played > 0 && !s.last) return '缺少上一拍'
  if (s.last) {
    const { partner, cue, earned } = s.last
    if (earned !== earns(cue, partner, s.shadow) || earned > s.flowers) return '实演与所得不符'
  }
  let previous = s.last?.cue
  for (let i = 0; i < s.cues.length; i++) {
    const cue = s.cues[i]!
    const beat = s.played + i + 1
    if (!masks.includes(cue.a) || !masks.includes(cue.b)) return '戏单角色异常'
    if (cue.value !== 1 && cue.value !== 2) return '戏单花数异常'
    if (cue.value === 2 && ![3, 4, 7, 8, 12].includes(beat)) return '加演位置异常'
    if (beat === 12 && cue.value !== 2) return '缺少压轴加演'
    if (beat === 4 || beat === 8) {
      if (previous?.value === cue.value) return '加演缺漏或重复'
    }
    if (previous && (cue.value === 2 || beat === 10)) {
      if (cue.a === previous.b || cue.b === previous.b) return '改戏未换角'
    } else if (previous && (cue.a !== previous.b || cue.a === cue.b)) {
      return '接戏角色异常'
    }
    previous = cue
  }
  return null
}

export const analysis: Analysis<State> = {
  strategy,
  progress(s) {
    const next = s.cues[0]
    const available = next ? next.value - missedCapacity(s) : 0
    return s.flowers + 0.7 * available
  },
  redraw: (s, seed) => s.played + s.cues.length === duration ? s : { ...s, rng: seed >>> 0 },
  pacing(s) {
    const need = Math.max(0, goal - s.flowers)
    const possible = duration - s.played + goldLeft(s) - missedCapacity(s)
    return {
      pressure: need === 0 ? 0 : Math.min(1, need / Math.max(1, possible)),
      output: s.last?.earned ?? 0,
      synergyTriggered: s.played > 1 && !!s.last?.earned,
    }
  },
  anomaly,
}
