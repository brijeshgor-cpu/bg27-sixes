// Game state: one innings of a mode. Knows nothing about the screen; the UI and the simulator
// both drive it the same way: read game.del / game.field, then call game.play(intent, angle, errMs).
import { rng, hashSeed } from './rng.js';
import { MODES, DIFF, VENUES, BOWLERS, dailyInfo } from './config.js';
import { chooseType, chooseField, buildDelivery } from './bowling.js';
import { buildField } from './fielding.js';
import { resolve } from './outcome.js';
import { kinematics } from './timing.js';

export class Game {
  constructor(o = {}) {
    this.mode = MODES[o.mode || 'sixball'];
    if (o.daily) { // everyone gets the same game
      const d = dailyInfo(o.daily);
      this.daily = d; o = { ...o, seed: hashSeed('daily', d.date), difficulty: 'medium', venue: d.venue, adaptive: false, bowler: undefined };
    }
    this.seed = o.seed ?? ((Math.random() * 2 ** 32) >>> 0);
    this.diffId = this.mode.difficulty || o.difficulty || 'medium'; this.diff = DIFF[this.diffId];
    this.venueId = o.venue || 'melbourne'; this.venue = VENUES[this.venueId];
    this.adaptive = this.mode.practice ? false : (o.adaptive ?? this.diff.adapt);
    const ids = this.mode.bowlers || Object.keys(BOWLERS);
    this.bowlerId = this.mode.bowler || o.bowler || ids[Math.floor(rng(hashSeed(this.seed, 'bowler'))() * ids.length)];
    this.bowler = BOWLERS[this.bowlerId];
    this.brng = rng(hashSeed(this.seed, 'bowl'));
    Object.assign(this, { runs: 0, wkts: 0, legal: 0, extras: 0, n: 0, log: [], hist: [], freeHit: false, over: false,
      fours: 0, sixes: 0, perfect: 0, swings: 0, streak6: 0, best6: 0 });
    if (this.mode.target) { const [a, b] = this.mode.target; this.target = a + Math.floor(rng(hashSeed(this.seed, 'target'))() * (b - a + 1)); }
    this.result = null; this.inputs = [];
    this.player = { intent: { controlled: 0, attacking: 0, lofted: 0 }, swings: 0, leg: 0, scoring: 0, boundByType: {}, sweeps: 0 };
    this.prepare();
  }

  get ballsLeft() { return this.mode.balls - this.legal; }
  get need() { return this.target == null ? null : Math.max(0, this.target - this.runs); }

  prepare() {
    const opts = { diff: this.diff, venue: this.venue, adaptive: this.adaptive };
    const w = chooseType(this.bowler, this.hist, this.player, opts);
    let type = this.brng.weighted(w);                      // always drawn, so a script doesn't shift the stream
    if (this.mode.script) type = this.mode.script[this.legal] || type;
    this.fieldId = chooseField(this.bowler, type, this.player, opts, this.brng);
    this.field = buildField(this.fieldId, this.bowler, this.venue);
    this.del = buildDelivery(type, this.bowler, this.hist[this.hist.length - 1], opts, this.brng);
    this.kin = kinematics(this.del);
    this.n++;
  }

  // errMs: tap time minus ideal contact time (negative = early); null = no shot.
  play(intent, angle, errMs) {
    const del = this.del;
    this.inputs.push([intent, Math.round(angle * 100) / 100, errMs == null ? null : Math.round(errMs * 10) / 10]);
    angle = this.inputs[this.inputs.length - 1][1]; errMs = this.inputs[this.inputs.length - 1][2];   // what a replay will see
    const res = resolve({ del, intent, angle, err: errMs, field: this.field, venue: this.venue, diff: this.diff,
      freeHit: this.freeHit, rng: rng(hashSeed(this.seed, 'out', this.n)) });
    res.del = del; res.intent = intent; res.angle = angle; res.freeHit = this.freeHit; res.field = this.field;
    this.runs += res.runs + res.extras; this.extras += res.extras;
    if (res.legal) this.legal++;
    if (res.wicket) this.wkts++;
    if (errMs != null) {
      this.swings++; this.player.swings++; this.player.intent[intent]++;
      if (res.zone === 'perfect') this.perfect++;
      if (res.stroke === 'Sweep' || res.stroke === 'Slog sweep') this.player.sweeps++;
    }
    if (res.runs > 0) { this.player.scoring++; if ((res.exitAngle ?? angle) < 0) this.player.leg++; }
    if (res.runs === 4) { this.fours++; }
    if (res.runs === 6) { this.sixes++; }
    if (res.runs >= 4) this.player.boundByType[del.type] = (this.player.boundByType[del.type] || 0) + 1;
    if (res.legal) { this.streak6 = res.runs === 6 ? this.streak6 + 1 : 0; this.best6 = Math.max(this.best6, this.streak6); }
    this.freeHit = del.noBall ? true : (res.legal ? false : this.freeHit);
    this.log.push(res); this.hist.push(del);
    const m = this.mode;
    this.over = this.wkts >= m.wickets || this.legal >= m.balls;
    if (m.sixesOnly && res.legal && res.runs !== 6) this.over = true;
    if (this.target != null && this.runs >= this.target) { this.over = true; this.result = 'won'; }
    else if (this.target != null && this.over) this.result = 'lost';
    if (m.sixesOnly && this.over) this.result = this.sixes >= 6 && this.streak6 >= 6 ? 'won' : 'lost';
    if (!this.over) this.prepare();
    return res;
  }
}

// Replays a game from its inputs: the leaderboard uses this to check a submitted score.
export function replay(opts, inputs) {
  const g = new Game(opts);
  for (const [intent, angle, err] of inputs) { if (g.over) break; g.play(intent, angle, err); }
  return g;
}
