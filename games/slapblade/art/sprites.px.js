// HD-Pixel Forge Sprites for 《抽刃弹穹》(Slapblade)
// All directional entities face UP (-Y) for clean bilateral mx symmetry; renderer rotates by angle + PI/2.
include("./palette.px.js")

// 1. Player Striker (armored forge courier with cyan visor & shoulder thrusters)
sprite("hero", { mx: true, outline: "k" }, `
  ......cc
  .....cAA
  ....cHHe
  ...AAHHe
  ..aAAhHA
  .hhAAaAA
  .HhaAAaA
  .hhSAAAA
  ..sSSaAA
  ..sSbaAA
  ...sbbAA
  ....sssa
  .....ss.
`)

// 2. THE ONE Physical Ricocheting Chakram Blade (4 clean serrated fins + glowing core, 0 nubs/holes)
sprite("blade_t1", { w: 20, h: 20, outline: "k" },
  rect(8, 1, 5, 6, "H"),
  rect(9, 1, 4, 2, "e"),
  rect(13, 8, 6, 5, "H"),
  rect(17, 9, 2, 4, "e"),
  rect(7, 13, 5, 6, "H"),
  rect(7, 17, 4, 2, "e"),
  rect(1, 7, 6, 5, "H"),
  rect(1, 7, 2, 4, "e"),
  circ(10, 10, 6, "A"),
  circ(10, 10, 5, "c"),
  circ(10, 10, 4, "H"),
  circ(10, 10, 3, "h"),
  circ(10, 10, 2, "b"),
)

sprite("blade_overdrive", { base: "blade_t1", swap: { h: "O", H: "v", e: "d" } })
sprite("blade_hostile", { base: "blade_t1", swap: { h: "l", H: "t", e: "C", c: "d" } })

// 3. Forged Bronze Octagonal Kinetic Bumper Pillar (square 18x18 with centered glowing core)
sprite("bumper", { mx: true, outline: "k" }, `
  ....nnnn
  ...nnnoo
  ..nnnooS
  .nnnooSS
  nnnooSsh
  nnooSshH
  nnooShHe
  nnooSHee
  nnooSHee
  nnooShHe
  rrooSshH
  rrrooSsh
  .rrrooSS
  ..rrrooS
  ...rrroo
  ....rrrr
`)

// 4. Chaser Stalker Drone (agile crimson-iron predator)
sprite("chaser", { mx: true, outline: "k" }, `
  ......CC
  .....Ctt
  ....ttll
  ..aattll
  .aAAttCC
  .sAAttll
  ..sSllll
  ...sslll
  ....ss..
`)

// 5. Front-Arc Reflector Shielder (broad steel hull + luminous cyan reflector arc in front)
sprite("shielder", { mx: true, outline: "k" }, `
  ..eeeeee
  .eHHHHHH
  .Hhhhhhh
  .ssAAAAa
  .sSAAaAa
  sSSAAaaA
  sSSaaSSa
  .sSssSSa
  ..sssssa
  ...ssss.
`)

// 6. Magnet Thief (violet magnetic coil hunter)
sprite("magnet_thief", { mx: true, outline: "k" }, `
  .....gg.
  ....gMM.
  ...gMM..
  ..mMMmgg
  .mMMmMgM
  .mMmmMMM
  ..mmMmmM
  ...mmmmM
  ....mmm.
  ....mm..
`)

// 7. Explosive Molten Barrel Bot (high-contrast volatile amber canister)
sprite("bomber", { mx: true, outline: "k" }, `
  ...aaaa.
  ..aOOOOa
  .aOOvvOO
  .aOvvddv
  .aOvvddv
  .aOOvvOO
  .aOOOOOO
  ..aOOOOa
  ...aaaa.
`)

// 8. Wave 6 Boss: Blade Tyrant (massive horned forge juggernaut with single centered crimson reactor core)
sprite("blade_tyrant", { mx: true, outline: "k" }, `
  ..dd........
  .dvO........
  .vOOa.......
  .vOOAa......
  ..OOAAa...vv
  ..aAAAAasvOO
  .aAAAAAAaOOO
  .sAAaAAAaAAl
  sSSAAaAAallt
  sSSAAaAAattC
  sSSAAaAAatCd
  sSSAAaAAatCd
  sSSAAaAAattC
  sSSAAaAAallt
  .sSSAAaAAaal
  .sSSAAaaAAAA
  ..sSSAAaaAAA
  ...sSSAAaAAa
  ....sssAAaa.
  .....ssaa...
`)
