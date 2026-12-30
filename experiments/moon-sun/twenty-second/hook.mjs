import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../build.mjs';
import {plugins as previous} from '../twenty-first/hook.mjs';
const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/twenty-second');
// Insert the study in this bundle only. Retain the real sample selection,
// remapping, previous-frame correspondence, atmosphere and light picking.
export const plugins=[{name:'light-zones',setup(build){
  build.onResolve({filter:/^light-zones$/},()=>({path:join(here,'pipeline.ts')}));
  build.onResolve({filter:/^zone-settings$/},()=>({path:join(here,'settings.ts')}));
  build.onLoad({filter:/(study|pipeline)\.ts$/},args=>{
    const study=args.path===join(here,'../nineteenth/study.ts');
    if(!study && args.path!==join(here,'../twenty-first/pipeline.ts'))return;
    let src=readFileSync(args.path,'utf8').replaceAll('\r\n','\n');
    function edit(before,after){
      if(src.split(before).length!==2)throw Error('Missing unique lighting hook '+before);
      src=src.replace(before,()=>after);
    }
    if(!study){
      edit('function prepare(){','function prepare(){syncMode();');
      edit('final:()=>probe.value===0','final:()=>showBeams()');
      return {loader:'ts',contents:`import {prepare as syncMode,showBeams} from 'zone-settings';\n${src}`};
    }
    edit('function shade(clock:number) {',`const zones=createZones(renderer,g,lit,light,screen,camera,shadeSurface,resolve);
  function shade(clock:number,refine) {
    if(zones.prepare())return;`);
    edit('draw(resolve,lit);',`labels.value=refine(labels.value);
    draw(resolve,lit);`);
    edit('shadeSurface.dispose();','zones.dispose();shadeSurface.dispose();');
    return {loader:'ts',contents:`import {createZones} from 'light-zones';\n${src}`};
  });
}},...previous];
