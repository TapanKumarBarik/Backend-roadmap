#!/usr/bin/env python3
"""Modernize an old-format GenAI track (content/genai/NN-track/), mechanically where that is safe and by list where it is not.

The old lessons carry three things the site no longer wants (decided 2026-12-23, see docs/GENAI_MODERNIZE.md):
  1. a "Multi-Language Production Implementations" section with Python, TypeScript and Go copies of one program (keep Python only),
  2. a "Production War Story" / "Post-Mortem" section that is an INVENTED incident (relabel as a constructed worked example, strip invented specifics),
  3. no checked external sources.

Standard library only. Every command is a dry run unless --write is given.

  python scripts/dev/genai-modernize.py languages  content/genai/01-tokens-and-language-modeling [--write]
  python scripts/dev/genai-modernize.py stories    content/genai/01-tokens-and-language-modeling [--write]
  python scripts/dev/genai-modernize.py links      content/genai/01-tokens-and-language-modeling [--check]
  python scripts/dev/genai-modernize.py audit      content/genai/01-tokens-and-language-modeling
  python scripts/dev/genai-modernize.py outputs    content/genai/01-tokens-and-language-modeling --python path/to/venv/python [--write]

A lesson whose structure does not match what the command expects is REPORTED ("MANUAL") and left alone, never half-edited.
Line endings are kept as LF.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# reading a lesson


def read(path: Path) -> str:
    return path.read_bytes().decode("utf-8").replace("\r\n", "\n")


def write(path: Path, text: str) -> None:
    path.write_bytes(text.replace("\r\n", "\n").encode("utf-8"))


ONLY: list[str] = []  # set by --only: lesson folders whose name starts with one of these (e.g. "03" or "10-chat")


def lesson_files(track: Path) -> list[Path]:
    """Every lesson README of a track (a folder NN-name with a README.md), in order. The track's own README is not a lesson."""
    return sorted(p for p in track.glob("*/README.md")
                  if re.match(r"\d\d-", p.parent.name) and (not ONLY or any(p.parent.name.startswith(o) for o in ONLY)))


FENCE_OPEN = re.compile(r"^(`{3,}|~{3,})(.*)$")


def fence_state(lines: list[str]) -> list[bool]:
    """For each line, True when it is inside a code fence (the fence lines themselves count as inside). A four-backtick carousel keeps the
    ``` fences inside it inside, as a renderer does."""
    inside = [False] * len(lines)
    marker: str | None = None
    for i, line in enumerate(lines):
        if marker is None:
            m = FENCE_OPEN.match(line)
            if m:
                marker = m.group(1)
                inside[i] = True
        else:
            inside[i] = True
            if re.match(r"^" + re.escape(marker[0]) + "{" + str(len(marker)) + r",}\s*$", line):
                marker = None
    return inside


def headings(lines: list[str], level: int) -> list[tuple[int, str]]:
    """(line index, text) of every heading of exactly this level outside a fence."""
    inside = fence_state(lines)
    pat = re.compile(r"^" + "#" * level + r"\s+(.*\S)\s*$")
    return [(i, m.group(1)) for i, line in enumerate(lines) if not inside[i] and (m := pat.match(line))]


def section_bounds(lines: list[str], start: int) -> int:
    """Index of the first line after the H2 section that begins at `start` (the next H2 outside a fence, or the end)."""
    for i, _ in headings(lines, 2):
        if i > start:
            return i
    return len(lines)


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# site facts


def browser_python_modules() -> set[str]:
    cfg = json.loads((ROOT / "site.config.json").read_text(encoding="utf-8"))
    return set(cfg["runner"]["modules"].split())


def python_imports(code: str) -> set[str]:
    found: set[str] = set()
    for m in re.finditer(r"^[ \t]*(?:from[ \t]+([A-Za-z_]\w*)|import[ \t]+([^\n#;]+))", code, re.M):
        if m.group(1):
            found.add(m.group(1))
        else:
            for part in m.group(2).split(","):
                name = part.strip().split()[0].split(".")[0] if part.strip() else ""
                if name:
                    found.add(name)
    return found


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# command 1: languages

