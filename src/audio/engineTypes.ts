import type { AcousticParams, PlayableZone } from '../types';

export interface PlayContext {
  /** Fundamental frequency of the note in Hz. */
  freq: number;
  /** Touch position inside the zone, 0 – 1. */
  nx: number;
  ny: number;
  /** 0 – 1 strike / bow velocity. */
  velocity: number;
  /** Sustain toggle state. */
  sustain: boolean;
  zone: PlayableZone;
}

export interface VoiceUpdate {
  freq?: number;
  nx?: number;
  ny?: number;
  /** Breath strength 0 – 1 from the microphone (wind instruments). */
  breath?: number;
}

export interface Voice {
  update(u: VoiceUpdate): void;
  release(): void;
}

export interface InstrumentEngine {
  /** True when a held note can glide to new pitches (bowed, wind). */
  readonly continuous: boolean;
  /** True when dragging into a new zone should trigger a new note (strumming). */
  readonly strum: boolean;
  configure(params: AcousticParams): void;
  start(ctx: PlayContext): Voice;
}
