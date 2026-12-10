import { useEffect, useRef } from 'react';
import { fretEdges, quadPoint, stringV } from '../data/geometry';
import type { Geometry, Instrument, Pt } from '../types';

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

function backdrop(g: Ctx, w: number, h: number) {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2b1f17');
  bg.addColorStop(1, '#16100c');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // stone texture
  const r = rng(7);
  for (let i = 0; i < Math.round((w * h) / 900); i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '240,228,206' : '0,0,0'},${(0.015 + r() * 0.04).toFixed(3)})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2.2, 1 + r() * 2.2);
  }
  // lamp light from the upper left, like late sun through a doorway
  const lamp = g.createRadialGradient(w * 0.22, h * 0.08, 0, w * 0.22, h * 0.08, Math.max(w, h) * 0.9);
  lamp.addColorStop(0, 'rgba(242,176,76,0.22)');
  lamp.addColorStop(1, 'rgba(242,176,76,0)');
  g.fillStyle = lamp;
  g.fillRect(0, 0, w, h);
}

function vignette(g: Ctx, w: number, h: number) {
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
}

function drawNeck(g: Ctx, w: number, h: number, geo: Extract<Geometry, { kind: 'strings' }>, fretted: boolean, dpr: number) {
  const P = (u: number, v: number): Pt => {
    const p = quadPoint(geo.quad, u, v);
    return { x: (p.x * w) / 100, y: (p.y * h) / 100 };
  };
  const path = () => {
    const a = P(0, 0);
    g.beginPath();
    g.moveTo(a.x, a.y);
    for (const [u, v] of [[0, 1], [1, 1], [1, 0]] as const) {
      const p = P(u, v);
      g.lineTo(p.x, p.y);
    }
    g.closePath();
  };
  // cast shadow
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.65)';
  g.shadowBlur = 28 * dpr;
  g.shadowOffsetY = 10 * dpr;
  path();
  g.fillStyle = '#20130c';
  g.fill();
  g.restore();

  // wood
  const a = P(0.5, 0);
  const b = P(0.5, 1);
  const wood = g.createLinearGradient(a.x, a.y, b.x, b.y);
  if (fretted) {
    wood.addColorStop(0, '#3a2216');
    wood.addColorStop(0.5, '#4a2d1c');
    wood.addColorStop(1, '#2e1a10');
  } else {
    wood.addColorStop(0, '#7a5736');
    wood.addColorStop(0.5, '#936a42');
    wood.addColorStop(1, '#68482c');
  }
  path();
  g.fillStyle = wood;
  g.fill();

  // grain
  g.save();
  path();
  g.clip();
  const r = rng(11);
  for (let i = 0; i < 70; i++) {
    const v = r();
    const p0 = P(0, v);
    const p1 = P(1, v + (r() - 0.5) * 0.04);
    g.strokeStyle = r() > 0.5 ? `rgba(0,0,0,${(0.08 + r() * 0.14).toFixed(2)})` : `rgba(255,220,170,${(0.03 + r() * 0.05).toFixed(2)})`;
    g.lineWidth = (0.6 + r() * 1.2) * dpr;
    g.beginPath();
    g.moveTo(p0.x, p0.y);
    g.lineTo(p1.x, p1.y);
    g.stroke();
  }
  // soft sheen down the middle
  const sheen = g.createLinearGradient(a.x, a.y, b.x, b.y);
  sheen.addColorStop(0, 'rgba(255,230,190,0)');
  sheen.addColorStop(0.35, 'rgba(255,230,190,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,230,190,0.16)');
  sheen.addColorStop(0.65, 'rgba(255,230,190,0.10)');
  sheen.addColorStop(1, 'rgba(255,230,190,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, w, h);
  g.restore();

  // edges
  path();
  g.strokeStyle = 'rgba(240,228,206,0.22)';
  g.lineWidth = 1.2 * dpr;
  g.stroke();

  // brass frets
  if (fretted) {
    const edges = fretEdges(geo.frets, false);
    for (let k = 1; k < edges.length - 1; k++) {
      const p0 = P(edges[k], 0.0);
      const p1 = P(edges[k], 1.0);
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.lineWidth = 4 * dpr;
      g.beginPath();
      g.moveTo(p0.x, p0.y + 1.5 * dpr);
      g.lineTo(p1.x, p1.y + 1.5 * dpr);
      g.stroke();
      g.strokeStyle = '#c9a56e';
      g.lineWidth = 2.6 * dpr;
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p1.x, p1.y);
      g.stroke();
      g.strokeStyle = 'rgba(255,240,200,0.7)';
      g.lineWidth = 0.9 * dpr;
      g.beginPath();
      g.moveTo(p0.x, p0.y - 0.8 * dpr);
      g.lineTo(p1.x, p1.y - 0.8 * dpr);
      g.stroke();
    }
  }

  // strings at rest
  for (let i = 0; i < geo.strings; i++) {
    const v = stringV(i, geo.strings);
    const p0 = P(0, v);
    const p1 = P(1, v);
    const thick = (1.2 + (geo.strings - 1 - i) * 0.22) * dpr;
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = thick + 1.4 * dpr;
    g.beginPath();
    g.moveTo(p0.x + 1.2 * dpr, p0.y + 1.6 * dpr);
    g.lineTo(p1.x + 1.2 * dpr, p1.y + 1.6 * dpr);
    g.stroke();
    g.strokeStyle = '#e6d6b4';
    g.lineWidth = thick;
    g.beginPath();
    g.moveTo(p0.x, p0.y);
    g.lineTo(p1.x, p1.y);
    g.stroke();
  }
}

