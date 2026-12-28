// Every pair uses the same lighting roles. Some surfaces share day pigments but
// separate at night, e.g. a clear pane & an occupied shop window.
const roles = ['ink', 'recess', 'shadow', 'half', 'body', 'sun', 'edge', 'glint']
const pigments = {
  walnut: ['241932 412338 623143 884342 b66242 d88750 f3ab66 ffdc97', '100f26 211736 302344 54314e 784155 97555a ba7864 f5af70'],
  tufa: ['453552 71546b 98727c b89289 d7aa8a ebbe94 f7d6a9 ffeac2', '191937 29274b 38355e 494374 585589 6669a1 7982b6 a2aeda'],
  clay: ['51203b 832940 ab3043 cd3e39 e55339 f76e43 ff965d ffc080', '271736 431b41 612042 80264e 9a3654 b65259 dc7766 ffab71'],
  brass: ['613038 9c4832 c7762f e79a32 ffb93a ffd66a fff19a fff9de', '4b253d 783544 a94e39 d47631 f9a43a ffd769 fff098 fffff0'],
  water: ['1b2844 1a405a 155b6b 187b82 199b9c 35bbbb 70dccf b1f8dd', '101432 141d45 192b5c 1e416e 255886 2f7c9b 52afbf 98ede2'],
  leaf: ['173347 174951 20604c 358352 61a849 94c948 c4df60 e3ef88', '141835 132845 183e54 215662 2b716e 479781 83b28c bfca93'],
  silk: ['211d43 272f69 2e469c 2b69ca 369aec 7accff c0efff fffdf0', '191637 22205c 2d388e 295cd2 2f9df4 68cffa c1f7ff fffdf0'],
  haze: ['36415f 4f6175 65808a 7ca1a1 9abbad b8d5be d6e6c6 fff0c6', '181941 242351 2d2f60 38427d 445996 5b77ac 7c93bd c5cee7'],
  panes: ['1b2844 1a405a 155b6b 187b82 35bbbb 70dccf b1f8dd fffdf0', '462342 913640 cb5539 ed7732 fba539 ffd665 fff49d fffdf0'],
  rose: ['211d43 272f69 2e469c 2b69ca 369aec 7accff c0efff fffdf0', '331740 682348 b63945 e96531 ff942e ffc641 fff08f fffdf0'],
  flame: ['51203b 9c4832 c7762f e79a32 ffb93a ffd66a fff19a fff9de', '51203b 9c4832 db502e ff891d ffb93a ffd66a fff19a fffdf0']
}

function palette(mode) {
  const result = {}
  for (const [name, pair] of Object.entries(pigments)) {
    const colors = pair[mode].split(' ')
    result[name] = Object.fromEntries(roles.map((role, i) => [role, '#' + colors[i]]))
  }
  return result
}

export const materials = palette(0)
export const themes = { day: {}, night: palette(1) }

const round = Math.round

