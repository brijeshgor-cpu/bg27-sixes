// Canvas renderer: a top-down field, drawn flat. Knows nothing about rules; it draws the state it's given.
import { BAT, CREASE, RING, sectorOf, boundaryDist, dirVec } from '../engine/geometry.js';

const DARK = { bg: '#0C0F11', field: '#0F5F40', stripe: '#0D583B', line: 'rgba(255,255,255,.78)', ring: 'rgba(255,255,255,.2)',
  pitch: '#B5A57A', crease: 'rgba(255,255,255,.9)', fielder: '#F1F3F5', fEdge: '#0A0C0E', good: '#34C17B', warn: '#E2A53C', bad: '#E06A62' };
// Light theme: the same field, a little brighter, on the light page.
const LIGHT = { ...DARK, bg: '#E9ECEF', field: '#1E7A52', stripe: '#1B7149', pitch: '#C9B98C', fEdge: '#12161B' };
let C = DARK;

export class Renderer {
  constructor(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.cam = { cx: 0, cy: 0, s: 3 }; this.to = null; this.kind = 'field'; }

  theme(light) { C = light ? LIGHT : DARK; }

  resize() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 3);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.cv.width = Math.round(this.W * d); this.cv.height = Math.round(this.H * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    if (this.venue) { this.cam = this.camFor(this.kind, this.venue); this.to = null; }
  }

  camFor(kind, v) {
    if (kind === 'field') return { cx: 0, cy: 0, s: Math.min(this.W / (2 * (v.bq + 2)), this.H / (2 * (v.bs + 2))) };
    return { cx: 0, cy: 2, s: Math.min(this.H / 33, this.W / 15) };
  }
  setCam(kind, v, now, dur = 450) {
    this.venue = v; this.kind = kind;
    this.from = { ...this.cam }; this.to = this.camFor(kind, v); this.t0 = now; this.dur = dur;
    if (!dur) { this.cam = this.to; this.to = null; }
  }
  // Drift the camera towards a point (a six in flight), framerate-independent.
  follow(pt, now, zoom = 1.18) {
    const dt = Math.min(50, now - (this.lastF || now)); this.lastF = now;
    if (!pt) { this.lastF = 0; return; }
    const base = this.camFor('field', this.venue), k = 1 - Math.exp(-dt / 160);
    const tx = pt.x * 0.45, ty = pt.y * 0.45, ts = base.s * zoom;
    this.cam = { cx: this.cam.cx + (tx - this.cam.cx) * k, cy: this.cam.cy + (ty - this.cam.cy) * k, s: this.cam.s + (ts - this.cam.s) * k };
  }
  tick(now) {
    if (!this.to) return;
    const k = Math.min(1, (now - this.t0) / this.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    this.cam = { cx: this.from.cx + (this.to.cx - this.from.cx) * e, cy: this.from.cy + (this.to.cy - this.from.cy) * e,
      s: this.from.s * (this.to.s / this.from.s) ** e };
    if (k >= 1) this.to = null;
  }
  w2s(x, y) { return [this.W / 2 + (x - this.cam.cx) * this.cam.s, this.H / 2 + (y - this.cam.cy) * this.cam.s]; }
  s2w(px, py) { return { x: (px - this.W / 2) / this.cam.s + this.cam.cx, y: (py - this.H / 2) / this.cam.s + this.cam.cy }; }

  draw(st) {
    const c = this.ctx, s = this.cam.s, v = st.venue;
    c.fillStyle = C.bg; c.fillRect(0, 0, this.W, this.H);
    // ground with mown stripes
    const [ox, oy] = this.w2s(0, 0);
    c.save(); c.beginPath(); c.ellipse(ox, oy, v.bq * s, v.bs * s, 0, 0, Math.PI * 2); c.fillStyle = C.field; c.fill(); c.clip();
    c.fillStyle = C.stripe;
    for (let x = -v.bq; x < v.bq; x += 16) { const [px] = this.w2s(x, 0); c.fillRect(px, 0, 8 * s, this.H); }
    c.restore();
    c.beginPath(); c.ellipse(ox, oy, v.bq * s, v.bs * s, 0, 0, Math.PI * 2); c.strokeStyle = C.line; c.lineWidth = 1.5; c.stroke();
    c.beginPath(); c.ellipse(ox, oy, RING * s, (RING + 3) * s, 0, 0, Math.PI * 2); c.setLineDash([4, 6]); c.strokeStyle = C.ring; c.lineWidth = 1; c.stroke(); c.setLineDash([]);

    if (st.aim != null) this.drawAim(st);

    // pitch, creases, stumps
    this.rect(-1.5, -11.2, 3, 22.4, C.pitch, 0.6);
    c.strokeStyle = C.crease; c.lineWidth = Math.max(1, 0.06 * s);
    for (const y of [-CREASE, CREASE]) this.line(-1.6, y, 1.6, y);
    for (const y of [-10, 10]) {
      this.line(-1.3, y, 1.3, y);
      if (y === 10 && st.stumpsT != null) this.flyingStumps(st.stumpsT);
      else this.rect(-0.12, y - 0.1, 0.24, 0.2, '#f4efe1', 1);
    }

    if (st.cue) { // where it will pitch
      const [px, py] = this.w2s(st.cue.x, st.cue.y);
      c.beginPath(); c.arc(px, py, Math.max(4, 0.45 * s), 0, Math.PI * 2);
      c.strokeStyle = `rgba(226,165,60,${st.cue.a})`; c.lineWidth = 2; c.stroke();
    }

    // fielders
    const F = st.fielders || [];
    F.forEach((f, i) => {
      const p = st.prev && st.prev[i] && st.blend < 1 ? { x: st.prev[i].x + (f.x - st.prev[i].x) * st.blend, y: st.prev[i].y + (f.y - st.prev[i].y) * st.blend } : f;
      const [px, py] = this.w2s(p.x, p.y), r = Math.max(4.5, 1.05 * s);
      if (i === st.hi) { c.beginPath(); c.arc(px, py, r + 5, 0, Math.PI * 2); c.strokeStyle = st.hiColor || C.warn; c.lineWidth = 2.5; c.stroke(); }
      c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fillStyle = f.keeper ? '#c9d6cf' : C.fielder; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = C.fEdge; c.stroke();
    });
    // bowler and batter
    const [bx, by] = this.w2s(-0.8, st.bowlerY ?? -12);
    c.beginPath(); c.arc(bx, by, Math.max(5, 0.6 * s), 0, Math.PI * 2); c.fillStyle = '#1c2420'; c.fill(); c.strokeStyle = C.warn; c.lineWidth = 2; c.stroke();
    const [tx, ty] = this.w2s(0.35, 9.25);
    c.beginPath(); c.arc(tx, ty, Math.max(5, 0.55 * s), 0, Math.PI * 2); c.fillStyle = '#1c2420'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    const bat = dirVec(st.swing ?? 0), bl = Math.max(9, 0.9 * s);
    c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + bat.x * bl, ty + bat.y * bl); c.strokeStyle = '#e8d9b0'; c.lineWidth = 3; c.lineCap = 'round'; c.stroke();

    if (st.dtrail && st.dtrail.length > 1) { // the delivery's path, so swing and turn are visible
      c.beginPath(); st.dtrail.forEach((p, i) => { const [px, py] = this.w2s(p.x, p.y); i ? c.lineTo(px, py) : c.moveTo(px, py); });
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = Math.max(1.5, 0.12 * s); c.stroke();
    }
    if (st.tell) { // a flick of the wrist at release
      const [px, py] = this.w2s(-0.2, -9.4);
      c.beginPath(); c.arc(px, py, Math.max(6, 0.9 * s) * (1 + st.tell.k), 0, Math.PI * 2);
      c.strokeStyle = `rgba(255,255,255,${0.8 * (1 - st.tell.k)})`; c.lineWidth = 2; c.stroke();
    }
    // trail and ball
    if (st.trail && st.trail.length > 1) {
      c.beginPath(); st.trail.forEach((p, i) => { const [px, py] = this.w2s(p.x, p.y - p.h * 0.9); i ? c.lineTo(px, py) : c.moveTo(px, py); });
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.stroke();
    }
    if (st.ball) {
      const b = st.ball, [gx, gy] = this.w2s(b.x, b.y), rr = Math.max(3, (0.28 + Math.min(b.h, 30) * 0.035) * s);
      c.beginPath(); c.ellipse(gx, gy, Math.max(2.5, 0.3 * s), Math.max(1.6, 0.18 * s), 0, 0, Math.PI * 2); c.fillStyle = 'rgba(0,0,0,.35)'; c.fill();
      const [px, py] = this.w2s(b.x, b.y - b.h * 0.9);
      c.beginPath(); c.arc(px, py, rr, 0, Math.PI * 2); c.fillStyle = st.ballColor || '#fff'; c.fill();
      c.lineWidth = 1; c.strokeStyle = 'rgba(0,0,0,.4)'; c.stroke();
    }
  }

  drawAim(st) {
    const c = this.ctx, v = st.venue, sec = sectorOf(st.aim), [bx, by] = this.w2s(BAT.x, BAT.y);
    c.beginPath(); c.moveTo(bx, by);
    for (let a = sec.a; a <= sec.b + 0.01; a += 2.5) { const d = boundaryDist(a, v), u = dirVec(a); const [px, py] = this.w2s(BAT.x + u.x * d, BAT.y + u.y * d); c.lineTo(px, py); }
    c.closePath(); c.fillStyle = st.aimLive ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.08)'; c.fill();
    const d = boundaryDist(st.aim, v), u = dirVec(st.aim), [ex, ey] = this.w2s(BAT.x + u.x * d, BAT.y + u.y * d);
    c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.setLineDash([5, 5]); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
    c.beginPath(); c.arc(ex, ey, 4, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
  }

  // Bowled: three stumps cartwheel back, then settle.
  flyingStumps(ms) {
    const c = this.ctx, k = Math.min(1, ms / 500), s = this.cam.s;
    [-1, 0, 1].forEach((i) => {
      const x = i * 0.11 + i * 0.7 * k, y = 10 + (0.6 + Math.abs(i) * 0.3) * k * 2.2, [px, py] = this.w2s(x, y);
      c.save(); c.translate(px, py); c.rotate(i * 0.9 * k + 0.25 * k);
      c.fillStyle = C.bad; const w = Math.max(2, 0.07 * s), h = Math.max(8, 0.72 * s); c.fillRect(-w / 2, -h / 2, w, h); c.restore();
    });
  }
  rect(x, y, w, h, col, a = 1) { const [px, py] = this.w2s(x, y); this.ctx.globalAlpha = a; this.ctx.fillStyle = col; this.ctx.fillRect(px, py, w * this.cam.s, h * this.cam.s); this.ctx.globalAlpha = 1; }
  line(x1, y1, x2, y2) { const [a, b] = this.w2s(x1, y1), [d, e] = this.w2s(x2, y2); this.ctx.beginPath(); this.ctx.moveTo(a, b); this.ctx.lineTo(d, e); this.ctx.stroke(); }
}

