// All sound is made here, nothing is recorded.
export class Sound {
  constructor() { this.on = localStorage.gudauriMute !== '1'; }
  start() {
    if (this.c) { this.quiet = false; return this.c.resume(); } const c = (this.c = new (window.AudioContext || window.webkitAudioContext)()), len = c.sampleRate * 3, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noise = b;
    this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(F).connect(g).connect(this.out); s.start(0, Math.random() * 3); return { F: F.frequency, g: g.gain }; };
    this.wind = loop('bandpass', 400, 0.6); this.edge = loop('bandpass', 2400, 0.5); this.glide = loop('lowpass', 700, 0.4); this.rumble = loop('lowpass', 90, 1.2); this.hum = loop('bandpass', 180, 6);
  }
  /** Silence while the game is paused or the tab is hidden. */
  still(v) { if (!this.c || v === !!this.quiet) return; this.quiet = v; if (v) this.c.suspend(); else this.c.resume(); }
  mute(v) { this.on = v; localStorage.gudauriMute = v ? '0' : '1'; if (this.c) this.out.gain.setTargetAtTime(v ? 0.8 : 0, this.c.currentTime, 0.05); }
  update({ speed, slip, ground, rumble, lift, quiet, powder = 0, ice = 0 }) { if (!this.c) return; const t = this.c.currentTime, S = (p, v) => p.setTargetAtTime(v, t, 0.09), k = quiet ? 0.15 : 1; S(this.wind.F, 260 + speed * 26); S(this.wind.g, k * Math.min(0.55, 0.02 + (speed / 42) ** 1.7 * 0.6)); S(this.edge.F, (1500 + Math.min(12, slip) * 170) * (1 - 0.6 * powder + 0.9 * ice)); S(this.edge.g, k * (ground ? Math.min(0.34, slip * 0.045) * (1 + 0.5 * ice) + ice * Math.min(0.1, speed * 0.006) : 0)); S(this.glide.F, 700 - 380 * powder + 900 * ice); S(this.glide.g, k * (ground ? Math.min(0.16, speed * 0.008) * (1 + powder) : 0)); S(this.rumble.g, rumble * 1.5); S(this.hum.g, lift ? 0.25 : 0); }
  tone(f, len = 0.2, vol = 0.2, type = 'triangle', at = 0, to = f) { if (!this.c) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  hit(f = 300, vol = 0.6, len = 0.25) { if (!this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; F.type = 'lowpass'; F.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(F).connect(g).connect(this.out); s.start(t, Math.random() * 2); s.stop(t + len); }
  pick(n) { const f = 520 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, n)] / 12); this.tone(f, 0.16, 0.16); this.tone(f * 1.5, 0.22, 0.12, 'triangle', 0.06); }
  win() { [0, 4, 7, 12, 16].forEach((s, i) => this.tone(392 * 2 ** (s / 12), 0.5, 0.16, 'triangle', i * 0.09)); }
  beep(hi) { this.tone(hi ? 990 : 495, hi ? 0.5 : 0.18, 0.2, 'square'); }
}
