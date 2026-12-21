const foam = Array.from({ length: 27 }, (_, n) => `q8 ${n % 2 ? 4 : -4} 15 0t15 0`).join('');
const sky = `
<path fill="url(#wr2-sky)" d="M0 0H800V60H0Z"/>
<circle cx="137" cy="41" r="30" fill="#fff1bc" opacity=".5"/><circle cx="137" cy="41" r="21" fill="#ffffdd"/>
<path fill="#fff7d3" d="M0 21Q21 17 29 23Q43 0 64 24Q76 18 88 30H0ZM189 37Q199 26 212 29Q233 11 245 30Q259 26 269 37ZM382 19Q397 10 408 15Q425 -5 450 14Q466 12 478 22Z"/>
<path d="M0 52L28 39L53 43L81 54ZM363 55L406 45L424 48L456 33L498 45L553 28L586 38L638 19L730 55Z" fill="#4fa9af"/>
<path d="M0 31L19 43L31 39L72 54H0ZM455 56L526 42L541 46L602 19L628 56Z" fill="#267586"/>
<path d="M173 17q5 -2 9 3q3 -7 11 -6m-2 12q4 -2 7 1q2 -4 7 -4M366 29q4 -2 7 2q3 -5 9 -4" stroke="#387389" stroke-width="2" fill="none" stroke-linecap="round"/>
<rect y="54" width="800" height="506" fill="url(#wr2-sea)"/>
<path d="M108 56L0 195V362L140 56ZM158 56L55 408L195 56ZM266 56L200 513L314 56ZM431 56L494 409L475 56ZM501 56L673 430L533 56Z" fill="#9effe9" opacity=".12"/>
<path d="M0 55${foam}V51H0Z" fill="#e7fff8"/>
<path d="M0 59${foam}" stroke="#9effe4" stroke-width="3" fill="none"/>
<path d="M61 64h58m9 0h38m38 7h34m-107 -1h-21m74 -7h36m136 5h41m26 -3h36m78 -1h51" stroke="#c0fff4" stroke-width="3" opacity=".68" stroke-linecap="round"/>
<g fill="#075167" opacity=".7"><use href="#wr2-fish" transform="translate(38 127) rotate(12)"/><use href="#wr2-fish" transform="translate(62 112) scale(.65)"/><use href="#wr2-fish" transform="translate(18 100) scale(.5)"/><use href="#wr2-fish" transform="translate(547 157) scale(-.7 .7)"/><use href="#wr2-fish" transform="translate(577 140) scale(-.44 .44)"/></g>
<g transform="translate(520 32)"><path d="M-25 -3L-19 3M-25 -3L-31 3M-25 -3V10" stroke="#095268" stroke-width="2.6" stroke-linecap="round" fill="none"/><text x="-12" y="8" fill="#073448" stroke="#e3ffee" paint-order="stroke" stroke-width="3" font-size="16">水面</text></g>`;

