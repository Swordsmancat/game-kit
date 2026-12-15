import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface PatchSteamworksResult {
  readonly status: 'missing' | 'already-patched' | 'patched';
  readonly targetPath: string;
}

/**
 * Idempotently patches `steamworks-ffi-node@0.11.3`'s `SteamLeaderboardManager.js`:
 * `koffi.decode(detailsArray, 'int32', j)` interprets `j` as array length instead of element index,
 * returning Int32Array slices `[0..j)` and dropping `details[63]`.
 *
 * Call from a game's `postinstall` script when using `steamworks-ffi-node`.
 */
export function patchSteamworksLeaderboardDecode(projectRoot: string): PatchSteamworksResult {
  const targetPath = join(
    projectRoot,
    'node_modules',
    'steamworks-ffi-node',
    'dist',
    'internal',
    'SteamLeaderboardManager.js',
  );

  if (!existsSync(targetPath)) {
    return { status: 'missing', targetPath };
  }

  const original = readFileSync(targetPath, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const normalized = original.replace(/\r\n/g, '\n');

  if (!normalized.includes("koffi.decode(detailsArray, 'int32', j)")) {
    return { status: 'already-patched', targetPath };
  }

  const buggySnippet = [
    '                    const details = [];',
    '                    // Read details if any',
    '                    for (let j = 0; j < entry.m_cDetails && j < 64; j++) {',
    "                        details.push(koffi.decode(detailsArray, 'int32', j));",
    '                    }',
  ].join('\n');

  const fixedSnippet = [
    '                    const detailCount = Math.min(Math.max(entry.m_cDetails, 0), 64);',
    "                    const details = detailCount > 0 ? Array.from(koffi.decode(detailsArray, 'int32', detailCount)) : [];",
  ].join('\n');

  const parts = normalized.split(buggySnippet);
  if (parts.length !== 3) {
    throw new Error(
      `[patch-steamworks] Expected 2 occurrences of buggy details decode snippet in ${targetPath}, found ${parts.length - 1}.`,
    );
  }

  const patched = parts.join(fixedSnippet).replace(/\n/g, eol);
  writeFileSync(targetPath, patched, 'utf8');
  return { status: 'patched', targetPath };
}
