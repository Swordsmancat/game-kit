type Context = CanvasRenderingContext2D

function oval(x: number, y: number, rx: number, ry: number, angle = 0) {
  const path = new Path2D()
  path.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2)
  return path
}

// Local coordinates for each joint keep the printed shapes rigid as the pose changes.
function makeShapes() {
  return {
    tail: new Path2D('M 2 5 C -13 11 -31 8 -39 -3 C -42 -7 -44 -15 -41 -16 C -38 -17 -36 -10 -31 -8 C -20 -3 -12 -10 0 -9 Z'),
    tailLight: new Path2D('M -41 -15 Q -40 -17 -36 -12 C -25 2 -12 -12 -3 -7 C -17 -5 -29 5 -41 -15'),
    haunch: new Path2D('M -13 -45 C -13 -35 -23 -29 -22 -16 C -21 -5 -12 -2 1 -3 C 13 -3 20 -9 19 -20 C 18 -30 12 -33 13 -43 Z'),
    backLight: new Path2D('M -20 -13 C -24 -25 -12 -32 -13 -41 L -9 -38 C -11 -31 -19 -27 -20 -13'),
    bib: new Path2D('M -8 -41 C -7 -33 -14 -29 -12 -18 C -10 -6 1 -5 9 -9 C 19 -14 14 -25 11 -33 L 12 -41 Z'),
    bibLight: new Path2D('M -6 -31 Q 3 -28 11 -33 Q 16 -20 10 -14 C 5 -9 -8 -11 -9 -23 Z'),
    foot: new Path2D('M -7 -3 C -5 -10 4 -9 6 -4 C 7 -2 12 -2 11 2 Q 11 4 8 4 Q 7 6 4 5.6 Q 2 7 -3 6 C -8 5 -9 1 -7 -3'),
    toes: new Path2D('M -3 5 Q -3 2 0 1 M 3 5 Q 3 2 5 1 M 8 3 Q 8 1 9 1'),
    arm: new Path2D('M -5 1 C -5 -6 3 -7 6 -1 C 10 5 11 16 6 18 Q 2 20 0 16 C -3 15 -2 11 -3 9 Z'),
    sleeve: new Path2D('M -4 2 C -4 -5 2 -6 5 -1 Q 8 3 7 9 Q 4 12 -1 11 Z'),
    fingers: new Path2D('M 1 16 Q 1 14 2 13 M 5 17 L 5 14.5'),

    streamer: new Path2D('M 2 -3 C -9 -7 -12 -1 -20 -4 L -26 -7 L -24 0 L -30 4 C -16 12 -11 1 1 5 Z'),
    hem: new Path2D('M -21 -3.8 L -18 -3.1 Q -17 1 -20 6.7 L -23 6.3 Q -20 1 -21 -3.8'),
    ribbonLight: new Path2D('M -25 -6 C -15 1 -10 -7 0 -3 L -3 -1 C -12 -4 -17 4 -25 -6'),
    collar: new Path2D('M -18 -47 Q 2 -39 17 -45 Q 22 -43 18 -39 C 19 -34 9 -32 1 -32 Q -11 -32 -18 -37 Q -23 -41 -18 -47'),
    collarLight: new Path2D('M -17 -42 Q 3 -35 18 -41 Q 14 -36 6 -35.5 Q -5 -34 -17 -39'),
    knot: new Path2D('M -20 -43 C -27 -42 -24 -31 -19 -32 Q -12 -32 -13 -39 Q -15 -44 -20 -43'),
    knotLight: new Path2D('M -22 -36 Q -24 -42 -17 -41 Q -20 -40 -22 -36'),

    ear: oval(0, 0, 6.3, 6.5),
    earInside: oval(0.2, 0.6, 3.8, 3.9),
    earLight: new Path2D('M -5 -1 Q -4 -6 1 -5 Q -3 -4 -5 -1'),
    head: new Path2D('M -27 -2 C -25 -12 -17 -19 -7 -21 Q -9 -22 -9 -23 Q -5 -23 -2 -21 Q 0 -23 4 -22 L 3 -21 C 15 -21 24 -14 26 -4 C 31 12 19 21 4 21.5 C -14 23 -31 16 -27 -2'),
    crown: new Path2D('M -26 2 C -25 -12 -11 -22 0 -20 C -11 -18 -17 -13 -20 -7 L -20 -10 Q -24 -5 -26 2'),
    tuft: new Path2D('M -10 -13 Q -7 -17 -5 -16 Q -6 -14 -10 -13 M -4 -13 Q -2 -16 0 -15 Q -1 -13 -4 -13'),
    cheeks: new Path2D('M -26 6 Q -20 9 -15 6 Q -12 5 -8 6 C -3 5 -2 0 5 0 C 12 0 12 6 17 6 Q 22 8 26 4 C 25 15 15 20 4 20.5 C -12 21 -23 16 -26 6'),
    muzzle: new Path2D('M -10 9 C -10 4 -1 2 5 2 C 13 2 18 6 17 10 Q 15 15 6 13 Q 1 16 -6 14 Q -10 13 -10 9'),
    blush: oval(0, 0, 4.3, 2.1, -0.13),
    brow: new Path2D('M -3 1 Q -0.5 -2 2.5 -0.5 Q 3 0.3 2 0.6 Q 0 0 -2 2 Q -3.5 2 -3 1'),
    eye: oval(0, 0, 3.35, 4.05),
    iris: new Path2D('M -2.4 1 Q 0 3 2.4 1 C 2 4.1 -1.8 4 -2.4 1'),
    gleam: oval(-0.95, -1.55, 1.15, 1.12),
    spark: oval(1.4, 0.5, 0.44, 0.44),
    closed: new Path2D('M -3 1 Q 0 -3.7 3 0.6'),
    nose: new Path2D('M -0.7 4.3 C -0.8 1.7 9.1 1.3 9.6 3.8 C 10 5.3 6.8 7.9 5 7.9 C 2.7 7.9 -0.5 6 -0.7 4.3'),
    noseLight: oval(2.9, 3.65, 1.7, 0.69, -0.2),
    smile: new Path2D('M 5 7 L 5 9 Q 2.9 12 -0.2 9.4 M 5 9 Q 8 11.5 10 9'),
    grin: new Path2D('M -0.4 9 Q 5 10 10 8.6 Q 9 15 5.3 15 C 2.4 15 0 11.7 -0.4 9'),
    tongue: new Path2D('M 2.1 12.5 Q 5 10.9 8.3 12.6 Q 5.6 16 2.1 12.5'),
    freckles: oval(0, 0, 0.73, 0.67),
    whiskers: new Path2D('M -14 8 Q -25 6 -34 7.5 M -13 11 Q -24 11 -31 15 M 21 8 Q 28 5 34 6 M 20 11 Q 27 10 32 13'),
    leaf: new Path2D('M 0 0 C -11 3 -15 -4 -16 -11 C -10 -9 -1 -12 0 0'),
    leafLight: new Path2D('M -15 -10 Q -4 -11 -1 -1 Q -9 -5 -15 -10'),
    vein: new Path2D('M 2 2 Q -3 -2 -12 -7 M -6 -3 L -7 -6.5'),
  }
}

