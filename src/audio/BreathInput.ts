import { clamp } from './dsp';

/**
 * Microphone breath sensor. Measures how hard you blow (not what you say) and exposes a smooth
 * 0-1 level. Echo cancellation, noise suppression and auto-gain are switched OFF, because they would
 * treat a steady blow as noise and remove it.
 */
export class BreathInput {
  /** Smoothed breath strength, 0 – 1. */
  level = 0;
  /** Multiplier on the measured strength (user adjustable). */
  sensitivity = 1.6;
  calibrating = false;
  /** Loudest raw microphone signal seen so far; stays ~0 if the OS or WebView is blocking the mic. */
  maxRms = 0;
  readyAt = 0;

  private stream: MediaStream | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private hp: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private data = new Float32Array(1024);
  private timer: number | null = null;
  private floor = 0.004;
  private calibrateUntil = 0;
  private calibrateSum = 0;
  private calibrateN = 0;

  constructor(private ctx: AudioContext) {}

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device does not allow microphone access.');
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.maxRms = 0;
    this.stream.getAudioTracks().forEach((t) => {
      t.onended = () => this.stop();
    });
    await this.ctx.resume();
    this.src = this.ctx.createMediaStreamSource(this.stream);
    // wind noise lives in the low-mid band; drop rumble and handling thumps
    this.hp = this.ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.value = 140;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.src.connect(this.hp);
    this.hp.connect(this.analyser); // not connected to the speakers
    this.calibrateUntil = performance.now() + 900;
    this.calibrating = true;
    this.calibrateSum = 0;
    this.calibrateN = 0;
    this.timer = window.setInterval(() => this.tick(), 20);
  }

  private tick(): void {
    const a = this.analyser;
    if (!a) return;
    a.getFloatTimeDomainData(this.data);
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) sum += this.data[i] * this.data[i];
    const rms = Math.sqrt(sum / this.data.length);
    const now = performance.now();
    this.maxRms = Math.max(this.maxRms, rms);

    if (this.calibrating) {
      this.calibrateSum += rms;
      this.calibrateN++;
      if (now >= this.calibrateUntil) {
        this.calibrating = false;
        this.readyAt = now;
        this.floor = clamp((this.calibrateSum / Math.max(1, this.calibrateN)) * 1.4, 0.003, 0.05);
      }
      this.level = 0;
      return;
    }

    // slow floor tracking so a changing room does not leave the gate stuck open
    if (rms < this.floor) this.floor = this.floor * 0.97 + rms * 0.03;
    const raw = clamp(((rms - this.floor * 1.25) / 0.06) * this.sensitivity, 0, 1);
    const k = raw > this.level ? 0.5 : 0.12; // fast attack, gentler release
    this.level += (raw - this.level) * k;
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.src?.disconnect();
    this.hp?.disconnect();
    this.analyser?.disconnect();
    this.stream = null;
    this.src = null;
    this.hp = null;
    this.analyser = null;
    this.level = 0;
  }
}
