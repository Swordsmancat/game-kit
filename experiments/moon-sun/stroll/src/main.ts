import { clamp, type Chapel, type Garden } from './core/ground';
import { Walk, tick, type Action, type Sky } from './core/walk';
import { View } from './view';
import { Sound } from './sound';

declare global { const motionStudy:boolean; }
declare const gardenData:Garden;
declare const chapelData:Chapel;
const el=(id:string)=>document.getElementById(id)!;
const action=el('action'),message=el('message');
const scene=el('scene') as HTMLCanvasElement;
const skies=document.querySelectorAll<HTMLButtonElement>('[data-sky]');
const zooms=document.querySelectorAll<HTMLButtonElement>('[data-zoom]');
const pressed=(b:HTMLElement,v:boolean)=>b.setAttribute('aria-pressed',String(v));
const captions:Record<Action,string>={enter:'推门入堂',exit:'回到庭院',sit:'坐下休息',stand:'起身',watch:'临水观影',leave:'离开池边',west:'西庭灯',east:'东庭灯',bell:'鸣钟'};
const keyboard=new Set<string>();
const axis=(a:string,b:string)=>Number(keyboard.has(a)||keyboard.has(b));

async function play(){
  const game=new Walk(gardenData,chapelData);
  const view=await View.open(scene,game);
  const audio=new Sound();
  const compare=motionStudy?new Walk(gardenData,chapelData):undefined;
  const switcher=el('switch'),east=el('east') as HTMLButtonElement;
  const editions=document.querySelectorAll<HTMLButtonElement>('[data-look]');
  const clock=el('clock');
  let paused=false;
  let until=0,oldRoom=false,lastRing=0,prevOff=0;
  const say=(text:string)=>{message.textContent=text;until=game.time+1.4;};
  const zoom=(n:number)=>{
    view.zoom=clamp(n,1,3);for(const b of zooms) pressed(b,Number(b.dataset.zoom)===view.zoom);
    view.paint(0);
  };
  const changeSky=(sky:Sky)=>{
    game.sky=sky;for(const b of skies) pressed(b,b.dataset.sky===sky);
    if(view.study){view.study.sky=sky;refreshStudy();}
  };
  function start(){
    Object.assign(game,new Walk(gardenData,chapelData));
    keyboard.clear();oldRoom=false;lastRing=prevOff=until=0;
    el('title').textContent='镜水庭院';el('place').textContent='雨中礼堂';
    for(const b of skies)b.disabled=false;
    changeSky('night');zoom(matchMedia('(max-width:600px)').matches?2:1);
  }
  function showPlayState(){
    if(oldRoom!==game.room){
      oldRoom=game.room;
      el('title').textContent=game.room?'钟塔礼堂':'镜水庭院';
      el('place').textContent=game.room?'玫瑰花窗':'雨中礼堂';
      for(const b of skies)b.disabled=game.room;
      until=0;
    }
    if(prevOff!==game.off){
      const i=(prevOff^game.off)===1?1:2;
      say((i===1?'西庭灯':'东庭灯')+(game.off&i?'已熄灭':'已点亮'));prevOff=game.off;
    }
    if(lastRing!==game.rings){say('钟声回荡');lastRing=game.rings;}
    message.hidden=game.time>=until||!!game.crossing;
    const available=game.nearby()?.action;
    action.hidden=!available||!!game.path.length||game.moving;
    if(available&&!action.hidden){
      const prefix=available==='west'||available==='east'?(game.off&(available==='west'?1:2)?'点亮':'熄灭'):'';
      const label=prefix+captions[available];
      if(action.lastElementChild!.textContent!==label)action.lastElementChild!.textContent=label;
      action.classList.toggle('high',game.room&&game.pos[1]>390);
    }
    const location=game.room?'礼堂内':game.sitting>=0?'长椅':game.covered?'回廊下':game.elevation?'门阶':game.watching?'池边':'庭院';
    if(el('location').textContent!==location)el('location').textContent=location;
    const info=el('info');info.hidden=!(view.collision||view.overlap);
    if(!info.hidden){
      el('solid').hidden=!view.collision;el('layers').hidden=!view.overlap;
      el('coords').textContent=`${location}　${game.pos.map(a=>a.toFixed(0)).join(' / ')}　高度 ${game.elevation.toFixed(2)} m　遮挡 ${view.figure.hidden} px`;
    }
    // Expose read-only observations on the rendered element, never a way to teleport.
    const d=scene.dataset;
    d.room=game.room?'chapel':'court';d.sky=game.sky;d.area=location;d.action=available??'';
    d.x=game.pos[0].toFixed(2);d.y=game.pos[1].toFixed(2);d.height=game.elevation.toFixed(2);
    d.motion=game.crossing?'door':game.path.length||game.moving?'walk':game.sitting>=0?'sit':game.watching?'watch':'idle';
    d.direction=String(game.direction);d.frame=String(game.frame);d.dry=String(!game.wet);
    d.reflected=String(view.figure.reflected);d.hidden=String(view.figure.hidden);d.off=String(game.off);
    d.light=view.figure.lit.toFixed(3);d.door=game.door.toFixed(2);
    d.camera=[view.camera.x,view.camera.y,view.camera.w,view.camera.h].map(Math.round).join(',');
    d.rings=String(game.rings);
  }
  function drawStudy(){
    const g=view.study!;
    view.paint(0);
    const d=scene.dataset;
    d.view='study';d.look=view.edition;d.sky=g.sky;d.off=String(g.off);d.room='court';
    d.camera='0,0,1056,720';d.motion='still';d.paused=String(paused);d.time=g.time.toFixed(4);
    d.reflected='0';d.hidden='0';d.action='';d.area='庭院';
    clock.textContent=g.time.toFixed(2)+' s';
  }
  function refreshStudy(){
    const g=view.study!;
    const lit=g.sky!=='sun'&&!(g.off&2);
    east.disabled=g.sky==='sun';pressed(east,lit);east.textContent=lit?'东灯亮':'东灯灭';
    for(const b of editions) pressed(b,b.dataset.look===view.edition);
    el('pause').textContent=paused?'继续':'暂停';
    drawStudy();
  }
  function survey(on:boolean){
    keyboard.clear();
    view.study=on?compare:undefined;
    document.body.classList.toggle('survey',on);
    const caption=on?'进入游玩':'定镜对照';
    switcher.firstElementChild!.textContent=caption;switcher.setAttribute('aria-label',caption);
    el('studyTools').hidden=el('editions').hidden=!on;
    for(const b of skies) b.disabled=!on&&game.room;
    el('title').textContent=!on&&game.room?'钟塔礼堂':'镜水庭院';
    el('place').textContent=on?'风过花廊':game.room?'玫瑰花窗':'雨中礼堂';
    scene.setAttribute('aria-label',on?'庭院定镜，按数字键 1 到 3 对照，空格暂停':'可行走场景，点击地面移动，点击物件靠近并互动');
    if(view.study){
      if(audio.enabled) el('sound').click();
      view.study.sky=game.sky;view.study.off=game.off;
      scene.classList.remove('hot');
      refreshStudy();
    }else{
      if(compare) game.off=compare.off;
      scene.dataset.view='play';delete scene.dataset.paused;delete scene.dataset.time;
      scene.dataset.look=view.edition;
      view.paint(0);showPlayState();
    }
  }
  if(compare){
    switcher.hidden=false;
    switcher.onclick=()=>survey(!view.study);
    for(const b of editions) b.onclick=()=>{
      view.edition=b.dataset.look as typeof view.edition;refreshStudy();
    };
    el('pause').onclick=()=>{paused=!paused;refreshStudy();};
    el('again').onclick=()=>{compare.time=0;refreshStudy();};
    east.onclick=()=>{compare.off^=2;refreshStudy();};
  }
  for(const b of skies)b.onclick=()=>changeSky(b.dataset.sky as Sky);
  for(const b of zooms)b.onclick=()=>zoom(Number(b.dataset.zoom));
  for(const mode of ['collision','overlap'] as const)el(mode).onclick=()=>{
    view[mode]=!view[mode];pressed(el(mode),view[mode]);
  };
  el('sound').onclick=()=>{audio.toggle();pressed(el('sound'),audio.enabled);};
  action.onclick=()=>game.act();el('reset').onclick=start;
  scene.onpointermove=e=>scene.classList.toggle('hot',!view.study&&!!game.target(...view.world(e.clientX,e.clientY)));
  scene.onpointerdown=e=>{
    if(view.study||e.button!==0||!e.isPrimary) return;
    scene.focus({preventScroll:true});game.tap(...view.world(e.clientX,e.clientY));
  };
  scene.addEventListener('wheel',e=>{if(!view.study){e.preventDefault();zoom(view.zoom-Math.sign(e.deltaY));}},{passive:false});
  const keys:Record<string,string>={KeyC:'collision',KeyO:'overlap',KeyR:'reset',KeyM:'sound'};
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey) return;
    if(e.code==='KeyH'&&!e.repeat) document.body.classList.toggle('clean');
    if(e.code==='Escape') document.body.classList.remove('clean');
    if(view.study){
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
        e.preventDefault();paused=true;
        view.study.time=Math.max(0,view.study.time+(e.code==='ArrowRight'?1:-1)/30);refreshStudy();
      }
      if(e.repeat) return;
      if(e.code==='Space'){e.preventDefault();el('pause').click();}
      if(e.code==='KeyR') el('again').click();
      if(/^Digit[123]$/.test(e.code)) editions[Number(e.code.slice(-1))-1]!.click();
      return;
    }
    if(e.code.startsWith('Arrow')||e.code.match(/^(Key[WASD]|ShiftLeft|ShiftRight)$/)) {
      e.preventDefault();keyboard.add(e.code);return;
    }
    if(e.repeat) return;
    if(e.code==='KeyE'||(e.code==='Space'&&!(e.target instanceof HTMLButtonElement))){e.preventDefault();game.act();}
    if(keys[e.code])el(keys[e.code]!).click();
    if(/^Digit[123]$/.test(e.code))zoom(+e.code.at(-1)!);
  });
  window.addEventListener('keyup',e=>keyboard.delete(e.code));
  window.addEventListener('blur',()=>keyboard.clear());
  if(compare&&!new URLSearchParams(location.search).has('play')){
    changeSky('night');
    for(const b of zooms) pressed(b,b.dataset.zoom==='1');
    survey(true);
  }else{
    start();showPlayState();
    if(compare) survey(false);
  }
  let last=performance.now(),carry=0,elapsed=0;
  function animate(now:number) {
    const dt=clamp((now-last)/1000,0,.12);last=now;elapsed+=dt;
    if(view.study){
      if(!paused){
        if(elapsed>=1/48){view.study.time+=elapsed;drawStudy();elapsed=0;}
      }else elapsed=0;
      requestAnimationFrame(animate);return;
    }
    carry+=dt;
    while(carry>=tick){
      game.update(axis('KeyD','ArrowRight')-axis('KeyA','ArrowLeft'),axis('KeyS','ArrowDown')-axis('KeyW','ArrowUp'),!!axis('ShiftLeft','ShiftRight'));
      carry-=tick;
    }
    if(elapsed>=1/48){view.paint(elapsed);showPlayState();audio.update(game);elapsed=0;}
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}
void play().catch(e=>{message.textContent='场景载入失败';throw e;});
