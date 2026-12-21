import { fullMoon, orders, recipe, type Bread, type Loaf, type State } from './core/game';
import { label, pastry } from './illustration';

const copper = 'url(#mb-copper)';
const ink = '#311b36';
const rackY = (shelf: number) => 252 - 42 * shelf;
export function baked(loaf: Loaf, beat: number) {
  const elapsed = recipe[loaf.bread].beats - (loaf.due - beat);
  const y = rackY(loaf.shelf);
  return `<g transform="translate(0 ${y})">
    <ellipse cx="375" cy="16" rx="29" ry="4" fill="#311b36" opacity=".5"/>
    <g class="mb-rise">${pastry(loaf.bread, 375, -1, 15 + elapsed * 2, elapsed)}</g>
    ${label(445, 5, `第${loaf.due}拍出`, 16)}
  </g>`;
}

const fire = `
  <path d="M298 273H502L494 308H306Z" fill="#582039"/>
  <ellipse cx="400" cy="295" rx="103" ry="20" fill="url(#mb-light)"/>
  ${Array.from({ length: 7 }, (_, i) => `<g transform="translate(${322 + i * 26} 305)">
    <g class="mb-flicker" style="animation-delay:-${i * .17}s">
      <path fill="#fa7972" d="M-12 0Q-17-4-11-19L-7-10Q1-19 0-30Q18-13 11 0Z"/>
      <path fill="#ffc868" d="M-8 0Q-9-7-3-10L-2-6 3-18Q11-4 7 0Z"/>
    </g></g>`).join('')}
  <path stroke="#88373d" stroke-width="6" d="M337 277v27m25-27v27m25-27v27m25-27v27m25-27v27m25-27v27"/>`;

export const oven = `
  <ellipse cx="400" cy="314" rx="155" ry="10" fill="#311b36" opacity=".64"/>
  <g stroke="#311b36" stroke-linejoin="round" stroke-width="4">
    ${[1, -1].map(k => `<g transform="translate(400 0) scale(${k} 1)">
      <path d="M-106 173C-163 135-194 250-105 249V230C-162 230-142 168-105 195Z" fill="${copper}"/>
      <path d="M-140 192Q-134 179-124 180" stroke-linecap="round" stroke="#ffdf96" fill="none"/>
      <path d="M-93 293L-111 318H-77L-61 299Z" fill="${copper}"/>
    </g>`).join('')}
    <path d="M277 288V181Q277 127 330 127H470Q523 127 523 181V288Q523 311 497 311H303Q277 311 277 288Z" fill="${copper}"/>
    <path d="M284 264V180Q284 135 328 135H472Q516 135 516 180V264Z" fill="url(#mb-lip)"/>
    <path d="M297 263V183Q297 146 330 146H470Q503 146 503 183V263Z" fill="url(#mb-tea)"/>
  </g>
  <path d="M303 254L355 150H393L337 257ZM351 255L408 150H425L368 255Z" fill="#c9fff1" opacity=".13"/>
  <path d="M303 256V184Q303 152 330 152H469" fill="none" stroke="#baf5dc" stroke-width="3" stroke-linecap="round" opacity=".58"/>
  <path fill="#311b36" opacity=".47" d="M327 159H476Q492 159 492 178V259H310V180Q310 159 327 159Z"/>
  ${[0, 1, 2].map(i => `<g transform="translate(0 ${rackY(i)})">
    <path fill="url(#mb-honey)" stroke="#311b36" stroke-width="2" d="M306 15H494V21H306Z"/>
    <circle cx="318" cy="0" r="10" fill="#3b364d"/>${label(318, 5, i + 1, 13, '#91d9cc')}
  </g>`).join('')}
  ${fire}
  <rect x="274" y="266" rx="6" width="252" height="12" fill="url(#mb-honey)" stroke="#311b36" stroke-width="3"/>
  <rect x="280" y="303" rx="6" width="240" height="11" fill="url(#mb-lip)" stroke="#311b36" stroke-width="3"/>
  <path d="M384 129Q400 120 416 129M290 289h1M509 289h1" fill="none" stroke="#ffc868" stroke-width="8" stroke-linecap="round"/>
  <use href="#mb-flower" transform="translate(400 136) scale(1.15)"/>`;