// Side-on view of the pitch: the ball's height from release to the batter, with the bounce.
export function drawSide(cv, st, colors) {
  const c = cv.getContext('2d'), d = Math.min(window.devicePixelRatio || 1, 3), r = cv.getBoundingClientRect();
  if (cv.width !== Math.round(r.width * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
  c.setTransform(d, 0, 0, d, 0, 0);
  const W = r.width, H = r.height, pad = 10, X = (y) => pad + ((y + 10.5) / 22) * (W - 2 * pad), Y = (h) => H - 6 - (Math.min(h, 2.6) / 2.6) * (H - 12);
  c.clearRect(0, 0, W, H);
  c.strokeStyle = colors.line; c.lineWidth = 1; c.beginPath(); c.moveTo(pad, Y(0)); c.lineTo(W - pad, Y(0)); c.stroke();
  c.fillStyle = colors.mute;
  for (const y of [-10, 10]) c.fillRect(X(y) - 1.5, Y(0.71), 3, Y(0) - Y(0.71));
  if (st && st.bounce != null) { c.beginPath(); c.arc(X(st.bounce), Y(0), 3, 0, Math.PI * 2); c.fillStyle = colors.warn; c.fill(); }
  if (st && st.pts && st.pts.length) {
    c.beginPath(); st.pts.forEach((p, i) => (i ? c.lineTo(X(p.y), Y(p.h)) : c.moveTo(X(p.y), Y(p.h))));
    c.strokeStyle = colors.trail; c.lineWidth = 1.5; c.stroke();
    const b = st.pts[st.pts.length - 1];
    c.beginPath(); c.arc(X(b.y), Y(b.h), 4, 0, Math.PI * 2); c.fillStyle = colors.ink; c.fill();
  }
}
