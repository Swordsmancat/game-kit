import { choices, divider, el, pressed } from '../third/controls';
import { canalView, type Plate, type Weather } from './canalView';

interface Lens {
  weather: Weather; turn: number; zoom: number;
  lamps: boolean; wet: boolean; reflections: boolean;
  first?: boolean; low?: boolean;
}
interface Gallery {
  plate: Plate;
  live: {folder: string; compare:'first'|'low'; filename:string; tip:string};
  cues: readonly {frame:number;name:string}[];
  frames:number;
  fps:number;
  open(host:HTMLElement): {
    draw(shot:Lens & {frame:number}, offset:number):void;
    free(shot:Lens & {dt:number;x:number;z:number;strike:boolean}):void;
    dispose():void;
  };
}

export function gallery({plate,live,cues,fps,frames,open}:Gallery) {

  const weatherNames = {sun:'晴日',rain:'阴雨',after:'雨后',night:'雨夜'};
  const initial = {frame:72, weather:'night' as Weather, turn:0, zoom:1, lamps:true, wet:true, reflections:true, low:false};
  const low=document.getElementById('low');
  const shot = {...initial};
  const pool = el('pool'), mount = el('world'), river = el('river');
  const bar = el<HTMLInputElement>('time'), play = el<HTMLButtonElement>('play');
  const omit = el<HTMLSelectElement>('omit');
  const reference = el<HTMLCanvasElement>('counter');
  const turn = el<HTMLInputElement>('turn');
  const watch = el<HTMLButtonElement>('watch');
  let watching=false, environmentOffset=0;
  const compare = el<HTMLButtonElement>('compare');
  const split = divider(pool);
  const openingCut=37;
  split.set(openingCut);
  const keys = new Set<string>();
  const down = (key:string)=>Number(keys.has(key));
  const layers = ['lamps','reflections','wet'] as const;
  const canal = canalView(setWeather,plate);
  const weather = choices('weather', value=>setWeather(value as Weather));
  let world: ReturnType<typeof open> | undefined;
  let playing=false, free=false, start=true, raf=0, previous=0, pan=0, zoom=1;
  bar.max=String(frames-1);
  bar.oninput=()=>seek(bar.valueAsNumber);
  turn.oninput=()=>{ shot.turn=turn.valueAsNumber*Math.PI/180; render(); };
  compare.onclick=()=>{
    const control=river.hidden?el<HTMLSelectElement>('before'):omit;
    const variant=river.hidden?plate.compare:live.compare;
    control.value=control.value===variant?'':variant;
    control.dispatchEvent(new Event('change'));
  };
  const stops = cues.map(({frame,name})=>{
    const button=document.createElement('button');
    button.dataset.frame=String(frame);
    button.textContent=name;
    button.onclick=()=>{ shot.turn=0;shot.zoom=1;seek(frame); };
    el('stops').append(button);
    return button;
  });
  function setWeather(value:Weather) {
    shot.weather=value;
    weather(value);
    canal(value,!!river.hidden);
    if (!river.hidden) update();
  }
  function render(dt=0, strike=false) {
    if (river.hidden || !world) return;
    if (free) {
      shot.turn += (down('KeyE')-down('KeyQ'))*dt*1.4;
      world.free({...shot,dt,x:down('KeyD')-down('KeyA'),z:down('KeyS')-down('KeyW'),strike});
      return;
    }
    // Both sides sample the very same pose. The left plate is read before drawing
    // the active version, so a moving lantern cannot pick up an earlier frame.
    if (omit.value) {
      const left:Lens & {frame:number} = {...shot};
      if (omit.value==='sun') left.weather='sun';
      else if (omit.value===live.compare) left[live.compare]=true;
      else left[omit.value as typeof layers[number]]=false;
      world.draw(left,environmentOffset);
      const canvas = mount.querySelector('canvas')!;
      if (canvas.width!==reference.width || canvas.height!==reference.height) {
        reference.width=canvas.width;reference.height=canvas.height;
      }
      reference.getContext('2d')!.drawImage(canvas,0,0);
    }
    world.draw(shot,environmentOffset);
    bar.value=String(shot.frame);
    if (omit.value) turn.value=String(Math.round(Math.atan2(Math.sin(shot.turn),Math.cos(shot.turn))*180/Math.PI));
    el('clock').textContent=`${(shot.frame/fps).toFixed(2)} s`;
    for (const button of stops) pressed(button,Number(button.dataset.frame)===shot.frame);
    const still=el<HTMLAnchorElement>('still');
    still.hidden = watching || !cues.some(c=>c.frame===shot.frame) || shot.turn!==0 || shot.zoom!==1 || !layers.every(key=>shot[key]);
    if (!still.hidden) still.href=`${live.folder}/${shot.low?'low-':''}${shot.weather}-${shot.frame}.png`;
  }
  function halt() {
    playing=false;keys.clear();previous=0;cancelAnimationFrame(raf);
    watching=false;environmentOffset=0;pressed(watch,false);watch.textContent='定镜观水';
    play.textContent=start || shot.frame===0 || shot.frame===frames-1 ? '从头播放' : '继续';
  }
  function seek(frame:number) {
    start=false;shot.frame=frame;halt();render();
  }
  function update() {
    if (river.hidden) return;
    if (free || (omit.value==='sun' && shot.weather==='sun')) omit.value='';
    if (low) {
      pressed(low,shot.low);
      low.textContent=shot.low?'恢复水位':'降低水位';
      const dry=shot.weather==='sun';
      el<HTMLButtonElement>('wet').disabled=dry;
      omit.querySelector<HTMLOptionElement>('[value=wet]')!.disabled=dry;
      if (dry && omit.value==='wet') omit.value='';
    }
    for (const key of layers) {
      if (omit.value===key && !shot[key]) omit.value='';
      pressed(el(key),shot[key] && !(low && key==='wet' && shot.weather==='sun'));
    }
    split.show(!!omit.value);
    pressed(compare,omit.value===live.compare);
    compare.disabled=free;
    el('angle').hidden=!omit.value;
    el('timeline').hidden=el('comparison').hidden=free;
    el('walkKeys').hidden=!free;
    el('free').textContent=free?'返回路线':'自由行走';
    pressed(el('free'),free);
    const level=low?(shot.low?' · 低水位':' · 常水位'):'二稿';
    el('riverTips').textContent=free?'WASD 行走，Q / E 转向，空格挥剑。按 Esc 返回路线。':
      omit.value?`左：${omit.selectedOptions[0]!.text}　右：${weatherNames[shot.weather]}${level}。拖动分界线比较。`:
      shot.low?'水面已下降 46 厘米。拖动转镜，观察岸石和灯影。':live.tip;
    const film=el<HTMLAnchorElement>('film');
    film.href=`${live.folder}/${shot.weather}.webm`;
    el<HTMLAnchorElement>('pair').href=`${live.folder}/${shot.weather}-pair.webm`;
    film.textContent=weatherNames[shot.weather]+'原速片';
    const archive=document.querySelector<HTMLAnchorElement>('#originalLive');
    if (archive) archive.href=`bridge/${shot.weather}-72.png`;
    el('still').hidden=free;
    if (!world) {
      try { world=open(mount); }
      catch (error) {
        el('error').textContent=`实机需要 WebGL 2，可直接查看原速片。${error}`;
        return;
      }
      el('error').textContent='';
    }
    render();
  }
  for (const key of layers) el(key).onclick=()=>{shot[key]=!shot[key];update();};
  if (low) low.onclick=()=>{
    shot.low=!shot.low;
    omit.value='';update();
  };
  omit.onchange=()=>{
    if (omit.value==='sun' && shot.weather==='sun') {
      shot.weather='after';weather(shot.weather);
    } else if (omit.value===live.compare) shot.low=false;
    else if (omit.value && omit.value!=='sun') shot[omit.value as typeof layers[number]]=true;
    split.set(openingCut);update();
  };
  watch.onclick=()=>{
    if (!world) return;
    const enable=!watching;
    halt();
    if (enable) {
      watching=true;pressed(watch,true);watch.textContent='返回定帧';
      const origin=performance.now();
      function observe(now:number) {
        const t=Math.floor(Math.max(0,now-origin)*fps/1000)/fps;
        if (t!==environmentOffset) {environmentOffset=t;render();}
        raf=requestAnimationFrame(observe);
      }
      raf=requestAnimationFrame(observe);
    }
    render();
  };
  play.onclick=()=>{
    if (playing) { halt(); return; }
    if (!world) return;
    if (start || shot.frame===frames-1) seek(0);
    else if (watching) seek(shot.frame);
    playing=true;play.textContent='暂停';
    const origin=performance.now()-1000*shot.frame/fps;
    function tick(now:number) {
      const frame=Math.max(0,Math.floor((now-origin)*fps/1000));
      if (frame>=frames) { seek(frames-1);return; }
      if (shot.frame!==frame) {shot.frame=frame;render();}
      raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  };
  function follow(now:number) {
    if (!free || river.hidden || !world) return;
    render(previous?Math.min(.066,(now-previous)/1000):0);
    previous=now;
    raf=requestAnimationFrame(follow);
  }
  function takeOver() {
    if (!world) return;
    halt();free=!free;
    if (free) {pan=shot.turn;zoom=shot.zoom;raf=requestAnimationFrame(follow);}
    else {shot.turn=pan;shot.zoom=zoom;}
    update();
  }
  el('free').onclick=takeOver;
  el('reset').onclick=()=>{
    Object.assign(shot,initial);free=false;start=true;omit.value='';halt();setWeather(shot.weather);
  };
  for (const button of document.querySelectorAll<HTMLElement>('[data-key]')) {
    const key=button.dataset.key!;
    button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);keys.add(key);};
    button.onlostpointercapture=()=>keys.delete(key);
    button.oncontextmenu=e=>e.preventDefault();
  }
  el('strike').onclick=()=>render(0,true);
  el('saveFrame').onclick=()=>{
    if (!world) return;
    // WebGL clears its drawing buffer after presentation. Redraw the exact pose
    // before taking a native snapshot; the wipe itself belongs to the gallery.
    render();
    const camera=free?'walk':`f${shot.frame}${watching?`-water${Math.round(environmentOffset*fps)}`:''}`;
    const flags=layers.filter(key=>!shot[key]).map(key=>`-no-${key}`).join('');
    const filename=`${live.filename}-${shot.weather}-${camera}${shot.low?'-low':''}${flags}.png`;
    mount.querySelector('canvas')!.toBlob(blob=>{
      if (!blob) {el('error').textContent='当前画面无法保存，请重新打开实机。';return;}
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);link.download=filename;link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
  };
  window.addEventListener('keydown', e=>{
    if (river.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^Key[WASDQE]$/.test(e.code)) {
      e.preventDefault();if (!free) takeOver();keys.add(e.code);
    } else if (e.code==='Space' && free) {
      e.preventDefault();if (!e.repeat) render(0,true);
    } else if (e.code==='Space' && e.target===pool) {
      e.preventDefault();if (!e.repeat) play.click();
    } else if (e.code==='Escape') {
      if (free) takeOver();else if (watching) watch.click();else {omit.value='';update();}
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',()=>keys.clear());
  let initialX=0, yaw=0;
  pool.onpointerdown=e=>{
    if (!e.isPrimary) return;
    pool.setPointerCapture(e.pointerId);
    if (omit.value) split.at(e.clientX);
    else { if (playing) halt(); initialX=e.clientX;yaw=shot.turn; }
  };
  pool.onpointermove=e=>{
    if (!pool.hasPointerCapture(e.pointerId)) return;
    if (omit.value) split.at(e.clientX);
    else { shot.turn=yaw-(e.clientX-initialX)*.008;render(); }
  };
  pool.addEventListener('wheel',e=>{
    e.preventDefault();
    shot.zoom=Math.min(1.5,Math.max(.76,shot.zoom-.08*Math.sign(e.deltaY)));
    render();
  },{passive:false});
  const resize=new ResizeObserver(()=>requestAnimationFrame(()=>render()));
  resize.observe(pool);
  function page() {
    halt();
    const realtime=location.hash==='#'+live.folder;
    compare.disabled=realtime && free;
    if (compare.dataset.live) compare.textContent=realtime?compare.dataset.live:compare.dataset.plate!;
    el('canal').hidden=el('canalTools').hidden=realtime;
    river.hidden=el('riverTools').hidden=!realtime;
    for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a')) {
      if (link.hash==='#'+(realtime?live.folder:plate.folder)) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    setWeather(shot.weather);
    if (realtime && free) raf=requestAnimationFrame(follow);
    window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',page);
  window.addEventListener('pagehide',event=>{
    halt();
    if (!event.persisted) {resize.disconnect();world?.dispose();}
  });
  window.addEventListener('pageshow',event=>{if(event.persisted)page();});
  page();
}
