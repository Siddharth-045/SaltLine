export class Siren {
  private context?: AudioContext;
  private oscillator?: OscillatorNode;
  private lfo?: OscillatorNode;
  private gain?: GainNode;
  unlock() {
    if (!this.context) {
      const c = this.context = new AudioContext();
      this.oscillator = c.createOscillator(); this.oscillator.type = 'sine'; this.oscillator.frequency.value = 700;
      this.lfo = c.createOscillator(); this.lfo.frequency.value = 1.35;
      const depth = c.createGain(); depth.gain.value = 135;
      this.lfo.connect(depth); depth.connect(this.oscillator.frequency);
      this.gain = c.createGain(); this.gain.gain.value = 0;
      this.oscillator.connect(this.gain); this.gain.connect(c.destination);
      this.oscillator.start(); this.lfo.start();
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
  }
  update(distance: number, muted: boolean) {
    if (!this.context || !this.gain) return;
    const volume = muted || !Number.isFinite(distance) ? 0 : .025 * Math.max(0, 1 - distance / 65) ** 2;
    this.gain.gain.setTargetAtTime(volume, this.context.currentTime, .22);
  }
}
