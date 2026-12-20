import type { Mask } from './core/game'

export const names: Record<Mask, string> = {
  king: '国王', ghost: '幽灵', knight: '骑士', fox: '狐狸', witch: '女巫',
}

// One block print per character. The same plates are used in the hand,
// the hanging signs, the puppets and the miniature stage previews.
const fox = `
<path fill="#ffb04b" d="M11 57 Q3 36 7 7 Q26 12 41 33 Q58 29 78 32 Q95 10 114 6 Q117 34 109 55 L118 66 L104 68 L111 80 L93 82 L97 89 Q84 90 69 108 Q61 119 52 109 L24 90 L28 85 L9 80 L17 71 L3 67Z"/>
<path fill="#ed613b" stroke="none" d="M9 62 Q12 42 25 43 L11 14 L39 38 Q60 34 80 37 L110 12 L97 41 L108 58 L113 63 L96 62 L103 69 L62 102 L14 67 L22 64Z"/>
<path fill="#512539" d="M16 23 Q26 29 33 41 L20 47Z M103 24 L100 46 L86 41Z"/>
<path fill="#fff0c9" stroke="none" d="M14 74 L33 73 L25 68 Q46 66 60 96 Q74 64 95 68 L87 74 L103 74 Q79 90 65 106 L56 106 Q40 87 14 74"/>
<path fill="#402033" d="M22 49 Q28 55 40 55 Q50 56 52 67 Q30 68 22 49Z M98 49 Q92 55 80 55 Q70 56 68 67 Q90 68 98 49Z"/>
<path stroke="#91f9e1" stroke-width="4" d="M37 59 L42 62 M82 59 L77 62"/>
<path fill="#ffdb77" stroke="none" d="M60 37 L69 48 L60 70 L51 48Z M44 39 L52 54 L34 43Z M76 39 L68 54 L86 43Z"/>
<path fill="#492039" d="M52 96 Q60 92 68 96 Q66 103 60 104 Q54 103 52 96"/>
<path fill="none" stroke-width="2" d="M60 104 V109 M30 78 L11 91 M37 81 L24 96 M91 78 L110 91 M83 81 L96 96"/>
<path fill="#ffcb6e" stroke="none" d="M25 50 L45 50 L44 53Z M95 50 L75 50 L76 53Z M59 78 L61 78 L60 91Z"/>`

const king = `
<path fill="#de6939" d="M20 44 Q2 54 14 68 Q1 84 23 88 Q21 102 38 100 L60 116 L81 99 Q103 103 98 88 Q119 84 106 66 Q117 53 99 44Z"/>
<path fill="#ffd774" d="M19 46 L100 46 L94 78 L60 102 L25 78Z"/>
<path fill="#f69c4d" stroke="none" d="M60 50 H98 L87 80 L60 95Z"/>
<path fill="#552138" d="M23 57 L51 61 L51 70 Q33 77 23 57Z M96 57 L69 61 L69 70 Q87 77 96 57Z"/>
<path stroke="#fff1bd" stroke-width="4" d="M38 63 L42 64 M81 63 L77 64"/>
<path fill="#ffeac1" d="M59 77 C47 67 30 96 20 76 Q16 103 59 89 Q103 103 101 76 C90 96 74 67 59 77Z"/>
<path fill="#fff4ca" d="M61 55 L68 78 L58 82 L53 78Z M52 94 L60 111 L68 94Z"/>
<path fill="#ffcd42" d="M17 50 L8 16 L35 33 L40 15 L49 24 L60 5 L73 24 L83 14 L86 33 L112 16 L101 50 Q62 56 17 50Z"/>
<path fill="#ef8933" stroke="none" d="M22 46 L16 28 L38 41 L42 26 L50 38 L60 17 L69 38 L80 25 L84 42 L105 28 L98 46Z"/>
<path stroke="#fff5bd" fill="none" stroke-width="4" d="M21 44 Q60 50 99 44"/>
<path fill="#bc294e" d="M60 26 L72 40 L60 53 L48 40Z"/>
<path fill="#ffb799" stroke="none" d="M59 31 L59 43 L53 40Z"/>
<g fill="#ffeaa6"><circle cx="9" cy="15" r="5"/><circle cx="111" cy="15" r="5"/><circle cx="60" cy="6" r="4"/></g>`

