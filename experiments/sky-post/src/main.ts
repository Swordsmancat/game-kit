import { altitude, DESTINATION, fly, launch, LIMIT, MAX_FEATHERS, PLANE_X as X, project, REACH, rings, STEP, TAIL_TICKS } from './core/flight';
import { Paint } from './paint';
import { Sound } from './audio';

const canvas = document.createElement('canvas');
const app = document.getElementById('app')!;
app.style.cssText='display:grid;place-items:center;background:#1c344e';
canvas.style.cssText='width:min(100vw,142.85714286vh);height:auto;touch-action:none;cursor:pointer';
app.append(canvas);
const scale = Math.min(2,Math.max(1,devicePixelRatio));
canvas.width = Math.round(800*scale); canvas.height=Math.round(560*scale);
const g=canvas.getContext('2d',{alpha:false})!;
g.setTransform(canvas.width/800,0,0,canvas.height/560,0,0);g.lineJoin='round';g.lineCap='round';
const p=new Paint(g), sound=new Sound();
const ink='#213d58', paper='#fff6da', scarlet='#d93e33', gold='#ffde83';
let s=launch(), held=false, screen:'opening'|'flying'|'paused'|'letter'='opening';
let last=performance.now(), lag=0, entered=last, pointer:number|null=null, best=0;
const trail: {x:number;y:number;wind:boolean}[]=[];
function enter(next: typeof screen) {
  screen=next; held=false; lag=0; last=entered=performance.now(); pointer=null;
  sound.air(false,!!s.wind,screen==='flying');
}
function start() {
  s=launch(); trail.length=0; enter('flying'); sound.chime([440,660,880]);
}
function lift(on:boolean) {
  if(screen!=='flying'||held===on) return;
  held=on; sound.air(held,!!s.wind,true);
  sound.chime([held?523:392],.035,.12);
}
function pause() { if (screen==='flying') enter('paused'); }
canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary || e.button!==0) return;
  const b=canvas.getBoundingClientRect();
  const x=(e.clientX-b.left)*800/b.width, y=(e.clientY-b.top)*560/b.height;
  if(x>=732&&y<70){sound.toggle(); sound.air(held,!!s.wind,screen==='flying'); return;}
  sound.unlock();
  if(screen==='opening'||screen==='letter') {
    if(screen==='letter'&&performance.now()-entered<settleDelay()+380)return;
    if(y>=390&&y<=529&&x>=210&&x<=590)start();
    return;
  }
  if(screen==='paused') {
    if(y>275&&y<347&&x>275&&x<525)enter('flying');
    else if(y>=355&&y<427&&x>275&&x<525)start();
    return;
  }
  if(x>=669&&y<70){pause();return;}
  pointer=e.pointerId;canvas.setPointerCapture(pointer);lift(true);
});
canvas.addEventListener('pointerup',e=>{if(pointer===e.pointerId){pointer=null;lift(false);}});
canvas.addEventListener('pointercancel',e=>{if(pointer===e.pointerId)pause();});
canvas.addEventListener('lostpointercapture',e=>{if(pointer===e.pointerId)pause();});
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(e.code==='Escape'){if(screen==='paused')enter('flying');else pause();}
  if(e.code==='KeyR'){sound.unlock();start();}
  if(e.code==='Space'||e.code==='Enter') {
    e.preventDefault();sound.unlock();
    if(screen==='paused')enter('flying');
    else if(screen!=='flying')start();
    else if(e.code==='Space')lift(true);
  }
});
window.addEventListener('keyup',e=>{if(e.code==='Space')lift(false);});
function tick(){
  const prev=s;
  s=fly(s,held);
  trail.push({x:s.distance/10,y:s.y,wind:!!s.wind});if(trail.length>44)trail.shift();
  if(prev.next!==s.next) {
    if(s.last==='eye')sound.chime([784,988,1319,1568]);
    else if(s.last==='hit')sound.chime([659,988]);
    else sound.chime([294,220],.06);
  }
  if(prev.feathers<s.feathers)sound.chime([554,831,1109],.08,.55);
  if(!!prev.wind!==!!s.wind)sound.air(held,!!s.wind,true);
  if(s.tick===LIMIT-150)sound.chime([392,392,392]);
  if(s.phase!=='flight') {
    if(s.phase==='delivered') {
      if(!best||s.tick<best)best=s.tick;
      sound.chime([523,659,784,1046,1319,1568],.08,.83);
    } else sound.chime([440,392,330,262],.09,.93);
    enter('letter');
  }
}
function button(label:string,y:number,w=214,primary=true){
  p.box(400-w/2,y-23,w,56,28,primary?'#932f31':'#19314a');
  p.box(400-w/2,y-28,w,55,28,primary?scarlet:'#295675',paper,2);
  p.box(405-w/2,y-23,w-10,45,23,'transparent','#fff5d866');
  p.text(label,400,y,23,paper);
}
function speaker(){
  p.at(758,38);p.oval(0,0,21,21,'#193451c9','#fff4d391',1.2);
  p.shape('M-11 -4 H-6 L1 -10 V10 L-6 4 H-11Z',paper);
  p.line(sound.muted?'M5 -4 L12 4 M12 -4 L5 4':'M5 -5 Q10 0 5 5 M9 -9 Q18 0 9 9',paper,2.3);p.end();
}
function opening(){
  const t=p.time;
  p.sky(0,0,true);
  p.at(0,0);g.globalAlpha=.78;
  p.line('M5 301 C107 253 106 359 212 339 S397 232 516 244','#fffbd7',2.3);
  p.line('M-6 317 C116 270 114 397 227 350 C327 308 390 245 487 253','#fffbd7');p.end();
  p.ring(536,249+Math.sin(t*2)*6,78,1.27);
  p.courier(317,275+Math.sin(t*2)*7,2.21,-.135+Math.cos(t*2)*.025,false);
  p.at(64,67,1,-.045);
  p.box(0,-22,139,29,15,'#1c425eab');p.text('云 上 邮 局',69,-7,16,paper);
  for(let i=0;i<4;i++){
    const x=40+i*86,y=64+Math.sin(i*5)*6;
    p.text('云海信使'[i]!,x,y+5,84,ink,'center',900,true);
    p.text('云海信使'[i]!,x,y,84,'#fff3c7','center',900,true);
  }
  p.at(379,74,.97,.15);p.box(-14,-30,28,60,4,'#bb352e',paper,1.4);p.text('急',0,-13,20,paper,'center',700,true);p.text('件',0,12,20,paper,'center',700,true);p.end();
  p.text('趁天还亮，',3,136,19,ink,'left');
  p.text('把信送到海角灯塔',3,164,19,ink,'left');p.end();
  p.box(124,379,552,114,16,'#6a456a46');p.box(124,373,552,112,16,paper,'#a56a53',1.8);
  for(let i=0;i<22;i++) {
    p.at(144+i*24.3,381,1);p.shape('M0 0 H12 L7 6 H-5Z',i%2?scarlet:'#357c93');p.end();
  }
  p.text('按住爬升　松开滑降',400,409,23,ink);
  p.text('穿环加速，穿心更久。错过时切回青色风尾，攒羽远投',400,440,17,'#795041', 'center',600);
  button('启 程  →',487+Math.sin(t*3)*1.5,224);
}
function feather(x:number,y:number,z:number) {
  p.at(x,y,z,-.4);
  p.shape('M-9 8 Q-13 -9 12 -11 Q11 -5 5 -2 L10 -3 Q6 8 -9 8Z','#adffeb','#09695f',1.5);
  p.line('M-12 12 L5 -5','#09695f',2);
  p.end();
}
function wake(x:number,y:number,r:number,remaining:number){
  p.at(x,y);g.globalAlpha=remaining;
  const span=TAIL_TICKS*3.4;
  g.beginPath();g.moveTo(0,-r);g.lineTo(span,-r+TAIL_TICKS);g.lineTo(span,r-TAIL_TICKS);g.lineTo(0,r);
  g.fillStyle='#47e3cc40';g.fill();
  for(const dir of [-1,1]){
    g.beginPath();g.moveTo(0,dir*r);g.lineTo(span,dir*(r-TAIL_TICKS));
    g.strokeStyle='#12766f';g.lineWidth=4;g.stroke();g.strokeStyle='#b8ffdf';g.lineWidth=2;g.stroke();
    feather(span,dir*(r-TAIL_TICKS),.64);
  }
  p.end();
}
function settleDelay(){return s.phase==='delivered'&&s.feathers?760:0;}
function flight(){
  const d=s.distance/10,age=(s.tick-s.passTick)*.02;
  p.sky(d,s.tick/LIMIT,false);
  if(d>DESTINATION-782)p.tower(X+DESTINATION-d,405,1.32);
  if(s.wind)for(let i=0;i<15;i++){
    const x=850-(i*348+s.tick*13)%1040;
    p.oval(x,85+(i*81)%435,17+i,.9,'#fffdbaad');
  }
  for(let i=s.next;i<rings.length;i++){
    const ring=rings[i]!,x=X+ring[0]-d;if(x>898)break;
    if(i===s.next&&x<X+244&&s.feathers<MAX_FEATHERS)wake(x,altitude(i,s.tick),ring[3],Math.min(.85,(X+244-x)/120));
    p.ring(x,altitude(i,s.tick),ring[3]);
  }
  for(let i=1;i<trail.length;i++) {
    const a=trail[i-1]!,b=trail[i]!;
    g.beginPath();g.moveTo(X+a.x-d,a.y);g.lineTo(X+b.x-d,b.y);g.lineWidth=i*.17;
    g.strokeStyle=b.wind?'#ffda62':'#fffce1c7';g.stroke();
  }
  if(age<.9&&s.last){
    const saved=s.last==='saved',hit=s.last==='eye'||s.last==='hit',idx=s.next-1;
    const retry=!saved&&!hit&&s.feathers<MAX_FEATHERS&&s.tick-s.passTick<=TAIL_TICKS;
    const gx=X+rings[idx]![0]-d,gy=altitude(idx,s.tick);
    if(retry)wake(gx,gy,rings[idx]![3],1);
    p.at(gx,gy);g.globalAlpha=Math.min(1,(.9-age)*3);
    if(hit)for(let i=0;i<(s.last==='eye'?24:12);i++) {
      const a=i*4.764, r=19+age*(65+25*(i%4));p.glint(Math.cos(a)*r,Math.sin(a)*r,6*(1-age),i%2?'#fff5ca':'#ffce37');
    }else if(!saved) {p.oval(0,0,26,rings[idx]![3],'#ffb5a238','#ffd6ab',3);}
    p.end();
    p.at(293,Math.min(481,Math.max(106,s.y-63-age*16)));g.globalAlpha=Math.min(1,(.9-age)*4);
    const msg={eye:'穿心！ 强顺风',hit:'借到顺风',saved:'接住风羽！',high:retry?'松开 ↓':'飞高了 ↓',low:retry?'按住 ↑':'飞低了 ↑'}[s.last];
    p.box(-69,-18,138,36,18,saved||retry?'#11695e':hit?'#8b471b':'#813a46');p.text(msg,0,0,18,paper);p.end();
  }
  if(screen==='flying')project(s,held,(dx,y)=>p.oval(X+dx,y,2.5,2.5,paper,'#1b6178',1.1));
  if(s.wind)p.glow(X-14,s.y,81,'#ffed85cd');
  p.courier(X,s.y,.89,s.vy*.00162,!!s.wind,s.phase!=='delivered');
  p.box(18,15,634,47,23,'#162f4edb','#fff0d07d');
  p.oval(47,38,9,9,gold);for(let i=0;i<8;i++){p.at(47,38,1,i*Math.PI/4);p.line('M12 0H15',gold,2);p.end();}
  p.text(((LIMIT-s.tick)*.02).toFixed(s.tick>LIMIT-50?2:1)+' 秒',72,38,20,s.tick>LIMIT-200?'#ffb491':paper,'left');
  p.box(173,36,317,5,3,'#86a0a7');p.box(173,36,317*d/DESTINATION,5,3,gold);
  p.box(490-317*s.feathers*REACH/DESTINATION,33,317*s.feathers*REACH/DESTINATION,10,3,'#86fadb');
  p.envelope(173+317*d/DESTINATION,38,.74);
  if(s.feathers){
    p.box(17,507,219,40,20,'#133e4de0');
    p.text(`远投 ${(s.feathers*REACH/10).toFixed(1)} 米`,86,526,17,paper);
    for(let i=0;i<s.feathers;i++)feather(169+i*35,527,.94);
  }
  if(screen==='letter'&&performance.now()-entered<settleDelay()){
    const progress=Math.min(1,(performance.now()-entered)/640);
    const x=X+(DESTINATION-d)*progress,y=s.y+(266-s.y)*progress-90*Math.sin(progress*Math.PI);
    p.glow(x,y,55,'#97ffecca');p.envelope(x,y,1.1+progress*.32,-.22+progress*.45);
    p.box(283,93,234,46,23,'#10675f');p.text('乘风投信！',400,116,23,paper);
  }
  p.text('灯塔',509,38,16,paper,'left');p.text('穿环 '+s.hits,624,38,17,gold,'right');
  p.oval(699,38,21,21,'#193451c9','#fff4d391');p.box(692,30,5,16,1,paper);p.box(701,30,5,16,1,paper);
  if(s.tick<175||s.wind){
    p.box(295,507,210,40,20,'#193451d9');
    p.text(s.wind?'顺 风  › › ›':held?'爬升中 · 松开滑降':'滑降中 · 按住爬升',400,526,17,s.wind?gold:paper);
    if(s.wind)p.box(313,540,174*s.wind/66,3,2,gold);
  }
}
function overlay(){
  const elapsed=Math.min(1,(performance.now()-entered-settleDelay())/380);
  if(elapsed<0)return;
  p.box(0,0,800,560,0,'#12223d77');
  p.at(0,38*Math.pow(1-elapsed,3));
  if(screen==='paused'){
    p.box(194,145,412,291,24,paper);p.text('稍歇片刻',400,199,37,ink,'center',800,true);
    p.text('错过金环，切回青色风尾可攒羽远投',400,250,18);
    button('继续飞行',313);button('重新启程',390,214,false);
  }else{
    const won=s.phase==='delivered';
    p.box(152,114,496,337,16,'#341b3e67');p.box(152,106,496,337,16,paper,'#986449',2);
    p.box(163,117,474,314,10,'transparent','#d8a475',1.4);
    p.envelope(400,107,2.23,-.11);
    p.text(won?'信已送达':'天黑了',400,186,44,won?scarlet:ink,'center',800,true);
    p.text(won?'“收到你的信了。今晚，灯塔会为你亮着。”':`还差 ${Math.ceil((DESTINATION-s.feathers*REACH-s.distance/10)/10)} 米就能送达`,400,238,19);
    p.box(214,269,372,1,0,'#d8a475');
    p.text(`穿环 ${s.hits}　·　穿心 ${s.eyes}　·　风羽 ${s.feathers}　·　${(s.tick*.02).toFixed(2)} 秒`,400,305,18);
    p.text(won?`本次最快送达　${(best*.02).toFixed(2)} 秒`:s.hits===0?'按住爬升，松开滑降，让信封穿过金环':'提前松手，让上升的弧顶落在环心',400,354,18,'#985736');
    button(won?'再送一封':'再飞一次',433);
  }
  p.end();
}
function frame(now:number){
  p.time=now/1000;
  if(screen==='flying'){
    lag+=Math.max(0,now-last);
    while(lag>=STEP&&screen==='flying'){lag-=STEP;tick();}
  }
  last=now;
  if(screen==='opening')opening();else flight();
  if(screen==='paused'||screen==='letter')overlay();
  speaker();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
