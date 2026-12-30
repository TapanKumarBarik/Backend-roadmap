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

## The cheat sheet

Every lesson ends, just before "Next", with a `## Cheat Sheet` section holding one `> [!cheatsheet] Title` block (the site draws it as a page of cards; cards are split by `###` headings). It is the page a reader keeps open while working, so it is a reference, not a summary of the prose. The pattern is the one used by the best reference pages (the one-page, grouped-by-task sheets of DataCamp and Kaggle Learn, the syntax-then-example order of MDN): short lines, code first, grouped by what you are trying to do.

Four to six cards, each at most seven lines:

1. **The moves**: the calls or commands you will use, each with a few words on what it does, grouped by task. Code in backticks.
2. **Decide**: rules of the form "if X, use Y, because Z" (which dtype, which join, which solver).
3. **Numbers worth remembering**: only figures that appear in the lesson's captured outputs (limits, sizes, ratios), each with its unit.
4. **Traps**: the silent failures of this lesson, one line each, with the symptom you would see.
5. **Before you ship**: a `- [ ]` checklist of what to verify.

Nothing goes on the sheet that the lesson does not already show and support; no new claims.

## Known limits

- NumPy, pandas, scikit-learn and matplotlib do not run in the page yet (the wheels are not hosted), so library workflows show captured output.
- `initialJsKb` in `site.config.json` is the first-page JavaScript budget; a new piece must stay lazy-loaded.

## v4 additions (2026-12-30): readable first, deep second

v3 made lessons correct and checked. A review of the 142 lessons found the next problem is the first reading: foundations lessons run 7,000 to 9,000 words (45 to 120 minutes with the exercises) and open with derivations before the reader knows what the algorithm does. v4 keeps all of v3 and changes the order and the packaging. The pilot lessons were 01/00, 02/05, 04/00, 05/05 and 04/10 (built 2026-12-30); what they taught is in section 10 and in the rules below, and this is the standard for the rest.

### 1. The top of every lesson (after the H1, before "Why This Matters")

- **What you will learn:** three outcomes a reader can check ("compute the Gini impurity of a node by hand", not "understand impurity").
- **Before you start:** the concepts needed, each a link to the lesson that teaches it. Nothing that is taught later may be a prerequisite.
- **How to read this lesson:** a three-row table: Core (everyone, 10 to 15 minutes), Hands-on (you implement it, 20 to 40 minutes), Advanced (interview candidates and experienced engineers, optional). Each row names the sections and the reading time, counted by `readingMinutes` on the sections it names: prose at 210 words a minute (the setting in `site.config.json`), fenced code and fenced output excluded, tables and `<details>` answers included. The top block (learn, before you start, how to read, 60 seconds) counts toward Core.
- **In 60 seconds:** a plain-English paragraph and one picture or table: what it does, when you reach for it, the one number that tells you it worked.

### 2. Every section heading carries its tier

Write `## Title (Core)`, `(Hands-on)` or `(Advanced)`. Core comes first and stands alone: a reader who stops at the end of the Core sections can use the idea. The order inside Core is: the problem in a familiar situation, five to ten data points worked by hand with a question, the intuition as a picture, then the formula with its symbols and one numeric substitution, then a short program with its output explained directly below it. Advanced material (derivations, complexity, numerical stability, production notes) comes last and never gates a Core step. The one Practice block (section 5) is the exception to "Advanced last": it sits after the Hands-on sections and before the Advanced ones, and carries its own "Advanced practice" group (the advanced interview questions), tagged `(Hands-on, then Advanced)`. An interactive piece goes in a Hands-on section. A small constructed table is allowed for mixed-type offline data, labelled as constructed.

### 3. Mathematics, in this order every time

Problem, a small table of numbers, the formula, a symbol table (symbol, meaning), the substitution with those numbers, then the questions that build understanding: why this form, what an outlier does, when another form is better, what the number means in the units of the problem. Derivations after that, in Advanced.

### 4. Every lab and exercise has three prompts

Predict what will happen, run it, explain why the result changed. The answer to Predict is hidden (`<details>`) until the reader has had a go.

