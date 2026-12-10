export type EngineType = 'plucked_string' | 'bowed_string' | 'wind' | 'percussion';
export type Era = 'Ancient' | 'Classical' | 'Modern';
export type PercussionProfile = 'harmonic' | 'membrane' | 'metallic';
export type ZoneShape = 'rect' | 'ellipse';

export type StrikeType =
  | 'dayan_open'
  | 'dayan_rim'
  | 'dayan_damp'
  | 'bayan_open'
  | 'bayan_slap'
  | 'membrane'
  | 'metallic';

export type SoundModel = 'generic' | 'conch' | 'veena' | 'sitar' | 'damaru' | 'dhol' | 'ravanahatha';

/**
 * How an instrument actually sounds and is played, as numbers. The engines read only these, never an
 * instrument's name, so any instrument Gemini can describe gets its own character.
 */
export interface VoiceParams {
  /** Resonances of the hollow body (gourd, coconut shell, bell, drum shell): Hz, Q, gain in dB. */
  body?: Array<{ f: number; q: number; g: number }>;
  /** Seconds to reach full level (breath or bow swell). */
  attack?: number;
  /** 0-1: sliding a finger bends the same string or breath (meend) instead of re-striking. */
  bend?: number;
  /** 0-1: depth of the ornamental shake (gamaka, kampita) on each note. */
  gamaka?: number;
  /** 0-1: curved-bridge buzz that blooms after the pluck (jawari). */
  jawari?: number;
  /** 0-1: brassy lip-reed tone (conch, horns, trumpets) instead of a pure air tone. */
  lipBuzz?: number;
  /** 0-1: pitch rising into the note on the onset. */
  onsetSwell?: number;
  /** 0-1: air noise in a blown tone. */
  breathiness?: number;
  /** 0-1: rasp of horsehair on string (bowed instruments). */
  friction?: number;
  /** 0-1: sharp stick, cane or nail snap on a strike. */
  crack?: number;
  /** Centre frequency of that snap, Hz. */
  crackFreq?: number;
  /** 0-1: every strike is a quick double tap. */
  double?: number;
  /** 0 or 1: holding a touch keeps striking (rolling drum, tremolo). */
  roll?: number;
  /** -1 to 1: pitch sweep on a strike, from squeezing cords or skin. */
  chirp?: number;
  /** 0 or 1: the instrument gives one sustained note; Auto plays a single long blast. */
  single?: number;
}

export interface AcousticParams {
  /** Instrument-specific voice. Falls back to the generic engine sound. */
  soundModel?: SoundModel;
  voice?: VoiceParams;
  /** Key of a real-recording sample pack (public/samples/manifest.json) that matches this instrument. */
  samplePack?: string;
  baseFrequency: number;
  scaleName: string;
  scaleSemitones: number[];
  resonanceQ: number;
  decay: number;
  brightness: number;
  harmonicRichness: number;
  sympathetic: number;
  buzz: number;
  glide: number;
  vibratoDepth: number;
  pitchDrop: number;
  bassFrequency: number;
  percussionProfile: PercussionProfile;
}

/** A point in image space: x = % of image width, y = % of image height. */
export interface Pt {
  x: number;
  y: number;
}

/** Four corners of a playing surface: [start-left, start-right, end-right, end-left]. */
export type Quad = [Pt, Pt, Pt, Pt];

/** Maps local touch coordinates (0-1, 0-1) onto image space: p = o + nx*ex + ny*ey. */
export interface Frame {
  o: Pt;
  ex: Pt;
  ey: Pt;
}

export interface PlayableZone {
  id: string;
  label: string;
  degree: number;
  /** Bounding box of the zone (percent). */
  x: number;
  y: number;
  width: number;
  height: number;
  shape: ZoneShape;
  strike?: StrikeType;
  /** Exact outline of the zone (percent). Hit-testing and drawing use this. */
  poly?: Pt[];
  frame?: Frame;
  /** Where the zone's label is drawn. */
  labelAt?: Pt;
  /** String index for string zones (used by the vibrating-string animation). */
  index?: number;
  /** Relative pitch of this drum head when an instrument has several (bigger head = lower). */
  pitchScale?: number;
}

export interface DrumHead {
  id: string;
  kind: 'dayan' | 'bayan' | 'membrane' | 'metallic';
  label: string;
  /** Centre (percent of width / height). */
  cx: number;
  cy: number;
  /** Radii: rx as % of image width, ry as % of image height. */
  rx: number;
  ry: number;
  /** Rotation in degrees (clockwise). */
  rot: number;
}

export interface HoleSpec {
  id: string;
  x: number;
  y: number;
}

/**
 * What is playable on the instrument, as real geometry instead of loose boxes.
 * - strings: a fingerboard (fret mode: position along the neck = pitch) or a row of open strings
 * - drums: one or more drum heads (ellipses with rotation)
 * - holes: finger holes of a flute; `radius` is % of image width
 */
export type Geometry =
  | { kind: 'strings'; mode: 'fret' | 'open'; quad: Quad; strings: number; frets: number }
  | { kind: 'drums'; heads: DrumHead[] }
  | { kind: 'holes'; holes: HoleSpec[]; radius: number };

export interface RhythmStep {
  degree: number;
  beats: number;
}

export interface RhythmPattern {
  name: string;
  style: string;
  bpm: number;
  steps: RhythmStep[];
}

export interface InstrumentAnalysis {
  instrumentName: string;
  origin: string;
  era: Era;
  note: string;
  engineType: EngineType;
  acousticParams: AcousticParams;
  geometry: Geometry;
  rhythms?: RhythmPattern[];
}

export type BoardId = 'veena' | 'tabla' | 'bansuri' | 'sarangi';

export interface Instrument extends InstrumentAnalysis {
  id: string;
  source: 'board' | 'photo';
  aspect: number;
  imageUrl?: string;
  board?: BoardId;
  playableZones: PlayableZone[];
}
