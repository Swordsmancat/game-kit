import { icon } from './artwork';

function kelp(x: number, y: number, size: number, color: string) {
  return `<g transform="translate(${x} ${y}) scale(${size})" fill="${color}">
    <path d="M0 0C-29-33-2-49-18-89-3-81-2-59-6-38Q-8-22 0-20C-4-63 33-76 15-121 46-88 5-59 14-29 25-61 38-44 39-78 51-48 19-28 18 0Z"/>
    <path d="M8 0Q-1-26 9-49M-2-5Q-22-29-23-57M14 0Q19-25 32-37" fill="none" stroke="#72efc2" stroke-width="2" opacity=".2"/>
  </g>`;
}

function fish(x: number, y: number, size: number) {
  return `<g transform="translate(${x} ${y}) scale(${size} ${Math.abs(size)})" fill="#022e4b">
    <path d="M-14 0Q-8-10 7-3L15-8 13 0 15 8 6 3Q-8 10-14 0M-4-5 4-10 3-4Z"/>
    <circle cx="-8" cy="-1" r="1.1" fill="#70d2d0"/>
  </g>`;
}

const seaBubbles = Array.from({ length: 24 }, (_, i) => {
  const x = i % 2 ? 524 + (i * 17) % 24 : 4 + (i * 5) % 36;
  return `<g class="db41-bubbles" style="animation-delay:-${i * 0.3}s">${icon('bubble', x, 124 + (i * 77) % 428, .34 + i % 5 * .15)}</g>`;
}).join('');

export const sea = `<rect width="800" height="560" fill="url(#db41-water)"/>
  <path d="M0 0H800V26Q605 16 488 26T228 24T0 26Z" fill="url(#db41-sky)"/>
  <circle cx="96" cy="21" r="16" fill="#fffed8"/><ellipse cx="96" cy="30" rx="106" ry="74" fill="url(#db41-light)"/>
  <path d="M0 11 25 14 43 20 87 23 112 29H0ZM411 27 464 21 501 10 510 8 524 11 550 3 582 26Z" fill="#288b99"/>
  <path d="M125 11q4-3 7 0 3-4 7-3M144 17q2-3 5 0 2-3 5-2M52 7q4-3 8 1 3-3 6-2" fill="none" stroke="#15465b" stroke-width="1.6"/>
  <path d="M0 25Q53 18 94 25T176 25T270 25T360 25T460 25T550 25V34Q514 26 469 32T379 32T288 32T188 32T86 32T0 32Z" fill="#95fff3"/>
  <path d="M0 25Q53 18 94 25T176 25T270 25T360 25T460 25T550 25" stroke="#effffc" fill="none" stroke-width="3"/>
  <g fill="#b9fff2" opacity=".18"><path d="M72 29 0 159V93L44 29ZM105 29 30 252 149 29ZM198 30 51 467 169 29ZM427 27 342 349 509 26ZM389 26 310 288 370 26Z"/></g>
  <g fill="none" stroke="#cdfff3" opacity=".68" stroke-width="2"><path d="M11 37q18 3 36 0m18-3h14m39 5h29m9-4h18m181 6h28m82-4q36 5 61 1M22 45h12m64-1h12m362 3h17"/></g>
  <g opacity=".48">${fish(480, 53, .9)}${fish(509, 64, .6)}${fish(469, 70, .55)}${fish(22, 287, -.87)}${fish(531, 335, 1.14)}${fish(18, 303, -.53)}</g>
  <path d="M0 487Q67 447 195 486T403 485L580 441V560H0Z" fill="#0c4f5e"/>
  ${kelp(14, 536, 1.3, '#14807c')}${kelp(518, 533, 1.5, '#127575')}${kelp(456, 541, .74, '#1d9789')}
  <path d="M0 521Q80 507 128 526T261 526T384 519T570 514V560H0Z" fill="#12616a"/>
  <path d="M0 535Q84 523 150 541T319 539T451 532T550 523V560H0Z" fill="#082f42"/>
  ${seaBubbles}`;

export const foreground = `<g stroke-linejoin="round">
  ${kelp(17, 568, .8, '#033143')}${kelp(48, 578, .59, '#146766')}${kelp(502, 571, .6, '#167870')}${kelp(539, 569, .92, '#053445')}
  <path d="M0 560V540L21 530 43 536 55 550 96 545 111 560ZM391 560L417 544 444 543 462 551 483 533 510 527 541 543 563 536 582 560Z" fill="#031f32"/>
  <path d="M0 540L21 530 43 536 52 547 28 538 16 543ZM462 551L483 533 510 527 526 536 504 533 482 543Z" fill="#206573"/>
  <g fill="none" stroke-linecap="round"><path d="M70 560Q78 540 66 531L65 521M73 547Q92 541 85 528M72 554Q54 555 52 537M67 533Q56 533 58 525M86 537Q97 537 96 530" stroke="#e86550" stroke-width="5"/>
  <path d="M455 560Q449 542 458 528M453 547Q440 542 444 533M454 552Q468 548 467 537" stroke="#f59462" stroke-width="5"/></g>
  <path d="M142 546 154 547 160 537 162 548 174 551 162 554 157 560 153 554Z" fill="#f58b58" stroke="#ffbf70"/>
  <path d="M214 551L231 546 245 553 196 555ZM303 547L311 543 326 550Z" fill="#186072"/>
</g>`;