LANG_SECTION = re.compile(r"^(\d+\.\s+)Multi-?Language Production Implementations?(.*)$", re.I)
PY_WORDS = re.compile(r"python", re.I)
TS_WORDS = re.compile(r"typescript|node\.?js|javascript|\bts\b|deno|bun\b", re.I)
GO_WORDS = re.compile(r"\bgo\b|golang", re.I)
OTHER_WORDS = re.compile(r"c#|csharp|java\b|kotlin|rust|swift|ruby|php|c\+\+", re.I)
LANG_MENTION = re.compile(r"typescript|node\.?js|\bgo\b|golang|three languages|all three|multi-?language|polyglot|c#|csharp", re.I)


def classify(text: str) -> str:
    """'py', 'ts', 'go', 'other' or '?' for a heading or a fence info string."""
    t = text.strip()
    if OTHER_WORDS.search(t):
        return "other"
    if PY_WORDS.search(t):
        return "py"
    if TS_WORDS.search(t):
        return "ts"
    if GO_WORDS.search(t):
        return "go"
    return "?"


def fence_lang(info: str) -> str:
    info = info.strip().lower()
    return {"python": "py", "py": "py", "typescript": "ts", "ts": "ts", "javascript": "ts", "js": "ts", "go": "go", "golang": "go"}.get(info, "other")


def split_slides(body: list[str]) -> list[list[str]]:
    slides: list[list[str]] = [[]]
    for line in body:
        if line.strip() == "<!-- slide -->":
            slides.append([])
        else:
            slides[-1].append(line)
    return slides


def slide_kind(slide: list[str]) -> str:
    """What language a carousel slide is: the language of its first fence, else of its heading."""
    for line in slide:
        m = FENCE_OPEN.match(line)
        if m:
            return fence_lang(m.group(2))
    for line in slide:
        if line.startswith("#"):
            return classify(line)
    return "?"


def trim_blank(lines: list[str]) -> list[str]:
    while lines and not lines[0].strip():
        lines = lines[1:]
    while lines and not lines[-1].strip():
        lines = lines[:-1]
    return lines


def first_python_code(section: list[str]) -> str:
    out: list[str] = []
    grab = False
    for line in section:
        m = re.match(r"^`{3,}\s*(python|py)\s*$", line)
        if not grab and m:
            grab = True
            continue
        if grab and re.match(r"^`{3,}\s*$", line):
            break
        if grab:
            out.append(line)
    return "\n".join(out)


def standard_note(code: str, modules: set[str]) -> str:
    missing = sorted(n for n in python_imports(code) if n not in modules and n != "__future__")
    if not code.strip():
        return "MISSING-PYTHON"
    if missing:
        names = ", ".join(f"`{n}`" for n in missing)
        return (f"The program below needs {names}, which the browser's Python does not have, so it has no Run button. "
                f"Run it on your machine (`pip install {' '.join(missing)}`); the output shown was produced by running it.")
    return "The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it."


