import { useRef } from 'react';
import type { DrumHead, EngineType, Geometry, Pt, Quad } from '../types';
import { CheckIcon, FlipIcon, MinusIcon, PlusIcon, UndoIcon } from './Icons';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Drag =
  | { kind: 'corner'; i: number }
  | { kind: 'board'; start: Pt; quad: Quad }
  | { kind: 'head-move'; h: number; dx: number; dy: number }
  | { kind: 'head-rx'; h: number }
  | { kind: 'head-ry'; h: number }
  | { kind: 'head-rot'; h: number }
  | { kind: 'hole'; i: number; dx: number; dy: number };

function Handle({
  at,
  d,
  label,
  tone = 'marigold',
  aspect,
  begin,
}: {
  at: Pt;
  d: Drag;
  label?: string;
  tone?: 'marigold' | 'dusk';
  aspect: number;
  begin: (e: React.PointerEvent, d: Drag) => void;
}) {
  const col = tone === 'dusk' ? '#86B5B1' : '#F2B04C';
  return (
    <g onPointerDown={(e) => begin(e, d)} style={{ cursor: 'grab' }}>
      <circle cx={at.x * aspect} cy={at.y} r={5.2} fill="transparent" />
      <circle cx={at.x * aspect} cy={at.y} r={2.5} fill="#14100D" stroke={col} strokeWidth={0.7} />
      <circle cx={at.x * aspect} cy={at.y} r={0.9} fill={col} />
      {label && (
        <text x={at.x * aspect} y={at.y - 4} fill="#F0E4CE" fontSize={2.6} textAnchor="middle" style={{ pointerEvents: 'none' }}>
          {label}
        </text>
      )}
    </g>
  );
}

interface OverlayProps {
  geometry: Geometry;
  aspect: number;
  engine: EngineType;
  selectedHead: number;
  onSelectHead: (i: number) => void;
  onChange: (g: Geometry) => void;
}

/**
 * Drag handles drawn on top of the photo. Everything is edited in "height units" (x scaled by the image
 * aspect) so circles stay circles; stored geometry stays in percent of width / height.
 */