### 5. Practice block (one section, replacing separate exercises, checkpoint and interview sections)

Three conceptual questions, two numerical ones, two implementation or debugging ones, one real-world decision scenario, one independent exercise with a solution, and the interview questions grouped as beginner, intermediate and advanced (one set, not two). Every wrong option in a quiz question has a reason: the quiz JSON has one `explanation` per question, so the reasons for the wrong options go inside it. The lesson's quiz file covers the same ground.

### 6. Incidents are one of four things, and say which

Documented incident (source, date, findings), reproduced experiment (dataset, environment, measured results), constructed scenario (labelled, invented figures), engineering estimate (assumptions and arithmetic). Never an unlabelled story with a company type and a dollar figure.

### 7. Section names a beginner can read

| Instead of | Write |
|---|---|
| Architectural Mental Model | How it works |
| Systematic Reference and Comparison Grids | Comparing the approaches |
| Mathematical Foundations and Theoretical Formulations | The mathematics behind it |
| Enterprise Production Implementation | Building a working example |
| Operational Validation Checkpoints | Check your understanding |
| Failure Modes, Edge Cases and Antipatterns | Common mistakes and how to fix them |
| Senior Technical Interview Scenarios | Interview practice |

Keep paragraphs to one idea, expand an acronym on first use, introduce a term when the example needs it, keep the first code block short and explain its output directly below it, put the multi-language versions in an optional section, and finish with the link to the next lesson.

### 8. A capstone is an assignment first

Order: business problem; dataset and data dictionary; constraints; starter files; required deliverables; milestones; automated checks where feasible; rubric; common failure cases; optional challenges; then the reference solution (in a `<details>` block, after the assignment); then the checks it passed. The long complete implementation comes after the reader has had a meaningful independent task, not before. The Track 01 capstone (01/07) is the template. For a capstone, Core is the assignment, the by-hand piece (the arithmetic the model rests on, as a program with output) and the hand-in rules; the starter files and the reference solution are Hands-on. A capstone has no "program with output" Core in the usual sense, and that is fine.

### 9. The checklist before a lesson is done

Understanding: the reader can say why the topic matters, the prerequisites are linked, a small example introduces the idea, terms and symbols are defined. Practice: a minimal working example, verified outputs, an input to change and observe, one realistic failure, an independent exercise with a solution. Quality: claims accurate and sourced, simulations labelled, diagram agrees with text and code, readable on a phone, repeated material merged, reading time and practice time separate, quiz and links work, the next step clear.

### 10. What the five pilots taught (2026-12-30)

- **A very small first example.** The Core maths pattern needs a first worked example of three to six numbers before any table of ten; the Decision Trees pilot (04/00) starts from six customers and one cut.
- **One reference, one model.** When a lesson, its figures and its demos use the same model, extract all of them from one script (the churn capstone's figure script reads the code blocks out of the README), or numbers drift. A tuned result that takes minutes to reproduce is pasted as a rounded dictionary with a printed check that the search still finds it.
- **Run buttons.** A Python block runs in the page only if it uses the standard library alone (no numpy or pandas import; a block without the imports it needs shows a Run button that fails). Check with `isRunnable`; keep timings out of the output.
- **Versions move.** Print the versions you ran. scikit-learn 1.10 deprecates `LogisticRegression(C=...)` in favour of `alpha` (alpha = 1/C); pandas 3.1 has a `str` dtype by default. Run every program on the versions the lesson names.
- **Cite only what the page says.** A claim about a paper cites what its abstract or page text says. If the page cannot be opened, the claim is removed, not softened.
- **Flash cards.** Cards are read from `<details>` summaries and answers in sections named like checkpoints; long, code-heavy answers are dropped, and that is intended.
- **Rubric lines that cannot be automated** (for example "the test set was touched once") stay in the rubric as a self-check; the checker covers the lines it can.
- **Shared files.** `content/glossary.json`, the play registry and `play-ml.*` are shared by every lesson. Edit them one lesson at a time, append only, run `node scripts/check/check-glossary.mjs` before each commit, and never let two writers touch the file together: a concurrent write once left two records interleaved in a commit.
