import { readFileSync } from 'node:fs';
import { auditPixelCraft } from './audit_pixel_craft.mjs';
import P from './vendor/codixel/core/pixel.js';

// One Node process for the entire board. Use the exact same checks as pixel:audit.
const files = JSON.parse(readFileSync(0, 'utf8'));
const reports = files.map(name => {
  const buf = P.unpng(readFileSync(name));
  const { passed, frames, issues } = auditPixelCraft(buf, { checkSpecks: true });
  return { passed, frame: frames[0], issues, edges: P.edgeCheck(buf) };
});
process.stdout.write(JSON.stringify(reports));
