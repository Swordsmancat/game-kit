// Indexed, hand-drawn pieces. Dots are air. Each piece has one local pivot.
// Light comes from the sunset, with blue skylight on the underside of metal.
export const colors = {
  '#':'#170f24', k:'#241b35', n:'#232945', b:'#303f5d', u:'#476180', s:'#7396ae', i:'#a4cbd2',
  p:'#73607a', a:'#ab97a0', d:'#d8bea1', e:'#ffe4b7', w:'#fff7d8',
  o:'#60333b', c:'#a45835', g:'#e88f3f', y:'#ffcb64', h:'#fff2aa',
  v:'#401936', m:'#7d1d38', r:'#c82535', f:'#f44934', l:'#ff8450',
  j:'#114260', t:'#057b93', q:'#0fd7df', x:'#9ffff2',
}

function piece(x, y, art) {
  const rows = art.trim().split('\n')
  const width = Math.max(...rows.map(row => row.length)) + 2
  const height = rows.length + 2
  const pixels = new Uint8Array(width * height)
  const seam = 'k'.charCodeAt(0)
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j]
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '.') continue
      const k = (j+1) * width + i+1
      pixels[k] = row.charCodeAt(i)
      pixels[k-1] ||= seam
      pixels[k+1] ||= seam
      pixels[k-width] ||= seam
      pixels[k+width] ||= seam
    }
  }
  return { x:x+1, y:y+1, width, height, pixels }
}

// Gilded dorsal ridge, scalloped rear fin, pressure valve and recessed lens.
export const helm = piece(16, 14, `
...........hyyyyyg
.......hhhyhyggyyygc
.....hyyggcyocccccggc
....ygcoweeyceeedeocgc
...ycowwwwegydeeeeedygg
..gcoewwweyyeeewweeedygg
..coewwweeygeeeeedeedyygg
..owwwweeygeeeddaddddcgygg
.gewweeedgcdddaappppoccgyyg
.yeeeeedgcddaocccggyhhhhhyyg
.gedddagcaocgyhhyyggccoooggc
.caaapcoogyhhygcokkkkkknnnoc
.ooppohyyhygcokknjjttttjjknn
...ochhyygconknjtqqqxxxxqtnb
..oyhhgcoccgnknjqxxxxxxxqtji
.cgygcooyhhygokntqxxxxqqtjnsi
.cygoohgyocgycknjtqqqttjnbusi
.gcooygcnbuooccknbjjjnbuggsu
.cocoyconikkogcobbbuuuggygc
..ooogconbnoogcpcgghhhygcca
...ppcgcooocgcadocggccopdeai
....aocgyyygcdedapookkooyaau
....ppacccodeeeaaogcnkncgus
.....bpadddddaapocccnbngbs
......nbupppppkknbocggcsu
........nbbbbbbbunboocu
...........nnnnnnnnb
`)

export const fin = piece(10, 8, `
hy
.eyy
.eweyg
..eeedyg
...ydadygc
...cydddeyc
.hgycgdpapgc
..eyyyccppgc
...geddeygco
....cgddapc
......ccpo
`)

export const breast = piece(11, 24, `
......nnnnnbbbnnn
....bnnbuuuuuuuubbn
...nnnnbbspadeeewedp
..nbuuubnpaaddddeeeda
..buuusubncgeeedddeedy
.nbusuubbncydadddaaddg
.nbuubnnnnbcyaaappppcg
.nbuunbbbunncgcoppocgc
.nbunbuusubbocgyyyygcn
.knnnbuuuuubbnoccgcobu
.kknnbbuubbbbnnbttnbus
..knnnbbbnnnbbnjxxjnu
..bnknnnnbbbuubnjjnbu
..ubnnnnbbuusuuubnnb
..nnuubnnnbbbuuubnub
..kknnnnnbbbnnnnbbun
..knnnbbbbuusubbnnnb
..bnbbuuubbnnnbbbuun
..kknnnnnnnbbbbbnnnk
..ooggggccccooooooooc
..cggccoocccggyyhhygc
..cooookkkkkkgyoocygc
..occggccccccgyyyygco
...nnkkknnkkkoooccon
....bbbbbbbnnbbbbn
.....nnbbbbnnnbbn
.......nnnnnnnn
`)

export const collar = piece(12, 4, `
...ffrr
.llfffrmm......rrr
lfrrrrfrrrmrrfflffrm
frrmrrfffrrrffffffrrmrrf
rrmmrmrrrllllffrrffffllff
.rmvmrmrrffrrrrfffffffrrm
..mmvmmrrrrrffffrrrrrrmm
....vrrffrrrmmmrrrmmmrmm
......mrrffffffrrrrrrmv
........vmmrrrfffffrm
............vmrrrrm
..............vmm
`)

export const skirt = piece(9, 0, `
....kkbbuuuubbnnb
...kknnnnbbbnnnbb
..nnncggggccococgc
..nbuoeeedddaoodec
.nbucdeeeedaocdday
.bbngeedddpaopdagc
.nbgddddaapocaaagg
.nbeddadapocoapgcbu
.bdddaapococapgcnbu
.bpaapocgccppccnbbus
.npcogygcocccnnbuus
.oyhhgcobbbbnnnbus
.ogcoobuuubbnnnnb
..nnbuuubbnnknn
.nbuubbnnnk
.ubnnnk
`)

export const pauldron = piece(10, 7, `
.......wwwwwee
.....wwwwweeeeeg
...weeeeddddeedyc
..eeeddaapeeeeeyg
.eedagyyycadeeedg
weedyhggyygedeedyc
weedygppogyddeeayc
eedacggggcdaaddayg
edaapoccoddapaaagy
ddaappppapaapppcgc
apppppppaapppocgg
pcgcopppppocgyygc
.gyhyygggghhygcc
..ocggggggccobs
....ooknnnbbus
`)

