import type { Analysis } from '../../../../game';
import { bit, boat, count, illuminated, posts, remaining, rules, segment, type State } from './game';

export function family(move: string): string {
  return move.slice(0, move.indexOf('-'));
}

function span(flags: number): number {
  const left = flags & -flags;
  return ((flags ^ left) << 1) - left;
}

// The final hit must be reserved for ignition, even when the whole span is ready.
function needed(buds: number, flags: number): number {
  return 1 + count(span(flags) & ~buds);
}

// Plan only as far as this boat's departure. Value the position left for the
// visible blue flags, including loose buds which will survive that ignition.
function preparation(buds: number, next: number): number {
  if (!next) return 0;
  const cost = needed(buds, next);
  const cleared = segment(buds | span(next), next & -next);
  return (cost <= 5 ? 80 : 0) + 8 * (8 - cost) + count(buds & ~cleared);
}

type Plan = { post: number; value: number };
const plans = new Map<number, Plan>();
function plan(buds: number, flags: number, next: number, strikes: number): Plan {
  const key = (flags << 17) | (next << 10) | (strikes << 7) | buds;
  const known = plans.get(key);
  if (known) return known;
  let best = { value: -1, post: 1 };
  for (const post of posts) {
    const hit = bit(post);
    const burst = segment(buds, hit);
    // All hits on a run have the same outcome.
    if (burst && (burst & -burst) !== hit) continue;
    const after = burst ? buds ^ burst : buds | hit;
    const lights = flags !== 0 && (burst & flags) === flags;
    const tail = strikes > 1
      ? plan(after, lights ? 0 : flags, next, strikes - 1).value
      : preparation(after, next);
    const value = tail + (lights ? 200 + strikes : 0) + (next ? 0 : count(burst));
    if (value > best.value) best = { value, post };
  }
  plans.set(key, best);
  return best;
}

function anomaly(s: State): string | null {
  if (!Number.isInteger(s.step) || s.step < 0 || s.step > 30) return '锤数越界';
  if (s.route.length !== 6 || s.route.some(flags => (flags & 127) !== flags || count(flags) !== 2)) return '双旗错位';
  if ((s.buds & 127) !== s.buds || (s.burst & 127) !== s.burst || (s.buds & s.burst)) return '架上残苞异常';
  if ((s.lights & ((1 << Math.ceil(s.step / 5)) - 1)) !== s.lights) return '船灯提前点亮';
  if (!Number.isInteger(s.largest) || s.largest < count(s.burst) || s.largest > 7 || (s.lights && s.largest < 2)) return '连爆纪录异常';
  if (!s.step) return s.last || s.burst || s.rang || s.largest ? '开局已有落锤' : null;
  if (!Number.isInteger(s.last) || s.last < 1 || s.last > 7) return '锤位越界';
  const hit = bit(s.last);
  if (s.burst ? segment(s.buds | s.burst, hit) !== s.burst : !(s.buds & hit)) return '引线断裂';
  const previous = Math.floor((s.step - 1) / 5);
  const flags = s.route[previous]!;
  const covered = (s.burst & flags) === flags;
  const lit = !!(s.lights & (1 << previous));
  if ((s.rang && !covered) || (covered && !lit) || (s.step % 5 === 1 && lit !== s.rang)) return '船铃与灯不符';
  return null;
}

export const analysis: Analysis<State> = {
  strategy(s) {
    if (s.step === 30) return null;
    const i = boat(s);
    const flags = illuminated(s) ? 0 : s.route[i]!;
    const choice = plan(s.buds, flags, s.route[i + 1] ?? 0, remaining(s));
    return rules.moves(s)[choice.post - 1]!;
  },
  redraw: s => s,
  progress(s) {
    const lights = count(s.lights);
    const lit = illuminated(s);
    const flags = s.route[boat(s) + Number(lit)];
    if (s.step === 30 || !flags) return Math.min(1, lights / 5);
    const target = span(flags);
    const fraction = count(s.buds & target) / (count(target) + 1);
    const possible = needed(s.buds, flags) <= remaining(s) + (lit ? 5 : 0);
    return Math.min(1, (lights + fraction * (possible ? 1 : 0.25)) / 5);
  },
  pacing(s) {
    const i = boat(s);
    const lit = illuminated(s);
    const flags = s.route[i + Number(lit)];
    const misses = i - count(s.lights) + Number(lit);
    const pressure = s.step === 30 ? Number(count(s.lights) < 5)
      : !flags ? 0
      : Math.min(1, (misses ? 1 : 0.8) * needed(s.buds, flags) / (remaining(s) + (lit ? 5 : 0)));
    return { pressure, output: count(s.burst), synergyTriggered: s.rang };
  },
  anomaly,
};
