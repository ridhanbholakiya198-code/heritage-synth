import { useEffect, useMemo, useRef, useState } from 'react';
import type { AudioEngineManager } from '../audio/AudioEngineManager';
import { withGeometry } from '../data/geometry';
import { getInstrumentRhythms, resolveZoneForDegree } from '../data/rhythms';
import { SCALE_PRESETS } from '../data/scales';
import type { Geometry, Instrument, PlayableZone } from '../types';
import { MicBlowController, type MicStatus } from '../utils/micBlow';
import { BottomBar, type PlayMode } from './BottomBar';
import { FitToolbar } from './FitEditor';
import { BackIcon, EyeIcon, EyeOffIcon, FitIcon, InfoIcon } from './Icons';
import { InstrumentStage } from './InstrumentStage';
import { WaveformStrip } from './WaveformStrip';

const DEFAULT_REVERB = 0.35;

interface Props {
  instrument: Instrument;
  manager: AudioEngineManager;
  onBack: () => void;
}

export function PlayScreen({ instrument: original, manager, onBack }: Props) {
  const [geometry, setGeometry] = useState<Geometry>(original.geometry);
  const [editing, setEditing] = useState(false);
  const [selectedHead, setSelectedHead] = useState(0);
  const [guides, setGuides] = useState(true);
  const [scaleId, setScaleId] = useState('default');
  const [reverb, setReverb] = useState(DEFAULT_REVERB);
  const [sustain, setSustain] = useState(false);
  const [infoOpen, setInfoOpen] = useState(true);
  const [mode, setMode] = useState<PlayMode>('manual');
  const [rhythmIdx, setRhythmIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoActiveIds, setAutoActiveIds] = useState<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);
  const beforeEdit = useRef<Geometry>(original.geometry);
  const [blowMode, setBlowMode] = useState(false);
  const [micStatus, setMicStatus] = useState<MicStatus>('off');
  const [micMsg, setMicMsg] = useState('');
  const [heldZone, setHeldZone] = useState<PlayableZone | null>(null);
  const heldZoneRef = useRef<PlayableZone | null>(null);
  heldZoneRef.current = heldZone;
  const blowVoiceRef = useRef<ReturnType<AudioEngineManager['noteOn']> | null>(null);
  const micRef = useRef<MicBlowController | null>(null);
  const isWind = instrument.engineType === 'wind';
  const needsFinger = instrument.acousticParams.soundModel !== 'conch' && instrument.playableZones.length > 2;

  const instrument = useMemo(() => withGeometry(original, geometry), [original, geometry]);
  const rhythms = useMemo(() => getInstrumentRhythms(instrument), [instrument]);
  const activeRhythm = rhythms[rhythmIdx] ?? rhythms[0];
  const canFit = original.source === 'photo';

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
  }, [mode, rhythmIdx, original]);

  const guideZoneId = useMemo(() => {
    if (mode !== 'guide' || editing || !activeRhythm?.steps.length) return null;
    const step = activeRhythm.steps[stepIdx % activeRhythm.steps.length];
    return resolveZoneForDegree(instrument.playableZones, step.degree)?.id ?? null;
  }, [mode, editing, activeRhythm, stepIdx, instrument.playableZones]);

  useEffect(() => {
    if (mode !== 'auto' || editing || !activeRhythm?.steps.length) {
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
  }, [mode, editing, activeRhythm, instrument.playableZones, manager]);

  useEffect(() => {
    if (!isWind || !blowMode || mode !== 'manual' || editing) {
      micRef.current?.stop();
      micRef.current = null;
      if (blowVoiceRef.current) {
        manager.noteOff(blowVoiceRef.current);
        blowVoiceRef.current = null;
      }
      setMicStatus('off');
      return;
    }

    const mic = new MicBlowController();
    micRef.current = mic;
    void manager.resume();

    void mic.start({
      onStatus: (st, msg) => {
        setMicStatus(st);
        setMicMsg(msg ?? '');
      },
      onLevel: (lvl) => {
        const targetZone = needsFinger
          ? heldZoneRef.current
          : (heldZoneRef.current ?? instrument.playableZones[0] ?? null);

        if (lvl <= 0 || !targetZone) {
          if (blowVoiceRef.current) {
            manager.noteOff(blowVoiceRef.current);
            blowVoiceRef.current = null;
          }
          return;
        }

        const ny = Math.max(0, Math.min(1, 1 - lvl));
        if (!blowVoiceRef.current) {
          void manager.resume();
          blowVoiceRef.current = manager.noteOn(targetZone, 0.5, ny, 0.9);
        } else if (blowVoiceRef.current.zone.id !== targetZone.id) {
          blowVoiceRef.current = manager.noteMove(blowVoiceRef.current, targetZone, 0.5, ny);
        } else {
          blowVoiceRef.current.voice.update({ ny });
        }
      },
    });

    return () => {
      mic.stop();
      micRef.current = null;
      if (blowVoiceRef.current) {
        manager.noteOff(blowVoiceRef.current);
        blowVoiceRef.current = null;
      }
    };
  }, [isWind, blowMode, mode, editing, needsFinger, instrument.playableZones, manager]);

  const blowHint =
    micStatus === 'calibrating'
      ? 'Stay quiet…'
      : micStatus === 'error'
        ? micMsg || 'Mic error'
        : needsFinger
          ? 'Hold a hole & blow'
          : 'Blow into mic';

  const handleZoneHit = (zone: PlayableZone) => {
    if (mode !== 'guide' || !activeRhythm?.steps.length) return;
    if (!guideZoneId || zone.id === guideZoneId) {
      setStepIdx((i) => (i + 1) % activeRhythm.steps.length);
    }
  };

  const startEdit = () => {
    beforeEdit.current = geometry;
    setMode('manual');
    setInfoOpen(false);
    setSelectedHead(0);
    setEditing(true);
  };

  const iconBtn = (on: boolean) =>
    `flex h-10 w-10 items-center justify-center rounded-full border active:bg-night-600 ${
      on ? 'border-plaster bg-plaster text-night' : 'border-kiln text-plaster'
    }`;

  return (
    <div className="film flex h-full flex-col bg-night">
      <header className="safe-top flex items-center gap-2.5 px-3 pb-1 pt-3">
        <button type="button" aria-label="Back" onClick={onBack} className={iconBtn(false)}>
          <BackIcon />
        </button>
        <div className="min-w-0 flex-1 pl-1">
          <h1 className="truncate font-display text-[24px] font-medium leading-none text-plaster">{instrument.instrumentName}</h1>
          <p className="mt-1 truncate font-ui text-[12px] text-sand">
            {instrument.origin}, {instrument.era.toLowerCase()}
          </p>
        </div>
        <button
          type="button"
          aria-label={guides ? 'Hide guides' : 'Show guides'}
          aria-pressed={guides}
          onClick={() => setGuides((v) => !v)}
          className={iconBtn(false)}
        >
          {guides ? <EyeIcon /> : <EyeOffIcon />}
        </button>
        {canFit && (
          <button type="button" aria-label="Adjust the playing area" aria-pressed={editing} onClick={() => (editing ? setEditing(false) : startEdit())} className={iconBtn(editing)}>
            <FitIcon />
          </button>
        )}
        <button type="button" aria-label="About this instrument" aria-pressed={infoOpen} onClick={() => setInfoOpen((v) => !v)} className={iconBtn(infoOpen)}>
          <InfoIcon />
        </button>
      </header>

      <main className="relative min-h-0 flex-1 px-3 py-2">
        <InstrumentStage
          instrument={instrument}
          manager={manager}
          scale={scale}
          usingDefaultScale={scaleId === 'default'}
          guideZoneId={guideZoneId}
          autoActiveIds={autoActiveIds}
          showGuides={guides || editing}
          editing={editing}
          selectedHead={selectedHead}
          onSelectHead={setSelectedHead}
          onGeometry={setGeometry}
          blowMode={isWind && blowMode && mode === 'manual'}
          onHeldZoneChange={setHeldZone}
          onZoneHit={handleZoneHit}
          onFirstTouch={() => setInfoOpen(false)}
        />
        <div className="pointer-events-none absolute inset-x-6 bottom-3 opacity-80">
          <WaveformStrip manager={manager} />
        </div>
        {infoOpen && !editing && (
          <div className="sheet-in absolute inset-x-5 bottom-12 rounded-2xl border border-kiln bg-night-900/90 p-4 shadow-2xl backdrop-blur">
            <p className="font-display text-[20px] font-medium text-plaster">{instrument.instrumentName}</p>
            <p className="mt-1 font-ui text-[14px] leading-relaxed text-plaster/85">{instrument.note}</p>
            {canFit && (
              <p className="mt-2 font-ui text-[12.5px] leading-snug text-sand">
                Touch points not on the strings? Tap the corners icon at the top and drag them into place.
              </p>
            )}
          </div>
        )}
      </main>

      {editing ? (
        <FitToolbar
          geometry={geometry}
          aspect={original.aspect}
          selectedHead={selectedHead}
          onSelectHead={setSelectedHead}
          onChange={setGeometry}
          onReset={() => setGeometry(beforeEdit.current)}
          onDone={() => setEditing(false)}
        />
      ) : (
        <BottomBar
          scaleId={scaleId}
          defaultScaleName={instrument.acousticParams.scaleName}
          reverb={reverb}
          sustain={sustain}
          mode={mode}
          rhythms={rhythms}
          rhythmIdx={rhythmIdx}
          isWind={isWind}
          blowMode={blowMode}
          blowHint={blowHint}
          onBlowMode={(on) => {
            setInfoOpen(false);
            setBlowMode(on);
          }}
          onMode={(m) => {
            setInfoOpen(false);
            if (m !== 'manual') setBlowMode(false);
            setMode(m);
          }}
          onRhythm={setRhythmIdx}
          onScale={setScaleId}
          onReverb={setReverb}
          onSustain={setSustain}
        />
      )}
    </div>
  );
}
