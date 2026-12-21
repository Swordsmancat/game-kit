// Irregular ice veins, small inclusions and light shafts sit below the grid.
const inclusions = Array.from({ length: 40 }, (_, i) => {
  const x = 32 + (131 * i + 53) % 467;
  const y = 45 + (i * i * 7 + i * 41) % 460;
  return i % 6 === 0
    ? `<use href="#pn-glint" x="${x}" y="${y}" class="pn-spark" style="animation-delay:-${i * .15}s"/>`
    : `<g transform="translate(${x} ${y})" fill="none" stroke="white" opacity=".46"><circle r="${i % 3 + 1}"/><circle cx="4" cy="-4" r="1"/></g>`;
}).join('');

const stars = Array.from({ length: 60 }, (_, i) => {
  const x = 10 + (239 * i) % 780;
  const y = i % 3 ? 5 + (i * 11) % 23 : 538 + i % 19;
  return i % 7 ? `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.6}" opacity=".68"/>`
    : `<use href="#pn-glint" x="${x}" y="${y}"/>`;
}).join('');

export const landscape = `<rect width="800" height="560" fill="url(#pn-sky)"/>
  <g class="pn-curtain" fill="url(#pn-ribbon)">
    <path d="M-80 -120H910V80C746 114 739 -15 628 49S401 -5 274 13S90 66 -80 35Z"/>
    <path d="M-80 -100H910V-20C687 160 621 -43 514 55S211 -49 -80 72Z" opacity=".62"/>
  </g>
  <g fill="white">${stars}</g>
  <path d="M510 146L570 56L609 95L690 43L732 72L787 31L814 68V167Z" fill="#34698b"/>
  <path d="M532 108L570 56L608 95L579 79L578 84L568 70L558 83L555 80ZM633 81L690 43L732 72L694 57L683 64L677 61ZM737 69L787 31L810 52L788 44L776 58L769 54Z" fill="#96ddec"/>
  <path d="M511 96Q588 115 636 87T802 89V135H516Z" fill="#26627a"/>
  <path d="M514 103Q600 77 717 94L800 85V175H514Z" fill="#163b58"/>
  <use href="#pn-pine" transform="translate(542 105) scale(.8)"/><use href="#pn-pine" transform="translate(566 103) scale(.52)"/>
  <use href="#pn-pine" transform="translate(767 105) scale(.77)"/><use href="#pn-pine" transform="translate(788 104) scale(1.07)"/>
  <path d="M0 518Q102 481 248 506T580 522T802 492V560H0Z" fill="#236386"/>
  <path d="M0 530Q268 501 495 532T802 511V560H0Z" fill="#367b9e"/>
  <g fill="none" stroke="#83dcde" stroke-width="2" opacity=".6"><path d="M0 544H134L157 549H232M367 547H466L503 557M737 552L797 533"/></g>
  <use href="#pn-pine" transform="translate(787 550) scale(1.42)"/><use href="#pn-pine" transform="translate(755 558) scale(.9)"/>
  <use href="#pn-pine" transform="translate(13 551) scale(1.38)"/>
  <rect x="14" y="30" width="510" height="510" rx="28" fill="#123657" stroke="#112645" stroke-width="6"/>
  <rect x="14" y="26" width="510" height="508" rx="28" fill="url(#pn-snow)" stroke="#81dfec" stroke-width="3"/>
  <rect x="22" y="33" width="494" height="494" rx="21" fill="#358cae"/>
  <g clip-path="url(#pn-lake)">
    <rect x="24" y="35" width="490" height="490" fill="url(#pn-ice)"/>
    <path d="M24 220L374 35H212L24 143ZM24 243L422 35H393L24 230ZM24 447L514 192V99L24 382ZM173 525L514 332V310L121 525ZM231 525L514 358V343L207 525Z" fill="white" opacity=".12"/>
    <path d="M23 109L54 119L62 137L85 140M55 119L74 110L87 74M24 430L68 431L80 423L118 444L140 439M118 444L124 463M318 529L344 494L336 476L350 450M345 494L369 489L406 461M515 157L470 187L463 202L424 223M470 187L449 174L429 183L399 171M190 27L211 66L205 76L218 100" fill="none" stroke="#f1fcff" stroke-width="2" opacity=".42"/>
    <rect x="24" y="35" width="490" height="490" fill="url(#pn-tile)"/>
    ${inclusions}
    <rect x="24" y="35" width="490" height="490" rx="19" fill="none" stroke="#215577" stroke-width="10" opacity=".17"/>
  </g>
  <path d="M29 36Q44 30 66 32T121 32M348 32Q388 29 403 33T467 31M35 526Q47 521 72 527T150 526M375 529L431 525Q471 531 503 525" stroke="white" fill="none" stroke-width="6" stroke-linecap="round"/>
  <g fill="#f1fcff"><ellipse cx="21" cy="211" rx="6" ry="31"/><ellipse cx="518" cy="386" rx="6" ry="35"/><ellipse cx="241" cy="32" rx="34" ry="6"/></g>`;
