import { Action, Left, Pointer, Right, opening } from '../../core/types';
import type { Input, Round, Rules } from '../../core/types';

type Move = 'cleave' | 'thrust' | 'pair' | 'follow';
type Pose = 'ready' | 'guard' | 'cut' | 'hurt' | 'lag';
type Event = 'none' | 'parry' | 'block' | 'hurt' | 'counter' | 'hit' | 'miss' | 'escape';

export const duration = 45 * 60, maxHp = 144, maxEnemy = 144;
export const reach = 128, cutDelay = 9;
const home = 244, rival = 556;
const patterns: readonly (readonly Move[])[] = [
  ['cleave', 'thrust', 'cleave', 'pair', 'thrust', 'thrust', 'cleave', 'pair', 'cleave', 'pair', 'thrust'],
  ['thrust', 'cleave', 'pair', 'cleave', 'cleave', 'thrust', 'pair', 'pair', 'thrust', 'cleave', 'thrust'],
];
const windup = { cleave: 86, thrust: 46, pair: 61, follow: 39 };
const damage = { cleave: 12, thrust: 9, pair: 5, follow: 8 };

export interface State extends Round {
  seed: number;
  turn: number;
  move: Move;
  phase: 'wind' | 'open' | 'rest';
  left: number;
  span: number;
  perfect: boolean;
  linked: boolean;
  hp: number;
  enemy: number;
  x: number;
  ex: number;
  vx: number;
  evx: number;
  pose: Pose;
  age: number;
  prev: number;
  event: Event;
  flash: number;
  message: string;
  contact: number;
}

export function parryWindow(s: State) {
  return s.turn < 3 ? 24 : 18;
}

function phase(s: State, name: State['phase'], frames: number) {
  s.phase = name;
  s.span = s.left = frames;
}

function prepare(s: State) {
  const sequence = patterns[s.seed & 1]!;
  s.move = sequence[s.turn % sequence.length]!;
  s.perfect = s.linked = false;
  const extra = s.turn < 3 ? 24 : (s.turn * 11 + s.seed * 7) % 21;
  phase(s, 'wind', windup[s.move] + extra);
}

function pose(s: State, name: Pose) {
  s.pose = name;
  s.age = 0;
}

function effect(s: State, event: Event, message: string, sound: State['sound']) {
  s.event = event;
  s.message = message;
  s.sound = sound;
  s.flash = 30;
  s.contact = event === 'hurt' ? s.x + 20 : event === 'parry' || event === 'block' ? s.x + 56 : s.ex - 22;
}

function resolveEnemy(s: State) {
  const guarded = s.pose === 'guard';
  s.perfect = guarded && s.age < parryWindow(s);
  if (s.perfect) {
    s.hits++;
    s.score += 20;
    effect(s, 'parry', '招架！', 'beat');
    s.evx = 9;
    pose(s, 'ready');
  } else if (guarded) {
    const chip = s.move === 'cleave' ? 4 : 2;
    s.hp = Math.max(0, s.hp - chip);
    effect(s, 'block', `早防 −${chip}`, 'snare');
    s.vx = -5;
    pose(s, 'ready');
  } else {
    const loss = damage[s.move];
    s.hp = Math.max(0, s.hp - loss);
    effect(s, 'hurt', `${s.pose === 'cut' ? '抢攻' : s.pose === 'lag' ? '防早了' : '中刀'} −${loss}`, 'hurt');
    s.vx = -11;
    pose(s, 'hurt');
  }
  if (!s.hp) {
    phase(s, 'rest', 30);
  } else if (s.move === 'pair') {
    // The first cut never leaves a punish window. Release and guard the return swing.
    s.linked = s.perfect;
    s.move = 'follow';
    phase(s, 'wind', windup.follow);
  } else if (guarded) {
    phase(s, 'open', s.perfect ? 56 : 42);
  } else {
    phase(s, 'rest', 55);
  }
}

