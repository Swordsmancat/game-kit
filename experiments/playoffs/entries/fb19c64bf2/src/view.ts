import { directions, lakes, moves, remaining, stop, total, type Direction, type State } from './core/game';
import { north, sprites } from './art';
import { shore, tracks, windows, x, y } from './scenery';

const angle = { up: 0, right: 90, down: 180, left: -90 };
const caption = { up: '上', right: '右', down: '下', left: '左' };
const shadow = '<ellipse rx="29" ry="8" fill="#102240" opacity=".23"/>';
const style = `<style>
.lake-trip{width:800px;height:560px;background:#102240;font-weight:750;overflow:hidden}
.lake-trip svg{display:block;touch-action:none}
.lake-trip .forecast{display:none}
.playfield[data-aim] .lake-trip .at-rest{display:none}
${directions.map(d=>`.playfield[data-aim=${d}] .lake-trip .aim-${d}{display:inline}`).join('')}
.lake-trip .waddle{animation:lake-bob 1.7s ease-in-out infinite alternate;animation-delay:var(--phase)}
.lake-trip .sailing{animation:lake-slide var(--travel) cubic-bezier(.24,.69,.39,1) both}
.lake-trip .powder{opacity:0;animation:lake-puff .26s var(--travel) ease-out}
.lake-trip .pack{animation:lake-appear .15s var(--travel) both}
.lake-trip .catch{display:none}
.lake-trip .is-lit{animation:lake-appear .18s var(--light) both}
.lake-trip .exit{animation:lake-flare .6s var(--travel) ease-out}
.lake-trip .block{animation:lake-shake .17s ease-out}
.lake-trip .arch{animation:lake-gleam 1.5s ease-out}
@media(prefers-reduced-motion:no-preference){.lake-trip .catch{display:inline;opacity:0;animation:lake-hop .25s var(--travel) both}}
@keyframes lake-slide{from{transform:translate(var(--dx),var(--dy))}}
@keyframes lake-bob{to{transform:translateY(-2.7px) rotate(3deg)}}
@keyframes lake-puff{0%{opacity:0;transform:scale(.45)}20%{opacity:1}100%{opacity:0;transform:translateY(-12px) scale(1.24)}}
@keyframes lake-appear{from{opacity:0;transform:translateY(-5px)}}
@keyframes lake-hop{0%{opacity:1}55%{opacity:1;transform:translateY(-24px) scale(.9)}100%{opacity:0;transform:translateY(-14px) scale(.44)}}
@keyframes lake-shake{50%{transform:translateY(-5px)}}
@keyframes lake-flare{40%{filter:brightness(1.65)}}
@keyframes lake-gleam{from{transform:translateX(-260px);opacity:.1}40%{opacity:1}to{transform:translateX(400px);opacity:0}}
</style>`;

function header(s: State) {
  return `<g fill="#f1fcff" font-size="20">
    <path fill="#102240" opacity=".85" d="M89 12H704Q725 12 723 31L719 52Q718 68 699 68H95Q75 68 76 48L78 30Q79 13 89 12Z"/>
    <text x="105" y="50" font-size="28" font-weight="900" letter-spacing="4">极光雪橇</text>
    <text x="279" y="48">到家 <tspan fill="#ffe081" font-size="28">${s.home}</tspan> / 6</text>
    <text x="431" y="48">车上 <tspan fill="#62e8cd" font-size="28">${s.aboard}</tspan></text>
    <text x="557" y="48">还剩 <tspan font-size="28" fill="${s.left <= 3 ? '#ff8359':'#ffe081'}">${s.left}</tspan> 划</text>
  </g>`;
}

function status(s: State) {
  const last = s.last;
  if (s.home === total) return '六只都到家了';
  if (!s.left) return `划数用完　${remaining(s)}`;
  if (!last) return '四向划动，接到就停。把六只小企鹅送回灯下';
  if (last.delivered) return `送到 ${last.delivered} 只！沿旧脚印可以一直滑过去`;
  if (last.pickup) return s.waiting ? '接到就停，脚印化开了。再接一只，还是回营？' : '都上车了，把它们送到亮灯的木屋';
  if (s.position === lakes[s.lake]!.camp) return '空车到营也会停车。试试从灯下出发';
  return '贴边停稳。划向小企鹅，借它的脚印刹车';
}

function forecast(s: State, d: Direction) {
  const board = lakes[s.lake]!;
  const to = stop(board, s.position, s.waiting, d);
  const blocked = to === s.position;
  const pickup = board.footprint[to]! & s.waiting;
  const hint = blocked ? '这边被挡住了，换个方向' : pickup ? `向${caption[d]}滑，接到就停`
    : to === board.camp ? s.aboard ? `回到营灯下，送到 ${s.aboard} 只` : '木屋前会停下' : '沿光冰直滑，贴边停下';
  const light = blocked || (!pickup && to !== board.camp) ? `<g transform="rotate(${angle[d]})">
    <path class="block" d="M-24 -37H24" stroke="#f1fcff" stroke-width="6" stroke-linecap="round"/></g>`
    : pickup ? `<use href="#ice-penguin" transform="translate(0 20)scale(1.22)"/>`
    : '<circle r="37" fill="url(#ice-glow)"/><path d="M-10 20v-15a10 10 0 0 1 20 0v15Z" fill="#ffe081"/>';
  return `<g class="forecast aim-${d}">${blocked ? '' : tracks(s.position, to, true)}
    <g transform="translate(${x(to)} ${y(to)})"><circle r="34" fill="none" stroke="#102240" stroke-width="6"/>
    <circle r="34" fill="none" stroke="#ffe081" stroke-width="4" stroke-dasharray="44 9"/>${light}</g>
    <text x="400" y="541" text-anchor="middle" fill="#102240" font-size="21">${hint}</text></g>`;
}

