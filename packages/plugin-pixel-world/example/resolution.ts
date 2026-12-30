import type { PixelWorld } from '@game-kit/plugin-pixel-world';
import { ember, previewScene } from './previewLook';

type Density = 1 | 2 | 3;

export function bindResolution(world: PixelWorld, signal: AbortSignal, redraw: () => void) {
  const choices = document.querySelectorAll<HTMLButtonElement>('#resolution button');
  const screen = document.getElementById('scene')!;
  const full = document.getElementById('full')!;
  const requested = new URLSearchParams(location.search).get('density');
  const initial = requested==='1' || requested==='2' || requested==='3' ? Number(requested) as Density :
    previewScene==='pond' || ember ? 3 : 1;
  let density = initial;
  function set(next: Density) {
    world.setDensity(next);
    density=next;
    for (const choice of choices) choice.ariaPressed=String(Number(choice.value)===density);
  }
  function choose(next: Density) {
    if (density===next) return;
    set(next);
    if (location.protocol!=='file:') {
      const url=new URL(location.href);
      url.searchParams.set('density',String(next));
      history.replaceState(null,'',url);
    }
    redraw();
  }
  for (const choice of choices) choice.addEventListener('click',()=>choose(Number(choice.value) as Density),{signal});
  window.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !e.repeat && document.fullscreenElement===screen) {
      void document.exitFullscreen();
    } else if (e.code==='KeyR' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat && !(e.target instanceof HTMLInputElement)) {
      choose(density===1 ? 2 : density===2 ? 3 : 1);
    }
  },{signal});
  full.hidden=!document.fullscreenEnabled;
  full.addEventListener('click',()=>{
    void screen.requestFullscreen().catch(()=>{
      document.getElementById('error')!.textContent='浏览器未允许全屏显示。';
    });
  },{signal});
  set(initial);
  return ()=>density;
}
