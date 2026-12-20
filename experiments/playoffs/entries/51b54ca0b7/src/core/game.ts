import type { Rules } from '../../../../game'

type Lane = 0 | 1 | 2
type Terrain = 'snow' | 'powder' | 'wall' | 'cave' | 'cliff'
type Row = { readonly tiles: readonly [Terrain, Terrain, Terrain]; readonly scarf: Lane }
type Step = {
  readonly lane: Lane
  readonly terrain: Terrain
  readonly scarf: boolean
  readonly across: boolean
  readonly size: number
  readonly action: string | null
}

export type State = {
  readonly rng: number
  readonly course: readonly Row[]
  readonly passed: number
  readonly lane: Lane
  readonly size: number
  readonly scarves: number
  readonly options: readonly Step[]
  readonly last: (Step & { readonly from: Lane; readonly before: number }) | null
}

const lanes = [0, 1, 2] as const
const directions = ['left', 'center', 'right'] as const
const opening: readonly Row[] = [
  { tiles: ['snow', 'powder', 'cliff'], scarf: 1 },
  { tiles: ['wall', 'cave', 'snow'], scarf: 0 },
  { tiles: ['cave', 'snow', 'cave'], scarf: 2 },
  { tiles: ['powder', 'wall', 'snow'], scarf: 2 },
]

// Zero denotes a blocked landing. Test the entrance after shedding snow.
function landing(size: number, across: boolean, terrain: Terrain): number {
  const entry = size - (across ? 2 : 0)
  if (entry < 1 || terrain === 'cliff') return 0
  if (terrain === 'wall') return entry >= 4 ? entry - 3 + 1 : 0
  if (terrain === 'cave' && entry > 3) return 0
  return Math.min(6, entry + (terrain === 'powder' ? 2 : 0) + 1)
}

function options(row: Row | undefined, from: Lane, before: number): Step[] {
  if (!row) return []
  return lanes.map(lane => {
    const terrain = row.tiles[lane]
    const across = Math.abs(from - lane) === 2
    const size = landing(before, across, terrain)
    return { lane, terrain, across, size, scarf: lane === row.scarf, action: size ? directions[lane] : null }
  })
}

function randomRow(random: (limit: number) => number): Row {
  // Reserve 15% per lane for a single cliff, then use conditional weights
  // 30:15:20:20 for each remaining tile. Scarves are uniform on solid ground.
  const cliff = Math.floor(random(20) / 3)
  function tile(lane: Lane): Terrain {
    if (lane === cliff) return 'cliff'
    const roll = random(17)
    if (roll < 6) return 'snow'
    if (roll < 9) return 'powder'
    return roll < 13 ? 'wall' : 'cave'
  }
  const index = random(cliff < 3 ? 2 : 3)
  return { tiles: [tile(0), tile(1), tile(2)], scarf: (index >= cliff ? index + 1 : index) as Lane }
}

// Each lane has five possible end sizes (2..6). Keep the best scarf count
// per state, pruning paths that have already missed more than two scarves.
function qualifies(rows: readonly Row[], counts: Int8Array, reachable: Uint16Array): boolean {
  counts.fill(-1)
  counts[5] = 0
  let from = 0
  let to = 15
  let mask = 1 << 5
  for (let turn = 0; turn < rows.length; turn++) {
    const row = rows[turn]!
    reachable[turn] = mask
    counts.fill(-1, to, to + 15)
    mask = 0
    for (let bits = reachable[turn]!; bits; bits &= bits - 1) {
      const id = 31 - Math.clz32(bits & -bits)
      const lane = Math.floor(id / 5)
      for (const target of lanes) {
        const size = landing(id % 5 + 2, Math.abs(target - lane) === 2, row.tiles[target])
        if (!size) continue
        const scarves = counts[from + id]! + Number(target === row.scarf)
        if (scarves < turn - 1) continue
        const next = target * 5 + size - 2
        mask |= 1 << next
        counts[to + next] = Math.max(counts[to + next]!, scarves)
      }
    }
    if (!mask) return false
    from = to
    to = 15 - from
  }

  // Count forks only if both alternatives actually lead to the foot of
  // the mountain. The alternative may sacrifice the high score.
  let forks = 0
  let finishable = 0x7fff
  for (let turn = rows.length - 1; turn >= 0; turn--) {
    const row = rows[turn]!
    let previous = 0
    let fork = false
    for (let id = 0; id < 15; id++) {
      let routes = 0
      for (const target of lanes) {
        const size = landing(id % 5 + 2, Math.abs(target - Math.floor(id / 5)) === 2, row.tiles[target])
        if (size && (finishable & (1 << (target * 5 + size - 2)))) routes++
      }
      if (routes) previous |= 1 << id
      if (routes > 1 && (reachable[turn]! & (1 << id))) fork = true
    }
    if (fork && ++forks === 3) return true
    finishable = previous
  }
  return false
}

function start(seed: number): State {
  let rng = seed >>> 0
  function random(limit: number): number {
    rng = (rng + 0x6d2b79f5) >>> 0
    let value = Math.imul(rng ^ (rng >>> 15), rng | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return Math.floor(((value ^ (value >>> 14)) >>> 0) * limit / 4294967296)
  }
  const course = [...opening]
  const counts = new Int8Array(30)
  const reachable = new Uint16Array(20)
  do {
    for (let i = opening.length; i < 20; i++) course[i] = randomRow(random)
  } while (!qualifies(course, counts, reachable))
  return { rng, course, passed: 0, lane: 1, size: 2, scarves: 0, options: options(course[0], 1, 2), last: null }
}

export const rules: Rules<State> = {
  start,
  moves(state) {
    const actions: string[] = []
    for (const option of state.options) if (option.action) actions.push(option.action)
    return actions
  },
  apply(state, move) {
    const step = state.options.find(option => option.action === move)
    if (!step) return state
    const passed = state.passed + 1
    return {
      rng: state.rng, course: state.course, passed, lane: step.lane, size: step.size,
      scarves: state.scarves + Number(step.scarf),
      last: { ...step, from: state.lane, before: state.size },
      options: options(state.course[passed], step.lane, step.size),
    }
  },
  end(state) {
    const won = state.passed === state.course.length
    if (!won && state.options.some(option => option.action)) return null
    const stars = state.scarves >= 18 ? '三星' : state.scarves >= 14 ? '二星' : '一星'
    const score = state.scarves * 100 + (won ? 500 : 0)
    return {
      won, score,
      title: won ? `${stars}抵达山脚` : '陷进雪里了',
      detail: won ? `围巾 ${state.scarves}/20 · 到达奖励 500 分 · 共 ${score} 分`
        : `第 ${state.passed + 1} 排无路可走 · 围巾 ${state.scarves}/20 · ${score} 分`,
    }
  },
}
