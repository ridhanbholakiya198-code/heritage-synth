/**
 * Optional bank of REAL recordings. Drop audio files into public/samples/<pack>/ and list them in
 * public/samples/manifest.json (scripts/make-sample-manifest.py writes it for you). Gemini is told which
 * packs exist and picks the best match for the photographed instrument; with no match the synthesiser plays.
 */
export interface SamplePack {
  label?: string;
  /** Pitched notes: note name or MIDI number -> file, e.g. { "C4": "sitar/C4.mp3" }. */
  notes?: Record<string, string>;
  /** Unpitched strikes (drums): files chosen by head size, deepest first. */
  hits?: string[];
  /** Loop region in seconds for sustained instruments (wind, bowed). */
  loop?: [number, number];
}

export interface SampleManifest {
  packs: Record<string, SamplePack>;
}

let cached: Promise<SampleManifest> | null = null;

export function loadManifest(): Promise<SampleManifest> {
  if (!cached) {
    cached = fetch('samples/manifest.json')
      .then((r) => (r.ok ? (r.json() as Promise<SampleManifest>) : { packs: {} }))
      .catch(() => ({ packs: {} }));
  }
  return cached;
}

export async function getSamplePackKeys(): Promise<string[]> {
  const m = await loadManifest();
  return Object.keys(m.packs ?? {});
}

const NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C#4" -> MIDI 61. Plain numbers are accepted as MIDI. */
export function noteToMidi(n: string): number | null {
  if (/^\d+$/.test(n)) return Number(n);
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(n);
  if (!m) return null;
  return (Number(m[3]) + 1) * 12 + NAMES[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
