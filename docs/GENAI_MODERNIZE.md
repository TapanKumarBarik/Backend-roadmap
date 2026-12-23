# Modernizing an old-format GenAI track

For whoever (person or coding agent) brings a track of `content/genai/` up to date. The first track done this way is `01-tokens-and-language-modeling` (the pilot, December 2026); this page is what that pilot taught. The tool is `scripts/dev/genai-modernize.py` (standard library only).

## What was decided

1. **Python only.** The old lessons carry a "Multi-Language Production Implementations" section with Python, TypeScript and Go copies of one program. Keep the Python one. It is the one that is run and checked.
2. **No invented incidents.** The "Production War Story" sections invent incident IDs, severities, dollar amounts, GPU counts, dates and teams. Each becomes `## N. Worked Example: <title>` with a NOTE that says it is a constructed scenario, with every invented specific removed. Numbers computed from stated assumptions stay, with the arithmetic shown. A real, public incident may replace the scenario only if you opened the primary source.
3. **Every external link opened, every claim checked.** A lesson gets a `## Further Reading & Sources` section; a link there was fetched and read. Model names, prices, vocabulary sizes, limits and tokenizer behaviour are checked against a primary source or measured, or removed.
4. **Every output block is a real run.** An "Expected Output" block is pasted from the command that was run.

Nothing here changes a folder name: the folders are the pages' addresses ([URL_MIGRATION_REGISTRY.md](URL_MIGRATION_REGISTRY.md)).

## The procedure for one track

Work in a scratch directory outside the repo for programs and outputs, and make a virtual environment with the packages the lessons import (for track 01: `tiktoken`, `tokenizers`, `sentencepiece`, `transformers`, `jinja2`, `regex`, `numpy`).

