import { cream, flame, glint, honey, ink, mint, names, rabbit, red, tag, text } from './art';
import { closed, closing, count, type Bakery } from './core/game';

function night(beat: number, served: number) {
  const moon = 42 - beat * 1.2;
  let lights = '';
  for (let i = 0; i < closing; i++) {
    const x = 232 + i * 26;
    const y = 31 + 10 * Math.sin(i / 11 * Math.PI);
    lights += `<g transform="translate(${x} ${y})"><circle r="10" fill="${i < beat ? honey : '#482849'}" stroke="${i < beat ? cream : '#a46574'}" stroke-width="2"/>
      ${i < beat ? glint(0, 0, 7) : i === beat ? `<circle class="next-moon" r="11" stroke="${mint}" stroke-width="3"/>` : ''}</g>`;
  }
  return `<defs>
    <linearGradient id="bun-sky" x2="0" y2="1"><stop stop-color="#311b36"/><stop offset="1" stop-color="#a45368"/></linearGradient>
    <linearGradient id="bun-glow" x2="0" y2="1"><stop stop-color="#321934"/><stop offset="1" stop-color="#9f4549"/></linearGradient>
    <linearGradient id="bun-wood" x2="0" y2="1"><stop stop-color="#ffcd87"/><stop offset="1" stop-color="#db845d"/></linearGradient>
    <pattern id="bun-table" width="200" height="61" patternUnits="userSpaceOnUse"><rect fill="#824053" width="200" height="61" stroke="none"/><path stroke="#50283e" d="M0 2H200M53 3V61"/><path stroke="#a15359" stroke-width="2" d="M0 29Q15 18 45 29M68 18Q129 10 191 16M61 38C124 35 131 57 200 44M1 48H17M82 26H142"/></pattern>
    <clipPath id="bun-moon"><circle r="22"/></clipPath>
  </defs><path fill="url(#bun-sky)" stroke="none" d="M0 0H800V186H0Z"/>
    <path fill="#794568" stroke="none" d="M0 79Q36 47 74 85Q87 71 111 93Q182 63 244 100Q269 72 296 80Q353 43 410 88Q432 73 456 93Q510 66 575 83Q605 40 645 81Q681 65 712 91Q758 56 800 61V158H0Z"/>
    ${[14, 194, 215, 281, 369, 414, 488, 540, 605, 773].map((x, i) => glint(x, [58,20,57,15,23,12,59,17,55,14][i]!, i % 2 ? 4 : 6, honey)).join('')}
    <path stroke="#aa6d78" stroke-width="2" d="M213 27Q383 58 557 27"/>${lights}
    <g transform="translate(569 ${moon})"><circle r="28" fill="#ffc86826" stroke="none"/><circle r="22" fill="${honey}" stroke="${cream}"/>
    ${beat < closing ? `<g clip-path="url(#bun-moon)"><circle r="23" cx="${7 + 3 * beat}" cy="-5" fill="#533059" stroke="none"/></g>` : '<path stroke-width="2" d="M-11 0q3-5 6 0M5 0q3-5 6 0M-3 5q3 4 6 0"/>'}
    ${glint(-17, -12, 6)}</g>
    ${text(104, 33, '月兔烘焙坊', 28, honey)}${text(104, 57, '满月前交齐八份', 16)}
    ${text(652, 31, `剩 ${closing - beat} 拍`, 21)}${text(732, 31, `交 ${served}/8`, 20, mint)}
    ${text(696, 55, '一 炉 两 响', 16, honey)}
    <path fill="url(#bun-table)" stroke="none" d="M0 142H800V560H0Z"/><path fill="#cc6956" d="M0 138H800V204H0Z"/><path stroke="#ffc888" d="M0 141H800"/>`;
}

