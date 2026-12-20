// Aurora Courier — synthesized WebAudio: engine hum tied to throttle,
// wind rush tied to speed, ring chimes, landing thud, UI clicks.
// No audio assets; the context starts on the first user gesture.

export class FlightAudio {
  constructor() {
    this.ctx = null; this.muted = false;
    this.engine = null; this.wind = null; this.master = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    const eg = ctx.createGain(); eg.gain.value = 0.0;
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 420; ef.Q.value = 2;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 62;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 31;
    const og2 = ctx.createGain(); og2.gain.value = 0.5;
    o1.connect(ef); o2.connect(og2); og2.connect(ef); ef.connect(eg); eg.connect(this.master);
    o1.start(); o2.start();
    this.engine = { o1, o2, eg, ef };

    // Wind: looping filtered noise, level follows airspeed.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0;
    src.connect(wf); wf.connect(wg); wg.connect(this.master); src.start();
    this.wind = { wg, wf };
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.9;
  }

  // Called every frame while flying.
  update(throttle, speedKt, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.25 + throttle * 0.75 : 0;
    this.engine.o1.frequency.setTargetAtTime(48 + rpm * 105, t, 0.08);
    this.engine.o2.frequency.setTargetAtTime(24 + rpm * 52, t, 0.08);
    this.engine.ef.frequency.setTargetAtTime(300 + rpm * 900, t, 0.1);
    this.engine.eg.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.12);
    this.wind.wg.gain.setTargetAtTime(flying ? Math.min(0.14, speedKt / 1400) : 0, t, 0.2);
    this.wind.wf.frequency.setTargetAtTime(450 + speedKt * 4.5, t, 0.2);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, when = 0, slide = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  click() { this.tone(880, 0.07, 'triangle', 0.08); }
  ring(accuracy) {
    // A bright arpeggio; a centre hit adds the high sparkle note.
    const base = [659.25, 783.99, 987.77, 1318.5];
    base.forEach((f, i) => this.tone(f, 0.5, 'sine', 0.14, i * 0.07));
    if (accuracy > 0.8) this.tone(1975.5, 0.7, 'sine', 0.12, 0.3);
  }
  miss() { this.tone(220, 0.35, 'triangle', 0.12, 0, -70); }
  warn() { this.tone(1174.7, 0.14, 'square', 0.045); this.tone(1174.7, 0.14, 'square', 0.045, 0.18); }
  thud(hard = false) {
    this.tone(hard ? 58 : 74, hard ? 0.6 : 0.35, 'sine', hard ? 0.4 : 0.26, 0, -26);
    if (hard) this.tone(140, 0.4, 'triangle', 0.18, 0.02, -80);
  }
  fanfare() {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, 0.55, 'triangle', 0.15, i * 0.13));
  }
  crash() {
    this.thud(true);
    this.tone(392, 0.9, 'sawtooth', 0.07, 0.05, -300);
  }
}
