# Feature Brief Template (≤40 lines, Design → Build Handoff)

> Produced in a **no-code Design session** and approved before opening a **fresh Build session** (aligns with `docs/CEILING_UPGRADE_V2_BLUEPRINT.md`).

- **Feature / Problem**: <1 sentence: what player experience or fun/visual gap this solves>
- **Scope Tier**: Micro / Medium / Large
- **Core Toy (1-sentence intuition)**: <How A directly transforms B's behavior or form — no abstract event-bus signals; must conjure a visual immediately>
- **Orthogonal Tension Axis & Prototype Slot (New Games)**:
  - Whitebox path: `experiments/<id>-v1..v3` (**Expressive Whitebox**: crisp silhouettes + contact shadow + `plugin-feel` cascade + synth pitch rise + `previewAction`; no shop/meta/dialogue; core climax reachable in ≤60s; delete losing variants after Taste Gate 1)
  - Orthogonal axes across v1..v3: <e.g., v1 Spatial Topology / v2 Resource Double-Edge / v3 Order-Timing Rewrite — never reskinned clones>
  - **15s Signature Moment `?repro=` Anchor**: <exact repro scenario showcasing the best climax moment>
- **Rule Interaction Matrix (Compact, Mandatory for Systems)**:
  - `<Trigger A> × <System B> → <Visible behavioral/form rewrite>` (list ≥3 cross-system chains; tag `designKind: linear_stat | trigger_rewrite | resource_convert | spatial_rule`; keep pure linear stat filler ≤30% of pool)
  - Waves/crises composed by functional roles (pressure maker + rule disruptor + tempo punisher), never flat HP/cost multipliers
- **Pre-Action Transparency (`previewAction`)**:
  - <Exact deltas, lethal markers, and chain links previewed on hover/select before committing an action>
- **Visible In-Game Manifestation & Anti-AI-Slop UI (Mandatory)**:
  - Visual Bible preset & SSoT: <`dark-amber-pixel` | `tabletop-print-card` | `tactical-high-contrast` → compiled `theme.tokens.css` & `themeTokens.ts`>
  - Battlefield / Stage: <distinct entity, contact shadow, squash/hit-flash, particle, or audio visible with all text hidden>
  - UI / Copy: <`@game-kit/plugin-ui-kit` artifacts (compact `iconNode` + `bindHoldRepeat` + fixed Delta-Only inspector for upgrade/skill graphs; incremental DOM patch, never text-wall cards or `innerHTML` rebuilds), zero backend jargon, zero middot sausages, passes 50% word-cut test>
- **Explicit Deletion List (Mandatory)**:
  - <Superseded mechanics, popups, old CSS/UI, or mockups to physically delete in this build — never stack on top>
- **Pre-Code Balance Skeleton & Verification Gate**:
  - Skeleton checked via `docs/BALANCE_SKELETON_TEMPLATE.md` (HTK integer cliffs, cashflow trace, P95 drought / `plugin-fairness`)
  - Automated floor gates & advisory diagnostics: `game-kit audit --game <id> --visual` (floor gates + CV readability + anti-AI UI guards Pass; stratified/ablation synergy, first-synergy timing, burst concentration, P95 drought & red-team lookahead report-only) + 5-frame Contact Sheet + VLM v2 rubric
  - Blind-test & engineering checks: 60s `plugin-telemetry` timeline + `npm run check` / `npm test` / `build` / `test:e2e`
- **Out of Scope**: <what the Build session must NOT invent or expand>
