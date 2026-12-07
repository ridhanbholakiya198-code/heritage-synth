export type MicStatus = 'off' | 'calibrating' | 'ready' | 'error';

export interface MicBlowOptions {
  onLevel: (level: number) => void;
  onStatus: (status: MicStatus, message?: string) => void;
}

/**
 * Captures raw microphone input (echoCancellation/noiseSuppression disabled so Android does not
 * filter out breath as noise), calibrates the ambient noise floor for 450ms, and emits 0..1 blow level.
 */
export class MicBlowController {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private raf = 0;
  private stopped = false;

  async start(opts: MicBlowOptions): Promise<void> {
    this.stopped = false;
    opts.onStatus('calibrating', 'Stay quiet, calibrating mic…');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch {
      opts.onStatus('error', 'Microphone permission denied or unavailable.');
      return;
    }

    if (this.stopped) {
      this.stop();
      return;
    }

    const AC: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);

    const buf = new Float32Array(analyser.fftSize);
    const startAt = performance.now();
    let calSum = 0;
    let calCount = 0;
    let noiseFloor = 0.015;
    let calibrated = false;
    let smooth = 0;

    const loop = () => {
      if (this.stopped) return;
      analyser.getFloatTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
      const rms = Math.sqrt(sumSq / buf.length);

      const elapsed = performance.now() - startAt;
      if (!calibrated) {
        calSum += rms;
        calCount++;
        if (elapsed >= 450) {
          noiseFloor = Math.max(0.012, (calSum / Math.max(1, calCount)) * 2.4);
          calibrated = true;
          opts.onStatus('ready');
        }
      } else {
        const raw = rms > noiseFloor ? Math.min(1, (rms - noiseFloor) / 0.14) : 0;
        smooth = smooth * 0.72 + raw * 0.28;
        opts.onLevel(smooth < 0.04 ? 0 : smooth);
      }

      this.raf = window.requestAnimationFrame(loop);
    };
    this.raf = window.requestAnimationFrame(loop);
  }

  stop(): void {
    this.stopped = true;
    if (this.raf) {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
