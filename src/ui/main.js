// UI controller: input, timing capture, animation and screens. All cricket decisions are made by the engine.
import { Game } from '../engine/game.js';
import { DIFF, LENGTH_NAMES, dailyInfo, VENUES } from '../engine/config.js';
import { windowMs, ballAt, ZONES, MISS_T } from '../engine/timing.js';
import { angleOf, sectorName, AIM_MAX, BAT } from '../engine/geometry.js';
import { explain } from '../engine/explain.js';
import { Renderer, drawSide } from './render.js';
import { Sound, vibrate, canVibrate } from './audio.js';
import { load, save, record, chipChar, SETTINGS, STATS } from './store.js';
import { boardOn, getBoard, submitScore } from './board.js';

{
  const $ = (id) => document.getElementById(id);
  const S = load('settings', SETTINGS);
  const stats = load('stats', STATS);
  const sound = new Sound(); sound.on = S.sound;
  const cv = $('cv'), R = new Renderer(cv), side = $('side');
  const NEXT_DELAY = 750, HITSTOP = 70, X_EXAG = 1.6;   // lateral movement drawn 1.6× so swing and turn read on a phone

  let game = null, lastOpts = { mode: 'sixball' }, phase = 'menu', aim = S.aim, intent = S.intent;
  let tRun = 0, tRel = 0, res = null, anim = null, prevField = null, fieldT = 0, flashTimer = 0, aimLive = false;
  let sideCol = null;

  const now = () => performance.now();
  const evTime = (e) => { const t = e && e.timeStamp; const n = now(); return t && Math.abs(n - t) < 1000 ? t : n; };
  const show = (id) => { document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id)); };
  const openOv = (id) => { const o = $(id); o.hidden = false; const b = o.querySelector('.btn.primary') || o.querySelector('.btn'); b && b.focus({ preventScroll: true }); const c = o.querySelector('.card'); if (c) c.scrollTop = 0; };
  const closeOv = (id) => { $(id).hidden = true; };
  const anyOv = () => [...document.querySelectorAll('.ov')].some((o) => !o.hidden);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- menu ----------
  function drawMenu() {
    $('menuPb').innerHTML = stats.games ? `Personal best <b>${stats.best}</b> · ${stats.games} game${stats.games === 1 ? '' : 's'}` : 'Six legal balls. One wicket. Maximum 36.';
    const d = dailyInfo(today()), done = stats.daily[d.date];
    $('mDailySub').textContent = done ? `#${d.n} · ${done.runs}/${done.wkts}` : `#${d.n} · ${VENUES[d.venue].name}`;
  }
  // The very first game is a coached net session; Quick play goes straight in after that.
  $('mQuick').onclick = () => startGame(S.netsDone || stats.games ? { mode: 'sixball' } : { mode: 'nets' });
  $('mDaily').onclick = () => startGame({ mode: 'sixball', daily: today() });
  $('mModes').onclick = () => {
    const d = dailyInfo(today());
    const rows = [
      ['sixball', 'Six Ball Challenge', 'Six balls, one wicket, max score', true],
      ['superover', 'Super Over', `Chase a target with two wickets${stats.superPlayed ? ` · won ${stats.superWon}/${stats.superPlayed}` : ''}`, true],
      ['sixes', 'Six Sixes', `Six sixes in a row. Anything else ends it${stats.sixesBest ? ` · best ${stats.sixesBest}` : ''}`, true],
      ['daily', `Daily #${d.n}`, `Same balls for everyone today · ${VENUES[d.venue].name}`, true],
      ['nets', 'Nets', 'Six coached balls. Nothing counts', true],
      ['three', 'Three Wickets', 'Bat until three wickets fall', false],
      ['five', 'Five Over Challenge', 'Thirty balls, changing bowlers', false],
      ['world', 'Around the World', 'Eight venues, eight pitches', false],
    ];
    $('modesList').innerHTML = rows.map(([id, n, d2, on]) => `<div class="mrow"><div><b>${n}</b><span>${d2}</span></div>${on ? `<button class="btn primary" data-mode="${id}">Play</button>` : '<small>Coming soon</small>'}</div>`).join('');
    openOv('ovModes');
  };
  $('modesList').onclick = (e) => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    closeOv('ovModes');
    const m = b.dataset.mode;
    startGame(m === 'daily' ? { mode: 'sixball', daily: today() } : { mode: m });
  };
  $('mRecords').onclick = () => { drawRecords(); openOv('ovRecords'); };
  $('mHow').onclick = () => openOv('ovHow');
  $('hNets').onclick = () => { closeOv('ovHow'); startGame({ mode: 'nets' }); };
  $('mSettings').onclick = () => { drawSettings(); openOv('ovSettings'); };
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { closeOv(b.closest('.ov').id); drawMenu(); }));

  // ---------- settings / records ----------
  const DIFF_HINT = { easy: 'Slower bowling, wider timing, predictable bowlers.', medium: 'Balanced. Bowlers adapt to your habits.', hard: 'Faster, tighter timing, more deception, no pitch marker, no tells.' };
  const offTxt = (v) => `${v > 0 ? '+' : ''}${v} ms`;
  function drawSettings() {
    $('setSound').checked = S.sound; $('setHaptics').checked = S.haptics; $('setTap').checked = S.tapHit; $('setOffset').value = S.offset;
    $('offVal').textContent = offTxt(S.offset);
    document.querySelectorAll('#setDiff button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.difficulty));
    document.querySelectorAll('#setTheme button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.theme));
    $('diffHint').textContent = DIFF_HINT[S.difficulty] + (game && phase !== 'menu' ? ' Applies from your next game.' : '');
    $('hapticNote').textContent = canVibrate() ? '' : '(not supported by this browser)';
  }
  const persist = () => save('settings', S);
  $('setSound').onchange = (e) => { S.sound = sound.on = e.target.checked; if (S.sound) sound.unlock(); persist(); };
  $('setHaptics').onchange = (e) => { S.haptics = e.target.checked; persist(); vibrate(S.haptics, 15); };
  $('setTap').onchange = (e) => { S.tapHit = e.target.checked; persist(); };
  $('setOffset').oninput = (e) => { S.offset = +e.target.value; $('offVal').textContent = offTxt(S.offset); persist(); };
  const mq = matchMedia('(prefers-color-scheme: light)');
  function applyTheme() {
    const light = S.theme === 'light' || (S.theme === 'auto' && mq.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = light ? '#F4F5F7' : '#0A0C0E';
    R.theme(light);
    const cs = getComputedStyle(document.documentElement), v = (k) => cs.getPropertyValue(k).trim();
    sideCol = { line: v('--line2'), mute: v('--mute'), ink: v('--ink'), warn: v('--warn'), trail: light ? 'rgba(18,22,27,.35)' : 'rgba(241,243,245,.4)' };
  }
  mq.addEventListener?.('change', applyTheme);
  $('setTheme').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.theme = b.dataset.v; persist(); applyTheme(); drawSettings(); };
  $('setDiff').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.difficulty = b.dataset.v; persist(); drawSettings(); };

  function drawRecords() {
    const s = stats, pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');
    const rows = [
      ['Games played', s.games], ['Highest score', s.best], ['Average score', s.games ? (s.runs / s.games).toFixed(1) : '—'],
      ['Total runs', s.runs], ['Sixes', s.sixes], ['Fours', s.fours], ['Strike rate', s.balls ? Math.round((s.runs / s.balls) * 100) : '—'],
      ['Perfect timing', pct(s.perfect, s.swings)], ['Longest six streak', s.best6], ['Wickets lost', s.wickets],
      ['Super Overs won', s.superPlayed ? `${s.superWon} of ${s.superPlayed}` : '—'], ['Six Sixes completed', s.sixesDone],
      ['Dailies played', Object.keys(s.daily).length], ['Daily streak', s.dailyStreak],
      ...Object.entries(s.bestByDiff).map(([k, v]) => [`Best on ${DIFF[k]?.name || k}`, v]),
    ];
    $('recList').innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
  }
  $('recReset').onclick = () => { Object.assign(stats, structuredClone(STATS)); save('stats', stats); drawRecords(); drawMenu(); };

  // ---------- timing calibration: tap along to a steady beat, take the median error ----------
  const CAL = { beats: 8, lead: 2, gap: 650 };
  let cal = null;
  function calReset() { if (cal) clearInterval(cal.iv); cal = null; $('calRes').textContent = ''; $('calApply').disabled = true; $('calGo').textContent = 'Start'; $('calBeat').classList.remove('on'); }
  $('bCal').onclick = () => { closeOv('ovSettings'); calReset(); openOv('ovCal'); };
  $('calClose').onclick = () => { calReset(); closeOv('ovCal'); drawSettings(); openOv('ovSettings'); };
  $('calGo').onclick = () => {
    sound.unlock(); if (cal) clearInterval(cal.iv);
    const t0 = now() + 400;
    cal = { t0, taps: [], i: 0 };
    $('calRes').textContent = 'Get ready…'; $('calApply').disabled = true;
    const total = CAL.lead + CAL.beats;
    const beat = () => {
      const k = cal.i++;
      if (k >= total) { clearInterval(cal.iv); setTimeout(calDone, CAL.gap / 2); return; }
      $('calBeat').classList.add('on'); sound.tick(); setTimeout(() => $('calBeat').classList.remove('on'), 90);
      $('calRes').textContent = k < CAL.lead ? `${CAL.lead - k}…` : `${k - CAL.lead + 1} of ${CAL.beats}`;
    };
    // beats are scheduled from t0, so timer drift doesn't count as your error
    setTimeout(() => { beat(); cal.iv = setInterval(beat, CAL.gap); }, 400);
  };
  function calTap(t) {
    if (!cal) return;
    const k = Math.round((t - cal.t0) / CAL.gap), err = t - (cal.t0 + k * CAL.gap);
    if (k >= CAL.lead && k < CAL.lead + CAL.beats && Math.abs(err) < CAL.gap * 0.4) cal.taps.push(err);
  }
  $('calBeat').addEventListener('pointerdown', (e) => { e.preventDefault(); calTap(evTime(e)); });
  function calDone() {
    if (!cal) return;
    const a = [...cal.taps].sort((x, y) => x - y);
    if (a.length < 5) { $('calRes').textContent = 'Not enough taps. Try again.'; $('calGo').textContent = 'Try again'; return; }
    const med = a[Math.floor(a.length / 2)], spread = a[Math.floor(a.length * 0.8)] - a[Math.floor(a.length * 0.2)];
    cal.offset = Math.max(-100, Math.min(100, Math.round(med / 5) * 5));
    $('calRes').textContent = `You tap ${Math.abs(Math.round(med))} ms ${med >= 0 ? 'late' : 'early'} (spread ${Math.round(spread)} ms). Offset ${offTxt(cal.offset)}.`;
    $('calApply').disabled = false; $('calGo').textContent = 'Again';
  }
  $('calApply').onclick = () => { S.offset = cal.offset; persist(); $('calClose').click(); };

  // ---------- coaching for the net session ----------
  const COACH = {
    F: '<b>Full ball.</b> Pick <b>Lofted</b>, aim straight down the ground, and hit as the marker reaches the green.',
    S: '<b>Short ball.</b> Pick <b>Attacking</b> and aim at square leg: the pull shot.',
    G: '<b>Good length.</b> Hard to loft. <b>Attacking</b> into a gap between two fielders.',
    Y: '<b>Yorker.</b> <b>Controlled</b> and straight: just get bat on it.',
    FT: '<b>Full toss.</b> A gift: <b>Lofted</b>, anywhere you like.',
    B: '<b>Bouncer.</b> Hook it fine on the leg side, or don\'t press Hit and let it go.',
  };
  function coach(html) { const c = $('coach'); c.hidden = !html; if (html) c.innerHTML = html; }

  // ---------- game ----------
  function startGame(opts = lastOpts) {
    sound.unlock();
    lastOpts = opts;
    game = new Game({ mode: opts.mode, difficulty: S.difficulty, daily: opts.daily });
    show('play'); closeOv('ovResult'); closeOv('ovPause');
    $('modeName').textContent = game.daily ? `Daily #${game.daily.n}${stats.daily[game.daily.date] ? ' · replay' : ''}` : game.mode.name;
    $('sDiff').textContent = game.diff.name;
    $('why').innerHTML = ''; $('why').className = 'why';
    requestAnimationFrame(() => { R.resize(); R.setCam('field', game.venue, now(), 0); });
    prevField = null; toReady(true);
  }

  function toReady(first) {
    phase = 'ready'; res = null; anim = null; aimLive = false;
    if (!first) { fieldT = now(); }
    R.setCam('field', game.venue, now(), first ? 0 : 420);
    const b = game.bowler;
    $('iBowler').textContent = b.name; $('iStyle').textContent = b.style;
    $('iDel').textContent = `${game.field.name} field`; $('iSub').textContent = `${game.venue.name} · ${game.venue.note.toLowerCase()}`;
    $('freeHit').hidden = !game.freeHit;
    $('mMark').style.opacity = 0; $('mTap').style.opacity = 0;
    $('why').classList.add('old');
    coach(game.mode.practice ? COACH[game.del.cls] : '');
    tension();
    drawMeter(); setHit(); drawBoard(); drawAimLabel();
  }

  // The last ball gets its own moment: a crowd hum and what's at stake.
  function tension() {
    const t = $('tense'), g = game;
    let txt = '';
    if (!g.mode.practice && g.ballsLeft === 1) {
      if (g.mode.sixesOnly) txt = g.streak6 === 5 ? 'Six sixes on the line' : '';
      else if (g.target != null) txt = `${g.need} off the last ball`;
      else if (g.runs === 30 && g.sixes === 5) txt = 'On for 36';
      else txt = 'Last ball';
    }
    if (g.mode.sixesOnly && g.streak6 > 0 && g.ballsLeft > 1) txt = `${g.streak6} in a row`;
    t.hidden = !txt; t.textContent = txt;
    if (txt && g.ballsLeft === 1) sound.hum();
  }

  function bowl() {
    if (phase !== 'ready' || anyOv()) return;
    sound.unlock();
    phase = 'runup'; tRun = now();
    R.setCam('bowl', game.venue, tRun, 500);
    $('iDel').textContent = 'Running in…'; $('iSub').textContent = '';
    if (game.mode.practice) coach('Watch the white marker on the bar below. <b>Hit</b> when it reaches the <b>green</b>.');
    setHit();
  }

  function hit(t) {
    if (phase !== 'flight') return;
    resolveShot(t - tRel - game.kin.T - S.offset);
  }

  function resolveShot(err) {
    const del = game.del, kin = game.kin, W = windowMs(del, intent, game.diff);
    res = game.play(intent, aim, err);
    phase = 'result';
    const t = now();
    if (err != null) {
      const pos = meterPos(kin.yC + (err / 1000) * kin.vC, kin, W);
      $('mTap').style.left = `${Math.max(0, Math.min(100, pos * 100))}%`; $('mTap').style.opacity = 1;
    }
    let dur, path = null, t0 = t;
    if (res.contact && res.path && res.path.length > 1) {
      path = res.path; const tEnd = path[path.length - 1].t;
      dur = Math.min(1300, Math.max(450, tEnd * 430));
      if (res.kind === 'six') { R.to = null; R.follow(null); dur = Math.max(dur, 1100); }   // the camera chases sixes
      else R.setCam('field', game.venue, t, 520);
      if (res.zone === 'perfect' || res.kind === 'six') {   // hit-stop: a beat of stillness on a clean strike
        t0 = t + HITSTOP;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const sg = $('stage'); sg.classList.remove('shake'); void sg.offsetWidth; sg.classList.add('shake'); }
      }
      sound.bat(res.zone === 'perfect' ? 1 : Math.max(0.2, res.Q || 0.3));
    } else {
      dur = 420;
      if (err != null) sound.mistime();
    }
    anim = { t0, dur, path, del, kin, release: tRel, hitAt: t - tRel, six: res.kind === 'six' };
    setHit();
    $('iDel').textContent = `${del.name}${del.noBall ? ' · no-ball' : ''}`;
    $('iSub').textContent = `${del.name === LENGTH_NAMES[del.cls] ? '' : `${LENGTH_NAMES[del.cls]} · `}${Math.round(del.kmh)} km/h${err != null ? ` · ${err > 0 ? '+' : ''}${Math.round(err)} ms` : ''}`;
    drawWhy(res);
    coach('');
    drawBoard();
  }

  // One line on why the ball went the way it did, with the three scores behind it.
  function drawWhy(r) {
    const x = explain(r), w = $('why');
    const sc = r.err != null && Math.abs(r.t) <= MISS_T
      ? `<span class="sc">${[['Time', x.s.timing], ['Shot', x.s.shot], ['Line', x.s.line]].filter(([, v]) => v != null)
        .map(([k, v]) => `<span class="${v < 55 ? 'lo' : v >= 85 ? 'hi' : ''}">${k} ${v}</span>`).join('')}</span>` : '';
    w.className = `why ${x.tone}`;
    w.innerHTML = `${sc}<span><b>${esc(x.text || '')}</b></span>`;
  }

  function finishBall() {
    const r = res;
    const zn = r.zone !== 'none' ? (Math.abs(r.t) > MISS_T ? 'missed it' : ZONES.find((z) => z.id === r.zone)?.name.toLowerCase()) : '';
    let cls = 'dot', main = r.label, sub = r.stroke && r.stroke !== 'Left alone' ? `${r.stroke}${zn ? `, ${zn}` : ''}` : '';
    if (r.kind === 'six') { cls = 'six'; sound.six(); vibrate(S.haptics, [30, 40, 60]); if (r.dropped) sub = 'Dropped over the rope'; }
    else if (r.kind === 'four') { cls = 'four'; sound.four(); vibrate(S.haptics, 35); if (r.misfield) sub = 'Misfield'; }
    else if (r.kind === 'wicket') {
      cls = 'w'; sound.wicket(); vibrate(S.haptics, [80, 50, 120]);
      const f = r.fielder >= 0 ? r.field.fielders[r.fielder] : null;
      sub = r.wicket === 'caught' && f ? `${r.boundaryCatch ? 'On the rope at' : 'By'} ${f.keeper ? 'the keeper' : f.name.toLowerCase()}` : sub;
    } else if (r.kind === 'saved') { cls = 'four'; main = 'Not out'; sub = r.label; }
    else if (r.kind === 'wide') { cls = 'dot'; main = 'Wide'; sub = '+1, bowl it again'; }
    else if (r.runs > 0) { cls = 'dot'; main = r.runs === 1 ? '1 run' : `${r.runs} runs`; if (r.dropped) sub = `Dropped! ${sub}`; }
    else if (r.dropped) { main = 'Dropped!'; }
    if (r.extras && r.del.noBall) sub = `No-ball +1 · free hit next${sub ? ` · ${sub}` : ''}`;
    if (game.mode.practice && r.wicket) sub = `${sub ? `${sub} · ` : ''}nets: you bat on`;
    flash(main, sub, cls);
    drawBoard();
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      if (game.over) endGame();
      else { prevField = res.field.fielders; toReady(false); }
    }, NEXT_DELAY + (r.kind === 'six' || r.kind === 'wicket' ? 250 : 0) + (game.mode.practice ? 900 : 0));
  }

  function endGame() {
    phase = 'done'; coach(''); $('tense').hidden = true;
    const g = game, firstDaily = g.daily && !stats.daily[g.daily.date];
    if (g.mode.practice) { S.netsDone = true; persist(); }
    const isPb = record(stats, g); save('stats', stats);
    sound.end();
    let title = g.wkts ? `Out for ${g.runs}` : 'Innings complete', sub = '';
    if (g.mode.id === 'superover') { title = g.result === 'won' ? 'Target chased' : `Short by ${g.need}`; sub = `Target ${g.target} · ${g.runs}/${g.wkts} from ${g.legal} ball${g.legal === 1 ? '' : 's'}`; }
    else if (g.mode.sixesOnly) { title = g.result === 'won' ? 'Six sixes!' : `Streak ended at ${g.streak6 || g.best6}`; sub = `Best ever: ${stats.sixesBest} in a row`; }
    else if (g.mode.practice) { title = 'Nets done'; sub = 'Nothing counted. The real thing is six balls and one wicket.'; }
    else if (g.daily) { title = `Daily #${g.daily.n}`; sub = firstDaily ? `Your ranked score · daily streak ${stats.dailyStreak}` : `Replay: your first score today (${stats.daily[g.daily.date].runs}) is the one that counts`; }
    $('rTitle').textContent = title; $('rSub').textContent = sub; $('rSub').hidden = !sub;
    $('rScore').textContent = g.runs;
    $('rPb').hidden = !isPb || g.mode.practice;
    $('rChips').innerHTML = chipsHTML(false);
    const perf = g.swings ? `${g.perfect}/${g.swings}` : '—';
    $('rStats').innerHTML = [[g.sixes, 'Sixes'], [g.fours, 'Fours'], [perf, 'Perfect'], [g.legal, 'Balls'], [g.legal ? Math.round((g.runs / g.legal) * 100) : 0, 'Strike rate'], [stats.best, 'Best']]
      .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    $('rWheel').innerHTML = wheelHTML(g);
    $('rAgain').textContent = g.mode.practice ? 'Play Six Ball Challenge' : g.daily ? 'Replay' : 'Play again';
    $('rDaily').hidden = !g.daily;
    if (g.daily) drawDaily(g, firstDaily);
    openOv('ovResult');
    drawMenu();
  }
  $('rAgain').onclick = () => startGame(game && game.mode.practice ? { mode: 'sixball' } : lastOpts);
  $('rMenu').onclick = () => { closeOv('ovResult'); toMenu(); };
  function toMenu() { phase = 'menu'; coach(''); show('menu'); drawMenu(); }

  // ---------- end of innings: wagon wheel ----------
  function wheelHTML(g) {
    const v = g.venue, pad = 3, W = v.bq + pad, H = v.bs + pad;
    const shots = g.log.filter((r) => r.contact && r.path && r.path.length > 1);
    if (!shots.length) return '';
    const col = (r) => (r.wicket ? 'var(--bad)' : r.runs === 6 ? 'var(--good)' : r.runs === 4 ? 'var(--warn)' : 'var(--mute)');
    const f1 = (x) => Math.round(x * 10) / 10;
    const lines = shots.map((r) => {
      const e = r.path[r.path.length - 1], x = f1(e.x), y = f1(e.y);
      const end = r.wicket ? `<path d="M${x - 1.6} ${y - 1.6}l3.2 3.2m0-3.2l-3.2 3.2" stroke="var(--bad)" stroke-width="1"/>` : `<circle cx="${x}" cy="${y}" r="1.1" fill="${col(r)}"/>`;
      return `<line x1="${BAT.x}" y1="${BAT.y}" x2="${x}" y2="${y}" stroke="${col(r)}" stroke-width="${r.runs >= 4 ? 0.9 : 0.6}" stroke-linecap="round" opacity=".9"/>${end}`;
    }).join('');
    return `<svg viewBox="${-W} ${-H} ${2 * W} ${2 * H}" role="img" aria-label="Wagon wheel of your shots">
      <ellipse cx="0" cy="0" rx="${v.bq}" ry="${v.bs}" fill="var(--panel2)" stroke="var(--line2)" stroke-width=".5"/>
      <ellipse cx="0" cy="0" rx="27.4" ry="30.4" fill="none" stroke="var(--line2)" stroke-width=".4" stroke-dasharray="2 2"/>
      <rect x="-1.5" y="-11" width="3" height="22" fill="var(--line2)"/>${lines}</svg>
      <div class="lg"><span><i style="background:var(--good)"></i>Six</span><span><i style="background:var(--warn)"></i>Four</span><span><i style="background:var(--mute)"></i>Runs/dot</span><span><i style="background:var(--bad)"></i>Out</span></div>`;
  }

  // ---------- daily: share card and leaderboard ----------
  const EMO = { 6: '🟩', 4: '🟨', W: '🟥', '•': '⬛', wd: '▫️', nb: '▫️' };
  const splitChips = (s) => s.match(/wd|nb|W|•|\d/g) || [];
  function shareText(g) {
    const d = stats.daily[g.daily.date], chips = d ? splitChips(d.chips) : g.log.map(chipChar);
    const runs = d ? d.runs : g.runs, wk = d ? d.wkts : g.wkts;
    return `BG27 Sixes Daily #${g.daily.n}\n${runs}/${wk} · ${VENUES[dailyInfo(g.daily.date).venue].name}\n${chips.map((c) => EMO[c] || '⬜').join('')}`;
  }
  function drawDaily(g, first) {
    $('rShareText').textContent = shareText(g);
    const b = $('rBoard');
    if (!boardOn()) { b.innerHTML = ''; return; }
    b.innerHTML = '<span class="hint">Loading today\'s board…</span>';
    const mine = stats.daily[g.daily.date];
    const render = (data) => {
      if (!data) { b.innerHTML = '<span class="hint">The leaderboard isn\'t reachable from here.</span>'; return; }
      const top = (data.top || []).slice(0, 10);
      let h = `<p class="kicker">Today's board · ${data.count || 0} player${data.count === 1 ? '' : 's'}</p>`;
      h += top.map((e, i) => `<div class="lr${e.me ? ' me' : ''}"><span>${i + 1}</span><span>${esc(e.name)}</span><b>${e.runs}/${e.wkts}</b></div>`).join('') || '<span class="hint">No scores yet.</span>';
      if (first && !mine.sent) h += `<form id="lbForm"><input id="lbName" maxlength="16" placeholder="Your name" value="${esc(S.name || '')}" autocomplete="nickname"><button class="btn primary">Submit</button></form>`;
      else if (mine.sent) h += `<span class="hint">${mine.sent === 'ok' ? 'Your score is on the board, checked by replaying your inputs.' : 'Your score couldn\'t be verified.'}</span>`;
      b.innerHTML = h;
      const f = $('lbForm');
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const name = $('lbName').value.trim().slice(0, 16); if (!name) return;
        S.name = name; persist();
        f.querySelector('button').disabled = true;
        const r = await submitScore(g.daily.date, name, g.inputs, g.runs);
        mine.sent = r && (r.ok || r.error === 'already') ? 'ok' : r ? 'bad' : null; save('stats', stats);
        render(r && r.board ? r.board : await getBoard(g.daily.date));
      };
    };
    getBoard(g.daily.date).then(render);
  }
  $('rShare').onclick = async () => {
    const txt = $('rShareText').textContent;
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ text: txt }); return; }
      await navigator.clipboard.writeText(txt); $('rShare').textContent = 'Copied';
    } catch {
      const sel = getSelection(), rg = document.createRange(); rg.selectNodeContents($('rShareText')); sel.removeAllRanges(); sel.addRange(rg);
      $('rShare').textContent = 'Selected: copy it';
    }
    setTimeout(() => ($('rShare').textContent = 'Copy result'), 1800);
  };

  // ---------- pause ----------
  $('bPause').onclick = () => { if (phase === 'ready' || phase === 'result') openOv('ovPause'); };
  $('pResume').onclick = () => closeOv('ovPause');
  $('pRestart').onclick = () => { closeOv('ovPause'); startGame(); };
  $('pSettings').onclick = () => { closeOv('ovPause'); drawSettings(); openOv('ovSettings'); };
  $('pQuit').onclick = () => { closeOv('ovPause'); clearTimeout(flashTimer); toMenu(); };

  // ---------- board, chips, meter ----------
  function chipsHTML(live) {
    const out = game.log.map((r) => {
      if (r.kind === 'wide') return '<span class="chip x">wd</span>';
      if (r.del.noBall) return `<span class="chip x">nb${r.runs ? `+${r.runs}` : ''}</span>`;
      if (r.wicket) return '<span class="chip w">W</span>';
      if (r.runs === 6) return '<span class="chip six">6</span>';
      if (r.runs === 4) return '<span class="chip four">4</span>';
      return r.runs ? `<span class="chip run">${r.runs}</span>` : '<span class="chip dot">•</span>';
    });
    const left = game.over ? 0 : game.ballsLeft;
    for (let i = 0; i < left; i++) out.push(`<span class="chip todo${live && i === 0 ? ' now' : ''}"></span>`);
    return out.join('');
  }
  function drawBoard() {
    const g = game, left = g.over ? 0 : g.ballsLeft;
    $('sRuns').textContent = g.runs; $('sWk').textContent = g.mode.practice ? '–' : g.wkts;
    $('sLeft').innerHTML = g.target != null && !g.over
      ? `Need <b>${g.need}</b> from <b>${left}</b>`
      : g.mode.sixesOnly ? `<b>${g.streak6}</b> of 6 sixes` : `<b id="sBalls">${left}</b> ball${left === 1 ? '' : 's'} left`;
    $('sPb').textContent = Math.max(stats.best, 0);
    $('chips').innerHTML = chipsHTML(true);
  }
  function setHit() {
    const b = $('bHit');
    b.textContent = phase === 'ready' ? 'Bowl' : phase === 'runup' ? 'Get ready' : phase === 'flight' ? 'Hit' : '…';
    b.classList.toggle('armed', phase === 'runup' || phase === 'flight');
    b.disabled = phase === 'result' || phase === 'done';
    $('bPause').disabled = !(phase === 'ready' || phase === 'result');
    document.querySelectorAll('.seg [data-intent]').forEach((x) => x.setAttribute('aria-checked', x.dataset.intent === intent));
  }
  // The meter shows the last stretch of the ball's real path; zones are timing windows turned into distance.
  function meterRange(kin, W) { const Wd = (kin.vC * W) / 1000; return [kin.yC - 7.5 * Wd, kin.yC + 5.5 * Wd, Wd]; }
  function meterPos(y, kin, W) { const [l, r] = meterRange(kin, W); return (y - l) / (r - l); }
  function drawMeter() {
    if (!game) return;
    const kin = game.kin, W = windowMs(game.del, intent, game.diff), [l, r, Wd] = meterRange(kin, W);
    $('mTrack').innerHTML = ZONES.map((z) => {
      const a = (kin.yC + z.from * Wd - l) / (r - l), b = (kin.yC + z.to * Wd - l) / (r - l);
      return `<i class="${z.c}" style="left:${a * 100}%;width:${(b - a) * 100}%" title="${z.name}"></i>`;
    }).join('');
  }
  function drawAimLabel() { $('aimLbl').textContent = `${sectorName(aim, intent === 'lofted')} · ${{ controlled: 'Controlled', attacking: 'Attacking', lofted: 'Lofted' }[intent]}`; }

  function flash(main, sub, cls) {
    const f = $('flash');
    f.className = 'flash'; void f.offsetWidth;
    f.innerHTML = `${main}${sub ? `<small>${sub}</small>` : ''}`;
    f.className = `flash show ${cls}`;
  }

  // ---------- input ----------
  function setIntent(k) { intent = k; S.intent = k; persist(); setHit(); drawMeter(); drawAimLabel(); }
  document.querySelectorAll('.seg [data-intent]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); setIntent(b.dataset.intent); }));
  $('bHit').addEventListener('pointerdown', (e) => { e.preventDefault(); primary(evTime(e)); });
  function primary(t) { if (phase === 'ready') bowl(); else if (phase === 'flight') hit(t); }

  function aimFrom(e) {
    const r = cv.getBoundingClientRect(), w = R.s2w(e.clientX - r.left, e.clientY - r.top);
    let a = angleOf(w.x, w.y);
    a = Math.max(-AIM_MAX, Math.min(AIM_MAX, a));
    aim = a; S.aim = Math.round(a); drawAimLabel();
  }
  let dragging = false;
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault(); sound.unlock();
    const t = evTime(e);
    if (phase === 'ready' || phase === 'runup' || phase === 'flight') { aimFrom(e); aimLive = true; dragging = phase === 'ready'; }
    if (phase === 'flight' && S.tapHit) hit(t);
  });
  cv.addEventListener('pointermove', (e) => { if (dragging && phase === 'ready') aimFrom(e); });
  window.addEventListener('pointerup', () => { if (dragging) persist(); dragging = false; aimLive = false; });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (!$('ovCal').hidden) { if (e.key === ' ') { e.preventDefault(); calTap(evTime(e)); } else if (e.key === 'Escape') $('calClose').click(); return; }
    if (!$('ovResult').hidden && (e.key === ' ' || e.key === 'Enter') && document.activeElement?.tagName !== 'INPUT') { e.preventDefault(); $('rAgain').click(); return; }
    if (anyOv()) { if (e.key === 'Escape') document.querySelectorAll('.ov').forEach((o) => (o.hidden = true)); return; }
    if (phase === 'menu') { if (e.key === ' ' || e.key === 'Enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); $('mQuick').click(); } return; }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); primary(evTime(e)); }
    else if (e.key === '1' || e.key === '2' || e.key === '3') setIntent(['controlled', 'attacking', 'lofted'][+e.key - 1]);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); if (phase === 'result' || phase === 'done') return;
      aim = Math.max(-AIM_MAX, Math.min(AIM_MAX, aim + (e.key === 'ArrowRight' ? 6 : -6))); S.aim = aim; persist(); drawAimLabel();
    } else if (e.key === 'Escape' || e.key === 'p') { $('bPause').click(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'runup') { phase = 'ready'; toReady(false); }   // nothing has been seen yet: bowl it again
  });
  new ResizeObserver(() => { R.resize(); }).observe($('stage'));

  // ---------- frame loop ----------
  const exag = (b) => ({ ...b, x: b.x * X_EXAG });
  function frame() {
    const t = now();
    if (game && phase !== 'menu') {
      R.tick(t);
      const del = game.del, kin = game.kin, W = windowMs(del, intent, game.diff), runup = del.runup || 900;
      if (phase === 'runup' && t >= tRun + runup) {
        phase = 'flight'; tRel = tRun + runup; sound.release(); setHit();
        $('iDel').textContent = `${Math.round(del.kmh)} km/h`; $('iSub').textContent = del.spinner ? 'Watch the turn' : '';
      }
      if (phase === 'flight' && t - tRel > kin.T + MISS_T * W + 90) resolveShot(null);

      const st = { venue: game.venue, fielders: game.field.fielders, aim, aimLive, bowlerY: -12, swing: aim * 0.4 };
      if (prevField && t - fieldT < 450) { st.prev = prevField; st.blend = (t - fieldT) / 450; } else prevField = null;
      let sideSt = null;
      if (phase === 'runup') st.bowlerY = -24 + 13.7 * Math.min(1, (t - tRun) / runup);
      if (phase === 'flight') {
        const el = t - tRel, b = ballAt(del, kin, el);
        st.ball = exag(b); st.bowlerY = -10.3;
        if (del.tell && el < 260) st.tell = { k: el / 260 };
        const pts = []; for (let m = 0; m < el; m += 25) pts.push(ballAt(del, kin, m)); pts.push(b);
        st.dtrail = pts.map(exag);
        sideSt = { pts, bounce: kin.yB != null && b.y >= kin.yB ? kin.yB : null };
        if (game.diff.cue && kin.yB != null) st.cue = { x: del.pitchX * X_EXAG, y: kin.yB, a: b.y < kin.yB ? 0.9 : Math.max(0, 0.9 - (b.y - kin.yB) / 6) };
        const pos = meterPos(b.y, kin, W), mk = $('mMark');
        const hide = game.diff.hideMarker && pos > 0.5;
        mk.style.opacity = pos < 0 || hide ? 0 : 1;
        mk.style.left = `${Math.max(0, Math.min(1, pos)) * 100}%`;
      }
      if (phase === 'result' && anim) {
        st.bowlerY = -10.3;
        const k = Math.max(0, Math.min(1, (t - anim.t0) / anim.dur));
        st.fielders = res.field.fielders;   // game.field is already the next ball's field
        const aEl = Math.min(anim.hitAt, anim.kin.T + 200), pts = [];
        for (let m = 0; m < aEl; m += 25) pts.push(ballAt(anim.del, anim.kin, m));
        sideSt = { pts, bounce: anim.kin.yB };
        if (anim.path) {
          const P = anim.path, tEnd = P[P.length - 1].t, tt = k * tEnd;
          let i = 1; while (i < P.length - 1 && P[i].t < tt) i++;
          const a = P[i - 1], b = P[i], f = b.t > a.t ? Math.min(1, (tt - a.t) / (b.t - a.t)) : 1;
          st.ball = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, h: a.h + (b.h - a.h) * f };
          st.trail = P.slice(0, i).concat([st.ball]);
          st.swing = res.exitAngle ?? aim;
          if (anim.six) R.follow(st.ball, t, 1 + 0.25 * Math.sin(k * Math.PI));
        } else {
          const el = anim.hitAt + (t - anim.t0);
          const b = ballAt(anim.del, anim.kin, Math.min(el, anim.hitAt + anim.dur));
          if (b.y > 11.4) b.y = 11.4;
          st.ball = exag(b);
          if (res.wicket === 'bowled' && b.y >= 9.9) { anim.stumpT ??= t; st.stumpsT = t - anim.stumpT; }
        }
        if (k >= 1 && res.wicket) { st.hi = res.fielder; st.hiColor = '#e0574f'; }
        else if (k >= 0.7 && res.fielder >= 0 && (res.kind === 'runs' || res.wicket)) st.hi = res.fielder;
        if (k >= 1 && !anim.done) { anim.done = true; finishBall(); }
      }
      R.draw(st);
      if (sideCol) drawSide(side, sideSt, sideCol);
    }
    requestAnimationFrame(frame);
  }

  // iOS Safari only starts audio from certain gestures (touchend/click), so unlock on those too.
  for (const ev of ['touchend', 'click']) document.addEventListener(ev, () => sound.unlock(), { passive: true });

  if (!['controlled', 'attacking', 'lofted'].includes(intent)) intent = 'attacking';
  applyTheme();
  drawMenu();
  requestAnimationFrame(frame);

  // Installable and offline where allowed (sandboxed viewers block service workers).
  try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); } catch { /* ignore */ }
  // A new build reloads the page once it's live, but never mid-innings.
  let build = null;
  const checkBuild = () => fetch('version.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v) => {
    if (!v) return;
    if (build == null) { build = v.build; return; }
    if (v.build !== build) { const go = () => (phase === 'menu' || phase === 'done' ? location.reload() : setTimeout(go, 3000)); go(); }
  }).catch(() => {});
  checkBuild(); setInterval(checkBuild, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBuild(); });

  window.BG27 = { get game() { return game; }, get phase() { return phase; }, get tRel() { return tRel; }, set aim(a) { aim = a; drawAimLabel(); }, start: (o) => startGame(o) };
}
