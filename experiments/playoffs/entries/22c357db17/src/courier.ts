import { capacity, limit, type State } from './core/game';

const courier = `<defs>
  <linearGradient id="pf22-map" x2="0" y2="1"><stop stop-color="#fffdea"/><stop offset=".72" stop-color="#fff2cb"/><stop offset="1" stop-color="#ffdf98"/></linearGradient>
  <linearGradient id="pf22-panel" x2=".1" y2="1"><stop stop-color="#503858"/><stop offset="1" stop-color="#2b254b"/></linearGradient>
  <linearGradient id="pf22-glass" x2=".45" y2="1"><stop stop-color="#fffbbb"/><stop offset=".25" stop-color="#76e7d9"/><stop offset="1" stop-color="#4d6ba1"/></linearGradient>
  <g id="pf22-lens">
    <ellipse rx="22" ry="17" fill="#d47d37" stroke="#462443" stroke-width="4"/>
    <ellipse rx="18" ry="13" stroke="#ffe378" stroke-width="3" fill="url(#pf22-glass)"/>
    <path d="M-9 6L0-7M0 7L9-6" stroke="#fffef9" opacity=".81" stroke-width="4.5"/>
  </g>
  <g id="pf22-wings" stroke="#62476d" stroke-width="2.5" stroke-linejoin="round">
    <path d="M0 0C-60-7-77-41-52-48Q-26-55 0-3C-67-47-66 26-3 4Z" fill="url(#pf22-wing)"/>
    <path d="M-49-37Q-33-37-17-14M-44-6Q-37-10-26-7" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/>
  </g>
  <g id="pf22-paw" stroke="#3a1e3f" stroke-width="3">
    <ellipse rx="13" ry="12" fill="#663954"/>
    <path d="M-7 0Q-6-5-2-5" fill="none" stroke="#a06a78" stroke-width="4" stroke-linecap="round"/>
  </g>
</defs>
<g transform="translate(660 90)">
  <g class="pf22-pilot">
    <use href="#pf22-wings" transform="translate(-53 14) rotate(-10)"/>
    <use href="#pf22-wings" transform="translate(57 15) scale(-1 1) rotate(-15)"/>
    <g stroke="#412040" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M25 37Q60 26 82 28T122 12L117 33L129 41Q103 56 73 46T30 56Z" fill="#e34164"/>
      <path d="M48 40Q59 35 88 36T113 31" fill="none" stroke="#ff9986" stroke-width="4"/>
      <ellipse cy="63" rx="45" ry="38" fill="#663346"/>
      <path d="M-39 42Q0 55 44 41L44 58Q8 69-42 60Z" fill="#ffcb47"/>
      <path d="M-48 21C-50 53 27 61 52 31Q55 24 49 18" fill="#ec4671"/>
      <path d="M-31 38Q-1 49 25 41" fill="none" stroke="#ff9c7c"/>
      <g transform="rotate(-7)">
        <path d="M-18-43Q-22-73-47-72M19-40Q28-69 49-67" fill="none" stroke-width="4.5"/>
        <circle cx="-47" cy="-72" r="6.3" fill="#784565"/><circle cx="49" cy="-67" r="6.3" fill="#784565"/>
        <path d="M-58 7Q-67-49-18-55Q41-66 56-20Q63-4 58 11L42 23L-48 20Z" fill="#a65747"/>
        <path d="M-16-51Q-3-55 12-51L19-34H-15Z" fill="#ffae50" stroke="none"/>
        <ellipse rx="55" ry="41" fill="url(#pf22-gold)"/>
        <path d="M-54 4Q-55-8-49-15L-45-4L-34-18L-28-12L-1-20L14-14L30-20L44-8L49-14L55 4L57-29L25-39L-49-35Z" fill="#804045"/>
        <path d="M-52-35L-22-24L2-30L36-23L54-28" stroke="#3b213e" stroke-width="10"/>
        <use href="#pf22-lens" transform="translate(-23 -34) rotate(4)"/>
        <use href="#pf22-lens" transform="translate(23 -34) rotate(-4)"/>
        <ellipse cx="-34" cy="14" rx="10" ry="5" fill="#ff8864" stroke="none"/>
        <ellipse cx="34" cy="14" rx="10" ry="5" fill="#ff8864" stroke="none"/>
        <g fill="#38203d" stroke="none">
          <ellipse cx="-23" cy="3" rx="6.4" ry="9.3"/><ellipse cx="23" cy="3" rx="6.4" ry="9.3"/>
          <circle cx="-25" cy="0" r="2.5" fill="white"/><circle cx="21" cy="0" r="2.5" fill="white"/>
        </g>
        <path d="M-10 13Q0 16 10 13C9 27-9 27-10 13Z" fill="#b3404c" stroke-width="2.8"/>
        <path d="M-5 19Q0 17 5 19Q0 25-5 19" stroke="none" fill="#ff92a0"/>
      </g>
    </g>
  </g>
</g>
<rect x="544" y="147" width="232" height="145" rx="25" fill="#332041" opacity=".64"/>
<rect x="542" y="141" width="236" height="145" rx="24" fill="#c26741" stroke="#472346" stroke-width="4"/>
<rect x="545" y="142" width="230" height="137" rx="21" fill="url(#pf22-panel)" stroke="#ffcf6e" stroke-width="5"/>
<path d="M658 165V219M558 235H762" stroke="#967175" stroke-width="1.5" stroke-dasharray="4 4"/>
<use href="#pf22-paw" transform="translate(591 144) rotate(-16)"/>
<use href="#pf22-paw" transform="translate(729 144) rotate(16)"/>
<g transform="rotate(-1.6 660 414)">
  <path d="M552 306Q653 296 770 306L775 508L751 528H551Z" transform="translate(0 6)" fill="#533056" opacity=".57"/>
  <path d="M552 302Q661 294 770 302Q778 406 775 503L751 526Q655 521 551 526Q543 401 552 302Z" fill="url(#pf22-map)" stroke="#80414b" stroke-width="3"/>
  <path d="M562 314Q664 308 759 314L763 498L744 514H562Z" fill="none" stroke="#e3ac6c" stroke-dasharray="5 5" stroke-width="2"/>
  <path d="M751 526L749 502L775 503Z" fill="#f8b655" stroke="#9b5849" stroke-width="2"/>
  <path d="M628 294H691L688 300L692 305L689 313H625L629 307L625 302Z" fill="#7ed2ae" opacity=".87"/>
</g>`;

