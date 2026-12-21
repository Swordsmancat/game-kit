type Pen = CanvasRenderingContext2D
type Random = () => number
const turn = 2 * Math.PI

function fill(g: Pen, color: string) {
  g.fillStyle = color
  g.fill()
}

function stroke(g: Pen, color: string, width: number) {
  g.lineWidth = width
  g.strokeStyle = color
  g.stroke()
}

function oval(g: Pen, x: number, y: number, rx: number, ry: number, color: string, angle = 0) {
  g.beginPath()
  g.ellipse(x, y, rx, ry, angle, 0, turn)
  fill(g, color)
}

// A tapered stroke with the thickest part just downstream of the bend.
function gleam(g: Pen, x: number, y: number, r: number, bend: number, width: number, color: string) {
  g.beginPath()
  g.moveTo(x - r, y)
  g.bezierCurveTo(x - r * .3, y + bend, x + r * .36, y + bend, x + r, y)
  g.bezierCurveTo(x + r * .21, y + bend + width, x - r * .16, y + bend + width, x - r, y)
  fill(g, color)
}

function water(g: Pen, w: number, h: number, s: number, random: Random) {
  const jade = g.createLinearGradient(.23 * w, 0, .68 * w, h)
  jade.addColorStop(0, '#329b98')
  jade.addColorStop(.28, '#57c4ab')
  jade.addColorStop(.68, '#3fb0a4')
  jade.addColorStop(1, '#238d93')
  g.fillStyle = jade
  g.fillRect(0, 0, w, h)

  // Broad, interlocking washes follow the bend in the river.
  g.save()
  g.scale(w, h)
  g.beginPath()
  g.moveTo(0, .11)
  g.bezierCurveTo(.44, .02, .54, .27, .91, .12)
  g.bezierCurveTo(.76, .26, .45, .17, .43, .26)
  g.bezierCurveTo(.41, .34, .68, .28, .77, .39)
  g.bezierCurveTo(.61, .32, .52, .43, .31, .37)
  g.bezierCurveTo(.1, .32, .14, .46, 0, .45)
  fill(g, '#b6edaf23')
  g.beginPath()
  g.moveTo(1, .24)
  g.bezierCurveTo(.69, .23, .93, .44, .43, .46)
  g.bezierCurveTo(.28, .47, .12, .52, .09, .63)
  g.bezierCurveTo(.25, .45, .47, .57, .67, .5)
  g.bezierCurveTo(.82, .45, .96, .52, 1, .62)
  fill(g, '#0b798f27')
  g.beginPath()
  g.moveTo(0, .78)
  g.bezierCurveTo(.24, .65, .38, .86, .62, .68)
  g.bezierCurveTo(.77, .56, .96, .6, 1, .49)
  g.lineTo(1, .65)
  g.bezierCurveTo(.7, .65, .8, .91, .35, .81)
  g.bezierCurveTo(.19, .78, .09, .87, 0, .91)
  fill(g, '#9be8b126')
  g.restore()

  function dapples(x: number, y: number, radius: number) {
    g.save()
    g.translate(x * w, y * h)
    g.rotate(-.22)
    g.scale(radius * s, radius * s * .54)
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 1.5)
    light.addColorStop(0, '#fff1973a')
    light.addColorStop(1, '#daffaf00')
    g.fillStyle = light
    g.fillRect(-1.5, -1.5, 3, 3)
    for (let i = 0; i < 17; i++) {
      const a = random() * turn, d = Math.sqrt(random())
      const r = .035 + random() ** 2 * .28
      oval(g, Math.cos(a) * d, Math.sin(a) * d, r, r * (.3 + random() * .54),
        i % 3 ? '#eaffe41b' : '#fff9b425', random() * .6 - .1)
    }
    g.restore()
  }
  dapples(.12, .27, 132)
  dapples(.41, .19, 75)
  dapples(.79, .37, 104)
  dapples(.3, .6, 78)
  dapples(.62, .76, 119)
  dapples(.92, .66, 80)

  function eddy(x: number, y: number, r: number, tilt: number) {
    g.save()
    g.translate(w * x, h * y)
    g.rotate(tilt)
    g.scale(r * s, r * s)
    gleam(g, 0, 0, 1, .22, .043, '#a8f7d841')
    gleam(g, .34, .16, .47, .064, .024, '#d5ffe565')
    gleam(g, -.44, .06, .32, .02, .025, '#dbffe454')
    gleam(g, .66, -.01, .19, -.018, .05, '#fffcc796')
    g.restore()
  }
  eddy(.22, .23, 75, .04)
  eddy(.67, .32, 114, -.17)
  eddy(.12, .47, 98, -.21)
  eddy(.46, .54, 63, .04)
  eddy(.86, .59, 92, .13)
  eddy(.24, .73, 74, .09)
  eddy(.59, .8, 107, -.19)
  for (let i = 0; i < 68; i++) {
    const x = random() * w, y = random() * h, r = (3 + random() ** 2 * 27) * s
    gleam(g, x, y, r, r * .12, s * (1 + random() * 2), i % 3 ? '#d6ffe335' : '#12687e2a')
    if (i % 4 === 0) oval(g, x + r, y + 6 * s, 3 * s, s, '#fffac87a')
  }
}

