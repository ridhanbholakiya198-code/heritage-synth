import type { Instrument } from '../types';

export interface Interaction {
  /** The instrument is blown, so the microphone can drive it. */
  canBlow: boolean;
  /** Fingers choose the note while you blow (flute, bansuri, shehnai). False for a shankha or horn. */
  needsFingers: boolean;
}

/** How a real player would play this instrument, derived from what was found in the photo. */
export function interactionOf(inst: Instrument): Interaction {
  if (inst.engineType !== 'wind') return { canBlow: false, needsFingers: false };
  const g = inst.geometry;
  const holes = g.kind === 'holes' ? g.holes.length : 0;
  const noHoles = inst.acousticParams.soundModel === 'conch' || holes <= 1;
  return { canBlow: true, needsFingers: !noHoles };
}
