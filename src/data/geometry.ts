import type {
  SoundModel,
  DrumHead,
  EngineType,
  Frame,
  Geometry,
  Instrument,
  InstrumentAnalysis,
  PercussionProfile,
  PlayableZone,
  Pt,
  Quad,
  StrikeType,
} from '../types';
import { degreeToSemitone, swaraLabel } from './scales';

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Point on a quad: u runs from the start edge to the end edge, v runs across (0 = left string, 1 = right string). */
export function quadPoint(q: Quad, u: number, v: number): Pt {
  return lerp(lerp(q[0], q[3], u), lerp(q[1], q[2], u), v);
}

/** Fret boundaries along the neck, 0 → 1. Frets bunch up toward the body like a real fingerboard. */
export function fretEdges(n: number, equal: boolean): number[] {
  if (equal) return Array.from({ length: n + 1 }, (_, k) => k / n);
  const total = 1 - Math.pow(2, -n / 12);
  return Array.from({ length: n + 1 }, (_, k) => (1 - Math.pow(2, -k / 12)) / total);
}

export function stringV(i: number, n: number): number {
  return (i + 0.5) / Math.max(1, n);
}

export function stringLines(g: Extract<Geometry, { kind: 'strings' }>): Array<{ a: Pt; b: Pt }> {
  return Array.from({ length: g.strings }, (_, i) => ({
    a: quadPoint(g.quad, 0, stringV(i, g.strings)),
    b: quadPoint(g.quad, 1, stringV(i, g.strings)),
  }));
}

