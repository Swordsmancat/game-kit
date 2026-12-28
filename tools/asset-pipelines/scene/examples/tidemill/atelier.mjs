export function registerAtelier(part) {
  // A circular brass instrument on the +1/2 facade. The two inserts share a
  // common piece of cut glass, bezel, set of hour marks and cabochon.
  const bezel = [87, 49, 49, 61]
for (const name of ['window', 'moon']) part(name, bezel, [24, 30], b => {
    const { walnut, brass, water, silk, rose, ink, round } = b
    const { dot, oval } = b
    for (let j = -30; j<=30; j++) for (let i = -24; i<=24; i++) {
      const u = i, v = (j-i*.5)*.86, r = Math.hypot(u, v), angle = Math.atan2(v, u)
      if (r>24.25) continue
      const front = -.7*u-v>0, bright = Math.abs(u+v)<4
      const ring = (a, c) => brass[front?a:c]
      const wedge = Math.cos(12*angle)
      let k
      if (r>23.1) k = ink
      else if (r>21.8) k = ring(6, 2)
      else if (r>19.6) k = wedge>.78 ? ring(7, 5):ring(3, 1)
      else if (r>18.45) k = ring(5, 4)
      else if (r>17.4) k = ink
      else {
        const p = (wedge>0?1:0)+(v>0?1:0)
        k = rose[(r>14.5 ? 2:1)+p]
        if (Math.abs(wedge)<.14 && r>12 || Math.abs(r-14.5)<.45) k = rose[0]
        if (r<13 && (v+u*.85<-6 || v+u*.85>11)) k = rose[3]
        if (name==='window') {
          const axis = Math.cos(4*angle), core = Math.max(Math.abs(u), Math.abs(v)), minor = Math.min(Math.abs(u), Math.abs(v))
          const sun = (x, y) => {
            const a = Math.abs(x), d = Math.abs(y), p = Math.max(a, d), q = Math.min(a, d)
            return p+3*q<17.6 || 1.1*p-.2*q<10.6 && p-.56*q<5.3
          }
          if (sun(u-1, v-1)||sun(u+1, v)||sun(u, v+1)) k = brass[0]
          if (sun(u, v)) k = brass[(axis>0 ? u*v<0 : core===Math.abs(v))?6:3]
          if (minor<.65&&core<=17) k = brass[7]
        } else {
          const moon = (x, y) => Math.hypot(x, y)<15 && Math.hypot(x-6, y+4)>13
          if (moon(u-1, v-1)||moon(u+1, v)) k = brass[0]
          if (moon(u, v)) k = brass[r>13.4?front?7:3:Math.hypot(u-6, v+4)<14.5?3:5]
        }
      }
      dot(k, 111+i, 79+j)
    }
    for (const [u, v] of [[-13, -5], [-6, 9], [7, -11], [13, 4], [6, 12], [-6, -12]]) {
      const x = 111+u, y = 79+round(.5*u+v*1.15)
      dot(brass[6], x, y)
    }
    for (let j = -6; j<=6; j++) for (let i = -5; i<=5; i++) {
      const r = Math.hypot(i, (j-i*.5)*.86)
      if (r>5) continue
      dot(r>4?walnut[1]:r>2.7?brass[i+j<0?7:3]:water[i+j<0?6:3], 111+i, 79+j)
    }
    oval(silk[7], 110, 77, 1)
  })

  // Door & mullions, with local coordinates in the sloping facade.
function portal(b, x, base, s, w, h, door = false) {
    const { walnut, brass, water, panes, ink, round } = b
    const { dot, line } = b
    for (let u = -w; u<=w; u++) {
      const y = round(base+s*u*.5), t = y-h-round(Math.sqrt(w*w-u*u)*1.2)
      const a = Math.abs(u)
      line(walnut[1], x+u, t, x+u, y)
      if (a>w-2) continue
      line(walnut[s===1?5:3], x+u, t+1, x+u, y-2)
      if (a>w-4) continue
      line(ink, x+u, t+4, x+u, y-1)
      if (a>w-5) continue
      line(door?water[(w+u)%3?2:1]:panes[4], x+u, t+6, x+u, y-3)
      for (let j = t+6; j<(door?y-17:y-5); j++) {
        const k = (j-y+u+80)%8===0||(j-y-u+80)%8===0 ? water[1] : panes[j<t+9?2:j<y-h+3?3:5]
        dot(k, x+u, j)
      }
      if (door) for (const d of [5, 15, 17]) dot(ink, x+u, y-d)
      if (!door && u===0) line(walnut[1], x, t+5, x, y-3)
    }
    for (const m of [-1, 1]) {
      const i = m*(w-2), y = base+s*i/2
      line(walnut[s===1?6:4], x+i, y-h, x+i, y-2)
      for (const j of [2, 4, h, h-2]) line(brass[3], x+i-1, y-j, x+i+1, y-j+s)
    }
    if (door) { b.oval(brass[0], x+3, base-9, 2); b.oval(brass[4], x+3, base-10, 1); dot(brass[7], x+2, base-10)}
  }

part('atelier', [56, 0, 171, 154], [98, 147], b => {
    const { walnut, tufa, clay, brass, water, ink, rand, round, foliage, trail, block, spark } = b
    const { dot, rect, oval, line, poly, path, c } = b
    poly(walnut[3], 66, 42, 109, 26, 154, 78, 154, 147, 66, 103)
    poly(walnut[1], 154, 78, 215, 47, 215, 117, 154, 147)
    for (let x = 66; x<215; x++) {
      const left = x<154, y = 147-round(Math.abs(x-154)*.5), h = left?60:54
      line(left?walnut[4]:walnut[2], x, y-h, x, y-5)
      if (x%5===0) line(left?walnut[3]:walnut[1], x, y-h, x, y-5)
      if (x%5===1) line(left?walnut[5]:walnut[3], x, y-h+8, x, y-19)
      for (let j = 0; j<=8; j++) dot((x+Math.floor(j/4)*5)%11===0||j%4===0?tufa[0]:left?tufa[3]:tufa[1], x, y-j)
      line(walnut[1], x, y-12, x, y-9)
      dot(walnut[5], x, y-12)
    }
    poly(walnut[2], 68, 52, 109, 28, 153, 86, 153, 106, 68, 64)
    poly(walnut[5], 76, 51, 106, 34, 140, 78, 109, 68)
    for (const x of [67, 88, 134, 152, 157, 184, 209]) {
      const y = 147-round(Math.abs(x-154)*.5)
      rect(walnut[1], x-3, y-54, 6, 48)
      rect(x<154?walnut[3]:walnut[2], x-2, y-51, 3, 44)
      line(walnut[5], x-2, y-45, x-2, y-9)
      for (const j of [7, 10, 44, 47]) { rect(walnut[1], x-3, y-j, 7, 3); rect(brass[x<154?3:1], x-3, y-j, 6, 1)}
    }
    for (const x of [172, 197]) portal(b, x, 147-(x-154)/2-11, -1, 11, 21)
    portal(b, 78, 108, 1, 11, 27, true)
    block(b, 57, 111, 21, 9, 3, tufa[5], tufa[2], tufa[1])
    block(b, 61, 106, 21, 7, 4, tufa[6], tufa[3], tufa[2])
    // Carved X braces, small diamond inlays and stepped door hood.
    for (const x of [136, 138]) {
      line(x===136?walnut[1]:walnut[5], x, 94, x+13, 126, 2)
      line(x===136?walnut[1]:walnut[5], x, 116, x+12, 100, 2)
    }
    poly(brass[1], 144, 103, 149, 112, 144, 116, 139, 108)
    poly(brass[4], 144, 105, 147, 111, 144, 114, 141, 109)
    oval(water[2], 144, 109, 1, 2)
    dot(water[6], 144, 108)
    for (let i = 0; i<3; i++) block(b, 63-i*2, 60+i*2, 25, 6, 3, i===2?clay[5]:clay[3], clay[1], walnut[1])
    poly(walnut[1], 60, 64, 70, 55, 87, 64, 85, 78)
    for (let i = 0; i<5; i++) {
      const x = 60+5*i, y = 64+2.5*i
      poly(clay[i%2?3:4], x, y, x+6, y-8, x+11, y-5, x+5, y+3)
      line(clay[6], x, y, x+6, y-8)
      line(clay[2], x+4, y+2, x+10, y-6)
      oval(walnut[1], x+2, y+4, 2, 2)
      oval(clay[5], x+2, y+3, 2, 2)
      dot(clay[6], x+1, y+2)
    }
    line(brass[4], 59, 65, 84, 78)
    // The foreshortened left roof and the deep, shaded soffit.
    poly(clay[1], 58, 41, 124, 8, 174, -7, 109, 29)
    for (let i = 0; i<6; i++) {
      const x = 59+i*8, y = 41-i*2.5
      line(clay[i%2?5:4], x, y, x+64, y-32, 4)
      line(clay[6], x, y-1, x+64, y-33)
    }
    poly(ink, 56, 42, 109, 24, 162, 88, 225, 56, 225, 65, 161, 99, 108, 38, 57, 52)
    poly(walnut[2], 160, 86, 224, 54, 224, 64, 160, 96)
    for (let x = 160; x<222; x+=6) {
      const y = 92-(x-160)/2
      rect(walnut[1], x, y, 4, 6)
      rect(walnut[3], x, y, 3, 4)
      rect(brass[3], x, y, 2, 2)
    }
    for (const [j, k] of [[-3, clay[2]], [0, walnut[5]], [2, walnut[1]], [4, brass[3]]]) line(k, 161, 87+j, 224, 55+j)
    // Overlapping half-round courses. The pitch eases out near the gutter.
    const slope = t => [109+round(52*t), 25+round(81*t-19*t*t)]
    const roof = []
    for (let i = 0; i<=13; i++) roof.push(...slope(i/13))
    for (let i = 13; i>=0; i--) { const [x, y] = slope(i/13); roof.push(x+64, y-32)}
    poly(clay[2], ...roof)
    c.clip(roof, () => {
      for (let i = 12; i>=0; i--) {
        const [x, y] = slope((i+1)/13)
        for (let j = -1; j<=9; j++) {
          const u = 8*j+(i%2)*4, a = x+u, v = y-u/2
          const t = rand(i, j, 10), s = i>=11||u>53&&i>4||t<.15?2:t>.78?4:3
          poly(clay[1], a-7, v-8, a+2, v-12, a+8, v-4, a+8, v-2, a+3, v+1, a, v)
          poly(clay[s], a-6, v-8, a+1, v-11, a+7, v-5, a+6, v-3, a+3, v-1, a, v-2)
          line(clay[s+1], a-3, v-7, a+1, v-2, 2)
          if (t>.34) line(clay[s+2], a, v-4, a+2, v-2)
          line(clay[2], a+4, v-2, a+7, v-4)
        }
      }
    })
    for (const [k, d] of [[walnut[1], 3], [clay[1], 1], [clay[4], -1], [clay[6], -3]]) line(k, 108, 25+d, 175, -8+d, 2)
    for (let i = 0; i<8; i++) line(clay[2], 111+8*i, 21-4*i, 113+8*i, 26-4*i)
    for (const [k, d] of [[walnut[1], 8], [walnut[4], 6], [brass[4], 4], [walnut[2], 2], [clay[2], 0], [clay[5], -2], [clay[6], -3]]) {
      line(k, 57, 41+d, 109, 25+d, 2)
      for (let i = 0; i<13; i++) {
        const [x, y] = slope(i/13), [u, v] = slope((i+1)/13)
        line(k, x, y+d, u, v+d, 2)
      }
    }
    for (let i = 0; i<12; i++) {
      const [x, y] = slope((i+.5)/13)
      line(walnut[1], x-2, y+7, x, y+10)
      dot(brass[6], x, y+8)
      dot(brass[6], 61+i*4, 44-i*1.25)
    }
    // Wooden sunburst cut into the triangular pediment above the rose.
    for (const [x, y] of [[83, 47], [88, 46], [94, 43], [100, 41], [105, 39], [111, 40], [117, 46], [123, 54], [129, 62]]) {
      line(walnut[3], 109, 61, x, y, 2)
      line(walnut[6], 108, 61, x, y)
    }
    path(walnut[2], 82, 49, 108, 40, 130, 66)
    path(brass[4], 83, 50, 108, 42, 130, 68)
    for (const [x, y] of [[89, 50], [96, 46], [104, 45], [118, 59]]) { oval(walnut[2], x, y, 2); oval(brass[5], x, y, 1)}
    for (let j = 0; j<11; j++) {
      const x = 163+5*j, y = 86-j*2.5
      line(brass[1], x, y+5, x+2, y+6)
      line(brass[4], x+2, y+6, x+4, y+3)
      dot(brass[6], x+2, y+5)
    }
    // Small raised skylight on the tile field, shuttered on its windward side.
    poly(walnut[1], 164, 45, 176, 36, 192, 36, 192, 53, 174, 62, 164, 57)
    poly(walnut[3], 174, 47, 183, 30, 193, 38, 193, 53, 174, 62)
    portal(b, 183, 55, -1, 8, 9)
    line(walnut[5], 174, 61, 194, 51, 2)
    line(brass[4], 175, 60, 193, 51)
    poly(clay[1], 155, 39, 169, 29, 185, 30, 174, 49)
    for (let i = 0; i<4; i++) {
      line(clay[2], 171-i*3, 26+i*4, 185-i*3, 32+i*4, 4)
      line(clay[5], 170-i*3, 25+i*4, 184-i*3, 31+i*4)
    }
    path(brass[2], 171, 50, 184, 30, 195, 39)
    path(clay[6], 171, 48, 184, 28, 195, 37)
    // Copper downpipe with joints and brass fasteners.
    line(ink, 156, 94, 156, 139, 4)
    line(brass[1], 155, 94, 155, 138, 2)
    line(brass[4], 155, 95, 155, 138)
    for (const y of [97, 112, 134]) { rect(ink, 153, y, 6, 3); rect(brass[3], 153, y, 5, 1); dot(brass[7], 154, y)}
    // Upper armillary sphere and swallowtail pennant.
    rect(walnut[1], 107, 2, 4, 39)
    line(brass[4], 108, 2, 108, 40)
    poly(clay[2], 108, 4, 100, 3, 94, 6, 84, 5, 90, 9, 85, 14, 96, 12, 102, 9, 108, 10)
    path(clay[6], 108, 4, 101, 3, 94, 6, 84, 5); spark(b, 99, 7, brass[6], 2)
    for (const [y, k] of [[17, walnut[1]], [16, brass[3]]]) {
      oval(k, 109, y, 8, 8, true)
      oval(k, 109, y, 11, 3, true)
      line(k, 103, y+7, 116, y-7)
    }
    oval(brass[5], 109, 16, 3)
    oval(brass[7], 108, 15, 1)
    oval(brass[4], 109, 2, 2)
    for (const [x, y] of [[109, 27], [58, 42], [160, 87], [184, 29]]) {
      poly(walnut[1], x, y-8, x+5, y, x, y+10, x-5, y)
      poly(brass[4], x, y-7, x+3, y, x, y+7, x-3, y)
      poly(brass[6], x, y-7, x, y+6, x-3, y)
      oval(water[1], x, y, 2)
      oval(water[6], x-1, y-1, 1)
    }
    // Small fabric shade over the side bay.
    for (let j = 0; j<8; j++) {
      const x = 162+6*j, y = 104-3*j, a = j%2?tufa:clay
      poly(a[3], x, y-2, x+6, y-5, x+18, y+7, x+12, y+10)
      poly(a[5], x, y-2, x+5, y-4.5, x+17, y+6, x+12, y+8)
      line(a[6], x+6, y+5, x+11, y+8)
      oval(a[2], x+15, y+8, 3, 3)
      line(a[4], x+13, y+9, x+17, y+7)
    }
    for (const [x, y, h] of [[67, 46, 19], [78, 42, 11], [148, 85, 16], [207, 75, 15]]) trail(b, x, y, h, x)
    for (const [x, y, r] of [[66, 45, 6], [75, 43, 6], [82, 40, 4], [149, 88, 4], [207, 74, 6]]) foliage(b, x, y, r, 4, x, 0, true)
    for (const [x, y, h] of [[69, 46, 11], [76, 47, 9], [82, 40, 10], [152, 87, 6]]) trail(b, x, y, h, x)
    for (const [x, y] of [[66, 43], [74, 45], [79, 40], [147, 86]]) {
      oval(clay[1], x, y+1, 2)
      line(clay[5], x-2, y, x+1, y-1, 2)
      dot(brass[6], x, y-1)
    }
    // Projecting iron bracket and cut-out planet shop sign.
    line(ink, 201, 81, 217, 89, 2)
    path(ink, 201, 88, 205, 89, 213, 88)
    line(brass[3], 201, 80, 217, 88)
    for (const x of [209, 216]) line(ink, x, 86, x, 96)
    oval(ink, 213, 99, 8)
    oval(brass[3], 213, 98, 7)
    oval(water[0], 213, 98, 6)
    oval(brass[5], 213, 98, 3)
    path(brass[6], 204, 102, 205, 103, 210, 102, 218, 98, 222, 94, 220, 94)
    dot(brass[7], 211, 97)
  })

part('counter', [76, 99, 65, 50], [49, 47], b => {
    const { walnut, brass, water, round, block, spark } = b
    const { poly, line, rect, dot } = b
    block(b, 80, 111, 45, 12, 13, walnut[4], walnut[2], walnut[1])
    for (let i = 0; i<45; i++) {
      const h = round(i/2)
      line(i%5?walnut[3]:walnut[1], 80+i, 112+h, 80+i, 122+h)
      if (i%5===1) line(walnut[4], 80+i, 115+h, 80+i, 121+h)
    }
    for (const j of [113, 122]) {
      line(walnut[1], 79, j, 125, j+23, 2)
      line(brass[3], 79, j, 125, j+23)
      line(walnut[1], 125, j+23, 137, j+17, 2)
      line(walnut[4], 125, j+23, 137, j+17)
    }
    poly(water[0], 92, 115, 111, 124, 111, 139, 101, 141, 92, 129)
    poly(water[2], 93, 116, 110, 124, 110, 137, 101, 139, 93, 128)
    for (const d of [0, 2]) b.path(brass[4], 93, 126+d, 101, 136+d, 110, 135+d)
    spark(b, 101, 129, brass[6], 4)
    for (const x of [81, 122, 134]) { const y = x===134?129:111+(x-81)/2; rect(walnut[1], x, y, 4, 14); rect(walnut[4], x, y, 2, 11); dot(brass[6], x+1, y+3)}
    block(b, 78, 108, 47, 14, 4, walnut[4], walnut[2], walnut[1])
    line(brass[3], 78, 109, 125, 132)
  })

part('countertop', [78, 101, 61, 31], [47, 30], b => {
    const { walnut, block } = b
    block(b, 78, 108, 47, 14, 0, walnut[5], walnut[2], walnut[2])
    for (let j = 0; j<14; j+=4) b.line(j===0?walnut[7]:walnut[4], 78+j, 108-j/2, 124+j, 131-j/2)
  })

part('wares', [77, 91, 62, 41], [40, 29], b => {
    const { walnut, tufa, clay, brass, water, silk, block } = b
    const { oval, rect, dot, line, poly } = b
    for (let j = 0; j<3; j++) {
      block(b, 80+j, 106-3*j, 9, 6, 3, [clay[2], water[2], walnut[2]][j], tufa[6], walnut[1])
      line(walnut[1], 80+j, 108-3*j, 89+j, 112-3*j)
    }
    oval(walnut[2], 100, 112, 6, 2)
    oval(brass[3], 100, 111, 5, 2)
    oval(water[0], 100, 105, 6)
    oval(water[4], 100, 104, 5)
    oval(silk[3], 101, 105, 4)
    oval(silk[1], 102, 105, 3)
    oval(water[6], 98, 102, 2)
    dot(silk[7], 98, 101)
    dot(brass[7], 102, 106)
    poly(tufa[7], 103, 115, 110, 112, 118, 116, 110, 120)
    b.path(walnut[4], 106, 115, 108, 116, 110, 115, 113, 117)
    for (const [x, y] of [[132, 124], [127, 126]]) {
      oval(walnut[1], x, y, 3, 2)
      rect(water[1], x-2, y-5, 5, 6)
      rect(water[4], x-1, y-5, 2, 4)
      rect(water[1], x-1, y-8, 3, 3)
      rect(brass[4], x-1, y-9, 3, 2)
      dot(silk[7], x-1, y-5)
    }
  })
}
