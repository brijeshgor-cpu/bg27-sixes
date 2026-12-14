# BG27 Sixes

A minimalist cricket batting game: six balls, one wicket, as many runs as you can. Plain HTML, CSS and
JavaScript (ES modules), no build step, no libraries, no network calls. Host the folder as it is on GitHub
Pages or Cloudflare Pages.

- Play locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
- Balance tests: `node tests/sim.mjs [games]` (Node 18+). Runs thousands of games headlessly and fails
  if a balance rule breaks.

## Controls
- Tap the field (or ← →) to aim. Pick Controlled, Attacking or Lofted (keys 1, 2, 3).
- Bowl (Space). Hit (Space, the Hit button, or tap the field) as the ball reaches you.
- Aim and shot type stay selected between balls, and both can be changed while the ball is in the air:
  tapping the field mid-delivery plays the shot in that direction.

## Architecture

The engine never touches the DOM; the UI never decides a cricket outcome.

| Module | Job |
| --- | --- |
| `src/engine/rng.js` | Seeded random numbers (mulberry32 + FNV hash) |
| `src/engine/config.js` | Every tunable number: venues, difficulty, bowlers, deliveries, fielding positions, formations, modes |
| `src/engine/geometry.js` | Field coordinates, elliptical boundary, scoring sectors |
| `src/engine/bowling.js` | Delivery choice (sequencing + optional adaptation), field choice, delivery attributes |
| `src/engine/timing.js` | Ball kinematics in elapsed ms, timing window, zones, timing quality |
| `src/engine/shots.js` | Intent + direction + delivery → named stroke, suitability, line fit |
| `src/engine/fielding.js` | Field building; ball flight, catches, ground interception, runs |
| `src/engine/outcome.js` | Shot outcome: miss/edge/contact → flight → result, wickets, extras |
| `src/engine/game.js` | Innings state machine shared by the UI and the simulator |
| `src/ui/render.js` | Canvas renderer with a camera that zooms to the pitch for the delivery |
| `src/ui/audio.js` | Synthesised sounds (Web Audio) and vibration |
| `src/ui/store.js` | Settings and statistics in localStorage (fails safely) |
| `src/ui/main.js` | Input, timing capture, animation, screens |
| `tests/sim.mjs`, `tests/strats.mjs` | Headless balance tests and simulated players |

### Determinism
Each game has a seed. Deliveries come from one random stream; each ball's outcome uses its own stream
seeded by (game seed, ball number). So the player's choices never shift the delivery sequence, and the same
seed plus the same inputs replays the same game. With adaptation off (Daily mode), every player gets the
same deliveries. Because the engine is deterministic, a future leaderboard can verify a score server-side by
replaying the seed and the submitted inputs.

### How an outcome is decided
1. **Timing**: tap time minus the ball's real arrival time, divided by the window (which shrinks for pace,
   deception, yorkers and lofted shots, and grows on Easy). Five zones; beyond 4.5 windows the bat misses.
2. **Stroke**: intent + region + effective length (height counts) → stroke name and suitability. Playing
   against the line costs control. Sweeps and going down the track are spin options.
3. **Miss**: driven by timing, then suitability, movement and deception. A miss on the stumps is bowled or
   LBW; a missed attacking shot to a spinner with the keeper up can be stumped; a miss on a wide line is a wide.
4. **Edge**: more likely with poor contact and movement; edges fly to the keeper and slips.
5. **Contact**: exit speed from intent and contact quality, launch angle from intent with spread from poor
   timing, direction = aim + timing pull (early → leg side) + spread.
6. **Flight**: projectile with drag; any fielder who can get under it below 3 m gets a catch chance that
   falls with effort; carry past the rope is six. On the ground, the first fielder who can cut it off stops it;
   runs come from the time to retrieve and return the ball.

## Calibration (medium, Melbourne, random bowler, 3,000 games each)

| Simulated player | Timing SD | Average | Median | 90th pct | Out | Sixes per ball |
| --- | --- | --- | --- | --- | --- | --- |
| Beginner (random aim and shot) | 110 ms | 3.4 | 2 | 9 | 67% | 0.03 |
| Competent (sensible plan, misreads length) | 60 ms | 6.3 | 6 | 14 | 57% | 0.08 |
| Expert (reads length, aims at gaps) | 30 ms | 15.1 | 16 | 26 | 37% | 0.22 |

36 (six sixes) happens in about 0.1% of expert games. The Death-over specialist is the hardest bowler
(expert average 8.6). Easy lifts a competent player from 6.6 to 8.0; Hard drops it to 5.5.
Balance rules checked on every run: timing, shot choice against length, wicket risk by intent, field
placement, gaps, sweep against spin, pull against short pace, boundary size, perfect timing not guaranteeing
a six, skill ordering, reproducibility and player-independent deliveries.

## Status
Phase 1 is complete: Six Ball Challenge, bowling engine with six bowler types and sequencing, timing meter,
three shot types, direction, top-down field, scoring and wickets, mobile UI, settings, basic records. The
engine already reads venue and difficulty from config (all eight venues are defined; difficulty is in
Settings). Next: venue picker and field intelligence (Phase 2), then the other modes, Daily and
achievements (Phase 3).
