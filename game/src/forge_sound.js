// Everything heard: an original score built from oscillators that gains a layer with each phase, and the forge's effects.
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);
const BPM = 124, SIXTEENTH = 60 / BPM / 4;
// Two bars each in D minor: root of the bass, then the chord above it.
const CHORDS = [[38, [62, 65, 69]], [34, [62, 65, 70]], [41, [60, 65, 69]], [36, [60, 64, 67]]];
const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
const ARP = [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2];
const LEAD = [74, null, null, 77, null, 76, null, 74, 72, null, null, 69, null, 70, 72, null, 74, null, null, 77, null, 81, null, 79, 77, null, 76, null, 77, null, 74, null];

export class ForgeSound {
  constructor() { this.on = true; this.ctx = null; this.phase = -1; this.timer = null; }

  /** Browsers allow sound only after a key press or a click, so this is called from one. */
  wake() {
    if (this.ctx) { if (this.on) this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? window.webkitAudioContext; if (!Ctx) return;
    const c = (this.ctx = new Ctx()); this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5; limit.attack.value = 0.004; this.master.connect(limit).connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.5; this.music.connect(this.master); this.fx = c.createGain(); this.fx.gain.value = 0.85; this.fx.connect(this.master);
    const echo = c.createDelay(1), back = c.createGain(), wet = c.createGain(); echo.delayTime.value = SIXTEENTH * 3; back.gain.value = 0.36; wet.gain.value = 0.3; echo.connect(back).connect(echo); echo.connect(wet).connect(this.master); this.echo = echo;
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1; this.noiseBuffer = n;
    this.hum = this.makeHum();
  }

  /** The plasma's own voice: always running, silent while KILO stands still. */
  makeHum() {
    const c = this.ctx, a = c.createOscillator(), b = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    a.type = 'sawtooth'; b.type = 'square'; a.frequency.value = 110; b.frequency.value = 110.7; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 3; g.gain.value = 0; a.connect(f); b.connect(f); f.connect(g).connect(this.fx); a.start(); b.start(); return { a, b, f, g };
  }

  setHum(speed, chain) { if (!this.ctx) return; const t = this.ctx.currentTime, k = 2 ** ((chain - 1) / 12); this.hum.g.gain.setTargetAtTime(speed * 0.045, t, 0.05); this.hum.f.frequency.setTargetAtTime(500 + 900 * speed + chain * 110, t, 0.06); this.hum.a.frequency.setTargetAtTime(110 * k, t, 0.05); this.hum.b.frequency.setTargetAtTime(110.8 * k, t, 0.05); }

  toggle() { this.on = !this.on; if (this.ctx) { this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.02); if (this.on) this.ctx.resume(); } return this.on; }
  hush(quiet) { if (this.ctx) this.master.gain.setTargetAtTime(quiet || !this.on ? 0 : 0.8, this.ctx.currentTime, 0.05); }

