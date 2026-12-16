# ML lesson standard (v3)

How a lesson in `content/ml/` is built when it is upgraded. The reference is
`content/ml/03-linear-models-and-svm/00-ordinary-least-squares-and-normal-equation/README.md`: open it next to this file.

The plan and the order of the modules live in `_work_files_ignore/ml-upgrade-plan.md` (git-ignored).

## What a v3 lesson has

1. **A hook.** A real case that went wrong or surprised people (Anscombe, Longley), cited. Invented scenarios are labelled "illustrative scenario".
2. **A build-up ladder.** By hand on a few numbers, then the slow way with its cost, then one change per step, finished code last.
3. **One interactive lab**, put in the markdown as `<!-- play: name -->` (see below).
4. **Real data.** A named dataset, with where it comes from. Nothing made up and presented as measured.
5. **Three or more figures**, written by a generator script that is committed, not drawn by hand.
6. **Runnable code in two layers.**
   - Standard-library programs, which get a Run button in the page (Pyodide, 10 s limit). They must not import numpy. A block that uses `np` without importing it gets a button that fails.
   - Library workflows (NumPy, pandas, scikit-learn, statsmodels), executed locally with the real library. These get no Run button, so the lesson shows the output that was captured.
7. **Every number that is quoted comes from a run.** Output blocks are filled from captured files, never typed.
8. **Exercises with computed answers**, a checkpoint quiz, and interview questions (keep the existing senior drills).
9. **Three or more checked links** under "Further Reading and Sources", and new terms in `content/glossary.json`.
10. Only claims the evidence supports. A condition number is a worst-case bound, not a forecast of lost digits.

Section order: Why This Matters, 1. Build It Up, then the concept sections, a Real Case Study, Workflows, Exercises, Common Mistakes, Checkpoints and Quiz, Interview Practice, Further Reading and Sources, Next.

## Build recipe

1. Write a work folder holding `template.md` plus every program (`name.py`) and its captured output (`name.out.txt`).
2. In the template put `@@CODE:name.py@@` and `@@OUT:name.out.txt@@`. File names only, no slashes.
3. Run each program with the project Python (3.13, NumPy 2.5, pandas 3.1, scikit-learn 1.10, statsmodels 0.15, matplotlib 3.11) and save the output.
4. `python scripts/dev/ml-lesson-build.py <work folder> <module README.md>` fills the markers and fails if one is left.
5. Figures: `scripts/figures/ml/style.py` holds the palette and the rounded card; one script per module (`mNN_MM_name.py`) writes `images/*.svg`. Rules from `docs/IMAGES.md` apply: SVG, own card so it reads in light and dark, 200 KB at most, `role="img"` with a `<title>` and a `<desc>`.
6. Text containing backslashes (LaTeX) must be written with the Edit or Write tools, not a shell heredoc: the shell eats them.

## Interactive pieces

A piece is a widget in `webapp/src/lib/play/widgets/`, with its maths in `webapp/src/lib/play/ml/` (pure functions with a test). Register it in four places:

- `registry.js`: kind and title.
- `blurbs.js`: one sentence. It must survive the HTML-escape test, so no `<`, `>` or `&`.
- `pieces.js`: the loader. The widget exports `SHEET = 'ml'` so `play-ml.css` loads with it.
- `mount.js` and `config/play-ml.js`: sheet and words.

`pieces.test.js` and `play.e2e.mjs` check every registered piece without extra work.

## Checking one lesson

```
npm run check                                  # lint, types, content, links, images, maths
npm run check:diagrams                         # the mermaid diagrams; 7 old failures elsewhere are known
BASE=http://localhost:4173 LESSON=/ml/<track>/<module>/ node scripts/dev/ml-run-blocks.mjs
```

Then look at the page in light and dark and on a phone width. A lab is tested by driving it, not by reading its code.

## Known limits

- NumPy, pandas, scikit-learn and matplotlib do not run in the page yet (the wheels are not hosted), so library workflows show captured output.
- `initialJsKb` in `site.config.json` is the first-page JavaScript budget; a new piece must stay lazy-loaded.
