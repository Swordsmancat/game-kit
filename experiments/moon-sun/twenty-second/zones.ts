// Work in the directional shadow atlas. Each vote compares the occluder to
// the centre receiver's plane, never to the colour of a neighbouring object.
export const solar=/* glsl */`
uniform highp sampler2D solarDepth;
uniform mat4 solarMatrix;
uniform vec3 sun;
uniform float bias;
float atSun(ivec2 p,float z,ivec2 size){
  if(any(lessThan(p,ivec2(0))) || any(greaterThanEqual(p,size)))return 1.;
  return step(z,texelFetch(solarDepth,p,0).r);
}
// R is the final shadow decision, G the unaltered single-ray test.
vec2 visibility(ivec2 p,Sample a,vec3 normal,float emission){
  vec2 uv=(vec2(p)+.5)/vec2(textureSize(zMap,0));
  vec3 world=(toWorld*vec4(vec3(uv,a.z)*2.-1.,1.)).xyz;
  vec3 s=(solarMatrix*vec4(world+bias*(normal+.4*sun),1.)).xyz*.5+.5;
  if(any(lessThan(s,vec3(0.))) || any(greaterThanEqual(s,vec3(1.))))return vec2(1.);
  ivec2 size=textureSize(solarDepth,0),cell=ivec2(s.xy*vec2(size));
  float raw=atSun(cell,s.z,size);
  float incidence=dot(a.n,sun);
  if(incidence<.24 || dot(normal,sun)<.08 || emission>.6)return vec2(raw);
  // Rows of the orthographic projection. Move one atlas texel and intersect
  // the new solar ray with this same plane. Bias is constant over the patch.
  mat3 rows=transpose(mat3(solarMatrix));
  vec3 u=rows[0]*(2./(float(size.x)*dot(rows[0],rows[0])));
  vec3 v=rows[1]*(2./(float(size.y)*dot(rows[1],rows[1])));
  vec2 slope=-vec2(dot(u,a.n),dot(v,a.n))*(.5*dot(rows[2],sun)/incidence);
  float inner=0.,outer=0.;
  ivec2 lo=ivec2(0),hi=ivec2(0);
  // Tangent support can shift by a cell at a staircase. Count both sides
  // of either axis, including off-axis supports that are not antipodal.
  for(int j=0;j<12;j++){
    ivec2 d=ivec2(j%5-2,2-j/5);
    float z=dot(slope,vec2(d));
    float a0=atSun(cell-d,s.z-z,size),b0=atSun(cell+d,s.z+z,size);
    float votes=abs(a0-raw)+abs(b0-raw);
    if(max(abs(d.x),abs(d.y))==1){
      inner+=votes;
      if(a0==raw){lo=min(lo,-d);hi=max(hi,-d);}
      if(b0==raw){lo=min(lo,d);hi=max(hi,d);}
    }else outer+=votes;
  }
  if(inner<=4. || any(equal(hi-lo,ivec2(2))))return vec2(raw);
  bool minority=inner>=7. || (inner>=5. && outer>=9.);
  return vec2(minority?1.-raw:raw,raw);
}`;
