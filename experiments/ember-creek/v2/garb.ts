// Indexed stamps drawn looking right. The outermost curls, folds and straps break
// the silhouette. A dot leaves the previous layer intact.
export const palette: Record<string, number> = {
  k:0x1d1926, h:0x2d2230, w:0x49303a, r:0x75433e, c:0xab633f, l:0xe09856,
  s:0x864040, m:0xb65c40, b:0xde854f, f:0xf5ac68, i:0xffd598,
  d:0x711e32, v:0xb42928, a:0xe74221, o:0xff7230, F:0xffae54,
  u:0x1a2a3a, t:0x1f4550, g:0x286565, j:0x398782, J:0x66a998, H:0xaac794,
  p:0x492c32, n:0x763e2e, e:0xa65933, z:0xd78441, G:0xf9ba54, X:0xffeb9e,
  D:0x313042, M:0x47455a, L:0x696274, S:0x958480,
};

// All heads pivot at column 8. The five turns share the same swept forelock,
// brass ear drop and notch behind the ear. The second eye disappears in profile.
const profile = [
  '.....kkk..kkk',
  '...kkwrwkkwrrck',
  '..kwrrwwwwrrwrlk',
  '.kwrwhrwwwrhhwcck',
  '.kwwhhwwhhwwhhwck',
  'khhhhwwkhhhkrwwk',
  '.khhwhkkhwkbsrhk',
  '.kwhhkwhhksbbffk',
  'khhhkkhhkmbbrrrk',
  'khhhmskhksbfikkk',
  '.khkbfmkmbbfbkhfk',
  '.khksbssmbbbmmbik',
  'khhwkGsmmbbfffrk',
  '.khkkXksmbbbssk',
  '..k..kksmmbbbfk',
  '.......kksssmk',
];
const threeQuarter = [
  '.....kkk..kkk',
  '...kkwrwkkrrwck',
  '..kwrrwwwwrwrcck',
  '.kwrwhrwwwhhwwrlk',
  '.kwhhwwhkhwwkhwck',
  'khhhwwkhhhkrwhhk',
  '.khwhhhwhksbrwfk',
  '.kwhhkhhkmbbbbfk',
  'khhhkkhkmrrrbbwk',
  'khkmskkmbikkbfkk',
  '.kkbfmsmbfkkbfkk',
  '.khssmsmbbmbbifk',
  'khhkGksmbbbffmbk',
  '.khkXksmbbbssbk',
  '..k..kksmmbbfk',
  '.......kksssk',
];
const front = [
  '.....kkk.kkk',
  '...kkrrwkwrcck',
  '..kwrwwrrwwrrlk',
  '.kwrwwhhwrhhwcck',
  '.kwhwhkwkhhwwhrk',
  'kwhhhwwhkhwwhhhk',
  '.khhkhhkmskwhhwk',
  '.khkkhmbbbskbkck',
  'khhkswwrbbwrrkhk',
  'khmsbikkbfikkbsk',
  '.kfbmbkkbfikkbfk',
  '.ksmsbmbbffbmbsk',
  '.khGsmbbbbbffsk',
  '..kXksmbssbbsk',
  '.....ksmbbbsk',
  '......kksskk',
];
const overShoulder = [
  '.....kkk..kkk',
  '...kkwrwkkwrcck',
  '..kwrrwwwwrrwrlk',
  '.krwwrhwwwrhhwcck',
  '.kwwwwwhhhwwhhwck',
  'khhhrwwkhhhwwhkk',
  '.khwwhkhwhhkhhwk',
  'khhwhkhwhhkhkkck',
  'khhhkhwhhkhkmbfk',
  '.kwhhkhhhkmsbbfk',
  '.khhkhhkhkbfsmfk',
  'khwhkhwhhkmsmbk',
  'khhkhhhkhkGsbk',
  '.kkhkhhhkkXmk',
  '...kkhhkkksk',
  '.....kkk',
];
const back = [
  '.....kkk.kkk',
  '...kkwrwkwrrck',
  '..kwrrwwwwrrrlk',
  '.krrwwhhwrhhwcck',
  '.kwhwrwwhhwwrhrk',
  'kwrhwwhkhhwwhwwk',
  '.kwhhhkhwwhhkhhk',
  '.khhwhhwhhkhhhwk',
  'khhhkhhwhhkhhhck',
  'khmkhhkhhwhhkhmk',
  '.kskhwhhkhhhkbfk',
  '.khwhkhhkhwhksk',
  'khhhkhhwhhhhkGk',
  '.kkhhkhhhkhhkXk',
  '...kkhhkkhhkk',
  '.....kk..kk',
];
export const heads = [back, overShoulder, profile, threeQuarter, front];
export const lids = [
  [], [], ['bfbb','bwwb'], ['fbbfbfk','wwbbfwk'], ['fbffbfbf','wwbbfwwb'],
];
export const lidX = [0, 0, 3, 1, -3];

