export type Car = 'F' | 'L' | 'E' | 'P'
export type Output = { light: boolean; units: number }
export type Stop = { name: string; heat: number; light: number; offer: readonly [Car, Car] }
export const line: readonly Stop[] = [
  { name: '冻月原', heat: 4, light: 1, offer: ['F','L'] },
  { name: '盲山隧道', heat: 2, light: 6, offer: ['P','E'] },
  { name: '寒松岭', heat: 9, light: 3, offer: ['E','F'] },
  { name: '长雾海', heat: 4, light: 13, offer: ['L','P'] },
  { name: '极夜之巅', heat: 12, light: 12, offer: ['P','E'] },
]
export const capacity = 8
export type Train = {
  section: number; hull: number; cars: Car[]; draft: number | null
  dynamo: number | null; spent: boolean
  status: 'station' | 'lost' | 'dawn'
}
export type Action = { kind: 'fit'; slot: number } | { kind: 'swap'; a: number; b: number } | { kind: 'generate'; target: number | null } | { kind: 'depart' } | { kind: 'restart' }
export function start(): Train {
  return { section: 0, hull: capacity, cars: [], draft: null, status: 'station', dynamo: null, spent: false }
}

export function supply(cars: readonly Car[], stop: Stop, dynamo: number | null = null) {
  let heat = 2, light = 0
  let prev: Output = { light: false, units: heat }
  const chain = [prev]
  for (const c of cars) {
    const next: Output = c === 'F' || c === 'L' ? { light: c === 'L', units: 3 }
      : { light: c === 'P' ? !prev.light : prev.light, units: prev.units + 1 }
    if (dynamo === chain.length - 1) next.light = true
    if (next.light) light += next.units
    else heat += next.units
    chain.push(next)
    prev = next
  }
  const cold = Math.max(0, stop.heat - heat), dark = Math.max(0, stop.light - light)
  return { heat, light, chain, cold, dark, damage: cold + dark + Number(dynamo !== null) }
}

export function legal(s: Train, action: Action): boolean {
  if (action.kind === 'restart') return true
  if (s.status !== 'station') return false
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < s.cars.length
  switch (action.kind) {
    case 'fit': return action.slot === 0 || action.slot === 1
    case 'swap': return valid(action.a) && valid(action.b) && action.a !== action.b
    case 'generate': return s.draft !== null && !s.spent && (action.target === null
      ? s.dynamo !== null
      : valid(action.target) && !supply(s.cars, line[s.section]!).chain[action.target + 1]!.light)
    case 'depart': return s.draft !== null
  }
}

export function step(s: Train, a: Action): Train {
  if (!legal(s,a)) throw Error(`Invalid train action ${a.kind}`)
  switch (a.kind) {
    case 'restart': return start()
    case 'generate': return { ...s, dynamo: a.target }
    case 'fit': {
      const cars = s.cars.slice(), draft = s.draft ?? cars.length
      cars[draft] = line[s.section]!.offer[a.slot]!
      return { ...s, cars, draft, dynamo: null }
    }
    case 'swap': {
      const { a: i, b: j } = a, cars = s.cars.slice()
      ;[cars[i],cars[j]] = [cars[j]!,cars[i]!]
      const draft = s.draft === i ? j : s.draft === j ? i : s.draft
      return { ...s, cars, draft, dynamo: null }
    }
    case 'depart': {
      const { damage } = supply(s.cars, line[s.section]!, s.dynamo)
      const hull = Math.max(0, s.hull - damage)
      const section = s.section + (hull > 0 ? 1 : 0)
      const status = !hull ? 'lost' : section === line.length ? 'dawn' : 'station'
      return { section, cars: s.cars, draft: null, hull, status, spent: s.spent || s.dynamo !== null,
        dynamo: status === 'station' ? null : s.dynamo }
    }
  }
}
