const visitors = [
  [15, 438, 1.3, '#f77b50'], [34, 425, .8, '#17516b'], [78, 439, 1, '#fff0bd'],
  [150, 427, .7, '#117e8a'], [162, 426, .55, '#e55c40'], [182, 437, .8, '#ffe05c'],
  [255, 414, .52, '#fff5cf'], [267, 415, .6, '#d95330'], [280, 414, .5, '#117e8a'],
  [385, 431, .8, '#d74b34'], [399, 429, .55, '#1f7684'], [415, 424, .75, '#fff7ce'],
  [472, 441, .9, '#1a5774'], [495, 441, .7, '#ed613f'], [599, 427, .67, '#ffca40'],
  [620, 436, .84, '#156a7a'], [657, 417, .48, '#f0603d'], [683, 436, .93, '#ff7943'],
  [706, 434, .7, '#245874'], [785, 424, .8, '#114662'],
].map(([x,y,size,shirt]) => `<use href="#kt-visitor" transform="translate(${x} ${y}) scale(${size})" color="${shirt}"/>`).join('');

export const coast = `<defs>
  <linearGradient id="kt-sky" x2="0" y2="1">
    <stop stop-color="#43b8d2"/><stop offset=".45" stop-color="#75dfe0"/>
    <stop offset=".86" stop-color="#a9e8d7"/><stop offset="1" stop-color="#ffe9ae"/>
  </linearGradient>
  <linearGradient id="kt-sea" x2="0" y2="1">
    <stop stop-color="#278fae"/><stop offset=".58" stop-color="#34bec4"/><stop offset="1" stop-color="#a5ece0"/>
  </linearGradient>
  <linearGradient id="kt-sand" x2=".1" y2="1">
    <stop stop-color="#fbde98"/><stop offset="1" stop-color="#eea25c"/>
  </linearGradient>
  <radialGradient id="kt-sun"><stop stop-color="#fffac8"/><stop offset="1" stop-color="#fff4ba" stop-opacity="0"/></radialGradient>
  <pattern id="kt-grid" x="28" y="78" width="24" height="24" patternUnits="userSpaceOnUse">
    <circle cx="12" cy="12" r="1.35" fill="#12526d" opacity=".4"/>
  </pattern>
  <path id="kt-gull" d="M-13 -4 Q-4 -5 0 0 Q6 -7 15 -6 Q5 -3 0 3 Q-5 -2 -13 -4"/>
  <g id="kt-cloud" fill="#fff8db">
    <path d="M-90 0 Q-84 -6 -60 -7 Q-51 -22 -30 -14 Q-13 -44 10 -31 Q21 -25 23 -13 Q45 -24 53 -9 Q74 -11 92 0Z"/>
    <path d="M-92 5h50l-24 3h-42zm83 1h60l-23 3h-49z" opacity=".7"/>
  </g>
  <g id="kt-tent" stroke="#784d3b" stroke-width="1.2" stroke-linejoin="round">
    <path d="M0 -37V-53"/><path d="M1 -53Q9 -55 19 -50L1 -46" fill="currentColor" stroke="none"/>
    <path d="M-28 -17L-31 0H31L28 -17" fill="#ffedba"/>
    <path d="M-28 -17L-31 0H-20L-17 -17M-8 -17L-11 0H11L7 -17M18 -17L21 0H31L28 -17" fill="currentColor" stroke="none"/>
    <path d="M-8 0L0 -18L9 0Z" fill="#14304b"/>
    <path d="M-34 -16Q-14 -24 0 -40Q14 -24 34 -16Z" fill="#fff6d7"/>
    <path d="M-34 -16Q-14 -24 0 -40Q-6 -26 -20 -16M-7 -16L0 -40L7 -16M20 -16Q6 -26 0 -40Q14 -24 34 -16" fill="currentColor" stroke="none"/>
    <path d="M-34 -16H34Q28 -7 21 -16Q14 -7 7 -16Q0 -7 -7 -16Q-13 -7 -20 -16Q-27 -7 -34 -16" fill="#fff2bf"/>
  </g>
  <g id="kt-visitor">
    <ellipse rx="9" ry="1.5" cx="-4" fill="#993d30" opacity=".35"/>
    <path d="M-2 0L-1 -9M3 0L2 -8M-4 -10L-5 -15M3 -11L7 -17" stroke="#143c52" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-4 -6L-3 -13Q0 -16 3 -13L5 -6Z" fill="currentColor"/>
    <circle cy="-17" r="3.8" fill="#153850"/><path d="M-4 -17L4 -19" stroke="#ffb656" stroke-width="1.5"/>
  </g>
  <g id="kt-boat"><path d="M-14 0H14L8 4H-8Z" fill="#185576"/><path d="M0 -31V-2H-12ZM2 -24L12 -3H2Z" fill="#fff8d9"/><path d="M-14 7H14" stroke="#dcfcde"/></g>
  <g id="kt-smallkite"><path d="M0 0L-11 8L0 24L11 8Z" fill="currentColor"/><path d="M0 0L-11 8H0V24L11 8H0" fill="#fff8d9"/><path d="M0 24C12 35 -11 37 -1 53" fill="none" stroke="currentColor" stroke-width="1.6"/></g>
</defs>
<rect width="800" height="560" fill="#14304b"/>
<rect width="800" height="337" fill="url(#kt-sky)"/>
<circle cx="634" cy="283" r="143" fill="url(#kt-sun)" opacity=".65"/>
<circle cx="634" cy="283" r="47" fill="#fff4b1" opacity=".86"/>
<g opacity=".53">
  <use href="#kt-cloud" transform="translate(24 141) scale(1.5 .95)"/>
  <use href="#kt-cloud" transform="translate(315 81) scale(.88 .55)"/>
  <use href="#kt-cloud" transform="translate(714 125) scale(1.4 .93)"/>
  <use href="#kt-cloud" transform="translate(526 156) scale(.6 .45)"/>
  <use href="#kt-cloud" transform="translate(287 244) scale(1.16 .67)"/>
  <use href="#kt-cloud" transform="translate(57 296) scale(1.5 .8)"/>
  <use href="#kt-cloud" transform="translate(606 295) scale(1.35 .53)"/>
</g>
<g fill="none" stroke="#fffae4" stroke-linecap="round" opacity=".58">
  <path d="M126 119Q189 125 270 103M250 98l30 -9M350 134Q480 111 497 79M335 140L365 136M492 224Q530 226 578 204M150 275Q171 277 192 275"/>
  <path d="M17 152Q70 155 100 151M569 143L599 139M288 262L328 258M702 136L776 128" stroke-width="3"/>
</g>
<g fill="#20617b" opacity=".65">
  <use href="#kt-gull" transform="translate(572 106) rotate(-10) scale(.8)"/>
  <use href="#kt-gull" transform="translate(601 118) scale(.6)"/>
  <use href="#kt-gull" transform="translate(229 283) rotate(16) scale(.68)"/>
  <use href="#kt-gull" transform="translate(251 267) scale(.85)"/>
  <use href="#kt-gull" transform="translate(205 270) scale(.43)"/>
</g>
<path d="M0 303Q43 295 82 314L101 310L154 327L194 321L223 328L250 323L310 334H0ZM416 335L469 325L484 327L513 316L542 322L554 319L596 332L640 330L660 335Z" fill="#61b3b1"/>
<path d="M0 317L51 311L68 328L79 324L99 328L137 333H0M664 336L707 310L734 315L781 289L800 298V336" fill="#428ca2"/>
<rect y="333" width="800" height="82" fill="url(#kt-sea)"/>
<path d="M0 334H800M153 355H221M193 371H281M221 348H319M429 370H457M488 363H555M649 355H705M336 350H382M705 374H777M38 371H66" fill="none" stroke="#d8ffe7" stroke-width="1.5" opacity=".68"/>
<path d="M567 335H694L645 339H599L627 342H668L616 345H585L643 349L659 350H595L635 354L656 355H608M587 362L656 361L625 365L657 368H603Z" fill="#fff2ad" opacity=".82"/>
<use href="#kt-boat" transform="translate(152 350) scale(.75)"/>
<use href="#kt-boat" transform="translate(352 343) scale(.57)"/>
<use href="#kt-boat" transform="translate(562 351) scale(.77)"/>
<path d="M0 366Q81 363 176 380T393 390Q511 390 591 382T800 377V463H0Z" fill="url(#kt-sand)"/>
<path d="M0 363Q80 360 176 377T393 387Q511 387 591 379T800 374" fill="none" stroke="#fff5d7" stroke-width="6"/>
<g fill="none" stroke="#e2ffff" stroke-width="2" stroke-linecap="round">
  <path d="M0 353Q58 351 101 359T174 368M266 373Q321 382 391 376M455 381Q544 377 587 372M652 365Q741 360 800 365"/>
</g>
<use href="#kt-smallkite" transform="translate(16 269) rotate(-15) scale(.82)" color="#d86944"/>
<use href="#kt-smallkite" transform="translate(784 122) rotate(21) scale(.9)" color="#ec9146"/>
<use href="#kt-smallkite" transform="translate(232 310) rotate(18) scale(.5)" color="#447ea6"/>
<g fill="#b96946" opacity=".55"><ellipse cx="107" cy="429" rx="57" ry="4"/><ellipse cx="204" cy="421" rx="38" ry="2"/><ellipse cx="555" cy="435" rx="64" ry="4"/><ellipse cx="738" cy="425" rx="53" ry="4"/></g>
<use href="#kt-tent" transform="translate(214 420) scale(.63)" color="#1da7ae"/>
<use href="#kt-tent" transform="translate(106 428) scale(1.02)" color="#f66542"/>
<use href="#kt-tent" transform="translate(441 420) scale(.57)" color="#2186a4"/>
<use href="#kt-tent" transform="translate(745 425) scale(.88)" color="#269db1"/>
<use href="#kt-tent" transform="translate(563 435) scale(1.03)" color="#f56644"/>
${visitors}
<g fill="#cc7f4b"><path d="M175 447l35 -2 -14 4h-38zM252 428h42l-8 2h-41zM377 443h27l-7 3h-32zM506 448l47 -2 -19 4h-38zM717 442h51l-31 4z"/></g>
<path d="M0 412Q61 431 64 458L0 466ZM800 406Q749 412 727 458L800 466Z" fill="#216479"/>
<path d="M0 424Q14 422 32 445Q20 421 22 417Q45 431 53 451Q51 431 61 427L74 457L0 466ZM800 421L782 433L783 413L760 442L759 430L723 458L800 466Z" fill="#123b59"/>
<path d="M0 445Q86 459 211 452T457 452Q623 466 800 442V560H0Z" fill="#14304b"/>
<path d="M0 445Q86 459 211 452T457 452Q623 466 800 442" fill="none" stroke="#fff4ce" stroke-width="3"/>
<rect x="40" y="90" width="720" height="288" rx="2" stroke="#1e607a" stroke-width="1.4" stroke-dasharray="4 8" fill="none" opacity=".55"/>
<rect x="38" y="88" width="724" height="292" fill="url(#kt-grid)"/>
<path d="M40 105V90H55M745 90H760V105M40 363V378H55M745 378H760V363" stroke="#fff5cf" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