function beam(index: number) {
  return `<g transform="translate(0 ${index * 88 - 44})">
    <path d="M-242-6H243L247 6 224 10H-235L-249 5Z" fill="#2c1920" stroke="#061827" stroke-width="3"/>
    <path d="M-246-7H243L242 6H-237L-246 3Z" fill="url(#db41-beam)"/>
    <path d="M-243-7H242M-208-2H-146M-126 3H-83M-48-3H26M95 1H155M171-2H224" stroke="#fbb46b" opacity=".53" stroke-width="1.8"/>
    <path d="M-220 6-212 1-180 2-201-1-183-7M-63 6-39 0-10 1-27-2M99-7 111-1 104 0 116 6M170-7 158-2 187-1" fill="#4f3029"/>
    ${[-234, -80, 80, 234].map(x => icon('screw', x, 0, .77)).join('')}
  </g>`;
}

function cabin(column: number, row: number) {
  const x = (column - 1) * 160;
  return `<g transform="translate(${x} ${row * 88})">
    <rect x="-73" y="-37" width="146" height="74" rx="10" fill="url(#db41-cabin)" stroke="#2e1922" stroke-width="4"/>
    <g stroke="#67a494" stroke-opacity=".14" stroke-width="2"><path d="M-72-16H72M-72 3H72M-72 22H72M-31-35V-16M32-16V3M-46 3V22M42 22V37"/></g>
    <g transform="scale(${(row + column) % 2 ? -1 : 1} 1)"><path d="M-73-37H-37L-73-2ZM73 37H45L73 8Z" fill="#392c30" stroke="#6f4935" stroke-width="3"/>
    <path d="M-69-8-42-35M70 16 50 36" stroke="#bd8552" stroke-width="2" opacity=".53"/>
    <path d="M-69 36V14L-56 10 -39 13 -34 36Z" fill="#112831"/><path d="M-69 17-39 16M-68 30-39 29" stroke="#35615a" stroke-width="3"/></g>
    <ellipse cy="30" rx="57" ry="10" fill="url(#db41-shade)"/>
    <path d="M-31 26H31L33 34H-33Z" fill="#49382f" stroke="#1a2026" stroke-width="2"/>
    <ellipse cy="26" rx="31" ry="5" fill="#152329" stroke="#b68752" stroke-width="2"/>
    <ellipse cy="25" rx="24" ry="3" fill="#020f18"/>
  </g>`;
}

export function ship(floors: number) {
  const bottom = 88 * floors - 44;
  return `<path d="M-240-41H240L244 ${bottom} 226 ${bottom + 11}H-223L-244 ${bottom}Z" fill="url(#db41-hull)" stroke="#051928" stroke-width="7"/>
    <g stroke="#5a372d" stroke-width="5" fill="none"><path d="M-222-47V-71M-129-47V-65M-202-47V-61M148-47V-68M217-47V-72M184-47V-64"/>
    <path d="M-233-65-207-63-178-65-163-59-130-61-119-57M131-59 183-60 231-69" stroke="#945233" stroke-width="4"/></g>
    <path d="M-213-47-245-28-240-5-252 5-246 49-238 57V-41H238V51L247 4 242-38 222-46Z" fill="url(#db41-beam)"/>
    ${Array.from({ length: floors }, (_, row) => `<g>${[0, 1, 2].map(col => cabin(col, row)).join('')}
      ${[-234, -80, 80, 234].map(x => `<g transform="translate(${x} ${row * 88})"><path d="M-7-39H8V40H-7Z" fill="url(#db41-leather)"/><path d="M-4-37V35" stroke="#e9a665" opacity=".45" stroke-width="2"/>
      <path d="M7-23 1-11 3-5-2 13 7-7" fill="#37232b"/><path d="M-8-34H9V-26H-8ZM-8 23H9V31H-8Z" fill="#254047" stroke="#0c232e"/>${icon('screw', x < 0 ? -1 : 1, -29, .58)}${icon('screw', 0, 28, .58)}</g>`).join('')}
    </g>`).join('')}
    ${Array.from({ length: floors + 1 }, (_, index) => beam(index)).join('')}
    <path transform="translate(0 ${bottom})" d="M-223 8H224L202 16 141 13 126 23 94 9 55 15 18 10-6 21-62 13-138 19-135 13-196 15Z" fill="#402628"/>
  `;
}

export function wreckage(floors: number, fresh: boolean) {
  if (floors === 5) return '';
  return Array.from({ length: 5 - floors }, (_, i) => `<g transform="translate(270 ${491 + i * 12})">
    <g ${fresh && i === 0 ? `class="db41-falling" style="--db41-drop:${(floors - 4) * 88 - 22}px"` : ''}>
    ${Array.from({ length: 7 }, (_, j) => `<g transform="translate(${-202 + j * 65 + (i % 2) * 22} ${j % 3 * 9}) rotate(${(i * 31 + j * 37) % 50 - 25})">
      <path d="M-42-7H31L47-1 23 1 39 7H-39L-33 0Z" fill="url(#db41-beam)" stroke="#261e25" stroke-width="2"/>
      ${icon('screw', -23, 0, .7)}</g>`).join('')}</g></g>`).join('');
}
