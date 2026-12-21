const lotus = `<g id="wh-petals" stroke-linecap="round" stroke-linejoin="round">
  <path d="M-21-8Q-20 3-17 8Q-12 15 0 14Q12 15 17 8Q20 3 21-8L10-3L8-14L0-7L-8-14L-10-3Z"/>
  <path d="M0 13Q-15 13-14-3Q-4 0 0 7Q4 0 14-3Q15 13 0 13ZM0 14Q-13 9 0-5Q13 9 0 14Z"/>
</g>`;

export const objects = `<defs>
  <linearGradient id="wh-gold" x2="0" y2="1"><stop stop-color="#fff6dc"/><stop offset=".32" stop-color="#ffcf6c"/><stop offset=".78" stop-color="#ffcf6c"/><stop offset="1" stop-color="#ff7162"/></linearGradient>
  <linearGradient id="wh-pink" x2="0" y2="1"><stop stop-color="#fff6dc"/><stop offset=".38" stop-color="#ff7162"/><stop offset="1" stop-color="#ff7162"/></linearGradient>
  ${lotus}
  <g id="wh-lotus">
    <ellipse rx="33" ry="28" cy="-3" fill="url(#wh-glow)"/>
    <ellipse rx="25" ry="6" cy="15" fill="#0d2840" opacity=".8"/>
    <path d="M-28 15q4 4 10 4m35 0q9-1 12-5" stroke="#61d5cd" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M-8 19h15l-4 2H-4ZM-3 23H4L0 26Z" fill="#ffcf6c" class="wh-reflection"/>
    <path d="M-18 7Q-14 22 0 18Q14 22 18 7Z" fill="url(#wh-gold)" stroke="#0d2840" stroke-width="2.6"/>
    <use href="#wh-petals" stroke="#0d2840" stroke-width="4.2" fill="#ff7162"/>
    <path d="M-19-5Q-16 7-8 9L-8 4ZM19-5Q16 7 8 9L8 4Z" fill="#fff6dc" opacity=".67"/>
    <g class="wh-flame">
      <path d="M0-25Q-2-20-6-15C-13-2 7 3 7-11Q7-16 0-25Z" fill="#ffcf6c" stroke="#0d2840" stroke-width="2"/>
      <path d="M1-19Q2-14-2-12T0-6Q6-8 1-19Z" fill="#fff6dc"/>
    </g>
    <path d="M0 12Q-11 14-13-2Q-5-1 0 6Q5-1 13-2Q11 14 0 12Z" fill="url(#wh-pink)" stroke="#0d2840" stroke-width="1.6"/>
    <path d="M0 14Q-11 7 0-4Q11 7 0 14Z" fill="url(#wh-pink)" stroke="#0d2840" stroke-width="1.6"/>
    <path d="M-1 1Q-4 4-3 7" stroke="#fff6dc" stroke-width="1.6" stroke-linecap="round" fill="none"/>
  </g>
  <g id="wh-cross" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-10-8L10 8M-10 8L10-8" stroke="#0d2840" stroke-width="8"/>
    <path d="M-10-8L10 8M-10 8L10-8" stroke="#ff7162" stroke-width="5"/>
    <path d="M-15-10q-15-3-5-6q4 0 5 6M15-10q15-3 5-6q-4 0-5 6M0-12q-6-13 0-13t0 13" fill="#ff7162"/>
  </g>
  <g id="wh-stop" stroke="#0d2840" stroke-linejoin="round">
    ${[-18, -6, 6, 18].map((y, i) => `<rect x="${-57 + i % 2 * 3}" y="${y - 5}" width="113" height="13" rx="5" fill="url(#wh-gold)" stroke-width="2.5"/>`).join('')}
    <path d="M-43-21V23M43-21V23" stroke-width="9" stroke-linecap="round"/>
    <path d="M-43-21V22M43-21V22" stroke="#ff7162" stroke-width="4" stroke-linecap="round" stroke-dasharray="5 1"/>
    <rect x="-37" y="-20" width="74" height="41" rx="10" fill="url(#wh-gold)" stroke-width="2.5"/>
    <path d="M-24-7V8M-15-7V8" stroke-width="5" stroke-linecap="round"/>
    <text x="11" y="9" font-size="24" fill="#0d2840" stroke="none">停</text>
  </g>
  <g id="wh-post" stroke="#0d2840" stroke-width="2">
    <rect x="-6" y="-4" width="12" height="25" rx="3" fill="#ff7162"/>
    <path d="M-9 1L0-7L9 1V6H-9Z" fill="url(#wh-gold)"/>
  </g>
</defs>`;

const bricks = [185, 219, 253, 287, 321, 479, 513, 547, 581, 615].map(x =>
  `<path d="M${x} 420v17h${x < 400 ? 16 : -16}v20"/>`).join('');

export const bridge = `<ellipse cx="400" cy="458" rx="224" ry="15" fill="#0d2840" opacity=".55"/>
  <path d="M180 408L400 390L620 408V460H180Z" fill="#0d2840"/>
  <path d="M181 409Q400 382 619 409V460H454C454 395 346 395 346 460H181Z" fill="#fff6dc" stroke="#0d2840" stroke-width="4"/>
  <path d="M182 418Q400 396 618 418V458H459C459 388 341 388 341 458H182Z" fill="url(#wh-slate)" opacity=".8"/>
  <g fill="none" stroke="#0d2840" stroke-width="2" opacity=".63">${bricks}<path d="M181 437H343M457 437H619"/></g>
  <path d="M331 460C331 379 469 379 469 460H454C454 395 346 395 346 460Z" fill="#fff6dc" stroke="#0d2840" stroke-width="3"/>
  <path d="M335 437l13 5m-2-22 11 8m14-21 5 8m48 0 5-8m14 21 11-8m-2 22 13-5" stroke="#0d2840" stroke-width="3"/>
  <path d="M180 406Q400 377 620 406V417Q400 391 180 417Z" fill="#ff7162" stroke="#0d2840" stroke-width="3"/>
  <path d="M182 409Q400 381 618 409" fill="none" stroke="#fff6dc" stroke-opacity=".85" stroke-width="2"/>
  ${[189, 250, 320, 400, 480, 550, 611].map(x => `<use href="#wh-post" x="${x}" y="${391 + Math.round(((x - 400) / 58) ** 2)}"/>`).join('')}
  <g transform="translate(261 436)">
    <path d="M-58 0Q-39-14-22 0M22 0Q39-14 58 0M-45 7H-27M27 7H45" stroke="#0d2840" stroke-width="4" fill="none" stroke-linecap="round"/>
    <use href="#wh-petals" fill="#ff7162" stroke="#0d2840" stroke-width="2"/>
  </g>
  <g transform="translate(539 428)"><g class="wh-flush">
    <path d="M-63-19L-54-26H54L63-19V19L54 26H-54L-63 19Z" fill="url(#wh-gold)" stroke="#0d2840" stroke-width="4"/>
    <rect x="-57" y="-20" rx="7" width="114" height="40" stroke="#0d2840" stroke-opacity=".45" stroke-width="1.5" fill="none"/>
    <g stroke="#0d2840" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
      ${[-44, -31, -18].map(x => `<path d="M${x}-10v19m-4-5 4 5 4-5"/>`).join('')}
    </g><text x="21" y="9" font-size="24" fill="#0d2840">齐流</text>
  </g></g>`;
