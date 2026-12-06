import type { PlayableZone } from '../types';

export interface ScalePreset {
  id: string;
  name: string;
  semitones: number[];
}

/** Raga / scale choices offered in the performance bar. */
export const SCALE_PRESETS: ScalePreset[] = [
  { id: 'bilawal', name: 'Bilawal (Major)', semitones: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'yaman', name: 'Yaman', semitones: [0, 2, 4, 6, 7, 9, 11] },
  { id: 'bhairav', name: 'Bhairav', semitones: [0, 1, 4, 5, 7, 8, 11] },
  { id: 'kafi', name: 'Kafi', semitones: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'todi', name: 'Todi', semitones: [0, 1, 3, 6, 7, 8, 11] },
  { id: 'bhoopali', name: 'Bhoopali (Pentatonic)', semitones: [0, 2, 4, 7, 9] },
  { id: 'malkauns', name: 'Malkauns', semitones: [0, 3, 5, 8, 10] },
  { id: 'chromatic', name: 'Chromatic', semitones: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

const SWARA = ['Sa', 'Re♭', 'Re', 'Ga♭', 'Ga', 'Ma', 'Ma♯', 'Pa', 'Dha♭', 'Dha', 'Ni♭', 'Ni'];

/** Maps a scale degree (may exceed the scale length or be negative) to semitones above the tonic. */
export function degreeToSemitone(scale: number[], degree: number): number {
  const len = scale.length || 1;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return (scale[idx] ?? 0) + 12 * oct;
}

export function swaraLabel(semitone: number): string {
  const octave = Math.floor(semitone / 12);
  const name = SWARA[((semitone % 12) + 12) % 12];
  if (octave > 0) return name + '′'.repeat(Math.min(octave, 3));
  if (octave < 0) return name + '˷'.repeat(Math.min(-octave, 3));
  return name;
}

/**
 * Label shown on a zone. Percussion strokes keep their bol; melodic zones keep the model's label
 * while the instrument's own scale is active and switch to swara names after a raga change.
 */
export function zoneLabel(zone: PlayableZone, scale: number[], usingDefaultScale: boolean): string {
  if (zone.strike) return zone.label;
  if (usingDefaultScale && zone.label) return zone.label;
  return swaraLabel(degreeToSemitone(scale, zone.degree));
}
