import { columnSize, deadline, glyphs, sides, wordLimit, type State } from '../core/model';

export function minimumBeats(state: State): number {
  let cost = 0;
  for (const side of sides) {
    const { remaining, red } = state.columns[side];
    cost += Math.ceil(remaining.length / wordLimit) + Number(!!red);
  }
  return cost;
}

export function extractPacing(state: State) {
  const required = minimumBeats(state);
  return {
    pressure: required === 0 ? 0 : Math.min(1, required / Math.max(1, state.beatsLeft)),
    output: state.lastRun, burstValue: state.lastRun, synergyTriggered: state.lastRun >= 2,
  };
}

export function detectAnomaly(state: State): string | null {
  const { beatLimit, beatsLeft, lastRun } = state;
  if (!Number.isInteger(beatLimit) || beatLimit < deadline.min || beatLimit > deadline.max ||
      !Number.isInteger(beatsLeft) || beatsLeft < 0 || beatsLeft > beatLimit) return '交稿拍数异常';
  const elapsed = beatLimit - beatsLeft;
  let printed = 0;
  let jams = 0;
  for (const side of sides) {
    const { remaining, red } = state.columns[side];
    if (remaining.length > columnSize || red.length >= wordLimit || /[^山水火]/u.test(remaining + red)) return '稿字异常';
    if (red && (remaining.length === columnSize || red[0] === remaining[0])) return '红纸没有对应的错印';
    printed += columnSize - remaining.length;
    if (red) jams++;
  }
  let welds = 0;
  for (const root of glyphs) {
    const word = state.rack[root];
    if (word[0] !== root || word.length > wordLimit || /[^山水火]/u.test(word)) return '回手铅串异常';
    welds += word.length - 1;
  }
  if (!Number.isInteger(lastRun) || lastRun < 0 || lastRun > wordLimit || lastRun > printed ||
      printed > elapsed * wordLimit || welds > elapsed || jams > elapsed) return '用拍与印迹不符';
  return null;
}

export function technique(history: readonly State[]) {
  let cuts = 0;
  let tears = 0;
  let longest = 0;
  for (let i = 0; i < history.length; i++) {
    const state = history[i]!;
    longest = Math.max(longest, state.lastRun);
    if (i === 0 || state.lastRun > 0) continue;
    const previous = history[i - 1]!;
    if (glyphs.some(root => previous.rack[root].length > state.rack[root].length)) cuts++;
    if (sides.some(side => previous.columns[side].red && !state.columns[side].red)) tears++;
  }
  return { cuts, tears, longest };
}
