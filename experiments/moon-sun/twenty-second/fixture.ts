import {Matrix4,Mesh,OrthographicCamera,PlaneGeometry,Vector3,WebGLRenderer} from 'three';
import {fullscreen,pass,target} from '../twentieth/samples';
import {organise} from './seams';

// One atlas texel per output pixel. Each 32-row band tests a different
// arrangement. The inclined receiver rises by 3.125 depth pixels per cell.
const coordinates=/* glsl */`
int x=int(gl_FragCoord.x),y=int(gl_FragCoord.y)%32;
int band=int(gl_FragCoord.y)/32,u=x%16;
float ramp=.5+3.125*float(u-8)/128.;
`;
const receivers=/* glsl */`
layout(location=0) out vec4 pigment;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 ids;
layout(location=3) out vec4 axis;
void main(){
  ${coordinates}
  bool patchCell=u>=7 && u<=(band==10?7:8) && (band==9 || (y>=14 && y<=16));
  bool front=band>=6 && band<=10 && patchCell;
  bool hot=front && band==8;
  vec3 n=band==11?normalize(vec3(-3.125,0.,1.)):vec3(0.,0.,1.);
  pigment=vec4(vec3(front && band==7?.85:.35),1.);
  normal=vec4(n*.5+.5,float(hot));axis=vec4(normal.xyz,4./255.);
  ids=vec4(0.,front?2.:1.,0.,0.)/255.;
  gl_FragDepth=band==11?ramp:.5-(front?4./128.:0.);
}`;
const shadows=/* glsl */`
uniform float phase;
uniform bool inverse;
layout(location=0) out vec4 colour;
void main(){
  ${coordinates}
  float edge=7.5+float(x)/8.+phase;
  bool dotCell=u==7 && y==15;
  bool dark=false;
  if(band==0)dark=float(y)<edge;
  if(band==1)dark=y==int(edge);
  if(band==2)dark=y==15;
  if(band==3)dark=y==4+x%24;
  if(band==4 || band==8 || band==11)dark=dotCell;
  if(band==5)dark=float(y)<edge+.93*sin(float(x)*1.83);
  if(inverse)dark=!dark;
  colour=vec4(1.);
  gl_FragDepth=band==11?ramp+(dark?-.006:.006):(dark?.25:.75);
}`;
export function run(){
  const w=128,h=32*12,renderer=new WebGLRenderer();renderer.autoClear=false;
  const draw=fullscreen(renderer,new Mesh(new PlaneGeometry(2,2)),new OrthographicCamera());
  const g=target(w,h,4,true),atlas=target(w,h,1,true),plan=target(w,h,1);
  const phase={value:0},inverse={value:false},world=new Matrix4().makeScale(w/16,h/16,8);
  const sunMap=pass(shadows,{phase,inverse},true);
  const solve=pass(organise,{ids:{value:g.textures[2]},axisMap:{value:g.textures[3]},paintNormal:{value:g.textures[1]},
    zMap:{value:g.depthTexture},pigment:{value:g.texture},toWorld:{value:world},ppm:{value:8},depthSpan:{value:16},
    solarMatrix:{value:world.clone().invert()},solarDepth:{value:atlas.depthTexture},sun:{value:new Vector3(0,0,1)},
    bias:{value:0},lightOn:{value:true},bridgeOn:{value:true}});
  draw(pass(receivers,{},true),g);
  const data=new Uint8Array(w*h*4),results=[];
  for(const inverted of [false,true]){
    inverse.value=inverted;
    const changed={halfPlane:0,staircase:0,straight:0,diagonal:0,emission:0,slopeWeights:0};
    const rough={before:0,after:0},dots={input:0,remaining:0,slopeRemaining:0};
    const samples:Record<string,number[]>={};
    for(let step=0;step<8;step++){
      phase.value=step/8;draw(sunMap,atlas);draw(solve,plan);
      renderer.readRenderTargetPixels(plan,0,0,w,h,data);
      for(let x=2;x<w-2;x++)for(let y=2;y<30;y++){
        const at=4*(y*w+x),stride=4*32*w;
        const delta=(band:number)=>Number(data[at+band*stride]!==data[at+band*stride+1]);
        changed.halfPlane+=delta(0);changed.staircase+=delta(1);changed.straight+=delta(2);
        if(x%24>=2 && x%24<22)changed.diagonal+=delta(3);
        const expected=data[at+1];
        rough.before+=Number(data[at+5*stride+1]!==expected);
        rough.after+=Number(data[at+5*stride]!==expected);
        changed.emission+=delta(8);
        if(x%16>=2 && x%16<14){
          const empty=inverted?0:255;
          dots.input+=Number(data[at+4*stride+1]!==empty);
          dots.remaining+=Number(data[at+4*stride]!==empty);
          dots.slopeRemaining+=Number(data[at+11*stride]!==empty);
          changed.slopeWeights+=Number(data[at+11*stride+2]!==255 || data[at+11*stride+3]!==255);
        }
      }
    }
    for(const [i,name] of ['similar','contrasting','emissive','long','thin'].entries()){
      const at=4*(((6+i)*32+15)*w+7);
      samples[name]=[data[at+2]!,data[at-4+3]!]; // near stroke, far contact
    }
    results.push({inverted,changed,rough,dots,samples});
  }
  renderer.dispose();return {width:w,height:h,phases:8,results};
}
