// localStorage, wrapped: private browsing or a sandbox may refuse it, and the game must still run.
const K = 'bg27sixes.';
export function load(key, def) { try { const v = localStorage.getItem(K + key); return v ? { ...def, ...JSON.parse(v) } : { ...def }; } catch { return { ...def }; } }
export function save(key, v) { try { localStorage.setItem(K + key, JSON.stringify(v)); } catch { /* ignore */ } }

export const SETTINGS = { sound: true, haptics: true, tapHit: true, offset: 0, difficulty: 'medium', theme: 'dark', intent: 'attacking', aim: -5 };
export const STATS = { games: 0, runs: 0, best: 0, balls: 0, fours: 0, sixes: 0, perfect: 0, swings: 0, wickets: 0, best6: 0, bestByDiff: {}, bestByVenue: {},
  superWon: 0, superPlayed: 0, sixesDone: 0, sixesBest: 0, daily: {}, dailyStreak: 0, dailyLast: null };

export function record(stats, g) {
  const s = stats;
  if (g.mode.practice) return false;   // nets don't count
  const m = g.mode.id;
  if (m === 'superover') { s.superPlayed++; if (g.result === 'won') s.superWon++; }
  if (m === 'sixes') { s.sixesBest = Math.max(s.sixesBest, g.best6); if (g.result === 'won') s.sixesDone++; }
  if (g.daily) {
    const d = g.daily.date;
    if (!s.daily[d]) {
      const y = new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
      s.dailyStreak = s.dailyLast === y ? s.dailyStreak + 1 : 1; s.dailyLast = d;
      s.daily = { ...s.daily, [d]: { runs: g.runs, wkts: g.wkts, chips: g.log.map(chipChar).join('') } };
    }
  }
  s.games++; s.runs += g.runs; s.balls += g.legal; s.fours += g.fours; s.sixes += g.sixes; s.perfect += g.perfect; s.swings += g.swings; s.wickets += g.wkts;
  s.best6 = Math.max(s.best6, g.best6);
  const isPb = g.runs > s.best; s.best = Math.max(s.best, g.runs);
  s.bestByDiff = { ...s.bestByDiff, [g.diffId]: Math.max(s.bestByDiff[g.diffId] || 0, g.runs) };
  s.bestByVenue = { ...s.bestByVenue, [g.venueId]: Math.max(s.bestByVenue[g.venueId] || 0, g.runs) };
  return isPb;
}

export function chipChar(r) {
  if (r.kind === 'wide') return 'wd';
  if (r.wicket) return 'W';
  if (r.del && r.del.noBall) return 'nb';
  return r.runs ? String(r.runs) : '•';
}
