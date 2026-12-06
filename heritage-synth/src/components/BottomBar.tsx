import { SCALE_PRESETS } from '../data/scales';
import { NewPhotoIcon, ResetIcon, SustainIcon } from './Icons';

interface Props {
  scaleId: string;
  defaultScaleName: string;
  reverb: number;
  sustain: boolean;
  onScale: (id: string) => void;
  onReverb: (v: number) => void;
  onSustain: (on: boolean) => void;
  onReset: () => void;
  onNew: () => void;
}

const btn =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/30 bg-ebony-800 text-gold active:scale-95 active:bg-ebony-600';

/** Performance bar: scale / raga, reverb, sustain, reset and new-photo. */
export function BottomBar(p: Props) {
  return (
    <div className="safe-bottom border-t border-gold/20 bg-ebony-900/95 px-3 pb-2 pt-3">
      <div className="flex items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Scale or raga</span>
          <select
            value={p.scaleId}
            onChange={(e) => p.onScale(e.target.value)}
            className="h-11 w-full truncate rounded-xl border border-gold/30 bg-ebony-800 px-3 font-ui text-sm text-ivory focus:border-gold focus:outline-none"
          >
            <option value="default">{p.defaultScaleName} (instrument)</option>
            {SCALE_PRESETS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          aria-pressed={p.sustain}
          aria-label="Sustain"
          onClick={() => p.onSustain(!p.sustain)}
          className={`${btn} ${p.sustain ? '!border-gold !bg-gold !text-ebony' : ''}`}
        >
          <SustainIcon />
        </button>
        <button type="button" aria-label="Reset controls" onClick={p.onReset} className={btn}>
          <ResetIcon />
        </button>
        <button type="button" aria-label="New photo" onClick={p.onNew} className={btn}>
          <NewPhotoIcon />
        </button>
      </div>
      <label className="mt-3 flex items-center gap-3">
        <span className="w-14 shrink-0 font-display text-xs uppercase tracking-[0.18em] text-brass">Reverb</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={p.reverb}
          onChange={(e) => p.onReverb(parseFloat(e.target.value))}
          className="gold-range w-full"
        />
      </label>
    </div>
  );
}