def do_languages(path: Path, modules: set[str], apply: bool) -> tuple[str, list[str]]:
    """Returns (status, notes). status: 'changed', 'unchanged', 'manual'."""
    text = read(path)
    lines = text.split("\n")
    notes: list[str] = []
    h2 = [(i, t) for i, t in headings(lines, 2) if LANG_SECTION.match(t)]
    if not h2:
        return "unchanged", ["no Multi-Language section (already done, or a different shape)"]
    if len(h2) > 1:
        return "manual", ["more than one Multi-Language section"]
    start, title = h2[0]
    end = section_bounds(lines, start)
    sec = lines[start:end]
    m = LANG_SECTION.match(title)
    assert m
    new_title = f"## {m.group(1)}Runnable Python Example{m.group(2)}"

    # Format A: one carousel holding the slides.
    car = [i for i, line in enumerate(sec) if re.match(r"^`{4,}carousel\s*$", line)]
    out: list[str]
    if car:
        if len(car) > 1:
            return "manual", ["more than one carousel in the section"]
        c0 = car[0]
        c1 = next((i for i in range(c0 + 1, len(sec)) if re.match(r"^`{4,}\s*$", sec[i])), None)
        if c1 is None:
            return "manual", ["carousel never closes"]
        slides = split_slides(sec[c0 + 1:c1])
        kinds = [slide_kind(s) for s in slides]
        if kinds.count("py") != 1 or any(k not in ("py", "ts", "go") for k in kinds):
            return "manual", [f"carousel slides are {kinds}, expected exactly one py and the rest ts/go"]
        keep = trim_blank(next(s for s, k in zip(slides, kinds) if k == "py"))
        # Unwrap: the python slide becomes a plain section body. Slides keep their own H3; if the heading sat before the carousel, it is kept above.
        out = sec[:c0] + keep + sec[c1 + 1:]
        notes.append(f"carousel of {len(slides)} slides ({','.join(kinds)}) -> python only, unwrapped")
    else:
        # Format B: H3 subsections outside fences.
        h3 = [(i, t) for i, t in headings(sec, 3)]
        if not h3:
            return "manual", ["no carousel and no H3 subsections"]
        kinds = [classify(t) for _, t in h3]
        if kinds.count("py") != 1 or any(k not in ("py", "ts", "go") for k in kinds):
            return "manual", [f"H3 sections are {list(zip([t for _, t in h3], kinds))}"]
        bounds = [i for i, _ in h3] + [len(sec)]
        out = sec[:bounds[0]]
        for (i, t), k, nxt in zip(h3, kinds, bounds[1:]):
            if k == "py":
                block = sec[i:nxt]
                # drop a trailing horizontal rule that only separated the sections
                block = trim_blank(block)
                if block and block[-1].strip() == "---":
                    block = trim_blank(block[:-1])
                out += block + [""]
        notes.append(f"{len(h3)} subsections ({','.join(kinds)}) -> python only")
    # the intro: the text between the heading and the first H3 or fence; replace when it mentions languages or promises 'implementations'
    code = first_python_code(out)
    note = standard_note(code, modules)
    if note == "MISSING-PYTHON":
        return "manual", ["no python fence found after processing"]
    body = out[1:]
    first = next((i for i, line in enumerate(body) if line.startswith("#") or FENCE_OPEN.match(line)), len(body))
    intro = [x for x in body[:first] if x.strip()]
    old_intro = " ".join(intro)
    if old_intro and not (LANG_MENTION.search(old_intro) or re.search(r"implementation", old_intro, re.I)):
        # the author wrote a real intro about the program; keep it and add the note after it
        body = body[:first] + [note, ""] + body[first:]
    else:
        body = [""] + [note] + [""] + body[first:]
        if old_intro:
            notes.append(f"replaced intro: {old_intro[:140]!r}")
    out = [new_title] + body
    new_lines = lines[:start] + out + ([""] if out and out[-1].strip() else []) + lines[end:]
    new_text = "\n".join(new_lines)
    if "missing" in note.lower() or "needs" in note:
        notes.append("NOT RUNNABLE in the browser: " + note.split(", which")[0])
    left = [f"line {n + 1}: {line.strip()[:110]}" for n, line in enumerate(new_text.split("\n")) if LANG_MENTION.search(line) and not line.startswith("```")]
    if left:
        notes.append("language words left (fix by hand):")
        notes += ["    " + x for x in left[:12]]
    if apply:
        write(path, new_text)
    return "changed", notes


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# command 2: stories

STORY_H2 = re.compile(r"^(\d+\.\s+)(?:Production\s+)?(?:War\s+Stor(?:y|ies)|Post-?Mortems?|Incident)\b[^:]*(?::\s*(.*))?$", re.I)
DISCLAIMER = ("> [!NOTE]\n> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. "
              "It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; "
              "nothing here is a measurement from a real system.")
