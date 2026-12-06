import type { AcousticParams, Instrument, PlayableZone, StrikeType, ZoneShape } from '../types';
import { degreeToSemitone, swaraLabel } from './scales';

const baseParams: AcousticParams = {
  baseFrequency: 220,
  scaleName: 'Bilawal',
  scaleSemitones: [0, 2, 4, 5, 7, 9, 11],
  resonanceQ: 4,
  decay: 3,
  brightness: 0.6,
  harmonicRichness: 0.6,
  sympathetic: 0,
  buzz: 0,
  glide: 0.08,
  vibratoDepth: 10,
  pitchDrop: 0.2,
  bassFrequency: 0,
  percussionProfile: 'membrane',
};

function zone(
  id: string,
  scale: number[],
  degree: number,
  x: number,
  y: number,
  width: number,
  height: number,
  shape: ZoneShape = 'rect',
  strike?: StrikeType,
  label?: string,
): PlayableZone {
  return {
    id,
    label: label ?? swaraLabel(degreeToSemitone(scale, degree)),
    degree,
    x,
    y,
    width,
    height,
    shape,
    strike,
  };
}

/* ── Saraswati Veena ─────────────────────────────────────────────────────────────────────── */
const veenaParams: AcousticParams = {
  ...baseParams,
  baseFrequency: 196,
  scaleName: 'Mayamalavagowla',
  scaleSemitones: [0, 1, 4, 5, 7, 8, 11],
  resonanceQ: 4.5,
  decay: 4.5,
  brightness: 0.62,
  harmonicRichness: 0.7,
  sympathetic: 0.55,
  buzz: 0.18,
};
const veenaZones: PlayableZone[] = [
  ...Array.from({ length: 9 }, (_, i) =>
    zone(`fret${i}`, veenaParams.scaleSemitones, i, 30 + i * (60 / 9), 40, 60 / 9, 18),
  ),
  zone('chikari0', veenaParams.scaleSemitones, 0, 32, 60, 10, 12, 'ellipse'),
  zone('chikari1', veenaParams.scaleSemitones, 4, 44, 60, 10, 12, 'ellipse'),
  zone('chikari2', veenaParams.scaleSemitones, 7, 56, 60, 10, 12, 'ellipse'),
];

/* ── Tabla ───────────────────────────────────────────────────────────────────────────────── */
const tablaParams: AcousticParams = {
  ...baseParams,
  baseFrequency: 240,
  scaleName: 'Tuned to Sa',
  resonanceQ: 6,
  decay: 1.1,
  brightness: 0.7,
  harmonicRichness: 0.8,
  pitchDrop: 0.25,
  bassFrequency: 98,
  percussionProfile: 'harmonic',
};
const tablaZones: PlayableZone[] = [
  zone('bayan-ka', tablaParams.scaleSemitones, 0, 6, 34, 48, 48, 'ellipse', 'bayan_slap', 'Ka'),
  zone('bayan-ge', tablaParams.scaleSemitones, 0, 16, 44, 28, 28, 'ellipse', 'bayan_open', 'Ge'),
  zone('dayan-tin', tablaParams.scaleSemitones, 0, 50, 32, 40, 40, 'ellipse', 'dayan_rim', 'Tin'),
  zone('dayan-na', tablaParams.scaleSemitones, 0, 57, 39, 26, 26, 'ellipse', 'dayan_open', 'Na'),
  zone('dayan-ta', tablaParams.scaleSemitones, 0, 64, 46, 12, 12, 'ellipse', 'dayan_damp', 'Ta'),
];

/* ── Bansuri ─────────────────────────────────────────────────────────────────────────────── */
const bansuriParams: AcousticParams = {
  ...baseParams,
  baseFrequency: 293.66,
  scaleName: 'Yaman',
  scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
  resonanceQ: 3,
  decay: 1.2,
  brightness: 0.55,
  harmonicRichness: 0.18,
  glide: 0.07,
  vibratoDepth: 9,
};
// Highest note nearest the mouth, lowest at the open end (physical hole layout).
const bansuriZones: PlayableZone[] = Array.from({ length: 8 }, (_, i) =>
  zone(`hole${i}`, bansuriParams.scaleSemitones, 7 - i, 12 + i * 10.5, 36, 10.5, 28),
);

/* ── Sarangi ─────────────────────────────────────────────────────────────────────────────── */
const sarangiParams: AcousticParams = {
  ...baseParams,
  baseFrequency: 220,
  scaleName: 'Bhairav',
  scaleSemitones: [0, 1, 4, 5, 7, 8, 11],
  resonanceQ: 5,
  decay: 2.2,
  brightness: 0.5,
  harmonicRichness: 0.85,
  sympathetic: 0.3,
  glide: 0.11,
  vibratoDepth: 14,
};
// Neck: longest string (lowest pitch) near the pegs, pitch rises toward the body.
const sarangiZones: PlayableZone[] = [
  ...Array.from({ length: 8 }, (_, i) =>
    zone(`neck${i}`, sarangiParams.scaleSemitones, i, 38, 10 + i * 6.25, 24, 6.25),
  ),
  zone('open-sa', sarangiParams.scaleSemitones, 0, 34, 66, 14, 20, 'ellipse'),
  zone('open-pa', sarangiParams.scaleSemitones, 4, 52, 66, 14, 20, 'ellipse'),
];

export const PRESETS: Instrument[] = [
  {
    id: 'preset-veena',
    source: 'preset',
    presetArt: 'veena',
    aspect: 1,
    instrumentName: 'Saraswati Veena',
    origin: 'South India',
    era: 'Classical',
    note: 'A plucked lute with a gourd resonator, 24 frets and four melody strings. Its long sustain and sliding gamakas define Carnatic music.',
    engineType: 'plucked_string',
    acousticParams: veenaParams,
    playableZones: veenaZones,
  },
  {
    id: 'preset-tabla',
    source: 'preset',
    presetArt: 'tabla',
    aspect: 1,
    instrumentName: 'Tabla',
    origin: 'North India',
    era: 'Classical',
    note: 'A pair of hand drums: the tuned dayan and the bass bayan. Press the bayan lower for a deeper, bending Ge; use two fingers for Dha.',
    engineType: 'percussion',
    acousticParams: tablaParams,
    playableZones: tablaZones,
  },
  {
    id: 'preset-bansuri',
    source: 'preset',
    presetArt: 'bansuri',
    aspect: 1,
    instrumentName: 'Bansuri',
    origin: 'India',
    era: 'Ancient',
    note: 'A side-blown bamboo flute from the pastoral tradition. Slide your finger along the holes for smooth meend between notes.',
    engineType: 'wind',
    acousticParams: bansuriParams,
    playableZones: bansuriZones,
  },
  {
    id: 'preset-sarangi',
    source: 'preset',
    presetArt: 'sarangi',
    aspect: 1,
    instrumentName: 'Sarangi',
    origin: 'North India',
    era: 'Classical',
    note: 'A bowed, fretless lute prized for its vocal tone. Drag along the neck to glide between swaras; the bow rests on the open strings below.',
    engineType: 'bowed_string',
    acousticParams: sarangiParams,
    playableZones: sarangiZones,
  },
];
