# Universal animation system (2026-12-23)

Goal: **one** animation runner for every game event. An event's animation is *data* — which piece,
from where, to where, and which steps — and the player sets the steps per event in
Settings → Sounds & animations. No event has a flight of its own any more.

## Today (what this replaces)

Eight separate implementations, each with its own timing constants, its own middle-of-the-window
size, glow, easing and "follow the board while it moves" code:

| Module | Used by |
|---|---|
| `utils/token-flight.js` `flyToken` / `flyTogether` / `flyBack` | meeples, tokens, castle, tower piece, bridge, points, prisoners, undo |
| `utils/dragon-flight.js` `flyDragon` | dragon, neutral figures, Big Top moves |
| `components/game/layers/TokenLayer.vue` `flyReveal`, `revealBigTop` | sheep / wolf, Gambler's Luck die and shield, Royal Privilege reveal, Big Top animal |
| `components/game/AwardTokenFlight.vue` `flyPiece` | awards (King, Robber, goods, cloister tokens, Mini Meeple) |
| `utils/dice-roll.js` | flier dice, Gambler's Luck die |
| `utils/meteorite-live.js` | meteorite |
| `utils/royal-privileges-flight.js` | Royal Privileges deal |
| `utils/castle-flight.js` | castle (a thin flyToken wrapper) |

## The model

```
animate({
  event,            // its settings row (utils/event-fx): which steps run, how long
  piece,            // what flies: { meeple, player } | { token, player } | { figure } | { image }
                    //            | { points, player } | { die } — drawn by one content factory
  from, to,         // places (below)
  faces,            // optional: { back, face } for Turn over, { value } for Roll
  own,              // the move of the player on this computer (its own Stop)
  undo,             // an undo: the Return step, from `to` back to `from`
  group             // optional: pieces of one moment — side by side in the middle, or one after
                    //           another ({ together: true } / { sequence: gapMs })
})
```

### Places (one resolver each, read when needed — the board may move meanwhile)

| Place | Where |
|---|---|
| `board(anchorKey)` | a piece's spot on the board (data-place-anchor / meeple / neutral / castle anchors) |
| `supply(player, item)` | the player's supply in their panel (else the panel) |
| `commonSupply(item)` | the common supply strip |
| `prison(captor, owner, type)` | a prisoner in its captor's prison |
| `score(player)` | the player's pawn on the scoring board, else their points |
| `scoringBoard(pile)` | a Royal Privilege pile |
| `holder(player, token)` | the player who held an award before |
| `offScreen(corner)` | outside the window (the meteorite) |
| `nothing` | grows from / fades into nothing |

The event says *what* moves; `from` / `to` say where — the runner never knows the game.

### Steps (universal: every event may have any of them, in this order)

| Step | What it does | Timing base (middle) |
|---|---|---|
| `from` — Fly from where it was | from `from` to the middle (a via point first: an award's feature) | 650 ms |
| `stop` — Stop in the middle (other players) | held there, glowing | 1100 ms |
| `stop-own` — Stop in the middle (your move) | the same for the player's own move | 1100 ms (default off) |
| `roll` — Roll | a die tumbles, faces changing | 900 ms |
| `turn` — Turn over | back → face | 2 × 280 ms |
| `explode` — Explode | a blast where it lands | 1100 ms |
| `to` — Fly to where it goes | from the middle to `to` | 550 ms |
| `back` — Return (undo) | the whole flight reversed, `to` → `from` | 900 ms |

Each step: Off / Short (×0.5) / Middle (×1) / Long (×1.5). Off = instant (that part is skipped).
No `stop` (or it off): one smooth flight through the middle (`from` + `to` blended), as today's
"quick". Every step off: no animation.

### One runner

`utils/animation.js` `animate(spec)`:
- queued (utils/animation-queue), scorings in the last lane (queueLast), the meeples and figures a
  move sends home after them (queueAfterScorings: points first, then the pieces back to the supplies);
- one overlay, one middle size, one glow, one easing set, one "follow the place" loop;
- turned pieces: as they lie at `from` / `to`, upright in the middle (today's `turnsOf`);
- the board's own piece hidden while it flies (placingOnBoard), released on landing;
- the sound of the event played when it reaches the middle (today's `site` rows) or at start;
- quiet moves (dev replay step) run nothing.

## Settings

`eventFx[key].steps` stays as it is now (already saved by players) — no migration. What changes:
the page offers the steps an event *can* use (see Open questions) instead of a fixed set.

## Migration plan

1. `utils/animation.js`: the runner + places + content factory, with specs.
2. Port the call sites one module at a time, each keeping its tests green:
   token-flight → dragon-flight → castle → piece/score/undo flights → AwardTokenFlight →
   TokenLayer reveals → dice-roll → royal-privileges → meteorite.
3. Delete the old flight code; one timing table instead of eight.
4. Smoke tests per event (light + dark) through the runner.

## Decisions (owner, 2026-12-23)

1. **Any step on any event**: every animated event lists all eight steps; the ones it did not use
   start Off.
2. **The player reorders the steps** of each event. Steps are motions of the piece from where it is
   now: `from` — to the middle, `to` — to where it goes, `stop` — held where it is, `roll` / `turn` /
   `explode` — in place. Any order works (e.g. explode before the stop; `to` first: straight there,
   no middle). Return plays the whole sequence backwards.
3. **Several pieces of one moment: a setting per event** — together (side by side) or one after
   another. Offered on the events that can move several pieces at once (prisoners exchange, ransom,
   awards, points, Royal Privileges deal, Mini Meeple).

## Settings

`eventFx[key]`: `{ sound, steps: { step: timing }, order: [step, …], several: 'together' | 'sequence' }`
— each part only where the player changed it (else the event's default; a kind of piece falls back
to its event). Saved `steps` / old `anim` choices keep working.

## Phases

1. DONE — settings model + page (all steps, reorder, several pieces).
2. DONE — the runner `utils/animation.js` (`stepPlan`, `playSteps`, `playSeveral`); every
   animation plays through it: token-flight (meeples, tokens, castle, tower piece, bridge, points,
   prisoners, undo, flyBack), dragon-flight (dragon, neutral figures, Big Top), AwardTokenFlight
   (awards, Mini Meeple — the feature that won it as `via`), TokenLayer reveals (sheep / wolf,
   Gambler's Luck die and shield, Royal Privilege; the Big Top animal into each scorer), dice-roll,
   meteorite (its crater as the "middle", the blast as Explode), the Royal Privileges deal (the top
   of its curve as the "middle"). The old timing helpers (`stepMs`, `stopMs`, `animStyle`,
   `flightTimes`) are gone.

## How a caller plays an animation

```js
const plan = stepPlan(event, { own, undo, base })   // [{ step, ms }] in the player's order
await playSteps(overlay(content, size, cx, cy), plan, {
  start, middle, via, end: place => transform, place: () => screenBox, hooks
})
await playSeveral(event, items, (item, dx) => …)    // together side by side, or one after another
```

Places are transforms of the overlay (centred in the window, unless the caller centres it
elsewhere: the meteorite on its crater, flyBack on the piece). A caller with its own way of a step
gives a hook (`turn` — a reveal's back folding into its face, `roll` — the die's changing faces,
`explode` — the meteorite's blast over the board); any other event gets the common one.

The middle of a flight that does not grow there: flyBack (halfway, as big as the piece), the Royal
Privileges deal (the top of its curve), the meteorite (the crater).
