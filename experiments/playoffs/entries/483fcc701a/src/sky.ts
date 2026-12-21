// The inner wing, sail and scale patterns sit behind the playable star tracks.
const emblems = [
  `<g id="wd-wing">
    <path fill="url(#wd-silk)" d="M400 199Q241 42 91 86Q53 202 102 270Q124 297 171 291Q111 303 88 355Q94 431 183 457Q249 475 335 410Q388 369 400 298Z"/>
    <g fill="none" stroke="#dce6ff" stroke-width="1.65">
      <path d="M389 200Q245 70 107 99Q85 162 96 222Q109 270 178 278C113 238 149 184 190 204S219 267 264 264Q327 275 373 241M386 203Q223 105 125 114Q155 176 274 210Q349 230 386 203Z"/>
      <path d="M355 292Q216 260 142 324C106 359 140 412 178 398C228 378 192 333 171 355Q162 364 175 371M137 407Q236 493 360 356Q273 421 202 405Q281 382 302 322Q312 300 355 292M341 282Q256 288 225 340Q270 341 341 282Z"/>
      <path d="M391 195Q377 94 300 94C260 95 275 137 302 116M390 188Q388 129 347 111" stroke="#f6cbd5" stroke-width="3"/>
    </g>
    <path fill="#e0b4f7" d="M120 135Q157 191 237 208C218 170 151 132 120 135M316 365Q201 471 155 412Q212 442 316 365M206 298Q139 313 117 352Q152 331 206 298"/>
    <g fill="#ffdb77"><circle cx="114" cy="183" r="7"/><circle cx="116" cy="203" r="4"/><circle cx="172" cy="367" r="5"/><circle cx="297" cy="115" r="6"/></g>
  </g><use href="#wd-wing" transform="translate(800 0) scale(-1 1)"/>
  <path fill="#e0b4f7" d="M400 178C377 241 369 265 400 383C431 265 423 241 400 178"/>`,
  `<path fill="url(#wd-silk)" d="M96 270Q315 177 398 80L389 274ZM415 110Q620 171 714 277L410 267ZM88 346Q429 371 730 343Q667 441 621 451H201Q111 429 88 346Z"/>
   <g fill="none" stroke="#eacfff" stroke-width="3">
    <path d="M400 80V354M394 121Q281 230 147 254Q273 167 394 121M430 126Q594 224 672 250Q567 229 430 126M316 269V350M486 269V350M115 371Q407 406 699 364M155 404Q349 441 648 400"/>
    <path d="M75 450Q134 413 211 451T347 451T515 451T643 451T765 451M153 470Q212 445 289 467T437 465T598 464"/>
    <circle cx="400" cy="223" r="51"/><circle cx="400" cy="223" r="40"/>
   </g><path d="M400 154L412 209L468 223L412 235L400 290L388 235L332 223L388 209Z" fill="#ffdb77"/>`,
  `<path fill="url(#wd-silk)" d="M81 270Q133 197 287 169Q354 90 436 86Q408 108 483 166Q556 184 597 242Q673 179 717 78Q703 264 719 462Q644 321 599 292Q521 386 396 455L290 373Q148 361 81 270"/>
   <g fill="none" stroke="#d8dbff" stroke-width="2">
    <path d="M242 183Q316 261 242 353M270 179Q345 253 271 352M325 188Q381 217 325 248Q381 281 325 316Q349 331 335 357M390 166Q446 198 390 230Q446 261 390 293Q446 325 390 357M455 188Q511 221 455 251Q511 283 455 315M520 208Q563 241 520 270Q563 298 520 327"/>
    <path d="M583 270Q689 233 695 154Q703 277 583 270Q674 281 703 377Q654 304 583 270M321 371L397 391L473 371M340 155L400 119L460 155M135 286Q164 309 191 291"/>
    <circle cx="196" cy="240" r="22"/><circle cx="145" cy="156" r="10"/><circle cx="174" cy="112" r="19"/><circle cx="105" cy="190" r="5"/>
   </g><circle fill="#ffdb77" cx="196" cy="240" r="12"/>`,
];

// Compact paths for a fixed scattering of distant stars. Keep them smaller than the needles.
const dust = (() => {
  let seed = 321;
  const layers = ['', '', ''];
  for (let i = 0; i < 320; i++) {
    seed = (seed * 16807) % 2147483647;
    const x = seed % 800;
    seed = (seed * 16807) % 2147483647;
    layers[i % 3] += `M${x} ${seed % 456 + 57}h.1`;
  }
  return layers.map((d, i) => `<path d="${d}" stroke="#c9dfff" stroke-linecap="round" opacity="${0.36 + i * 0.13}" stroke-width="${1 + i * 0.5}"/>`).join('');
})();

