// All sprites share a centre origin in the 70 px ice tiles.
export const sprites = `<defs>
  <linearGradient id="pn-sky" x2="0" y2="1"><stop stop-color="#102240"/><stop offset=".5" stop-color="#154561"/><stop offset="1" stop-color="#091b36"/></linearGradient>
  <linearGradient id="pn-ice" x2=".28" y2="1"><stop stop-color="#b4f8f3"/><stop offset=".55" stop-color="#74d1e3"/><stop offset="1" stop-color="#56b4d6"/></linearGradient>
  <linearGradient id="pn-snow" x2=".15" y2="1"><stop stop-color="white"/><stop offset=".65" stop-color="#f1fcff"/><stop offset="1" stop-color="#a3d8ef"/></linearGradient>
  <linearGradient id="pn-coat" x2=".3" y2="1"><stop stop-color="#37557b"/><stop offset=".6" stop-color="#152c52"/><stop offset="1" stop-color="#0e1d3e"/></linearGradient>
  <linearGradient id="pn-orange" x2=".25" y2="1"><stop stop-color="#ffc17b"/><stop offset=".42" stop-color="#ff8359"/><stop offset="1" stop-color="#ec4541"/></linearGradient>
  <linearGradient id="pn-ribbon" x2="0" y2="1"><stop stop-color="#62e8cd" stop-opacity="0"/><stop offset=".77" stop-color="#43fcb5" stop-opacity=".4"/><stop offset="1" stop-color="#83f8e1"/></linearGradient>
  <radialGradient id="pn-glow"><stop stop-color="#fffad1"/><stop offset=".4" stop-color="#ffe081" stop-opacity=".72"/><stop offset="1" stop-color="#ffe081" stop-opacity="0"/></radialGradient>
  <clipPath id="pn-lake"><rect x="24" y="35" width="490" height="490" rx="19"/></clipPath>
  <pattern id="pn-tile" width="70" height="70" patternUnits="userSpaceOnUse" x="24" y="35">
    <path d="M0 70V0H70" fill="none" stroke="#226f9c" stroke-opacity=".38" stroke-width="3"/>
    <path d="M2 69V2H69" fill="none" stroke="white" stroke-width="1.6" opacity=".36"/>
    <path d="M3 3H36L3 12ZM67 66H16L67 55Z" fill="#f1fcff" opacity=".12"/>
  </pattern>
  <path id="pn-glint" d="M0 -8Q.9 -1 6 0Q.9 1 0 8Q-.9 1 -6 0Q-.9 -1 0 -8" fill="#f1fcff"/>
  <g id="pn-flake" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
    <path id="pn-axis" d="M0 -12V12M-3 -9L0 -6L3 -9M-3 9L0 6L3 9"/><use href="#pn-axis" transform="rotate(60)"/><use href="#pn-axis" transform="rotate(-60)"/>
  </g>
  <g id="pn-pine" stroke-linejoin="round" stroke="#123455" stroke-width="2">
    <path d="M0 -52L-12 -28L-7 -29L-17 -13L-12 -14L-22 0Q0 6 22 0L12 -14L17 -13L7 -29L12 -28Z" fill="#14617c"/>
    <path d="M0 -55L-12 -30L-4 -32L0 -28L4 -33L12 -30ZM-8 -26L-17 -13L-8 -17L-4 -14L1 -19L16 -14L9 -25L3 -26L-1 -22Z" fill="#d8faff" stroke="none"/>
    <path d="M-10 -10L-21 0L-8 -3L-3 0L5 -5L20 0L12 -10L4 -12L-3 -7Z" fill="#95dced" stroke="none"/>
  </g>
  <g id="pn-penguin" stroke-linecap="round" stroke-linejoin="round">
    <g fill="#ffaf47" stroke="#843d42" stroke-width="1.6"><ellipse cx="-9" cy="20" rx="8" ry="4"/><ellipse cx="9" cy="20" rx="8" ry="4"/></g>
    <path d="M-13 -6Q-28 2 -26 11Q-23 16 -14 9M14 -7Q23 -16 26 -14Q29 -7 16 5" fill="#20365a" stroke="#102240" stroke-width="2"/>
    <path d="M-17 -5Q-18 -22 -4 -23L-7 -27L1 -24L5 -27L5 -23Q19 -20 17 -5C25 16 13 21 0 21C-14 21 -24 14 -17 -5Z" fill="url(#pn-coat)" stroke="#102240" stroke-width="2"/>
    <path d="M-12 9Q-11 -3 0 -2Q13 -4 13 10Q13 19 0 19Q-13 19 -12 9" fill="url(#pn-snow)"/>
    <path d="M0 -12C-10 -23 -20 -6 -11 0Q0 6 11 0C21 -7 10 -23 0 -12" fill="#f1fcff"/>
    <g fill="#102240"><ellipse cx="-7" cy="-7" rx="2.3" ry="3"/><ellipse cx="7" cy="-7" rx="2.3" ry="3"/></g>
    <path d="M-7.5 -8H-7M6.5 -8H7" stroke="white" stroke-width="1.5"/>
    <path d="M-12 -3H-9M9 -3H12" stroke="#ff9585" stroke-width="2.6"/>
    <path d="M-4 -4Q0 -8 4 -4L0 0Z" fill="#ffb133" stroke="#cd623e" stroke-width=".9"/>
    <path d="M-15 -1Q0 4 14 -2L15 3Q1 8 -16 4L-24 8L-26 2Z" fill="url(#pn-orange)" stroke="#a63f3d" stroke-width="1.4"/>
    <path d="M-21 2L-20 6M6 1V4" stroke="#ffe081" stroke-width="2"/>
    <path d="M-13 -15Q-10 -20 -6 -20" stroke="#7fa8cb" stroke-width="2.2" fill="none"/>
  </g>
  <g id="pn-reef" stroke-linejoin="round">
    <ellipse cy="17" rx="31" ry="11" fill="#185b83" opacity=".43"/>
    <path d="M-31 7L-24 -11L-16 -10L-8 -26L6 -29L15 -11L22 -15L31 6L24 18L2 24L-21 19Z" fill="#275582" stroke="#123f69" stroke-width="2.5"/>
    <path d="M-31 7L-23 -11L-16 -6L-21 17ZM-15 -6L-7 -26L4 -25L-3 18L-18 14ZM6 17L20 -14L29 5L21 12Z" fill="#5198c3"/>
    <path d="M-8 -24L-4 -10L-14 4ZM20 -12L18 2L8 12ZM-27 5L-24 -4L-23 5Z" fill="#92dbea"/>
    <path d="M-16 -7L-9 -26L6 -30L15 -11L7 -15L2 -11L-4 -18ZM12 -4L19 -16L24 -16L29 -3L22 -8L18 -5L17 -8ZM-31 4L-26 -12L-20 -14L-16 -6L-21 -7L-24 -3L-26 -5Z" fill="url(#pn-snow)"/>
    <path d="M-26 18L-13 24L9 27L29 18M-32 16L-24 21M19 27L31 21" stroke="#d8fbff" stroke-width="2" fill="none"/>
  </g>
  <g id="pn-tent" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cy="17" rx="31" ry="11" fill="#185b83" opacity=".4"/>
    <circle r="43" fill="url(#pn-glow)"/>
    <path d="M0 -13V-31" stroke="#793e40" stroke-width="2.5"/><path d="M1 -32Q8 -34 17 -30L10 -27L15 -24L1 -25Z" fill="#fc6846" stroke="#bc4335"/>
    <path d="M-30 14L-6 -20L9 -19L30 16L23 21H-24Z" fill="#ed7842" stroke="#71383c" stroke-width="2.4"/>
    <path d="M-24 20L0 -20L23 20Z" fill="#ffce64" stroke="#ab593c" stroke-width="1.6"/>
    <path d="M-12 20L0 -6L12 20Z" fill="#6c3645"/><path d="M-8 20L0 2L7 20Z" fill="#ff9252"/>
    <path d="M-31 11L-9 -21L5 -23L14 -17L30 11L19 5L13 5L0 -13L-15 5L-22 5Z" fill="url(#pn-snow)" stroke="#529cc2"/>
    <path d="M-28 20H28" stroke="white" stroke-width="4"/>
    <circle cy="-9" r="17" fill="url(#pn-glow)"/><rect x="-4.5" y="-13" width="9" height="10" rx="3" stroke="#963f35" stroke-width="1.5" fill="#fff393"/><path d="M-4 -14H4M-4 -3H4" stroke="#84444a" stroke-width="2"/>
  </g>
  <g id="pn-runner" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-19 6L-16 14M14 6L11 14M-26 15H18Q27 15 30 7" fill="none" stroke="#601f34" stroke-width="5"/>
    <path d="M-26 14H18Q27 14 30 6" fill="none" stroke="#ffd575" stroke-width="2.5"/>
    <path d="M-26 -12Q-26 -17 -20 -15L-15 -7H16L20 -12Q30 -20 30 -7Q31 4 19 9L-20 8Z" fill="url(#pn-orange)" stroke="#792636" stroke-width="2.5"/>
    <path d="M-19 -10L20 -10L16 -4H-17Z" fill="#732938" stroke="#ffbe85" stroke-width="1.6"/>
    <path d="M-20 0H14Q23 -1 24 -8" fill="none" stroke="#ffdd8a" stroke-width="2.6"/>
    <path d="M-2 2L1 -3L4 2L1 6Z" fill="white"/>
  </g>
</defs>`;
