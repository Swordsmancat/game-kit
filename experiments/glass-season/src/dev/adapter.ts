import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { initial, legal, apply, meadow, type Garden, type Action } from '../core/garden';

const examples:[Action,string][] = [
  [{kind:'season',brush:2},'选笔，春夏秋冬为 0 至 3'],
  [{kind:'grow',points:[{x:421,y:407},{x:448,y:326},{x:407,y:242}]},'在瓶中点按或拖动，提交一笔'],
  [{kind:'sky'},'切换天色'], [{kind:'undo'},'撤去末枝'], [{kind:'seal'},'封瓶欣赏'],
  [{kind:'open'},'开瓶继续'], [{kind:'restart'},'重置景物'],
];
export function createDevAdapter():GameAdapter<Garden,Action,Action,Garden> {
  return {
    id:'glass-season', title:'瓶中四季', gameVersion:'2.0.0', contentVersion:'2.0.0',
    modes:['headless','replay'],defaultScenario:'meadow',playableLevels:[],
    scenarios:[{id:'meadow',description:'月下的草坡',origin:'gameplay',defaultSeed:17,createInitialState:initial}],
    parameters:{version:'1.0.0',parameters:[]}, policies:[],
    metrics:[{id:'grafts',description:'接枝数量',extract:s=>s.branches.filter(b=>b.parent!==null).length}],
    actions: examples.map(([example,description])=>({kind:example.kind,description,example})),
    isLegalAction:legal,applyAction:(s,a)=>({state:apply(s,a),events:[a]}),
    summarizeState:({brush,sky,sealed,branches})=>({brush,sky,sealed,branches,meadow:meadow(branches)}),extractCheckpoint:s=>s,
    listAvailableActions:s=>({availableActions:examples.flatMap(([action,label])=>legal(s,action)?[{kind:action.kind,action,label}]:[]),blockedActions:[]}),
  };
}
