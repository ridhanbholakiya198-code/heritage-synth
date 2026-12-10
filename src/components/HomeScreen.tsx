import { PRESETS } from '../data/presets';
import type { Instrument } from '../types';
import { BoardArt } from './BoardArt';
import { HeroScene } from './HeroScene';
import { CameraIcon, ImageIcon, KeyIcon } from './Icons';

interface Props {
  hasKey: boolean;
  error: string | null;
  onDismissError: () => void;
  onPreset: (inst: Instrument) => void;
  onPhoto: (kind: 'camera' | 'gallery') => void;
  onSettings: () => void;
}

const FAMILY: Record<Instrument['engineType'], string> = {
  plucked_string: 'Plucked',
  bowed_string: 'Bowed',
  wind: 'Blown',
  percussion: 'Struck',
};

export function HomeScreen({ hasKey, error, onDismissError, onPreset, onPhoto, onSettings }: Props) {
  return (
    <div className="film flex h-full flex-col overflow-y-auto bg-night">
      <header className="safe-top flex items-start justify-between px-6 pt-3">
        <div>
          <h1 className="font-display text-[38px] font-medium leading-none tracking-tight text-plaster">Heritage Synth</h1>
          <p className="mt-1.5 font-deva text-[15px] text-sand">हेरिटेज सिंथ</p>
        </div>
        <button
          type="button"
          onClick={onSettings}
          aria-label="Gemini key"
          className={`mt-1 flex h-11 items-center gap-2 rounded-full border px-3.5 font-ui text-[13px] active:bg-night-600 ${
            hasKey ? 'border-kiln text-sand' : 'border-terracotta text-plaster'
          }`}
        >
          <KeyIcon size={18} />
          {!hasKey && <span>Add key</span>}
        </button>
      </header>

      <section className="mx-5 mt-5 overflow-hidden rounded-[22px] shadow-[0_20px_50px_rgba(0,0,0,0.5)]" style={{ aspectRatio: '1.5' }}>
        <HeroScene />
      </section>

      <section className="px-6 pt-6">
        <h2 className="max-w-[20rem] font-display text-[27px] font-medium leading-[1.12] text-plaster">
          Photograph an instrument and play it with your fingers.
        </h2>
        <p className="mt-2 max-w-[21rem] font-ui text-[15px] leading-relaxed text-sand">
          Works on real instruments, temple carvings and paintings. The app finds the strings, drum skins or holes and plays that instrument’s own sound.
        </p>
      </section>

      {error && (
        <div role="alert" className="mx-6 mt-4 flex items-start gap-3 rounded-2xl border border-terracotta/70 bg-night-700 p-3.5 font-ui text-sm text-plaster">
          <p className="flex-1 leading-snug">{error}</p>
          <button type="button" onClick={onDismissError} className="px-1 text-sand" aria-label="Dismiss message">
            ✕
          </button>
        </div>
      )}

      <section className="px-6 pt-5">
        <button
          type="button"
          onClick={() => onPhoto('camera')}
          className="flex h-[58px] w-full items-center justify-center gap-3 rounded-full bg-terracotta font-ui text-[16px] font-semibold text-plaster shadow-[0_10px_30px_rgba(196,96,59,0.35)] active:bg-terracotta-deep"
        >
          <CameraIcon size={22} />
          Photograph an instrument
        </button>
        <button
          type="button"
          onClick={() => onPhoto('gallery')}
          className="mt-3 flex h-[52px] w-full items-center justify-center gap-3 rounded-full border border-kiln font-ui text-[15px] font-medium text-plaster active:bg-night-600"
        >
          <ImageIcon size={20} />
          Choose from gallery
        </button>
        {!hasKey && (
          <p className="mt-3 font-ui text-[13px] leading-snug text-sand">
            Reading photos needs a free Gemini key.{' '}
            <button type="button" onClick={onSettings} className="text-marigold underline underline-offset-2">
              Add your key
            </button>
          </p>
        )}
      </section>

      <section className="pb-10 pt-9">
        <div className="px-6">
          <h2 className="font-display text-[24px] font-medium text-plaster">Practice boards</h2>
          <p className="mt-0.5 font-ui text-[13px] text-sand">No photo needed. Works offline.</p>
        </div>
        <div className="hide-scroll mt-4 flex gap-3 overflow-x-auto px-6">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPreset(p)}
              className="shrink-0 overflow-hidden rounded-[18px] border border-kiln/70 bg-night-800 text-left active:scale-[0.98]"
            >
              <div className="relative" style={{ height: 176, width: Math.round(176 * p.aspect) }}>
                <BoardArt instrument={p} />
              </div>
              <div className="px-3.5 pb-3.5 pt-3">
                <p className="font-display text-[19px] font-medium leading-tight text-plaster">{p.instrumentName}</p>
                <p className="mt-0.5 font-ui text-[12px] text-sand">
                  {FAMILY[p.engineType]}, {p.origin}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
