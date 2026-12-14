# BG27 Sixes: working notes for Claude

A minimalist cricket batting game in plain HTML, CSS and ES modules, served as static files (GitHub Pages). No build
step, no libraries. The only network call is the Daily leaderboard Worker (`worker/`). See README.md for the architecture, the outcome model and calibration numbers.

## Rules
- The engine (`src/engine/`) never touches the DOM; the UI (`src/ui/`) never decides a cricket outcome.
- Every tunable number lives in `src/engine/config.js`.
- All randomness goes through the seeded `rng.js`. Deliveries use one stream, each ball's outcome its own
  (seed, ball number) stream, so the same seed and inputs replay exactly and players can't shift the deliveries.
- Adaptive bowling reads only completed balls, never the current selection. Daily mode turns it off.
- After any engine change run `node tests/sim.mjs` and keep every balance rule passing. Update the calibration table in
  README.md when the numbers move. Don't loosen a rule to make it pass; fix the engine or explain why the rule was wrong.
- Check the UI on an iPhone-sized and a desktop viewport, in Dark and Light.
- Any engine change that alters an outcome changes old daily replays: redeploy the Worker (`cd worker && npx wrangler
  deploy`, account workers.dev `fc27-fpl`) in the same release, and bump `version.json` so open pages reload.
- The Daily share text uses coloured squares; that's the one place emoji are allowed (it's pasted into chats).

## Look (BG27 house style, shared with The Edge and Club XI)
- Inter, headings 800 with tight letter-spacing; wordmark "BG27 <b>Sixes</b>" with the name in the accent.
- Neutral greys (The Edge tokens); one accent per game: Sixes is emerald (#34C17B dark, #12804B light).
- Red, amber and green only on the timing meter and for results (wicket, four, six).
- Pill buttons and pill segmented controls (Club XI). Thin borders on panels. No emoji, gradients or cartoon styling.
- Dark by default; Settings → Appearance offers Light and Auto (follows the device).
- Fictional bowlers and venues "inspired by" real places; no real players, teams or brands.

## Phases
1. Done: Six Ball Challenge, bowling engine, timing, three shot types, direction, field, scoring, mobile UI.
2. Done: Super Over, Six Sixes, Daily + leaderboard, nets, why line, readability, tells, calibration, game feel, PWA.
3. Next: venue picker, Three Wickets, Five Over, Around the World, achievements.
