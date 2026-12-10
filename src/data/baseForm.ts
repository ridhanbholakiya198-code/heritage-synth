import { zonesFor } from './geometry';
import type { Geometry, Instrument } from '../types';

/**
 * Converts any photographed instrument into a clean, full-size, symmetrical Base Form
 * (no background photo) so every string, fret, drumhead, or hole is cleanly laid out.
 */
export function toBaseFormInstrument(inst: Instrument): Instrument {
  const geo = inst.geometry;
  let cleanGeo: Geometry = geo;
  let aspect = inst.aspect;

  if (geo.kind === 'strings') {
    aspect = 0.62;
    if (geo.mode === 'open') {
      cleanGeo = {
        kind: 'strings',
        mode: 'open',
        quad: [
          { x: 14, y: 12 },
          { x: 86, y: 12 },
          { x: 86, y: 88 },
          { x: 14, y: 88 },
        ],
        strings: geo.strings,
        frets: 1,
      };
    } else {
      cleanGeo = {
        kind: 'strings',
        mode: 'fret',
        quad: [
          { x: 26, y: 7 },
          { x: 74, y: 7 },
          { x: 78, y: 92 },
          { x: 22, y: 92 },
        ],
        strings: geo.strings,
        frets: geo.frets,
      };
    }
  } else if (geo.kind === 'drums') {
    aspect = 1;
    if (geo.heads.length <= 1) {
      const h = geo.heads[0];
      cleanGeo = {
        kind: 'drums',
        heads: [
          {
            id: h?.id ?? 'drum-0',
            kind: h?.kind ?? 'membrane',
            label: h?.label ?? inst.instrumentName,
            cx: 50,
            cy: 50,
            rx: 32,
            ry: 32,
            rot: 0,
            pitchScale: h?.pitchScale,
          },
        ],
      };
    } else {
      const firstTwo = geo.heads.slice(0, 2);
      cleanGeo = {
        kind: 'drums',
        heads: firstTwo.map((h, idx) => ({
          ...h,
          cx: idx === 0 ? 28 : 72,
          cy: idx === 0 ? 54 : 50,
          rx: idx === 0 ? 22 : 20,
          ry: idx === 0 ? 22 : 20,
          rot: 0,
        })),
      };
    }
  } else {
    // holes: either single-zone conch/horn or multi-hole flute
    if (geo.holes.length <= 1) {
      aspect = 1;
      const h = geo.holes[0];
      cleanGeo = {
        kind: 'holes',
        radius: 22,
        holes: [{ id: h?.id ?? 'hole-0', x: 50, y: 50 }],
      };
    } else {
      aspect = 0.62;
      const n = geo.holes.length;
      const startY = 24;
      const endY = 86;
      const step = n > 1 ? (endY - startY) / (n - 1) : 0;
      cleanGeo = {
        kind: 'holes',
        radius: Math.min(7, Math.max(4.5, 42 / n)),
        holes: geo.holes.map((h, i) => ({
          id: h.id,
          x: 50,
          y: startY + i * step,
        })),
      };
    }
  }

  const baseInst: Instrument = {
    ...inst,
    aspect,
    imageUrl: undefined,
    geometry: cleanGeo,
  };
  return {
    ...baseInst,
    playableZones: zonesFor(baseInst, aspect),
  };
}
