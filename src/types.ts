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

export type SoundModel = 'generic' | 'conch' | 'veena' | 'sitar' | 'damaru' | 'dhol';

export interface AcousticParams {
  /** Instrument-specific voice. Falls back to the generic engine sound. */
  soundModel?: SoundModel;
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
