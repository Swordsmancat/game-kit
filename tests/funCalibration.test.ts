import { describe, expect, it } from 'vitest';

import { runCalibration } from '../packages/fun-calibration/src/bench';
import { renderCalibrationMarkdown } from '../packages/fun-calibration/src/report';

describe('fun-detection calibration', () => {
  it('audit flags every broken variant by its criterion and never flags an original', () => {
    const report = runCalibration();
    const table = renderCalibrationMarkdown(report, { evidence: true });

    expect(report.cells.filter((c) => c.error), table).toEqual([]);
    expect(report.cells.filter((c) => c.gates?.expertPlay !== 'pass'), table).toEqual([]);
    expect(report.totals).toMatchObject({ broken: 20, caughtByCriterion: 20, cleanOriginals: 4 });
    expect(report.falseAlarms, table).toEqual([]);
    expect(
      report.verdicts.filter((v) => !v.caughtByCriterion).map((v) => `${v.game}/${v.variant}`),
      table,
    ).toEqual([]);
  }, 300_000);
});
