export interface PixelView {
  /** World-space focus, in metres. Y is up. */
  x: number;
  y: number;
  z: number;
  /** Radians from +Z toward +X, and above the horizon. */
  yaw: number;
  elevation: number;
  pixelsPerMetre: number;
}

export interface SnappedView {
  x: number;
  y: number;
  z: number;
  /** Fractional framebuffer texels to add to the display sample (Y up). */
  offsetX: number;
  offsetY: number;
}

/** Project on camera right/up, preserving depth even over a slope or at oblique yaw. */
export function snapPixelView(view: PixelView, out: SnappedView = {x: 0, y: 0, z: 0, offsetX: 0, offsetY: 0}, ppm = view.pixelsPerMetre): SnappedView {
  const { x, y, z, yaw, elevation } = view;
  if (!(ppm > 0 && Number.isFinite(ppm))) throw new RangeError('pixelsPerMetre must be finite and positive');
  const s = Math.sin(yaw), c = Math.cos(yaw), h = Math.sin(elevation), v = Math.cos(elevation);
  const right = (x * c - z * s) * ppm;
  const up = (y * v - (x * s + z * c) * h) * ppm;
  const dx = right - Math.round(right), dy = up - Math.round(up);
  out.x = x - (c * dx - s * h * dy) / ppm;
  out.y = y - v * dy / ppm;
  out.z = z + (s * dx + c * h * dy) / ppm;
  out.offsetX = dx;
  out.offsetY = dy;
  return out;
}
