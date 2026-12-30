import {config as prior} from '../twenty-first/settings';
export const modes=['stock','previous','light','bridge','final'] as const;
export const probes=['final','paint','links','noink','nocontact','unshadowed','nolamps','zones','seams','edits'] as const;
export type Mode=typeof modes[number];
export const config={mode:'final' as Mode,probe:0,
  get drag(){return prior.drag;},set drag(value:boolean){prior.drag=value;},
  get pan(){return prior.pan;},set pan(value:number){prior.pan=value;}};
export function prepare(){
  prior.mode=config.mode==='stock' && config.probe===0?'stock':'stable';
  prior.probe=probes[config.probe]==='paint'?1:0;
}
export function showBeams(){return !config.probe || (config.probe>=3 && config.probe<=6);}
