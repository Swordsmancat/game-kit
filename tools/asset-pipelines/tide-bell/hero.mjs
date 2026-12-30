import * as art from './hero-parts.mjs'

const { sin, cos, hypot, round, floor, PI } = Math
const deg = PI / 180
const mix = (a, b, t) => a + (b - a) * t
const rad = angle => angle * deg
const step = (a, b, t) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
const at = (base, x, y, angle = 0) => [
  base[0] + x * cos(angle) - y * sin(angle),
  base[1] + x * sin(angle) + y * cos(angle),
]

// Time, hip x/y, lean, shoulder turn, gaze, fist x/y, edge angle,
// lead foot x/y, trailing scarf lift. Angles measured clockwise in degrees.
const guard = [0, 0,-39,  7, 0,  0, 20,-45, -59, 14,0,  0]
const ready = [0, 0,-39,  7, 0,  0, 18,-44, -31, 14,0,  0]
const breaker = [
  guard,
  [.13, -4,-35,  3,-3,  5,  20,-38, -34, 14, 0, -3],
  [.26, -8,-38,-15,-6, -7,   8,-78,-107, 11,-1,  7],
  [.37, -7,-41,-13,-6, -7, -18,-94,-154,  7,-4,  3],
  [.42, -4,-39, -5,-4, -1,  -4,-93,-148, 13,-7,  1],
  [.49,  4,-34, 17, 2, 10,  31,-75, -85, 27,-3,  9],
  [.55,  5,-30, 29, 5, 12,  41,-48,   0, 33, 0, 16],
  [.62,  9,-27, 40, 8, 19,  40,-36,  18, 33, 0, 13],
  [.71,  8,-28, 37, 7, 13,  39,-37,  12, 33, 0,  4],
  [.84,  2,-34, 18, 2,  3,  23,-38, -21, 21,-3, -5],
  [1, ...guard.slice(1)],
]
const slash = [
  ready,
  [.14, -3,-35,  3,-3,  3,   8,-32,  -6, 14, 0,  5],
  [.28, -7,-30,  9,-8,  8,  -8,-27,  12, 10,-1,  3],
  [.39, -5,-28, 16,-7,  6,  -5,-26,  20, 14,-5,  1],
  [.47,  1,-27, 24,-1, 12,  17,-31,  19, 27,-3,  6],
  [.55,  5,-29, 28, 5, 12,  41,-48,   0, 34, 0, 13],
  [.66, 10,-33, 19, 7,  3,  38,-70, -57, 34, 0,  6],
  [.74,  8,-35, 11, 6, -5,  31,-73, -68, 34, 0, -2],
  [.87,  1,-36,  8, 1, -2,  21,-53, -48, 19,-4, -6],
  [1, ...ready.slice(1)],
]
const crouch = [
  [.17,  3,-31, 23, 4, 10, 23,-38,-37, 17, 0, 11],
  [.40, -8,-21, 48,-3, 12, 12,-20,-26, 22,-5, 19],
  [.60,-10,-22, 41,-4,  0, 10,-21,-47, 20,-5, 10],
  [.76, -7,-29, 25,-4, -6, 13,-35,-65, 15, 0, -2],
]
const stagger = [
  [.16,-6,-36,-27, -6,-24,  5,-36,-26, 14,-1,  7],
  [.32,-9,-33,-34, -7,-30, -4,-31,-11, 11,-3,  2],
  [.59,-6,-30, -8, -3, -7,  7,-27,  3, 12, 0, -5],
  [.78,-3,-33, 12,  1,  8, 16,-34,-25, 14, 0, -4],
]
const fall = [
  stagger[0],
  [.33,-7,-23,-13,-4,-16,  6,-22, -3,  7, 0, -4],
  [.50,-4,-19, 19, 2, 14, 19,-17, -4, -4, 0,  5],
  [.65, 1,-17, 43, 5, 33, 35,-14, -6, -5, 0, 12],
  [.80, 6,-17, 89, 6, 87, 54,-11,-10, -6, 0, 12],
  [.87, 6,-18, 81, 6, 80, 53,-12,-10, -6, 0,  6],
  [1,   6,-17, 88, 6, 88, 54,-11,-10, -6, 0,-10],
]
const stow = [
  [.15, 0,-37,  2,-1,  4,  20,-41,-51, 14,0,  1],
  [.33,-2,-36, -8,-5,  2,   8,-34,-76, 14,0,  4],
  [.46,-3,-36,-11,-6,  4, -13,-29,-84, 14,0, -3],
  [.50,-3,-35,-11,-6,  6, -14,-28,-84, 14,0, -4],
  [.59,-1,-37, -9,-5,  1, -12,-39,-89, 14,0, -2],
  [.76, 0,-40,  2, 1, -4,  14,-53,-76, 14,0,  3],
  [.88, 0,-38,  8, 1,  2,  19,-42,-39, 14,0,  1],
]

