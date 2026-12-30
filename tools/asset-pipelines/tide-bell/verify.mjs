import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { encounter, exhibition, step } from './src/core/battle.ts'

const out=resolve(import.meta.dirname,'../../../test-results/sprite-forge/tide-bell')
function play(controller){
  const state=encounter(),inputs=[],events=[]
  for(let frame=0;frame<1600&&!state.result;frame++){
    const input=controller(state,frame)
    if(input.command||input.move)inputs.push({frame,...input})
    const previous=state.tick
    step(state,input)
    if(previous!==state.tick && state.tick===state.at)events.push({frame,tick:state.tick,signal:state.signal,x:state.x,hp:state.hp,armor:state.armor,heart:state.heart})
  }
  return {events,inputs,state}
}
const win=play(exhibition), lost=play(()=>({move:1}))
assert.equal(win.state.result,'win');assert.equal(win.state.hp,3)
assert.equal(lost.state.result,'lost')
assert.deepEqual(win.events.filter(e=>['break','win'].includes(e.signal)).map(e=>e.signal),['break','win'])
assert.ok(win.events.some(e=>e.signal==='evade'&&!e.armor))
const byFrame=new Map(win.inputs.map(({frame,...input})=>[frame,input]))
assert.deepEqual(play((_,frame)=>byFrame.get(frame)??{move:0}),win)
let skipped=false
const recovery=play(s=>{
  const input=exhibition(s)
  if(!skipped && input.command==='dodge'){skipped=true;return {move:0}}
  if(skipped && s.hp===3)return {move:0}
  return input
})
assert.equal(recovery.state.hp,2);assert.equal(recovery.state.result,'win')
const fail=play((s,i)=>({move:1,command:i===0?'strike':i===95?'swap':i===118?'strike':undefined}))
assert.deepEqual(fail.events.slice(0,2).map(e=>e.signal),['miss','guard'])
const interrupted=play((s,i)=>({move:1,command:i===lost.events[0].frame-9?'strike':undefined}))
assert.equal(interrupted.events[0].signal,'hurt');assert.equal(interrupted.state.armor,2)
const cancel=play((s,i)=>({move:1,command:i===50?'strike':i===55?'dodge':undefined}))
assert.equal(cancel.state.armor,2)
const record={hz:60,win,lost,recovery,wrongWeapon:fail.events,interrupted:interrupted.events,cancel:cancel.events}
console.log('Legal win, loss, recovery, cancel, interrupt, whiff and guard',win.events)
await writeFile(`${out}/inputs.json`,JSON.stringify(record,null,2))
const browser=await chromium.launch({channel:'msedge'})
try {
  const page=await browser.newPage({viewport:{width:1280,height:848}}), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.clock.install({time:new Date('2026-01-01T00:00:00Z')})
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await page.goto(pathToFileURL(`${out}/index.html`).href)
  await page.evaluate(()=>document.fonts.ready)
  const canvas=page.locator('canvas')
  const tick=async(ms=50)=>{await page.clock.fastForward(ms);assert.deepEqual(errors,[]);return canvas.getAttribute('data-status')}
  for(let i=0;i<20 && !(await tick(20));i++);
  assert.ok(await page.evaluate(()=>document.fonts.check('12px bell')))
  const frame=async name=>{
    const data=await canvas.evaluate(c=>c.toDataURL().split(',')[1]);await writeFile(`${out}/${name}.png`,Buffer.from(data,'base64'));return data
  }
  await frame('idle')
  const seen=new Set(), status=[]
  const key=async code=>{await page.keyboard.press(code);return tick(20)}
  const save=process.argv.includes('--frames')
  if(save)await mkdir(`${out}/frames`,{recursive:true})
  for(let i=0;i<450;i++){
    const value=await tick(), [mode,hero,weapon,boss,armor,heart,hp,result,event]=value.split(' ')
    if(value!==status.at(-1))status.push(value)
    if(save)await frame(`frames/${String(i).padStart(4,'0')}`)
    for(const name of [boss==='windup'&&`windup-${armor}`,hero==='swap'&&'swap',boss==='break'&&'break',hero==='strike'&&event==='cut'&&'cut',event==='evade'&&'evade']){
      if(!name||seen.has(name))continue
      seen.add(name);await frame(name)
      if(name==='break'){
        await key('Space');const paused=await frame('paused'), position=await canvas.getAttribute('data-frame')
        for(const [k,feature] of [['f','fx'],['g','depth'],['h','lighting']]){
          await key(k);const off=await frame('without-'+feature);assert.notEqual(off,paused)
          await key(k);assert.equal(await frame('restored'),paused);assert.equal(await canvas.getAttribute('data-frame'),position)
        }
        await key('Space')
      }
    }
    if(result==='win'){
      for(let j=0;j<32;j++){await tick();if(save)await frame(`frames/${String(i+j+1).padStart(4,'0')}`)}
      await frame('victory');break
    }
  }
  assert.match(status.at(-1),/ win /);assert.ok(seen.has('evade')&&seen.has('swap')&&seen.has('break'))
  await key('r');await page.keyboard.down('d')
  let manual
  for(let i=0;i<240;i++){manual=await tick(100);if(manual.includes(' lost '))break}
  await page.keyboard.up('d');assert.match(manual,/ lost /)
  for(let i=0;i<14;i++)await tick(100)
  await frame('defeat')
  await page.setViewportSize({width:375,height:680})
  await page.locator('canvas[height="664"]').waitFor({state:'attached'})
  await tick()
  const r=await canvas.boundingBox();assert.ok(r.width===375 && r.height>=389)
  await page.mouse.click(r.x+r.width*530/640,r.y+r.height*474/664)
  assert.match(await tick(),/挑战 idle hammer idle 2 5 3/)
  await key('Space');const before=Number(await canvas.getAttribute('data-frame'));await key('Period')
  assert.equal(Number(await canvas.getAttribute('data-frame')),before+1)
  assert.match(await key('Enter'),/演示/)
  await page.screenshot({path:`${out}/narrow.png`})
  // Replay through keyboard events as a player. No page state injection or alternate clock in the game.
  await page.setViewportSize({width:1280,height:848})
  await page.locator('canvas[height="424"]').waitFor({state:'attached'})
  await tick()
  await page.keyboard.press('r')
  let moving=false, result
  for(let frame=0;frame<=win.events.at(-1).frame;frame++){
    const input=byFrame.get(frame)
    if(!!input?.move!==moving){
      moving=!moving
      if(moving)await page.keyboard.down('d');else await page.keyboard.up('d')
    }
    if(input?.command)await page.keyboard.press({strike:'j',swap:'l',dodge:'k'}[input.command])
    const clock=i=>Math.ceil(i*1000/60)
    await page.clock.fastForward(clock(frame+1)-clock(frame))
  }
  if(moving)await page.keyboard.up('d')
  result=await tick(35)
  assert.match(result,/挑战 .* 0 0 3 win/)
  await frame('challenge-win')
  await page.goto(pathToFileURL(`${out}/joins/index.html`).href)
  await tick()
  await page.locator('#edge').selectOption('3')
  await page.locator('#join').evaluate(el=>el.click())
  await page.locator('#points').evaluate(el=>el.click())
  await tick()
  assert.match(await page.locator('#info').textContent(),/帧通过/)
  await page.setViewportSize({width:1120,height:840});await tick()
  await page.screenshot({path:`${out}/review.png`})
  await writeFile(`${out}/browser.json`,JSON.stringify({browser:browser.version(),seen:[...seen],status,manual,result,errors},null,2))
  console.log('Edge passed',browser.version(),[...seen],manual)
} finally {await browser.close()}
