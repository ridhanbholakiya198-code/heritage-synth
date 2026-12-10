import type { AcousticParams } from '../types';
import { clamp } from './dsp';
import type { InstrumentEngine, PlayContext, Voice, VoiceUpdate } from './engineTypes';
import { loadManifest, noteToMidi, type SamplePack } from './sampleManifest';

interface Loaded {
  pitched: Array<{ midi: number; buf: AudioBuffer }>;
  hits: AudioBuffer[];
  loop?: [number, number];
}

/**
 * Plays real recordings: pitched notes are re-pitched from the nearest recorded note, drum hits are
 * picked by head size. Used instead of the synthesiser whenever the photographed instrument has a pack.
 */
export class SampleEngine implements InstrumentEngine {
  continuous: boolean;
  readonly strum = true;
  private packs = new Map<string, Loaded>();
  private loading = new Map<string, Promise<void>>();
  private current: Loaded | null = null;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
    continuous: boolean,
  ) {
    this.continuous = continuous;
  }

  /** Starts decoding the pack; resolves true when it can be played. */
  async prepare(key: string): Promise<boolean> {
    const manifest = await loadManifest();
    const pack: SamplePack | undefined = manifest.packs?.[key];
    if (!pack) return false;
    if (!this.loading.has(key)) {
      this.loading.set(
        key,
        (async () => {
          const decode = async (url: string): Promise<AudioBuffer | null> => {
            try {
              const r = await fetch(`samples/${url}`);
              if (!r.ok) return null;
              return await this.ctx.decodeAudioData(await r.arrayBuffer());
            } catch {
              return null;
            }
          };
          const pitched: Loaded['pitched'] = [];
          for (const [name, file] of Object.entries(pack.notes ?? {})) {
            const midi = noteToMidi(name);
            const buf = midi === null ? null : await decode(file);
            if (buf && midi !== null) pitched.push({ midi, buf });
          }
          const hits: AudioBuffer[] = [];
          for (const file of pack.hits ?? []) {
            const buf = await decode(file);
            if (buf) hits.push(buf);
          }
          pitched.sort((a, b) => a.midi - b.midi);
          this.packs.set(key, { pitched, hits, loop: pack.loop });
        })(),
      );
    }
    await this.loading.get(key);
    const ok = this.packs.get(key);
    return !!ok && (ok.pitched.length > 0 || ok.hits.length > 0);
  }

  select(key: string | undefined): boolean {
    const p = key ? this.packs.get(key) : undefined;
    this.current = p && (p.pitched.length || p.hits.length) ? p : null;
    return this.current !== null;
  }

  configure(_params: AcousticParams): void {
    /* the pack is chosen with select() */
  }

  start(c: PlayContext): Voice {
    const ctx = this.ctx;
    const pack = this.current!;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    let buf: AudioBuffer;
    let rate = 1;
    if (pack.pitched.length) {
      const midi = 69 + 12 * Math.log2(c.freq / 440);
      const near = pack.pitched.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
      buf = near.buf;
      rate = Math.pow(2, (midi - near.midi) / 12);
    } else {
      const idx = clamp(Math.round(((c.zone.pitchScale ?? 1) > 1.12 ? 1 : 0) * (pack.hits.length - 1)), 0, pack.hits.length - 1);
      buf = pack.hits[c.zone.index ?? idx] ?? pack.hits[idx];
    }
    src.buffer = buf;
    src.playbackRate.value = rate;
    if (pack.loop && pack.pitched.length) {
      src.loop = true;
      src.loopStart = pack.loop[0];
      src.loopEnd = pack.loop[1];
    }
    const level = 0.35 + 0.65 * c.velocity;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(level, now + 0.01);
    src.connect(g);
    g.connect(this.out);
    src.start(now);
    let released = false;
    const looping = src.loop;
    return {
      update: (u: VoiceUpdate) => {
        if (released) return;
        if (u.freq && u.freq > 0 && pack.pitched.length) {
          const midi = 69 + 12 * Math.log2(u.freq / 440);
          const near = pack.pitched.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
          src.playbackRate.setTargetAtTime(Math.pow(2, (midi - near.midi) / 12), ctx.currentTime, 0.04);
        }
        if (u.breath !== undefined && looping) g.gain.setTargetAtTime(level * (0.15 + 0.95 * u.breath), ctx.currentTime, 0.04);
      },
      release: () => {
        if (released) return;
        released = true;
        const t = ctx.currentTime;
        // one-shots ring out naturally; sustained loops fade
        if (looping) {
          g.gain.cancelScheduledValues(t);
          g.gain.setTargetAtTime(0, t, c.sustain ? 0.3 : 0.1);
          src.stop(t + 1.2);
        }
        src.onended = () => {
          src.disconnect();
          g.disconnect();
        };
      },
    };
  }
}
