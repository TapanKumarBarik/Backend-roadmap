# The SDE Program: how a lecture is written

For anyone, person or coding agent, who writes or edits a lecture in `content/sde-program/`. It says what a lecture is made of, which parts a check enforces and which are
convention, and the order of work. Where a check exists it is named, so you can run it instead of trusting this page.

The area has 14 tracks and 182 lectures (`site.config.json` and `docs/practice-import/sde-program-blueprint.json` hold the plan). A lecture that has not been written is a
"coming soon" page made by `scripts/dev/scaffold-sde-program.py`; it never overwrites one that has been written.

## Where things are

| What | Where |
|---|---|
| A lecture | `content/sde-program/<NN-track>/<NN-lecture>/README.md`. The folder names are the page's address: never rename one ([URL_MIGRATION_REGISTRY.md](URL_MIGRATION_REGISTRY.md)) |
| Its study guide (the PDF's source) | `STUDY-GUIDE.md` beside the lecture; the PDF is `webapp/public/notes/sde-program/<track>/<lecture>.pdf` |
| A track page | `content/sde-program/<NN-track>/README.md`: a table of its lectures |
| Languages of the code examples, PDF settings | `site.config.json` -> `sdeProgram` |
| Quiz sets, coding problems | `content/practice/` ([PRACTICE.md](PRACTICE.md)); sources of the coding problems in `scripts/dev/problem-sources/sde-NN-MM-*.py`, mutants in `scripts/dev/problem-mutants/` |
| Which problems belong to which lecture day | `docs/practice-import/problems-by-day.json` and `problem-map.json` |
| The hero strip, "In 60 seconds" | `webapp/src/lib/markdown/lectureHero.js`, `lectureMotifs.js`, `contentBlocks.js`, `webapp/src/styles/lecture-hue.css` |
| Interactive pieces | `webapp/src/lib/play/` (registry, loader, widgets, traces), words in `webapp/src/config/play*.js`, styles in `webapp/src/styles/play-*.css` |

## The shape of a lecture

In this order. The first six are what a reader sees before any teaching, so they are short.

1. `# Title`.
2. `<!-- hero: topic -->` on its own line, directly above the track line. It turns the line into the coloured strip (lecture number, topic, track, day, prerequisites,
   a drawing). Checked: `npm run check:sde` fails on an unknown topic or a second hero.
3. The track line: `**Track NN: Name · Lecture N of 182 · Day D** · Prerequisites: ...`. The strip reads its numbers from this line, so keep the wording.
4. `> [!sixty]`: the "In 60 seconds" card, five numbered ideas (see below).
5. `> [!TIP]` with the PDF link. Written by `npm run sde:pdfs` when the lecture has a study guide; a lecture without a guide has none, and a link to a PDF that does not
   exist fails `check:sde`.
6. `## Roadmap`: one paragraph, then "After this lecture you will be able to:" and 4 to 6 bullets, then `> [!key] ...`. **The `[!key]` callout is the page's meta
   description** (`scripts/lib/describe.mjs`): never remove it, and write it as one or two sentences that stand alone.
7. The teaching, in this order: a story, the idea built up, tables and diagrams (Mermaid), worked examples (code carousels), `> [!model]` and `> [!pitfall]` callouts.
8. `## Practice`: exercises, each with its answer inside `<details>`.
9. `## Project`.
10. `## Interview questions` (`> [!interview]`), `## Quiz` (about 6 questions, answers in `<details>`), `## Glossary`.
11. `## Practice problems for this lecture`: a table of the day's problems. A problem that exists on the site links to `/practice/code/<slug>/`; one that does not says
    "Soon".
12. `## Go deeper on the site`, `## Further reading & sources` (every link opened and read, none from memory), `## Next`.

Callouts available: `key`, `example`, `model`, `pitfall`, `interview`, `exercise`, `check`, `sixty` (`webapp/src/lib/markdown/contentBlocks.js`).

### How an algorithm is taught: the build-up ladder

Decided 2026-12-15 (the user pointed out that a lecture that opens with the finished program teaches the answer and not how to find it). **Every DSA lecture** teaches each
algorithm as a ladder, and the finished code comes **last**, as the end of the steps. In the README, a `##` section per problem or idea, and inside it `###` headings:

1. `### By hand`: the question on a tiny input, with the answer folded away in `<details><summary>Answer</summary>`. The reader tries it first.
2. `### Step 1: the slow way`: the obvious program (brute force), short, with its **cost counted** in the output (stretches, pairs or looks, and the number for n = 100,000), so
   that the waste is a number.
3. `### Step 2: ...` (and 3, 4): one observation, then one change. Each step's program is the step before plus one idea, prints its own cost, and is **checked against the
   step before** on random inputs ("0 wrong"). A step may be a different algorithm (a set instead of a scan) or the same one with one more number (the range of Kadane).
4. The last step is labelled "the finished version" in its code comment. The traps come after it.

Each step's program is its own carousel (`<<e3a>>`, `<<e3b>>`, ... in the scratchpad templates; the examples must print exactly what the lecture shows, in Python and in
JavaScript). A section with nothing to build up (a fact, a table) needs no ladder. The interactive piece goes next to the step whose idea it shows, and the lecture text
never refers to it. The study guide follows the same order in pseudocode: the slow way and its cost first, the one observation, the finished pseudocode last.

