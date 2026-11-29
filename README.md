# fighting-game-20261129

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/musepromax/fighting-game-20261129/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/musepromax/fighting-game-20261129/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Ember Clash: a complete, original two-player fighting game that plays offline in a desktop browser. Ember the fox and Tide the serpent duel on a stone bridge over a sunset sea — walk, jump, block, punch, kick, and spend meter on a Foxfire or Riptide projectile. Best of three rounds, 60 seconds a round, first to 2 round wins takes the match. Every round banner shows the live score, so the match state is clear at a glance.

## Play it

Serve `game/` with any static server and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly from the files (all assets are local, no network).

Player 1 — Ember: `A`/`D` move, `W` jump, `S` block, `F` punch, `G` kick, `H` Foxfire (50 meter).
Player 2 — Tide: `←`/`→` move, `↑` jump, `↓` block, `,` punch, `.` kick, `/` Riptide (50 meter).
`Enter`/`Space`/click to start, `P` pause, `M` mute, `R` rematch.

## Shots

`shots.json` lists the four staged scenes; `?shot=start|play|special|end` stages one in the browser (each plays the real rules forward from a fresh world, so the frame is what a real game looks like).

---

<sub>Entered on [make.fun](https://make.fun/?ref=jw2g56ft&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
