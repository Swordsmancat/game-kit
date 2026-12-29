/** Shared launcher for the game-kit CLI, MCP stdio server, tool benchmark and fun-detection calibration. */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { prepareGameKitBundle } from './gameKitBuild.mjs';
import { discoverExternalAdapterManifest } from './workspaceAdapters.mjs';

const started = Date.now();

const rawArgs = process.argv.slice(2);
let projectDir;
const args = [];
for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if (arg === '--project' || arg.startsWith('--project=')) {
    const dir = arg === '--project' ? rawArgs[++i] : arg.slice(10);
    if (projectDir !== undefined || !dir?.trim() || dir.startsWith('--')) {
      console.error('Use --project once with a project directory.');
      process.exit(2);
    }
    projectDir = dir;
  } else {
    args.push(arg);
  }
}

const FLAG_TRANSPORTS = {
  '--mcp': 'mcp',
  '--bench': 'bench',
  '--calibrate': 'calibrate',
  '--calibrate-experience': 'calibrate-experience',
  '--generation': 'generation',
};
const transport = Object.hasOwn(FLAG_TRANSPORTS, args[0] ?? '') ? FLAG_TRANSPORTS[args[0]] : 'cli';
const gameFlag = transport === 'cli' && !args.includes('daemon')
  ? args.findLastIndex(arg => arg === '--game' || arg.startsWith('--game=')) : -1;
let game = gameFlag < 0 ? undefined : args[gameFlag] === '--game' ? args[gameFlag + 1] : args[gameFlag].slice(7);
if (projectDir && args[0] === 'content' && gameFlag < 0) {
  game = discoverExternalAdapterManifest(projectDir)[0]?.id;
  if (game) args.push('--game', game);
}
const outFile = await prepareGameKitBundle(resolve(import.meta.dirname, '..'), transport, game, projectDir);
const forwardedArgs = transport === 'cli' ? args : args.slice(1);
const nodeFlags = transport === 'bench' ? ['--expose-gc'] : [];
if (transport === 'cli' && args[0] === 'content') process.env.GAME_KIT_LAUNCH_MS = String(started);
const res = spawnSync(process.execPath, [...nodeFlags, outFile, ...forwardedArgs], { stdio: 'inherit' });
process.exit(res.status ?? 1);
