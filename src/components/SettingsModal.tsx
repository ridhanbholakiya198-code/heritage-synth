import { useEffect, useState } from 'react';
import { DEFAULT_MODEL, type AppSettings } from '../services/storage';

interface Props {
  open: boolean;
  initial: AppSettings;
  notice?: string | null;
  onSave: (s: AppSettings) => void;
  onClose: () => void;
}

const field =
  'h-12 min-w-0 rounded-2xl border border-kiln bg-night-900 px-4 font-ui text-[15px] text-plaster placeholder:text-plaster/30 focus:border-sand focus:outline-none';

/** Bring-your-own-key dialog. The key is stored only on this device (Capacitor Preferences). */
export function SettingsModal({ open, initial, notice, onSave, onClose }: Props) {
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [model, setModel] = useState(initial.model);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (open) {
      setApiKey(initial.apiKey);
      setModel(initial.model);
      setShow(false);
    }
  }, [open, initial]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70" role="dialog" aria-modal="true" aria-label="Gemini key">
      <div className="sheet-in safe-bottom w-full max-w-md rounded-t-[28px] border border-kiln bg-night-800 px-6 pt-6 shadow-2xl">
        <h2 className="font-display text-[26px] font-medium leading-tight text-plaster">Your Gemini key</h2>
        <p className="mt-2 font-ui text-[14px] leading-relaxed text-plaster/80">
          Gemini reads your photo to find the instrument. Get a free key at{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-marigold underline underline-offset-2">
            aistudio.google.com/apikey
          </a>
          . The key stays on this device and goes only to Google, and so do the photos you analyse.
        </p>
        {notice && <p className="mt-3 rounded-2xl border border-terracotta/60 bg-night-700 p-3 font-ui text-[14px] text-plaster">{notice}</p>}

        <label className="mt-5 block font-ui text-[13px] text-sand" htmlFor="gk">
          Key
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="gk"
            type={show ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="AIza…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className={`${field} flex-1`}
          />
          <button type="button" onClick={() => setShow((v) => !v)} className="h-12 rounded-2xl border border-kiln px-4 font-ui text-[13px] text-plaster">
            {show ? 'Hide' : 'Show'}
          </button>
        </div>

        <label className="mt-4 block font-ui text-[13px] text-sand" htmlFor="gm">
          Model
        </label>
        <input
          id="gm"
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          autoCapitalize="off"
          spellCheck={false}
          className={`${field} mt-1.5 w-full`}
        />
        <p className="mt-1.5 font-ui text-[12px] text-sand">Default: {DEFAULT_MODEL}. Change it if Google renames or retires the model.</p>

        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onClose} className="h-[52px] flex-1 rounded-full border border-kiln font-ui text-[15px] text-plaster active:bg-night-600">
            Use practice boards
          </button>
          <button
            type="button"
            onClick={() => onSave({ apiKey: apiKey.trim(), model: model.trim() || DEFAULT_MODEL })}
            className="h-[52px] flex-1 rounded-full bg-terracotta font-ui text-[15px] font-semibold text-plaster active:bg-terracotta-deep"
          >
            Save key
          </button>
        </div>
      </div>
    </div>
  );
}
