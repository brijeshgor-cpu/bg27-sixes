// Daily leaderboard client. The Worker replays each submitted game from its seed and inputs, so a score
// only counts if the inputs really produce it. Fails quietly wherever the network is blocked.
export const BOARD_URL = 'https://bg27-sixes-board.fc27-fpl.workers.dev';   // worker/index.js

function deviceId() {
  try {
    let id = localStorage.getItem('bg27sixes.device');
    if (!id) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('bg27sixes.device', id); }
    return id;
  } catch { return 'anon'; }
}

async function call(path, opts) {
  if (!BOARD_URL) return null;
  try {
    const r = await fetch(BOARD_URL + path, { ...opts, headers: { 'content-type': 'application/json' } });
    return r.ok || r.status === 409 ? await r.json() : null;
  } catch { return null; }
}

export const boardOn = () => !!BOARD_URL;
export const getBoard = (date) => call(`/daily/${date}?device=${deviceId()}`);
export const submitScore = (date, name, inputs, claimed) =>
  call(`/daily/${date}`, { method: 'POST', body: JSON.stringify({ name, device: deviceId(), inputs, claimed }) });
