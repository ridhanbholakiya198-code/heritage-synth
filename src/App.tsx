import { useEffect, useRef, useState } from 'react';
import { AudioEngineManager } from './audio/AudioEngineManager';
import { zonesFor } from './data/geometry';
import { HomeScreen } from './components/HomeScreen';
import { PlayScreen } from './components/PlayScreen';
import { SettingsModal } from './components/SettingsModal';
import { analyzeInstrument, GeminiError } from './services/gemini';
import { DEFAULT_MODEL, loadSettings, markFirstRunDone, saveSettings, type AppSettings } from './services/storage';
import type { Instrument } from './types';
import { pickImage, prepareImage } from './utils/image';

type Screen = 'home' | 'analyzing' | 'play';

const STEPS = ['Looking at the photo', 'Finding strings, skins and holes', 'Placing the touch points', 'Tuning to the instrument'];

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [settings, setSettings] = useState<AppSettings>({ apiKey: '', model: DEFAULT_MODEL });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [manager, setManager] = useState<AudioEngineManager | null>(null);
  const managerRef = useRef<AudioEngineManager | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // load saved settings; on first launch ask for the key
  useEffect(() => {
    let alive = true;
    loadSettings().then((s) => {
      if (!alive) return;
      setSettings({ apiKey: s.apiKey, model: s.model });
      if (!s.apiKey && !s.firstRunDone) setSettingsOpen(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // cycle the analysing messages
  useEffect(() => {
    if (screen !== 'analyzing') return;
    setStep(0);
    const id = window.setInterval(() => setStep((s) => (s + 1) % STEPS.length), 1800);
    return () => window.clearInterval(id);
  }, [screen]);

  /** Created lazily inside a user gesture so the browser allows audio. */
  const ensureManager = (): AudioEngineManager => {
    if (!managerRef.current) {
      managerRef.current = new AudioEngineManager();
      setManager(managerRef.current);
    }
    void managerRef.current.resume();
    return managerRef.current;
  };

  const openPreset = (inst: Instrument) => {
    ensureManager();
    setError(null);
    setInstrument(inst);
    setScreen('play');
  };

  const handlePhoto = async (kind: 'camera' | 'gallery') => {
    ensureManager();
    setError(null);
    if (!settings.apiKey) {
      setSettingsNotice('Add your free Gemini key to read photos, or try a practice board.');
      setSettingsOpen(true);
      return;
    }
    let prepared;
    try {
      const picked = await pickImage(kind);
      if (!picked) return;
      prepared = await prepareImage(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open the camera or gallery.');
      return;
    }

    setPhoto(prepared.dataUrl);
    setScreen('analyzing');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const analysis = await analyzeInstrument({
        apiKey: settings.apiKey,
        model: settings.model,
        imageBase64: prepared.base64,
        mimeType: prepared.mimeType,
        signal: ctrl.signal,
      });
      const aspect = prepared.width / prepared.height;
      setInstrument({
        ...analysis,
        id: `photo-${Date.now()}`,
        source: 'photo',
        imageUrl: prepared.dataUrl,
        aspect,
        playableZones: zonesFor(analysis, aspect),
      });
      setScreen('play');
    } catch (e) {
      if (ctrl.signal.aborted) {
        setScreen('home');
        return;
      }
      const err = e instanceof GeminiError ? e : null;
      setError(err ? err.message : 'Something went wrong while analysing the photo.');
      setScreen('home');
      if (err?.kind === 'auth') {
        setSettingsNotice(err.message);
        setSettingsOpen(true);
      }
    } finally {
      abortRef.current = null;
    }
  };

  const closeSettings = () => {
    setSettingsOpen(false);
    setSettingsNotice(null);
    void markFirstRunDone();
  };

  const handleSave = async (s: AppSettings) => {
    await saveSettings(s);
    setSettings(s);
    setError(null);
    closeSettings();
  };

  return (
    <div className="h-full w-full bg-night text-plaster">
      {screen === 'home' && (
        <HomeScreen
          hasKey={!!settings.apiKey}
          error={error}
          onDismissError={() => setError(null)}
          onPreset={openPreset}
          onPhoto={handlePhoto}
          onSettings={() => {
            setSettingsNotice(null);
            setSettingsOpen(true);
          }}
        />
      )}

      {screen === 'analyzing' && (
        <div className="film relative flex h-full flex-col items-center justify-center overflow-hidden px-8 text-center">
          {photo && <img src={photo} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl" />}
          <div className="relative flex w-full flex-col items-center">
            {photo && (
              <div className="relative mb-9 w-full max-w-[17rem] overflow-hidden rounded-[20px] shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
                <img src={photo} alt="Your photo" className="block max-h-[44vh] w-full object-cover" />
                <div className="scan-line" />
              </div>
            )}
            <p className="font-display text-[26px] font-medium leading-tight text-plaster">{STEPS[step]}</p>
            <p className="mt-2 max-w-[18rem] font-ui text-[14px] leading-relaxed text-sand">
              Gemini is reading your photo. This takes a few seconds.
            </p>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="mt-8 h-12 rounded-full border border-kiln px-8 font-ui text-[15px] text-plaster active:bg-night-600"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {screen === 'play' && instrument && manager && (
        <PlayScreen instrument={instrument} manager={manager} onBack={() => setScreen('home')} />
      )}

      <SettingsModal
        open={settingsOpen}
        initial={settings}
        notice={settingsNotice}
        onSave={handleSave}
        onClose={closeSettings}
      />
    </div>
  );
}
