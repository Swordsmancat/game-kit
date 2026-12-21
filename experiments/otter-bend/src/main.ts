import { bends } from './core/bends';
import { advice, behind, jump, landing, start, turns, type Crossing, type Direction } from './core/crossing';
import { createScene, motion, type Move } from './scene';
import { icon, instructions, mount } from './interface';
import * as sound from './audio';

mount();
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const scene = createScene($<HTMLCanvasElement>('canvas'));
const info = $('#info'), targets = $('#targets'), dialog = $<HTMLDialogElement>('dialog');
const undo = $<HTMLButtonElement>('#undo'), retry = $<HTMLButtonElement>('#retry');
const primary = $<HTMLButtonElement>('#primary'), hint = $<HTMLButtonElement>('#hint');
const words = { L: '左', R: '右', U: '上', D: '下' };
const keys: Record<string, Direction> = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' };
const history: Crossing[] = [];
const records = new Set<number>();
let state = start(0), move: Move | undefined;
let hover: Direction | undefined, guide: Direction | undefined;
let buffered: Direction | undefined;

function layout() {
  scene.layout(state.level, $('header').getBoundingClientRect().bottom + 10, $('footer').getBoundingClientRect().top - 8);
  targets.style.setProperty('--hit', `${108 * scene.scale()}px`);
  for (const button of targets.querySelectorAll('button')) {
    const p = scene.at(Number(button.value));
    button.style.left = `${p.x}px`;
    button.style.top = `${p.y}px`;
  }
}

function buildTargets() {
  targets.replaceChildren();
  if (state.phase !== 'playing') return;
  for (const dir of turns) {
    const dest = landing(state, dir);
    if (dest === undefined) continue;
    const target = document.createElement('button');
    target.value = String(dest);
    if (dest === bends[state.level]!.home) target.className = 'entrance';
    target.setAttribute('aria-label', `向${words[dir]}跳`);
    target.onpointerenter = e => { if (e.pointerType !== 'touch') hover = dir; };
    target.onfocus = () => hover = dir;
    target.onblur = target.onpointerleave = () => hover = undefined;
    target.onclick = () => play(dir);
    targets.append(target);
  }
}

function message(): [string, string] {
  const { level, big, pup, steps, phase } = state;
  const bend = bends[level]!;
  if (phase === 'home') return [level === bends.length - 1 ? '穿过八道湾，回家啦！' : '一起到家啦！', `用了 ${steps} 跳`];
  if (phase === 'stranded') return ['桥接不上了', '收回最后一卷，换个方向试试。'];
  if (guide) {
    const other = behind(state, guide);
    return [`向${words[guide]}跳`, other === undefined ? '试试从这块石头换个位置。' : `身后的木卷会铺向${words[turns.find(d => landing(state, d) === other)!]}边。`];
  }
  if (big === bend.home) return ['小獭还没到', '回头看看，哪里少了一座桥？'];
  if (level === 0) return steps ? ['木卷往身后铺', '再跳一次，让小獭跟上。'] : ['一起回家', '点有爪印的石头。大獭能跳，小獭只走桥。'];
  if (level === 1 && state.stock.length) return ['绕个弯', '从木卷上跳开，桥会铺向身后。'];
  if (level === 2 && !steps) return ['每卷只够一座桥', '看准方向再起跳。'];
  if (level === 3 && !steps) return ['木卷会等你', '身后有桥或没石头，就不会用掉。'];
  return [pup === big ? '并肩走' : '等一等小獭', `已跳 ${steps} 次　还剩 ${state.stock.length} 卷`];
}

function show() {
  $('#number').textContent = String(state.level + 1).padStart(2, '0');
  $('#name').textContent = bends[state.level]!.name;
  const [label, copy] = message();
  $('#info b').textContent = label;
  $('#info span').textContent = copy;
  info.dataset.phase = state.phase;
  undo.disabled = !history.length || state.phase === 'home';
  retry.disabled = !history.length;
  hint.hidden = state.phase !== 'playing';
  primary.hidden = !hint.hidden;
  if (!primary.hidden) primary.innerHTML = state.phase === 'stranded' ? `${icon('undo')}收回木卷` :
    state.level === bends.length - 1 ? `重游河湾 ${icon('list')}` : `下一湾 ${icon('next')}`;
  buildTargets();
  layout();
}

function play(dir: Direction) {
  if (state.phase !== 'playing' || landing(state, dir) === undefined) return;
  if (move) { buffered = dir; return; }
  const before = state;
  state = jump(state, dir);
  history.push(before);
  move = motion(before, state);
  guide = hover = undefined;
  targets.replaceChildren();
  undo.disabled = retry.disabled = false;
  hint.disabled = true;
  sound.listen();
  sound.hop(move);
}

function finish() {
  move = undefined;
  const won = state.phase === 'home';
  if (won) records.add(state.level);
  if (state.phase !== 'playing') sound.resolve(won, state.level === bends.length-1);
  hint.disabled = false;
  show();
  if (buffered) {
    const dir = buffered;
    buffered = undefined;
    play(dir);
  }
}

function restore(previous?: Crossing) {
  sound.quiet();
  guide = hover = buffered = undefined;
  move = undefined;
  hint.disabled = false;
  if (previous) state = previous;
  else {
    history.length = 0;
    state = start(state.level);
  }
  show();
}

function enter(level: number) {
  state = start(level);
  history.length = 0;
  restore(state);
}

function open(title: string, html: string) {
  $('#heading').textContent = title;
  $('#body').innerHTML = html;
  dialog.showModal();
}

function levels() {
  open(records.size === bends.length ? '八道湾，都有你的脚印' : '沿河回家',
    `<div id="levels">${bends.map(({name}, i) => `<button value="${i}" aria-current="${i === state.level}" ${i && !records.has(i-1) ? 'disabled' : ''}>
      <i>${i+1}</i> ${name}${records.has(i) ? icon('paw') : ''}</button>`).join('')}</div>
      <small>${records.size} / ${bends.length} 道湾已团聚</small>`);
  for (const target of $('#levels').querySelectorAll('button')) target.onclick = () => {
    dialog.close();
    enter(Number(target.value));
  };
}

$('#chapter').onclick = levels;
$('#help').onclick = () => open('大獭跳，小獭走', instructions);
$('#sound').onclick = () => {
  const off = sound.toggleSound();
  $('#sound').innerHTML = icon(off ? 'mute' : 'sound');
  $('#sound').setAttribute('aria-label', off ? '开启声音' : '关闭声音');
};
undo.onclick = () => restore(history.pop());
retry.onclick = () => restore();
hint.onclick = () => {
  guide = guide ? undefined : advice(state);
  show();
};
primary.onclick = () => {
  if (state.phase === 'stranded') restore(history.pop());
  else if (state.level + 1 < bends.length) enter(state.level + 1);
  else levels();
};
window.addEventListener('keydown', e => {
  if (dialog.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.repeat) return;
  const dir = keys[e.key];
  if (dir) { e.preventDefault(); play(dir); }
  else if (e.code === 'KeyZ') undo.click();
  else if (e.code === 'KeyR') retry.click();
});
window.addEventListener('resize', layout);
function animate(now: number) {
  if (move && now - move.begin >= move.duration) finish();
  scene.paint(state, move, now, hover, guide);
  requestAnimationFrame(animate);
}
show();
requestAnimationFrame(animate);
