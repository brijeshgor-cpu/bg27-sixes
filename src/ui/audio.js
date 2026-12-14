// Sounds are synthesised with Web Audio: no files to load, nothing to license.
export class Sound {
  constructor() { this.on = true; this.ctx = null; }
  unlock() {
    if (!this.on) return;
    try {
      if (!this.ctx) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        this.ctx = new A(); this.out = this.ctx.createGain(); this.out.gain.value = 0.55; this.out.connect(this.ctx.destination);
        const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = b;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { this.ctx = null; }
  }
  ok() { return this.on && this.ctx && this.ctx.state === 'running'; }
  tone(f, d, { type = 'sine', v = 0.2, slide = null, delay = 0 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + d + 0.02);
  }
  noise(d, { v = 0.2, f = 1500, q = 1, delay = 0, attack = 0.005 } = {}) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), bp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(bp).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + d + 0.05);
  }
  release() { this.noise(0.05, { v: 0.05, f: 600 }); }
  bat(q) { this.noise(0.05, { v: 0.25 + 0.35 * q, f: 2600, q: 2.5 }); this.tone(900 + 300 * q, 0.08, { type: 'triangle', v: 0.12 + 0.2 * q }); }
  mistime() { this.noise(0.06, { v: 0.2, f: 900, q: 1.2 }); this.tone(300, 0.08, { type: 'triangle', v: 0.1 }); }
  crowd(v, d) { this.noise(d, { v, f: 750, q: 0.35, attack: 0.25 }); this.noise(d * 0.8, { v: v * 0.6, f: 1800, q: 0.5, attack: 0.3 }); }
  four() { this.tone(660, 0.14, { type: 'triangle', v: 0.14 }); this.tone(880, 0.22, { type: 'triangle', v: 0.14, delay: 0.1 }); this.crowd(0.18, 1.1); }
  six() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', v: 0.13, delay: i * 0.07 })); this.crowd(0.3, 1.8); }
  wicket() { this.noise(0.14, { v: 0.4, f: 1100, q: 0.9 }); this.tone(200, 0.4, { type: 'sawtooth', v: 0.07, slide: 90 }); this.crowd(0.22, 1.2); }
  tick() { this.tone(1320, 0.05, { type: 'square', v: 0.1 }); }
  hum() { this.crowd(0.08, 2.4); }
  end() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.6, { v: 0.09, delay: i * 0.09 })); }
}

export function vibrate(on, p) { if (on && navigator.vibrate) { try { navigator.vibrate(p); } catch { /* not supported */ } } }
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
