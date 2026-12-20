import type { Rules } from '../../../../game'

type Lane = 0 | 1
type Mark = 0 | 1 | 2 | 3
type Shell = { readonly mark: Mark; readonly lane: Lane; readonly pearls: 1 | 3 }
type Pair<T> = readonly [T, T]
type Strand = {
  readonly shells: readonly Shell[]
  readonly pearls: number
  readonly score: number
  readonly mask: number
}
type Offer = { readonly gain: number; readonly risk: number }
type Passage = { readonly kind: 'pass'; readonly card: number | null; readonly gain: number }
type Haul = { readonly kind: 'bank' | 'snap'; readonly card: number | null; readonly strand: Strand }

export type State = {
  readonly rng: number
  readonly board: readonly Pair<Shell>[]
  readonly strand: Strand
  readonly offers: Pair<Offer> | null
  readonly history: readonly number[]
  readonly total: number
  readonly best: number
  readonly last: Passage | Haul | null
}

const empty: Strand = { shells: [], pearls: 0, score: 0, mask: 0 }
const marks = [0, 1, 2, 3] as const
const first = ['upper', 'lower'] as const
const continuing = [...first, 'reel'] as const
const finished = [] as const

// SplitMix32 with rejection of the incomplete last bucket.
class Stream {
  constructor(public seed: number) {}

  draw(size: number) {
    const limit = 0x100000000 - (0x100000000 % size)
    let value: number
    do {
      this.seed = (this.seed + 0x9e3779b9) >>> 0
      let x = this.seed
      x = Math.imul(x ^ (x >>> 16), 0x21f0aaad)
      x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
      value = (x ^ (x >>> 15)) >>> 0
    } while (value >= limit)
    return value % size
  }
}

function offers(strand: Strand, column: Pair<Shell>): Pair<Offer> {
  const length = strand.shells.length
  const price = (shell: Shell): Offer => {
    const mask = strand.mask | (1 << shell.mark)
    let risk = 0
    if (length > 0) {
      for (const mark of marks) if (mask & (1 << mark)) risk++
    }
    return { gain: shell.pearls + length, risk }
  }
  return [price(column[0]), price(column[1])]
}

function begin(seed: number, history: readonly number[], total: number, best: number, last: Haul | null): State {
  const random = new Stream(seed)
  const board: Pair<Shell>[] = []
  for (let i = 0; i < 8; i++) {
    const top = random.draw(4)
    const other = random.draw(3)
    const bottom = other < top ? other : other + 1
    const rich = random.draw(2)
    board.push([
      { mark: marks[top]!, lane: 0, pearls: rich === 0 ? 3 : 1 },
      { mark: marks[bottom]!, lane: 1, pearls: rich === 1 ? 3 : 1 },
    ])
  }
  return { rng: random.seed, board, strand: empty, offers: offers(empty, board[0]!), history, total, best, last }
}

function finish(s: State, rng: number, last: Haul): State {
  const saved = last.kind === 'snap' ? 0 : last.strand.score
  const history = [...s.history, saved]
  const total = s.total + saved
  const best = Math.max(s.best, saved)
  return history.length === 5
    ? { rng, board: s.board, strand: last.strand, offers: null, history, total, best, last }
    : begin(rng, history, total, best, last)
}

export const rules: Rules<State> = {
  start(seed) {
    return begin(seed >>> 0, [], 0, 0, null)
  },
  moves(s) {
    if (!s.offers) return finished
    return s.strand.shells.length ? continuing : first
  },
  apply(s, move) {
    if (!s.offers) return s
    const length = s.strand.shells.length
    if (move === 'reel' && length) {
      return finish(s, s.rng, { kind: 'bank', strand: s.strand, card: null })
    }
    if (move !== 'upper' && move !== 'lower') return s
    const lane = move === 'upper' ? 0 : 1
    const shell = s.board[length]![lane]
    const gain = s.offers[lane].gain
    const strand: Strand = {
      shells: [...s.strand.shells, shell],
      mask: s.strand.mask | (1 << shell.mark),
      pearls: s.strand.pearls + shell.pearls,
      score: s.strand.score + gain,
    }
    const random = new Stream(s.rng)
    const card = length === 0 ? null : random.draw(6)
    if (card !== null && card < 4 && (strand.mask & (1 << card))) {
      return finish(s, random.seed, { kind: 'snap', card, strand })
    }
    if (length === 7) return finish(s, random.seed, { kind: 'bank', card, strand })
    return {
      ...s, rng: random.seed, strand, offers: offers(strand, s.board[length + 1]!),
      last: { kind: 'pass', card, gain },
    }
  },
  end(s) {
    if (s.offers) return null
    const won = s.total >= 30
    const title = s.total >= 65 ? '获得金贝' : s.total >= 45 ? '获得银贝' : won ? '获得铜贝' : '采珠失败'
    const result = s.last?.kind === 'snap' ? '最后一趟断线' : '最后一趟收线'
    const detail = `${result} · 共 ${s.total} 分 · 最贵单串 ${s.best} 分`
    return { won, title, detail, score: s.total, chain: { label: '最贵单串', value: s.best, unit: '分' } }
  },
}
