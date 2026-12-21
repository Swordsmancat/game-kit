import type { GameAdapter } from '@game-kit/plugin-dev-console/pure'
import { legal, line, start, step, supply, type Train, type Action } from '../core/line'

type Event = { kind: Action['kind']; hull: number; cars: string }
export function createNightLineDevAdapter(): GameAdapter<Train, Action, Event, Train> {
  return {
    id: 'night-line', title: '末班列车', gameVersion: '2.0.0', contentVersion: '2.0.0',
    modes: ['headless','replay'], defaultScenario: 'midnight',
    scenarios: [{ id: 'midnight', description: '第一站，无挂车', origin: 'gameplay', defaultSeed: 101, createInitialState: start }],
    playableLevels: [{ id: 'dawn', scenario: 'midnight', origin: 'gameplay', description: '从冻月原穿过五段线路抵达黎明' }],
    actions: [
      { kind: 'fit', description: '试装本站第 0 或 1 节车', example: { kind: 'fit', slot: 0 }, validate: a => a.slot === 0 || a.slot === 1 ? null : 'slot 只能为 0 或 1' },
      { kind: 'swap', description: '互换两节挂车，序号从 0 开始', example: { kind: 'swap', a: 0, b: 1 }, validate: a => Number.isInteger(a.a) && Number.isInteger(a.b) ? null : '车厢序号须为整数' },
      { kind: 'generate', description: '本段将一节车的热转为光，传 null 取消', example: { kind: 'generate', target: 0 }, validate: a => a.target === null || Number.isInteger(a.target) ? null : '请选择车厢或取消' },
      { kind: 'depart', description: '确认编组，驶过本段', example: { kind: 'depart' } },
      { kind: 'restart', description: '从起点重来', example: { kind: 'restart' } },
    ],
    parameters: { version: '1', parameters: [] },
    policies: [{ id: 'left', description: '始终挂左边车厢，不调整', decideAction: s => s.status !== 'station' ? null : s.draft === null ? {kind:'fit',slot:0} : {kind:'depart'} }],
    metrics: [{ id:'hull', description:'剩余车况', higherIsBetter:true, extract:s=>s.hull }],
    isLegalAction: legal,
    listAvailableActions: s => {
      const actions: Action[] = [{kind:'fit',slot:0},{kind:'fit',slot:1},{kind:'depart'}]
      if (s.dynamo !== null) actions.push({kind:'generate',target:null})
      else s.cars.forEach((_,target)=>actions.push({kind:'generate',target}))
      for (let a = 0; a < s.cars.length; a++) for (let b = a+1; b < s.cars.length; b++) actions.push({kind:'swap',a,b})
      return { availableActions: actions.filter(a=>legal(s,a)).map(action=>({kind:action.kind,action,label:JSON.stringify(action)})), blockedActions: [] }
    },
    applyAction: (s,a) => {
      const state = step(s,a)
      return { state, events: [{ kind:a.kind, hull:state.hull, cars: state.cars.join('') }] }
    },
    extractCheckpoint: s=>s,
    summarizeState: s=>s.status==='station' ? { ...s, ...supply(s.cars,line[s.section]!,s.dynamo) } : {...s},
    isTerminal: s=>s.status!=='station', isWin:s=>s.status==='dawn', extractBuildTags:s=>s.cars,
  }
}
