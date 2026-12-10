import type { EngineType, Instrument, PlayableZone } from '../types';
import { createImpulseResponse, clamp } from './dsp';
import type { InstrumentEngine, Voice } from './engineTypes';
import { BowedStringEngine } from './engines/BowedStringEngine';
import { PercussionEngine } from './engines/PercussionEngine';
import { PluckedStringEngine } from './engines/PluckedStringEngine';
import { WindEngine } from './engines/WindEngine';
import { SampleEngine } from './SampleEngine';
import { degreeToSemitone } from '../data/scales';

export interface ActiveNote {
  zone: PlayableZone;
  voice: Voice;
}

/**
 * Owns the AudioContext, the master chain (reverb → compressor → master → analyser) and the four
 * synthesis engines. UI code only talks to this class.
 */
export class AudioEngineManager {
  readonly ctx: AudioContext;
  readonly analyser: AnalyserNode;

  private bus: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private master: GainNode;
  private engines: Record<EngineType, InstrumentEngine>;
  private samples: SampleEngine;
  private useSamples = false;
  private instrument: Instrument | null = null;
  private scale: number[] = [0, 2, 4, 5, 7, 9, 11];
  private sustain = false;
  private lastStrumAt = new WeakMap<ActiveNote, number>();

  constructor() {
    const AC: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;

    this.bus = ctx.createGain();
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    const convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 2.6);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 14;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = 0.82;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.6;

    this.bus.connect(this.dry);
    this.bus.connect(convolver);
    convolver.connect(this.wet);
    this.dry.connect(comp);
    this.wet.connect(comp);
    comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.master.connect(this.analyser);

    this.engines = {
      plucked_string: new PluckedStringEngine(ctx, this.bus),
      bowed_string: new BowedStringEngine(ctx, this.bus),
      wind: new WindEngine(ctx, this.bus),
      percussion: new PercussionEngine(ctx, this.bus),
    };
    this.samples = new SampleEngine(ctx, this.bus, false);
    this.setReverb(0.35);
  }

  private engine(): InstrumentEngine {
    return this.useSamples ? this.samples : this.engines[this.instrument!.engineType];
  }

  /** Must be called from a user gesture at least once (autoplay policy). */
  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') {
      try {
        await this.ctx.resume();
      } catch {
        /* will retry on next gesture */
      }
    }
  }

  loadInstrument(inst: Instrument): void {
    this.instrument = inst;
    this.scale = inst.acousticParams.scaleSemitones.length ? [...inst.acousticParams.scaleSemitones] : [0, 2, 4, 5, 7, 9, 11];
    this.engines[inst.engineType].configure(inst.acousticParams);
    this.useSamples = false;
    // real recordings, when a matching pack exists; the synthesiser plays until they are decoded
    const inferPack = (): string | undefined => {
      if (inst.acousticParams.samplePack) return inst.acousticParams.samplePack;
      const sm = inst.acousticParams.soundModel;
      const n = inst.instrumentName.toLowerCase();
      if (sm === 'conch' || /shankh|sankh|conch/.test(n)) return 'shankha';
      if (sm === 'damaru' || /damaru|damru/.test(n)) return 'damaru';
      if (/rudra\s*veena|been/.test(n)) return 'rudra_veena';
      if (sm === 'sitar' || /sitar/.test(n)) return 'sitar';
      if (sm === 'veena' || /veena|yazh|yaazh/.test(n)) return 'saraswati_veena';
      if (/bansuri|flute|venu/.test(n)) return 'bansuri';
      return undefined;
    };
    const key = inferPack();
    if (key) {
      this.samples.continuous =
        inst.engineType === 'wind' ||
        inst.engineType === 'bowed_string' ||
        key === 'rudra_veena' ||
        key === 'saraswati_veena' ||
        key === 'sitar';
      void this.samples.prepare(key).then((ok) => {
        if (ok && this.instrument === inst && this.samples.select(key)) this.useSamples = true;
      });
    }
  }

  setScale(semitones: number[]): void {
    this.scale = semitones.length ? [...semitones] : this.scale;
  }

  /** 0 – 1 */
  setReverb(amount: number): void {
    const a = clamp(amount, 0, 1);
    const t = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(a * 0.9, t, 0.05);
    this.dry.gain.setTargetAtTime(1 - a * 0.35, t, 0.05);
  }

  setSustain(on: boolean): void {
    this.sustain = on;
  }

  freqFor(zone: PlayableZone): number {
    const base = this.instrument?.acousticParams.baseFrequency ?? 220;
    return clamp(base * Math.pow(2, degreeToSemitone(this.scale, zone.degree) / 12), 40, 4200);
  }

  noteOn(zone: PlayableZone, nx: number, ny: number, velocity: number): ActiveNote | null {
    if (!this.instrument) return null;
    const engine = this.engine();
    const voice = engine.start({
      freq: this.freqFor(zone),
      nx,
      ny,
      velocity: clamp(velocity, 0.2, 1),
      sustain: this.sustain,
      zone,
    });
    return { zone, voice };
  }

  /** Called when a held pointer moves. Returns the (possibly new) active note. */
  noteMove(note: ActiveNote, zone: PlayableZone, nx: number, ny: number): ActiveNote {
    if (!this.instrument) return note;
    const engine = this.engine();
    if (zone.id === note.zone.id) {
      note.voice.update({ nx, ny });
      return note;
    }
    if (engine.continuous) {
      // meend / portamento: the same voice glides to the new pitch
      note.voice.update({ freq: this.freqFor(zone), nx, ny });
      note.zone = zone;
      return note;
    }
    if (engine.strum) {
      const now = performance.now();
      if (now - (this.lastStrumAt.get(note) ?? 0) < 65) return note;
      note.voice.release();
      const next = this.noteOn(zone, nx, ny, 0.8) ?? note;
      this.lastStrumAt.set(next, now);
      return next;
    }
    return note;
  }

  /** Live breath strength for a held wind note. */
  setBreath(note: ActiveNote, level: number): void {
    note.voice.update({ breath: clamp(level, 0, 1) });
  }

  noteOff(note: ActiveNote): void {
    note.voice.release();
  }
}
