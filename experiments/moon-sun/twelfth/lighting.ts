import { createLighting as eleven } from '../eleventh/lighting';
import { splice } from '../eleventh/study';
import { roles } from './roles';
export { pixelOutput } from '../eleventh/lighting';

const finish=/* glsl */ `
${roles}
ivec2 paperAt(vec2 uv) { return ivec2(texture2D(surfaceTags,uv).gb*255.+.5); }

// Quantise the *lit* face around the hue of the actual piece. A lamp changes
// the local warm plane, never the colour of every brick of the same material.
vec3 panelColor(vec3 c,vec3 baseColor,vec3 lamp,ivec2 piece,vec3 n) {
  int r=piece.x;
  if(r==P_water || r==P_rain || r==P_plain || r==P_sword || r==P_glass || r==P_eyes || r==P_inlay) return c;
  bool foliage=r==P_leaves || r==P_grass || r==P_reed || r==P_ground;
  bool fabric=r==P_cloth || r==P_hood || r==P_trim;
  bool stone=r==P_stone;
  float l=valueOf(c);
  float key=fract(float(piece.y)*.61803399);
  float stepSize=(foliage?.07:stone?.079:fabric?.106:.082)*(.87+.51*daylight);
  float shade=max(.038,stepSize*(floor(l/stepSize+.15*(key-.5))+.52));
  // A bough has a light face and a shadow face. Group the close midtones
  // on either side of that fold; keep the strongest glints out of this step.
  if(r==P_leaves && l<.61) {
    float plane=step(.37,n.y);
    float mid=stepSize*(floor(l/stepSize*.65+.28*plane+.25*key)*1.5+.40);
    shade=mix(shade,mid,.69);
  }
  vec3 wash=c/max(.036,l);
  vec3 tint=baseColor/max(.055,valueOf(baseColor));
  if(foliage) {
    // Blue-green undersides and pale mint sun planes repeat across the bough.
    vec3 cool=mix(vec3(.48,1.12,1.48),vec3(.66,1.12,1.18),step(.24,l));
    vec3 summer=mix(vec3(.49,1.19,.9),vec3(1.07,1.11,.56),step(.43,l));
    vec3 swatch=mix(cool,summer,daylight);
    if(baseColor.r<baseColor.g) wash=mix(wash,swatch,.48);
  } else if(stone) {
    vec3 slate=mix(vec3(.86,.99,1.33),vec3(1.02,1.,1.09),daylight);
    wash=mix(wash,slate,.37);
  } else if(fabric) {
    wash=mix(wash,tint,.28);
    if(r==P_hood) wash=mix(wash,vec3(1.61,.91,.29),.44);
  }
  float pool=step(.038,valueOf(lamp));
  wash=mix(wash,c/max(.036,l),.72*pool);
  vec3 panel=wash*shade;
  float gain=foliage?.86:stone?.84:fabric?.82:.67;
  return mix(c,panel,gain*(1.-smoothstep(.59,.94,l)));
}

// One-pixel keylines only run where a neighbour continues the same silhouette.
// Give the receiving side of a stone a short chalk lip, leaving its other edge dark.
vec3 ruledEdge(vec3 c,ivec2 piece,float z,vec3 n) {
  int r=piece.x;
  bool figure=r==P_hood || r==P_cloth || r==P_body || r==P_lining || r==P_face;
  bool metal=r==P_metal || r==P_copper || r==P_shade;
  if(!figure && !metal && r!=P_stone && r!=P_leaves && r!=P_post && r!=P_bark) return c;
  float dark=0., lit=0.;
  for(int j=0;j<4;j++) {
    vec2 d=vec2(j==0?-1.:j==1?1.:0.,j==2?1.:j==3?-1.:0.);
    vec2 q=at+d*texel;
    ivec2 other=paperAt(q);
    if(other==piece || other.x==P_rain || other.x==P_eyes || other.x==P_inlay) continue;
    if(figure && kindAt(q)==7) continue;
    if((r==P_leaves || r==P_shade || r==P_copper || r==P_metal) && other.x==r) continue;
    float gap=(texture2D(depths,q).r-z)*depthSpan*ppm;
    if(gap<-.35 || (gap<.82 && other.x!=r)) continue;
    vec2 t=vec2(-d.y,d.x)*texel;
    bool prev=paperAt(at-t)==piece && paperAt(q-t)!=piece;
    bool next=paperAt(at+t)==piece && paperAt(q+t)!=piece;
    if(!prev && !next) continue;
    float weight=(prev && next) ? 1. : .72;
    bool up=d.y>.5 || d.x<-.5;
    if(up && !figure && n.y>.33 && valueOf(c)>.152) lit=max(lit,weight);
    else dark=max(dark,weight);
  }
  vec3 midnight=mix(vec3(.036,.052,.115),c*.39,.38);
  vec3 lip=r==P_shade ? vec3(.31,.54,.59) : metal ? vec3(1.,.81,.41) : mix(vec3(.32,.54,.68),vec3(.84,.83,.65),daylight);
  float weight=figure?.88:metal?.58:r==P_leaves?.42:.60;
  c=mix(c,midnight,dark*weight*(1.-smoothstep(.47,.83,valueOf(c))));
  return mix(c,lip,lit*(metal?.54:.28)*(1.-dark));
}
`;

export function createLighting(...args:Parameters<typeof eleven>) {
  const pass=eleven(...args);
  const {light}=pass;
  const shader=splice(light.fragmentShader,'void main() {',finish+'\nvoid main() {');
  light.fragmentShader=splice(shader,'rgb += halo;',`
    if((studyMask & (64|128))!=0) {
      ivec2 piece=paperAt(at);
      if((studyMask & 64)!=0) rgb=panelColor(rgb,base.rgb,lampLight,piece,n);
      if((studyMask & 128)!=0) rgb=ruledEdge(rgb,piece,z,n);
    }
    rgb += halo;`);
  return pass;
}
