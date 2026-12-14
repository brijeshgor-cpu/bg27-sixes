// Headless balance tests: thousands of games with no rendering.
// node tests/sim.mjs [games]      prints distributions and fails on any broken balance rule.
import { Game, replay as replayGame } from '../src/engine/game.js';
import { explain } from '../src/engine/explain.js';
import { resolve } from '../src/engine/outcome.js';
import { rng, hashSeed } from '../src/engine/rng.js';
import { BOWLERS, DIFF, VENUES, FORMATIONS } from '../src/engine/config.js';
import { buildField } from '../src/engine/fielding.js';
import { buildDelivery } from '../src/engine/bowling.js';

const N = +process.argv[2] || 3000;
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) fails++; };

import { STRATS } from './strats.mjs';

function runGames(strat, n, gopts = {}) {
  const S = STRATS[strat];
  const scores = [], tally = { balls: 0, six: 0, four: 0, wk: 0, perfect: 0, swings: 0, full: 0 };
  for (let i = 0; i < n; i++) {
    const g = new Game({ seed: hashSeed(strat, i, JSON.stringify(gopts)), ...gopts });
    const r = rng(hashSeed('player', strat, i));
    while (!g.over) {
      const { intent, angle } = S.pick(g, r);
      const err = r() < S.miss ? null : r.normal() * S.sd;
      const res = g.play(intent, angle, err);
      if (res.legal) tally.balls++;
      if (res.runs === 6) tally.six++;
      if (res.runs === 4) tally.four++;
    }
    tally.wk += g.wkts; tally.perfect += g.perfect; tally.swings += g.swings;
    if (g.runs >= 36) tally.full++;
    scores.push(g.runs);
  }
  scores.sort((a, b) => a - b);
  const avg = scores.reduce((a, b) => a + b, 0) / n;
  return { avg, p10: scores[Math.floor(n * .1)], med: scores[Math.floor(n / 2)], p90: scores[Math.floor(n * .9)], max: scores[n - 1],
    sixPerBall: tally.six / tally.balls, fourPerBall: tally.four / tally.balls, wkRate: tally.wk / n, perfect36: tally.full / n };
}

const fmt = (x, d = 1) => (typeof x === 'number' ? x.toFixed(d) : x);
console.log(`\nScoring by player type (${N} games each, medium, Melbourne, random bowler)`);
console.log('strategy    avg   p10  med  p90  max  six/ball four/ball out%  36s');
const res = {};
for (const s of ['beginner', 'competent', 'expert']) {
  const x = res[s] = runGames(s, N);
  console.log(`${s.padEnd(10)} ${fmt(x.avg).padStart(5)} ${String(x.p10).padStart(4)} ${String(x.med).padStart(4)} ${String(x.p90).padStart(4)} ${String(x.max).padStart(4)}   ${fmt(x.sixPerBall, 2)}     ${fmt(x.fourPerBall, 2)}    ${fmt(x.wkRate * 100, 0).padStart(3)}  ${fmt(x.perfect36 * 100, 2)}%`);
}

