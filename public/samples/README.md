# Real-recording sample packs (optional)

Put real recordings here to make an instrument sound exactly like itself.

    public/samples/
      sitar/
        C3.mp3  G3.mp3  C4.mp3  G4.mp3      one file per recorded note (name = note, e.g. F#3)
        pack.json                           optional: {"label": "Sitar", "loop": [1.2, 2.4]}
      dhol/
        hit1.wav  hit2.wav                  unpitched strikes, deepest head first

Then run `python3 scripts/make-sample-manifest.py` and rebuild. Gemini is told which packs exist and picks the
matching one for the photographed instrument. Instruments without a pack still play from the synthesiser.

Use only recordings you own or that are CC0 / properly licensed.
Tips: 2-6 notes per octave is plenty, one note per file, no reverb, 44.1 kHz mp3/ogg/wav.
`loop` (seconds) is only needed for sustained instruments (flutes, bowed strings, horns).
