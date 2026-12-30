import {Matrix4,Mesh,OrthographicCamera,PlaneGeometry,WebGLRenderer} from 'three';
import {fullscreen,pass,target} from '../twentieth/samples';
import {collect,link} from './regions';
import {tidy} from './boundary';

// Isolate palette decisions from scene lighting. A single front-facing sheet
// has two one-step ramps followed by narrow strokes and isolated inlays.
const sheet=/* glsl */`
layout(location=0) out vec4 paint;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 tag;
layout(location=3) out vec4 axis;
void main(){
  int x=int(gl_FragCoord.x),y=int(gl_FragCoord.y);
  bool seam=y>=224 && x%12==5;
  paint=vec4(.5);normal=vec4(.5,.5,1.,0.);axis=vec4(.5,.5,1.,4./255.);
  tag=vec4(0.,seam?2.:1.,0.,0.)/255.;gl_FragDepth=.5;
}`;
const swatches=/* glsl */`
uniform float phase;
uniform bool chromatic;
layout(location=0) out vec4 label;
void main(){
  int x=int(gl_FragCoord.x),y=int(gl_FragCoord.y);
  float edge=7.25+.25*float(x)+phase;
  bool lit;
  if(y<64)lit=float(y)<edge;
  else if(y<128)lit=float(y-64)<edge+.93*sin(float(x)*1.83);
  else if(y<160)lit=y==135 || (y>=144 && y!=151);
  else if(y<192)lit=y-163==x%26;
  else if(y<224)lit=(x%12==5 && y%8==4);
  else lit=x%12==5;
  float band=lit && !chromatic?9.:8.;
  label=vec4(band*17.,128.,lit && chromatic?137.:128.,band)/255.;
}`;
const channels=/* glsl */`
uniform sampler2D original,groups,clean;
uniform bool chromatic;
layout(location=0) out vec4 rgb;
float code(vec4 c){return chromatic?step(132./255.,c.b):step(8.5/255.,c.a);}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  rgb=vec4(code(texelFetch(original,p,0)),code(texelFetch(groups,p,0)),code(texelFetch(clean,p,0)),1.);
}`;
export function run(){
  const w=192,h=256,renderer=new WebGLRenderer();renderer.autoClear=false;
  const draw=fullscreen(renderer,new Mesh(new PlaneGeometry(2,2)),new OrthographicCamera());
  const g=target(w,h,4,true),one=()=>target(w,h,1),original=one(),edges=one(),rows=one(),groups=one(),clean=one(),rgb=one();
  const phase={value:0},chromatic={value:false};
  const common={original:{value:original.texture},edges:{value:edges.texture},groups:{value:groups.texture},clean:{value:clean.texture},chromatic};
  const graph=pass(link,{...common,ids:{value:g.textures[2]},axisMap:{value:g.textures[3]},paintNormal:{value:g.textures[1]},
    zMap:{value:g.depthTexture},pigment:{value:g.texture},toWorld:{value:new Matrix4().makeScale(w/2,h/2,16)},ppm:{value:1}});
  const input=pass(swatches,{phase,chromatic});
  const horizontal=pass(collect,{...common,rows:common.original,vertical:{value:false}});
  const vertical=pass(collect,{...common,rows:{value:rows.texture},vertical:{value:true}});
  const boundary=pass(tidy,common),show=pass(channels,common);
  draw(pass(sheet,{},true),g);
  const data=new Uint8Array(w*h*4),results=[];
  for(const tint of [false,true]){
    chromatic.value=tint;
    const scores=['input','groups','clean'].map(mode=>({mode,line:0,rough:0,backsteps:0,stroke:0,diagonal:0,dots:0,seam:0}));
    for(let step=0;step<8;step++){
      phase.value=step/8;
      draw(input,original);draw(graph,edges);draw(horizontal,rows);draw(vertical,groups);draw(boundary,clean);draw(show,rgb);
      renderer.readRenderTargetPixels(rgb,0,0,w,h,data);
      scores.forEach((s,k)=>{
        let last=0;
        for(let x=4;x<w-4;x++){
          let height=0;
          for(let y=0;y<h;y++){
            const at=4*(y*w+x),v=data[at+k]!/255;
            const mismatch=Number(data[at+k]!==data[at]);
            if(y<64)s.line+=mismatch;
            else if(y<128){height+=v;s.rough+=Number(data[at+k]!==data[at-64*w*4]);}
            else if(y<160)s.stroke+=mismatch;
            else if(y<192 && x%26>=2 && x%26<24)s.diagonal+=mismatch;
            else if(y>=192 && y<224)s.dots+=v;
            else if(y>=225)s.seam+=mismatch;
          }
          if(height<last)s.backsteps++;
          last=height;
        }
      });
    }
    results.push({channel:tint?'chroma':'lightness',scores});
  }
  renderer.dispose();return {width:w,height:h,phases:8,results};
}
