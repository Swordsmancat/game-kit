import { describe, expect, it } from 'vitest';
import { runExperienceCalibration } from '../scripts/experienceCalibration';

describe('experience defect calibration suite (real historical failure samples)', () => {
  it('flags every historical broken sample by its expected experiential defect and never flags healthy controls', () => {
    const report = runExperienceCalibration();
    expect(report.brokenTotal).toBe(15);
    expect(report.healthyTotal).toBe(4);
    for (const c of report.cases) {
      if (c.kind === 'broken') {
        expect(c.detectedCodes, `expected ${c.id} to flag ${c.expectedDefect} (${c.summary})`).toContain(c.expectedDefect);
      } else {
        expect(c.status, `healthy baseline ${c.id} should pass without findings: ${JSON.stringify(c.findings)}`).toBe('pass');
        expect(c.findings).toEqual([]);
      }
    }
    expect(report.brokenCaught).toBe(report.brokenTotal);
    expect(report.healthyFalsePositives).toBe(0);
    expect(report.ok).toBe(true);
  });
});
