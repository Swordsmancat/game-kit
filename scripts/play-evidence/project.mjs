import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { discoverExternalAdapterManifest } from '../workspaceAdapters.mjs';
import { prepareGameKitBundle } from '../gameKitBuild.mjs';

export const framework = realpathSync(resolve(import.meta.dirname, '../..'));
const hash = data => createHash('sha256').update(data).digest('hex');

// The selected directory is a local trust decision. Never get it from a recording.
export function projectScope(directory, game, observationOnly = false) {
  if (directory === undefined) return undefined;
  if (!directory) throw new Error('需要 --project 目录');
  const root = realpathSync(directory);
  const [manifest] = discoverExternalAdapterManifest(root);
  if (!manifest && observationOnly && game) return { root, game, identity: hash(root) };
  if (!manifest) throw new Error('找不到仓外项目适配器，请配置 package.json#gameKit.devAdapter');
  if (game !== undefined && game !== manifest.id) throw new Error('PROJECT_MISMATCH 游戏 ID 与项目不符');
  return { root, game: manifest.id, identity: hash(root) };
}

export function assertProject(run, scope) {
  if (run.timeline.capture?.project !== scope?.identity || (scope && run.game !== scope.game)) {
    throw new Error('PROJECT_MISMATCH 请用 --project 指定录制时的项目');
  }
}

export function entryPage(folder, page, scene) {
  if (!/^(?:[\w-]+\/)*[\w.-]+\.html$/.test(page) || page.split('/').some(s => s.startsWith('.')) ||
      (scene !== undefined && !/^[\w-]+$/.test(scene))) throw new Error('需要项目内相对 HTML 路径和有效场景名');
  const file = join(realpathSync(folder), page);
  if (!statSync(file, { throwIfNoEntry: false })?.isFile() || realpathSync(file) !== file) throw new Error('页面不存在或不在项目内');
  return page.split('/').map(encodeURIComponent).join('/');
}

export async function runtimeIdentity(scope, game) {
  const bundle = await prepareGameKitBundle(framework, 'api', game, scope?.root);
  const meta = scope && join(scope.root, '.game-kit.json');
  const sdk = meta && existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')).sdkVersion : undefined;
  return { bundle, apiSha256: hash(readFileSync(bundle)), sdkVersion: sdk ?? null };
}

export function captureRevision() {
  const digest = createHash('sha256');
  for (const name of ['capture', 'tab', 'script', 'delivery', 'evidence', 'measurements', 'project', 'comparison', 'index', 'replay',
    'observation', 'observation-capture', 'observation-recipes']) {
    digest.update(readFileSync(join(import.meta.dirname, name + '.mjs')));
  }
  return digest.digest('hex');
}
