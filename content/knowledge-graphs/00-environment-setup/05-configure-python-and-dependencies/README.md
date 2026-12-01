---
title: "0.5 Configuring Python, Virtual Environments, and Project Dependencies"
seo_title: "Configure Python KG Dependencies (Lesson 0.5)"
description: "Pin neo4j 6.x, rdflib 7.6.0, pyshacl 0.40.2, and httpx in requirements.txt and verify both Neo4j and SPARQL connectivity."
slug: "configure-python-and-dependencies"
primary_keyword: "python knowledge graph dependencies"
secondary_keywords:
  - "neo4j rdflib pyshacl setup"
  - "requirements.txt python kg"
  - "virtual environment python"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "0.2"
  - "0.4"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
  rdflib: "7.6.0"
  pyshacl: "0.40.2"
---

# 0.5 · Configuring Python, Virtual Environments, and Project Dependencies

Have you ever cloned a tutorial repository, run `python main.py`, and immediately hit `ImportError` or a breaking API change because the author forgot to pin their library versions? Knowledge Graph tooling spans binary Bolt drivers, XML/Turtle parsers, and SHACL validators—so **reproducible dependency pinning** is essential from day one.

In this lesson, you will lock down `requirements.txt` with our verified course versions and write a single health-check script that tests Neo4j, RDFLib, PySHACL, and Fuseki together.

---

## Learning Objectives

- Set up a reproducible Python virtual environment with `neo4j`, `rdflib`, `pyshacl`, and `httpx`.
- Verify driver connectivity to both Neo4j and the SPARQL endpoint.

---

## Prerequisites

- [Lesson 0.2: Neo4j Setup](../02-install-and-configure-neo4j/README.md) and [Lesson 0.4: Fuseki Setup](../04-setup-sparql-triple-store/README.md).

---

## Core Concepts

### 1. Reproducible Dependencies (`requirements.txt`)
- **Plain-English Explanation:** A **virtual environment (`.venv`)** isolates your course libraries from your operating system's Python, and **`requirements.txt`** records exact compatible version ranges so your code runs identically months later or on another machine.

### 2. Core Python Stack
- **`neo4j` (`>=6.0,<7.0`):** Official Neo4j Bolt driver.
- **`rdflib` (`>=7.6.0,<8.0`):** Parse, build, serialize (Turtle/JSON-LD), and query RDF graphs in Python.
- **`pyshacl` (`>=0.40.2,<1.0`):** Validate RDF graphs against closed-world **SHACL** shape contracts.
- **`httpx` (`>=0.27,<1.0`):** Modern sync/async HTTP client for OpenAlex API fetching and Fuseki SPARQL calls.
- **`python-dotenv`:** Loads `.env` secrets safely without hard-coding passwords.

```mermaid
flowchart LR
  VENV["Python 3.12+ (.venv)"] --> NEO["neo4j 6.x (Bolt)"]
  VENV --> RDF["rdflib 7.6.0 + pyshacl 0.40.2"]
  VENV --> HTTP["httpx + python-dotenv"]
  NEO --> DB1["Neo4j Instance"]
  RDF --> DB2["RDF / Turtle / SHACL"]
  HTTP --> DB3["OpenAlex API & Fuseki"]
```

---

## Hands-On Walkthrough: Pin & Verify All Dependencies

Create `requirements.txt` in `kg-course/`:

```text
neo4j>=6.0,<7.0
rdflib>=7.6.0,<8.0
pyshacl>=0.40.2,<1.0
httpx>=0.27,<1.0
python-dotenv>=1.0,<2.0
networkx>=3.3,<4.0
```

Install inside your activated `.venv`:
```bash
pip install -r requirements.txt
```

Create `src/health_check.py`:

```python
import importlib
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase
import httpx

load_dotenv()


def check_imports() -> None:
    for pkg in ("neo4j", "rdflib", "pyshacl", "httpx", "networkx"):
        mod = importlib.import_module(pkg)
        print(f"OK {pkg}: {getattr(mod, '__version__', 'installed')}")


def check_neo4j() -> None:
    uri = os.getenv("NEO4J_URI")
    if not uri:
        print("SKIP Neo4j: NEO4J_URI not set in .env")
        return
    with GraphDatabase.driver(uri, auth=(os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])) as d:
        d.verify_connectivity()
        print("OK Neo4j Bolt connected")


def check_fuseki() -> None:
    url = os.getenv("FUSEKI_URL", "http://localhost:3030/kg/sparql")
    try:
        r = httpx.post(url, data={"query": "ASK { ?s ?p ?o }"}, headers={"Accept": "application/sparql-results+json"}, timeout=3.0)
        print(f"OK Fuseki SPARQL ({r.status_code})")
    except httpx.HTTPError as err:
        print(f"SKIP/WARN Fuseki not reachable at {url}: {err}")


if __name__ == "__main__":
    check_imports()
    check_neo4j()
    check_fuseki()
```

