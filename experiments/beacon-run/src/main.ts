import { initialState, legal, step, tables, targets, type Action } from './core/game';

const get = (id: string) => document.getElementById(id)!;
const lanes = Array.from(document.querySelectorAll<HTMLButtonElement>('#lanes button'));
const directions = ['西', '中', '东'];
const art: Record<string, string> = {
  bell: 'M9 25q6-4 6-14a6 6 0 0 1 12 0q0 10 6 14zM18 28q3 6 6 0M9 9l-3 8m27-8 3 8',
  flare: 'M6 25L26 5l9-1-1 9-20 17M3 16l10-10m10 22 12-12M7 20l8 8',
  tide: 'M8 30L33 5m-9 2 11-4-3 12M14 8l2 12 12 2M10 21l8 8',
  dawn: 'M5 23h32M11 20a10 10 0 0 1 20 0M21 7V1M9 12 5 8m28 4 4-4M12 27h18m-13 4h8',
};
const vessels = {
  shell: '<path fill="#ff715f" d="M38 62Q8 55 4 24l19-4 3-11 14 4L56 6l4 14 16 8q-6 27-38 34Z"/><path d="M6 25l27 24-10-29 16 24 1-31 6 30 14-23-7 26 22-18" fill="#a93753"/><path d="M21 39L39 52l20-13-8 19-12 7-10-5Z" fill="#ffdfa4"/>',
  shard: '<path d="M9 52l13-12 3-15 15 9 21-18-3 27 13 6-31 14Z" fill="#fc7861"/><path d="M21 46l17-4 23 4-21 17Z" fill="#9c3555"/><path d="M34 47l5-6 6 6-6 7Z" fill="#ffe19f"/>',
  skiff: '<path stroke="#281f3c" stroke-width="4" d="M38 4v51"/><path d="M35 8Q20 33 6 42l15-3 11 3ZM42 5Q68 22 70 44L53 38l-12 5Z" fill="#ff705e"/><path d="M42 5l11 33-12 5zM35 8L21 39l11 3z" fill="#b33555"/><path d="M3 43l35 8 39-8-13 16-23 6-25-6Z" fill="#321f42"/><path d="M13 48l25 6 28-5-8 7-20 4-18-5Z" fill="#febb76"/><path d="M38 4l-18 2 5 3-6 5 19-6Z" fill="#ffdc96"/>',
};
let state = initialState();
let aim = -1;
Object.assign(window, { beaconSnapshot: () => structuredClone(state) });

const rack = tables.weapons.map(w => {
  const button = document.createElement('button');
  button.id = `weapon-${w.id}`;
  button.dataset.testid = button.id;
  button.innerHTML = `<svg viewBox="0 0 42 34" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="${Object.hasOwn(art, w.id) ? art[w.id] : art.tide}"/></svg><span></span><small></small>`;
  button.querySelector('span')!.textContent = w.name;
  button.onclick = () => dispatch({ kind: 'equip', id: w.id });
  get('weapons').append(button);
  return button;
});

const ships = new Map<string, HTMLElement>();
const x = (lane: number) => (lane + .5) / 3 * 100;
const y = (distance: number) => (5.5 - distance) * 17;

function highlight(lane: number) {
  aim = lane;
  const marked = targets(state, aim);
  lanes.forEach((button, i) => button.classList.toggle('active', i === aim && !button.disabled));
  for (const ship of state.enemies) ships.get(ship.id)!.classList.toggle('lit', marked.includes(ship));
}