function ellipsePath(g: Ctx, cx: number, cy: number, rx: number, ry: number, rotDeg: number, k = 1) {
  g.beginPath();
  g.ellipse(cx, cy, rx * k, ry * k, (rotDeg * Math.PI) / 180, 0, Math.PI * 2);
}

function drawDrums(g: Ctx, w: number, h: number, geo: Extract<Geometry, { kind: 'drums' }>, dpr: number) {
  for (const d of geo.heads) {
    const cx = (d.cx * w) / 100;
    const cy = (d.cy * h) / 100;
    const rx = (d.rx * w) / 100;
    const ry = (d.ry * h) / 100;
    const metal = d.kind === 'metallic';

    g.save();
    g.shadowColor = 'rgba(0,0,0,0.7)';
    g.shadowBlur = 30 * dpr;
    g.shadowOffsetY = 14 * dpr;
    ellipsePath(g, cx, cy, rx, ry, d.rot, 1.04);
    g.fillStyle = '#1a0f09';
    g.fill();
    g.restore();

    // leather rim / braided edge
    const rim = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, rx * 0.2, cx, cy, rx * 1.05);
    rim.addColorStop(0, metal ? '#d6b36a' : '#a9703f');
    rim.addColorStop(1, metal ? '#7a5a22' : '#5a3418');
    ellipsePath(g, cx, cy, rx, ry, d.rot);
    g.fillStyle = rim;
    g.fill();
    if (!metal) {
      g.save();
      ellipsePath(g, cx, cy, rx, ry, d.rot);
      g.clip();
      const n = 44;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const t = (d.rot * Math.PI) / 180;
        const lx0 = Math.cos(a) * rx * 0.9;
        const ly0 = Math.sin(a) * ry * 0.9;
        const lx1 = Math.cos(a + 0.12) * rx * 1.02;
        const ly1 = Math.sin(a + 0.12) * ry * 1.02;
        const rot = (x: number, y: number) => ({ x: cx + x * Math.cos(t) - y * Math.sin(t), y: cy + x * Math.sin(t) + y * Math.cos(t) });
        const p0 = rot(lx0, ly0);
        const p1 = rot(lx1, ly1);
        g.strokeStyle = 'rgba(30,16,8,0.55)';
        g.lineWidth = 1.6 * dpr;
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke();
      }
      g.restore();
    }

    // skin
    const skin = g.createRadialGradient(cx - rx * 0.25, cy - ry * 0.3, rx * 0.05, cx, cy, rx * 0.9);
    if (metal) {
      skin.addColorStop(0, '#f0d58f');
      skin.addColorStop(1, '#a9822f');
    } else {
      skin.addColorStop(0, '#f1e5cb');
      skin.addColorStop(0.7, '#d9c49b');
      skin.addColorStop(1, '#b49a6c');
    }
    ellipsePath(g, cx, cy, rx, ry, d.rot, 0.86);
    g.fillStyle = skin;
    g.fill();
    g.strokeStyle = 'rgba(40,22,10,0.5)';
    g.lineWidth = 1.4 * dpr;
    g.stroke();

    // syahi, the black tuning paste
    if (d.kind === 'dayan' || d.kind === 'bayan') {
      const k = d.kind === 'dayan' ? 0.38 : 0.34;
      const sy = g.createRadialGradient(cx - rx * 0.08, cy - ry * 0.1, 0, cx, cy, rx * k);
      sy.addColorStop(0, '#3a3a3c');
      sy.addColorStop(0.35, '#121111');
      sy.addColorStop(1, '#050505');
      ellipsePath(g, cx, cy, rx, ry, d.rot, k);
      g.fillStyle = sy;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.1)';
      g.lineWidth = 1 * dpr;
      g.stroke();
    }

    // light catching the rim
    g.save();
    ellipsePath(g, cx, cy, rx, ry, d.rot, 0.99);
    g.strokeStyle = 'rgba(255,230,180,0.28)';
    g.lineWidth = 1.6 * dpr;
    g.setLineDash([rx * 0.9, rx * 5]);
    g.lineDashOffset = -rx * 0.4;
    g.stroke();
    g.restore();
  }
}

