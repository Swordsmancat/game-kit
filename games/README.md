# Internal Framework Integration Fixtures (`games/`)

This directory inside the `game-kit` framework repository is **strictly reserved for internal framework verification fixtures** — NOT real commercial game projects:

- `p1-2d-outpost`: 2D vertical-slice integration fixture covering `plugin-runtime`, `plugin-pixel-stage`, `plugin-audio`, `plugin-meta-profile`, `plugin-dev-workbench`, and P3 channel checks.
- `rail-breach`: turn-based integration fixture covering `verify.playable` and `play-evidence` acceptance tests.

## Creating Real External Game Projects

Do **not** develop commercial games inside `e:\game-kit\games\`. Create standalone repositories outside the framework and consume versioned `@game-kit/*` SDK packages instead:

```bash
# 1. Build/refresh local versioned SDK tarballs
npm run sdk:pack

# 2. Initialize a clean standalone game repository outside the framework
npm run sdk:init -- E:\projects\my-game --title "My Game" --plugins runtime,audio,pixel-stage,pixelfx --install

# 3. Sync new framework releases & AI skills to any external game project
npm run sdk:upgrade -- --project E:\projects\my-game --install
npm run sdk:sync-skills -- --project E:\projects\my-game
```

Historical exam/prototype games (`slapblade`, `maze-forge`, `vector-breach`, `inc-td`, `mag-storm`, `mysteamgame`) were archived cleanly in git commit `a64e9c6`.
