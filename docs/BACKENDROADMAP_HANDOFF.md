# BackendRoadmap modernization and growth handoff

14 December 2026 · [Website](https://backendroadmap.com/) · [YouTube](https://www.youtube.com/@tapankumarbarik9454)

## Direction

Tapan is building a free engineering education platform for students and working developers. Prioritize System Design, DSA and Backend. Maintain the other curricula. Finish and verify the site before broad distribution. Use the existing videos. New recording, paid ads and paid AI infrastructure are outside the current plan.

The proposed north star is 100,000 unique visitors per month. Confirm that definition before reporting growth. Aim for positions 1–2 on selected Google queries and more qualified YouTube views and subscribers. No rankings or timelines are guaranteed. Search Console, site analytics and YouTube Studio were unavailable. The earlier traffic and subscriber projections were illustrative goals, not forecasts.

**Best immediate opportunity:** Make useful tools easy to discover from search and from individual lessons. Give learners a clear next action after each experiment. Start with caching, replication and a DSA pattern. Measure whether people actually move from explanation to practice.

## Start here in Codex

1. Read AGENTS.md, README.md, docs/README.md, docs/ARCHITECTURE.md and docs/DESIGN.md. Read docs/SDE_PROGRAM.md before editing SDE lectures. Check git status and current HEAD. Preserve all existing published addresses, especially [Horizontal Scaling](https://backendroadmap.com/system-design/01-core-fundamentals/07-horizontal-scaling/), which is linked from YouTube.
2. Inspect the existing changes before editing. Main was at 39904f0c. Ten files already contain the first implementation. The unrelated change in api/generated/paths-catalog.json predates this work. Exclude it from staging. Keep LF endings and leave secrets, ignored files and running containers alone.
3. A separate review commit b34cda4470f35615860569021285bbafdadf9b42 was saved in _work_files_ignore/home-labs.bundle. It requires parent 39904f0cda2dd0c2774b9fbeff80ed18b83eb70f. All ten files matched it at verification. The bundle is local and ignored. Do not apply it on top of the same working changes. This handoff was written afterward.
4. Recheck the build and browser flows below. Stage only reviewed paths. The owner authorized committing and pushing this implementation to main, which deploys. Check remote history first. Never force-push. Verify the remote commit, deployment and public pages before claiming success.

### Delivery status

The original checkout denied creation of .git/index.lock. GitHub lookups and push failed with “getaddrinfo() thread failed to start”. No remote update or deployment was verified. These are session-level observations. The user's normal Git connection was not tested. A different session needs repository write access and GitHub connectivity.

The preview command announced [localhost:4180](http://localhost:4180/). Chrome reported ERR_NETWORK_ACCESS_DENIED over localhost. Playwright instead fulfilled requests from dist in Chrome. Desktop 1440px and mobile 390px rendered, the slider worked at both extremes, and View roadmap navigated to /paths/production-core/. This bypassed the HTTP server, so it did not verify response headers, API behavior or service workers. Screenshots are under _work_files_ignore/home-preview1440.png and home-preview390.png.

## What changed locally

| Area | Change | Source |
|---|---|---|
| Homepage | Replaced the static stats panel with an interactive cache experiment. At 1,000 reads/s and an 80% hit rate the model shows 800 hits and 200 DB queries/s, assuming one query per miss. Added links to the caching lab and lab directory. | webapp/src/components/home/Landing.jsx, webapp/src/config/landing.js, webapp/src/styles/landing.css |
| Paths | Moved featured paths above the subject catalog. Added separate overview and start actions. The pre-rendered page links all paths to their own overviews and retains lesson starts. | Landing.jsx and scripts/lib/homePage.mjs |
| Labs | Updated navigation, page title, social metadata and structured collection name to Interactive Labs. Kept /tools/ intact. | webapp/src/config/siteLinks.js, webapp/tools/index.html |
| Tests | Added or updated expectations for slider endpoints, path destinations, navigation and lab titles. | scripts/lib/homePage.test.mjs, tests/e2e/site.e2e.mjs, tests/e2e/practice.e2e.mjs, tests/e2e/tool-pages.e2e.mjs |

## Audit evidence

Snapshot from the local build, repository checks and selected public pages. Written means a module exists. It says nothing about accuracy or modernization. This was not a manual review of every lesson.

| Curriculum | Written | Planned total | Remaining |
|---|---:|---:|---:|
| System Design | 462 | 469 | 7 |
| Backend | 175 | 207 | 32 |
| Machine Learning | 109 | 142 | 33 |
| Neural Networks | 68 | 68 | 0 |
| GenAI | 312 | 389 | 77 |
| Learn | 251 | 251 | 0 |
| Low-Level Design | 162 | 162 | 0 |
| Knowledge Graphs | 72 | 72 | 0 |
| SDE Program | 25 | 182 | 157 |
| CS Core | 0 | 65 | 65 |
| **Total** | **1,636** | **2,007** | **371** |

The build produced 3,104 HTML pages and 2,623 indexable sitemap URLs. The catalog includes 17 paths, 20 standalone labs, 853 practice items, 8,765 flashcards across 1,296 modules, 14 study packs with 24 PDFs and four guided projects. These categories overlap. Do not sum them as unique lessons.

### Discovery and usability

- The original pre-rendered homepage listed 17 paths leading to 11 distinct starting URLs. The React homepage shows featured cards. Starting directly can be useful, but learners also need to compare path content, time, prerequisites and outcomes. Verify both actions on [Production Core](https://backendroadmap.com/paths/production-core/).
- The [labs directory](https://backendroadmap.com/tools/) already has search and category filters. Its old Network Lab label understated its range. Check remaining labels, empty states, keyboard navigation and links back to lessons.
- Six routes passed a basic horizontal-overflow check at 390px and 1440px before changes. These were home, labs, SDE Program, problem map, Horizontal Scaling and Production Core. Still check small phones, zoom, both themes, keyboard focus, diagrams, long code, reduced motion and signed-in resume behavior.
- Keep the existing Blueprint visual system, pre-rendered HTML, React learning app and progress storage. Avoid a framework rewrite. For navigation testing, group destinations around Learn, Roadmaps, Practice, Labs, Interview, Resources and Community. Preserve access to the personal dashboard.

### Existing interactive inventory

| Group | Tools already built |
|---|---|
| Networking and traffic | Page load latency, subnet calculator, TCP congestion, rate limiting, WebSocket scaling |
| Distributed systems | Consistent hashing, vector clocks, Raft, Kafka streaming, distributed transactions |
| Data | Bloom filters, SQL optimization, database isolation, caching |
| Architecture | Capacity estimator, LLD studio, authentication playground |
| Operations | Linux shell, Kubernetes debugger, incident debugger |

Before building new tools, connect the existing ones to lessons. A future scaling simulator could let learners vary server count, request rate and database limits, then remove a node and explain the bottleneck. Validate the model and assumptions first.

### YouTube catalog

The owner reports that uploads are complete. content/videos.json contains 469 unique video IDs across 10 playlists and 235 distinct primary module addresses. Backend has 285 entries, Learn 80, System Design 53, GenAI 45, LLD 4 and Knowledge Graphs 2.

**Investigate the 166 versus 469 discrepancy first.** The homepage showed 166 lectures. On the audit date, 166 catalog entries had reached their recorded publication timestamps. The remaining 303 were future-dated. webapp/src/lib/curriculum/videos.js checks publication time. An upload can be scheduled or private. Confirm public visibility against YouTube Studio before correcting dates or changing filtering. The channel could not be independently inspected.

One replication and sharding lesson has 14 mapped videos. Dedicated System Design chapters 19 and 20 under 04-databases lacked direct YouTube watch links in the sampled HTML. Review primary and supplementary mappings. Preserve existing video IDs, timestamps, playlist links and published lesson URLs. Verify playback and track outbound clicks separately from actual video views.

### DSA and lesson quality

The [problem map](https://backendroadmap.com/practice/problem-map/) has 760 mapped problems, 817 placements across 121 lectures and 144 problems on-site. The [SDE Program](https://backendroadmap.com/sde-program/) has 25 written lectures, 190 examples each available in Python and JavaScript, 62 interactive pieces and 24 study guides. The SDE total includes subjects beyond DSA.

Start with arrays, two pointers, sliding windows and binary search. Reuse existing execution and progress systems. A learner should be able to trace variables, pause, step backward, reset, try an edge case, reveal progressive hints and solve a related problem. Compare brute force and optimized approaches with measured examples and complexity. Add trees, graphs, heaps, backtracking and dynamic programming later.

For System Design, pilot one chapter with a concise explanation, prerequisites, diagram, worked example, experiment, failure scenario, trade-offs, interview question, quiz, revision notes and next step. Use sections only where useful. Review absolute claims in Horizontal Scaling about linear scaling, sticky sessions and sharding. Explain assumptions and counterexamples. Run examples, verify numbers, open sources and use genuine outputs. Distinguish simulated incidents from sourced production reports.

Grade each reviewed lesson A for ready to promote, B for minor fixes, C for modernization, D for rewrite or E for incomplete, inaccurate or duplicate. Track the reason and the next fix. Retain addresses even when consolidating material.

### Search and measurement

The generated SEO checker passed sitemap consistency, titles, descriptions, canonicals, structured data and internal links. It warned about 12 titles over 66 characters and fewer than 80 words of pre-rendered copy on /tools/db-isolation/, /tools/k8s-debugger/ and /tools/linux-shell/. These are project thresholds. Add useful examples, inputs, expected results and limitations where needed. Avoid padding pages.

Candidate queries below are hypotheses. No search volumes, difficulty scores or ranking positions were verified.

| Intent | Candidate queries | Destination |
|---|---|---|
| Try a tool | consistent hashing visualizer, token bucket simulator, SQL index optimizer | Existing matching lab with a worked scenario |
| Understand a concept | horizontal vs vertical scaling, replication lag explained, Redis caching strategies | One authoritative lesson per intent with a related lab |
| Practise | sliding window visualizer, binary search step by step | DSA walkthrough and runnable problem |
| Plan study | backend developer roadmap, system design interview preparation | Path overview with prerequisites and a concrete outcome |

Collect a 28-day baseline from Search Console, web analytics and YouTube Studio. Review clicks, impressions, CTR and position by query, page, device and country. Check indexed pages and field Core Web Vitals separately. Track path views, starts, first completions, lab starts, practice attempts, outbound video clicks and seven-day return rates. Avoid personal data in event labels. Compare equivalent periods and annotate releases. Do not add channel visitor counts together as unique users.

## Prioritized backlog

| ID | Work | Done when |
|---|---|---|
| BR-001–005 | Verify first homepage, navigation, path and lab changes | Both actions work on every featured card, all 17 overview URLs appear in HTML, and phone and desktop flows pass over HTTP |
| BR-006 | Pilot a repeatable chapter standard | One chapter passes technical, accessibility, example and link checks |
| BR-007 | Reconcile video visibility and mapping | Every catalog entry has a reviewed status and relevant destination, with no premature publication |
| BR-008 | Modernize System Design | Start with scaling, caching and replication. Connect each to an experiment and practice task |
| BR-009 | DSA experience | A beginner can complete a pattern walkthrough, solve a problem and resume later |
| BR-010–011 | Search visibility and discovery | Review warnings, search intent, internal links, indexing and zero-result searches |
| BR-012–016 | Backend, interview hub, progress, remaining curricula and accessibility | Pilot learning journeys pass before expanding templates |
| BR-017 | Analytics | Capture baseline before promotion and verify event counts without duplicate firing |
| BR-018 | Regression testing | Verify deployment gates, mobile behavior, old links, progress, PDFs and playback |
| BR-019–020 | Distribution | Promote verified pages and compare referral quality and learner retention |

### Suggested release sequence

**Weeks 1–2:** Verify the first changes, capture analytics, reconcile video dates and test the three pilot journeys. **Weeks 3–6:** Improve the selected chapters, DSA interactions and internal links. **Weeks 7–10:** Expand only patterns that work, then test performance, accessibility and returning learners. **Weeks 11–13:** Start distribution if the pilot journeys pass. This is a proposed sequence for a solo developer, not a delivery commitment.

For distribution, publish a useful demonstration of one lab at a time. Start with GitHub, LinkedIn and existing video descriptions. Adapt a worked example for DEV or Hashnode. Share with Discord, Reddit, college communities, newsletters or Show HN only where relevant and allowed. Disclose ownership. Link directly to the resource and measure completed learning actions. No new video production is required.

## Verification checklist

- Run npm run lint, npm run typecheck, npm run check and npm test. Lint, type checks, content checks and five homepage unit tests passed. The full unit suite was started but its final result was not confirmed.
- Stop the project preview before npm run build because it can lock dist. The build and node scripts/check/check-seo-build.mjs passed with the warnings above. Check that the pre-existing generated catalog diff remains unchanged.
- Run npm run preview and npm run test:e2e in an environment where Chrome can access localhost. Two focused static checks passed and two browser checks could not navigate to localhost. The full browser suite remains unverified.
- On a committed state, run npm run ci:linux if Docker is available. Do not stop unrelated containers. Confirm git diff --check, the staged file list and remote history before pushing.
- After deployment, open the homepage, a path overview, an old YouTube-linked lesson, the caching lab and the problem map. Verify the live commit and record test results.
