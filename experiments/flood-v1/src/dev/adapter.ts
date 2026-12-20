import { defineWhitebox, intParam } from '../../../generation/whitebox';
import { ponds, validPair, type Action, type Gates, type Water } from '../core/gates';
import { applyAction, defaults, initial, legal, type Event, type State } from '../core/rules';
import { borrowed, plan, pressure, preview } from './planning';

type Checkpoint = {
  readonly beat: number;
  readonly open: Gates;
  readonly water: Water;
  readonly status: State['status'];
  readonly last: State['last'];
};

function checkpoint({ beat, open, water, status, last }: State): Checkpoint {
  return { beat, open, water, status, last };
}

function anomaly(state: State): string | null {
  const { water, open, beat, status, last, rain, pondCapacity, startingWater } = state;
  if (!Number.isInteger(beat) || beat < 0 || beat > rain.length || rain.length !== 12) return '汛期拍数异常';
  if (![3, 4].includes(pondCapacity) || ![1, 2, 3].includes(startingWater)) return '塘容或初水异常';
  if (water.length !== 4 || water.some(n => !Number.isInteger(n) || n < 0 || n > pondCapacity)) return '水位越界';
  if (beat === 0) {
    return status === 'playing' && !last && open === '左' && water[0] === startingWater &&
      !water[1] && !water[2] && !water[3] ? null : '初始蓄水或闸门异常';
  }
  if (!validPair(open) || !last) return '缺少闸门或水情';
  const flooded = last.rises.some(group => group.peak > group.capacity);
  if (status !== (flooded ? 'flooded' : beat === rain.length ? 'saved' : 'playing')) return '淹村或守村结果异常';
  const [a, b] = last.rises;
  const [left, right] = rain[beat - 1]!;
  if (a.peak + b.peak !== a.stored + b.stored + left + right) return '来水不守恒';
  const discharge = flooded ? 0 : Math.min(a.outlets, a.peak) + Math.min(b.outlets, b.peak);
  if (discharge !== last.discharged) return '泄口流量异常';
  for (const group of last.rises) {
    const retained = group.members.reduce<number>((sum, i) => sum + water[i], 0);
    if (retained !== (flooded ? group.stored : group.peak - Math.min(group.peak, group.outlets))) return '组内水量不守恒';
  }
  return null;
}

export function createDevAdapter() {
  return defineWhitebox<State, Action, Event, Checkpoint>({
    id: 'flood-v1', title: '借一口塘',
    description: '上塘接雨，下塘各泄一格。换闸后先判漫塘，再泄水均分，守住十二拍。',
    parameters: [
      intParam('pondCapacity', '每塘库容', defaults.pondCapacity, 3, 4),
      intParam('startingWater', '初始左上塘蓄水量', defaults.startingWater, 1, 3),
    ],
    createInitialState: (seed, params) => initial(seed, {
      pondCapacity: Number(params.pondCapacity ?? defaults.pondCapacity),
      startingWater: Number(params.startingWater ?? defaults.startingWater),
    }),
    actions: [{
      kind: 'gates', description: '选择保持开启的两扇闸。首拍加开一扇，此后每拍最多换一扇。',
      example: { kind: 'gates', decision: '左下' },
      validate: action => action.kind === 'gates' && validPair(action.decision) ? null : '请选择一对闸门',
    }],
    applyAction, legal, previewAction: preview, heuristic: plan,
    strategy: '看今明两拍的明雨，先保两拍不漫，再多泄水并给高峰留余地。',
    isTerminal: state => state.status !== 'playing',
    isWin: state => state.status === 'saved',
    score: state => state.beat - Number(state.status === 'flooded'),
    extractCheckpoint: checkpoint,
    summarizeState: state => ({
      ...checkpoint(state), pondOrder: ponds, pondCapacity: state.pondCapacity, startingWater: state.startingWater,
      rain: state.rain, rainOrder: ['左上', '右上'], waterPhase: state.status === 'flooded' ? '漫塘前' : '已蓄水',
    }),
    resampleHidden: state => state,
    detectAnomaly: anomaly,
    extractPacing: state => ({
      pressure: pressure(state), output: state.last?.discharged ?? 0, synergyTriggered: borrowed(state),
    }),
    extractBuildTags: (_state, history) => {
      const tags: string[] = [];
      if (history.some(borrowed)) tags.push('跨岸借塘');
      if (history.some(s => s.open === '左右')) tags.push('两岸分泄');
      return tags;
    },
    classifyArchetype: (_state, history) => {
      let separated = 0, joined = 0;
      for (const state of history) {
        if (state.open === '左右') separated++;
        else if (state.beat > 0) joined++;
      }
      return separated > joined ? '两岸分泄' : separated < joined ? '横闸联蓄' : '轮换';
    },
  });
}