type Leaf = readonly [shade: string, light: string, vein: string]
const spruce: Leaf = ['#144c48', '#20604c', '#489165']
const fern: Leaf = ['#216750', '#358255', '#74ae59']
const willow: Leaf = ['#478f50', '#72ac4f', '#b9d95b']
const sun: Leaf = ['#86b648', '#b7d45a', '#f6e881']
const rush: Leaf = ['#30785a', '#54a477', '#a2d877']

function leaf(g: Pen, x: number, y: number, angle: number, length: number, breadth: number,
  curl: number, colors: Leaf) {
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.scale(length, breadth)
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(.3, -1, .65, curl - .68, 1, curl)
  g.bezierCurveTo(.65, curl + .24, .45, 1.25, 0, 0)
  fill(g, colors[0])
  g.beginPath()
  g.moveTo(0, 0)
  g.bezierCurveTo(.3, -1, .65, curl - .68, 1, curl)
  g.quadraticCurveTo(.61, -.03, 0, 0)
  fill(g, colors[1])
  g.beginPath()
  g.moveTo(.09, 0)
  g.quadraticCurveTo(.61, -.1, .89, curl * .74)
  g.quadraticCurveTo(.56, .03, .09, 0)
  fill(g, colors[2])
  if (breadth > 12) {
    g.beginPath()
    g.moveTo(.33, 0)
    g.lineTo(.56, -.47 + curl * .46)
    g.lineTo(.39, 0)
    fill(g, colors[2])
  }
  g.restore()
}

function bush(g: Pen, x: number, y: number, size: number, tilt: number, random: Random) {
  g.save()
  g.translate(x, y)
  g.rotate(tilt)
  g.scale(size, size)
  for (let i = 0; i < 11; i++) {
    const a = i * .32 - 1.55 + random() * .22
    leaf(g, -7, 0, a, 32 + random() * 26, 12 + random() * 9, random() - .5,
      i % 3 ? spruce : fern)
  }
  for (let i = 0; i < 7; i++) {
    leaf(g, -4, -4, i * .49 - 1.7 + random() * .4, 24 + random() * 20, 10 + random() * 7,
      random() - .5, i < 3 ? willow : fern)
  }
  leaf(g, 0, -3, -.65, 31, 13, .25, sun)
  leaf(g, -2, -4, .23, 23, 12, -.28, willow)
  g.restore()
}

function catkin(g: Pen, x: number, y: number, lean: number, length: number) {
  g.save()
  g.translate(x, y)
  g.rotate(lean)
  g.beginPath()
  g.moveTo(0, 0)
  g.quadraticCurveTo(-7, -length * .6, 0, -length - 18)
  stroke(g, '#536b35', 2.4)
  g.translate(0, -length)
  g.rotate(.15)
  g.beginPath()
  g.moveTo(0, -29)
  g.lineTo(0, -16)
  stroke(g, '#ffe297', 1.6)
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(0, -19)
  stroke(g, '#753e2c', 8.5)
  g.beginPath()
  g.moveTo(-1.5, -4)
  g.lineTo(-1.5, -20)
  stroke(g, '#c07234', 5)
  oval(g, -2, -20, 2.1, 3.2, '#ffd063')
  g.restore()
}

