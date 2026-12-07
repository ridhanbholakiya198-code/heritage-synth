import { SCALE_PRESETS } from '../data/scales';
import type { RhythmPattern } from '../types';
import { SustainIcon } from './Icons';

export type PlayMode = 'manual' | 'guide' | 'auto';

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
  isWind?: boolean;
  blowMode?: boolean;
  blowHint?: string;
  onBlowMode?: (on: boolean) => void;
  onReverb: (v: number) => void;
  onSustain: (on: boolean) => void;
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
      <div className="flex items-center gap-2">
        <div role="group" aria-label="Play mode" className="flex shrink-0 rounded-full border border-kiln bg-night-800 p-1 font-ui text-[14px]">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={p.mode === m.id}
              onClick={() => p.onMode(m.id)}
              className={`h-9 rounded-full px-4 font-medium transition ${p.mode === m.id ? 'bg-plaster text-night' : 'text-sand'}`}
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
        ) : p.isWind && p.onBlowMode ? (
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
            {p.blowMode && p.blowHint && (
              <span className="min-w-0 truncate font-ui text-[11px] text-amber-300">{p.blowHint}</span>
            )}
            <button
              type="button"
              aria-pressed={p.blowMode}
              onClick={() => p.onBlowMode?.(!p.blowMode)}
              className={`h-9 shrink-0 rounded-full border px-3.5 font-ui text-[13px] font-medium transition ${
                p.blowMode ? 'border-plaster bg-plaster text-night' : 'border-kiln bg-night-800 text-sand'
              }`}
            >
              {p.blowMode ? 'Mic: Blow' : 'Touch'}
            </button>
          </div>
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
