import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { preview } from 'vite';
import { chromium } from '@playwright/test';
import { initExternalGame } from './game-kit-sdk.mjs';
import { packLocalSdk } from './pack-local-sdk.mjs';
import { runNpm, seedRegistryLock } from './sdk-consumer.mjs';
import { externalDirectory, jsonText } from './sdkProject.mjs';
import { verifyArtConsumer } from './verify-art-consumer.mjs';
import { inspectCombat } from './inspect-pixel-combat.mjs';

const repoRoot = resolve(import.meta.dirname,'..');
const out = join(repoRoot,'test-results/pixel-combat');
const scratch = externalDirectory(repoRoot,mkdtempSync(join(tmpdir(),'gk-combat-')));
const game = join(scratch,'combat-study'), example = join(game,'combat');
const read = file => readFileSync(file,'utf8');
const npm = args => execFileSync(process.platform==='win32'?'npm.cmd':'npm',args,{
  cwd:game,shell:process.platform==='win32',encoding:'utf8',stdio:'pipe',env:{...process.env,NODE_PATH:'',npm_config_offline:'true'},
});
mkdirSync(out,{recursive:true});
const report = {};

async function install() {
  const version='0.1.0-pixel-combat';
  const sdk=await packLocalSdk({repoRoot,version,outRoot:join(out,'sdk'),
    only:['plugin-runtime','plugin-pixel-stage','plugin-pixelfx','plugin-dev-console','sim-tools']});
  assert(sdk.candidate);
  const init=await initExternalGame({repoRoot,targetDir:game,plugins:['pixel-stage','pixelfx'],version,releaseRoot:dirname(sdk.releaseDir)});
  const manifest=join(game,'package.json');
  seedRegistryLock(repoRoot,game,JSON.parse(read(manifest)));
  await runNpm(game,['install','--no-audit','--no-fund','--strict-peer-deps','--include=dev','--include=optional']);
  const lock=JSON.parse(read(join(game,'package-lock.json'))), local=createRequire(manifest);
  for(const name of init.packages)assert.equal(lock.packages[`node_modules/${name}`].integrity,sdk.packages[name].integrity);
  for(const name of ['@game-kit/plugin-pixel-stage','@game-kit/plugin-pixelfx/fx/impacts','pixi.js']) {
    assert(realpathSync(local.resolve(name)).startsWith(realpathSync(game)+sep));
  }
  report.sdk={version,packages:init.packages,releaseDir:sdk.releaseDir};
  const command=['run','gk:pixel-combat','--','--init','combat'];
  npm(command);
  const entry=join(example,'index.html'), bytes=read(entry);
  assert.throws(()=>npm(command),/EEXIST/);
  assert.equal(read(entry),bytes);
  npm(['exec','--','tsc','-p','combat/tide-bell/tsconfig.core.json']);
  npm(['run','build','--','combat','--base','./']);
  cpSync(join(example,'dist'),join(out,'dist'),{recursive:true});
  // A file:// build from those same installed packages, without CDN or a running server.
  const {outputFiles}=await build({absWorkingDir:example,entryPoints:['pixel-combat/main.mjs'],bundle:true,
    write:false,format:'iife',target:'es2022',minify:true,loader:{'.png':'dataurl'}});
  const face=readFileSync(join(example,'public/bell.woff2')).toString('base64');
  const credits=read(join(example,'public/credits.txt'));
  const html=bytes.replace('./bell.woff2',`data:font/woff2;base64,${face}`)
    .replace(/<link rel="license"[^>]*>/,()=>`<script type="text/plain" id="credits">${credits}</script>`)
    .replace(/<script type="module"[^>]*><\/script>/,()=>`<script>${outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
  writeFileSync(join(out,'index.html'),html);
}

try {
  await install();
  console.log('Installed and built from isolated SDK',report.sdk);
  report.art=await verifyArtConsumer(game,repoRoot,out);
  console.log('External art workflow',report.art.transitions);
  const server=await preview({root:out,configFile:false,preview:{host:'127.0.0.1',port:0}});
  try {
    const browser=await chromium.launch({channel:'msedge'});
    try {
      report.browser=browser.version();
      const page=await browser.newPage({viewport:{width:960,height:636}});
      report.scenes=await inspectCombat(page,server.resolvedUrls.local[0],out);
      await page.goto(pathToFileURL(join(out,'index.html')).href);
      await page.locator('canvas[data-scene="kiln"]').waitFor();
      await page.keyboard.press('Shift+Enter');
      await page.keyboard.press('n');
      await page.locator('canvas[data-event="dent"]').waitFor();
    } finally {await browser.close()}
  } finally {await server.close()}
  writeFileSync(join(out,'verification.json'),jsonText(report));
  console.log('Dual scene checks passed',report.scenes.map(s=>[s.name,s.timing]));
} finally {rmSync(scratch,{recursive:true,force:true})}
