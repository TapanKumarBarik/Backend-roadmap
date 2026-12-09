#!/usr/bin/env python3
"""Scaffold the SDE Program area (content/sde-program) from its blueprint.

    python scripts/dev/scaffold-sde-program.py

Reads docs/practice-import/sde-program-blueprint.json (tracks and lectures),
docs/practice-import/problems-by-day.json (practice problems per lecture day) and
docs/practice-import/problem-map.json (which problems are already on the site).

Writes the area README, one README per track and one "coming soon" README per lecture.
Safe to re-run: a module README that no longer carries the placeholder marker (it has been
written) is never touched; track and area READMEs are regenerated from the blueprint.
"""
import json
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
IMPORT = os.path.join(ROOT, 'docs', 'practice-import')
BP = json.load(open(os.path.join(IMPORT, 'sde-program-blueprint.json'), encoding='utf-8'))
BY_DAY = json.load(open(os.path.join(IMPORT, 'problems-by-day.json'), encoding='utf-8'))['days']
MAP = json.load(open(os.path.join(IMPORT, 'problem-map.json'), encoding='utf-8'))['problems']
MARKER = 'has not been written yet'
AREA = os.path.join(ROOT, 'content', BP['id'])

on_site = {}
for p in MAP:
    if p.get('existing_slug'):
        on_site[p['title'].lower()] = p['existing_slug']


def slug(title, n):
    s = re.sub(r'\(.*?\)', '', title)
    s = re.sub(r'[^a-zA-Z0-9]+', '-', s).strip('-').lower()
    if len(s) > 60:
        s = s[:60].rstrip('-')
    return f'{n:02d}-{s}'


def base(name):
    return re.sub(r'\s*\[.*?\]\s*$', '', name).strip()


def practice_rows(days):
    rows, seen = [], set()
    for d in days:
        for p in BY_DAY.get(str(d), []):
            b = base(p['name'])
            if b.lower() in seen:
                continue
            seen.add(b.lower())
            kind = 'Quiz' if p['type'] == 'Objective' else ('SQL' if p['type'] == 'SQL' else ('Design' if p['type'] == 'Project' else 'Code'))
            ex = on_site.get(b.lower())
            where = f'[Solve it now](/practice/code/{ex}/)' if ex else '*Soon*'
            rows.append(f"| {b.replace('|', '/')} | {kind} | {p.get('difficulty') or ''} | {where} |")
    return rows


def module_readme(track, mod, prev_mod, next_mod):
    rows = practice_rows(mod.get('days', []))
    cover = '\n'.join(f'- {c}' for c in mod.get('cover', [])) or '- The core ideas of this lecture'
    nav = []
    if prev_mod:
        nav.append(f'Previous: [{prev_mod["title"]}](../{prev_mod["slug"]}/README.md)')
    if next_mod:
        nav.append(f'Next: [{next_mod["title"]}](../{next_mod["slug"]}/README.md)')
    practice = ''
    if rows:
        practice = ('\n## Practice problems for this lecture\n\n'
                    f'{len(rows)} problems are planned for this lecture. Those already on the site open in the Practice Center; the rest are being added one by one.\n\n'
                    '| Problem | Kind | Level | |\n|---|---|---|---|\n' + '\n'.join(rows) + '\n')
    see = ''
    if track.get('see'):
        see = '\n## Read now\n\nWhile this lecture is being written, related pages already on the site are listed on the [track page](../README.md#already-on-the-site).\n'
    return f"""# {mod['title']}

*Content for this module has not been written yet. The notes, a downloadable PDF and the practice problems are coming soon.*

> [!NOTE]
> **Coming soon.** This lecture is part of [Track: {track['title']}](../README.md) in the [{BP['label']}](../../README.md). It is being written module by module: the full notes with diagrams, a PDF to download and practice problems you can solve in the page.

## What it will cover

{cover}
{practice}{see}
---

{' · '.join(nav + [f"Track overview: [Track: {track['title']}](../README.md)"])}
"""


