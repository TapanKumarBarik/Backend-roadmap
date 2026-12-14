# 0.7 · Module 0 Review & Environment Verification Checklist

<!-- hero: hld -->
**Track 00: Environment Setup · Lesson 7 of 7** · Prerequisites: [Lesson 0.1](../01-course-roadmap-and-guided-project/README.md) through [Lesson 0.6](../06-load-guided-project-dataset/README.md)

> [!sixty]
> 1. **One Python `3.12+` `.venv` anchors the entire dual-stack workspace.** Pin `neo4j>=6.0,<7.0`, `rdflib>=7.6.0,<8.0`, `pyshacl>=0.40.2,<1.0`, `httpx`, `python-dotenv`, and `networkx`.
> 2. **Follow the deterministic triage flow.** When a check fails, verify Python + `.venv` first, then Neo4j Bolt (`:7687`), then Fuseki SPARQL (`:3030`), then `data/openalex_slice.jsonl`.
> 3. **Keep `.env` gitignored and `.ttl` standardized.** Never commit `NEO4J_PASSWORD`, and always save Protégé ontologies as Turtle (`.ttl`), not RDF/XML.
> 4. **Run `src/verify_module_0.py` as a single-command gate.** It checks Python version, all 6 workspace directories, package metadata, and live Bolt/SPARQL endpoints.
> 5. **You are now ready for Module 1.** With your local toolchain verified, you can focus on graph data models, graph theory, and Knowledge Representation.

Before diving into graph theory and Neo4j/RDF modeling, run through this synthesis review and automated verification checklist to ensure every piece of your `kg-course/` environment is reproducible, secure, and healthy.

---

## Roadmap

After this lesson, you will be able to:
- Validate end-to-end tool health across Python `3.12+`, Neo4j `6.x`, Protégé `5.6.9`, and Apache Jena Fuseki `6.3.0`.
- Diagnose common local setup, driver, and credential pitfalls before writing production graph code.
- Complete the Module 0 readiness quiz with full architectural rationale.

> [!key]
> A reproducible dual-stack KG workspace relies on **one pinned `.venv`**, **gitignored `.env` secrets**, **Turtle (`.ttl`) ontologies**, and a **single automated verification script** (`src/verify_module_0.py`).

---

## Module 0 Synthesis Architecture

Every subsequent module builds on a dual-stack workspace (`LPG` via Neo4j + `RDF/OWL` via RDFLib, Protégé, and Fuseki) anchored by a single Python `3.12+` virtual environment and a local OpenAlex dataset slice:

```mermaid
flowchart TD
  DOTENV[".env (gitignored)<br/>NEO4J_URI & PASS"] -.->|"Secrets"| ENV
  ENV["Python 3.12+ .venv<br/>neo4j | rdflib | pyshacl | httpx"] -->|"Bolt :7687"| NEO["Neo4j 6.x<br/>LPG Store"]
  ENV -->|"HTTP :3030"| FUS["Fuseki 6.3.0<br/>SPARQL"]
  ENV -->|"Reads/Writes"| TTL["00-smoke-test.ttl<br/>openalex_slice.jsonl"]
  PRO["Protégé 5.6.9<br/>+ HermiT"] -->|"Saves .ttl"| TTL
```

---

## Environment Readiness Checklist

- [ ] `python src/check_env.py` confirms Python `3.12+` and all 6 directories (`data`, `schemas`, `ontologies`, `queries`, `src`, `tests`).
- [ ] `python src/health_check.py` confirms `neo4j 6.x`, `rdflib 7.6.0`, `pyshacl 0.40.2`, `httpx`, and `networkx`.
- [ ] Neo4j (Docker/Desktop or Aura Free) responds to Bolt `driver.verify_connectivity()`.
- [ ] Protégé `5.6.9` opens `ontologies/00-smoke-test.ttl` and HermiT reports 0 inconsistencies.
- [ ] Apache Jena Fuseki `6.3.0` answers `http://localhost:3030/kg/sparql`.
- [ ] `data/openalex_slice.jsonl` (or your Track B/C/D dataset) is saved locally.

---

## Troubleshooting Decision Flow

When a health check fails in Module 0, follow this deterministic triage path rather than reinstalling packages blindly:

