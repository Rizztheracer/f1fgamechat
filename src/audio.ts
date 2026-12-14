export class EngineAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private engine: OscillatorNode | null = null;
  private harmonic: OscillatorNode | null = null;
  private noise: AudioBufferSourceNode | null = null;
  private enabled = true;

  start() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      this.context = new AudioContextClass();
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 680; filter.Q.value = 0.65;
      this.master = this.context.createGain(); this.master.gain.value = this.enabled ? 0.66 : 0;
      this.engineGain = this.context.createGain(); this.engineGain.gain.value = 0.025;
      this.engine = this.context.createOscillator(); this.engine.type = 'sawtooth'; this.engine.frequency.value = 36;
      this.harmonic = this.context.createOscillator(); this.harmonic.type = 'triangle'; this.harmonic.frequency.value = 18;
      const harmonicGain = this.context.createGain(); harmonicGain.gain.value = 0.32;
      this.engine.connect(filter); this.harmonic.connect(harmonicGain); harmonicGain.connect(filter);
      filter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engine.start(); this.harmonic.start();

      const buffer = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const windFilter = this.context.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 420;
      this.windGain = this.context.createGain(); this.windGain.gain.value = 0;
      this.noise = this.context.createBufferSource(); this.noise.buffer = buffer; this.noise.loop = true;
      this.noise.connect(windFilter); windFilter.connect(this.windGain); this.windGain.connect(this.master); this.noise.start();
      this.master.connect(this.context.destination);
    }
    void this.context.resume();
  }

  update(rpm: number, speed: number, throttle: number, active: boolean) {
    if (!this.context || !this.engine || !this.harmonic || !this.engineGain || !this.windGain || !this.master) return;
    const now = this.context.currentTime;
    const frequency = 29 + rpm / 112;
    this.engine.frequency.setTargetAtTime(frequency, now, 0.055);
    this.harmonic.frequency.setTargetAtTime(frequency * 0.5, now, 0.055);
    this.engineGain.gain.setTargetAtTime(active ? 0.018 + throttle * 0.042 : 0, now, 0.11);
    this.windGain.gain.setTargetAtTime(active ? Math.min(Math.abs(speed) / 150, 0.035) : 0, now, 0.16);
    this.master.gain.setTargetAtTime(this.enabled ? 0.66 : 0, now, 0.06);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.context && this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.66 : 0, this.context.currentTime, 0.06);
    return this.enabled;
  }
}
