import { Color, DataTexture, Mesh, RedFormat, RepeatWrapping, ShaderMaterial } from 'three';
import type { createPondWorld } from '../../../../packages/plugin-pixel-world/example/pond';
import { splice } from '../../eleventh/study';
import { pigment } from '../ink';

declare const __LEAVES__:{side:number;indices:string};
declare const __WATER__:Record<'night'|'rain'|'sun'|'after',string>;

function waterRamp(key:keyof typeof __WATER__) {
  const colors=__WATER__[key].split(' ').map(hex=>`vec3(${hex.match(/../g)!.map(n=>parseInt(n,16)).join(',')})`);
  return `const vec3 ${key}Ramp[8]=vec3[8](${colors.join(',')});`;
}

// Keep the live height-map reflection test, ripples and travelling lamp. Replace
// the broad colour field with the canal's eight inks, selected before glints.
const water=/* glsl */ `
${pigment}
vec3 canalWater(vec3 p,vec2 axis,float slope) {
  ${waterRamp('night')}
  ${waterRamp('sun')}
  ${waterRamp('rain')}
  ${waterRamp('after')}
  float t=phase*waves.x;
  vec2 q=p.xz*16.;
  // Align the wave fronts with the long bank at the waterside cue (yaw -.27).
  // Hold that direction in world space as the reflected objects turn.
  const vec2 along=vec2(cos(.27),sin(.27));
  vec2 uv=vec2(dot(q,along),dot(q,vec2(-along.y,along.x))*.72);
  vec2 flow=uv+vec2(1.05*sin(t*.62+.07*q.y),.59*cos(t*.73-.08*q.x));
  RainField rain=bRain(flow);
  float edge=bankAt(p.xz).r*16.;
  float roll=.63*sin(q.x*.048+sin(q.y*.059))+.42*sin(.031*q.y-.02*q.x);
  float tone=3.72+roll+(rain.swell-.55)*3.8-1.99*clamp(1.-edge/25.,0.,1.);
  tone+=.84*step(.91,rain.run)+.97*step(.829,rain.swell)-.867*float(edge<6.);
  tone+=float(edge<1.9 && rain.wave>.4)*1.56;
  int k=int(clamp(roundEven(tone),0.,6.));
  if((edge<3. && rain.wave>.72) || (rain.swell>.826 && rain.wave>.8 && bStreak(flow,4.,.65,39.)>.58)) k=7;
  vec3 c=(pondDay<.1 ? nightRamp[k] : pondDay<.5 ? rainRamp[k] : pondDay<.85 ? afterRamp[k] : sunRamp[k]);
  float hit=0.;
  if(pondRain>0.) hit=rings(p.xz,pondRain);
  if(pondRain>1.) hit=max(hit,rings(p.xz+vec2(7.34,-3.82),pondRain-1.));
  if(pondReflection>0.) {
    float bend=rain.run-.5;
    vec2 sampleAt=p.xz+vec2(axis.y,-axis.x)*bend*.23;
    vec4 branch=bankAt(sampleAt-axis*slope*3.2);
    float cover=smoothstep(2.1,4.1,branch.b-pondLevel);
    vec3 shade=mix(vec3(13,28,49),vec3(35,94,80),pondDay);
    c=bMix(c,shade,cover*pondReflection*(.3+.44*rain.run));
    vec3 lamp=glints(p,axis,slope,rain.swell,bend,hit)*pondReflection;
    float strength=max(lamp.r,max(lamp.g,lamp.b));
    float light=clamp(strength*(.55+.64*rain.wave+.39*rain.run),0.,1.);
    vec3 tint=clamp(lamp/max(.001,strength)/vec3(1.,.56,.27),0.,1.);
    c+=(bFragments(c,light,rain.swell)-c)*tint;
  }
  return c/255.+vec3(.38,.63,.74)*hit*.85;
}
`;

export function preparePaint({world,grove}:ReturnType<typeof createPondWorld>) {
  const seen=new Set<ShaderMaterial>();
  const source=__LEAVES__;
  const indices=Uint8Array.from(atob(source.indices),c=>c.charCodeAt(0));
  const neutral=new Color(1,1,1);
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    const m=node.material;
    if(seen.has(m)) return;
    seen.add(m);
    const id=world.lighting.localLights!.emitters.get(m);
    if(id) {
      const fixture=grove.fixtures.find(f=>f.id===id)!;
      m.uniforms.quayGain={get value(){return world.lighting.localLights!.gains.get(fixture.light)??neutral;}};
      const edge='directions = vec4(n*.5+.5,glow);';
      m.fragmentShader='uniform vec3 quayGain;\n'+splice(m.fragmentShader,edge,edge+`
        if((brushMask & 512)!=0) base.rgb=clamp(quayGain*.5,0.,1.);`);
    } else if(node.geometry.hasAttribute('crownMask')) {
      // Attach the indexed brush to the original rest surface. Wind and the
      // actor cutout still deform/occlude the real geometry in both passes.
      const texture=new DataTexture(indices,source.side,source.side,RedFormat);
      texture.wrapS=texture.wrapT=RepeatWrapping;
      texture.needsUpdate=true;
      m.uniforms.leafInk={value:texture};
      m.addEventListener('dispose',()=>texture.dispose());
      const edge='directions = vec4(n*.5+.5,glow);';
      m.fragmentShader='uniform sampler2D leafInk;\n'+splice(m.fragmentShader,edge,edge+`
        if((brushMask & 1024)!=0 && r==P_leaves) {
          vec2 uv=vec2(restPoint.x-restPoint.z,(restPoint.x+restPoint.z)*.5-1.225*restPoint.y);
          base.r=texture(leafInk,uv*vec2(.157,.207)+key).r;
        }`);
    } else if(m.uniforms.pondEnabled) {
      if(m.defines.WATER) {
        const start='vec3 pondWater(vec3 p,vec2 axis,float slope) {';
        m.fragmentShader=splice(m.fragmentShader,start,water+start+`
          if((studyMask & 1024)!=0) return canalWater(p,axis,slope);`);
      } else {
        const mark='vec3 gleam=glints(p,axis,slope,crest,0.,0.);';
        m.fragmentShader=splice(m.fragmentShader,mark,mark+`
          if((brushMask & 512)!=0) {
            base.rgb=gleam;
            directions.a=1.;
            return;
          }`);
      }
    }
  });
}