// Keep numeric steps for procedural shading. Resolve the actual PXL keys by role.
export function brushes(keys, rand) {
  const ramps = {}
  for (const name of Object.keys(pigments)) ramps[name] = roles.map(role => keys[name][role])
  const { walnut, tufa, clay, brass, water, leaf, silk, haze } = ramps
  const ink = walnut[0]

  // Raised rectangular footprint in the two street axes. (x,y) is the left corner of its lid.

  function block(b, x, y, u, v, h, top, left, right) {
    const { poly } = b
    poly(left, x, y, x+u, y+u/2, x+u, y+u/2+h, x, y+h)
    poly(right, x+u, y+u/2, x+u+v, y+(u-v)/2, x+u+v, y+(u-v)/2+h, x+u, y+u/2+h)
    poly(top, x, y, x+v, y-v/2, x+u+v, y+(u-v)/2, x+u, y+u/2)
  }

  function spark({ line, dot }, x, y, k, r = 2) {
    line(k, x-r+1, y, x+r-1, y)
    line(k, x, y-r, x, y+r)
    dot(silk[7], x, y)
  }

  function foliage(b, x, y, w, h, seed, lit = 0, fruit = false) {
    const { oval, line, dot } = b
    let i = 0
    const roll = () => rand(seed, ++i, 17)
    const tier = (n) => leaf[Math.max(0, Math.min(7, n+lit))]
    const n = round(4+w*h/15)
    oval(tier(1), x, y, w, h)
    const pads = []
    for (let j = 0; j<n; j++) {
      const a = roll()*6.28, d = Math.sqrt(roll()), u = round(x+w*d*Math.cos(a)), v = round(y+h*d*Math.sin(a))
      const r = round(1+Math.min(4, w*.42)*roll())
      oval(tier(1), u+1, v+1, r+1, r*.72+1)
      pads.push([u, v, r])
    }
    pads.sort((a, b) => b[1]-a[1])
    for (const [u, v, r] of pads) {
      const q = (v-y)/h + .5*(u-x)/w + roll()*.64
      const t = q<-.3?5:q<.15?4:q<.68?3:2
      oval(tier(t), u, v, r, r*.7)
      line(tier(t+1), u-r, v, u-1, v-round(r*.7))
      if (r>=2) {
        line(tier(t+1), u, v-1, u+1, v-2)
        line(tier(t-1), u, v+round(r*.7), u+round(r*.8), v+1)
        if (t>=4) dot(tier(t+2), u-1, v-round(r*.7))
      }
      if (fruit && roll()<.22) {
        oval(clay[1], u, v, 1)
        line(clay[5], u-1, v, u, v-1)
        dot(brass[5], u, v)
      }
    }
  }

  function trail(b, x, y, h, seed) {
    for (let n = 0; n<h; n+=2) {
      const u = x+round(Math.sin(seed+n*.42)*1.3), v = y+n, d = (n%4===0?1:-1)
      b.line(leaf[1], u, v-1, u, v+2)
      b.line(leaf[2], u, v+1, u+2*d, v)
      b.line(leaf[n%6?4:5], u, v, u+2*d, v-1)
      if (n%8===2) b.dot(leaf[6], u+d, v-1)
    }
  }

  function pot(b, x, y, r, planted = true) {
    const { oval, poly, line } = b
    oval(tufa[1], x+2, y+1, r+1, 2)
    poly(walnut[1], x-r, y-r-3, x+r+1, y-r-3, x+r-1, y+1, x, y+2, x-r+2, y+1)
    poly(clay[3], x-r+1, y-r-3, x+r-1, y-r-3, x+r-2, y, x, y+1, x-r+2, y)
    line(clay[6], x-r+2, y-r-1, x-r+3, y-1)
    oval(walnut[1], x, y-r-3, r+1, 3)
    oval(walnut[5], x, y-r-4, r+1, 2)
    oval(walnut[1], x, y-r-4, r-1, 1)
    if (!planted) return
    for (let j = -3; j<=3; j++) {
      const u = x+j*r*.55, v = y-r*2-7-Math.cos(j*2)*3
      poly(leaf[1], x, y-r-3, u-2, v+2, u, v-2, u+2, v+1, x+1, y-r-3)
      line(leaf[3+(j+3)%3], x, y-r-4, u, v)
      line(leaf[5], u-1, v+1, u, v-1)
    }
  }

  function barrel(b, x, y, r = 6) {
    const { oval, line, rect } = b
    const h = 2*r+2
    oval(tufa[1], x+3, y+1, r+2, 3)
    for (let i = -r; i<=r; i++) {
      const f = round(Math.sqrt(1-(i/r)**2)*r*.42)
      line(Math.abs(i)===r?ink:(i+r)%3===1?walnut[2]:i<0?walnut[5]:walnut[3], x+i, y-h+f, x+i, y+f)
      for (const z of [h-3, 3]) rect(water[0], x+i, y-z+f, 1, 2)
      if (i<0) for (const z of [h-3, 3]) b.dot(haze[3], x+i, y-z+f)
    }
    oval(walnut[1], x, y-h, r, round(r*.45))
    oval(walnut[5], x, y-h-1, r-1, round(r*.4))
    oval(walnut[3], x, y-h-1, r-2, round(r*.25))
    line(walnut[6], x-2, y-h, x+2, y-h-2)
  }

  return { ...ramps, ink, rand, round, block, spark, foliage, trail, pot, barrel }
}

// The architecture shares street coordinates, while movable objects use local ones.
// Shift the PXL canvas so each sprite keeps its own tight box and clipping region.
export function paintSprite(c, x, y, tools, paint) {
  c.ox = -x
  c.oy = -y
  const dot = (color, u, v) => c.px(round(u), round(v), color)
  const line = (color, u, v, x1, y1, width = 1) => c.line(round(u), round(v), round(x1), round(y1), color, width)
  const poly = (color, ...points) => c.poly(points, color)
  const rect = (color, x, y, w, h) => c.rect(round(x), round(y), w, h, color)
  const oval = (color, u, v, rx, ry = rx, ring = false) => c.ellipse(round(u), round(v), round(rx), round(ry), color, ring)
  function path(color, ...points) {
    for (let i = 2; i < points.length; i += 2) line(color, points[i-2], points[i-1], points[i], points[i+1])
  }
  function grid(x, y, rows, map) {
    const lines = rows.trim().split('\n').map(row => [...row.trim()].map(k => map[k] ?? k).join(''))
    c.grid(x, y, lines.join('\n'))
  }
  paint({ ...tools, dot, line, path, poly, rect, oval, grid, c })
}