const ghost = `
<path fill="#b5ece9" d="M7 98 Q20 83 16 60 C7 12 47 5 71 8 Q90 10 99 4 Q98 13 85 21 Q108 32 104 66 Q102 87 115 100 Q100 105 89 94 Q90 108 76 114 Q67 105 58 104 Q42 104 37 115 L29 96 Q24 104 7 98Z"/>
<path fill="#fff6d8" stroke="none" d="M16 93 Q24 78 20 51 Q18 21 47 15 Q61 11 76 16 L67 22 Q91 22 96 52 Q98 79 104 87 L86 80 L80 97 L69 89 L62 98 L42 93 L38 103 L32 83Z"/>
<path fill="#79ced8" stroke="none" d="M25 44 Q37 27 51 43 Q56 33 68 34 Q94 33 92 57 Q87 85 64 73 L58 80 L51 73 Q25 84 25 44"/>
<path fill="#302541" d="M29 55 C31 37 54 39 51 57 C50 71 26 78 29 55Z M68 54 C67 38 88 36 89 55 C90 73 70 72 68 54Z"/>
<ellipse fill="#312744" cx="59" cy="86" rx="7" ry="10"/>
<g fill="#fefada" stroke="none"><circle cx="43" cy="51" r="4"/><circle cx="81" cy="49" r="4"/></g>
<path stroke="#533650" fill="none" stroke-width="3" d="M31 36 Q43 36 48 28 M70 28 Q76 34 85 33"/>
<path fill="#ff9284" stroke="none" d="M23 71 L39 69 L34 76Z M80 70 L94 68 L87 75Z"/>`

const witch = `
<path fill="#a95096" d="M30 45 Q6 64 19 76 L5 92 Q20 102 33 93 L28 107 L59 101 L84 112 L83 99 Q100 108 113 94 L101 76 Q108 58 87 41Z"/>
<path fill="#88d7b2" d="M27 51 L93 47 L92 80 L73 105 L61 114 L37 96 L24 72Z"/>
<path fill="#ceeca6" stroke="none" d="M31 62 L66 56 L62 109 L40 92Z"/>
<path fill="#3a1b40" d="M23 63 L52 73 Q45 86 23 63Z M98 58 L69 72 Q79 85 98 58Z"/>
<path fill="#81c698" d="M59 64 L67 86 L48 88 L56 81"/>
<path fill="#9d2d61" stroke-width="2" d="M48 94 L55 98 L79 87 Q62 106 48 94Z"/>
<circle fill="#472539" stroke="none" cx="79" cy="81" r="2"/>
<path fill="#8052ac" d="M23 46 Q42 10 84 5 L101 24 L78 20 L90 43 Q109 42 118 50 Q68 67 3 57 Q3 51 23 46Z"/>
<path fill="#542965" stroke="none" d="M9 55 L84 41 L67 18 L84 10 L95 20 L77 16 L87 44 L109 50 Q61 63 9 55"/>
<path fill="#ffb945" d="M24 45 L31 35 L83 29 L89 42 Q56 50 24 45Z"/>
<path fill="#fff0a0" stroke-width="2" d="M63 24 A14 14 0 1 0 75 43 Q53 44 63 24Z"/>
<path fill="#ffdf7b" d="M23 79 L28 90 L21 96 L16 89Z M97 77 L104 88 L98 96 L92 89Z"/>`

const knight = `
<path fill="#da4260" d="M53 33 C39 9 82 -8 102 12 Q112 19 111 41 L102 35 L96 41 Q89 21 71 27 L70 39Z"/>
<path stroke="#ffab72" stroke-width="3" fill="none" d="M59 28 Q75 3 98 20 L104 28 M86 11 L82 16"/>
<path fill="#659bbf" d="M19 64 Q18 27 58 23 Q99 24 101 64 L93 96 L60 115 L25 95Z"/>
<path fill="#aed9d9" stroke="none" d="M25 59 Q25 33 58 28 L57 100 L30 87Z"/>
<path fill="#ffbd61" d="M50 28 L60 20 L70 28 L65 57 L55 57Z"/>
<path fill="#31415f" d="M13 49 L60 59 L107 49 L97 77 L60 83 L24 76Z"/>
<path stroke="#ffebae" stroke-width="4.5" d="M27 61 L49 67 M92 61 L71 67"/>
<path fill="#83b5cd" d="M17 63 L60 76 L103 63 L95 94 L60 116 L24 94Z"/>
<path fill="#d6e4de" stroke="none" d="M22 68 L60 78 L60 111 L27 92Z"/>
<path fill="none" d="M35 79 L37 91 M46 82 L48 97 M60 86 L60 105 M74 82 L72 97 M85 79 L83 91"/>
<path fill="#ffca60" d="M12 44 L60 55 L108 44 L106 53 L60 65 L14 53Z M14 60 L23 71 L19 86 L5 73Z M106 60 L97 71 L101 86 L115 73Z"/>
<path fill="#fff3cb" stroke="none" d="M33 41 L38 42 L39 32 L41 41 L50 43 L42 45 L40 51 L38 45Z"/>`

const plates: Record<Mask, string> = { fox, king, ghost, witch, knight }
export const masks = Object.entries(plates).map(([name, art]) => `
<g id="mtq-${name}" stroke="#381c33" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">${art}</g>`).join('')

export function face(mask: Mask, size: number) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><use href="#mtq-${mask}"/></svg>`
}
