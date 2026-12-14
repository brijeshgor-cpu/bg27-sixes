# BG27 Sixes

A minimalist cricket batting game: six balls, one wicket, as many runs as you can. Plain HTML, CSS and
JavaScript (ES modules), no build step, no libraries. Host the folder as it is on GitHub Pages or Cloudflare
Pages. The only network call is the optional Daily leaderboard (`worker/`); the game works offline without it.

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
| `src/engine/explain.js` | Why a ball went the way it did: timing, shot and line scores plus one sentence |
| `src/ui/main.js` | Input, timing capture, animation, screens, nets coaching, calibration, daily share |
| `src/ui/board.js` | Daily leaderboard client (fails quietly offline) |
| `worker/index.js` | Cloudflare Worker: replays each submitted daily from its seed and inputs, stores verified scores in KV |
| `sw.js`, `manifest.webmanifest`, `version.json` | Install and offline (network first); bump `version.json`'s build on each release so open pages reload between innings |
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
| Beginner (random aim and shot) | 110 ms | 4.0 | 3 | 10 | 69% | 0.03 |
| Competent (sensible plan, misreads length) | 60 ms | 7.1 | 7 | 15 | 58% | 0.08 |
| Expert (reads length, aims at gaps) | 30 ms | 15.7 | 16 | 26 | 38% | 0.22 |

Running: a single needs 2.4 s from bat to the fielder's throw, and each extra run 2.6 s more (it was 3.2 s and 3.0 s, so a
well-hit drive stopped by an infielder scored nothing). With perfect timing into a gap, ground shots now score a dot 8–15%
of the time and a four 42%.

36 (six sixes) happens in about 0.1% of expert games. The Death-over specialist is the hardest bowler
(expert average 8.6). Easy lifts a competent player from 6.6 to 8.0; Hard drops it to 5.5.
Balance rules checked on every run: timing, shot choice against length, wicket risk by intent, field
placement, gaps, sweep against spin, pull against short pace, boundary size, perfect timing not guaranteeing
a six, skill ordering, reproducibility and player-independent deliveries.

## Modes
- **Six Ball Challenge:** six legal balls, one wicket.
- **Super Over:** chase a target (9–17) with two wickets against a death bowler, fast bowler, variation or swing.
- **Six Sixes:** anything but a six ends it.
- **Daily:** one seed per date (`dailyInfo()`), Medium, no adaptation, the same balls for everyone. The first attempt
  of the day is ranked; replays don't count. Share card (copy or share sheet) and a leaderboard.
- **Nets:** six coached balls (full, short, good, yorker, full, bouncer) on Easy. The first game a new player
  starts is the nets; nothing is recorded.

## Reading the ball
- The top-down view leaves a trail of the delivery; sideways movement is drawn 1.6× so swing and turn read on a phone.
- After each ball the why line gives Time, Shot and Line scores (0–100) and one sentence (`explain()`).
- Tells on Easy and Medium: the slower ball has a longer run-up (1.06 s vs 0.9 s), the arm ball and flatter one a
  shorter one, and the googly and slower ball flash at release. Hard has none.
- Meter zones read without colour: very early and very late are hatched, perfect has white edges.

## Daily leaderboard
`worker/` deploys with `npx wrangler deploy` (KV namespace `BOARD`). A score is the Worker's own replay of the
submitted inputs (`replay()` from the engine), never the number the client sends, so edited scores don't work. It
can't stop a bot that plays well, and one entry per device id is easy to dodge: it's a friendly board, not a
competition with prizes. If a browser's maths ever differed from the Worker's, the board shows the Worker's score.

## Status
Done: Phase 1, plus Super Over, Six Sixes, Daily with leaderboard, nets tutorial, why line, side-on strip, delivery
trail, tells, calibration (Settings → Calibrate timing), hit-stop, camera on sixes, flying stumps, last-ball moment,
wagon wheel, colour-blind meter, install and offline. Next: venue picker, Three Wickets, Five Over, Around the World,
achievements, and a real-device timing check on iPhone and Android.
