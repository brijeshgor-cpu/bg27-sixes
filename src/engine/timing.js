// Ball flight down the pitch and the timing window. Everything is in real elapsed milliseconds,
// never frames, so a 60 Hz phone and a 120 Hz iPad play the same game.
import { clamp } from './rng.js';

const REL_Y = -9;       // release point
const GAME_K = 116;     // a 116 km/h ball takes 1000 ms from release to the bat (game time, slowed for playability)

// Where and when the ball travels: release → bounce → contact point.
export function kinematics(del) {
  const v1 = 18 * del.kmh / GAME_K;       // metres per second, game time
  const v2 = v1 * del.paceOff;
  const yB = del.cls === 'FT' ? null : 10 - del.len;
  const yC = del.cls === 'Y' ? Math.min(9.6, yB) : 9;
  let t1, t2;
  if (yB === null || yB >= yC) { t1 = (yC - REL_Y) / v1; t2 = 0; }
  else { t1 = (yB - REL_Y) / v1; t2 = (yC - yB) / v2; }
  const vC = t2 > 0 ? v2 : v1;            // speed as it reaches the bat
  return { v1, v2, vC, yR: REL_Y, yB, yC, t1, t2, T: (t1 + t2) * 1000 };
}

// Half-width of the Perfect zone, in ms.
export function windowMs(del, intent, diff) {
  let W = 52 * diff.window;
  if (del.kmh > 138) W *= 0.9;
  if (del.kmh < 100) W *= 1.12;
  W *= intent === 'controlled' ? 1.15 : intent === 'lofted' ? 0.9 : 1;
  W *= 1 - 0.22 * clamp(del.dec, 0, 1);
  if (del.cls === 'Y') W *= 0.85;
  return W;
}

export const ZONES = [
  { id: 'v-early', name: 'Very early', from: -4.5, to: -2.5, c: 'bad' },
  { id: 'early', name: 'Early', from: -2.5, to: -1, c: 'warn' },
  { id: 'perfect', name: 'Perfect', from: -1, to: 1, c: 'good' },
  { id: 'late', name: 'Late', from: 1, to: 2.5, c: 'warn' },
  { id: 'v-late', name: 'Very late', from: 2.5, to: 4.5, c: 'bad' },
];
export const MISS_T = 4.5;   // beyond this the bat never meets the ball

export function zoneOf(t) {
  const a = Math.abs(t);
  if (a <= 1) return 'perfect';
  if (a <= 2.5) return t < 0 ? 'early' : 'late';
  return t < 0 ? 'v-early' : 'v-late';
}

// Timing quality, 0 (missed entirely) to 1 (dead centre).
export function timingQ(t) {
  const a = Math.abs(t);
  if (a <= 1) return 1 - 0.08 * a;
  if (a <= 2.5) return 0.92 - (a - 1) * 0.3;
  if (a <= MISS_T) return 0.47 - (a - 2.5) * 0.19;
  return 0;
}

// Ball position at ms after release: x, y on the ground, h = height.
export function ballAt(del, k, ms) {
  const s = Math.max(0, ms / 1000);
  const x0 = del.relX, h0 = del.relH;
  const xb = del.pitchX;
  if (k.yB === null) { // full toss: straight-ish path to the stumps
    const f = Math.min(1, s / k.t1), y = k.yR + (k.yC - k.yR) * f + Math.max(0, s - k.t1) * k.v1;
    const x = x0 + (del.line - x0 - del.swing) * Math.min(1, f) + del.swing * Math.min(1, f) ** 2;
    return { x, y, h: h0 + (del.hS - h0) * Math.min(1, (y - k.yR) / (10 - k.yR)) };
  }
  const yb = k.yB;
  const preDist = yb - k.yR, tPre = preDist / k.v1;
  if (s <= tPre) {
    const f = s / tPre;
    const x = x0 + (xb - x0 - del.swing) * f + del.swing * f * f;
    const h = h0 * (1 - f) + 4 * del.loop * f * (1 - f);
    return { x, y: k.yR + preDist * f, h };
  }
  const y = yb + (s - tPre) * k.v2;
  const g = clamp((y - yb) / Math.max(0.3, 10 - yb), 0, 1.4);
  return { x: xb + del.dev * g, y, h: Math.max(0, del.hS * g) };
}
