import { fps, frames, openPass, opening, type Edition } from './pass';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const press = (button: HTMLElement, state: boolean) => button.setAttribute('aria-pressed', String(state));
function options(name: string, start: string, set: (value: string) => void) {
  const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-${name}]`);
  function mark(value: string) {
    for (const button of buttons) press(button,button.dataset[name] === value);
  }
  for (const button of buttons) button.onclick = () => {
    const value = button.dataset[name]!;
    mark(value);
    set(value);
  };
  mark(start);
  return mark;
}

const prints = el('prints'), base = el<HTMLImageElement>('base'), lit = el<HTMLImageElement>('lit');
let windows = 'normal', light = 'lit', ppm = 16;
function displayHall() {
  const path = `hall/${windows}-${ppm}-`;
  const day = light === 'day';
  prints.style.setProperty('--paper',`${20*ppm}px`);
  prints.classList.toggle('day',day);
  base.closest('figure')!.hidden = day;
  base.src = path+'base.png';
  lit.src = path+light+'.png';
  el('caption').textContent = day ? '白天原稿' : light === 'lit' ? '局部夜灯' : '夜间变化区域';
  el('key').textContent = day ? '白天沿用原稿，入口照明只在夜间改变。' : light === 'lit' ? '同一个夜晚，只改变门窗附近的光。' : '高亮处为夜灯稿与原稿实际不同的像素。';
  el('dimensions').textContent = `${windows==='normal'?'原窗':'加宽窗'}　/　${20*ppm} × ${22*ppm} px`;
  el<HTMLAnchorElement>('raw').href = day ? lit.src : base.src;
  el<HTMLAnchorElement>('result').href = path+'lit.png';
}
options('window',windows,value=>{windows=value;displayHall();});
options('light',light,value=>{light=value;displayHall();});
options('ppm',String(ppm),value=>{ppm=Number(value);displayHall();});
let cx=.5, cy=.8;
function center(x:number,y:number) {
  cx=Math.min(1,Math.max(0,x));cy=Math.min(1,Math.max(0,y));
  prints.style.setProperty('--cx',`${100*cx}%`);
  prints.style.setProperty('--cy',`${100*cy}%`);
}
function zoom(x=.5,y=.8) {
  const detail=prints.classList.toggle('detail');
  center(x,y);
  press(el('zoom'),detail);
  el('zoom').textContent=detail?'还原全图':'放大细节';
}
el('zoom').onclick=()=>zoom();
for (const box of prints.querySelectorAll<HTMLElement>('figure div')) {
  let px=0,py=0,ox=0,oy=0;
  box.onpointerdown=e=>{
    if (!e.isPrimary) return;
    box.setPointerCapture(e.pointerId);
    px=e.clientX;py=e.clientY;ox=cx;oy=cy;
  };
  box.onpointermove=e=>{
    if (!box.hasPointerCapture(e.pointerId) || !prints.classList.contains('detail')) return;
    center(ox+(px-e.clientX)/box.clientWidth,oy+(py-e.clientY)/box.clientHeight);
  };
  box.onpointerup=e=>{
    if (!box.hasPointerCapture(e.pointerId) || Math.hypot(e.clientX-px,e.clientY-py)>4) return;
    const rect=box.getBoundingClientRect();
    zoom((px-rect.left)/rect.width,(py-rect.top)/rect.height);
  };
}

const pass=el('pass'), wipe=el<HTMLInputElement>('wipe'), bar=el<HTMLInputElement>('bar');
const shot = {...opening};
const panels = new Map<Edition,ReturnType<typeof openPass>>();
let view='3', playing=false, raf=0;
bar.max=String(frames-1);
function render() {
  if (el('ridge').hidden) return;
  for (const [id,layer] of panels) if (view==='both' || view===String(id)) layer.draw(shot);
  bar.value=String(shot.frame);
  el('clock').textContent=`${(shot.frame/fps).toFixed(2)} s`;
}
function pause() {
  playing=false;
  cancelAnimationFrame(raf);
  el('play').textContent=shot.frame===0 || shot.frame===frames-1 ? '原速播放' : '继续';
}
function update() {
  pause();
  const split=view==='both';
  pass.classList.toggle('split',split);
  wipe.hidden=el('seam').hidden=!split;
  press(el('close'),shot.close);
  el('close').textContent=shot.close?'返回山径':'坡地特写';
  const help=split?'左 W2，右 W3。拖动分界线比较同一帧。':'拖动画面转镜，切换画法保持同一姿势。';
  el('hint').textContent=help+(shot.close?' 固定镜头看树根、坡面草色和树影。':' 选择坡地特写可近看路旁小树。');
  for (const id of [2,3] as const) {
    el<HTMLAnchorElement>('film'+id).href=`ridge/w${id}-${shot.night?'night':'day'}.webm`;
    const host=el('w'+id);
    host.hidden=!split && view!==String(id);
    if (!host.hidden && !panels.has(id)) {
      try { panels.set(id, openPass(host,id)); }
      catch (error) {
        el('failure').textContent=`无法创建 W${id} 实机，请用下方原速片查看。${error}`;
        return;
      }
    }
  }
  el('failure').textContent='';
  render();
}
const choose=options('view',view,value=>{view=value;update();});
const sun=options('side','0',value=>{shot.side=value==='1';update();});
const night=options('night','0',value=>{shot.night=value==='1';update();});
const hill=options('height','0',value=>{shot.height=Number(value);update();});
function seek(frame:number) {
  shot.frame=frame;
  pause();render();
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-frame]')) {
  button.onclick=()=>{
    shot.close=false;shot.turn=0;shot.frame=Number(button.dataset.frame);
    update();
  };
}
bar.oninput=()=>seek(Number(bar.value));
el('close').onclick=()=>{shot.close=!shot.close;shot.turn=0;update();};
el('play').onclick=()=>{
  if (playing) {pause();return;}
  if (shot.frame===frames-1) seek(0);
  playing=true;
  el('play').textContent='暂停';
  const start=performance.now()-shot.frame*1000/fps;
  function tick(now:number) {
    const next=Math.max(0,Math.floor((now-start)*fps/1000));
    if (next>=frames) {seek(frames-1);return;}
    if (next!==shot.frame) {shot.frame=next;render();}
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
};
function cut() {
  const t=Number(wipe.value);
  pass.style.setProperty('--cut',`calc(${t}% + ${15-.3*t}px)`);
}
wipe.oninput=cut;
let startX=0, yaw=0;
function drag(e:PointerEvent) {
  if (!pass.hasPointerCapture(e.pointerId)) return;
  if (view==='both') {
    const rect=pass.getBoundingClientRect();
    wipe.value=String((e.clientX-rect.left-15)*100/(rect.width-30));
    cut();
  } else {
    shot.turn=yaw-(e.clientX-startX)*.006;
    render();
  }
}
pass.onpointerdown=e=>{
  if (!e.isPrimary) return;
  pass.setPointerCapture(e.pointerId);
  if (view==='both') wipe.focus({preventScroll:true});
  else pause();
  startX=e.clientX;yaw=shot.turn;
  drag(e);
};
pass.onpointermove=drag;
pass.onkeydown=e=>{
  if (view==='both' || (e.key!=='ArrowLeft' && e.key!=='ArrowRight')) return;
  e.preventDefault();pause();shot.turn+=e.key==='ArrowLeft'?-.08:.08;render();
};
el('reset').onclick=()=>{
  Object.assign(shot,opening);
  view='3';choose(view);sun('0');night('0');hill('0');wipe.value='50';cut();update();
};
function page() {
  const ridge=location.hash==='#ridge';
  el('hall').hidden=ridge;el('ridge').hidden=!ridge;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a')) {
    if (link.hash===(ridge?'#ridge':'#hall')) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  if (ridge) update();
  else {pause();displayHall();}
  window.scrollTo(0,0);
}
const resize=new ResizeObserver(()=>requestAnimationFrame(render));
resize.observe(el('w2'));resize.observe(el('w3'));
window.addEventListener('hashchange',page);
window.addEventListener('pagehide',e=>{
  pause();
  if (e.persisted) return;
  resize.disconnect();
  for (const layer of panels.values()) layer.dispose();
});
page();
