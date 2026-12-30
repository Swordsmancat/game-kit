import { splice } from '../eleventh/study';
import { createLighting as original } from '../twelfth/lighting';
import { foliage, painted } from '../seventeenth/study';
export { pixelOutput } from '../twelfth/lighting';

// The original woodland shading applies its own green palette twice before
// the grouped bounce. Use the material's wash weight for all three stages.
export const woodlandMix={value:1};
export function createLighting(...args:Parameters<typeof original>) {
  const pass=original(...args);
  if(woodlandMix.value===1) return pass;
  const {light}=pass;
  light.uniforms.woodlandMix=woodlandMix;
  const ramp='return mix(rgb,leaves,.91);';
  const weight=`uniform float woodlandMix;
float foliageWeight() {
  int id=int(texelFetch(surfaceTags,ivec2(gl_FragCoord.xy),0).a*255.+.5);
  return (id&240)==${painted+foliage} ? woodlandMix : 1.;
}
`;
  const shader=splice(light.fragmentShader,'uniform sampler2D surfaceTags;',`uniform sampler2D surfaceTags;\n${weight}`);
  light.fragmentShader=splice(splice(shader,ramp,'return mix(rgb,leaves,.91*foliageWeight());'),
    'rgb=painted(kind,rgb,lampLight);','rgb=mix(rgb,painted(kind,rgb,lampLight),foliageWeight());');
  return pass;
}
