import { resolveVoice, type ResolvedVoice } from '../../data/voice';
import type { AcousticParams } from '../../types';
import { clamp, createNoiseBuffer } from '../dsp';
import type { InstrumentEngine, PlayContext, Voice, VoiceUpdate } from '../engineTypes';

/** Fallback body resonances when Gemini gives none (dB gain). */
const DEFAULT_BODY = [
  { f: 390, q: 3.2, g: 7 },
  { f: 980, q: 4.5, g: 8 },
  { f: 1650, q: 3.0, g: 3 },
];

/**
 * Bowed string engine (sarangi, violin, ravanahatha, erhu, esraj…).
 * Helmholtz-style sawtooth with a slow stick-slip pitch jitter, bow-scratch onset, rosin/friction noise
 * whose strength is a voice parameter, instrument body resonances from Gemini, and quiet sympathetic strings.
 */
export class BowedStringEngine implements InstrumentEngine {
  readonly continuous = true;
  readonly strum = false;

  private params: AcousticParams | null = null;
  private v: ResolvedVoice = resolveVoice({} as AcousticParams, 'bowed_string');
  private noise: AudioBuffer;
  private slow: AudioBuffer;
  private wave: PeriodicWave;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.noise = createNoiseBuffer(ctx, 2, 'pink');
    this.slow = createNoiseBuffer(ctx, 3, 'pink');
    const real = new Array<number>(40).fill(0);
    const imag = new Array<number>(40).fill(0);
    for (let k = 1; k < 40; k++) imag[k] = 1 / Math.pow(k, 1.12);
    this.wave = ctx.createPeriodicWave(real, imag);
  }

  configure(params: AcousticParams): void {
    this.params = params;
    this.v = resolveVoice(params, 'bowed_string');
  }

  start(c: PlayContext): Voice {
    const ctx = this.ctx;
    const p = this.params!;
    const v = this.v;
    const now = ctx.currentTime;
    const q = clamp(p.resonanceQ, 0.5, 12);
    const rich = clamp(p.harmonicRichness, 0, 1);

    const cutoffFor = (pressure: number) =>
      clamp((1100 + clamp(p.brightness, 0, 1) * 6500) * (0.55 + 0.75 * pressure), 400, 14000);
    const levelFor = (pressure: number) => (0.2 + 0.3 * pressure) * (0.55 + 0.45 * c.velocity);
    let pressure = clamp(1 - c.ny, 0, 1);

    // string: one warm sawtooth-like wave, a second copy a few cents away for the ensemble of strings
    const mix = ctx.createGain();
    mix.gain.value = 0.34;
    const oscs: OscillatorNode[] = [];
    const addOsc = (detune: number, gain: number) => {
      const o = ctx.createOscillator();
      o.setPeriodicWave(this.wave);
      o.frequency.value = c.freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(mix);
      oscs.push(o);
    };
    addOsc(0, 1);
    // Single bowed gut string (no detuned 2nd sawtooth chorus that sounds like harmonium/synth)

    // stick-slip: the pitch wanders slightly, more when the bow is rasping
    const wander = ctx.createBufferSource();
    wander.buffer = this.slow;
    wander.loop = true;
    const wlp = ctx.createBiquadFilter();
    wlp.type = 'lowpass';
    wlp.frequency.value = 22;
    const wgain = ctx.createGain();
    wgain.gain.value = 260 * (0.2 + v.friction);
    wander.connect(wlp);
    wlp.connect(wgain);
    for (const o of oscs) wgain.connect(o.detune);

    // body resonances
    const body = v.body.length ? v.body : DEFAULT_BODY.map((b) => ({ ...b, f: b.f * (0.8 + 0.4 * rich) }));
    let node: AudioNode = mix;
    for (const b of body) {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = b.f;
      f.gain.value = b.g;
      f.Q.value = clamp(b.q * (0.5 + q / 8), 0.5, 10);
      node.connect(f);
      node = f;
    }
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoffFor(pressure);
    lp.Q.value = 0.8;
    node.connect(lp);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(levelFor(pressure), now + Math.max(0.04, v.attack) + 0.06 * (1 - c.velocity));
    lp.connect(env);

    // rosin / horsehair noise, plus the scratch when the bow first bites
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noise;
    noiseSrc.loop = true;
    const nbp = ctx.createBiquadFilter();
    nbp.type = 'bandpass';
    nbp.frequency.value = clamp(c.freq * 3.5, 1100, 3800);
    nbp.Q.value = 1.1;
    const ng = ctx.createGain();
    const steady = 0.05 + 0.28 * Math.max(0.55, v.friction);
    ng.gain.setValueAtTime(steady + 0.36 * Math.max(0.55, v.friction), now);
    ng.gain.exponentialRampToValueAtTime(Math.max(0.001, steady), now + 0.12);
    noiseSrc.connect(nbp);
    nbp.connect(ng);
    ng.connect(env);

    // sympathetic strings shimmering in the background
    const extra: AudioNode[] = [];
    const sym = clamp(p.sympathetic, 0, 1);
    if (sym > 0.05) {
      for (const [mult, cents] of [[2, 5], [1.5, -4], [3, 7]] as const) {
        const so = ctx.createOscillator();
        so.type = 'sine';
        so.frequency.value = c.freq * mult;
        so.detune.value = cents;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, now);
        sg.gain.linearRampToValueAtTime(0.045 * sym, now + 0.6);
        so.connect(sg);
        sg.connect(env);
        so.start(now);
        extra.push(so, sg);
      }
    }

    // vibrato (delayed onset) and gamaka-style shake
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.3 + 0.8 * v.gamaka;
    const vib = ctx.createGain();
    const depth = clamp((p.vibratoDepth || 12) + 25 * v.gamaka, 0, 60);
    vib.gain.setValueAtTime(0, now);
    vib.gain.linearRampToValueAtTime(0, now + 0.35);
    vib.gain.linearRampToValueAtTime(depth, now + 0.95);
    lfo.connect(vib);
    for (const o of oscs) vib.connect(o.detune);

    // Horsehair stick-slip bow roughness (breaks sterile synth-pad smoothness)
    const bowMod = ctx.createBufferSource();
    bowMod.buffer = this.slow;
    bowMod.loop = true;
    const bowBp = ctx.createBiquadFilter();
    bowBp.type = 'bandpass';
    bowBp.frequency.value = 26;
    bowBp.Q.value = 1.2;
    const bowModGain = ctx.createGain();
    bowModGain.gain.value = 0.14 + 0.18 * Math.max(0.4, v.friction);
    bowMod.connect(bowBp);
    bowBp.connect(bowModGain);
    bowModGain.connect(mix.gain);
    bowMod.start(now);

    env.connect(this.out);
    for (const o of oscs) o.start(now);
    noiseSrc.start(now);
    wander.start(now);
    lfo.start(now);

    let released = false;
    const glide = clamp(p.glide || 0.08, 0.02, 0.4);

    return {
      update: (u: VoiceUpdate) => {
        if (released) return;
        const t = ctx.currentTime;
        if (u.freq && u.freq > 0) {
          for (const o of oscs) o.frequency.setTargetAtTime(u.freq, t, glide / 3);
          nbp.frequency.setTargetAtTime(clamp(u.freq * 4, 1200, 5000), t, glide / 3);
        }
        if (u.ny !== undefined) {
          pressure = clamp(1 - u.ny, 0, 1);
          lp.frequency.setTargetAtTime(cutoffFor(pressure), t, 0.05);
          env.gain.setTargetAtTime(levelFor(pressure), t, 0.06);
        }
      },
      release: () => {
        if (released) return;
        released = true;
        const t = ctx.currentTime;
        const tc = c.sustain ? 0.22 : 0.07;
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(env.gain.value, 0.0001), t);
        env.gain.setTargetAtTime(0, t, tc);
        const stopAt = t + tc * 8 + 0.05;
        for (const o of oscs) o.stop(stopAt);
        noiseSrc.stop(stopAt);
        wander.stop(stopAt);
        lfo.stop(stopAt);
        bowMod.stop(stopAt);
        extra.forEach((n) => {
          if (n instanceof OscillatorNode) n.stop(stopAt);
        });
        oscs[0].onended = () => {
          [...oscs, noiseSrc, wander, wlp, wgain, bowMod, bowBp, bowModGain, lfo, mix, lp, env, ng, nbp, vib, ...extra].forEach((n) => {
            try {
              n.disconnect();
            } catch {
              /* already disconnected */
            }
          });
        };
      },
    };
  }
}
