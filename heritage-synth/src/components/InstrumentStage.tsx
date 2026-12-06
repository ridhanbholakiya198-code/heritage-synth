import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveNote, AudioEngineManager } from '../audio/AudioEngineManager';
import { zoneLabel } from '../data/scales';
import type { Instrument, PlayableZone } from '../types';
import { tick } from '../utils/haptics';
import { zoneAt } from '../utils/hitTest';
import { PresetArt } from './PresetArt';

interface Props {
  instrument: Instrument;
  manager: AudioEngineManager;
  scale: number[];
  usingDefaultScale: boolean;
  onFirstTouch?: () => void;
}

interface Ripple {
  key: number;
  x: number;
  y: number;
}

/**
 * The playable surface. Pointer events + setPointerCapture give true multi-touch
 * (chords, fast tabla bols) and `touch-action: none` stops scroll / zoom interference.
 */
export function InstrumentStage({ instrument, manager, scale, usingDefaultScale, onFirstTouch }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const notes = useRef(new Map<number, ActiveNote>());
  const [activeIds, setActiveIds] = useState<Set<string>>(new Set());
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [touched, setTouched] = useState(false);
  const rippleKey = useRef(0);

  const syncActive = useCallback(() => {
    setActiveIds(new Set(Array.from(notes.current.values()).map((n) => n.zone.id)));
  }, []);

  // release everything when the instrument changes / the screen closes
  useEffect(() => {
    const map = notes.current;
    return () => {
      map.forEach((n) => manager.noteOff(n));
      map.clear();
    };
  }, [manager, instrument]);

  const locate = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { px: ((e.clientX - r.left) / r.width) * 100, py: ((e.clientY - r.top) / r.height) * 100 };
  };
  const local = (z: PlayableZone, px: number, py: number) => ({
    nx: Math.min(1, Math.max(0, (px - z.x) / z.width)),
    ny: Math.min(1, Math.max(0, (py - z.y) / z.height)),
  });
  const velocityOf = (e: React.PointerEvent) =>
    e.pointerType === 'touch' && e.pressure > 0 && e.pressure !== 0.5 ? 0.5 + 0.5 * e.pressure : 0.85;

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    void manager.resume();
    if (!touched) {
      setTouched(true);
      onFirstTouch?.();
    }
    try {
      ref.current?.setPointerCapture(e.pointerId);
    } catch {
      /* pointer may already be gone */
    }
    const { px, py } = locate(e);
    const z = zoneAt(instrument.playableZones, px, py);
    const key = rippleKey.current++;
    setRipples((r) => [...r, { key, x: px, y: py }]);
    window.setTimeout(() => setRipples((r) => r.filter((x) => x.key !== key)), 700);
    if (!z) return;
    const { nx, ny } = local(z, px, py);
    const note = manager.noteOn(z, nx, ny, velocityOf(e));
    if (note) {
      notes.current.set(e.pointerId, note);
      tick();
      syncActive();
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const note = notes.current.get(e.pointerId);
    if (!note) return;
    const { px, py } = locate(e);
    const z = zoneAt(instrument.playableZones, px, py);
    if (!z) return; // keep the current note while the finger crosses a gap
    const { nx, ny } = local(z, px, py);
    const before = note.zone.id;
    const next = manager.noteMove(note, z, nx, ny);
    if (next !== note) notes.current.set(e.pointerId, next);
    if (next.zone.id !== before || next !== note) {
      tick();
      syncActive();
    }
  };

  const end = (e: React.PointerEvent) => {
    const note = notes.current.get(e.pointerId);
    if (note) {
      manager.noteOff(note);
      notes.current.delete(e.pointerId);
      syncActive();
    }
    try {
      ref.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex h-full w-full items-center justify-center" style={{ containerType: 'size' }}>
      <div
        ref={ref}
        className="stage-surface relative overflow-hidden rounded-2xl border border-gold/40 shadow-[0_0_40px_rgba(212,175,55,0.12)]"
        style={{
          aspectRatio: String(instrument.aspect),
          width: `min(100cqw, calc(100cqh * ${instrument.aspect}))`,
        }}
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
        ) : instrument.presetArt ? (
          <div className="pointer-events-none absolute inset-0">
            <PresetArt id={instrument.presetArt} uid="stage" />
          </div>
        ) : null}

        {/* darken photos slightly so the gold overlay stays legible */}
        {instrument.imageUrl && <div className="pointer-events-none absolute inset-0 bg-black/15" />}

        {instrument.playableZones.map((z) => {
          const active = activeIds.has(z.id);
          const label = zoneLabel(z, scale, usingDefaultScale);
          return (
            <div
              key={z.id}
              className={`zone pointer-events-none absolute flex items-end justify-center ${
                active ? 'zone-active' : touched ? '' : 'zone-hint'
              }`}
              style={{
                left: `${z.x}%`,
                top: `${z.y}%`,
                width: `${z.width}%`,
                height: `${z.height}%`,
                borderRadius: z.shape === 'ellipse' ? '50%' : '10px',
              }}
            >
              <span className="zone-label">{label}</span>
            </div>
          );
        })}

        {ripples.map((r) => (
          <span key={r.key} className="ripple pointer-events-none absolute" style={{ left: `${r.x}%`, top: `${r.y}%` }} />
        ))}
      </div>
    </div>
  );
}
