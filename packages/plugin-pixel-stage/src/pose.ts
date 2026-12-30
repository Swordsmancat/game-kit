export type PixelPoint = readonly [number, number];

/** Scalar channels in rows [normalized time, ...values], strictly increasing from 0 to 1.
 * Positive delays (up to .25 cycles) trail at mid-stroke without moving either end pose. */
export function samplePixelPose(
  keys: readonly (readonly number[])[], progress: number, delays: readonly number[] = [],
): number[] {
  const u = Math.min(1, Math.max(0, progress));
  const values: number[] = [];
  for (let i = 1; i < keys[0]!.length; i++) {
    const t = u - (delays[i - 1] ?? 0) * 4 * u * (1 - u);
    let k = 1;
    while (k < keys.length - 1 && t > keys[k]![0]!) k++;
    const a = keys[k - 1]!, b = keys[k]!;
    const f = Math.min(1, Math.max(0, (t - a[0]!) / (b[0]! - a[0]!)));
    values.push(a[i]! + (b[i]! - a[i]!) * f * f * (3 - 2 * f));
  }
  return values;
}

/** Per-channel amplitude and phase in cycles. Unspecified channels stay planted. */
export function cyclePixelPose(
  rest: readonly number[], amplitudes: readonly number[], offsets: readonly number[], cycles: number,
): number[] {
  return rest.map((v, i) => amplitudes[i]
    ? v + amplitudes[i]! * Math.sin((cycles - (offsets[i] ?? 0)) * Math.PI * 2) : v);
}

/** Elbow or knee on the chosen side of a fixed support. Clamp unreachable targets to full extension/folding. */
export function pixelJoint(
  a: PixelPoint, b: PixelPoint, upper: number, lower: number, bend: number,
): [number, number] {
  const x = b[0] - a[0], y = b[1] - a[1];
  const length = Math.hypot(x, y);
  if (!length) return [a[0], a[1] + Math.round(bend * upper)];
  const d = Math.min(upper + lower, Math.max(Math.abs(upper - lower), length));
  const along = (d * d + upper * upper - lower * lower) / (2 * d);
  const across = bend * Math.sqrt(Math.max(0, upper * upper - along * along));
  return [Math.round(a[0] + (along * x - across * y) / length),
    Math.round(a[1] + (along * y + across * x) / length)];
}

/** Rigid local socket offset rotated clockwise in radians around an art-space pivot. */
export function pixelAnchor([x, y]: PixelPoint, angle: number, dx: number, dy: number): [number, number] {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return [x + Math.round(dx * cos - dy * sin), y + Math.round(dx * sin + dy * cos)];
}

/** Detached piece sampled from the release pose, independent of subsequent owner movement.
 * t runs from 0 to 1, rise is the upward initial speed per clip, spin is total radians. */
export function pixelDebris([x, y]: PixelPoint, t: number, dx: number, rise: number, drop: number, spin: number) {
  return { x: x + Math.round(dx * t), y: y + Math.round(-rise * t * (1 - t) + drop * t * t), angle: spin * t };
}
