"""Register a finished ML lab (and its glossary terms) in the shared files, safely when several people do it at once.

usage: python scripts/dev/ml-register-piece.py spec.json

spec.json:
{
  "name": "sum-lab",                       # the name used in <!-- play: name -->
  "title": "Four ways to add a million numbers",
  "blurb": "One sentence for readers without scripts. No <, > or & characters.",
  "widget": "sumLab.js",                   # a file that already exists in webapp/src/lib/play/widgets/
  "configKey": "sum",                      # the key in PLAY_ML (webapp/src/config/play-ml.js)
  "configBody": "  sum: {\\n    label: '...'\\n  }",   # the JS text of that one entry, no trailing comma
  "css": "/* the styles of the lab */\\n#content .lec-play .x { }",   # appended to webapp/src/styles/play-ml.css ('' for none)
  "glossary": [ {"term": "...", "group": "data", "definition": "40 to 260 chars ending in a full stop.", "lesson": "ml/00-.../NN-...", "related": ["..."]} ]
}

It edits webapp/src/lib/play/registry.js, blurbs.js, pieces.js, webapp/src/config/play-ml.js, webapp/src/styles/play-ml.css and content/glossary.json, holding a
lock directory (.ml-register.lock) while it does, and skips whatever is already there, so running it twice is harmless.
"""
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LOCK = ROOT / ".ml-register.lock"


def read(path):
    return (ROOT / path).read_text(encoding="utf-8", newline="").replace("\r\n", "\n")


def write(path, text):
    (ROOT / path).write_text(text, encoding="utf-8", newline="\n")


def apply(spec):
    name = spec["name"]
    msgs = []
    # registry.js: the last entry of PLAYS
    p = "webapp/src/lib/play/registry.js"
    s = read(p)
    if f"'{name}': {{" not in s:
        marker = "\n};\n\n/** Whether `name`"
        i = s.index(marker)
        title = spec["title"].replace("'", "\\'")
        s = s[:i] + f",\n  '{name}': {{\n    kind: 'Playground',\n    title: '{title}'\n  }}" + s[i:]
        write(p, s)
        msgs.append("registry")
    # blurbs.js: before the 'gray-xor' line, as the other ml labs are
    p = "webapp/src/lib/play/blurbs.js"
    s = read(p)
    if f"'{name}':" not in s:
        blurb = spec["blurb"]
        assert not any(c in blurb for c in "<>&"), "the blurb may not contain <, > or &"
        line = f"  '{name}': {json.dumps(blurb, ensure_ascii=False)},\n"
        s = s.replace("  'gray-xor':", line + "  'gray-xor':", 1)
        write(p, s)
        msgs.append("blurb")
    # pieces.js: the last entry of the loader map
    p = "webapp/src/lib/play/pieces.js"
    s = read(p)
    if f"'{name}':" not in s:
        i = s.rindex("\n};")
        s = s[:i] + f",\n  '{name}': () => import('./widgets/{spec['widget']}')" + s[i:]
        write(p, s)
        msgs.append("loader")
    # config/play-ml.js: the words
    p = "webapp/src/config/play-ml.js"
    s = read(p)
    if f"\n  {spec['configKey']}: {{" not in s:
        i = s.rstrip().rindex("\n};")
        body = spec["configBody"].rstrip().rstrip(",")
        s = s[:i] + ",\n" + body + s[i:]
        write(p, s)
        msgs.append("words")
    # styles
    if spec.get("css"):
        p = "webapp/src/styles/play-ml.css"
        s = read(p)
        first = spec["css"].strip().splitlines()[0]
        if first not in s:
            write(p, s.rstrip("\n") + "\n\n" + spec["css"].strip("\n") + "\n")
            msgs.append("css")
    # glossary
    if spec.get("glossary"):
        p = "content/glossary.json"
        raw = read(p)
        data = json.loads(raw)
        have = {t["term"] for t in data["terms"]}
        added = 0
        for term in spec["glossary"]:
            if term["term"] in have:
                continue
            assert 40 <= len(term["definition"]) <= 260 and term["definition"].endswith("."), f"definition of {term['term']}: 40 to 260 characters, ending in a full stop"
            data["terms"].append(term)
            added += 1
        if added:
            data["terms"].sort(key=lambda t: t["term"].lower())
            write(p, json.dumps(data, ensure_ascii=False, indent=2) + ("\n" if raw.endswith("\n") else ""))
            msgs.append(f"glossary +{added}")
    print(f"{name}: " + (", ".join(msgs) if msgs else "nothing to do"))


def main():
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    for _ in range(600):
        try:
            os.mkdir(LOCK)
            break
        except FileExistsError:
            time.sleep(0.2)
    else:
        raise SystemExit("could not get the lock (.ml-register.lock); delete that folder if nobody is registering")
    try:
        apply(spec)
    finally:
        os.rmdir(LOCK)


if __name__ == "__main__":
    main()
