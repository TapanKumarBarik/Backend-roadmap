# Content and product backlog

What is still to do, in one place. Written 2026-12-12 after an audit of every written lesson (1,589 of them, measured by length and by title). This is a plan, not a promise: nothing here has dates, and the order can change.

**How to read the tables**

- **Status**: *Not started* means exactly that. *Proposed* means it is in the plan and waits for a yes. *Decide* means it needs an answer first. *In progress* means someone is on it today.
- **Placeholder** (the "dummy modules"): a page that carries the sentence "has not been written yet" and a short "What it will cover" list. The build marks it planned, the track table shows it as *Soon*, and it stays out of the sitemap, so it never counts as a real lesson and never says anything untrue.
- **Where** is the next free number in the area at the time we start, so no published address ever changes (renumbering is release-blocking).

## 1. What already exists (so we do not rebuild it)

| Topic | Where it is | State |
|---|---|---|
| Maths for ML | `ml/02-math-for-machine-learning` | Written: 10 lessons (vectors to gradient descent from scratch). Gaps are in the next table |
| Inference and serving | `genai/14-inference-and-serving-vllm` | Written: 16 lessons, all built around vLLM. Related: `genai/05` (GPUs, FlashAttention), `genai/04/15` (quantization), `genai/06/15` (on-device) |
| Operating systems | `learn/01-linux/06-process-management` and six SDE placeholder lectures | **No course.** One Linux lesson only |
| Puzzles | one quiz set | **Nothing** |
| Every other area | backend, system design, GenAI, ML, neural networks, knowledge graphs, LLD, cloud and DevOps | Fully written (no placeholders) |
| SDE program | `content/sde-program` | 159 of 182 lectures are placeholders (see section 3) |

## 2. New curriculum to add

| # | Track | What it covers | Where | Size | Status |
|---|---|---|---|---|---|
| 1 | **Operating Systems** | How a program runs (CPU, memory hierarchy, system calls); processes and threads; CPU scheduling; locks, semaphores, deadlock; memory, paging and virtual memory; files, disks and I/O; virtualization and containers from the inside; interview questions and a build-a-small-OS-piece capstone | new "CS Core" area (`content/cs-core`, tracks 00 to 07) | 8 tracks, 49 lessons | Placeholders built 2026-12-13: all 49 lessons say "Soon" |
| 2 | **Puzzles** | Ways of thinking (invariants, parity, working backwards); probability paradoxes; weighing and coin puzzles; logic and game puzzles. Some playable in the page. Every answer checked by a brute-force program, written in our own words | CS Core (`cs-core/09`), plus a Practice shelf later | 8 lessons, 30+ puzzles | Placeholders built 2026-12-13: 8 lessons say "Soon"; the Practice shelf is not started |
| 3 | **Inference engineering beyond vLLM** | The performance stack (kernels, CUDA graphs, compilers); serving at scale (tensor, pipeline and expert parallelism, split prefill and decode, cache tiers, gateways, cost per token); compression; on-device. Must not repeat `genai/14` | `genai/20` to `22` | 3 tracks, 27 lessons | Placeholders built 2026-12-13: 27 lessons say "Soon" |
| 4 | **Probability and statistics for ML** | Law of large numbers and the central limit theorem, estimation, confidence intervals, hypothesis tests, the maths of A/B tests, Bayesian inference. **Optimisation for ML**: convexity, Lagrange and KKT | `ml/11` and `12` | 2 tracks, 17 lessons | Placeholders built 2026-12-13: 17 lessons say "Soon" |
| 5 | **Discrete maths and combinatorics** | Logic, sets, counting, graphs, recurrences. Feeds puzzles and DSA | CS Core (`cs-core/08`) | 1 track, 8 lessons | Placeholders built 2026-12-13: 8 lessons say "Soon" |
| 6 | **Responsible ML** | Explainability (SHAP, LIME), fairness, privacy (differential privacy, federated learning), causal inference. Today these appear only in passing | `ml/13` | about 1 to 2 tracks | Not started |
| 7 | **Career and behavioural interviews** | Resume, behavioural answers (STAR), stories, negotiation, how to run an interview loop. Today there is one lesson (`system-design/23/11-behavioral-architecture-stories`) | to decide | about 1 track | Decide |
| 8 | **AI security and governance** | Threat model and the OWASP LLM Top 10 map; securing a knowledge base (retrieval poisoning); governance, the EU AI Act and India's DPDP (check the current timeline before writing: it has moved); a red-team capstone | `genai`, next free number | about 1 track | Not started |
| 9 | **Context engineering** | What goes into the context and in what order; budgets; compaction; memory. Today: 5 mentions, no lesson | `genai`, next free number | about 1 track | Not started |
| 10 | **Managed AI platforms** | The big clouds' hosted model and agent services, Google ADK, DSPy. Today: absent | `genai`, next free number | about 1 track | Not started |
| 11 | **LLMOps completion** | The parts of running an LLM app in production the current tracks leave out | `genai`, next free number | about 1 track | Not started |
| 12 | **AI-assisted development, Python for AI, FastAPI** | Using coding assistants well; Python habits for AI work; serving a model with FastAPI | `genai`, next free number | about 1 track | Not started |
| 13 | **AI design case studies, design-doc capstone, AI-engineer interview prep** | Worked designs, one written design document, interview questions | `genai` or `system-design`, to decide | about 2 tracks | Not started |
| 14 | **Data engineering** | Spark, Airflow, dbt, warehouses and lakehouses. No written course; the SDE program has 24 placeholder lectures on it | to decide | to decide | Decided 2026-12-13: wait; the SDE program's 24 data-engineering lectures are its home |
| 15 | **Language fundamentals for backend engineers** | Go, TypeScript, Java, Rust. Only Python (refresher) and C# (inside LLD) exist. Rust has no mention at all | to decide | one track per language | Decided 2026-12-13: none in the first batch (Go would be the first if wanted) |

