import { resolveVoice } from './voice';
import type { EngineType, Instrument, PlayableZone, RhythmPattern } from '../types';

export function defaultRhythmsFor(engine: EngineType): RhythmPattern[] {
  switch (engine) {
    case 'percussion':
      return [
        {
          name: 'Teental (16-Beat)',
          style: 'Hindustani Classical',
          bpm: 112,
          steps: [
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1 }, { degree: 0, beats: 1 },
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1 }, { degree: 0, beats: 1 },
            { degree: 3, beats: 1 }, { degree: 4, beats: 1 }, { degree: 2, beats: 1 }, { degree: 1, beats: 1 },
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1 }, { degree: 0, beats: 1 },
          ],
        },
        {
          name: 'Keherwa Groove',
          style: 'Folk 8-Beat',
          bpm: 120,
          steps: [
            { degree: 0, beats: 1 }, { degree: 3, beats: 0.5 }, { degree: 1, beats: 0.5 },
            { degree: 2, beats: 1 }, { degree: 4, beats: 1 },
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 },
          ],
        },
      ];
    case 'wind':
      return [
        {
          name: 'Pahadi Folk Dhun',
          style: 'Himalayan Melody',
          bpm: 92,
          steps: [
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1.5 }, { degree: 4, beats: 0.5 },
            { degree: 5, beats: 1 }, { degree: 4, beats: 1 }, { degree: 2, beats: 1 }, { degree: 1, beats: 1 },
            { degree: 0, beats: 2 },
          ],
        },
        {
          name: 'Alap Phrase',
          style: 'Slow Meditative',
          bpm: 72,
          steps: [
            { degree: 0, beats: 2 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 },
            { degree: 4, beats: 2 }, { degree: 2, beats: 1 }, { degree: 0, beats: 2 },
          ],
        },
      ];
    case 'bowed_string':
      return [
        {
          name: 'Bhairav Bandish',
          style: 'Morning Raga',
          bpm: 84,
          steps: [
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 },
            { degree: 4, beats: 1.5 }, { degree: 5, beats: 0.5 }, { degree: 4, beats: 1 }, { degree: 2, beats: 1 },
            { degree: 1, beats: 1 }, { degree: 0, beats: 2 },
          ],
        },
        {
          name: 'Jod Flow',
          style: 'Rhythmic Pulse',
          bpm: 108,
          steps: [
            { degree: 0, beats: 1 }, { degree: 2, beats: 1 }, { degree: 4, beats: 1 }, { degree: 2, beats: 1 },
            { degree: 3, beats: 1 }, { degree: 1, beats: 1 }, { degree: 0, beats: 2 },
          ],
        },
      ];
    default:
      return [
        {
          name: 'Raga Yaman Gat',
          style: 'Classical Pluck',
          bpm: 104,
          steps: [
            { degree: 0, beats: 1 }, { degree: 1, beats: 1 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 },
            { degree: 4, beats: 1 }, { degree: 2, beats: 1 }, { degree: 4, beats: 1 }, { degree: 6, beats: 1 },
            { degree: 5, beats: 1 }, { degree: 4, beats: 1 }, { degree: 2, beats: 1 }, { degree: 0, beats: 1 },
          ],
        },
        {
          name: 'Jhala Riff',
          style: 'Fast Finale',
          bpm: 136,
          steps: [
            { degree: 0, beats: 0.5 }, { degree: 4, beats: 0.5 }, { degree: 2, beats: 0.5 }, { degree: 4, beats: 0.5 },
            { degree: 3, beats: 0.5 }, { degree: 4, beats: 0.5 }, { degree: 5, beats: 0.5 }, { degree: 4, beats: 0.5 },
            { degree: 2, beats: 1 }, { degree: 0, beats: 1 },
          ],
        },
      ];
  }
}

const LONG_BLAST: RhythmPattern = {
  name: 'Long blast',
  style: 'One sustained note',
  bpm: 50,
  steps: [{ degree: 0, beats: 8 }],
};

export function getInstrumentRhythms(inst: Instrument): RhythmPattern[] {
  // an instrument that gives a single note (shankha, horn) never plays a melody
  if (inst.acousticParams.soundModel === 'conch' || /shankh|sankh|conch|shell trumpet/i.test(inst.instrumentName) || resolveVoice(inst.acousticParams, inst.engineType).single >= 0.5 || (inst.engineType === 'wind' && inst.playableZones.length === 1)) {
    return [LONG_BLAST];
  }
  return inst.rhythms && inst.rhythms.length > 0 ? inst.rhythms : defaultRhythmsFor(inst.engineType);
}

export function resolveZoneForDegree(zones: PlayableZone[], degree: number): PlayableZone | null {
  if (!zones.length) return null;
  const exact = zones.find((z) => z.degree === degree);
  if (exact) return exact;
  const sorted = [...zones].sort((a, b) => a.degree - b.degree);
  const idx = ((Math.round(degree) % sorted.length) + sorted.length) % sorted.length;
  return sorted[idx];
}
