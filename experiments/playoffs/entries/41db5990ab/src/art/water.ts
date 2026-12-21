export const centers = [210, 400, 590] as const;
export const row = (mark: number) => 393 - 51 * mark;

const tiles = Array.from({ length: 6 }, (_, i) => {
  const y = 105 + 25 * i;
  return `<path d="M-10 ${y} Q39 ${y + 16} 84 ${y - 17}" stroke="#0d2840" stroke-width="8"/>
    <path d="M-10 ${y - 2} Q39 ${y + 14} 84 ${y - 19}" stroke="#61d5cd" stroke-opacity=".34" stroke-width="3"/>`;
}).join('');

const reeds = Array.from({ length: 11 }, (_, i) =>
  `<path transform="translate(${4 + i * 6} ${45 + (i * 13) % 45}) rotate(${(i * 11) % 50 - 20})" d="M0 0q-7 42 5 75Q3 40 0 0M0 12q11 7 12 29Q2 36 0 12"/>`).join('');

const shore = `<g id="wh-eaves">
  <path fill="#0d2840" d="M0 56H79V332Q81 395 179 436L158 488Q80 480 51 565H0Z"/>
  <path fill="url(#wh-sky)" stroke="#0d2840" stroke-width="7" d="M-6 197H70V332L-6 364Z"/>
  <g fill="url(#wh-lit)" stroke="#0d2840" stroke-width="4">
    <path d="M-4 253L55 239V316L-4 333Z"/><path fill="none" d="M16 248V329M38 245V322M-3 280L55 265M-4 310L55 292M6 257L27 274L6 304M49 250L27 274L49 298"/>
  </g>
  <path d="M0 65H66L90 234Q48 270 -8 265Z" fill="#0d2840" stroke="#0d2840" stroke-width="8"/>
  <path d="M-9 55H61L80 219Q49 245 -9 240Z" fill="url(#wh-slate)"/>
  <g fill="none">${tiles}</g>
  <path d="M-8 243Q54 251 88 209L94 220Q54 264 -8 257Z" stroke="#0d2840" stroke-width="4" fill="url(#wh-slate)"/>
  <path d="M-8 242Q54 250 88 208M60 81L80 210" stroke="#61d5cd" stroke-width="3" fill="none"/>
  <g fill="#61d5cd" opacity=".65">${reeds}</g>
  <g stroke="#0d2840" stroke-width="3">
    <path d="M79 230V275M78 307V337" stroke="#ffcf6c"/>
    <ellipse cx="78" cy="292" rx="29" ry="43" fill="url(#wh-glow)" stroke="none"/>
    <path fill="#ff7162" d="M69 271Q51 291 69 311H86Q103 291 86 271Z"/>
    <ellipse cx="78" cy="291" rx="8" ry="19" fill="#ffcf6c" stroke="#fff6dc" stroke-width="1.5"/>
    <path fill="#ffcf6c" d="M66 267H90V275H66ZM66 307H90V315H66ZM78 319L84 339H72Z"/>
  </g>
  <path class="wh-drop" d="M54 253Q45 268 54 268T54 253M87 230Q79 242 87 242T87 230" fill="#61d5cd"/>
  <g stroke="#61d5cd" fill="none" stroke-width="2" opacity=".6">
    <ellipse class="wh-rain" cx="63" cy="366" rx="23" ry="6"/><ellipse cx="63" cy="366" rx="11" ry="2"/>
    <ellipse cx="128" cy="411" rx="15" ry="4"/><ellipse class="wh-rain" cx="43" cy="435" rx="15" ry="4"/>
    <path d="M11 391h26m51-10h13M22 419h15m52 21h43M8 449h74"/>
  </g>
  <path d="M-5 461Q86 443 167 463L210 478L166 564H-5Z" fill="#0d2840" stroke="#61d5cd" stroke-opacity=".55" stroke-width="4"/>
  <path d="M4 468Q107 454 180 479L150 551H4Z" fill="#61d5cd" opacity=".09"/>
</g>`;

const channel = `<g id="wh-channel">
  <path d="M-66 54V311Q-66 355 -53 367H53Q66 355 66 311V54Z" fill="url(#wh-current)"/>
  <g stroke="#61d5cd" fill="none" stroke-linecap="round">
    <path d="M-59 56V323Q-58 344 -51 353M59 56V323Q57 343 51 353" opacity=".3" stroke-width="3"/>
    <g class="wh-stream" opacity=".48" stroke-width="2" stroke-dasharray="17 10 4 16 8 21">
      <path d="M-47 105Q-55 154 -48 207T-49 327M47 118Q53 143 48 192T49 333"/>
    </g>
    ${[1, 2, 3, 4, 5].map(mark => `<g transform="translate(0 ${row(mark)})">
      <ellipse rx="25" ry="6" opacity=".24"/><path d="M-61 0H-45M45 0H61" stroke-width="3" opacity=".72"/>
      <path d="M-8 1q8-4 16 0m-48 13h7m60-23h11" opacity=".58" stroke-width="2"/>
    </g>`).join('')}
  </g>
</g>`;

