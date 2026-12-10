import { useEffect, useRef } from 'react';

/**
 * The one showpiece on the home screen: a Newar temple skyline at dusk (after the Bhaktapur squares in
 * "Little Buddha") with five strings stretched across it. Touch a string and it rings.
 */
export function HeroScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    let raf = 0;
    let dpr = 1;
    let scene: HTMLCanvasElement | null = null;
    const amps = [0, 0, 0, 0, 0];
    const STR_Y = [0.56, 0.64, 0.72, 0.8, 0.88];
    let last = performance.now();

    const pagoda = (c: CanvasRenderingContext2D, cx: number, base: number, w: number, tiers: number, fill: string) => {
      c.fillStyle = fill;
      const bodyH = w * 0.34;
      c.fillRect(cx - w * 0.3, base - bodyH, w * 0.6, bodyH);
      let y = base - bodyH;
      let tw = w;
      for (let i = 0; i < tiers; i++) {
        const th = w * 0.2;
        c.beginPath();
        c.moveTo(cx - tw / 2 - w * 0.07, y + th * 0.25);
        c.quadraticCurveTo(cx - tw * 0.32, y + th * 0.5, cx - tw * 0.3, y);
        c.lineTo(cx + tw * 0.3, y);
        c.quadraticCurveTo(cx + tw * 0.32, y + th * 0.5, cx + tw / 2 + w * 0.07, y + th * 0.25);
        c.lineTo(cx + tw / 2, y + th * 0.4);
        c.lineTo(cx - tw / 2, y + th * 0.4);
        c.closePath();
        c.fill();
        c.fillRect(cx - tw * 0.26, y + th * 0.4, tw * 0.52, th * 0.45);
        y -= th * 0.8;
        tw *= 0.78;
      }
      c.beginPath();
      c.moveTo(cx - w * 0.05, y + w * 0.04);
      c.lineTo(cx, y - w * 0.22);
      c.lineTo(cx + w * 0.05, y + w * 0.04);
      c.closePath();
      c.fill();
    };

    const buildScene = () => {
      const W = canvas.width;
      const H = canvas.height;
      const s = document.createElement('canvas');
      s.width = W;
      s.height = H;
      const c = s.getContext('2d');
      if (!c) return;
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#6f9f9d');
      sky.addColorStop(0.42, '#c9c3a4');
      sky.addColorStop(0.7, '#eaa774');
      sky.addColorStop(1, '#b4573a');
      c.fillStyle = sky;
      c.fillRect(0, 0, W, H);
      const sun = c.createRadialGradient(W * 0.7, H * 0.5, 0, W * 0.7, H * 0.5, W * 0.5);
      sun.addColorStop(0, 'rgba(255,222,160,0.85)');
      sun.addColorStop(1, 'rgba(255,222,160,0)');
      c.fillStyle = sun;
      c.fillRect(0, 0, W, H);
      const ground = H * 0.9;
      pagoda(c, W * 0.2, ground, W * 0.2, 3, 'rgba(120,84,66,0.55)');
      pagoda(c, W * 0.74, ground, W * 0.24, 4, 'rgba(98,64,48,0.7)');
      pagoda(c, W * 0.46, ground, W * 0.3, 3, '#4b2e22');
      // temple plinth steps
      for (let i = 0; i < 4; i++) {
        c.fillStyle = ['#3a251b', '#2e1d15', '#23160f', '#1a100b'][i];
        const y = ground - H * 0.03 + i * H * 0.045;
        c.fillRect(0, y, W, H - y);
      }
      const v = c.createLinearGradient(0, 0, 0, H);
      v.addColorStop(0, 'rgba(20,16,13,0.35)');
      v.addColorStop(0.35, 'rgba(20,16,13,0)');
      v.addColorStop(1, 'rgba(20,16,13,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, W, H);
      scene = s;
    };

    const resize = () => {
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      buildScene();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const W = canvas.width;
      const H = canvas.height;
      if (scene) g.drawImage(scene, 0, 0);
      const t = now / 1000;
      STR_Y.forEach((fy, i) => {
        amps[i] *= Math.exp(-dt * 2.2);
        const amp = amps[i];
        const y0 = H * fy;
        const breathe = Math.sin(t * 0.9 + i) * 0.8 * dpr;
        g.save();
        if (amp > 0.03) {
          g.shadowColor = 'rgba(255,214,140,0.9)';
          g.shadowBlur = 12 * dpr * amp;
        }
        g.strokeStyle = amp > 0.03 ? 'rgba(255,230,180,0.95)' : 'rgba(240,228,206,0.72)';
        g.lineWidth = (1.1 + (4 - i) * 0.18) * dpr;
        g.beginPath();
        const steps = 36;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const off = Math.sin(Math.PI * u) * (breathe + amp * 9 * dpr * Math.sin(t * 55 + i * 1.7));
          const x = u * W;
          if (s === 0) g.moveTo(x, y0 + off);
          else g.lineTo(x, y0 + off);
        }
        g.stroke();
        g.restore();
      });
    };
    raf = requestAnimationFrame(draw);

    const pluck = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const fy = (e.clientY - r.top) / r.height;
      let best = 0;
      let bd = Infinity;
      STR_Y.forEach((y, i) => {
        const d = Math.abs(y - fy);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (bd < 0.1) amps[best] = 1;
    };
    const slide = (e: PointerEvent) => {
      if (e.buttons || e.pointerType === 'touch') pluck(e);
    };
    canvas.addEventListener('pointerdown', pluck);
    canvas.addEventListener('pointermove', slide);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', pluck);
      canvas.removeEventListener('pointermove', slide);
    };
  }, []);

  return <canvas ref={ref} className="block h-full w-full touch-none" aria-label="Strings stretched across a temple at dusk. Touch one." />;
}
