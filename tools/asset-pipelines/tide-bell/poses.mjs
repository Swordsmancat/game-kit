import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'

// Sample the very same articulated drawing functions the live viewer uses.
const out=resolve(process.argv[2])
const {outputFiles}=await build({stdin:{contents:`export {drawHero} from './hero.mjs'; export {encounter, heroDuration, heroProgress, strikeTiming} from './src/core/battle.ts'`,resolveDir:import.meta.dirname},bundle:true,globalName:'rig',write:false})
const browser=await chromium.launch({channel:'msedge'})
try {
  const page=await browser.newPage()
  await page.addScriptTag({content:outputFiles[0].text})
  const samples=await page.evaluate(()=>{
    const results=[], w=272,h=176,x=128,y=160
    for(const [action,initial,variant] of [['run','hammer'],['strike','hammer'],['dodge','hammer'],['swap','hammer'],['strike','sword'],['hurt','sword'],['dead','sword'],['strike','hammer','recovery'],['strike','hammer','late']]) {
      const s=rig.encounter(variant)
      s.hero=action;s.weapon=initial
      const n=rig.heroDuration(s)
      const canvas=document.createElement('canvas');canvas.width=w*n;canvas.height=h
      const p=canvas.getContext('2d'),frames=[],events=[],geometry=[]
      const ms=i=>Math.floor(i*1000/60)
      for(let i=0;i<n;i++){
        s.age=i+1
        const t=rig.heroProgress(s), weapon=action==='swap' && t>=.5?'sword':initial
        p.save();p.translate(w*i,0)
        const {head,feet,grip,tip}=rig.drawHero(p,{action,t,time:(i+1)/60,x,y,weapon})
        p.restore()
        const points={head:head.map(Math.round),heel:[Math.round(feet[0][0]),Math.round(feet[0][1])-2],grip:grip.map(Math.round),tip:tip.map(Math.round)}
        frames.push({points,rect:[w*i,0,w,h],startMs:ms(i),durationMs:ms(i+1)-ms(i)})
        if(action==='strike' && s.age===rig.strikeTiming(s).contact)events.push({name:'contact',timeMs:ms(i),index:i})
      }
      for(const weapon of ['hammer','sword']){
        const slots=frames.map((_,i)=>i).filter(i=>(action==='swap' && (i+1)>=n/2?'sword':initial)===weapon)
        if(slots.length)geometry.push({points:['grip','tip'],lengthPx:weapon==='hammer'?46:59,tolerancePx:1.5,slots})
      }
      if(action!=='run' && action!=='dead')geometry.push({points:['heel'],at:[x-14,y-2]})
      const name=action+'-'+initial+(variant?'-'+variant:'')
      const move={action:name,direction:'right',sheet:name+'.png',loop:action==='run',durationMs:ms(n),frames,events}
      const timing=action==='strike'?rig.strikeTiming(s):null
      results.push({move,geometry,timing,image:canvas.toDataURL().split(',')[1]})
    }
    return results
  })
  await mkdir(out,{recursive:true})
  const plan={tickHz:60,points:['heel','head','grip','tip'],moves:{},edges:[]}
  const hash=createHash('sha256'), moves=[]
  for(const {move,geometry,timing,image} of samples){
    const png=Buffer.from(image,'base64');hash.update(png);moves.push(move)
    await writeFile(resolve(out,move.sheet),png)
    const eventTicks=timing?{contact:timing.contact-1}:{}
    plan.moves[move.action]={geometry,eventTicks}
  }
  const edge=(a,b,exits)=>plan.edges.push({from:moves[a].action,to:moves[b].action,exits})
  edge(0,1,'*')
  for(const i of [1,7,8]){
    edge(i,2,Array.from({length:samples[i].timing.cancelThrough},(_,slot)=>slot))
    edge(i,3,[moves[i].frames.length-1])
  }
  edge(3,4,[moves[3].frames.length-1]);edge(4,5,'*');edge(4,6,'*')
  const revision=hash.update(JSON.stringify(moves)).digest('hex')
  await writeFile(resolve(out,'moves.json'),JSON.stringify({revision,moves}))
  await writeFile(resolve(out,'rules.json'),JSON.stringify({...plan,revision},null,2))
  console.log(out,revision)
} finally {await browser.close()}