function light(g: Context, x: number, y: number, radius: number, sun: string, mid: string, shade: string) {
  const wash = g.createRadialGradient(x, y, 0, x, y, radius)
  wash.addColorStop(0, sun)
  wash.addColorStop(0.64, mid)
  wash.addColorStop(1, shade)
  return wash
}

interface Coat {
  sun: string
  mid: string
  dark: string
  rim: string
  head: CanvasGradient
  body: CanvasGradient
  tail: CanvasGradient
  ear: CanvasGradient
  foot: CanvasGradient
  arm: CanvasGradient
  cheek: CanvasGradient
}

function makeCoat(g: Context, pup: boolean): Coat {
  const sun = pup ? '#ffdc89' : '#ce8045'
  const mid = pup ? '#eaa24e' : '#99502e'
  const shade = pup ? '#b96132' : '#612e26'
  const dark = pup ? '#8d4628' : '#4c2827'
  return {
    sun, mid, dark,
    rim: pup ? '#fff0a7' : '#f8ac60',
    head: light(g, -12, -15, 41, sun, mid, shade),
    body: light(g, -16, -29, 36, sun, mid, shade),
    tail: light(g, -33, -14, 30, mid, shade, dark),
    ear: light(g, -4, -5, 12, sun, mid, shade),
    foot: light(g, -3, -5, 12, mid, shade, dark),
    arm: light(g, 2, 1, 16, mid, shade, dark),
    cheek: light(g, -7, 3, 29, '#fff8d8', '#ffe5ad', pup ? '#ffca82' : '#e4a568'),
  }
}