SUSPECT = [
    ("incident id", re.compile(r"\bINC-\d+\b|\bSEV-?\d\b|\bJIRA-\d+\b|\bPD-\d+\b", re.I)),
    ("severity", re.compile(r"\bP[0-4]\b|\bSEVERITY\b|\bSev\s?[0-4]\b", re.I)),
    ("dollar amount", re.compile(r"\\?\$\s?\d[\d,]*(?:\.\d+)?\s?(?:[kKmMbB]\b|million|billion|thousand)?")),
    ("gpu / hardware count", re.compile(r"\b\d[\d,]*\s*(?:x\s*)?(?:NVIDIA\s+)?(?:A100|H100|H200|B200|V100|L4|T4|GPUs?|nodes?|pods?|replicas)\b|\b\d+x\s*(?:A100|H100|H200)\b", re.I)),
    ("date or time of day", re.compile(r"\b20\d\d-\d\d-\d\d\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}:\d\d\s?(?:AM|PM|UTC)?\b|\bQ[1-4]\b", re.I)),
    ("duration of an outage", re.compile(r"\b(?:time to (?:detect|resolve|mitigate)|detection time|MTTR|outage|downtime)\b.{0,40}\d", re.I)),
    ("customer or ticket count", re.compile(r"\b\d[\d,]{2,}\s+(?:customers?|users?|tickets?|requests?|clients?|accounts?|transactions?|orders?)\b", re.I)),
    ("named company or team", re.compile(r"\b(?:FinTech|Acme|Contoso|HealthTech|an? (?:enterprise|multi-tenant|Fortune)[^.]{0,40}(?:customer|company|platform))\b|\b(?:ML|MLOps|Data|Platform|Infra|SRE|Security) (?:Team|Eng(?:ineer)?)\b", re.I)),
    ("percentage claim", re.compile(r"\b\d+(?:\.\d+)?\s?%")),
]


def suspects(lines: list[str]) -> list[str]:
    out = []
    for n, line in enumerate(lines):
        hits = sorted({name for name, pat in SUSPECT if pat.search(line)})
        if hits:
            out.append(f"    line {n + 1} [{', '.join(hits)}]: {line.strip()[:120]}")
    return out


def do_stories(path: Path, apply: bool) -> tuple[str, list[str]]:
    text = read(path)
    lines = text.split("\n")
    h2 = [(i, t) for i, t in headings(lines, 2) if STORY_H2.match(t) and not t.lower().startswith(("worked example",))]
    if not h2:
        return "unchanged", ["no war-story section (already done, or a different shape)"]
    if len(h2) > 1:
        return "manual", [f"{len(h2)} war-story sections"]
    start, title = h2[0]
    end = section_bounds(lines, start)
    sec = lines[start:end]
    m = STORY_H2.match(title)
    assert m
    num = m.group(1)
    subtitle = (m.group(2) or "").strip()
    notes: list[str] = []
    body = sec[1:]
    # Format B: the H2 is generic and the first H3 carries the story's title: promote it.
    if not subtitle or re.match(r"incident post-?mortem", subtitle, re.I):
        h3 = headings(sec, 3)
        if h3:
            i, t = h3[0]
            subtitle = t.strip()
            del body[i - 1]
            notes.append(f"title taken from the first H3: {t!r}")
        else:
            return "manual", ["generic heading and no H3 to take the title from"]
    new_title = f"## {num}Worked Example: {subtitle}"
    # relabel the sub-headings of the old template
    relabel = {"incident timeline": "Scenario Timeline", "the post-mortem": "What Went Wrong, and the Fix", "post-mortem": "What Went Wrong, and the Fix"}
    new_body = []
    inside = fence_state(body)
    for j, line in enumerate(body):
        mm = re.match(r"^###\s+(.*\S)\s*$", line)
        if mm and not inside[j] and mm.group(1).lower() in relabel:
            line = "### " + relabel[mm.group(1).lower()]
        if inside[j]:
            line = re.sub(r"^INCIDENT SUMMARY:.*$", "SCENARIO SUMMARY (constructed):", line)
            line = re.sub(r"^SEVERITY:.*$", "", line)
        new_body.append(line)
    first_content = next((k for k, x in enumerate(new_body) if x.strip()), 0)
    new_sec = [new_title, ""] + DISCLAIMER.split("\n") + [""] + new_body[first_content:]
    s = suspects(new_sec[1:])
    notes.append(f"{len(s)} line(s) with invented-looking specifics to rewrite by hand:")
    notes += s[:40]
    new_text = "\n".join(lines[:start] + new_sec + lines[end:])
    if apply:
        write(path, new_text)
    return "changed", notes


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# command 3: links