// Isolated comparisons on identical deliveries.
const venue = VENUES.melbourne, diff = DIFF.medium;
function mean(fn, n = 4000) {
  let runs = 0, wk = 0, six = 0;
  for (let i = 0; i < n; i++) { const o = fn(i); runs += o.runs; wk += o.wicket ? 1 : 0; six += o.runs === 6 ? 1 : 0; }
  return { runs: runs / n, wk: wk / n, six: six / n };
}
function trial(type, bowlerId, intent, angle, err, fieldId, i, v = venue) {
  const b = BOWLERS[bowlerId], r = rng(hashSeed('t', type, i));
  const del = buildDelivery(type, b, null, { diff, venue: v }, r); del.noBall = false;
  const field = buildField(fieldId || b.field, b, v);
  return resolve({ del, intent, angle, err, field, venue: v, diff, freeHit: false, rng: rng(hashSeed('o', type, intent, angle, err, i)) });
}
console.log('\nBalance rules');
const perf = mean((i) => trial('full', 'fast', 'lofted', -15, 0, 'balanced', i));
const late = mean((i) => trial('full', 'fast', 'lofted', -15, 110, 'balanced', i));
check(perf.runs > late.runs * 1.4, `perfect timing beats late timing (lofted vs full ball): ${fmt(perf.runs, 2)} vs ${fmt(late.runs, 2)} runs/ball`);
const pullShort = mean((i) => trial('short', 'fast', 'lofted', -85, 0, 'pace', i));
const pullYorker = mean((i) => trial('yorker', 'fast', 'lofted', -85, 0, 'pace', i));
check(pullShort.runs > pullYorker.runs * 1.5, `pull/hook pays against short balls, not yorkers: ${fmt(pullShort.runs, 2)} vs ${fmt(pullYorker.runs, 2)}`);
const ctl = mean((i) => trial('good', 'fast', 'controlled', 40, (i % 7 - 3) * 25, 'balanced', i));
const lof = mean((i) => trial('good', 'fast', 'lofted', 40, (i % 7 - 3) * 25, 'balanced', i));
check(ctl.wk < lof.wk * 0.6, `controlled shots carry less wicket risk than lofted: ${fmt(ctl.wk * 100, 1)}% vs ${fmt(lof.wk * 100, 1)}%`);
check(lof.six > ctl.six, `lofted shots bring the sixes: ${fmt(lof.six * 100, 1)}% vs ${fmt(ctl.six * 100, 1)}%`);
const openSix = mean((i) => trial('full', 'fast', 'lofted', -15, 0, 'aggressive', i));
const guardSix = mean((i) => trial('full', 'fast', 'lofted', -15, 0, 'boundary', i));
check(openSix.runs > guardSix.runs + 0.4, `field placement matters (long-on open vs guarded): ${fmt(openSix.runs, 2)} vs ${fmt(guardSix.runs, 2)}`);
const gapG = mean((i) => trial('good', 'fast', 'controlled', 50, 0, 'legside', i));
const fieldedG = mean((i) => trial('good', 'fast', 'controlled', -95, 0, 'legside', i));
check(gapG.runs > fieldedG.runs, `a controlled shot into a gap beats one into a packed field: ${fmt(gapG.runs, 2)} vs ${fmt(fieldedG.runs, 2)}`);
const sweepSpin = mean((i) => trial('offbreak', 'offspin', 'attacking', -125, 0, 'spin', i));
const driveSpin = mean((i) => trial('offbreak', 'offspin', 'attacking', 0, 0, 'spin', i));
const pullShortPace = mean((i) => trial('short', 'fast', 'attacking', -85, 0, 'pace', i));
const driveShortPace = mean((i) => trial('short', 'fast', 'attacking', 0, 0, 'pace', i));
check(sweepSpin.runs > driveSpin.runs, `against spin, the sweep beats driving into a spin field: ${fmt(sweepSpin.runs, 2)} vs ${fmt(driveSpin.runs, 2)}`);
check(pullShortPace.runs > driveShortPace.runs, `against short pace, the pull beats the straight drive: ${fmt(pullShortPace.runs, 2)} vs ${fmt(driveShortPace.runs, 2)}`);
const bigV = mean((i) => trial('full', 'fast', 'lofted', -15, 15, 'balanced', i, VENUES.melbourne));
const smallV = mean((i) => trial('full', 'fast', 'lofted', -15, 15, 'balanced', i, VENUES.auckland));
check(smallV.six > bigV.six, `shorter boundaries give more sixes (Auckland vs Melbourne straight): ${fmt(smallV.six * 100, 1)}% vs ${fmt(bigV.six * 100, 1)}%`);
check(perf.six < 0.75, `a perfect lofted drive doesn't guarantee six: ${fmt(perf.six * 100, 0)}% sixes`);
check(res.expert.avg > res.competent.avg && res.competent.avg > res.beginner.avg, 'skill orders scores: expert > competent > beginner');
check(res.expert.max >= 30 && res.expert.perfect36 < 0.01, `big scores are reachable but 36 is rare for experts: best ${res.expert.max}, 36 in ${fmt(res.expert.perfect36 * 100, 2)}% of games`);
check(res.expert.sixPerBall > 0.15 && res.expert.sixPerBall < 0.5, `experts hit sixes, not every ball: ${fmt(res.expert.sixPerBall, 2)} a ball`);
// Same seed, same inputs = same game.
const replay = (seed) => { const g = new Game({ seed }); const r = rng(7); while (!g.over) g.play('attacking', r.range(-90, 90), r.normal() * 40); return g.log.map((x) => x.label + x.del.type).join(); };
check(replay(42) === replay(42), 'identical seed and inputs replay identically');
// Daily mode: delivery sequence identical whatever the player does.
const seq = (strat) => { const g = new Game({ seed: 20261214, adaptive: false }); const r = rng(strat); const out = [];
  for (let k = 0; k < 6 && !g.over; k++) { out.push(g.del.type + g.del.kmh.toFixed(1)); g.play(['lofted', 'controlled'][strat % 2], 0, 0); } return out; };