export function FitOverlay({ geometry, aspect, selectedHead, onSelectHead, onChange }: OverlayProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  const toPct = (e: React.PointerEvent): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), y: clamp(((e.clientY - r.top) / r.height) * 100, 0, 100) };
  };

  const begin = (e: React.PointerEvent, d: Drag) => {
    e.stopPropagation();
    e.preventDefault();
    drag.current = d;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toPct(e);
    if (geometry.kind === 'strings') {
      if (d.kind === 'corner') {
        const quad = [...geometry.quad] as Quad;
        quad[d.i] = p;
        onChange({ ...geometry, quad });
      } else if (d.kind === 'board') {
        const dx = p.x - d.start.x;
        const dy = p.y - d.start.y;
        const quad = d.quad.map((q) => ({ x: clamp(q.x + dx, 0, 100), y: clamp(q.y + dy, 0, 100) })) as Quad;
        onChange({ ...geometry, quad });
      }
    } else if (geometry.kind === 'drums') {
      if (d.kind !== 'head-move' && d.kind !== 'head-rx' && d.kind !== 'head-ry' && d.kind !== 'head-rot') return;
      const heads = geometry.heads.map((h) => ({ ...h }));
      const h = heads[d.h];
      if (!h) return;
      const t = (h.rot * Math.PI) / 180;
      const vx = (p.x - h.cx) * aspect;
      const vy = p.y - h.cy;
      if (d.kind === 'head-move') {
        h.cx = clamp(p.x - d.dx, 0, 100);
        h.cy = clamp(p.y - d.dy, 0, 100);
      } else if (d.kind === 'head-rx') {
        h.rx = clamp(Math.abs(vx * Math.cos(t) + vy * Math.sin(t)) / aspect, 3, 50);
      } else if (d.kind === 'head-ry') {
        h.ry = clamp(Math.abs(-vx * Math.sin(t) + vy * Math.cos(t)), 3, 50);
      } else {
        h.rot = (((Math.atan2(vx, -vy) * 180) / Math.PI) % 360 + 360) % 360;
      }
      onChange({ kind: 'drums', heads });
    } else if (d.kind === 'hole') {
      const holes = geometry.holes.map((h, i) => (i === d.i ? { ...h, x: clamp(p.x - d.dx, 0, 100), y: clamp(p.y - d.dy, 0, 100) } : h));
      onChange({ ...geometry, holes });
    }
  };

  const end = (e: React.PointerEvent) => {
    drag.current = null;
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  let handles: React.ReactNode = null;
  if (geometry.kind === 'strings') {
    const q = geometry.quad;
    const c = { x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 };
    handles = (
      <>
        {q.map((pt, i) => (
          <Handle aspect={aspect} begin={begin} key={i} at={pt} d={{ kind: 'corner', i }} label={i === 0 ? 'nut' : undefined} />
        ))}
        <Handle aspect={aspect} begin={begin} at={c} d={{ kind: 'board', start: c, quad: q }} tone="dusk" />
      </>
    );
  } else if (geometry.kind === 'drums') {
    handles = (
      <>
        {geometry.heads.map((h: DrumHead, i: number) => {
          const t = (h.rot * Math.PI) / 180;
          const sel = i === selectedHead;
          const move: Drag = { kind: 'head-move', h: i, dx: 0, dy: 0 };
          return (
            <g key={h.id}>
              <g
                onPointerDown={(e) => {
                  onSelectHead(i);
                  begin(e, { ...move, dx: toPct(e).x - h.cx, dy: toPct(e).y - h.cy });
                }}
              >
                <circle cx={h.cx * aspect} cy={h.cy} r={5.2} fill="transparent" />
                <circle cx={h.cx * aspect} cy={h.cy} r={2.5} fill="#14100D" stroke={sel ? '#F2B04C' : '#86B5B1'} strokeWidth={0.7} />
                <circle cx={h.cx * aspect} cy={h.cy} r={0.9} fill={sel ? '#F2B04C' : '#86B5B1'} />
              </g>
              {sel && (
                <>
                  <Handle aspect={aspect} begin={begin} at={{ x: h.cx + h.rx * Math.cos(t), y: h.cy + h.rx * aspect * Math.sin(t) }} d={{ kind: 'head-rx', h: i }} />
                  <Handle aspect={aspect} begin={begin} at={{ x: h.cx - (h.ry * Math.sin(t)) / aspect, y: h.cy + h.ry * Math.cos(t) }} d={{ kind: 'head-ry', h: i }} />
                  <Handle
                    aspect={aspect}
                    begin={begin}
                    at={{ x: h.cx + ((h.ry + 7) * Math.sin(t)) / aspect, y: h.cy - (h.ry + 7) * Math.cos(t) }}
                    d={{ kind: 'head-rot', h: i }}
                    tone="dusk"
                  />
                </>
              )}
            </g>
          );
        })}
      </>
    );
  } else {
    handles = (
      <>
        {geometry.holes.map((h, i) => (
          <g
            key={h.id}
            onPointerDown={(e) => begin(e, { kind: 'hole', i, dx: toPct(e).x - h.x, dy: toPct(e).y - h.y })}
          >
            <circle cx={h.x * aspect} cy={h.y} r={Math.max(geometry.radius * aspect, 4.5)} fill="transparent" />
            <circle cx={h.x * aspect} cy={h.y} r={1.1} fill="#F2B04C" />
          </g>
        ))}
      </>
    );
  }

  return (
    <svg
      ref={svgRef}
      className="absolute inset-0 h-full w-full"
      viewBox={`0 0 ${100 * aspect} 100`}
      preserveAspectRatio="none"
      style={{ touchAction: 'none' }}
      onPointerMove={onMove}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {handles}
    </svg>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const b = 'flex h-10 w-10 items-center justify-center rounded-full border border-kiln text-plaster active:bg-night-600 disabled:opacity-30';
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Fewer ${label}`} className={b} disabled={value <= min} onClick={() => onChange(value - 1)}>
        <MinusIcon size={18} />
      </button>
      <div className="w-14 text-center leading-tight">
        <div className="font-display text-xl text-plaster">{value}</div>
        <div className="font-ui text-[11px] text-sand">{label}</div>
      </div>
      <button type="button" aria-label={`More ${label}`} className={b} disabled={value >= max} onClick={() => onChange(value + 1)}>
        <PlusIcon size={18} />
      </button>
    </div>
  );
}

const chip = (on: boolean) =>
  `rounded-full px-3.5 py-2 font-ui text-[13px] ${on ? 'bg-plaster text-night' : 'border border-kiln text-plaster active:bg-night-600'}`;

interface ToolbarProps {
  geometry: Geometry;
  aspect: number;
  selectedHead: number;
  onSelectHead: (i: number) => void;
  onChange: (g: Geometry) => void;
  onReset: () => void;
  onDone: () => void;
}

const HEAD_KINDS: Array<{ kind: DrumHead['kind']; label: string }> = [
  { kind: 'dayan', label: 'Dayan' },
  { kind: 'bayan', label: 'Bayan' },
  { kind: 'membrane', label: 'Drum' },
  { kind: 'metallic', label: 'Bell' },
];

export function FitToolbar({ geometry, aspect, selectedHead, onSelectHead, onChange, onReset, onDone }: ToolbarProps) {
  let controls: React.ReactNode = null;

  if (geometry.kind === 'strings') {
    controls = (
      <>
        <div className="flex items-center justify-between gap-2">
          <Stepper label="strings" value={geometry.strings} min={1} max={12} onChange={(v) => onChange({ ...geometry, strings: v })} />
          {geometry.mode === 'fret' && (
            <Stepper label="notes" value={geometry.frets} min={4} max={20} onChange={(v) => onChange({ ...geometry, frets: v })} />
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={chip(geometry.mode === 'fret')} onClick={() => onChange({ ...geometry, mode: 'fret' })}>
            Neck, press to change pitch
          </button>
          <button type="button" className={chip(geometry.mode === 'open')} onClick={() => onChange({ ...geometry, mode: 'open' })}>
            Each string a note
          </button>
          <button
            type="button"
            className="flex items-center gap-1.5 rounded-full border border-kiln px-3.5 py-2 font-ui text-[13px] text-plaster active:bg-night-600"
            onClick={() => {
              const q = geometry.quad;
              onChange({ ...geometry, quad: [q[3], q[2], q[1], q[0]] });
            }}
          >
            <FlipIcon size={16} /> Flip pitch direction
          </button>
        </div>
        <p className="mt-2 font-ui text-xs leading-relaxed text-sand">
          Drag the four corners onto the outer strings. Pitch rises from the “nut” end toward the other end.
        </p>
      </>
    );
  } else if (geometry.kind === 'drums') {
    const h = geometry.heads[selectedHead] ?? geometry.heads[0];
    controls = (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {HEAD_KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              className={chip(h?.kind === k.kind)}
              onClick={() =>
                onChange({ kind: 'drums', heads: geometry.heads.map((x, i) => (i === selectedHead ? { ...x, kind: k.kind } : x)) })
              }
            >
              {k.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={chip(false)}
            onClick={() => {
              const fresh: DrumHead = { id: `head-${Date.now() % 100000}`, kind: 'membrane', label: 'Drum', cx: 50, cy: 50, rx: 16, ry: 16 * aspect, rot: 0 };
              onChange({ kind: 'drums', heads: [...geometry.heads, fresh].slice(0, 6) });
              onSelectHead(geometry.heads.length);
            }}
          >
            Add a drum
          </button>
          <button
            type="button"
            className={chip(false)}
            disabled={geometry.heads.length <= 1}
            onClick={() => {
              onChange({ kind: 'drums', heads: geometry.heads.filter((_, i) => i !== selectedHead) });
              onSelectHead(0);
            }}
          >
            Remove this drum
          </button>
        </div>
        <p className="mt-2 font-ui text-xs leading-relaxed text-sand">
          Tap a drum to select it. Move it by its centre, size it with the two side handles, tilt it with the blue one.
        </p>
      </>
    );
  } else {
    controls = (
      <>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className={chip(false)}
            onClick={() => {
              const last = geometry.holes[geometry.holes.length - 1];
              const prev = geometry.holes[geometry.holes.length - 2];
              const step = last && prev ? { x: last.x - prev.x, y: last.y - prev.y } : { x: 0, y: 8 };
              const at = last ? { x: clamp(last.x + step.x, 0, 100), y: clamp(last.y + step.y, 0, 100) } : { x: 50, y: 50 };
              onChange({ ...geometry, holes: [...geometry.holes, { id: `hole-${Date.now() % 100000}`, ...at }].slice(0, 12) });
            }}
          >
            Add a hole
          </button>
          <button
            type="button"
            className={chip(false)}
            disabled={geometry.holes.length <= 2}
            onClick={() => onChange({ ...geometry, holes: geometry.holes.slice(0, -1) })}
          >
            Remove last hole
          </button>
        </div>
        <label className="mt-3 flex items-center gap-3">
          <span className="w-16 shrink-0 font-ui text-xs text-sand">Hole size</span>
          <input
            type="range"
            min={2}
            max={14}
            step={0.2}
            value={geometry.radius}
            onChange={(e) => onChange({ ...geometry, radius: parseFloat(e.target.value) })}
            className="warm-range w-full"
          />
        </label>
        <p className="mt-1 font-ui text-xs leading-relaxed text-sand">
          Drag each dot onto its finger hole, starting with the one nearest the mouth. That hole plays the highest note.
        </p>
      </>
    );
  }

  return (
    <div className="sheet-in border-t border-kiln bg-night-900/95 px-4 pb-3 pt-3">
      {controls}
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onReset}
          className="flex h-12 items-center gap-2 rounded-full border border-kiln px-5 font-ui text-sm text-plaster active:bg-night-600"
        >
          <UndoIcon size={18} /> Undo my changes
        </button>
        <button
          type="button"
          onClick={onDone}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-terracotta font-ui text-[15px] font-semibold text-plaster active:bg-terracotta-deep"
        >
          <CheckIcon size={19} /> Done, play it
        </button>
      </div>
    </div>
  );
}
