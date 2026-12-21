export const STEP = 20, LIMIT = 1200, DESTINATION = 4850, PLANE_X = 168;
export const EYE = 26;
// Distance, altitude on screen, heave amplitude, clear radius.
export const rings = [
  [365, 177, 9, 77], [755, 362, 15, 72], [1170, 294, 36, 70],
  [1540, 185, 25, 68], [1960, 397, 31, 68], [2310, 232, 46, 66],
  [2660, 353, 48, 66], [3080, 159, 25, 64], [3410, 265, 42, 64],
  [3750, 394, 39, 63], [4130, 195, 42, 63], [4510, 317, 45, 62],
] as const;
export const altitude = (index: number, tick: number) => {
  const [, y, swing] = rings[index]!;
  return y + swing * Math.sin(tick * .035 + index * 2.4);
};
export const TAIL_TICKS = 24, REACH = 72, MAX_FEATHERS = 2;
export type Pass = 'high' | 'low' | 'hit' | 'eye' | 'saved';
export interface Flight {
  tick: number; distance: number; y: number; vy: number; held: boolean; wind: number;
  next: number; hits: number; eyes: number; last: Pass | null; passTick: number; feathers: number;
  phase: 'flight' | 'delivered' | 'night';
}
export function launch(): Flight {
  return { tick: 0, distance: 0, y: 315, vy: 0, held: false, wind: 0, next: 0,
    hits: 0, eyes: 0, last: null, passTick: -100, feathers: 0, phase: 'flight' };
}
const pitchSpeed = (vy:number, held:boolean) => vy + ((held ? -234 : 210) - vy) * .092;
const planeHeight = (y:number, vy:number) => Math.min(476, Math.max(96, y + vy * STEP / 1000));
const advanceDistance = (wind:number) => wind > 0 ? 56 : 34;

// The guide ends at the next scoring plane. Once crossed, its wind reward changes the projection.
export function project(s:Flight, held:boolean, dot:(dx:number,y:number)=>void) {
  let {distance,y,vy}=s;
  const end=Math.min(rings[s.next]?.[0]??DESTINATION,DESTINATION-s.feathers*REACH)*10;
  for(let i=1;i<=28&&s.tick+i<LIMIT;i++){
    distance+=advanceDistance(s.wind-i+1);
    if(distance>=end)break;
    vy=pitchSpeed(vy,held);
    y=planeHeight(y,vy);
    if(y===96||y===476)vy=0;
    if(i%4===0&&i>=12)dot((distance-s.distance)/10,y);
  }
}
// One rule tick. Distances are in tenths of a screen pixel until converted for rendering.
export function fly(s: Flight, held: boolean): Flight {
  if (s.phase !== 'flight') return s;
  const tick = s.tick + 1;
  const distance = s.distance + advanceDistance(s.wind);
  let vy = pitchSpeed(s.vy,held);
  const y = planeHeight(s.y,vy);
  if (y === 96 || y === 476) vy = 0;
  let { wind, next, hits, eyes, last, passTick, feathers } = s;
  if (wind) wind--;
  const ring = rings[next];
  if (ring && distance >= ring[0] * 10) {
    const delta = y - altitude(next, tick);
    if (Math.abs(delta) <= ring[3]) {
      last = Math.abs(delta) <= EYE ? 'eye' : 'hit';
      hits++;
      if (last === 'eye') eyes++;
      wind = last === 'eye' ? 66 : 40;
    } else last = delta < 0 ? 'high' : 'low';
    next++;
    passTick = tick;
  } else if ((last === 'low' || last === 'high') && feathers < MAX_FEATHERS && tick - passTick <= TAIL_TICKS) {
    const toward = last === 'low' ? -1 : 1;
    const width = rings[next-1]![3] - (tick-passTick);
    if (held === (last === 'low') && toward*vy > 60 && Math.abs(y-altitude(next-1,tick)) <= width) {
      feathers++;
      last = 'saved';
      passTick = tick;
    }
  }
  const phase = distance >= (DESTINATION - feathers*REACH) * 10 ? 'delivered' : tick >= LIMIT ? 'night' : 'flight';
  return { tick, distance, y, vy, held, wind, next, hits, eyes, last, passTick, feathers, phase };
}
export interface Command { kind: 'hold' | 'release'; ticks: number }
export function advance(s: Flight, action: Command) {
  for (let i = 0; i < action.ticks && s.phase === 'flight'; i++) s = fly(s, action.kind === 'hold');
  return s;
}