const a = seq(1), b = seq(2), m = Math.min(a.length, b.length);
check(a.slice(0, m).join() === b.slice(0, m).join(), 'non-adaptive deliveries do not depend on the player');
// Modes
function modeRun(strat, mode, n) {
  const S = STRATS[strat]; let won = 0, best = 0, expl = 0;
  for (let i = 0; i < n; i++) {
    const g = new Game({ mode, seed: hashSeed(mode, strat, i) }), r = rng(hashSeed('m', strat, i));
    while (!g.over) { const p = S.pick(g, r); const o = g.play(p.intent, p.angle, r() < S.miss ? null : r.normal() * S.sd); if (explain(o).text) expl++; }
    if (g.result === 'won') won++; best = Math.max(best, g.best6);
  }
  return { won: won / n, best, expl };
}
console.log('\nModes');
const so = {}, ss = {};
for (const s of ['beginner', 'competent', 'expert']) {
  so[s] = modeRun(s, 'superover', 1500); ss[s] = modeRun(s, 'sixes', 3000);
  console.log(`  ${s.padEnd(10)} Super Over won ${fmt(so[s].won * 100, 0)}%   Six Sixes completed ${fmt(ss[s].won * 100, 2)}% (best streak ${ss[s].best})`);
}
check(so.expert.won > so.competent.won && so.competent.won > so.beginner.won, 'Super Over: skill wins more chases');
check(so.competent.won > 0.15 && so.competent.won < 0.6 && so.expert.won < 0.9, `Super Over targets are fair: competent ${fmt(so.competent.won * 100, 0)}%, expert ${fmt(so.expert.won * 100, 0)}%`);
check(ss.expert.won < 0.02, `Six Sixes is rare: expert ${fmt(ss.expert.won * 100, 2)}%`);
// Daily: same date = same game for everyone; a replay of the inputs reproduces the score.
const dg = (k) => { const g = new Game({ daily: '2026-12-20' }); const r = rng(k); while (!g.over) { const p = STRATS.expert.pick(g, r); g.play(k % 2 ? p.intent : 'controlled', p.angle, r.normal() * 30); } return g; };
const d1 = dg(1), d2 = dg(2);
check(d1.bowlerId === d2.bowlerId && d1.venueId === d2.venueId && d1.log[0].del.type === d2.log[0].del.type, `Daily: same bowler, venue and first ball for everyone (${d1.bowler.role}, ${d1.venue.name})`);
const rp = replayGame({ daily: '2026-12-20' }, d1.inputs);
const lab = (g) => g.log.map((x) => x.label).join();
check(lab(rp) === lab(d1) && rp.runs === d1.runs, `Daily: replaying the inputs reproduces every ball (${d1.runs}/${d1.wkts} in ${d1.log.length} balls)`);
// Bowler type matters: best simple approach per bowler differs.
console.log('\nBy bowler (expert strategy)');
for (const id of Object.keys(BOWLERS)) { const x = runGames('expert', 800, { bowler: id }); console.log(`  ${BOWLERS[id].role.padEnd(24)} avg ${fmt(x.avg)}  six/ball ${fmt(x.sixPerBall, 2)}  out ${fmt(x.wkRate * 100, 0)}%`); }
console.log('\nBy difficulty (competent strategy)');
for (const d of Object.keys(DIFF)) { const x = runGames('competent', 800, { difficulty: d }); console.log(`  ${d.padEnd(7)} avg ${fmt(x.avg)}  out ${fmt(x.wkRate * 100, 0)}%`); }
console.log(fails ? `\n${fails} balance rule(s) failed` : '\nAll balance rules pass');
process.exit(fails ? 1 : 0);
