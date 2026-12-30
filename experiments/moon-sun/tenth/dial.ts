import type { PixelWorldOptions } from '@game-kit/plugin-pixel-world';
import { dialTag as t } from '../eighth/steps';

// Old gold catches the sky along two narrow turned edges. Keep the recessed
// channel and the setting of each turquoise cabochon darker than the register.
export const dial: NonNullable<PixelWorldOptions['detail']> = {
  priority: /* glsl */ `
    float priority(int tag) {
      if (tag == ${t.jewel}) return 3.8;
      if (tag == ${t.hour}) return 2.75;
      if (tag == ${t.minor} || tag == ${t.lip}) return 1.68;
      if (tag == ${t.rail} || tag == ${t.rim} || tag == ${t.patina}) return 1.38;
      if (tag == ${t.leaf}) return 1.28;
      if (tag == ${t.bed} || tag == 0) return .79;
      return 1.;
    }`,
  finish: /* glsl */ `
    float valueOf(vec3 c) { return dot(c,vec3(.27,.60,.13)); }
    vec3 detailFinish(int role, vec3 rgb, vec3 base, vec3 p, vec3 normal, float direct,
                      float edge, float contact, float wet) {
      // Keep strokes on the stone as the eye turns. Break the polish in the
      // tangential direction of the wheel, and along the grain of the approach.
      vec2 d = p.xz-vec2(4.14,-.46);
      float r = length(d);
      float light = valueOf(rgb);
      vec3 sky = mix(vec3(.68,.78,1.),vec3(1.05,1.,.86),daylight);
      vec3 chroma = rgb-light;
      float shade = 1.-.72*contact;
      if (role == ${t.wet} || role == ${t.basalt}) {
        bool stone = role == ${t.wet};
        vec2 grain = r<1.86 ? vec2(atan(d.y,d.x)*max(.4,r),r) : mat2(.91,.41,-.41,.91)*d;
        float row = floor(grain.y*17.);
        float flake = sin(floor(grain.x*4.+row*.37)*4.31+row*2.77);
        float lip = 1.-step(.97,normal.y);
        float shine = step(.20,wet)*step(.41,flake)*step(contact,.01);
        float mark = step(.8,flake)*step(.35,direct);
        float level = light + lip*(stone ? .063 : .035) + .042*mark + .064*shine;
        // A narrow range for the basalt under the feet, a broken blue glaze on
        // the approach. The reflected lamp colour survives the stone ramp.
        vec3 dark = vec3(.101,.118,.191);
        vec3 middle = stone ? vec3(.305,.355,.456) : vec3(.253,.221,.286);
        vec3 top = stone ? vec3(.718,.785,.816) : vec3(.54,.436,.443);
        float q = floor(clamp(level*1.30,0.,1.)*7.+.5)/7.;
        vec3 slate = mix(dark,middle,min(1.,q*2.1));
        slate = mix(slate,top,max(0.,(q-.48)/.52));
        vec3 tint = clamp(chroma,vec3(-.16),vec3(.30));
        vec3 c = slate*mix(vec3(.945,.965,1.),vec3(1.15,1.01,.808),daylight);
        c += tint*(.18+.56*smoothstep(.035,.18,chroma.r));
        if (stone) c += vec3(.073,.091,.086)*shine + .24*max(vec3(0.),rgb-.7);
        else c *= .91;
        return mix(c*shade, dark, .49*edge);
      }
      if (role == ${t.leaf}) {
        // Root, fold and tip are interpolated along the individual blade.
        float blade = base.g*.76 + min(.35,light)*.62 + direct*.085;
        vec3 green = vec3(.042,.114,.166);
        if (blade>.35) green=vec3(.075,.215,.226);
        if (blade>.49) green=vec3(.098,.344,.294);
        if (blade>.63) green=vec3(.305,.54,.333);
        if (blade>.78) green=vec3(.68,.755,.371);
        return green*sky*(.68+.25*daylight+.28*direct)+.28*rgb;
      }
      if (role == ${t.lip}) return vec3(.445,.598,.688)*sky*(.54+light*.66)*shade;
      if (role == 0) return mix(vec3(.065,.069,.14),rgb,.47)*shade;
      if (role == ${t.bed}) {
        vec3 channel = base.g>base.r ? vec3(.084,.205,.219) : vec3(.213,.138,.139);
        float inset=step(1.355,r)*step(r,1.54);
        return channel*sky*(.46+.42*step(.19,light)+.27*step(.36,light)+.21*inset)+.34*rgb;
      }
      if (role == ${t.jewel}) return vec3(.036,.148,.205)+min(rgb,vec3(.085,.19,.22))*.68;
      if (role == ${t.patina}) return mix(vec3(.053,.262,.278),vec3(.28,.68,.555),
          .37*step(.18,light)+.37*step(.33,light)+.26*step(.5,light))*sky+.13*rgb;
      vec2 radial = d/max(r,.001);
      float stripe = abs(dot(radial,vec2(.58,.815)));
      float polish = .36*step(.48,stripe)+.37*step(.79,stripe)+.27*step(.955,stripe);
      float key = min(.50,light*.59)+direct*.08;
      if (role == ${t.hour}) key+=.55;
      if (role == ${t.minor}) key+=.245;
      if (role == ${t.rail}) key+=.05+polish*.185+.145*step(r,1.265);
      if (role == ${t.rim}) key+=.165+polish*.215+.215*step(1.634,r);
      vec3 gold = vec3(.413,.188,.165);
      if (key>.28) gold=vec3(.66,.311,.168);
      if (key>.42) gold=vec3(.843,.471,.185);
      if (key>.57) gold=vec3(.986,.678,.275);
      if (key>.73) gold=vec3(1.,.832,.447);
      if (key>.90) gold=vec3(1.,.948,.732);
      float incident = light/max(.22,valueOf(base));
      float reflection = .37+.26*step(.41,incident)+.21*step(.66,incident)+.16*step(.9,incident);
      vec3 bronze = mix(gold*vec3(.60,.66,.82)+vec3(.028,.055,.099),gold,reflection);
      return bronze*(.68+.32*reflection)+.16*clamp(chroma,vec3(-.42),vec3(.42));
    }`,
};
