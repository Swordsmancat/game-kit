import type { ShaderMaterial, Texture } from 'three';
import { splice } from '../eleventh/study';
import { constants } from './regions';

const lines=/* glsl */ `
uniform sampler2D pathInk;
int faceAt(vec2 uv) { return int(texture2D(surfaceTags,uv).r*255.+.5)>>4; }
// Keep the whole cut plane legible even when the old one-pixel crease
// highlight is disabled. A cast shadow still crosses the cut and its tread.
vec3 reliefColor(vec3 c,int area,int role,vec3 n,float direct,vec3 lamp) {
  if(area==S_side) return c*.73;
  if(area==S_bevel) {
    float key=step(.18,dot(n.xz,normalize(sun.xz)));
    float light=clamp(direct+valueOf(lamp),0.,1.);
    return mix(c*.76,c*1.06+vec3(.046,.052,.065)*(.76+.24*light),key);
  }
  if(role==P_inlay && area>=S_hour && area<=S_minor) {
    vec3 brass=mix(vec3(.59,.32,.13),vec3(1.,.84,.44),clamp(.34+direct+valueOf(lamp),0.,1.));
    return mix(c,brass,area==S_hour?.70:area==S_half?.48:.32);
  }
  return c;
}
vec3 structureEdge(vec3 c, int area, float z, float mark, float direct, vec3 lamp) {
  bool stone=area<=S_top || area==S_foot;
  bool metal=area==S_inner || area==S_outer || area==S_trim;
  float light=clamp(direct+.85*valueOf(lamp),0.,1.);
  if(mark>.4) {
    vec3 chalk=mix(vec3(.39,.55,.71),vec3(.97,.89,.68),light);
    vec3 gold=mix(vec3(.74,.43,.20),vec3(1.,.93,.58),light);
    vec3 lip=metal ? gold : stone ? chalk : vec3(.32,.69,.67);
    float strength=(metal?.54:.34)*(.64+.36*light)*step(.08,valueOf(c));
    return mix(c,max(c,lip),strength);
  }
  vec3 joint=mix(vec3(.043,.064,.13),c*.46,.6);
  if(mark>0.) return mix(c,joint,.54);
  // A visible bevel, dark riser or recessed channel already carries its
  // own boundary. Do not outline its seam with another face of the piece.
  if(area==S_bevel || area==S_side || (area>=S_bed && area<=S_flute)) return c;
  ivec2 self=paperAt(at);
  float seam=0.;
  for(int i=0;i<4;i++) {
    vec2 q=at+texel*vec2(i==0?-1.:i==1?1.:0.,i==2?1.:i==3?-1.:0.);
    int adj=faceAt(q);
    ivec2 other=paperAt(q);
    if(other.x==P_rain || other.x==P_glass || (self.y==other.y && adj==area)) continue;
    float gap=(texture2D(depths,q).r-z)*depthSpan*ppm;
    if(area==S_top) {
      // The nearer flag owns a contact. Break a coplanar tie by piece ID,
      // identically from either side, even when the camera crosses the seam.
      if(adj!=S_top || self.y==other.y) continue;
      if(gap>.8 || (abs(gap)<=.8 && self.y<other.y)) seam=1.;
    } else if(gap>2.4 && adj!=S_trim && adj!=S_roof) seam=1.;
  }
  return mix(c,joint,seam*(stone?.50:.38)*(1.-smoothstep(.54,.85,valueOf(c))));
}
`;

export function bindEdges(light:ShaderMaterial,ink:Texture) {
  light.uniforms.pathInk={value:ink};
  let shader=splice(light.fragmentShader,'void main() {',constants+lines+'\nvoid main() {');
  shader=splice(shader,'int kind=kindAt(at);',`int area=faceAt(at);
  int kind=kindAt(at);
  float mark=0.;
  if(area!=0 && (studyMask&S_paths)!=0) mark=texelFetch(pathInk,ivec2(gl_FragCoord.xy),0).r;
  bool owns=area!=0 && ((studyMask&S_edges)!=0 || mark>0.);`);
  shader=splice(shader,'if((studyMask & 1)!=0 &&','if((area==0 || (studyMask&S_regions)==0) && (studyMask & 1)!=0 &&');
  const tag='int tag = int(texture2D(surfaceTags,at).r*255.+.5);';
  shader=splice(shader,tag,`int tag=kind;
  if(owns) crease=0.;`);
  shader=splice(shader,'if(!selectedEdge)','if(!owns && !selectedEdge)');
  shader=splice(shader,'if(selectedEdge && norm.a<.68)','if(!owns && selectedEdge && norm.a<.68)');
  shader=splice(shader,'if((studyMask & 128)!=0) rgb=ruledEdge(rgb,piece,z,n);',`
      if(area!=0 && (studyMask&S_regions)!=0) rgb=reliefColor(rgb,area,piece.x,n,direct,lampLight);
      if(owns) rgb=structureEdge(rgb,area,z,mark,direct,lampLight);
      else if((studyMask & 128)!=0) rgb=ruledEdge(rgb,piece,z,n);`);
  // Categories used by the original silhouette and colour grouping must not
  // see the guide bits of a neighbouring pixel as a different material.
  light.fragmentShader=splice(shader,'return int(texture2D(surfaceTags,uv).r*255.+.5);',
    'return int(texture2D(surfaceTags,uv).r*255.+.5)&15;');
}
