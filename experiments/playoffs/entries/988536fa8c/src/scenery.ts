const peaks = `
  <path d="M-20 210L87 88 132 134 175 108 238 165 334 89 360 112 384 93 490 198 589 106 655 152 728 80 834 187V320H-20Z" fill="#6592b5"/>
  <path d="M206 193L334 89 304 140 283 143 263 173 260 158ZM336 90L360 112 384 93 422 130 390 117 373 131 355 116 352 136ZM600 189L728 80 706 131 678 141 669 164Z" fill="#f5dccc"/>
  <path d="M297 156L334 89 333 128 319 125ZM373 131L384 93 419 127 388 117ZM728 80L788 140 746 119 742 135 722 115Z" fill="#fff4df"/>
  <path d="M-30 159L64 104 122 139 184 94 260 162 297 134 331 161 359 147 413 180 469 148 506 183 571 120 642 172 687 147 725 171 811 111V342H-30Z" fill="#427399"/>
  <path d="M63 104L119 142 184 94 150 144 139 139 113 172ZM203 141L184 94 238 143 200 125ZM549 146L571 120 593 137 578 135 568 150 567 138ZM733 169L811 111 813 146 775 149 763 160 759 153Z" fill="#a3cbe2"/>
  <path d="M0 159Q140 106 314 194T652 192L820 149V302H0" fill="url(#snFog)"/>`

const tree = `
  <g id="snFir">
    <path d="M-6 2L-4-41H5L6 0Z" fill="#38516b"/>
    <path d="M0-102Q-4-79-16-70L-10-69Q-16-55-25-51L-17-49Q-23-30-37-19L-24-21-28-15Q-3-13 3-22L-1-17 29-15 25-20 34-19Q20-31 18-49L25-48Q11-59 12-69L18-68Q6-78 0-102Z" fill="#214d63"/>
    <path d="M0-102L1-41-14-30-3-32-26-21-19-30-30-23-15-48-20-51-8-65-12-70Z" fill="#387982"/>
    <path d="M-7-72Q-17-48-26-50Q-19-45-10-50L-15-45Q-3-45 2-53Q5-47 15-48L12-52 22-50Q12-57 9-73Z" fill="#abd9e5"/>
    <path d="M1-103Q-7-80-18-72Q-22-67-15-68L-9-70Q-8-64-3-67L2-72Q11-65 20-68Q4-86 1-103ZM-18-43Q-23-32-35-26Q-25-24-18-29L-19-25Q-8-28-4-34L-4-37Q-15-31-18-32ZM-22-52L-4-68 4-65Q-13-49-22-52Z" fill="#effaff"/>
    <path d="M13-33L23-26M9-26L14-24" stroke="#679cab" stroke-width="3"/>
  </g>`

const hut = `
  <g id="snHut" stroke="#193951" stroke-width="3">
    <path d="M18-51V-75H29V-48" fill="#995644"/>
    <path d="M-37-35L-5-64 37-38V-4H-37Z" fill="#b46448"/>
    <path d="M-37-33L-5-62 6-32V0H-37Z" fill="#e5925e"/>
    <path d="M-30-12H29M-34-25H29M-29-37H27" stroke="#81464a"/>
    <path d="M-26-4V-29H-8V-4M8-28H25V-13H8Z" fill="#ffe7a3"/>
    <path d="M17-28V-13M9-21H25" stroke-width="2"/>
    <path d="M-46-32L-9-68H18L47-35H7L-9-53-34-30Z" fill="#964750"/>
    <path d="M-46-38L-14-71Q5-76 22-71L47-43Q55-31 44-31L39-33Q29-26 23-32Q19-24 12-30Q1-28 1-36L-11-51-34-31Q-52-23-46-38Z" fill="#fffbeb"/>
    <path d="M-46 0Q-33-13-16-6Q12-3 31-9Q39-13 49-2" stroke="none" fill="#eafaff"/>
  </g>`