function resolveCut(s: State) {
  if (s.phase !== 'open' || s.ex - s.x > reach) {
    if (s.phase !== 'wind' || s.left > parryWindow(s)) {
      effect(s, 'miss', s.ex - s.x > reach ? '够不到' : '对手封刀', null);
    }
    return;
  }
  const power = s.move === 'cleave' ? 12 : s.move === 'follow' ? (s.linked ? 16 : 12) : 10;
  const loss = s.perfect ? power : 5;
  s.enemy = Math.max(0, s.enemy - loss);
  s.hits++;
  s.score += loss * 10;
  if (s.perfect) {
    s.special++;
    const heal = Math.min(5, maxHp - s.hp);
    s.hp += heal;
    const name = s.linked ? '连架反击' : '反击';
    effect(s, 'counter', `${name} −${loss}${heal ? `  回血 +${heal}` : ''}`, 'chain');
  } else {
    effect(s, 'hit', `追击 −${loss}`, 'hit');
  }
  s.evx = s.perfect ? 16 : 10;
  phase(s, 'rest', s.enemy ? s.left + 24 : 30);
}

function approach(x: number, target: number, speed: number) {
  return x + Math.max(-speed, Math.min(speed, target - x));
}

function player(s: State, input: Input) {
  const touch = input.mask & Pointer ? (input.x < 400 ? Left : Right) : 0;
  const keys = touch | (input.mask & Left) | (input.mask & (Right | Action) ? Right : 0);
  const press = keys & ~s.prev;
  s.prev = keys;
  s.age++;
  if ((s.pose === 'cut' && s.age >= 38) || (s.pose === 'lag' && s.age >= 17) ||
      (s.pose === 'hurt' && s.age >= 21)) pose(s, 'ready');
  if ((s.pose === 'ready' || s.pose === 'guard') && s.hp && s.enemy) {
    if (press & Right) {
      // Starting a swing commits the blade, even during the parry window.
      s.vx = 0;
      pose(s, 'cut');
    } else if (s.pose === 'guard' && !(keys & Left) && s.age >= parryWindow(s)) {
      pose(s, 'lag');
    } else if (s.pose === 'ready' && keys === Left && s.phase !== 'open') {
      pose(s, 'guard');
      // Holding through a hit keeps a basic guard, but never renews a parry.
      if (!(press & Left)) s.age = parryWindow(s);
    }
  }
  if (s.vx) {
    s.x += s.vx;
    s.vx++;
  } else if (s.pose === 'cut' && s.age <= cutDelay) {
    s.x = Math.min(s.x + 9, s.ex - reach + 12);
  } else if (s.hp && (s.pose !== 'cut' || s.age >= 16)) {
    s.x = approach(s.x, home, 5);
  }
}

function tick(s: State, input: Input) {
  player(s, input);
  s.left--;
  if (s.evx) {
    s.ex += s.evx;
    s.evx--;
  } else if (s.phase === 'wind') {
    const target = s.left < 16 ? s.x + reach : s.move === 'follow' ? 466 : rival;
    s.ex = approach(s.ex, target, s.left < 16 ? 16 : 7);
  } else if (s.phase === 'open') {
    s.ex = approach(s.ex, home + 170, 4);
  } else if (s.enemy && s.hp) s.ex = approach(s.ex, rival, 6);

  if (!s.hp || !s.enemy) {
    if (!s.left) finish(s);
    return;
  }
  if (s.phase === 'wind' && !s.left) {
    if (s.ex - s.x <= reach) resolveEnemy(s);
    else phase(s, 'rest', 32);
  } else {
    if (s.pose === 'cut' && s.age === cutDelay) resolveCut(s);
    if (!s.left) {
      if (s.phase === 'open') {
        effect(s, 'escape', '收刀了 · 下次早攻', null);
        phase(s, 'rest', 24);
      } else {
        s.turn++;
        prepare(s);
      }
    }
  }
}

function finish(s: State) {
  const won = s.enemy === 0;
  const title = won ? '击倒对手' : s.hp ? '擂台时间到' : '被对手击倒';
  s.end = { won, title, detail: `反击 ${s.special} 次 · 对手剩余 ${s.enemy} 体力` };
  if (won) s.sound = 'win';
}

export const rules: Rules<State> = {
  init(seed) {
    const s: State = {
      ...opening, seed, turn: 0, move: 'cleave', phase: 'wind', left: 0, span: 0,
      perfect: false, linked: false, hp: maxHp, enemy: maxEnemy,
      x: home, ex: rival, vx: 0, evx: 0, pose: 'ready', age: 0, prev: 0,
      event: 'none', flash: 0, message: '', contact: 0,
    };
    prepare(s);
    return s;
  },
  step(state, input) {
    if (state.end) return state;
    const s: State = { ...state, frame: state.frame + 1, sound: null, flash: Math.max(0, state.flash - 1) };
    tick(s, input);
    if (s.frame >= duration && !s.end) finish(s);
    return s;
  },
};
