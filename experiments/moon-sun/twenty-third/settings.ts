import {config as prior,prepare as sync} from '../twenty-second/settings';
export const modes=['stock','previous','stroke','shape','final'] as const;
export const probes=['final','links','chains','history','ink','shadows','untracked'] as const;
export type Mode=typeof modes[number];
export const config={mode:'final' as Mode,probe:0,
  get drag(){return prior.drag;},set drag(value:boolean){prior.drag=value;},
  get pan(){return prior.pan;},set pan(value:number){prior.pan=value;}};
export function prepare(){
  prior.mode=config.mode==='stock'?'stock':'final';
  prior.probe=config.probe===1?2:0;
  sync();
}
export const showBeams=()=>config.probe===0 || config.probe===6;
export const strokes=()=>config.mode==='stroke' || config.mode==='final';
export const shapes=()=>config.mode==='shape' || config.mode==='final';