function reeds(g: Pen, x: number, y: number, size: number, random: Random) {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  for (let i = 0; i < 9; i++) {
    leaf(g, 0, 0, -1.9 + i * .18, 50 + random() * 49, 7, random() * 2, i % 2 ? spruce : rush)
  }
  catkin(g, 0, 0, .11, 106)
  catkin(g, 3, 0, .46, 82)
  for (let i = 0; i < 7; i++) {
    leaf(g, -2, 0, -1.85 + i * .26, 35 + random() * 34, 6 + random() * 4,
      1.2, i % 3 === 1 ? sun : willow)
  }
  g.restore()
}

function bloom(g: Pen, x: number, y: number, size: number) {
  g.save()
  g.translate(x, y)
  g.scale(size, size * .83)
  oval(g, 2, 4, 9, 9, '#163f4070')
  for (let i = 0; i < 5; i++) {
    g.rotate(turn / 5)
    oval(g, 0, -5.4, 4.2, 5.6, '#ffda9e')
    oval(g, -.4, -6.5, 3.8, 4.6, '#fff6ce')
  }
  oval(g, 0, 1, 4.2, 4.3, '#dc7c33')
  oval(g, -.6, -.3, 3.7, 3.6, '#ffc744')
  oval(g, -1.4, -1.5, 1.6, 1.4, '#fff593')
  g.restore()
}

function stones(g: Pen, x: number, y: number, size: number, side: number) {
  g.save()
  g.translate(x, y)
  g.scale(size, size)
  function rock(cx: number, cy: number, r: number) {
    g.save()
    g.translate(cx, cy)
    g.scale(r, r)
    oval(g, side * .23, .27, 1.28, .68, '#155b698c')
    gleam(g, .34, .73, 1, .24, .066, '#a2e5c8a8')
    g.scale(side, 1)
    g.beginPath()
    g.moveTo(-1, .07)
    g.quadraticCurveTo(-.89, -.71, -.33, -.74)
    g.lineTo(.32, -.68)
    g.quadraticCurveTo(.94, -.51, 1, .21)
    g.quadraticCurveTo(.99, .58, .31, .66)
    g.lineTo(-.58, .55)
    g.quadraticCurveTo(-1.1, .4, -1, .07)
    fill(g, '#385e61')
    g.beginPath()
    g.moveTo(-1, .07)
    g.quadraticCurveTo(-.89, -.71, -.33, -.74)
    g.lineTo(.32, -.68)
    g.lineTo(.67, -.4)
    g.lineTo(.42, .08)
    g.lineTo(-.26, .28)
    g.lineTo(-.83, .23)
    fill(g, '#658787')
    oval(g, -.25, -.35, .58, .31, '#8daba0', -.21)
    oval(g, -.45, -.51, .23, .065, '#dbe2b5', -.31)
    oval(g, -.76, -.27, .07, .048, '#c7dfbf')
    gleam(g, .07, .47, .75, .08, .05, '#60ac9a')
    g.restore()
  }
  rock(0, -21, 15)
  rock(-5, 4, 25)
  rock(16, 17, 11)
  rock(28, -8, 6)
  g.restore()
}

