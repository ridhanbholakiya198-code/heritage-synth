import type { AcousticParams } from '../../types';
import { clamp, createNoiseBuffer } from '../dsp';
import type { InstrumentEngine, PlayContext, Voice, VoiceUpdate } from '../engineTypes';

/**
 * Bowed string engine (Sarangi, Violin, Erhu, Esraj…).
 * Detuned sawtooth + triangle oscillators → resonant body formants → pressure-controlled lowpass,
 * with rosin noise, delayed vibrato, bow-pressure envelope and meend (portamento) on drag.
 */
export class BowedStringEngine implements InstrumentEngine {
  readonly continuous = true;
  readonly strum = false;

  private params: AcousticParams | null = null;
  private noise: AudioBuffer;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.noise = createNoiseBuffer(ctx, 2, 'pink');
  }

  configure(params: AcousticParams): void {
    this.params = params;
  }

  start(c: PlayContext): Voice {
    const ctx = this.ctx;
    const p = this.params!;
    const now = ctx.currentTime;
    const q = clamp(p.resonanceQ, 0.5, 12);
    const rich = clamp(p.harmonicRichness, 0, 1);

    const cutoffFor = (pressure: number) =>
      clamp((1100 + clamp(p.brightness, 0, 1) * 6500) * (0.55 + 0.75 * pressure), 400, 14000);
    const levelFor = (pressure: number) => (0.2 + 0.3 * pressure) * (0.55 + 0.45 * c.velocity);

    let pressure = clamp(1 - c.ny, 0, 1);

    // sound sources ---------------------------------------------------------------------------
    const mix = ctx.createGain();
    mix.gain.value = 0.3;
    const oscs: OscillatorNode[] = [];
    const addOsc = (type: OscillatorType, detune: number, gain: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = c.freq;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gain;
      o.connect(g);
      g.connect(mix);
      oscs.push(o);
    };
    addOsc('sawtooth', 0, 1);
    addOsc('sawtooth', 7, 0.8);
    addOsc('triangle', -4, 0.7);

    // body formants -----------------------------------------------------------------------------
    const formantSpecs = [
      { f: 480, g: 7 },
      { f: 1250 * (0.8 + 0.4 * rich), g: 4 + 5 * rich },
      { f: 2650, g: 1 + 4 * rich },
    ];
    let node: AudioNode = mix;
    for (const s of formantSpecs) {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = s.f;
      f.gain.value = s.g;
      f.Q.value = clamp(q * 0.8, 0.5, 10);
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
    env.gain.exponentialRampToValueAtTime(levelFor(pressure), now + 0.07 + 0.08 * (1 - c.velocity));
    lp.connect(env);

    // rosin / bow noise -------------------------------------------------------------------------
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noise;
    noiseSrc.loop = true;
    const nbp = ctx.createBiquadFilter();
    nbp.type = 'bandpass';
    nbp.frequency.value = clamp(c.freq * 4, 1200, 5000);
    nbp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.value = 0.02 + 0.025 * rich;
    noiseSrc.connect(nbp);
    nbp.connect(ng);
    ng.connect(env);

    // vibrato (delayed onset) ---------------------------------------------------------------------
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.3;
    const vib = ctx.createGain();
    const depth = clamp(p.vibratoDepth || 12, 0, 40);
    vib.gain.setValueAtTime(0, now);
    vib.gain.linearRampToValueAtTime(0, now + 0.35);
    vib.gain.linearRampToValueAtTime(depth, now + 0.95);
    lfo.connect(vib);
    for (const o of oscs) vib.connect(o.detune);

    env.connect(this.out);

    for (const o of oscs) o.start(now);
    noiseSrc.start(now);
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
        lfo.stop(stopAt);
        oscs[0].onended = () => {
          [...oscs, noiseSrc, lfo, mix, lp, env, ng, nbp, vib].forEach((n) => {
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
