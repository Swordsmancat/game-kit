# Internal Framework Integration Fixtures (`games/`)

This directory inside the `game-kit` framework repository is **strictly reserved for internal framework verification fixtures** — NOT real commercial game projects:

- `p1-2d-outpost`: 2D vertical-slice integration fixture covering `plugin-runtime`, `plugin-pixel-stage`, `plugin-audio`, `plugin-meta-profile`, `plugin-dev-workbench`, and P3 channel checks.
- `rail-breach`: turn-based integration fixture covering `verify.playable` and `play-evidence` acceptance tests.

## Creating Real External Game Projects

Do **not** develop commercial games inside `e:\game-kit\games\`. Create standalone repositories outside the framework and consume versioned `@game-kit/*` SDK packages instead:

```bash
# Select an existing compatible release. The template already includes core and runtime.
npm run sdk:init -- E:\projects\my-game --version <version> --title "My Game" --install
npm --prefix E:\projects\my-game run typecheck
npm --prefix E:\projects\my-game run build
```

If no compatible release exists, use an [isolated candidate](../docs/plans/external-game-consumption.md#日常多项目协同命令速查). Creating a game does not require publishing a release, upgrading existing games or replacing their skills.

Historical exam/prototype games (`slapblade`, `maze-forge`, `vector-breach`, `inc-td`, `mag-storm`, `mysteamgame`) were archived cleanly in git commit `a64e9c6`.
