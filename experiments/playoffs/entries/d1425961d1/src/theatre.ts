import { masks } from './faces'

const scenery = `
<linearGradient id="mtq-sky" x2="0" y2="1">
  <stop stop-color="#190f29"/><stop offset=".46" stop-color="#372453"/><stop offset="1" stop-color="#b66873"/>
</linearGradient>
<linearGradient id="mtq-velvet" x2=".93" y2=".2">
  <stop stop-color="#4e1028"/><stop offset=".28" stop-color="#ac2444"/><stop offset=".6" stop-color="#731630"/><stop offset=".82" stop-color="#b8344d"/><stop offset="1" stop-color="#510f28"/>
</linearGradient>
<linearGradient id="mtq-wood" x2="0" y2="1">
  <stop stop-color="#5d2b40"/><stop offset=".25" stop-color="#a85447"/><stop offset=".8" stop-color="#562338"/><stop offset="1" stop-color="#331329"/>
</linearGradient>
<linearGradient id="mtq-beam" x2="0" y2="1">
  <stop stop-color="#ffce7f" stop-opacity=".55"/><stop offset=".84" stop-color="#ffd288" stop-opacity=".18"/><stop offset="1" stop-color="#ffdfac" stop-opacity=".24"/>
</linearGradient>
<linearGradient id="mtq-liquor" x2="0" y2="1">
  <stop stop-color="#65263b"/><stop offset=".28" stop-color="#441932"/><stop offset="1" stop-color="#261327"/>
</linearGradient>
<radialGradient id="mtq-glow"><stop stop-color="#fff4b9"/><stop offset=".2" stop-color="#ffd684" stop-opacity=".68"/><stop offset="1" stop-color="#ffae53" stop-opacity="0"/></radialGradient>
<radialGradient id="mtq-pool"><stop stop-color="#ffea93"/><stop offset="1" stop-color="#ffcd7c" stop-opacity=".08"/></radialGradient>
<path id="mtq-glint" d="M0-7 Q1-1 5 0 Q1 1 0 7 Q-1 1-5 0 Q-1-1 0-7Z" fill="#ffdd91"/>
<path id="mtq-star" d="M0-10 L3-4 L10-3 L5 2 L6 9 L0 6 L-6 9 L-5 2 L-10-3 L-3-4Z" fill="#ffcf65"/>
<g id="mtq-drape" stroke-linejoin="round" stroke="#3a1126" stroke-width="2.5">
  <path fill="url(#mtq-velvet)" d="M-5 52 H155 Q125 131 38 236 Q73 298 61 368 Q29 380-6 366Z"/>
  <path fill="#5a102a" d="M-4 60 H115 Q94 147 27 228 Q63 311 38 375 L-4 380Z"/>
  <path fill="url(#mtq-velvet)" d="M-2 59 H74 Q66 161 14 227 Q48 303 23 378 H-4Z"/>
  <path fill="none" stroke="#d84654" opacity=".56" stroke-width="4" d="M121 78 Q95 152 49 202 M49 84 Q45 157 18 204 M32 249 Q57 302 47 359 M5 252 Q20 288 14 342"/>
  <path fill="none" stroke="#eda15d" stroke-width="3" d="M149 65 Q119 137 35 237 Q67 302 58 365"/>
  <path fill="none" stroke="#ffd983" stroke-dasharray="1 6" stroke-width="3" d="M140 67 Q117 129 31 233 Q61 303 53 365"/>
  <path fill="#c07247" d="M-4 218 Q6 232 39 222 L43 234 Q17 247-5 233Z"/>
  <path fill="none" stroke="#ffdd83" stroke-width="4" d="M-3 223 Q12 236 39 225 M-4 229 Q10 242 41 231 M38 232 Q56 237 57 254"/>
  <path fill="#ffc960" d="M57 254 Q47 263 50 282 L69 278 Q68 263 57 254Z"/>
  <circle cx="57" cy="254" r="6" fill="#ffd475"/>
  <path fill="#ed9951" stroke="none" d="M57 263 L54 280 L60 279Z"/>
</g>
<g id="mtq-swag" stroke-linecap="round">
  <path fill="url(#mtq-velvet)" stroke="#3f0f2b" stroke-width="3" d="M0 56 H236 Q133 169 0 56Z"/>
  <path fill="#5c112b" d="M21 65 Q107 124 214 63 Q127 145 21 65"/>
  <path fill="none" stroke="#d9555c" opacity=".64" stroke-width="2" d="M26 65 Q118 133 216 61 M54 63 Q113 102 184 62"/>
  <path fill="none" stroke="#eda65d" stroke-width="3" d="M1 57 Q132 169 235 56"/>
  <path fill="none" stroke="#ffdb82" stroke-dasharray="1 6" stroke-width="3" d="M2 54 Q130 162 232 55"/>
</g>
<g id="mtq-light">
  <path d="M-28 66 H28 L106 327 Q0 359-106 327Z" fill="url(#mtq-beam)"/>
  <path d="M-23 75 L-102 324 M-8 75 L-78 326 M16 75 L94 322" stroke="#ffe2a2" opacity=".15"/>
  <ellipse cy="326" rx="106" ry="20" fill="url(#mtq-pool)"/>
  <ellipse cy="327" rx="96" ry="14" fill="none" stroke="#ffd495" opacity=".5"/>
  <ellipse cy="328" rx="56" ry="6" fill="#49162c" opacity=".67"/>
  <g fill="#ffe495" opacity=".83"><circle cx="-69" cy="247" r="1.6"/><circle cx="65" cy="232" r="1.5"/><circle cx="55" cy="275" r="2.2"/><circle cx="-71" cy="291" r="1.3"/></g>
</g>
<g id="mtq-bulb">
  <path d="M-10 8 Q-9-9 0-9 Q9-8 10 8Z" fill="#713030" stroke="#daa457" stroke-width="2"/>
  <circle r="21" fill="url(#mtq-glow)"/><circle r="5" fill="#fff2bf"/><circle cy="-1" r="3" fill="#fffbe6"/>
</g>
<g id="mtq-moon">
  <path fill="#ffda83" stroke="#bd694a" stroke-width="2" d="M8-24 A26 26 0 1 0 24 9 Q6 16-3 2 Q-11-11 8-24Z"/>
  <path fill="none" stroke="#6b3240" stroke-width="2.5" stroke-linecap="round" d="M-19-1 Q-15 3-11-2 M-17 9 Q-10 14-6 9"/>
  <circle fill="#f28d63" cx="-20" cy="6" r="3"/>
  <use href="#mtq-star" x="13" y="-9"/>
</g>`