export function forecast(bread: Bread, due: number, conflict: boolean, shelf: number) {
  const y = rackY(shelf);
  return `<g class="mb-preview mb-due-${due}">
    ${conflict ? `<circle cx="375" cy="${y}" r="21" fill="#311b36" fill-opacity=".65" stroke="#fa7972" stroke-width="3"/>
      <path d="M364 ${y - 11}l22 22m0-22l-22 22" stroke="#fa7972" stroke-width="6" stroke-linecap="round"/>` : `
      <rect x="333" y="${y - 22}" width="154" height="37" rx="14" fill="#2d4c56" stroke="#fff2d7" stroke-dasharray="5 3" stroke-width="2"/>
      ${pastry(bread, 375, y - 3, 16)}${label(444, y + 3, `第${due}拍出`, 16, '#ffc868')}`}
    <rect x="562" y="276" width="224" height="34" rx="16" fill="${conflict ? '#fa7972' : '#ffc868'}"/>
    ${label(674, 299, conflict ? '同拍撞炉' : `${recipe[bread].name} · 第 ${due} 拍出炉`, 17, ink)}
  </g>`;
}

export function moonTrack(state: State) {
  const cells = Array.from({ length: fullMoon }, (_, i) => {
    const t = i + 1;
    const loaf = state.oven.find(l => l.due === t);
    const now = t === state.beat;
    const past = t <= state.beat;
    const size = t === fullMoon ? 20 : 18;
    const width = Math.round(size * (1 - 2 * t / fullMoon));
    return `<g transform="translate(${95 + i * 52} 350)">
      <circle r="${size + 2}" fill="${now ? '#fff2d7' : past ? '#ffc868' : '#573e5b'}" stroke="${loaf ? '#91d9cc' : now ? '#ffbb53' : '#996076'}" stroke-width="${now ? 4 : 2}"/>
      ${!past ? `<path d="M0-${size}A${size} ${size} 0 0 1 0 ${size}A${Math.abs(width)} ${size} 0 0 ${width > 0 ? 0 : 1} 0-${size}" fill="#ffc868" opacity="${t === fullMoon ? 1 : .32}"/>` : ''}
      ${label(0, 6, t, 17, past || t === fullMoon ? ink : '#fff2d7')}
      ${loaf ? pastry(loaf.bread, 17, -11, 13, 2) : ''}
      ${now ? '<path fill="#fff2d7" d="M-7 29L0 23 7 29Z"/>' : ''}
      ${!past && t <= state.beat + 3 ? `<g class="mb-preview mb-due-${t}"><circle r="23" stroke="${loaf ? '#fa7972' : '#fff2d7'}" stroke-width="4" fill="none"/><path fill="${loaf ? '#fa7972' : '#ffc868'}" d="M-9-30H9L0-21Z"/></g>` : ''}
    </g>`;
  }).join('');
  return `<rect x="9" y="322" width="782" height="57" rx="27" stroke="#b7674f" stroke-width="3" fill="#311b36"/>
    ${label(43, 345, '月拍', 14, '#ffcb89')}${label(43, 367, `${state.beat}/${fullMoon}`, 18)}
    <path d="M93 350H773" stroke="#ac6957" stroke-width="4"/>${cells}`;
}

export function sign(state: State, caption: string) {
  const list: Bread[] = ['星', '卷', '兔'];
  return `<path d="M591 112V145M755 112V145" stroke="#311b36" stroke-width="8"/>
    <path d="M591 112V145M755 112V145" stroke="#ffc868" stroke-width="3"/>
    <rect x="563" y="131" width="221" height="179" rx="21" fill="#512638" stroke="#311b36" stroke-width="6"/>
    <rect x="563" y="128" width="221" height="179" rx="21" fill="#42233d" stroke="url(#mb-honey)" stroke-width="3"/>
    ${label(615, 155, state.night, 19, '#ffc868')}${label(716, 155, `已送 ${state.served}/${orders.length}`, 18)}
    <path d="M582 164H766" stroke="#956051" stroke-width="2"/>
    ${list.map((b, i) => `<g transform="translate(0 ${184 + i * 36})">${pastry(b, 599, 0, 17, 2)}${label(658, 6, recipe[b].name, 17)}${label(734, 6, `烤 ${recipe[b].beats} 拍`, 17, '#91d9cc')}</g>`).join('')}
    <rect x="562" y="276" width="224" height="34" rx="16" fill="#91d9cc"/>
    ${label(674, 299, caption, 16, ink)}`;
}
