[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/geeldorus/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/geeldorus/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

# ABYSSAL LANTERN — Hunt of the Nine Reefs

An original arcade shooter for the [best-arcade-game-20261201-2000](https://make.fun/bounty/best-arcade-game-20261201-2000) bounty on make.fun. Referral: https://make.fun/r/wrkfr1gn

**Mara Voss** pilots the lantern-sub **Glowfin** down through twelve reefs, from the
Shallows of Dawn to the Abyssal Heart, sinking what lives there and bringing the
light home. Code-drawn art, synthesised WebAudio sound, no network — the whole
game is static files under `game/`.

## What is in the game

- **12 reefs (stages)**, each with its own depth, tint and spawn patterns, plus a
  **Free Dive** endless mode with escalating waves.
- **4 named bosses**, each with readable AI states and an ENRAGED phase under 33% HP:
  **Baron Brine** (Hermit Crab King), **Madame Murk** (Ink Leviathan),
  **The Gilded Maw** (Angler Tyrant) and **The Abyssal Queen** (Crown Jelly Matriarch).
- **5 named enemy kinds**, each a state machine you can read on its coloured ring:
  Gloom Eel *Slither* (PATROL → CHASE → LUNGE → FLEE), Spike Urchin *Bristle*,
  Razor Ray *Skim*, Ink Squid *Blot* (ink clouds drain your combo) and Crown Jelly
  *Regent*. **Coral Gates** block lanes and only heavy fire clears them in time.
- **6 upgrade lines × 3 marks = 18 power-ups**: Twin Lance, Spread Fan, Nova Burst,
  Lantern Shield, Magnet Pearl, Swift Fin. Maxed lines pay pearls instead.
- **Systems that interlock**: kill chains build a combo multiplier (up to the
  combo timer), pearls feed the score, bombs clear the screen, shield marks
  recharge, and weapon level gates Coral Gates and boss phases.
- **Replay, saved scores and 8 medals**: every dive is recorded (seed + inputs)
  and can be watched back from the game-over screen; the top 5 scores and all
  medals persist in localStorage.
- **A scoring system that pays for risk**: combo multiplier, pearl runs, boss
  bounties, stage bonuses, flawless-reef medals.

## Controls

Move: WASD / arrows · Fire: Space / Z / mouse click · Bomb: X · Pause: P · Mute: M.
Enter starts a dive from the title; R returns from a replay.

## Layout

```
game/
  index.html        page + canvas shell
  src/
    config.js       all data: stages, enemies, bosses, power-ups, medals
    random.js       seeded RNG (deterministic dives and replays)
    audio.js        WebAudio synth SFX + per-reef music sequencer
    input.js        keyboard/mouse + the input log replays record
    enemies.js      enemy and boss AI state machines
    powerups.js     the six upgrade lines and drop rolls
    world.js        the dive: spawning, physics, collisions, scoring
    render.js       code-drawn art, HUD, title / pause / game-over screens
    medals.js       achievements, saved scores, replay persistence
    shots.js        deterministic screenshot scenes (?shot=cover|title|boss|over)
    main.js         boot, fixed-step loop, screens, buttons, wiring
main.ts             hands game/ + screenshots/ in with a dossier (kit library)
serve.ts            local static server: node serve.ts, then http://localhost:8080
```

## Play it

```
node serve.ts
```

Open http://localhost:8080 in desktop Chrome. Screenshots are staged
deterministically: `?shot=cover&seed=1`, `?shot=title&seed=1`,
`?shot=boss&seed=1`, `?shot=over&seed=1`.

## License

MIT — see LICENSE.
