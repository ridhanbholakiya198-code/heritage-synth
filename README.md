# Heritage Synth

Photograph any musical instrument — or a painting, carving or museum piece that contains one — and play it.
Google Gemini Vision identifies the instrument and marks its real playing surface (fingerboard corners, drum skins, finger holes); the app turns that geometry into exact touch zones, and you can fine-tune it by hand with the Fit tool; four physics-inspired
Web Audio engines synthesise the sound live. No audio files are used anywhere.

React + TypeScript + Tailwind, packaged for Android with Capacitor.

## 1. Run locally

Requirements: Node 20+ (Capacitor 7).

```bash
npm install
npm run dev          # http://localhost:5173 (also reachable on your LAN)
```

The four practice boards (Veena, Tabla, Bansuri, Sarangi) work immediately, offline, with no API key.
For photo analysis, tap the key icon and paste your own free Gemini key from <https://aistudio.google.com/apikey>.

Type-check: `npm run typecheck`

## 2. Build the Android APK

Requirements: Android Studio (latest stable), JDK 21 (bundled with Android Studio), Android SDK.

```bash
npm install
npm run cap:add          # once: creates the android/ project
npm run cap:sync         # builds the web app and copies it into android/
```

Add camera permissions once, in `android/app/src/main/AndroidManifest.xml`, inside `<manifest>` (above `<application>`):

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
```

Then either:

- **Android Studio:** `npm run android:open` → Build ▸ Build Bundle(s) / APK(s) ▸ Build APK(s), or press Run on a device.
- **Command line:** `npm run android:apk` → `android/app/build/outputs/apk/debug/app-debug.apk`
  (on Windows use `cd android && gradlew.bat assembleDebug`).
- **Install on a connected phone:** `npm run android:run`

For a release build, create a keystore and use Build ▸ Generate Signed Bundle / APK in Android Studio.
The app is fully offline-capable: only photo analysis needs the internet.

After every code change: `npm run cap:sync`, then rebuild.

## 3. Project structure

```
src/
  audio/
    AudioEngineManager.ts      AudioContext, reverb, compressor, analyser, note routing
    engineTypes.ts             shared engine / voice interfaces
    dsp.ts                     noise, impulse response, buzz curve helpers
    engines/
      karplusStrong.ts         Karplus-Strong string renderer (fractional-delay tuned)
      PluckedStringEngine.ts   Veena / Sitar / Guitar / Pipa / Oud
      BowedStringEngine.ts     Sarangi / Violin / Erhu / Esraj
      WindEngine.ts            Bansuri / Flute / Shehnai / Harmonium
      tablaVoices.ts           Dayan + Bayan strokes, pitch-drop envelopes
      PercussionEngine.ts      Tabla / Mridangam / Dholak / Taiko / Ghatam / bells
  services/
    gemini.ts                  Vision request, JSON schema contract, validation + fallbacks
    storage.ts                 API key + model (Capacitor Preferences)
  components/                  Home, Play, Stage (multi-touch), BottomBar, Settings, preset art
  data/                        demo instruments, raga / scale presets
  utils/                       image resize, camera/gallery, haptics, hit-testing
```

## 4. How it works

**Gemini contract** (`services/gemini.ts`): the photo is downscaled to 1024 px JPEG and sent with a strict response
schema. The reply has `instrumentName`, `origin`, `era`, a two-sentence `note`, `engineType`
(`plucked_string | bowed_string | wind | percussion`), `acousticParams` (base Hz, scale semitones, resonance Q, decay,
brightness, harmonic richness, plus sympathetic/buzz/glide/vibrato/pitch-drop) and `playableZones`
(`x, y, width, height` in %, scale degree, label, shape, strike type). Everything is clamped and validated, and a
generic layout is used if the model returns no usable zones.

**Engines**
- *Plucked*: Karplus-Strong string rendered to a cached buffer (loop filter = brightness, all-pass fractional tuning,
  comb-filtered excitation = pluck position) → jawari buzz waveshaper → body formants, plus swelling sympathetic strings.
- *Bowed*: detuned saw + triangle → formants → pressure-controlled lowpass, rosin noise, delayed vibrato,
  meend (glide) when you drag between zones.
- *Wind*: richness-controlled harmonic wave + warm triangle, band-passed pink breath noise, chiff, breath-attack envelope, bendable pitch.
- *Percussion*: pitch-dropping partial banks and noise transients. Tabla has dayan Na / Tin / Ta, bayan Ge (touch
  height = palm pressure = pitch bend) and Ka; other drums use centre-vs-rim sensitivity; bells use inharmonic partials.

**Controls**: raga / scale selector, reverb, sustain, reset, new photo. Multi-touch is handled with pointer events and
`touch-action: none`, so chords and fast bols work without scroll or zoom interference.

## 5. Notes

- The API key is never in the source. It lives in Android SharedPreferences on the device and is sent only to Google.
- The model defaults to `gemini-2.5-flash`; if Google renames or retires it, change the model name in Settings — no rebuild needed.
- Fonts are system serif / sans so the app stays fully offline.
- Sound is synthesised, not sampled: it is expressive and instrument-flavoured, but it is a model, not a recording.


## Redesign notes (v2)

- New cinematic design (Bhaktapur dusk palette), fonts bundled via @fontsource (works offline). Run `npm install` once for the new font packages.
- `src/data/geometry.ts` compiles `Geometry` (strings / drums / holes) into polygon zones. `src/utils/hitTest.ts` hit-tests exact polygons.
- `FitEditor.tsx` is the manual adjust tool (corner handles, drum handles, hole dots).
- Practice boards are drawn from the same geometry (`BoardArt.tsx`); no cartoon instruments remain.

## Sound architecture (v5)

- **Universal voice parameters.** Gemini describes every photographed instrument with numbers (`voice`: body resonances, attack, bend, gamaka, jawari, lipBuzz, friction, crack, double, roll, chirp, single). The engines read only these numbers, never an instrument name. A few well-known instruments (shankha, veena, sitar, damaru, dhol, ravanahatha) have default presets that Gemini's values override.
- **Real recordings (optional).** `public/samples/` takes real recordings; see its README. Gemini picks the matching pack, otherwise the synthesiser plays.
- **Blow mode** for wind instruments uses the microphone (`src/audio/BreathInput.ts`). Instruments without finger holes (shankha, horns) need no fingers.
- Android permissions (camera, microphone) are added by `scripts/patch-manifest.py` during the Codemagic build.
