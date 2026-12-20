/**
 * `npm run calibrate:fun -- [--game cal-spire,cal-merge] [--seeds 16] [--search-budget 20000] [--evidence] [--json]`
 * Prints how well audit separates each hit-game mini core from its broken variants.
 */
import { parseArgs } from 'node:util';

import { DEFAULT_CALIBRATION_SEEDS, runCalibration } from './bench';
import { renderCalibrationMarkdown } from './report';

const { values } = parseArgs({
  options: {
    game: { type: 'string', multiple: true },
    seeds: { type: 'string' },
    'max-steps': { type: 'string' },
    'search-budget': { type: 'string' },
    evidence: { type: 'boolean', default: false },
    json: { type: 'boolean', default: false },
  },
});

const seedCount = values.seeds === undefined ? DEFAULT_CALIBRATION_SEEDS.length : Number(values.seeds);
if (!Number.isSafeInteger(seedCount) || seedCount < 2) throw new RangeError('--seeds must be an integer >= 2');
const maxSteps = values['max-steps'] === undefined ? undefined : Number(values['max-steps']);
if (maxSteps !== undefined && (!Number.isSafeInteger(maxSteps) || maxSteps < 1)) {
  throw new RangeError('--max-steps must be a positive integer');
}

const searchBudget = values['search-budget'] === undefined ? undefined : Number(values['search-budget']);
if (searchBudget !== undefined && (!Number.isSafeInteger(searchBudget) || searchBudget < 0)) {
  throw new RangeError('--search-budget must be a non-negative integer');
}

const report = runCalibration({
  games: values.game?.flatMap((g) => g.split(',')).filter(Boolean),
  seeds: Array.from({ length: seedCount }, (_, i) => DEFAULT_CALIBRATION_SEEDS[i] ?? 1009 + i * 7919),
  maxStepsPerRun: maxSteps,
  searchBudget,
});
process.stdout.write(`${values.json ? JSON.stringify(report, null, 2) : renderCalibrationMarkdown(report, { evidence: values.evidence })}\n`);
process.exitCode = report.cells.some((c) => c.error) ? 1 : 0;
