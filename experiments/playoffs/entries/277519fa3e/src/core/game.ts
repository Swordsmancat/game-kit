import type { Rules } from '../../../../game'
import { aim, aligned, dispatch } from './orbit'
import type { Sky } from './orbit'

export type State = {
  sky: Sky
  seed: number
  left: number
  delivered: number
  event:
    | { kind: 'start' }
    | { kind: 'shift'; column: number; from: number }
    | { kind: 'return' }
    | { kind: 'received'; flight: Sky }
}

// Eight actions suffice on any chart. Leave three adjustments per two-star crossing.
export const limit = 14
export const manifest = 6

export function command(column: number, y: number): string {
  return `shift-${column}-${y}`
}

function end(s: State) {
  const score = s.delivered * (limit + 1) + s.left
  if (s.delivered === manifest) {
    return {
      won: true,
      title: '六件全部签收',
      detail: `三站双双入港！用掉 ${limit - s.left} 步，余下 ${s.left} 步。`,
      score,
    }
  }
  if (s.left > 0) return null
  let reason = '还差一次发射'
  if (s.event.kind === 'received') reason = '下一站已无步数'
  else if (s.sky.paths.some(p => p.hit === 'rock')) reason = '航线上还有撞星点'
  else if (s.sky.paths.some(p => p.hit === 'edge')) reason = '航线弯出星区'
  else if (!aligned(s.sky)) reason = s.sky.paths.some(p => p.hit === 'port') ? '只对准一个港，不能单收' : '两件都偏离了收件港'
  return {
    won: false,
    title: '步数耗尽',
    detail: `已送 ${s.delivered} 件。${reason}。`,
    score,
  }
}

export const rules: Rules<State> = {
  start(seed) {
    return {
      sky: dispatch(0, seed), seed, left: limit, delivered: 0,
      event: { kind: 'start' },
    }
  },
  moves(s) {
    if (end(s)) return []
    const moves: string[] = []
    for (const [column, rail] of s.sky.chart.rails.entries()) {
      for (const y of rail.slots) {
        if (y !== s.sky.stars[column]) moves.push(command(column, y))
      }
    }
    moves.push('send')
    return moves
  },
  apply(s, move) {
    if (end(s)) return s
    const left = s.left - 1
    const { sky } = s
    if (move !== 'send') {
      const match = /^shift-([01])-(\d{3})$/.exec(move)
      if (!match) return s
      const column = Number(match[1])
      const y = Number(match[2])
      const from = sky.stars[column]!
      if (from === y || !sky.chart.rails[column]?.slots.includes(y)) return s
      const stars = sky.stars.slice()
      stars[column] = y
      return { ...s, sky: aim(sky.chart, stars), left, event: { kind: 'shift', column, from } }
    }
    if (!aligned(sky)) return { ...s, left, event: { kind: 'return' } }
    const delivered = s.delivered + 2
    const event = { kind: 'received' as const, flight: sky }
    if (delivered === manifest || left === 0) return { ...s, left, delivered, event }
    const seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
    return { sky: dispatch(delivered / 2, seed >>> 12), seed, left, delivered, event }
  },
  end,
}
