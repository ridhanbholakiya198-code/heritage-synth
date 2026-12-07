import { frameLocal, polyArea } from '../data/geometry';
import type { PlayableZone, Pt } from '../types';

function inPoly(poly: Pt[], px: number, py: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distToSegment(px: number, py: number, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

function distToPoly(poly: Pt[], px: number, py: number): number {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distToSegment(px, py, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

const areaCache = new WeakMap<PlayableZone, number>();
function areaOf(z: PlayableZone): number {
  let a = areaCache.get(z);
  if (a === undefined) {
    a = z.poly ? polyArea(z.poly) : z.width * z.height;
    areaCache.set(z, a);
  }
  return a;
}

function polyOf(z: PlayableZone): Pt[] {
  return (
    z.poly ?? [
      { x: z.x, y: z.y },
      { x: z.x + z.width, y: z.y },
      { x: z.x + z.width, y: z.y + z.height },
      { x: z.x, y: z.y + z.height },
    ]
  );
}

/**
 * The zone under the finger. Exact hit first (smallest area wins, so inner rings beat outer rings),
 * otherwise the nearest zone within a small finger-sized margin.
 */
export function zoneAt(zones: PlayableZone[], px: number, py: number, pad = 2.2): PlayableZone | null {
  let best: PlayableZone | null = null;
  let bestArea = Infinity;
  for (const z of zones) {
    if (!inPoly(polyOf(z), px, py)) continue;
    const a = areaOf(z);
    if (a < bestArea) {
      best = z;
      bestArea = a;
    }
  }
  if (best) return best;
  let near: PlayableZone | null = null;
  let nearD = Infinity;
  for (const z of zones) {
    const d = distToPoly(polyOf(z), px, py);
    if (d <= pad && d < nearD) {
      near = z;
      nearD = d;
    }
  }
  return near;
}

/** Touch position inside a zone, 0-1 on both axes. */
export function localIn(z: PlayableZone, px: number, py: number): { nx: number; ny: number } {
  if (z.frame) return frameLocal(z.frame, { x: px, y: py });
  return {
    nx: Math.min(1, Math.max(0, (px - z.x) / z.width)),
    ny: Math.min(1, Math.max(0, (py - z.y) / z.height)),
  };
}
