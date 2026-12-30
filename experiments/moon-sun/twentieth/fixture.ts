import {DataTexture, FloatType, Matrix4, Mesh, OrthographicCamera, PlaneGeometry, RGBAFormat, WebGLRenderer} from 'three';
import {fullscreen,pass,target} from './samples';
import {connect,reduceSamples,grid} from './candidates';
import {contour} from './contour';
import {track} from './tracking';
import {resolve} from './resolve';

// A small analytic orthographic scene. Each ray hits exactly one opaque plane.
// From bottom to top: a subpixel rod and slit, straight edge, perturbed line,
// arc with a subpixel corrugation, and a screen passing over a third plane.
const scene=/* glsl */`
uniform float pan,diameter,screenX;
layout(location=0) out vec4 paint;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 tag;
layout(location=3) out vec4 plane;
void main(){
  vec2 p=gl_FragCoord.xy/3.;
  float x=p.x+pan,y=p.y, ripple=.17*sin(x*1.55);
  int id=1;
  if(y<48.){
    float u=x-.21*y;
    if(abs(u-21.)<diameter*.5 || (u>46. && u<91. && abs(u-66.)>=diameter*.5))id=2;
    // Short segments interrupted by gaps. Tiny reversible camera motion
    // straddles the half-coverage tie at several phases of the same slope.
    if(x>100. && x<150. && mod(y,8.)<6. && x<114.5+.4*(y-.5))id=2;
  }else if(y<96.){
    if(y<53.+.21*x)id=2;
  }else if(y<144.){
    if(y<101.+.21*x+ripple)id=2;
  }else if(y<192.){
    if(y<48.+sqrt(136.*136.-(x-80.)*(x-80.))+ripple)id=2;
  }else{
    if(mod(x,12.)<4.)id=2;
    if(x>=screenX && x<screenX+26.)id=3;
  }
  gl_FragDepth=1.-float(id)*.2;
  paint=vec4(float(id)/255.,0.,0.,1.);normal=plane=vec4(.5,.5,1.,1.);
  tag=vec4(0.,0.,float(id)/255.,0.);
}`;
const read=/* glsl */`${grid}
uniform sampler2D options,links,paths,tracked;
layout(location=0) out vec4 result;
float pick(ivec2 p,sampler2D layer){return texelFetch(pigment,ray(p,int(round(texelFetch(layer,p,0).r*255.))),0).r;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  result=vec4(pick(p,options),pick(p,links),pick(p,paths),pick(p,tracked));
}`;

export function run(){
  const w=160,h=224,renderer=new WebGLRenderer();renderer.autoClear=false;
  const draw=fullscreen(renderer,new Mesh(new PlaneGeometry(2,2)),new OrthographicCamera());
  const fine=target(3*w,3*h,4,true),g=target(w,h,4,true),gather=target(w,h,2),links=target(w,h,1),
    paths=target(w,h,1),tracked=target(w,h,1),result=target(w,h,1);
  const pan={value:0},diameter={value:0},screenX={value:0},reuse={value:false};
  const world=new Matrix4().makeScale(w/2,h/2,16),lastWorld=new Matrix4(),lastVP=new Matrix4();
  const data=new Float32Array(64);
  for(let i=0;i<4;i++)new Matrix4().toArray(data,i*16);
  const transforms=new DataTexture(data,4,4,RGBAFormat,FloatType);transforms.needsUpdate=true;
  const uniforms={ids:{value:fine.textures[2]},axisMap:{value:fine.textures[3]},paintNormal:{value:fine.textures[1]},
    zMap:{value:fine.depthTexture},pigment:{value:fine.texture},toWorld:{value:world},ppm:{value:1},depthSpan:{value:32},
    lastId:{value:g.textures[2]},lastNormal:{value:g.textures[3]},lastDepth:{value:g.depthTexture},
    options:{value:gather.texture},shapes:{value:gather.textures[1]},links:{value:links.texture},paths:{value:paths.texture},
    tracked:{value:tracked.texture},lastVP:{value:lastVP},lastWorld:{value:lastWorld},transforms:{value:transforms},
    reach:{value:24},mode:{value:5},advance:{value:true},reuse};
  const rays=pass(scene,{pan,diameter,screenX},true),area=pass(reduceSamples,uniforms),structure=pass(connect,uniforms),
    stairs=pass(contour,uniforms),stable=pass(track,uniforms),compose=pass(resolve,uniforms,true),inspect=pass(read,uniforms);
  const bytes=new Uint8Array(w*h*4),frames:string[]=[];
  const shifts=Array.from({length:33},(_,i)=>(16-Math.abs(i-16))/8);
  for(let i=0;i<9;i++)shifts.push(i%2 ? .035 : -.035);
  const widths=[.4,.65,1.2];
  for(const d of widths){
    diameter.value=d;reuse.value=false;
    for(const [i,shift] of shifts.entries()){
      if(i===33)reuse.value=false;
      pan.value=shift;world.setPosition(shift,0,0);
      const next=53.+9.*shift;
      data[3*16+12]=screenX.value-next;transforms.needsUpdate=true;screenX.value=next;
      draw(rays,fine);draw(area,gather);draw(structure,links);draw(stairs,paths);draw(stable,tracked);
      draw(compose,g);draw(inspect,result);
      lastWorld.copy(world);lastVP.copy(world).invert();reuse.value=true;
      renderer.readRenderTargetPixels(result,0,0,w,h,bytes);
      let raw='';
      for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
      frames.push(btoa(raw));
    }
  }
  renderer.dispose();
  return {w,h,widths,shifts,frames};
}
