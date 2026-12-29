import { DataTexture, FloatType, Mesh, RGBAFormat, Vector4, type BufferGeometry } from 'three';
import type { PixelTerrain } from '@game-kit/plugin-pixel-world';
import { valleyTag } from '../../../../packages/plugin-pixel-world/example/valley';

export const mood={
  sun:   {day:.97,rays:.32,wind:.82,water:0x137b93,edge:0x64d6ab,sky:0xfffabb,bulb:.27,flow:new Vector4(1.09,.28,.95,0)},
  rain:  {day:.36,rays:.055,wind:1.53,water:0x1f5674,edge:0x3d918a,sky:0x9dd8dc,bulb:.79,flow:new Vector4(1.8,.79,.25,0)},
  after: {day:.73,rays:.3,wind:.52,water:0x15668b,edge:0x43c0a6,sky:0xffd381,bulb:.82,flow:new Vector4(.91,.21,.74,.089)},
  night: {day:0,rays:.16,wind:1.13,water:0x132454,edge:0x166781,sky:0x75c5d7,bulb:1,flow:new Vector4(1.46,.54,.17,0)},
};

// Top-down map in metres. R = distance to dry ground, G = solid height,
// B = crown height, A = leaf warmth. Independent of the display camera.
export function bankMap(terrain:PixelTerrain,trees:Mesh<BufferGeometry>,level:number) {
  const n=288, pitch=1/12, region=new Vector4(-4,-10,n*pitch,n*pitch);
  const data=new Float32Array(n*n*4);
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const y=terrain.heightAt(region.x+(i+.5)*pitch,region.y+(j+.5)*pitch)!;
    const k=(j*n+i)*4;
    data[k]=y>level?0:4;
    data[k+1]=y;
  }
  // Two chamfer sweeps preserve the split cliff edges and small inlets.
  for(const step of [1,-1]) {
    for(let j=step>0?1:n-2;j>0 && j<n-1;j+=step) for(let i=step>0?1:n-2;i>0 && i<n-1;i+=step) {
      const k=(j*n+i)*4, back=k-step*n*4;
      if(data[k]!==0) data[k]=Math.min(data[k]!,pitch+Math.min(data[back]!,data[k-4*step]!),
        pitch*Math.SQRT2+Math.min(data[back+4]!,data[back-4]!));
    }
  }
  // Rasterize the actual fork and leaf triangles once. This keeps the
  // asymmetric crowns and the amber maple in their authored positions.
  const {geometry}=trees, attrs=geometry.attributes, pos=attrs.position!, rgb=attrs.color!, mask=attrs.crownMask!;
  const index=geometry.index!.array;
  for(let t=0;t<index.length;t+=3) {
    const a=index[t]!, b=index[t+1]!, c=index[t+2]!;
    if(!mask.getX(a))continue;
    const x=(pos.getX(a)-region.x)/pitch-.5, z=(pos.getZ(a)-region.y)/pitch-.5;
    const dx=(pos.getX(b)-pos.getX(a))/pitch, dz=(pos.getZ(b)-pos.getZ(a))/pitch;
    const ex=(pos.getX(c)-pos.getX(a))/pitch, ez=(pos.getZ(c)-pos.getZ(a))/pitch;
    const det=dx*ez-dz*ex;
    if(Math.abs(det)<1e-5)continue;
    const lastX=Math.min(n-1,x+Math.max(0,dx,ex)), lastZ=Math.min(n-1,z+Math.max(0,dz,ez));
    for(let j=Math.max(0,Math.ceil(z+Math.min(0,dz,ez)));j<=lastZ;j++) {
      for(let i=Math.max(0,Math.ceil(x+Math.min(0,dx,ex)));i<=lastX;i++) {
        const u=((i-x)*ez-(j-z)*ex)/det,v=((j-z)*dx-(i-x)*dz)/det;
        if(u<0 || v<0 || u+v>1)continue;
        const k=(j*n+i)*4, y=pos.getY(a)*(1-u-v)+pos.getY(b)*u+pos.getY(c)*v;
        if(y>data[k+2]!) {
          data[k+2]=y;
          data[k+3]=rgb.getX(a)>rgb.getY(a)*1.12?1:0;
        }
      }
    }
  }
  const texture=new DataTexture(data,n,n,RGBAFormat,FloatType);
  texture.needsUpdate=true;
  return {region:{value:region},banks:{value:texture}};
}

export const bank=/* glsl */ `
uniform sampler2D banks;
uniform vec4 region;
uniform vec3 lo,hi;
vec4 bankAt(vec2 p){return texture(banks,(p-region.xy)/region.zw);}
bool blocked(vec3 p,vec3 source) {
  // March only the short, candidate specular paths. The return leg is
  // depth-tested against the scene, including leaves, the ranger and the bank.
  vec3 d=source-p;
  vec3 inv=1./mix(vec3(.000001),d,greaterThan(abs(d),vec3(.000001)));
  vec3 u=(lo-p)*inv,v=(hi-p)*inv;
  vec3 a=min(u,v),b=max(u,v);
  if(max(.001,max(a.x,max(a.y,a.z)))<min(.999,min(b.x,min(b.y,b.z))))return true;
  for(int i=1;i<32;i++) {
    vec3 q=mix(p,source,float(i)/32.);
    if(bankAt(q.xz).g>q.y+.014)return true;
  }
  return false;
}
#ifdef WATER
float shoreDistance(vec2 p){return bankAt(p).r;}
vec3 reflectedBank(vec3 c,vec2 p,vec2 axis,float slope,float chop,float bend) {
  vec2 broken=p+vec2(.21,-.39)*bend*(.48+streamState.y);
  vec4 crown=bankAt(broken-axis*slope*(4.5-level));
  vec4 bough=bankAt(broken-axis*slope*(2.9-level));
  float reach=max(smoothstep(3.4,5.4,crown.b),.81*smoothstep(2.3,4.4,bough.b));
  vec3 green=mix(vec3(.035,.19,.18),vec3(.114,.37,.24),step(.55,chop));
  vec3 leaves=mix(green,vec3(.74,.39,.165),max(crown.a,bough.a));
  vec3 ink=leaves*(.25+.75*day)+vec3(.01,.026,.091);
  return mix(c,ink,reach*(.28+.39*streamState.z));
}
#else
bool wetStone(vec3 p){return tag==${valleyTag.stone}. && surfaceNormal.y>.52 && p.y>level;}
#endif
`;
