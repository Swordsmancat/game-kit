export const points = [
  [357, 260], [400, 158], [400, 371], [443, 260], [232, 260], [568, 260],
  [266, 100], [104, 130], [270, 450], [115, 378],
  [534, 100], [696, 130], [530, 450], [685, 378],
] as const;

export const night = '#20183d';
export const ice = '#99b6ff';
export const rose = '#f78ca8';
export const sun = '#ffdb77';
export const light = '#faf4ff';

function halo(id: string, color: string) {
  return `<radialGradient id="${id}"><stop stop-color="${color}" stop-opacity=".57"/><stop offset=".43" stop-color="${color}" stop-opacity=".19"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}

// Fixed dust lies beneath the whole embroidery, including the unlit panels.
const dust = Array.from({ length: 193 }, (_, i) => {
  const x = (i * 241 + i * i * 3) % 797;
  const y = 64 + (i * 157 + i * i * 7) % 420;
  const size = i % 17 === 0 ? 1.85 : i % 3 === 0 ? 1.1 : .65;
  return `<circle cx="${x}" cy="${y}" r="${size}" opacity=".${3 + i % 6}"/>`;
}).join('');

const plume = `<g fill="url(#mbIce)" stroke="${ice}">
  <path opacity=".17" d="M393 240C318 219 348 81 55 93Q124 101 173 155C101 130 70 155 8 127Q55 183 140 209Q59 219 30 190C80 268 178 273 290 255Q176 320 45 309Q69 334 124 333C60 345 65 415 24 444Q111 407 181 397Q147 440 121 447C289 449 327 314 394 298Z"/>
  <g fill="none" opacity=".21">
    <path d="M366 231C320 190 312 61 92 89M329 214Q295 161 272 153M392 279C235 318 168 482 91 447M307 296Q239 302 201 329M221 242C129 245 69 208 48 188"/>
    <path stroke-dasharray="1 6" stroke-width="2.3" stroke-linecap="round" d="M322 168Q253 50 69 95M301 370C223 474 142 473 79 451M193 263Q105 282 44 230"/>
  </g>
  <path opacity=".23" d="M88 289Q136 275 196 285Q128 284 82 309L109 291L31 303Q75 299 112 276ZM302 415Q347 360 355 315Q375 367 302 415Z"/>
</g>`;

const feeler = `<path d="M396 153C377 104 332 70 324 96C319 115 346 110 337 98" fill="none" stroke="${ice}" stroke-width="3.3" stroke-linecap="round"/>
  <circle cx="337" cy="98" r="14" fill="url(#mbIce)"/><circle cx="337" cy="98" r="3.5" fill="${light}"/>
  <path d="M396 152Q380 111 352 105Q365 108 377 110Q376 129 396 152" fill="${ice}" opacity=".47"/>
  <g fill="none" stroke="${ice}" stroke-width="1.3" opacity=".39">
    <path d="M397 185C312 158 310 232 347 256C277 233 257 171 299 151M394 348C293 379 322 286 368 272Q308 294 312 357"/>
    <path d="M379 210Q316 180 349 238Q324 193 379 210M378 312Q327 353 351 299Q337 347 378 312" fill="${ice}"/>
  </g>`;

const mirror = (half: string) => `${half}<g transform="translate(800 0) scale(-1 1)">${half}</g>`;

export const sky = `<defs>
  ${halo('mbIce', ice)}${halo('mbSun', sun)}${halo('mbRose', rose)}${halo('mbLight', light)}
  <linearGradient id="mbSilk" x2=".2" y2="1"><stop stop-color="${light}"/><stop offset=".36" stop-color="${rose}"/><stop offset="1" stop-color="${rose}" stop-opacity=".24"/></linearGradient>
  <linearGradient id="mbGlass" x2="1" y2=".35"><stop stop-color="${ice}" stop-opacity=".17"/><stop offset=".62" stop-color="${ice}" stop-opacity=".64"/><stop offset="1" stop-color="${light}" stop-opacity=".36"/></linearGradient>
  <linearGradient id="mbBorder"><stop stop-color="${ice}" stop-opacity="0"/><stop offset=".5" stop-color="${ice}" stop-opacity=".55"/><stop offset="1" stop-color="${ice}" stop-opacity="0"/></linearGradient>
  <path id="mbStar" d="M0-17C2-5 4-3 15 0C4 3 2 5 0 17C-2 5-4 3-15 0C-4-3-2-5 0-17Z"/>
  <path id="mbHook" d="M6 7C15-3 8-10-6-4L-9-3M-5-10L-10-2L-1 1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</defs>
<rect width="800" height="560" fill="${night}"/>
<ellipse cx="400" cy="256" rx="450" ry="311" fill="url(#mbIce)" opacity=".45"/>
<ellipse cx="400" cy="333" rx="235" ry="195" fill="url(#mbRose)" opacity=".21"/>
${mirror(plume)}<g fill="${light}">${dust}</g>
${mirror(feeler)}
<g fill="url(#mbGlass)" stroke="${ice}" stroke-opacity=".66" stroke-width="1.5">
  <path d="M400 160C367 204 382 230 389 245Q376 302 400 369Q424 302 411 245C418 230 433 204 400 160Z"/>
  <path d="M400 193Q373 229 400 263Q427 229 400 193Z"/>
  <path d="M388 251L400 269L412 251L400 295ZM389 293L400 306L411 293L400 330Z"/>
  <path d="M400 203L394 227L400 238L406 227Z" fill="${light}"/>
</g>`;
