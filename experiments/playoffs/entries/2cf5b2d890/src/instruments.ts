import { names, type State } from './core/game';

const frame = `<path d="M617 14H764L781 31V527L764 544H617L600 527V31Z" fill="#031827" stroke="#031827" stroke-width="12"/>
<path d="M617 14H764L781 31V527L764 544H617L600 527V31Z" fill="url(#wr2-plate)" stroke="url(#wr2-metal)" stroke-width="5"/>
<path d="M622 23H759L772 36V522L759 535H622L609 522V36Z" fill="none" stroke="#479297" stroke-width="1.5" opacity=".62"/>
<use href="#wr2-bolt" x="620" y="34"/><use href="#wr2-bolt" x="761" y="34"/><use href="#wr2-bolt" x="620" y="524"/><use href="#wr2-bolt" x="761" y="524"/>
<path d="M613 274H768M613 389H768" stroke="#051a29" stroke-width="4"/>
<path d="M613 276H768M613 391H768" stroke="#306073" stroke-width="1.5"/>
<g text-anchor="middle" font-size="19" fill="var(--ink)"><text x="691" y="53" letter-spacing="3">氧气瓶</text><text x="691" y="306" letter-spacing="2">腰间宝物</text></g>
<path d="M649 89V75H670Q685 75 685 89V101" stroke="#051a2b" stroke-width="8" fill="none"/><path d="M649 89V75H670Q685 75 685 89V101" stroke="#557983" stroke-width="3" stroke-dasharray="2 2" fill="none"/>
<rect x="642" y="69" width="14" height="19" rx="3" fill="url(#wr2-metal)" stroke="#102537" stroke-width="2"/>
<rect x="636" y="65" width="26" height="8" rx="3" fill="url(#wr2-gold)" stroke="#102537" stroke-width="2"/>
<rect x="621" y="82" width="55" height="177" rx="18" fill="url(#wr2-tank)" stroke="#041927" stroke-width="3"/>
<rect x="628" y="90" width="41" height="162" rx="13" fill="#04182b" stroke="#608899" stroke-width="2"/>
<rect x="632" y="246" width="33" height="11" rx="3" fill="url(#wr2-metal)"/>
<rect x="632" y="83" width="33" height="11" rx="3" fill="url(#wr2-metal)"/>
<g transform="translate(691 425)" fill="none" stroke="var(--main)" stroke-linecap="round" stroke-width="3.5"><path d="M0 0V-17M-8 -9L0 -17L8 -9M-26 6Q-20 1 -13 6T0 6T13 6T26 6M-17 13Q-12 9 -6 13T6 13T18 13"/></g>
<g text-anchor="middle" font-size="20"><text x="691" y="472" fill="var(--ink)">带宝回水面</text><text x="691" y="503" fill="var(--alt)" letter-spacing="2">氧要有余</text></g>`;

export function instruments(s: State): string {
  const tint = s.oxygen <= 4 ? 'var(--hot)' : 'var(--main)';
  const bars = Array.from({ length: 13 }, (_, i) => {
    const lit = i < s.oxygen;
    return `<rect x="633" y="${234 - i * 11.4}" width="31" height="8.5" rx="3" fill="${lit ? tint : '#20394b'}"/>`;
  }).join('');
  const belt = [0, 1, 2].map((i) => {
    const item = s.bag[i];
    const reveal = s.last?.kind === 'take' && item === s.last.relic;
    return `<g transform="translate(${641 + i * 50} 347)">
      <circle r="22" fill="#071d2e" stroke="${item ? '#d0a64f' : '#45727e'}" stroke-width="2" ${item ? '' : 'stroke-dasharray="4 4"'}/>
      ${item ? `<g ${reveal ? 'class="wr2-arrive"' : ''}><use href="#wr2-${item}" transform="scale(.77)"/></g>` : '<path d="M-6 0H6M0 -6V6" stroke="#365567" stroke-width="3" stroke-linecap="round"/>'}
    </g>`;
  }).join('');
  return `<g role="img" aria-label="余氧 ${s.oxygen}，携带${s.bag.length ? s.bag.map(t => names[t]).join('、') : '零件宝物'}">${frame}${bars}
    <rect x="635" y="96" width="6" height="149" rx="3" fill="#fff" opacity=".19"/>
    <g text-anchor="middle">
      <text x="725" y="140" font-size="54" font-weight="900" fill="${tint}">${s.oxygen}</text>
      <text x="725" y="165" font-size="15" fill="#a2c8ce">剩余氧气</text>
      <g fill="var(--ink)" font-size="16"><text x="725" y="208">摆荡 −1</text><text x="725" y="235">拾取 −1</text></g>
    </g>
    <path d="M616 347H765" stroke="#061b2e" stroke-width="17"/><path d="M616 347H765" stroke="#805139" stroke-width="11"/>
    ${belt}
  </g>`;
}