// Hermite tangents keep motion through the strike and brake at reversals.
function sample(track, t, rest) {
  let i = 0
  while (i < track.length && track[i][0] < t) i++
  const a = track[i - 1] ?? rest
  const b = track[i] ?? rest
  const start = a[0], end = track[i] ? b[0] : 1
  if (end === start) return a
  const prev = track[i - 2] ?? rest, next = track[i + 1] ?? rest
  const u = (t - start) / (end - start)
  const curve = u * u * (3 - 2 * u)
  const row = [t]
  for (let j = 1; j < a.length; j++) {
    const span = b[j] - a[j]
    const enter = (a[j] - prev[j]) * span > 0 ? (b[j] - prev[j]) / (end - prev[0]) : 0
    const leave = (next[j] - b[j]) * span > 0 ? (next[j] - a[j]) / ((track[i + 1]?.[0] ?? 1) - start) : 0
    row.push(a[j] + curve * span + u * (1 - u) * (end - start) * mix(enter, -leave, u))
  }
  return row
}

// The sole moves at constant speed during support. Heel rises before the
// boot swings forward, then the toes flatten before the next plant.
const stride = [[.4,-18,0,0],[.53,-27,-12,46],[.66,-19,-23,55],[.80,4,-16,24],[.94,20,-5,-7],[1,18,0,0]]
function runningFoot(phase) {
  if (phase < .4) return [18 - 90 * phase, 0, 0]
  const [, x, y, tilt] = sample(stride, phase, stride[0])
  return [x, y, tilt]
}

function posture(action, t, time, hammer) {
  const rest = hammer ? guard : ready
  const breath = sin(time * 3.1)
  switch (action) {
    case 'run': {
      const stepAngle = t * PI * 2
      const bob = 3 * sin(stepAngle * 2 - .27)
      const swing = sin(stepAngle + 1.1)
      return [0, 0,-37+bob, 23-swing*3, swing*3, 6+swing*2, 20+swing*5,-39+bob+swing*3,
        (hammer ? -41 : -18) + swing * 8, 0,0, 8 + bob]
    }
    case 'strike': return sample(hammer ? breaker : slash, t, rest)
    case 'swap': return sample(stow, t, rest)
    case 'dodge': return sample(crouch, t, rest)
    case 'hurt': return sample(stagger, t, rest)
    case 'dead': return sample(fall, t, rest)
    default: return [0, 0,-39+breath*.68, 7+breath, 0, 0, rest[6], rest[7]+sin(time*3.1-.7), rest[8]+sin(time*3.1-1)*1.6, 14,0, 0]
  }
}

// Two-bone solve in the sprite plane. A shorter projected bend lets the
// far elbow and the trailing knee turn away from the camera.
function hinge(a, b, length, pole) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const d = Math.max(.01, hypot(dx, dy))
  const offset = pole * Math.sqrt(Math.max(0, length * length - d * d * .25)) / d
  return [a[0] + dx*.5 - dy*offset, a[1] + dy*.5 + dx*offset]
}

