import { clamp } from '../audio/dsp';
import { defaultGeometry, geometryIsUsable, sanitizeGeometry } from '../data/geometry';
import { defaultRhythmsFor } from '../data/rhythms';
import { inferSoundModel } from '../data/soundModel';
import { sanitizeVoice } from '../data/voice';
import { getSamplePackKeys } from '../audio/sampleManifest';
import type {
  AcousticParams,
  DrumHead,
  EngineType,
  Era,
  Geometry,
  HoleSpec,
  InstrumentAnalysis,
  PercussionProfile,
  Pt,
  Quad,
  RhythmPattern,
  SoundModel,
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

const PROMPT = `You are an expert organologist, ethnomusicologist and computer-vision annotator.
The image may show a real musical instrument, or a museum painting, sculpture, carving or illustration that contains one.
Identify the most prominent instrument and answer ONLY with JSON that matches the response schema.

Rules
- If no playable musical instrument is visible, set isInstrument=false, explain briefly in "note", and fill the other fields with neutral defaults.
- engineType: "plucked_string" (veena, sitar, tanpura, guitar, harp, santoor), "bowed_string" (sarangi, violin, esraj, erhu), "wind" (flutes, shehnai, reeds) or "percussion" (drums, bells, gongs).
- acousticParams: tuned to THIS instrument's real timbre (baseFrequency 40-1000, scaleName + scaleSemitones 5-12 values starting with 0, resonanceQ 0.5-12, decay 0.3-7, brightness 0-1, harmonicRichness 0-1, sympathetic 0-1, buzz 0-1, glide 0.02-0.25, vibratoDepth 0-30, pitchDrop 0-0.6, bassFrequency, percussionProfile).
- layout and geometry: mark the EXACT playing surface as it appears in this image. All coordinates are normalised 0-1000: x runs left to right across the WHOLE image, y runs top to bottom across the WHOLE image. Be precise: the points must sit on the real strings, drum skins and holes, not around the object.
  * "strings_fretted" (plucked or bowed neck): fingerboard = four corners p0,p1,p2,p3. p0 and p1 are the two ends of the NUT edge (the head/peg end where open strings begin), p0 on the side of the first string and p1 on the side of the last string. p2 is the body-end corner on the p1 side, p3 the body-end corner on the p0 side. The quad must hug the outer strings along the usable neck. strings = number of playing strings you can see (1-12), frets = number of frets or playable positions (6-20; 9 for a fretless bowed neck).
  * "strings_open" (harp, santoor, tanpura, zither, anything where each string is a separate note): p0 = start of the first (lowest) string, p1 = start of the last (highest) string, p2 = end of the last string, p3 = end of the first string. The quad covers all strings. strings = number of strings (2-12).
  * "drums": drums = every visible playable drum head. kind = "dayan" (small tuned right-hand tabla head), "bayan" (large bass tabla head), "membrane" (any other skin) or "metallic" (bell, gong, cymbal). cx, cy = centre of the playable skin, rx = horizontal radius, ry = vertical radius (both in the same 0-1000 image units), rotation = tilt in degrees clockwise (0 if upright). Use the skin, not the shell. label = short name.
  * "holes" for a conch / shankha or any horn WITHOUT finger holes: give exactly ONE point at the centre of the shell and holeRadius about 150-250 (large, covering the shell body). For flutes: holes = centre point of each finger hole, ordered from the mouth/blowing end toward the far end. holeRadius = radius of one hole as 0-1000 of image WIDTH.
  Only fill the group that matches the layout; leave the other groups empty.
- voice: describe how THIS instrument really sounds and is played, as numbers, so the app can synthesise its own character. It must work for ANY instrument in the world (Indian, Western, Middle Eastern, East Asian, African, folk, ancient). Every field is optional; set the ones that matter.
  * body: 2-4 resonances of the hollow body as {f Hz, q 1-8, g dB 2-10}: gourd/jackwood ~180-450 Hz, coconut shell ~250 and ~900 Hz, brass bell or conch ~700/1400/2600 Hz, drum shell 100-500 Hz, bamboo flute ~300-1500 Hz (pure fundamental, 2nd harmonic ~17 dB quieter). Real acoustic benchmarks: plucked lutes (veena) keep 92-98% energy below 1500 Hz with warm low-mid jawari, valveless conch/horns sit around 320-420 Hz fundamental with 87% energy in 300-1500 Hz, and hourglass cord drums (damaru) peak around 240-690 Hz with ~0.14s decay; bass plucked lutes (rudra veena) use baseFrequency 110-196 Hz and brightness 0.35-0.50; shankha/conch uses baseFrequency 330-420 Hz.
  * attack: seconds to reach full level (0-0.4): bowed and breathed instruments are slow, plucks and strikes are 0.
  * bend 0-1: 1 if the player slides pitch smoothly (veena, sarangi, voice-like instruments, flutes), 0 for fixed pitches (piano, guitar chords).
  * gamaka 0-1: ornamental shake on notes (Carnatic veena ~0.6, sarangi ~0.4, western guitar 0).
  * jawari 0-1: curved-bridge buzz that blooms after a pluck (sitar ~0.9, veena ~0.65, oud/guitar 0).
  * lipBuzz 0-1: 1 for lip-reed brass tone (shankha, trumpet, ram-singha, conch, horn); 0 for flutes and reeds.
  * onsetSwell 0-1: pitch rising into the note (conch ~0.7). breathiness 0-1: air noise in blown tone.
  * friction 0-1: raspy horsehair on string (ravanahatha ~0.8, erhu ~0.5, violin ~0.25).
  * crack 0-1 and crackFreq 2000-6000 Hz: sharp stick, cane or nail snap on strikes (dhol tilli ~0.9 at 3600, tabla ~0.2, damaru ~0.7).
  * double 0-1: each strike is a quick double tap (damaru 1). roll 0/1: holding keeps rolling (damaru 1, snare 1). chirp -1..1: pitch sweep from squeezing cords/skin (damaru 0.5, talking drum 0.8).
  * single 0/1: the instrument is played as one sustained note, not a melody (shankha 1, horn 1).
- samplePack: if the list of recorded sample packs below contains this instrument (or a very close one), return its key, otherwise leave empty.
- soundModel: only a hint for a few instruments we already know ("conch", "veena", "sitar", "damaru", "dhol", "ravanahatha"); use "generic" for everything else. The voice object above is what really shapes the sound.
- single note instruments (shankha, horns): give rhythms of ONE long note (1-2 steps, 4 beats), never a melody.
- rhythms: provide 2 authentic traditional rhythms or melody patterns for THIS instrument. Each has name, style, bpm (60-160), and 6-16 steps ({ degree, beats }, degree = scale degree 0-7, beats 0.5, 1, 1.5, or 2).
- note: exactly two short sentences covering history and acoustics.
- era: "Ancient", "Classical" or "Modern".`;

const num = (type: 'NUMBER' | 'INTEGER' = 'NUMBER') => ({ type });
const str = (extra: Record<string, unknown> = {}) => ({ type: 'STRING', ...extra });

const PT = { type: 'OBJECT', properties: { x: num(), y: num() }, required: ['x', 'y'] };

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
    layout: str({ enum: ['strings_fretted', 'strings_open', 'drums', 'holes'] }),
    soundModel: str({ enum: ['generic', 'conch', 'veena', 'sitar', 'damaru', 'dhol', 'ravanahatha'] }),
    fingerboard: {
      type: 'OBJECT',
      properties: {
        p0: PT,
        p1: PT,
        p2: PT,
        p3: PT,
        strings: num('INTEGER'),
        frets: num('INTEGER'),
      },
      required: ['p0', 'p1', 'p2', 'p3', 'strings'],
    },
    drums: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: str({ enum: ['dayan', 'bayan', 'membrane', 'metallic'] }),
          label: str(),
          cx: num(),
          cy: num(),
          rx: num(),
          ry: num(),
          rotation: num(),
        },
        required: ['kind', 'cx', 'cy', 'rx', 'ry'],
      },
    },
    holes: { type: 'ARRAY', items: PT },
    holeRadius: num(),
    samplePack: str(),
    voice: {
      type: 'OBJECT',
      properties: {
        body: {
          type: 'ARRAY',
          items: { type: 'OBJECT', properties: { f: num(), q: num(), g: num() }, required: ['f', 'q', 'g'] },
        },
        attack: num(),
        bend: num(),
        gamaka: num(),
        jawari: num(),
        lipBuzz: num(),
        onsetSwell: num(),
        breathiness: num(),
        friction: num(),
        crack: num(),
        crackFreq: num(),
        double: num(),
        roll: num(),
        chirp: num(),
        single: num(),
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
  required: ['isInstrument', 'instrumentName', 'origin', 'era', 'note', 'engineType', 'acousticParams', 'layout'],
};

export interface AnalyzeRequest {
  apiKey: string;
  model: string;
  imageBase64: string;
  mimeType?: string;
  signal?: AbortSignal;
}

export async function analyzeInstrument(req: AnalyzeRequest): Promise<InstrumentAnalysis> {
  const fallback = req.model === 'gemini-3.5-flash-lite' ? 'gemini-3.6-flash' : 'gemini-3.5-flash-lite';
  try {
    return await analyzeOnce(req);
  } catch (e) {
    if (req.signal?.aborted) throw e;
    if (e instanceof GeminiError && (e.kind === 'quota' || e.kind === 'network' || e.kind === 'other')) {
      return await analyzeOnce({ ...req, model: fallback });
    }
    throw e;
  }
}

async function analyzeOnce(req: AnalyzeRequest): Promise<InstrumentAnalysis> {
  const packs = await getSamplePackKeys();
  const prompt = packs.length ? `${PROMPT}\n\nRecorded sample packs available: ${packs.join(', ')}.` : PROMPT;
  const url = `${ENDPOINT}/${encodeURIComponent(req.model)}:generateContent`;
  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inline_data: { mime_type: req.mimeType ?? 'image/jpeg', data: req.imageBase64 } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      thinkingConfig: { thinkingLevel: 'LOW' },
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

  const name = typeof r.instrumentName === 'string' ? r.instrumentName : '';
  const soundModel = inferSoundModel(name, engineType, r.soundModel);
  acousticParams.soundModel = soundModel;
  acousticParams.voice = sanitizeVoice(r.voice);
  if (typeof r.samplePack === 'string' && r.samplePack && r.samplePack !== 'none') acousticParams.samplePack = r.samplePack;
  const geometry = normalizeGeometry(r, engineType, profile, soundModel);

  const rhythms = normalizeRhythms(r.rhythms, engineType);

  return {
    instrumentName: typeof r.instrumentName === 'string' && r.instrumentName ? r.instrumentName : 'Unknown instrument',
    origin: typeof r.origin === 'string' && r.origin ? r.origin : 'Unknown origin',
    era,
    note: typeof r.note === 'string' ? r.note : '',
    engineType,
    acousticParams,
    geometry,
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
    .filter((p) => p.steps.length >= 1);
  return parsed.length > 0 ? parsed : defaultRhythmsFor(engine);
}

type Rec2 = Record<string, unknown>;

const asPt = (v: unknown): Pt | null => {
  if (!v || typeof v !== 'object') return null;
  const o = v as Rec2;
  const x = Number(o.x);
  const y = Number(o.y);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
};

/** Model coordinates are 0-1000; the app works in percent. Accepts 0-1 and 0-100 too, just in case. */
function scaleFactor(values: number[]): number {
  const max = Math.max(0, ...values);
  if (max <= 1.5) return 100;
  if (max <= 100) return 1;
  return 0.1;
}

function normalizeGeometry(r: Rec, engine: EngineType, profile: PercussionProfile, model: SoundModel): Geometry {
  const layout = typeof r.layout === 'string' ? r.layout : '';
  let g: Geometry | null = null;

  if ((layout === 'strings_fretted' || layout === 'strings_open') && r.fingerboard && typeof r.fingerboard === 'object') {
    const fb = r.fingerboard as Rec2;
    const pts = [asPt(fb.p0), asPt(fb.p1), asPt(fb.p2), asPt(fb.p3)];
    if (pts.every((p): p is Pt => p !== null)) {
      const f = scaleFactor(pts.flatMap((p) => [p.x, p.y]));
      const quad = pts.map((p) => ({ x: p.x * f, y: p.y * f })) as Quad;
      const open = layout === 'strings_open';
      g = {
        kind: 'strings',
        mode: open ? 'open' : 'fret',
        quad,
        strings: Math.round(num_(fb.strings, open ? 7 : 4, 1, 12)),
        frets: Math.round(num_(fb.frets, engine === 'bowed_string' ? 9 : 12, 4, 20)),
      };
    }
  } else if (layout === 'drums' && Array.isArray(r.drums)) {
    const raw = (r.drums as unknown[]).filter((d): d is Rec2 => !!d && typeof d === 'object');
    const f = scaleFactor(raw.flatMap((d) => [Number(d.cx), Number(d.cy), Number(d.rx), Number(d.ry)].filter(Number.isFinite)));
    const heads: DrumHead[] = raw
      .map((d, i) => {
        const kind = (['dayan', 'bayan', 'membrane', 'metallic'] as const).find((k) => k === d.kind) ?? 'membrane';
        return {
          id: `head-${i}`,
          kind,
          label: typeof d.label === 'string' && d.label ? d.label : `Drum ${i + 1}`,
          cx: Number(d.cx) * f,
          cy: Number(d.cy) * f,
          rx: Number(d.rx) * f,
          ry: Number(d.ry) * f,
          rot: Number(d.rotation) || 0,
        };
      })
      .filter((h) => [h.cx, h.cy, h.rx, h.ry].every(Number.isFinite) && h.rx > 0 && h.ry > 0);
    if (heads.length) g = { kind: 'drums', heads };
  } else if (layout === 'holes' && Array.isArray(r.holes)) {
    const pts = (r.holes as unknown[]).map(asPt).filter((p): p is Pt => p !== null);
    const f = scaleFactor(pts.flatMap((p) => [p.x, p.y]));
    const holes: HoleSpec[] = pts.map((p, i) => ({ id: `hole-${i}`, x: p.x * f, y: p.y * f }));
    const rr = Number(r.holeRadius);
    g = { kind: 'holes', holes, radius: Number.isFinite(rr) && rr > 0 ? rr * f : 4.5 };
  }

  if (!g || !geometryIsUsable(g)) return defaultGeometry(engine, profile, model);
  return sanitizeGeometry(g);
}
