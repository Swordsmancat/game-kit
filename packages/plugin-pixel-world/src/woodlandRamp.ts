/** Flat R8 categories. Zero and unknown tags retain the standard material response. */
export const woodlandTag = { stone: 1, brass: 2, leaf: 3, tip: 4, meadow: 5, brassRing: 6, actor: 7, water: 8 } as const;

export const woodlandAir = /* glsl */ `
uniform sampler2D meadow;
uniform vec4 meadowBounds; // centre XZ, extent XZ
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
  if (meadowBounds.z == 0.) return vec3(0.);
  vec4 patchColor = texture2D(meadow,(foot-meadowBounds.xy)/meadowBounds.zw+.5);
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
uniform float brassHighlight;
vec3 surfaceRamp(int tag, vec3 rgb, vec3 base, vec3 n, float direct, float sky, float crease) {
  float lit = smoothstep(.03,.68,direct);
  float noon = smoothstep(0.,.86,daylight);
  if (tag == ${woodlandTag.stone}) {
    // Limestone: cool violet cut faces, a warm top, and short chalk chips on corners.
    float value = dot(base,vec3(.28,.59,.13));
    vec3 shade = mix(vec3(.22,.25,.51),vec3(.46,.39,.59),noon)*skyTint;
    vec3 chalk = mix(vec3(.56,.68,.91),vec3(1.24,1.08,.74),noon)*sunTint;
    vec3 stone = mix(shade*(.66+.45*sky),chalk,lit)*(.19+.83*value);
    stone += vec3(.12,.115,.09)*crease*step(.18,direct);
    return mix(rgb,stone,.85);
  }
  if (tag == ${woodlandTag.brass} || tag == ${woodlandTag.brassRing}) {
    float shine = tag == ${woodlandTag.brassRing} ? brassHighlight : 1.;
    // Reflected sky forms a band on the curved rim, not a glow around the arch.
    vec3 umber = mix(vec3(.26,.125,.215),vec3(.46,.18,.10),noon)*skyTint;
    vec3 honey = mix(vec3(.77,.44,.21),vec3(1.12,.73,.18),noon)*sunTint;
    vec3 metal = mix(umber,honey,.22*sky+.78*lit)*(.61+.43*base.r);
    float strip = smoothstep(.44,.79,reflect(-toCamera,n).y);
    float glint = smoothstep(.953,.992,dot(n,normalize(sun+toCamera)));
    metal += vec3(.22,.23,.165)*strip*(.6+.4*sky)*shine;
    metal += vec3(.61,.63,.44)*max(glint,crease*.64)*step(.39,direct)*shine;
    return mix(rgb,metal,.91);
  }
  if (tag == ${woodlandTag.leaf} || tag == ${woodlandTag.tip}) {
    // Only small peripheral leaf fans transmit backlight. Check the light map
    // just beyond the thin blade; a second crown above it should still occlude it.
    bool tip = tag == ${woodlandTag.tip};
    vec3 shade = mix(vec3(.032,.073,.178),vec3(.025,.168,.219),noon);
    vec3 jade = mix(vec3(.058,.205,.287),vec3(.078,.457,.341),noon);
    vec3 olive = mix(vec3(.10,.264,.375),vec3(.39,.688,.245),noon);
    vec3 light = mix(vec3(.252,.48,.565),vec3(.919,.911,.335),noon);
    vec3 dark = mix(shade,jade,sky*.78+.20*base.g)*skyTint;
    // A lit branch still has a green body. Reserve the yellow crest for its
    // brightest upward strokes and the few sprays that transmit the sun.
    float crest = smoothstep(.48,1.,direct) * smoothstep(.48,.92,base.g);
    vec3 sunlit = mix(olive,light,crest)*sunTint;
    vec3 leaves = mix(dark,sunlit,lit)*(.52+.65*base.g);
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
  if (tag == ${woodlandTag.meadow}) {
    // Cast tree shadows stay blue-green even on the golden path. The same
    // ramp runs on planted grass so a passing cloud cannot leave bright roots.
    vec3 shade = base*mix(vec3(.155,.26,.53),vec3(.28,.55,.70),noon)+vec3(.015,.032,.081);
    vec3 light = base*mix(vec3(.46,.57,.94),vec3(1.28,1.15,.72),noon)+vec3(.045,.036,.014);
    return mix(rgb,mix(shade,light,lit)*(.70+.30*sky),.74);
  }
  return rgb;
}`;
