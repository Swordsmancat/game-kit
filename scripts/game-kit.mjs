/** Shared launcher for the game-kit CLI, MCP stdio server, tool benchmark and fun-detection calibration. */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { prepareGameKitBundle } from './gameKitBuild.mjs';

const args = process.argv.slice(2);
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
const game = gameFlag < 0 ? undefined : args[gameFlag] === '--game' ? args[gameFlag + 1] : args[gameFlag].slice(7);
const outFile = await prepareGameKitBundle(resolve(import.meta.dirname, '..'), transport, game);
const forwardedArgs = transport === 'cli' ? args : args.slice(1);
const nodeFlags = transport === 'bench' ? ['--expose-gc'] : [];
const res = spawnSync(process.execPath, [...nodeFlags, outFile, ...forwardedArgs], { stdio: 'inherit' });
process.exit(res.status ?? 1);
