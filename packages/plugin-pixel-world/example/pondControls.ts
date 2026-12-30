import { applyPixelWorldLook, emberLook, type PixelPondWeather, type PixelPond, type PixelLightFixture, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { pondWeather } from './hd/art';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const active = (id: string) => el(id).ariaPressed==='true';
const layers = [
  ['clusters','像素簇'], ['water','横向水纹'], ['palette','材质色阶'], ['canopy','叶簇法线'], ['ink','选择性描边'],
  ['priority','部件优先'], ['blocks','物体色块'], ['lines','线条规整'], ['materials','材质笔触'],
] as const;
export const allBrushes = (1 << layers.length)-1;

export function bindBrushes(brush: {value:number}, signal: AbortSignal, redraw:()=>void) {
  const toggle = el('paintToggle'), panel=el('effects');
  const switches=layers.map(([id,title],i)=>{
    const button=document.createElement('button');
    button.id=id;
    button.textContent=title;
    button.addEventListener('click',()=>set(brush.value ^ (1<<i)),{signal});
    el('layers').append(button);
    return button;
  });
  function reflect() {
    switches.forEach((button,i)=>button.ariaPressed=String(!!(brush.value & (1<<i))));
    toggle.textContent=brush.value===allBrushes ? '九项全开' : brush.value===0 ? '第八批' : brush.value===31 ? '第十一批' : '自选画法';
  }
  let previous=brush.value;
  function set(mask:number) {
    if (mask!==31) previous=mask;
    brush.value=mask;
    reflect();
    redraw();
  }
  toggle.title='展开或收起九种画法';
  toggle.addEventListener('click',()=>{
    panel.hidden=!panel.hidden;
    toggle.ariaExpanded=String(!panel.hidden);
  },{signal});
  el('all').addEventListener('click',()=>set(allBrushes),{signal});
  el('eleven').addEventListener('click',()=>set(31),{signal});
  el('original').addEventListener('click',()=>set(0),{signal});
  window.addEventListener('keydown',e=>{
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.code==='KeyC') set(brush.value===31 ? previous : 31);
    if (/^Digit\d$/.test(e.code)) {
      const n=Number(e.code.slice(-1));
      set(n===0 ? 0 : (n>5 ? 31 : 0) | (1<<(n-1)));
    }
  },{signal});
  reflect();
}

interface PondControls {
  pond: PixelPond;
  locals: {apply(input:unknown):void};
  fixtures: readonly PixelLightFixture[];
}

export function bindPondControls(world: PixelWorld, {pond,locals,fixtures}: PondControls, signal: AbortSignal, redraw:()=>void) {
  const weather=document.querySelectorAll<HTMLButtonElement>('[data-sky]');
  const local=el<HTMLSelectElement>('local'), gain=el<HTMLInputElement>('gain'), tint=el<HTMLInputElement>('tint');
  const power=el<HTMLButtonElement>('power'), sun=el<HTMLInputElement>('sun');
  const variant=el('ember');
  const lamps=fixtures.map(({id})=>({id,power:true,tint:'#ffffff',intensity:1}));
  const off=lamps.map(lamp=>({...lamp,power:false}));
  const lamp=()=>lamps.find(item=>item.id===local.value)!;
  const isEmber=()=>world.woodland!.style==='ember';
  let sky: PixelPondWeather;
  let manualDay: number | undefined;
  function select(id:string) {
    local.value=id;
    const current=lamp();
    power.ariaPressed=String(current.power && active('lights'));
    power.textContent=power.ariaPressed==='true' ? '已通电' : '已断电';
    gain.value=String(Math.round(100*current.intensity));
    el('amount').textContent=`${gain.value}%`;
    tint.value=current.tint;
    gain.disabled=power.disabled=tint.disabled=!active('lights');
  }
  function lights() {
    locals.apply(active('lights') ? lamps : off);
    select(local.value);
  }
  function environment() {
    const preset=pondWeather(sky,true);
    const look=isEmber() ? {...emberLook,daylight:sky==='after' ? emberLook.daylight : preset.lighting.daylight,
      rays:sky==='night' || sky==='rain' ? preset.lighting.rays : emberLook.rays} : preset.lighting;
    const daylight=manualDay ?? look.daylight;
    sun.value=String(Math.round(100*daylight));
    applyPixelWorldLook(world.lighting,{...look,daylight,rays:active('rays') ? look.rays : 0});
    world.lighting.wind=active('wind') ? preset.wind : 0;
    pond.apply({...preset.pond,reflection:active('glints') ? preset.pond.reflection : 0});
    for (const button of weather) button.ariaPressed=String(button.dataset.sky===sky);
  }
  function reset() {
    manualDay=undefined;
    sky=isEmber() ? 'after' : 'night';
    for (const id of ['rays','wind','lights','glints']) el(id).ariaPressed='true';
    for (const item of lamps) {
      const cool=isEmber() && item.id==='pond-north';
      item.power=true;
      item.tint=cool ? '#117eff' : '#ffffff';
      item.intensity=cool ? 1.87 : isEmber() && item.id==='ranger' ? .38 : 1;
    }
    local.value='ranger';
    environment();
    lights();
  }
  function control(node:HTMLElement,event:string,apply:()=>void) {
    node.addEventListener(event,()=>{apply();redraw();},{signal});
  }
  variant.title='保留机位、动作、天气和单灯调整，切换归火画法与光色';
  control(variant,'click',()=>{
    world.woodland!.setStyle(isEmber() ? undefined : 'ember');
    variant.ariaPressed=String(isEmber());
    environment();
  });
  for (const button of weather) control(button,'click',()=>{
    sky=button.dataset.sky as PixelPondWeather;
    manualDay=undefined;
    environment();
  });
  control(sun,'input',()=>{ manualDay=Number(sun.value)/100; environment(); });
  for (const id of ['wind','rays','glints','lights']) control(el(id),'click',()=>{
    el(id).ariaPressed=String(!active(id));
    if (id==='lights') lights(); else environment();
  });
  local.addEventListener('change',()=>select(local.value),{signal});
  control(power,'click',()=>{lamp().power=!lamp().power; lights();});
  control(gain,'input',()=>{lamp().intensity=Number(gain.value)/100; lights();});
  control(tint,'input',()=>{lamp().tint=tint.value; lights();});
  el('tools').hidden=false;
  reset();
  return {select,reset};
}
