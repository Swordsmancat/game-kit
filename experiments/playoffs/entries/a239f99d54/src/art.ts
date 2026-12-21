export const ink = '#241830', cream = '#fff4de', gold = '#ffd76c', lava = '#ff7052', leaf = '#a9db79';
export const columns = [1, 2, 3, 4, 5, 6, 7];

const cliff = `<path fill="${ink}" d="M0 34L52 44 45 94 17 127 30 153 14 179 40 218 23 275 50 313 30 340 66 407H0Z"/>
<path fill="${lava}" d="M0 47L22 75 19 95 40 69 27 95 11 104 13 126 5 99 14 79ZM0 249L30 220 16 245 21 261 9 257 0 296ZM0 334L20 368 35 365 44 391 16 377Z"/>
<path fill="${gold}" d="M0 254L20 235 8 250 0 271ZM0 53L15 74 10 90Z"/>`;
const smoke = `<path fill="${cream}" d="M0 381V198Q14 181 44 202C26 146 106 129 126 181C120 105 236 98 245 164Q269 131 302 160C291 81 419 64 432 149Q476 108 514 147C542 89 617 103 626 179Q710 132 727 208Q746 175 800 194V381Z"/>`;
const ridge = columns.map(c => `<g transform="translate(${c * 100} 0)">
<path fill="${ink}" d="M-53 424L-42 401 -22 397 29 399 43 403 55 426V484H-53Z"/>
<path fill="${cream}" opacity=".28" d="M-44 404L-20 399 31 401 41 405 9 403 -24 404 -39 410Z"/>
<ellipse cy="452" rx="30" ry="19" fill="${lava}" opacity=".27"/><path fill="${lava}" d="M-50 418L-42 427 -46 446 -34 441 -48 465 -45 449 -53 455 -47 430Z M-29 456Q-8 476 29 454L18 470 -7 473 -24 467Z"/>
<path fill="${gold}" d="M-25 462Q0 474 24 462Q1 479 -25 462Z"/><text x="32" y="457" font-size="15" fill="${cream}" opacity=".8">${c}</text></g>`).join('');

export const scene = `<defs>
<linearGradient id="dr-sky" x2="0" y2="1"><stop stop-color="${lava}"/><stop offset=".45" stop-color="${gold}"/><stop offset="1" stop-color="${lava}"/></linearGradient>
<g id="dr-cliff">${cliff}</g><g id="dr-smoke">${smoke}</g>
<path id="dr-feather" d="M-13 10Q-2 -9 13 -11Q14 -2 8 2L3 1 6 4Q1 8 -7 7L5 -4 -10 8 -13 13Z"/>
<g id="dr-print"><path d="M-4 4Q-6 2 -2 -1Q0 -3 2 -1Q6 2 4 4Q3 5 0 4Q-3 5 -4 4Z M-1 -4Q-2 -10 1 -7Q3 -2 -1 -4Z M-4 -2Q-9 -4 -6 -6Q-4 -6 -4 -2Z M4 -2Q4 -6 6 -6Q9 -4 4 -2Z"/></g>
<path id="dr-shell" d="M-17 2C-17 -9 -8 -22 0 -22S17 -9 17 2C17 24 -17 24 -17 2Z"/>
<g id="dr-egg"><use href="#dr-shell" fill="${cream}" stroke="${ink}" stroke-width="3"/><path fill="${gold}" d="M-15 0L-7 4 0 -2 8 4 15 -2V5L8 10 0 4 -7 10 -15 5Z"/><circle cx="-6" cy="-7" r="3" fill="${gold}"/><circle cx="5" cy="-12" r="2" fill="${gold}"/></g>
</defs>
<rect width="800" height="560" fill="url(#dr-sky)"/>
<path fill="${ink}" opacity=".23" d="M0 65L65 77 113 137 154 108 236 187 292 153 378 203 428 179 489 201 551 103 598 136 675 74 717 103 800 61V360H0Z"/>
<use href="#dr-smoke" y="-90" opacity=".53"/><use href="#dr-smoke" y="-30" opacity=".8"/><use href="#dr-smoke"/>
<path fill="${cream}" d="M0 339H800V399L767 390Q728 366 694 399L571 388 440 404 300 390 176 401 102 388 0 406Z"/>
<path fill="${lava}" opacity=".25" d="M0 386Q36 329 86 380Q144 318 195 380Q229 349 260 376Q300 338 343 380Q401 340 450 383Q512 337 561 382Q619 341 662 378Q727 339 800 373V420H0Z"/>
<use href="#dr-cliff"/><use href="#dr-cliff" transform="translate(800) scale(-1 1)"/>
<path fill="${ink}" d="M0 0H800V52L733 46 690 49 532 43 408 47 285 44 202 49 142 45 36 52 0 49Z M0 405L90 410 143 406 246 413 351 406 453 415 556 409 641 411 789 399 800 405V560H0Z"/>
<path fill="${lava}" d="M0 477L43 495 25 502 109 533 33 516 5 530 23 512 0 507ZM800 478L748 510 695 516 737 520 721 546 773 508 800 509Z"/>
${ridge}
${columns.map(c => `<g fill="${ink}" transform="translate(${c * 100} 0)"><path stroke="${ink}" stroke-dasharray="2 8" opacity=".18" d="M0 68V396"/>${Array.from({length:8}, (_, i) => `<circle cy="${68+42*i}" r="3" opacity=".25"/>`).join('')}</g>`).join('')}`;

