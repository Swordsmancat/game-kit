import type {DataTexture,Matrix4,Mesh,OrthographicCamera,ShaderMaterial,Texture,WebGLRenderer,WebGLRenderTarget} from 'three';
import {inputs,pass,fullscreen,target} from '../twentieth/samples';
import {config as base} from '../twentieth/settings';
import {config} from './settings';
import {collect,link,palette} from './regions';
import {tidy} from './boundary';
import {reproject,stabilise} from './motion';

const inspect=/* glsl */`${palette}
uniform sampler2D groups,clean,projected,chosen,ids;
uniform int probe;
uniform bool moving;
layout(location=0) out vec4 outputColour;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 graph=texelFetch(edges,p,0);
  int span=int(round(graph.r*255.));
  outputColour=vec4(0.,0.,0.,1.);
  if(probe==4){outputColour.rgb=vec3(float(openTo(span,0)),float(openTo(span,3)),graph.b);return;}
  if(graph.b==0.)return;
  vec4 v=texelFetch(chosen,p,0);
  int label=keyOf(v);
  if(probe==8){outputColour.rgb=vec3(binOf(v)*ivec3(16,8,8)+ivec3(0,128,128))/255.;return;}
  if(probe==5){
    uvec3 id=uvec3(round(texelFetch(ids,p,0).gba*255.));
    uint k=(uint(label)^((id.r+256u*id.g+65536u*id.b)*131u))*2654435761u;
    outputColour.rgb=.13+.82*vec3(k&255u,(k>>8)&255u,(k>>16)&255u)/255.;return;
  }
  vec4 a=texelFetch(original,p,0);
  int b=keyOf(texelFetch(groups,p,0)),c=keyOf(texelFetch(clean,p,0));
  vec3 tone=vec3(.055+.33*a.r);
  if(probe==6){
    if(keyOf(a)!=b)tone=vec3(35,220,200)/255.;
    if(b!=c)tone=vec3(255,205,60)/255.;
  }else if(moving){
    tone=texelFetch(projected,p,0).r>0.?vec3(35,220,200)/255.:vec3(255,115,60)/255.;
  }
  if(label!=c)tone=vec3(175,105,255)/255.;
  outputColour.rgb=tone;
}`;

export function createColour(renderer:WebGLRenderer,g:WebGLRenderTarget,lit:WebGLRenderTarget,
  light:ShaderMaterial,screen:Mesh,camera:OrthographicCamera,fine:WebGLRenderTarget,tracked:WebGLRenderTarget,
  lastVP:{value:Matrix4},lastWorld:{value:Matrix4}){
  const draw=fullscreen(renderer,screen,camera);
  const buffer=()=>target(g.width,g.height,1);
  const edges=buffer(),rows=buffer(),groups=buffer(),clean=buffer(),projected=buffer();
  const original={value:null as Texture|null},chosen={value:null as Texture|null};
  const common={original,edges:{value:edges.texture},groups:{value:groups.texture},clean:{value:clean.texture},
    projected:{value:projected.texture}};
  const moving={value:false},advance={value:false},probe={value:0};
  const transforms={value:null as DataTexture|null};
  const warp=pass(reproject,{...inputs(fine,light),edges:common.edges,lastVP,lastWorld,advance,transforms,
    selected:{value:tracked.texture},oldId:{value:g.textures[2]},oldDepth:{value:g.depthTexture},
    oldAxis:{value:g.textures[3]},prior:common.clean});
  const graph=pass(link,{...inputs(g,light),original});
  const horizontal=pass(collect,{original,edges:common.edges,vertical:{value:false},rows:original});
  const vertical=pass(collect,{original,edges:common.edges,vertical:{value:true},rows:{value:rows.texture}});
  const fit=pass(tidy,common),match=pass(stabilise,common);
  const view=pass(inspect,{...common,chosen,probe,moving,ids:{value:g.textures[2]}});
  renderer.domElement.dataset.clusterBytes=String(g.width*g.height*4*5);
  let havePrior=false;
  function prepare(){
    base.mode=config.mode==='stock'?'stock':'stable';base.drag=config.drag;base.probe=0;
    probe.value=config.probe;
    if(config.mode!=='stable' || (probe.value>0 && probe.value<=4))havePrior=false;
  }
  function project(matrices:DataTexture,reuse:boolean,tick:boolean){
    moving.value=havePrior && reuse;
    if(!moving.value)return;
    transforms.value=matrices;advance.value=tick;
    draw(warp,projected);
  }
  function refine(labels:Texture){
    if(probe.value<4 && (config.mode==='previous' || probe.value!==0))return labels;
    original.value=labels;
    draw(graph,edges);
    let output=labels;
    if(probe.value!==4 && config.mode!=='previous'){
      draw(horizontal,rows);draw(vertical,groups);output=groups.texture;
      if(config.mode!=='groups'){
        draw(fit,clean);output=clean.texture;
        havePrior=config.mode==='stable';
        if(moving.value){draw(match,rows);output=rows.texture;}
      }
    }
    if(probe.value>=4){chosen.value=output;draw(view,lit);return null;}
    return output;
  }
  function dispose(){
    for(const t of [edges,rows,groups,clean,projected])t.dispose();
    for(const m of [warp,graph,horizontal,vertical,fit,match,view])m.dispose();
  }
  return {prepare,project,refine,dispose,stage:()=>probe.value===2?6:probe.value===3?4:probe.value===1?1:0,
    final:()=>probe.value===0,offset:()=>{base.pan=config.pan;}};
}
