import { runOperationMargin, type OperationMarginOptions } from '@game-kit/sim-tools';
import { launch, fly, altitude, rings, STEP, LIMIT, DESTINATION, REACH, project, type Flight, type Command } from './src/core/flight';
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const home = 'test-results/field-trial-01/sky-post/' + process.argv[2];
function save(name:string, data:unknown) { writeFileSync(`${home}-${name}.json`,JSON.stringify(data,null,2)); }
interface View { y:number; vy:number; held:boolean; target:number }
function view(s:Flight):View{
  const ring = rings[s.next];
  return { y:s.y, vy:s.vy, held:s.held, target:ring && ring[0]-s.distance/10<630?altitude(s.next,s.tick):290 };
}
function steer(v:View){return v.y+.26*v.vy>v.target;}
function measure(delay:number,interval:number,mistakeAfter:number){
  const ops:OperationMarginOptions<Flight,View,boolean>={
    seed:1,policySeed:481,stepMs:STEP,deadlineMs:STEP*LIMIT,maxStepsPerRun:LIMIT,
    createInitialState:launch,applyAction:fly,isTerminal:s=>s.phase!=='flight',won:s=>s.phase==='delivered',
    failureReason:s=>`日落，差 ${(10*(DESTINATION-s.feathers*REACH)-s.distance)/100} 米`,observe:view,
    policy:{id:'pitch',cues:['可见的下一环中心','飞机纵向位置及俯仰','按压状态'],decideAction:steer},
    idleAction:v=>v.held, mistake:(v,a,i)=>i>=mistakeAfter&&v.held!==a?v.held:null,
    canAdjust:(v,a)=>v.held!==a,humanized:{delaySteps:delay,minActionIntervalSteps:interval},
    calibrationSource:null,assumptions:'二值输入，按压点无需位移。延迟后按最小间距重新采样，间隔内维持上次按压状态。取画面中位置、俯仰的精确对应值，预测 260 毫秒后高度与下一环当前中心相比，低则按、高则松。单次失误为漏掉一次反向操作。非真人校准。',
  };
  return runOperationMargin(ops);
}
function replay(inputs:boolean[]){
  let s=launch();
  const passes:unknown[]=[], actions:Command[]=[];
  for(const held of inputs){
    const kind=held?'hold':'release';
    if(actions.at(-1)?.kind===kind)actions.at(-1)!.ticks++;else actions.push({kind,ticks:1});
    s=fly(s,held);
    if(s.passTick===s.tick) passes.push({gate:s.next,ms:s.tick*STEP,offset:Math.round(s.y-altitude(s.next-1,s.tick)),pass:s.last});
    if(s.phase!=='flight')break;
  }
  return {s,actions,passes};
}
const runs=[];
for(const [delay,interval] of [[6,6],[9,8],[12,10],[16,12],[20,15],[1,6],[1,9],[1,12],[1,15],[1,18],[1,21],[1,24],[1,27],[1,30]] as const){
  const report=measure(delay,interval,80);
  const summary = {delay:delay*STEP,interval:interval*STEP,results:[] as object[]};
  for(const mode of ['ideal','constrained','recovery','bypass'] as const){
    const run=report[mode];
    const {s,actions,passes}=replay(run.trajectory.map(a=>a.action));
    assert.equal(run.elapsedMs,s.tick*STEP);assert.equal(run.won,s.phase==='delivered');
    if(mode==='ideal')assert(run.won);
    if(mode==='bypass')assert(!run.won);
    let oldest=0;
    for(const f of run.trajectory)if(f.decidedAtStep!==null)oldest=Math.max(oldest,f.stepIndex-f.decidedAtStep);
    summary.results.push({mode,won:run.won,elapsed:run.elapsedMs,margin:run.marginMs,distance:s.distance/10,hits:s.hits,eyes:s.eyes,feathers:s.feathers,changes:actions.length-1,error:run.mistakeStep,adjust:run.firstAdjustment?.stepIndex,oldestMs:oldest*STEP});
    if(delay===6){
      let cursor=launch();
      for(const { action } of run.trajectory){
        let predicted=cursor,step=0;
        project(cursor,action,(dx,y)=>{
          const targetStep=step===0?12:step+4;
          for(;step<targetStep;step++)predicted=fly(predicted,action);
          assert.equal(y,predicted.y);assert.equal(dx,(predicted.distance-cursor.distance)/10);
        });
        cursor=fly(cursor,action);
      }
      save(mode,{run,passes,actions,final:s});
      if(mode==='constrained'&&run.won) save('plan',{protocolVersion:1,scenario:'dusk',seed:1,maxSteps:actions.length+1,steps:actions.map(action=>({action}))});
    }
  }
  if(delay===6)save('margin',report);
  runs.push(summary); console.log(summary.delay,summary.interval,summary.results.map((r:any)=>`${r.mode} ${r.won} ${r.margin}ms ${r.hits}/${r.eyes} ${r.distance}`));
}
const rhythms=[];
for(let period=12;period<=200;period+=2)for(const fraction of [.4,.45,.475,.5,.55,.6]){
  const {s}=replay(Array.from({length:LIMIT},(_,i)=>i%period<Math.round(period*fraction)));
  rhythms.push({periodMs:period*STEP,fraction,distance:s.distance/10,hits:s.hits,eyes:s.eyes,phase:s.phase});
}
const always=replay(Array<boolean>(LIMIT).fill(true)).s; assert.equal(always.phase,'night');
console.log('rhythm wins',rhythms.filter(r=>r.phase==='delivered').length,'of',rhythms.length);
save('comparison',{runs,rhythms,always});
// Keep the first build's complete time series identical across revisions, including 20 ms idle ticks to the deadline.
const fixed=[];
for(const label of ['constrained','recovery'] as const){
  const original=JSON.parse(readFileSync('test-results/field-trial-01/sky-post/V1-'+label+'.json','utf8')) as {actions:Command[]};
  const inputs=original.actions.flatMap(a=>Array<boolean>(a.ticks).fill(a.kind==='hold'));
  const baseline=inputs.concat(Array<boolean>(LIMIT-inputs.length).fill(false));
  fixed.push({label,baseline:replay(baseline),shifts:baseline.flatMap((held,i)=>{
    if(i===0||baseline[i-1]===held)return [];
    return [-6,-3,3,6].map(offset=>{
      const copy=baseline.slice();
      copy.fill(offset>0?!held:held,Math.min(i,i+offset),Math.max(i,i+offset));
      const {s}=replay(copy);
      return {atMs:i*STEP,offsetMs:offset*STEP,hits:s.hits,eyes:s.eyes,distance:s.distance/10,phase:s.phase,tick:s.tick};
    });
  })});
}
save('fixed',fixed);
console.log('fixed timing wins',fixed.map(f=>[f.label,f.baseline.s.phase,f.shifts.filter(r=>r.phase==='delivered').length,f.shifts.length]));
