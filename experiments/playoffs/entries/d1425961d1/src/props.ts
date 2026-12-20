import type { Mask, Seat } from './core/game'
import { face, names } from './faces'

const costumes = [
  ['#b7294d', '#f56b65', '#731f40'],
  ['#286775', '#61d8c5', '#213c58'],
  ['#654691', '#ba93e4', '#382658'],
] as const

function puppet(id: Seat) {
  const [silk, flash, shade] = costumes[id]
  return `<svg class="mtq-doll" viewBox="0 0 140 100" width="140" height="100" aria-hidden="true">
  <g stroke="#361b32" stroke-width="3.1" stroke-linejoin="round" stroke-linecap="round">
    <path fill="${shade}" d="M45 25 Q25 41 19 78 Q71 91 118 79 Q107 38 95 25Z"/>
    <path fill="#ffe7bc" d="M49 59 L64 67 L53 92 L43 89Z M73 67 L88 59 L99 90 L87 92Z"/>
    <path fill="#45223b" d="M42 83 L56 89 L55 97 H26 Q23 85 42 83Z M85 89 L98 82 Q118 84 115 96 L86 98Z"/>
    <path fill="#ffcf6f" d="M35 87 L40 82 L44 88 L39 93Z M96 87 L101 81 L106 87 L101 92Z"/>
    <g fill="${silk}">
      <path d="M43 28 Q17 23 15 55 L29 66 L50 48 L86 46 L112 66 L126 56 Q124 23 95 26Z"/>
      <path d="M45 27 L57 50 L39 68 Q55 84 68 71 Q86 84 101 67 L83 50 L96 27Z"/>
    </g>
    <path fill="${flash}" stroke="none" d="M46 43 L31 36 L24 51Z M96 43 L110 35 L117 50Z M59 52 L70 38 L79 52 L70 68Z M44 68 L57 54 L55 73Z M83 54 L97 68 L85 73Z"/>
    <path fill="#ffce70" d="M52 52 H87 L89 58 H50Z M64 54 L70 49 L76 55 L70 61Z"/>
    <path fill="#fff2d0" d="M13 53 L31 60 L25 73 L17 72 L15 68 L11 69 L7 62Z M126 53 L110 60 L114 71 L123 73 L125 68 L130 69 L133 61Z M27 23 Q25 37 39 34 Q40 45 54 41 Q63 52 70 43 Q81 52 88 41 Q101 45 103 34 Q114 37 114 24Z"/>
    <path fill="none" stroke="#b76648" stroke-width="2" d="M47 31 L43 36 M56 32 L54 39 M70 33 V40 M84 32 L87 39 M94 30 L99 35"/>
    <circle cx="70" cy="43" r="4" fill="#ffcf71"/>
  </g></svg>`
}

const dolls = [puppet(0), puppet(1), puppet(2)] as const

export function actor(id: Seat, mask: Mask) {
  return `<span class="mtq-puppet">${dolls[id]}<span class="mtq-head">${face(mask, 132)}</span></span>`
}

export function sign(mask: Mask, bonus: boolean, matching: boolean, center: number) {
  const star = '<svg width="19" height="20" viewBox="-10 -11 20 22" aria-hidden="true"><use href="#mtq-star"/></svg>'
  const outline = matching ? '#94f4d7' : '#ffcb73'
  return `<div class="mtq-sign${matching ? ' mtq-match' : ''}" style="left:${center - 82}px">
    <svg width="164" height="91" viewBox="0 0 164 91" aria-hidden="true">
      <path stroke="#ffc364" stroke-width="3" d="M25 0 V25 M139 0 V25"/>
      <path fill="#692d40" stroke="#34142e" stroke-width="4" d="M16 14 H148 Q150 24 160 25 V70 Q152 70 148 81 H16 Q14 72 4 70 V25 Q13 24 16 14Z"/>
      <path fill="${matching ? '#164546' : '#301930'}" stroke="${outline}" stroke-width="2.3" d="M16 11 H148 Q150 21 160 22 V67 Q152 67 148 78 H16 Q14 69 4 67 V22 Q13 21 16 11Z"/>
      <path stroke="${outline}" stroke-dasharray="2 4" opacity=".65" fill="none" d="M19 16 H144 L155 26 V63 L144 73 H19 L9 63 V26Z"/>
      <circle fill="${matching ? '#73d8c7' : '#ffda96'}" cx="42" cy="44" r="29"/>
      <path stroke="${outline}" fill="#743342" stroke-width="2" d="M77 78 L82 86 L87 78Z"/>
      ${matching ? '<circle cx="147" cy="19" r="12" fill="#92f4d6" stroke="#214646" stroke-width="2"/><path fill="none" stroke="#214646" stroke-width="3" d="M141 19 L146 24 L154 14"/>' : ''}
    </svg>
    <span class="mtq-goal">${face(mask, 57)}</span>
    <strong>${names[mask]}</strong>
    <span class="mtq-stars">${bonus ? '彩蛋' : '主演'}${bonus ? star : star + star}</span>
  </div>`
}

export const finger = `<svg class="mtq-point" width="54" height="55" viewBox="0 0 54 55" aria-hidden="true">
<g stroke="#4b2233" stroke-width="3" stroke-linejoin="round">
  <path fill="#ffce50" d="M20 45 L8 34 Q4 25 14 28 L19 31 V9 Q20 2 26 7 L27 22 Q31 17 35 22 Q40 20 42 25 Q50 24 48 32 L45 43 L40 48Z"/>
  <path stroke="#fffed0" fill="none" stroke-width="3" stroke-linecap="round" d="M22 10 V30 M13 31 L20 39"/>
  <path fill="#ed7859" d="M19 44 L44 44 L45 53 H18Z"/>
  <path fill="none" stroke="#ffea93" stroke-width="2" d="M7 3 L12 9 M2 17 L10 18 M33 10 L39 4"/>
</g></svg>`

export const travel: Record<Mask, { short: string, line: string, effect: string, path: string }> = {
  king: {
    short: '左中交换', line: '御驾出巡', effect: '左边和中间的演员交换位置',
    path: 'M4 9 H29 L24 4 M29 21 H4 L9 26',
  },
  ghost: {
    short: '左右交换', line: '穿墙而过', effect: '左边和右边的演员交换位置',
    path: 'M3 11 Q28-3 53 11 L50 4 M53 19 Q28 33 3 19 L6 26',
  },
  knight: {
    short: '中右交换', line: '冲过了头', effect: '中间和右边的演员交换位置',
    path: 'M27 9 H52 L47 4 M52 21 H27 L32 26',
  },
  fox: {
    short: '全员左移', line: '带头逃跑', effect: '全员左移一格，最左绕到最右',
    path: 'M52 9 H4 L11 3 M4 10 L11 15 M4 18 Q26 32 52 18 L45 17',
  },
  witch: {
    short: '全员右移', line: '施展逆咒', effect: '全员右移一格，最右绕到最左',
    path: 'M4 9 H52 L45 3 M52 10 L45 15 M52 18 Q30 32 4 18 L11 17',
  },
}

export function cardBand(mask: Mask, last: boolean) {
  const action = travel[mask]
  return `<span class="mtq-band">${last ? '' : `<svg width="56" height="30" viewBox="0 0 56 30" aria-hidden="true">
    <g fill="#deb881"><circle cx="4" cy="15" r="2.8"/><circle cx="28" cy="15" r="2.8"/><circle cx="52" cy="15" r="2.8"/></g>
    <path d="${action.path}" stroke="#ffdc84" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
  </svg>`}${last ? '原位定格' : action.short}</span>`
}
