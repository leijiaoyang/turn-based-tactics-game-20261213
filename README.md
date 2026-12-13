# turn-based-tactics-game-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/leijiaoyang/turn-based-tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/leijiaoyang/turn-based-tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Bannerfall Tactics** — an original turn-based tactics campaign in the
browser. Lead a five-hero squad (knight, archer, storm mage, cleric, scout)
across a 12×9 grid where forests blunt arrows, hills stretch a bowshot,
rivers funnel armies onto one bridge, and ruined walls block sight. Every
strike shows a damage forecast — hit chance, damage, crit, splash and the
counterattack you would eat — before you commit. The enemy AI focus-fires
the wounded, hunts your healer, takes cover, and races for the shrine.
Three missions: rout the raiders at the Riverford, hold the Banner Shrine
for six turns, then seize the banner in Vesskar's ruined keep. Vanilla
JavaScript and canvas, code-drawn art, synthesised sound, keyboard + mouse,
seeded battles (`?seed=N`), fully offline with no build step.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

Controls: click a teal unit, move on blue tiles, strike red targets (hover
for the forecast), `Q` wait, `U` undo move, `E` end turn, `Tab` cycle unit,
arrows/WASD + `Enter` for keyboard play, `H` help, `P` pause, `M` mute,
`R` restart mission.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` modules:
  config, random, board, combat, ai, audio, render, input, shots, main).
- `screenshots/` — four 1280×800 renders staged with `?shot=1..4`.
- `main.ts` — the make.fun hand-in: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`.
- `serve.ts` — dependency-free local static server.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