#### Stage 1: Runtime & Neo4j Checks

```mermaid
flowchart TD
  START["Health Check Fails"] --> PY["1. Python >= 3.12 & .venv?"]
  PY -->|"No"| FIXPY["Activate .venv &<br/>pip install -r requirements.txt"]
  PY -->|"Yes"| BOLT["2. Neo4j Bolt :7687 up?"]
  BOLT -->|"No"| FIXBOLT["Check Docker/Aura &<br/>verify .env URI/password"]
  BOLT -->|"Yes"| NEXT["Proceed to Stage 2"]
```

#### Stage 2: Fuseki & Dataset Checks

```mermaid
flowchart TD
  NEXT["From Stage 1"] --> FUS["3. Fuseki :3030/kg/sparql 200?"]
  FUS -->|"No"| FIXFUS["Start Fuseki &<br/>create /kg dataset"]
  FUS -->|"Yes"| DATA["4. openalex_slice.jsonl ready?"]
  DATA -->|"No"| FIXDATA["Re-run OpenAlex fetch<br/>from Lesson 0.6"]
  DATA -->|"Yes"| PASS["Environment Ready for Module 1"]
```

---

## Runnable Python Verification Script

Save and run `src/verify_module_0.py` from the root of `kg-course/` to verify your Python runtime, directory layout, pinned libraries, `.env` hygiene, and optional live endpoints in one pass:

```python
from __future__ import annotations

import importlib.metadata
import os
import sys
from pathlib import Path

REQUIRED_DIRS = ("data", "schemas", "ontologies", "queries", "src", "tests")
REQUIRED_PACKAGES = ("neo4j", "rdflib", "pyshacl", "httpx", "networkx")


def check_python() -> None:
    if sys.version_info < (3, 12):
        raise RuntimeError(f"Python 3.12+ required, found {sys.version.split()[0]}")
    print(f"[OK] Python {sys.version.split()[0]}")


def check_workspace(root: Path) -> None:
    missing = [d for d in REQUIRED_DIRS if not (root / d).is_dir()]
    if missing:
        raise FileNotFoundError(f"Missing workspace directories: {missing}")
    print(f"[OK] All 6 directories present under {root}")

    slice_path = root / "data" / "openalex_slice.jsonl"
    if not slice_path.exists() or slice_path.stat().st_size == 0:
        print("[WARN] data/openalex_slice.jsonl missing or empty (run Lesson 0.6 fetch)")
    else:
        print(f"[OK] {slice_path} ({slice_path.stat().st_size:,} bytes)")


def check_packages() -> None:
    for pkg in REQUIRED_PACKAGES:
        version = importlib.metadata.version(pkg)
        print(f"[OK] {pkg}=={version}")


def check_live_endpoints() -> None:
    import httpx
    from neo4j import GraphDatabase

    uri = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    user = os.getenv("NEO4J_USER", "neo4j")
    password = os.getenv("NEO4J_PASSWORD", "")
    if not password:
        print("[WARN] NEO4J_PASSWORD not set in environment; skipping Bolt check")
    else:
        with GraphDatabase.driver(uri, auth=(user, password)) as driver:
            driver.verify_connectivity()
        print(f"[OK] Neo4j Bolt connectivity verified at {uri}")

    fuseki_url = os.getenv("FUSEKI_SPARQL_URL", "http://localhost:3030/kg/sparql")
    try:
        resp = httpx.get(fuseki_url, params={"query": "ASK {}"}, timeout=3.0)
        resp.raise_for_status()
        print(f"[OK] Fuseki SPARQL endpoint healthy at {fuseki_url}")
    except Exception as exc:
        print(f"[WARN] Fuseki unreachable at {fuseki_url}: {exc}")


if __name__ == "__main__":
    check_python()
    check_workspace(Path.cwd())
    check_packages()
    check_live_endpoints()
```

---

## Common Module 0 Pitfalls

> [!model]
> **Layered Triage Model:** Always debug environment failures bottom-up: **OS/Python `.venv`** → **Pinned Packages** → **`.env` & Network Ports (`7687`, `3030`)** → **Data Artifacts (`00-smoke-test.ttl`, `openalex_slice.jsonl`)**.

