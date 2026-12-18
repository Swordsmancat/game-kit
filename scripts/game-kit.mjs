/** Shared launcher for the game-kit CLI and MCP stdio server. */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { prepareGameKitBundle } from './gameKitBuild.mjs';

const args = process.argv.slice(2);
const transport = args[0] === '--mcp' ? 'mcp' : args[0] === '--bench' ? 'bench' : 'cli';
const outFile = await prepareGameKitBundle(resolve(import.meta.dirname, '..'), transport);
const forwardedArgs = transport === 'cli' ? args : args.slice(1);
const nodeFlags = transport === 'bench' ? ['--expose-gc'] : [];
const res = spawnSync(process.execPath, [...nodeFlags, outFile, ...forwardedArgs], { stdio: 'inherit' });
process.exit(res.status ?? 1);
