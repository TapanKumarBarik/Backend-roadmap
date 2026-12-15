# Contributing

Thank you for helping. Backend Roadmap is open source: the code is MIT and the
lessons are CC BY-SA 4.0 (see [LICENSE](LICENSE) and
[LICENSE-CONTENT.md](LICENSE-CONTENT.md)). By sending a change you agree that it
is released under the same licence as the files it changes.

## The easiest way to help: report a mistake

A wrong sentence, a broken link or a code example that does not run is worth
more than a new feature. Open an
[issue](https://github.com/TapanKumarBarik/Backend-roadmap/issues/new/choose)
with the page and what is wrong, or use the corrections page on the site. For
a security problem do not open an issue: follow [SECURITY.md](SECURITY.md).

## Changing a lesson

Lessons are Markdown files under `content/`. Keep to the shape the neighbouring
lessons use. Every code example in an SDE Program lecture exists in Python and
JavaScript and has to print exactly what the page shows; `npm run check:sde`
and `npm run sde:examples` check that. How a lecture is built is described in
[docs/SDE_PROGRAM.md](docs/SDE_PROGRAM.md), and the rule that an algorithm is
taught from the slow way up, with the finished code last, is in the same file.

## Changing the code

```bash
npm install
npm run dev --workspace webapp      # the site on http://localhost:5173
npm run lint && npm run typecheck && npm test
npm run check                       # the content and build checks
```

[docs/LOCAL-SETUP.md](docs/LOCAL-SETUP.md) says what sign-in and the API need.
Please keep a change small, say what it does and why in the pull request, and
run the commands above first. A pull request that changes what a page says
should say where the claim comes from.

## Practice problems

A practice problem is a JSON file under `content/practice/code/`, built from a
Python source by `scripts/dev/code-problem-builder.py`. Its tests must fail on
the starting code and pass on the solution (`npm run check:code`), and its
tests should catch the usual wrong answers (`node scripts/dev/problem-mutants.mjs <slug>`).
