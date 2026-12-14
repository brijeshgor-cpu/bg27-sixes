// UI controller: input, timing capture, animation and screens. All cricket decisions are made by the engine.
import { Game } from '../engine/game.js';
import { DIFF, LENGTH_NAMES, MODES } from '../engine/config.js';
import { windowMs, ballAt, ZONES, MISS_T } from '../engine/timing.js';
import { angleOf, sectorName, AIM_MAX } from '../engine/geometry.js';
import { Renderer } from './render.js';
import { Sound, vibrate, canVibrate } from './audio.js';
import { load, save, record, SETTINGS, STATS } from './store.js';

{
  const $ = (id) => document.getElementById(id);
  const S = load('settings', SETTINGS);
  const stats = load('stats', STATS);
  const sound = new Sound(); sound.on = S.sound;
  const cv = $('cv'), R = new Renderer(cv);
  const RUNUP = 900, NEXT_DELAY = 750;

  let game = null, phase = 'menu', aim = S.aim, intent = S.intent;
  let tRun = 0, tRel = 0, res = null, anim = null, prevField = null, fieldT = 0, flashTimer = 0, aimLive = false;

  const now = () => performance.now();
  const evTime = (e) => { const t = e && e.timeStamp; const n = now(); return t && Math.abs(n - t) < 1000 ? t : n; };
  const show = (id) => { document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id)); };
  const openOv = (id) => { $(id).hidden = false; const b = $(id).querySelector('.btn.primary, .btn'); b && b.focus({ preventScroll: true }); };
  const closeOv = (id) => { $(id).hidden = true; };
  const anyOv = () => [...document.querySelectorAll('.ov')].some((o) => !o.hidden);

  // ---------- menu ----------
  function drawMenu() {
    $('menuPb').innerHTML = stats.games ? `Personal best <b>${stats.best}</b> · ${stats.games} game${stats.games === 1 ? '' : 's'}` : 'Six legal balls. One wicket. Maximum 36.';
  }
  $('mQuick').onclick = () => startGame();
  $('mModes').onclick = () => {
    const rows = [
      ['sixball', 'Six Ball Challenge', 'Six balls, one wicket, max score', true],
      ['super', 'Super Over', 'Chase a target, two wickets', false],
      ['three', 'Three Wickets', 'Bat until three wickets fall', false],
      ['five', 'Five Over Challenge', 'Thirty balls, changing bowlers', false],
      ['sixes', 'Six Sixes', 'Six sixes in a row', false],
      ['world', 'Around the World', 'Eight venues, eight pitches', false],
    ];
    $('modesList').innerHTML = rows.map(([id, n, d, on]) => `<div class="mrow"><div><b>${n}</b><span>${d}</span></div>${on ? `<button class="btn primary" data-mode="${id}">Play</button>` : '<small>Coming soon</small>'}</div>`).join('');
    openOv('ovModes');
  };
  $('modesList').onclick = (e) => { const b = e.target.closest('[data-mode]'); if (b) { closeOv('ovModes'); startGame(); } };
  $('mRecords').onclick = () => { drawRecords(); openOv('ovRecords'); };
  $('mHow').onclick = () => openOv('ovHow');
  $('mSettings').onclick = () => { drawSettings(); openOv('ovSettings'); };
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => { closeOv(b.closest('.ov').id); drawMenu(); }));

  // ---------- settings / records ----------
  const DIFF_HINT = { easy: 'Slower bowling, wider timing, predictable bowlers.', medium: 'Balanced. Bowlers adapt to your habits.', hard: 'Faster, tighter timing, more deception, no pitch marker.' };
  function drawSettings() {
    $('setSound').checked = S.sound; $('setHaptics').checked = S.haptics; $('setTap').checked = S.tapHit; $('setOffset').value = S.offset;
    $('offVal').textContent = `${S.offset > 0 ? '+' : ''}${S.offset} ms`;
    document.querySelectorAll('#setDiff button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.difficulty));
    document.querySelectorAll('#setTheme button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.theme));
    $('diffHint').textContent = DIFF_HINT[S.difficulty] + (game && phase !== 'menu' ? ' Applies from your next game.' : '');
    $('hapticNote').textContent = canVibrate() ? '' : '(not supported by this browser)';
  }
  const persist = () => save('settings', S);
  $('setSound').onchange = (e) => { S.sound = sound.on = e.target.checked; if (S.sound) sound.unlock(); persist(); };
  $('setHaptics').onchange = (e) => { S.haptics = e.target.checked; persist(); vibrate(S.haptics, 15); };
  $('setTap').onchange = (e) => { S.tapHit = e.target.checked; persist(); };
  $('setOffset').oninput = (e) => { S.offset = +e.target.value; $('offVal').textContent = `${S.offset > 0 ? '+' : ''}${S.offset} ms`; persist(); };
  const mq = matchMedia('(prefers-color-scheme: light)');
  function applyTheme() {
    const light = S.theme === 'light' || (S.theme === 'auto' && mq.matches);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = light ? '#F4F5F7' : '#0A0C0E';
    R.theme(light);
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
      ...Object.entries(s.bestByDiff).map(([k, v]) => [`Best on ${DIFF[k]?.name || k}`, v]),
    ];
    $('recList').innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
  }
  $('recReset').onclick = () => { Object.assign(stats, structuredClone(STATS)); save('stats', stats); drawRecords(); drawMenu(); };

  // ---------- game ----------
  function startGame() {
    sound.unlock();
    game = new Game({ mode: 'sixball', difficulty: S.difficulty });
    show('play'); closeOv('ovResult'); closeOv('ovPause');
    $('modeName').textContent = MODES.sixball.name;
    $('sDiff').textContent = game.diff.name;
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
    drawMeter(); setHit(); drawBoard(); drawAimLabel();
  }

  function bowl() {
    if (phase !== 'ready' || anyOv()) return;
    sound.unlock();
    phase = 'runup'; tRun = now();
    R.setCam('bowl', game.venue, tRun, 500);
    $('iDel').textContent = 'Running in…'; $('iSub').textContent = '';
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
    // timing feedback: where the tap landed on the meter
    if (err != null) {
      const pos = meterPos(kin.yC + (err / 1000) * kin.vC, kin, W);
      $('mTap').style.left = `${Math.max(0, Math.min(100, pos * 100))}%`; $('mTap').style.opacity = 1;
    }
    // animation
    let dur, path = null;
    if (res.contact && res.path && res.path.length > 1) {
      path = res.path; const tEnd = path[path.length - 1].t;
      dur = Math.min(1300, Math.max(450, tEnd * 430));
      R.setCam('field', game.venue, t, 520);
      if (res.zone === 'perfect') sound.bat(1); else sound.bat(Math.max(0.2, res.Q || 0.3));
    } else {
      dur = 420;
      if (err != null) sound.mistime();
    }
    anim = { t0: t, dur, path, del, kin, release: tRel, hitAt: t - tRel };
    setHit();
    $('iDel').textContent = `${del.name}${del.noBall ? ' · no-ball' : ''}`;
    $('iSub').textContent = `${del.name === LENGTH_NAMES[del.cls] ? '' : `${LENGTH_NAMES[del.cls]} · `}${Math.round(del.kmh)} km/h${err != null ? ` · ${err > 0 ? '+' : ''}${Math.round(err)} ms` : ''}`;
    drawBoard();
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
    flash(main, sub, cls);
    drawBoard();
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      if (game.over) endGame();
      else { prevField = res.field.fielders; toReady(false); }
    }, NEXT_DELAY + (r.kind === 'six' || r.kind === 'wicket' ? 250 : 0));
  }

  function endGame() {
    phase = 'done';
    const isPb = record(stats, game); save('stats', stats);
    sound.end();
    $('rTitle').textContent = game.wkts ? `Out for ${game.runs}` : 'Innings complete';
    $('rScore').textContent = game.runs;
    $('rPb').hidden = !isPb;
    $('rChips').innerHTML = chipsHTML(false);
    const perf = game.swings ? `${game.perfect}/${game.swings}` : '—';
    $('rStats').innerHTML = [[game.sixes, 'Sixes'], [game.fours, 'Fours'], [perf, 'Perfect'], [game.legal, 'Balls'], [game.legal ? Math.round((game.runs / game.legal) * 100) : 0, 'Strike rate'], [stats.best, 'Best']]
      .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    openOv('ovResult');
    drawMenu();
  }
  $('rAgain').onclick = () => startGame();
  $('rMenu').onclick = () => { closeOv('ovResult'); toMenu(); };
  function toMenu() { phase = 'menu'; show('menu'); drawMenu(); }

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
    $('sRuns').textContent = game.runs; $('sWk').textContent = game.wkts;
    $('sBalls').textContent = game.over ? 0 : game.ballsLeft; $('sPb').textContent = Math.max(stats.best, 0);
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
      return `<i class="${z.c}" style="left:${a * 100}%;width:${(b - a) * 100}%"></i>`;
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
    if (!$('ovResult').hidden && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); startGame(); return; }
    if (anyOv()) { if (e.key === 'Escape') document.querySelectorAll('.ov').forEach((o) => (o.hidden = true)); return; }
    if (phase === 'menu') { if (e.key === ' ' || e.key === 'Enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); startGame(); } return; }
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
  function frame() {
    const t = now();
    if (game && phase !== 'menu') {
      R.tick(t);
      const del = game.del, kin = game.kin, W = windowMs(del, intent, game.diff);
      if (phase === 'runup' && t >= tRun + RUNUP) {
        phase = 'flight'; tRel = tRun + RUNUP; sound.release(); setHit();
        $('iDel').textContent = `${Math.round(del.kmh)} km/h`; $('iSub').textContent = del.spinner ? 'Watch the turn' : '';
      }
      if (phase === 'flight' && t - tRel > kin.T + MISS_T * W + 90) resolveShot(null);

      const st = { venue: game.venue, fielders: game.field.fielders, aim, aimLive, bowlerY: -12, swing: aim * 0.4 };
      if (prevField && t - fieldT < 450) { st.prev = prevField; st.blend = (t - fieldT) / 450; } else prevField = null;
      if (phase === 'runup') st.bowlerY = -24 + 13.7 * Math.min(1, (t - tRun) / RUNUP);
      if (phase === 'flight') {
        const el = t - tRel, b = ballAt(del, kin, el);
        st.ball = b; st.bowlerY = -10.3;
        if (game.diff.cue && kin.yB != null) st.cue = { x: del.pitchX, y: kin.yB, a: b.y < kin.yB ? 0.9 : Math.max(0, 0.9 - (b.y - kin.yB) / 6) };
        const pos = meterPos(b.y, kin, W), mk = $('mMark');
        const hide = game.diff.hideMarker && pos > 0.5;
        mk.style.opacity = pos < 0 || hide ? 0 : 1;
        mk.style.left = `${Math.max(0, Math.min(1, pos)) * 100}%`;
      }
      if (phase === 'result' && anim) {
        st.bowlerY = -10.3;
        const k = Math.min(1, (t - anim.t0) / anim.dur);
        st.fielders = res.field.fielders;   // game.field is already the next ball's field
        if (anim.path) {
          const P = anim.path, tEnd = P[P.length - 1].t, tt = k * tEnd;
          let i = 1; while (i < P.length - 1 && P[i].t < tt) i++;
          const a = P[i - 1], b = P[i], f = b.t > a.t ? Math.min(1, (tt - a.t) / (b.t - a.t)) : 1;
          st.ball = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, h: a.h + (b.h - a.h) * f };
          st.trail = P.slice(0, i).concat([st.ball]);
          st.swing = res.exitAngle ?? aim;
        } else {
          const el = anim.hitAt + (t - anim.t0);
          const b = ballAt(anim.del, anim.kin, Math.min(el, anim.hitAt + anim.dur));
          if (b.y > 11.4) b.y = 11.4;
          st.ball = b;
          st.stumpsHit = res.wicket === 'bowled' && b.y >= 9.9;
        }
        if (k >= 1 && res.wicket) { st.hi = res.fielder; st.hiColor = '#e0574f'; }
        else if (k >= 0.7 && res.fielder >= 0 && (res.kind === 'runs' || res.wicket)) st.hi = res.fielder;
        if (k >= 1 && !anim.done) { anim.done = true; finishBall(); }
      }
      R.draw(st);
    }
    requestAnimationFrame(frame);
  }


  // iOS Safari only starts audio from certain gestures (touchend/click), so unlock on those too.
  for (const ev of ['touchend', 'click']) document.addEventListener(ev, () => sound.unlock(), { passive: true });

  applyTheme();
  drawMenu();
  requestAnimationFrame(frame);
  // Pre-select persisted shot and aim
  if (!['controlled', 'attacking', 'lofted'].includes(intent)) intent = 'attacking';
  window.BG27 = { get game() { return game; }, get phase() { return phase; }, get tRel() { return tRel; }, set aim(a) { aim = a; drawAimLabel(); } };
}
