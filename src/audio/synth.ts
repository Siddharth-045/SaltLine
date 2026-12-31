export class Synth {
  private context?: AudioContext;
  private master?: GainNode;
  private engine?: OscillatorNode;
  private engineGain?: GainNode;
  private crashNoise?: AudioBuffer;
  private nextCrash = 0;
  private nextHorn = 0;
  private nextNote = 0;
  private step = 0;
  channel = 0;
  enabled = true;
  unlock() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain(); this.master.gain.value = .16;
      this.master.connect(this.context.destination);
      this.engine = this.context.createOscillator(); this.engine.type = 'triangle';
      this.engineGain = this.context.createGain(); this.engineGain.gain.value = 0;
      this.engine.connect(this.engineGain); this.engineGain.connect(this.master); this.engine.start();
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
  }
  toggleRadio() { this.channel = (this.channel + 1) % 3; this.nextNote = 0; this.step = 0; }
  get station() { return ['Off', 'Coast FM', 'Afterglow'][this.channel]; }
  private tone(frequency: number, time: number, duration: number, volume: number, type: OscillatorType) {
    const a = this.context!, osc = a.createOscillator(), gain = a.createGain();
    osc.type = type; osc.frequency.value = frequency;
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(.002, volume), time + .018);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    osc.connect(gain); gain.connect(this.master!); osc.start(time); osc.stop(time + duration + .02);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }
  cue(kind: 'pulse' | 'collect' | 'enter' | 'hit') {
    if (!this.context || !this.enabled) return;
    const t = this.context.currentTime;
    if (kind === 'pulse') this.tone(480, t, .09, .28, 'triangle');
    if (kind === 'enter') this.tone(220, t, .16, .22, 'sine');
    if (kind === 'hit') this.tone(160, t, .14, .23, 'triangle');
    if (kind === 'collect') [0, 4, 9].forEach((n, i) => this.tone(440 * 2 ** (n / 12), t + i * .09, .24, .22, 'sine'));
  }
  voiceBlip(freq = 280) {
    if (!this.context || !this.enabled) return;
    const t = this.context.currentTime;
    this.tone(freq, t, .055, .05, 'sine');
  }
  horn(volume = .22, distanceFactor = 1) {
    if (!this.context || !this.enabled) return;
    const t = this.context.currentTime;
    if (t < this.nextHorn) return;
    this.nextHorn = t + .45;
    const v = Math.max(.03, volume * distanceFactor);
    this.tone(392, t, .24, v, 'sawtooth');
    this.tone(493.88, t, .24, v * .85, 'sawtooth');
  }
  crash(strength: number, body = false) {
    if (!this.context || !this.master || !this.enabled) return;
    const a = this.context, t = a.currentTime;
    if (t < this.nextCrash) return;
    this.nextCrash = t + .18;
    if (!this.crashNoise) {
      this.crashNoise = a.createBuffer(1, Math.ceil(a.sampleRate * .35), a.sampleRate);
      const data = this.crashNoise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const power = Math.min(1, Math.max(.12, strength / 22));
    const noise = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain();
    noise.buffer = this.crashNoise; filter.type = 'lowpass';
    filter.frequency.setValueAtTime(body ? 550 : 1800 + power * 1800, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + .27);
    gain.gain.setValueAtTime(.001, t); gain.gain.exponentialRampToValueAtTime(.12 + power * .5, t + .008);
    gain.gain.exponentialRampToValueAtTime(.001, t + .3);
    noise.connect(filter); filter.connect(gain); gain.connect(this.master);
    noise.onended = () => { noise.disconnect(); filter.disconnect(); gain.disconnect(); };
    noise.start(t); noise.stop(t + .31);
    this.tone(65 + power * 35, t, .18, .15 + power * .22, 'triangle');
  }
  update(driving: boolean, speed: number, paused: boolean) {
    if (!this.context || !this.engine || !this.engineGain) return;
    const t = this.context.currentTime;
    this.engine.frequency.setTargetAtTime(42 + Math.abs(speed) * 3.1, t, .1);
    this.engineGain.gain.setTargetAtTime(driving && !paused && this.enabled ? .13 : 0, t, .1);
    if (!driving || paused || !this.channel || !this.enabled) { this.nextNote = 0; return; }
    if (this.nextNote < t) this.nextNote = t + .03;
    while (this.nextNote < t + .12) {
      const scale = this.channel === 1 ? [0, 2, 4, 7, 9] : [0, 3, 5, 7, 10];
      const sequence = this.channel === 1 ? [0, 2, 4, 1, 3, 2, 1, 4] : [0, 3, 2, 4, 1, 2, 0, 3];
      const note = scale[sequence[this.step % 8]];
      const root = this.channel === 1 ? 146.83 : 130.81;
      this.tone(root * 2 ** ((note + 12) / 12), this.nextNote, .22, .12, 'sine');
      if (this.step % 4 === 0) this.tone(root / 2, this.nextNote, .32, .17, 'triangle');
      this.nextNote += this.channel === 1 ? .23 : .31; this.step++;
    }
  }
}
