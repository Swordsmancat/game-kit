import type { ShaderMaterial } from 'three';
import type { PixelWorld } from '@game-kit/plugin-pixel-world';
import { splice } from '../eleventh/study';
import { options } from './study';

const attributes=/* glsl */ `
in vec4 plantGroup,plantPeer;
uniform float pixelsPerUnit;
out vec4 tuft;
out float clearance;
#ifdef ROOTED_GRASS
  flat out vec3 rootPaint;
#endif
`;
const assignment=/* glsl */ `
  tuft=plantGroup;
  vec3 separation=plantPeer.xyz;
  float span=plantPeer.w;
  #ifdef ROOTED_GRASS
    rootPaint=instanceColor;
    tuft.x=1.+mod(float(gl_InstanceID),255.);
    separation=mat3(instanceMatrix)*separation;
    span*=length(instanceMatrix[0].xyz);
  #elif defined(USE_INSTANCING)
    tuft.y=position.y+.5;
  #endif
  // Test the projected gap and the size of the bright dash separately. A
  // primary tip never competes with a secondary tip for the same patch.
  vec2 gap=(viewMatrix*vec4(separation,0.)).xy*pixelsPerUnit;
  clearance=span==0. ? 1. : smoothstep(1.8,5.,span*pixelsPerUnit)*smoothstep(4.,13.,length(gap));
`;
const paint=/* glsl */ `
  if(tuft.x>.5 && (brushMask&(G_tone|G_edge|G_space))!=0) {
    float id=floor(tuft.x+.5);
    float seed=fract(.618034*id);
    float room=(brushMask&G_space)!=0 ? clearance : 1.;
    if(r==P_stone) {
      if((brushMask&G_tone)!=0) {
        pieceInfo.b=id/255.;
        float plane=step(.78,n.y);
        c=surfaceColor*(.86+.21*plane+.09*seed);
      }
    } else if((brushMask&G_tone)!=0) {
      pieceInfo.b=id/255.;
      #ifdef CROWN_FOCUS_LIMIT
        // One shared undercut, a scalloped shoulder and a small sun plate.
        // Staggered overlapping lobes are evaluated in rest space, including
        // on the detached sprays. The outer edge is still the original mesh.
        vec2 axis=normalize(tuft.zw);
        vec2 p=vec2(dot(restPoint.xz,axis),dot(restPoint.xz,vec2(-axis.y,axis.x)));
        p=p*vec2(3.8,6.)+seed*11.;
        p.x+=floor(p.y)*.46;
        vec2 f=fract(p)-.5;
        float lip=step(abs(f.y+.34*f.x)+.63*abs(f.x),.39);
        float h=tuft.y+.046*lip;
        float face=step(.36,h), crest=step(.727+.068*seed,h);
        float tip=step(.968,tuft.y)*room;
        float tier=.41*face+.38*crest+.21*tip;
        float lift=mix(-.48,.57,face)+.32*crest+.07*tip;
        vec2 side=axis*sqrt(1.-lift*lift);
        n=vec3(side.x,lift,side.y);
        c=mix(vec3(.011,.048,.052),vec3(.197,.439,.173),tier)*(.81+.36*seed);
        c+=vec3(.061,.052,.009)*tip;
        pieceInfo.r=tip>.54 ? 4./255. : 3./255.;
      #elif defined(ROOTED_GRASS)
        // Preserve the planted face and the unlit foot of each tuft.
        float blade=step(.29,tuft.y), tip=step(.80,tuft.y)*room;
        c=rootPaint*mix(vec3(.67,.72,.84),vec3(.92,1.18,.97),blade);
        c=mix(c,vec3(.49,.67,.14),tip*(.27+.24*seed));
      #elif defined(USE_INSTANCING)
        // Reed strips lean as one clump. Individual seed heads remain on
        // the original, independently lit stem and bell materials.
        float tip=step(.91,tuft.y)*room;
        float side=step(.04,tuft.z-.56*tuft.w);
        n=normalize(vec3(.41*side-.26,.68+.26*tip,.34));
        c=mix(vec3(.047,.175,.097),vec3(.108,.268,.096),side);
        c+=tip*vec3(.211,.22,.018);
      #else
        float blade=step(.28,tuft.y), tip=step(.73,tuft.y)*room;
        n=normalize(vec3(-.24,.55+.4*blade,.31));
        c=mix(vec3(.029,.079,.07),vec3(.081,.218,.11),blade)*(.86+.31*seed);
        c+=vec3(.153,.161,.009)*tip;
      #endif
    } else {
      if((brushMask&G_edge)!=0) pieceInfo.b=id/255.;
      if((brushMask&G_space)!=0) {
        float blend=(1.-room)*smoothstep(.56,.86,tuft.y);
        c=mix(c,min(c,vec3(.106,.22,.115)),blend);
      }
    }
  }
`;

export function bindPlant(material:ShaderMaterial,world:PixelWorld) {
  material.uniforms.pixelsPerUnit={get value(){return world.view.pixelsPerMetre;}};
  const position='gl_Position = projectionMatrix * viewMatrix * world;';
  material.vertexShader=attributes+splice(material.vertexShader,position,assignment+position);
  const base='base = vec4(sRGBTransferOETF(vec4(c,1.)).rgb,ink);';
  material.fragmentShader=options+`in vec4 tuft;
in float clearance;
#ifdef ROOTED_GRASS
  flat in vec3 rootPaint;
#endif
`+splice(material.fragmentShader,base,paint+base);
}
