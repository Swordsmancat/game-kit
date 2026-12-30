import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'

// Sample the very same articulated drawing functions the live viewer uses.
const out=resolve(process.argv[2])
const {outputFiles}=await build({stdin:{contents:`export {drawHero} from './hero.mjs'; export {duration} from './src/core/battle.ts'`,resolveDir:import.meta.dirname},bundle:true,globalName:'rig',write:false})
const browser=await chromium.launch({channel:'msedge'})
try {
  const page=await browser.newPage()
  await page.addScriptTag({content:outputFiles[0].text})
  const samples=await page.evaluate(()=>{
    const results=[], w=272,h=176,x=128,y=160
    for(const [action,initial] of [['run','hammer'],['strike','hammer'],['dodge','hammer'],['swap','hammer'],['strike','sword'],['hurt','sword'],['dead','sword']]) {
      const n=rig.duration[action==='strike'?initial:action]
      const canvas=document.createElement('canvas');canvas.width=w*n;canvas.height=h
      const p=canvas.getContext('2d'),frames=[],events=[],geometry=[]
      const ms=i=>Math.floor(i*1000/60)
      for(let i=0;i<n;i++){
        const t=(i+1)/n, weapon=action==='swap' && t>=.5?'sword':initial
        p.save();p.translate(w*i,0)
        const {head,feet,grip,tip}=rig.drawHero(p,{action,t,time:(i+1)/60,x,y,weapon})
        p.restore()
        const points={head:head.map(Math.round),heel:[Math.round(feet[0][0]),Math.round(feet[0][1])-2],grip:grip.map(Math.round),tip:tip.map(Math.round)}
        frames.push({points,rect:[w*i,0,w,h],startMs:ms(i),durationMs:ms(i+1)-ms(i)})
        if(action==='strike' && t===.55)events.push({name:'contact',timeMs:ms(i),index:i})
      }
      for(const weapon of ['hammer','sword']){
        const slots=frames.map((_,i)=>i).filter(i=>(action==='swap' && (i+1)>=n/2?'sword':initial)===weapon)
        if(slots.length)geometry.push({points:['grip','tip'],lengthPx:weapon==='hammer'?46:59,tolerancePx:1.5,slots})
      }
      if(action!=='run' && action!=='dead')geometry.push({points:['heel'],at:[x-14,y-2]})
      const name=action+'-'+initial
      const move={action:name,direction:'right',sheet:name+'.png',loop:action==='run',durationMs:ms(n),frames,events}
      results.push({move,geometry,image:canvas.toDataURL().split(',')[1]})
    }
    return results
  })
  await mkdir(out,{recursive:true})
  const plan={tickHz:60,points:['heel','head','grip','tip'],moves:{},edges:[]}
  const hash=createHash('sha256'), moves=[]
  for(const {move,geometry,image} of samples){
    const png=Buffer.from(image,'base64');hash.update(png);moves.push(move)
    await writeFile(resolve(out,move.sheet),png)
    const eventTicks=move.events.length?{contact:move.action==='strike-hammer'?21:10}:{}
    plan.moves[move.action]={geometry,eventTicks}
  }
  const edge=(a,b,exits)=>plan.edges.push({from:moves[a].action,to:moves[b].action,exits})
  edge(0,1,'*');edge(1,2,Array.from({length:11},(_,i)=>i));edge(1,3,[39]);edge(3,4,[21]);edge(4,5,'*');edge(4,6,'*')
  const revision=hash.update(JSON.stringify(moves)).digest('hex')
  await writeFile(resolve(out,'moves.json'),JSON.stringify({revision,moves}))
  await writeFile(resolve(out,'rules.json'),JSON.stringify({...plan,revision},null,2))
  console.log(out,revision)
} finally {await browser.close()}
