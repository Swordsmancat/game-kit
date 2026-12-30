import plate from './belfry.png'
import { dangerStart, ground, beastDuration } from './src/core/battle.ts'

export function layer(w=640,h=360) {
  const el = document.createElement('canvas')
  el.width=w; el.height=h
  const p=el.getContext('2d'); p.imageSmoothingEnabled=false
  return p
}
const round=Math.round
const ink='#191932'
function rect(p,x,y,w,h,c) { p.fillStyle=c; p.fillRect(round(x),round(y),w,h) }
function disc(p,x,y,w,h,c) {
  for(let j=-h;j<=h;j++) {
    const d=round(w*Math.sqrt(1-j*j/(h*h)))
    rect(p,x-d,y+j,d*2+1,1,c)
  }
}
export function glow(p,x,y,w,h,color,power) {
  p.save(); p.translate(x,y); p.scale(w,h); p.globalCompositeOperation='lighter'; p.globalAlpha=power
  const g=p.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,color); g.addColorStop(.45,color+'66'); g.addColorStop(1,color+'00')
  p.fillStyle=g; p.fillRect(-1,-1,2,2); p.restore()
}
function masonry(p) {
  let seed=37
  function pick(n) { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return Math.floor(seed*n/4294967296) }
  const stone=['#333455','#444366','#52516e','#68627d','#8d7c8b','#c69a8d','#ffd191']
  rect(p,0,272,640,88,ink)
  for (let row=0;row<4;row++) {
    const y=[273,282,296,321][row], height=[9,14,20,39][row]
    for(let x=-pick(49); x<640;) {
      const w=39+pick(45), tone=[3,4,1,0][row]+pick(2)
      rect(p,x+1,y,w-1,height-1,stone[tone])
      rect(p,x+1,y,1,height-1,stone[Math.max(0,tone-1)])
      rect(p,x+2,y,w-3,1,stone[Math.min(6,tone+1)])
      rect(p,x+2,y,pick(w-4),1,stone[Math.min(6,tone+2)])
      for(let j=0;j<w/4;j++) {
        const xx=x+3+pick(w-9), yy=y+1+pick(height-3)
        rect(p,xx,yy,Math.min(x+w-xx-1,1+pick(13)),1,stone[Math.max(0,tone+pick(3)-1)])
      }
      for(let j=0;j<4;j++) rect(p,x+w-1-j,y+j,1,1,stone[Math.max(0,tone-2)])
      x+=w
    }
  }
  rect(p,0,295,640,1,'#f2bb87'); rect(p,0,317,640,1,'#bb8265'); rect(p,0,319,640,1,'#845655')
  for(let x=0;x<720;x+=80) {
    for(let j=0;j<35;j++) {
      const d=round(Math.sqrt(36*36-(35-j)**2))
      rect(p,x-d,325+j,2*d,1,'#94645e'); rect(p,x-d+2,325+j,2*d-3,1,'#563e52')
      if(d>4) rect(p,x-d+4,326+j,2*d-8,1,ink)
    }
    for(let j=-8;j<=8;j++) {
      const d=8-Math.abs(j)
      rect(p,x+40-d,307+j,2*d+1,1,ink)
      if (d>1) rect(p,x+42-d,307+j,2*d-3,1,j<0?'#d59769':'#855151')
      if (d>3) rect(p,x+44-d,307+j,2*d-7,1,'#292749')
    }
    rect(p,x+39,305,3,4,'#f5b055')
  }
  for (const x of [12,610]) {
    rect(p,x+1,242,16,42,ink); rect(p,x+2,243,12,39,'#413859'); rect(p,x+3,245,2,36,'#ca8362')
    for(const y of [241,245,274,279]) { rect(p,x-2,y,22,4,ink); rect(p,x-1,y,19,1,'#d99d73'); rect(p,x,y+1,13,1,'#845858') }
    rect(p,x+2,222,14,19,ink);rect(p,x+3,223,12,16,'#e77a37');rect(p,x+4,225,9,12,'#ffcf65');rect(p,x+6,226,6,10,'#fff6b6')
    for(const u of [4,12]) rect(p,x+u,222,1,17,'#633744')
    for(let j=0;j<10;j++){rect(p,x+8-j,212+j,2*j+2,1,ink);rect(p,x+8-j,212+j,1+j/3|0,1,'#f2af68')}
    rect(p,x+8,206,2,8,'#472947');rect(p,x+8,205,2,4,'#fed489')
  }
}
function chains(p) {
  for(const mirror of [false,true]) {
    p.save(); if(mirror){p.translate(640,0);p.scale(-1,1)}
    for(let i=0;i<21;i++) {
      const x=i*8,y=313+round(59*Math.sin(i/14))
      disc(p,x,y,7,5,'#151429'); disc(p,x,y,4,2,'#584055'); rect(p,x-3,y-4,6,1,'#ae7055')
      rect(p,x-1,y-1,8,3,'#221e39')
    }
    rect(p,0,303,23,57,ink);rect(p,2,306,12,54,'#332843');rect(p,0,301,27,5,'#754352');rect(p,0,301,26,1,'#df9364')
    p.restore()
  }
}
export async function harborLayers() {
  const bg=new Image(); bg.src=plate; await bg.decode()
  const dock=layer(),near=layer(); masonry(dock); chains(near)
  return {sky:bg,floor:dock.canvas,front:near.canvas}
}
export async function quay() {
  const {sky:bg,floor,front}=await harborLayers()
  return {
    draw(p,s,depth,lit,time) {
      const offset=depth?round((s.x-162)/22):0
      p.drawImage(bg,-offset,0)
      if(offset>0)p.drawImage(bg,639,0,1,360,640-offset,0,offset,360)
      if(offset<0)p.drawImage(bg,0,0,1,360,0,0,-offset,360)
      if(depth) for(let y=230;y<272;y+=2) {
        const dx=round((1+(y-230)/20)*Math.sin(y*1.7+time*2.1))
        p.drawImage(bg,12+offset+dx,y,616,2,12,y,616,2)
      }
      p.drawImage(floor,0,0)
      if(lit) {
        glow(p,244-offset,134,111,100,'#ff9854',.19)
        for(const x of [21,619]) {
          const power=.57+.05*Math.cos(time*4+x)
          glow(p,x,231,45,45,'#ff8128',power);glow(p,x,282,58,15,'#ff8837',power*.62)
        }
        glow(p,244-offset,286,100,15,'#ffaf64',.35)
      }
      for(const [x,w] of [[s.x,34],[472,103]]) {
        if(lit) disc(p,x+9,ground-1,w+10,6,'#25193360')
        disc(p,x,ground-1,w,3,'#160e2daa')
      }
      if(s.boss==='windup'||s.boss==='slam' && s.phase<beastDuration(s)/2) {
        const a=dangerStart(s), u=s.boss==='windup'?s.phase/beastDuration(s):1
        rect(p,a,285,390-a,10,'#a51937b0');rect(p,a,293,390-a,2,'#ff6344')
        rect(p,a,293,round((390-a)*u),2,'#fff397')
        for(let x=a;x<383;x+=12) for(let j=0;j<5;j++) rect(p,x+5-j,286+j,3,1,'#ffad56')
      }
    },
    front(p,s,depth) { if(depth)p.drawImage(front,round((162-s.x)/12),0) }
  }
}

// Use the foot position for the actor's local exposure. Never recolor the painted sky twice.
export function receiveLight(p,x,time) {
  p.save();p.globalCompositeOperation='source-atop'
  const gold=Math.max(0,1-Math.abs(x-244)/115)
  const g=p.createLinearGradient(0,110,0,295)
  g.addColorStop(0,'#ffc58514');g.addColorStop(.74,'#fd94500a');g.addColorStop(1,'#45336055')
  p.fillStyle=g;p.fillRect(0,0,640,360)
  const lamp=x<320?21:619
  const pool=p.createRadialGradient(lamp,231,5,lamp,231,146)
  pool.addColorStop(0,'#ff9749aa');pool.addColorStop(1,'#ff974900')
  p.globalAlpha=.88+.09*Math.sin(time*4+lamp);p.fillStyle=pool;p.fillRect(lamp-146,85,292,292)
  if(gold){ p.globalAlpha=gold*.12;p.fillStyle='#ffb454';p.fillRect(0,0,640,360) }
  p.restore()
}