> [!pitfall]
> **System Python vs. `.venv` & `py2neo`:** Running `python` without activating `.venv` triggers `ModuleNotFoundError: No module named 'pyshacl'` even after `pip install`. Always verify `sys.executable` points inside `.venv`, and never install `py2neo` or `neo4j-driver`.

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Installing deprecated `py2neo` instead of `neo4j>=6.0,<7.0` | `ImportError` or Bolt protocol v5/v6 handshake failures on Neo4j 6.x | Remove `py2neo` and pin `neo4j>=6.0,<7.0` in `requirements.txt` |
| Hardcoding `NEO4J_PASSWORD` inside `src/health_check.py` | Secrets leak into Git history and break across Aura vs. local Docker | Store credentials in `.env` (listed in `.gitignore`) and load via `os.getenv` |
| Saving Protégé ontologies in `RDF/XML` (`.owl`) instead of Turtle | Verbose XML diffs break `rdflib` tutorial scripts expecting `.ttl` | Choose **Turtle Syntax** (`ontologies/*.ttl`) in Protégé `Save As` |
| Running `python` from the global system interpreter instead of `.venv` | `ModuleNotFoundError: No module named 'pyshacl'` despite `pip install` | Activate `.venv` first (`source .venv/bin/activate` or `.venv\Scripts\Activate.ps1`) |

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Run `verify_module_0.py` & Simulate a Broken Stage
> **Goal:** Execute the full Module 0 verification gate, then intentionally break one stage (e.g., wrong `NEO4J_PASSWORD` or stopped Fuseki) to practice deterministic bottom-up triage.
>
> **Input:** Run `python src/verify_module_0.py` twice: once with valid `.env`, once with `NEO4J_PASSWORD=wrong` in the shell.
>
> **Expected Output:**
> ```text
> [OK] Python 3.12.x
> [OK] All 6 directories present ...
> [OK] neo4j==6.x.x ...
> # With wrong password:
> neo4j.exceptions.AuthError: The client is unauthorized due to authentication failure.
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run `python src/verify_module_0.py` from `kg-course/` root.
> 2. Temporarily override `NEO4J_PASSWORD=wrong python src/verify_module_0.py` (or `$env:NEO4J_PASSWORD="wrong"; python src/verify_module_0.py` in PowerShell).
> 3. Observe that Stage 1 (Python), Stage 2 (directories), and Stage 3 (packages) all pass `[OK]` before Stage 4 (`AuthError`) fails—pinpointing the exact layer.
> 4. **Why it works:** Ordered bottom-up checks isolate OS/Python issues from network/auth issues so you never waste time reinstalling packages when the real problem is a typo in `.env`.
>
> </details>

> [!exercise] Lab 2: Audit `.gitignore` & `.ttl` Hygiene Before Your First Commit
> **Goal:** Verify that no secrets (`.env`), virtual environments (`.venv/`), or noisy RDF/XML (`.owl`) files are tracked by Git.
>
> **Input:** Run `git status --short` and check `ontologies/` file extensions.
>
> **Expected Output:**
> ```text
> # No .env, no .venv/, no *.owl files appear in git status
> ontologies/00-smoke-test.ttl
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run `git check-ignore -v .env .venv` -> confirms both match `.gitignore`.
> 2. Verify all ontology files in `ontologies/` end with `.ttl` (Turtle), not `.owl`.
> 3. **Why it works:** Catching `.env` or `.venv/` before `git add` prevents credential leaks and multi-hundred-megabyte commits.
>
> </details>

### Spot the Bug Challenge

Diagnose why `verify_module_0.py` passes `check_packages()` on a developer's machine but fails immediately in `check_live_endpoints()` with `ServiceUnavailable` against Aura Free:

```python
import os
from neo4j import GraphDatabase

uri = os.getenv("NEO4J_URI", "bolt://localhost:7687")
user = os.getenv("NEO4J_USER", "neo4j")
password = os.getenv("NEO4J_PASSWORD", "")
# .env exists in kg-course/ with NEO4J_URI=neo4j+s://abc.databases.neo4j.io
with GraphDatabase.driver(uri, auth=(user, password)) as driver:
    driver.verify_connectivity()
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug (Missing `load_dotenv()`):** `os.getenv("NEO4J_URI", ...)` reads process environment variables, not `.env` files! Without `from dotenv import load_dotenv; load_dotenv()`, `uri` silently defaults to `bolt://localhost:7687` and `password` defaults to `""`.
2. **Fix:** Call `load_dotenv()` at the top of `verify_module_0.py` before reading `os.getenv(...)`.

