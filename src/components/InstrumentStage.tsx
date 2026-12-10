import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveNote, AudioEngineManager } from '../audio/AudioEngineManager';
import type { BreathInput } from '../audio/BreathInput';
import { devaLabel } from '../data/devanagari';
import { fretEdges, quadPoint, stringLines } from '../data/geometry';
import { zoneLabel } from '../data/scales';
import type { Geometry, Instrument, PlayableZone, Pt } from '../types';
import { tick } from '../utils/haptics';
import { localIn, zoneAt } from '../utils/hitTest';
import { BoardArt } from './BoardArt';
import { FitOverlay } from './FitEditor';

interface Props {
  instrument: Instrument;
  manager: AudioEngineManager;
  scale: number[];
  usingDefaultScale: boolean;
  guideZoneId?: string | null;
  autoActiveIds?: Set<string>;
  showGuides: boolean;
  editing: boolean;
  selectedHead: number;
  onSelectHead: (i: number) => void;
  onGeometry: (g: Geometry) => void;
  onZoneHit?: (zone: PlayableZone) => void;
  onFirstTouch?: () => void;
  /** Blow mode: the microphone sounds the note; touch only chooses it (or nothing, for a shankha). */
  blow?: { input: BreathInput; needsFingers: boolean } | null;
}

interface Ripple {
  x: number;
  y: number;
  t0: number;
}

