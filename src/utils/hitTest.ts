import type { PlayableZone } from '../types';

/** Exact hit first (smallest area wins), then nearest zone within 6% padding so mobile taps stay reliable. */
export function zoneAt(zones: PlayableZone[], px: number, py: number): PlayableZone | null {
  let best: PlayableZone | null = null;
  let bestArea = Infinity;
  for (const z of zones) {
    if (px < z.x || px > z.x + z.width || py < z.y || py > z.y + z.height) continue;
    if (z.shape === 'ellipse') {
      const dx = (px - (z.x + z.width / 2)) / (z.width / 2);
      const dy = (py - (z.y + z.height / 2)) / (z.height / 2);
      if (dx * dx + dy * dy > 1) continue;
    }
    const area = z.width * z.height;
    if (area < bestArea) {
      best = z;
      bestArea = area;
    }
  }
  if (best) return best;

  const PAD = 6;
  let nearest: PlayableZone | null = null;
  let nearestDist = Infinity;
  for (const z of zones) {
    const cx = Math.max(z.x, Math.min(px, z.x + z.width));
    const cy = Math.max(z.y, Math.min(py, z.y + z.height));
    const d = Math.hypot(px - cx, py - cy);
    if (d <= PAD && d < nearestDist) {
      nearest = z;
      nearestDist = d;
    }
  }
  return nearest;
}
