/**
 * CLI entrypoint for `npm run calibrate:experience [-- --json]`.
 */
import { renderExperienceCalibrationMarkdown, runExperienceCalibration } from './experienceCalibration';

const json = process.argv.includes('--json');
const report = runExperienceCalibration();
process.stdout.write(`${json ? JSON.stringify(report, null, 2) : renderExperienceCalibrationMarkdown(report)}\n`);
process.exitCode = report.ok ? 0 : 1;
