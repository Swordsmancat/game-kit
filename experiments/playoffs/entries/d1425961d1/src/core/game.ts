import type { Rules } from '../../../../game'

export type Mask = 'king' | 'ghost' | 'knight' | 'fox' | 'witch'
export type Seat = 0 | 1 | 2
export type Slot = 0 | 1
type Trio<T> = readonly [T, T, T]
type Hand = readonly [Mask, Mask]
type Cast = { stage: Trio<Mask>, hand: Hand }
type Target = { roles: Trio<Mask>, bonus: Seat }
type Stunt = { mask: Mask, returned: Mask, seat: Seat }

export type State = Cast & Target & {
  rng: number
  act: number
  applause: number
  actors: Trio<Seat>
  picked: Slot | null
  stunt: Stunt | null
  result: { points: number, hits: Trio<boolean>, bonus: Seat } | null
  guided: boolean
  done: boolean
}

export const seats: Trio<Seat> = [0, 1, 2]
const slots = [0, 1] as const
const pick = ['card-0', 'card-1'] as const
const dress = ['actor-0', 'actor-1', 'actor-2'] as const

// Source seat for each destination, shared by the masks, puppets and animation.
export const order: Record<Mask, Trio<Seat>> = {
  king: [1, 0, 2],
  ghost: [2, 1, 0],
  knight: [0, 2, 1],
  fox: [1, 2, 0],
  witch: [2, 0, 1],
}

function reorder<T>(values: Trio<T>, mask: Mask): Trio<T> {
  const [a, b, c] = order[mask]
  return [values[a], values[b], values[c]]
}

function replace(stage: Trio<Mask>, seat: Seat, mask: Mask): Trio<Mask> {
  const changed: [Mask, Mask, Mask] = [...stage]
  changed[seat] = mask
  return changed
}

function exchange(hand: Hand, slot: Slot, old: Mask): Hand {
  const cards: [Mask, Mask] = [...hand]
  cards[slot] = old
  return cards
}

function play(stage: Trio<Mask>, seat: Seat, mask: Mask, first: boolean) {
  const changed = replace(stage, seat, mask)
  return first ? reorder(changed, mask) : changed
}

export function preview(s: State, slot: Slot, seat: Seat): Trio<Mask> {
  return play(s.stage, seat, s.hand[slot], s.stunt === null)
}

function targets({ stage, hand }: Cast) {
  const unique = new Map<string, Trio<Mask>>()
  for (const slot of slots) {
    for (const seat of seats) {
      const middle = play(stage, seat, hand[slot], true)
      const cards = exchange(hand, slot, stage[seat])
      for (const card of cards) {
        for (const last of seats) {
          const final = replace(middle, last, card)
          const same = Number(final[0] === stage[0]) + Number(final[1] === stage[1]) + Number(final[2] === stage[2])
          if (same < 2) unique.set(final.join('-'), final)
        }
      }
    }
  }
  return [...unique.values()]
}

// A full-period uint32 counter with a 32-bit output mix. Reject the short
// tail of each range so every distinct tableau has the same draw weight.
function random(seed: number) {
  let rng = seed >>> 0
  return {
    get state() { return rng },
    index(size: number) {
      const limit = 0x100000000 - 0x100000000 % size
      for (;;) {
        rng = (rng + 0x9e3779b9) >>> 0
        let x = Math.imul(rng ^ (rng >>> 16), 0x21f0aaad)
        x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
        const n = (x ^ (x >>> 15)) >>> 0
        if (n < limit) return n % size
      }
    },
  }
}

function nextTarget(cast: Cast, seed: number) {
  const pool = targets(cast)
  const draw = random(seed)
  const roles = pool[draw.index(pool.length)]!
  const bonus = seats[draw.index(3)]!
  return { roles, bonus, rng: draw.state }
}

function shuffled(seed: number) {
  const masks: Mask[] = ['king', 'ghost', 'knight', 'fox', 'witch']
  const draw = random(seed)
  for (let i = masks.length - 1; i > 0; i--) {
    const j = draw.index(i + 1)
    const swap = masks[i]!
    masks[i] = masks[j]!
    masks[j] = swap
  }
  const cast: Cast = { stage: [masks[0]!, masks[1]!, masks[2]!], hand: [masks[3]!, masks[4]!] }
  return { ...cast, ...nextTarget(cast, draw.state) }
}

function dressActor(s: State, slot: Slot, seat: Seat): State {
  const returned = s.stage[seat]
  const mask = s.hand[slot]
  const stage = preview(s, slot, seat)
  const hand = exchange(s.hand, slot, returned)
  if (!s.stunt) {
    return {
      ...s, stage, hand, picked: null, actors: reorder(s.actors, mask),
      stunt: { mask, returned, seat },
    }
  }
  const hits: Trio<boolean> = [stage[0] === s.roles[0], stage[1] === s.roles[1], stage[2] === s.roles[2]]
  let points = 0
  for (const i of seats) if (hits[i]) points += i === s.bonus ? 1 : 2
  const done = s.act === 8
  return {
    ...s, stage, hand, picked: null, stunt: null, guided: false,
    result: { hits, bonus: s.bonus, points }, applause: s.applause + points,
    done, act: done ? s.act : s.act + 1,
    ...(done ? {} : nextTarget({ stage, hand }, s.rng)),
  }
}

export const rules: Rules<State> = {
  start(seed) {
    const guided = seed === 0
    return {
      act: 1, applause: 0, actors: seats, picked: null, stunt: null, result: null,
      done: false, guided,
      ...(guided ? {
        stage: ['king', 'ghost', 'knight'] as const,
        hand: ['fox', 'witch'] as const,
        roles: ['witch', 'knight', 'fox'] as const,
        bonus: 2 as const, rng: seed,
      } : shuffled(seed)),
    }
  },
  moves(s) {
    if (s.done) return []
    return s.picked === null ? pick : dress
  },
  apply(s, move) {
    if (s.done) return s
    if (s.picked === null) {
      for (const i of slots) if (move === pick[i]) return { ...s, picked: i }
    } else {
      for (const i of seats) if (move === dress[i]) return dressActor(s, s.picked, i)
    }
    return s
  },
  end(s) {
    if (!s.done) return null
    const points = s.applause
    const title = points === 40 ? '月亮自己偷走了自己' : points >= 36 ? '全场起立' : points >= 28 ? '演出成功' : '观众上台接管演出'
    const detail = points === 40 ? '掌声 40 / 40，八幕全对！解锁隐藏谢幕。'
      : points >= 36 ? `掌声 ${points} / 40，全场起立，掌声惊醒了月亮！`
      : points >= 28 ? `掌声 ${points} / 40，顺利演完了《谁偷了月亮》。`
      : `掌声 ${points} / 40，离成功还差 ${28 - points} 点。观众决定亲自来演！`
    return { won: points >= 28, title, detail, score: points }
  },
}
