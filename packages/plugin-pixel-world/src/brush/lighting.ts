import { roles } from './roles';

// Tagged surfaces share the woodland categories. 7 is the ranger, 8 the pond.
// Merge only close colours on a continuous plane. A candidate must have support
// in the neighbouring texels. A thin isolated mark keeps its original colour.
export const brushLighting = /* glsl */ `
uniform int brushMask;
int kindAt(vec2 uv){ return int(texture2D(surfaceTags,uv).r*255.+.5); }
float valueOf(vec3 rgb){ return dot(rgb,vec3(.24,.64,.12)); }
vec3 clusterAt(vec3 pigment, vec3 normal, float z, int kind, out float support) {
  support=0.;
  vec3 total = pigment;
  float votes = 1.;
  for (int i=0; i<8; i++) {
    vec2 d = vec2(i<3?-1.:i<5?0.:1., i<3?float(i-1):i<5?float(2*i-7):float(i-6));
    vec2 uv = at+d*texel;
    if(kindAt(uv)!=kind || abs(texture2D(depths,uv).r-z)*depthSpan*ppm>3.6) continue;
    vec3 v = texture2D(surfaces,uv).rgb;
    if(dot(normal,texture2D(normals,uv).xyz*2.-1.)<.78 || dot(v-pigment,v-pigment)>.064) continue;
    total+=v;
    votes+=1.;
  }
  if(votes<4.) return pigment;
  support=smoothstep(3.,7.,votes);
  vec3 centre=total/votes;
  // Collapse close shades to a common swatch along the local hue. An isolated
  // sparkle or a high-contrast vein is never filled with its surroundings.
  float v=valueOf(centre);
  float steps=kind==3 ? 6. : 9.;
  vec3 chip=centre*(floor(v*steps+.5)/steps)/max(.035,v);
  return mix(pigment,chip,.89);
}

// Separate sRGB swatches for the two kinds of foliage, masonry and metal.
// Both the bounced skylight and local lights contribute to the index. Keep a
// little of the incident colour, particularly when a custom filter is in use.
vec3 painted(int kind, vec3 c, vec3 localLight) {
  const vec3 summer[8]=vec3[8](vec3(16,29,49),vec3(25,44,61),vec3(30,65,71),vec3(36,94,79),vec3(62,128,78),vec3(118,172,81),vec3(179,208,92),vec3(245,240,139));
  const vec3 leaf[8]=vec3[8](vec3(10,20,42),vec3(16,37,62),vec3(23,60,79),vec3(35,88,104),vec3(54,125,133),vec3(91,162,156),vec3(147,201,173),vec3(213,236,178));
  const vec3 grass[8]=vec3[8](vec3(18,24,46),vec3(25,39,63),vec3(39,62,74),vec3(53,88,90),vec3(79,123,107),vec3(112,161,118),vec3(169,197,133),vec3(226,231,149));
  const vec3 stone[8]=vec3[8](vec3(18,22,45),vec3(32,38,67),vec3(48,58,90),vec3(69,84,119),vec3(102,119,150),vec3(133,158,181),vec3(171,195,208),vec3(218,232,226));
  const vec3 brass[8]=vec3[8](vec3(37,18,41),vec3(58,34,49),vec3(89,51,44),vec3(126,72,41),vec3(171,110,48),vec3(224,151,68),vec3(255,196,108),vec3(255,236,172));
  const vec3 amber[8]=vec3[8](vec3(28,21,42),vec3(51,36,58),vec3(79,54,62),vec3(110,79,71),vec3(157,113,85),vec3(206,153,98),vec3(249,195,124),vec3(255,231,168));
  float l=valueOf(c);
  int i=int(step(.119,l)+step(.187,l)+step(.271,l)+step(.392,l)+step(.537,l)+step(.686,l)+step(.826,l));
  vec3 shade=kind==1 ? stone[i] : kind==5 ? grass[i] : kind==2 || kind==6 ? brass[i] : leaf[i];
  if(kind>=3 && kind<=5) {
    shade=mix(shade,summer[i],daylight);
  }
  // A sunlit yellow leaf and a lamp-lit one can both have R > B. Only the
  // latter should move onto the amber ramp. Preserve custom lamp filters.
  float warm=smoothstep(.008,.145,localLight.r-localLight.b);
  shade=mix(shade,amber[i],warm);
  float strength=(1.-smoothstep(.77,1.,l)) * (1.-.55*smoothstep(.18,.43,abs(c.g-c.r)));
  return mix(c,shade/255.,(.82-.22*daylight)*strength);
}

// Only the nearer side can own a rim. Use the object class on both sides so
// internal folds of the coat never gain a second silhouette against the sword.
vec3 contour(vec3 c, int kind, float z, vec3 n) {
  float rim=0.,litSide=0.;
  vec2 lightDir=vec2(dot(sun,toWorld[0].xyz)*texel.x,dot(sun,toWorld[1].xyz)*texel.y);
  lightDir/=max(length(lightDir),.0001);
  for(int i=0;i<4;i++) {
    vec2 d=vec2(i==0?-1.:i==1?1.:0.,i==2?-1.:i==3?1.:0.);
    vec2 uv=at+texel*d;
    int other=kindAt(uv);
    if(other==kind || (kind==3 && other==4)) continue;
    float gap=(texture2D(depths,uv).r-z)*depthSpan*ppm;
    if(gap < (kind==7 ? 1.25 : 2.4)) continue;
    rim=1.;
    litSide=max(litSide,dot(d,lightDir));
  }
  vec3 shade=mix(vec3(.035,.051,.118),c*.38,.34);
  float light=step(.56,litSide)*step(.1,dot(sun,n))*step(.21,valueOf(c));
  vec3 highlight=mix(vec3(.32,.64,.72),vec3(.99,.78,.40),smoothstep(.01,.15,c.r-c.b));
  vec3 line=mix(shade,mix(c,highlight,.46),light);
  float weight=kind==7?.90:kind==3?.47:.66;
  return mix(c,line,rim*weight*(1.-smoothstep(.55,.84,valueOf(c))));
}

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
