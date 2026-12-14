// BG27 Sixes daily leaderboard. A score is never taken on trust: the Worker replays the day's game from its
// seed and the submitted inputs (shot, direction, timing for each ball) and records what that replay scores.
// It stops edited scores; it can't stop a bot that plays the game perfectly. One entry per device per day.
import { replay } from '../src/engine/game.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const INTENTS = new Set(['controlled', 'attacking', 'lofted']);
const dayMs = 864e5;

function validDate(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(d + 'T00:00:00Z'), today = Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
  return Number.isFinite(t) && Math.abs(t - today) <= dayMs;   // players' local dates run a day either side of UTC
}
function validInputs(a) {
  return Array.isArray(a) && a.length >= 1 && a.length <= 40 && a.every((x) => Array.isArray(x) && x.length === 3 && INTENTS.has(x[0])
    && typeof x[1] === 'number' && Math.abs(x[1]) <= 180 && (x[2] === null || (typeof x[2] === 'number' && Math.abs(x[2]) < 5000)));
}
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Anon';
async function hashDev(d) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bg27:' + d));
  return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
}
const rank = (a, b) => b.runs - a.runs || a.wkts - b.wkts || a.legal - b.legal || a.t - b.t;
function board(list, me) {
  return { count: list.length, top: list.slice(0, 20).map((e) => ({ name: e.name, runs: e.runs, wkts: e.wkts, me: e.dev === me })),
    you: me ? list.findIndex((e) => e.dev === me) + 1 || null : null };
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const m = u.pathname.match(/^\/daily\/(\d{4}-\d{2}-\d{2})$/);
    if (!m) return json({ ok: true, service: 'bg27-sixes board' });
    const date = m[1];
    if (!validDate(date)) return json({ error: 'date' }, 400);
    const key = `d:${date}`;
    const list = (await env.BOARD.get(key, 'json')) || [];
    if (req.method === 'GET') {
      const dev = u.searchParams.get('device');
      return json(board(list, dev ? await hashDev(dev) : null));
    }
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    let body; try { body = await req.json(); } catch { return json({ error: 'json' }, 400); }
    if (!validInputs(body.inputs) || typeof body.device !== 'string' || body.device.length > 64) return json({ error: 'input' }, 400);
    const dev = await hashDev(body.device);
    if (list.some((e) => e.dev === dev)) return json({ ok: false, error: 'already', board: board(list, dev) }, 409);
    let g; try { g = replay({ mode: 'sixball', daily: date }, body.inputs); } catch { return json({ error: 'replay' }, 400); }
    if (!g.over) return json({ ok: false, error: 'unfinished' }, 400);
    const e = { name: cleanName(body.name), dev, runs: g.runs, wkts: g.wkts, legal: g.legal, t: Date.now(),
      match: body.claimed == null ? null : body.claimed === g.runs };
    list.push(e); list.sort(rank);
    await env.BOARD.put(key, JSON.stringify(list.slice(0, 1000)), { expirationTtl: 60 * dayMs / 1000 });
    return json({ ok: true, runs: g.runs, wkts: g.wkts, match: e.match, board: board(list, dev) });
  },
};
