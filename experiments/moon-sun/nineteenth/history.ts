// A label can nudge a near tie, never blend previous RGB into this frame.
// Only compare identical simulation times. Wind, skinning and transparent
// weather have no velocity buffer in Pixel World. Reject disocclusions and
// discontinuous changes of lighting before consulting the previous label.
export const history=/* glsl */ `
uniform sampler2D labels, normals, previousLabel, previousPlane;
uniform highp sampler2D depths;
uniform mat4 reproject;
uniform float ppm,depthSpan,levels;
uniform bool reuse;
layout(location=1) out vec4 plane;
vec2 encodeNormal(vec3 n) {
  vec2 p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));
  return (n.z<0.?(1.-abs(p.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),p)):p)*.5+.5;
}
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec2 uv=gl_FragCoord.xy/vec2(textureSize(labels,0));
  vec4 a=texelFetch(labels,p,0);
  float z=texelFetch(depths,p,0).r;
  vec4 norm=texelFetch(normals,p,0);
  vec2 normal=encodeNormal(norm.xyz*2.-1.);
  float bits=round(z*65535.);
  plane=vec4(vec2(floor(bits/256.),mod(bits,256.))/255.,normal);
  gl_FragColor=a;
  if(!reuse || z>=1. || norm.a>.3 || abs(fract(a.r*levels)-.5)>.105) return;
  vec3 old=(reproject*vec4(vec3(uv,z)*2.-1.,1.)).xyz*.5+.5;
  if(any(lessThanEqual(old,vec3(0.))) || any(greaterThanEqual(old,vec3(1.)))) return;
  vec4 prior=texture2D(previousPlane,old.xy);
  float depth=dot(prior.rg,vec2(256.,1.))/257.;
  if(abs(old.z-depth)*depthSpan*ppm>.8 || distance(prior.ba,normal)>.032) return;
  vec4 previous=texture2D(previousLabel,old.xy);
  if(abs(a.r-previous.r)>.017 || distance(a.gb,previous.gb)>.025) return;
  if(abs(previous.a*255.-a.r*levels)<.61) gl_FragColor.a=previous.a;
}`;
