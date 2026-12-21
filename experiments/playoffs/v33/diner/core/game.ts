import { Action, Down, Left, Pointer, Right, Up, hz, opening } from '../../core/types';
import type { Input, Round, Rules } from '../../core/types';

export const shift = 40 * hz, target = 12, prepTime = 24, windowTime = 144, chainTime = 3 * hz;
export const cooking = [210, 248, 282] as const;
export const columns = [140, 400, 660] as const;
const changeover = 72, cleanup = 66;
const menu = [
  [[1, 2, 0], [2, 0, 1], [0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2, 1]],
  [[2, 0, 1], [1, 2, 0], [0, 1, 2], [1, 0, 2], [2, 1, 0], [0, 2, 1]],
] as const;

interface Guest {
  order: number;
  turn: number;
  since: number;
  until: number;
  result: 'waiting' | 'served' | 'left';
  tip: number;
}
interface Grill {
  stage: 'prep' | 'cooking' | 'ready' | 'burnt' | 'plated';
  since: number;
  prep: number;
}
export interface State extends Round {
  market: number;
  guests: readonly Guest[];
  grills: readonly Grill[];
  focus: number; // customers 0..2, grills 3..5
  touch: boolean;
  prev: number;
  holding: number;
  combo: number;
  best: number;
  chainUntil: number;
  burns: number;
  lost: number;
  hint: { slot: number; text: string; until: number } | null;
}

function arrive(market: number, slot: number, turn: number, since: number): Guest {
  const sequence = menu[market]!;
  const order = sequence[turn % sequence.length]![slot]!;
  const priority = (slot + market + turn) % 3;
  const patience = (turn === 0 ? 12 : 9) * hz + priority * 78;
  return { order, turn, since, until: since + patience, result: 'waiting', tip: 0 };
}
function empty(): Grill {
  return { stage: 'prep', since: 0, prep: 0 };
}
function breakChain(s: State) {
  s.combo = 0;
  s.chainUntil = 0;
  s.sound = 'hurt';
}
function pointSlot({ x, y }: Input) {
  if (x < 10 || x >= 790) return -1;
  const col = Math.floor((x - 10) / 260);
  if (y >= 55 && y < 219) return col;
  if (y >= 260 && y < 450) return col + 3;
  return -1;
}

export const rules: Rules<State> = {
  init(seed) {
    const market = seed & 1;
    return {
      ...opening, market, guests: columns.map((_, i) => arrive(market, i, 0, 0)),
      grills: columns.map(empty), focus: 3, touch: false, prev: 0, holding: -1,
      combo: 0, best: 0, chainUntil: 0, burns: 0, lost: 0, hint: null,
    };
  },
  step(old, input) {
    if (old.end) return old;
    const frame = old.frame + 1;
    const s: State = { ...old, frame, sound: null, prev: input.mask };
    let guests: Guest[] | undefined, grills: Grill[] | undefined;
    function setGuest(i: number, guest: Guest) {
      (guests ??= old.guests.slice())[i] = guest;
      s.guests = guests;
    }
    function setGrill(i: number, grill: Grill) {
      (grills ??= old.grills.slice())[i] = grill;
      s.grills = grills;
    }
    if (s.hint && frame >= s.hint.until) s.hint = null;
    if (frame > s.chainUntil) s.combo = 0;
    for (let i = 0; i < 3; i++) {
      const guest = old.guests[i]!;
      if (frame >= guest.until) {
        if (guest.result === 'waiting') {
          setGuest(i, { ...guest, result: 'left', since: frame, until: frame + changeover });
          s.lost++;
          breakChain(s);
        } else setGuest(i, arrive(s.market, i, guest.turn + 1, frame));
      }
      const g = old.grills[i]!;
      const age = frame - g.since;
      if (g.stage === 'cooking' && age >= cooking[i]!) {
        setGrill(i, { ...g, stage: 'ready', since: frame });
        s.sound = 'beat';
      } else if (g.stage === 'ready' && age >= windowTime) {
        setGrill(i, { ...g, stage: 'burnt', since: frame });
        s.burns++;
        breakChain(s);
      } else if (g.stage === 'burnt' && age >= cleanup) setGrill(i, empty());
    }

    const edge = input.mask & ~old.prev;
    const slot = input.mask & Pointer ? pointSlot(input) : -1;
    const tap = !!(edge & Pointer) && slot >= 0;
    if (tap) {
      s.focus = slot;
      s.touch = true;
    } else if (edge & (Up | Down | Left | Right | Action)) {
      s.touch = false;
      const row = edge & Up ? 0 : edge & Down ? 3 : s.focus >= 3 ? 3 : 0;
      const dx = Number(!!(edge & Right)) - Number(!!(edge & Left));
      s.focus = row + (s.focus + dx + 3) % 3;
    }
    const press = tap || !!(edge & Action);
    if (press || s.holding !== s.focus || (s.touch ? slot !== s.focus : !(input.mask & Action))) s.holding = -1;
    if (press) {
      s.hint = null;
      if (s.focus < 3) {
        const guest = s.guests[s.focus]!;
        if (guest.result === 'waiting') {
          const grill = s.grills[guest.order]!;
          if (grill.stage === 'plated') {
            s.combo++;
            s.best = Math.max(s.best, s.combo);
            s.chainUntil = frame + chainTime;
            const tip = 100 + Math.min(5, s.combo - 1) * 20;
            s.hits++;
            s.score += tip;
            if (s.combo > 1) s.special++;
            s.sound = s.combo > 1 ? 'chain' : 'hit';
            setGuest(s.focus, { ...guest, result: 'served', tip, since: frame, until: frame + changeover });
            setGrill(guest.order, empty());
            if (!s.touch) s.focus = guest.order + 3;
          } else {
            s.hint = { slot: s.focus, text: grill.stage === 'ready' ? '先点起锅' : '这单还没好', until: frame + 42 };
          }
        }
      } else {
        const i = s.focus - 3;
        const g = s.grills[i]!;
        if (g.stage === 'prep' || g.stage === 'burnt') {
          if (g.stage === 'burnt') setGrill(i, empty());
          s.holding = s.focus;
        } else if (g.stage === 'ready') {
          setGrill(i, { ...g, stage: 'plated', since: frame });
          s.sound = 'pick';
          if (!s.touch) s.focus = i;
        } else {
          s.hint = { slot: s.focus, text: g.stage === 'cooking' ? '等到绿区' : '已装盘', until: frame + 42 };
        }
      }
    }
    if (s.holding >= 3) {
      const i = s.holding - 3;
      const g = s.grills[i]!;
      const prep = g.prep + 1;
      if (prep === prepTime) {
        setGrill(i, { stage: 'cooking', since: frame, prep });
        s.holding = -1;
        s.sound = 'pick';
      } else setGrill(i, { ...g, prep });
    }
    if (frame === shift) {
      const won = s.hits >= target;
      if (won) s.sound = 'win';
      s.end = {
        won, title: won ? '满摊收工！' : `还差 ${target - s.hits} 单`,
        detail: `出餐 ${s.hits} 单 · 最高 ${s.best} 连 · 烤焦 ${s.burns} 次 · 走了 ${s.lost} 位`,
      };
    }
    return s;
  },
};
