# 0.7 · Module 0 Review & Environment Verification Checklist

Before diving into graph theory and Neo4j/RDF modeling, run through this synthesis review and automated verification checklist to ensure every piece of your `kg-course/` environment is reproducible, secure, and healthy.

---

## Learning Objectives

- Validate end-to-end tool health across Python `3.12+`, Neo4j `6.x`, Protégé `5.6.9`, and Apache Jena Fuseki `6.3.0`.
- Diagnose common local setup, driver, and credential pitfalls before writing production graph code.
- Complete the Module 0 readiness quiz with full architectural rationale.

---

## Prerequisites

- Lessons `0.1` through `0.6`.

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

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Installing deprecated `py2neo` instead of `neo4j>=6.0,<7.0` | `ImportError` or Bolt protocol v5/v6 handshake failures on Neo4j 6.x | Remove `py2neo` and pin `neo4j>=6.0,<7.0` in `requirements.txt` |
| Hardcoding `NEO4J_PASSWORD` inside `src/health_check.py` | Secrets leak into Git history and break across Aura vs. local Docker | Store credentials in `.env` (listed in `.gitignore`) and load via `os.getenv` |
| Saving Protégé ontologies in `RDF/XML` (`.owl`) instead of Turtle | Verbose XML diffs break `rdflib` tutorial scripts expecting `.ttl` | Choose **Turtle Syntax** (`ontologies/*.ttl`) in Protégé `Save As` |
| Running `python` from the global system interpreter instead of `.venv` | `ModuleNotFoundError: No module named 'pyshacl'` despite `pip install` | Activate `.venv` first (`source .venv/bin/activate` or `.venv\Scripts\Activate.ps1`) |

---

## Module 0 Readiness Quiz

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
Proceed to **Module 1**, [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../../01-foundations-of-graphs-and-kr/01-relational-document-and-graph-models/README.md).

---

## Further Reading
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j
- [Apache Jena Fuseki Documentation](https://jena.apache.org/documentation/fuseki2/) — Apache Software Foundation
- [OpenAlex Documentation](https://docs.openalex.org/) — OpenAlex
