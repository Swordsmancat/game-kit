const edge = [[0, 131], [39, 150.5], [56, 142], [156, 192], [202, 169], [228, 182], [320, 136]]
export const rim = []
for (let j = 1; j<edge.length; j++) {
  const [a, y] = edge[j-1], [d, z] = edge[j], sign = Math.sign(z-y)
  for (let x = a; x<d; x++) rim.push(Math.floor(y+sign*(x-a)/2))
}
export const tide = rim.map(y => y+17)

export function registerShore(part) {
part('harbor', [0, 0, 320, 145], [0, 0], b => {
    const { tufa, clay, brass, haze, panes, rand, round, block } = b
    const { rect, poly, line, dot, oval, path } = b
    rect(haze[5], 0, 0, 320, 145)
    for (let i = 0; i<21; i++) {
      const x = i*17-10, y = round(rand(i, 3)*13+8), h = round(rand(i, 6)*14)
      rect(haze[4], x, y-h, 16, h+17)
      poly(haze[3], x-2, y-h, x+9, y-h-7, x+17, y-h)
      rect(haze[3], x+11, y-h, 5, h+17)
      for (let j = 0; j<3; j++) rect(haze[3], x+1+j*3, y-h+3, 2, 4)
    }
    rect(haze[3], 0, 21, 320, 124)
    for (let i = 0; i<130; i++) rect(haze[i%3?4:5], rand(i, 1)*320, rand(i, 2)*53+22, round(rand(i, 4)*12+2), 1)
    const town = (x, y, w, h, high = false) => {
      const t = y-h
      poly(haze[5], x, t, x+w, t+w/2, x+w, y+w/2, x, y)
      poly(haze[2], x+w, t+w/2, x+w+15, t+w/2-8, x+w+15, y+w/2-8, x+w, y+w/2)
      poly(haze[1], x-2, t, x+w/2, t-10, x+w+2, t+w/2)
      poly(haze[2], x+w/2, t-10, x+w/2+16, t-18, x+w+17, t+w/2-8, x+w+2, t+w/2)
      line(haze[4], x+w/2, t-10, x+w/2+16, t-18)
      line(haze[6], x-2, t, x+w/2, t-10)
      for (let i = 3; i<w-1; i+=6) for (let j = 4; j<h-4; j+=10) {
        rect(haze[2], x+i, t+i/2+j, 3, 5)
        rect(rand(i, x+j)<.27?panes[4]:haze[3], x+i, t+i/2+j+2, 2, 3)
        line(haze[6], x+i-1, t+i/2+j+5, x+i+3, t+i/2+j+7)
      }
      for (let i = 0; i<h-4; i+=10) for (let j = 3; j<14; j+=5) rect(haze[1], x+w+j, t+(w-j)/2+i+3, 2, 5)
      if (high) {
        const a = x+w+5
        rect(haze[4], a, t-29, 9, 22)
        rect(haze[2], a+6, t-29, 4, 22)
        rect(haze[1], a+2, t-26, 2, 7)
        poly(haze[1], a-2, t-29, a+5, t-45, a+12, t-29)
        line(haze[4], a, t-29, a+5, t-45)
        line(haze[1], a+5, t-42, a+5, t-48)
      }
    }
    for (const d of [[-9, 45, 26, 30], [19, 47, 18, 40], [42, 37, 21, 24], [58, 32, 20, 28], [85, 31, 19, 31], [186, 30, 20, 31], [207, 30, 19, 25], [230, 22, 14, 11], [304, 27, 15, 20], [268, 9, 19, 14], [20, 72, 24, 24, true], [179, 65, 27, 27], [199, 74, 20, 27, true]]) town(...d)
    // A moored lateen fleet recedes into the light beyond the glasshouse.
    for (const [x, y, h] of [[263, 30, 28], [291, 40, 40], [244, 45, 36], [311, 54, 37], [7, 53, 38]]) {
      poly(haze[1], x-h*.4, y-4, x+h*.5, y-6, x+h*.33, y+1, x-h*.24, y+2)
      line(haze[0], x, y-h, x, y)
      line(haze[2], x-h*.38, y-4, x, y-h+2)
      poly(haze[6], x-1, y-h+3, x-2, y-8, x-h*.36, y-6, x-h*.18, y-h*.5)
      poly(haze[5], x+1, y-h+6, x+2, y-9, x+h*.39, y-7)
      path(haze[7], x-1, y-h+4, x-h*.17, y-h*.49, x-h*.37, y-6)
      poly(clay[3], x, y-h, x+10, y-h+2, x, y-h+4)
      line(haze[4], x-h*.3, y-3, x+h*.38, y-5)
      for (let j = 0; j<4; j++) rect(haze[j%2?4:2], x-5+j, y+3+j*2, 11-j*2, 1)
    }
    // A few mast stays and pennants at the farther landing.
    for (let i = 0; i<85; i++) {
      const x = 235+i, y = round(36+.12*i+17*Math.sin(i*Math.PI/88))
      dot(haze[1], x, y)
      if (i%9===5) {
        const k = [clay[3], haze[6], haze[2], brass[4]][Math.floor(i/9)%4]
        poly(k, x-2, y, x+3, y+1, x+1, y+7)
      }
    }
    path(haze[1], 291, 2, 301, 30, 306, 39)
    line(haze[5], 304, 46, 312, 45)
    // Far sea wall and stairs across the channel.
    for (let i = 0; i<8; i++) block(b, 276+i*5, 75-i*3, 24, 6, 32, haze[5], haze[2], haze[1])
    for (const x of [232, 246, 259, 273, 286, 301, 315]) {
      const y = 62+Math.sin(.04*x)*7
      rect(haze[1], x, y, 3, 17)
      rect(haze[5], x, y, 1, 16)
      oval(tufa[6], x+1, y, 2, 1)
    }
  })

part('sea', [0, 0, 320, 224], [0, 0], b => {
    const { water, rand, round } = b
    const { dot, rect } = b
    for (let x = 0; x<320; x++) for (let y = 0; y<224; y++) {
      const delta = y-tide[x], uv = x*.071+y*.39, a = Math.sin(uv)+Math.cos(x*.027-y*.55)
      dot(water[delta<4+a?1:delta<11+a*2?2:delta<16+a*3?3:a>1.25?5:a<-.9?3:4], x, y)
    }
    for (let i = 0; i<134; i++) {
      const x = round(rand(i, 2)*320), y = round(rand(i, 3)*82+143)
      if (y<tide[x]+2) continue
      const n = round(rand(i, 4)*8)+1, k = rand(i, 6)
      rect(water[k>.78?6:k<.41?3:5], x, y, n, 1)
      if (k>.66) rect(water[5], x-3, y+1, 4, 1)
      if (k>.84) rect(water[7], x+2, y, round(n*.5), 1)
    }
  })

part('quay', [0, 54, 320, 154], [156, 135], b => {
    const { tufa, water, leaf, haze, rand, trail } = b
    const { line, dot } = b
    for (let x = 0; x<320; x++) {
      const y = rim[x]
      line(tufa[5], x, 54, x, y)
      line(tufa[0], x, y+1, x, y+16)
      for (let j = 0; j<3; j++) {
        const u = x+j*7, t = y+j*5+1
        const a = u%14, shade = rim[Math.max(0, x-2)]>y, wet = j===2
        const s = shade?1:2
        if (a===0) continue
        line(wet?water[1]:tufa[s+(rand(Math.floor(u/14), j)>.4?0:1)], x, t, x, t+3)
        if (a>1&&a<10) dot(wet?haze[1]:tufa[s+1], x, t)
        if (a===2&&j===1) dot(leaf[2], x, t-1)
      }
      if (x%17<6) dot(water[3], x, y+16)
    }
    // Large fan of sunlit paving; colored blocks in shadow under gates & eaves.
    const shade = (x, y) => y<93||x<60&&y<124+x*.32||x>159&&y<155-(x-155)*.5||x>223&&y<149-(x-238)*.22||x>296&&y<131
    for (let y = 54; y<189; y++) for (let x = 0; x<320; x++) {
      if (y>rim[x]-3) continue
      const a = 2*y+x, d = 2*y-x, j = Math.floor(d/16), u = a+j*17+640, v = d+320
      const id = Math.floor(u/34), cut = u%34, row = v%16, s = rand(id, j), sh = shade(x, y)
      const k = sh?s<.3?2:3:s<.2?4:s>.82?6:5
      let tone = k
      if (row<=1||cut<2) tone = sh?2:4
      else if (row===2||cut===2) tone = Math.min(7, k+1)
      else if (row===3&&cut<9&&s>.3||row===4&&cut===5&&s>.8) tone = Math.min(7, k+1)
      else if (row>13&&cut>30&&s<.32) tone = k-1
      dot(tufa[tone], x, y)
    }
    for (let j = 1; j<edge.length; j++) {
      const [a, y] = edge[j-1], [d, z] = edge[j]
      const s = z<y?-.5:.5
      for (let x = a; x<d; x++) {
        const r = rim[x], i = (x-a)%12
        line(i===0?tufa[1]:tufa[s>0?4:2], x, r-1, x, r+3)
        line(i===0?tufa[3]:tufa[i===1?7:6], x, r-5, x, r-1)
        dot(tufa[4], x, r-6)
        dot(i===0?tufa[3]:tufa[7], x, r-1)
        if (i===11) dot(tufa[2], x, r)
        if (i%5===0) dot(tufa[5], x, r-4)
      }
    }
    for (const [x, h] of [[4, 10], [32, 14], [56, 8], [69, 12], [134, 12], [145, 8], [202, 14], [225, 8], [236, 11], [313, 12]]) trail(b, x, rim[x]+1, h, x)
  })

part('gate', [0, 3, 71, 135], [44, 126], b => {
    const { walnut, tufa, brass, water, haze, flame, ink, rand, round, foliage, trail, block, spark, pot } = b
    const { line, rect, dot, poly, oval, path, c } = b
    // Vault opening. The deeper bore is offset along the cross street.
    for (const [ox, oy] of [[12, -6], [0, 0]]) for (let x = 0; x<54; x++) {
      const y = 103+Math.floor(x*.5), u = x-24
      const soffit = Math.abs(u)>18 ? y : y-37-round(Math.sqrt(18**2-u*u)*1.27)
      line(ox?tufa[0]:tufa[3], x+ox, y-76+oy, x+ox, soffit+oy)
      if (!ox) for (let j = 0; j<=75; j++) {
        const t = y-j
        if (t>soffit) continue
        const a = 76-j, row = Math.floor(a/7), col = x+row*7, v = col%14
        dot(a%7===0||v===0?tufa[2]:a%7===1||v===1?tufa[5]:tufa[rand(Math.floor(col/14), row)<.58?4:3], x, t)
      }
    }
    poly(tufa[1], 54, 54, 66, 48, 66, 124, 54, 130)
    for (let j = 0; j<11; j++) line(tufa[0], 54, 54+j*7, 66, 48+j*7)
    // Receding passage beyond the inner reveal, with a sunlit sliver at the far end.
    c.clip((x, y) => x>=5&&x<43&&y<=103+x*.5&&y>=66+x*.5-1.27*Math.sqrt(Math.max(0, 324-(x-24)**2)), () => {
      rect(tufa[0], 5, 48, 39, 80)
      poly(tufa[2], 5, 91, 43, 109, 43, 131, 5, 123)
      poly(water[0], 5, 56, 33, 71, 33, 105, 5, 91)
      poly(walnut[1], 29, 53, 43, 66, 43, 113, 29, 105)
      for (let i = 0; i<4; i++) {
        const x = 30+4*i
        line(tufa[0], x, 61+i*2, x, 105+i*2, 2)
        line(tufa[1], x+1, 65+i*2, x+1, 105+i*2)
      }
      oval(water[1], 18, 73, 10, 14)
      rect(water[1], 8, 73, 21, 24)
      oval(haze[3], 18, 74, 8, 12)
      rect(haze[3], 10, 74, 17, 22)
      rect(haze[4], 10, 68, 9, 24)
      rect(haze[5], 12, 73, 2, 7)
      rect(haze[5], 16, 75, 2, 7)
      for (let i = 0; i<4; i++) block(b, 8-i*3, 85+i*6, 18, 4, 5, tufa[i<2?4:3], tufa[1], tufa[0])
      line(tufa[2], 8, 105, 24, 113)
      line(tufa[3], 10, 107, 17, 110)
      foliage(b, 12, 91, 4, 4, 29, -1)
      path(ink, 27, 60, 26, 65, 21, 69, 13, 70, 6, 66)
      line(ink, 22, 69, 22, 73)
      rect(walnut[1], 19, 73, 7, 9)
      rect(flame[3], 20, 74, 5, 6)
      rect(flame[6], 21, 75, 2, 4)
      poly(ink, 17, 74, 22, 70, 28, 74)
    })
    path(brass[1], 18, 74, 22, 70, 26, 74)
    line(brass[2], 22, 75, 22, 79)
    line(brass[4], 19, 80, 25, 80)
    dot(brass[7], 21, 77)
    // Pale stone arch segmented into radial voussoirs.
    for (let i = 0; i<13; i++) {
      const pt = (r, a) => [round(24+r*Math.cos(a)), round(78+r*(.5*Math.cos(a)+1.26*Math.sin(a)))]
      const a = Math.PI+i*Math.PI/13, t = a+Math.PI/13, r = i===6?30:26
      poly(tufa[i===6?6:i%3?5:4], ...pt(18, a), ...pt(r, a), ...pt(r, t), ...pt(18, t))
      line(tufa[2], ...pt(18, a), ...pt(r, a))
      line(tufa[6], ...pt(r, a), ...pt(r, t))
      line(tufa[2], ...pt(18, a), ...pt(18, t))
    }
    for (const x of [-4, 42]) {
      const y = 102+x/2
      for (let j = 0; j<5; j++) block(b, x, y-j*8-7, 10, 5, 8, tufa[6], tufa[j%3===0?3:4], tufa[1])
      for (const j of [1, 7, 40, 44]) block(b, x-2, y-j, 14, 6, 3, tufa[6], tufa[3], tufa[1])
    }
    for (const j of [0, 6, 8]) block(b, -6, 26+j, 62, 13, 4, tufa[6], tufa[4], tufa[2])
    for (let j = 0; j<5; j++) block(b, -6+j*13, 16+j*6.5, 9, 10, 11, tufa[5], tufa[3], tufa[1])
    for (let i = 0; i<13; i++) {
      const a = Math.PI+(i+.5)*Math.PI/13, p = Math.cos(a), q = Math.sin(a)
      const x = 24+20*p, y = 78+20*(p*.5+1.26*q)
      line(tufa[6], x, y, x+3*p, y+3*(p*.5+1.26*q))
      dot(tufa[3], x+2, y+1)
    }
    for (const [x, y] of [[3, 41], [33, 44], [41, 59], [44, 76], [50, 85], [45, 96], [37, 48], [54, 57]]) {
      line(tufa[3], x, y, x+5, y+2)
      line(tufa[5], x+1, y+1, x+4, y+3)
    }
    // Enamel tide gauge and mechanical wheel in the wall.
    oval(walnut[2], 24, 41, 5, 8)
    oval(brass[4], 24, 40, 4, 7)
    oval(water[1], 24, 40, 3, 5); spark(b, 24, 40, brass[6], 3)
    for (const [x, y, r] of [[2, 20, 10], [14, 20, 7], [35, 31, 6], [42, 32, 8], [53, 37, 9], [58, 30, 8], [49, 27, 6]]) foliage(b, x, y, r, r*.68, x, -1, true)
    for (const [x, y, h] of [[7, 24, 15], [13, 24, 8], [37, 35, 14], [46, 36, 24], [50, 39, 14], [54, 39, 30], [58, 43, 17]]) trail(b, x, y, h, x)
    foliage(b, 49, 121, 8, 6, 10, -1)
    pot(b, 56, 129, 5)
  })

part('greenhouse', [203, 21, 117, 135], [50, 117], b => {
    const { tufa, clay, brass, water, panes, ink, foliage, trail, block, pot } = b
    const { poly, line, oval, dot, path, c } = b
    const top = (x) => x<=254?87+(x-212)*.5:108-(x-254)*.5
    block(b, 212, 91, 42, 47, 31, water[1], water[2], water[1])
    for (let x = 212; x<301; x++) {
      const d = top(x), a = x<254?1:0
      for (let j = 0; j<25; j++) {
        const w = (x+j*.7)%18
        dot(panes[j>17?1:j>10?2:w>13?4:2+a], x, d+j)
      }
      for (let j = 0; j<2; j++) {
        const v = x+j*5
        line(v%10===0?tufa[0]:tufa[a+1], x, d+25+j*4, x, d+28+j*4)
        dot(tufa[a+2], x, d+25+j*4)
      }
    }
    block(b, 210, 85, 44, 49, 4, water[4], water[0], ink)
    const left = [210, 85, 232, 50, 276, 72, 254, 107], right = [232, 50, 258, 61, 304, 83, 276, 72]
    // Glazed lantern roof. Highlights are clipped to individual pitches.
    for (const [face, k] of [[left, 4], [right, 3]]) {
      poly(water[k], ...face)
      c.clip(face, () => {
        for (let j = 0; j<14; j++) line(water[j%3?5:6], 209+j*5, 92, 234+j*5, 52, j%3?1:3)
        for (let j = 0; j<4; j++) line(water[4], 209+j*7, 79-j*9, 260+j*7, 104-j*9, 3)
      })
    }
    poly(water[2], 254, 107, 276, 72, 304, 83)
    path(water[4], 259, 102, 276, 77, 298, 83, 259, 102)
    line(water[1], 276, 73, 276, 96, 2)
    line(water[6], 275, 73, 275, 96)
    for (let n = 0; n<=4; n++) {
      const x = 210+11*n, y = 85+5.5*n
      for (const [k, w] of [[water[0], 3], [water[6], 1]]) { line(k, x, y, x+22, y-35, w); line(k, x+22, y-35, x+48, y-24, w)}
    }
    for (let j = 0; j<=2; j++) {
      const x = 210+11*j, y = 85-17.5*j
      line(water[1], x, y, x+44, y+22, 2)
      line(water[6], x, y-1, x+44, y+21)
    }
    line(water[1], 258, 61, 304, 83, 2)
    line(water[5], 258, 60, 304, 82)
    for (let x = 219; x<300; x+=8) foliage(b, x, top(x)+17, 5, 6, x, -2)
    for (const x of [215, 224, 234, 244, 254, 264, 274, 284, 294, 301]) {
      const y = top(x)
      line(water[0], x, y, x, y+25, 3)
      line(water[4], x-1, y, x-1, y+24)
      line(brass[3], x-2, y+23, x+1, y+23)
    }
    for (const j of [1, 10, 24]) {
      line(water[0], 212, 87+j, 254, 108+j, 2)
      line(water[0], 254, 108+j, 302, 84+j, 2)
      path(water[5], 213, 86+j, 254, 107+j, 302, 83+j)
    }
    for (const [x, y] of [[232, 50], [276, 72]]) {
      line(water[0], x, y-12, x, y, 2)
      oval(brass[1], x, y-8, 3)
      oval(brass[4], x, y-9, 2)
      dot(brass[7], x-1, y-10)
    }
    for (const [x, y, r] of [[296, 81, 12], [308, 68, 16], [319, 52, 14], [315, 103, 17], [305, 117, 10], [289, 117, 9], [282, 127, 10], [267, 132, 7], [255, 140, 6], [230, 126, 6], [222, 118, 6]]) foliage(b, x, y, r, r*.69, x, 0, true)
    for (const [x, y] of [[257, 99], [268, 82], [237, 64]]) {
      line(water[6], x-3, y+4, x+3, y-5, 2)
      line(water[7], x-5, y+3, x+1, y-6)
    }
    for (let j = 0; j<4; j++) {
      const x = 259+j*10, y = 104-j*5
      path(water[2], x-4, y+6, x, y+1, x+4, y+2)
      line(brass[3], x-4, y+7, x+4, y+3)
      line(water[5], x-3, y+19, x+3, y+9)
    }
    for (const [x, y, r] of [[292, 82, 7], [288, 85, 6], [282, 90, 4], [303, 80, 10]]) foliage(b, x, y, r, 5, y, 0, true)
    for (const [x, y, h] of [[307, 77, 21], [301, 80, 14], [291, 84, 18], [283, 90, 12], [280, 90, 8]]) trail(b, x, y, h, x)
    for (const [x, y] of [[291, 82], [281, 91], [278, 123], [266, 130], [307, 107], [308, 60], [298, 88], [289, 111], [258, 139], [274, 127], [317, 104]]) {
      oval(clay[2], x, y+1, 2)
      line(clay[5], x-2, y-1, x+1, y, 2)
      line(brass[5], x, y-1, x, y+1)
      dot(brass[7], x-1, y-1)
    }
    pot(b, 241, 139, 5)
    pot(b, 249, 144, 4)
  })
}
