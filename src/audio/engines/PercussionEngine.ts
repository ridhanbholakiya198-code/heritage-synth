import type { AcousticParams, StrikeType } from '../../types';
import { clamp, createNoiseBuffer } from '../dsp';
import type { InstrumentEngine, PlayContext, Voice } from '../engineTypes';
import {
  bayanOpen,
  bayanSlap,
  dayanDamp,
  dayanOpen,
  dayanRim,
  noiseBurst,
  partialStrike,
  type PartialSpec,
  type StrikeEnv,
} from './tablaVoices';

/** Mode ratios of an ideal circular membrane (drum) – inharmonic, so it sounds "drum-like". */
const MEMBRANE: PartialSpec[] = [
  { ratio: 1, gain: 1, decay: 1 },
  { ratio: 1.59, gain: 0.6, decay: 0.7 },
  { ratio: 2.14, gain: 0.45, decay: 0.55 },
  { ratio: 2.3, gain: 0.35, decay: 0.5 },
  { ratio: 2.65, gain: 0.25, decay: 0.4 },
  { ratio: 2.92, gain: 0.2, decay: 0.35 },
];

/** Bell / ghatam / gong partials. */
const METALLIC: PartialSpec[] = [
  { ratio: 1, gain: 1, decay: 2 },
  { ratio: 2.76, gain: 0.6, decay: 1.4 },
  { ratio: 5.4, gain: 0.4, decay: 1.0 },
  { ratio: 8.93, gain: 0.25, decay: 0.6 },
  { ratio: 13.34, gain: 0.15, decay: 0.4 },
];

/**
 * Membrane & percussion engine (Tabla, Mridangam, Dholak, Taiko, Ghatam, bells…).
 * Pitch-dropping sine-partial banks + filtered-noise transients.
 * Radial touch sensitivity: centre = deep/full, rim = higher/shorter/brighter.
 */
export class PercussionEngine implements InstrumentEngine {
  readonly continuous = false;
  readonly strum = false;