function drawFlute(g: Ctx, w: number, h: number, geo: Extract<Geometry, { kind: 'holes' }>, dpr: number) {
  const xs = geo.holes.map((p) => p.x);
  const cx = ((xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length)) * w) / 100;
  const tubeW = geo.radius * 3.7 * (w / 100);
  const top = h * 0.045;
  const bottom = h * 0.965;
  const x0 = cx - tubeW / 2;

  g.save();
  g.shadowColor = 'rgba(0,0,0,0.7)';
  g.shadowBlur = 26 * dpr;
  g.shadowOffsetX = 10 * dpr;
  g.fillStyle = '#2a1a0c';
  g.fillRect(x0, top, tubeW, bottom - top);
  g.restore();

  const bam = g.createLinearGradient(x0, 0, x0 + tubeW, 0);
  bam.addColorStop(0, '#6f4a22');
  bam.addColorStop(0.22, '#b98b4c');
  bam.addColorStop(0.45, '#e2bb77');
  bam.addColorStop(0.75, '#a67a3e');
  bam.addColorStop(1, '#5b3a18');
  g.fillStyle = bam;
  g.fillRect(x0, top, tubeW, bottom - top);

  // fibres
  const r = rng(23);
  g.save();
  g.beginPath();
  g.rect(x0, top, tubeW, bottom - top);
  g.clip();
  for (let i = 0; i < 90; i++) {
    const x = x0 + r() * tubeW;
    const y = top + r() * (bottom - top);
    g.strokeStyle = r() > 0.5 ? 'rgba(60,36,12,0.22)' : 'rgba(255,235,190,0.12)';
    g.lineWidth = (0.5 + r()) * dpr;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 2 * dpr, y + 18 * dpr + r() * 40 * dpr);
    g.stroke();
  }
  // bamboo nodes
  for (const f of [0.3, 0.58, 0.82]) {
    const y = top + (bottom - top) * f;
    g.fillStyle = 'rgba(52,30,10,0.55)';
    g.fillRect(x0, y, tubeW, 3 * dpr);
    g.fillStyle = 'rgba(255,230,180,0.25)';
    g.fillRect(x0, y + 3 * dpr, tubeW, 1.4 * dpr);
  }
  // silk wraps at both ends
  for (const [y0, y1] of [[top, top + h * 0.03], [bottom - h * 0.03, bottom]] as const) {
    const silk = g.createLinearGradient(x0, 0, x0 + tubeW, 0);
    silk.addColorStop(0, '#5b1d12');
    silk.addColorStop(0.5, '#a63b25');
    silk.addColorStop(1, '#4a160d');
    g.fillStyle = silk;
    g.fillRect(x0, y0, tubeW, y1 - y0);
  }
  g.restore();

  // blowing hole
  const my = top + h * 0.075;
  const mh = geo.radius * 1.5 * (w / 100);
  const mouth = g.createRadialGradient(cx, my, 0, cx, my, mh);
  mouth.addColorStop(0, '#0c0704');
  mouth.addColorStop(1, '#2a1a0b');
  g.beginPath();
  g.ellipse(cx, my, mh * 0.7, mh, 0, 0, Math.PI * 2);
  g.fillStyle = mouth;
  g.fill();
  g.strokeStyle = 'rgba(255,230,180,0.3)';
  g.lineWidth = 1.2 * dpr;
  g.stroke();

  // finger holes
  for (const p of geo.holes) {
    const hx = (p.x * w) / 100;
    const hy = (p.y * h) / 100;
    const hr = (geo.radius * w) / 100;
    const hole = g.createRadialGradient(hx, hy - hr * 0.2, hr * 0.1, hx, hy, hr);
    hole.addColorStop(0, '#050301');
    hole.addColorStop(0.8, '#1d1209');
    hole.addColorStop(1, '#3b2512');
    g.beginPath();
    g.arc(hx, hy, hr, 0, Math.PI * 2);
    g.fillStyle = hole;
    g.fill();
    g.beginPath();
    g.arc(hx, hy, hr, 0.15 * Math.PI, 0.85 * Math.PI);
    g.strokeStyle = 'rgba(255,225,170,0.4)';
    g.lineWidth = 1.4 * dpr;
    g.stroke();
  }
}

