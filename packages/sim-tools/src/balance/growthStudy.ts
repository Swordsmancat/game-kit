import { compileGrowthTable, diffGrowthTables, type GrowthTable } from './growthTable';
import { forecastProduction, type ProductionForecast } from './productionForecast';

function compareForecasts(before: ProductionForecast, after: ProductionForecast) {
  const timing: { resets: number; level: number; beforeSec: number | null; afterSec: number | null }[] = [];
  // The shared plan fixes the purchase order and reset tier. Both paths are prefixes of
  // the same sequence, even if one ends early or adds more levels after the last reset.
  const count = Math.max(before.events.length, after.events.length);
  for (let i = 0; i < count; i++) {
    const a = before.events[i];
    const b = after.events[i];
    const event = (a ?? b)!;
    if (event.kind === 'reset' || a?.timeSec === b?.timeSec) continue;
    const { resets, level } = event.after;
    timing.push({ resets, level, beforeSec: a?.timeSec ?? null, afterSec: b?.timeSec ?? null });
  }
  return {
    timing,
    outputDelta: after.terminal.output - before.terminal.output,
    incomeDelta: after.ledger.income - before.ledger.income,
    spentDelta: after.ledger.spent - before.ledger.spent,
    cashDelta: after.terminal.cash - before.terminal.cash,
    longestWaitDeltaSec: after.longestWaitSec - before.longestWaitSec,
    firstClearDeltaSec: after.firstClearSec === null || before.firstClearSec === null
      ? null : after.firstClearSec - before.firstClearSec,
  };
}

function project(table: GrowthTable, plan: unknown) {
  if (table.units.cost !== 'coin' || table.units.haulPerSec !== 'items/s' || table.units.processPerSec !== 'items/s') {
    throw new TypeError(`${table.version}: production requires cost (coin), haulPerSec and processPerSec (items/s)`);
  }
  return forecastProduction(table.rows, plan);
}

/** Both versions share the identical scenario. No adapter is needed or simulated by this design exercise. */
export function studyGrowthTable(source: unknown, previous?: unknown, production?: unknown) {
  const table = compileGrowthTable(source);
  const old = previous === undefined ? null : compileGrowthTable(previous);
  const diff = old && diffGrowthTables(old, table);
  if (production === undefined) return { table, diff, forecast: null, previousForecast: null, impact: null };
  const forecast = project(table, production);
  const previousForecast = old && project(old, production);
  return { table, diff, forecast, previousForecast, impact: previousForecast && compareForecasts(previousForecast, forecast) };
}
