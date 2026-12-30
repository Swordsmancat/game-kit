import { AlwaysDepth, GLSL3, Mesh, PlaneGeometry, RedFormat, ShaderMaterial,
  type OrthographicCamera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { mask } from '../eleventh/study';
import { roles } from './roles';
import { regularize } from './lines';

const channels=/* glsl */ `
${roles}
uniform sampler2D pigment, orientation, parts;
uniform highp sampler2D depths;
layout(location=0) out vec4 base;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 info;
ivec2 piece(vec4 attr) { return ivec2(attr.gb*255.+.5); }
void copyCell(ivec2 p) {
  info=texelFetch(parts,p,0);
  base=texelFetch(pigment,p,0);
  normal=texelFetch(orientation,p,0);
  gl_FragDepth=texelFetch(depths,p,0).r;
}`;

// The central ray has the original sample footprint (particularly important for
// the one-row water highlights). Four quarter-cell rays compete only at joins.
const vote=/* glsl */ `
uniform sampler2D finePigment, fineOrientation, fineParts;
uniform highp sampler2D fineDepths;
float rankPart(int r) {
  if (r==P_eyes || r==P_sword || r==P_glass) return 3.45;
  if (r==P_trim || r==P_inlay || r==P_post) return 2.45;
  if (r==P_metal || r==P_copper || r==P_face) return 1.85;
  if (r==P_body || r==P_cloth || r==P_hood || r==P_shade || r==P_lining) return 1.52;
  if (r==P_grass || r==P_reed) return .62;
  return 1.;
}
ivec2 corner(int i) { return ivec2(i%2,i/2); }
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  ivec2 keys[5];
  keys[0]=piece(texelFetch(parts,p,0));
  bool same=true;
  for(int j=1;j<=4;j++) {
    keys[j]=piece(texelFetch(fineParts,p*2+corner(j-1),0));
    if(keys[j]!=keys[0]) same=false;
  }
  if(same || keys[0].x==P_rain) { copyCell(p); return; }
  int best=0;
  float peak=-1.;
  for(int i=0;i<5;i++) {
    if(keys[i].x==P_rain) continue;
    float score=keys[0]==keys[i] ? 1.45 : 0.;
    for(int j=1;j<=4;j++) if(keys[j]==keys[i]) score+=1.;
    score*=rankPart(keys[i].x);
    if(score>peak) { peak=score; best=i; }
  }
  if(best==0) { copyCell(p); return; }
  ivec2 q=p*2+corner(best-1);
  info=texelFetch(fineParts,q,0);
  base=texelFetch(finePigment,q,0);
  normal=texelFetch(fineOrientation,q,0);
  gl_FragDepth=texelFetch(fineDepths,q,0).r;
}`;

type Target=(width:number,height:number,count:number,depth:boolean)=>WebGLRenderTarget;
export function createProof(frame:WebGLRenderTarget, target:Target, extra?:{coverage:number;lines:number}) {
  const {width,height}=frame;
  const scratch=target(width,height,extra ? 4 : 3,true);
  if(extra) scratch.textures[3]!.format=RedFormat;
  const fine=target(width*2,height*2,3,true);
  function pass(src:WebGLRenderTarget, source:string, extra={}) {
    return new ShaderMaterial({
      glslVersion:GLSL3, depthFunc:AlwaysDepth,
      uniforms:{pigment:{value:src.textures[0]},orientation:{value:src.textures[1]},
        parts:{value:src.textures[2]},depths:{value:src.depthTexture},...extra},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:channels+'\n'+source,
    });
  }
  const resolve=pass(scratch,vote,{finePigment:{value:fine.textures[0]},fineOrientation:{value:fine.textures[1]},
    fineParts:{value:fine.textures[2]},fineDepths:{value:fine.depthTexture}});
  const tidy=pass(scratch,regularize);
  const quad=new Mesh(new PlaneGeometry(2,2),resolve);
  quad.frustumCulled=false;
  const samples=32|(extra?.coverage??0), contours=128|(extra?.lines??0);
  const active=()=>!!(mask.value & (samples|contours));
  function draw(renderer:WebGLRenderer,scene:Scene,camera:OrthographicCamera) {
    const priority=!!(mask.value&samples), lines=!!(mask.value&contours);
    // Only the extended resolve shader writes the extra scratch attachment.
    // Its companion pass always returns the three original channels to frame.
    const paired=!!extra && (priority || lines);
    const first=paired || priority===lines ? frame : scratch;
    renderer.setRenderTarget(first);
    renderer.clear();
    renderer.render(scene,camera);
    if(priority) {
      renderer.setRenderTarget(fine);
      renderer.clear();
      renderer.render(scene,camera);
    }
    if(priority || paired) {
      resolve.uniforms.pigment!.value=first.textures[0];
      resolve.uniforms.orientation!.value=first.textures[1];
      resolve.uniforms.parts!.value=first.textures[2];
      resolve.uniforms.depths!.value=first.depthTexture;
      quad.material=resolve;
      renderer.setRenderTarget(lines || paired ? scratch : frame);
      renderer.render(quad,camera);
    }
    if(lines || paired) {
      quad.material=tidy;
      renderer.setRenderTarget(frame);
      renderer.render(quad,camera);
    }
  }
  const pixel=new Uint8Array(4);
  function pick(renderer:WebGLRenderer,x:number,y:number) {
    const gl=renderer.getContext() as WebGL2RenderingContext;
    renderer.setRenderTarget(frame);
    try {
      gl.readBuffer(gl.COLOR_ATTACHMENT2);
      gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      return pixel[3]!;
    } finally {
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      renderer.setRenderTarget(null);
    }
  }
  function dispose() {
    quad.geometry.dispose(); resolve.dispose(); tidy.dispose();
    scratch.dispose(); fine.dispose();
  }
  return {draw,active,pick,dispose,resolve,tidy,coverage:scratch.textures[3]};
}