function tickets(s: Bakery) {
  const end = closed(s);
  return s.goals.map((goal, id) => {
    const rank = s.queue.indexOf(id);
    const side = s.oven.findIndex(piece => piece?.id === id);
    const delivered = rank < 0 && side < 0;
    const lean = !end && (rank === 0 || rank === 1);
    const color = delivered ? mint : s.char[id] ? '#ffad90' : lean ? honey : cream;
    const label = delivered ? '已交付' : s.char[id] ? end ? '烤焦退回' : `排${rank + 1} · 焦` : side >= 0 ? end ? `欠${goal - s.oven[side]!.heat}火` : side ? '右炉' : '左炉' : end ? '未入炉' : `排第 ${rank + 1}`;
    const fresh = delivered && s.last.some(item => item?.id === id);
    return `<g transform="translate(${16 + id * 96} 70)">
      <path fill="#512a3c" d="M5 68H91V128L48 132L5 128Z"/>
      <path fill="${color}" d="M3 65H93L91 125L48 130L5 125Z"/>
      <g class="${fresh ? 'bun-receive' : ''}">${rabbit(id, goal, lean ? (id < 4 ? 1 : -1) : 0, delivered)}</g>${tag(15, 42, id)}
      ${s.char[id] ? `<path fill="#774040" d="M6 80L19 85L27 80L38 85L54 80L69 84L80 80L90 85V101H6Z" stroke="none"/>${text(48, 98, `焦 ${s.char[id]}/${goal}`, 16)}` : text(48, 98, `${names[goal]} ${goal}火`, 15, ink)}
      ${delivered ? `<g class="${fresh ? 'bun-stamp' : ''}"><path stroke="#276353" stroke-width="5" d="M13 113L20 120L32 106"/>${text(59, 120, label, 15, ink)}</g>` : text(48, 120, label, 16, ink)}
    </g>`;
  }).join('');
}

function tray(y: number) {
  return `<g transform="translate(107 ${y})"><rect x="-79" y="-53" width="158" height="111" rx="21" fill="#a95145"/>
    <rect x="-79" y="-57" width="158" height="110" rx="21" fill="#ffdc9a"/>
    <rect x="-71" y="-49" width="142" height="92" rx="15" fill="#de9766" stroke="#ba6a54"/>
    <path fill="#ffebbf" stroke="none" d="M-56-12Q-62-28-20-25Q-1-44 27-27Q60-26 53-7Q69 10 43 16Q15 25-20 19Q-66 24-56-12"/>
    <path d="M-61 16h2M57-32h1M-39-34h1M48 24h3M-48 29h1M-54 24h1" stroke-width="5" stroke="${cream}"/></g>`;
}

function board(s: Bakery) {
  const end = closed(s), won = count(s) === 8;
  return `<rect x="16" y="217" width="182" height="335" rx="22" fill="#522938"/><rect x="16" y="211" width="182" height="335" rx="22" fill="url(#bun-wood)" stroke-width="4"/>
    <path stroke="#bc6554" stroke-width="2" d="M24 361q67 9 140 0M48 371q23-3 68 0M182 292v50M33 231q52 3 126-6M39 515q13-5 74-1M25 251v40M169 522h13"/>
    ${end ? `<path stroke="#713847" stroke-width="5" d="M49 316L108 244L170 316"/><circle cx="108" cy="245" r="8" fill="${honey}"/>
      <rect x="25" y="302" width="164" height="181" rx="16" fill="${cream}"/>
      <g transform="translate(58 228)">${rabbit(0, 3, 0, won)}</g>
      ${text(107, 345, won ? '八份都出炉了' : '满月到了', 21, ink)}${text(107, 391, won ? `用时 ${s.beat} 拍` : `还差 ${8 - count(s)} 份`, 25, '#a34246')}
      ${text(107, 430, won ? '月兔抱着面包' : '看看客签上', 16, ink)}${text(107, 455, won ? '回家赏月啦' : '还差哪一火', 16, ink)}` : `${text(107, 236, '备料台', 18, ink)}${tray(301)}${tray(447)}${text(107, 531, '拖面坯入空位', 18, ink)}`}`;
}

