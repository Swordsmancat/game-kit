import {ground} from './core/garden';
import {PI,tau,sin,cos,type Pen,oval,glow,star,line,shape,ring,gradient,random} from './paint';

export const vessel=new Path2D('M429 61 H551 V75 C551 98 608 88 668 168 C781 319 664 484 591 503 Q490 526 389 503 C316 484 199 319 312 168 C372 88 429 98 429 75 Z');
export function backdrop(c:Pen) {
  const r=random(361);
  c.fillStyle=gradient(c,0,560,'#061728','#0c303c','#174141','#102d31');c.fillRect(0,0,800,560);
  glow(c,480,240,385,'#2c857e88');glow(c,107,223,318,'#061727d0');
  for(let i=0;i<153;i++) {
    const x=r()*800,y=r()*530;
    c.globalAlpha=.21+.48*r();
    if(i%7===0) star(c,x,y,r()*5+2,'#ffe8a9');else oval(c,x,y,r()+.4,r()+.45,'#defff1');
  }
  c.globalAlpha=1;
  for(let j=0;j<4;j++) {
    c.beginPath();c.moveTo(0,560);
    for(let x=0;x<=800;x+=14)c.lineTo(x,466+j*26+sin(x/60+j*4)*26+sin(x/130)*57+r()*6);
    c.lineTo(800,560);c.fillStyle='#051c29'+['41','74','80','aa'][j]!;c.fill();
  }
  for(const side of [1,-1]) {
    c.save();if(side===-1){c.translate(800,0);c.scale(-1,1);}
    for(let j=0;j<10;j++) {
      c.save();c.translate(r()*147,605);c.rotate(r()*.9-.1);c.scale(.5+r(),.5+r());
      line(c,'M0 0 Q-40 -76 -9 -154','#0d3434',2);
      for(let k=0;k<7;k++) {
        oval(c,-9+(k%2?-20:0),-63-k*13,7,24,k%2?'#0b3437':'#16433f',k%2?-.9:1);
      }
      c.restore();
    }
    c.restore();
  }
}
function pine(c:Pen,x:number,y:number,s:number,color:string) {
  c.save();c.translate(x,y);c.scale(s,s);
  shape(c,'M-2 4 L-2 -8 L-20 -6 L-10 -15 L-15 -15 L-7 -24 L-13 -21 L-6 -34 L-11 -30 L-3 -45 L-6 -42 L0 -65 L7 -43 L4 -44 L12 -28 L6 -32 L15 -19 L9 -21 L20 -8 L2 -9 L2 5Z',color);c.restore();
}
const skies=[
  ['#162454','#28658c','#91cdc4','#fae7ae','#45768e','#2a5972','#123e52','#173e42'],
  ['#37406b','#b75a79','#ffad70','#ffe7a7','#aa6575','#754b60','#573a51','#413746'],
  ['#092654','#237b9c','#68ccb8','#ffefa9','#469695','#23677d','#144b56','#124141'],
];
export function landscape(c:Pen,sky:number) {
  const r=random(1181),pal=skies[sky]!;
  c.save();c.clip(vessel);
  c.fillStyle=gradient(c,97,340,...pal.slice(0,4));c.fillRect(235,45,515,490);
  for(let i=0;i<134;i++)oval(c,268+r()*450,78+r()*200,r()*1.1,.8,'#ffffd5a9');
  const sun=sky===0?'#ffefbb':'#ffdf87';
  glow(c,548,183,105,sun+'96');glow(c,548,183,53,sun+'74');
  oval(c,548,183,31,31,sun);ring(c,548,183,37,'#ffeeb256');ring(c,548,183,52,'#ffeeb23d');
  for(let i=0;i<12;i++) {
    const x=r()*433+260,y=r()*86+164;
    oval(c,x,y,r()*50+47,r()*2+1.2,'#ffffdf44',-.035);oval(c,x+13,y+6,26,.8,'#fffde054',-.035);
  }
  shape(c,'M240 305 L330 239 L347 248 L383 212 L401 227 L421 201 L448 219 L455 216 L503 259 L529 243 L547 250 L581 224 L608 251 L626 241 L688 298 V370 H240',pal[4]!);
  shape(c,'M366 230 L383 212 L401 227 L421 201 L448 219 L456 217 L477 239 L453 226 L446 229 L430 217 L435 226 L418 213 L398 241 L382 220 Z','#d1ead9ab');
  shape(c,'M406 246 L421 203 L413 244 L452 278 L419 260 L369 277 Z','#c0e9e951');
  for(let j=0;j<2;j++) {
    c.beginPath();c.moveTo(240,349);
    for(let x=240;x<=760;x+=8) {
      const y=294+31*j+sin(x/38+j*2)*14-Math.abs(x-500)*.19+r()*10;
      c.lineTo(x,y);
    }
    c.lineTo(760,350);c.fillStyle=pal[5+j]!;c.fill();
  }
  c.fillStyle=gradient(c,316,400,pal[3]!,pal[4]!,pal[6]!);c.fillRect(240,316,520,150);
  for(let j=0;j<154;j++) {
    const y=317+r()*80;
    oval(c,j%3?250+r()*500:548+sin(j)*18,y,r()*17+4,r()*.86+.2,j%3?'#c3fff73d':'#fff8d9b5');
  }
  for(const k of [-1,1]) {
    c.save();c.translate(490,0);c.scale(k,1);
    shape(c,'M49 372 Q107 362 129 334 L166 322 L250 280 V460 H80Z',pal[6]!);
    for(let i=0;i<39;i++) {
      const x=r()*158+86;
      pine(c,x,389-x*.34+r()*10,.18+(x-86)*r()*.011,pal[6]!);
    }
    c.restore();
  }
  for(let i=0;i<7;i++){
    const x=460+r()*74,y=224+r()*32;
    c.save();c.translate(x,y);c.scale(.34+r()*.46,.32+r()*.54);line(c,'M-7 -2Q-1 -2 0 2 Q2 -2 7 -4',pal[6]!,1.6);c.restore();
  }
  c.fillStyle=gradient(c,395,516,'#46736a',pal[7]!,'#10262f');c.beginPath();c.moveTo(235,530);
  for(let x=235;x<=745;x+=3)c.lineTo(x,ground(x));c.lineTo(745,530);c.fill();
  for(let j=0;j<810;j++) {
    const x=275+r()*440,y=ground(x)+r()*98;
    if(j<320) {
      oval(c,x,ground(x)+4+r()*12,3+r()*13,2+r()*7,['#84ae58','#508957','#437f5c','#36765a'][j%4]!);
      oval(c,x,ground(x)-r()*4,1.4,2+r()*8,j%2?'#94bf64':'#bad77a',r()*1.6-.8);
    }else oval(c,x,y,2+r()*7,1+r()*2.4,j%2?'#b3ec9624':'#0d283b54');
  }
  for(let i=0;i<116;i++) {
    const x=300+r()*377,y=ground(x)+r()*40-4;
    oval(c,x,y,1.8,2.1,i%4?'#ffd783':'#fcffdc');
  }
  for(let i=0;i<54;i++) {
    const x=306+r()*374;
    oval(c,x,488+r()*25,18+r()*15,10+r()*20,i%2?'#1d4a45':'#235d50');
  }
  c.restore();
}
export function fox(c:Pen,time:number) {
  c.save();c.translate(556,429);
  oval(c,0,5,44,8,'#10333abb');
  c.rotate(-.06);
  const breath=sin(time*2.1);
  c.scale(1,1+breath*.035);
  shape(c,'M-7 -6 C-14 -33 33 -34 32 -4 Q22 14 -7 -6','#e7bd8b');
  shape(c,'M26 -12 Q40 -10 50 -24 Q53 0 31 4 Q11 13 -8 3 Q2 -2 8 -12 Q16 -19 26 -12','#fff4d3');
  shape(c,'M43 -18 L43 -8 L37 -11 L38 -4 L29 -8 Q20 -7 13 2 Q5 6 -7 3 Q1 -3 8 -12 Q17 -19 28 -12 Q37 -12 43 -18','#f4ca8c');
  c.translate(-12,0);c.rotate(.12);
  shape(c,'M-20 -16 Q-26 -23 -23 -37 L-9 -27 Q0 -30 7 -27 L20 -38 Q23 -28 18 -18 L21 -10 L13 -6 Q7 -1 -2 0 Q-9 -1 -16 -7 L-24 -8 Z','#fff3d0');
  shape(c,'M-20 -31 L-17 -21 L-12 -26 Z M10 -25 L17 -32 L15 -21 Z','#d27c5d');
  shape(c,'M-15 -21 Q-6 -29 11 -22 Q2 -17 -2 -9 Q-7 -18 -15 -21','#e8b583');
  line(c,'M-14 -13 Q-11 -10 -7 -13 M4 -13 Q7 -10 11 -13','#392e36',1.75);
  oval(c,-1.5,-7,2,1.6,'#513135');oval(c,-14,-10,3,1.5,'#f5a17e');oval(c,11,-10,3,1.5,'#f5a17e');
  c.restore();
}
export function brass(c:Pen) {
  const r=random(27);
  for(const radius of [235,241])ring(c,490,300,radius,'#e5c28359');
  for(let i=0;i<144;i++) {
    const a=tau*i/144, x=cos(a),y=sin(a),length=i%6?4:9;
    if(i%12===0)star(c,490+243*x,300+243*y,7,'#eec784');
    else line(c,`M${490+235*x} ${300+235*y}l${length*x} ${length*y}`,'#efce935e');
  }
  oval(c,490,529,211,19,'#04131ba4');
  const metal=gradient(c,491,533,'#6f3831','#f1bd6e','#925332','#422433','#dd9b5a','#452332');
  shape(c,'M371 489 Q490 509 609 489 L622 515 Q628 531 490 534 Q352 531 358 515 Z',metal);
  line(c,'M361 515 Q490 537 619 515','#ffd58b',2);
  for(let i=0;i<95;i++)oval(c,370+r()*240,507+r()*10,1.1,1.4,'#ffdb8838');
}
export function glass(c:Pen) {
  const rim=gradient(c,97,511,'#ffe5aa','#b1f2ed','#81e1ea','#fff6cd','#f8c77a');
  c.strokeStyle='#b0e9e95d';c.lineWidth=14;c.stroke(vessel);c.strokeStyle=rim;c.lineWidth=2.3;c.stroke(vessel);
  c.save();c.clip(vessel);
  const light=c.createRadialGradient(490,300,152,490,300,226);light.addColorStop(0,'#ffffff00');light.addColorStop(.72,'#a6f2f214');light.addColorStop(.99,'#c4ffff69');light.addColorStop(1,'#e1ffff29');
  c.fillStyle=light;c.fillRect(250,60,480,470);
  shape(c,'M292 269 Q313 150 429 105 Q362 139 337 184 Q302 238 292 269','#f7fff73b');
  line(c,'M298 227 Q311 184 350 150 M359 143 L369 135','#fffcebca',6);
  line(c,'M668 198 Q709 266 686 350 M679 367 L675 376','#f4fff58e',4);
  line(c,'M296 351 Q312 409 367 455','#e2ffee78',2.5);
  oval(c,310,206,4,10,'#fbffeddd',.41);
  c.restore();
  shape(c,'M423 45 Q490 34 557 45 L556 67 Q490 86 424 67 Z',gradient(c,43,77,'#bbece2','#478390','#72a6ae','#214959'));
  line(c,'M423 52 Q490 67 557 52 M424 67 Q490 83 556 67','#faebb8',2);
  oval(c,490,45,70,10,'#e1ddae');oval(c,490,44,60,7,'#142831');
  line(c,'M429 77 Q490 97 551 77','#925338',5);line(c,'M429 76 Q490 94 551 76','#f8be77',2);
  line(c,'M541 81 Q573 94 565 115','#ebbb6e',2);
  star(c,565,125,15,'#ffc976');star(c,565,125,7,'#fff9ca');
}
export function cork(c:Pen,amount:number) {
  if(amount<=0)return;
  c.save();c.translate(0,-58*(1-amount));
  shape(c,'M436 12 H544 L540 44 Q490 54 440 44Z',gradient(c,10,48,'#d48553','#ac6640','#804532'));
  const r=random(82);for(let i=0;i<95;i++)oval(c,443+r()*95,15+r()*28,r()*2.5,1,'#613a2b85');
  oval(c,490,13,54,8,'#e2aa6d');oval(c,490,12,47,6,'#edbd85');
  c.restore();
}
