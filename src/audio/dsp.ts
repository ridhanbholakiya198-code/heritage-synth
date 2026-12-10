export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** White or pink (Paul Kellet) noise buffer, mono. */
export function createNoiseBuffer(
  ctx: BaseAudioContext,
  seconds: number,
  type: 'white' | 'pink' = 'white',
): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  if (type === 'white') {
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buf;
}

/** Synthetic stereo room impulse response (exponentially decaying, progressively darker noise). */
export function createImpulseResponse(ctx: BaseAudioContext, seconds: number, decayPower = 2.6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const pre = Math.floor(ctx.sampleRate * 0.012);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / (len - pre);
      const n = Math.random() * 2 - 1;
      lp += (n - lp) * (0.25 + 0.7 * (1 - t));
      d[i] = lp * Math.pow(1 - t, decayPower) * 1.8;
    }
  }
  return buf;
}

/** Soft-clipping curve that emulates sitar/veena jawari buzz. amount: 0 (clean) – 1 (buzzy). */
export function makeBuzzCurve(amount: number) {
  const n = 512;
  const curve = new Float32Array(n);
  const a = clamp(amount, 0, 1);
  if (a < 0.02) {
    for (let i = 0; i < n; i++) curve[i] = (i / (n - 1)) * 2 - 1;
    return curve;
  }
  const k = 1 + 2.2 * a;
  const bias = 0.12 * a;
  const norm = Math.tanh(k + bias);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = (Math.tanh(k * x + bias) - Math.tanh(bias)) / norm;
  }
  return curve;
}
