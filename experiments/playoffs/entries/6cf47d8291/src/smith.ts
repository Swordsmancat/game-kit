const embers = Array.from({ length: 25 }, (_, i) => {
  const x = 298 + i * 37 % 210;
  const y = 423 + i * 11 % 110;
  return `<path d="M${x} ${y}l${(x - 400) / 23} -${2 + i % 8}" style="animation-delay:-${i * 73}ms"/>`;
}).join('');

export const smith = `<defs>
  <linearGradient id="jly-wood" x2="0" y2="1"><stop stop-color="#ffe195"/><stop offset=".17" stop-color="#e79948"/><stop offset=".6" stop-color="#a44f34"/><stop offset="1" stop-color="#552134"/></linearGradient>
  <linearGradient id="jly-skin" x2="1" y2=".6"><stop stop-color="#ffcd78"/><stop offset=".44" stop-color="#ed7340"/><stop offset="1" stop-color="#903247"/></linearGradient>
  <linearGradient id="jly-cloth" x2=".9" y2=".2"><stop stop-color="#f89149"/><stop offset=".21" stop-color="#914153"/><stop offset=".63" stop-color="#4b3459"/><stop offset="1" stop-color="#241d42"/></linearGradient>
  <radialGradient id="jly-iron" cx=".48" cy=".57" r=".56"><stop stop-color="#d84418"/><stop offset=".58" stop-color="#e24914"/><stop offset=".85" stop-color="#ff9b26"/><stop offset=".97" stop-color="#fff4ae"/></radialGradient>
</defs>
<path d="M0 511L242 501 800 501V560H0Z" fill="#100c24"/>
<path d="M0 512L242 502H800M0 535L277 516H800M124 560L362 504M351 560L402 502M512 560L445 504" stroke="#473051" stroke-width="3" fill="none"/>
<ellipse cx="406" cy="505" rx="237" ry="117" fill="url(#jly-haze)"/>
<ellipse cx="401" cy="515" rx="81" ry="12" fill="#150d20" opacity=".7"/>
<circle cx="400" cy="454" r="118" fill="url(#jly-glow)"/>
<g stroke="#190f28" stroke-linejoin="round" stroke-width="4">
  <path fill="#bc3144" d="M694 416Q728 397 749 411T800 404Q773 433 748 425C722 418 724 437 690 430M701 425Q737 418 742 436T792 446Q774 465 748 456T701 425"/>
  <path fill="url(#jly-cloth)" d="M715 455Q746 475 764 495Q780 515 812 536V571H571Q572 524 598 488L650 463Z"/>
  <path fill="url(#jly-skin)" d="M637 407L684 397 706 436 696 449 710 465Q690 503 633 483L648 467Z"/>
  <path fill="#170e28" d="M664 393C668 352 717 373 699 398Q732 406 705 453L691 446 672 425 631 417Q624 394 664 393Z"/>
  <path fill="url(#jly-skin)" d="M629 409Q628 425 634 434L624 445 634 448 640 466Q645 477 669 463L683 445Q698 443 696 429Q693 420 682 428L673 408Z"/>
  <path fill="#27162d" stroke="none" d="M675 428l4 15-9-4-4-20-26-10-12 14-8-6 7-15 29-9 29 15zM635 430l18-8 5 3-19 9zM638 435l12-3-6 5zM636 453l12-2-9 5zM651 452q13 5 24-9l-4 12-12 6-12 1z"/>
  <path fill="#ffe096" stroke="none" d="M631 417l5 16-8 12 11 2-1-4 3-3-2-21zM641 460l15 4-11 4zM634 405l10-9 16-3 8-13 13-4-9 6-6 14z"/>
  <path fill="#ee4438" d="M622 403C644 395 669 406 691 414L709 410 706 426 688 426Q649 408 624 417Z"/>
  <path d="M624 406Q650 402 681 415L637 408 624 413Z" fill="#ffae58" stroke="none"/>
  <path fill="#28203d" d="M613 478L629 468 650 486 701 452 728 463Q659 507 643 563H588L633 506Z"/>
  <path fill="#ae5755" stroke="none" d="M617 477l8-4 17 19 63-35 6 5-62 41-43 57h-14l44-59z"/>
  <path fill="url(#jly-cloth)" d="M695 489Q729 467 759 498L815 565H707L668 531Z"/>
  <path fill="#231933" stroke="none" d="M744 501L767 548 729 527 685 533 704 519 742 535 713 500 751 526Z"/>
  <path fill="url(#jly-skin)" d="M555 483L613 514 593 546Q554 535 536 504Z"/>
</g>
<g class="jly-handle">
  <g transform="translate(425 469) rotate(17)"><rect x="0" y="-10" width="178" height="20" rx="7" fill="url(#jly-wood)" stroke="#201122" stroke-width="4"/>
  <path d="M42-10v20m7-20v20m57-20v20m7-20v20m7-20v20m37-20v20m7-20v20" stroke="#462338" stroke-width="4"/></g>
</g>
<path fill="url(#jly-skin)" stroke="#2d1324" stroke-width="3" d="M527 493q-4-16 5-15l4 4q-1-9 6-7l4 4q8-3 11 9l-5 21-14-2-11-5z"/>
<path fill="none" stroke="#8e3540" stroke-width="2.5" d="M536 482l-2 13m12-16-4 19m10-12-3 14"/>
<g class="jly-mallet">
  <g transform="translate(678 509) rotate(27)">
    <path fill="url(#jly-wood)" stroke="#2d152c" stroke-width="4" d="M-238-13L44-7Q52 0 44 7L-238 13Q-249 5-238-13Z"/>
    <path d="M-237-8L-51-5M-211 5l125-3" stroke="#ffd37b" stroke-width="2" opacity=".73"/>
    <path d="M-224-12v24m7-24v24m170-19v14m6-14v14" stroke="#623242" stroke-width="4"/>
  </g>
</g>
<path fill="url(#jly-skin)" stroke="#2d122b" stroke-width="4" d="M712 514L681 492Q672 485 664 489L650 505Q646 513 653 514Q656 520 662 519Q662 526 670 525Q671 532 682 531L706 551Z"/>
<path stroke="#842f39" stroke-width="3" d="M653 514l9-15m0 20 10-16m-2 22 11-17"/>
<path d="M706 506l24 12-17 42h-19l-7-19Z" fill="#3e2c4c" stroke="#1a142b" stroke-width="4"/>
<path d="M709 511l6 2-19 35-3-8Z" fill="#d17c52"/>
<g stroke="#ffb346" stroke-width="2.6" stroke-linecap="round" class="jly-embers">${embers}</g>`;

export const ladle = `<svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="49" fill="#171329" stroke="#ffa457" stroke-width="2"/>
  <circle cx="50" cy="47" r="45" stroke="#745161" stroke-width="4" fill="url(#jly-iron)"/>
  <path d="M10 41Q16 7 52 6L35 14Q20 20 10 41M18 64Q32 84 52 82Q73 80 83 63Q78 87 51 89T18 64" fill="#ffcf53"/>
  <path d="M25 22q20-18 42-8-15-3-26 3z" fill="#fff2a8"/><circle cx="72" cy="24" r="3" fill="#fff7be"/><circle cx="32" cy="70" r="2.5" fill="#fff7be"/>
</svg>`;
