import type { Rules } from '../../../../game'

export const masks = ['lamb', 'wolf', 'owl'] as const
export type Mask = typeof masks[number]
export const names: Record<Mask, string> = { wolf: '狼', lamb: '羊', owl: '鸮' }
export const duration = 12
export const goal = 9
export type Cue = Readonly<{ a: Mask, b: Mask, value: 1 | 2 }>
type Performance = Readonly<{ cue: Cue, partner: Mask, earned: number }>
export type State = Readonly<{
  rng: number
  played: number
  flowers: number
  shadow: Mask
  cues: readonly Cue[]
  last: Performance | null
}>

export function earns(cue: Cue, shadow: Mask, face: Mask): number {
  return (shadow === cue.a && face === cue.b) || (shadow === cue.b && face === cue.a)
    ? cue.value : 0
}

function other(face: Mask, alternative: boolean): Mask {
  if (face === 'wolf') return alternative ? 'owl' : 'lamb'
  if (face === 'lamb') return alternative ? 'wolf' : 'owl'
  return alternative ? 'lamb' : 'wolf'
}

// Write only the new bill at the far end of the visible rail. Casting never depends on the click.
function announce(beat: number, previous: Cue, seed: number): { cue: Cue, rng: number } {
  let rng = seed
  function roll() {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return rng / 4294967296
  }
  const gold = ((beat === 3 || beat === 7) && roll() < 0.6)
    || ((beat === 4 || beat === 8) && previous.value === 1) || beat === duration
  if (gold || beat === 10) {
    // All of these follow a mixed duet. Break its natural handoff.
    const third = masks.find(m => m !== previous.a && m !== previous.b)!
    if (!gold) return { cue: { a: third, b: third, value: 1 }, rng }
    const twist = roll()
    const a = twist < 0.5 ? third : previous.a
    const b = twist < 0.25 || (twist >= 0.5 && twist < 0.75) ? third : previous.a
    return { cue: { a, b, value: 2 }, rng }
  }
  return { cue: { a: previous.b, b: other(previous.b, roll() >= 0.5), value: 1 }, rng }
}

function start(seed: number): State {
  const opening: Cue = { a: 'wolf', b: 'wolf', value: 1 }
  const second = announce(2, opening, seed >>> 0)
  const third = announce(3, second.cue, second.rng)
  return {
    rng: third.rng, played: 0, flowers: 0, shadow: 'wolf',
    cues: [opening, second.cue, third.cue], last: null,
  }
}

function apply(s: State, move: string): State {
  const cue = s.cues[0]
  if (!cue || (move !== 'wolf' && move !== 'lamb' && move !== 'owl')) return s
  const earned = earns(cue, s.shadow, move)
  const cues = s.cues.slice(1)
  let rng = s.rng
  if (s.played + 3 < duration) {
    const reveal = announce(s.played + 4, s.cues[2]!, rng)
    cues.push(reveal.cue)
    rng = reveal.rng
  }
  return {
    rng, cues, played: s.played + 1, shadow: move, flowers: s.flowers + earned,
    last: { cue, earned, partner: s.shadow },
  }
}

export const rules: Rules<State> = {
  start,
  apply,
  moves: s => s.played === duration ? [] : masks,
  end(s) {
    if (s.played < duration) return null
    const won = s.flowers >= goal
    const { partner, cue, earned } = s.last!
    const ending = earned ? '压轴合演，收下双花！'
      : `压轴要${names[cue.a]}${names[cue.b]}，演成了${names[partner]}${names[s.shadow]}。`
    const result = won ? `全场共获${s.flowers}朵。` : `共获${s.flowers}朵，差${goal - s.flowers}朵。`
    return { won, title: won ? '满堂喝彩' : '错过了花冠', detail: ending + result, score: s.flowers }
  },
}
