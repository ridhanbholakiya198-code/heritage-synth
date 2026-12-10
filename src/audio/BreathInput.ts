import { clamp } from './dsp';

/**
 * Microphone breath sensor. Measures how hard you blow or voice into the mic and exposes a smooth
 * 0-1 level. Includes Android WebView fallback if constrained audio or float time-domain fails.
 */
export class BreathInput {
  level = 0;
  sensitivity = 1.6;
  calibrating = false;
  maxRms = 0;
  readyAt = 0;

  private stream: MediaStream | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private hp: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private data = new Float32Array(1024);
  private byteData = new Uint8Array(1024);
  private useByteFallback = false;
  private zeroTicks = 0;
  private timer: number | null = null;
  private floor = 0.0025;
  private calibrateUntil = 0;
  private calibrateSum = 0;
  private calibrateN = 0;

  constructor(private ctx: AudioContext) {}

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device does not allow microphone access.');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    this.maxRms = 0;
    this.useByteFallback = false;
    this.zeroTicks = 0;
    this.stream.getAudioTracks().forEach((t) => {
      t.onended = () => this.stop();
    });
    await this.ctx.resume();
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.hp = this.ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.value = 70;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.src.connect(this.hp);
    this.hp.connect(this.analyser);
    this.calibrateUntil = performance.now() + 700;
    this.calibrating = true;
    this.calibrateSum = 0;
    this.calibrateN = 0;
    this.timer = window.setInterval(() => this.tick(), 20);
  }

  private readRms(): number {
    const a = this.analyser;
    if (!a) return 0;
    if (!this.useByteFallback && typeof a.getFloatTimeDomainData === 'function') {
      a.getFloatTimeDomainData(this.data);
      let sum = 0;
      for (let i = 0; i < this.data.length; i++) sum += this.data[i] * this.data[i];
      const rms = Math.sqrt(sum / this.data.length);
      if (rms > 1e-6) return rms;
      this.zeroTicks++;
      if (this.zeroTicks > 12) this.useByteFallback = true;
    }
    a.getByteTimeDomainData(this.byteData);
    let sum = 0;
    for (let i = 0; i < this.byteData.length; i++) {
      const v = (this.byteData[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / this.byteData.length);
  }

  private tick(): void {
    if (!this.analyser) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const rms = this.readRms();
    const now = performance.now();
    this.maxRms = Math.max(this.maxRms, rms);

    if (this.calibrating) {
      this.calibrateSum += rms;
      this.calibrateN++;
      if (now >= this.calibrateUntil) {
        this.calibrating = false;
        this.readyAt = now;
        this.floor = clamp((this.calibrateSum / Math.max(1, this.calibrateN)) * 1.25, 0.0015, 0.025);
      }
      this.level = 0;
      return;
    }

    if (rms < this.floor) this.floor = this.floor * 0.97 + rms * 0.03;
    const raw = clamp(((rms - this.floor * 1.18) / 0.028) * this.sensitivity, 0, 1);
    const k = raw > this.level ? 0.55 : 0.14;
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
