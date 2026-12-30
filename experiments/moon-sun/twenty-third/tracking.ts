import type {Texture,WebGLRenderTarget} from 'three';
import {createColour as palette} from '../twenty-first/pipeline';
import {fullscreen,inputs,pass,target} from '../twentieth/samples';
import {config,strokes} from './settings';
import {accumulate} from './age';

// The shader stages share one camera's history. Separate canvases and density
// changes must never inherit each other's buffers.
const cameras=new WeakMap<WebGLRenderTarget,{ages:{value:Texture|null},moving:{value:boolean}}>();
export function historyFor(g:WebGLRenderTarget){
  let state=cameras.get(g);
  if(!state){state={ages:{value:null},moving:{value:false}};cameras.set(g,state);}
  return state;
}
export function createColour(...args:Parameters<typeof palette>){
  const [renderer,g,,light,screen,camera,fine,tracked,lastVP,lastWorld]=args;
  const base=palette(...args),draw=fullscreen(renderer,screen,camera);
  const {ages,moving}=historyFor(g);
  const buffers=[target(g.width,g.height,1),target(g.width,g.height,1)] as const;
  let next=0,seeded=false;
  const advance={value:false};
  const warp=pass(accumulate,{...inputs(fine,light),selected:{value:tracked.texture},oldId:{value:g.textures[2]},
    oldAxis:{value:g.textures[3]},oldDepth:{value:g.depthTexture},lastVP,lastWorld,ages,reuse:moving,advance,transforms:{value:null}});
  renderer.domElement.dataset.historyBytes=String(g.width*g.height*8);
  function prepare(){
    base.prepare();
    if(!strokes() || config.probe===1 || config.probe===6)seeded=false;
  }
  function project(...params:Parameters<typeof base.project>){
    base.project(...params);
    const [matrices,reuse,tick]=params;
    moving.value=seeded && reuse;
    if(!strokes() || config.probe===1 || config.probe===6)return;
    advance.value=tick;warp.uniforms.transforms!.value=matrices;
    const dest=buffers[next]!;
    draw(warp,dest);ages.value=dest.texture;
    next^=1;seeded=true;
  }
  function dispose(){base.dispose();warp.dispose();for(const t of buffers)t.dispose();cameras.delete(g);}
  return {...base,prepare,project,dispose};
}
