import { Plane, Ray, Vector3 } from 'three';
import { createPixelWorld, type PixelPondWeather } from '@game-kit/plugin-pixel-world';
import { createMill } from './mill';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const view = { x: 0, y: 2.08, z: .31, yaw: .32, elevation: .445, pixelsPerMetre: 27 };
const params = new URLSearchParams(location.search);
const { world, landscape, contact, draw, rewind, compare } = createMill(
  createPixelWorld({host:el('river'),woodland:{},view}),params.has('study'));
if (params.has('paused')) el<HTMLAnchorElement>('try').href = '?study=crafted&paused';
const { canvas } = world;
const status = el('status'), hint = status.textContent;
const lamp = el<HTMLSelectElement>('lamp'), density = el<HTMLSelectElement>('density');
const skies = document.querySelectorAll<HTMLButtonElement>('[data-sky]');
const off = new Set<string>();
let time = 0, playing = !params.has('paused');
let frame = 0, previous = performance.now();
function drawNow() { draw(time); }
function advance(now: number) {
  time += Math.max(0,Math.min(.1, (now-previous)/1000));
  previous = now;
  drawNow();
  frame = requestAnimationFrame(advance);
}
function play(active: boolean) {
  cancelAnimationFrame(frame);
  playing = active;
  el('pause').textContent = playing ? '暂停' : '播放';
  previous = performance.now();
  if (playing) frame = requestAnimationFrame(advance);
}
el('pause').onclick = () => play(!playing);
el('step').onclick = () => { play(false); time += 1/24; drawNow(); };
el('home').onclick = () => {
  Object.assign(world.view,view);
  time = 0;
  rewind();
  status.textContent = hint;
  drawNow();
};
function resize() {
  world.setDensity(Number(density.value) as 1|2|3);
  drawNow();
}
density.onchange = resize;
function highlight(key?: string) {
  for (const button of skies) button.ariaPressed = String(button.dataset.sky === key);
}
for (const button of skies) button.onclick = () => {
  const sky = button.dataset.sky as PixelPondWeather;
  world.woodland!.setStyle(undefined);
  world.woodland!.setBrassHighlight(1);
  landscape.setWeather(sky);
  highlight(sky);
  status.textContent = hint;
  drawNow();
};
const file = el<HTMLInputElement>('file');
el('load').onclick = () => file.click();
file.onchange = async () => {
  const source = file.files?.[0];
  if (!source) return;
  file.value = '';
  try {
    const input: unknown = JSON.parse(await source.text());
    landscape.applyLook(input);
    highlight();
    status.textContent = `${source.name} · 已应用光色与天气，保留磨坊布景和单灯。`;
    drawNow();
  } catch (error) { status.textContent = `需要独立的 pond-v1 配方。${String(error)}`; }
};
function reflectLamp() { el('switch').textContent = off.has(lamp.value) ? '点灯' : '熄灯'; }
function toggle(id: string) {
  lamp.value = id;
  if (!off.delete(id)) off.add(id);
  landscape.locals.apply(Array.from(off, key => ({id:key,power:false,tint:'#ffffff',intensity:1})));
  reflectLamp();
  drawNow();
}
lamp.onchange = reflectLamp;
el('switch').onclick = () => toggle(lamp.value);
let drag: { x: number; y: number; yaw: number; elevation: number; moved: boolean } | undefined;
canvas.onpointerdown = e => {
  if (!e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {x:e.clientX, y:e.clientY, yaw:world.view.yaw, elevation:world.view.elevation, moved:false};
};
canvas.onpointermove = e => {
  if (!drag || !e.isPrimary) return;
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
  if (!drag.moved && Math.hypot(dx,dy)<4) return;
  drag.moved = true;
  world.view.yaw = drag.yaw - dx*.007;
  world.view.elevation = Math.max(.37,Math.min(1.16,drag.elevation+dy*.005));
  drawNow();
};
canvas.onpointercancel = () => { drag = undefined; };
canvas.onpointerup = e => {
  if (!drag || !e.isPrimary) return;
  const tap = !drag.moved;
  drag = undefined;
  if (!tap) return;
  const id = world.pickLight(e.clientX,e.clientY);
  if (id) return toggle(id);
  const ray = new Ray(), point = new Vector3();
  world.ray(e.clientX,e.clientY,ray);
  if (ray.intersectPlane(new Plane(new Vector3(0,1,0)),point) && contact({x:point.x,z:point.z,time,strength:1})) {
    status.textContent = '水纹已触发';
    drawNow();
  } else status.textContent = '落点在岸上';
};
canvas.onwheel = e => {
  e.preventDefault();
  world.view.pixelsPerMetre = Math.max(26, Math.min(58, world.view.pixelsPerMetre * Math.exp(-e.deltaY*.001)));
  drawNow();
};
const observer = new ResizeObserver(drawNow);
observer.observe(el('river'));
window.addEventListener('pagehide', e => {
  if (e.persisted) return;
  observer.disconnect();
  cancelAnimationFrame(frame);
  world.dispose();
});
if (compare) {
  el('try').hidden = true;
  el('study').hidden = false;
  const modes = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'));
  function select(button: HTMLButtonElement) {
    const mode = button.dataset.mode!;
    compare!(mode);
    for (const item of modes) item.ariaPressed = String(item===button);
    params.set('study',mode);
    if (location.protocol!=='file:') history.replaceState(null,'',`?${params}`);
  }
  select(modes.find(item=>item.dataset.mode===params.get('study')) ?? modes.at(-1)!);
  for (const button of modes) button.onclick = () => { select(button); drawNow(); };
  window.addEventListener('keydown',event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLSelectElement) return;
    if (/^[1-6]$/.test(event.key)) modes[Number(event.key)-1]?.click();
  });
}
highlight('after');
resize();
play(playing);
