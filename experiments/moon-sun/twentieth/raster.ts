import { Matrix4,Vector3,type Mesh,type OrthographicCamera,type Scene,type ShaderMaterial,type WebGLRenderer,type WebGLRenderTarget } from 'three';
import type {PixelLighting} from '@game-kit/plugin-pixel-world';
import {createStudy} from '../nineteenth/study';
import {settings} from '../nineteenth/settings';
import {bindIdentities} from './identity';
import {inputs,pass,fullscreen,survey,target} from './samples';
import {connect,reduceSamples} from './candidates';
import {contour} from './contour';
import {track} from './tracking';
import {inspect,resolve} from './resolve';
import {config,modes} from './settings';

export function createRaster(renderer:WebGLRenderer,scene:Scene,g:WebGLRenderTarget,lit:WebGLRenderTarget,
  light:ShaderMaterial,screen:Mesh,camera:OrthographicCamera,lighting:PixelLighting) {
  const {width:w,height:h}=g;
  const draw=fullscreen(renderer,screen,camera);
  const study=createStudy(renderer,g,lit,light,screen,camera);
  const fine=target(w*3,h*3,4,true);
  const candidates=target(w,h,2),links=target(w,h,1),paths=target(w,h,1),tracked=target(w,h,1);
  const scale={value:3},mode={value:5},probe={value:0},reuse={value:false},advance={value:false};
  const sources=inputs(fine,light), lastVP={value:new Matrix4()},lastWorld={value:new Matrix4()};
  const common={...sources,options:{value:candidates.texture},shapes:{value:candidates.textures[1]},
    links:{value:links.texture},paths:{value:paths.texture},tracked:{value:tracked.texture},mode,probe};
  const sample=pass(survey,{...sources,scale}),gather=pass(reduceSamples,sources);
  const support=pass(connect,common),fit=pass(contour,{...common,reach:{value:24}});
  const history=pass(track,{...common,lastVP,lastWorld,reuse,advance,transforms:{value:null},
    lastId:{value:g.textures[2]},lastNormal:{value:g.textures[3]},lastDepth:{value:g.depthTexture}});
  const compose=pass(resolve,common,true),diagnose=pass(inspect,common);
  let registry:ReturnType<typeof bindIdentities>;
  let last=NaN,lastPPM=0,lastLight=NaN,lastWind=NaN;
  const eye=new Vector3(),position=new Vector3();
  const canvas=renderer.domElement;
  const active=()=>mode.value>=2;
  function prepare(){
    if(!registry){
      registry=bindIdentities(scene,lighting);
      history.uniforms.transforms!.value=registry.matrices;
    }
    mode.value=modes.indexOf(config.mode);
    probe.value=config.probe;
    if(probe.value!==0 && probe.value!==4 && probe.value!==7) mode.value=5;
    if(mode.value!==5 || probe.value===1 || probe.value===5) last=NaN;
  }
  function geometry(time:number){
    if(!active() && probe.value!==4 && probe.value!==7) return false;
    scale.value=probe.value===5?5:3;
    fine.setSize(w*scale.value,h*scale.value);
    renderer.setRenderTarget(fine);renderer.clear();renderer.render(scene,camera);
    if(probe.value===1 || probe.value===5) return true;
    draw(gather,candidates);
    if(mode.value>=3) draw(support,links);
    if(mode.value>=4) draw(fit,paths);
    if(mode.value===5){
      advance.value=time!==last;
      const ppm=sources.ppm.value as number;
      const turn=eye.dot(position.set(0,0,1).applyQuaternion(camera.quaternion));
      reuse.value=(config.drag || advance.value) && Math.abs(time-last)<.125 && lastPPM===ppm &&
        lighting.daylight===lastLight && lighting.wind===lastWind && turn>.999;
      registry.advance(reuse.value);
      draw(history,tracked);
      last=time;lastPPM=ppm;lastLight=lighting.daylight;lastWind=lighting.wind;
      eye.copy(position);
      lastVP.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      lastWorld.value.copy(sources.toWorld.value);
    }
    if(active()) draw(compose,g);
    return true;
  }
  function shade(time:number){
    if(probe.value){
      draw(probe.value===1||probe.value===5?sample:diagnose,lit);
      return true;
    }
    if(mode.value===0)return false;
    // Lock the nineteenth-batch shading pipeline across all visibility modes.
    // Only the previous reference uses the old label-history experiment.
    settings.drag=config.drag && mode.value===1;
    settings.temporal=mode.value===1;
    study.shade(time);
    return true;
  }
  const pixel=new Uint8Array(4);
  function pick(x:number,y:number){
    if(probe.value===1 || probe.value===5)return;
    const gl=renderer.getContext() as WebGL2RenderingContext;
    renderer.setRenderTarget(g);
    try {
      gl.readBuffer(gl.COLOR_ATTACHMENT2);
      gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      return registry.emitters.get(pixel[1]!+256*pixel[2]!+65536*pixel[3]!);
    } finally {gl.readBuffer(gl.COLOR_ATTACHMENT0);renderer.setRenderTarget(null);}
  }
  function dispose(){
    for(const t of [fine,candidates,links,paths,tracked])t.dispose();
    for(const m of [sample,gather,support,fit,history,compose,diagnose])m.dispose();
    registry?.matrices.dispose();study.dispose();
  }
  // Fractional camera sampler for controlled pan tests. The regular orbit and
  // presentation shift remain unchanged when it is at its zero detent.
  function offsetCamera(ppm:number){if(config.pan)camera.translateX(config.pan/ppm);}
  canvas.dataset.visibilityBytes=String(w*h*(3*3*20+5*4+7));
  return {prepare,geometry,shade,active,final:()=>!probe.value,pick,offsetCamera,dispose};
}
