# CS Core chapter standard

Use this standard for chapters in `content/cs-core/`. It borrows the proven reader-facing structure from the SDE Program while keeping CS Core chapters self-contained. A chapter should be useful on the site, understandable when printed, and honest about platform-specific details.

## Where files live

- A chapter lives at its existing `content/cs-core/<track>/<lesson>/README.md` address. Never rename a published folder.
- A track overview lives at `content/cs-core/<track>/README.md` and lists each lesson as `Soon` or `Ready`.
- PDFs are generated to `webapp/public/notes/cs-core/<track>/<lesson>.pdf` with `npm run cs-core:pdfs`. The same command builds `/notes/cs-core/operating-systems-complete-guide.pdf`, a single book containing all 49 lessons in operating-systems tracks 00–07, with a cover and table of contents. Without a separate guide, an individual PDF uses the lesson itself. A regular `STUDY-GUIDE.md` supplies the printable chapter body, followed by the lesson's final Cheat Sheet; a guide beginning with `<!-- pdf: append-to-lesson -->` is added to the lesson before that Cheat Sheet.
- A supplementary guide should deepen the lesson with worked scenarios, derivations, figures, and reference tables rather than repeat it. Use the append marker when the printable chapter should include both the website lesson and that deeper material.

## Chapter shape

Keep these sections in this order. Skip a section only when it would add no learning value.

1. `# Title` and one short framing sentence.
2. `<!-- hero: topic -->` directly above the bold track/lecture/prerequisite line. Use a known topic from `lectureMotifs.js`.
3. `> [!sixty]`: five concise points that preview the chapter.
4. A `[!TIP]` PDF link. The PDF build adds or updates this link automatically.
5. `## Roadmap`: four to six observable outcomes and a `[!key]` summary suitable for a search description.
6. A concrete motivating situation; explain one idea at a time and show the request/state flow with a useful Mermaid diagram or table where it helps.
7. Runnable examples in Python followed by JavaScript when code clarifies the concept. Label toy models as toy models; include output only after running it.
8. `[!model]` and `[!pitfall]` callouts for the mental model and a likely misconception.
9. `## Practice` with answers hidden in `<details>`.
10. A small observation or implementation project, if it fits the topic.
11. `## Interview questions` with `[!interview]` callouts.
12. `## Quick quiz` with answers hidden in `<details>`.
13. `## Glossary`, `## Practice problems`, and `## Further reading & sources`.
14. `## Cheat Sheet`: a `> [!cheatsheet] <Lesson Title> — Master Cheat Sheet` notebook card with `###` subsections. Put the chapter's key terms, distinctions, and rules inside the card; keep it concise enough to scan without horizontal scrolling. Lessons marked `Soon` still get the card, with reference notes filled in when the full lesson is written.
15. `## Next` as the final section, with links to the next lesson and track overview.

## Quality bar

- Teach from the listed prerequisites; define new terms when first used.
- Distinguish portable concepts from OS, CPU, language, and vendor-specific behavior.
- Open every external source and cite it next to the claim it supports. Avoid invented incidents or unsupported statistics.
- Run code examples and verify displayed output. Do not imply a model snippet performs real OS operations.
- Diagrams should make relationships or flow easier to see and fit the reading column without horizontal scrolling. Prefer a top-to-bottom flow or split an oversized figure into smaller diagrams. Add a short `Figure:` caption to each important diagram. Mermaid diagrams render as vector figures in both the lesson and its PDF; do not add an interactive widget unless changing its state materially teaches the idea.
- Preserve every current lesson URL. Mark a lesson `Ready` only when its page and PDF are usable.
- Generate PDFs with `npm run cs-core:pdfs`, then run the repository checks, lint, and typecheck. Never deploy unless asked.