function drawConch(g: Ctx, w: number, h: number, dpr: number) {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = w * 0.34;
  const ry = h * 0.27;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.65)';
  g.shadowBlur = 28 * dpr;
  g.shadowOffsetY = 10 * dpr;
  const shell = g.createRadialGradient(cx - rx * 0.25, cy - ry * 0.25, rx * 0.1, cx, cy, Math.max(rx, ry));
  shell.addColorStop(0, '#f7ebd5');
  shell.addColorStop(0.55, '#dcc59e');
  shell.addColorStop(1, '#8d6e46');
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, -0.18, 0, Math.PI * 2);
  g.fillStyle = shell;
  g.fill();
  g.restore();

  // spiral aperture ridges
  g.strokeStyle = 'rgba(70,45,20,0.35)';
  g.lineWidth = 1.6 * dpr;
  for (let i = 1; i <= 4; i++) {
    g.beginPath();
    g.ellipse(cx + rx * 0.12 * i * 0.35, cy, rx * (0.72 - i * 0.13), ry * (0.72 - i * 0.13), -0.18, 0, Math.PI * 2);
    g.stroke();
  }
}

export function drawBoard(g: Ctx, w: number, h: number, inst: Instrument, dpr: number) {
  backdrop(g, w, h);
  const geo = inst.geometry;
  if (geo.kind === 'strings') drawNeck(g, w, h, geo, inst.engineType === 'plucked_string' && geo.mode !== 'open', dpr);
  else if (geo.kind === 'drums') drawDrums(g, w, h, geo, dpr);
  else if (geo.holes.length <= 1) drawConch(g, w, h, dpr);
  else drawFlute(g, w, h, geo, dpr);
  vignette(g, w, h);
}

/** Static art for a practice board. It is drawn from the same geometry that makes the sound. */
export function BoardArt({ instrument, className }: { instrument: Instrument; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const g = canvas.getContext('2d');
      if (g) drawBoard(g, canvas.width, canvas.height, instrument, dpr);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [instrument]);
  return <canvas ref={ref} className={className ?? 'absolute inset-0 h-full w-full'} aria-hidden="true" />;
}
