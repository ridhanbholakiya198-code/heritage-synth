import { resolveVoice, type ResolvedVoice } from '../../data/voice';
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
  private v: ResolvedVoice = resolveVoice({} as AcousticParams, 'percussion');
  private alt = 0;
  private noise: AudioBuffer;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.noise = createNoiseBuffer(ctx, 1.5, 'white');
  }

  configure(params: AcousticParams): void {
    this.params = params;
    this.v = resolveVoice(params, 'percussion');
  }

  start(c: PlayContext): Voice {
    const ctx = this.ctx;
    const p = this.params!;
    const bus = ctx.createGain();
    const v = this.v;
    const tabla = c.zone.strike !== undefined && /^(dayan|bayan)/.test(c.zone.strike);
    const expressive = !tabla && (v.roll > 0.5 || v.double > 0.3 || v.crack >= 0.5 || Math.abs(v.chirp) > 0.2);
    bus.gain.value = expressive ? 1.1 : 0.9;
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

    if (expressive) return this.expressive(env, c, bus, busTimer);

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
   * Any struck skin whose character comes from voice parameters: a stick or cane snap (crack), a double
   * tap, a roll while held, a pitch chirp from squeezed cords, and a different pitch and snap for each
   * head size (bigger head = deeper, smaller head = sharper). Covers a damaru, a dhol or any drum Gemini describes.
   */
  private expressive(env: StrikeEnv, c: PlayContext, bus: GainNode, busTimer: number): Voice {
    const ctx = this.ctx;
    const v = this.v;
    const p = this.params!;
    const multi = c.zone.pitchScale !== undefined;
    // which head? several heads: by size. a single head: left half deep, right half sharp
    const autoCenter = c.nx === 0.5 && c.ny === 0.5;
    const small = multi ? (c.zone.pitchScale ?? 1) > 1.12 : autoCenter ? this.alt++ % 2 === 1 : c.nx > 0.58;
    const edge = clamp(Math.hypot((c.nx - 0.5) * 2, (c.ny - 0.5) * 2), 0, 1);
    const hourglass = v.double > 0.3 || Math.abs(v.chirp) > 0.2;
    const scale = multi ? clamp(c.zone.pitchScale ?? 1, 0.4, 2.5) : hourglass ? (small ? 1.18 : 0.94) : (small ? 1.5 : 0.7);

    const base = clamp(env.freq * scale, 45, 900);
    const deep = !hourglass && base < 160;

    const hit = (t: number, vel: number, altPitch: boolean) => {
      // squeezing the cords raises the pitch; it drifts on its own so Auto mode chirps too
      const squeeze = 0.5 * clamp(c.ny, 0, 1) + 0.5 * (0.5 + 0.5 * Math.sin(t * 5.2));
      const e: StrikeEnv = {
        ...env,
        time: t,
        velocity: clamp(vel, 0.2, 1),
        freq: base * (altPitch ? 1.07 : 1) * (1 + 0.3 * v.chirp * squeeze),
        ring: 1,
      };
      const decay = hourglass ? clamp(0.065 + (p.decay || 1) * 0.03, 0.065, 0.11) : clamp(0.1 + (p.decay || 1) * 0.12, 0.08, 0.5) * (deep ? 2.2 : 1);
      partialStrike(e, {
        partials: [
          { ratio: 1, gain: 1, decay },
          { ratio: 1.52, gain: 0.5, decay: decay * 0.65 },
          { ratio: 2.12, gain: 0.34, decay: decay * 0.5 },
          { ratio: 2.9, gain: 0.2, decay: decay * 0.35 },
        ],
        gain: (deep ? 0.95 : 0.55) * e.velocity,
        pitchStart: deep ? 1.5 : 1 - 0.2 * Math.abs(v.chirp),
        pitchTime: deep ? 0.06 : 0.05,
      });
      if (deep) noiseBurst(e, { gain: 0.4 * e.velocity, freq: 320, q: 0.6, dur: 0.09, type: 'lowpass' });
      // hollow shell resonance
      for (const b of v.body.slice(0, 2)) {
        noiseBurst(e, { gain: 0.1 * b.g * e.velocity, freq: b.f, q: clamp(b.q, 2, 12), dur: 0.07 });
      }
      // stick / cane / nail snap: stronger on smaller heads and near the rim
      const snap = v.crack * (hourglass ? (small ? 1.15 : 0.9) : (small ? 1 : 0.35)) * (0.6 + 0.4 * edge);
      if (snap > 0.05) {
        noiseBurst(e, { gain: 0.95 * snap * e.velocity, freq: hourglass ? 2400 : v.crackFreq, q: 1.0, dur: hourglass ? 0.013 : 0.018 });
        noiseBurst(e, { gain: 0.45 * snap * e.velocity, freq: v.crackFreq * 1.45, q: 2, dur: 0.01 });
        noiseBurst({ ...e, time: t + 0.028, velocity: e.velocity * 0.4 }, { gain: 0.3 * snap, freq: v.crackFreq * 1.15, q: 1.4, dur: 0.01 });
        if (hourglass) {
          for (const [dt, velScale, fMul] of [[0.024, 0.55, 1.15], [0.046, 0.72, 1.08], [0.068, 0.92, 1.0]] as const) {
            const kt: StrikeEnv = { ...e, time: t + dt, velocity: e.velocity * velScale, freq: e.freq * fMul, ring: 1 };
            partialStrike(kt, {
              partials: [{ ratio: 1, gain: 0.75, decay: 0.026 }, { ratio: 1.85, gain: 0.4, decay: 0.018 }],
              gain: 0.45 * kt.velocity,
              pitchStart: 1.12,
              pitchTime: 0.015,
            });
            noiseBurst(kt, { gain: 0.85 * snap * velScale, freq: 3400 * fMul, q: 1.5, dur: 0.009 });
          }
        }
      }
    };
    const strike = (t: number, vel: number) => {
      hit(t, vel, false);
      if (v.double > 0.3) hit(t + 0.062, vel * 0.82, true);
    };
    strike(ctx.currentTime + 0.002, c.velocity);

    if (v.roll < 0.5) {
      return { update: () => undefined, release: () => undefined };
    }
    const timer = window.setInterval(() => strike(ctx.currentTime + 0.01, c.velocity * 0.85), 175);
    window.clearTimeout(busTimer);
    return {
      update: () => undefined,
      release: () => {
        window.clearInterval(timer);
        window.setTimeout(() => bus.disconnect(), 1200);
      },
    };
  }
}
