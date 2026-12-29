import { Color, DataTexture, LinearFilter } from 'three';
import { valleyTag } from '../../packages/plugin-pixel-world/example/valley';
import { tipTag } from './crowns';

// One half-metre texel per patch of the 44 m valley. Store linear albedo and
// elevation (-2 to 6 m), not sun colour; daylight and occlusion change at runtime.
const span = 44, size = span * 2;
export const meadowTag = 5;

export function makeAir() {
  const patches = new Uint8Array(size * size * 4);
  const ground = new DataTexture(patches, size, size);
  ground.magFilter = ground.minFilter = LinearFilter;
  const tint = new Color();
  function bake(sample: (x: number, z: number, color: Color) => number) {
    let i = 0;
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const h = sample((col+.5)/2-span/2, (row+.5)/2-span/2, tint);
        patches[i++] = Math.round(255*tint.r);
        patches[i++] = Math.round(255*tint.g);
        patches[i++] = Math.round(255*tint.b);
        patches[i++] = Math.round(255*(h+2)/8);
      }
    }
    ground.needsUpdate = true;
  }
  return {glsl: air, uniforms: {meadow: {value:ground}}, bake, dispose: () => ground.dispose()};
}

const air = /* glsl */ `
uniform sampler2D meadow;
float transmission(vec3 p) {
  // All points on a solar ray must see the same cloud, including the shaft slices.
  vec2 q = p.xz - p.y*sun.xz/sun.y - phase*vec2(.46,-.19);
  float bank = sin(.38*q.x-.29*q.y+1.) + .57*cos(.25*q.x+.57*q.y)
             + .24*sin(.94*q.x+.81*q.y+.7);
  float cover = 1.-smoothstep(-.77,.16,bank);
  return 1.-cover*mix(.35,.76,daylight);
}
vec3 bounce(vec3 p, vec3 n) {
  // The surface sees most of the ground in front of its normal. Sample that patch,
  // not a neighbouring screen pixel (which could belong to the actor or a tree).
  float facing = max(0.,.56-.71*n.y);
  if (facing <= 0.) return vec3(0.);
  vec2 foot = p.xz + n.xz*.67;
  vec4 patchColor = texture2D(meadow,foot/${span}.+.5);
  float level = patchColor.a*8.-2.;
  float nearGround = 1.-smoothstep(.15,3.6,abs(p.y-level));
  float lit = visibleSun(vec3(foot.x,level+.085,foot.y));
  return sqrt(patchColor.rgb)*vec3(1.,.94,.76)*facing*nearGround*
         (.045+.28*daylight)*(.45+.55*lit);
}
vec3 aerial(vec3 rgb, float depth) {
  // The offset is from the view's subject, not the clip plane. Keep the nearest
  // pavilion and the player's melee arc out of the wash even at minimum zoom.
  float distanceVeil = smoothstep(1.35,12.8,depth);
  vec3 mist = mix(vec3(.145,.219,.405),vec3(.51,.775,.785),daylight);
  float value = dot(rgb,vec3(.28,.59,.13));
  vec3 faded = mix(rgb,vec3(value),.39*distanceVeil);
  return mix(faded,mist,distanceVeil*mix(.61,.54,daylight));
}`;

export const woodlandRamp = /* glsl */ `
vec3 surfaceRamp(int tag, vec3 rgb, vec3 base, vec3 n, float direct, float sky, float crease) {
  float lit = smoothstep(.03,.68,direct);
  float noon = smoothstep(0.,.86,daylight);
  if (tag == ${valleyTag.stone}) {
    // Limestone: cool violet cut faces, a warm top, and short chalk chips on corners.
    float value = dot(base,vec3(.28,.59,.13));
    vec3 shade = mix(vec3(.22,.25,.51),vec3(.46,.39,.59),noon)*skyTint;
    vec3 chalk = mix(vec3(.56,.68,.91),vec3(1.24,1.08,.74),noon)*sunTint;
    vec3 stone = mix(shade*(.66+.45*sky),chalk,lit)*(.19+.83*value);
    stone += vec3(.12,.115,.09)*crease*step(.18,direct);
    return mix(rgb,stone,.85);
  }
  if (tag == ${valleyTag.brass}) {
    // Reflected sky forms a band on the curved rim, not a glow around the arch.
    vec3 umber = mix(vec3(.26,.125,.215),vec3(.46,.18,.10),noon)*skyTint;
    vec3 honey = mix(vec3(.77,.44,.21),vec3(1.12,.73,.18),noon)*sunTint;
    vec3 metal = mix(umber,honey,.22*sky+.78*lit)*(.61+.43*base.r);
    float strip = smoothstep(.44,.79,reflect(-toCamera,n).y);
    float glint = smoothstep(.953,.992,dot(n,normalize(sun+toCamera)));
    metal += vec3(.22,.23,.165)*strip*(.6+.4*sky);
    metal += vec3(.61,.63,.44)*max(glint,crease*.64)*step(.39,direct);
    return mix(rgb,metal,.91);
  }
  if (tag == ${valleyTag.leaf} || tag == ${tipTag}) {
    // Only small peripheral leaf fans transmit backlight. Check the light map
    // just beyond the thin blade; a second crown above it should still occlude it.
    bool tip = tag == ${tipTag};
    vec3 shade = mix(vec3(.032,.073,.178),vec3(.025,.168,.219),noon);
    vec3 jade = mix(vec3(.058,.205,.287),vec3(.078,.457,.341),noon);
    vec3 olive = mix(vec3(.10,.264,.375),vec3(.39,.688,.245),noon);
    vec3 light = mix(vec3(.252,.48,.565),vec3(.919,.911,.335),noon);
    vec3 dark = mix(shade,jade,sky*.78+.20*base.g)*skyTint;
    vec3 sunlit = mix(olive,light,smoothstep(.41,1.,direct))*sunTint;
    vec3 leaves = mix(dark,sunlit,lit)*(.48+.74*base.g);
    if (tip) {
      float through = smoothstep(-.05,.62,-dot(n,sun));
      if (through>0.) {
        float depth = texture2D(depths,at).r;
        vec3 p = (toWorld*vec4(vec3(at,depth)*2.-1.,1.)).xyz;
        through *= visibleSun(p+sun*2.*bias)*transmission(p);
      }
      leaves = mix(leaves,light,.73*through);
      leaves += light*(.075*sky+.1*direct);
    }
    return mix(rgb,leaves,.91);
  }
  if (tag == ${meadowTag}) {
    // Cast tree shadows stay blue-green even on the golden path. The same
    // ramp runs on planted grass so a passing cloud cannot leave bright roots.
    vec3 shade = base*mix(vec3(.155,.26,.53),vec3(.28,.55,.70),noon)+vec3(.015,.032,.081);
    vec3 light = base*mix(vec3(.46,.57,.94),vec3(1.28,1.15,.72),noon)+vec3(.045,.036,.014);
    return mix(rgb,mix(shade,light,lit)*(.70+.30*sky),.74);
  }
  return rgb;
}`;
