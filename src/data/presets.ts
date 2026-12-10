import type { AcousticParams, Geometry, Instrument } from '../types';
import { zonesFor } from './geometry';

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

const veenaParams: AcousticParams = {
  ...baseParams,
  baseFrequency: 196,
  scaleName: 'Mayamalavagowla',
  scaleSemitones: [0, 1, 4, 5, 7, 8, 11],
  resonanceQ: 4.5,
  decay: 4.5,
  brightness: 0.48,
  harmonicRichness: 0.65,
  sympathetic: 0.55,
  buzz: 0.12,
};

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

const bansuriParams: AcousticParams = {
  ...baseParams,
  baseFrequency: 293.66,
  scaleName: 'Yaman',
  scaleSemitones: [0, 2, 4, 6, 7, 9, 11],
  resonanceQ: 3,
  decay: 1.2,
  brightness: 0.42,
  harmonicRichness: 0.12,
  glide: 0.07,
  vibratoDepth: 9,
};

const sarangiParams: AcousticParams = {
  ...baseParams,
  soundModel: 'sarangi',
  baseFrequency: 220,
  scaleName: 'Bhairav',
  scaleSemitones: [0, 1, 4, 5, 7, 8, 11],
  resonanceQ: 5,
  decay: 2.2,
  brightness: 0.42,
  harmonicRichness: 0.72,
  sympathetic: 0.3,
  glide: 0.11,
  vibratoDepth: 14,
};

/* Practice boards: honest playing surfaces (no fake instrument drawings). Geometry drives both sound and visuals. */

const veenaGeometry: Geometry = {
  kind: 'strings',
  mode: 'fret',
  quad: [{ x: 36, y: 7 }, { x: 64, y: 7 }, { x: 70, y: 92 }, { x: 30, y: 92 }],
  strings: 4,
  frets: 12,
};

const sarangiGeometry: Geometry = {
  kind: 'strings',
  mode: 'fret',
  quad: [{ x: 40, y: 7 }, { x: 60, y: 7 }, { x: 63, y: 90 }, { x: 37, y: 90 }],
  strings: 3,
  frets: 9,
};

const tablaGeometry: Geometry = {
  kind: 'drums',
  heads: [
    { id: 'bayan', kind: 'bayan', label: 'Bayan', cx: 28, cy: 56, rx: 24, ry: 24, rot: 0 },
    { id: 'dayan', kind: 'dayan', label: 'Dayan', cx: 73, cy: 50, rx: 21, ry: 21, rot: 0 },
  ],
};

const bansuriGeometry: Geometry = {
  kind: 'holes',
  radius: 6.4,
  holes: Array.from({ length: 7 }, (_, i) => ({ id: `hole-${i}`, x: 50, y: 26 + i * 10.4 })),
};

function board(
  i: Omit<Instrument, 'playableZones' | 'source'>,
): Instrument {
  return { ...i, source: 'board', playableZones: zonesFor(i, i.aspect) };
}

export const PRESETS: Instrument[] = [
  board({
    id: 'board-veena',
    board: 'veena',
    aspect: 0.62,
    instrumentName: 'Veena board',
    origin: 'South India',
    era: 'Classical',
    note: 'Twelve frets, four melody strings. Press a fret and pluck: pitch rises as you move toward the body.',
    engineType: 'plucked_string',
    acousticParams: veenaParams,
    geometry: veenaGeometry,
  }),
  board({
    id: 'board-tabla',
    board: 'tabla',
    aspect: 1,
    instrumentName: 'Tabla pair',
    origin: 'North India',
    era: 'Classical',
    note: 'Bayan on the left, dayan on the right. Rim, skin and the black centre each give a different stroke.',
    engineType: 'percussion',
    acousticParams: tablaParams,
    geometry: tablaGeometry,
  }),
  board({
    id: 'board-bansuri',
    board: 'bansuri',
    aspect: 0.62,
    instrumentName: 'Bansuri board',
    origin: 'India',
    era: 'Ancient',
    note: 'Seven finger holes. Slide your finger down the bamboo for a smooth meend between notes.',
    engineType: 'wind',
    acousticParams: bansuriParams,
    geometry: bansuriGeometry,
  }),
  board({
    id: 'board-sarangi',
    board: 'sarangi',
    aspect: 0.62,
    instrumentName: 'Sarangi board',
    origin: 'North India',
    era: 'Classical',
    note: 'A fretless neck with a bowed tone. Press and drag along the strings to glide between swaras.',
    engineType: 'bowed_string',
    acousticParams: sarangiParams,
    geometry: sarangiGeometry,
  }),
];
