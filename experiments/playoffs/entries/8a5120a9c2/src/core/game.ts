import type { Rules } from '../../../../game'

type Size = 2 | 3 | 4
type Sauce = '醋' | '辣' | '蒜'
type Order = readonly [Size, Sauce]
type Guest = {
  readonly bench: number
  readonly size: Size
  readonly sauce: Sauce
  readonly face: number
  readonly coat: number
}
type Last =
  | { kind: 'start' }
  | { kind: 'pick'; guest: Guest }
  | { kind: 'reset'; count: number }
  | { kind: 'cook'; guests: readonly Guest[]; full: boolean; match: boolean }

type Service = {
  readonly rng: number
  readonly benches: readonly (readonly Guest[])[]
  readonly waiting: readonly Guest[]
  readonly wood: number
  readonly served: number
  readonly stars: number
  readonly resets: number
  readonly resetUsed: boolean
  readonly hint: 'seat-0' | 'seat-2' | 'cook' | null
  readonly last: Last
}

export type State = Service & {
  readonly load: number
  readonly match: boolean
  readonly actions: readonly string[]
}

const firstOrders: readonly (readonly Order[])[] = [
  [[2, '醋'], [4, '辣'], [3, '醋']],
  [[3, '辣'], [2, '蒜'], [4, '蒜']],
  [[4, '醋'], [3, '辣'], [4, '辣']],
  [[3, '蒜'], [2, '醋'], [2, '辣']],
]

function shuffle<T>(items: T[], draw: (n: number) => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = draw(i + 1)
    const tmp = items[i]!
    items[i] = items[j]!
    items[j] = tmp
  }
  return items
}

function deal(draw: (n: number) => number): Order[][] {
  const sauces: Sauce[] = ['醋', '辣', '蒜']
  // Placing each pair in distinct queues preserves a legal serving order.
  for (;;) {
    const lines: Order[][] = [[], [], [], []]
    const open = lines.slice()
    for (const small of shuffle<Size>([2, 2, 2, 2, 3, 3], draw)) {
      if (open.length < 2) break
      const a = draw(open.length)
      const b = (a + 1 + draw(open.length - 1)) % open.length
      const sauce = sauces[draw(3)]!
      open[a]!.push([small, sauce])
      open[b]!.push([small === 2 ? 4 : 3, sauce])
      for (let i = open.length - 1; i >= 0; i--) {
        if (open[i]!.length === 3) open.splice(i, 1)
      }
    }
    if (!open.length) return lines
  }
}

function prepare(s: Service): State {
  const load = s.waiting.reduce((sum, guest) => sum + guest.size, 0)
  const match = s.waiting.length >= 2 && s.waiting.every(g => g.sauce === s.waiting[0]!.sauce)
  const actions: string[] = []
  if (s.wood && s.served < 12) {
    s.benches.forEach(([front], i) => {
      if (front && load + front.size <= 6) actions.push(`seat-${i}`)
    })
    if (load) {
      if (s.resets && !s.resetUsed) actions.push('reset')
      actions.push('cook')
    }
  }
  return { ...s, load, match, actions }
}

function start(seed: number): State {
  let rng = seed >>> 0
  const first = rng === 0
  function draw(n: number) {
    rng = (rng + 0x6d2b79f5) >>> 0
    let x = Math.imul(rng ^ (rng >>> 15), rng | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n)
  }
  const orders: readonly (readonly Order[])[] = first ? firstOrders : deal(draw)
  const faces = Array.from({ length: 12 }, (_, i) => i)
  const coats = faces.slice()
  if (!first) {
    shuffle(faces, draw)
    shuffle(coats, draw)
  }
  const benches = orders.map((line, bench) => line.map(([size, sauce], row) => {
    const index = row * 4 + bench
    return { bench, size, sauce, face: faces[index]!, coat: coats[index]! }
  }))
  return prepare({
    rng, benches, waiting: [], wood: 6, served: 0, stars: 0,
    resets: 4, resetUsed: false, hint: first ? 'seat-0' : null, last: { kind: 'start' },
  })
}

function apply(s: State, move: string): State {
  if (!s.actions.includes(move)) return s
  if (move === 'cook') {
    const full = s.load === 6
    return prepare({
      ...s, wood: s.wood - 1, served: s.served + s.waiting.length,
      stars: s.stars + Number(full) + Number(s.match),
      waiting: [], resetUsed: false, hint: null,
      last: { kind: 'cook', guests: s.waiting, full, match: s.match },
    })
  }
  const benches = s.benches.slice()
  if (move === 'reset') {
    for (const guest of s.waiting.slice().reverse()) {
      benches[guest.bench] = [guest, ...benches[guest.bench]!]
    }
    return prepare({
      ...s, benches, waiting: [], resets: s.resets - 1, resetUsed: true,
      hint: null, last: { kind: 'reset', count: s.waiting.length },
    })
  }
  const bench = Number(move.slice(5))
  const [guest, ...tail] = benches[bench]!
  benches[bench] = tail
  return prepare({
    ...s, benches, waiting: [...s.waiting, guest!], last: { kind: 'pick', guest: guest! },
    hint: move !== s.hint ? null : move === 'seat-0' ? 'seat-2' : 'cook',
  })
}

export const rules: Rules<State> = {
  start,
  moves: s => s.actions,
  apply,
  end(s) {
    if (s.actions.length) return null
    const won = s.served >= 11
    const title = !won ? '午市失利' : s.served === 11 ? '街坊小铺'
      : s.stars >= 10 ? '金字招牌' : '满堂彩'
    const result = !won ? `柴火用尽，还差${11 - s.served}人达标。`
      : s.served === 11 ? '街坊们吃得很满意。' : s.stars >= 10 ? '人人都夸这口锅！' : '全员吃饱，满10星可摘金字招牌。'
    return { won, title, detail: `招呼了${s.served}人，收获${s.stars}颗口碑星。${result}` }
  },
}
