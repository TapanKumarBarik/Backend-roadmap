# Backend Roadmap

**A free, hands-on curriculum for backend engineers: system design, low-level design, cloud and DevOps, machine learning and GenAI. Read the lessons, run the code in the page, and practise for interviews.**

**[backendroadmap.com](https://backendroadmap.com/)** · [YouTube course](https://www.youtube.com/@tapankumarbarik9454) · [Report a mistake in a lesson](https://backendroadmap.com/corrections/)

This repository is the source of that website: the lessons, the web app that serves them and the API behind sign-in. The source is public so you can read it and see how the site is built. It is **not open source** (see [License](#license)).

## What is on the site

More than 1,600 written lessons, counted the way the site counts them (a lesson that is only a placeholder is not counted):

| Area | Lessons | What it covers |
| --- | ---: | --- |
| Backend Engineering | 175 | HTTP and APIs, authentication, databases, caching, queues, observability and distributed systems |
| System Design Interview Prep | 462 | Nine phases from fundamentals to GenAI and mock interviews, with a video course |
| GenAI Engineering | 312 | Tokens, transformers and GPUs, the LLM APIs, embeddings and vector databases, RAG, agents and serving |
| Linux to Cloud | 251 | Linux, Docker, Kubernetes, networking, Git, CI/CD and Terraform, with a deep Azure track, then SRE, security and platform engineering |
| Low-Level Design | 162 | OOP, SOLID and design patterns up to classic interview problems, each example in Python and C# |
| Machine Learning | 109 | NumPy and Pandas, math foundations, supervised and unsupervised models, time series, RecSys, RL and MLOps |
| Neural Networks | 68 | Perceptrons and backpropagation from scratch, PyTorch, CNNs, RNNs, GANs, diffusion models and deployment |
| Ontologies & Knowledge Graphs | 72 | Neo4j and Cypher, RDF and SPARQL, OWL and SHACL, and GraphRAG |
| SDE Program | 182 planned | A day-by-day program: DSA, CS fundamentals, low- and high-level design and data engineering (the lectures are being written) |

Around the lessons:

- **[Practice](https://backendroadmap.com/practice/)**: Python and SQL problems that run in the browser, quizzes, interview question sets, mock interviews and a [problem map](https://backendroadmap.com/practice/problem-map/) that lays the practice out in program order.
- **[Labs and tools](https://backendroadmap.com/tools/)**: small interactive models, such as a subnet calculator and a page-load latency calculator.
- **Learning paths**: pick one and finish it, instead of facing the whole catalogue.
- **Progress and notes**: yours, in the browser, and synced when you sign in.

## How it fits together

```mermaid
flowchart LR
  A["content/<br>Markdown lessons"] --> B["npm run build"]
  C["webapp/<br>React + Vite"] --> B
  B --> D["dist/<br>a page per lesson,<br>indexes, sitemap"]
  D --> E["Cloudflare Pages"]
  E --> F["api/ + functions/<br>Hono API"]
  F --> G[("D1<br>accounts, progress,<br>comments")]
```

Every lesson is built into a real HTML page, so it reads fast and search engines see it; a React app then takes over in the browser. Lessons never touch the database, and the database never holds a lesson. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the long version.

| Folder | What it holds |
| --- | --- |
| `content/` | The curricula (one `README.md` per lesson), the practice sets, learning paths and the video list |
| `webapp/` | The React app. `webapp/public/runner/` holds Pyodide and sql.js, which run a learner's Python and SQL in the page |
| `api/`, `functions/` | The API on Cloudflare Pages Functions: accounts, progress, community, admin |
| `scripts/` | Build, index, check and sync scripts |
| `tests/e2e/` | Browser tests of the built site |
| `docs/` | How the site works: [architecture](docs/ARCHITECTURE.md), [local setup](docs/LOCAL-SETUP.md), [design system](docs/DESIGN.md), [practice](docs/PRACTICE.md), [videos](docs/VIDEOS.md) |
| `site.config.json`, `game.config.json` | What the site is called and shows; the rules of the learning game |

## Run it

You need Node 22.13 or newer.

```bash
npm ci
npm run dev        # http://localhost:4173: the lessons, practice and tools
npm run check      # the content gates: paths, images, videos, SEO, practice and the problem map
npm test           # unit tests
npm run build      # what the deploy runs
```

Sign-in, progress sync and comments need the API too: see [docs/LOCAL-SETUP.md](docs/LOCAL-SETUP.md). Every push to `main` is checked and deployed to Cloudflare Pages by `.github/workflows/cloudflare-pages.yml`.

## Found a mistake?

Please say so: a wrong lesson is worse than a missing one. Use [the corrections page](https://backendroadmap.com/corrections/) or open an issue. For a security problem, do not open an issue: follow [SECURITY.md](SECURITY.md).

## License

Copyright © 2026 Tapan Kumar Barik. All rights reserved. The website is free to read; reading it, or this repository, does not give permission to copy, republish or sell the lessons, notes, diagrams or code. See [LICENSE](LICENSE).