### The hero strip

The topic names a drawing and a colour: `bits`, `complexity`, `arrays`, `prefix`, `matrices`, `maths`, `method`, `program`, `hld`, `lld`, `sorting`, `hashing`, `strings`, `recursion`, `subsequence`, `linkedlist`, `search`, `stack`, `tree`, `queue`, `heap` (`HERO_TOPICS` in
`lectureMotifs.js`; a topic may reuse another's colour, as `sorting` uses the `arrays` blue, `hashing` the `prefix` teal, `strings` the `maths` green, `recursion` the `matrices` magenta, `subsequence` the `complexity` colour and `linkedlist` the `hld` blue, `stack` the `complexity` colour and `tree` the `matrices` magenta, which costs the first page no stylesheet). To add a topic:

1. Add `name: { label, hue }` to `HERO_TOPICS`, and a function of the same name that draws it. The drawing comes from real numbers (the 182 squares are 182; the bits
   are 90), uses only the classes `lecture-hue.css` defines (`m-box`, `m-fill`, `m-line`, `m-text`, ...) and no colour of its own, and fits a 240 by 132 viewBox.
2. If it needs a new hue, write it three times in `lecture-hue.css` (light, dark by the system, dark by choice). `lecture-hue.test.js` checks every hue is readable
   (4.5:1) as text on its own tint and under white or ink text, in light and dark.
3. `node --test webapp/src/lib/markdown/lectureHero.test.js webapp/src/styles/lecture-hue.test.js`.

### "In 60 seconds"

Five numbered ideas, each starting with a bold lead of a few words. It is for the reader who has a minute: what to do, what to remember, one number that matters. It
teaches nothing the lecture does not, and every number in it is a number the lecture prints. It repeats the `[!key]` in other words and is not a copy of it.

## Code examples

Every example is a ```` ````carousel ```` with one slide per language in `sdeProgram.languages` (Python, then JavaScript), slides separated by `<!-- slide -->`.
Each slide is the code, then a ```` ```text ```` block with exactly what it prints.

- The output is the real output, pasted from a run, never typed. `npm run sde:examples` runs every example in every language on your machine and compares; `npm run
  check:sde` fails on a missing language or a missing output.
- Code lines are at most 76 characters (the box clips the rest). Put comments above a line, not after it.
- The page has a Run button for both languages. It stops a program after 10 seconds, and the browser is several times slower than your machine: keep an example under
  about half a second locally.
- The JavaScript behind the Run button has a small stack (128 KB, about 700 plain nested calls, fewer when a call carries a trace or a BigInt): keep the recursion of an example at most
  300 levels deep (`npm run check` runs every example in that engine and fails on a stack overflow). Show a deeper case (a sorted list of 100,000) as a printed statement, not a run.
- A claim in the prose about a number ("8.99 times 100 is 899") is checked the same way as an output: run it.
- To add a language, add it to `sdeProgram.languages`; `npm run check:sde` lists every example still missing it.

## Interactive pieces

A piece is a small widget that runs the real algorithm: a step-through of a sequence of states, or a playground with a slider or preset buttons. A lecture has two or
three, no more, and none if nothing in it moves.

- It earns its place only if moving it teaches something a table does not.
- Its frames come from running the algorithm in `webapp/src/lib/play/traces/<group>.js`, never typed in, and `<group>.test.js` checks them against numbers the lecture
  prints (the lecture says 36 has 9 factors in 6 steps, so the test says so).
- **The lecture's prose never points at a piece** ("the slider below"): it does not exist on GitHub, in the PDF or for a crawler. The marker `<!-- play: name -->` goes on
  its own line, outside a code fence, just before the first carousel of the section it belongs to; the frame carries its own caption and a sentence for readers without
  scripts.
- To add one: a widget in `webapp/src/lib/play/widgets/` (a file name of letters only) that exports `mount(body)`; an entry (`kind`, `title`) in `registry.js`; its
  sentence in `blurbs.js`; its loader line in `pieces.js`; its words in the group's `webapp/src/config/play-<group>.js` (the first pieces use `play.js`); its styles in `webapp/src/styles/play-<group>.css`
  (every rule starts with `#content .lec-play`). A group is named by `export const SHEET = '...'` in the widget and listed in both `mount.js` (`SHEETS`) and `pieces.js`
  (`SHEET_NAMES`). Reuse `stepper.js`, `cells.js`, `bitRow.js`, `controls.js`, `dom.js` before writing a control.
- `registry.js` is in the first-page bundle: keep it data only, and import nothing heavy from it. `npm run check:bundle` enforces the budgets in `site.config.json`.
- `pieces.test.js` fails when the registry, `blurbs.js`, the loader and the widgets disagree. `tests/e2e/play.e2e.mjs` mounts every registered piece and checks it fits a
  phone and has touch-sized buttons; add a behaviour test for what the lecture says.
- Look at it: `node scripts/dev/play-shots.mjs <folder> [--theme dark] [--width 390]` against the dev server writes pictures to `_work_files_ignore/play-shots/`. Check
  light, dark and a phone width; the first picture nearly always shows a layout bug.

## The study guide and the PDF

A lecture that needs a PDF has `STUDY-GUIDE.md` beside its README. It is written for paper, not copied from the lecture: it explains the ideas in depth, with its own worked
examples, in **pseudocode only** (`check:sde` fails on a code fence in a language). It has no page limit: write until the quality is there. What it can use, beyond plain
markdown, is listed at the top of `scripts/lib/sdePdf.mjs`: `*tagline*`, `> [!oneline]`, `> [!worked]`, `> [!mistakes]`, `> [!model]`, `> [!say]`, `> [!cheat]`, ```` ```pseudo ````
(lines at most 88 characters), ```` ```mermaid ```` followed by a `Figure:` line, `## Key terms`, and `## Interview questions` with `### Question {basic|tricky|scenario}`.

`npm run sde:pdfs` prints each guide to its PDF and writes the PDF link into the lecture. It skips a PDF that is current (a hash of the guide and the lecture's header
facts and `layoutVersion`), so it is cheap to run. A lecture that only gains a hero strip, a card or an interactive piece **does not change its guide or its PDF**: the
PDF says nothing about pieces, and the markers are HTML comments. The first lecture of the program has no guide on purpose, because it is orientation.

## Quizzes and problems

Each written lecture gets, besides its in-page quiz: a full quiz set of about 16 questions in `content/practice/quizzes/` whose `module` is the lecture's path (so the quiz page
offers "Read the lesson"), linked from the lecture; and at least one coding problem in the style of an online assessment. Coding problems are built from
`scripts/dev/problem-sources/` (see [PRACTICE.md](PRACTICE.md)) and must pass `npm run check:code` and every mutant in `scripts/dev/problem-mutants/` (a mutant that only a
timeout catches is a bad mutant). Starter code lines are at most 72 characters and problem-statement example lines at most 50. Then `npm run practice:build`.