function hearth() {
  let bricks = '';
  for (const x of [221, 623]) {
    for (let y = 288; y <= 490; y += 40) bricks += `<rect x="${x - 9}" y="${y}" width="18" height="38" rx="5" fill="${y % 80 === 8 ? '#ff9d73' : '#df5a59'}" stroke="#8d3546" stroke-width="2"/>`;
  }
  return `<path stroke-width="6" fill="#ab454b" d="M210 535V305Q210 209 333 209H511Q634 209 634 305V535Q634 548 620 548H224Q210 548 210 535Z"/>
    <path fill="${red}" d="M211 308Q209 214 332 210H511Q630 214 633 308L608 316Q608 253 542 253H302Q236 253 236 316Z"/>
    <path stroke="#9e404a" stroke-width="4" d="M217 267l27 9M237 238l21 25M267 221l13 32M627 267l-27 9M607 238l-21 25M577 221l-13 32"/>
    <path stroke="#ffb687" stroke-width="5" d="M222 264Q236 230 283 222M621 264Q608 230 561 222"/>${bricks}
    <rect x="229" y="252" width="386" height="222" rx="27" fill="url(#bun-glow)" stroke-width="6"/>
    <path fill="${honey}" d="M297 220Q423 209 547 220L540 248Q419 241 304 248Z"/>${text(422, 239, '每拖一次，全炉同烤', 20, ink)}
    ${glint(284, 236, 9)}${glint(560, 236, 9)}
    <path d="M422 274V454" stroke="#b75950"/>
    ${flame(299, 448, .8)}${text(343, 455, '+1', 24, honey)}${flame(483, 448, .72)}${flame(502, 448, .85)}${text(543, 455, '+2', 24, honey)}
    <rect x="216" y="463" width="412" height="27" rx="10" fill="#f69b69"/>${text(422, 483, '拖到另一边换位', 17, ink)}
    <path fill="#57263c" stroke-width="4" d="M276 539V515Q276 497 304 497H540Q568 497 568 515V539Z"/>
    <path stroke="#ff9169" stroke-width="6" d="M302 532H544"/>
    <g class="bun-flicker">${[317, 342, 501, 526].map((x,i) => flame(x, 522, i % 2 ? .84 : 1)).join('')}</g>
    ${text(422, 524, '火 口', 19, honey)}${glint(376, 518, 6)}${glint(467, 518, 6)}`;
}

function sidebar(s: Bakery) {
  const receipt = s.last.map((piece, side) => {
    if (!piece) return '';
    const goal = s.goals[piece.id]!, total = piece.heat + side + 1;
    const label = total > goal ? `超${total - goal}火` : total === goal ? '出炉' : `欠${goal - total}火`;
    return `<g transform="translate(649 ${419 + side * 60})">
      ${text(67, 15, `${side ? '右' : '左'}炉 · ${piece.id + 1}号`, 16, ink)}${text(67, 38, `${piece.heat}+${side + 1}=${total}  ${label}`, 16, total > goal ? '#a03439' : total === goal ? '#186357' : ink)}</g>`;
  }).join('');
  return `<path d="M660 286C652 198 782 198 771 286" stroke-width="14"/><path d="M660 286C652 198 782 198 771 286" stroke="#fbac63" stroke-width="7"/>
    <path fill="#ba5946" d="M650 283H780L767 342Q714 357 663 342Z"/>
    <path stroke="#ffb464" stroke-width="6" d="M657 303Q720 318 773 303M662 322Q717 337 768 322M676 298L684 341M698 301L701 345M732 301L730 344M755 300L749 341"/>
    <rect x="646" y="281" width="138" height="19" rx="8" fill="${honey}"/>
    <rect x="659" y="316" width="112" height="33" rx="11" fill="${cream}"/>${text(715, 339, '拖柴添火', 18, ink)}
    <rect x="646" y="376" width="138" height="170" rx="15" fill="#b06555"/>
    <path fill="#ffe3ae" d="M652 383H778V539L766 533L754 539L743 533L730 539L717 533L704 539L691 533L678 539L665 533L652 539Z"/>
    <rect x="656" y="368" width="118" height="39" rx="11" fill="#662f42"/>${text(715, 394, s.beat ? `第 ${s.beat} 拍` : '上一拍', 18, honey)}
    <path stroke="#bc8360" stroke-dasharray="3 5" stroke-width="2" d="M662 468H768"/>${receipt}`;
}

export function scene(s: Bakery) {
  return night(s.beat, count(s)) + tickets(s) + board(s) + hearth() + sidebar(s);
}
