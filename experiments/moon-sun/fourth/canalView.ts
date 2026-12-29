import { choices, divider, el, pressed } from '../third/controls';

export type Weather = 'sun' | 'rain' | 'after' | 'night';
export interface Plate {
  folder: string;
  notes: Record<Weather, string>;
  spots: Record<string, [number, number]>;
  compare: 'moved' | 'first';
}
const nightOnly = new Set(['dry','unlit','flat','moved','clear']);

export function canalView(setWeather: (weather: Weather) => void, plate: Plate) {
  const {folder,notes,spots,compare}=plate;
  const move=document.getElementById('move');
  let moved=false;
  const stage = el('photo');
  const front = el<HTMLImageElement>('reference'), back = el<HTMLImageElement>('now');
  const before = el<HTMLSelectElement>('before');
  const split = divider(stage);
  let ppm = 16, weather: Weather = 'night', mask = false, native = false, active = false;
  let scale = 1, x = .5, y = .5;
  const density = choices('ppm', value=>{ ppm = Number(value); display(); });
  const detail = choices('spot', name=>{
    const point = spots[name];
    if (point) zoom(3,point[0]/704,point[1]/480,name);
    else zoom(1);
  });
  function zoom(value: number, u = .5, v = .5, name = '') {
    scale = value;
    const margin = .5/value;
    x = Math.min(1-margin,Math.max(margin,u));
    y = Math.min(1-margin,Math.max(margin,v));
    stage.style.setProperty('--scale',String(scale));
    stage.style.setProperty('--x',`${(.5-scale*x)*100}%`);
    stage.style.setProperty('--y',`${(.5-scale*y)*100}%`);
    stage.classList.toggle('big',scale>1);
    detail(scale>1 ? name : 'all');
  }
  function display() {
    if (!active) return;
    const current = mask ? 'mask' : moved ? 'moved' : weather;
    const path = (name:string) => `${folder}/${name}-${ppm}.png`;
    if (before.value === current) before.value = '';
    const comparing = !!before.value;
    split.show(comparing);
    pressed(el('compare'), before.value===compare);
    if (move) {
      pressed(move,moved);
      move.textContent=moved?'移回池边':'移灯到墙后';
    }
    const prior = path(before.value==='first'?`first-${weather}`:before.value);
    if (comparing && front.getAttribute('src')!==prior) front.src = prior;
    if (back.getAttribute('src') !== path(current)) back.src = path(current);
    const width = 44*ppm;
    el('dimensions').textContent = `B　/　${width} × ${30*ppm} px`;
    stage.style.setProperty('--width',`${width}px`);
    stage.classList.toggle('native',native);
    const caption = moved ? '雨夜 · 墙后' : notes[weather].split('　')[0];
    const label = comparing ? `左：${before.selectedOptions[0]!.text}　右：${caption}。拖动分界线对照。` :
      moved ? '雨夜　左庭的灯已移到矮墙后。对照池中的灯影，再移回池边。' : notes[weather];
    el('streetNote').textContent = mask && !comparing ? '区域图　看哪些位置能接到水面与路面的反光。' : label;
    el('legend').hidden = !mask;
    el<HTMLAnchorElement>('source').href = path(current);
    const archive=document.querySelector<HTMLAnchorElement>('#originalPlate');
    if (archive) archive.href=`bridge/${weather}-${ppm}.png`;
    const left = el<HTMLAnchorElement>('leftSource');
    left.hidden = !comparing;
    if (comparing) left.href = prior;
    el('size').textContent = native ? '适应页面' : '原尺寸';
    pressed(el('mask'), mask);
    pressed(el('size'), native);
    density(String(ppm));
  }
  if (move) move.onclick=()=>{
    moved=!moved;before.value='';mask=false;
    setWeather('night');
  };
  before.onchange = () => {
    split.set(before.value==='moved' && scale===1?22:50);
    mask=false;
    moved=false;
    if (nightOnly.has(before.value)) {
      setWeather('night');
    } else display();
  };
  el('mask').onclick = () => { mask = !mask; moved=false; before.value=''; display(); };
  el('size').onclick = () => { native = !native; zoom(1); display(); };
  let px = 0, py = 0, u = 0, v = 0;
  stage.onpointerdown = e => {
    if (!e.isPrimary) return;
    stage.setPointerCapture(e.pointerId);
    px=e.clientX; py=e.clientY; u=x; v=y;
    if (before.value) split.at(px);
  };
  stage.onpointermove = e => {
    if (!stage.hasPointerCapture(e.pointerId)) return;
    if (before.value) split.at(e.clientX);
    else if (scale>1) zoom(scale,u+(px-e.clientX)/stage.clientWidth/scale,v+(py-e.clientY)/stage.clientHeight/scale);
  };
  stage.onpointerup = e => {
    if (before.value || !stage.hasPointerCapture(e.pointerId) || Math.hypot(px-e.clientX,py-e.clientY)>4) return;
    const box=stage.getBoundingClientRect();
    zoom(scale>1?1:3,(px-box.left)/box.width,(py-box.top)/box.height);
  };
  stage.onkeydown = e => {
    if (e.key === 'Escape') { before.value='';zoom(1);display(); }
    if (e.target===stage && e.key === 'Enter') zoom(scale>1?1:3);
  };
  zoom(1);
  return (value:Weather, visible:boolean) => {
    if (value!=='night') {
      if (nightOnly.has(before.value)) before.value='';
      moved=false;
    }
    if (active && visible) mask = false;
    active = visible;
    weather = value;
    display();
  };
}