export const definitions = `<defs>
  <linearGradient id="snSky" x2="0" y2="1"><stop stop-color="#2b5879"/><stop offset=".35" stop-color="#75bbd0"/><stop offset=".61" stop-color="#ffd7a4"/><stop offset="1" stop-color="#edf8f6"/></linearGradient>
  <radialGradient id="snDawn"><stop stop-color="#fffcd9"/><stop offset=".35" stop-color="#ffcc90" stop-opacity=".85"/><stop offset="1" stop-color="#f39a86" stop-opacity="0"/></radialGradient>
  <linearGradient id="snFog" x2="0" y2="1"><stop stop-color="#d3e9ee" stop-opacity="0"/><stop offset=".45" stop-color="#b1e2eb"/></linearGradient>
  <linearGradient id="snSlope" x2=".18" y2="1"><stop stop-color="#ebfbff"/><stop offset=".66" stop-color="#a8d7e8"/><stop offset="1" stop-color="#6395bb"/></linearGradient>
  <linearGradient id="snDeep" x2="0" y2="1"><stop stop-color="#132842"/><stop offset=".44" stop-color="#20517b"/><stop offset="1" stop-color="#102945"/></linearGradient>
  <linearGradient id="snIce" x2="0" y2="1"><stop stop-color="#c0f6ff"/><stop offset="1" stop-color="#63c5e3"/></linearGradient>
  <radialGradient id="snFur" cx=".36" cy=".25" r=".73"><stop stop-color="#fffefa"/><stop offset=".72" stop-color="#effcff"/><stop offset=".74" stop-color="#c2ecf6"/><stop offset="1" stop-color="#99c8e1"/></radialGradient>
  ${tree}${hut}
  <path id="snShine" d="M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9" fill="#fffbe4"/>
  <g id="snFlag" stroke="#183954" stroke-width="3.5">
    <path d="M0 0V-61"/><path d="M2-60Q19-66 37-52L26-44 35-31Q14-41 2-32Z" fill="#ff7744"/>
    <path d="M5-57L14-59 15-38 6-36Z" stroke="none" fill="#ffe6bd"/><circle cy="-62" r="5" fill="#ffe58c"/>
  </g>
</defs>`

export function mountain(stage: number): string {
  const sunX = 462 - stage * 9
  const sunY = 112 - stage * 4
  const trees = [[16, 178, .86], [55, 184, .6], [81, 170, .46], [592, 218, .44], [634, 216, .68],
    [678, 231, .91], [703, 218, .56], [773, 228, 1.15], [798, 207, .72]] as const
  return `<rect width="800" height="321" fill="url(#snSky)"/>
    <circle cx="${sunX}" cy="${sunY}" r="156" fill="url(#snDawn)"/>
    <circle cx="${sunX}" cy="${sunY}" r="30" fill="#fff4c5"/>
    <path d="M271 69Q342 66 374 77L457 82 373 80ZM481 108L544 98 627 104 553 104ZM386 127L451 117 511 123Z" fill="#fff3d7" opacity=".63"/>
    ${peaks}
    <path d="M0 164Q149 107 339 174Q463 228 588 205T800 163V451H0Z" fill="#789fb8"/>
    ${trees.map(([x, y, scale]) => `<use href="#snFir" transform="translate(${x} ${y})scale(${scale})"/>`).join('')}
    <path d="M-10 155Q146 108 308 167C454 218 549 256 829 192V510H-10Z" fill="url(#snSlope)"/>
    <path d="M-10 156Q146 109 308 168C454 219 549 257 829 193" fill="none" stroke="#fff9e9" stroke-width="9"/>
    <path d="M-9 303Q101 343 170 395T361 456L0 480ZM413 276Q468 299 536 291L496 331 433 307ZM653 265Q748 267 815 223V256L742 274Z" fill="#7cacc7" opacity=".5"/>
    <path d="M-15 310L50 336 17 332 109 373 63 360ZM656 268Q702 275 800 235L789 251 744 260 750 267ZM154 154L240 155 218 160Z" fill="#f4fbfb" opacity=".85"/>
    ${stage >= 2 ? `<use href="#snHut" transform="translate(729 229)scale(${stage === 3 ? .91 : .58})"/>` : ''}
    <g fill="#fff" opacity=".76" class="sn-dust">${Array.from({length: 42}, (_, i) =>
      `<circle cx="${(i * 137 + 48) % 799}" cy="${(i * 73) % 336 + 68}" r="${i % 3 + .55}"/>`).join('')}</g>`
}

export const foreground = `<use href="#snFir" transform="translate(42 463)scale(1.02)"/>
  <use href="#snFir" transform="translate(9 467)scale(1.49)"/>
  <use href="#snFir" transform="translate(100 467)scale(.67)"/>
  <use href="#snFir" transform="translate(733 466)scale(.77)"/>
  <use href="#snFir" transform="translate(787 471)scale(1.1)"/>
  <path d="M-8 440Q70 421 122 446T297 455Q399 435 475 447Q528 453 595 447Q732 423 816 440V568H-8Z" fill="#152d46"/>
  <path d="M-8 440Q70 421 122 446T297 455Q399 435 475 447Q528 453 595 447Q732 423 816 440" stroke="#d0f1f3" stroke-width="7" fill="none"/>`
