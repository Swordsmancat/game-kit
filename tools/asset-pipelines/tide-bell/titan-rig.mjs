// A pose is a vector of scalar channels. Rows are [progress, ...pose].
// Delays shift the middle of a motion while preserving the two contact poses.
export function samplePose(keys, progress, delays = []) {
  const pose = []
  for (let i = 1; i < keys[0].length; i++) {
    const t = progress - (delays[i - 1] || 0) * 4 * progress * (1 - progress)
    let k = 1
    while (k < keys.length - 1 && t > keys[k][0]) k++
    const a = keys[k - 1], b = keys[k]
    const u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])))
    pose.push(a[i] + (b[i] - a[i]) * u * u * (3 - 2 * u))
  }
  return pose
}

// Phase offsets are in cycles. Give a planted limb zero amplitude on the
// pinned channels and drive looser attachments a fraction of a cycle later.
export function cyclePose(rest, amplitudes, offsets, cycles) {
  return rest.map((v,i) => amplitudes[i]
    ? v + amplitudes[i] * Math.sin((cycles - offsets[i]) * Math.PI * 2)
    : v)
}

// Transfer weight between planted supports without displacing either foot.
export function balance(front, back, weight, dx, dy) {
  return [Math.round(back[0] + weight * (front[0] - back[0]) + dx),
    Math.round(back[1] + weight * (front[1] - back[1]) + dy)]
}

// Two-segment IK. For targets beyond reach the chain straightens along the
// line of action. The attachment at either end stays on its authored marker.
export function joint(a, b, upper, lower, bend) {
  const x = b[0] - a[0], y = b[1] - a[1]
  const length = Math.hypot(x, y) || 1
  const d = Math.min(upper + lower, Math.max(Math.abs(upper - lower), length))
  const along = (d * d + upper * upper - lower * lower) / (2 * d)
  const across = bend * Math.sqrt(Math.max(0, upper * upper - along * along))
  return [Math.round(a[0] + (along * x - across * y) / length),
    Math.round(a[1] + (along * y + across * x) / length)]
}

export function anchor([x, y], angle, dx, dy) {
  const cos = Math.cos(angle), sin = Math.sin(angle)
  return [x + Math.round(dx * cos - dy * sin), y + Math.round(dx * sin + dy * cos)]
}

// Parts use local pixel coordinates around a pivot. The extra transparent
// border keeps rotated bitmap edges out of the painted region.
export function stamp(ctx, part, [x, y], angle = 0) {
  if (!angle) {
    ctx.drawImage(part.image, x + part.left, y + part.top)
    return
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.drawImage(part.image, part.left, part.top)
  ctx.restore()
}
