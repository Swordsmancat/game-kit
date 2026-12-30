import {AlwaysDepth,GLSL3,NearestFilter,ShaderMaterial,WebGLRenderTarget,DepthTexture,type Mesh,type OrthographicCamera,type WebGLRenderer} from 'three';

export function target(w:number,h:number,count:number,depth=false) {
  return new WebGLRenderTarget(w,h,{count,depthBuffer:depth,depthTexture:depth?new DepthTexture(w,h):null,
    minFilter:NearestFilter,magFilter:NearestFilter,generateMipmaps:false});
}
export function pass(fragmentShader:string,uniforms:ShaderMaterial['uniforms'],depth=false) {
  return new ShaderMaterial({vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader,
    glslVersion:GLSL3,uniforms,depthTest:depth,depthWrite:depth,depthFunc:AlwaysDepth});
}
export function fullscreen(renderer:WebGLRenderer,screen:Mesh,camera:OrthographicCamera) {
  return (material:ShaderMaterial,output:WebGLRenderTarget)=>{
    screen.material=material;renderer.setRenderTarget(output);renderer.render(screen,camera);
  };
}
export function inputs(fine:WebGLRenderTarget,light:ShaderMaterial) {
  const {toWorld,depthSpan,ppm}=light.uniforms;
  return {toWorld:toWorld!,depthSpan:depthSpan!,ppm:ppm!,ids:{value:fine.textures[2]},
    zMap:{value:fine.depthTexture},pigment:{value:fine.texture},paintNormal:{value:fine.textures[1]},axisMap:{value:fine.textures[3]}};
}
export const surface=/* glsl */`
uniform sampler2D ids,pigment,axisMap;
uniform highp sampler2D zMap;
uniform mat4 toWorld;
uniform float ppm,depthSpan;
const vec3 mint=vec3(35,220,200)/255., gold=vec3(255,205,60)/255., purple=vec3(175,105,255)/255.;
int key(vec3 code){ivec3 v=ivec3(round(code*255.));return v.x+256*v.y+65536*v.z;}
struct Sample {int id; float z; vec3 n;};
Sample readSample(ivec2 p){
  float z=texelFetch(zMap,p,0).r;
  return Sample(z>=1.?0:key(texelFetch(ids,p,0).gba),z,texelFetch(axisMap,p,0).xyz*2.-1.);
}
bool coplanar(Sample a, Sample b, ivec2 subDelta){
  if(a.id!=b.id) return false;
  if(a.id==0) return true;
  if(dot(a.n,b.n)<.86) return false;
  vec3 r=mat3(toWorld)*vec3(vec2(subDelta)/vec2(textureSize(zMap,0)),b.z-a.z)*2.*ppm;
  return max(abs(dot(a.n,r)),abs(dot(b.n,r)))<.26+.006*length(r);
}
float gray(ivec2 p){return .055+.35*dot(texelFetch(pigment,p,0).rgb,vec3(.299,.587,.114));}
`;
export const survey=/* glsl */`${surface}
uniform int scale;
layout(location=0) out vec4 result;
void main(){
  ivec2 mid=ivec2(gl_FragCoord.xy)*scale+scale/2;
  Sample a=readSample(mid);
  vec4 paint=texelFetch(pigment,mid,0);
  float tag=texelFetch(ids,mid,0).r;
  bool crease=false, material=false;
  for(int i=0;i<scale*scale;i++){
    ivec2 d=ivec2(i%scale,i/scale)-scale/2;
    if(d==ivec2(0)) continue;
    ivec2 p=mid+d;
    Sample b=readSample(p);
    if(b.id!=a.id) {result=vec4(vec3(255,145,40)/255.,1.);return;}
    if(a.id==0) continue;
    crease=crease || !coplanar(a,b,d);
    vec3 diff=abs(texelFetch(pigment,p,0).rgb-paint.rgb);
    material=material || max(diff.r,max(diff.g,diff.b))>.115 || texelFetch(ids,p,0).r!=tag;
  }
  result=vec4(crease?mint:material?purple:vec3(gray(mid)),1.);
}`;
