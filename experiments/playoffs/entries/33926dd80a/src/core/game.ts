import type { Rules } from '../../../../game'

type Skin = 1 | 2 | 3

// Full count is an open order. Zero floats, -1 is served and -2 has burst.
type Guest = { readonly skin: Skin; readonly left: number }

type Action = {
  readonly move: string
  readonly before: readonly Guest[]
  readonly changedTable: boolean
}

export type State = {
  readonly rng: number
  readonly opening: boolean
  readonly table: number
  readonly guests: readonly Guest[]
  readonly fuel: number
  readonly reserve: number
  readonly served: number
  readonly broken: number
  readonly last: Action | null
}

const menus: Readonly<Record<number, readonly (readonly Skin[])[]>> = {
  4: [[3, 2, 1]],
  5: [[3, 1, 1], [2, 2, 1], [2, 1, 1]],
  6: [[3, 3, 2], [3, 3, 1], [3, 2, 2], [1, 1, 1]],
  7: [[2, 2, 2]],
}
const firstLunch: readonly (readonly [number, readonly Skin[]])[] = [
  [4, [3, 2, 1]], [6, [3, 3, 2]], [5, [3, 1, 1]], [5, [2, 2, 1]],
]

function seat(rng: number, opening: boolean, table: number, allowance: number) {
  function pick(size: number) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return Math.floor(rng * size / 4294967296)
  }
  const later = 4 - table
  const low = Math.max(4, allowance - later * 7)
  const high = Math.min(7, allowance - later * 4)
  const cost = opening ? firstLunch[table - 1]![0] : table === 1 ? 4 : low + pick(high - low + 1)
  const choices = menus[cost]!
  const skins = opening ? firstLunch[table - 1]![1] : choices[pick(choices.length)]!
  const guests = skins.map(skin => ({ skin, left: skin }))
  if (!opening) {
    for (let i = guests.length - 1; i > 0; i--) {
      const j = pick(i + 1)
      const guest = guests[i]!
      guests[i] = guests[j]!
      guests[j] = guest
    }
  }
  return { rng, opening, table, guests, reserve: allowance - cost }
}

function finished(s: State) {
  return !s.fuel || s.broken >= 2 || (s.table === 4 && s.guests.every(g => g.left < 0))
}

function moves(s: State): string[] {
  if (finished(s)) return []
  const actions: string[] = []
  let inPot = false
  let floating = false
  s.guests.forEach(({ skin, left }, index) => {
    if (left === skin) actions.push(`drop-${index}`)
    else if (left >= 0) {
      inPot = true
      if (left === 0) floating = true
    }
  })
  if (inPot) actions.push('boil')
  if (floating) actions.push('scoop')
  return actions
}

export const rules: Rules<State> = {
  start(seed) {
    return { ...seat(seed >>> 0, seed === 0, 1, 20), fuel: 20, served: 0, broken: 0, last: null }
  },
  moves,
  apply(s, move) {
    if (!moves(s).includes(move)) return s
    const fuel = s.fuel - 1
    let served = s.served
    let broken = s.broken
    const scoop = move === 'scoop'
    const drop = move.startsWith('drop-') ? Number(move[5]) : -1
    const guests = s.guests.map((guest, i) => {
      const { skin, left } = guest
      if (left === 0) {
        if (scoop) served++
        else broken++
        return { skin, left: scoop ? -1 : -2 }
      }
      if (left < 0 || scoop || (skin === left && i !== drop)) return guest
      return { skin, left: left - 1 }
    })
    const changedTable = fuel > 0 && broken < 2 && s.table < 4 && guests.every(g => g.left < 0)
    const last = { move, before: s.guests, changedTable }
    const place = changedTable ? seat(s.rng, s.opening, s.table + 1, s.reserve) : { guests }
    return { ...s, ...place, served, broken, fuel, last }
  },
  end(s) {
    if (!finished(s)) return null
    const won = s.served >= 11
    const title = s.served === 12 ? '满堂喝彩' : won ? '午市好生意' : s.broken >= 2 ? '煮破太多啦' : '灶火熄了'
    const cause = s.broken >= 2 ? '浮饺再滚就破，先捞再下。' : '多份同滚浮起，一勺能省柴。'
    const detail = won
      ? `十二客吃上${s.served}碗，${s.served === 12 ? '一碗没落下！' : '招呼周到，午市圆满！'}`
      : `送出${s.served}碗，破了${s.broken}份。${cause}`
    return { won, title, detail, score: s.served }
  },
}
