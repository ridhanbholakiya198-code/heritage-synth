import { clamp } from '../audio/dsp';
import { defaultRhythmsFor } from '../data/rhythms';
import type {
  AcousticParams,
  EngineType,
  Era,
  InstrumentAnalysis,
  PercussionProfile,
  PlayableZone,
  RhythmPattern,
  StrikeType,
} from '../types';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export type GeminiErrorKind = 'auth' | 'quota' | 'network' | 'bad_response' | 'not_instrument' | 'other';

export class GeminiError extends Error {
  constructor(
    message: string,
    public kind: GeminiErrorKind,
  ) {
    super(message);
    this.name = 'GeminiError';
  }
}

const ENGINES: EngineType[] = ['plucked_string', 'bowed_string', 'wind', 'percussion'];
const STRIKES: StrikeType[] = [
  'dayan_open',
  'dayan_rim',
  'dayan_damp',
  'bayan_open',
  'bayan_slap',
  'membrane',
  'metallic',
];

const PROMPT = `You are an expert ethnomusicologist, organologist and audio-synthesis designer.
The image may show a real musical instrument, or a museum painting, sculpture, ancient carving or illustration that contains one.
Identify the most prominent instrument and answer ONLY with JSON that matches the response schema.

Rules
- If no playable musical instrument is visible, set isInstrument=false, explain briefly in "note", and fill the other fields with neutral defaults.
- engineType: "plucked_string" (lutes, harps, zithers, guitars), "bowed_string" (sarangi, violin, erhu, esraj), "wind" (flutes, reeds, harmonium, organs) or "percussion" (drums, bells, gongs, xylophones, idiophones).
- acousticParams: tuned to THIS instrument's real-world timbre (baseFrequency 40-1000, scaleName + scaleSemitones 5-12 values starting with 0, resonanceQ 0.5-12, decay 0.3-7, brightness 0-1, harmonicRichness 0-1, sympathetic 0-1, buzz 0-1, glide 0.02-0.25, vibratoDepth 0-30, pitchDrop 0-0.6, bassFrequency, percussionProfile).
- playableZones: 5 to 12 generous touch targets placed directly over the PLAYABLE parts as they appear in THIS image (strings/frets, holes, drum heads, keys). Keep each zone at least 10% wide and 14% tall so fingers can tap it easily.
  x, y, width, height are PERCENT (0-100) of the whole image; x,y is top-left.
  degree = integer scale degree (0 = tonic, rising logically). label = short note or bol name. shape = "ellipse" for round drum heads, else "rect".
  For percussion set strike; for non-percussion set strike to "none".
- rhythms: provide 2 iconic, authentic traditional rhythms or melody patterns specifically for THIS instrument and its musical culture. Each has name, style, bpm (60-160), and 6-16 steps ({ degree, beats } where degree matches playableZones and beats is 0.5, 1, 1.5, or 2).
- note: exactly two short sentences covering history and acoustics.
- era: "Ancient", "Classical" or "Modern".`;

const num = (type: 'NUMBER' | 'INTEGER' = 'NUMBER') => ({ type });
const str = (extra: Record<string, unknown> = {}) => ({ type: 'STRING', ...extra });

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isInstrument: { type: 'BOOLEAN' },
    instrumentName: str(),
    origin: str(),
    era: str({ enum: ['Ancient', 'Classical', 'Modern'] }),
    note: str(),
    engineType: str({ enum: ENGINES }),
    acousticParams: {
      type: 'OBJECT',
      properties: {
        baseFrequency: num(),
        scaleName: str(),
        scaleSemitones: { type: 'ARRAY', items: num('INTEGER') },
        resonanceQ: num(),
        decay: num(),
        brightness: num(),
        harmonicRichness: num(),
        sympathetic: num(),
        buzz: num(),
        glide: num(),
        vibratoDepth: num(),
        pitchDrop: num(),
        bassFrequency: num(),
        percussionProfile: str({ enum: ['harmonic', 'membrane', 'metallic'] }),
      },
      required: ['baseFrequency', 'scaleName', 'scaleSemitones', 'resonanceQ', 'decay', 'brightness', 'harmonicRichness'],
    },
    playableZones: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: str(),
          degree: num('INTEGER'),
          x: num(),
          y: num(),
          width: num(),
          height: num(),
          shape: str({ enum: ['rect', 'ellipse'] }),
          strike: str({ enum: ['none', ...STRIKES] }),
        },
        required: ['label', 'degree', 'x', 'y', 'width', 'height'],
      },
    },
    rhythms: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: str(),
          style: str(),
          bpm: num('INTEGER'),
          steps: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                degree: num('INTEGER'),
                beats: num(),
              },
              required: ['degree', 'beats'],
            },
          },
        },
        required: ['name', 'style', 'bpm', 'steps'],
      },
    },
  },
  required: ['isInstrument', 'instrumentName', 'origin', 'era', 'note', 'engineType', 'acousticParams', 'playableZones'],
};

export interface AnalyzeRequest {
  apiKey: string;
  model: string;
  imageBase64: string;
  mimeType?: string;
  signal?: AbortSignal;
}

