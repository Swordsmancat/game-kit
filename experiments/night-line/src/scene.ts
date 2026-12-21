import type { Car, Output } from './core/line'

export const axle = [136,268,381,494,607,720]
export const names = { F:'炽焰炉', L:'探照灯', P:'折光镜', E:'回声器' }
const ink = '#0a1726', gold = '#f1c779', heat = '#ff9e51', blue = '#73eaff'
const long = 800
const circle = Math.PI * 2

export function createScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  c.scale(2,2)
  function box(x:number,y:number,w:number,h:number,fill:string|CanvasGradient,r=0) {
    c.fillStyle = fill
    if (!r) c.fillRect(x,y,w,h)
    else { c.beginPath(); c.roundRect(x,y,w,h,r); c.fill() }
  }
  function dot(x:number,y:number,r:number,fill:string|CanvasGradient) {
    c.beginPath(); c.arc(x,y,r,0,circle); c.fillStyle=fill; c.fill()
  }
  function path(fill:string|CanvasGradient, ...points:number[]) {
    c.beginPath(); c.moveTo(points[0]!,points[1]!)
    for(let i=2;i<points.length;i+=2) c.lineTo(points[i]!,points[i+1]!)
    c.closePath(); c.fillStyle=fill; c.fill()
  }
  function halo(x:number,y:number,r:number,color:string) {
    const glow=c.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,color); glow.addColorStop(1,color.slice(0,7)+'00')
    box(x-r,y-r,r*2,r*2,glow)
  }
  function label(text:string,x:number,y:number,px:number,fill:string) {
    c.font=`bold ${px}px 'Microsoft YaHei',sans-serif`; c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=fill; c.fillText(text,x,y)
  }
  let seed=137
  function rand(){ seed=(seed*16807)%2147483647; return seed/2147483647 }
  const stars=Array.from({length:85},()=>({x:rand()*long,y:rand()*153+36,r:rand()*1.05+.38}))
  const pines=Array.from({length:60},()=>({x:rand()*long,h:23+rand()*55}))
  const snow=Array.from({length:58},()=>({x:rand()*long,y:rand()*300,r:rand()*1.2+.5}))
  const mountains=Array.from({length:3},(_,layer)=>Array.from({length:7},(_,i)=>({x:i*160+rand()*90,y:100+layer*33+rand()*42,w:96+rand()*70})))
  function sky(t:number,road:number,dawn:number,section:number){
    const grad=c.createLinearGradient(0,35,0,264)
    grad.addColorStop(0,'#0b1836'); grad.addColorStop(.52, ['#285674','#3b4269','#245f74','#424776','#714964'][Math.min(4,section)]!); grad.addColorStop(1,'#ffbd89')
    box(0,0,long,300,grad)
    if(dawn){
      c.globalAlpha=dawn
      const rise=c.createLinearGradient(0,30,0,200)
      rise.addColorStop(0,'#673e73'); rise.addColorStop(.52,'#f5856f'); rise.addColorStop(1,'#ffde82');box(0,0,long,300,rise);c.globalAlpha=1
    }
    for(const s of stars){ c.globalAlpha=(.65+.3*Math.sin(t*1.8+s.x))*(1-dawn);dot(s.x,s.y,s.r,'#fffce8') }
    c.globalAlpha=1
    const moon=605-27*section
    halo(moon,110,88,'#fff9c244'); dot(moon,110,34,dawn?'#fff1a0':'#fff4cb')
    dot(moon+11,93,5,'#f9deaf80'); dot(moon+18,100,2,'#e3caac77');dot(moon-19,120,8,'#e8d9b44a')
    for(let i=0;i<6;i++) {
      const x=(i*163+t*3+road*.05)%1060-176, y=84+i%3*24
      path('#ffe7c923',x-90,y,x+32,y-3,x+65,y-6,x+93,y-4,x+181,y,x+80,y+1)
    }
    mountains.forEach((row,k)=>{
      const rock=['#527690','#315373','#1c3954'][k]!,shade=['#3a5b78','#274760','#122f49'][k]!
      for(const m of row){
        const x=(m.x+road*(.06+k*.08))%1120-160,y=m.y,w=m.w
        path(rock,x-w,260,x-w*.37,y+37,x-w*.27,y+35,x,y,x+w*.14,y+18,x+w*.24,y+19,x+w,260)
        path(shade,x,y,x+w*.14,y+18,x+w*.24,y+19,x+w,260,x+17,y+67,x+27,y+59)
        path(k===0?'#b9cfd5':'#7696ad',x-w*.27,y+35,x,y,x+w*.14,y+18,x+w*.24,y+19,x+w*.32,y+32,x+8,y+15,x+3,y+24,x-5,y+17)
      }
    })
    box(0,228,800,60,'#17324c')
    for(const p of pines){
      const x=(p.x+road*.39)%800,y=244-p.h
      for(let i=0;i<3;i++){
        const w=p.h*(.12+.039*i),v=y+i*p.h*.21
        path('#0e263c',x-w,v+p.h*.46,x,v,x+w,v+p.h*.46,x,v+p.h*.37)
        path('#365770',x-w,v+p.h*.46,x,v,x-w*.3,v+p.h*.32)
      }
    }
    for(let i=0;i<16;i++){
      const x=(i*57+road*.5)%912-50, y=217+Math.sin(i*2)*10
      box(x,y,33,60,'#102034'); path('#6e8a99',x-5,y,x+15,y-17,x+39,y);path('#172742',x,y,x+15,y-12,x+34,y)
      for(let j=0;j<3;j++) if((i+j)%3!==0){box(x+5+j*8,y+5,4,7,'#f8c467');halo(x+7+j*8,y+8,12,'#ffaf493f')}
    }
    box(0,263,800,47,ink);box(0,276,800,3,'#bdd2d5');box(0,279,800,4,'#3c5670')
    for(let i=-1;i<41;i++) box(20*i+road%20,283,13,6,'#957254')
    box(0,289,800,3,'#2a4257')
    for(let i=-1;i<12;i++){
      const x=80*i+road%80
      path('#345069',x,292,x+10,292,x+40,311,x+68,292,x+78,292,x+40,318)
    }
  }
  function wheel(x:number,r:number,spin:number) {
    c.save(); c.translate(x,276-r); c.rotate(spin)
    dot(0,0,r,ink); dot(0,0,r-2,'#b79160');dot(0,0,r-4,'#243146')
    for(let i=0;i<4;i++){c.rotate(Math.PI/4);box(-1,-r+3,2,2*r-6,'#957753')}
    dot(0,0,r*.31,gold);dot(0,0,2,ink);c.restore()
  }
  function engine(t:number,road:number){
    c.save();c.translate(136,0)
    const spin=-road/18
    path(ink,-71,248,-92,274,-48,274,-41,248)
    for(let i=0;i<4;i++) path('#bf6242',-84+i*7,271,-69+i*6,252,-65+i*6,252,-79+i*7,271)
    box(-72,243,156,14,ink,4);box(-69,247,151,4,'#c24f35',2)
    box(-69,201,109,45,ink,17);box(-61,204,90,36,'#176268',12);box(-59,209,90,6,'#49918a',4);box(-57,227,90,11,'#143748',4)
    box(-20,187,21,16,ink,6);box(-18,189,17,11,'#bd7845',6);box(-16,190,13,3,gold)
    path(ink,-60,169,-29,169,-37,185,-37,205,-52,205,-52,185);box(-62,168,35,7,'#b66a43',2);box(-60,169,31,2,gold);box(-53,191,17,5,gold)
    for(const i of [-53,-28,3]){ box(i,203,7,38,'#754634',2);box(i+2,203,3,36,gold,1) }
    box(17,180,58,67,ink,3);box(21,187,50,55,'#b45236',2);box(21,223,50,17,'#923124',1)
    for(const i of [25,49]){box(i,190,18,29,ink,3);box(i+2,192,14,25,'#ffdb83',3);box(i+9,192,2,25,'#7b4b37');box(i+2,199,14,2,'#7b4b37')}
    box(12,175,69,11,ink,5);box(13,175,66,4,'#8fcecf',4);box(16,183,62,3,gold)
    box(28,224,35,14,ink,7);label('05',46,231,12,gold)
    for(const x of [-45,-5,35]) wheel(x,19,spin)
    const dx=Math.cos(spin)*8,dy=Math.sin(spin)*8
    box(-49+dx,254+dy,89,7,'#a28264',4);box(-47+dx,254+dy,86,3,'#f5c891',2)
    for(const x of [-45,-5,35]) dot(x+dx,257+dy,3,'#422f31')
    const beam=c.createLinearGradient(-138,0,-65,0);beam.addColorStop(0,'#ffe19815');beam.addColorStop(1,'#ffdfa194');path(beam,-70,212,-145,189,-145,261,-70,224)
    dot(-67,218,12,ink);dot(-69,218,8,gold);dot(-70,218,6,'#fff6cb');halo(-70,218,38,'#ffba547d')
    for(let i=0;i<9;i++){
      const life=(t*.5+i/9)%1; c.globalAlpha=.55*(1-life)
      dot(-45+life*life*101,164-81*life+Math.sin(life*12)*4,5+life*19,'#e2ece4')
    }
    c.restore()
  }
  function carriage(x:number,car:Car,out:Output,selected:boolean,fitted:boolean,t:number,road:number) {
    c.save();c.translate(x,0)
    const color=out.light?blue:heat
    box(-63,242,126,7,'#485468',2);box(-52,207,104,50,ink,5)
    const body=car==='E'?'#47507b':car==='P'?'#216765':car==='L'?'#215882':'#9c432d'
    box(-48,211,96,39,body,3);box(-48,213,96,3,color);box(-46,243,92,4,'#182f43')
    box(-44,219,88,23,'#101f30',3);label(names[car],0,231,15,'#f8ebd2')
    for (const side of [-1,1]) { wheel(side*31,13,-road/13);dot(side*37,231,2,gold);box(side*42-4,202,8,9,'#b77d50',1) }
    halo(0,188,42,color+'66')
    if(car==='F'){
      box(-29,168,58,44,ink,9);box(-25,171,50,38,'#a75336',6);box(-19,176,38,32,ink,8)
      path('#ff6925',-13,203,-15,192,-8,195,0,178+Math.sin(t*6)*3,7,192,12,187,15,202,10,206,-7,206);path('#ffe483',-7,206,0,190,7,206)
      for(const j of [-10,0,10])box(j-1,177,3,29,'#4e322a')
    } else if(car==='L'){
      box(-26,203,52,9,ink,3);dot(0,187,23,ink);dot(0,187,20,gold);dot(0,187,17,'#306c88');dot(0,187,14,blue);dot(-4,183,7,'#fff');halo(0,187,37,'#bffbff94')
    } else if(car==='P'){
      path(ink,-27,201,0,159,27,201,0,215);path(gold,-22,199,0,164,22,199,0,210);path(color,-18,198,0,169,18,198,0,206);path('#fff7dc',-18,198,0,169,0,194);path(body,0,194,18,198,0,206)
    } else {
      for(const i of [-1,0,1]){
        const y=183+Math.abs(i)*10+2*Math.sin(t*5+i)
        box(i*19-8,y,16,211-y,ink,3);box(i*19-6,y,12,207-y,body,2)
        for(let k=0;k<3;k++) box(i*19-9,y+4+k*5,18,2,color,1)
        dot(i*19,y-2,7,ink);dot(i*19,y-2,5,color)
      }
    }
    if(fitted||selected){c.strokeStyle=selected?'white':gold;c.lineWidth=2;c.setLineDash(selected?[]:[7,4]);c.beginPath();c.roundRect(-54,156,108,118,9);c.stroke()}
    c.restore()
  }
  return function frame(t:number,road:number,dawn:number,section:number,cars:Car[],chain:Output[],draft:number|null,selected:number,trigger:number,moving:boolean,pop:number,hit:number,dynamo:number|null,terminal:boolean){
    sky(t,road,dawn,section)
    c.save()
    c.translate(0,Math.sin(t*32)*(moving?1:0)+Math.sin(t*68)*hit*3)
    if(!moving && !terminal && cars.length<5){
      for(let i=cars.length+1;i<=5;i++){
        const x=axle[i]!,next=i===cars.length+1&&draft===null
        c.globalAlpha=next?.92:.28
        box(x-49,204,98,53,'#112a40ab',5);c.strokeStyle=next?'#ffdc98':'#bedeef';c.setLineDash([5,4]);c.lineWidth=1.5;c.strokeRect(x-47,206,94,49);c.setLineDash([])
        if(next)label('待装车',x,231,16,'#fff1cc');else label('＋',x,230,21,'#cae4ea')
      }
      c.globalAlpha=1
    }
    engine(t,road)
    cars.forEach((car,i)=>{
      c.save(); if(i===draft)c.translate(0,-pop*9)
      carriage(axle[i+1]!,car,chain[i+1]!,selected===i,draft===i&&!moving,t,road); c.restore()
    })
    chain.forEach((v,i)=>{
      const x=axle[i]!,color=v.light?blue:heat, active=trigger>=i&&trigger<i+1
      if(active){halo(x,202,88,color+'99');for(let j=0;j<11;j++){const p=trigger-i;dot(x+Math.cos(j*2.4)*(12+p*53),208-(j%4+1)*20*p,2.2*(1-p),color)}}
      box(x-41,122,82,31,active?color:ink,16);c.strokeStyle=color;c.lineWidth=1.5;c.beginPath();c.roundRect(x-40,123,80,29,16);c.stroke()
      label(`${v.light?'光':'热'} +${v.units}`,x,138,17,active?ink:color)
      if(i-1===dynamo){
        halo(x-30,177,25,'#fff09880');dot(x-30,177,15,ink)
        path(gold,x-31,165,x-39,180,x-31,180,x-33,190,x-21,174,x-29,174,x-25,165)
      }
      if(i>0){const x0=axle[i-1]!+42, x1=x-42;box(x0,136,x1-x0,3,ink);path(ink,x1-5,132,x1+1,137,x1-5,143);if(cars[i-1]==='P'||cars[i-1]==='E')dot(x0+(x1-x0)*(t*1.4%1),137,3,chain[i-1]!.light?blue:heat)}
    })
    c.restore()
    c.globalAlpha=.65*(1-dawn)
    for(const s of snow)dot((s.x+t*15+road*.75)%800,(s.y+t*(15+s.r*14))%296,s.r,'#ecfafc')
    c.globalAlpha=1
    if(hit>0) {c.globalAlpha=hit*.26;box(0,0,800,310,'#ff482a');c.globalAlpha=1}
  }
}
