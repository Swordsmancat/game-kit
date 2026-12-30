import { Mesh, type OrthographicCamera, type Scene, type WebGLRenderer } from 'three';
import { splice } from '../eleventh/study';
import { createProof as previous } from '../fifteenth/coverage';
import { drawings, mode, subject, tags } from './study';

const compose=/* glsl */ `
${tags}
uniform sampler2D brushParts,brushColor,brushNormal;
uniform highp sampler2D brushDepth;
uniform int experiment;
void main() {
  resolveOriginal();
  if(experiment==0) return;
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 next=texelFetch(brushParts,p,0);
  int stamp=int(next.a*255.+.5);
  if((stamp&192)!=PAINTED) return;
  float z=texelFetch(brushDepth,p,0).r;
  if(experiment==1) {
    // Preserve every occupied cell of the original visible shape. Frame
    // and glass can exchange cells, the post and the surrounding sky cannot.
    int old=int(info.a*255.+.5)&240;
    if((stamp&48)==WILLOW ? old!=WILLOW : old!=FRAME && old!=GLASS) return;
  } else if(z>=gl_FragDepth) return;
  info=next;
  base=texelFetch(brushColor,p,0);
  normal=texelFetch(brushNormal,p,0);
  gl_FragDepth=z;
}`;

export function createProof(...args:Parameters<typeof previous>) {
  const [frame,target]=args;
  const proof=previous(...args), {tidy}=proof;
  const brush=target(frame.width,frame.height,3,true);
  Object.assign(tidy.uniforms,{experiment:mode,brushParts:{value:brush.textures[2]},brushColor:{value:brush.textures[0]},
    brushNormal:{value:brush.textures[1]},brushDepth:{value:brush.depthTexture}});
  tidy.fragmentShader=splice(tidy.fragmentShader,'void main() {','void resolveOriginal() {')+compose;
  let drawing:Scene|undefined;
  function draw(renderer:WebGLRenderer,scene:Scene,camera:OrthographicCamera) {
    if(!drawing) {
      drawing=drawings.get(scene)!;
      for(const mesh of drawing.children) if(mesh instanceof Mesh) {
        Object.assign(mesh.material.uniforms,{ppm:tidy.uniforms.ppm,depthSpan:tidy.uniforms.depthSpan});
      }
    }
    if(mode.value) {
      for(const mesh of drawing.children) if(mesh instanceof Mesh) {
        mesh.visible=!!(subject.value & (mesh.material.uniforms.fixtureNumber ? 2 : 1));
      }
      renderer.setRenderTarget(brush);
      renderer.clear();
      renderer.render(drawing,camera);
    }
    proof.draw(renderer,scene,camera);
  }
  function pick(renderer:WebGLRenderer,x:number,y:number) {
    return proof.pick(renderer,x,y)&15;
  }
  function dispose() {
    if(drawing) for(const mesh of drawing.children) if(mesh instanceof Mesh) {
      mesh.geometry.dispose(); mesh.material.dispose();
    }
    brush.dispose(); proof.dispose();
  }
  return {...proof,draw,pick,dispose};
}