// Construct once on first paint so importing the module doesn't require a DOM.
function lazy<T>(make: () => T) {
  let value: T
  return () => value ??= make()
}

const getShapes = lazy(makeShapes)
let adult: Coat
let cub: Coat
const ink = '#321e25'

function line(g: Context, path: Path2D, color: string, width: number) {
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke(path)
}

function foot(g: Context, coat: Coat, side: number, air: number) {
  const shapes = getShapes()
  g.save()
  g.translate(side * (10 + 4 * air), -6.2 - (side < 0 ? 5 : 2) * air)
  g.scale(side, 1)
  g.rotate((side < 0 ? -0.68 : -0.33) * air)
  g.fillStyle = coat.foot
  g.fill(shapes.foot)
  line(g, shapes.toes, coat.dark, 0.95)
  g.restore()
}

function arm(g: Context, coat: Coat, side: number, angle: number) {
  const shapes = getShapes()
  g.save()
  g.translate(side * 15 - 1, -29.5)
  g.scale(side, 1)
  g.rotate(angle)
  g.fillStyle = coat.arm
  g.fill(shapes.arm)
  g.fillStyle = coat.mid
  g.fill(shapes.sleeve)
  line(g, shapes.fingers, coat.dark, 0.95)
  g.restore()
}

function scarf(g: Context, wave: number) {
  const shapes = getShapes()
  g.save()
  g.translate(-18, -38)
  g.rotate(wave)
  g.fillStyle = '#cf3729'
  g.fill(shapes.streamer)
  g.fillStyle = '#ffbd58'
  g.fill(shapes.hem)
  g.fillStyle = '#ff7941'
  g.fill(shapes.ribbonLight)
  g.restore()
  g.fillStyle = '#b22d28'
  g.fill(shapes.collar)
  g.fillStyle = '#f95732'
  g.fill(shapes.collarLight)
  g.fillStyle = '#e85335'
  g.fill(shapes.knot)
  g.fillStyle = '#ffaf60'
  g.fill(shapes.knotLight)
}

function eye(g: Context, coat: Coat, side: number, pup: boolean, lid: number, happy: boolean, air: number) {
  const shapes = getShapes()
  g.save()
  g.translate(side < 0 ? -8.8 : 15.5, -1.4)
  if (pup) g.scale(1.13, 1.13)
  g.save()
  g.translate(-side, -8 - air)
  g.scale(-side, 1)
  g.rotate(pup ? -0.24 : 0.12)
  g.fillStyle = coat.dark
  g.fill(shapes.brow)
  g.restore()
  if (happy) {
    line(g, shapes.closed, ink, 2.25)
  } else {
    g.scale(1, lid)
    g.fillStyle = ink
    g.fill(shapes.eye)
    if (lid > 0.4) {
      g.fillStyle = '#905037'
      g.fill(shapes.iris)
      g.fillStyle = '#fffde9'
      g.fill(shapes.gleam)
      g.fill(shapes.spark)
    }
  }
  g.restore()
}