1. `python scripts/dev/genai-modernize.py audit <track>`: which lessons have a multi-language section (ML), a war story (WS), invented IDs, links, a sources section.
2. `languages <track> --write`: removes the TypeScript and Go copies (a carousel with slides, or `###` subsections), unwraps the carousel, renames the heading to "Runnable Python Example", and writes one sentence saying whether the program has a Run button (it checks the imports against `site.config.json -> runner.modules`) or needs a package the browser does not have. Lessons whose shape differs are printed as MANUAL and left alone. Read the "language words left" list: checkpoint text and tables still say "Go" or "Node.js".
3. `stories <track> --write`: renames each war-story heading to "Worked Example: ...", inserts the NOTE, relabels the old sub-headings and prints every line that looks invented (IDs, severities, dollar amounts, hardware counts, dates, durations, customer counts, named teams, percentages). **This does not rewrite the story.** You do, per lesson, by hand (see the rules below).
4. For each lesson, extract the Python program, **run it**, and replace the code block and its output with what you ran. Many old programs fail (a missing import, an API that changed, an assertion that contradicts the output printed next to it) or print numbers that differ from the lesson's.
5. `outputs <track> --python <venv python> [--only 03 04] [--write]` runs every ```` ```bash ```` block that is `python -c "..."` (or a `python - <<EOF` heredoc) and compares the output with the block after it. `--write` replaces the block. Put an empty "Expected Output" fence under a new command and let `--write` fill it. It does not run `curl` commands; say plainly that you did not run them.
6. `links <track> --check` lists each external URL with its status. A redirect is printed with its target: open the target, check it still says what the lesson relies on, then update the link. Add 1 to 3 sources you opened to each lesson's Further Reading, with a one-line note of what each supports.
7. Check every checkpoint answer against what you measured, and that each question can be answered from the lesson.
8. `npm run check:images`, `check:carousels`, `check:overviews`, `check:lesson-cards`, `check:data-links`, `check:areas`, `check:glossary`, then `npm run check:diagrams` (about 4 minutes; it renders every diagram) and `npm run lint`. Press Run on every runnable program in the browser against the dev server (port 5197, not the user's 4173) and compare with the output printed in the lesson; Pyodide differs from CPython in places (see below).
9. Commit one commit per few lessons with only your paths.

## Rules for rewriting a war story

- Heading `Worked Example: <title>`; the NOTE directly under it (the tool writes it).
- Keep the technical mechanism. Keep a diagram only if it reads correctly with generic participant names.
- Delete: incident IDs, severities, "time to detect", dollar amounts, named hardware counts (a stated assumption such as "an 80 GB accelerator" is fine), dates, company or team names, customer counts, "P0".
- Replace measurements you did not make with a computation from stated assumptions, or with a measurement you do make. Say "assumed" next to every assumed number.
- If the real behaviour is subtler than the story (the cache-busting prefix that costs more than no cache; a round-trip test that cannot catch a merge-order bug), say so: that is the lesson.
- "Fix" sections: keep the engineering advice, drop claims of results ("recall rose by 34%").

## What the pilot found (so you look for the same things)

- **Lost glyphs.** Characters such as the SentencePiece `▁` (U+2581) and the replacement character U+FFFD had been stripped from the Markdown, leaving programs that did nothing (`.replace(" ", " ")`) and assertions that were always true (`"" in text`). Search for empty backticks and no-op `replace` calls. Use `chr(0x2581)` or `"�"` in code.
- **Invented IDs and counts.** Token IDs (for example "strawberry" as two tokens), "Expected Output" blocks, tokenizer vocabulary sizes and benchmark grids did not match what the tokenizers print. Measure them.
- **Claims that a run contradicts.** `tiktoken` raises an error on a special-token string by default (the lesson said the opposite); `allowed_special="none"` is not a valid value; GPT-4o, Llama 3 and DeepSeek-V3 group digits in threes, not singly; Gemma's SentencePiece model is BPE, not unigram; Llama-2-70B uses grouped-query attention; T5's tokenizer collapses repeated spaces; top-k is insensitive to the order of temperature and truncation, but top-p and min-p are not; a "[MASKED:<|im_end|>]" wrapper does not stop special-token injection.
- **Stale facts.** Model names and price tables go out of date within months. The pilot replaced the price table with the pricing *structure* (output/input ratio, cache-read and cache-write multipliers, batch discount), dated and linked to the provider's page, and no dollar figures. API model IDs in `curl` examples became environment variables.
- **Library drift.** `transformers` 5.x returns a dict from `apply_chat_template(tokenize=True)`; `tokenizers` 1.0.0 had a different API from 0.2x; vLLM renamed its cache metric. Write examples so they survive: tokenize the rendered string yourself, pin the version you ran in the lesson text.
- **Pyodide (the browser's Python) differs from CPython.** `struct.pack("f", 1e39)` raises `OverflowError` in CPython but not in the browser: compare against the format's largest value instead. Always press Run in the browser and compare the output.
- **A program without a Run button is allowed** when it needs a package the browser lacks (`tiktoken`, `numpy`, `transformers`, `torch`, `regex`, `tokenizers`). Say so, name the pip package and give the version it was run with. Prefer rewriting a numeric demo in the standard library so it can run in the browser.
- **Checkpoint answers contained errors.** Check arithmetic (several entropy and memory figures were off), claims about libraries, and claims no source supports.

## Limits of the tool

- `languages` handles two shapes: one carousel with one slide per language, and `###` subsections per language. Anything else is reported MANUAL (not guessed at). Lessons that already use the newer format (a carousel with go/typescript/python/csharp in tracks 17 to 19) are not the old format: leave them alone.
- `stories` finds a war story by its `##` heading. The SUSPECT patterns flag false positives (a LaTeX `$128,256 \times ...$` looks like a dollar amount) and miss invented specifics written as prose ("a large bank"). A human or agent must read each story.
- `outputs` only understands `python -c "..."` and Python heredocs, runs them with the interpreter you pass, needs network for commands that download, and compares text exactly (trailing spaces are ignored).
- `links` checks the status code, not what the page says. Open the page.
- None of it checks a claim. That is the work.

## Time

The pilot, one track of 18 lessons, took one agent session of about a working day, including building the tool. Roughly: the mechanical steps (2, 3) take a minute per track; each lesson then needs 15 to 40 minutes of reading, measuring, rewriting and checking, with the long ones (the ones that rest on third-party data such as tokenizer files, model configs or pricing pages) at the top of that range. Plan on 5 to 8 hours of focused work per 18-lesson track, and do not skip the browser pass.
