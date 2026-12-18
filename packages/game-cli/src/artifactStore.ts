/**
 * Collision-free request ID generator and artifact writer for game-cli.
 * Guarantees independent CLI invocations never overwrite prior failure evidence.
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

let localSeq = 0;

export function createUniqueRequestId(prefix = 'cli'): string {
  localSeq += 1;
  const ts = Date.now().toString(36);
  const rand = randomBytes(3).toString('hex');
  return `${prefix}-${ts}-${localSeq}-${rand}`;
}

export function writeArtifactJson(
  baseDir: string,
  requestId: string,
  filename: string,
  payload: unknown,
): string {
  if (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(filename) || filename.endsWith('.') ||
      /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(filename)) {
    throw new Error('Artifact filename must be a portable file name without directory components');
  }
  const json = JSON.stringify(payload, null, 2);
  const label = requestId.slice(0, 80).replace(/[^A-Za-z0-9._-]/g, '_');
  mkdirSync(baseDir, { recursive: true });
  // Allocate a new directory atomically, even for identical IDs or pre-existing symbolic links.
  const dir = mkdtempSync(join(baseDir, `request-${label}-`));
  const fullPath = join(dir, filename);
  writeFileSync(fullPath, `${json}\n`, { flag: 'wx' });
  return fullPath.replace(/\\/g, '/');
}
