import {DataTexture,FloatType,Matrix4,Mesh,OrthographicCamera,PlaneGeometry,RGBAFormat,Vector3,WebGLRenderer} from 'three';
import {fullscreen,pass,target} from '../twentieth/samples';
import {organise} from '../twenty-second/seams';
import {accumulate} from './age';
import {ribbon,rebuild} from './ink';
import {simplify} from './shapes';

// Hold a long contour and a thin rod against a plane, then change only the
// far object's identity or depth. A moving camera should not extend either track.
const sheet=/* glsl */`
uniform int scale,variant;
layout(location=0) out vec4 colour;
layout(location=1) out vec4 normal;
layout(location=2) out vec4 ids;
layout(location=3) out vec4 axis;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)/scale;
  int x=p.x,y=p.y;
  bool front=x<=19 || (x==20 && (y==48 || y==49)) || x==28 || (x>=36 && x<=37 && abs(y-48)<=1);
  float glow=float(x==19 && y==20);
  int id=front?1:variant==1?3:2;
  colour=vec4(.5);normal=vec4(.5,.5,1.,glow);ids=vec4(0.,float(id),0.,0.)/255.;
  axis=vec4(.5,.5,1.,4./255.);
  gl_FragDepth=front?.25:variant==2?.72:.5;
}`;
const lightMap=/* glsl */`
uniform bool invertMask;
uniform int phase;
layout(location=0) out vec4 unused;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int x=p.x-48,y=p.y;
  int ramp=8+(x+phase)/4;
  bool shade=y<ramp || y==ramp+12 || y==45 || (abs(y-56)<=1 && abs(x-24)<=1) ||
    (y>=68 && y<=69 && x%16>=6 && x%16<=9) || (y>=80 && y<=87 && x>=12 && x<=35);
  if(invertMask)shade=!shade;
  gl_FragDepth=shade?.15:.85;unused=vec4(0.);
}`;
const solid=/* glsl */`layout(location=0) out vec4 c;void main(){c=vec4(4./255.);}`;
const preview=/* glsl */`uniform sampler2D decisions;
${rebuild}
layout(location=0) out vec4 rgb;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float old=p.x==19 && p.y==48?0.:1.;
  rgb=vec4(rebuilt(old),texelFetch(strokes,p,0).rgb);
}`;
export function run(){
  const w=96,h=96,renderer=new WebGLRenderer();renderer.autoClear=false;
  const draw=fullscreen(renderer,new Mesh(new PlaneGeometry(2,2)),new OrthographicCamera());
  const g=target(w,h,4,true),fine=target(w*3,h*3,4,true),atlas=target(w,h,1,true);
  const single=()=>target(w,h,1),choice=single(),plan=single(),shaped=single(),lines=single(),display=single();
  const one=single(),two=single(),buffer=new Uint8Array(w*h*4);
  const scale={value:1},variant={value:0},phase={value:0},invertMask={value:false};
  const geometry=pass(sheet,{scale,variant},true),shadows=pass(lightMap,{phase,invertMask},true);
  const world=new Matrix4().makeScale(w/16,h/16,8),projection=world.clone().invert();
  const inputs=(t:typeof g)=>({ids:{value:t.textures[2]},zMap:{value:t.depthTexture},pigment:{value:t.texture},
    axisMap:{value:t.textures[3]},paintNormal:{value:t.textures[1]},toWorld:{value:world},ppm:{value:8},depthSpan:{value:16}});
  const sunlight={...inputs(g),sun:{value:new Vector3(0,0,1)},solarMatrix:{value:projection},solarDepth:{value:atlas.depthTexture},bias:{value:0}};
  const decide=pass(organise,{...sunlight,lightOn:{value:true},bridgeOn:{value:true}}),decisions={value:plan.texture};
  const change=pass(simplify,{...sunlight,decisions});
  draw(geometry,g);draw(pass(solid,{}),choice);
  const moving={value:false},ages={value:two.texture},motion=new Matrix4();
  const matrix=new DataTexture(new Float32Array(motion.elements),4,1,RGBAFormat,FloatType);matrix.needsUpdate=true;
  const project=pass(accumulate,{...inputs(fine),ages,selected:{value:choice.texture},oldId:{value:g.textures[2]},
    oldAxis:{value:g.textures[3]},oldDepth:{value:g.depthTexture},transforms:{value:matrix},lastVP:{value:projection},
    lastWorld:{value:world},advance:{value:false},reuse:moving});
  const outline=pass(ribbon,{...inputs(g),ages,moving});
  const resolve=pass(preview,{decisions,strokes:{value:lines.texture}});
  const read=(t:typeof g)=>renderer.readRenderTargetPixels(t,0,0,w,h,buffer);
  const red=(x:number,y:number)=>buffer[4*(y*w+x)]!;
  const run=[];scale.value=3;
  draw(shadows,atlas);draw(decide,plan);
  for(const sample of [0,0,0,1,0,2,0]){
    variant.value=sample;draw(geometry,fine);
    const out=ages.value===two.texture?one:two;
    draw(project,out);ages.value=out.texture;read(out);
    const age=red(19,35);
    scale.value=1;draw(geometry,g);scale.value=3;
    draw(outline,lines);draw(resolve,display);read(display);
    run.push({sample,age,straight:red(19,35),rod:red(28,35),emitter:red(19,20),
      bump:red(20,48),inward:red(19,48),short:red(37,48)});
    moving.value=true;
  }
  moving.value=false;draw(project,one.texture===ages.value?two:one);read(one.texture===ages.value?two:one);
  const reset=red(19,35);
  const shapes=[];
  for(const negative of [false,true]){
    invertMask.value=negative;
    const diff={negative,halfPlane:0,stair:0,line:0,wide:0,smallBefore:0,smallAfter:0};
    for(let step=0;step<4;step++){
      phase.value=step;draw(shadows,atlas);draw(decide,plan);draw(change,shaped);
      read(plan);const before=buffer.slice();read(shaped);
      for(let x=54;x<90;x++)for(let y=6;y<90;y++){
        const old=before[4*(y*w+x)]!,now=red(x,y),changed=Number(now!==old);
        const edge=8+Math.floor((x-48+step)/4);
        if(y<edge+6)diff.halfPlane+=changed;
        else if(y<40)diff.stair+=changed;
        else if(y<51)diff.line+=changed;
        else if(y>=76)diff.wide+=changed;
        else {diff.smallBefore+=Number(old===(negative?255:0));diff.smallAfter+=Number(now===(negative?255:0));}
      }
    }
    shapes.push(diff);
  }
  renderer.dispose();return {run,reset,shapes};
}
