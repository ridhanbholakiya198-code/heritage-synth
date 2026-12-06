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
 * Renders a plucked string with extended Karplus-Strong synthesis into an AudioBuffer.
 *
 *  - a circular delay line whose length sets the pitch
 *  - a two-tap lowpass loop filter (brightness) → natural high-frequency damping
 *  - a first-order all-pass for fractional-delay tuning (accurate pitch at any frequency)
 *  - a comb-filtered noise burst as excitation (pluck position)
 *  - a per-period loop gain derived from the requested T60
 *
 * Rendering offline into a buffer (instead of a ScriptProcessor / AudioWorklet) keeps the audio
 * thread free, works in every Android WebView, and makes retriggering extremely cheap via caching.
 */
export function renderKarplusStrong(ctx: BaseAudioContext, o: KarplusStrongOptions): AudioBuffer {
  const sr = ctx.sampleRate;
  const freq = clamp(o.frequency, 30, sr * 0.2);
  const total = Math.max(64, Math.floor(o.seconds * sr));
  const buffer = ctx.createBuffer(1, total, sr);
  const out = buffer.getChannelData(0);

  const period = sr / freq;
  const blend = 0.5 + 0.49 * clamp(o.brightness, 0, 1); // 0.5 (average) … 0.99 (almost no filtering)
  const lpDelay = 1 - blend; // group delay of the loop filter in samples
  const target = period - lpDelay;
  const L = Math.max(2, Math.floor(target - 0.5));
  const d = target - L; // 0.5 … 1.5 samples handled by the all-pass
  const C = (1 - d) / (1 + d);
  const loopGain = Math.min(0.99995, Math.pow(10, -3 / (freq * Math.max(0.2, o.t60))));

  // --- excitation --------------------------------------------------------------------------
  const delay = new Float32Array(L);
  const smooth = 0.15 + 0.8 * (1 - clamp(o.richness, 0, 1)); // 0.15 (bright) … 0.95 (dull)
  let lp = 0;
  for (let i = 0; i < L; i++) {
    const n = Math.random() * 2 - 1;
    lp = lp * smooth + n * (1 - smooth);
    delay[i] = lp;
  }
  // pluck-position comb filter
  const k = Math.max(1, Math.round(clamp(o.pluckPosition, 0.05, 0.5) * L));
  const comb = new Float32Array(L);
  for (let i = 0; i < L; i++) comb[i] = delay[i] - delay[(i - k + L) % L];
  // remove DC, normalise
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
  let prev = 0;
  let apX = 0;
  let apY = 0;
  for (let n = 0; n < total; n++) {
    const y = delay[idx];
    out[n] = y;
    const f = (blend * y + (1 - blend) * prev) * loopGain;
    prev = y;
    const ap = C * f + apX - C * apY;
    apX = f;
    apY = ap;
    delay[idx] = ap;
    if (++idx >= L) idx = 0;
  }

  // --- fades (click-free start / end) and level --------------------------------------------
  const fadeIn = Math.min(total, Math.floor(sr * 0.0008));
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
