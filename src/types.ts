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

export interface AcousticParams {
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

export interface PlayableZone {
  id: string;
  label: string;
  degree: number;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: ZoneShape;
  strike?: StrikeType;
}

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
  playableZones: PlayableZone[];
  rhythms?: RhythmPattern[];
}

export type PresetArtId = 'veena' | 'tabla' | 'bansuri' | 'sarangi';

export interface Instrument extends InstrumentAnalysis {
  id: string;
  source: 'preset' | 'photo';
  aspect: number;
  imageUrl?: string;
  presetArt?: PresetArtId;
}