function paint() {
  const over = state.phase !== 'playing';
  const next = tables.spawns.filter(s => s.turn > state.turn).sort((a, b) => a.turn - b.turn)[0];
  const definition = (id: string) => tables.enemies.find(e => e.id === id)!;
  const forecast = next ? `${next.turn - state.turn} 炮后 · ${directions[next.lane]}路来${definition(next.enemy).name}` : '最后一潮';
  get('forecast').textContent = over ? '潮汐已尽' : state.enemies.length ? forecast : `${forecast} · 点击任一路过潮`;
  get('feedback').textContent = state.feedback;
  get('feedback').style.color = state.feedbackColor;
  get('attack').textContent = String(state.attack);
  const unlocked = state.events.find(e => e.kind === 'unlock');
  const hint = state.events.some(e => e.kind === 'breach') ? '敌袭入港，灯火熄灭' :
    unlocked ? `解锁${tables.weapons.find(w => w.id === unlocked.id)!.name}` :
    state.enemies.some(e => definition(e.enemy).behavior === 'split') ? '分裂后侵入另两路' :
    state.enemies.some(e => e.distance === 1) ? '最后一格，拦截！' : '守到潮尽，留住一盏灯';
  get('status').textContent = `第 ${state.turn + 1} 潮 · 击沉 ${state.kills} · ${hint}`;
  document.querySelectorAll('.lights i').forEach((lamp, i) => lamp.classList.toggle('out', i >= state.hull));
  document.querySelector('.lights')!.setAttribute('aria-label', `剩余灯火 ${state.hull}`);
  get('effect').textContent = state.weapon === 'bell' ? '横扫最近目标所在的一排' : state.weapon === 'flare' ? '贯穿整条航道' : '重击航道最近的敌人';
  rack.forEach((button, i) => {
    const weapon = tables.weapons[i]!;
    const missing = weapon.unlockKills - state.kills;
    button.disabled = over || missing > 0;
    button.setAttribute('aria-pressed', String(state.weapon === weapon.id));
    button.querySelector('small')!.textContent = missing > 0 ? `差${missing}杀` : String(weapon.attack);
    button.title = `${weapon.rarity === 'rare' ? '稀有' : '普通'} · 攻击 ${weapon.attack}`;
  });
  lanes.forEach((button, i) => {
    button.disabled = over;
    const hit = targets(state, i);
    button.setAttribute('aria-label', `${directions[i]}航道 ${hit.map(e => `${definition(e.enemy).name}，血量${e.hp}，距离${e.distance}`).join('，') || '空过一潮'}`);
  });
  for (const [id, ship] of ships) {
    if (!state.enemies.some(e => e.id === id)) {
      ship.remove();
      ships.delete(id);
    }
  }
  for (const vessel of state.enemies) {
    const { id, lane, enemy, distance } = vessel;
    const split = definition(enemy).behavior === 'split';
    let ship = ships.get(id);
    if (!ship) {
      ship = document.createElement('div');
      ship.className = 'ship';
      ship.innerHTML = `<svg viewBox="0 0 80 72"><ellipse cx="40" cy="62" rx="36" ry="6" fill="#9ce0de" opacity=".6"/>${split ? vessels.shell : enemy === 'shard' ? vessels.shard : vessels.skiff}</svg><div><b></b><em></em></div>`;
      get('ships').append(ship);
      ships.set(id, ship);
    }
    const group = state.enemies.filter(e => e.lane === lane && e.distance === distance);
    ship.hidden = group[0] !== vessel;
    ship.style.left = `${x(lane)}%`;
    ship.style.top = `${y(distance)}%`;
    ship.classList.toggle('danger', distance === 1);
    ship.querySelector('b')!.textContent = String(vessel.hp);
    ship.querySelector('em')!.textContent = (split ? '分裂' : '') + (group.length > 1 ? ` ×${group.length}` : '');
  }
  highlight(aim);
  const beams = get('beams');
  beams.replaceChildren();
  for (const event of state.events) {
    if (event.kind !== 'hit') continue;
    const dx = beams.clientWidth * (x(event.lane) / 100 - .5);
    const dy = beams.clientHeight * (y(event.distance) / 100 - 1.06);
    const ray = document.createElement('i');
    ray.style.cssText = `width:${Math.hypot(dx, dy)}px;rotate:${Math.atan2(dy, dx)}rad;color:${state.feedbackColor}`;
    const ring = document.createElement('b');
    ring.style.cssText = `left:${x(event.lane)}%;top:${y(event.distance)}%;color:${state.feedbackColor}`;
    beams.append(ray, ring);
  }
  get('outcome').hidden = !over;
  if (over) {
    get('outcome').querySelector('h2')!.textContent = state.phase === 'won' ? '破晓 · 港湾无恙' : '灯火熄灭';
    get('outcome').querySelector('p')!.textContent = `共 ${state.turn} 炮，击沉 ${state.kills} · ` +
      (state.hull ? `守住 ${state.hull} 盏灯` : '试试用回钟同时清除并排的碎鳍');
    get('again').focus();
  }
}

function dispatch(action: Action) {
  if (!legal(state, action)) return;
  state = step(state, action);
  paint();
}
function restart() {
  state = initialState();
  aim = -1;
  paint();
}
get('restart').onclick = get('again').onclick = restart;
lanes.forEach((button, lane) => {
  button.onclick = () => dispatch({ kind: 'fire', lane });
  button.onpointerenter = button.onfocus = () => highlight(lane);
  button.onpointerleave = button.onblur = () => highlight(-1);
});
window.addEventListener('keydown', event => {
  if (event.metaKey || event.altKey || event.ctrlKey) return;
  if (event.repeat && ['Enter', ' '].includes(event.key)) event.preventDefault();
  if (event.repeat) return;
  if (event.code === 'KeyR') restart();
  if (/^[123]$/.test(event.key)) dispatch({ kind: 'fire', lane: Number(event.key) - 1 });
});
paint();
