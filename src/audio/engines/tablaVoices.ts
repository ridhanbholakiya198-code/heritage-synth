import { clamp } from '../dsp';

/** Everything a strike needs to schedule itself on the audio graph. */
export interface StrikeEnv {
  ctx: AudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  /** Start time (AudioContext seconds). */
  time: number;
  /** Fundamental of the struck head (Hz). */
  freq: number;
  /** 0 – 1 */
  velocity: number;
  /** Ring-time multiplier (sustain toggle, instrument decay). */
  ring: number;
  /** Touch position inside the zone, 0 – 1. */
  nx: number;
  ny: number;
}

export interface PartialSpec {
  ratio: number;
  gain: number;
  /** Seconds until the partial has decayed by ~60 dB. */
  decay: number;
}

interface PartialStrikeOptions {
  partials: PartialSpec[];
  gain: number;
  /** Starting pitch as a ratio of the target pitch (e.g. 1.25 = starts a major third higher). */
  pitchStart?: number;
  /** Seconds the pitch envelope takes to settle. */
  pitchTime?: number;
  wave?: OscillatorType;
}

/** A bank of exponentially decaying sine partials with a shared pitch-drop envelope. */
export function partialStrike(env: StrikeEnv, o: PartialStrikeOptions): void {
  const { ctx, out, time, freq } = env;
  const nyquist = ctx.sampleRate * 0.45;
  for (const p of o.partials) {
    const f = freq * p.ratio;
    if (f > nyquist) continue;
    const osc = ctx.createOscillator();
    osc.type = o.wave ?? 'sine';
    const start = o.pitchStart && o.pitchStart !== 1 ? f * o.pitchStart : f;
    osc.frequency.setValueAtTime(start, time);
    if (start !== f) osc.frequency.exponentialRampToValueAtTime(f, time + (o.pitchTime ?? 0.03));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(o.gain * p.gain, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + p.decay);
    osc.connect(g);
    g.connect(out);
    osc.start(time);
    osc.stop(time + p.decay + 0.05);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }
}

interface NoiseBurstOptions {
  gain: number;
  freq: number;
  q: number;
  dur: number;
  type?: BiquadFilterType;
}

/** Filtered noise transient (finger slap, palm thump, stick click). */
export function noiseBurst(env: StrikeEnv, o: NoiseBurstOptions): void {
  const { ctx, out, time, noise } = env;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.value = o.freq;
  f.Q.value = o.q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(o.gain, time + 0.0015);
  g.gain.exponentialRampToValueAtTime(0.0001, time + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(out);
  const offset = Math.random() * Math.max(0.01, noise.duration - o.dur - 0.05);
  src.start(time, offset, o.dur + 0.05);
  src.onended = () => {
    src.disconnect();
    f.disconnect();
    g.disconnect();
  };
}

/* ───────────────────────── Dayan (treble drum) ───────────────────────── */

/** Na / Ta — open, resonant stroke. Harmonic partials 1:2:3:4 give tabla's tuned, singing ring. */
export function dayanOpen(e: StrikeEnv): void {
  const v = e.velocity;
  partialStrike(e, {
    gain: 0.75 * v,
    pitchStart: 1.045,
    pitchTime: 0.03,
    partials: [
      { ratio: 1, gain: 1, decay: 0.95 * e.ring },
      { ratio: 2, gain: 0.45, decay: 0.6 * e.ring },
      { ratio: 3, gain: 0.30, decay: 0.44 * e.ring },
      { ratio: 4, gain: 0.18, decay: 0.30 * e.ring },
      { ratio: 5.15, gain: 0.14, decay: 0.22 * e.ring },
      { ratio: 6.3, gain: 0.09, decay: 0.16 * e.ring },
    ],
  });
  noiseBurst(e, { gain: 0.42 * v, freq: 3800, q: 1.0, dur: 0.038 });
}

/** Tin — bright rim stroke with a longer, glassier ring. */
export function dayanRim(e: StrikeEnv): void {
  const v = e.velocity;
  partialStrike(e, {
    gain: 0.65 * v,
    pitchStart: 1.02,
    pitchTime: 0.015,
    partials: [
      { ratio: 1, gain: 1, decay: 1.25 * e.ring },
      { ratio: 2, gain: 0.7, decay: 0.9 * e.ring },
      { ratio: 3, gain: 0.5, decay: 0.65 * e.ring },
      { ratio: 5, gain: 0.25, decay: 0.4 * e.ring },
    ],
  });
  noiseBurst(e, { gain: 0.34 * v, freq: 4800, q: 1.1, dur: 0.028 });
}

/** Ti / Ta (damped) — centre (syahi) stroke, fingers stay on the skin so it stops quickly. */
export function dayanDamp(e: StrikeEnv): void {
  const v = e.velocity;
  partialStrike(e, {
    gain: 0.7 * v,
    pitchStart: 1.06,
    pitchTime: 0.012,
    partials: [
      { ratio: 1, gain: 1, decay: 0.14 * Math.min(e.ring, 1.5) },
      { ratio: 2, gain: 0.5, decay: 0.09 },
    ],
  });
  noiseBurst(e, { gain: 0.3 * v, freq: 2400, q: 0.7, dur: 0.03 });
}

/* ───────────────────────── Bayan (bass drum) ───────────────────────── */

/**
 * Ge — open bass stroke. The heel of the palm presses the skin to bend the pitch upward
 * (the famous tabla "gamak"). Pressure comes from the vertical touch position in the zone.
 */
export function bayanOpen(e: StrikeEnv, bassFreq: number): void {
  const v = e.velocity;
  const f0 = clamp(bassFreq, 50, 220);
  const pressure = clamp(e.ny, 0, 1);
  const startF = f0 * 0.92;
  const endF = f0 * (1 + 0.9 * pressure);
  const glideTime = 0.5 + 0.2 * e.ring;
  const decay = 0.75 * e.ring;

  const mk = (ratio: number, gain: number, dec: number) => {
    const osc = e.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF * ratio, e.time);
    osc.frequency.exponentialRampToValueAtTime(endF * ratio, e.time + glideTime);
    const g = e.ctx.createGain();
    g.gain.setValueAtTime(0.0001, e.time);
    g.gain.linearRampToValueAtTime(gain * v, e.time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, e.time + dec);
    osc.connect(g);
    g.connect(e.out);
    osc.start(e.time);
    osc.stop(e.time + dec + 0.05);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  };
  mk(1, 0.95, decay);
  mk(1.6, 0.3, decay * 0.45);
  mk(2.3, 0.14, decay * 0.25);
  noiseBurst(e, { gain: 0.34 * v, freq: 320, q: 0.6, dur: 0.06, type: 'lowpass' });
  noiseBurst(e, { gain: 0.1 * v, freq: 1800, q: 0.8, dur: 0.015 });
}

/** Ka / Ke — flat, dry slap on the bass drum (no ring). */
export function bayanSlap(e: StrikeEnv, bassFreq: number): void {
  const v = e.velocity;
  partialStrike(e, {
    gain: 0.4 * v,
    pitchStart: 1.1,
    pitchTime: 0.01,
    partials: [{ ratio: 2.2, gain: 1, decay: 0.07 }],
    wave: 'triangle',
    // pitched by the caller through `e.freq`; the bass fundamental only shifts the slap body
  });
  void bassFreq;
  noiseBurst(e, { gain: 0.5 * v, freq: 2400, q: 0.7, dur: 0.07 });
  noiseBurst(e, { gain: 0.18 * v, freq: 900, q: 0.8, dur: 0.05 });
}
