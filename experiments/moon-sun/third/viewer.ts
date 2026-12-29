import { choices, divider, el, pressed } from './controls';
import { street } from './streetView';
import { openWoods, frames, fps, cues } from './woods/scene';

const forest = el('forest'), woods = el('woods'), bar = el<HTMLInputElement>('track');
const split = divider(forest);
const play = el<HTMLButtonElement>('play');
const start = { frame:46, turn:0, zoom:1, night:false, clear:true };
const shot = { ...start };
let camera: ReturnType<typeof openWoods> | undefined;
let comparison: typeof camera;
let playing = false, free = false, both = false, raf = 0, previous = 0;
let preview = true;
let savedTurn = 0, savedZoom = 1;
const keys = new Set<string>();
const down = (key:string) => Number(keys.has(key));
const cueButtons = cues.map(({frame, name}) => {
  const button = document.createElement('button');
  button.textContent = name;
  button.dataset.frame = String(frame);
  button.onclick = () => {
    shot.turn = 0; shot.zoom = 1;
    seek(frame);
  };
  el('cues').append(button);
  return button;
});
bar.max = String(frames-1);
bar.oninput = () => seek(bar.valueAsNumber);
const view = choices('view', choice => {
  both = choice === 'split';
  shot.clear = choice !== 'base';
  if (both) split.set(50);
  update();
});
const sky = choices('sky', value => { shot.night = value === 'night'; update(); });

function render(dt = 0, strike = false) {
  if (woods.hidden || !camera) return;
  if (free) {
    shot.turn += (down('KeyE')-down('KeyQ'))*dt*1.4;
    camera.free({dt, x:down('KeyD')-down('KeyA'), z:down('KeyS')-down('KeyW'),
      strike, night:shot.night, clear:shot.clear, turn:shot.turn, zoom:shot.zoom});
    return;
  }
  camera.draw(shot);
  if (both) comparison?.draw({ ...shot, clear:false });
  bar.value = String(shot.frame);
  el('time').textContent = `${(shot.frame/fps).toFixed(2)} s`;
  for (const button of cueButtons) pressed(button, Number(button.dataset.frame) === shot.frame);
}
function halt() {
  playing = false;
  keys.clear();
  previous = 0;
  cancelAnimationFrame(raf);
  play.textContent = preview || shot.frame===0 || shot.frame===frames-1 ? '从头播放' : '继续播放';
}
function seek(frame: number) {
  preview = false;
  shot.frame = frame;
  halt();
  render();
}
function runFree(now: number) {
  if (woods.hidden || !free || !camera) return;
  render(previous ? Math.min(.067, (now-previous)/1000) : 0);
  previous = now;
  raf = requestAnimationFrame(runFree);
}
function update() {
  if (woods.hidden) return;
  if (free) both = false;
  split.show(both);
  el<HTMLButtonElement>('free').textContent = free ? '返回路线' : '自由行走';
  pressed(el('free'),free);
  el('timeline').hidden = free;
  el('pad').hidden = !free;
  document.querySelector<HTMLButtonElement>('[data-view="split"]')!.disabled = free;
  view(both ? 'split' : shot.clear ? 'clear' : 'base');
  sky(shot.night ? 'night' : 'day');
  el('walkHint').textContent = free ? 'WASD 行走，Q / E 转向，空格挥剑。也可以按住方向键移动，拖动画面转镜。' :
    both ? '左侧原版，右侧枝叶让路。拖动分界线比较同一帧。' :
    '拖动转镜，滚轮缩放。先看「穿枝」处的游侠，再切回「原版遮挡」。';
  const film = `woods/${shot.night ? 'night' : 'day'}-`;
  el<HTMLAnchorElement>('filmBase').href = film+'base.webm';
  el<HTMLAnchorElement>('filmClear').href = film+'clear.webm';
  el<HTMLAnchorElement>('turn').href = shot.night ? 'woods/night-turn.png' : 'woods/turn.png';
  try {
    camera ??= openWoods(el('live'));
    if (both) comparison ??= openWoods(el('before'));
  } catch (error) {
    halt();
    el('warning').textContent = `当前设备无法创建实机画布，请看下方录像。${error}`;
    return;
  }
  el('warning').textContent = '';
  render();
}
play.onclick = () => {
  if (playing) { halt(); return; }
  if (!camera) return;
  if (preview || shot.frame === frames-1) seek(0);
  playing = true;
  play.textContent = '暂停';
  const origin = performance.now()-shot.frame*1000/fps;
  function tick(now:number) {
    const frame = Math.max(0, Math.floor((now-origin)*fps/1000));
    if (frame >= frames) { seek(frames-1); return; }
    if (frame !== shot.frame) { shot.frame = frame; render(); }
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
};
function toggleFree() {
  if (!camera) return;
  halt();
  free = !free;
  if (free) {
    savedTurn = shot.turn; savedZoom = shot.zoom;
    raf = requestAnimationFrame(runFree);
  } else {
    shot.turn = savedTurn; shot.zoom = savedZoom;
  }
  update();
}
el('free').onclick = toggleFree;
el('home').onclick = () => {
  preview = true;
  halt();
  free = both = false;
  Object.assign(shot,start);
  update();
};
el('strike').onclick = () => render(0,true);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
  const key = button.dataset.key!;
  button.onpointerdown = e => { button.setPointerCapture(e.pointerId); keys.add(key); };
  button.onlostpointercapture = () => { keys.delete(key); };
  button.oncontextmenu = e => e.preventDefault();
}
const move = ['KeyA','KeyS','KeyD','KeyW','KeyQ','KeyE'];
window.addEventListener('keydown',e=>{
  if (woods.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  if (move.includes(e.code)) {
    e.preventDefault();
    if (!free) toggleFree();
    keys.add(e.code);
  } else if (e.code === 'Escape' && free) toggleFree();
  else if (e.code === 'Space' && free) {
    e.preventDefault();
    if (!e.repeat) render(0,true);
  } else if (e.code === 'Space' && e.target === forest) {
    e.preventDefault(); if (!e.repeat) play.click();
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>keys.clear());
let anchor = 0, yaw = 0;
function drag(e: PointerEvent) {
  if (!forest.hasPointerCapture(e.pointerId)) return;
  if (both) split.at(e.clientX);
  else {
    shot.turn = yaw - (e.clientX-anchor)*.008;
    render();
  }
}
forest.onpointerdown = e => {
  if (!e.isPrimary) return;
  if (!free && !both) halt();
  forest.setPointerCapture(e.pointerId);
  anchor = e.clientX; yaw = shot.turn;
  drag(e);
};
forest.onpointermove = drag;
forest.addEventListener('wheel',e=>{
  e.preventDefault();
  shot.zoom = Math.max(.75,Math.min(1.55,shot.zoom-.08*Math.sign(e.deltaY)));
  render();
},{passive:false});
const resize = new ResizeObserver(()=>requestAnimationFrame(()=>render()));
resize.observe(forest);
resize.observe(el('before'));
function navigate() {
  const live = location.hash === '#woods';
  halt();
  el('street').hidden = live;
  woods.hidden = !live;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a')) {
    if (link.hash === (live ? '#woods' : '#street')) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  if (live) {
    update();
    if (free) raf = requestAnimationFrame(runFree);
  }
  window.scrollTo(0,0);
}
window.addEventListener('hashchange', navigate);
window.addEventListener('pagehide',e=>{
  halt();
  if (!e.persisted) { resize.disconnect(); comparison?.dispose(); camera?.dispose(); }
});
window.addEventListener('pageshow',e=>{ if (e.persisted) navigate(); });
street();
navigate();
