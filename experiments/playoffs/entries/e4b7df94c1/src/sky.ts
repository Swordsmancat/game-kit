const stars = Array.from({ length: 106 }, (_, i) => {
  const x = (i * 149 + 31) % 800;
  const y = 46 + (i * i * 11 + 63 * i + 23) % 485;
  return i % 9 === 0
    ? `<use href="#px94-star" transform="translate(${x} ${y}) scale(.73)"/>`
    : `<circle cx="${x}" cy="${y}" r="${i % 4 === 0 ? 1.45 : .83}"/>`;
}).join('');

const bough = `<path d="M-9 33Q56 49 31 92Q16 115 4 98Q-4 86 9 83Q17 84 12 90M16 52Q65 56 58 99Q50 130 30 133M19 118Q37 164 -6 187" fill="none" stroke="#665688" stroke-width="3"/>
<g fill="#74679c"><path d="M22 47Q59 26 69 56Q37 62 22 47M48 64Q78 60 73 88Q51 87 48 64M44 122Q79 116 66 139Q55 139 44 122M10 172Q44 166 41 195Q15 196 10 172M19 136Q49 137 50 158Q27 159 19 136"/>
<path d="M-5 87Q28 62 23 47Q-8 44 -5 87M-4 129Q29 120 19 149Q1 151 -4 129" fill="#4e4780"/></g>
<g fill="none" stroke="#b791a7" stroke-width="1.2"><path d="M35 124V217M9 100V143M62 73V107"/></g>
<g fill="#fbd693"><circle cx="35" cy="189" r="2.4"/><circle cx="62" cy="109" r="2.3"/><path d="M35 210L41 220L35 235L29 220Z"/></g>
<circle cx="35" cy="220" r="22" fill="url(#px94-glow)"/><use href="#px94-star" x="35" y="220"/>`;

const clouds = `<path fill="#a098d5" opacity=".36" d="M0 307Q41 294 56 325Q86 306 106 341Q163 336 180 361H0ZM800 280Q778 275 754 302Q713 279 693 316Q640 311 612 338H800Z"/>
<path fill="url(#px94-mist)" opacity=".56" d="M0 356Q36 349 45 388Q92 366 111 407Q155 386 170 427Q240 416 265 460H0ZM800 330Q770 326 757 382Q717 352 697 396Q645 385 635 420Q592 412 560 441H800Z"/>
<path d="M0 428Q53 396 77 441Q126 420 137 458Q194 426 210 469Q241 453 264 476Q344 452 371 501Q398 476 430 503Q484 454 518 478Q559 437 606 455Q631 431 665 438Q681 404 717 420Q758 386 800 403V560H0Z" fill="#69639d"/>
<path d="M-6 474Q32 442 64 474Q101 493 119 525Q166 486 198 517Q230 490 261 512Q343 493 392 527Q441 497 495 517Q539 488 573 509Q615 471 651 499Q697 481 715 498Q736 436 761 449Q777 425 810 429V570H-6Z" fill="#514a85"/>
<path d="M0 511Q19 488 65 506Q99 529 130 524L167 546Q276 520 328 529Q381 542 465 526Q499 522 571 537L677 522Q712 496 748 505Q766 464 800 473V560H0Z" fill="#302958"/>`;

const foreground = `<path d="M2 566Q102 520 25 452Q-4 409 24 390Q44 376 53 398Q58 413 42 413Q30 411 37 400M-8 493Q51 518 90 562M49 527Q66 460 -12 446M49 524Q79 525 88 497" fill="none" stroke="#2e315e" stroke-width="5"/>
<path d="M6 438Q-14 407 8 376Q29 414 6 438M27 480Q24 425 69 432Q65 468 27 480M40 523Q-3 512 -9 469Q31 473 40 523M55 539Q83 485 122 539Q82 552 55 539M42 544Q13 499 -9 520V566H143Q95 535 42 544" fill="#292852"/>
<path d="M27 477L58 441M11 481Q32 499 39 518M60 534Q89 522 107 534" fill="none" stroke="#575387" stroke-width="2"/>
<g fill="#b77cab"><path d="M12 394Q7 374 18 367Q20 378 12 394M12 394Q17 376 33 377Q32 387 12 394M12 394Q12 378 -3 373Q-2 390 12 394"/><circle cx="86" cy="500" r="4"/></g>
<g fill="#ffd88d"><circle cx="13" cy="387" r="3"/><circle cx="48" cy="487" r="2.5"/><circle cx="58" cy="479" r="1"/></g>`;

export const sky = `<path fill="url(#px94-sky)" d="M0 0H800V560H0Z"/>
<ellipse cx="396" cy="276" rx="432" ry="288" fill="url(#px94-haze)"/>
<path d="M0 285Q145 341 284 178T800 115M0 133Q136 188 250 105T800 200" fill="none" stroke="#a3b8e7" stroke-width="1" opacity=".15"/>
<g fill="#fff8de" opacity=".65">${stars}</g>
<g opacity=".85">${bough}<g transform="translate(800 -22) scale(-1 1.18)">${bough}</g></g>
${clouds}
${foreground}<g transform="translate(800 560) scale(-1 1.24) translate(0 -560)">${foreground}</g>`;
