import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

let last = 0;

/** Short, throttled tactile tick for plucks and drum strikes. */
export function tick(): void {
  const now = performance.now();
  if (now - last < 35) return;
  last = now;
  try {
    if (Capacitor.isNativePlatform()) {
      Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(8);
    }
  } catch {
    /* haptics are optional */
  }
}
