# Documentation

Start with [ARCHITECTURE.md](ARCHITECTURE.md): what the repository is made of, how a page gets from `content/` to a reader, and a table of
"I want to change X, so I edit Y". The rest is grouped by what you are doing.

## Running and changing it

| Document | For |
|---|---|
| [LOCAL-SETUP.md](LOCAL-SETUP.md) | Running the app and the API on your machine; the commands |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How it fits together; the gates; where to change what |
| [DESIGN.md](DESIGN.md) | The design system (tokens, components, the typographic layer) and the style guide at `/#__design` |
| [api/README.md](../api/README.md) | The API: routes, the database, how to change the schema safely |

## Writing and managing content

| Document | For |
|---|---|
| [IMAGES.md](IMAGES.md) | Adding pictures to a lesson |
| [VIDEOS.md](VIDEOS.md) | The YouTube videos, how they attach to modules, `npm run videos:sync` |
| [PRACTICE.md](PRACTICE.md) | Quizzes, exercises, concept and coding interview sets: the files, the rules, how an admin edits them |
| [CS_CORE.md](CS_CORE.md) | Writing CS Core chapters: the chapter standard and PDFs |
| [ML_LESSON_STANDARD.md](ML_LESSON_STANDARD.md) | The Machine Learning lesson format, evidence rules and readability checklist |
| [ML_UPGRADE_TRACKER.md](ML_UPGRADE_TRACKER.md) | Machine Learning curriculum progress and remaining editorial work |
| [NN_REVIEW_TRACKER.md](NN_REVIEW_TRACKER.md) | Neural Networks coverage checks, corrected findings, and remaining validation |
| [SDE_PROGRAM.md](SDE_PROGRAM.md) | Writing a lecture of the SDE Program: its shape, the hero strip and "In 60 seconds", code examples, interactive pieces, study guides and PDFs, the checks |
| [SYSTEM_DESIGN_UPGRADE.md](SYSTEM_DESIGN_UPGRADE.md) | Upgrading `content/system-design/` lessons: learnings, per-lesson checklist, `> [!cheatsheet]` notebook engine, interactive pieces, quizzes, and progress tracker |
| [ADMIN_CONTENT.md](ADMIN_CONTENT.md) | What an admin can edit in the browser (paths, videos, SEO) and how it is saved |
| [STUDIO.md](STUDIO.md) | The community writing studio |
| [ROADMAP.md](ROADMAP.md) | What is planned |
| [EMAIL_PLAN.md](EMAIL_PLAN.md) | How to reach a reader: what Cloudflare and Resend cost, what you do, what is built, the consent rules |
| [TRUST_PLAN.md](TRUST_PLAN.md) | Making the content something a reader can rely on: the wrong lesson, the facts to check, an author page, a reviewed mark |
| [REPO_PRIVATE_CHECKLIST.md](REPO_PRIVATE_CHECKLIST.md) | Review before making the repository private, and the steps in order |
| [PRODUCT_ANALYSIS.md](PRODUCT_ANALYSIS.md) | 2026-11-10 review: the gaps, what comparable products charge for, and a plan for daily return and a paid tier |

## Addresses, SEO and quality

| Document | For |
|---|---|
| [URL_MIGRATION_REGISTRY.md](URL_MIGRATION_REGISTRY.md) | The rule that a published address keeps working, and how it is checked (`docs/url-registry.tsv`) |
| [URL_TEST_REPORT.md](URL_TEST_REPORT.md) | The last run of the address check |
| [TESTING_REPORT.md](TESTING_REPORT.md) | What each layer of tests guards, with the numbers |
| [MIGRATION_NOTES.md](MIGRATION_NOTES.md) | What 2.0 changed in the database and the addresses, and what to run |

## The 2.0 project record

These are the working papers of the 2.0 revamp, kept for the reasoning behind decisions: the plan ([MODERNIZATION.md](MODERNIZATION.md),
[revamp/REVAMP_IMPLEMENTATION_PLAN.md](revamp/REVAMP_IMPLEMENTATION_PLAN.md)), the audit ([revamp/AUDIT_REPORT.md](revamp/AUDIT_REPORT.md)),
inventories ([features](revamp/EXISTING_FEATURES_INVENTORY.md), [routes](revamp/ROUTE_AND_PAGE_INVENTORY.md),
[data](revamp/DATA_MODEL_INVENTORY.md)), progress ([revamp/IMPLEMENTATION_PROGRESS.md](revamp/IMPLEMENTATION_PROGRESS.md)) and the list of
practice content that a person should still read ([revamp/CONTENT_REVIEW.md](revamp/CONTENT_REVIEW.md)). They describe a moment in time;
ARCHITECTURE.md is the one that is kept current.

[PRIVACY-TERMS-DRAFT.md](PRIVACY-TERMS-DRAFT.md) is the wording behind `webapp/public/privacy.html` and `terms.html`.
