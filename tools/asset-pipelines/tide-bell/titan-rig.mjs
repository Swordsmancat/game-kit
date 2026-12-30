// Transfer weight between planted supports without displacing either foot.
export function balance(front, back, weight, dx, dy) {
  return [Math.round(back[0] + weight * (front[0] - back[0]) + dx),
    Math.round(back[1] + weight * (front[1] - back[1]) + dy)]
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
