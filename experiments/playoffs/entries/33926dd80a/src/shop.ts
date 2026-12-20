const roof = `<g id="dp-roof" stroke-linejoin="round">
  <path d="M-130 22Q-67 10-45-10H41Q59 8 131 17L116 27H-112Z" fill="#60827c"/>
  <path d="M-124 20Q0 35 129 16L115 32H-113Z" fill="#436060"/>
  <path d="M-126 19Q-74 17-49-9M-38-8L-68 20M-16-9L-27 23M14-9L25 23M40-9L65 21M46-9Q70 11 122 17" fill="none" stroke="#91aaa0" stroke-width="4"/>
  <path d="M-106 29H106V89H-106Z" fill="#efb97a"/><path d="M-76 29V77M-55 29V77M-35 29V77M-15 29V77M5 29V77M25 29V77M45 29V77M65 29V77" stroke="#b27156" stroke-width="6"/>
</g>`

const lantern = `<g id="dp-lantern" stroke-linecap="round">
  <path d="M0-82V-29M0 27V72" stroke="#52262a" stroke-width="4"/>
  <path d="M-3 46L-8 72H9L3 46Z" fill="#e7472f"/>
  <g fill="#d39546" stroke="#51232a" stroke-width="3"><rect x="-14" y="-35" width="28" height="69" rx="4"/><circle cy="42" r="5"/></g>
  <path d="M-32-3Q-32-32 0-30T32-2Q32 30 0 30T-32-3" fill="url(#dp-fire)" stroke="#68272c" stroke-width="3"/>
  <path d="M-16-27Q-31-3-15 26M-6-28Q-13-1-6 28M6-28Q14-1 6 28M16-26Q32-1 16 26" stroke="#9b3430" stroke-width="2.5" opacity=".64" fill="none"/>
  <path d="M-24-15Q-21-22-14-23M-27-6L-27-3" fill="none" stroke="#ffedaa" stroke-width="4"/>
</g>`

const defs = `<defs>
  <linearGradient id="dp-sky" x2="0" y2="1"><stop stop-color="#ffdf99"/><stop offset="1" stop-color="#fff2bf"/></linearGradient>
  <linearGradient id="dp-planks" x2=".1" y2="1"><stop stop-color="#e59450"/><stop offset=".55" stop-color="#9a4c35"/><stop offset="1" stop-color="#50282b"/></linearGradient>
  <linearGradient id="dp-top" x2="0" y2="1"><stop stop-color="#58202c"/><stop offset="1" stop-color="#b44234"/></linearGradient>
  <linearGradient id="dp-iron" x2="0" y2="1"><stop stop-color="#678182"/><stop offset=".45" stop-color="#314951"/><stop offset=".77" stop-color="#263641"/><stop offset="1" stop-color="#17242d"/></linearGradient>
  <radialGradient id="dp-soup" cx=".49" cy=".56" r=".59"><stop stop-color="#96d8bb"/><stop offset=".55" stop-color="#62b7aa"/><stop offset=".83" stop-color="#3d948c"/><stop offset="1" stop-color="#165a5f"/></radialGradient>
  <radialGradient id="dp-fire" cx=".45" cy=".39" r=".66"><stop stop-color="#ffd669"/><stop offset=".6" stop-color="#f76b39"/><stop offset="1" stop-color="#c1392d"/></radialGradient>
  ${roof}${lantern}
  <g id="dp-grain" stroke-width="2" stroke-linecap="round" fill="none">
    <path d="M0 0l66 1q74-1 100 4t126 0l109-1M68 11h86m15-1q14-5 50 0t129-3M78 28Q114 20 150 26T241 27M260 26h130M0 44h90q40-7 70-4t57 1M286 42q34-9 83-1" stroke="#5a292b"/>
    <path d="M0 2h69M6 18q46-5 71-1M174 12q14-4 44 1t124-3M45 35h98M240 30L395 28" stroke="#ffcc78"/>
  </g>
  <g id="dp-handle" stroke-linejoin="round">
    <path d="M85 0L42-18Q21-24 14-12L0 10Q-4 23 10 29L78 50Z" stroke="#221e26" stroke-width="6" fill="#42545a"/>
    <path d="M75 8L36-7Q27-9 23 2L21 7Q17 14 29 17L80 32Z" fill="#703d30" stroke="#1d2930" stroke-width="4"/>
    <path d="M7 11L21-11Q25-16 38-14L63-5" stroke="#b4b8a5" stroke-width="4" fill="none"/>
    <path d="M11 23L74 43" stroke="#1c272e" stroke-width="7"/>
  </g>
</defs>`

