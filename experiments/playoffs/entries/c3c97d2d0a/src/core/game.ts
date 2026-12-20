import type { Rules } from '../../../../game'

type Point = { x: number; y: number }
type Motion = Point & { vx: number; vy: number }
type Flight = Motion & { delivered: number; via: number | null }
type Option = Motion & { move: string; inside: boolean }
type Route = { stars: Point[]; order: number[]; start: Motion }

export type State = {
  seed: number
  rng: number
  stars: Point[]
  order: number[]
  optimum: number
  ship: Flight
  history: Flight[]
  reversed: Flight | null
  remaining: number
  undos: number
  options: Option[]
  halted: boolean
  retired: boolean
}

const width = 9
const height = 7
const deliveries = 4
const allowance = 14
const introductory: Route = {
  stars: [{ x: 3, y: 2 }, { x: 6, y: 2 }, { x: 7, y: 5 },
    { x: 2, y: 5 }, { x: 5, y: 3 }, { x: 0, y: 0 }],
  order: [0, 1, 2, 3],
  start: { x: 1, y: 3, vx: 1, vy: 0 },
}

function pull(position: number, velocity: number, target: number): number {
  return Math.max(-2, Math.min(2, velocity + Math.sign(target - position)))
}

function inside(x: number, y: number): boolean {
  return x >= 0 && x < width && y >= 0 && y < height
}

function choices(stars: Point[], ship: Motion): Option[] {
  const result: Option[] = []
  for (let i = 0; i <= stars.length; i++) {
    const star = stars[i]
    const vx = star ? pull(ship.x, ship.vx, star.x) : ship.vx
    const vy = star ? pull(ship.y, ship.vy, star.y) : ship.vy
    const x = ship.x + vx
    const y = ship.y + vy
    result.push({ move: star ? `pull-${i}` : 'glide', x, y, vx, vy, inside: inside(x, y) })
  }
  return result
}

// Each cell has 25 possible velocities for each unfinished delivery stage.
const cells = width * height
const capacity = cells * 25 * deliveries

function pack(x: number, y: number, vx: number, vy: number, stage: number): number {
  return ((stage * cells + y * width + x) * 5 + vy + 2) * 5 + vx + 2
}

function shortest(route: Route, limit: number, queue: Uint16Array, seen: Uint8Array): number {
  const { stars, start, order } = route
  const first = pack(start.x, start.y, start.vx, start.vy, 0)
  queue[0] = first
  seen.fill(0)
  seen[first] = 1
  let head = 0
  let tail = 1
  for (let depth = 1; depth <= limit && head < tail; depth++) {
    const boundary = tail
    while (head < boundary) {
      const key = queue[head++]!
      const vx = key % 5 - 2
      const vy = Math.floor(key / 5) % 5 - 2
      const cell = Math.floor(key / 25)
      const stage = Math.floor(cell / cells)
      const x = cell % width
      const y = Math.floor(cell / width) % height
      const goal = stars[order[stage]!]!
      for (let i = 0; i <= stars.length; i++) {
        const star = stars[i]
        const dx = star ? pull(x, vx, star.x) : vx
        const dy = star ? pull(y, vy, star.y) : vy
        const nx = x + dx
        const ny = y + dy
        if (!inside(nx, ny)) continue
        const next = stage + Number(nx === goal.x && ny === goal.y)
        if (next === deliveries) return depth
        if (depth === limit) continue
        const code = pack(nx, ny, dx, dy, next)
        if (seen[code]) continue
        seen[code] = 1
        queue[tail++] = code
      }
    }
  }
  return Infinity
}