// A bough reaches across the corner, with drooping sprays at uneven intervals.
function canopy(g: Pen, reach: number, depth: number, random: Random) {
  g.beginPath()
  g.moveTo(-10, depth)
  g.quadraticCurveTo(reach * .3, depth * .24, reach, -6)
  g.quadraticCurveTo(reach * .3, depth * .11, -10, depth * .63)
  fill(g, '#244e3c')
  for (let i = 0; i < 6; i++) {
    const t = .08 + i * .16
    const x = t * reach, y = depth * (1 - t) ** 2 * .82
    const drop = (depth - y) * (.65 + random() * .52)
    const drift = 12 + random() * 22
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + drift, y + drop * .35, x + drift * .7, y + drop)
    stroke(g, '#497c47', 2.1)
    for (let j = 6; j >= 0; j--) {
      const f = j / 7
      leaf(g, x + drift * f * (2 - 1.3 * f), y + drop * f * (.7 + .3 * f),
        (j % 2 ? 1.72 : .6) + f * .36, 26 + random() * 20, 7 + random() * 5,
        j % 2 ? -.65 : .63, j < 3 ? fern : i % 3 === 1 ? sun : willow)
    }
  }
  for (let i = 0; i < 5; i++) {
    bush(g, reach * i * .2, depth * (1 - i * .2) ** 2 * .53 - 18, 1.4 - i * .1, .73, random)
  }
}

type Profile = readonly (readonly [height: number, inset: number])[]
const west: Profile = [[0, 2.2], [.1, .97], [.21, .11], [.3, -.34], [.42, -.02],
  [.52, -.21], [.6, -.6], [.72, .08], [.8, -.09], [.91, 1.21], [1, 2.6]]
const east: Profile = [[0, 2.9], [.12, .56], [.23, -.14], [.32, .13], [.42, -.57],
  [.5, -.26], [.61, .08], [.7, -.38], [.78, -.19], [.87, .58], [1, 2.1]]

function bank(g: Pen, w: number, h: number, side: number, random: Random) {
  g.save()
  if (side < 0) {
    g.translate(w, 0)
    g.scale(-1, 1)
  }
  const margin = Math.min(w * .09, 94)
  const profile = side > 0 ? west : east
  function layer(offset: number, color: string) {
    g.beginPath()
    g.moveTo(-100, 0)
    let previousY = 0, previousX = 0
    for (const [height, inset] of profile) {
      const x = (inset + offset) * margin, y = h * height
      const middle = (previousY + y) / 2
      g.bezierCurveTo(previousX, middle, x, middle, x, y)
      previousX = x
      previousY = y
    }
    g.lineTo(-100, h)
    fill(g, color)
  }
  layer(1.18, '#176a7927')
  layer(.76, '#176a7940')
  layer(.39, '#176a7999')
  layer(.11, '#143f49')
  layer(0, '#35634d')
  layer(-.12, '#699043')

  const size = Math.min(margin / 68, h / 720)
  g.scale(size, size)
  const height = h / size, width = w / size
  const upper = height * (side > 0 ? .43 : .32)
  const lower = height * (side > 0 ? .72 : .615)
  const foot = height * (side > 0 ? .87 : .85)
  stones(g, 28, height * .157, .94, side)
  stones(g, 13, upper, .94, side)
  stones(g, 15, lower, 1.08, side)
  stones(g, 42, foot, .84, side)
  reeds(g, 2, side > 0 ? upper + 4 : lower - 8, .92, random)
  bush(g, -12, upper + 18, 1.06, -.18, random)
  bush(g, -19, lower - 41, .98, .13, random)
  bush(g, -11, lower + 14, .94, .36, random)
  const flowers = side > 0 ? lower : upper
  bloom(g, 13, flowers + 9, 1.05)
  bloom(g, 29, flowers + 19, .7)
  bloom(g, 4, flowers + 29, .66)

  reeds(g, 16, foot + 28, side > 0 ? .77 : 1.12, random)
  bush(g, 9, foot + 21, 1.28, .14, random)
  bush(g, 55, foot + 48, 1.09, -.24, random)
  bush(g, 105, height - 19, 1.48, -.74, random)
  bush(g, 165, height + 8, 1.32, -.92, random)
  bush(g, 29, height - 7, 1.7, -.88, random)
  bloom(g, 68, foot + 35, .88)
  bloom(g, 49, foot + 25, 1.18)
  bloom(g, 85, height - 14, .72)

  bush(g, -3, height * .16, 1.23, .5, random)
  canopy(g, Math.min(width * .33, side > 0 ? 295 : 250), height * (side > 0 ? .122 : .103), random)
  g.restore()
}