function head(g: Context, coat: Coat, pup: boolean, t: number, air: number, happy: boolean) {
  const shapes = getShapes()
  g.save()
  g.translate(1.2 + air, (pup ? -55 : -58) - air - (happy ? 1 : 0))
  g.rotate((happy ? -0.095 : pup ? 0.055 : 0) + 0.026 * Math.sin(t * 1.85) - air * 0.065)
  if (pup) g.scale(1.07, 1.12)
  for (let side = -1; side <= 1; side += 2) {
    g.save()
    g.translate(side * 23.6, -12.2)
    g.fillStyle = coat.ear
    g.fill(shapes.ear)
    g.fillStyle = coat.dark
    g.fill(shapes.earInside)
    g.fillStyle = coat.rim
    g.fill(shapes.earLight)
    g.restore()
  }
  g.fillStyle = coat.head
  g.fill(shapes.head)
  g.fillStyle = coat.rim
  g.fill(shapes.crown)
  g.fill(shapes.tuft)
  g.fillStyle = coat.cheek
  g.fill(shapes.cheeks)
  g.fillStyle = '#fff5d4'
  g.fill(shapes.muzzle)

  const blink = Math.abs(((t + 1.45) % 3.85) - 1.925)
  const lid = Math.max(0.15, Math.min(1, blink * 11 + air))
  for (let side = -1; side <= 1; side += 2) {
    eye(g, coat, side, pup, lid, happy, air)
    g.save()
    g.translate(side < 0 ? -16.7 : 21, 4.6)
    g.scale(side < 0 ? 1 : -0.76, 1)
    g.fillStyle = happy ? '#f68158' : '#fa875bbf'
    g.fill(shapes.blush)
    g.restore()
    g.save()
    g.translate(4 + side * 10.6, 7.6)
    g.scale(side, 1)
    g.fillStyle = '#a4613f'
    g.fill(shapes.freckles)
    g.translate(3, 1.2)
    g.fill(shapes.freckles)
    g.translate(-2.2, 1.7)
    g.fill(shapes.freckles)
    g.restore()
  }
  line(g, shapes.whiskers, '#fff4c9', 1.12)
  if (happy) {
    g.fillStyle = ink
    g.fill(shapes.grin)
    g.fillStyle = '#ff8269'
    g.fill(shapes.tongue)
  }
  line(g, shapes.smile, ink, 1.35)
  g.fillStyle = ink
  g.fill(shapes.nose)
  g.fillStyle = '#ad7360'
  g.fill(shapes.noseLight)
  if (pup) {
    g.translate(-3.5, -20)
    g.rotate(0.075 * Math.sin(t * 3.4) - air * 0.25)
    line(g, shapes.leaf, '#245d40', 1.5)
    g.fillStyle = '#66a934'
    g.fill(shapes.leaf)
    g.fillStyle = '#bddf50'
    g.fill(shapes.leafLight)
    line(g, shapes.vein, '#30683e', 1.05)
  }
  g.restore()
}

/** Feet are anchored at the origin. The caller owns the jump arc and facing. */
export function drawOtter(g: CanvasRenderingContext2D, pup: boolean, time: number, air: number, happy: boolean): void {
  const shapes = getShapes()
  const coat = pup ? (cub ??= makeCoat(g, true)) : (adult ??= makeCoat(g, false))
  const t = time + (pup ? 1.13 : 0)
  const breath = Math.sin(t * 2.65)
  const wave = Math.sin(t * (happy ? 8 : 3.3))
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.save()
  g.translate(-7, -12)
  g.rotate((happy ? 0.13 : 0.047) * wave - 0.25 * air)
  if (pup) g.scale(0.88, 1)
  g.fillStyle = coat.tail
  g.fill(shapes.tail)
  g.fillStyle = coat.sun
  g.fill(shapes.tailLight)
  g.restore()

  foot(g, coat, 1, air)
  g.save()
  g.scale(1 - air * 0.035, 1 + 0.012 * breath + air * 0.035 + (happy ? 0.018 * wave : 0))
  g.fillStyle = coat.body
  g.fill(shapes.haunch)
  g.fillStyle = coat.sun
  g.fill(shapes.backLight)
  g.fillStyle = coat.cheek
  g.fill(shapes.bib)
  g.fillStyle = '#fff0c7'
  g.fill(shapes.bibLight)
  const reach = happy ? -1.55 + wave * 0.15 : pup ? 1.04 : 0.54
  arm(g, coat, 1, reach - (pup || happy ? 0 : 0.38) - 1.62 * air + 0.045 * breath)
  arm(g, coat, -1, (happy ? -1.08 : reach) - 1.22 * air - 0.055 * wave)
  if (!pup) scarf(g, -0.08 + 0.085 * Math.sin(t * 4.2) - 0.16 * air)
  head(g, coat, pup, t, air, happy)
  g.restore()
  foot(g, coat, -1, air)
  g.restore()
}
