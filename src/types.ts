export type EngineType = 'plucked_string' | 'bowed_string' | 'wind' | 'percussion';
export type Era = 'Ancient' | 'Classical' | 'Modern';
export type PercussionProfile = 'harmonic' | 'membrane' | 'metallic';
export type ZoneShape = 'rect' | 'ellipse';

/** Strike types understood by the percussion engine. */
export type StrikeType =
  | 'dayan_open' // Na / Ta — open ringing stroke on the treble drum
  | 'dayan_rim' // Tin — bright rim stroke
  | 'dayan_damp' // Ti / Te — centre (syahi) damped stroke
  | 'bayan_open' // Ge — bass drum with palm-pressure pitch bend
  | 'bayan_slap' // Ka / Ke — flat dry slap on bass drum
  | 'membrane' // generic drum (Mridangam, Dholak, Taiko…)
  | 'metallic'; // bells, ghatam, gongs

export interface AcousticParams {
  /** Tonic frequency in Hz. */
  baseFrequency: number;
  scaleName: string;
  /** Ascending semitone offsets from the tonic inside one octave (first value 0). */
  scaleSemitones: number[];
  /** Body / formant resonance Q, 0.5 – 12. */
  resonanceQ: number;
  /** Decay (plucked/percussion T60) or release feel (bowed/wind) in seconds. */
  decay: number;
  /** 0 – 1 brightness (filter cutoff). */
  brightness: number;
  /** 0 – 1 harmonic richness. */
  harmonicRichness: number;
  /** 0 – 1 sympathetic-string shimmer (sitar, veena, sarangi…). */
  sympathetic: number;
  /** 0 – 1 jawari-style buzz. */
  buzz: number;
  /** Portamento / meend time in seconds. */
  glide: number;
  /** Vibrato depth in cents. */
  vibratoDepth: number;
  /** 0 – 0.6 pitch fall on drum strikes. */
  pitchDrop: number;
  /** Bass drum fundamental for paired drums (bayan); 0 = unused. */
  bassFrequency: number;
  percussionProfile: PercussionProfile;
}

export interface PlayableZone {
  id: string;
  label: string;
  /** Scale degree: 0 = tonic, increasing = higher. Values ≥ scale length continue into the next octave. */
  degree: number;
  /** Bounding box in percent (0–100) of the stage. */
  x: number;
  y: number;
  width: number;
  height: number;
  shape: ZoneShape;
  strike?: StrikeType;
}

export interface InstrumentAnalysis {
  instrumentName: string;
  origin: string;
  era: Era;
  note: string;
  engineType: EngineType;
  acousticParams: AcousticParams;
  playableZones: PlayableZone[];
}

export type PresetArtId = 'veena' | 'tabla' | 'bansuri' | 'sarangi';

export interface Instrument extends InstrumentAnalysis {
  id: string;
  source: 'preset' | 'photo';
  /** Width / height of the stage. */
  aspect: number;
  imageUrl?: string;
  presetArt?: PresetArtId;
}