## Writing quality

- Cut repetition, filler and over-explaining; keep everything that teaches. There is no word target.
- Every number, output and claim is checked, not remembered. Compute big constants independently of the code that uses them.
- Do not invent a war story and present it as real. A made-up scenario says it is one.
- Every external link is opened and read before it goes in. The build only warns about a dead link inside the site, so run `npm run check` and read the warnings.
- A reader who knows only the prerequisites named in the track line must be able to follow it.

## Order of work for a lecture

1. Read the neighbouring lectures and the track page, so the new one fits.
2. Write the examples as files, run them in both languages, and paste the real outputs into the carousels.
3. Write the lecture to the shape above, then its study guide, then `npm run sde:pdfs` and look at the PDF.
4. Add the hero marker and the card; add pieces only where the rules above say so.
5. The problems and the quiz set (previous section); update the track page's table and the problem-map row if the lecture's problems changed.
6. Fast gates, then one local commit by explicit paths (not `git add -A`).

## Checks

After every lecture: `npm run lint`, `npm run typecheck` (it is three programs: `tsc -p api && tsc -p scripts && tsc -p webapp`), `npm run check:sde`, and the unit tests that
touch what you changed.

Once per batch of lectures, before a release: `npm test`, `npm run check`, then `npm run build` (stop a running `npm run preview` first, it locks `dist/`), `npm run check:bundle`,
`npm run check:urls`, and `node --test tests/e2e/play.e2e.mjs`. `npm run ci:linux` runs the deploy workflow's checks on Linux ([LOCAL-SETUP.md](LOCAL-SETUP.md)); run it on the exact
commit you are about to push.

## Releasing

Nothing is pushed unless the owner asks. Pushing to `main` deploys ([LOCAL-SETUP.md](LOCAL-SETUP.md)). A change that adds a database migration needs the owner to apply it to
the remote database before the push. Never commit a secret or a private plan, and never change a published address.

## Traps

- **Line endings.** The repository is LF (`.gitattributes`); a script that writes a file on Windows must not add CRLF. A heredoc that carries a backslash or a
  multi-line pattern can arrive with its line endings changed: write the script to a file and normalise `\r\n` to `\n` when you read.
- **Python writes CRLF** when it prints on Windows; compare an example's output with the line endings normalised.
- **Pyodide words some errors differently** from the CPython on your machine and keeps files between Runs; run an example in the built page as well as locally if it prints an error
  message or touches a file.
- **The sitemap check** at the end of a deploy can fail once and pass on a rerun; read the job's annotations for the real reason before assuming a bug.
- **A browser test that reads a served page** uses the browser's own request context, never Node `fetch` (on Linux `localhost` resolves to IPv6 first and the preview listens on IPv4).