function generate(random: (n: number) => number): Route {
  const stars: Point[] = []
  const available = Array.from({ length: cells }, (_, i) => i)
  for (let i = 0; i < 6; i++) {
    const cell = available[random(available.length)]!
    const x = cell % width
    const y = Math.floor(cell / width)
    stars.push({ x, y })
    // Even after five picks, at most 45 of the 63 squares are excluded.
    let keep = 0
    for (const other of available) {
      if (Math.abs(other % width - x) > 1 || Math.abs(Math.floor(other / width) - y) > 1) {
        available[keep++] = other
      }
    }
    available.length = keep
  }
  const order = [0, 1, 2, 3, 4, 5]
  for (let i = 0; i < deliveries; i++) {
    const j = i + random(order.length - i)
    const temp = order[i]!
    order[i] = order[j]!
    order[j] = temp
  }
  order.length = deliveries
  let cell = random(cells)
  while (stars.some(star => star.y * width + star.x === cell)) cell = random(cells)
  const direction = random(4)
  const vx = direction === 0 ? 1 : direction === 1 ? -1 : 0
  const vy = direction === 2 ? 1 : direction === 3 ? -1 : 0
  return { stars, order, start: { x: cell % width, y: Math.floor(cell / width), vx, vy } }
}

function update(state: Omit<State, 'options' | 'remaining' | 'halted'>): State {
  const remaining = allowance - state.history.length
  const options = choices(state.stars, state.ship)
  const halted = remaining === 0 || !options.some(choice => choice.inside)
  return { ...state, remaining, options, halted }
}

function start(seed: number): State {
  let rng = seed >>> 0
  function random(n: number): number {
    rng = (rng + 0x6d2b79f5) >>> 0
    let value = Math.imul(rng ^ (rng >>> 15), 1 | rng)
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
    return Math.floor(((value ^ (value >>> 14)) >>> 0) * n / 4294967296)
  }
  const queue = new Uint16Array(capacity)
  const seen = new Uint8Array(capacity)
  let route: Route
  let optimum: number
  if (seed === 0) {
    route = introductory
    optimum = shortest(route, allowance, queue, seen)
  } else {
    do {
      route = generate(random)
      optimum = shortest(route, 12, queue, seen)
    } while (optimum < 8 || optimum > 12)
  }
  return update({
    seed, rng, stars: route.stars, order: route.order, optimum,
    ship: { ...route.start, delivered: 0, via: null }, history: [], reversed: null,
    undos: 12, retired: false,
  })
}

function canUndo(s: State): boolean {
  return s.history.length > 0 && s.undos > 0
}

function finished(s: State): boolean {
  return s.ship.delivered === deliveries || s.retired || (s.halted && !canUndo(s))
}

export const rules: Rules<State> = {
  start,
  moves(s) {
    if (finished(s)) return []
    if (s.halted) return ['undo', 'finish']
    const moves = s.options.filter(option => option.inside).map(option => option.move)
    if (canUndo(s)) moves.push('undo')
    return moves
  },
  apply(s, move) {
    if (finished(s)) return s
    if (move === 'undo' && canUndo(s)) {
      return update({ ...s, ship: s.history[s.history.length - 1]!, history: s.history.slice(0, -1),
        reversed: s.ship, undos: s.undos - 1 })
    }
    if (s.halted) return move === 'finish' ? { ...s, retired: true } : s
    const via = s.options.findIndex(option => option.move === move && option.inside)
    if (via < 0) return s
    const { x, y, vx, vy } = s.options[via]!
    const goal = s.stars[s.order[s.ship.delivered]!]!
    const delivered = s.ship.delivered + Number(goal.x === x && goal.y === y)
    return update({ ...s, ship: { x, y, vx, vy, delivered, via },
      history: [...s.history, s.ship], reversed: null })
  },
  end(s) {
    if (!finished(s)) return null
    const steps = s.history.length
    const info = `飞行${steps}步 · 最优${s.optimum}步`
    if (s.ship.delivered === deliveries) {
      const score = steps === s.optimum ? 3 : steps <= s.optimum + 2 ? 2 : 1
      return { won: true, title: '四件全送达', detail: `${'★'.repeat(score)} · ${info}`, score }
    }
    return { won: false, title: s.remaining === 0 ? '飞行次数用尽' : '已无安全落点',
      detail: `送达${s.ship.delivered}件 · ${info}`, score: 0 }
  },
}
