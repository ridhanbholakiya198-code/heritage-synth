import type { PlayableZone } from '../types';

/** Returns the smallest zone containing the point (so inner zones win over the drum rim around them). */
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
  return best;
}