export async function analyzeInstrument(req: AnalyzeRequest): Promise<InstrumentAnalysis> {
  const url = `${ENDPOINT}/${encodeURIComponent(req.model)}:generateContent`;
  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: PROMPT },
          { inline_data: { mime_type: req.mimeType ?? 'image/jpeg', data: req.imageBase64 } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 60000);
  req.signal?.addEventListener('abort', () => ctrl.abort());

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch {
    if (req.signal?.aborted) throw new GeminiError('Cancelled.', 'other');
    throw new GeminiError(
      ctrl.signal.aborted
        ? 'The analysis took too long. Check your connection and try again.'
        : 'Could not reach Gemini. Check your internet connection.',
      'network',
    );
  } finally {
    window.clearTimeout(timer);
  }

  if (!res.ok) {
    let detail = '';
    try {
      const j = await res.json();
      detail = j?.error?.message ?? '';
    } catch {
      /* ignore */
    }
    if (res.status === 401 || res.status === 403 || /api key/i.test(detail)) {
      throw new GeminiError('Gemini rejected your API key. Please check it in Settings.', 'auth');
    }
    if (res.status === 429) {
      throw new GeminiError('Free-tier rate limit reached. Wait a minute and try again.', 'quota');
    }
    if (res.status === 404) {
      throw new GeminiError(`Model "${req.model}" was not found. Change the model name in Settings.`, 'other');
    }
    throw new GeminiError(detail || `Gemini request failed (${res.status}).`, 'other');
  }

  const json = await res.json();
  const text: string = (json?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? '')
    .join('')
    .trim();
  if (!text) throw new GeminiError('Gemini returned an empty answer. Try a clearer photo.', 'bad_response');
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim());
  } catch {
    throw new GeminiError('Gemini returned something unreadable. Please try again.', 'bad_response');
  }
  return normalizeAnalysis(raw);
}

type Rec = Record<string, unknown>;
const num_ = (v: unknown, d: number, lo: number, hi: number): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? clamp(n, lo, hi) : d;
};

const ENGINE_DEFAULTS: Record<EngineType, Partial<AcousticParams>> = {
  plucked_string: { baseFrequency: 196, decay: 3.5, brightness: 0.6, harmonicRichness: 0.65 },
  bowed_string: { baseFrequency: 220, decay: 1.5, brightness: 0.5, harmonicRichness: 0.8 },
  wind: { baseFrequency: 293.66, decay: 1.2, brightness: 0.55, harmonicRichness: 0.25 },
  percussion: { baseFrequency: 160, decay: 1.2, brightness: 0.65, harmonicRichness: 0.6 },
};

export function normalizeAnalysis(raw: unknown): InstrumentAnalysis {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Rec;
  if (r.isInstrument === false) {
    throw new GeminiError(
      typeof r.note === 'string' && r.note
        ? `No instrument found: ${r.note}`
        : 'I could not see a musical instrument in that photo. Try a closer, well-lit shot.',
      'not_instrument',
    );
  }
  const engineType: EngineType = ENGINES.includes(r.engineType as EngineType) ? (r.engineType as EngineType) : 'plucked_string';
  const era: Era = (['Ancient', 'Classical', 'Modern'] as Era[]).includes(r.era as Era) ? (r.era as Era) : 'Classical';
  const ap = (r.acousticParams && typeof r.acousticParams === 'object' ? r.acousticParams : {}) as Rec;
  const def = ENGINE_DEFAULTS[engineType];
  let scale = Array.isArray(ap.scaleSemitones)
    ? (ap.scaleSemitones as unknown[]).map((n) => Math.round(Number(n))).filter((n) => Number.isFinite(n) && n >= 0 && n < 12)
    : [];
  scale = Array.from(new Set(scale)).sort((a, b) => a - b);
  if (scale.length < 2 || scale[0] !== 0) scale = [0, 2, 4, 5, 7, 9, 11];

  const profile: PercussionProfile = (['harmonic', 'membrane', 'metallic'] as PercussionProfile[]).includes(
    ap.percussionProfile as PercussionProfile,
  )
    ? (ap.percussionProfile as PercussionProfile)
    : 'membrane';

  const acousticParams: AcousticParams = {
    baseFrequency: num_(ap.baseFrequency, def.baseFrequency ?? 220, 40, 1000),
    scaleName: typeof ap.scaleName === 'string' && ap.scaleName ? ap.scaleName : 'Instrument scale',
    scaleSemitones: scale,
    resonanceQ: num_(ap.resonanceQ, 4, 0.5, 12),
    decay: num_(ap.decay, def.decay ?? 2, 0.2, 8),
    brightness: num_(ap.brightness, def.brightness ?? 0.6, 0, 1),
    harmonicRichness: num_(ap.harmonicRichness, def.harmonicRichness ?? 0.6, 0, 1),
    sympathetic: num_(ap.sympathetic, 0, 0, 1),
    buzz: num_(ap.buzz, 0, 0, 1),
    glide: num_(ap.glide, 0.08, 0.02, 0.4),
    vibratoDepth: num_(ap.vibratoDepth, 10, 0, 40),
    pitchDrop: num_(ap.pitchDrop, 0.2, 0, 0.6),
    bassFrequency: num_(ap.bassFrequency, 0, 0, 300),
    percussionProfile: profile,
  };

  let zones = normalizeZones(r.playableZones, engineType, profile);
  if (zones.length < 2) zones = fallbackZones(engineType, profile);

  const rhythms = normalizeRhythms(r.rhythms, engineType);

  return {
    instrumentName: typeof r.instrumentName === 'string' && r.instrumentName ? r.instrumentName : 'Unknown instrument',
    origin: typeof r.origin === 'string' && r.origin ? r.origin : 'Unknown origin',
    era,
    note: typeof r.note === 'string' ? r.note : '',
    engineType,
    acousticParams,
    playableZones: zones,
    rhythms,
  };
}

