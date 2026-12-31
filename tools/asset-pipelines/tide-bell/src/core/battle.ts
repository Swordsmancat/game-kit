export type Weapon = 'hammer' | 'sword'
export type Command = 'strike' | 'swap' | 'dodge'
export type Input = { move: number, command?: Command }
export type HeroAction = Command | 'run' | 'idle' | 'hurt' | 'dead'
export type BeastAction = 'idle' | 'windup' | 'slam' | 'recover' | 'break' | 'hurt' | 'dead'
export type Signal = 'miss' | 'guard' | 'dent' | 'break' | 'cut' | 'win' | 'floor' | 'evade' | 'hurt' | 'lost'
// Ages count completed steps. A dodge may replace a strike through cancelThrough, inclusive.
export const hammers = {
  original: { length:40, contact:22, cancelThrough:11 },
  recovery: { length:41, contact:22, cancelThrough:11 },
  late:     { length:41, contact:23, cancelThrough:11 },
} as const
export type Hammer = keyof typeof hammers
const sword = { length:20, contact:11, cancelThrough:5 } as const
export type CommandEvent = 'queue' | 'replace' | 'expire' | 'start' | 'cancel' | 'interrupt'
type Observe = (event: CommandEvent, command: Command) => void
export interface Battle {
  hammer: Hammer, frame: number,
  tick: number, x: number, hp: number, weapon: Weapon, hero: HeroAction, age: number,
  boss: BeastAction, phase: number, armor: number, heart: number, freeze: number,
  queued?: Command, buffer: number, result: 'win' | 'lost' | null, signal?: Signal, at: number
}
export const ground = 294
export const bossX = 482
export const contactX = {hammer:300, sword:287}
const duration = {hurt:24, dodge:28, swap:22, run:30, idle:120, dead:54}
export function encounter(hammer: Hammer = 'original'): Battle {
  return {hammer, frame:0, tick:0, x:162, hp:3, weapon:'hammer', hero:'idle', age:0,
    boss:'idle', phase:0, armor:2, heart:5, freeze:0, buffer:0, result:null, at:-100}
}
export function strikeTiming(s: Battle) {
  return s.weapon === 'hammer' ? hammers[s.hammer] : sword
}
export function heroDuration(s: Battle) {
  return s.hero === 'strike' ? strikeTiming(s).length : duration[s.hero]
}
// Both rigs draw contact at 55% of their authored curve, independent of the rule clock.
export function heroProgress(s: Battle) {
  if (s.hero !== 'strike') return s.age / duration[s.hero]
  const {length, contact} = strikeTiming(s)
  return s.age <= contact ? s.age / contact * .55 : .55 + (s.age-contact) / (length-contact) * .45
}
export function beastDuration(s: Battle) {
  switch (s.boss) {
    case 'idle': return s.armor ? 77 : 42
    case 'windup': return s.armor ? 55 : 38
    case 'slam': return s.armor ? 24 : 16
    case 'recover': return s.armor ? 65 : 54
    case 'break': return 57
    case 'hurt': return 13
    case 'dead': return 75
  }
}
export const dangerStart = (s: Battle) => s.armor ? 256 : 205
export const exposed = (s: Battle) => s.boss === 'idle' || s.boss === 'recover' && s.phase >= beastDuration(s)*.78
function pose(s: Battle, action: HeroAction) { s.hero = action; s.age = 0 }
function stance(s: Battle, action: BeastAction) { s.boss = action; s.phase = 0 }
function signal(s: Battle, event: Signal, freeze=0) { s.signal = event; s.at = s.tick; s.freeze = freeze }

