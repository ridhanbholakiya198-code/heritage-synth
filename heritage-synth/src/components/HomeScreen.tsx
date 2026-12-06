import { PRESETS } from '../data/presets';
import type { Instrument } from '../types';
import { CameraIcon, ImageIcon, KeyIcon } from './Icons';
import { PresetArt } from './PresetArt';

interface Props {
  hasKey: boolean;
  error: string | null;
  onDismissError: () => void;
  onPreset: (inst: Instrument) => void;
  onPhoto: (kind: 'camera' | 'gallery') => void;
  onSettings: () => void;
}

export function HomeScreen({ hasKey, error, onDismissError, onPreset, onPhoto, onSettings }: Props) {
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-ebony">
      <header className="safe-top flex items-start justify-between px-5 pt-5">
        <div>
          <p className="font-ui text-[11px] uppercase tracking-[0.3em] text-brass">Living Heritage</p>
          <h1 className="mt-1 font-display text-3xl leading-tight text-ivory">
            Heritage <span className="text-gold">Synth</span>
          </h1>
          <p className="mt-2 max-w-[17rem] font-ui text-sm leading-snug text-ivory/70">
            Photograph any instrument, painting or carving and play it.
          </p>
        </div>
        <button
          type="button"
          onClick={onSettings}
          aria-label="API key settings"
          className={`relative mt-1 flex h-11 w-11 items-center justify-center rounded-full border text-gold active:bg-ebony-600 ${
            hasKey ? 'border-gold/40' : 'border-gold'
          }`}
        >
          <KeyIcon />
          {!hasKey && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-gold" />}
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="mx-5 mt-4 flex items-start gap-3 rounded-xl border border-gold/50 bg-ebony-700 p-3 font-ui text-sm text-ivory"
        >
          <p className="flex-1">{error}</p>
          <button type="button" onClick={onDismissError} className="text-gold" aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      <section className="mt-6 grid grid-cols-2 gap-3 px-5">
        <button type="button" onClick={() => onPhoto('camera')} className="action-btn">
          <CameraIcon size={26} />
          <span>Take Photo</span>
        </button>
        <button type="button" onClick={() => onPhoto('gallery')} className="action-btn">
          <ImageIcon size={26} />
          <span>From Gallery</span>
        </button>
      </section>
      {!hasKey && (
        <p className="mt-2 px-5 font-ui text-xs text-brass">
          Photo analysis needs your free Gemini API key (tap the key). The demo instruments work right now.
        </p>
      )}

      <section className="mt-8 px-5 pb-8">
        <h2 className="font-display text-sm uppercase tracking-[0.2em] text-brass">Demo instruments · works offline</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPreset(p)}
              className="group overflow-hidden rounded-2xl border border-gold/30 bg-ebony-800 text-left active:scale-[0.98]"
            >
              <div className="aspect-square w-full">
                {p.presetArt && <PresetArt id={p.presetArt} uid="thumb" />}
              </div>
              <div className="px-3 py-2.5">
                <p className="font-display text-base text-ivory">{p.instrumentName}</p>
                <p className="font-ui text-[11px] uppercase tracking-[0.14em] text-brass">
                  {p.origin} · {p.era}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
