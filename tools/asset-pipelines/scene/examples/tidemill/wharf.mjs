import { rim } from './shore.mjs'

export function registerWharf(part) {
part('messenger', [0, 0, 21, 26], [9, 25], b => {
    const { walnut, tufa, clay, brass, silk, ink } = b
    // Blue scalloped mantle, a wax sealed parcel and a feathered post cap.
    b.grid(0, 0, `
      ..............kkk....
      .......kkkkkkkwwk....
      .....kkLLLLbbkwk.....
      ....kLLBBBBbbgk......
      ...kLBBBBbbdggk......
      ...kggggggggbkk......
      ..kkBBbbbbdkkrrk.....
      .kLLbbbbkksskrkk.....
      ..kkkrrhksfsrkrk.....
      ....krsskshhrkk......
      ....kksphhhrrk..kk...
      .....krrrogggkkkLkk..
      ....kkLLBwwgBBbBBbk..
      ...kBBLBBBBgBbbdddk..
      ...kgkgBBBgbbbbdbk...
      ..kwpwkgBgbbbdddbbk..
      ..kwwwkggbbdddbbbbdk.
      ..krprkrbbddbbdddgk..
      ...kkkorgddddgggkk...
      .....krrkggggkdk.....
      .....kkrrkdddrk......
      ......krrkkrrrk......
      ......khhkkhhk.......
      .....krrrkkrrk.......
      ....kkkkkkkrrk.......
      ..........kkkk.......`, {
        k:ink, w:silk[7], L:silk[5], B:silk[4], b:silk[3], d:silk[1], g:brass[4], r:walnut[2], h:walnut[5], s:tufa[6], p:clay[3], f:brass[7], o:walnut[4]
      })
    b.dot(brass[7], 10, 12)
    b.dot(walnut[7], 6, 8)
    b.dot(ink, 6, 9)
  })

part('lamp', [0, 0, 11, 16], [5, 15], b => {
    const { brass, flame, ink } = b
    b.grid(0, 0, `
      ....kkk....
      ...kg..k...
      ...k...k...
      ....kgk....
      ...kgybk...
      ..kgwybbk..
      .kkggggkkk.
      ..kkbbbkk..
      ..krogyrk..
      ..kgywwrk..
      ..kgwwwgk..
      ..krwygrk..
      ..kbbbbbk..
      .kkgyggbkk.
      .kgggbbbbk.
      ..kkkkkkk..`, { k:ink, b:brass[1], g:brass[4], y:flame[6], w:flame[7], r:flame[2], o:flame[4]})
  })

part('streetlamp', [0, 0, 26, 54], [13, 53], b => {
    const { brass, water, flame, ink } = b
    const { oval, rect, line, path, dot, poly } = b
    for (let i = 0; i<3; i++) {
      oval(ink, 13, 51-3*i, 6-i, 3)
      oval(water[1], 13, 50-3*i, 6-i, 2)
      oval(i===1?brass[4]:water[4], 12, 49-3*i, 5-i, 1)
    }
    rect(ink, 10, 17, 6, 29)
    rect(water[2], 11, 19, 3, 26)
    line(water[5], 11, 21, 11, 43)
    for (const y of [21, 25, 39, 41]) { rect(ink, 9, y, 8, 3); rect(brass[2], 9, y, 7, 2); rect(brass[5], 10, y, 3, 1)}
    for (const s of [1, -1]) {
      const x = 13
      path(ink, x+2*s, 33, x+8*s, 26, x+9*s, 22, x+7*s, 20, x+5*s, 22, x+7*s, 23)
      line(water[1], x+3*s, 28, x+6*s, 25)
    }
    oval(ink, 13, 19, 6, 3)
    oval(brass[3], 13, 18, 5, 2)
    poly(ink, 6, 8, 20, 8, 18, 19, 8, 19)
    poly(flame[4], 7, 9, 18, 9, 17, 17, 9, 17)
    poly(flame[6], 9, 10, 17, 10, 15, 17, 10, 17)
    rect(flame[7], 10, 11, 4, 5)
    line(brass[1], 14, 9, 14, 17)
    line(brass[3], 8, 10, 9, 17)
    poly(ink, 3, 10, 13, 1, 23, 10)
    poly(water[3], 5, 8, 13, 2, 14, 8)
    line(water[5], 6, 8, 13, 2)
    line(brass[3], 5, 9, 20, 9)
    oval(ink, 13, 2, 2)
    oval(brass[4], 12, 1, 1)
    dot(brass[7], 12, 0)
  })

part('boat', [0, 0, 66, 48], [34, 33], b => {
    const { walnut, tufa, clay, brass, water, silk, ink, round, block } = b
    const { poly, path, line, oval, dot, rect } = b
    // Lapstrake hull, painted sheer strake, two thwarts & a coiled mooring line.
    const hull = [1, 37, 7, 30, 21, 20, 41, 11, 56, 10, 64, 12, 60, 21, 47, 32, 29, 40, 14, 42]
    poly(ink, 1, 37, 25, 25, 64, 12, 61, 23, 55, 31, 31, 43, 18, 47, 8, 44)
    poly(walnut[2], 3, 37, 64, 13, 58, 25, 50, 31, 29, 42, 17, 45, 7, 42)
    path(brass[2], 5, 40, 14, 44, 28, 41, 52, 29, 59, 22)
    path(water[3], 6, 39, 14, 43, 27, 40, 51, 28, 58, 21)
    poly(walnut[1], ...hull)
    path(brass[5], ...hull, 1, 37)
    poly(walnut[3], 5, 35, 22, 22, 43, 13, 59, 12, 50, 23, 28, 35, 16, 39)
    poly(walnut[1], 8, 35, 27, 22, 45, 15, 54, 14, 48, 21, 25, 34, 16, 38)
    for (let j = 0; j<4; j++) line(walnut[2], 14+j*3, 34+j, 43+j*3, 19+j)
    for (const [x, y] of [[12, 29], [29, 20], [43, 14]]) {
      block(b, x, y, 14, 4, 2, walnut[5], walnut[2], ink)
      line(walnut[7], x, y, x+13, y+6)
    }
    for (let j = 0; j<3; j++) oval(brass[j+2], 17, 33-j, 5-j, 2, true)
    block(b, 27, 19, 8, 8, 7, walnut[5], walnut[3], walnut[1])
    line(brass[4], 31, 21, 31, 27)
    line(brass[5], 31, 21, 39, 17)
    path(walnut[6], 0, 36, 6, 29, 21, 19, 43, 10, 57, 9, 65, 11)
    path(ink, 1, 38, 16, 42, 28, 39, 47, 30, 60, 20, 65, 11)
    path(walnut[6], 2, 37, 16, 41, 28, 38, 47, 29, 59, 19, 64, 11)
    path(clay[4], 12, 44, 26, 42, 50, 30, 60, 21)
    // Rolled striped canvas under a low gaff.
    line(ink, 48, 2, 48, 21, 3)
    line(walnut[6], 47, 1, 47, 19)
    oval(brass[5], 48, 1, 1)
    poly(clay[2], 49, 2, 58, 0, 64, 2, 61, 4, 64, 6, 55, 5, 49, 7)
    line(clay[5], 49, 2, 58, 0)
    line(ink, 31, 12, 53, 6, 4)
    line(walnut[5], 31, 11, 53, 5)
    for (let i = 0; i<6; i++) {
      const x = 32+i*3, y = 13-round(i*.85), m = i%2?tufa:clay
      line(m[2], x, y, x+2, y+3, 4)
      line(m[5], x-1, y, x+1, y+2, 2)
      dot(m[6], x, y)
    }
    path(walnut[2], 47, 4, 52, 8, 61, 13)
    path(tufa[6], 47, 3, 51, 7, 61, 12)
    // A scull crosses the gunwale, with a gold collar and a broad blade.
    line(ink, 29, 26, 55, 40, 3)
    line(walnut[5], 29, 25, 55, 39)
    line(brass[5], 38, 30, 41, 32)
    poly(walnut[1], 49, 38, 53, 36, 63, 40, 60, 45, 52, 42)
    line(walnut[5], 52, 38, 60, 42, 2)
    line(walnut[6], 53, 37, 62, 41)
    oval(brass[1], 5, 36, 2)
    dot(brass[5], 4, 35)
    path(brass[6], 3, 33, 9, 28, 22, 19, 35, 13)
    path(walnut[7], 7, 38, 16, 40, 26, 37, 34, 33)
    for (let j = 0; j<3; j++) {
      const x = 18-j, y = 34-j*2
      oval(walnut[1], x, y, 6, 2)
      oval(brass[4], x, y-1, 5, 2)
      oval(walnut[3], x, y-1, 3, 1)
      line(brass[6], x-4, y-2, x-2, y-3)
    }
    for (const [x, y] of [[41, 33], [54, 26]]) {
      oval(ink, x, y, 4)
      oval(tufa[6], x-1, y-1, 3)
      oval(clay[3], x-1, y-1, 3, true)
      oval(walnut[1], x-1, y-1, 1)
      dot(silk[7], x-3, y-2)
      line(brass[4], x-3, y-5, x-2, y-4)
    }
    for (let j = 0; j<2; j++) {
      const x = 25+j*5, y = 29-j*2
      oval(water[0], x, y, 3, 2)
      rect(water[3], x-2, y-5, 4, 6)
      line(water[5], x-1, y-4, x-1, y-2)
      rect(water[1], x-2, y-7, 3, 3)
      rect(brass[5], x-2, y-7, 3, 1)
      dot(water[7], x-1, y-5)
    }
    line(walnut[7], 29, 25, 41, 31)
    line(clay[5], 49, 3, 55, 2)
  })

function crate(b, x, y, a = 11) {
    const { walnut, block } = b
    const { line, dot } = b
    block(b, x, y, a, a, a, walnut[5], walnut[3], walnut[2])
    for (const s of [0, 1]) {
      const v = s?-1:1, u = x+s*a*2, k = walnut[s?3:5]
      for (const d of [0, a-2]) {
        line(walnut[1], u, y+d, u+a*v, y+a*.5+d, 2)
        line(k, u, y+d, u+a*v, y+a*.5+d)
        line(k, u+d*v, y+d*.5, u+d*v, y+a+d*.5)
      }
      line(walnut[1], u+v, y+2, u+(a-2)*v, y+a*1.5-2, 2)
      line(k, u+v, y+2, u+(a-2)*v, y+a*1.5-2)
      dot(walnut[7], u+v, y+1)
    }
    line(walnut[6], x, y, x+a, y-a*.5)
    line(walnut[4], x+4, y+1, x+a+4, y+1-a*.5)
  }
part('cargo', [0, 81, 78, 73], [28, 57], b => {
    const { walnut, brass, foliage, pot, barrel } = b
    barrel(b, 10, 121, 7)
    crate(b, 20, 110, 11)
    crate(b, 8, 117, 12)
    crate(b, 20, 126, 9)
    crate(b, 22, 102, 9)
    barrel(b, 4, 130, 6)
    barrel(b, 45, 134, 6)
    for (let i = 0; i<4; i++) b.oval(i===0?walnut[2]:brass[3], 31, 136-i, 6-i, 2, true)
    pot(b, 64, 133, 6); foliage(b, 66, 118, 7, 5, 9, 0, true)
  })

part('goods', [136, 109, 91, 56], [24, 43], b => {
    const { foliage, pot, barrel } = b
    pot(b, 144, 144, 6); foliage(b, 144, 127, 6, 5, 98, 0, true)
    pot(b, 154, 150, 4)
    pot(b, 137, 143, 3)
    crate(b, 177, 128, 10)
    barrel(b, 194, 135, 6)
    pot(b, 206, 128, 5); foliage(b, 208, 115, 6, 4, 3, -1, true)
  })

part('moorings', [0, 105, 320, 108], [156, 84], b => {
    const { walnut, tufa, brass, water, haze, ink } = b
    const { rect, line, oval, path, dot } = b
    for (const x of [9, 55, 141, 162, 225, 295, 318]) {
      const y = rim[x]
      rect(ink, x-4, y-11, 9, 24)
      rect(walnut[3], x-3, y-11, 6, 23)
      line(walnut[5], x-2, y-9, x-2, y+7)
      line(walnut[1], x+1, y-8, x+1, y+9)
      oval(walnut[1], x, y-11, 4, 2)
      oval(walnut[5], x, y-12, 4, 2)
      oval(walnut[3], x, y-12, 2, 1)
      for (let i = 0; i<3; i++) { line(walnut[1], x-4, y-8+i*2, x+4, y-6+i*2, 2); line(brass[4], x-4, y-8+i*2, x+4, y-6+i*2)}
      oval(water[5], x, y+14, 6, 1, true)
    }
    for (const [a, d, h] of [[9, 55, 12], [141, 162, 5]]) for (let x = a; x<=d; x++) {
      const u = (x-a)/(d-a), y = rim[a]*(1-u)+rim[d]*u+4*u*(1-u)*h-7
      rect(walnut[1], x, y, 1, 3)
      dot(tufa[5], x, y)
    }
    path(walnut[1], 225, 171, 239, 185, 256, 190, 280, 191)
    path(tufa[6], 225, 170, 239, 184, 256, 189, 280, 190)
    path(walnut[1], 295, 138, 299, 155, 298, 174, 292, 184)
    path(tufa[5], 295, 137, 299, 154, 298, 173, 292, 183)
    // Iron ladder down the tide wall.
    for (const x of [178, 189]) {
      path(water[0], x, rim[x]-6, x+4, rim[x]-4, x+4, rim[x]+18)
      line(haze[4], x+5, rim[x]-4, x+5, rim[x]+17)
    }
    for (let i = 0; i<4; i++) line(water[0], 182, rim[178]+i*5, 193, rim[189]+i*5, 2)
  })

part('sparkles', [0, 0, 320, 224], [0, 0], b => {
    const { walnut, brass, water, silk, haze, ink, spark } = b
    for (const [x, y] of [[21, 171], [78, 200], [108, 192], [177, 211], [219, 207], [314, 179], [49, 216], [304, 218]]) spark(b, x, y, water[7], 2)
    for (const [x, y, n] of [[8, 181, 6], [27, 194, 11], [51, 191, 6], [58, 177, 6], [99, 182, 8], [119, 198, 6], [156, 215, 10], [216, 196, 6], [256, 222, 7], [302, 165, 11], [315, 199, 9]]) {
      b.rect(water[6], x, y, n, 1)
      b.rect(water[7], x-2, y+1, 4, 1)
    }
    for (const [x, y, w] of [[232, 208, 5], [236, 211, 5], [242, 216, 7], [254, 220, 6], [263, 218, 5], [270, 215, 6], [293, 205, 4], [299, 199, 5], [305, 185, 5], [56, 177, 8], [63, 179, 3], [140, 202, 6], [227, 198, 5], [13, 156, 7], [316, 157, 9]]) {
      b.line(water[5], x-2, y+1, x+w, y+1)
      b.line(water[7], x, y, x+w-2, y)
      b.dot(water[6], x+w+2, y)
    }
    // A pair of gulls resting on the parapet.
    for (const [x, y] of [[167, 181], [183, 172]]) {
      b.line(walnut[2], x, y, x, y+2)
      b.oval(haze[1], x, y-1, 4, 2)
      b.oval(silk[7], x, y-2, 4, 2)
      b.oval(silk[7], x-3, y-4, 2)
      b.poly(haze[3], x-1, y-3, x+7, y-2, x+3, y)
      b.dot(ink, x-4, y-5)
      b.line(brass[4], x-7, y-4, x-5, y-4)
    }
  })
}
