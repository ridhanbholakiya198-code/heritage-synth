import type { EngineType, SoundModel } from '../types';

const NAMES: Array<[RegExp, SoundModel, EngineType]> = [
  [/shankh|sankh|conch|shell trumpet/i, 'conch', 'wind'],
  [/veena|vina|vīṇā/i, 'veena', 'plucked_string'],
  [/sitar|surbahar|sarod/i, 'sitar', 'plucked_string'],
  [/damaru|damru|damaruka|damaruga/i, 'damaru', 'percussion'],
  [/\bdhol\b|dhol \(|dhaak|dhak\b/i, 'dhol', 'percussion'],
  [/ravan|ravanhatta|ravanastron/i, 'ravanahatha', 'bowed_string'],
];

const ALL: SoundModel[] = ['generic', 'conch', 'veena', 'sitar', 'damaru', 'dhol', 'ravanahatha'];

/** Picks the instrument-specific voice from the identified name (most reliable) or the model's own hint. */
export function inferSoundModel(name: string, engine: EngineType, hint?: unknown): SoundModel {
  for (const [re, model, eng] of NAMES) if (eng === engine && re.test(name)) return model;
  const h = ALL.find((m) => m === hint);
  if (h && h !== 'generic') {
    const eng = NAMES.find((n) => n[1] === h)?.[2];
    if (eng === engine) return h;
  }
  return 'generic';
}