URL = re.compile(r"https?://[^\s)>\"'`\]]+")


def lesson_links(text: str) -> list[tuple[int, str]]:
    lines = text.split("\n")
    out = []
    for n, line in enumerate(lines):
        for m in URL.finditer(line):
            url = m.group(0).rstrip(".,;:")
            if re.match(r"https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|example\.)", url):
                continue
            out.append((n + 1, url))
    return out


def check_url(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (link check)"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            final = r.geturl()
            return f"{r.status}" + (f" -> {final}" if final.rstrip("/") != url.rstrip("/") else "")
    except urllib.error.HTTPError as e:
        return f"HTTP {e.code}"
    except Exception as e:  # noqa: BLE001
        return f"ERROR {type(e).__name__}: {e}"


def do_links(track: Path, check: bool) -> int:
    cache: dict[str, str] = {}
    sources_missing = []
    for path in lesson_files(track):
        text = read(path)
        links = lesson_links(text)
        has_sources = bool(re.search(r"^##\s+Further Reading", text, re.M))
        print(f"{path.parent.name}: {len(links)} external link(s); Further Reading section: {'yes' if has_sources else 'NO'}")
        if not has_sources:
            sources_missing.append(path.parent.name)
        for n, url in links:
            status = ""
            if check:
                status = cache.setdefault(url, check_url(url))
            print(f"    line {n}: {url} {status}")
    print(f"\n{len(sources_missing)} lesson(s) without a Further Reading section")
    return 0


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# command 4: audit (what is still old in a track)


def do_audit(track: Path) -> int:
    rows = []
    for path in lesson_files(track):
        t = read(path)
        rows.append((
            path.parent.name,
            len(t.split()),
            "ML" if re.search(r"^##\s+\d*\.?\s*Multi-?Language", t, re.M | re.I) else "-",
            "WS" if re.search(r"^##\s+\d*\.?\s*(Production )?(War Stor|Post-?Mortem)", t, re.M | re.I) else "-",
            sum(1 for _ in re.finditer(r"\bINC-\d+", t)),
            len(lesson_links(t)),
            "FR" if re.search(r"^##\s+Further Reading", t, re.M) else "-",
            len(re.findall(r"^<details>", t, re.M)),
        ))
    print(f"{'lesson':58} words ML WS  INC links FR  details")
    for r in rows:
        print(f"{r[0]:58} {r[1]:5} {r[2]:2} {r[3]:2} {r[4]:4} {r[5]:5} {r[6]:2} {r[7]:5}")
    return 0


# ---------------------------------------------------------------------------------------------------------------------------------------------------------
# command 5: outputs (are the "Expected Output" blocks what the commands really print?)

import difflib
import os
import subprocess


def python_c_scripts(lines: list[str]) -> list[tuple[int, int, str]]:
    """(index of the bash fence's last line, index of the first line after it, script) for every ```bash fence that is `python -c "..."`
    or `python - <<'EOF' ... EOF`. The script is returned without the shell quoting."""
    found = []
    i = 0
    while i < len(lines):
        m = re.match(r"^```(?:bash|sh|shell|console)\s*$", lines[i])
        if not m:
            i += 1
            continue
        j = i + 1
        while j < len(lines) and not re.match(r"^```\s*$", lines[j]):
            j += 1
        body = "\n".join(lines[i + 1:j])
        script = None
        mc = re.match(r'^\s*python3?\s+-c\s+"(.*)"(?:\s+2>\s*/dev/null)?\s*$', body, re.S)
        mh = re.match(r"^\s*python3?\s+-\s*<<\s*['\"]?(\w+)['\"]?\n(.*)\n\1\s*$", body, re.S)
        if mc:
            script = re.sub(r'\\([\\"$`])', r"\1", mc.group(1))  # what bash makes of a double-quoted string
        elif mh:
            script = mh.group(2)
        if script is not None:
            found.append((j, j + 1, script))
        i = j + 1
    return found


def next_fence(lines: list[str], start: int) -> tuple[int, int] | None:
    """The first plain fence after `start`, if only blank lines and one short bold/plain label line come before it."""
    k = start
    skipped = 0
    while k < len(lines):
        if re.match(r"^```(?:text|console|output)?\s*$", lines[k]):
            e = k + 1
            while e < len(lines) and not re.match(r"^```\s*$", lines[e]):
                e += 1
            return k, e
        if lines[k].strip():
            skipped += 1
            if skipped > 1 or len(lines[k]) > 120 or lines[k].startswith(("#", "`")):
                return None
        k += 1
    return None


def do_outputs(track: Path, python: str, apply: bool) -> int:
    bad = 0
    env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
    for path in lesson_files(track):
        lines = read(path).split("\n")
        edits = []
        for end, after, script in python_c_scripts(lines):
            nf = next_fence(lines, after)
            if not nf:
                print(f"{path.parent.name}: a python -c block at line {end} has no output block after it")
                continue
            a, b = nf
            documented = [x.rstrip() for x in lines[a + 1:b]]
            try:
                r = subprocess.run([python, "-c", script], capture_output=True, text=True, encoding="utf-8", timeout=120, env=env)
            except subprocess.TimeoutExpired:
                print(f"{path.parent.name}: line {end} TIMEOUT")
                continue
            actual = [x.rstrip() for x in (r.stdout if r.returncode == 0 else r.stdout + r.stderr).replace("\r\n", "\n").rstrip("\n").split("\n")]
            if r.returncode != 0:
                print(f"{path.parent.name}: line {end} FAILED (exit {r.returncode}): {actual[-1][:120]}")
                bad += 1
                continue
            if actual == documented:
                print(f"{path.parent.name}: line {end} output matches")
                continue
            bad += 1
            print(f"{path.parent.name}: line {end} output DIFFERS")
            for d in difflib.unified_diff(documented, actual, "documented", "actual", lineterm="", n=0):
                print("    " + d[:160])
            edits.append((a + 1, b, actual))
        if apply and edits:
            for a1, b1, actual in sorted(edits, reverse=True):
                lines[a1:b1] = actual
            write(path, "\n".join(lines))
            print(f"{path.parent.name}: rewrote {len(edits)} output block(s)")
    print(f"\n{bad} block(s) differ or failed.")
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]  (Windows consoles default to cp1252)
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["languages", "stories", "links", "audit", "outputs"])
    ap.add_argument("track", type=Path, help="a track folder, e.g. content/genai/01-tokens-and-language-modeling")
    ap.add_argument("--write", action="store_true", help="write the changes (languages, stories); default is a dry run")
    ap.add_argument("--check", action="store_true", help="links: fetch every URL and print its status")
    ap.add_argument("--python", default=sys.executable, help="outputs: the interpreter that has the packages the lessons import (e.g. a venv's python)")
    ap.add_argument("--only", nargs="+", default=[], help="only the lessons whose folder starts with one of these, e.g. --only 03 04")
    args = ap.parse_args()
    ONLY[:] = args.only
    track = args.track if args.track.is_absolute() else (Path.cwd() / args.track)
    if not track.is_dir():
        print(f"not a folder: {track}", file=sys.stderr)
        return 2
    if args.command == "links":
        return do_links(track, args.check)
    if args.command == "audit":
        return do_audit(track)
    if args.command == "outputs":
        return do_outputs(track, args.python, args.write)
    modules = browser_python_modules()
    manual = 0
    for path in lesson_files(track):
        if args.command == "languages":
            status, notes = do_languages(path, modules, args.write)
        else:
            status, notes = do_stories(path, args.write)
        manual += status == "manual"
        print(f"{status.upper():9} {path.parent.name}")
        for n in notes:
            print("          " + n)
    print(f"\n{manual} lesson(s) need hand work (MANUAL)." + ("" if args.write else "  Dry run: nothing written; add --write."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
