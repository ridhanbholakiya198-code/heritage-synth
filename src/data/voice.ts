import type { AcousticParams, EngineType, VoiceParams } from '../types';

export type ResolvedVoice = Required<Omit<VoiceParams, 'body'>> & { body: NonNullable<VoiceParams['body']> };

/** Neutral starting point per engine. */
const BASE: Record<EngineType, ResolvedVoice> = {
  plucked_string: { body: [], attack: 0, bend: 0, gamaka: 0, jawari: 0, lipBuzz: 0, onsetSwell: 0, breathiness: 0, friction: 0, crack: 0, crackFreq: 3000, double: 0, roll: 0, chirp: 0, single: 0 },
  bowed_string: { body: [], attack: 0.1, bend: 1, gamaka: 0, jawari: 0, lipBuzz: 0, onsetSwell: 0, breathiness: 0, friction: 0.3, crack: 0, crackFreq: 3000, double: 0, roll: 0, chirp: 0, single: 0 },
  wind: { body: [], attack: 0.09, bend: 1, gamaka: 0, jawari: 0, lipBuzz: 0, onsetSwell: 0, breathiness: 0.3, friction: 0, crack: 0, crackFreq: 3000, double: 0, roll: 0, chirp: 0, single: 0 },
  percussion: { body: [], attack: 0, bend: 0, gamaka: 0, jawari: 0, lipBuzz: 0, onsetSwell: 0, breathiness: 0, friction: 0, crack: 0.1, crackFreq: 3000, double: 0, roll: 0, chirp: 0, single: 0 },
};

/**
 * Starting values for instruments we know well. They are only DEFAULTS: whatever Gemini describes for
 * the photographed instrument (params.voice) always wins, so unlisted instruments are handled the same way.
 */
const PRESETS: Record<string, Partial<VoiceParams>> = {
  conch: {
    lipBuzz: 1,
    onsetSwell: 0.7,
    breathiness: 0.6,
    attack: 0.24,
    single: 1,
    body: [{ f: 420, q: 2.0, g: 1 }, { f: 830, q: 2.5, g: 0.45 }, { f: 1250, q: 2.5, g: 0.2 }],
  },
  veena: {
    bend: 1,
    gamaka: 0.6,
    jawari: 0.42,
    body: [{ f: 235, q: 1.4, g: 7 }, { f: 460, q: 1.6, g: 5 }, { f: 700, q: 1.8, g: 2.5 }],
  },
  sitar: { bend: 1, gamaka: 0.1, jawari: 0.9, body: [{ f: 300, q: 1.3, g: 6 }, { f: 590, q: 1.6, g: 4.5 }, { f: 1175, q: 1.8, g: 2.5 }] },
  sarangi: {
    bend: 1,
    friction: 0.8,
    attack: 0.085,
    gamaka: 0.48,
    body: [
      { f: 680, q: 4.5, g: 8 },
      { f: 1320, q: 5.0, g: 7 },
      { f: 2150, q: 3.5, g: 2.5 },
    ],
  },
  ravanahatha: {
    bend: 1,
    friction: 0.8,
    attack: 0.14,
    gamaka: 0.3,
    body: [{ f: 250, q: 2.5, g: 6 }, { f: 920, q: 5.0, g: 9 }, { f: 1850, q: 3.2, g: 3 }],
  },
  damaru: {
    double: 1,
    roll: 1,
    chirp: 0.55,
    crack: 0.7,
    crackFreq: 3800,
    body: [{ f: 270, q: 4.5, g: 1 }, { f: 475, q: 5.5, g: 0.75 }, { f: 690, q: 5.0, g: 0.45 }],
  },
  dhol: { crack: 0.9, crackFreq: 3600, body: [{ f: 110, q: 4, g: 1 }] },
};

const clampN = (v: unknown, lo: number, hi: number, d: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};

export function sanitizeVoice(v: unknown): VoiceParams {
  if (!v || typeof v !== 'object') return {};
  const o = v as Record<string, unknown>;
  const out: VoiceParams = {};
  const unit = (k: keyof VoiceParams) => {
    if (typeof o[k] === 'number') (out as Record<string, number>)[k] = clampN(o[k], 0, 1, 0);
  };
  (['bend', 'gamaka', 'jawari', 'lipBuzz', 'onsetSwell', 'breathiness', 'friction', 'crack', 'double', 'roll', 'single'] as const).forEach(unit);
  if (typeof o.attack === 'number') out.attack = clampN(o.attack, 0, 0.6, 0.1);
  if (typeof o.chirp === 'number') out.chirp = clampN(o.chirp, -1, 1, 0);
  if (typeof o.crackFreq === 'number') out.crackFreq = clampN(o.crackFreq, 800, 9000, 3000);
  if (Array.isArray(o.body)) {
    const body = (o.body as unknown[])
      .map((b) => (b && typeof b === 'object' ? (b as Record<string, unknown>) : null))
      .filter((b): b is Record<string, unknown> => b !== null)
      .slice(0, 4)
      .map((b) => ({ f: clampN(b.f, 80, 6000, 500), q: clampN(b.q, 0.5, 12, 2), g: clampN(b.g, 0, 12, 4) }));
    if (body.length) out.body = body;
  }
  return out;
}

/** Engine defaults, then the known-instrument preset, then Gemini's own description. */
export function resolveVoice(p: AcousticParams, engine: EngineType): ResolvedVoice {
  const preset = p.soundModel && p.soundModel !== 'generic' ? PRESETS[p.soundModel] : undefined;
  return { ...BASE[engine], ...(preset ?? {}), ...(p.voice ?? {}) } as ResolvedVoice;
}
