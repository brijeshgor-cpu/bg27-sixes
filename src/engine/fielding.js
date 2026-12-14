// Fielding: builds a field and works out where a hit ball goes, who stops it and how many runs it's worth.
// Physics-lite: real seconds and metres, simple drag, no animation concerns.
import { POS, FORMATIONS, FIELDER } from './config.js';
import { BAT, polar, dirVec, boundaryDist, hyp } from './geometry.js';

export function buildField(id, bowler, venue) {
  const keeperUp = bowler.spinner;
  const out = [{ key: 'keeper', name: 'Wicketkeeper', keeper: true, ...polar(180, keeperUp ? 1.6 : 14),
    run: 3.5, react: 0.15, reach: 1.9, catchReach: 2.0, catch: 0.92, ground: 0.97, deep: false }];
  for (const k of FORMATIONS[id].pos) {
    const p = POS[k];
    const r = p.deep ? boundaryDist(p.a, venue) - 4 : p.r;
    out.push({ key: k, name: p.name, ...polar(p.a, r), run: FIELDER.run, react: p.deep ? FIELDER.reactDeep : FIELDER.react,
      reach: FIELDER.reach, catchReach: FIELDER.catchReach, catch: k.startsWith('slip') || k === 'gully' ? 0.8 : FIELDER.catch,
      ground: FIELDER.ground, deep: !!p.deep });
  }
  return { id, name: FORMATIONS[id].name, keeperUp, fielders: out };
}

const runsFor = (t) => (t < 2.4 ? 0 : Math.min(3, 1 + Math.floor((t - 2.4) / 2.6)));
const throwT = (p) => Math.min(hyp(p.x, p.y - 10), hyp(p.x, p.y + 10)) / 28 + 0.3;

// ang (deg), v (m/s off the bat), al (launch angle, deg). Returns the result and a path for animation.
export function flight({ ang, v, al, field, venue, r }) {
  const g = 9.81, u = dirVec(ang), bd = boundaryDist(ang, venue), F = field.fielders;
  const at = (s) => ({ x: BAT.x + u.x * s, y: BAT.y + u.y * s });
  const pts = [];
  let s0 = 0, t0 = 0, vg;

  if (al >= 6) {
    const ra = al * Math.PI / 180;
    const raw = v * v * Math.sin(2 * ra) / g;
    const K = (0.9 - 0.4 * Math.min(1, raw / 170)) * venue.carry;
    const carry = Math.max(0.5, raw * K);
    const hang = 2 * v * Math.sin(ra) / g * (0.7 + 0.2 * K);
    const H = (s) => Math.max(0, s * Math.tan(ra) * (1 - s / carry));
    const T = (s) => hang * s / carry;
    const end = Math.min(carry, bd);
    // Earliest point where any fielder can get under it (catchable below 3 m).
    let best = null;
    const behind = Math.abs(ang) > 110;
    for (let i = 0; i < F.length; i++) {
      const f = F[i];
      if (f.keeper && !behind) continue;   // the keeper only takes what goes behind
      for (let s = 1.5; s <= end; s += 0.5) {
        const h = H(s); if (h > 3.0) continue;
        const p = at(s), d = hyp(f.x - p.x, f.y - p.y), tb = T(s);
        const reach = f.catchReach + Math.max(0, tb - f.react - (f.deep ? 0.2 : 0)) * f.run * 0.85;   // tracking a high ball is slower than sprinting
        if (d <= reach) {
          if (!best || tb < best.tb) {
            const e = d / Math.max(reach, 0.01);
            let pc = f.catch * (0.97 - 0.55 * e ** 1.2);
            if (al < 15 && v > 26 && s < 35) pc *= 0.7;   // fierce, flat
            if (h < 0.35) pc *= 0.55;                     // scooped off the turf
            if (s > bd - 3) pc *= 0.85;                   // juggling on the rope
            best = { i, s, tb, pc, e };
          }
          break;
        }
      }
    }
    const steps = 22, lim = best ? best.s : carry >= bd ? Math.min(carry, bd + 14) : carry;
    for (let k = 0; k <= steps; k++) { const s = lim * k / steps; pts.push({ ...at(s), h: H(s), t: T(s) }); }
    if (best && r() < best.pc) return { kind: 'caught', fi: best.i, pts, carry, boundaryCatch: best.s > bd - 6 };
    const dropped = !!best && best.e < 0.5;   // a real chance put down, not a dive that fell short
    if (carry >= bd) return { kind: 'six', pts, carry, dropped, fi: best ? best.i : -1 };
    if (best) { // got to it but couldn't hold it: the ball dies near the fielder
      const f = F[best.i], tr = best.tb + 0.8 + throwT(f);
      return { kind: 'runs', runs: Math.min(runsFor(tr), 1), fi: best.i, pts, dropped, carry };
    }
    s0 = carry; t0 = hang; vg = v * Math.cos(ra) * 0.42;
  } else {
    vg = v * Math.cos(al * Math.PI / 180) * 0.95;
  }

  // Along the ground from s0.
  const a = venue.decel, stop = (vg * vg) / (2 * a), limit = bd - s0;
  const tAt = (s) => t0 + (vg - Math.sqrt(Math.max(0, vg * vg - 2 * a * s))) / a;
  const reachS = Math.min(stop, limit);
  let hit = null;
  for (let s = 0; s <= reachS && !hit; s += 0.75) {
    const p = at(s0 + s), tb = tAt(s);
    for (let i = 0; i < F.length; i++) {
      const f = F[i]; if (f.keeper && Math.abs(ang) < 100) continue;
      const d = hyp(f.x - p.x, f.y - p.y);
      if (f.react + Math.max(0, d - f.reach) / f.run <= tb) { hit = { i, s, tb, p }; break; }
    }
  }
  const gEnd = hit ? hit.s : reachS;
  for (let k = 1; k <= 10; k++) { const s = gEnd * k / 10; pts.push({ ...at(s0 + s), h: 0, t: tAt(s) }); }
  if (hit) {
    const f = F[hit.i], vAt = Math.sqrt(Math.max(0, vg * vg - 2 * a * hit.s));
    const clean = r() < f.ground * (1 - 0.012 * Math.max(0, vAt - 16));
    if (!clean && f.deep && stop >= limit) {
      const p2 = at(bd); pts.push({ ...p2, h: 0, t: hit.tb + 0.6 });
      return { kind: 'four', fi: hit.i, pts, misfield: true };
    }
    const tr = hit.tb + 0.35 + (clean ? 0 : 1.2) + throwT(hit.p);
    return { kind: 'runs', runs: runsFor(tr), fi: hit.i, pts, misfield: !clean };
  }
  if (stop >= limit) return { kind: 'four', fi: -1, pts };
  // Stopped in a gap: nearest fielder chases it.
  const p = at(s0 + stop), tStop = t0 + vg / a;
  let fi = 0, tf = 1e9;
  F.forEach((f, i) => { const t = f.react + hyp(f.x - p.x, f.y - p.y) / f.run; if (t < tf) { tf = t; fi = i; } });
  return { kind: 'runs', runs: runsFor(Math.max(tStop, tf) + 0.35 + throwT(p)), fi, pts };
}