export function paintRiver(g: Pen, w: number, h: number): void {
  let seed = 27391
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  g.save()
  g.lineCap = 'round'
  const s = Math.min(w, h) / 720
  water(g, w, h, s, random)
  bank(g, w, h, 1, random)
  bank(g, w, h, -1, random)
  g.fillStyle = '#fff6ae24'
  for (let i = 0; i < 1250; i++) {
    g.fillRect(random() * w, random() * h, s * (random() + .5), s * .9)
  }
  g.restore()
}

function fish(g: Pen, x: number, y: number, heading: number, size: number, beat: number) {
  g.save()
  g.translate(x, y)
  g.rotate(heading)
  g.scale(size, size)
  const swish = Math.sin(beat) * 3.6
  g.beginPath()
  g.moveTo(-6, 0)
  g.quadraticCurveTo(-10, swish - 2, -15, swish - 4.6)
  g.lineTo(-13, swish)
  g.lineTo(-15, swish + 4.6)
  g.quadraticCurveTo(-10, swish + 2, -6, 0)
  fill(g, '#12647550')
  g.beginPath()
  g.moveTo(-9, swish * .33)
  g.bezierCurveTo(-1, -4.5, 8, -5.6, 10, 0)
  g.bezierCurveTo(8, 5.6, -1, 4.5, -9, swish * .33)
  fill(g, '#155f705f')
  gleam(g, 1, -1.1, 6.5, -1.6, 1.3, '#adf6c848')
  oval(g, 5.7, -1.3, .73, .69, '#165965aa')
  g.restore()
}

export function flow(g: Pen, w: number, h: number, time: number): void {
  g.save()
  const s = Math.min(w, h) / 720
  // A time lag between swimmers lets the shoal follow the same curves through turns.
  for (let i = 0; i < 4; i++) {
    const t = (time - i * .83) * .079
    const across = w * .34, down = h * .251
    const x = w * .5 + across * Math.sin(t)
    const y = h * .5 + down * Math.cos(t * 1.5 + .48)
    const heading = Math.atan2(-1.5 * down * Math.sin(t * 1.5 + .48), across * Math.cos(t))
    const lateral = (i % 2 ? 1 : -1) * i * 6.4 * s + 3 * Math.sin(time * 1.8 + i)
    fish(g, x - lateral * Math.sin(heading), y + lateral * Math.cos(heading), heading,
      s * (1.1 - .11 * i), time * 6 + i * 2)
  }
  const opacity = g.globalAlpha
  for (let i = 0; i < 6; i++) {
    const phase = (time * .174 + .39 * i) % 1
    const x = w * (.13 + (i * .437) % .73) + phase * 20
    const y = h * (.18 + (i * .273) % .64)
    const r = (10 + phase * 28) * s
    g.globalAlpha = opacity * Math.sin(Math.PI * phase) ** 2 * .57
    gleam(g, x, y, r, r * .22, 2 * s, '#d8ffe7')
    gleam(g, x - r * .43, y - 5 * s, r * .45, r * .065, 1.5 * s, '#fff5bc')
  }
  for (let i = 0; i < 16; i++) {
    const phase = time * (.72 + .043 * i) + 17 * i
    const glow = .5 + .5 * Math.sin(phase)
    const x = w * (.085 + (i * .38197) % .83) + s * 12 * Math.cos(phase * .72)
    const y = h * (.145 + (i * .1974) % .70) + s * 6 * Math.sin(phase * .83)
    g.globalAlpha = opacity * glow * glow
    const r = (1 + glow) * s
    if (i % 4 === 0) {
      oval(g, x, y, r * 2.8, r * .57, '#fffed9')
      oval(g, x, y, r * .51, r * 2.1, '#fffed9')
    } else {
      oval(g, x, y, r * 2.1, r * 2.1, '#ffec932a')
      oval(g, x, y, r * .76, r * .76, '#fff4ad')
    }
  }
  g.restore()
}
