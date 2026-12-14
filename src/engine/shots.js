// Shot selection. The player picks an intent and a direction; the engine names the stroke and judges
// how well that stroke suits this delivery.
import { clamp } from './rng.js';

export const INTENTS = {
  controlled: { name: 'Controlled', P: 27, alpha: 2,  miss: -0.05, edge: 0.7 },
  attacking:  { name: 'Attacking',  P: 34, alpha: 2,  miss: 0,     edge: 1.0 },
  lofted:     { name: 'Lofted',     P: 37.5, alpha: 29, miss: 0.05,  edge: 1.1 },
};

// st straight · od off drive · os off square · ob behind square (off) · ld/ls/lb the same on the leg side
export function region(a) {
  if (Math.abs(a) <= 20) return 'st';
  if (a > 0) return a <= 60 ? 'od' : a <= 115 ? 'os' : 'ob';
  return a >= -60 ? 'ld' : a >= -115 ? 'ls' : 'lb';
}

// How naturally each length scores in each region (1 = ideal).
const SUIT = {
  Y:  { st: .55, od: .45, os: .2,  ob: .35, ld: .45, ls: .3,  lb: .4 },
  FT: { st: .95, od: .9,  os: .75, ob: .6,  ld: .9,  ls: .85, lb: .7 },
  F:  { st: 1,   od: .95, os: .6,  ob: .45, ld: .9,  ls: .65, lb: .6 },
  G:  { st: .7,  od: .7,  os: .65, ob: .5,  ld: .6,  ls: .6,  lb: .55 },
  S:  { st: .45, od: .45, os: .95, ob: .7,  ld: .45, ls: 1,   lb: .75 },
  B:  { st: .25, od: .25, os: .55, ob: .75, ld: .25, ls: .85, lb: .8 },
};

// Height decides how a ball plays as much as length does.
export function effClass(del) {
  if (del.cls === 'G' && del.hS >= 1.05) return 'S';
  if ((del.cls === 'S' || del.cls === 'G') && del.hS >= 1.5) return 'B';
  return del.cls;
}

function strokeName(intent, eff, reg, sweep) {
  const L = intent === 'lofted', back = eff === 'S' || eff === 'B';
  if (sweep) return L ? 'Slog sweep' : 'Sweep';
  if (intent === 'controlled' && eff === 'Y') return 'Dig out';
  switch (reg) {
    case 'st': return eff === 'Y' ? (L ? 'Slog' : 'Jam out') : back ? (L ? 'Lofted punch' : 'Back-foot punch') : (L ? 'Lofted straight drive' : 'Straight drive');
    case 'od': return back ? (L ? 'Upper cut' : 'Back-foot drive') : (L ? 'Inside-out loft' : 'Cover drive');
    case 'os': return back || eff === 'G' ? (L ? 'Upper cut' : 'Cut') : (L ? 'Lofted square drive' : 'Square drive');
    case 'ob': return eff === 'Y' ? (L ? 'Scoop' : 'Dab') : back ? (L ? 'Upper cut' : 'Late cut') : (L ? 'Ramp' : 'Late dab');
    case 'ld': return back ? 'Pull' : (L ? 'Lofted on drive' : 'On drive');
    case 'ls': return back ? (L ? 'Hook' : 'Pull') : (L ? 'Slog' : 'Flick');
    default:   return eff === 'B' ? (L ? 'Hook' : 'Glance') : eff === 'Y' ? (L ? 'Scoop' : 'Glance') : (L ? 'Ramp' : 'Glance');
  }
}

// Playing against the line (e.g. a wide ball dragged to the leg side) costs control.
export function lineFit(line, a) {
  const pref = clamp(line * 80, -60, 70);
  return clamp(1 - Math.max(0, Math.abs(a - pref) - 80) / 120, 0.4, 1);
}

export function shotFor(intent, del, angle) {
  const reg = region(angle), eff = effClass(del);
  let s = SUIT[eff][reg];
  const sweep = del.spinner && intent !== 'controlled' && (reg === 'ls' || reg === 'lb') && (eff === 'F' || eff === 'G');
  if (sweep) s = Math.max(s, 0.92);
  if (del.spinner && intent === 'lofted' && (reg === 'st' || reg === 'ld' || reg === 'od') && (eff === 'F' || eff === 'G')) s = Math.max(s, 0.8); // down the track
  if (intent === 'controlled') s = 0.55 + 0.45 * s;
  else if (intent === 'lofted') s = s ** 1.2;
  return { name: strokeName(intent, eff, reg, sweep), suit: s, fit: lineFit(del.line, angle), reg, eff, sweep };
}
