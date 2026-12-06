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
    bus.gain.value = 0.9;
    bus.connect(this.out);
    // let the bus go once every tail has finished
    window.setTimeout(() => bus.disconnect(), 6000);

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
}
