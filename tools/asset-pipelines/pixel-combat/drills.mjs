// Frame numbers include hit-stop. No input below depends on the result of a previous step.
export const drills = [
  {name:'稳击', at:66, commands:{45:'strike'}},
  {name:'暴露末步', at:96, commands:{75:'strike'}},
  {name:'迎击', at:164, commands:{142:'strike'}},
  {name:'撤招', at:56, commands:{45:'strike',56:'dodge'}},
  {name:'迟撤', at:66, commands:{45:'strike',57:'dodge'}},
  {name:'连按', at:90, commands:{45:'strike',68:'dodge',69:'swap',81:'strike'}},
]
export function drillInput(drill,frame) {
  return {move:frame<=44?1:0,command:drill.commands[frame]}
}

const keys={strike:'J',dodge:'K',swap:'L'}
const labels={queue:'按下',replace:'覆盖',expire:'过期',start:'起手',cancel:'撤招',interrupt:'打断'}
const signals={dent:'裂甲',break:'破甲',cut:'刺入',guard:'弹开',miss:'挥空',hurt:'受击',floor:'砸空',evade:'闪过',win:'胜',lost:'败'}
export function commandLabel(frame,event,command) {
  return `${frame} ${labels[event]}${keys[command]}`
}
export function signalLabel(frame,signal,point) {
  return `${frame} ${signals[signal]}${point?' '+point.map(Math.round).join(','):''}`
}
