import { useEffect, useRef } from 'react';
import type { AudioEngineManager } from '../audio/AudioEngineManager';

/** Subtle gold oscilloscope driven by the master AnalyserNode. */
export function WaveformStrip({ manager }: { manager: AudioEngineManager }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const analyser = manager.analyser;
    const data = new Uint8Array(analyser.fftSize);
    let raf = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = () => {
      const { width: w, height: h } = canvas;
      analyser.getByteTimeDomainData(data);
      g.clearRect(0, 0, w, h);
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(212,175,55,0)');
      grad.addColorStop(0.2, 'rgba(212,175,55,0.9)');
      grad.addColorStop(0.8, 'rgba(232,207,122,0.9)');
      grad.addColorStop(1, 'rgba(212,175,55,0)');
      g.strokeStyle = grad;
      g.lineWidth = 1.6 * (window.devicePixelRatio || 1);
      g.beginPath();
      const step = data.length / w;
      for (let x = 0; x < w; x++) {
        const v = (data[Math.floor(x * step)] - 128) / 128;
        const y = h / 2 + v * h * 0.48;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      raf = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [manager]);

  return <canvas ref={ref} className="block h-9 w-full" aria-hidden="true" />;
}
