import { beastDuration, exposed, hammers } from './src/core/battle.ts'
import { layer } from './quay.mjs'

const ink='#19152d', gold='#ffd18b', ivory='#fff1c8', aqua='#9ff9e1', dim='#a7a1b8'
function text(p,x,y,value,color=ivory,scale=1,align='center') {
  p.save();p.font='12px bell';p.textAlign=align;p.textBaseline='middle';p.translate(x,y);p.scale(scale,scale)
  p.fillStyle=ink;p.fillText(value,0,1);p.fillStyle=color;p.fillText(value,0,0);p.restore()
}
// The four-pixel corners and the one-pixel edge tiles are never scaled.
function trim(fill,edge,shadow) {
  const tile=layer(9,9)
  for(let y=0;y<9;y++) {
    const x=[3,2,1,0,0,0,1,2,3][y]
    tile.fillStyle=y>4?shadow:edge;tile.fillRect(x,y,9-2*x,1)
    if(y && y<8){tile.fillStyle=fill;tile.fillRect(x+1,y,7-2*x,1)}
  }
  return tile.canvas
}
const plain=trim('#25223d','#66516a','#110f20'),on=trim('#43304a','#e5a35d','#92524a'),down=trim('#1b424e','#89e0c6','#367774')
function plate(p,x,y,w,h,tile) {
  const xx=[x,x+4,x+w-4], yy=[y,y+4,y+h-4], ww=[4,w-8,4],hh=[4,h-8,4]
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)p.drawImage(tile,[0,4,5][i],[0,4,5][j],i===1?1:4,j===1?1:4,xx[i],yy[j],ww[i],hh[j])
}
function gem(p,x,y,r,lit,color) {
  for(let j=-r;j<=r;j++){
    const d=r-Math.abs(j);p.fillStyle=ink;p.fillRect(x-d-1,y+j,2*d+3,1)
    p.fillStyle=lit?j<0?color:'#be5946':'#4b3c58';p.fillRect(x-d,y+j,2*d+1,1)
  }
  if(lit){p.fillStyle=ivory;p.fillRect(x-1,y-2,2,2)}
}
function weapon(p,x,y,hammer) {
  const rows=hammer?['   oo   ','  oggo  ',' oggggo ','oggoggo ',' oo bo  ','   bo   ','  bo    ',' bo     ','oo      ']:['      cg','     cg ','    cg  ','   cg   ','g cg    ',' gc     ',' gg     ','b  g    ']
  for(const [j,row] of rows.entries())for(let i=0;i<row.length;i++) {
    if(row[i]===' ')continue
    p.fillStyle=({o:'#af6540',c:aqua,g:ivory,b:'#d4884a'})[row[i]];p.fillRect(x+2*i,y+2*j,2,2)
  }
}
const row1=[['KeyA','A  后移'],['KeyD','D  前进'],['KeyJ','J  出手'],['KeyK','K  闪避'],['KeyL','L  换武'],['KeyR','R  重战']]
const row2=[['Enter','回车  演示'],['Space','空格  暂停'],['Period','.  单步'],['KeyF','F  特效'],['KeyG','G  分层'],['KeyH','H  光照']]
const controls=row1.concat(row2)
export function button(x,y,compact){
  if(y<360||x<8||x>=632)return null
  const columns=compact?3:6
  const index=Math.floor((y-360)/(compact?76:32))*columns+Math.floor((x-8)*columns/624)
  return controls[index]?.[0]
}
function hint(s,auto,enemy){
  if(s.result)return auto?'按 R 亲自挑战':'按 R 再战   回车看演示'
  if(s.tick-s.at<25){
    const label={guard:s.armor?'剑锋被弹开，换锤破甲':'锤头太宽，换剑刺入',miss:'挥空，靠近并等它收招',break:'前甲崩裂，换剑刺入炉心',evade:s.armor?'闪过重砸':'闪过突刺',hurt:'被击退，等它收招',dent:'护甲开裂，准备后撤',cut:'炉心受创'}[s.signal]
    if(label)return label
  }
  if(s.boss==='windup'||s.boss==='slam'&&s.phase<beastDuration(s)/2)return s.armor?'举拳重砸   红线快满时闪避':'突刺更远   红线快满时闪避'
  if(!s.armor && s.weapon==='hammer')return '按 L 换剑，趁收招刺入炉心'
  if(s.armor && s.weapon==='sword')return '按 L 换锤，击碎前甲'
  if(s.x<266)return `按住 D 靠近${enemy}`
  if(!exposed(s))return `等${enemy}收招`
  return s.armor?'按 J 重锤破甲':'按 J 快剑破心'
}
export function hud(p,s,mode,pressed,cache){
  const kiln=mode.scene==='kiln', enemy=kiln?'瓷蛛':'钟兽'
  const compact=p.canvas.height>424
  const note=mode.paused?`暂停  ${s.tick} 帧${mode.scene?'   N 下一次交手':''}` : mode.auto?'自动演示   按 R 挑战':kiln?'雪 窑 裂 瓷':'潮 钟 断 甲'
  const message=compact&&mode.paused?note:hint(s,mode.auto,enemy)
  const review=mode.drill||mode.scene&&!mode.auto&&mode.paused
  const history=review?mode.history.join('   '):''
  const warning=s.boss==='windup', banner=s.tick-s.at>45?s.result:null
  // Only the separate HUD texture can retain pixels. The original canvas repaints the world underneath.
  if(cache){
    let buttons=0
    if(pressed.size)for(let i=0;i<controls.length;i++)if(pressed.has(controls[i][0]))buttons|=1<<i
    if(cache.message===message&&cache.note===note&&cache.warning===warning&&cache.banner===banner&&
      cache.hammer===s.hammer&&cache.drill===mode.drill&&cache.history===history&&(!review||cache.frame===s.frame)&&
      cache.weapon===s.weapon&&cache.hp===s.hp&&cache.armor===s.armor&&cache.heart===s.heart&&
      cache.buttons===buttons&&cache.auto===mode.auto&&cache.fx===mode.fx&&cache.depth===mode.depth&&cache.light===mode.light)return false
    cache.message=message;cache.note=note;cache.warning=warning;cache.banner=banner
    cache.hammer=s.hammer;cache.drill=mode.drill;cache.history=history;cache.frame=s.frame
    cache.weapon=s.weapon;cache.hp=s.hp;cache.armor=s.armor;cache.heart=s.heart
    cache.buttons=buttons;cache.auto=mode.auto;cache.fx=mode.fx;cache.depth=mode.depth;cache.light=mode.light
    p.clearRect(0,0,640,p.canvas.height)
    p.fillStyle='#17142bc9';p.fillRect(0,318,640,42)
  }
  if(mode.scene){
    const timing=hammers[s.hammer]
    const variant={original:'原锤',recovery:'延收',late:'迟落'}[s.hammer]
    plate(p,122,9,114,28,s.hammer==='original'?plain:on)
    text(p,179,23,`T ${variant} ${timing.length}/${timing.contact}`,gold)
    plate(p,240,9,126,28,plain)
    text(p,303,23,kiln?'雪窑  M 去潮钟':'潮钟  M 去雪窑',aqua)
    plate(p,370,9,92,28,mode.drill?on:plain)
    text(p,416,23,`Y ${mode.drill?.name??'同招对比'}`,gold)
    if(review){
      const phase=s.hero==='strike'?`出招 ${s.age} 步`:s.hero==='hurt'?'受击':s.hero==='dodge'?'闪避':'待招'
      plate(p,18,42,604,38,plain)
      text(p,320,53,`输入帧 ${s.frame}   战斗步 ${s.tick}   ${phase}   顿帧 ${s.freeze}    ${mode.drill?'T 换锤   Shift+Y 重放':'Y 同招对比'}`,aqua)
      text(p,320,69,history||'按 J 出手   K 闪避   L 换武   句点单步',ivory)
    }
  }
  plate(p,10,9,108,28,plain); weapon(p,16,14,s.weapon==='hammer')
  text(p,48,23,s.weapon==='hammer'?'重锤':'快剑',gold)
  for(let i=0;i<3;i++)gem(p,73+i*16,23,5,i<s.hp,'#ff8871')
  plate(p,466,9,164,28,plain);text(p,475,23,`${kiln?'瓷蛛':'潮钟'} · ${s.armor?'前甲':'炉心'}`,s.armor?gold:aqua,1,'left')
  const n=s.armor?2:5
  for(let i=0;i<n;i++)gem(p,616-(n-1-i)*13,23,5,i<(s.armor||s.heart),s.armor?gold:aqua)
  if(compact)text(p,320,339,message,ivory,2)
  else {
    text(p,320,328,message,warning?gold:ivory)
    text(p,320,346,note,aqua)
  }
  if(banner)text(p,320,85,banner==='win'?(kiln?'窑 火 已 息':'钟 声 已 息'):(kiln?'埋 入 风 雪':'沉 入 潮 底'),ivory,2)
  p.fillStyle='#15132a';p.fillRect(0,360,640,p.canvas.height-360)
  const active={Enter:mode.auto,Space:mode.paused,KeyF:mode.fx,KeyG:mode.depth,KeyH:mode.light}
  const columns=compact?3:6,w=624/columns,h=compact?76:32
  for(const [i,[code,label]] of controls.entries()){
    const x=8+i%columns*w,y=360+Math.floor(i/columns)*h
    const flash=pressed.has(code),selected=active[code]
    plate(p,x,y+2,w-4,h-4,flash?down:selected?on:plain)
    const title=code==='Space'&&mode.paused?'空格  继续':code==='KeyJ'?(s.weapon==='hammer'?'J  锤击':'J  剑斩'):label
    text(p,x+w/2-2,y+h/2,title,flash?aqua:selected?gold:i<6?ivory:dim,compact?2:1)
  }
  return true
}
