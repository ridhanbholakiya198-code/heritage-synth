import { useEffect, useMemo, useRef, useState } from 'react';
import type { AudioEngineManager } from '../audio/AudioEngineManager';
import { getInstrumentRhythms, resolveZoneForDegree } from '../data/rhythms';
import { SCALE_PRESETS } from '../data/scales';
import type { Instrument, PlayableZone } from '../types';
import { BottomBar, type PlayMode } from './BottomBar';
import { BackIcon, InfoIcon } from './Icons';
import { InstrumentStage } from './InstrumentStage';
import { WaveformStrip } from './WaveformStrip';

const DEFAULT_REVERB = 0.35;

interface Props {
  instrument: Instrument;
  manager: AudioEngineManager;
  onBack: () => void;
}

export function PlayScreen({ instrument, manager, onBack }: Props) {
  const [scaleId, setScaleId] = useState('default');
  const [reverb, setReverb] = useState(DEFAULT_REVERB);
  const [sustain, setSustain] = useState(false);
  const [infoOpen, setInfoOpen] = useState(true);
  const [mode, setMode] = useState<PlayMode>('manual');
  const [rhythmIdx, setRhythmIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoActiveIds, setAutoActiveIds] = useState<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  const rhythms = useMemo(() => getInstrumentRhythms(instrument), [instrument]);
  const activeRhythm = rhythms[rhythmIdx] ?? rhythms[0];

  const scale =
    scaleId === 'default'
      ? instrument.acousticParams.scaleSemitones
      : (SCALE_PRESETS.find((s) => s.id === scaleId)?.semitones ?? instrument.acousticParams.scaleSemitones);

  useEffect(() => {
    manager.loadInstrument(instrument);
  }, [manager, instrument]);
  useEffect(() => {
    manager.setScale(scale);
  }, [manager, scale, instrument]);
  useEffect(() => manager.setReverb(reverb), [manager, reverb]);
  useEffect(() => manager.setSustain(sustain), [manager, sustain]);

  useEffect(() => {
    setStepIdx(0);
  }, [mode, rhythmIdx, instrument]);

  const guideZoneId = useMemo(() => {
    if (mode !== 'guide' || !activeRhythm?.steps.length) return null;
    const step = activeRhythm.steps[stepIdx % activeRhythm.steps.length];
    return resolveZoneForDegree(instrument.playableZones, step.degree)?.id ?? null;
  }, [mode, activeRhythm, stepIdx, instrument.playableZones]);

  useEffect(() => {
    if (mode !== 'auto' || !activeRhythm?.steps.length) {
      setAutoActiveIds(new Set());
      return;
    }
    let cancelled = false;
    let idx = 0;
    let activeNote: ReturnType<AudioEngineManager['noteOn']> = null;

    const tickStep = () => {
      if (cancelled) return;
      if (activeNote) {
        manager.noteOff(activeNote);
        activeNote = null;
      }
      const step = activeRhythm.steps[idx % activeRhythm.steps.length];
      const zone = resolveZoneForDegree(instrument.playableZones, step.degree);
      const ms = Math.max(140, (step.beats * 60000) / activeRhythm.bpm);

      if (zone) {
        void manager.resume();
        activeNote = manager.noteOn(zone, 0.5, 0.5, 0.82);
        setAutoActiveIds(new Set([zone.id]));
        window.setTimeout(() => {
          if (!cancelled) setAutoActiveIds(new Set());
        }, Math.min(ms * 0.7, 260));
      }
      idx = (idx + 1) % activeRhythm.steps.length;
      timerRef.current = window.setTimeout(tickStep, ms);
    };

    tickStep();
    return () => {
      cancelled = true;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (activeNote) manager.noteOff(activeNote);
      setAutoActiveIds(new Set());
    };
  }, [mode, activeRhythm, instrument.playableZones, manager]);

  const handleZoneHit = (zone: PlayableZone) => {
    if (mode !== 'guide' || !activeRhythm?.steps.length) return;
    if (!guideZoneId || zone.id === guideZoneId) {
      setStepIdx((i) => (i + 1) % activeRhythm.steps.length);
    }
  };

  const reset = () => {
    setScaleId('default');
    setReverb(DEFAULT_REVERB);
    setSustain(false);
    setMode('manual');
  };

  return (
    <div className="flex h-full flex-col bg-ebony">
      <header className="safe-top flex items-center gap-3 px-3 pb-2 pt-3">
        <button
          type="button"
          aria-label="Back"
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/30 text-gold active:bg-ebony-600"
        >
          <BackIcon />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg leading-tight text-ivory">{instrument.instrumentName}</h1>
          <p className="truncate font-ui text-[11px] uppercase tracking-[0.16em] text-brass">
            {instrument.origin} · {instrument.era}
          </p>
        </div>
        <button
          type="button"
          aria-label="About this instrument"
          aria-pressed={infoOpen}
          onClick={() => setInfoOpen((v) => !v)}
          className={`flex h-10 w-10 items-center justify-center rounded-full border text-gold active:bg-ebony-600 ${
            infoOpen ? 'border-gold bg-ebony-700' : 'border-gold/30'
          }`}
        >
          <InfoIcon />
        </button>
      </header>

      <WaveformStrip manager={manager} />

      <main className="relative min-h-0 flex-1 px-3 py-2">
        <InstrumentStage
          instrument={instrument}
          manager={manager}
          scale={scale}
          usingDefaultScale={scaleId === 'default'}
          guideZoneId={guideZoneId}
          autoActiveIds={autoActiveIds}
          onZoneHit={handleZoneHit}
          onFirstTouch={() => setInfoOpen(false)}
        />
        {infoOpen && (
          <div className="info-card absolute inset-x-5 top-4 rounded-xl border border-gold/40 bg-ebony-900/92 p-4 shadow-xl backdrop-blur">
            <p className="font-display text-base text-gold-soft">{instrument.instrumentName}</p>
            <p className="mt-1 font-ui text-sm leading-relaxed text-ivory/90">{instrument.note}</p>
            <p className="mt-2 font-ui text-xs text-brass">
              Tap, pluck or slide on the glowing zones. Switch between Manual, Tap Glow &amp; Auto below.
            </p>
          </div>
        )}
      </main>

      <BottomBar
        scaleId={scaleId}
        defaultScaleName={instrument.acousticParams.scaleName}
        reverb={reverb}
        sustain={sustain}
        mode={mode}
        rhythms={rhythms}
        rhythmIdx={rhythmIdx}
        onMode={(m) => {
          setInfoOpen(false);
          setMode(m);
        }}
        onRhythm={setRhythmIdx}
        onScale={setScaleId}
        onReverb={setReverb}
        onSustain={setSustain}
        onReset={reset}
        onNew={onBack}
      />
    </div>
  );
}
