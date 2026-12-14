// Shot outcome: the heart of the game. Pure function of the delivery, the player's choice and timing,
// the field and the venue, plus a seeded random stream. No rendering, no hidden drama.
import { clamp } from './rng.js';
import { windowMs, zoneOf, timingQ } from './timing.js';
import { shotFor, INTENTS } from './shots.js';
import { flight } from './fielding.js';

export const WICKET_NAMES = { bowled: 'Bowled', caught: 'Caught', lbw: 'LBW', stumped: 'Stumped' };

export function resolve(c) {
  const { del, intent, angle, err, field, venue, diff, freeHit } = c, r = c.rng;
  const I = INTENTS[intent];
  const o = { legal: !del.noBall, extras: del.noBall ? 1 : 0, runs: 0, wicket: null, how: null, zone: 'none', err,
    stroke: 'Left alone', label: 'Dot', kind: 'dot', path: null, fielder: -1, contact: false, saved: false, Q: 0 };
  const stumpsHit = Math.abs(del.line) <= 0.13 && del.hS <= 0.74;
  const padFirst = (del.cls === 'Y' || del.cls === 'F') && del.pitchX > -0.14;
  const out = (how, fi = -1) => {
    o.fielder = fi; o.how = how;
    if (freeHit || del.noBall) { o.saved = true; o.label = `${WICKET_NAMES[how]}, but not out (${del.noBall ? 'no-ball' : 'free hit'})`; o.kind = 'saved'; }
    else { o.wicket = how; o.label = WICKET_NAMES[how]; o.kind = 'wicket'; }
    return o;
  };
  const wide = () => { o.legal = false; o.extras += 1; o.label = 'Wide'; o.kind = 'wide'; return o; };

  if (err == null) { // no shot offered
    if (stumpsHit) return out(padFirst && r() < 0.5 ? 'lbw' : 'bowled');
    if (del.wideIfLeft && !del.noBall) return wide();
    o.label = 'Left alone'; return o;
  }

  const W = windowMs(del, intent, diff), t = err / W, tq = timingQ(t);
  o.zone = zoneOf(t); o.t = t; o.W = W; o.tq = tq;
  const sh = shotFor(intent, del, angle);
  o.stroke = sh.name; o.suit = sh.suit; o.fit = sh.fit; o.eff = sh.eff;
  // The sweep smothers the turn: that's why it's the shot for spin.
  const move = clamp(Math.abs(del.dev) * 1.6 + Math.abs(del.swing) * 0.6, 0, 1) * (del.spinner ? (sh.sweep ? 0.35 : 0.85) : 1);
  // Movement and deception mostly punish imperfect timing; a well-timed stroke usually finds the ball.
  const pMiss = tq <= 0 ? 1 : clamp(0.01 + 0.45 * (1 - tq) ** 1.3 + 0.22 * (1 - sh.suit) + (0.16 * move + 0.1 * del.dec) * (1.2 - tq)
    + I.miss * (1.3 - tq) + (Math.abs(del.line) > 0.75 ? 0.25 : 0) + (1 - sh.fit) * 0.15, 0.01, 0.95);
  o.pMiss = o.zone === 'perfect' ? pMiss * 0.5 : pMiss;

  if (r() < o.pMiss) { // beaten
    if (stumpsHit) return out(padFirst && r() < 0.4 ? 'lbw' : 'bowled');
    if (field.keeperUp && !sh.sweep && r() < (intent === 'lofted' ? 0.5 : intent === 'attacking' ? 0.15 : 0)) return out('stumped', 0);
    if (del.wideIfLeft && !del.noBall) return wide();
    o.label = 'Beaten'; return o;
  }
  o.contact = true;
  const Q = tq * (0.4 + 0.6 * sh.suit) * (0.6 + 0.4 * sh.fit) * (0.85 + 0.15 * r());   // last term: the middle of the bat isn't guaranteed
  o.Q = Q;

  const pEdge = clamp(0.01 + 0.25 * (1 - Q) ** 1.2 + 0.15 * move * (1.2 - tq), 0, 0.45) * I.edge;
  if (r() < pEdge) {
    o.edge = true;
    const outside = del.line > -0.05;
    if (!outside && stumpsHit && r() < 0.4) { const w = out('bowled'); o.label = o.saved ? o.label : 'Played on'; return w; }
    o.stroke = outside ? 'Outside edge' : 'Inside edge';
    const v = (del.kmh / 3.6) * (outside ? 0.45 + 0.25 * r() : 0.3 + 0.2 * r());
    const al = outside ? 4 + r() * 12 : 1 + r() * 5;
    const ang = outside ? 152 + r.normal() * 13 : -150 + r.normal() * 16;
    return land(o, flight({ ang: clamp(ang, -179, 179), v, al, field, venue, r }), out);
  }

  let v = I.P * (0.42 + 0.58 * Q) * (1 + 0.06 * clamp((del.kmh - 120) / 30, -1, 1));
  if (sh.eff === 'Y') v *= 0.55 + 0.45 * sh.suit;
  if (del.spinner && intent === 'lofted') v *= 1.1;   // using the feet to a spinner makes up for the lack of pace
  const spread = 2 + 12 * (1 - Q);
  let al;
  if (intent === 'controlled') al = Math.min(12, I.alpha + Math.abs(r.normal()) * spread);
  else if (intent === 'attacking') al = (sh.reg[0] === 'l' && (sh.eff === 'S' || sh.eff === 'B') && !sh.sweep ? 15 : I.alpha) + Math.abs(r.normal()) * spread;
  else al = I.alpha + r.normal() * (4 + 12 * (1 - Q));
  if (intent === 'lofted' && Q < 0.45 && r() < 0.4) { al = 55 + r() * 15; v *= 0.65; o.skier = true; }
  al = clamp(al, 0, 75);
  const ang = angle + clamp(t * 7, -40, 40) + r.normal() * (3 + 22 * (1 - Q));
  o.exitAngle = ang;
  return land(o, flight({ ang, v, al, field, venue, r }), out);
}

function land(o, f, out) {
  o.path = f.pts; o.fielder = f.fi;
  if (f.kind === 'caught') { out('caught', f.fi); o.boundaryCatch = f.boundaryCatch; return o; }
  if (f.kind === 'six') { o.runs = 6; o.label = 'SIX'; o.kind = 'six'; o.dropped = f.dropped; return o; }
  if (f.kind === 'four') { o.runs = 4; o.label = 'FOUR'; o.kind = 'four'; o.misfield = f.misfield; return o; }
  o.runs = f.runs; o.kind = 'runs'; o.dropped = f.dropped; o.misfield = f.misfield;
  o.label = f.runs === 0 ? (f.dropped ? 'Dropped!' : 'Dot') : f.runs === 1 ? '1 run' : `${f.runs} runs`;
  if (f.dropped && f.runs) o.label = `Dropped! ${o.label}`;
  return o;
}
