# System Design Upgrade Guide: Learning & Playbook

A repeatable playbook for upgrading lessons in `content/system-design/` (24 tracks, 469 lessons) to match the [SDE Program](SDE_PROGRAM.md) interactive and pedagogical standard as we study them one by one.

**Reference implementation:** [`content/system-design/01-core-fundamentals/01-what-is-system-design/README.md`](../content/system-design/01-core-fundamentals/01-what-is-system-design/README.md)

---

## 1. Key Learnings (What Works Best)

1. **Keep existing PDFs untouched:** `webapp/public/notes/system-design/` already has 494 `SD-*.pdf` and `Phase*_Notes.pdf` files. Link to them directly—do not overwrite or replace them with generated `STUDY-GUIDE.md` PDFs.
2. **Use the JS/CSS Cheat Sheet Engine (`> [!cheatsheet]`):** Never generate raster images or use wide ASCII `+---+` boxes for cheat sheets. Use `> [!cheatsheet] Title` with `###` subsections; `contentBlocks.js` + `lesson-look.css` renders it as a handwritten engineering notebook card with colored accents, ruled lines, dark-mode support, and clean `- [ ]` checkboxes.
3. **Interactive widgets only where concepts move:** Build small, focused widgets in `webapp/src/lib/play/widgets/` for concepts with state transitions or trade-off math (e.g., scaling stages, Little's Law, consistent hashing, token bucket). Never reference the widget in prose (`<!-- play: name -->` is invisible on GitHub).
4. **Preserve existing technical depth:** Keep all existing Mermaid diagrams, taxonomic tables, war stories, multi-language carousels, curl walkthroughs, and further reading intact—add structure around them rather than deleting them.

---

## 2. Step-by-Step Upgrade Checklist (Per Lesson)

For each lesson `content/system-design/<NN-track>/<NN-lesson>/README.md`:

1. **Header & Hero Strip**
   - Place `<!-- hero: hld -->` directly above `**Track NN: <Track Name> · Lesson X of Y** · Prerequisites: ...`.
2. **"In 60 seconds" Card (`> [!sixty]`)**
   - Add 5 numbered takeaways, each starting with a **bold lead**.
3. **PDF Link (`> [!TIP]`)**
   - Keep the existing `/notes/system-design/SD-*.pdf` and `/notes/system-design/Phase*_Notes.pdf` links.
4. **Roadmap & Meta Description**
   - Add `## Roadmap` with 4–6 "After this lecture you will be able to:" bullets and a standalone `> [!key]` summary.
5. **Interactive Piece (Optional, if a concept moves)**
   - Create widget in `webapp/src/lib/play/widgets/<camelName>.js` exporting `mount(body)`.
   - Register in `webapp/src/lib/play/registry.js`, `pieces.js`, and `blurbs.js`.
   - Embed with `<!-- play: <kebab-name> -->` on its own line.
   - Verify with `node --test webapp/src/lib/play/pieces.test.js`.
6. **Callouts (`> [!model]`, `> [!pitfall]`)**
   - Add mental model and common pitfall callouts where they clarify trade-offs.
7. **Handwritten Notebook Cheat Sheet (`> [!cheatsheet]`)**
   - Convert any ASCII-box cheat sheet into:
     ```markdown
     > [!cheatsheet] <Lesson Title> — Master Cheat Sheet
     > ### 1. Core Definition
     > ...
     > ### 2. Key Comparison / Ladder
     > - ...
     > ### 3. Interview Checklist
     > - [ ] ...
     ```
8. **Interview Questions & In-Page Quiz**
   - Ensure `## Interview questions` (`> [!interview]` callouts) is present (especially for Tracks `08`–`24` which currently have none).
   - Add `## Quiz` with ~6 quick `<details>` questions and a link to the practice quiz `/practice/quizzes/<slug>/`.
9. **16-Question Practice Quiz JSON**
   - Create `content/practice/quizzes/<slug>.json` with `"module": "system-design/<NN-track>/<NN-lesson>/README.md"` and ~16 questions (`single` / `truefalse`).
   - Run `npm run practice:build` to rebuild `api/generated/practice-content.json`.

---

## 3. Verification & Local Preview

Run after every upgraded lesson:

```bash
npm run practice:build
npm run lint
npm run typecheck
node --test webapp/src/lib/play/pieces.test.js   # if a play widget was added
```

Preview locally:

```bash
npm run dev
# Lesson: http://localhost:4173/system-design/<NN-track>/<NN-lesson>/
# Quiz:   http://localhost:4173/practice/quizzes/<slug>/
```

---

## 4. Upgrade Progress Tracker

- [x] **Track 01: `01-core-fundamentals` (19 / 19 modules complete)**
  - `01-what-is-system-design` (`scaling-stages` widget, `what-is-system-design-hld-vs-lld.json`)
  - `02-client-server-and-multi-tier-architecture` (`client-server-and-multi-tier-architecture.json`)
  - `03-functional-requirements` (`functional-requirements-scoping.json`)
  - `04-non-functional-requirements` (`non-functional-requirements-slos.json`)
  - `05-trade-offs-and-how-to-justify-a-design` (`trade-offs-and-design-justification.json`)
  - `06-vertical-scaling` (`vertical-scaling-limits.json`)
  - `07-horizontal-scaling` (`horizontal-scaling-and-sharding.json`)
  - `08-latency` (`latency-percentiles-and-tail-latency.json`)
  - `09-throughput-and-littles-law` (`littles-law` widget, `throughput-and-littles-law.json`)
  - `10-availability` (`availability-nines` widget, `system-design-availability-latency-and-spof.json`)
  - `11-reliability-availability-and-durability` (`reliability-availability-and-durability.json`)
  - `12-scalability` (`scalability-patterns-and-bottlenecks.json`)
  - `13-cap-theorem` (`cap-partition` widget, `cap-and-consistency-models.json`)
  - `14-pacelc-theorem` (`pacelc-theorem-latency-vs-consistency.json`)
  - `15-consistency-models` (`consistency-models-eventual-to-linearizable.json`)
  - `16-fault-tolerance` (`fault-tolerance-retries-and-failover.json`)
  - `17-single-point-of-failure` (`single-point-of-failure-elimination.json`)
  - `18-simple-beats-clever` (`simple-beats-clever-architecture.json`)
  - `19-stateless-vs-stateful` (`stateless-vs-stateful-services.json`)
- [x] **Track 02: `02-networking-from-zero` (30 / 30 modules complete)** — `tcp-handshake` (`09`), `cidr-subnet` (`13`), and `tls-handshake` (`21`) interactive widgets, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 29 new 16-question quiz JSONs (`20` linked to `secrets-hashing-and-encryption-basics.json`).
- [x] **Track 03: `03-api-design` (23 / 23 modules complete)** — `pagination-cursor` (`07`), `token-bucket` (`12`), and `backoff-jitter` (`18`) interactive widgets, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 23 new 16-question quiz JSONs.
- [x] **Track 04: `04-databases` (33 / 33 modules complete)** — `db-btree-vs-lsm` (`06`) and `db-isolation-anomalies` (`09`) interactive widgets, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 33 new 16-question `db-*.json` quiz sets.
- [x] **Track 05: `05-estimation-and-numbers` (14 / 14 modules complete)** — `boe-capacity-calculator` (`01`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 14 new 16-question `est-*.json` quiz sets.
- [x] **Track 06: `06-load-balancing` (14 / 14 modules complete)** — `sd-consistent-hashing` (`05`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 14 new 16-question `lb-*.json` quiz sets.
- [x] **Track 07: `07-caching` (19 / 19 modules complete)** — `cache-eviction-lab` (`07`) and `cache-stampede-guard` (`10`) interactive widgets, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 19 new 16-question `cache-*.json` quiz sets.
- [x] **Track 08: `08-performance-and-traffic` (15 / 15 modules complete)** — `queueing-utilization` (`12`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 15 new 16-question `perf-*.json` quiz sets.
- [x] **Track 09: `09-distributed-systems` (22 / 22 modules complete)** — `quorum-rw-calculator` (`11`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 22 new 16-question `ds-*.json` quiz sets.
- [x] **Track 10: `10-messaging` (20 / 20 modules complete)** — `kafka-partition-lag` (`05`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 20 new 16-question `msg-*.json` quiz sets.
- [x] **Track 22: `22-interview-design-problems` (37 / 37 modules complete)** — `scaling-stages` (`01`), `token-bucket` (`02`), `sd-idempotency-store` (`16`), `cache-eviction-lab` (`27`), and `sd-circuit-breaker` (`28`) interactive widgets, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 37 new 16-question `sdp-*.json` quiz sets.
- [x] **Track 11: `11-reliability-and-sre` (18 / 18 modules complete)** — `availability-nines` (`01`), `sd-deadline-budget` (`04`), `backoff-jitter` (`05`), and `sd-circuit-breaker` (`06`) interactive widgets, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 18 new 16-question `sre-*.json` quiz sets.
- [x] **Track 12: `12-architecture-patterns` (20 / 20 modules complete)** — `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 20 new 16-question `arch-*.json` quiz sets.
- [x] **Track 13: `13-security` (20 / 20 modules complete)** — `tls-handshake` (`08`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 20 new 16-question `sec-*.json` quiz sets.
- [x] **Track 14: `14-observability-and-delivery` (18 / 18 modules complete)** — `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 18 new 16-question `obs-*.json` quiz sets.
- [x] **Track 21: `21-interview-framework` (15 / 15 modules complete)** — `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 15 new 16-question `fw-*.json` quiz sets.
- [x] **Track 23: `23-revision-and-mock-interviews` (13 / 13 modules complete)** — `boe-capacity-calculator` (`01`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 13 new 16-question `rev-*.json` quiz sets.
- [x] **Track 24: `24-career-and-behavioural-interviews` (7 / 7 modules authored & complete)** — 9 verified Mermaid diagrams, concrete STAR/negotiation/story-bank scripts, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 7 new 16-question `career-*.json` quiz sets.
- [x] **Track 15: `15-storage` (13 / 13 modules complete)** — `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 13 new 16-question `stor-*.json` quiz sets.
- [x] **Track 16: `16-search` (12 / 12 modules complete)** — `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 12 new 16-question `srch-*.json` quiz sets.
- [x] **Track 17: `17-realtime-and-data` (15 / 15 modules complete)** — `kafka-partition-lag` (`07`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 15 new 16-question `rt-*.json` quiz sets.
- [x] **Track 18: `18-multi-tenant-saas` (10 / 10 modules complete)** — `token-bucket` (`05`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 10 new 16-question `saas-*.json` quiz sets.
- [x] **Track 19: `19-cloud-and-platform` (23 / 23 modules complete)** — `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 23 new 16-question `cloud-*.json` quiz sets.
- [x] **Track 20: `20-ai-and-genai-system-design` (39 / 39 modules complete)** — `token-bucket` (`17`) interactive widget, `[!cheatsheet]` notebook cards, `## Interview questions`, `## Quiz`, and 39 new 16-question `ai-*.json` quiz sets.
- **All 24 `system-design` tracks complete (469 / 469 lessons modernized — 100%).**
