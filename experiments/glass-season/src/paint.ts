import { distance, type Point, type Branch, type Season } from './core/garden';

export const {PI,sin,cos}=Math, tau=PI*2;
export type Pen=CanvasRenderingContext2D;
type Ink=string | CanvasGradient;
export function random(seed:number) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
export function sheet(w=800,h=560) {
  const canvas=document.createElement('canvas');canvas.width=w*2;canvas.height=h*2;
  const p=canvas.getContext('2d')!;p.scale(2,2);p.lineCap='round';p.lineJoin='round';return p;
}
export function gradient(c:Pen,y:number,end:number,...colors:string[]) {
  const g=c.createLinearGradient(0,y,0,end);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
}
export function oval(c:Pen,x:number,y:number,rx:number,ry:number,color:Ink,a=0) {
  c.beginPath();c.ellipse(x,y,rx,ry,a,0,tau);c.fillStyle=color;c.fill();
}
export function glow(c:Pen,x:number,y:number,r:number,ink:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');oval(c,x,y,r,r,g);
}
export function line(c:Pen,d:string,ink:Ink,width=1) {
  c.lineWidth=width;c.strokeStyle=ink;c.stroke(new Path2D(d));
}
export function shape(c:Pen,d:string,ink:Ink) {c.fillStyle=ink;c.fill(new Path2D(d));}
export function ring(c:Pen,x:number,y:number,r:number,ink:Ink,width=1) {
  c.strokeStyle=ink;c.lineWidth=width;c.beginPath();c.arc(x,y,r,0,tau);c.stroke();
}
export function star(c:Pen,x:number,y:number,r:number,ink:string) {
  c.save();c.translate(x,y);c.scale(r,r);shape(c,'M0 -1 Q.12 -.12 .72 0 Q.12 .12 0 1 Q-.12 .12 -.72 0 Q-.12 -.12 0 -1',ink);c.restore();
}
export const accents=['#ffb6c9','#8ce6ac','#ffb25c','#b8edff'];
const petal=new Path2D('M0 1 Q-6 -5 -3 -9 Q-2 -11 0 -9 Q4 -12 4 -6 Q4 -3 0 1');
const blade=new Path2D('M0 1 Q-9 -7 -1 -15 Q7 -10 4 -4 Q3 -1 0 1');
const maple=new Path2D('M0 2 L-7 4 L-6 1 L-12 -5 L-7 -5 L-9 -11 L-3 -7 L0 -17 L4 -7 L9 -11 L7 -5 L12 -5 L6 1 L7 4 Z');
const frost=new Path2D('M0 0V-11 M-3 -8L0 -5L3 -8');
export function bud(c:Pen,season:Season,x:number,y:number,size:number,angle:number,v:number) {
  c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
  if (season===0) {
    for(let k=0;k<5;k++) {
      c.fillStyle=v<.32?'#ffc3cb':k%2?'#fff1de':'#ffdee2';c.fill(petal);
      oval(c,0,-2.8,1.6,3.9,'#f57b96');c.rotate(tau/5);
    }
    oval(c,0,0,2.35,2.35,'#ffdf7b');oval(c,-.5,-.5,.9,.9,'#ffffec');
  }else if(season===1) {
    c.fillStyle=v<.3?'#3eb99a':v<.6?'#86db7b':'#c9ee94';c.fill(blade);
    line(c,'M0 1 Q-1 -5 0 -12 M0 -4 L-4 -9 M0 -7 L3 -11','#397e68',.85);
  }else if(season===2) {
    c.fillStyle=v<.3?'#ffe092':v<.6?'#ffa343':'#fc6135';c.fill(maple);
    line(c,'M0 4V-13 M-6 -6 L0 0 L6 -6','#b74623',.95);
  }else {
    c.strokeStyle='#e5ffff';c.lineWidth=1.6;
    for(let k=0;k<6;k++){c.stroke(frost);c.rotate(PI/3);}
    oval(c,0,0,2.5,2.5,'#9be1ff');
  }
  c.restore();
}
export function icon(c:Pen,s:Season) {
  if(s===1) {
    bud(c,1,18,24,1.25,-.64,.25);bud(c,1,17,28,1.38,.83,.65);
    line(c,'M15 31 L21 21','#c3eb88',1.6);
  } else bud(c,s,20,s===2?26:20,1.32,s===2?.29:-.15,.47);
}

function sprig(c:Pen,s:Season,x:number,y:number,angle:number,n:number,r:()=>number) {
  c.save();c.translate(x,y);c.rotate(angle);c.scale(n,n);
  line(c,'M0 1 Q3 -12 -3 -26 M1 -10 Q7 -14 14 -15 M0 -15 L-11 -20',s===3?'#93c6dd':'#874f3c',2);
  if(s===3) {
    line(c,'M0 -12 Q7 -16 13 -16 M-10 -21 L-2 -17','#efffff',4.5);
    oval(c,6,-19,8,3,'#dfffff',-.26);
    line(c,'M9 -16 l.7 7','#9ce1ff',1.2);
  } else {
    oval(c,-7,-20,3.9,9,s===2?'#d44028':s===0?'#79955c':'#258672',-.98);
    oval(c,8,-15,4,8,s===2?'#ffac44':'#7dba77',1.18);
    bud(c,s,-11,-20,.53,-1,r());bud(c,s,12,-15,.53,1.08,r());
  }
  bud(c,s,-3,-25,.84,r()-.5,r());
  c.restore();
}
export function drawBranch(c:Pen,b:Branch) {
  const {path,season:s}=b;
  const tip=path.at(-1)!;
  const r=random(13761+1269*s);
  let length=0;
  for(let i=1;i<path.length;i++) length+=distance(path[i-1]!,path[i]!);
  const base=Math.min(b.parent===null?11:6,3+length/30);
  let at=0, next=Math.min(19,length*.3),side=r()<.5?-1:1;
  const twigs:number[][]=[];
  for(let i=1;i<path.length;i++) {
    const a=path[i-1]!,p=path[i]!,len=distance(a,p);
    const ang=Math.atan2(p.y-a.y,p.x-a.x);
    while(next<at+len-0.01) {
      const t=(next-at)/len;
      if(next>length*.2 || length<95)twigs.push([a.x+(p.x-a.x)*t,a.y+(p.y-a.y)*t,ang+PI/2+side*(.78+r()*.52),.55+.54*r()]);
      side*=-1;next+=14+r()*8;
    }
    for(let pos=0;pos<len;pos+=6) {
      const t=pos/len,k=Math.min(1,(pos+6)/len),w=1.45+base*(1-(at+pos)/length);
      const x=a.x+(p.x-a.x)*t,y=a.y+(p.y-a.y)*t,xx=a.x+(p.x-a.x)*k,yy=a.y+(p.y-a.y)*k;
      c.strokeStyle=s===3?'#375279':'#4d3031';c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke();
      c.strokeStyle=s===3?'#c1f3ff':'#c88453';c.lineWidth=w*.28;c.beginPath();c.moveTo(x-w*.18,y-w*.14);c.lineTo(xx-w*.18,yy-w*.14);c.stroke();
    }
    at+=len;
  }
  for(const twig of twigs) sprig(c,s,twig[0]!,twig[1]!,twig[2]!,twig[3]!,r);
  const prev=path.at(-2)!;
  const angle=Math.atan2(tip.y-prev.y,tip.x-prev.x)+PI/2;
  sprig(c,s,tip.x,tip.y,angle-.76,.77,r);sprig(c,s,tip.x,tip.y,angle+.85,.84,r);
  bud(c,s,tip.x,tip.y,1.05,angle,r());
}
