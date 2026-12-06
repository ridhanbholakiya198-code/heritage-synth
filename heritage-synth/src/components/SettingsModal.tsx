import { useEffect, useState } from 'react';
import { DEFAULT_MODEL, type AppSettings } from '../services/storage';

interface Props {
  open: boolean;
  initial: AppSettings;
  notice?: string | null;
  onSave: (s: AppSettings) => void;
  onClose: () => void;
}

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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Gemini API key"
    >
      <div className="safe-bottom w-full max-w-md rounded-t-3xl border border-gold/40 bg-ebony-800 p-5 shadow-2xl sm:rounded-3xl">
        <h2 className="font-display text-xl text-gold-soft">Your Gemini API key</h2>
        <p className="mt-2 font-ui text-sm leading-relaxed text-ivory/80">
          Heritage Synth uses Google Gemini Vision to recognise instruments in your photos. Paste your own free key from{' '}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="text-gold underline underline-offset-2"
          >
            aistudio.google.com/apikey
          </a>
          . It is stored only on this device and is sent only to Google. Photos you analyse are sent to Google too.
        </p>
        {notice && <p className="mt-3 rounded-lg border border-gold/40 bg-ebony-700 p-2 font-ui text-sm text-ivory">{notice}</p>}

        <label className="mt-4 block font-ui text-xs uppercase tracking-[0.16em] text-brass">API key</label>
        <div className="mt-1 flex gap-2">
          <input
            type={show ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="AIza…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="h-11 min-w-0 flex-1 rounded-xl border border-gold/30 bg-ebony-900 px-3 font-ui text-sm text-ivory placeholder:text-ivory/30 focus:border-gold focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="h-11 rounded-xl border border-gold/30 px-3 font-ui text-xs text-gold"
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </div>

        <label className="mt-4 block font-ui text-xs uppercase tracking-[0.16em] text-brass">Model</label>
        <input
          type="text"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          autoCapitalize="off"
          spellCheck={false}
          className="mt-1 h-11 w-full rounded-xl border border-gold/30 bg-ebony-900 px-3 font-ui text-sm text-ivory focus:border-gold focus:outline-none"
        />
        <p className="mt-1 font-ui text-xs text-ivory/50">Default: {DEFAULT_MODEL}. Change it if Google renames or retires the model.</p>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-xl border border-gold/30 font-ui text-sm text-ivory active:bg-ebony-600"
          >
            Skip · use demos
          </button>
          <button
            type="button"
            onClick={() => onSave({ apiKey: apiKey.trim(), model: model.trim() || DEFAULT_MODEL })}
            className="h-12 flex-1 rounded-xl bg-gold font-ui text-sm font-semibold text-ebony active:opacity-90"
          >
            Save
          </button>
        </div>
        {initial.apiKey && (
          <button
            type="button"
            onClick={() => onSave({ apiKey: '', model: model.trim() || DEFAULT_MODEL })}
            className="mt-3 w-full text-center font-ui text-xs text-ivory/50 underline underline-offset-2"
          >
            Remove saved key
          </button>
        )}
      </div>
    </div>
  );
}
