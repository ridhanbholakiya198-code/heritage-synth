import { useEffect, useRef } from 'react';
import type { BreathInput } from '../audio/BreathInput';

/** Live strength of the blow, so you can see the microphone is hearing you. */
export function BreathMeter({ input }: { input: BreathInput }) {
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (bar.current) bar.current.style.width = `${Math.round(input.level * 100)}%`;
      if (label.current) {
        const silent = !input.calibrating && input.readyAt > 0 && performance.now() - input.readyAt > 2500 && input.maxRms < 0.0008;
        label.current.textContent = input.calibrating
          ? 'Stay quiet for a second…'
          : silent
            ? 'The mic is silent. Check the microphone permission.'
            : input.level > 0.14
              ? 'Blowing'
              : 'Blow into the mic';
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [input]);

  return (
    <div className="min-w-0 flex-1">
      <span ref={label} className="block truncate font-ui text-[12px] leading-tight text-sand" />
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-night-600">
        <div ref={bar} className="h-full rounded-full bg-marigold" style={{ width: '0%', transition: 'width 40ms linear' }} />
      </div>
    </div>
  );
}