export const sleeve = piece(5, 2, `
...nbbbn
..nbuuubb
.nbusuuubn
.nbuubbnbn
nbbnnnbbbn
nbnnbuubbb
kknbusuubn
knnbuubbnn
knnbbbnnnb
knnnnnnbbu
nnnbbbuuun
.nbuusuun
.nbuubbbn
.nnnnnnnn
..cggyggc
..ogggccn
..nnkkkn
...nnnn
`)

export const bracer = piece(5, 2, `
..nbbbbn
.nnbbuubn
.oggyyyygc
cgyggccgyyc
ogcoddadpoc
coddeeeedao
apdeeeedapb
saeeedddpnb
uaddddaaps
bpaadapnus
.uppppnbu
.nnnbbuuo
.kocgyggc
..cggccco
..nnbbnn
...nnnn
`)

export const glove = piece(5, 5, `
....buuun
...usiiisb
..buyyyygc
.nubeedaeg
nbbugagpap
nbbuubpnbu
knbuukbkbu
knnbbnbnbb
.nnbnnknn
...nkkkn
`)

export const thigh = piece(6, 2, `
....nnnn
..nnbbbbn
.nnbbuubbn
.nbuusuubbb
nbbuuuuubbbn
nbuuuuubbbbbn
kbuuubbbnnbbn
knbbbnnbbuubn
kknnbbuusuuun
kknbuussuuubb
kknbuuuubbbnn
kkbbubbbbnnnb
knnnbnnnbbuun
.knnnnbbusubn
.knbbuubbbbn
..ocyyggccco
..ogggcccoon
..nnnnbbbnn
...kknbbbn
...knnbbn
....nnnn
`)

export const shin = piece(5, 2, `
....nbbbn
..nbbuubbn
.nnbuuuubb
.ogggggccco
.cyyyggccoco
.padeeddaoou
baddeeeedycs
usadeeeedgc
.upaeeedagc
.bpaeedagy
.bpaeddagc
.nupddpcgc
.nupapgycn
.nubugycbu
..nubocnus
..kknnbbu
..cgyyygc
..ogcccon
..nnnnbn
...nnnn
`)

export const knee = piece(5, 4, `
...gyeeyg
..yweeeddg
.gwedddday
.geddaapay
.cdapppggc
.ocggyygc
..noccbu
...nnbb
`)

export const boot = piece(5, 10, `
...nbbbbn
..nbuubbu
.nbbnnnbbc
.nnbbuygggc
.nbubcoapyggda
.kknbubpaeeeedp
.kknnnbbuupapaau
.bbbnnnnnnbuuubs
.occggcooocgggyg
.kkkknn..nnnnnnn
`)

// Weapons point up in bind pose. Both rotate about the hand, never scale.
export const maul = piece(16, 57, `
...............yyyg
..............gyhhyc
....yg........cyyygo........yg
..hyhyg.....ocggggggco.....gyhyg
.eyygcygccocgyaadddaggcoocgycgyyg
.wegcoyygggyydeeeeedyhggygyyocgeg
.wegcogccgggcpppppppcggccgggocgeg
.yygcoobbbccocggygggoccbubboocgyg
.yyyooubuncogyhhyyyhygcobuboocyyg
.yygoubuncohyccootcccyycoobbuocyg
.ggcobbnocygcokjqqjkocygcobbnocgc
.ggcobbnocygckjtxxqjkcygcobbnocgc
.ggcobbnocgycknjqqjkocygcobbnocgc
.cgcoobnnbcgyccojjccgygcobubnocgc
.ogccobbuubocgyyyyyygcobusbbnccgc
.ocgcoobbnnbboocggccoobbbubnocgco
..ogccggggyygcobnnnpcgyyyggggcgo
...cgygccccgycggggggcygccccgygc
....cc......cgyyyyyygc......cc
.............ocggggco
..............obbbbo
..............cgyyyc
..............ocggco
...............cuub
...............cuub
...............cusb
...............cusb
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
...............cuub
..............cgyyyg
..............ogggco
...............knbb
...............nubk
...............ubkn
...............bknb
...............knbu
...............nbuk
...............ubkn
...............bknb
...............knbu
...............nbuk
...............ubkn
...............bknb
...............knbu
...............nbuk
...............ubkn
...............bknb
...............knbu
...............nbuk
...............ubkn
...............bknb
...............knbu
...............nbuk
...............ubkn
..............ogggco
..............ghyyyg
..............ggccgc
...............ocoo
`)

export const blade = piece(10, 59, `
..........w
.........ww
.........wi
........wwis
........wxis
.......wwqis
.......wwqius
.......wxqtus
......wwxqtus
......wwxqtusi
......wxqqtusi
......wxqqtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjtusi
......wxtjsisi
......wxtittsi
......wxittusi
......wxtqtusi
......wxtqtusi
......wxqqtusi
......wxqxtusi
......wigqygsi
..y...wgyjyysi...yc
..ey..gygjcyyc..yyc
..yhyggccocccggyyg
...gyygcgyyygcgygc
...ccgcyyhqhygcgc
.....ccgyqxxggco
.......cggyggc
........occco
........ocgco
........nnnbb
........nbuub
........buukn
........uknbu
........nbbuk
........buknb
........knnbb
........nbuub
........buukn
........uknbu
........nbbuk
........buknb
........knnbb
........oyygo
.......gyhyygc
.......cgtqtgo
........cggoo
.........coc
`)