const shop = `<path fill="url(#dp-sky)" d="M0 0H800V250H0Z"/>
  <circle cx="575" cy="102" r="57" fill="#fff6c9"/>
  <path d="M0 95Q135 62 205 106T373 103T577 102T800 91V206H0Z" fill="#9eb197" opacity=".6"/>
  <g opacity=".89"><use href="#dp-roof" x="78" y="117"/><use href="#dp-roof" x="300" y="131"/><use href="#dp-roof" x="510" y="124"/><use href="#dp-roof" x="730" y="112"/></g>
  <path d="M0 163H800V230H0Z" fill="#874032"/><path d="M0 167H800" stroke="#f8a755" stroke-width="7"/>
  ${[2, 281, 519, 798].map(x => `<g transform="translate(${x})"><rect x="-15" width="30" height="205" fill="#65302d"/><path d="M-10 28V160M-5 57V153" stroke="#ac5a3b" stroke-width="4"/><path d="M-20 150H20V161H-20Z" fill="#523030"/></g>`).join('')}
  <g transform="translate(41 102) rotate(7)"><use href="#dp-lantern"/></g><g transform="translate(758 101) rotate(-7)"><use href="#dp-lantern"/></g>
  <path d="M0 0H800V63Q761 79 709 64Q676 81 618 64Q580 78 529 64Q495 79 441 64Q398 81 353 64Q314 81 264 64Q228 80 176 64Q137 81 88 64Q37 80 0 64Z" fill="#662123" opacity=".4"/>
  <path d="M0 0H800V52Q755 70 710 52Q665 70 620 52Q575 70 530 52Q485 70 440 52Q396 70 352 52Q308 70 264 52Q220 70 176 52Q132 70 88 52Q44 70 0 52Z" fill="url(#dp-top)" stroke="#592429" stroke-width="4"/>
  <path d="M0 49Q44 65 88 49Q132 65 176 49Q220 65 264 49Q308 65 352 49Q396 65 440 49Q485 65 530 49Q575 65 620 49Q665 65 710 49Q755 65 800 49" stroke="#efa653" stroke-width="3" fill="none"/>
  <path d="M0 194H800V560H0Z" fill="url(#dp-planks)"/>
  ${Array.from({length: 7}, (_, i) => `<g transform="translate(0 ${194 + i * 55})"><path d="M0 0H800" stroke="#67332f" stroke-width="4"/><path d="M0 3H800" stroke="#ffcb80" stroke-width="2" opacity=".48"/><g opacity=".32"><use href="#dp-grain" y="5"/><use href="#dp-grain" x="400" y="5"/></g></g>`).join('')}
  <g fill="#321d25" opacity=".5"><ellipse cx="400" cy="405" rx="340" ry="55"/><ellipse cx="400" cy="429" rx="285" ry="38"/></g>
  <path d="M110 390Q117 462 400 462T690 390" fill="#682e29" stroke="#382126" stroke-width="5"/>
  <path d="M145 406Q173 464 400 455Q627 464 655 406Z" fill="url(#dp-fire)"/>
  ${[198, 249, 304, 373, 465, 538, 592].map((x, i) => `<path transform="translate(${x} ${442 + (i % 3) * 4})" d="M0 0q-12-17 3-31q3 10 8 11l7-29q26 30 11 48Z" fill="#ffdb6d"/>`).join('')}`

const pan = `<use href="#dp-handle" x="13" y="304"/><use href="#dp-handle" transform="translate(787 304) scale(-1 1)"/>
  <path d="M51 319Q65 455 400 451T749 319Z" stroke="#231d24" stroke-width="6" fill="url(#dp-iron)"/>
  <path d="M83 350Q146 425 400 423T716 350" fill="none" stroke="#57757b" stroke-width="7"/>
  <ellipse cx="400" cy="318" rx="349" ry="90" fill="#a3afa2" stroke="#32262a" stroke-width="5"/>
  <ellipse cx="400" cy="315" rx="341" ry="84" fill="#3a565c" stroke="#f6e5bc" stroke-width="5"/>
  <ellipse cx="400" cy="319" rx="333" ry="77" fill="url(#dp-soup)"/>
  <path d="M79 311Q113 268 289 255M574 264Q663 277 684 293M104 344Q143 366 224 371M487 387Q614 381 673 351" fill="none" stroke="#baf4ce" stroke-width="5" opacity=".8"/>
  <path d="M124 288l16-6M147 279l5-1M545 259l9 1M691 296l6 5M98 335l-6-4M335 386q-41-2-73-9M705 340l4-4" stroke="#faffda" fill="none" stroke-width="5"/>
  ${Array.from({length: 30}, (_, i) => {
    const angle = i * 2.4
    const d = .53 + i % 6 * .076
    const x = Math.round(400 + 315 * d * Math.cos(angle))
    const y = Math.round(318 + 71 * d * Math.sin(angle))
    return i % 4 === 1 ? `<g transform="translate(${x} ${y}) rotate(${i * 31})"><ellipse rx="8" ry="4" fill="#32775c" stroke="#a8d462" stroke-width="3"/><path d="M14 6l7 4" stroke="#6aa543" stroke-width="5"/></g>`
      : `<g transform="translate(${x} ${y})"><g class="dpBubble" style="animation-delay:-${i * .17}s"><circle r="${3 + i % 5}" stroke="#ebffda" stroke-width="1.8" fill="#bbf9da" fill-opacity=".4"/><circle cx="-2" cy="-1" r="1.6" fill="white"/></g></g>`
  }).join('')}
  <path d="M118 393Q400 409 682 393L656 424Q614 447 400 447T144 424Z" fill="#1f2a33" opacity=".84"/>`

export const scenery = `<svg aria-hidden="true" width="800" height="560" viewBox="0 0 800 560" stroke-linecap="round" stroke-linejoin="round">${defs}${shop}${pan}</svg>`