</details>

### What Breaks at 10x Scale? & Trace

Suppose a cohort of **10+ engineers** shares the `kg-course` repository without a single-command verification gate (`verify_module_0.py`) or `.env` hygiene:

1. **Silent Environment Drift:** Half the team runs Python `3.10` or `neo4j 5.x` while the other half runs `3.12` + `neo4j 6.x`. Bugs appear only on certain laptops, wasting hours in "works on my machine" debugging.
2. **Port & Credential Collisions:** Unchecked `bolt://localhost:7687` defaults silently write test data to the wrong local/Aura database.
3. **Trace:** `No Startup Gate -> Python/Driver Drift + Missing .env -> Silent Fallback to localhost -> Corrupted Local DB & Flaky CI`.

### When to Use vs. When NOT to Use `verify_module_0.py`

| Scenario | Run `verify_module_0.py`? | Better Alternative / Anti-Pattern |
| :--- | :--- | :--- |
| Onboarding a new machine, fresh `.venv`, or CI container | **Yes** — validates all 4 layers in <3s | **Anti-pattern:** Reinstalling packages blindly on error |
| Tight inner-loop unit test for a single pure-Python function | **No** (too broad) | Run `pytest tests/test_unit.py` |
| Production readiness check | **Extend it** with `--strict` non-zero exit codes | Never ignore `[WARN]` in production CI |

### Explain Out Loud in 60s (Active Recall)

1. **In what order should you triage a failing Module 0 health check?**
   <details>
   <summary>Model Answer</summary>

   Bottom-up in 4 stages: (1) Python `3.12+` and active `.venv`, (2) pinned package versions via `importlib.metadata`, (3) `.env` credentials and Neo4j Bolt (`:7687`), and (4) Fuseki (`:3030/kg/sparql`) and `data/openalex_slice.jsonl`.
   </details>

2. **Why is `.env` + `.gitignore` non-negotiable from Lesson 0.2 onward?**
   <details>
   <summary>Model Answer</summary>

   Database passwords and Aura URIs must never enter Git history. Keeping them in `.env` (listed in `.gitignore`) separates code from secrets and lets each environment (local Docker vs. Aura Free) configure its own URI.
   </details>

3. **How do the two tracks in Module 0 connect to the rest of the course?**
   <details>
   <summary>Model Answer</summary>

   Neo4j (`6.x`) handles Labeled Property Graph modeling, Cypher, and GDS (Modules 2–3, 9), while Protégé + `rdflib` + `pyshacl` + Fuseki handle RDF, SPARQL, OWL 2, and SHACL (Modules 4–7). Both converge in Module 8 (`n10s`, `PROV-O`) and Module 10 (GraphRAG).
   </details>

---

## Interview questions

> [!interview]
> **How do you structure a reproducible Knowledge Graph project repository across Neo4j and RDF?**  
> Separate raw/fetched data (`data/`), Neo4j schemas (`schemas/`), Turtle ontologies & SHACL shapes (`ontologies/`), saved Cypher/SPARQL queries (`queries/`), Python ETL (`src/`), and tests (`tests/`), backed by pinned `requirements.txt` and gitignored `.env`.

> [!interview]
> **What is the fastest way to triage a failing `verify_module_0.py` run?**  
> Triage in four deterministic stages: (1) confirm Python `3.12+` inside `.venv`, (2) check installed package versions via `importlib.metadata`, (3) verify Neo4j Bolt (`:7687`) and `.env` credentials, and (4) check Fuseki (`:3030/kg/sparql`) and `data/openalex_slice.jsonl`.

> [!interview]
> **Why standardize on Turtle (`.ttl`) and `CC0 1.0` OpenAlex slices from Module 0?**  
> Turtle produces clean, human-reviewable Git diffs and works identically across Protégé, `rdflib`, `pyshacl`, and Fuseki; `CC0 1.0` OpenAlex slices ensure deterministic, offline-capable tests without licensing friction.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 0 Readiness Quiz](/practice/quizzes/kg-module-0-review-and-checklist/).