function normalizeRhythms(raw: unknown, engine: EngineType): RhythmPattern[] {
  if (!Array.isArray(raw)) return defaultRhythmsFor(engine);
  const parsed = raw
    .filter((x): x is Rec => !!x && typeof x === 'object')
    .map((x) => {
      const steps = Array.isArray(x.steps)
        ? x.steps
            .filter((s): s is Rec => !!s && typeof s === 'object')
            .map((s) => ({
              degree: Math.max(0, Math.round(Number(s.degree) || 0)),
              beats: clamp(Number(s.beats) || 1, 0.25, 4),
            }))
        : [];
      return {
        name: typeof x.name === 'string' && x.name ? x.name : 'AI Rhythm',
        style: typeof x.style === 'string' && x.style ? x.style : 'Traditional',
        bpm: clamp(Math.round(Number(x.bpm) || 100), 50, 180),
        steps: steps.slice(0, 32),
      };
    })
    .filter((p) => p.steps.length >= 3);
  return parsed.length > 0 ? parsed : defaultRhythmsFor(engine);
}

function normalizeZones(raw: unknown, engine: EngineType, profile: PercussionProfile): PlayableZone[] {
  if (!Array.isArray(raw)) return [];
  let items = raw
    .filter((z): z is Rec => !!z && typeof z === 'object')
    .map((z) => ({
      label: typeof z.label === 'string' ? z.label : '',
      degree: Math.round(Number(z.degree)),
      x: Number(z.x),
      y: Number(z.y),
      width: Number(z.width),
      height: Number(z.height),
      shape: z.shape === 'ellipse' ? ('ellipse' as const) : ('rect' as const),
      strike: STRIKES.includes(z.strike as StrikeType) ? (z.strike as StrikeType) : undefined,
    }))
    .filter((z) => [z.x, z.y, z.width, z.height].every(Number.isFinite) && z.width > 0 && z.height > 0);

  const maxExtent = Math.max(0, ...items.map((z) => Math.max(z.x + z.width, z.y + z.height)));
  if (maxExtent > 0 && maxExtent <= 1.5) {
    items = items.map((z) => ({ ...z, x: z.x * 100, y: z.y * 100, width: z.width * 100, height: z.height * 100 }));
  }

  const minW = 9;
  const minH = 12;
  return items.slice(0, 20).map((z, i) => {
    const x = clamp(z.x, 0, 100 - minW);
    const y = clamp(z.y, 0, 100 - minH);
    const strike = engine === 'percussion' ? (z.strike ?? (profile === 'metallic' ? 'metallic' : 'membrane')) : undefined;
    return {
      id: `z${i}`,
      label: z.label || `${i + 1}`,
      degree: Number.isFinite(z.degree) ? z.degree : i,
      x,
      y,
      width: clamp(z.width, minW, 100 - x),
      height: clamp(z.height, minH, 100 - y),
      shape: z.shape,
      strike,
    };
  });
}

export function fallbackZones(engine: EngineType, profile: PercussionProfile): PlayableZone[] {
  const mk = (i: number, x: number, y: number, w: number, h: number, shape: 'rect' | 'ellipse' = 'rect'): PlayableZone => ({
    id: `z${i}`,
    label: `${i + 1}`,
    degree: i,
    x,
    y,
    width: w,
    height: h,
    shape,
  });
  switch (engine) {
    case 'bowed_string':
      return Array.from({ length: 8 }, (_, i) => mk(i, 35, 12 + i * 9, 30, 12));
    case 'wind':
      return Array.from({ length: 8 }, (_, i) => mk(7 - i, 8 + i * 11, 38, 11, 24));
    case 'percussion':
      return [
        { ...mk(0, 15, 22, 32, 56, 'ellipse'), label: 'Bass', strike: profile === 'metallic' ? 'metallic' : 'membrane' },
        { ...mk(1, 53, 22, 32, 56, 'ellipse'), label: 'Treble', strike: profile === 'metallic' ? 'metallic' : 'membrane' },
      ];
    default:
      return Array.from({ length: 8 }, (_, i) => mk(i, 8 + i * 10.5, 32, 10.5, 36));
  }
}