export function renderCourier(state: State) {
  const { preview, last, total, sent, changesLeft } = state;
  const done = total === capacity || sent === limit;
  const prompt = done ? total === capacity ? '花海大丰收！' : '末班蜂已归巢'
    : preview ? `预计开 ${preview.count} 朵` : last ? `刚刚开了 ${last.count} 朵` : '点蜜蜂看路线';
  const tip = done ? `最大连锁 ${state.best} 朵`
    : preview ? '再点亮圈蜜蜂出发' : state.guide ? '试试跳动的红蜂' : '点一只蜜蜂预览';
  const sub = done ? `派送 ${sent} 次` : !changesLeft ? '改选用完，选定即锁定'
    : preview ? `点别的改选 · 余 ${changesLeft} 次` : '再点同一只出发';
  const burst = last && last.count >= 6;
  return `${courier}
    <g text-anchor="middle" fill="#fff5da">
      <g font-size="16"><text x="602" y="179">剩余派送</text><text x="716" y="179">已盛开</text></g>
      <g font-size="35" font-weight="900"><text x="602" y="217" fill="#ffdf68">${limit - sent}<tspan font-size="16"> 次</tspan></text>
        <text x="716" y="217" fill="#94e3ae">${total}<tspan font-size="18" fill="#fff5da"> / ${capacity}</tspan></text></g>
      <text x="660" y="263" font-size="18" fill="#ffe2a5">最大连锁　${state.best} 朵</text>
      <text x="660" y="347" fill="#8e3047" font-size="23" font-weight="900">同色分蜂！</text>
      <g transform="translate(592 372)"><use href="#pf22-ball-r"/>
        <path d="M17 0H39M32-6L40 0L32 6M86 0H113M105-6L113 0L105 6M86 0V17M80 11L86 17L92 11" fill="none" stroke="#915552" stroke-width="3" stroke-linejoin="round"/>
        <use href="#pf22-bud-r" transform="translate(62 0) scale(.76)"/>
        <use href="#pf22-flight" transform="translate(131 0)"/>
        <use href="#pf22-flight" transform="translate(86 31) rotate(90) scale(.82)"/>
      </g>
      <text x="618" y="407" fill="#693744" font-size="16">异色开花即停</text>
      <path d="M566 421H753" fill="none" stroke="#ddad7d" stroke-width="2" stroke-dasharray="4 4"/>
      <text class="pf22-word" x="660" y="451" font-size="23" font-weight="900" fill="#176758">${prompt}</text>
      <text x="660" y="477" font-size="17" fill="#462543">${tip}</text>
      <text x="660" y="500" font-size="15" fill="#78444b">${sub}</text>
    </g>
    ${burst ? `<g transform="translate(660 443)"><g class="pf22-burst">
      <path d="M-113-18L-95-15L-90-28L-54-21L-30-32L-6-20L22-32L45-20L84-29L89-16L113-20L103 0L117 22L74 19L61 30L38 21L4 30L-24 21L-55 29L-83 19L-116 23L-104 1Z" fill="#ba355e" stroke="#ffdf68" stroke-width="4"/>
      <text y="8" text-anchor="middle" fill="#fff7d7" font-size="23" font-weight="900">花粉大爆发</text>
      <use href="#pf22-star" x="-82"/><use href="#pf22-star" x="82"/>
    </g></g>` : ''}`;
}
