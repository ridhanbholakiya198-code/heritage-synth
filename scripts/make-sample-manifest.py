"""Builds public/samples/manifest.json from the folders in public/samples/."""
import json
import os
import re

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "samples")
EXT = (".mp3", ".ogg", ".wav", ".m4a")
NOTE = re.compile(r"^([A-Ga-g][#b]?-?\d)$")

packs = {}
for name in sorted(os.listdir(ROOT)):
    folder = os.path.join(ROOT, name)
    if not os.path.isdir(folder):
        continue
    pack = {}
    notes, hits = {}, []
    for f in sorted(os.listdir(folder)):
        stem, ext = os.path.splitext(f)
        if ext.lower() not in EXT:
            continue
        rel = f"{name}/{f}"
        if NOTE.match(stem) or stem.isdigit():
            notes[stem] = rel
        else:
            hits.append(rel)
    meta = os.path.join(folder, "pack.json")
    if os.path.exists(meta):
        pack.update(json.load(open(meta)))
    if notes:
        pack["notes"] = notes
    if hits:
        pack["hits"] = hits
    if "notes" in pack or "hits" in pack:
        packs[name] = pack

out = os.path.join(ROOT, "manifest.json")
json.dump({"packs": packs}, open(out, "w"), indent=2)
print(f"{len(packs)} pack(s): {', '.join(packs) or 'none'}")
