import type { PixelView, PixelWorld } from '@game-kit/plugin-pixel-world';
import { createMeadow, home } from './meadow';
import { createShallows, shoreView } from './shallows';

interface Study<T> {
  world: PixelWorld;
  render(time: number, look: T, original: boolean): void;
  touch?(x: number,y: number,time: number): void;
  reset?(): void;
  dispose(): void;
}

const params = new URLSearchParams(location.search);
const stage = document.querySelector<HTMLElement>('#stage')!;
function mount<T extends object>(scene: Study<T>, start: PixelView, names: Record<keyof T,string>) {
  const output = document.querySelector('output')!;
  const before = document.querySelector<HTMLCanvasElement>('#before')!;
  const wipe = document.querySelector<HTMLElement>('#wipe')!;
  const split = document.querySelector<HTMLInputElement>('#split')!;
  const sun = document.querySelector<HTMLInputElement>('#sun')!;
  const pause = document.querySelector<HTMLButtonElement>('#pause')!;
  const orbit = document.querySelector<HTMLButtonElement>('#orbit')!;
  const tabs = document.querySelectorAll<HTMLButtonElement>('#tabs button');
  const all = document.getElementById('all')!;
  const controls = Object.keys(names).map(id => {
    const label = document.createElement('label'), field = document.createElement('input');
    field.type = 'checkbox';
    field.id = id;
    label.append(field,names[id as keyof T]);
    all.before(label);
    return field;
  });
  const roots = document.querySelector<HTMLInputElement>('#roots');
  const {canvas,view,lighting} = scene.world;
  const capture = before.getContext('2d',{alpha:false})!;
  const baseline = Object.fromEntries(controls.map(field=>[field.id,false])) as T;
  const full = Object.fromEntries(controls.map(field=>[field.id,true])) as T;
  const trial = {...full};
  let mode = params.get('view') === 'a' ? 'a' : params.get('view') === 'pair' ? 'pair' : 'b';
  let paused = params.has('paused'), turning = false, frame = 0;
  let request = 0, last = 0;
  function draw() {
    const t = frame/24;
    if (mode === 'pair') {
      if (before.width !== canvas.width || before.height !== canvas.height) {
        before.width = canvas.width;
        before.height = canvas.height;
      }
      scene.render(t,baseline,true);
      capture.drawImage(canvas,0,0);
    }
    scene.render(t,mode === 'a' ? baseline : trial,mode === 'a');
    output.value = `F${frame}　${(view.yaw*180/Math.PI%360).toFixed(0)}°`;
  }
  function tick(now: number) {
    const steps = Math.floor((now-last)*24/1000);
    if (steps > 0) {
      last += steps*1000/24;
      frame += steps;
      if (turning) view.yaw += .009*steps;
      draw();
    }
    request = requestAnimationFrame(tick);
  }
  function refresh() {
    for (const tab of tabs) tab.ariaPressed = String(tab.id === mode);
    for (const field of controls) field.checked = mode !== 'a' && Boolean(trial[field.id as keyof T]);
    if (roots) {
      roots.disabled = !document.querySelector<HTMLInputElement>('#grass')!.checked;
      if (roots.disabled) roots.checked = false;
    }
    before.hidden = wipe.hidden = mode !== 'pair';
    pause.textContent = paused ? '播放' : '暂停';
    orbit.ariaPressed = String(turning);
    draw();
    if (paused) {
      cancelAnimationFrame(request);
      request = 0;
    } else if (!request) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    }
  }
  for (const tab of tabs) tab.onclick = () => {
    mode = tab.id;
    refresh();
  };
  for (const field of controls) field.onchange = () => {
    if (mode === 'a') {
      Object.assign(trial,baseline,roots ? {roots:true} : {});
      mode = 'b';
    }
    Object.assign(trial,{[field.id]:field.checked});
    refresh();
  };
  all.onclick = () => {
    Object.assign(trial,full);
    if (mode === 'a') mode = 'b';
    refresh();
  };
  split.oninput = () => stage.style.setProperty('--split',`${split.value}%`);
  pause.onclick = () => { paused = !paused; refresh(); };
  document.getElementById('step')!.onclick = () => {
    paused = true;
    frame++;
    if (turning) view.yaw += .009;
    refresh();
  };
  orbit.onclick = () => { turning = !turning; if (turning) paused = false; refresh(); };
  const noon = lighting.sun.clone();
  sun.oninput = () => {
    const a = sun.valueAsNumber*Math.PI/180;
    lighting.sun.set(noon.x*Math.cos(a)+noon.z*Math.sin(a),noon.y,noon.z*Math.cos(a)-noon.x*Math.sin(a));
    draw();
  };
  document.getElementById('home')!.onclick = () => {
    Object.assign(view,start);
    scene.reset?.();
    lighting.sun.copy(noon);
    sun.value = '0';
    turning = false;
    frame = 0;
    last = performance.now();
    refresh();
  };
  let x = 0, y = 0, dragged = false;
  stage.onpointerdown = event => {
    if (event.target === split || !event.isPrimary) return;
    stage.setPointerCapture(event.pointerId);
    dragged = false;
    x = event.clientX;
    y = event.clientY;
    turning = false;
    orbit.ariaPressed = 'false';
  };
  stage.onpointermove = event => {
    if (!stage.hasPointerCapture(event.pointerId)) return;
    if (!dragged && Math.hypot(event.clientX-x,event.clientY-y)<3) return;
    dragged = true;
    view.yaw -= (event.clientX-x)*.008;
    view.elevation = Math.max(.55,Math.min(1.2,view.elevation+(event.clientY-y)*.005));
    x = event.clientX;
    y = event.clientY;
    draw();
  };
  stage.onpointerup = event => {
    if (dragged || !scene.touch || !stage.hasPointerCapture(event.pointerId)) return;
    scene.touch(event.clientX,event.clientY,frame/24);
    draw();
  };
  stage.onwheel = event => {
    event.preventDefault();
    view.pixelsPerMetre = Math.min(90,Math.max(start.pixelsPerMetre-1,view.pixelsPerMetre*Math.exp(-event.deltaY*.001)));
    draw();
  };
  window.onkeydown = event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'Space' && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      pause.click();
    } else if (event.code === 'KeyA') document.getElementById('a')!.click();
    else if (event.code === 'KeyB') document.getElementById('b')!.click();
    else if (event.code === 'KeyC') document.getElementById('pair')!.click();
  };
  const resize = new ResizeObserver(draw);
  resize.observe(stage);
  refresh();
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    cancelAnimationFrame(request);
    resize.disconnect();
    scene.dispose();
  });
}

try {
  if (params.has('water') || document.body.hasAttribute('data-water')) {
    document.body.classList.add('water');
    document.title = '晴汀 · Pixel World';
    document.querySelector('h1')!.textContent = '晴汀';
    stage.setAttribute('aria-label','晴汀，点水泛起涟漪，拖动转镜，滚轮缩放');
    document.getElementById('keys')!.textContent += '　点水泛起涟漪';
    mount(createShallows(stage),shoreView,{mirror:'镜面倒影',refraction:'水下折射',ripples:'短横波',contact:'入水细边'});
  } else {
    mount(createMeadow(stage),home,{tree:'树冠与枝干',stone:'岩石明暗与棱线',grass:'草簇',roots:'根部受光'});
  }
} catch (error) { document.getElementById('error')!.textContent = String(error); }
