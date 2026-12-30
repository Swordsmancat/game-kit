import {grid} from './candidates';

const select=/* glsl */`${grid}
uniform sampler2D options,links,paths,tracked,paintNormal;
uniform int mode;
int winner(ivec2 p){
  if(mode==2)return int(round(texelFetch(options,p,0).r*255.));
  if(mode==3)return int(round(texelFetch(links,p,0).r*255.));
  if(mode==4)return int(round(texelFetch(paths,p,0).r*255.));
  return int(round(texelFetch(tracked,p,0).r*255.));
}`;
export const resolve=/* glsl */`${select}
layout(location=0) out vec4 base;
layout(location=1) out vec4 directions;
layout(location=2) out vec4 tagAndId;
layout(location=3) out vec4 plane;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int choice=winner(p);
  ivec2 q=ray(p,choice);
  gl_FragDepth=texelFetch(zMap,q,0).r;
  base=texelFetch(pigment,q,0);
  directions=texelFetch(paintNormal,q,0);
  tagAndId=texelFetch(ids,q,0);
  plane=vec4(texelFetch(axisMap,q,0).rgb,float(choice)/255.);
}`;

export const inspect=/* glsl */`${select}
uniform int probe;
layout(location=0) out vec4 color;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  int a=int(round(texelFetch(options,p,0).r*255.));
  int b=int(round(texelFetch(links,p,0).r*255.));
  ivec4 path=ivec4(round(texelFetch(paths,p,0)*255.));
  ivec4 hist=ivec4(round(texelFetch(tracked,p,0)*255.));
  vec3 outColor=vec3(gray(ray(p,4)));
  if(probe==2){
    if(a!=4)outColor=mint;
    if(b!=a)outColor=gold;
    if(path.x!=b)outColor=vec3(250,80,75)/255.;
    if(hist.x!=path.x)outColor=purple;
  }else if(probe==3){
    if(path.y==1)outColor=mint;
    if(path.y==2)outColor=gold;
    if(path.y==3)outColor=vec3(240,90,180)/255.;
    if(path.y==4)outColor=vec3(1.);
  }else if(probe==4 || probe==7){
    Sample sheet=readSample(ray(p,mode<2?4:winner(p)));
    uint k=uint(sheet.id)*2654435761u;
    vec3 hue=vec3(k&255u,(k>>8)&255u,(k>>16)&255u)/255.;
    // Odd multiplier gives a permutation of all 24-bit instance IDs.
    outColor=probe==7?hue:sheet.id==0?vec3(.04):(.27+.58*hue)*(.71+.28*dot(sheet.n,normalize(vec3(.5,1.,.4))));
  }else if(probe==6){
    if(hist.y==1)outColor=vec3(1.,.43,.26);
    if(hist.y==2)outColor=mint;
    if(hist.w!=0)outColor=purple;
  }
  color=vec4(outColor,1.);
}`;
