import {initial,inside,apply,distance,grow,meadow,type Garden,type Season,type Action,type Point,type Branch} from './core/garden';
import {accents,drawBranch,glow,oval,sheet,sin,cos,star,ring,random} from './paint';
import {carpet,weather} from './weather';
import {backdrop,brass,landscape,vessel,fox,glass,cork} from './scenery';
import {view as c,paints,control,reflect,glyph} from './interface';
import {wake,bell,brushNote,mute} from './sound';
import type { LiveBridge } from '@game-kit/plugin-dev-workbench';

const bg=sheet(),frame=sheet(),world=sheet(),art=sheet(),reflection=sheet();
const undergrowth=sheet(),draft=sheet();
backdrop(bg);brass(frame);glass(reflection);
const r=random(103);
const dust=Array.from({length:46},()=>({x:r()*790,y:r()*560,w:r()*5,s:r()*2}));
let garden=initial(), paused=false, oldSky=-1, lastArt:Branch[]|undefined;
let settled=meadow(garden.branches),pending=settled;
let clock=0,last=performance.now(),seal=0,flash=-1,burst:Point|undefined;
let stroke:{id:number,points:Point[]}|undefined,hover:Point|undefined,preview:Branch|undefined;
let live:LiveBridge<Garden,Action>|undefined;

