import { fire, rules, steps, type Bird, type State } from './core/game.js';
import { creatures, nest } from './creatures.js';
import { panel } from './panel.js';
import { coverage, jet, lanes, landscape, point } from './volcano.js';

const motion = `
.drake{--bg:#241830;--main:#a9db79;--hot:#ff7052;--alt:#ffd76c;--ink:#fff4de;position:relative;width:800px;height:560px;isolation:isolate;overflow:hidden;background:var(--bg);color:var(--ink);font:700 16px system-ui,"Microsoft YaHei",sans-serif;user-select:none;outline:none}
.drake svg{display:block;overflow:visible;pointer-events:none}
.drake .dk-pad{all:unset;cursor:pointer;position:absolute;display:block;width:46px;height:46px;border-radius:50%;touch-action:manipulation;outline-offset:1px}
.dk-pad svg{transition:transform .12s}
.dk-pad:hover svg,.dk-pad:focus-visible svg{transform:translateY(-2px) scale(1.08)}
.dk-pad:focus-visible{outline:3px solid white}
.dk-pad:active svg{transform:translateY(2px) scale(.97)}
.dk-preview{display:none}
.dk-aim{opacity:.55;animation:dk-pulse .52s ease-in-out infinite alternate}
.dk-sheen{animation:dk-pulse 1s ease-in-out infinite alternate}
.dk-glint{animation:dk-pulse .86s ease-in-out infinite alternate}
@keyframes dk-pulse{0%{opacity:.31}100%{opacity:.92}}
.dk-blast{transform-origin:0 -108px;animation:dk-fwoosh .44s ease-out both}
@keyframes dk-fwoosh{0%,21%{transform:scale(.1);opacity:0}52%{transform:scale(1);opacity:1}100%{transform:scale(.8,1.18);opacity:0}}
.dk-roost{animation:dk-bounce .24s ease-out both}
@keyframes dk-bounce{from{transform:translate(var(--x),var(--y))}50%{transform:translate(calc(var(--x) * .45),calc(var(--y) * .5 - 16px)) scale(1.12)}85%{transform:translateY(2px) scale(1.13,.84)}to{transform:none}}
.dk-breathe{animation:dk-breathe 1.65s ease-in-out infinite;transform-origin:0 27px}
@keyframes dk-breathe{50%{transform:scale(.98,1.05)}}
.dk-eyes{animation:dk-blink 3.2s linear infinite;transform-origin:0 -10px}
@keyframes dk-blink{0%,71%,75%,100%{transform:none}73%{transform:scaleY(.06)}}
.dk-fin{animation:dk-fin 1.1s ease-in-out infinite alternate;transform-origin:-9px 7px}
@keyframes dk-fin{to{transform:rotate(13deg)}}
.dk-rock{animation:dk-rock 3.5s ease-in-out infinite;transform-origin:0 18px}
@keyframes dk-rock{0%,81%,94%,100%{transform:none}85%{transform:rotate(5deg)}89%{transform:rotate(-6deg)}}
.dk-birth{animation:dk-hatch .52s ease-out both}
@keyframes dk-hatch{from{transform:scale(.48);opacity:0}62%{transform:translateY(-8px) scale(1.14)}to{transform:none;opacity:1}}
.dk-swirl{animation:dk-swirl 24s linear infinite}
@keyframes dk-swirl{to{transform:rotate(360deg)}}
.dk-ash{animation:dk-rise 2.4s linear infinite}
@keyframes dk-rise{0%{transform:translateY(8px);opacity:0}40%{opacity:1}100%{transform:translate(8px,-33px);opacity:0}}
.dk-wing{animation:dk-flap .38s ease-in-out infinite alternate;transform-origin:5px 2px}
@keyframes dk-flap{to{transform:rotate(43deg) scaleY(.88)}}
.dk-alert{animation:dk-alarm .52s ease-in-out infinite alternate}
@keyframes dk-alarm{0%{opacity:.68;transform:translateY(2px) scale(.93)}100%{opacity:1;transform:translateY(-2px) scale(1.06)}}
.dk-hovering{animation:dk-hover 1.18s ease-in-out infinite alternate}
@keyframes dk-hover{to{transform:translateY(-4px) rotate(-4deg)}}
.dk-fly{animation:dk-arrive .25s .16s cubic-bezier(.2,.7,.4,1) backwards}
@keyframes dk-arrive{from{transform:translate(var(--x),var(--y))}to{transform:none}}
.dk-new{animation:dk-hatch .32s .23s ease-out backwards}
.dk-flee{animation:dk-flee .48s ease-out forwards}
@keyframes dk-flee{0%,30%{transform:none;opacity:1}to{transform:translate(var(--x),var(--y)) rotate(-25deg) scale(.35);opacity:0}}
.dk-tally{animation:dk-tally .86s ease-out both;paint-order:stroke;stroke:#472338;stroke-width:5px;fill:#fff7ac;font-size:24px;font-weight:900}
@keyframes dk-tally{0%,20%{opacity:0;transform:scale(.45)}38%{opacity:1;transform:scale(1.14)}78%{opacity:1}100%{opacity:0;transform:translateY(-25px)}}
.dk-thief{animation:dk-steal .92s ease-in-out both}
.dk-theft{animation:dk-snatch .92s steps(1) both}
@keyframes dk-snatch{0%{opacity:0}42%{opacity:1}}
@keyframes dk-steal{from{transform:translate(var(--x),var(--y))}42%{transform:translate(0,-25px)}to{transform:translate(calc(var(--x) * 1.3),calc(var(--y) * 1.3))}}
@media(prefers-reduced-motion:reduce){.drake *{animation-duration:.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important}}
`;

