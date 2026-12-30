import { colorSpace } from './region';

// Follow a near-side depth break in both directions, permitting a one-cell
// step. Suppress isolated chips, and use the same stroke for adjoining faces.
const resolve=/* glsl */ `
${colorSpace}
uniform sampler2D field,labels,accents;
uniform bool contours,chroma;
uniform float levels;
uniform int stage;
float continues(vec2 q,vec2 normalUV,float z) {
  float same=0.;
  for(int i=-1;i<=1;i++) {
    vec2 p=q+float(i)*normalUV;
    float ahead=(texture2D(depths,p).r-z)*depthSpan*ppm;
    if(abs(ahead)>2.4) continue;
    float behind=(texture2D(depths,p+normalUV).r-z)*depthSpan*ppm;
    same=max(same,step(2.85,behind));
  }
  return same;
}
float lineStrength(float z,float edge) {
  if(!contours) return edge;
  float best=0.;
  for(int i=0;i<4;i++) {
    vec2 dir=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.);
    vec2 tangent=texel*vec2(-dir.y,dir.x), stepUV=dir*texel;
    vec2 q=at;
    float gap=(texture2D(depths,q+stepUV).r-z)*depthSpan*ppm;
    bool inner=gap<2.85;
    if(inner) {
      // Two-cell ink only for long, unbroken silhouettes at high density.
      // Never thicken through a thin feature, a fold or a light source.
      if(ppm<64. || edge>.5 || abs(gap)>1.4 || texture2D(field,q+stepUV).a<.5) continue;
      if(dot(texture2D(normals,q).xyz*2.-1.,texture2D(normals,q+stepUV).xyz*2.-1.)<.94) continue;
      q+=stepUV;
      gap=(texture2D(depths,q+stepUV).r-z)*depthSpan*ppm;
      if(gap<9. || abs(texture2D(depths,at-stepUV).r-z)*depthSpan*ppm>1.8) continue;
    }
    float support=continues(q+tangent,stepUV,z)+continues(q-tangent,stepUV,z);
    if(inner && support<2.) continue;
    float stroke=support<.5 ? .10 : support<1.5 ? .56 : 1.;
    if(inner) stroke*=.79*continues(q+2.*tangent,stepUV,z)*continues(q-2.*tangent,stepUV,z);
    best=max(best,stroke*mix(.47,1.,smoothstep(3.,8.,gap)));
  }
  return best;
}
void main() {
  float z=texture2D(depths,at).r;
  vec4 source=texture2D(field,at);
  vec4 paint=texture2D(surfaces,at);
  vec4 accent=texture2D(accents,at);
  vec4 v=texture2D(labels,at);
  float emission=texture2D(normals,at).a;
  vec3 lab=vec3(round(v.a*255.)/levels,(v.gb-128./255.)/1.5);
  if(chroma) {
    lab.yz=round(lab.yz*42.)/40.;
    // Keep the dark and light ends of the ramp distinct even at dusk.
    lab.x=clamp(.48+(lab.x-.48)*1.075,0.,1.);
    lab.yz+=vec2(.004,.018)*smoothstep(.6,.94,lab.x)-vec2(.003,.011)*(1.-smoothstep(.14,.5,lab.x));
  }
  vec3 rgb=displayRGB(lab);
  float direct=accent.a;
  float edge=lineStrength(z,source.a);
  if(stage==4) {gl_FragColor=vec4(vec3(edge*paint.a),1.);return;}
  if(z>=1.) {gl_FragColor=vec4(source.rgb,1.);return;}
  if(stage==5) {gl_FragColor=vec4(mix(rgb,paint.rgb,emission),1.);return;}
  vec3 rim=mix(vec3(.044,.07,.15)*skyTint,rgb*vec3(.85,.66,.53)+vec3(.19,.16,.085)*sunTint,direct);
  if(contours) {
    vec3 outline=mix(vec3(.038,.055,.125),rgb*.43,.57);
    rim=mix(outline,rim,.28*direct);
  }
  rgb=mix(rgb,rim,clamp(edge*paint.a*ink,0.,1.));
  rgb=mix(rgb,paint.rgb,emission)+accent.rgb;
  ATMOSPHERE
  gl_FragColor=vec4(rgb,1.);
}`;

export function compositeShader(source:string) {
  // Reuse the reference camera, light and atmospheric declarations including
  // its actual aerial function. No second scene-specific grading function.
  const at=source.indexOf('void main() {');
  const haze='rgb = aerial(rgb,(z-.5)*depthSpan);';
  return source.slice(0,at)+resolve.replace('ATMOSPHERE',source.includes(haze)?haze:'');
}