const backdrop = `<defs>
  <radialGradient id="wd-night" cy="51%" r="69%"><stop stop-color="#353665"/><stop offset=".62" stop-color="#26204e"/><stop offset="1" stop-color="#20183d"/></radialGradient>
  <radialGradient id="wd-cloud"><stop stop-color="#99b6ff" stop-opacity=".41"/><stop offset=".6" stop-color="#9e7eed" stop-opacity=".24"/><stop offset="1" stop-color="#735abc" stop-opacity="0"/></radialGradient>
  <linearGradient id="wd-silk" x2=".24" y2="1"><stop stop-color="#fd8cce"/><stop offset=".27" stop-color="#9beafa"/><stop offset=".72" stop-color="#9a91ff"/><stop offset="1" stop-color="#ffb6e3"/></linearGradient>
  <linearGradient id="wd-haze" x2=".22" y2="1"><stop stop-color="#aa90ec"/><stop offset=".44" stop-color="#6d60b3"/><stop offset="1" stop-color="#383161"/></linearGradient>
  <linearGradient id="wd-bank" x2="0" y2="1"><stop stop-color="#565196"/><stop offset=".46" stop-color="#3b3068"/><stop offset="1" stop-color="#191637"/></linearGradient>
  <linearGradient id="wd-gold" x2=".22" y2="1"><stop stop-color="#fff9d9"/><stop offset=".5" stop-color="#ffdb77"/><stop offset="1" stop-color="#e49044"/></linearGradient>
  <path id="wd-glint" d="M0 -10Q1 -1 7 0Q1 1 0 10Q-1 1 -7 0Q-1 -1 0 -10Z"/>
  <g id="wd-pendant" stroke="#dcb680" stroke-width="1.2" fill="none">
    <path d="M18 58V232L25 246L18 260L11 246L18 232M40 55V132L48 151L40 171L32 151L40 132M40 171V195M18 97L22 106L18 114L14 106Z"/>
    <circle cx="40" cy="151" r="12"/><circle cx="18" cy="212" r="3" fill="#f8d990"/><circle cx="40" cy="114" r="2" fill="#f8d990"/>
    <g fill="#ffdf95" stroke="none"><use href="#wd-glint" x="40" y="151"/><use href="#wd-glint" x="40" y="196"/><use href="#wd-glint" x="18" y="246"/></g>
  </g>
  <g id="wd-mist">
    <path fill="url(#wd-haze)" stroke="#beaae7" stroke-width="1.5" d="M-5 318Q26 318 26 362Q58 370 48 404Q81 395 108 445Q131 444 139 465Q181 463 196 485Q253 461 301 504L410 533V564H-5Z"/>
    <path fill="none" stroke="#e1c1f4" stroke-width="1.5" opacity=".7" d="M-5 411C12 381 52 402 41 422C33 436 13 430 21 415M54 426Q75 413 90 440M150 475Q174 467 192 493M216 486Q247 477 268 492"/>
    <path fill="url(#wd-bank)" stroke="#9a8cd0" stroke-width="1.5" d="M-5 392C66 393 29 457 12 429Q18 460 61 445Q95 435 111 469Q149 467 159 492Q198 480 224 515L410 529V568H-5Z"/>
    <path fill="none" stroke="#ab94d8" d="M-8 454Q26 473 60 455C93 440 118 492 80 485C65 483 73 468 80 475M113 485Q141 481 148 508M1 463Q35 479 57 465"/>
    <path fill="#231e48" d="M-5 472Q7 466 22 479T56 493Q100 489 110 523Q158 502 209 543L400 547V566H-5Z"/>
    <g stroke="#c2a1e0" fill="none"><path d="M-5 513Q14 498 47 515C89 537 97 497 76 502Q65 507 79 512M21 546Q76 546 141 520M-2 527Q39 541 100 521"/></g>
    <g fill="#ffdb97"><use href="#wd-glint" x="41" y="458"/><use href="#wd-glint" x="95" y="533"/><circle cx="111" cy="530" r="2"/><circle cx="66" cy="479" r="2"/></g>
  </g>
 </defs>
 <rect width="800" height="560" fill="url(#wd-night)"/>
 <g transform="rotate(-26 400 256)">
  <ellipse cx="408" cy="260" rx="605" ry="149" fill="url(#wd-cloud)"/>
  <ellipse cx="673" cy="242" rx="174" ry="109" fill="url(#wd-cloud)"/>
  <ellipse cx="117" cy="298" rx="213" ry="125" fill="url(#wd-cloud)"/>
  <path fill="#97a6fb" opacity=".08" d="M-30 271Q120 346 336 246T735 215Q577 188 341 273T-30 271"/>
 </g>
 ${dust}
 <g fill="#ddd4ff" class="wd-twinkle">
  <use href="#wd-glint" x="56" y="304"/><use href="#wd-glint" x="263" y="159"/><use href="#wd-glint" x="476" y="122"/><use href="#wd-glint" x="641" y="205"/><use href="#wd-glint" x="265" y="396"/><use href="#wd-glint" x="748" y="331"/><use href="#wd-glint" x="551" y="419"/><use href="#wd-glint" x="450" y="457"/><use href="#wd-glint" x="348" y="320"/>
 </g>
 <g fill="none" stroke="#aebaf8" stroke-width="1" opacity=".2">
  <ellipse cx="400" cy="265" rx="430" ry="194" transform="rotate(-21 400 265)"/>
  <ellipse cx="400" cy="265" rx="430" ry="199" transform="rotate(-21 400 265)" stroke-dasharray="1 8"/>
  <circle cx="400" cy="268" r="192" stroke-dasharray="1 9"/>
  <circle cx="400" cy="268" r="198"/>
 </g>
 <use href="#wd-pendant"/><use href="#wd-pendant" transform="translate(800 0) scale(-1 1)"/>
 <use href="#wd-mist"/><use href="#wd-mist" transform="translate(800 8) scale(-1 1)"/>`;

export function sky(chart: number, won: boolean) {
  const pattern = emblems[chart];
  return `${backdrop}<g class="${won ? 'wd-bloom' : 'wd-sleep'}">${pattern}</g>`;
}