function crow(bird: Bird, action: 'still' | 'fly' | 'new' | 'flee'): string {
  const { lane, ring } = bird;
  const [x, y] = point(lane, 90 + ring * 50);
  const [dx, dy] = point(lane, action === 'flee' ? 92 : 50);
  const facing = (x < 0 ? -1 : 1) * (action === 'flee' ? -1 : 1);
  const danger = ring === 1 && action !== 'flee';
  // On the near side of the ring the alarm sits beside the head, clear of the landing pads.
  const alarmX = y >= 65 ? (x >= 0 ? 30 : -30) : 0;
  const alarmY = y >= 65 ? -13 : -31;
  return `<g transform="translate(${x} ${y})">
    <g class="dk-${action}" style="--x:${dx}px;--y:${dy}px">
      <ellipse cy="18" rx="20" ry="6" fill="#170e23" opacity=".46"/>
      <circle r="24" fill="${danger ? '#ff7052' : '#f6a279'}" opacity="${danger ? '.46' : '.25'}"/>
      <g transform="scale(${facing} 1)">
        <g class="dk-hovering" style="animation-delay:-${lane * .21}s"><use href="#dk-crow"/></g>
      </g>
      ${danger ? `<g transform="translate(${alarmX} ${alarmY})"><g class="dk-alert"><use href="#dk-alert"/></g></g>` : ''}
    </g>
  </g>`;
}

function pad(n: number, active: boolean, fan: boolean): string {
  const rim = active ? '#fff3a1' : '#a97564';
  return `<g>
    <path d="M-21 -5L-12 -16H12L21 -6V11L11 22H-11L-21 12Z" fill="${active ? '#bf4933' : '#281831'}" stroke="#291730" stroke-width="2.7"/>
    <path d="M-19 9L-10 13L-7 20L-14 17Z" fill="${active ? '#ff8145' : '#603749'}"/>
    <path d="M-20 -8L-12 -18H12L20 -8V7L11 16H-11L-20 7Z" fill="${active ? 'url(#dk-ember)' : 'url(#dk-stone)'}" stroke="${rim}" stroke-width="${active ? '2.4' : '1.6'}"/>
    <path d="M-17 -8L-10 -15H7" stroke="${active ? '#fff9ce' : '#ae7b84'}" stroke-linecap="round" stroke-width="2.6" fill="none"/>
    <text text-anchor="middle" y="${active ? '4' : '6'}" fill="${active ? '#422036' : '#f2d9ca'}" font-size="${active ? 19 : 16}" font-weight="900">${n}</text>
    ${active ? `<path d="${fan ? 'M-8 13L-9 8L-4 7L-1 13ZM1 13L4 7L9 8L8 13Z' : 'M-3 13V9L0 6L3 9V13Z'}" fill="#813545"/>` : ''}
  </g>`;
}