const wing = `<path d="M-7 -5Q-19 -8 -27 -16Q-29 -6 -22 -2L-27 -4Q-25 3 -18 5L-23 5Q-19 12 -8 10Z"/><path d="M-22 -8Q-18 -3 -12 -2M-21 0L-14 3" fill="none" stroke="${cream}" stroke-width="1.4" opacity=".46"/>`;
export const creatures = `<defs><g id="dr-wing">${wing}</g>
<g id="dr-crow" fill="${ink}"><use href="#dr-wing"/><use href="#dr-wing" transform="scale(-1 1)"/>
<path d="M-12 0Q-14 -10 -5 -12L-9 -17 -1 -14 4 -17 3 -13Q14 -12 13 0Q13 13 0 14Q-13 12 -12 0Z"/>
<path fill="${cream}" d="M-10 -7L-1 -3Q-8 3 -10 -7M10 -7L1 -3Q8 3 10 -7"/><circle cx="-5" cy="-4" r="1.4"/><circle cx="5" cy="-4" r="1.4"/>
<path d="M-5 2L0 -2 6 2 0 9Z" fill="${gold}"/><path d="M-5 2H6L0 9Z" fill="${lava}"/>
<path d="M-6 10L-8 16 -5 14 -3 17M6 10L8 16 5 14 3 17" stroke="${ink}" stroke-width="2.3" fill="none"/></g>
<g id="dr-body" stroke="${ink}" stroke-width="2.5" fill="${leaf}">
<path d="M-10 -13Q-21 -6 -32 -17Q-33 0 -9 0M8 -9Q28 -3 31 -22Q27 -18 24 -22L12 -16Z"/><path d="M-14 -19Q-23 3 1 0Q23 2 15 -19Z"/><path fill="${gold}" d="M-8 -1Q-9 -18 0 -17Q9 -17 9 -1Z"/>
<path d="M-10 -8Q-22 -11 -20 0H-9ZM10 -8Q22 -11 20 0H9Z"/><path fill="${cream}" stroke-width="1.4" d="M-22 0L-19 -5 -17 0 -14 -5 -12 0ZM22 0L19 -5 17 0 14 -5 12 0Z"/></g>
<g id="dr-head" stroke="${ink}" stroke-width="2.5" fill="${leaf}">
<path fill="${gold}" d="M-9 -34Q-19 -35 -21 -46Q-26 -34 -17 -27M9 -34Q19 -35 21 -46Q26 -34 17 -27"/>
<path d="M-15 -30L-27 -32Q-25 -22 -17 -22M15 -30L27 -32Q25 -22 17 -22"/>
<path d="M-17 -27Q-15 -41 0 -40Q16 -41 17 -26C26 -12 10 -10 0 -11C-17 -10 -23 -17 -17 -27Z"/>
${[-1,1].map(sign => `<g transform="scale(${sign} 1)"><ellipse cx="9" cy="-29" rx="6" ry="7" fill="${cream}" stroke-width="1.7"/><circle cx="8" cy="-31" r="3.6" fill="${ink}" stroke="none"/><circle cx="9" cy="-32" r="1.4" fill="${cream}" stroke="none"/></g>`).join('')}
<path d="M-11 -17Q-16 -25 0 -25Q16 -25 11 -17Q0 -10 -11 -17Z"/><path d="M-5 -21L-4 -20M5 -21L4 -20"/><path d="M-7 -15L-4 -11 -2 -15" fill="${cream}" stroke-width="1.5"/></g></defs>`;