// Collar folds overlap the chin and splay over both shoulder seams.
export const collar = [
  '..kkk........kk',
  '.koookkkkkkkkook',
  'kvvaaooFaaoooaak',
  'kdaaaavvaaaavvok',
  '.kvvvaaaaaavvdk',
  '..kddvvvaavddk',
  '.....kkdddkGk',
  '..........kXk',
];
export const nape = [
  '..kkk.......kk',
  '.kaookkkkkkkoak',
  'kvaoaaavvoFoaaak',
  'kdaavaaooaaavvak',
  '.kvvaaavvvvvdkGk',
  '..kddvvvddkk.kXk',
  '.....kkk',
];
export const knot = ['.kkk','kooak','kavdk','.kdk'];

// Coat fronts, side seam and back share the waist and the brass-edged vent.
export const sideCoat = [
  '...kkkkkkkk',
  '..ktgjjjjJHk',
  '.ktgggjjjjJJk',
  'ktgggnzjjjgJk',
  'ktgggpnezjjgJk',
  'kuttggpnezjgJk',
  '.ktggtgpnezggk',
  '.kutgggtpnezgk',
  '.kuttggggpnek',
  '..kuttggjjggk',
  '..ktgggggttjk',
  '..kpppnnnnppk',
  '.kneezzennGXk',
  '.kpppnnpppGzk',
  '.kutgggggtugk',
  'kuttgjgggtujJk',
  'kutgjjggtgkggk',
  'ktgggggttgktjk',
  'kgggtttnzGkGzk',
  'knnnezGkkk.kk',
  '.kkkkkk',
];
export const frontCoat = [
  '...kkkkkkkkkkk',
  '..kJgjjjjjjjJHk',
  '.kgnegjjtjjgneJk',
  'ktgnzgjjtjjgezgJk',
  'ktgnzgjjujJgenjJk',
  'ktgpnzggGgjznjgJk',
  '.kggpnzgujznjjgk',
  '.kgtgpnzzenggjjk',
  '.kutggpnezggggJk',
  '..ktgggnezzjjjk',
  '..ktggjtGkneggk',
  '..kpppppppppnzk',
  '.kneeeeGXGneeezk',
  '.kppnnnGzGnnnppk',
  '.ktggggtujjgggJk',
  '.ktgjjgtujggjjJk',
  'kutggggtutgjjjgJk',
  'ktgjjggukttgjjggk',
  'kgggttgukgggtggJk',
  'knezGzzk.kGzzznnk',
  '.kkkkkk...kkkkkk',
];
export const backCoat = [
  '...kkkkkkkkkkk',
  '..kgjjjjjjjjJHk',
  '.kgggggjjjjjjJJk',
  'ktjtggggjjgggjgJk',
  'ktgggtgggggggjgJk',
  'ktgggttggggtgjgJk',
  '.ktgggtgggggggJk',
  '.kutggtgggggggjk',
  '.kuttgggtgggggjk',
  '..kuttgggggtgjk',
  '..ktgggtugggggk',
  '..kpppppppppppk',
  '.kneeeeennneeezk',
  '.kppnnnppppnnpnk',
  '.ktggggtuggjggJk',
  '.kttgggtttggggJk',
  'kuttgjgtktgjjggJk',
  'ktgggggtktggjjggk',
  'kgggttggkgggtggjk',
  'knnnezGGkGGzzznek',
  '.kkkkkkk.kkkkkkk',
];