function dragon(s: State): string {
  const [x, y] = point(s.position, 92);
  const [prevX, prevY] = point(s.previous?.from ?? s.position, 92);
  const face = x < 0 ? -1 : 1;
  return `<g transform="translate(${x} ${y})">
    <ellipse rx="25" ry="16" cy="11" fill="#23142e" opacity=".8"/>
    <g class="${s.previous ? 'dk-roost' : ''}" style="--x:${prevX - x}px;--y:${prevY - y}px">
      <g transform="translate(${face * 2} -3) scale(${face * .76} .76)"><g class="dk-breathe"><use href="#dk-dragon"/></g></g>
      <rect x="-12" y="14" rx="7" width="24" height="16" fill="#2f3441" stroke="#a9db79" stroke-width="1.7"/>
      <text y="27" font-size="14" font-weight="800" fill="#e5ffad" text-anchor="middle">${s.position}</text>
    </g>
  </g>`;
}

function effects(s: State): string {
  if (!s.previous) return '';
  const { from, hit } = s.previous;
  const strike = fire(from, s.position);
  const [dx, dy] = point(s.stolen ?? s.position, 140);
  return `<g>
    ${strike.map(n => jet(n, strike.length > 1, false)).join('')}
    ${hit.map(bird => {
      const [x, y] = point(bird.lane, 90 + 50 * bird.ring);
      return `${crow(bird, 'flee')}<g transform="translate(${x} ${y})"><text class="dk-tally" text-anchor="middle">+1</text></g>`;
    }).join('')}
    ${s.stolen ? `<g class="dk-thief" style="--x:${dx}px;--y:${dy}px">
      <g class="dk-hovering"><use class="dk-theft" href="#dk-egg" transform="translate(0 30) scale(.78)"/><use href="#dk-crow"/></g>
    </g>` : ''}
  </g>`;
}

export function render(s: State): string {
  const available = rules.moves(s).map(Number);
  const won = s.step === steps && !s.stolen;
  const hits = s.previous?.hit.length ?? 0;
  const arriving = s.step === 0 ? 'still' : s.step % 3 === 0 && !s.stolen ? 'new' : 'fly';
  const buttons: string[] = [];
  const selectors: string[] = [];
  const previews: string[] = [];
  const platforms = lanes.map(n => {
    const [x, y] = point(n, 92);
    if (!available.includes(n)) return `<g transform="translate(${x} ${y})">${pad(n, false, false)}</g>`;
    const lanesHit = fire(s.position, n);
    const fan = lanesHit.length === 2;
    selectors.push(`.drake:has(.dk-p${n}:is(:hover,:focus-visible)) .dk-preview${n}{display:inline}`);
    previews.push(`<g class="dk-preview dk-preview${n}">${lanesHit.map(lane => jet(lane, fan, true)).join('')}</g>`);
    buttons.push(`<button type="button" class="dk-pad dk-p${n}" data-play="${n}" aria-label="${fan ? '短' : '长'}跳到${n}号台，喷火烧${lanesHit.join('、')}号航道" style="top:${y + 257}px;left:${x + 257}px"><svg viewBox="-23 -23 46 46" width="46" height="46" aria-hidden="true">${pad(n, true, fan)}</svg></button>`);
    return `${coverage(s.position, lanesHit)}<circle cx="${x}" cy="${y}" r="24" fill="#ffac33" class="dk-sheen"/>`;
  }).join('');
  return `<div class="drake" tabindex="-1"${s.previous ? ' data-flight="390"' : ''}${hits ? ` data-rings="${hits}"` : ''}${s.step && s.step % 3 === 0 && !s.stolen ? ' data-chime="1"' : ''}>
    <style>${motion}${selectors.join('')}</style>
    <svg width="800" height="560" viewBox="0 0 800 560" xmlns="http://www.w3.org/2000/svg">
      <defs>${creatures}</defs>
      <g transform="translate(280 280)">
        ${landscape}${nest(won, s.stolen)}${platforms}
        ${previews.join('')}
        ${s.birds.map(bird => crow(bird, arriving)).join('')}
        ${dragon(s)}${effects(s)}
      </g>
      <g transform="translate(12 12)">
        <path d="M0 8L8 0H92L100 8V33L92 41H8L0 33Z" fill="#332036" stroke="#ae6547" stroke-width="2"/>
        <use href="#dk-${won ? 'chick' : 'egg'}" transform="translate(20 21) rotate(-12) scale(.8)"/>
        <text x="40" y="26" fill="#fff4de" font-size="15">${won ? '破壳' : '守护'} <tspan fill="#ffd76c" font-size="20">${s.stolen ? 2 : 3}</tspan></text>
      </g>
      ${panel(s)}
    </svg>${buttons.join('')}
  </div>`;
}
