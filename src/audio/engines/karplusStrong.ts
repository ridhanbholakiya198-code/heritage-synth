import { clamp } from '../dsp';

export interface KarplusStrongOptions {
  /** Fundamental in Hz. */
  frequency: number;
  /** Length of the rendered buffer in seconds. */
  seconds: number;
  /** Time (s) for the string to decay by 60 dB. */
  t60: number;
  /** 0 – 1: how little the loop filter darkens the tone each period. */
  brightness: number;
  /** 0 – 0.5: relative pluck position along the string (comb filter on the excitation). */
  pluckPosition: number;
  /** 0 – 1: spectral richness of the initial excitation. */
  richness: number;
}

/**
 * Renders a warm, acoustic plucked string with extended Karplus-Strong synthesis.
 * Uses a low-passed warm excitation and a zero-phase 3-tap loop damper so upper
 * harmonics (>1.5 kHz) decay naturally like real wood/gourd strings rather than
 * ringing like a metallic harpsichord.
 */
export function renderKarplusStrong(ctx: BaseAudioContext, o: KarplusStrongOptions): AudioBuffer {
  const sr = ctx.sampleRate;
  const freq = clamp(o.frequency, 30, sr * 0.2);
  const total = Math.max(64, Math.floor(o.seconds * sr));
  const buffer = ctx.createBuffer(1, total, sr);
  const out = buffer.getChannelData(0);

  const period = sr / freq;
  const L = Math.max(4, Math.floor(period - 0.5));
  const d = period - L; // fractional delay handled by first-order all-pass
  const C = (1 - d) / (1 + d);
  const loopGain = Math.min(0.99994, Math.pow(10, -3 / (freq * Math.max(0.2, o.t60))));
  // Zero-phase 3-tap [0.25, 0.5, 0.25] damping amount: higher = warmer/darker sustain
  const damp = clamp(0.82 - 0.58 * clamp(o.brightness, 0, 1), 0.15, 0.88);

  // --- warm excitation (softly low-passed noise + gentle pluck-position comb) ---------------
  const delay = new Float32Array(L);
  const smooth = clamp(0.45 + 0.45 * (1 - clamp(o.richness, 0, 1)), 0.35, 0.92);
  let lp = 0;
  for (let i = 0; i < L * 2; i++) {
    const n = Math.random() * 2 - 1;
    lp = lp * smooth + n * (1 - smooth);
    if (i >= L) delay[i - L] = lp;
  }
  const k = Math.max(1, Math.round(clamp(o.pluckPosition, 0.08, 0.5) * L));
  const comb = new Float32Array(L);
  for (let i = 0; i < L; i++) {
    const cVal = delay[i] - delay[(i - k + L) % L];
    // Blend 45% comb + 55% warm fundamental so low-mid body isn't hollowed out
    comb[i] = 0.45 * cVal + 0.55 * delay[i];
  }
  let mean = 0;
  for (let i = 0; i < L; i++) mean += comb[i];
  mean /= L;
  let peak = 1e-6;
  for (let i = 0; i < L; i++) {
    comb[i] -= mean;
    peak = Math.max(peak, Math.abs(comb[i]));
  }
  for (let i = 0; i < L; i++) delay[i] = comb[i] / peak;

  // --- main loop ---------------------------------------------------------------------------
  let idx = 0;
  let prev = delay[L - 1];
  let apX = 0;
  let apY = 0;
  for (let n = 0; n < total; n++) {
    const y = delay[idx];
    const next = delay[idx + 1 < L ? idx + 1 : 0];
    out[n] = y;
    const lp3 = 0.25 * prev + 0.5 * y + 0.25 * next;
    const f = (y * (1 - damp) + lp3 * damp) * loopGain;
    prev = y;
    const ap = C * f + apX - C * apY;
    apX = f;
    apY = ap;
    delay[idx] = ap;
    if (++idx >= L) idx = 0;
  }

  // --- soft pluck attack (3ms) + click-free tail -------------------------------------------
  const fadeIn = Math.min(total, Math.floor(sr * 0.0055));
  const fadeOut = Math.min(total, Math.floor(sr * 0.08));
  for (let i = 0; i < total; i++) {
    let g = 0.9;
    if (i < fadeIn) g *= i / fadeIn;
    const rem = total - 1 - i;
    if (rem < fadeOut) g *= rem / fadeOut;
    out[i] *= g;
  }
  return buffer;
}