Left out on purpose: frontend, mobile, blockchain, quantum. Say so if you want any of them.

**Decided 2026-12-13** (the owner left the choices to us): the OS, discrete maths and puzzles tracks live in a new "CS Core" area (the tenth area; the home grid gives a lone last card the full row); the first batch is rows 1 to 5; data engineering waits for the SDE lectures; no language track yet. The placeholders are made by `scripts/scaffold-planned-tracks.mjs`, which never overwrites a lesson that has been written.

## 3. SDE program: the lectures that are still placeholders

These follow your video lectures. Each one is built when you paste its breadcrumb.

| Track | Placeholders | Of |
|---|---|---|
| 03 Problem solving foundations 2 | 7 | 14 |
| 04 Advanced DSA 1 | 14 | 14 |
| 05 Advanced DSA 2 | 15 | 15 |
| 06 Advanced DSA 3 | 13 | 13 |
| 07 Advanced DSA 4 | 11 | 11 |
| 08 CS fundamentals (databases, operating systems, networks) | 24 | 24 |
| 09 LLD, object-oriented design | 12 | 12 |
| 10 LLD, practical design | 9 | 9 |
| 11 High-level design | 18 | 18 |
| 12 Data engineering | 24 | 24 |
| 13 Product management | 1 | 1 |
| 14 DSA for competitive programming | 11 | 11 |
| **Total** | **159** | **182** |

Once the Operating Systems course (row 1 above) exists, the six OS lectures in track 08 can link to it under "Read now".

## 4. Site and product work

| Item | What | Status |
|---|---|---|
| **One look for every page** | The app has a top bar and a left rail; the labs, tracker, study packs, About and the new concept map, projects and roadmap pages draw a different frame. One frame everywhere | Built 2026-12-12; deploy 2026-12-13 held up by flaky browser tests, see the notes in the repo history |
| **My docs** | A private section where only the admin uploads PDFs and only people added by email can read them. Needs a Cloudflare storage bucket and a database migration, both run by the owner | Decide (go from the owner) |
| **AI-engineer roadmap page** | Our own levelled AI roadmap, mapped to our lessons, not copied from anywhere | Decide |
| **Roadmap items still "Not started"** | Redis simulator, AI learning assistant, project submissions, peer code reviews, leaderboards, learning groups | Not started |
| **AI-training crawlers** | Whether GPTBot, ClaudeBot and similar stay blocked. It is a Cloudflare switch and the owner's policy. Recommendation: keep blocked | Decide |
| **Visible lesson dates** | Show the last-updated date on each lesson (needs the git date in the index) | Not started |
| **Summaries at the top of long lessons, simpler definitions, outside citations** | The three content items from the AI-search audit, across about 1,600 lessons | Not started |
| **Privacy page** | It says nothing about public profiles | Not started |
| **Python refresher** | Two live examples print different wording than the text shows; two examples that write temporary files have no Run button | Not started |
| **Tracker** | Items in the GenAI part of the Prep Tracker that have no lesson (about 278 when last counted on 2026-11-17; not re-measured) | Not started |
| **Diagram check** | `npm run check:diagrams` crashed the headless browser on the 2026-12-12 run, so the state of the 1,900 diagrams is unverified this week. It is not part of `npm run check` | Not started |

## 5. Rules for building any of this

- A new track takes the next free number in its area, so no existing address changes.
- Placeholders say only what is true: no "video is on the channel" unless it is.
- Lessons are full size, written one at a time, with code that was run and real sources. No invented incidents.
- Puzzle answers are checked by a program and written in our own words.
- A shared link is an idea to discuss, not a build order.
