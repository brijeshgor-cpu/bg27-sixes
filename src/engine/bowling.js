// Bowling: chooses the next delivery from the bowler's repertoire, shaped by a plan (sequencing) and,
// when allowed, by what the batter has done so far. The ball and field are fixed before the player
// chooses a shot: the bowler never sees the current selection.
import { DELIVERIES, BOUNCE_H, lengthClass } from './config.js';
import { clamp } from './rng.js';

const PACE_SHORT = new Set(['short', 'bouncer']);

export function chooseType(bowler, hist, player, opts) {
  const { diff, adaptive } = opts;
  const w = { ...bowler.rep };
  const last = hist[hist.length - 1], last2 = hist[hist.length - 2];
  // Variety: don't repeat, and set the batter up.
  if (last) w[last.type] *= last2 && last2.type === last.type ? 0.15 : 0.5;
  if (!bowler.spinner) {
    if (last && last2 && PACE_SHORT.has(last.type) && PACE_SHORT.has(last2.type)) { if (w.yorker) w.yorker *= 2.4; if (w.full) w.full *= 1.4; }
    if (last && PACE_SHORT.has(last.type) && w.yorker) w.yorker *= 1.4;
    const fastRun = hist.slice(-2).filter((d) => d.type !== 'slower').length;
    if (fastRun === 2 && w.slower) w.slower *= 1.9;
  } else if (last && last.type === 'flighted') { if (w.flatter) w.flatter *= 1.5; if (w.armball) w.armball *= 1.4; }

  if (adaptive && player.swings >= 2) {
    const loftShare = player.intent.lofted / player.swings;
    if (loftShare >= 0.5) { for (const k of ['yorker', 'slower', 'wideyorker', 'flatter', 'armball']) if (w[k]) w[k] *= 1.6; }
    if (player.intent.controlled / player.swings >= 0.6) { for (const k of ['full', 'good', 'inswinger', 'offbreak', 'legbreak']) if (w[k]) w[k] *= 1.2; }
    for (const [t, n] of Object.entries(player.boundByType)) if (w[t]) w[t] *= Math.pow(0.65, n);
    if (bowler.spinner && player.sweeps >= 2) { if (w.flatter) w.flatter *= 1.4; if (w.armball) w.armball *= 1.4; }
  }
  // Difficulty: easier bowlers lean on their stock ball, harder ones mix it up.
  for (const k of Object.keys(w)) w[k] = Math.pow(Math.max(w[k], 1e-4), 1 / diff.variety);
  return w;
}

export function chooseField(bowler, type, player, opts, r) {
  const roll = r();
  let id = bowler.field;
  if (!bowler.spinner && PACE_SHORT.has(type) && roll < 0.5) id = 'legside';   // a short-ball plan, though not always shown
  if (opts.adaptive && player.scoring >= 3) {
    const leg = player.leg / player.scoring;
    if (leg >= 0.65) id = 'legside';
    else if (leg <= 0.35) id = 'offside';
  }
  if (opts.adaptive && player.swings >= 2 && player.intent.lofted / player.swings >= 0.5 && roll > 0.3) id = 'boundary';
  return id;
}

export function buildDelivery(type, bowler, prev, opts, r) {
  const { diff, venue } = opts;
  const T = DELIVERIES[type];
  const acc = clamp(bowler.acc + diff.acc, 0.5, 0.97);
  let len = r.range(...T.len) + r.normal() * (1 - acc) * 2.2;
  let line = r.range(...T.line) + r.normal() * (1 - acc) * 0.45;
  let cls = lengthClass(len);
  if ((type === 'yorker' || type === 'wideyorker') && len < -0.15) cls = 'FT';
  const kmh = bowler.speed * (T.spd || 1) * diff.speed * (1 + r.normal() * 0.015);
  const swing = ((T.swing || 0) * r.range(0.7, 1.2) + (bowler.spinner ? 0 : r.normal() * 0.05)) * bowler.swing * venue.swing;
  const seam = bowler.spinner ? 0 : r.normal() * 0.07 * bowler.seam * venue.seam;
  const spin = bowler.spinner ? ((T.spin || 0) * r.range(0.75, 1.2) + r.normal() * 0.04) * bowler.spin * venue.spin : 0;
  const bh = BOUNCE_H[cls];
  let hS = r.range(bh[0], bh[1]);
  if (cls === 'G' || cls === 'S' || cls === 'B') hS *= venue.bounce * bowler.bounce;
  hS = Math.max(0.03, hS + (T.bounce || 0) + r.normal() * venue.bounceVar);
  let dec = T.dec || 0;
  if (prev && Math.abs(kmh - prev.kmh) / prev.kmh > 0.1) dec += 0.3;   // a change of pace
  dec = clamp(dec * diff.deception, 0, 1);
  const noBall = r() < 0.008 + (1 - acc) * 0.03;
  const dev = seam + spin;
  // Tells a sharp batter can learn: run-up rhythm and the wrist at release. Hard hides them.
  const runup = diff.tells ? (type === 'slower' ? 1060 : type === 'armball' || type === 'flatter' ? 830 : 900) : 900;
  const tell = diff.tells && (type === 'googly' || type === 'slower') ? (type === 'googly' ? 'wrist' : 'cutter') : null;
  return {
    runup, tell,
    type, name: cls === 'FT' ? 'Full toss' : T.name, cls, len, line, kmh, swing, seam, spin, dev, hS, dec, noBall,
    spinner: bowler.spinner, loop: (T.loop || (bowler.spinner ? 0.6 : 0.25)),
    paceOff: venue.pace * (bowler.spinner ? 0.9 : 1) * (T.paceOff || 1),
    pitchX: line - dev, relX: -0.55, relH: bowler.spinner ? 2.1 : 2.3,
    wideIfLeft: line > 0.95 || line < -0.55,
  };
}
