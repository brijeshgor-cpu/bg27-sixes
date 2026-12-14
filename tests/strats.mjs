// Simulated players. They see what a human sees: the field before the ball, the length and line
// after release (an expert reads it well, a beginner barely at all). They never see hidden spin/deception.
import { boundaryDist } from '../src/engine/geometry.js';
import { resolve } from '../src/engine/outcome.js';
import { rng, hashSeed } from '../src/engine/rng.js';

const ang = (f) => Math.atan2(f.x, -(f.y - 10)) * 180 / Math.PI;
const dist = (f) => Math.hypot(f.x, f.y - 10);

// The angle in [lo, hi] furthest from fielders at the depth that matters (deep for lofted).
export function bestGap(field, deep, venue, lo = -140, hi = 140) {
  let best = (lo + hi) / 2, bestScore = -1e9;
  for (let a = lo; a <= hi; a += 3) {
    let m = 1e9;
    for (const f of field.fielders) {
      if (f.keeper) continue;
      const isDeep = dist(f) > 40;
      if (deep !== isDeep && deep) continue;            // lofted: infielders are cleared
      m = Math.min(m, Math.abs(ang(f) - a) * (isDeep === deep ? 1 : 0.6));
    }
    const sc = Math.min(m, 40) - (deep ? 0.15 * boundaryDist(a, venue) : 0);
    if (sc > bestScore) { bestScore = sc; best = a; }
  }
  return best;
}

// Where a sensible batter looks to score off each length.
const PLAN = {
  FT: ['lofted', -40, 40], F: ['lofted', -45, 45], G: ['lofted', -50, 50], S: ['lofted', -110, -50],
  B: ['lofted', -120, -60], Y: ['attacking', -30, 40],
};
const SPIN_PLAN = { F: ['lofted', -45, 35], G: ['lofted', -45, 35], FT: ['lofted', -40, 40], S: ['attacking', -110, -60], B: ['attacking', -110, -60], Y: ['controlled', -30, 40] };

export const STRATS = {
  beginner: { sd: 110, miss: 0.08, pick(g, r) {
    return { intent: ['controlled', 'attacking', 'lofted', 'lofted'][Math.floor(r() * 4)], angle: r.range(-140, 140) };
  } },
  competent: { sd: 60, miss: 0.02, pick(g, r) {
    const c = r() < 0.25 ? 'G' : g.del.cls;                // misreads the length now and then
    const [intent, lo, hi] = PLAN[c];
    return { intent: intent === 'lofted' && r() < 0.4 ? 'attacking' : intent, angle: r.range(lo, hi) };
  } },
  expert: { sd: 30, miss: 0, pick(g, r) {
    const P = (g.del.spinner ? SPIN_PLAN : PLAN)[g.del.cls];
    const [intent, lo, hi] = P;
    return { intent, angle: bestGap(g.field, intent === 'lofted', g.venue, lo, hi) };
  } },
  // Upper bound: tries every option on this exact ball and picks the best expected value.
  oracle: { sd: 30, miss: 0, pick(g) {
    let best = null;
    for (const intent of ['controlled', 'attacking', 'lofted']) for (let a = -140; a <= 140; a += 10) {
      let ev = 0;
      for (let k = 0; k < 10; k++) {
        const o = resolve({ del: g.del, intent, angle: a, err: rng(hashSeed(k))().toFixed(3) * 60 - 30, field: g.field, venue: g.venue, diff: g.diff, freeHit: g.freeHit, rng: rng(hashSeed('or', k, a)) });
        ev += o.runs - (o.wicket ? 8 : 0);
      }
      if (!best || ev > best.ev) best = { ev, intent, angle: a };
    }
    return best;
  } },
};