function previewStroke(points:Point[]) {
  preview=grow(garden,points);
  pending=meadow(garden.branches,preview);
  draft.clearRect(0,0,800,560);drawBranch(draft,preview);
  undergrowth.clearRect(0,0,800,560);carpet(undergrowth,pending);
}
function cancel() {
  if(preview) {undergrowth.clearRect(0,0,800,560);carpet(undergrowth,settled);}
  stroke=undefined;preview=undefined;hover=undefined;c.canvas.style.cursor='default';
}
function present(next:Garden,events:readonly Action[],restored:boolean) {
  garden=next;reflect(next);
  if(restored) {cancel();seal=Number(next.sealed);burst=undefined;}
  if(next.sky!==oldSky){world.clearRect(0,0,800,560);landscape(world,next.sky);oldSky=next.sky;}
  if(lastArt!==next.branches){
    art.clearRect(0,0,800,560);for(const branch of next.branches) drawBranch(art,branch);lastArt=next.branches;
    settled=meadow(next.branches);
    undergrowth.clearRect(0,0,800,560);carpet(undergrowth,settled);
  }
  if(restored)return;
  for(const event of events) {
    switch(event.kind) {
      case 'season': brushNote(event.brush,320,true);break;
      case 'grow': {
        const end=next.branches.at(-1)?.path.at(-1);if(!end)break;
        burst=end;flash=clock;brushNote(next.brush,end.y,true);bell(880,.079,.035);break;
      }
      case 'sky': bell([294,330,392][next.sky]!);bell(587,.13,.07);break;
      case 'undo': case 'restart': burst=undefined;bell(330,0,.07,.4);bell(220,.07,.07,.57);break;
      case 'seal': case 'open': {
        cancel();bell(165,0,.12,.27);
        (next.sealed?[330,494,587,740]:[587,494,330]).forEach((hz,i)=>bell(hz,.07+i*.087,.079,1.7));break;
      }
    }
  }
}
function send(a:Action) {
  if(paused)return;
  if(live)live.dispatch(a);else present(apply(garden,a),[a],false);
}
function render(time:number) {
  const dt=Math.min(.055,(time-last)/1000);last=time;
  if(!paused)clock+=dt;
  seal=Math.min(1,Math.max(0,seal+(garden.sealed?1:-1)*dt*2.35));
  const shift=seal*seal*(3-2*seal);
  c.drawImage(bg.canvas,0,0,800,560);
  for(const d of dust) {
    c.globalAlpha=.52+.42*sin(clock*d.s+d.w*10);
    star(c,d.x+sin(clock*.38+d.w)*8,(560+d.y-(clock*d.s*4)%560)%560,d.w,'#ffe6ac');
  }
  c.globalAlpha=1;c.save();c.translate(-90*shift,0);
  c.drawImage(frame.canvas,0,0,800,560);c.drawImage(world.canvas,0,0,800,560);
  c.save();c.clip(vessel);
  for(let i=0;i<16;i++) {
    const x=488+sin(i*5.506+clock*.12)*169,y=346+sin(clock*.36+i*7.45)*99;
    const k=.55+.45*cos(clock*1.55+i*3.8);glow(c,x,y,9*k+.1,'#ffde6075');oval(c,x,y,1.8*k,1.8*k,'#fffab1');
  }
  c.drawImage(undergrowth.canvas,0,0,800,560);
  c.drawImage(art.canvas,0,0,800,560);
  if(preview)c.drawImage(draft.canvas,0,0,800,560);
  weather(c,preview?pending:settled,clock);
  fox(c,clock);
  if(preview) {
    const root=preview.path[0]!;
    glow(c,root.x,root.y,17,'#ffe583bc');
    ring(c,root.x,root.y,7+sin(clock*5), '#fff3b9',1.6);
    if(preview.parent!==null)star(c,root.x,root.y,6,'#fffbdc');
  }
  if(burst && clock-flash<.68) {
    const a=(clock-flash)/.68;c.globalAlpha=1-a;
    for(let j=0;j<12;j++) {
      const radius=12+(j%3+1)*15*Math.sqrt(a);
      star(c,burst.x+cos(j*13)*radius,burst.y+sin(j*13)*radius+a*9,4*(1-a),'#fff4b7');
    }
    c.globalAlpha=1;
  }
  if(hover&&!garden.sealed) {
    const tint=accents[garden.brush]!;ring(c,hover.x,hover.y,13,tint+'b5',1.35);glow(c,hover.x,hover.y,24,tint+'8a');
  }
  c.restore();c.drawImage(reflection.canvas,0,0,800,560);cork(c,shift);c.restore();
  requestAnimationFrame(render);
}
function point(e:PointerEvent) {
  const rect=c.canvas.getBoundingClientRect();
  return {x:Math.round((e.clientX-rect.left)*800/rect.width+90*seal*seal*(3-2*seal)),y:Math.round((e.clientY-rect.top)*560/rect.height)};
}
function extend(e:PointerEvent,finish=false) {
  const p=point(e);hover=inside(p)?p:undefined;c.canvas.style.cursor=hover?'crosshair':'default';
  if(!stroke||!hover)return;
  const pts=stroke.points;
  if(distance(pts.at(-1)!,p)<(finish?2:6))return;
  pts.push(p);if(!finish){previewStroke(pts);brushNote(garden.brush,p.y);}
}
const canvas=c.canvas;
canvas.onpointerdown=e=>{
  if(e.button!==0||paused||garden.sealed||stroke||!inside(point(e)))return;
  wake();canvas.setPointerCapture(e.pointerId);hover=point(e);stroke={id:e.pointerId,points:[hover]};
  previewStroke(stroke.points);brushNote(garden.brush,hover.y,true);
};
canvas.onpointermove=e=>{if(!paused&&!garden.sealed&&(!stroke||stroke.id===e.pointerId))extend(e);};
canvas.onpointerup=e=>{
  if(e.pointerId!==stroke?.id)return;
  extend(e,true);const points=stroke.points;preview=undefined;cancel();send({kind:'grow',points});
};
canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(e.pointerId===stroke?.id)cancel();};
canvas.onpointerleave=()=>{if(!stroke)hover=undefined;};
window.addEventListener('blur',cancel);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
function click(a:Action){return ()=>{if(!paused&&!stroke){wake();send(a);}};}
paints.forEach((el,i)=>el.onclick=click({kind:'season',brush:i as Season}));
for(const kind of ['seal','open','sky','restart','undo'] as const)control(kind).onclick=click({kind});
control('sound').onclick=()=>{
  wake();const quiet=mute(),el=control('sound');el.innerHTML=glyph(quiet?'muted':'sound');el.ariaLabel=quiet?'开启声音':'静音';
};
if(import.meta.env.DEV && new URLSearchParams(location.search).get('gameKitDev')==='1') {
  paused=true;
  void import('./dev/bridge').then(({connect})=>{live=connect(present,value=>{paused=value;if(value)cancel();});});
}
present(garden,[],true);requestAnimationFrame(render);