function swing(s: Battle) {
  if (Math.abs(s.x - contactX[s.weapon]) > 16 || !exposed(s)) return signal(s,'miss')
  if (s.armor) {
    if (s.weapon === 'sword') return signal(s,'guard',2)
    if (--s.armor === 0) {
      stance(s,'break'); signal(s,'break',6)
    } else {
      stance(s,'hurt'); signal(s,'dent',4)
    }
  } else {
    // The hammer head cannot fit through the opening in the breastplate.
    if (s.weapon === 'hammer') return signal(s,'guard',2)
    if (--s.heart === 0) {
      s.result = 'win'; stance(s,'dead'); signal(s,'win',7)
    } else {
      signal(s,'cut',2)
    }
  }
}
function slam(s: Battle) {
  if (s.x < dangerStart(s)) return signal(s,'floor')
  if (s.hero === 'dodge' && s.age >= 2 && s.age <= 20) return signal(s,'evade')
  s.queued = undefined
  if (--s.hp === 0) {
    s.result = 'lost'; pose(s,'dead'); signal(s,'lost',5)
  } else {
    pose(s,'hurt'); signal(s,'hurt',4)
  }
}
function advanceBoss(s: Battle) {
  if (s.boss === 'idle' && s.x < 225 && s.armor === 2) return
  s.phase++
  const length = beastDuration(s)
  if (s.boss === 'slam' && s.phase === length/2) slam(s)
  if (s.phase < length) return
  switch (s.boss) {
    case 'hurt': case 'break': case 'idle': stance(s,'windup'); break
    case 'windup': stance(s,'slam'); break
    case 'slam': stance(s,'recover'); break
    case 'recover': stance(s,'idle'); break
    case 'dead': s.phase = length
  }
}

// One 60 Hz tick. A contact can interrupt an attack before it spends its hit.
export function step(s: Battle, input: Input, observe?: Observe) {
  s.frame++
  if (input.command && !s.result) {
    if (s.queued) observe?.('replace', s.queued)
    s.queued = input.command; s.buffer = 9
    observe?.('queue', input.command)
  }
  if (s.freeze) { s.freeze--; return }
  s.tick++
  if (s.result) {
    if (s.result === 'win' || s.boss !== 'idle') advanceBoss(s)
    if (s.age < heroDuration(s)) s.age++
    else if (s.hero !== 'dead') pose(s,'idle')
    return
  }
  if (s.queued && s.buffer === 0) {
    observe?.('expire', s.queued); s.queued = undefined
  }
  const free = s.hero === 'idle' || s.hero === 'run' || s.age >= heroDuration(s)
  const cancel = s.hero === 'strike' && s.queued === 'dodge' && s.age <= strikeTiming(s).cancelThrough
  if ((free || cancel) && s.queued) {
    observe?.(cancel ? 'cancel' : 'start', s.queued)
    pose(s,s.queued); s.queued = undefined
  } else if (free) {
    const nextX = Math.max(61, Math.min(309, s.x + Math.sign(input.move)*3))
    const action = nextX === s.x ? 'idle' : 'run'
    if (action !== s.hero) pose(s,action)
    s.x = nextX
  }
  s.age = (s.hero === 'idle' || s.hero === 'run') ? (s.age+1) % heroDuration(s) : s.age+1
  if (s.hero === 'swap' && s.age === duration.swap/2) s.weapon = s.weapon === 'sword' ? 'hammer' : 'sword'
  if (s.hero === 'dodge' && s.age <= 12) s.x = Math.max(61,s.x-5)
  if (s.hero === 'hurt' && s.age <= 9) s.x = Math.max(61,s.x-4)
  if (s.queued) s.buffer--
  const contact = strikeTiming(s).contact
  if (s.hero === 'strike' && s.age <= contact) {
    const dx = contactX[s.weapon] - s.x
    if (Math.abs(dx) <= 34) s.x += Math.sign(dx)*Math.min(Math.abs(dx),4)
  }
  const attacking = s.hero === 'strike'
  advanceBoss(s)
  if (attacking && s.hero !== 'strike') observe?.('interrupt', 'strike')
  if (s.hero === 'strike' && s.age === contact) swing(s)
}

// The exhibition uses only the same legal inputs as the keyboard and touch controls.
export function exhibition(s: Battle): Input {
  if (s.tick < 80 || s.freeze || s.result || (s.hero !== 'idle' && s.hero !== 'run' && s.age < heroDuration(s))) return {move:0}
  if (s.boss === 'windup' && s.phase >= beastDuration(s)-6) return {move:0,command:'dodge'}
  if (s.boss === 'slam' || s.boss === 'windup') return {move:0}
  if (!s.armor && s.weapon === 'hammer') return {move:0,command:'swap'}
  if (s.x < contactX[s.weapon]-7) return {move:1}
  if (exposed(s) && (s.boss !== 'idle' || beastDuration(s)-s.phase > strikeTiming(s).contact)) return {move:0,command:'strike'}
  return {move:0}
}
