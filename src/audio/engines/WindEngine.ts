import type { AcousticParams } from '../../types';
import { clamp, createNoiseBuffer } from '../dsp';
import type { InstrumentEngine, PlayContext, Voice, VoiceUpdate } from '../engineTypes';

/**
 * Wind & aerophone engine (Bansuri, Flute, Shehnai, Harmonium…).
 * Band-limited harmonic wave (richness-controlled spectrum) + warm triangle, blended with
 * band-passed pink "breath" noise, a chiff transient, a breath-attack envelope,
 * delayed vibrato and smooth pitch bending when sliding across holes.
 */
export class WindEngine implements InstrumentEngine {
  readonly continuous = true;
  readonly strum = false;

  private params: AcousticParams | null = null;
  private wave: PeriodicWave | null = null;
  private breath: AudioBuffer;
  private chiff: AudioBuffer;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.breath = createNoiseBuffer(ctx, 2, 'pink');
    this.chiff = createNoiseBuffer(ctx, 0.2, 'white');
  }

  configure(params: AcousticParams): void {
    this.params = params;
    const rich = clamp(params.harmonicRichness, 0, 1);
    const n = 6 + Math.round(rich * 18);
    const slope = 2.6 - 1.7 * rich;
    const real = new Array<number>(n + 1).fill(0);
    const imag = new Array<number>(n + 1).fill(0);
    for (let k = 1; k <= n; k++) {
      let a = 1 / Math.pow(k, slope);
      // reed-like (clarinet / shehnai) odd-harmonic emphasis for rich spectra
      if (rich > 0.6 && k % 2 === 0) a *= 0.55;
      imag[k] = a;
    }
    this.wave = this.ctx.createPeriodicWave(real, imag);
  }

  start(c: PlayContext): Voice {
    const ctx = this.ctx;
    const p = this.params!;
    const now = ctx.currentTime;
    const rich = clamp(p.harmonicRichness, 0, 1);
    const pressureOf = (ny: number) => 0.75 + 0.35 * (1 - clamp(ny, 0, 1));
    let pressure = pressureOf(c.ny);

    // tonal core ----------------------------------------------------------------------------------
    const tone = ctx.createGain();
    tone.gain.value = 0.34;
    const oscMain = ctx.createOscillator();
    oscMain.setPeriodicWave(this.wave!);
    oscMain.frequency.value = c.freq;
    const oscWarm = ctx.createOscillator();
    oscWarm.type = 'triangle';
    oscWarm.frequency.value = c.freq;
    const warmGain = ctx.createGain();
    warmGain.gain.value = 0.35;
    oscMain.connect(tone);
    oscWarm.connect(warmGain);
    warmGain.connect(tone);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = clamp(1500 + p.brightness * 7500, 600, 14000);
    lp.Q.value = 0.7;
    tone.connect(lp);

    // body resonance (tube) -----------------------------------------------------------------------
    const res = ctx.createBiquadFilter();
    res.type = 'peaking';
    res.frequency.value = clamp(c.freq * 2, 300, 4000);
    res.gain.value = 2 + clamp(p.resonanceQ, 0.5, 12) * 0.5;
    res.Q.value = 1.2;
    lp.connect(res);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.5 * pressure * (0.6 + 0.4 * c.velocity), now + 0.09);
    res.connect(env);

    // breath turbulence ---------------------------------------------------------------------------
    const breathSrc = ctx.createBufferSource();
    breathSrc.buffer = this.breath;
    breathSrc.loop = true;
    const bbp = ctx.createBiquadFilter();
    bbp.type = 'bandpass';
    bbp.frequency.value = clamp(c.freq * 2.2, 500, 6500);
    bbp.Q.value = 1.1;
    const bg = ctx.createGain();
    bg.gain.value = (0.16 - 0.08 * rich) * pressure;
    breathSrc.connect(bbp);
    bbp.connect(bg);
    bg.connect(env);

    // chiff: tiny noise burst at the attack ------------------------------------------------------
    const chiffSrc = ctx.createBufferSource();
    chiffSrc.buffer = this.chiff;
    const cbp = ctx.createBiquadFilter();
    cbp.type = 'bandpass';
    cbp.frequency.value = clamp(c.freq * 3, 800, 7000);
    cbp.Q.value = 0.9;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.16 * c.velocity, now + 0.008);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    chiffSrc.connect(cbp);
    cbp.connect(cg);
    cg.connect(this.out);

    // vibrato -----------------------------------------------------------------------------------
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.0;
    const vib = ctx.createGain();
    const depth = clamp(p.vibratoDepth || 8, 0, 30);
    vib.gain.setValueAtTime(0, now);
    vib.gain.linearRampToValueAtTime(0, now + 0.5);
    vib.gain.linearRampToValueAtTime(depth, now + 1.2);
    lfo.connect(vib);
    vib.connect(oscMain.detune);
    vib.connect(oscWarm.detune);

    env.connect(this.out);

    oscMain.start(now);
    oscWarm.start(now);
    breathSrc.start(now);
    chiffSrc.start(now);
    lfo.start(now);

    let released = false;
    const glide = clamp(p.glide || 0.07, 0.02, 0.4);

    return {
      update: (u: VoiceUpdate) => {
        if (released) return;
        const t = ctx.currentTime;
        if (u.freq && u.freq > 0) {
          oscMain.frequency.setTargetAtTime(u.freq, t, glide / 3);
          oscWarm.frequency.setTargetAtTime(u.freq, t, glide / 3);
          bbp.frequency.setTargetAtTime(clamp(u.freq * 2.2, 500, 6500), t, glide / 3);
          res.frequency.setTargetAtTime(clamp(u.freq * 2, 300, 4000), t, glide / 3);
        }
        if (u.ny !== undefined) {
          pressure = pressureOf(u.ny);
          env.gain.setTargetAtTime(0.5 * pressure * (0.6 + 0.4 * c.velocity), t, 0.06);
          bg.gain.setTargetAtTime((0.16 - 0.08 * rich) * pressure, t, 0.06);
        }
      },
      release: () => {
        if (released) return;
        released = true;
        const t = ctx.currentTime;
        const tc = c.sustain ? 0.3 : 0.09;
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(env.gain.value, 0.0001), t);
        env.gain.setTargetAtTime(0, t, tc);
        const stopAt = t + tc * 8 + 0.05;
        oscMain.stop(stopAt);
        oscWarm.stop(stopAt);
        breathSrc.stop(stopAt);
        lfo.stop(stopAt);
        oscMain.onended = () => {
          [oscMain, oscWarm, breathSrc, chiffSrc, lfo, tone, warmGain, lp, res, env, bbp, bg, cbp, cg, vib].forEach(
            (n) => {
              try {
                n.disconnect();
              } catch {
                /* already disconnected */
              }
            },
          );
        };
      },
    };
  }
}