// Indexed scratch surface. Nearest-neighbour inverse sampling keeps the ink
// connected on diagonals. Only opaque horizontal runs reach the caller.
const width = 288, height = 192, origin = 172 * width + 144
const ink = new Uint8Array(width * height)
const shade = new Uint8Array(128)
const palette = []
const occluded = {w:'d',e:'a',d:'p',a:'u',p:'b',i:'s',s:'u',u:'b',b:'n',n:'k',y:'g',g:'c',c:'o',q:'t'}
for (const [key, value] of Object.entries(art.colors)) {
  const index = key.charCodeAt(0)
  palette[index] = value
  shade[index] = index
}
for (const [key, value] of Object.entries(occluded)) shade[key.charCodeAt(0)] = value.charCodeAt(0)
const outline = '#'.charCodeAt(0), seam = 'k'.charCodeAt(0)
function put(index, value) {
  if (!ink[index - 1]) ink[index - 1] = outline
  if (!ink[index + 1]) ink[index + 1] = outline
  if (!ink[index - width]) ink[index - width] = outline
  if (!ink[index + width]) ink[index + width] = outline
  ink[index] = value
}

function stamp(part, point, angle = 0, dim = false, stretch = 1) {
  const c = cos(angle), s = sin(angle)
  const { x, y, width: w, height: h, pixels } = part
  const ex = (w - 1) / 2 - x, ey = ((h - 1) / 2 - y) * stretch
  const cx = ex*c - ey*s, cy = ex*s + ey*c
  const rx = (Math.abs(w*c) + Math.abs(h*stretch*s)) * .5
  const ry = (Math.abs(w*s) + Math.abs(h*stretch*c)) * .5
  const base = origin + round(point[0]) + round(point[1])*width
  for (let j = floor(cy - ry); j <= cy + ry; j++) {
    for (let i = floor(cx - rx); i <= cx + rx; i++) {
      const u = floor(i*c + j*s + x + .5), v = floor((j*c - i*s) / stretch + y + .5)
      if (u < 0 || u >= w || v < 0 || v >= h) continue
      const color = pixels[v*w + u]
      const index = base + j*width + i
      if (color === seam) ink[index] = ink[index] ? color : outline
      else if (color) put(index, dim ? shade[color] : color)
    }
  }
}

function link(part, a, b, length, dim) {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  stamp(part, a, Math.atan2(-dx, dy), dim, Math.max(.55, hypot(dx, dy) / length))
}

function leg(hip, foot, far, kneel) {
  const angle = rad(foot[2])
  const ankle = at(foot, 0,-6-2*kneel, angle)
  const knee = hinge(hip, ankle, 19, far ? -1 : -.56)
  knee[0] = mix(knee[0], hip[0] + 15, kneel)
  knee[1] = mix(knee[1], -8, kneel)
  link(art.thigh, hip, knee, 17, far)
  link(art.shin, knee, ankle, 16, far)
  stamp(art.boot, foot, angle, far)
  stamp(art.knee, knee, angle*.5, far)
}

function arm(shoulder, wrist, far, pole) {
  const elbow = hinge(shoulder, wrist, 16, pole)
  elbow[1] = Math.min(elbow[1], -7)
  link(art.sleeve, shoulder, elbow, 15, far)
  link(art.bracer, elbow, wrist, 13, far)
  stamp(art.pauldron, shoulder, rad(Math.max(-32, Math.min(33, (shoulder[0]-elbow[0])*2))), far)
}

// Two split pennants share the same knot. The longer end carries a worn
// gold stripe. Motion travels down the fabric with a delay at the free end.
function stream(knot, time, lift, run, settle) {
  const breeze = time * (run ? 10 : 5)
  for (let layer = 0; layer < 2; layer++) {
    const length = (layer ? 49 : 39) + (run ? 10 : 0)
    for (let i = 0; i < length; i++) {
      const f = i / length
      const fold = sin(breeze - f * 6 + layer)
      const wave = fold * (1 + f * 3) + sin(2*breeze - f*10) * f
      const droop = (layer ? 7 : 21) * (run ? .42 : 1) * f
      const y = knot[1] + droop + sin(f * 7) * (layer ? 3 : 1) + (1-settle)*wave - lift*f
      const h = round((layer ? 11 : 7) * (1 - .37*f) * Math.min(1, (1-f)*7))
      const offset = origin + round(knot[0]) - i + width * round(Math.min(-h-2, y - h/2))
      for (let j = 0; j < h; j++) {
        let color = 'm'
        if (layer) {
          const crease = (1-settle) * fold
          if (j === 0) color = f < .38 || f > .65 ? 'l' : 'f'
          else if (j < h*(.38-.22*crease)) color = 'f'
          else if (j < h*(.80+.13*crease)) color = 'r'
          if (j === round(h*.6) && f < .29) color = 'm'
          if (i === length-8 || i === length-9) color = j < h/2 ? 'y' : 'g'
          if (i > length-6 && j === 1) continue
        } else if (j < h*.46) color = 'r'
        put(offset + j*width, color.charCodeAt(0))
      }
    }
  }
}

