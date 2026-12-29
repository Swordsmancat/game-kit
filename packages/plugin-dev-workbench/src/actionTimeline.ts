/** User Timing only. A projection measure ends on CPU submission, not GPU presentation. */
export function createActionTimeline(limit = 128) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Expected a positive action limit');
  let sequence = 0;
  const history = new Map<number, string[]>();
  return {
    begin(action: string) {
      const id = ++sequence;
      const expired = history.get(id - limit);
      if (expired) {
        for (const name of expired) performance.clearMeasures(name);
        history.delete(id - limit);
      }
      const names: string[] = [];
      history.set(id, names);
      let start = performance.now();
      return (phase: string, event?: string) => {
        if (!history.has(id)) return;
        const end = performance.now();
        const name = `game-kit:${id}:${action}:${phase}`;
        names.push(name);
        performance.measure(name, { start, end, detail: { id, action, phase, event,
          devtools: { dataType: 'track-entry', track: 'Game actions', properties: [['Action', action], ['Event', event ?? '']] },
        } });
        start = performance.now();
      };
    },
    dispose() {
      for (const names of history.values()) for (const name of names) performance.clearMeasures(name);
      history.clear();
    },
  };
}