const town = `
<g fill="#3d2852" stroke="#301c43" stroke-width="2">
  <path d="M0 312 V246 L91 199 L177 233 L231 207 L269 228 V197 L284 178 L297 197 V235 L324 211 V193 H339 V208 L433 238 L508 213 L542 236 V198 L564 152 L586 198 V211 L636 179 L761 215 V312Z"/>
  <path fill="#2a1a3b" d="M0 313 V281 L90 239 L126 270 L204 249 V239 L237 222 L275 245 V266 L332 232 L401 268 L464 227 L512 247 V213 L522 183 L532 213 V256 L591 231 L621 216 L697 245 L761 209 L800 258 V315Z"/>
  <path fill="#48305b" d="M-2 320 V267 L112 247 L195 275 L257 259 L288 273 L398 250 L496 266 L583 244 L624 273 L802 236 V317Z"/>
</g>
<path fill="#ffc584" opacity=".8" d="M279 206 H284 V218 H279Z M241 249 H246 V262 H241Z M226 249 H232 V262 H226Z M517 214 H525 V225 H517Z M553 204 H559 V217 H553Z M566 204 H572 V217 H566Z M305 248 H311 V260 H305Z M550 272 H556 V282 H550Z M263 282 H270 V293 H263Z"/>
<g fill="none" stroke="#c38f99" opacity=".6" stroke-linecap="round">
  <path d="M230 149 H305 M263 153 H328 M462 173 H545 M490 177 H527 M555 141 H603 M78 184 H163 M646 193 H707"/>
</g>`

const stars = Array.from({ length: 79 }, (_, i) => {
  const x = 60 + (i * 73 % 683)
  const y = 97 + ((i * i * 13 + 7 * i) % 138)
  return i % 6 ? `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.7}"/>`
    : `<use href="#mtq-glint" x="${x}" y="${y}"/>`
}).join('')

const planks = Array.from({ length: 21 }, (_, i) => `M${i * 40} 306 l${(i - 10) * 23} 74`).join('')
const footlights = Array.from({ length: 19 }, (_, i) => `<use href="#mtq-bulb" x="${22 + 42 * i}" y="381"/>`).join('')

export const theatre = `<svg class="mtq-back" viewBox="0 0 800 560" width="800" height="560" aria-hidden="true">
<defs>${masks}${scenery}</defs>
<path fill="url(#mtq-sky)" d="M0 0 H800 V320 H0Z"/>
<g fill="#ffdfaa" opacity=".8">${stars}</g>
<circle cx="509" cy="139" r="68" fill="url(#mtq-glow)" opacity=".64"/>
<use href="#mtq-moon" x="510" y="138"/>
${town}
<path fill="url(#mtq-wood)" d="M0 306 H800 V388 H0Z"/>
<path fill="none" stroke="#45182c" opacity=".5" stroke-width="2" d="${planks} M0 317 H800 M0 334 H800 M0 356 H800 M0 373 H800"/>
<use href="#mtq-light" x="176"/><use href="#mtq-light" x="400"/><use href="#mtq-light" x="624"/>
<use href="#mtq-swag" x="-51"/><use href="#mtq-swag" x="170"/><use href="#mtq-swag" x="394"/><use href="#mtq-swag" x="614"/>
<use href="#mtq-drape"/><use href="#mtq-drape" transform="translate(800 0) scale(-1 1)"/>
<path fill="url(#mtq-liquor)" d="M0 0 H800 V64 H0Z M0 378 H800 V560 H0Z"/>
<path stroke="#e99859" stroke-width="2" d="M0 5 H800 M0 58 H800 M0 376 H800 M0 389 H800 M0 554 H800"/>
<path stroke="#fbd389" stroke-dasharray="2 5" d="M0 62 H800 M0 393 H800 M0 550 H800"/>
${footlights}
<use href="#mtq-moon" x="39" y="31"/>
<path fill="none" stroke="#f8b765" stroke-width="1.6" d="M308 20 Q324 32 308 44 M316 26 L323 32 L316 38 M473 20 Q457 32 473 44 M465 26 L458 32 L465 38"/>
<path fill="none" stroke="#a95550" stroke-width="2" d="M778 408 Q767 416 778 426 L778 517 Q766 525 778 536 M773 409 L757 409 M773 535 L757 535"/>
<use href="#mtq-glint" x="778" y="473"/>
</svg>`
