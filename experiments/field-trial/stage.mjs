import { createHash, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../scripts/workspaceAliases.mjs';

export const repo = resolve(import.meta.dirname, '../..');
export const protocol = JSON.parse(readFileSync(join(import.meta.dirname,'protocol.json'), 'utf8'));
export const root = join(repo,'test-results',protocol.study);
export const hash = data => createHash('sha256').update(data).digest('hex');
export const json = file => JSON.parse(readFileSync(file,'utf8'));
export const save = (file, data) => writeFileSync(file, JSON.stringify(data,null,2)+'\n', {flag:'wx'});

function baselineFiles() {
  const names = ['AGENTS.md','package.json','tsconfig.base.json','tsconfig.paths.json','experiments/field-trial/protocol.json','experiments/field-trial/stage.mjs'];
  for (const base of ['.agents/skills/game-design','packages','scripts','templates/starter-game']) {
    for (const item of readdirSync(join(repo,base),{recursive:true,withFileTypes:true})) {
      if (!item.isFile()) continue;
      const path = relative(repo,join(item.parentPath,item.name)).replaceAll('\\','/');
      if (!/(^|\/)(dist(-electron)?|test-results|node_modules|__pycache__)\//.test(path) && !path.endsWith('.pyc')) names.push(path);
    }
  }
  return Object.fromEntries(names.sort().map(file => [file,hash(readFileSync(join(repo,file)))]));
}
export function checkBaseline() {
  const original = json(join(root,'baseline.json'));
  if (hash(JSON.stringify(baselineFiles()))!==original.digest) throw Error('Skill, tool or protocol changed since registration');
  return original;
}
export async function bundleGame(folder) {
  const result = await build({entryPoints:[join(folder,'src/main.ts')],bundle:true,write:false,format:'iife',target:'es2022',minify:true,legalComments:'none',alias:discoverWorkspaceAliases(repo),define:{'import.meta.env.DEV':'false','import.meta.env.PROD':'true'}});
  if(result.outputFiles.length!==1) throw Error('Use inline styles and assets only');
  const script=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>试玩</title><style>html,body,#app{margin:0;width:100%;height:100%;overflow:hidden;touch-action:none;user-select:none}canvas{display:block}</style><body><div id="app"></div><script>${script}</script></body></html>`;
}
async function run(id,stage) {
  if(id==='register') {
    mkdirSync(root);
    const files=baselineFiles(), digest=hash(JSON.stringify(files));
    for(const file of Object.keys(files)) cpSync(join(repo,file),join(root,'baseline',file));
    save(join(root,'baseline.json'),{registered:new Date().toISOString(),batch:randomUUID(),digest,files});
    for(const brief of protocol.briefs) mkdirSync(join(root,brief.id));
    console.log({digest,files:Object.keys(files).length}); return;
  }
  if(!protocol.briefs.some(b=>b.id===id)||!['start','design','V1','diagnosis','V2','done'].includes(stage)) throw Error('Usage: stage.mjs <id> start|design|V1|diagnosis|V2|done');
  const home=join(root,id),folder=join(repo,'experiments',id);
  const before={design:'start',V1:'design',diagnosis:'V1',V2:'diagnosis',done:'V2'}[stage];
  if(before&&!existsSync(join(home,before+'.json'))) throw Error('Missing previous stage '+before);
  const record={stage,at:new Date().toISOString()};
  if(stage==='V1'||stage==='V2') {
    const html=await bundleGame(folder);
    const archive=join(home,stage);
    if(existsSync(archive)) throw Error('Already frozen');
    const tmp=archive+'-'+randomUUID();
    cpSync(folder,join(tmp,'source'),{recursive:true,filter:file=>!/(^|[\\/])(node_modules|dist|test-results|\.vite)([\\/]|$)/.test(file)});
    writeFileSync(join(tmp,'index.html'),html);
    const digest=hash(html);
    if(stage==='V2'&&digest===json(join(home,'V1.json')).digest) throw Error('Versions identical');
    renameSync(tmp,archive);
    Object.assign(record,{digest,bytes:Buffer.byteLength(html)});
  }
  save(join(home,stage+'.json'),record);
  console.log(record);
}
if (process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) await run(...process.argv.slice(2));
