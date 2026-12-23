import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fingerprint } from '../ablation/prepare.mjs';
import { bundleGame, hash, json, repo, save } from '../field-trial/stage.mjs';
import { createOrder, openPanel } from '../field-trial/trial.mjs';
import { serve } from '../field-trial/play.mjs';

const bytes = readFileSync(join(import.meta.dirname,'protocol.json'));
const protocol = JSON.parse(bytes);
export const home = join(repo, 'test-results', protocol.study);
export const panel = join(home, 'panel');
const registration = json(join(home,'registration.json'));
assert.equal(registration.protocolHash, hash(bytes));
assert.deepEqual(registration.protocol, protocol);
const jobs = join(home,'jobs');
const pairs = protocol.briefs.flatMap(({id,title,prompt,seeds}) => seeds.map((seed,i) => ({
  id:seed, topic:id, title:`${title}·${i+1}`, prompt, entries:Object.entries(registration.assignments[seed])
})));
for (const pair of pairs) assert.deepEqual(pair.entries.map(([,arm])=>arm).sort(),Object.keys(protocol.treatments).sort());
const allIds = pairs.flatMap(pair=>[pair.id,...pair.entries.map(([id])=>id)]);
assert.equal(new Set(allIds).size,allIds.length);
const fileHash = path => hash(readFileSync(path));

// Keep decisions and QA traces outside the playable bytes. The same starter directory is copied to both authors.
async function record(id, dest, usage) {
  const dir = join(jobs,id);
  assert.ok(usage,`Missing accounting for ${id}`);
  const over = Object.keys(protocol.budget).filter(key => usage[key] != null && usage[key] > protocol.budget[key]);
  if (usage.ineligible) return { id, usage, status:usage.ineligible };
  const review = json(join(dir,'decision.json'));
  for (const key of ['choice','prediction','recommend','evidence','limits']) assert.ok(Object.hasOwn(review,key),`${id}: ${key}`);
  const revisionCount = review.revisions ?? review.change?.revisions;
  assert.ok(Number.isInteger(revisionCount) && revisionCount>=0,`${id}: missing revision count`);
  const html = await bundleGame(dir);
  const digest = hash(html);
  const check = json(join(dir,'check','check.json'));
  assert.equal(check.digest, digest, `Unverified build ${id}`);
  const paths = json(join(dir,'paths.json'));
  assert.equal(check.paths.length,paths.length);
  const changedExpectations=[];
  for (const [i,path] of paths.entries()) {
    const { shots, expect:before, ...played } = check.paths[i];
    const { expect:after, ...submitted } = path;
    assert.deepEqual(played,submitted,`${id}: replay ${i} differs from recorded inputs`);
    if(before!==after) changedExpectations.push({path:i,before,after});
    assert.ok(shots.length>=3);
  }
  assert.ok(paths.length >= 2);
  for (const path of check.paths) for (const shot of path.shots) assert.equal(fileHash(join(dir,'check',shot.file)),shot.digest);
  const folder = join(dest,id);
  mkdirSync(folder);
  for (const file of ['src','tsconfig.core.json','brief.json','selection.json','paths.json','decision.json','check']) {
    cpSync(join(dir,file),join(folder,file),{recursive:true});
  }
  return { id, status:'submitted', digest, fingerprint:fingerprint(folder), usage, over, revisionCount, changedExpectations, collected:new Date().toISOString() };
}

async function capture(phase) {
  const dest = join(home,phase);
  if (existsSync(dest)) throw Error('This stage was already sealed');
  const tmp = mkdtempSync(join(home,'.stage-'));
  const usage = json(join(home,`${phase}-usage.json`));
  const rows = [];
  try {
    const seeds = phase === 'seeds' ? null : json(join(home,'seeds','records.json'));
    for (const pair of pairs) {
      if (!seeds) {
        rows.push(await record(pair.id,tmp,usage[pair.id]));
        continue;
      }
      const initial = seeds.find(row=>row.id===pair.id);
      if (initial.status === 'submitted') assert.equal(fingerprint(join(home,'seeds',pair.id)),initial.fingerprint);
      for (const [id,arm] of pair.entries) {
        const row = initial.status === 'submitted' ? await record(id,tmp,usage[id]) : {id,status:'no-start'};
        rows.push({...row,seed:pair.id, arm, initial:initial.digest, seedOver:initial.over});
      }
    }
    save(join(tmp,'records.json'),rows);
    renameSync(tmp,dest);
  } finally {rmSync(tmp,{recursive:true,force:true})}
  return rows;
}

