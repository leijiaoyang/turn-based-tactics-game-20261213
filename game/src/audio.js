// Synthesised sound: every effect is a few oscillators and a noise burst,
// so the game ships no audio files and works fully offline. The context is
// created lazily on the first user gesture, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', gain = 0.5, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain = 0.4, filterFreq = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  select() { this.tone(660, 0.07, 'triangle', 0.25); }
  moveStep() { this.noise(0.05, 0.12, 700); }
  confirm() { this.tone(520, 0.09, 'triangle', 0.3); this.tone(780, 0.12, 'triangle', 0.25, null, 0.07); }
  cancel() { this.tone(320, 0.09, 'triangle', 0.22, 220); }
  sword() { this.noise(0.14, 0.5, 3400); this.tone(190, 0.16, 'square', 0.18, 90); }
  bow() { this.tone(900, 0.16, 'sawtooth', 0.12, 300); this.noise(0.1, 0.2, 2600); }
  spell() {
    this.tone(240, 0.34, 'sawtooth', 0.16, 880);
    this.noise(0.3, 0.3, 900);
    this.tone(120, 0.3, 'sine', 0.4, 55, 0.08);
  }
  heal() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.28, null, i * 0.09));
  }
  miss() { this.noise(0.12, 0.22, 1800); this.tone(420, 0.12, 'sine', 0.12, 260); }
  hurt() { this.tone(150, 0.18, 'square', 0.28, 80); this.noise(0.12, 0.3, 800); }
  crit() { this.sword(); this.tone(1180, 0.2, 'triangle', 0.35, 1600, 0.03); }
  death() { this.tone(220, 0.5, 'triangle', 0.35, 55); this.noise(0.35, 0.25, 500); }
  turnHorn(enemy = false) {
    const base = enemy ? 196 : 262;
    this.tone(base, 0.28, 'triangle', 0.4);
    this.tone(base * 1.5, 0.36, 'triangle', 0.35, null, 0.16);
  }
  victory() {
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.34, null, i * 0.14));
  }
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.32, null, i * 0.18));
  }
}
