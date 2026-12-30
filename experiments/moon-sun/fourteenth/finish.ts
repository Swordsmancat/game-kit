import { ShaderMaterial, type Mesh, type OrthographicCamera, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { mask } from '../eleventh/study';
import { roles } from '../twelfth/roles';
import { indexShader, paletteTexture } from './palette';
import { styleStrokes } from './strokes';

// One synchronous vote. Never replace a cell with an averaged colour, nor
// spread replacement pixels by feeding an already modified row back in.
const clusters=/* glsl */ `
uniform sampler2D normals;
uniform highp sampler2D depths;
uniform float ppm, depthSpan;
uniform int studyMask;
const ivec2 rim[8]=ivec2[8](ivec2(1,0),ivec2(1,1),ivec2(0,1),ivec2(-1,1),
                           ivec2(-1,0),ivec2(-1,-1),ivec2(0,-1),ivec2(1,-1));
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 c=texelFetch(frame,p,0).rgb;
  gl_FragColor=vec4(c,1.);
  vec2 part=texelFetch(parts,p,0).gb;
  int r=int(part.x*255.+.5);
  bool organic=r==P_ground || r==P_leaves || r==P_bark || r==P_grass;
  if(!organic && r!=P_stone && r!=P_cloth && r!=P_hood && r!=P_post && r!=P_shade) return;
  vec4 plane=texelFetch(normals,p,0);
  if(plane.w>.25 || max(max(c.r,c.g),c.b)>.87) return;
  vec3 n=normalize(plane.xyz*2.-1.);
  float z=texelFetch(depths,p,0).r;
  // Exact support in indexed mode. In the independent trial tiny RGB
  // differences from light shafts can belong to the same shade.
  float epsilon=(studyMask & 1024)!=0 ? .000001 : .00065;
  vec3 neighbours[8];
  int valid=0, matching=0, same=0, count=0, balance=0;
  vec3 candidate=c;
  for(int i=0;i<8;i++) {
    ivec2 q=p+rim[i];
    if(texelFetch(parts,q,0).gb!=part) continue;
    float gap=abs(z-texelFetch(depths,q,0).r)*depthSpan*ppm;
    if(gap>3.3 || dot(n,texelFetch(normals,q,0).rgb*2.-1.)<.945) continue;
    vec3 chip=texelFetch(frame,q,0).rgb;
    vec3 d=chip-c;
    if(dot(d,d)>(organic?.036:.022)) continue;
    neighbours[i]=chip;
    valid|=1<<i;
    count++;
    if(dot(d,d)<epsilon) {
      matching|=1<<i;
      // Two neighbours on opposite sides are a line, even on a diagonal.
      same++;
      if((matching & (matching>>4))!=0 || same>=3) return;
    }
    if(balance==0) candidate=chip;
    vec3 delta=chip-candidate;
    balance+=dot(delta,delta)<epsilon ? 1 : -1;
  }
  if(count<5 || balance==0 || c==candidate) return;
  int support=0, adjacent=0;
  for(int i=0;i<8;i++) {
    if((valid & (1<<i))==0) continue;
    vec3 d=neighbours[i]-candidate;
    if(dot(d,d)<epsilon) {
      support++;
      if(i%2==0) adjacent++;
    }
  }
  if(support*2>count && support>=4 && adjacent>=2) gl_FragColor=vec4(candidate,1.);
}`;

export function createFinish(g:WebGLRenderTarget,lit:WebGLRenderTarget,light:ShaderMaterial,present:ShaderMaterial) {
  styleStrokes(light);
  const scratch=lit.clone();
  const pigments=paletteTexture();
  function pass(source:string,extra:ShaderMaterial['uniforms']) {
    return new ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:present.vertexShader,
      uniforms:{frame:{value:lit.texture},parts:{value:g.textures[2]},...extra},
      fragmentShader:`${roles}\nuniform sampler2D frame, parts;\n${source}`});
  }
  const index=pass(indexShader,{pigments:{value:pigments}});
  const gather=pass(clusters,{normals:{value:g.textures[1]},depths:{value:g.depthTexture},
    ppm:light.uniforms.ppm!,depthSpan:light.uniforms.depthSpan!,studyMask:mask});
  // The original exposure and saturation are both 1 for the four pond skies.
  // Index after shafts and haze, before the nearest-neighbour viewport copy.
  function draw(renderer:WebGLRenderer,camera:OrthographicCamera,screen:Mesh) {
    let frame=lit;
    if(mask.value&1024) {
      screen.material=index;
      renderer.setRenderTarget(scratch);
      renderer.render(screen,camera);
      frame=scratch;
    }
    if(mask.value&2048) {
      gather.uniforms.frame!.value=frame.texture;
      frame=frame===lit ? scratch : lit;
      screen.material=gather;
      renderer.setRenderTarget(frame);
      renderer.render(screen,camera);
    }
    present.uniforms.frame!.value=frame.texture;
  }
  function dispose() {
    index.dispose(); gather.dispose(); scratch.dispose(); pigments.dispose();
  }
  return {draw,dispose};
}
