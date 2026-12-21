import {build} from 'esbuild';
import {discoverWorkspaceAliases} from '../../scripts/workspaceAliases.mjs';
const {outputFiles}=await build({entryPoints:['experiments/sky-post/measure.ts'],bundle:true,write:false,format:'esm',platform:'node',alias:discoverWorkspaceAliases(process.cwd())});
await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
