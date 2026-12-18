# Emberfall — a tactical card duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/macy666/ai/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/macy666/ai/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

An original, complete card game that plays **offline in a desktop browser** from its own
static files — no server, no network requests, no dependencies. Summon ember sprites,
thorn wardens and a cinder dragon; spend a growing ember energy curve; out-trade the
Ashen Court and reduce its hero to 0 life before it does the same to you.

![Mid-duel table](screenshots/1-battle.jpg)
![Title screen](screenshots/2-title.jpg)

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # assembles the hand-in under out/ (Node.js 22.18+)
```

Then open `out/game/index.html` in a desktop browser. Or skip the build step and open
`game/index.html` directly — it plays exactly the same.

```sh
node --test         # engine tests, incl. 200 seeded AI-vs-AI games
```

## How to play

- Pick a difficulty (Story / Normal / Brutal) and press **Start the duel**.
- Each turn your **ember** refills and grows by 1 (up to 10); you draw a card.
- Click a glowing card to play it. Targeted spells highlight their legal targets.
- Click a **Ready** ally, then an enemy ally or hero, to attack.
- Keywords: **Swift** (attacks at once), **Guard** (must be attacked first),
  **Drain** (heals your hero), **Insight** (draw on play), **Mend** (restore life).
- Board limit 4 allies · hand limit 8 · an empty deck causes escalating fatigue.
- Keyboard: `1–8` select a card, `E` end turn, `R` restart, `H` help, `Esc` cancel.

## What's inside

| Path | What |
| --- | --- |
| `game/index.html` | The playable game (open in desktop Chrome) |
| `game/engine.js` | Pure, deterministic game engine (browser + Node, seeded RNG) |
| `game/app.js` | UI: title / battle / victory / defeat screens, AI animation, sound |
| `game/style.css` | Original ember-court art direction, parchment cards |
| `screenshots/` | Real browser screenshots: mid-duel table, title, victory, defeat |
| `main.ts` | Node 22 entrypoint; hands in game/ + screenshots/ and writes `dossier.json` |
| `vendor/makefun-game.ts` | make.fun kit library (unchanged), builds the dossier |
| `test/engine.test.mjs` | Automated engine tests |

The deck is 24 cards — two copies of 12 original designs across five elements
(Ember, Tide, Thorn, Stone, Star). Card art is hand-drawn inline SVG; sounds are
synthesized with WebAudio. Everything is original to this entry.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