const kelp = `<path d="M0 0Q-2 -36 -21 -56Q-2 -51 2 -32Q3 -70 -5 -104Q18 -69 9 -36Q27 -68 36 -66Q18 -45 10 0ZM-9 0Q-14 -24 -31 -36Q-10 -31 -2 0Z"/>`;
const coral = `<path d="M0 0Q-9 -19 -4 -33T-2 -63M-6 -19Q-27 -28 -25 -47M-25 -39L-37 -50M-4 -32Q17 -33 15 -53M1 -44L-12 -56M-4 -11Q14 -11 23 -31M21 -27L32 -32" stroke-width="7" fill="none" stroke-linecap="round"/>`;
const depths = `
<g opacity=".48" fill="#063248">
  <path d="M-5 201L12 215L44 314L66 330L111 431L226 489L0 551ZM636 167L570 244L549 341L479 422L353 525H690Z"/>
  <g transform="translate(306 369) rotate(-14)">
    <path d="M-252 -84L-153 -26L189 -47L269 -88L237 16L152 87H-196Z"/>
    <path d="M-117 6V-217M-177 -166H-54M64 8V-265M-39 -204H154" fill="none" stroke="#053047" stroke-width="9"/>
    <path d="M-252 -84L-118 -212L63 -263L270 -88M-118 -211L-36 -23L64 -254L164 -39M-178 -166L-132 -18" fill="none" stroke="#07364b" stroke-width="2"/>
    <path d="M-33 -201Q5 -169 -20 -130L12 -161L23 -145L39 -177L53 -158L57 -201ZM71 -200L80 -142L106 -164L121 -138L150 -199ZM-106 -160L-83 -120L-76 -136L-57 -118L-55 -160Z"/>
  </g>
</g>
<g fill="#082539"><path d="M0 302Q39 353 68 454L102 492L247 515Q363 482 492 503L545 460L593 357L669 306V560H0Z"/>
  <g transform="translate(47 443) rotate(-10) scale(1.32)">${kelp}</g><g transform="translate(578 398) rotate(13) scale(-1.2 1.2)">${kelp}</g>
</g>
<path d="M0 474Q102 501 143 490Q258 470 344 495Q415 474 512 484L680 437V560H0Z" fill="#164459"/>
<path d="M0 487Q90 495 155 508Q381 485 461 501L624 469V560H0Z" fill="#0b3044"/>
<path d="M0 484L58 470L111 508L249 528L454 517L565 495L660 473V560H0Z" fill="#051d30"/>
<g transform="translate(47 481) rotate(-14)" stroke="#d35755">${coral}</g>
<g transform="translate(568 486) rotate(9) scale(.9)" stroke="#f58063">${coral}</g>
<g transform="translate(24 533) scale(.89)" fill="#0d898a">${kelp}</g>
<g transform="translate(579 525) rotate(13) scale(-.84 .84)" fill="#16a697">${kelp}</g>
<g transform="translate(99 563) rotate(19) scale(-.62 .62)" fill="#176874">${kelp}</g>
<g transform="translate(512 554) rotate(-27) scale(.46)" fill="#1f8b8e">${kelp}</g>
<path d="M0 520L35 510L97 544L138 560H0ZM535 560L566 509L603 499L646 560Z" fill="#061629"/>`;

const motes = Array.from({ length: 82 }, (_, n) => `<circle cx="${(n * 71 + 19) % 592}" cy="${72 + n * 137 % 429}" r="${n % 5 === 0 ? 1.8 : 1}"/>`).join('');
const bubbles = [[56, 225], [563, 284], [23, 358], [508, 117], [183, 324], [391, 421]].map(([x, y]) => `
<g transform="translate(${x} ${y})" opacity=".62"><g class="wr2-drift"><use href="#wr2-bubble"/><use href="#wr2-bubble" transform="translate(10 -14) scale(.6)"/><use href="#wr2-bubble" transform="translate(4 -24) scale(.36)"/></g></g>`).join('');

const beam = `
<path fill="#061c2d" d="M-24 -5L349 -5L376 -2L456 -5L449 0L461 5L230 8L40 5L-21 8L-14 3Z"/>
<path d="M-17 -2L365 -3L435 -1L227 3L-11 2Z" fill="#315767"/>
<path d="M-7 -4H107M144 -4H213M251 -4H317M326 -4H427" fill="none" stroke="#6b9591" stroke-width="1.6"/>`;
const beams = [165, 275, 385, 495].map((y, i) => `<g transform="translate(90 ${y})" opacity="${i === 3 ? .68 : .83}">${beam}</g>`).join('');
const studs = Array.from({ length: 25 }, (_, i) => `
<g transform="translate(${90 + i % 5 * 110} ${55 + Math.floor(i / 5) * 110})">
  <circle r="7" fill="#062338" stroke="#378894" stroke-width="2"/>
  <circle r="3.5" fill="#95e3d9"/><circle cy="-1" r="1.8" fill="#e4fff6"/>
</g>`).join('');

export const sea = `${sky}${depths}<g fill="#aefdf1" opacity=".42">${motes}</g>${bubbles}${beams}${studs}`;
