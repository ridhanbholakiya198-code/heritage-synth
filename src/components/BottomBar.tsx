import type { BreathInput } from '../audio/BreathInput';
import { SCALE_PRESETS } from '../data/scales';
import { BreathMeter } from './BreathMeter';
import type { RhythmPattern } from '../types';
import { SustainIcon } from './Icons';

export type PlayMode = 'manual' | 'guide' | 'auto';

export interface BlowUi {
  on: boolean;
  busy: boolean;
  error: string | null;
  needsFingers: boolean;
  input: BreathInput | null;
  sensitivity: number;
  onToggle: () => void;
  onSensitivity: (v: number) => void;
}

interface Props {
  scaleId: string;
  defaultScaleName: string;
  reverb: number;
  sustain: boolean;
  mode: PlayMode;
  rhythms: RhythmPattern[];
  rhythmIdx: number;
  onMode: (m: PlayMode) => void;
  onRhythm: (idx: number) => void;
  onScale: (id: string) => void;
  onReverb: (v: number) => void;
  onSustain: (on: boolean) => void;
  /** Present only for blown instruments. */
  blow?: BlowUi;
}

const MODES: Array<{ id: PlayMode; label: string }> = [
  { id: 'manual', label: 'Play' },
  { id: 'guide', label: 'Follow' },
  { id: 'auto', label: 'Auto' },
];

const select =
  'h-11 min-w-0 truncate rounded-full border border-kiln bg-night-800 pl-5 pr-3 font-ui text-[14px] text-plaster focus:border-sand focus:outline-none';

export function BottomBar(p: Props) {
  return (
    <div className="safe-bottom border-t border-kiln/70 bg-night-900/95 px-4 pt-3">
      {p.blow && (
        <div className="mb-3">
          <div className="flex items-center gap-3">
            <div role="group" aria-label="How to play" className="flex shrink-0 rounded-full border border-kiln bg-night-800 p-1 font-ui text-[14px]">
              {(['Touch', 'Blow'] as const).map((label) => {
                const active = (label === 'Blow') === p.blow!.on;
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    disabled={p.blow!.busy}
                    onClick={() => !active && p.blow!.onToggle()}
                    className={`h-9 rounded-full px-4 font-medium transition ${active ? 'bg-marigold text-night' : 'text-sand'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {p.blow.on && p.blow.input ? (
              <BreathMeter input={p.blow.input} />
            ) : (
              <p className="min-w-0 flex-1 font-ui text-[12px] leading-snug text-sand">
                {p.blow.busy ? 'Asking for the microphone…' : 'Blow into the mic like the real instrument.'}
              </p>
            )}
          </div>
          {p.blow.on && (
            <>
              <p className="mt-2 font-ui text-[12px] leading-snug text-sand">
                {p.blow.needsFingers
                  ? 'Blow to sound the note and press the holes with your fingers to change it. Headphones avoid feedback.'
                  : 'No fingers needed. Just blow, softly or hard. Headphones avoid feedback.'}
              </p>
              <label className="mt-1 flex items-center gap-3">
                <span className="w-14 shrink-0 font-ui text-[13px] text-sand">Mic</span>
                <input
                  type="range"
                  min={0.6}
                  max={3.2}
                  step={0.05}
                  value={p.blow.sensitivity}
                  onChange={(e) => p.blow!.onSensitivity(parseFloat(e.target.value))}
                  className="warm-range w-full"
                />
              </label>
            </>
          )}
          {p.blow.error && (
            <p role="alert" className="mt-2 rounded-xl border border-terracotta/70 bg-night-700 p-2.5 font-ui text-[12.5px] leading-snug text-plaster">
              {p.blow.error}
            </p>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Play mode" className="flex shrink-0 rounded-full border border-kiln bg-night-800 p-1 font-ui text-[14px]">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={p.mode === m.id}
              disabled={!!p.blow?.on}
              onClick={() => p.onMode(m.id)}
              className={`h-9 rounded-full px-4 font-medium transition ${p.mode === m.id ? 'bg-plaster text-night' : 'text-sand'} disabled:opacity-40`}
            >
              {m.label}
            </button>
          ))}
        </div>
        {p.mode !== 'manual' ? (
          <select aria-label="Pattern" value={p.rhythmIdx} onChange={(e) => p.onRhythm(Number(e.target.value))} className={`${select} flex-1`}>
            {p.rhythms.map((r, i) => (
              <option key={i} value={i}>
                {r.name}, {r.bpm} BPM
              </option>
            ))}
          </select>
        ) : (
          <p className="min-w-0 flex-1 truncate pl-1 font-ui text-[12px] leading-tight text-sand">Touch to play</p>
        )}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <select aria-label="Raga or scale" value={p.scaleId} onChange={(e) => p.onScale(e.target.value)} className={`${select} flex-1`}>
          <option value="default">{p.defaultScaleName} (own)</option>
          {SCALE_PRESETS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={p.sustain}
          aria-label="Sustain"
          onClick={() => p.onSustain(!p.sustain)}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border active:scale-95 ${
            p.sustain ? 'border-plaster bg-plaster text-night' : 'border-kiln text-plaster'
          }`}
        >
          <SustainIcon size={20} />
        </button>
      </div>

      <label className="mt-1 flex items-center gap-3">
        <span className="w-14 shrink-0 font-ui text-[13px] text-sand">Reverb</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={p.reverb}
          onChange={(e) => p.onReverb(parseFloat(e.target.value))}
          className="warm-range w-full"
        />
      </label>
    </div>
  );
}