1. Which Python driver package should be in `requirements.txt`?
   - A) `neo4j>=6.0,<7.0`
   - B) `py2neo`
   - C) `neo4j-driver`
   - D) `mysql-connector`

<details>
<summary>Show Answer</summary>

**A) `neo4j>=6.0,<7.0`** — The official Neo4j Python Driver `6.x` supports modern Bolt protocols, Aura TLS routing (`neo4j+s://`), and Python `3.12+`. `py2neo` is unmaintained, `neo4j-driver` is an old package alias, and `mysql-connector` is for relational MySQL.

</details>

2. Which format do we standardize on for saving ontologies from Protégé?
   - A) Turtle (`.ttl`)
   - B) RDF/XML
   - C) Binary pickle
   - D) DOCX

<details>
<summary>Show Answer</summary>

**A) Turtle (`.ttl`)** — Turtle is human-readable, Git-diff friendly, and directly supported by `rdflib 7.6.0`, `pyshacl 0.40.2`, Protégé `5.6.9`, and Apache Jena Fuseki `6.3.0`.

</details>

3. Where should `NEO4J_PASSWORD` live?
   - A) In `.env` (listed in `.gitignore`)
   - B) Hard-coded in `src/health_check.py`
   - C) In `README.md`
   - D) In Turtle comments

<details>
<summary>Show Answer</summary>

**A) In `.env` (listed in `.gitignore`)** — Keeping credentials in a gitignored `.env` file prevents accidental secret exposure while allowing scripts to switch seamlessly between local Docker and Neo4j Aura Free.

</details>

4. Which command verifies both Python imports and live Neo4j/Fuseki endpoints?
   - A) `python src/health_check.py`
   - B) `pip freeze`
   - C) `ls data/`
   - D) `git init`

<details>
<summary>Show Answer</summary>

**A) `python src/health_check.py`** — `pip freeze` only lists installed packages and `ls data/` only checks files; `health_check.py` (and `verify_module_0.py` above) actively tests imports plus live Bolt and SPARQL connectivity.

</details>

5. Which license covers OpenAlex dataset records?
   - A) CC0 1.0 Universal
   - B) Proprietary
   - C) AGPL
   - D) CC BY-NC-ND

<details>
<summary>Show Answer</summary>

**A) CC0 1.0 Universal** — OpenAlex dedicates its bibliographic metadata to the public domain under `CC0 1.0`, allowing unrestricted commercial, academic, and open-source Knowledge Graph pipelines without attribution friction.

</details>

---

## Next Lesson

> [!cheatsheet] Module 0 Environment — Master Cheat Sheet
> ### 1. Ports, Protocols & Formats
> - **Neo4j:** Bolt `:7687` (`bolt://` local, `neo4j+s://` Aura) · Browser `:7474`
> - **Fuseki:** SPARQL `:3030/kg/sparql` · Graph upload `:3030/kg/data` (`text/turtle`)
> - **Ontology Format:** Turtle (`.ttl`) · **Dataset Format:** JSON Lines (`.jsonl`)
>
> ### 2. Triage Order
> - `Python >= 3.12 & .venv` → `requirements.txt` imports → `Neo4j Bolt` → `Fuseki SPARQL` → `data/openalex_slice.jsonl`
>
> ### 3. Module 0 Gate Checklist
> - [ ] `python src/verify_module_0.py` prints `[OK]` for Python, 6 directories, and all 5 packages
> - [ ] `.env` and `data/*.jsonl` are gitignored
> - [ ] `ontologies/00-smoke-test.ttl` passes HermiT with 0 inconsistencies
> - [ ] `data/openalex_slice.jsonl` is populated and readable

---

## Next Lesson
Proceed to **Module 1**, [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../../01-foundations-of-graphs-and-kr/01-relational-document-and-graph-models/README.md).

---

## Further Reading
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j
- [Apache Jena Fuseki Documentation](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation
- [OpenAlex Documentation](https://docs.openalex.org/) — OpenAlex
