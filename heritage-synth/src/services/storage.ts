import { Preferences } from '@capacitor/preferences';

export const DEFAULT_MODEL = 'gemini-2.5-flash';

export interface AppSettings {
  apiKey: string;
  model: string;
}

const K_KEY = 'gemini_api_key';
const K_MODEL = 'gemini_model';
const K_FIRST = 'first_run_done';

/** Capacitor Preferences = SharedPreferences on Android, localStorage in the browser. */
export async function loadSettings(): Promise<AppSettings & { firstRunDone: boolean }> {
  try {
    const [k, m, f] = await Promise.all([
      Preferences.get({ key: K_KEY }),
      Preferences.get({ key: K_MODEL }),
      Preferences.get({ key: K_FIRST }),
    ]);
    return { apiKey: k.value ?? '', model: m.value || DEFAULT_MODEL, firstRunDone: f.value === '1' };
  } catch {
    return { apiKey: '', model: DEFAULT_MODEL, firstRunDone: false };
  }
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await Preferences.set({ key: K_KEY, value: s.apiKey.trim() });
  await Preferences.set({ key: K_MODEL, value: s.model.trim() || DEFAULT_MODEL });
}

export async function markFirstRunDone(): Promise<void> {
  await Preferences.set({ key: K_FIRST, value: '1' });
}