  private params: AcousticParams | null = null;
  private noise: AudioBuffer;
  private dholAlt = 0;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.noise = createNoiseBuffer(ctx, 1.5, 'white');
  }

  configure(params: AcousticParams): void {
    this.params = params;
  }

  start(c: PlayContext): Voice {
    const ctx = this.ctx;
    const p = this.params!;
    const bus = ctx.createGain();
    bus.gain.value = p.soundModel === 'dhol' || p.soundModel === 'damaru' ? 1.6 : 0.9;
    bus.connect(this.out);
    // let the bus go once every tail has finished
    const busTimer = window.setTimeout(() => bus.disconnect(), 6000);

    const ring = clamp((p.decay || 1) * (c.sustain ? 1.8 : 1), 0.15, 6);
    const env: StrikeEnv = {
      ctx,
      out: bus,
      noise: this.noise,
      time: ctx.currentTime + 0.002,
      freq: c.freq,
      velocity: clamp(c.velocity, 0.2, 1),
      ring,
      nx: c.nx,
      ny: c.ny,
    };

    const strike: StrikeType =
      c.zone.strike ?? (p.percussionProfile === 'metallic' ? 'metallic' : 'membrane');
    const bass = p.bassFrequency > 0 ? p.bassFrequency : p.baseFrequency * 0.5;

    if (p.soundModel === 'damaru') return this.damaru(env, c, bus, busTimer);
    if (p.soundModel === 'dhol') {
      this.dhol(env, c);
      return { update: () => undefined, release: () => undefined };
    }

    switch (strike) {
      case 'dayan_open':
        dayanOpen(env);
        break;
      case 'dayan_rim':
        dayanRim(env);
        break;
      case 'dayan_damp':
        dayanDamp(env);
        break;
      case 'bayan_open':
        bayanOpen(env, bass);
        break;
      case 'bayan_slap':
        bayanSlap(env, bass);
        break;
      case 'metallic':
        this.metallic(env, p);
        break;
      default:
        this.membrane(env, p);
    }

    return {
      update: () => {
        /* one-shot */
      },
      release: () => {
        /* one-shot, rings out */
      },
    };
  }

  /** Generic drum head with radial sensitivity. */
  private membrane(e: StrikeEnv, p: AcousticParams): void {
    const r = clamp(Math.hypot((e.nx - 0.5) * 2, (e.ny - 0.5) * 2), 0, 1); // 0 centre … 1 rim
    const freq = e.freq * (1 + 0.45 * r);
    const drop = clamp(p.pitchDrop || 0.25, 0, 0.6);
    const harmonic = p.percussionProfile === 'harmonic';
    const partials: PartialSpec[] = (harmonic
      ? [
          { ratio: 1, gain: 1, decay: 1 },
          { ratio: 2, gain: 0.5, decay: 0.65 },
          { ratio: 3, gain: 0.3, decay: 0.45 },
        ]
      : MEMBRANE
    ).map((m) => ({ ...m, decay: m.decay * e.ring * (1 - 0.5 * r) }));

    partialStrike(e, {
      partials,
      gain: 0.7 * e.velocity,
      pitchStart: 1 + drop,
      pitchTime: 0.045,
    });
    noiseBurst(e, {
      gain: (0.08 + 0.4 * r) * e.velocity,
      freq: 1500 + 3500 * r,
      q: 0.8,
      dur: 0.02 + 0.03 * (1 - r),
    });
    // low "thump" of the shell for centre hits
    if (r < 0.6) {
      noiseBurst(e, { gain: 0.25 * (1 - r) * e.velocity, freq: 260, q: 0.6, dur: 0.07, type: 'lowpass' });
    }
  }

  /** Bell, ghatam or gong style inharmonic metallic strike. */
  private metallic(e: StrikeEnv, p: AcousticParams): void {
    const r = clamp(Math.hypot((e.nx - 0.5) * 2, (e.ny - 0.5) * 2), 0, 1);
    const partials = METALLIC.map((m) => ({ ...m, decay: m.decay * e.ring * (1 - 0.35 * r) }));
    partialStrike(e, { partials, gain: 0.55 * e.velocity, pitchStart: 1 + (p.pitchDrop || 0) * 0.1, pitchTime: 0.02 });
    noiseBurst(e, { gain: 0.2 * e.velocity, freq: 4800, q: 1.2, dur: 0.02 });
  }

  /**
   * Damaru: a small hourglass drum with two knotted cords. One flick gives a quick double tap
   * (dug-dug); holding the finger down keeps the wrist rolling. Touch height squeezes the cords,
   * which makes the pitch chirp.
   */
  private damaru(env: StrikeEnv, c: PlayContext, bus: GainNode, busTimer: number): Voice {
    const ctx = this.ctx;
    const base = clamp(env.freq, 190, 520);
    const hit = (t: number, v: number, alt: boolean) => {
      const e: StrikeEnv = { ...env, time: t, velocity: clamp(v, 0.2, 1), freq: base * (alt ? 1.07 : 1), ring: 1 };
      partialStrike(e, {
        partials: [
          { ratio: 1, gain: 1, decay: 0.17 },
          { ratio: 1.52, gain: 0.5, decay: 0.11 },
          { ratio: 2.12, gain: 0.34, decay: 0.08 },
          { ratio: 2.9, gain: 0.2, decay: 0.06 },
        ],
        gain: 0.55 * e.velocity,
        pitchStart: 0.7 + 0.42 * clamp(c.ny, 0, 1),
        pitchTime: 0.05,
      });
      noiseBurst(e, { gain: 0.5 * e.velocity, freq: 3800, q: 1.1, dur: 0.012 });
      noiseBurst(e, { gain: 0.3 * e.velocity, freq: 2100, q: 0.9, dur: 0.02 });
    };
    const double = (t: number, v: number) => {
      hit(t, v, false);
      hit(t + 0.062, v * 0.82, true);
    };
    double(ctx.currentTime + 0.002, c.velocity);
    const timer = window.setInterval(() => double(ctx.currentTime + 0.01, c.velocity * 0.85), 175);
    window.clearTimeout(busTimer);
    return {
      update: () => undefined,
      release: () => {
        window.clearInterval(timer);
        window.setTimeout(() => bus.disconnect(), 1200);
      },
    };
  }

  /**
   * Dhol: dagga (big bass head, thick curved stick, boomy) and tilli (thin treble head, thin cane,
   * a sharp 2-5 kHz crack). Odd zones are the treble side; touching the very rim also snaps the cane.
   */
  private dhol(e: StrikeEnv, c: PlayContext): void {
    const r = clamp(Math.hypot((c.nx - 0.5) * 2, (c.ny - 0.5) * 2), 0, 1);
    const isAutoCenter = c.nx === 0.5 && c.ny === 0.5 && c.zone.degree === 0;
    const treble = c.zone.degree % 2 === 1 || (isAutoCenter ? (this.dholAlt++ % 2) === 1 : c.nx > 0.62);
    const p = this.params!;
    if (!treble) {
      const f0 = clamp(p.bassFrequency > 0 ? p.bassFrequency : 72, 50, 110);
      partialStrike({ ...e, freq: f0, ring: 1 }, {
        partials: [
          { ratio: 1, gain: 1, decay: 0.42 },
          { ratio: 1.5, gain: 0.5, decay: 0.24 },
          { ratio: 2.3, gain: 0.3, decay: 0.14 },
        ],
        gain: 0.95 * e.velocity,
        pitchStart: 1.55,
        pitchTime: 0.06,
      });
      noiseBurst(e, { gain: 0.4 * e.velocity, freq: 320, q: 0.6, dur: 0.09, type: 'lowpass' });
      noiseBurst(e, { gain: 0.2 * e.velocity, freq: 2400, q: 0.8, dur: 0.012 });
    }
    if (treble || r > 0.72) {
      const f0 = 300 * (1 + 0.15 * r);
      const v = treble ? e.velocity : e.velocity * 0.55;
      partialStrike({ ...e, freq: f0, ring: 1 }, {
        partials: [
          { ratio: 1, gain: 1, decay: 0.15 },
          { ratio: 1.6, gain: 0.5, decay: 0.1 },
          { ratio: 2.2, gain: 0.3, decay: 0.07 },
        ],
        gain: 0.5 * v,
        pitchStart: 1.1,
        pitchTime: 0.02,
      });
      noiseBurst({ ...e, velocity: v }, { gain: 0.8 * v, freq: 3600, q: 1.2, dur: 0.018 });
      noiseBurst({ ...e, velocity: v }, { gain: 0.45 * v, freq: 5200, q: 2, dur: 0.01 });
      noiseBurst({ ...e, time: e.time + 0.028, velocity: v * 0.4 }, { gain: 0.3 * v, freq: 4200, q: 1.4, dur: 0.01 });
    }
  }
}