function arrows(s: State, legal: readonly Direction[]) {
  const initial = lakes[s.lake]!.start === 14 ? 'right' : 'left';
  return legal.map(d => `<g transform="rotate(${angle[d]})">
    <path d="M0 -43L10 -31L0 -34L-10 -31Z" stroke="#102240" stroke-linejoin="round" stroke-width="2.8" fill="${!s.last && d === initial ? '#ffe081':'#62e8cd'}"/>
  </g>`).join('');
}

function sled(s: State, travel: number) {
  const board = lakes[s.lake]!;
  const from = s.last?.from ?? s.position;
  const reverse = s.last ? s.last.direction === 'left' || (s.last.direction !== 'right' && x(s.position) > 400) : x(from) > 400;
  const show = Math.min(3, s.aboard);
  const heads = Array.from({length:show}, (_, i) => `<use href="#ice-penguin" transform="translate(${-20+i*10} -7)scale(.46)"/>`).join('');
  const atCamp = s.position === board.camp;
  return `<g transform="translate(${x(s.position)} ${y(s.position)})">
    <g class="sailing" style="--dx:${x(from)-x(s.position)}px;--dy:${y(from)-y(s.position)}px">
      <g transform="translate(0 ${atCamp ? 30:21})scale(${atCamp ? .72:1})">${shadow}
        <g transform="scale(${reverse?-1:1} 1)"><use href="#ice-driver" x="${show?6:0}"/>
          ${show ? `<g class="pack"><path d="M-30 -18H4L0 -5H-27Z" fill="#ff8359" stroke="#102240" stroke-width="2.5"/>${heads}</g>`:''}
        </g>
      </g>
    </g>
    ${travel ? `<g class="powder" fill="#f1fcff">${[-1,1].map(sign=>`<circle cx="${sign*26}" cy="12" r="6"/><circle cx="${sign*31}" cy="2" r="3"/><circle cx="${sign*15}" cy="23" r="4"/>`).join('')}</g>`:''}
  </g>`;
}

export function render(s: State) {
  const board = lakes[s.lake]!, legal = moves(s), last = s.last;
  const distance = last ? Math.hypot(x(last.from)-x(s.position), y(last.from)-y(s.position)) : 0;
  const travel = last ? 132 + distance * .6 : 0;
  const duration = travel + (last?.pickup ? 250 : last?.delivered ? 180 + 70 * last.delivered : last ? 120 : 0);
  const rings = last?.pickup ? 1 : last?.delivered ?? 0;
  const full = s.home === total;
  const camp = `<g transform="translate(${x(board.camp)} ${y(board.camp)+17})">${shadow}
    <use href="#ice-cabin" class="${last?.delivered || (!s.left && s.aboard) ? 'exit':''}"/></g>`;
  const rocks = board.rocks.map(cell=>`<g transform="translate(${x(cell)} ${y(cell)+17})">${shadow}<use href="#ice-rock"/></g>`).join('');
  const flock = board.flock.map((cell,i) => {
    const pickup = last?.pickup && s.position === cell;
    if (!pickup && !(s.waiting & (1 << i))) return '';
    return `<g transform="translate(${x(cell)} ${y(cell)+18})"><g class="${pickup?'catch':''}">${shadow}
      <g fill="#ffe081" stroke="#102240" stroke-width="1.4"><ellipse cx="-10" cy="5" rx="8" ry="4"/><ellipse cx="10" cy="5" rx="8" ry="4"/></g>
      <use href="#ice-penguin" class="waddle" style="--phase:${-.43*i}s"/></g></g>`;
  }).join('');
  const path = last ? tracks(last.from, s.position, false) : '';
  const glow = full ? '<path class="arch" fill="url(#ice-green)" opacity="0" d="M-40 0H700L615 65Q260 259 -40 150Z"/>' : '';
  return `<div class="lake-trip" data-flight="${duration}" data-rings="${rings}" style="--travel:${travel}ms" ${full?'data-chime':''}>
    ${style}<svg viewBox="0 0 800 560" width="800" height="560" role="img" aria-label="四向划动或用方向键接送企鹅。到家 ${s.home} 只，车上 ${s.aboard} 只，剩 ${s.left} 划。">
      ${sprites}${north}${shore}${glow}${header(s)}${windows(s)}${path}${rocks}${camp}${flock}${sled(s,travel)}
      <g class="at-rest"><g transform="translate(${x(s.position)} ${y(s.position)})"><g class="pack">${arrows(s,legal)}</g></g>
      <text x="400" y="541" text-anchor="middle" fill="#102240" font-size="21">${status(s)}</text></g>
      ${legal.length ? directions.map(d=>forecast(s,d)).join(''):''}
    </svg>${legal.map(d=>`<span hidden data-swipe="${d}" data-play="${d}"></span>`).join('')}</div>`;
}
