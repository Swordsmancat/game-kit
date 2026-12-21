import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { start, legal, step, supply, line } from './src/core/line.ts'

const version = process.argv[2]
const dir=`test-results/field-trial-01/night-line/${version}-`
function save(name,data) { writeFileSync(dir+name+'.json',JSON.stringify(data,null,2)+'\n') }
function cli(name,argv) {
  const result=JSON.parse(execFileSync(process.execPath,['scripts/game-kit.mjs',...argv],{encoding:'utf8'}))
  save(name,result)
  return result
}
function permutations(word){
  if(word.length<=1)return [word]
  return [...new Set(word)].flatMap(c=>permutations(word.replace(c,'')).map(s=>c+s))
}
function simulate(picks,mode,turn=-1){
  let s=start()
  const trace=[],actions=[]
  function act(action){
    assert.ok(legal(s,action))
    s=step(s,action);actions.push(action)
  }
  for (const [idx,car] of [...picks].entries()) {
    if(s.status!=='station')break
    const stop=line[idx],slot=stop.offer.indexOf(car)
    assert.ok(slot>=0)
    act({kind:'fit',slot})
    const before=s.cars.join(''),without=supply(s.cars,stop)
    const orders=permutations(before).map(word=>({word,...supply([...word],stop)})).sort((a,b)=>a.damage-b.damage)
    const canSwap=mode==='optimize'||(mode==='recover'&&idx>1)
    let word=canSwap?orders[0].word:before, target=null, loss=canSwap?orders[0].damage:without.damage
    if(turn===idx){
      for(const order of orders){
        if(!canSwap&&order.word!==before)continue
        for(const [i,v] of order.chain.entries()){
          if(!i||v.light)continue
          const test=supply([...order.word],stop,i-1)
          if(test.damage<loss){loss=test.damage;word=order.word;target=i-1}
        }
      }
    }
    for(let a=0;a<word.length;a++)if(s.cars[a]!==word[a])act({kind:'swap',a,b:s.cars.indexOf(word[a],a+1)})
    assert.equal(s.cars.join(''),word)
    if(target!==null)act({kind:'generate',target})
    const supplyNow=supply(s.cars,stop,s.dynamo)
    assert.equal(supplyNow.damage,loss)
    act({kind:'depart'})
    trace.push({idx,before,without:without.damage,word,...supplyNow,hull:s.hull,status:s.status,arrangements:orders.length,best:orders[0].damage,worst:orders.at(-1).damage})
  }
  assert.deepEqual(step(s,{kind:'restart'}),start())
  return {picks,mode,turn,trace,actions,final:s}
}
const selections=line.reduce((words,stop)=>words.flatMap(word=>stop.offer.map(c=>word+c)),[''])
const runs=selections.flatMap(picks=>['optimize','append','recover'].map(mode=>simulate(picks,mode)))
const summary={}
for(const mode of ['optimize','append','recover']){
  const subset=runs.filter(r=>r.mode===mode),wins=subset.filter(r=>r.final.status==='dawn')
  summary[mode]={count:subset.length,wins:wins.length,peak:Math.max(...subset.map(r=>r.final.hull)),first:[...new Set(wins.map(r=>r.picks[0]))],routes:wins.map(r=>r.picks+':'+r.final.hull)}
}
const trials=[['FPELP','optimize'],['LPEPP','optimize'],['LPEPP','recover'],['FPELP','append'],['FEFLP','optimize']].map(([p,m])=>runs.find(r=>r.mode===m&&r.picks===p))
const initial=start();assert(!legal(initial,{kind:'depart'}));assert(!legal(initial,{kind:'swap',a:0,b:1}));assert(!legal(initial,{kind:'fit',slot:2}))
let draft=step(step(initial,{kind:'fit',slot:1}),{kind:'depart'})
draft=step(step(draft,{kind:'fit',slot:0}),{kind:'swap',a:0,b:1})
assert.deepEqual(step(draft,{kind:'fit',slot:1}).cars,['E','L'])
assert(!legal(draft,{kind:'swap',a:0,b:2}))
assert(!legal(trials[0].final,{kind:'fit',slot:0}))
assert(!legal(trials[4].final,{kind:'depart'}))
const emergency=[]
for(const mode of ['append','optimize']){
  const best=selections.map(w=>{
    const candidates=[-1,0,1,2,3,4].map(turn=>simulate(w,mode,turn))
    emergency.push(...candidates)
    return candidates.sort((a,b)=>b.final.hull-a.final.hull)[0]
  })
  const wins=best.filter(r=>r.final.status==='dawn')
  summary[mode+'Dynamo']={count:best.length,wins:wins.length,routes:wins.map(r=>r.picks+':'+r.final.hull)}
}
assert.equal(summary.appendDynamo.wins,0)
const rescue=simulate('FEEPP','optimize',1)
assert.equal(rescue.final.hull,3)
assert.equal(rescue.trace[1].light,7)
const fe=step(step(step(start(),{kind:'fit',slot:0}),{kind:'depart'}),{kind:'fit',slot:1})
const armed=step(fe,{kind:'generate',target:0})
assert.deepEqual(step(armed,{kind:'generate',target:null}),fe)
assert.equal(step(armed,{kind:'swap',a:0,b:1}).dynamo,null)
assert.equal(step(armed,{kind:'fit',slot:0}).dynamo,null)
const consumed=step(step(armed,{kind:'depart'}),{kind:'fit',slot:0})
assert.equal(consumed.hull,6)
assert.equal(consumed.dynamo,null)
assert(!legal(consumed,{kind:'generate',target:0}))
assert(!legal(step(start(),{kind:'fit',slot:1}),{kind:'generate',target:0}))
const wrong=step(step(fe,{kind:'generate',target:1}),{kind:'depart'})
assert.equal(wrong.hull,4)
save('rules',{summary,runs,emergency,rescue,wrong})
console.log(summary,trials.map(t=>[t.picks,t.mode,t.trace.map(s=>`${s.word} ${s.hull}`)]))
for(const [i,trial] of trials.entries())assert.equal(trial.final.status,i<3?'dawn':'lost')
const plan={protocolVersion:1,scenario:'midnight',seed:101,maxSteps:50,steps:[...trials[1].actions.map(action=>({action})),{assert:{path:'status',op:'equals',value:'dawn'}}]}
save('plan',plan)
const execute=cli('execute',['execute','--game','night-line','--plan',dir+'plan.json','--include-repro'])
const verify=cli('playable',['verify','playable','--game','night-line','--record',execute.artifacts.repro])
console.log(verify.data.levels,verify.artifacts)
assert.equal(verify.data.levels[0].status,'verified-win')
const rescuePlan={...plan,steps:[...rescue.actions.map(action=>({action})),{assert:{path:'hull',op:'equals',value:3}}]}
save('rescue-plan',rescuePlan)
const extra=cli('rescue-execute',['execute','--game','night-line','--plan',dir+'rescue-plan.json','--include-repro'])
const replay=cli('rescue-playable',['verify','playable','--game','night-line','--record',extra.artifacts.repro])
assert.equal(replay.data.levels[0].status,'verified-win')
console.log(rescue.trace.map(s=>[s.word,s.hull]),replay.artifacts)
