// localStorage, wrapped: private browsing or a sandbox may refuse it, and the game must still run.
const K = 'bg27sixes.';
export function load(key, def) { try { const v = localStorage.getItem(K + key); return v ? { ...def, ...JSON.parse(v) } : { ...def }; } catch { return { ...def }; } }
export function save(key, v) { try { localStorage.setItem(K + key, JSON.stringify(v)); } catch { /* ignore */ } }

export const SETTINGS = { sound: true, haptics: true, tapHit: true, offset: 0, difficulty: 'medium', theme: 'dark', intent: 'attacking', aim: -5 };
export const STATS = { games: 0, runs: 0, best: 0, balls: 0, fours: 0, sixes: 0, perfect: 0, swings: 0, wickets: 0, best6: 0, bestByDiff: {}, bestByVenue: {} };

export function record(stats, g) {
  const s = stats;
  s.games++; s.runs += g.runs; s.balls += g.legal; s.fours += g.fours; s.sixes += g.sixes; s.perfect += g.perfect; s.swings += g.swings; s.wickets += g.wkts;
  s.best6 = Math.max(s.best6, g.best6);
  const isPb = g.runs > s.best; s.best = Math.max(s.best, g.runs);
  s.bestByDiff = { ...s.bestByDiff, [g.diffId]: Math.max(s.bestByDiff[g.diffId] || 0, g.runs) };
  s.bestByVenue = { ...s.bestByVenue, [g.venueId]: Math.max(s.bestByVenue[g.venueId] || 0, g.runs) };
  return isPb;
}