// Rolled blanket, domed flap and a pair of buckle straps.
export const pack = [
  '..kkkkkkk',
  '.kzGzenzGk',
  'kzeneznnek',
  'kenpnenpek',
  '.knennpnk',
  '..kkkkkkk',
  '.kezzeeenk',
  'knezneznnk',
  'knnepneepk',
  'knpppnnpnk',
  'kpnGXepnnk',
  'knnGnenpnk',
  'kpeennnpnk',
  '.knennppk',
  '.kppnnppk',
  '..kkkkkk',
];
export const rucksack = [
  '..kkkkkkkkkkkkk',
  '.kzGznzGGGzznGGk',
  'kzenepezzzeenenzk',
  'kenpnpeeeeeepnnek',
  '.knennnnnnnnnnnk',
  '..kkkkkkkkkkkkk',
  '.kezzzzeeezzzzzk',
  '.knezneeeeeeenzk',
  '.knenpneeeennpek',
  'knpnnpnppppnpnnnk',
  'knnGXGneeeenGXGnk',
  'kpnGnnennnenGnnpk',
  'kpnennpezzepnenpk',
  '.knnnnpennepnnnk',
  '.knpppnnnnnpppnk',
  '..kkkkkkkkkkkkk',
];

// Limb brushes, from outside to inside. Knees and cuffs have their own folds.
export const thigh = ['..kkk..','.kDMMMk','kDMMMLk','kDMMMLk','kDMMMLk','.kDMMk','..kkk'];
export const knee = ['.kMMLLk','kDMLLSk','kDMMMLk','kDDMMk','.kMMk'];
export const shin = ['.kkk','kDMMk','kDMMLk','kDMMLk','kDMMk','.kkk'];
export const bootTop = ['.kkkkk','kneezGk','kzennek','kppnnnk','kpnneek','.kkkkk'];
export const boot = [
  '.kpnnek',
  '.kneGzk',
  '.kpnneekk',
  '.knneeezzk',
  'kppnnnnnek',
  'knnpppnnnk',
  '.kkkkkkkk',
];
export const toeOff = [
  '.kpnnek',
  'kpnGzek',
  'kpnnnek',
  'kppneezk',
  '.kppneezk',
  '..kkpnnek',
  '....kppnk',
  '.....kkk',
];
export const heelStrike = [
  '.kpnnek',
  '.kneGzk',
  '.kpnnekezk',
  '.knneeeezk',
  'kppnnnnnpk',
  'knnpppkkk',
  '.kkkkk',
];
export const toe = ['.kpnnek','.kneGzk','.knnnek','kneeeezk','knneeeek','kpnnpnnk','.kkkkkk'];
export const heel = ['.kpnnek','.kneezk','.knnpek','.knpnnk','kpnnnnnk','kpppnnnk','.kkkkkk'];
export const sleeve = ['..kkk','.kgjJHk','ktgjjJk','ktgjjjk','kttgjgk','.ktggk','..kkk'];
export const forearm = ['.kkk','ktgjjk','ktggJk','kttggk','.ktgk','..kk'];
export const cuff = ['.kkk','knzzGk','kneeek','kppnk','.kkk'];
export const fingers = ['.kkk','ksbfk','kmbbk','ksmk','.kk'];
export const resting = ['.kkk','kmbbfk','ksmbbfk','.ksmmk','..kkk'];
export const grasp = ['.kkk','kbffk','kmbbk','ksmbk','.ksk'];
export const torch = ['.kkkkk','kGzzzGk','kzenezk','knnneek','kGzGGXk','.knzek','..kek'];