function bboxOf(poly: Pt[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function polyArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

function centroid(poly: Pt[]): Pt {
  const n = poly.length || 1;
  return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
}

/** Outline of a (rotated) ellipse. Rotation happens in pixel space, so it stays a true ellipse. */
export function ellipsePoly(cx: number, cy: number, rx: number, ry: number, rotDeg: number, aspect: number, k = 1, steps = 32): Pt[] {
  const t = (rotDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const out: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    const ex = rx * aspect * k * Math.cos(a);
    const ey = ry * k * Math.sin(a);
    out.push({ x: cx + (ex * c - ey * s) / aspect, y: cy + (ex * s + ey * c) });
  }
  return out;
}

function ellipseFrame(cx: number, cy: number, rx: number, ry: number, rotDeg: number, aspect: number): Frame {
  const t = (rotDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const ex = { x: 2 * rx * c, y: 2 * rx * aspect * s };
  const ey = { x: (-2 * ry * s) / aspect, y: 2 * ry * c };
  return { o: { x: cx - ex.x / 2 - ey.x / 2, y: cy - ex.y / 2 - ey.y / 2 }, ex, ey };
}

/** Local (0-1) coordinates of a point inside a zone's frame. */
export function frameLocal(frame: Frame, p: Pt): { nx: number; ny: number } {
  const dx = p.x - frame.o.x;
  const dy = p.y - frame.o.y;
  const det = frame.ex.x * frame.ey.y - frame.ex.y * frame.ey.x;
  if (Math.abs(det) < 1e-9) return { nx: 0.5, ny: 0.5 };
  const nx = (dx * frame.ey.y - dy * frame.ey.x) / det;
  const ny = (frame.ex.x * dy - frame.ex.y * dx) / det;
  return { nx: Math.min(1, Math.max(0, nx)), ny: Math.min(1, Math.max(0, ny)) };
}

export interface CompileOptions {
  aspect: number;
  scale: number[];
  engine: EngineType;
}

interface Ring {
  k: number;
  strike: StrikeType;
  label: string;
}

function ringsFor(h: DrumHead): Ring[] {
  switch (h.kind) {
    case 'dayan':
      return [
        { k: 1, strike: 'dayan_rim', label: 'Tin' },
        { k: 0.72, strike: 'dayan_open', label: 'Na' },
        { k: 0.3, strike: 'dayan_damp', label: 'Ta' },
      ];
    case 'bayan':
      return [
        { k: 1, strike: 'bayan_slap', label: 'Ka' },
        { k: 0.5, strike: 'bayan_open', label: 'Ge' },
      ];
    case 'metallic':
      return [{ k: 1, strike: 'metallic', label: h.label }];
    default:
      return [{ k: 1, strike: 'membrane', label: h.label }];
  }
}

function makeZone(partial: Omit<PlayableZone, 'x' | 'y' | 'width' | 'height'> & { poly: Pt[] }): PlayableZone {
  return { ...partial, ...bboxOf(partial.poly) };
}

/** Turns real geometry into the playable zones the audio engines and the stage understand. */
export function compileGeometry(g: Geometry, o: CompileOptions): PlayableZone[] {
  const label = (degree: number) => swaraLabel(degreeToSemitone(o.scale, degree));

  if (g.kind === 'strings') {
    const q = g.quad;
    if (g.mode === 'open') {
      const h = 0.5 / g.strings;
      return Array.from({ length: g.strings }, (_, i) => {
        const v = stringV(i, g.strings);
        const poly = [quadPoint(q, 0, v - h), quadPoint(q, 0, v + h), quadPoint(q, 1, v + h), quadPoint(q, 1, v - h)];
        const origin = poly[0];
        return makeZone({
          id: `string-${i}`,
          label: label(i),
          degree: i,
          shape: 'rect',
          poly,
          index: i,
          labelAt: quadPoint(q, 0.5, v),
          frame: { o: origin, ex: { x: poly[1].x - origin.x, y: poly[1].y - origin.y }, ey: { x: poly[3].x - origin.x, y: poly[3].y - origin.y } },
        });
      });
    }
    const edges = fretEdges(g.frets, o.engine === 'bowed_string');
    return Array.from({ length: g.frets }, (_, k) => {
      const u0 = edges[k];
      const u1 = edges[k + 1];
      const poly = [quadPoint(q, u0, 0), quadPoint(q, u0, 1), quadPoint(q, u1, 1), quadPoint(q, u1, 0)];
      const origin = poly[0];
      return makeZone({
        id: `fret-${k}`,
        label: label(k),
        degree: k,
        shape: 'rect',
        poly,
        labelAt: centroid(poly),
        frame: { o: origin, ex: { x: poly[1].x - origin.x, y: poly[1].y - origin.y }, ey: { x: poly[3].x - origin.x, y: poly[3].y - origin.y } },
      });
    });
  }

  if (g.kind === 'drums') {
    const zones: PlayableZone[] = [];
    const meanR = g.heads.reduce((a, h) => a + h.rx * o.aspect + h.ry, 0) / (2 * Math.max(1, g.heads.length));
    const tabla = g.heads.every((h) => h.kind === 'dayan' || h.kind === 'bayan');
    g.heads.forEach((h, hi) => {
      const rings = ringsFor(h);
      const t = (h.rot * Math.PI) / 180;
      const up = { x: Math.sin(t) / o.aspect, y: -Math.cos(t) };
      const frame = ellipseFrame(h.cx, h.cy, h.rx, h.ry, h.rot, o.aspect);
      rings.forEach((r, ri) => {
        const inner = rings[ri + 1]?.k ?? 0;
        const rm = (r.k + inner) / 2;
        zones.push(
          makeZone({
            id: `${h.id}-${ri}`,
            label: r.label,
            degree: tabla ? 0 : hi,
            pitchScale: g.heads.length > 1 ? Math.min(2.5, Math.max(0.4, Math.pow(meanR / Math.max(1, (h.rx * o.aspect + h.ry) / 2), 1.3))) : undefined,
            shape: 'ellipse',
            strike: r.strike,
            poly: ellipsePoly(h.cx, h.cy, h.rx, h.ry, h.rot, o.aspect, r.k),
            frame,
            labelAt: {
              x: h.cx + up.x * h.ry * (ri === rings.length - 1 ? 0 : rm),
              y: h.cy + up.y * h.ry * (ri === rings.length - 1 ? 0 : rm),
            },
          }),
        );
      });
    });
    return zones;
  }

  const n = g.holes.length;
  return g.holes.map((h, i) => {
    const ry = g.radius * o.aspect;
    return makeZone({
      id: h.id,
      label: label(n - 1 - i),
      degree: n - 1 - i,
      shape: 'ellipse',
      poly: ellipsePoly(h.x, h.y, g.radius, ry, 0, o.aspect, 1, 24),
      frame: ellipseFrame(h.x, h.y, g.radius, ry, 0, o.aspect),
      labelAt: { x: h.x, y: h.y },
    });
  });
}

const cl = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Sensible starting geometry when the photo analysis gives nothing usable. */
export function defaultGeometry(engine: EngineType, profile: PercussionProfile = 'membrane', model: SoundModel = 'generic'): Geometry {
  if (model === 'conch') return { kind: 'holes', radius: 20, holes: [{ id: 'shell', x: 50, y: 50 }] };
  switch (engine) {
    case 'bowed_string':
      return {
        kind: 'strings',
        mode: 'fret',
        quad: [{ x: 40, y: 14 }, { x: 60, y: 14 }, { x: 62, y: 80 }, { x: 38, y: 80 }],
        strings: 3,
        frets: 9,
      };
    case 'wind':
      return {
        kind: 'holes',
        radius: 4.5,
        holes: Array.from({ length: 6 }, (_, i) => ({ id: `hole-${i}`, x: 50, y: 30 + i * 11 })),
      };
    case 'percussion': {
      if (profile === 'metallic') {
        return { kind: 'drums', heads: [{ id: 'head-0', kind: 'metallic', label: 'Ting', cx: 50, cy: 50, rx: 28, ry: 28, rot: 0 }] };
      }
      return {
        kind: 'drums',
        heads: [
          { id: 'bayan', kind: 'bayan', label: 'Bayan', cx: 28, cy: 55, rx: 22, ry: 22, rot: 0 },
          { id: 'dayan', kind: 'dayan', label: 'Dayan', cx: 72, cy: 50, rx: 19, ry: 19, rot: 0 },
        ],
      };
    }
    default:
      return {
        kind: 'strings',
        mode: 'fret',
        quad: [{ x: 38, y: 12 }, { x: 62, y: 12 }, { x: 64, y: 84 }, { x: 36, y: 84 }],
        strings: 4,
        frets: 12,
      };
  }
}

/** Clamps whatever the model returned into a safe, drawable geometry. */
export function sanitizeGeometry(g: Geometry): Geometry {
  const pt = (p: Pt): Pt => ({ x: cl(p.x, 0, 100), y: cl(p.y, 0, 100) });
  if (g.kind === 'strings') {
    const quad = g.quad.map(pt) as Quad;
    return { ...g, quad, strings: cl(Math.round(g.strings), 1, 12), frets: cl(Math.round(g.frets), 3, 24) };
  }
  if (g.kind === 'drums') {
    return {
      kind: 'drums',
      heads: g.heads.slice(0, 6).map((h, i) => ({
        ...h,
        id: h.id || `head-${i}`,
        cx: cl(h.cx, 0, 100),
        cy: cl(h.cy, 0, 100),
        rx: cl(h.rx, 4, 50),
        ry: cl(h.ry, 4, 50),
        rot: ((h.rot % 360) + 360) % 360,
      })),
    };
  }
  return {
    kind: 'holes',
    radius: cl(g.radius, 2, 30),
    holes: g.holes.slice(0, 12).map((h, i) => ({ id: h.id || `hole-${i}`, x: cl(h.x, 0, 100), y: cl(h.y, 0, 100) })),
  };
}

export function geometryIsUsable(g: Geometry | null | undefined): g is Geometry {
  if (!g) return false;
  if (g.kind === 'strings') return polyArea(g.quad) > 60;
  if (g.kind === 'drums') return g.heads.length > 0;
  return g.holes.length >= 1;
}

export function zonesFor(analysis: InstrumentAnalysis, aspect: number, scale?: number[]): PlayableZone[] {
  return compileGeometry(analysis.geometry, {
    aspect,
    scale: scale ?? analysis.acousticParams.scaleSemitones,
    engine: analysis.engineType,
  });
}

/** Same instrument with new geometry (used by the manual Fit editor). */
export function withGeometry(inst: Instrument, geometry: Geometry): Instrument {
  return { ...inst, geometry, playableZones: zonesFor({ ...inst, geometry }, inst.aspect) };
}