const MARIGOLD = '242,176,76';
const DUSK = '134,181,177';
const PLASTER = '240,228,206';

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function InstrumentStage({
  instrument,
  manager,
  scale,
  usingDefaultScale,
  guideZoneId,
  autoActiveIds,
  showGuides,
  editing,
  selectedHead,
  onSelectHead,
  onGeometry,
  onZoneHit,
  onFirstTouch,
  blow,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const notes = useRef(new Map<number, ActiveNote>());
  const [touched, setTouched] = useState(false);

  // everything the animation loop reads lives in refs, so touches never re-render React
  const live = useRef({
    instrument,
    scale,
    usingDefault: usingDefaultScale,
    guideId: guideZoneId ?? null,
    autoIds: autoActiveIds ?? new Set<string>(),
    showGuides,
    touched: false,
  });
  live.current = {
    instrument,
    scale,
    usingDefault: usingDefaultScale,
    guideId: guideZoneId ?? null,
    autoIds: autoActiveIds ?? new Set<string>(),
    showGuides,
    touched,
  };
  const held = useRef(new Set<string>());
  const chosen = useRef<PlayableZone | null>(null);
  const pressing = useRef(false);
  const amps = useRef<number[]>([]);
  const ripples = useRef<Ripple[]>([]);
  const prevAuto = useRef<Set<string>>(new Set());

  const stringsOf = (inst: Instrument): number => (inst.geometry.kind === 'strings' ? inst.geometry.strings : 0);

  /** Visual feedback for a strike: nearest string starts vibrating, a ring spreads from the touch. */
  const trigger = useCallback((z: PlayableZone, p: Pt, nx: number) => {
    const inst = live.current.instrument;
    const n = stringsOf(inst);
    if (n > 0) {
      let idx = 0;
      if (inst.geometry.kind === 'strings' && inst.geometry.mode === 'open') idx = z.index ?? 0;
      else idx = Math.min(n - 1, Math.max(0, Math.round(nx * n - 0.5)));
      amps.current[idx] = 1;
    }
    ripples.current.push({ x: p.x, y: p.y, t0: performance.now() });
    if (ripples.current.length > 8) ripples.current.shift();
  }, []);

  useEffect(() => {
    const map = notes.current;
    return () => {
      map.forEach((n) => manager.noteOff(n));
      map.clear();
      held.current.clear();
    };
  }, [manager, instrument.id]);

  // blow mode: the breath opens and closes the note, fingers (if any) choose the pitch
  useEffect(() => {
    if (!blow) return;
    chosen.current = null;
    let note: ActiveNote | null = null;
    let lastAbove = 0;
    const OPEN = 0.09;
    const CLOSE = 0.04;
    const id = window.setInterval(() => {
      const zones = live.current.instrument.playableZones;
      if (!zones.length) return;
      const lvl = blow.input.level;
      const now = performance.now();
      const pick = chosen.current ? zones.find((z) => z.id === chosen.current?.id) : undefined;
      const want = pick ?? zones.reduce((a, b) => (b.degree < a.degree ? b : a), zones[0]);
      const at = (z: PlayableZone): Pt => z.labelAt ?? { x: z.x + z.width / 2, y: z.y + z.height / 2 };
      if (lvl > OPEN) lastAbove = now;
      if (!note) {
        if (lvl > OPEN) {
          note = manager.noteOn(want, 0.5, 0.5, 0.45 + 0.5 * lvl);
          if (note) trigger(want, at(want), 0.5);
        }
      } else {
        manager.setBreath(note, lvl);
        if (want.id !== note.zone.id) {
          note = manager.noteMove(note, want, 0.5, 0.5);
          trigger(want, at(want), 0.5);
        }
        if (lvl < CLOSE && now - lastAbove > 140) {
          manager.noteOff(note);
          note = null;
        }
      }
      if (note) held.current = new Set([note.zone.id]);
      else held.current = pressing.current ? new Set([want.id]) : new Set<string>();
    }, 25);
    return () => {
      window.clearInterval(id);
      if (note) manager.noteOff(note);
      held.current = new Set<string>();
    };
  }, [blow, manager, trigger]);

  // auto-play: show each newly struck zone
  useEffect(() => {
    const ids = autoActiveIds ?? new Set<string>();
    ids.forEach((id) => {
      if (prevAuto.current.has(id)) return;
      const z = instrument.playableZones.find((q) => q.id === id);
      if (z) trigger(z, z.labelAt ?? { x: z.x + z.width / 2, y: z.y + z.height / 2 }, 0.5);
    });
    prevAuto.current = new Set(ids);
  }, [autoActiveIds, instrument, trigger]);

  const syncHeld = () => {
    held.current = new Set(Array.from(notes.current.values()).map((n) => n.zone.id));
  };

  const locate = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };
  const velocityOf = (e: React.PointerEvent) =>
    e.pointerType === 'touch' && e.pressure > 0 && e.pressure !== 0.5 ? 0.5 + 0.5 * e.pressure : 0.85;

  const chooseZone = (e: React.PointerEvent) => {
    const p = locate(e);
    const z = zoneAt(instrument.playableZones, p.x, p.y);
    if (z && z.id !== chosen.current?.id) {
      chosen.current = z;
      trigger(z, p, 0.5);
      tick();
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (editing) return;
    e.preventDefault();
    void manager.resume();
    if (blow) {
      if (!touched) {
        setTouched(true);
        onFirstTouch?.();
      }
      if (blow.needsFingers) {
        pressing.current = true;
        try {
          ref.current?.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        chooseZone(e);
      }
      return;
    }
    if (!touched) {
      setTouched(true);
      onFirstTouch?.();
    }
    try {
      ref.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const p = locate(e);
    const z = zoneAt(instrument.playableZones, p.x, p.y);
    if (!z) return;
    onZoneHit?.(z);
    const { nx, ny } = localIn(z, p.x, p.y);
    const note = manager.noteOn(z, nx, ny, velocityOf(e));
    if (note) {
      notes.current.set(e.pointerId, note);
      trigger(z, p, nx);
      tick();
      syncHeld();
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (editing) return;
    if (blow) {
      if (blow.needsFingers && pressing.current) chooseZone(e);
      return;
    }
    const note = notes.current.get(e.pointerId);
    if (!note) return;
    const p = locate(e);
    const z = zoneAt(instrument.playableZones, p.x, p.y);
    if (!z) return;
    const { nx, ny } = localIn(z, p.x, p.y);
    const before = note.zone.id;
    const next = manager.noteMove(note, z, nx, ny);
    if (next !== note) notes.current.set(e.pointerId, next);
    if (next.zone.id !== before || next !== note) {
      trigger(z, p, nx);
      tick();
      syncHeld();
    }
  };

  const end = (e: React.PointerEvent) => {
    pressing.current = false;
    const note = notes.current.get(e.pointerId);
    if (note) {
      manager.noteOff(note);
      notes.current.delete(e.pointerId);
      syncHeld();
    }
    try {
      ref.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // ───────────── overlay renderer ─────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    let raf = 0;
    let last = performance.now();
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { instrument: inst, scale: sc, usingDefault, guideId, autoIds, showGuides: guides } = live.current;
      const W = canvas.width;
      const H = canvas.height;
      const X = (x: number) => (x * W) / 100;
      const Y = (y: number) => (y * H) / 100;
      g.clearRect(0, 0, W, H);

      const geo = inst.geometry;
      const percussion = inst.engineType === 'percussion';
      const activeIds = new Set<string>([...held.current, ...autoIds]);
      const polyPath = (poly: Pt[]) => {
        g.beginPath();
        poly.forEach((p, i) => (i === 0 ? g.moveTo(X(p.x), Y(p.y)) : g.lineTo(X(p.x), Y(p.y))));
        g.closePath();
      };

      // ── guides: where the instrument is playable ──
      if (guides) {
        if (geo.kind === 'strings' && geo.mode === 'fret') {
          const edges = fretEdges(geo.frets, inst.engineType === 'bowed_string');
          g.strokeStyle = `rgba(${PLASTER},0.28)`;
          g.lineWidth = 1 * dpr;
          for (let k = 0; k < edges.length; k++) {
            const a = quadPoint(geo.quad, edges[k], 0);
            const b = quadPoint(geo.quad, edges[k], 1);
            g.beginPath();
            g.moveTo(X(a.x), Y(a.y));
            g.lineTo(X(b.x), Y(b.y));
            g.stroke();
          }
          const q = geo.quad;
          polyPath([q[0], q[1], q[2], q[3]]);
          g.strokeStyle = `rgba(${PLASTER},0.4)`;
          g.stroke();
        } else if (geo.kind === 'strings') {
          for (const z of inst.playableZones) {
            if (!z.poly) continue;
            polyPath(z.poly);
            g.strokeStyle = `rgba(${PLASTER},0.16)`;
            g.lineWidth = 1 * dpr;
            g.stroke();
          }
        } else {
          g.setLineDash([5 * dpr, 5 * dpr]);
          for (const z of inst.playableZones) {
            if (!z.poly) continue;
            polyPath(z.poly);
            const outer = z.id.endsWith('-0') || geo.kind === 'holes';
            g.setLineDash(outer ? [] : [4 * dpr, 5 * dpr]);
            g.strokeStyle = `rgba(${PLASTER},${outer ? 0.5 : 0.28})`;
            g.lineWidth = 1.1 * dpr;
            g.stroke();
          }
          g.setLineDash([]);
        }
      }

      // ── lit zones ──
      for (const z of inst.playableZones) {
        if (!z.poly) continue;
        const active = activeIds.has(z.id);
        const guided = !active && guideId === z.id;
        if (!active && !guided) continue;
        polyPath(z.poly);
        if (active) {
          g.fillStyle = `rgba(${MARIGOLD},0.22)`;
          g.fill();
          g.strokeStyle = `rgba(${MARIGOLD},0.9)`;
          g.lineWidth = 1.6 * dpr;
          g.stroke();
        } else {
          const pulse = 0.5 + 0.5 * Math.sin(now / 160);
          g.fillStyle = `rgba(${DUSK},${0.14 + 0.16 * pulse})`;
          g.fill();
          g.strokeStyle = `rgba(${DUSK},${0.6 + 0.4 * pulse})`;
          g.lineWidth = 2 * dpr;
          g.stroke();
        }
      }

      // ── strings that actually vibrate ──
      if (geo.kind === 'strings') {
        const lines = stringLines(geo);
        const t = now / 1000;
        lines.forEach((ln, i) => {
          const amp = amps.current[i] ?? 0;
          if (amp > 0.01) amps.current[i] = amp * Math.exp(-dt * 2.6);
          else amps.current[i] = 0;
          const ax = X(ln.a.x);
          const ay = Y(ln.a.y);
          const bx = X(ln.b.x);
          const by = Y(ln.b.y);
          const len = Math.hypot(bx - ax, by - ay) || 1;
          const nxv = -(by - ay) / len;
          const nyv = (bx - ax) / len;
          const disp = amp * 6 * dpr;
          if (amp <= 0.02 && !guides) return;
          if (amp > 0.02) {
            g.save();
            g.shadowColor = `rgba(${MARIGOLD},0.9)`;
            g.shadowBlur = 14 * dpr * amp;
            for (const ph of [0, 1.6]) {
              g.strokeStyle = `rgba(255,224,160,${ph === 0 ? 0.95 * amp + 0.1 : 0.4 * amp})`;
              g.lineWidth = (ph === 0 ? 1.8 : 1.2) * dpr;
              g.beginPath();
              const steps = 28;
              for (let s = 0; s <= steps; s++) {
                const u = s / steps;
                const off = Math.sin(Math.PI * u) * disp * Math.sin(t * 60 + ph) * (ph === 0 ? 1 : -0.6);
                const px = ax + (bx - ax) * u + nxv * off;
                const py = ay + (by - ay) * u + nyv * off;
                if (s === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
              }
              g.stroke();
            }
            g.restore();
          } else {
            g.strokeStyle = `rgba(${PLASTER},0.5)`;
            g.lineWidth = 1.1 * dpr;
            g.beginPath();
            g.moveTo(ax, ay);
            g.lineTo(bx, by);
            g.stroke();
          }
        });
      }

      // ── labels ──
      if (guides) {
        const fs = 13 * dpr;
        g.font = `400 ${fs}px "Tiro Devanagari Hindi", "Cormorant Garamond", serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const z of inst.playableZones) {
          const at = z.labelAt;
          if (!at) continue;
          const text = devaLabel(zoneLabel(z, sc, usingDefault), percussion);
          const tw = g.measureText(text).width + 12 * dpr;
          const th = fs + 6 * dpr;
          const active = activeIds.has(z.id);
          roundRect(g, X(at.x) - tw / 2, Y(at.y) - th / 2, tw, th, th / 2);
          g.fillStyle = active ? `rgba(${MARIGOLD},0.95)` : 'rgba(20,16,13,0.66)';
          g.fill();
          g.fillStyle = active ? '#1b1410' : `rgb(${PLASTER})`;
          g.fillText(text, X(at.x), Y(at.y) + 0.5 * dpr);
        }
      }

      // ── ripples ──
      ripples.current = ripples.current.filter((r) => now - r.t0 < 750);
      for (const r of ripples.current) {
        const k = (now - r.t0) / 750;
        g.beginPath();
        g.arc(X(r.x), Y(r.y), (6 + 46 * k) * dpr, 0, Math.PI * 2);
        g.strokeStyle = `rgba(${PLASTER},${0.7 * (1 - k)})`;
        g.lineWidth = 1.4 * dpr;
        g.stroke();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const aspect = instrument.aspect;
  return (
    <div className="flex h-full w-full items-center justify-center" style={{ containerType: 'size' }}>
      <div
        ref={ref}
        className="stage-surface relative overflow-hidden rounded-[18px] shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
        style={{ aspectRatio: String(aspect), width: `min(100cqw, calc(100cqh * ${aspect}))` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onContextMenu={(e) => e.preventDefault()}
      >
        {instrument.imageUrl ? (
          <img
            src={instrument.imageUrl}
            alt={instrument.instrumentName}
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
          />
        ) : (
          <BoardArt instrument={instrument} />
        )}
        {instrument.imageUrl && (
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(10,6,3,0.45))]" />
        )}
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />
        {editing && (
          <FitOverlay
            geometry={instrument.geometry}
            aspect={aspect}
            engine={instrument.engineType}
            selectedHead={selectedHead}
            onSelectHead={onSelectHead}
            onChange={onGeometry}
          />
        )}
      </div>
    </div>
  );
}

