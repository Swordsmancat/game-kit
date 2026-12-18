/**
 * Collision-free request ID generator and artifact writer for game-cli.
 * Guarantees independent CLI invocations never overwrite prior failure evidence.
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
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
  const safeId = requestId.replace(/[^A-Za-z0-9._-]/g, '_');
  const dir = join(baseDir, safeId);
  mkdirSync(dir, { recursive: true });
  const fullPath = join(dir, filename);
  writeFileSync(fullPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return fullPath.replace(/\\/g, '/');
}