function issue(rows) {
  const issued = {};
  for (const row of rows.filter(r=>r.status==='submitted')) {
    const from = join(home,'seeds',row.id);
    const pair = pairs.find(pair=>pair.id===row.id);
    for (const [id] of pair.entries) {
      const dir = join(jobs,id);
      cpSync(from,dir,{recursive:true,force:false,errorOnExist:true});
      assert.equal(fingerprint(dir),row.fingerprint);
      renameSync(join(dir,'decision.json'),join(dir,'initial.json'));
      renameSync(join(dir,'check'),join(dir,'initial-check'));
      issued[id] = {id, seed:row.id, digest:row.digest, material:fingerprint(dir)};
    }
    const [[a],[b]] = pair.entries;
    assert.equal(issued[a].material,issued[b].material);
  }
  save(join(home,'issued.json'),issued);
  return {seedCount:rows.length, jobs:Object.keys(issued).length};
}

function ballotProtocol(accepted) {
  return {...protocol,briefs:pairs.filter(p=>accepted.includes(p.id)).map(({id,title,prompt})=>({id,title,prompt}))};
}
export function expected() {
  const manifest = json(join(panel,'manifest.json'));
  assert.equal(manifest.registration,fileHash(join(home,'registration.json')));
  assert.equal(manifest.records,fileHash(join(home,'revisions','records.json')));
  assert.equal(manifest.review,fileHash(join(home,'review.json')));
  assert.equal(manifest.build,readFileSync(join(panel,'frozen','build'),'utf8'));
  return ballotProtocol(manifest.accepted);
}
async function freeze() {
  if(existsSync(panel)) throw Error('Panel already exists');
  const records = json(join(home,'revisions','records.json'));
  const tmp = mkdtempSync(join(home,'.panel-'));
  const review = json(join(home,'review.json'));
  const frozen = join(tmp,'frozen');
  mkdirSync(frozen);
  const batch = randomUUID();
  const rows = [], accepted = [];
  try {
    for (const pair of pairs) {
      const games = records.filter(r=>r.seed===pair.id);
      assert.equal(games.length,2);
      if (games.some(game=>game.status!=='submitted')) continue;
      for (const game of games) assert.ok(review[game.id]?.outcome,`Pending check ${game.id}`);
      if(games.some(game=>review[game.id].outcome!=='playable')) continue;
      if(games[0].digest===games[1].digest) continue;
      accepted.push(pair.id);
      for (const game of games) {
        const source = join(home,'revisions',game.id);
        assert.equal(fingerprint(source),game.fingerprint);
        const html = await bundleGame(source);
        assert.equal(hash(html),game.digest);
        const code = randomUUID();
        writeFileSync(join(frozen,code+'.html'),html,{flag:'wx'});
        const flagged = games.some(g=>g.over.length || g.seedOver.length);
        const status = review[game.id].revisionComplete===false ? 'incomplete-revision' : flagged ? 'over-budget-pair' : game.status;
        rows.push({brief:pair.id,job:game.id,group:game.arm,code,status,htmlDigest:game.digest,usage:game.usage});
      }
    }
    assert.ok(accepted.length,'No playable pairs');
    assert.equal(new Set(rows.map(r=>r.htmlDigest)).size,rows.length);
    const study = {batch,protocol:ballotProtocol(accepted)};
    save(join(tmp,'study.json'),study);
    save(join(frozen,'key.json'),{batch,rows});
    const build = fileHash(join(frozen,'key.json'));
    writeFileSync(join(frozen,'build'),build);
    save(join(tmp,'manifest.json'),{build,accepted,registration:fileHash(join(home,'registration.json')),records:fileHash(join(home,'revisions','records.json')),review:fileHash(join(home,'review.json'))});
    createOrder(tmp,study.protocol);
    renameSync(tmp,panel);
    return {build,pairs:accepted.length,planned:pairs.length,versions:rows.length};
  } finally {rmSync(tmp,{recursive:true,force:true})}
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const command = process.argv[2];
  if(command==='seeds') console.log(issue(await capture('seeds')));
  else if(command==='revisions') console.log({versions:(await capture('revisions')).length});
  else if(command==='freeze') console.log(await freeze());
  else if(command==='play') {
    const server = serve(panel,Number(process.argv[3] ?? 4273),expected());
    server.on('listening',()=>console.log(`Blind play ready at http://127.0.0.1:${server.address().port}/`));
  } else if(command==='status') {
    const {locked,answer}=openPanel(panel,expected()).current();
    const games = answer.groups.flatMap(g=>g.games);
    console.log({build:answer.build,locked,played:games.filter(g=>g.played).length,total:games.length});
  } else if(command==='reveal') console.log(JSON.stringify(openPanel(panel,expected()).reveal(),null,2));
  else throw Error('Usage: node experiments/paired/study.mjs seeds|revisions|freeze|play [port]|status|reveal');
}