def status(m):
    return '**Ready**' if m.get('written') else '*Soon*'


def track_readme(n, track, mods):
    table = '\n'.join(f"| {i:02d} | [{m['title']}]({m['slug']}/README.md) | {len(practice_rows(m.get('days', [])))} | {status(m)} |" for i, m in enumerate(mods, 1))
    done = sum(1 for m in mods if m.get('written'))
    if done == len(mods):
        progress = 'Every lecture below is written.'
    elif done:
        progress = f'{done} of the {len(mods)} lectures below {"is" if done == 1 else "are"} written (**Ready**); the others are being added one lecture at a time and are marked *Soon* until then.'
    else:
        progress = 'Every lecture below has its page; the written notes, PDFs and practice problems are being added one lecture at a time, and each lecture is marked *Soon* until then.'
    see = ''
    if track.get('see'):
        see = '\n## Already on the site\n\n' + '\n'.join(f'- [{s}](../../{s})' for s in track['see']) + '\n'
    return f"""# Track: {track['title']}

{track['blurb']}

Track {n:02d} of the [{BP['label']}](../README.md). {progress}
{see}
## Lectures

| # | Lecture | Practice problems | Status |
|---|---------|-------------------|--------|
{table}

Start here: [{mods[0]['title']}]({mods[0]['slug']}/README.md)

Back to the program: [{BP['label']}](../README.md)
"""


def area_readme(tracks):
    rows = '\n'.join(f"| **{t['dir'][:2]}** | [{t['title']}]({t['dir']}/README.md) | {len(t['modules'])} | {t['blurb']} |" for t in tracks)
    total = sum(len(t['modules']) for t in tracks)
    done = sum(1 for t in tracks for m in t['modules'] if m.get('written'))
    if done:
        ready = ', '.join(f"[{t['title']}]({t['dir']}/README.md)" for t in tracks if all(m.get('written') for m in t['modules']))
        built = f'{done} of the {total} lectures are written' + (f' (complete tracks: {ready})' if ready else '') + '; the rest are marked *Soon* and are being written one lecture at a time, each with notes, code to run and practice problems.'
    else:
        built = 'Every lecture is marked *Soon* and is being written one module at a time, each with notes, a PDF and practice problems.'
    return f"""# {BP['label']}

{BP['blurb']}

> **Build status:** the full map is in place: {len(tracks)} tracks and {total} lectures. {built}

## Tracks ({len(tracks)} tracks, {total} lectures)

| # | Track | Lectures | What it covers |
|---|---|---|---|
{rows}

## How to use this program

Follow the tracks in order. The first seven take you from problem-solving basics to advanced data structures and algorithms; track 08 covers databases, operating systems and networks; tracks 09 to 11 are low-level and high-level design; track 12 is data engineering. Each lecture lists the practice problems that go with it.
"""


def write(path, text, only_if_placeholder=False):
    if only_if_placeholder and os.path.exists(path):
        head = open(path, encoding='utf-8').read(4000)
        if MARKER not in head:
            return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    return True


made = kept = 0
for tn, track in enumerate(BP['tracks'], 1):
    mods = track['modules']
    for i, m in enumerate(mods, 1):
        m['slug'] = slug(m['title'], i)
    for i, m in enumerate(mods):
        ok = write(os.path.join(AREA, track['dir'], m['slug'], 'README.md'),
                   module_readme(track, m, mods[i - 1] if i else None, mods[i + 1] if i + 1 < len(mods) else None),
                   only_if_placeholder=True)
        made += ok
        kept += not ok
        m['written'] = not ok
    write(os.path.join(AREA, track['dir'], 'README.md'), track_readme(tn, track, mods))
write(os.path.join(AREA, 'README.md'), area_readme(BP['tracks']))
print(f'{len(BP["tracks"])} tracks, {made} lecture stubs written, {kept} written lectures left alone')