function paint(ctx, x, y) {
  ctx.save()
  for (let row = 0; row < height; row++) {
    const base = row * width
    for (let i = 0; i < width;) {
      const value = ink[base + i]
      if (!value) { i++; continue }
      const start = i++
      while (i < width && ink[base + i] === value) i++
      ctx.fillStyle = palette[value]
      ctx.fillRect(x + start - 144, y + row - 172, i - start, 1)
    }
  }
  ctx.restore()
}

export function drawHero(ctx, { x, y, action = 'idle', t = 0, time = 0, weapon = 'hammer', backward = false }) {
  const hammer = weapon === 'hammer'
  if (action === 'run' && backward) t = 1 - t
  const [, hx,hy,tilt,turn,gaze,gx,gy,direction,leadX,leadY,lift] = posture(action,t,time,hammer)
  const lean = rad(tilt), angle = rad(direction), pitch = rad(gaze)
  const hip = [hx,hy], grip = [round(gx),round(gy)]
  const neck = at(hip, 0,-26, lean)
  const head = at(neck, 2,-12, pitch)
  const shoulder = at(hip, -6+turn,-20, lean)
  const farShoulder = at(hip, 7-turn*.5,-20, lean)
  const tip = at(grip, hammer ? 46 : 59, 0, angle)
  const run = action === 'run'
  const kneel = action === 'dead' ? step(.33,.66,t) : 0
  const settle = action === 'dead' ? step(.8,1,t) : 0
  const phase = t % 1
  const front = run ? runningFoot(phase) : [leadX,leadY,0]
  const rear = run ? runningFoot((phase+.5)%1) : [-14,0,0]
  const support = hammer && action !== 'swap' && action !== 'dead'
  const free = support ? at(grip,-11,0,angle) : at(farShoulder, 9-turn*2, 15+(run ? 9*cos(phase*2*PI) : 0), lean*.4)
  free[1] = Math.min(-6,free[1])
  const stowed = action === 'swap' && t > .18 && t < .81
  const drawWeapon = () => stamp(hammer ? art.maul : art.blade, grip, angle + PI/2)
  ink.fill(0)
  stream(at(neck,-8,-1,lean),time,lift,run,settle)
  if (stowed) drawWeapon()
  leg(at(hip,4,0), front, true, kneel)
  arm(farShoulder,free,true,-.84)
  if (!support) stamp(art.glove,free,0,true)
  leg(at(hip,-4,0), rear, false, kneel)
  stamp(art.skirt,hip,rad(tilt*.42 + (run ? 18 : 0)))
  stamp(art.breast,hip,lean)
  const raised = step(0,18,shoulder[1]-gy)
  const pole = mix(1,-1,raised)
  if (raised > .5) arm(shoulder,grip,false,pole)
  stamp(art.fin,at(head,-9,-3,pitch),pitch)
  stamp(art.helm,head,pitch)
  stamp(art.collar,neck,lean*.7)
  if (raised <= .5) arm(shoulder,grip,false,pole)
  if (!stowed) drawWeapon()
  if (support) stamp(art.glove,free,angle+PI/2,true)
  stamp(art.glove,grip,angle+PI/2)
  const px = round(x), py = round(y)
  paint(ctx,px,py)
  const socket = p => [px+round(p[0]),py+round(p[1])]
  return { grip: socket(grip), tip: [px+tip[0],py+tip[1]], head: socket(head), feet: [socket(rear),socket(front)] }
}
