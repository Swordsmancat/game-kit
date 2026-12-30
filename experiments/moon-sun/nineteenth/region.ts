// Display-referred RGB is the deferred renderer's contract. Convert to linear
// light for the OKLab transform. Quantisation happens before haze and beams.
export const colorSpace=/* glsl */ `
vec3 perceptual(vec3 rgb) {
  vec3 c=mix(rgb/12.92,pow((rgb+.055)/1.055,vec3(2.4)),step(.04045,rgb));
  vec3 lms=mat3(.41222147,.21190350,.08830246,
                .53633254,.68069955,.28171884,
                .05144599,.10739696,.62997870)*c;
  return mat3(.21045426,1.97799850,.02590404,
              .79361779,-2.42859221,.78277177,
             -.00407205,.45059371,-.80867577)*pow(lms,vec3(1./3.));
}
vec3 displayRGB(vec3 lab) {
  vec3 v=mat3(1.,1.,1., .39633778,-.10556135,-.08948418,
              .21580376,-.06385417,-1.29148555)*lab;
  vec3 c=max(vec3(0.),mat3(4.07674166,-1.26843800,-.00419609,
                           -3.30771159,2.60975740,-.70341861,
                           .23096993,-.34131940,1.70761470)*(v*v*v));
  return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
}`;

export const common=/* glsl */ `
uniform sampler2D surfaces,normals,field;
uniform highp sampler2D depths;
uniform mat4 toWorld;
uniform float ppm, depthSpan, levels;
const vec2 axis[4]=vec2[4](vec2(1,0),vec2(-1,0),vec2(0,1),vec2(0,-1));
vec2 coord(vec2 d) {return (gl_FragCoord.xy+d)/vec2(textureSize(field,0));}
float luma(vec3 rgb) {return dot(rgb,vec3(.2126,.7152,.0722));}
float delta(vec3 a,vec3 b) {vec3 d=abs(a-b);return max(d.r,max(d.g,d.b));}
`;

// The first three components keep the unrounded target. A is an integer
// lightness label. Neighbour costs are symmetric for coplanar samples.
export const partition=/* glsl */ `
${common}
${colorSpace}
uniform bool filterOn;
layout(location=1) out vec4 links;
vec3 base, n, centre;
float depth, emission;
float contact(vec2 off,vec3 candidate) {
  vec2 uv=coord(off);
  float dz=texture2D(depths,uv).r-depth;
  vec4 side=texture2D(normals,uv);
  vec3 other=side.xyz*2.-1.;
  vec3 d=mat3(toWorld)*vec3(off/vec2(textureSize(field,0)),dz)*2.*ppm;
  float plane=max(abs(dot(n,d)),abs(dot(other,d)));
  float w=(1.-smoothstep(.28,1.25,plane))*smoothstep(.79,.98,dot(n,other));
  w*=1.-smoothstep(.08,.21,delta(base,texture2D(surfaces,uv).rgb));
  w*=1.-smoothstep(.055,.165,delta(centre,candidate));
  return abs(emission-side.a)>.12 || abs(dz)*depthSpan*ppm>3.7 ? 0. : w;
}
// Four overlapping sectors, elongated along the local isophote. Include
// the centre in every variance estimate so thin bright strokes survive.
vec3 directional(vec2 tangent) {
  vec2 across=vec2(-tangent.y,tangent.x);
  vec3 total=vec3(0.); float support=0.;
  for(int k=0;k<4;k++) {
    vec2 a=(k<2?1.:-1.)*tangent;
    vec2 b=(k%2==0?1.:-1.)*across;
    vec3 sum=centre, squares=centre*centre;
    float mass=1.;
    for(int j=0;j<5;j++) {
      vec2 offset=round(j==0?a:j==1?b:j==2?a+b:j==3?a*2.2:a*2.2+b);
      vec3 v=texture2D(field,coord(offset)).rgb;
      float w=contact(offset,v);
      sum+=w*v;squares+=w*v*v;mass+=w;
    }
    vec3 avg=sum/mass;
    float variance=max(0.,dot(squares/mass-avg*avg,vec3(.25,.55,.20)));
    float confidence=smoothstep(1.5,4.5,mass)/(1.+variance*1050.);
    float wt=confidence*confidence;
    total+=wt*avg;support+=wt;
  }
  return (total+centre*.09)/(support+.09);
}
void main() {
  vec2 uv=coord(vec2(0));
  vec4 normal=texture2D(normals,uv);
  emission=normal.a;n=normal.xyz*2.-1.;
  depth=texture2D(depths,uv).r;
  centre=texture2D(field,uv).rgb;base=texture2D(surfaces,uv).rgb;
  vec4 weights;
  vec2 grad=vec2(0.);
  for(int i=0;i<4;i++) {
    vec3 v=texture2D(field,coord(axis[i])).rgb;
    weights[i]=contact(axis[i],v);
    grad+=axis[i]*luma(v);
  }
  links=weights;
  vec3 clean=centre;
  if(filterOn && depth<1. && emission<.96) {
    vec2 tangent=dot(grad,grad)<.0001 ? vec2(1.,0.) : normalize(vec2(grad.y,-grad.x));
    clean=directional(tangent);
  }
  vec3 lab=perceptual(clean);
  gl_FragColor=vec4(lab.x,lab.yz*1.5+128./255.,floor(lab.x*levels+.5)/255.);
}`;

// Red-black coordinate descent. A step reads the other checkerboard colour
// from a different attachment, so adjacent cells cannot just swap labels.
export const vote=/* glsl */ `
uniform sampler2D labels, links;
uniform int parity;
uniform float levels;
const ivec2 dirs[4]=ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 val=texelFetch(labels,p,0); gl_FragColor=val;
  if(((p.x+p.y)&1)!=parity) return;
  float t=val.r*levels;
  vec2 candidate=vec2(floor(t),ceil(t));
  vec2 cost=(candidate-t)*(candidate-t);
  vec4 weight=texelFetch(links,p,0);
  for(int i=0;i<4;i++) {
    ivec2 q=clamp(p+dirs[i],ivec2(0),textureSize(labels,0)-1);
    float adj=round(texelFetch(labels,q,0).a*255.);
    cost+=.158*weight[i]*step(.5,abs(candidate-adj));
  }
  gl_FragColor.a=(cost.y<cost.x?candidate.y:candidate.x)/255.;
}`;
