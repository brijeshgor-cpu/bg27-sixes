// Game state: one innings of a mode. Knows nothing about the screen; the UI and the simulator
// both drive it the same way: read game.del / game.field, then call game.play(intent, angle, errMs).
import { rng, hashSeed } from './rng.js';
import { MODES, DIFF, VENUES, BOWLERS } from './config.js';
import { chooseType, chooseField, buildDelivery } from './bowling.js';
import { buildField } from './fielding.js';
import { resolve } from './outcome.js';
import { kinematics } from './timing.js';

export class Game {
  constructor(o = {}) {
    this.mode = MODES[o.mode || 'sixball'];
    this.seed = o.seed ?? ((Math.random() * 2 ** 32) >>> 0);
    this.diffId = o.difficulty || 'medium'; this.diff = DIFF[this.diffId];
    this.venueId = o.venue || 'melbourne'; this.venue = VENUES[this.venueId];
    this.adaptive = o.adaptive ?? this.diff.adapt;
    const ids = Object.keys(BOWLERS);
    this.bowlerId = o.bowler || ids[Math.floor(rng(hashSeed(this.seed, 'bowler'))() * ids.length)];
    this.bowler = BOWLERS[this.bowlerId];
    this.brng = rng(hashSeed(this.seed, 'bowl'));
    Object.assign(this, { runs: 0, wkts: 0, legal: 0, extras: 0, n: 0, log: [], hist: [], freeHit: false, over: false,
      fours: 0, sixes: 0, perfect: 0, swings: 0, streak6: 0, best6: 0 });
    this.player = { intent: { controlled: 0, attacking: 0, lofted: 0 }, swings: 0, leg: 0, scoring: 0, boundByType: {}, sweeps: 0 };
    this.prepare();
  }

  get ballsLeft() { return this.mode.balls - this.legal; }

  prepare() {
    const opts = { diff: this.diff, venue: this.venue, adaptive: this.adaptive };
    const type = this.brng.weighted(chooseType(this.bowler, this.hist, this.player, opts));
    this.fieldId = chooseField(this.bowler, type, this.player, opts, this.brng);
    this.field = buildField(this.fieldId, this.bowler, this.venue);
    this.del = buildDelivery(type, this.bowler, this.hist[this.hist.length - 1], opts, this.brng);
    this.kin = kinematics(this.del);
    this.n++;
  }

  // errMs: tap time minus ideal contact time (negative = early); null = no shot.
  play(intent, angle, errMs) {
    const del = this.del;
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
    this.over = this.wkts >= this.mode.wickets || this.legal >= this.mode.balls;
    if (!this.over) this.prepare();
    return res;
  }
}
