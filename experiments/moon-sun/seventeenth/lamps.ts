import { GLSL3, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { region } from '../fifteenth/regions';
import { role } from '../twelfth/roles';
import { casing, painted, pane, type Pond } from './study';

// The octagonal eave, rib shoulders, glowing window and upturned tray
// share endpoints. Only the window carries the emitter's picking index.
const vertex=/* glsl */ `
uniform float ppm;
out vec2 offset;
void main() {
  vec4 p=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
  vec2 pixel=vec2(projectionMatrix[0][0],projectionMatrix[1][1])/ppm;
  p.xy=(floor(p.xy/pixel)+.5)*pixel;
  offset=position.xy*ceil(vec2(.48,.82)*ppm+2.);
  gl_Position=p+vec4(pixel*offset,0.,0.);
}`;

const fragment=/* glsl */ `
in vec2 offset;
uniform float ppm,depthSpan,glow,fixtureNumber;
uniform vec3 tint;
layout(location=0) out vec4 pigment;
layout(location=1) out vec4 axis;
layout(location=2) out vec4 id;
const float pi=3.14159265;
// Positive Y is toward the camera in the horizontal section through the bulb.
// Intersect a column with four pairs of opposite half-planes. The same
// corner determines the upper and lower rim, even at an oblique angle.
vec2 limits(float x,vec2 right,vec2 toward) {
  vec2 edge=vec2(1.);
  vec2 normal=vec2(.92387953,.38268343);
  for(int i=0;i<4;i++) {
    float face=dot(toward,normal);
    vec2 stop=.92387953+vec2(-1.,1.)*sign(face)*dot(right,normal)*x;
    if(abs(face)>.0001) edge=min(edge,stop/abs(face));
    else if(abs(dot(right,normal)*x)>.92387953) return vec2(-2.);
    normal=vec2(normal.x-normal.y,normal.x+normal.y)*.70710678;
  }
  return edge;
}
void main() {
  vec2 grid=floor(offset+.5);
  float x=grid.x,y=grid.y;
  float up=viewMatrix[1].y, pitch=viewMatrix[1].z;
  vec2 right=vec2(viewMatrix[0].x,viewMatrix[2].x), toward=vec2(-right.y,right.x);
  float px=max(1.,floor(.019*ppm+.5));
  float radius=floor(.407*ppm+.5), apex=floor(.482*up*ppm+.5);
  float eave=floor(.303*up*ppm+.5);
  vec2 reach=limits(x/radius,right,toward)*radius;
  if(reach.x+reach.y<0.) discard;
  float lip=floor(eave-pitch*reach.x+.5), back=floor(eave+pitch*reach.y+.5);
  float rim=max(1.,floor(.038*ppm+.5));
  float width=max(2.,floor(.236*ppm+.5));
  float rib=max(1.,floor(.045*ppm+.5));
  float tray=floor((-.195*up-.204*pitch)*ppm+1.7*(x/width)*(x/width)*px+.5);
  float opening=max(2.,floor(.103*ppm+.5));
  tray=min(tray,lip-rim-opening);
  float depth=0.;
  vec3 n=vec3(0.,1.,0.),rgb;
  float emission=0.;
  float label=${casing+painted}.;
  int part=${role.shade}, area=${region.roof}, kind=0;
  float distanceX=abs(x),side=sign(x);
  float ridge=floor(mix(apex,eave,min(1.,distanceX/radius))+.5);
  float roof=max(back,ridge);
  // The small vertical brass bail turns edge-on with the real lantern.
  float handleW=max(px,.126*ppm*abs(right.x));
  float handleY=.582*ppm*up-.126*ppm*pitch*toward.x*sign(right.x)*clamp(x/handleW,-1.,1.);
  vec2 loop=vec2(x/handleW,(y-handleY)/max(1.,.139*ppm*up));
  bool wire=abs(length(loop)-1.)*min(handleW,.139*ppm*up)<.70*px && y>=apex-.034*ppm;
  if(wire) {
    rgb=vec3(255,197,77);
    area=${region.trim}; part=${role.metal}; kind=2;
    depth=.582*pitch*ppm+(.126*ppm*clamp(loop.x,-1.,1.)*toward.x)*sign(right.x)*up;
  } else if(y>roof) discard;
  else if(y>=lip) {
    float f=y<ridge ? reach.x*(ridge-y)/max(1.,ridge-lip) : -reach.y*(y-ridge)/max(1.,roof-ridge);
    vec2 spoke=x*right+f*toward;
    float angle=atan(spoke.y,spoke.x)*4./pi;
    float sector=(floor(angle)+.5)*pi/4.;
    vec2 radial=vec2(cos(sector),sin(sector));
    float u=abs(fract(angle)-.5);
    float d=length(spoke)/radius;
    float key=step(.0,-radial.x-.32*radial.y);
    bool flute=ppm>=42. && d>.36 && d<.91 && u<.29*(d+.15);
    rgb=mix(vec3(21,58,75),vec3(27,83,94),key)+float(flute)*vec3(14,34,21);
    if(d<.32) rgb=vec3(31,68,78);
    n=normalize(vec3(radial.x,.98,radial.y));
    if(y-lip<px || (y>roof-px && roof==back)) {
      area=${region.trim}; part=${role.metal}; kind=2;
      rgb=mix(vec3(224,153,62),vec3(255,221,117),key);
      n=vec3(0.,1.,0.);
    }
    depth=(.46-.157*d)*ppm*pitch+f*up;
  } else if(y>=lip-rim) {
    float gleam=step(.18,-x/radius)*step(-.79,x/radius);
    rgb=mix(vec3(199,121,53),vec3(255,206,89),gleam);
    n=normalize(vec3(toward.x,.34,toward.y));
    part=${role.metal}; area=${region.trim}; kind=2;
    depth=.28*ppm*pitch+reach.x*up;
  } else if(y>=tray && distanceX<=width) {
    float v=(y-tray)/max(1.,lip-rim-tray);
    float inset=distanceX-(width-rib);
    float roundOff=(v<.16 || v>.81) ? px : 0.;
    vec2 normal=normalize(toward+right*(.72*x/width));
    n=vec3(normal.x,0.,normal.y);
    depth=(.223*ppm-.057*distanceX)*up+(v-.5)*.34*ppm*pitch;
    if(inset> -roundOff) {
      part=${role.post}; area=${region.post};
      rgb=side<0. && inset<=px ? vec3(188,99,47) : vec3(102,45,39);
      if(inset>=rib || v>.87) rgb=vec3(62,36,42);
    } else {
      // Leave an uninterrupted luminous centre at the smallest scale.
      label=${pane+painted}.+fixtureNumber;
      part=${role.glass}; area=0;
      float bead=step(.54,v)*step(abs(x+.07*ppm),px)*step(v,.82);
      float value=v>.78 || inset>=-px ? .74 : v<.18 ? .87 : 1.;
      rgb=sRGBTransferOETF(vec4(tint*(value+.48*bead),1.)).rgb*255.;
      emission=glow*value;
    }
  } else {
    float foot=floor((-.34*up-.117*pitch)*ppm+.5);
    float fall=tray-y;
    float w=width+px*2.-max(0.,fall-rim)*.95;
    if(y<tray && y>=foot && distanceX<=w) {
      rgb=fall<=px ? vec3(244,166,61) : fall<=rim ? vec3(164,76,38) : vec3(105,52,44);
      if(fall<=px) {part=${role.metal}; area=${region.trim}; kind=2;}
      vec2 frontAxis=normalize(toward+right*(x/width));
      n=normalize(vec3(frontAxis.x,-.42,frontAxis.y));
      depth=-.23*ppm*pitch+max(width*.54,w-.27*distanceX)*up;
    } else discard;
  }
  pigment=vec4(rgb/255.,.61);
  axis=vec4(n*.5+.5,emission);
  id=vec4(float(area*16+kind),float(part),fixtureNumber,label)/255.;
  gl_FragDepth=gl_FragCoord.z-depth/(ppm*depthSpan);
}`;

export function lamp({light,emitters}:Pond['grove']['fixtures'][number]) {
  const {glow,tint,fixtureNumber}=emitters![0]!.material.uniforms;
  const material=new ShaderMaterial({glslVersion:GLSL3,vertexShader:vertex,fragmentShader:fragment,
    uniforms:{glow:glow!,tint:tint!,fixtureNumber:fixtureNumber!,ppm:{value:1},depthSpan:{value:1}}});
  const mesh=new Mesh(new PlaneGeometry(2,2),material);
  mesh.position.set(light.x,light.y,light.z);
  return mesh;
}
