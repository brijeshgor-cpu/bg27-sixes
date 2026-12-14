// Field geometry, in metres. Pitch centre is (0,0); the bowler runs in from the top (negative y),
// the striker's stumps are at y = +10. Angles are measured at the batter: 0 = straight back past the
// bowler, positive = off side (right-handed batter), 90 = square on the off side, 180 = behind.
export const BAT = { x: 0, y: 10 };
export const STUMPS_Y = 10;
export const BOWL_STUMPS_Y = -10;
export const CREASE = 8.78;   // popping crease
export const RING = 27.4;     // 30-yard circle

export const rad = (d) => d * Math.PI / 180;
export function dirVec(deg) { const r = rad(deg); return { x: Math.sin(r), y: -Math.cos(r) }; }
export function polar(deg, r) { const u = dirVec(deg); return { x: BAT.x + u.x * r, y: BAT.y + u.y * r }; }
export function angleOf(x, y) { return Math.atan2(x - BAT.x, -(y - BAT.y)) * 180 / Math.PI; }
export const hyp = (x, y) => Math.sqrt(x * x + y * y);

// Distance from the batter to the (elliptical) boundary along an angle.
export function boundaryDist(deg, venue) {
  const s = Math.sin(rad(deg)), c = Math.cos(rad(deg));
  const Rq = venue.bq, Rs = venue.bs;
  const A = (s * s) / (Rq * Rq) + (c * c) / (Rs * Rs);
  const B = -2 * BAT.y * c / (Rs * Rs);
  const C = (BAT.y * BAT.y) / (Rs * Rs) - 1;
  return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
}

// Scoring areas the player can aim at (right-handed batter). "deep" names the boundary position.
export const SECTORS = [
  { id: 'third', name: 'Third man', a: 110, b: 165 },
  { id: 'point', name: 'Point', a: 78, b: 110 },
  { id: 'cover', name: 'Cover', a: 55, b: 78 },
  { id: 'extra', name: 'Extra cover', a: 35, b: 55 },
  { id: 'off', name: 'Mid-off', deep: 'Long-off', a: 10, b: 35 },
  { id: 'straight', name: 'Straight', a: -10, b: 10 },
  { id: 'on', name: 'Mid-on', deep: 'Long-on', a: -35, b: -10 },
  { id: 'mid', name: 'Mid-wicket', a: -75, b: -35 },
  { id: 'sq', name: 'Square leg', a: -110, b: -75 },
  { id: 'fine', name: 'Fine leg', a: -165, b: -110 },
];
export const AIM_MAX = 165;
export function sectorOf(deg) {
  const d = Math.max(-AIM_MAX, Math.min(AIM_MAX, deg));
  return SECTORS.find((s) => d >= s.a && d <= s.b) || SECTORS[5];
}
export function sectorName(deg, lofted) { const s = sectorOf(deg); return lofted && s.deep ? s.deep : s.name; }