  tone(at, freq, len, { type = 'triangle', gain = 0.2, to = freq, attack = 0.005, out = this.fx, wet = false, cut = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at); if (to !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + len);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    let last = o; if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, at); f.frequency.exponentialRampToValueAtTime(Math.max(60, cut * 0.3), at + len); o.connect(f); last = f; }
    last.connect(g).connect(out); if (wet) g.connect(this.echo); o.start(at); o.stop(at + len + 0.02);
  }

  noise(at, len, { gain = 0.2, from = 4000, to = from, type = 'bandpass', q = 1, out = this.fx } = {}) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuffer; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(Math.max(40, to), at + len); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 0.5); s.stop(at + len + 0.02);
  }

  // ---- the score ---------------------------------------------------------------------------------------------

  /** Phase -1 is the title and results bed; 0 to 4 add bass, arpeggio, drums, lead and the guardian's low brass. */
  play(phase) {
    this.phase = phase; if (!this.ctx || this.timer) return;
    this.beat = 0; this.nextAt = this.ctx.currentTime + 0.08; this.timer = setInterval(() => this.schedule(), 30);
  }

  stop() { clearInterval(this.timer); this.timer = null; }

  schedule() {
    const now = this.ctx.currentTime; if (this.nextAt < now - 0.3) this.nextAt = now + 0.05; // after a sleeping tab, do not catch up
    while (this.nextAt < now + 0.14) { this.sixteenth(this.beat, this.nextAt); this.beat += 1; this.nextAt += SIXTEENTH; }
  }

  sixteenth(n, at) {
    const p = this.phase, i = n % 16, bar = Math.floor(n / 16), [root, chord] = CHORDS[Math.floor(bar / 2) % 4], out = this.music;
    if (i === 0 && bar % 2 === 0) for (const k of chord) this.tone(at, NOTE(k - 12), SIXTEENTH * 31, { type: 'sawtooth', gain: 0.045, attack: 0.5, out, cut: p < 0 ? 700 : 1100 });
    if (p < 0) { if (i % 4 === 0) this.tone(at, NOTE(chord[(n / 4) % 3] + 12), 0.5, { type: 'sine', gain: 0.07, out, wet: true }); return; }
    if (BASS[i]) this.tone(at, NOTE(root), 0.17, { type: 'sawtooth', gain: 0.2, out, cut: 420 + p * 130 });
    if (i % 4 === 0) { this.tone(at, 150, 0.16, { type: 'sine', gain: 0.5, to: 42, out }); }
    if (p >= 1) { const k = ARP[i]; this.tone(at, NOTE((chord[k % 3] ?? 62) + 12 + (k === 3 ? 12 : 0)), 0.12, { type: 'square', gain: 0.035 + p * 0.006, out, wet: i % 4 === 2, cut: 2600 }); }
    if (p >= 1 && i % 4 === 2) this.noise(at, 0.045, { gain: 0.11, from: 9000, type: 'highpass', out });
    if (p >= 2) { if (i === 4 || i === 12) this.noise(at, 0.15, { gain: 0.24, from: 1900, to: 900, q: 0.7, out }); if (i % 2 === 1) this.noise(at, 0.025, { gain: 0.05, from: 10500, type: 'highpass', out }); }
    if (p >= 3) { const l = LEAD[n % 32]; if (l) this.tone(at, NOTE(l), 0.26, { type: 'sawtooth', gain: 0.06, out, wet: true, cut: 3400 }); }
    if (p >= 4) { if (i === 0 || i === 6) this.tone(at, NOTE(root - 12), 0.42, { type: 'sawtooth', gain: 0.24, out, cut: 340 }); if (i === 14) this.tone(at, 90, 0.12, { type: 'sine', gain: 0.35, to: 50, out }); }
  }

  // ---- the effects -------------------------------------------------------------------------------------------

  cue(name, a = 1) {
    if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, T3 = (f, d, o) => this.tone(t + d, f, o.len ?? 0.2, o);
    const chime = (notes, gap, o) => notes.forEach((n, i) => this.tone(t + i * gap, NOTE(n), o.len ?? 0.3, o));
    switch (name) {
      case 'close': this.noise(t, 0.14, { gain: 0.1, from: 1800, to: 6000 }); T3(320, 0, { len: 0.12, to: 640, gain: 0.08 }); break;
      case 'capture': { const n = Math.min(a, 8); this.noise(t, 0.22, { gain: 0.22, from: 900, to: 7000, q: 0.8 }); chime([62, 65, 69, 74, 77, 81, 86, 89].slice(0, 2 + n), 0.045, { type: 'triangle', gain: 0.17, len: 0.34, wet: true }); if (n >= 4) { this.tone(t, 130, 0.5, { type: 'sine', gain: 0.5, to: 36 }); this.noise(t + 0.02, 0.5, { gain: 0.2, from: 5000, to: 300, type: 'lowpass' }); } break; }
      case 'chain': this.tone(t + 0.1, NOTE(72 + Math.min(12, a * 2)), 0.2, { type: 'square', gain: 0.06, wet: true }); break;
      case 'chainLost': chime([67, 62, 57], 0.07, { type: 'triangle', gain: 0.09, len: 0.16 }); break;
      // A Living Circuit rings on top of the catch: an open fifth climbing in gold, higher for each one in a row.
      case 'living': { const up = Math.min(5, a - 1) * 2; chime([50, 57, 62, 69, 74, 81].map((k) => k + up), 0.04, { type: 'sawtooth', gain: 0.075, len: 0.55, wet: true, cut: 3200 }); this.tone(t, 73, 0.6, { type: 'sine', gain: 0.4, to: 147 }); break; }
      case 'anchor': chime([81, 88], 0.05, { type: 'sine', gain: 0.12, len: 0.18, wet: true }); break;
      case 'answer': // a hammer on brass, a drop into the well, a crackle
        if (a === 0) { this.tone(t, 180, 0.5, { type: 'sine', gain: 0.4, to: 60 }); chime([74, 81, 86], 0.03, { type: 'triangle', gain: 0.14, len: 0.4, wet: true }); }
        else if (a === 1) { this.tone(t, 420, 0.8, { type: 'sine', gain: 0.3, to: 62 }); chime([69, 65, 60], 0.09, { type: 'sine', gain: 0.12, len: 0.4, wet: true }); }
        else { this.noise(t, 0.5, { gain: 0.24, from: 7000, to: 1400, q: 4 }); chime([88, 83, 90, 81], 0.045, { type: 'square', gain: 0.05, len: 0.08 }); }
        break;
      case 'late': case 'anchorLost': T3(520, 0, { len: 0.22, to: 260, type: 'triangle', gain: 0.07 }); break;
      case 'feed': T3(NOTE(62 + a * 5), 0, { len: 0.22, type: 'triangle', gain: 0.18, wet: true }); break;
      case 'relay': this.tone(t, 70, 0.9, { type: 'sawtooth', gain: 0.2, to: 280, cut: 900 }); this.noise(t, 0.7, { gain: 0.14, from: 500, to: 5000 }); chime([62, 69, 74, 78, 81, 86], 0.075, { type: 'triangle', gain: 0.2, len: 0.75, wet: true }); break;
      case 'sever': this.noise(t, 0.16, { gain: 0.3, from: 6500, to: 1200, q: 3 }); T3(880, 0, { len: 0.2, to: 110, type: 'square', gain: 0.1 }); break;
      case 'warn': chime([76, 76], 0.1, { type: 'square', gain: 0.055, len: 0.07 }); break;
      case 'dash': this.noise(t, 0.3, { gain: 0.16, from: 900, to: 3800, q: 1.6 }); break;
      case 'shield': T3(1200, 0, { len: 0.18, to: 900, type: 'sine', gain: 0.07 }); break;
      case 'bump': T3(210, 0, { len: 0.1, to: 120, type: 'sine', gain: 0.22 }); T3(620, 0.02, { len: 0.07, to: 760, type: 'triangle', gain: 0.06 }); break; // a hollow knock and a squeak
      case 'bowled': chime([84, 79, 88], 0.035, { type: 'square', gain: 0.045, len: 0.07 }); T3(300, 0, { len: 0.12, to: 140, type: 'sine', gain: 0.2 }); break;
      case 'deflect': T3(1500, 0, { len: 0.3, to: 700, type: 'triangle', gain: 0.14, wet: true }); break;
      case 'spoiled': case 'strike': this.tone(t, 120, 0.5, { type: 'sine', gain: 0.6, to: 30 }); this.noise(t, 0.45, { gain: 0.35, from: 3600, to: 160, type: 'lowpass' }); break;
      case 'hurt': this.tone(t, 260, 0.4, { type: 'sawtooth', gain: 0.24, to: 55, cut: 1800 }); this.noise(t, 0.3, { gain: 0.32, from: 2600, to: 240, type: 'lowpass' }); break;
      case 'guardian': this.tone(t, 48, 2, { type: 'sawtooth', gain: 0.4, to: 32, attack: 0.25, cut: 500 }); chime([50, 51, 50], 0.42, { type: 'sawtooth', gain: 0.15, len: 0.42, cut: 1200 }); break;
      case 'charge': this.tone(t, 90, 1.1, { type: 'sawtooth', gain: 0.15, to: 520, attack: 0.3, cut: 1600 }); break;
      case 'exposed': chime([69, 74], 0.09, { type: 'square', gain: 0.07, len: 0.2, wet: true }); break;
      case 'guardianHit': this.tone(t, 200, 0.45, { type: 'square', gain: 0.24, to: 40, cut: 1500 }); this.noise(t, 0.4, { gain: 0.3, from: 5200, to: 400 }); break;
      case 'guardianDown': this.tone(t, 160, 1.7, { type: 'sawtooth', gain: 0.36, to: 24, cut: 1400 }); this.noise(t, 1.5, { gain: 0.36, from: 7000, to: 90, type: 'lowpass' }); chime([62, 66, 69, 74, 78], 0.11, { gain: 0.18, len: 1, wet: true }); break;
      case 'ignite': this.noise(t, 2, { gain: 0.36, from: 240, to: 9000, q: 0.5 }); this.tone(t, 55, 2, { type: 'sawtooth', gain: 0.32, to: 220, attack: 0.1, cut: 2600 }); chime([62, 66, 69, 74, 78, 81, 86, 90], 0.09, { gain: 0.22, len: 1.4, wet: true }); break;
      case 'tick': T3(a <= 3 ? 1320 : 990, 0, { len: 0.09, type: 'square', gain: a <= 3 ? 0.1 : 0.06 }); break;
      case 'start': chime([57, 62, 69, 74], 0.07, { type: 'triangle', gain: 0.18, len: 0.4, wet: true }); this.noise(t, 0.5, { gain: 0.12, from: 400, to: 6000 }); break;
      case 'lost': chime([69, 65, 62, 57, 50], 0.17, { type: 'triangle', gain: 0.2, len: 0.6, wet: true }); this.tone(t, 110, 1.6, { type: 'sawtooth', gain: 0.2, to: 28, cut: 700 }); break;
      case 'won': chime([62, 66, 69, 74, 69, 74, 78, 81], 0.1, { type: 'triangle', gain: 0.2, len: 0.6, wet: true }); break;
      case 'record': chime([86, 90, 93, 98], 0.08, { type: 'square', gain: 0.07, len: 0.4, wet: true }); break;
      case 'ui': T3(660, 0, { len: 0.07, gain: 0.1, to: 880 }); break;
      default:
    }
  }
}
