// Indexed stamps, facing right. Dots let lower layers show through.
export const palette: Record<string, number> = {
  k: 0x20182b, h: 0x302337, w: 0x503344, r: 0x825049, c: 0xbb754d,
  s: 0x874145, m: 0xbb5c40, b: 0xe4814e, l: 0xffb66c, f: 0xffdc99, i: 0xfff6cf,
  d: 0x781f3d, v: 0xc02432, a: 0xff4325, o: 0xff7935,
  u: 0x18314a, t: 0x115462, g: 0x0b908b, j: 0x35c6aa,
  p: 0x4c3041, n: 0x774037, e: 0xb36037, z: 0xe99646, G: 0xffcc52, X: 0xfff3a5,
  D: 0x383246, M: 0x555064, L: 0x898080,
};

export const head = [
  '.......kkk...kk',
  '....kkkwwrkkkwck',
  '..kkhwwrwwhrwwcck',
  '.khwwwwhhhwwwhrcclk',
  '.kwhrwhkkhhwhhwwrrk',
  '..khhkkwhhkkhhkwhrk',
  '.kwhkhhhkksskkbkhk',
  'khhhkkhksmmbblbbk',
  'khhkkhkskkkbllkkk',
  '.khsmkmbbblbllbbk',
  '.khblkmbikkblbikk',
  '.kksmkmbkkkblbkkk',
  'khkGksmmmbbblbllbk',
  '.khXksmmbbbsmmmbk',
  '..kkkkssmmbbbbsk',
  '......kkksssmkk',
];

export const blink = [
  'mbbbblbb',
  'kkkblbkk',
];

export const wrap = [
  '...kkkkk',
  '.kkvoaaavkkk.kk',
  'kvaaovvaaaaaaok',
  'kdaaaaoooffooak',
  '.kvvaaaaaaavvk',
  '..kddvvvvvdkGk',
  '.....kkkkkkkXk',
];

export const tail = [
  'kkk',
  '.kok....kkkk',
  '.kaokkkkoooakk',
  '..kaooooaaaavakk',
  '..kvaaaavvvaaaavk',
  '.kdvavvvddkdvaavvk',
  'kdddvkkk..kkvaaaak',
  'kkkkk......kddvvk',
  '............kkkdkk',
];

export const pack = [
  '..kkkkkk',
  '.kzeenznk',
  'keznzeenk',
  'keknnenpk',
  '.kkkkkkkk',
  'knzeeezk',
  'kneeeenk',
  'kpknnepk',
  'kpkGXepk',
  '.knGnepk',
  '.kpnnnpk',
  '..kkkkk',
];

export const coat = [
  '..kkkkkkkkkk',
  '.kuuggtttgttkk',
  'kttnjgggtgggjk',
  'ktgnezgjjggjgk',
  'ktgknzzgggggtjk',
  'ktgtknezzggggtk',
  'kttgtuknezgggtk',
  '.kuttgtukneztk',
  '.kukkkkkkkkkkk',
  '.knneennnGXenk',
  '.kukkkkkkGGkkk',
  'kuttgggtuggjgk',
  'ktggjgggtugtgjk',
  'kggjgggttukgggk',
  '.kkkkkkkkk.kkk',
];

export const arm = [
  '...kkk',
  '..kgjjgk',
  '.ktgggtk',
  '.kgggtk',
  '.ktggtk',
  'kGgguk',
  'kzGGk',
  'kmbbk',
  'ksmbk',
  '.kssk',
  '..kk',
];

export const armBack = [
  '......kkk',
  '.....kgjjgk',
  '....ktgggtk',
  '...ktgggtk',
  '..ktggtkk',
  '.kGgtuk',
  'kmbGGk',
  'ksmbk',
  '.kssk',
  '..kk',
];

export const armFront = [
  '..kkk',
  '.kgjjgk',
  '.ktgggk',
  '.ktgggk',
  '.ktggtk',
  '..kgtuGkk',
  '..ktGGmblk',
  '...kzGmmbk',
  '....kkssk',
  '......kk',
];

export const farArm = [
  '........kkk',
  '.......kbllk',
  '.......kmbbk',
  '......kkbbmk',
  '.....kgGksk',
  '.kkkkgtGkk',
  'kgjjgjtGk',
  'kggggguk',
  'ktgggtk',
  '.kuttk',
  '..kkk',
];

export const torch = [
  '.....kGGGk',
  '....kGooozk',
  '....kzoaazk',
  '....knnzek',
  '....kGGXGk',
  '....kkzGk',
  '.....kzk',
  '.....kzk',
  '.....kzk',
  '....kek',
  '....kek',
  '....kzk',
  '....kek',
  '....kek',
  '...kzk',
  '...kek',
  '...kek',
  '...kek',
  '...kek',
  '..kek',
  '..kek',
  '..kGk',
  '...k',
];

export const hip = [
  '..kkkkkkkkk',
  '.kDDDMMMMDDk',
  '..kDDMMMMDk',
  '...kDDMMDk',
  '....kkkkk',
];

export const leg = [
  'kDMLMk',
  'kDMMDk',
  'kDMMDk',
  'kDDMDk',
  'kDDMDk',
  'kDDMDk',
];

export const farLeg = [
  'kDMMMk',
  'kDMDDk',
  'kDDMDk',
  'kDuDDk',
  'kDuDDk',
  'kDuDDk',
];

export const boot = [
  'knezGk',
  'kzGenk',
  'knnzek',
  'kneGnk',
  'knnbezek',
  'kppnnnek',
  'kkkkkkkk',
];

export const farBoot = [
  'knnezk',
  'kezpnk',
  'kpnnek',
  'kpnenk',
  'kpnnneek',
  'khpppnnk',
  'kkkkkkkk',
];

export const lift = [
  '...knezGk',
  '..kzGenk',
  '.knnzek',
  'knezmk',
  'knnebek',
  '.kpnnek',
  '..kpppk',
  '....kk',
];

export const farLift = [
  '...knnezk',
  '..kezpnk',
  '.kpnnek',
  'kpnenk',
  'kpnnnek',
  '.khppnk',
  '..khhhk',
  '....kk',
];
