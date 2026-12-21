export const inks = ['#ff5944', '#ffcc27', '#2581eb'] as const;
const folds = ['#b92234', '#d4750b', '#2148aa'];
const signs = [
  '<circle cx="4" cy="-4" r="3.6"/>',
  '<path d="M4-10l4 6-4 5-4-5Z"/>',
  '<path d="M-1-6h10v2H-1zm0 4h8v2H-1Z"/>',
];
const pennants = inks.map((ink, i) => `<g id="kp-flag${i}">
  <path d="M-11-11H15L9-4L15 4Q8 3 2 6L-11 8Z" fill="${ink}" stroke="#14304b" stroke-width="2.2" stroke-linejoin="round"/>
  <path fill="${folds[i]}" d="M-10 7V-8Q-6-10-2-9L-1 4Z"/>
  <path fill="#fff" opacity=".55" d="M-9-10h21l-2 2Q-3-9-9-6Z"/>
  <path d="M-12-13V13" stroke="#14304b" stroke-width="5" stroke-linecap="round"/>
  <path d="M-12-13V12" stroke="#ffdd76" stroke-width="2.3" stroke-linecap="round"/>
  <circle cx="-12" cy="-13" r="2.8" fill="#ffdf77" stroke="#63303a" stroke-width="1.6"/>
  <g fill="${i === 1 ? '#95431b' : '#fffdde'}">${signs[i]}</g>
</g>`).join('');

export const paper = `<defs>${pennants}
  <linearGradient id="kp-gold" x2="0" y2="1"><stop stop-color="#fff8ab"/><stop offset=".45" stop-color="#ffda4e"/><stop offset="1" stop-color="#ff8825"/></linearGradient>
  <linearGradient id="kp-vermillion" x2="0" y2="1"><stop stop-color="#ffad35"/><stop offset=".36" stop-color="#ff5735"/><stop offset="1" stop-color="#a3133b"/></linearGradient>
  <g id="kp-door">
    <circle r="20" fill="#d2811d" stroke="#a14d20" stroke-width="1.7"/>
    <circle r="19" fill="url(#kp-gold)"/><circle r="14.8" fill="#185c72" stroke="#b86817" stroke-width="1.5"/>
    <path d="M-10-7l7 7-7 7M0-7l7 7-7 7" fill="none" stroke="#ffdd48" stroke-width="4.4" stroke-linejoin="round"/>
    <path d="M-28-8h9m-14 7h12m-8 7h9M13-17l2-7 2 7 6 2-6 2-2 6-2-6-6-2Z" stroke="#fffad0" stroke-width="2" stroke-linecap="round" fill="#fffad0"/>
  </g>
  <path id="kp-bow" stroke="#552a3f" stroke-width="1.4" stroke-linejoin="round" d="M0 0L-9-6Q-12 0-9 6ZM0 0L9-6Q12 0 9 6Z"/>
  <path id="kp-star" fill="#fffede" d="M0-11L2-2L10 0L2 2L0 11L-2 2L-10 0L-2-2Z"/>
  <g id="kp-wing">
    <path d="M5-10Q15-24 33-23L25-17L30-17L22-9L25-8Q18 0 7 3L1-1Z" fill="#15314c" stroke="#142d47" stroke-width="3.2" stroke-linejoin="round"/>
    <path fill="url(#kp-vermillion)" d="M5-9Q15-22 31-22Q22-12 10-7L7-1Z"/>
    <path fill="#ffe390" d="M7-9Q16-17 26-19L18-14Q24-13 28-16Q21-8 11-8L8-3Z"/>
    <path fill="#24ccc6" d="M10-5L20-8L13-3Z"/>
    <path fill="#fc6647" d="M2 9Q11 9 19 26L6 20L-2 25Z" stroke="#132d4a" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M4 14L13 22L6 19L3 21Z" fill="#ffd951"/>
  </g>
  <g id="kp-kite">
    <use href="#kp-wing"/><use href="#kp-wing" transform="scale(-1 1)"/>
    <path fill="url(#kp-vermillion)" stroke="#142e49" stroke-width="3" d="M0-25Q18-12 12-1L0 19L-12-1Q-18-12 0-25Z"/>
    <path fill="#ffea83" d="M0-24L3-14L0-9L-3-14ZM-10-2L0 4L10-2L0 15Z"/>
    <path d="M-11-13Q-4-13-1-7Q-10 0-11-13ZM11-13Q4-13 1-7Q10 0 11-13Z" fill="#fffbe1" stroke="#132e49" stroke-width="1.7"/>
    <circle cx="-5.5" cy="-8" r="2.5" fill="#14304b"/><circle cx="5.5" cy="-8" r="2.5" fill="#14304b"/>
    <path fill="#123750" d="M-4-4L0-7L4-4L0 1ZM-6 3L0 6L6 3L0 10Z"/>
    <circle cy="-15" r="2" fill="#fff7c0"/>
  </g>
</defs>`;

export const rotor = `<svg viewBox="-22 -22 44 44" width="36" height="36" aria-hidden="true">
  <circle r="19.5" fill="#15516a" stroke="#fffbe1" stroke-width="2"/>
  <g class="kp-spin">${[0, 90, 180, 270].map((a, i) => `<g transform="rotate(${a})"><path fill="${i % 2 ? '#5ed5dc' : '#fff8d9'}" d="M0 0Q-10-1-11-12L2-16Q-3-8 0 0Z"/><path fill="${i % 2 ? '#2a9aa9' : '#efad2b'}" d="M0 0Q-4-5 2-16Q10-5 0 0Z"/></g>`).join('')}</g>
  <circle r="4.4" fill="#ff9d32" stroke="#14304b" stroke-width="1.6"/>
</svg>`;
