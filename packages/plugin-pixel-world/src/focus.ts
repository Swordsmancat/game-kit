import { Vector3, Vector4, type ShaderMaterial, type Vector3Like } from 'three';

export const PIXEL_CROWN_FOCUS_LIMIT = 4;

export interface PixelCrownFocus {
  /** Actor's ground anchor and optional posed weapon endpoint, both in world metres. */
  readonly foot: Vector3Like;
  readonly bladeTip?: Vector3Like;
}

const leafUniforms = Symbol('leafUniforms');

export interface PixelFocus {
  /** Replace up to four foci by value after posing the actors and before rendering. */
  setFocus(actors: readonly PixelCrownFocus[]): void;
  clear(): void;
  readonly [leafUniforms]: {
    focusFoot: { value: Vector4[] };
    focusTip: { value: Vector3[] };
    focusCount: { value: number };
  };
}

/** Share the same actor poses across canopy batches without owning any materials. */
export function createPixelFocus(): PixelFocus {
  const feet = Array.from({ length: PIXEL_CROWN_FOCUS_LIMIT }, () => new Vector4());
  const tips = Array.from({ length: PIXEL_CROWN_FOCUS_LIMIT }, () => new Vector3());
  const count = { value: 0 };
  return {
    [leafUniforms]: { focusFoot: { value: feet }, focusTip: { value: tips }, focusCount: count },
    setFocus(actors) {
      if (actors.length > PIXEL_CROWN_FOCUS_LIMIT) throw new RangeError('Too many crown foci');
      for (let i = 0; i < actors.length; i++) {
        const { foot, bladeTip } = actors[i]!;
        feet[i]!.set(foot.x, foot.y, foot.z, bladeTip ? 1 : 0);
        if (bladeTip) tips[i]!.copy(bladeTip);
      }
      count.value = actors.length;
    },
    clear() { count.value = 0; },
  };
}

/** Bind before first render. The controller can outlive any individual batch. */
export function bindLeafFocus(material: ShaderMaterial, focus: PixelFocus): void {
  material.defines.CROWN_FOCUS_LIMIT = PIXEL_CROWN_FOCUS_LIMIT;
  Object.assign(material.uniforms, focus[leafUniforms]);
}

export const leafFocusFragment = /* glsl */ `
uniform bool solarPass, mirrorPass;
float hash(vec3 p) {
  p = fract(p * vec3(.1031,.11369,.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
#ifdef CROWN_FOCUS_LIMIT
  uniform int focusCount;
  uniform vec4 focusFoot[CROWN_FOCUS_LIMIT];
  uniform vec3 focusTip[CROWN_FOCUS_LIMIT];
  // Orthographic view: XY is projected distance in metres. Interpolate the
  // target's depth at the nearest projected point, not at the actor's origin.
  float foregroundDistance(vec3 p, vec3 a, vec3 b) {
    vec3 line = b - a;
    vec3 d = p - a;
    d -= line * clamp(dot(d.xy,line.xy)/max(.0001,dot(line.xy,line.xy)),0.,1.);
    return d.z > .14 ? length(d.xy) : 100.;
  }
  void revealActors(vec3 movingPoint, vec3 restPoint) {
    if (solarPass || mirrorPass) return;
    vec3 up = viewMatrix[1].xyz;
    for (int i=0; i<focusCount; ++i) {
      vec4 foot = focusFoot[i];
      vec3 p = mat3(viewMatrix) * (movingPoint - foot.xyz);
      float d = foregroundDistance(p, .12*up, 1.53*up) - .72;
      if (foot.w > .5) {
        vec3 tip = mat3(viewMatrix) * (focusTip[i] - foot.xyz);
        d = min(d, foregroundDistance(p, .79*up, tip) - .37);
      }
      // Broken edges travel with the leaves, not with the viewport.
      if (d < .38 && d < .11 + .27*hash(floor(restPoint*vec3(4.,6.,4.)))) discard;
    }
  }
#endif`;