const pier = `<g id="wh-pier" stroke="#0d2840" stroke-width="3">
  <path d="M-31 55V328Q-31 356 0 368Q31 356 31 328V55" fill="url(#wh-slate)"/>
  <path d="M-20 56V322Q-20 344 0 355Q20 344 20 322V56" fill="#0d2840"/>
  <path d="M-25 56V325Q-25 354 0 360Q25 354 25 325V56" fill="none" stroke="#fff6dc" stroke-opacity=".5"/>
  ${[1, 2, 3, 4, 5].map(mark => `<g transform="translate(0 ${row(mark)})">
    <path d="M-30-18H-18M18 18H30"/><path d="M0-10L9 0L0 10L-9 0Z" fill="#61d5cd" opacity=".32"/>
  </g>`).join('')}
</g>`;

const banks = [1, 2, 3, 4, 5].map(mark => `<g transform="translate(0 ${row(mark)})">
  <path d="M112-21H141M659-21H688" stroke="#0d2840" stroke-width="3"/>
  <text x="122" y="7">${mark}</text><text x="678" y="7">${mark}</text>
</g>`).join('');

export const water = `<defs>
  <linearGradient id="wh-sky" x2="0" y2="1"><stop stop-color="#0d2840"/><stop offset="1" stop-color="#61d5cd" stop-opacity=".44"/></linearGradient>
  <linearGradient id="wh-current" x2="1" y2="0"><stop stop-color="#0d2840"/><stop offset=".5" stop-color="#61d5cd" stop-opacity=".22"/><stop offset="1" stop-color="#0d2840"/></linearGradient>
  <linearGradient id="wh-slate" x2="1" y2=".3"><stop stop-color="#61d5cd" stop-opacity=".78"/><stop offset=".48" stop-color="#0d2840"/><stop offset="1" stop-color="#61d5cd" stop-opacity=".52"/></linearGradient>
  <linearGradient id="wh-lit" x2="0" y2="1"><stop stop-color="#ff7162"/><stop offset="1" stop-color="#ffcf6c"/></linearGradient>
  <radialGradient id="wh-glow"><stop stop-color="#ffcf6c" stop-opacity=".66"/><stop offset="1" stop-color="#ffcf6c" stop-opacity="0"/></radialGradient>
  ${shore}${channel}${pier}
</defs>
<rect width="800" height="560" fill="#0d2840"/><rect y="56" width="800" height="504" fill="url(#wh-sky)"/>
<use href="#wh-eaves"/><use href="#wh-eaves" transform="translate(800 0) scale(-1 1)"/>
${centers.map((x, lane) => `<g class="wh-water-${lane}" transform="translate(${x} 0)"><use href="#wh-channel"/></g>`).join('')}
<g stroke="#61d5cd" stroke-width="3" fill="none" stroke-linecap="round">
  <path d="M147 317Q147 396 347 415M653 317Q653 396 453 415" opacity=".5"/>
  <path d="M171 347C200 397 327 371 376 412M629 347C600 397 473 371 424 412M367 349Q370 373 388 395M433 349Q430 373 412 395" opacity=".6" stroke-dasharray="15 8 5 6"/>
  <path d="M241 355Q288 379 338 379M559 355Q512 379 462 379M344 463Q291 469 224 497M456 463Q509 469 576 497M375 471Q290 493 280 523M425 471Q510 493 520 523" opacity=".4"/>
  <path d="M180 541h26m22-5h49m43 11h18m92-6h27m70-3h56m14-55h23m-408 3h18" opacity=".62"/>
</g>
<use href="#wh-pier" x="305"/><use href="#wh-pier" x="495"/>
<path d="M107 56V337Q107 365 141 385M693 56V337Q693 365 659 385" stroke="#0d2840" stroke-width="26" fill="none"/>
<path d="M139 56V322Q139 362 174 383M661 56V322Q661 362 626 383" stroke="#fff6dc" stroke-opacity=".43" stroke-width="8" fill="none"/>
<g font-size="21" fill="#fff6dc">${banks}</g>
<g font-size="18" fill="#fff6dc"><text x="86" y="498">点排停一巷</text><text x="86" y="527">点桥全前进</text></g>`;
