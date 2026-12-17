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
- **Verification Gate**:
  - Live motion capture: <exact 10s WebP/video clip or key before/after frames to record in `test-results/`>
  - Playfeel checks: <e.g., first-synergy round, burst concentration, pick/skip skew, plus standard `typecheck`/`test`/`build`/`test:e2e`>
- **Out of Scope**: <what the Build session must NOT invent or expand>
