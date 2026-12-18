# Feature Brief Template (≤40 lines, Design → Build Handoff)

> Produced in a **no-code Design session** and approved before opening a **fresh Build session**.

- **Feature / Problem**: <1 sentence: what player experience or fun/visual gap this solves>
- **Scope Tier**: Micro / Medium / Large
- **Core Toy (1-sentence intuition)**: <How A directly transforms B's behavior or form — no abstract event-bus signals; must conjure a visual immediately>
- **1-Run Arc (Example)**:
  - Early (e.g. Battle 1–2): <first tangible discovery>
  - Mid (e.g. Battle 3–5): <strategy shift / synergy payoff>
  - Peak (Boss / Late): <memorable climax or risky greed moment>
- **Visible In-Game Manifestation (Mandatory)**:
  - Battlefield / Stage: <distinct entity, VFX, animation, or audio visible with all text hidden>
  - UI / Copy: <minimal player-facing wording; zero debug/backend terms, passes 50% word-cut test>
- **Explicit Deletion List (Mandatory)**:
  - <Superseded mechanics, popups, old CSS/UI, or mockups to physically delete in this build — never stack on top>
- **Prototype / Multi-Variant Slot (New Games)**:
  - Whitebox path: `experiments/<id>-v1..v3` (zero-art, no shop/meta/dialogue; full core climax reachable in ≤60s; delete losing variants after Taste Gate 1)
  - Core Friction / Twist: <e.g., resource double-edge, spatial/order cascade, shared world rule>
- **Anti-Parallel Synergy & Role-Wave Checklist (Review-Gated, Not Hard Threshold)**:
  - Pure linear stat filler (`+10% dmg/output`) kept ≤30% of build pool; list ≥3 verifiable cross-system transformation chains (trigger rewrite, resource conversion, spatial/order interaction)
  - Waves/crises composed by functional roles (pressure maker + rule disruptor + tempo punisher), not flat HP/cost multipliers
- **Verification Gate**:
  - Automated floor gates & diagnostics: `game-kit audit --game <id>` (floor gates Pass; pacing/synergy/archetype diagnostics report-only) + 5-frame event Contact Sheet
  - Live motion capture: <exact 10s WebP/video clip or key before/after frames to record in `test-results/`>
  - Playfeel & blind-test checks: <e.g., first-synergy round, burst concentration, pick/skip skew, 60s blind-test timeline via `plugin-telemetry`, plus `typecheck`/`check:boundaries`/`test`/`build`/`test:e2e`>
- **Out of Scope**: <what the Build session must NOT invent or expand>