---

## Common Mistakes

1. **Mistake:** Committing `.venv/` or `.env` to Git.
   - **Fix:** Add `.venv/`, `.env`, and `__pycache__/` to `.gitignore` immediately.
2. **Mistake:** Installing `neo4j-driver` alongside `neo4j`.
   - **Fix:** Uninstall `neo4j-driver` if present; keep only `neo4j`.

---

## Practice Exercises

### Easy: Verify `pyshacl` CLI
Run `python -c "import pyshacl; print(pyshacl.__version__)"` and confirm `0.40.2+`.

<details>
<summary>Show Solution</summary>

`pip show pyshacl` prints the exact installed version and dependencies (`rdflib`).

</details>

### Medium: Create `.gitignore`
Write a `.gitignore` covering `.venv/`, `.env`, `data/*.jsonl`, and `__pycache__/`.

<details>
<summary>Show Solution</summary>

```gitignore
.venv/
.env
__pycache__/
*.pyc
data/*.jsonl
```

</details>

### Challenging: CLI Flags for `health_check.py`
Add `--strict` to `src/health_check.py` so it exits with code `1` if either Neo4j or Fuseki is unreachable (useful for CI).

<details>
<summary>Show Solution</summary>

Use `argparse` (`--strict`) and `sys.exit(1)` inside the `except` blocks when `args.strict` is `True`.

</details>

---

## Quiz

1. Which library validates RDF graphs against SHACL shapes in Python?
   - A) `pyshacl`
   - B) `py2neo`
   - C) `pytest`
   - D) `python-dotenv`
2. Why pin version bounds like `neo4j>=6.0,<7.0` in `requirements.txt`?
   - A) Prevents breaking major-version surprises while allowing safe patch updates
   - B) Disables `pip`
   - C) Encrypts `.py` files
   - D) Required by Cypher
3. Which file should **never** be committed to Git?
   - A) `requirements.txt`
   - B) `.env` (database credentials)
   - C) `ontologies/00-smoke-test.ttl`
   - D) `src/health_check.py`
4. Why is `networkx` included in `requirements.txt`?
   - A) Pure-Python graph analytics fallback for Neo4j Aura Free learners without GDS
   - B) To replace SQL
   - C) To parse Turtle
   - D) To launch Protégé
5. Which library handles HTTP calls to OpenAlex and Fuseki?
   - A) `httpx`
   - B) `pyshacl`
   - C) `turtle`
   - D) `csv`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **B** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `requirements.txt`, `.gitignore`, and `src/health_check.py`.

---

## Summary
1. Pin all dependencies in `requirements.txt` inside `.venv`.
2. Never commit `.env` or `.venv/`.
3. `src/health_check.py` verifies `neo4j`, `rdflib`, `pyshacl`, `httpx`, and `networkx` in one command.

---

## Glossary
- **Virtual Environment (`.venv`):** An isolated Python runtime directory keeping project packages separate from global system Python.
- **`requirements.txt`:** A manifest listing pinned Python package dependencies for reproducible installation.

---

## Next Lesson
In [Lesson 0.6: Fetching and Inspecting the Guided Project Dataset](../06-load-guided-project-dataset/README.md), you will download a reproducible OpenAlex slice (`CC0 1.0`) into `data/openalex_slice.jsonl`.

---

## Further Reading
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j
- [RDFLib Documentation](https://rdflib.readthedocs.io/) — RDFLib
- [PySHACL Repository](https://github.com/RDFLib/pyshacl) — RDFLib / PySHACL

---

## BIBLE UPDATE
- **Lesson:** `0.5 — Configuring Python & Dependencies` — Pinned `requirements.txt` and created `src/health_check.py`.
- **New Glossary Entries:** `Virtual Environment (.venv)`, `requirements.txt`.
- **Project Schema & State:** `requirements.txt` and `src/health_check.py` added.
- **Technical Decisions:** Include `networkx` as pure-Python GDS fallback for Aura Free learners.
- **Verification Items:** None.
