# 0.5 · Configuring Python, Virtual Environments, and Project Dependencies

<!-- hero: hld -->
**Track 00: Environment Setup · Lesson 5 of 7** · Prerequisites: [Lesson 0.2: Neo4j Setup](../02-install-and-configure-neo4j/README.md), [Lesson 0.4: Fuseki Setup](../04-setup-sparql-triple-store/README.md)

> [!sixty]
> 1. **Pin major/minor bounds in `requirements.txt`.** Knowledge Graph stacks span binary Bolt drivers, Turtle parsers, and SHACL validators—bounds like `neo4j>=6.0,<7.0` prevent breaking upgrades while allowing safe patches.
> 2. **Isolate everything in `.venv`.** Never install course packages globally; keep `.venv/`, `.env`, and `__pycache__/` in `.gitignore`.
> 3. **Know the 6 core libraries.** `neo4j` (Bolt), `rdflib` (RDF/Turtle), `pyshacl` (SHACL validation), `httpx` (OpenAlex & Fuseki HTTP), `python-dotenv` (secrets), and `networkx` (Aura Free analytics fallback).
> 4. **Verify imports and live endpoints in one script.** `src/health_check.py` checks package imports, Bolt connectivity, and Fuseki SPARQL `ASK` in one pass.
> 5. **Avoid `neo4j-driver` and `py2neo`.** Always keep only the official `neo4j` (`6.x`) package installed.

Have you ever cloned a tutorial repository, run `python main.py`, and immediately hit `ImportError` or a breaking API change because the author forgot to pin their library versions? Knowledge Graph tooling spans binary Bolt drivers, XML/Turtle parsers, and SHACL validators—so **reproducible dependency pinning** is essential from day one.

In this lesson, you will lock down `requirements.txt` with our verified course versions and write a single health-check script that tests Neo4j, RDFLib, PySHACL, and Fuseki together.

---

## Roadmap

After this lesson, you will be able to:
- Set up a reproducible Python `.venv` with pinned `neo4j`, `rdflib`, `pyshacl`, `httpx`, `python-dotenv`, and `networkx`.
- Protect secrets and local artifacts with `.gitignore`.
- Run a unified `src/health_check.py` verifying package imports, Neo4j Bolt connectivity, and Fuseki SPARQL readiness.

> [!key]
> Pinning bounded versions in `requirements.txt` inside an isolated `.venv`—paired with a single `health_check.py`—keeps both the Neo4j LPG and W3C RDF/SHACL stacks reproducible across machines and CI.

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

> [!model]
> **Bounded Pinning (`>=X.Y,<Z.0`):** Locking `neo4j>=6.0,<7.0` and `rdflib>=7.6.0,<8.0` follows Semantic Versioning: you automatically receive bug fixes and security patches while blocking breaking major-version API changes.

> [!pitfall]
> **Leaking `.env` or Mixing `neo4j-driver`:** Forgetting `.gitignore` exposes database passwords in Git history, and having both `neo4j` and legacy `neo4j-driver` installed in the same `.venv` causes import shadowing and broken Bolt handshakes.

```mermaid
flowchart TD
  VENV["Python 3.12+ (.venv)"] --> NEO["neo4j 6.x<br/>(Bolt)"]
  VENV --> RDF["rdflib 7.6.0<br/>+ pyshacl 0.40.2"]
  VENV --> HTTP["httpx +<br/>python-dotenv"]
  NEO --> DB1["Neo4j"]
  RDF --> DB2["RDF / SHACL"]
  HTTP --> DB3["OpenAlex & Fuseki"]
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

## Practice Labs & Active Recall

### Unified Health-Check Execution Flow

```mermaid
sequenceDiagram
  participant CLI as python src/health_check.py
  participant Env as .env + .venv
  participant Neo as Neo4j (Bolt 7687)
  participant Fus as Fuseki (HTTP 3030)
  CLI->>Env: load_dotenv() + importlib checks
  CLI->>Neo: verify_connectivity()
  Neo-->>CLI: OK / AuthError
  CLI->>Fus: POST ASK { ?s ?p ?o }
  Fus-->>CLI: 200 OK / ConnectionError
```

*Caption: `health_check.py` validates local `.venv` packages, `.env` secrets, Neo4j Bolt connectivity, and Fuseki SPARQL availability in one pass.*

### In-Page Guided Labs

> [!exercise] Lab 1: Verify Bounded `requirements.txt` & Detect Driver Conflicts
> **Goal:** Confirm that your `.venv` has only the official `neo4j` 6.x driver (never legacy `neo4j-driver`) and all 6 pinned libraries satisfy their bounds.
>
> **Input:** Run `pip list` and a Python version-check snippet inside `.venv`.
>
> **Expected Output:**
> ```text
> neo4j 6.x.x (OK)
> rdflib 7.6.x (OK)
> pyshacl 0.40.x (OK)
> No legacy neo4j-driver conflict detected.
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Check installed distributions with `importlib.metadata`:
>    ```python
>    import importlib.metadata as meta
>
>    for pkg in ("neo4j", "rdflib", "pyshacl", "httpx", "python-dotenv", "networkx"):
>        print(pkg, meta.version(pkg))
>
>    try:
>        v = meta.version("neo4j-driver")
>        raise RuntimeError(f"Conflict! Uninstall legacy neo4j-driver ({v})")
>    except meta.PackageNotFoundError:
>        print("No legacy neo4j-driver conflict detected.")
>    ```
> 2. **Why it works:** Both `neo4j` and `neo4j-driver` install into the same `neo4j` import namespace; `importlib.metadata` detects the conflicting distribution name even when `import neo4j` appears to succeed.
>
> </details>

> [!exercise] Lab 2: Add `--strict` CI Mode to `health_check.py`
> **Goal:** Make `health_check.py` exit with status code `1` when any required service is unreachable in CI, while staying non-fatal in local dev.
>
> **Input:** `python src/health_check.py --strict` with Fuseki stopped.
>
> **Expected Output:**
> ```text
> SKIP/WARN Fuseki not reachable at http://localhost:3030/kg/sparql: ...
> Exit code: 1
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Parse `--strict` with `argparse` and track a `failures: list[str]` list:
>    ```python
>    import argparse
>    import sys
>
>    parser = argparse.ArgumentParser()
>    parser.add_argument("--strict", action="store_true")
>    args = parser.parse_args()
>
>    failures = []
>    # Append to failures inside check_neo4j() / check_fuseki() on error
>    if args.strict and failures:
>        sys.exit(1)
>    ```
> 2. **Why it works:** Local learners who choose Neo4j-only or Aura-only can run `health_check.py` without `--strict`, while CI pipelines pass `--strict` to fail fast on broken containers.
>
> </details>

### Spot the Bug Challenge

Identify the **two** security/reproducibility bugs in this setup script:

```python
# setup_check.py
import os
from neo4j import GraphDatabase

# Forgot load_dotenv()
URI = os.getenv("NEO4J_URI", "bolt://localhost:7687")
PASS = os.getenv("NEO4J_PASSWORD", "kgcoursepassword")

with GraphDatabase.driver(URI, auth=("neo4j", PASS)) as d:
    d.verify_connectivity()
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (Missing `load_dotenv()`):** Without calling `load_dotenv()`, `.env` values are never loaded into `os.environ`—so the script silently falls back to defaults even when `.env` points to Aura Free.
2. **Bug 2 (Hardcoded fallback password):** Providing `"kgcoursepassword"` as a default masks missing `.env` configuration and encourages default credentials in source control.
3. **Fix:** Call `load_dotenv()` at startup and use `os.environ["NEO4J_PASSWORD"]` (fail loudly if unset).

</details>

### What Breaks at 10x Scale? & Trace

Suppose your team grows from **1 developer** to **10+ developers + CI runners** without bounded `requirements.txt` or `.gitignore`:

1. **Unpinned Major-Version Drift:** `pip install neo4j rdflib` without `<7.0` / `<8.0` pulls a future breaking major release on one developer's laptop or CI runner, breaking `driver.execute_query()` or `pyshacl` APIs while working on yours.
2. **Leaked `.env` in Git History:** One `git add -A` without `.env` in `.gitignore` pushes Aura credentials to a shared repo, requiring immediate password rotation and `git filter-repo` cleanup.
3. **Trace:** `Unpinned requirements.txt + Missing .gitignore -> CI Pulls Breaking Major Version + .env Committed -> Broken Builds + Rotated Secrets`.

### When to Use vs. When NOT to Use `requirements.txt` + `.venv`

| Scenario | Use `.venv` + Bounded `requirements.txt`? | Better Alternative / Anti-Pattern |
| :--- | :--- | :--- |
| Course & multi-service KG projects (`neo4j`, `rdflib`, `pyshacl`) | **Yes** — isolates C-extensions and pins major bounds | **Anti-pattern:** `pip install` into system/global Python |
| Multi-platform production builds needing exact transitive hashes | **Use lockfile** (`uv.lock` / `poetry.lock` / `pip-compile`) | `requirements.txt` alone only pins top-level bounds |
| Installing `neo4j-driver` alongside `neo4j` | **Never** — causes namespace collision | Keep only `neo4j>=6.0,<7.0` |

### Explain Out Loud in 60s (Active Recall)

1. **Why do we write `neo4j>=6.0,<7.0` instead of `neo4j` or `neo4j==6.0.0`?**
   <details>
   <summary>Model Answer</summary>

   Unpinned `neo4j` risks pulling a breaking `7.0` release later, while exact `==6.0.0` blocks bug fixes and security patches. Bounded Semantic Versioning (`>=6.0,<7.0`) accepts safe minor/patch updates while blocking breaking major changes.
   </details>

2. **Why is `networkx` in `requirements.txt` if we already have Neo4j?**
   <details>
   <summary>Model Answer</summary>

   Neo4j Aura Free includes APOC Core but excludes the Graph Data Science (GDS) plugin. `networkx` lets Aura Free learners run PageRank, Louvain/greedy modularity, and centrality algorithms locally in Python on exported subgraphs.
   </details>

3. **What happens if both `neo4j` and `neo4j-driver` are installed in the same `.venv`?**
   <details>
   <summary>Model Answer</summary>

   Both packages write to the `neo4j` import namespace, causing import shadowing and unpredictable driver behavior. Only the official `neo4j` package (`6.x`) should be installed.
   </details>

---

## Interview questions

> [!interview]
> **Why pin upper bounds like `neo4j>=6.0,<7.0` in `requirements.txt` instead of unpinned package names?**  
> Unpinned installs can silently pull a breaking major version months later in CI or on a teammate's laptop. Bounding `<7.0` blocks breaking major-version changes while still allowing safe minor/patch fixes.

> [!interview]
> **Why does this course include `networkx` alongside `neo4j` and `rdflib`?**  
> Neo4j Aura Free does not include the Graph Data Science (GDS) plugin. `networkx` provides a pure-Python fallback so every learner can still run PageRank, Louvain, and centrality algorithms locally.

> [!interview]
> **How do you make a Python health-check script useful for CI/CD pipelines?**  
> Support a `--strict` CLI flag (via `argparse`) that returns a non-zero exit code (`sys.exit(1)`) when required imports or live endpoints fail, while allowing graceful `SKIP` warnings in local dev.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Python & Dependencies Quiz](/practice/quizzes/kg-configure-python-and-dependencies/).

<details>
<summary><strong>1. Which library validates RDF graphs against SHACL shapes in Python?</strong></summary>

`pyshacl` (`>=0.40.2,<1.0`).
</details>

<details>
<summary><strong>2. Why pin version bounds like <code>neo4j>=6.0,&lt;7.0</code> in <code>requirements.txt</code>?</strong></summary>

It prevents breaking major-version surprises while still allowing safe minor and patch updates.
</details>

<details>
<summary><strong>3. Which file should never be committed to Git?</strong></summary>

`.env` (which stores database credentials), along with `.venv/` and `__pycache__/`.
</details>

<details>
<summary><strong>4. Why is <code>networkx</code> included in <code>requirements.txt</code>?</strong></summary>

It serves as a pure-Python graph analytics fallback for Neo4j Aura Free learners who do not have access to the GDS plugin.
</details>

<details>
<summary><strong>5. Which library handles HTTP calls to OpenAlex and Fuseki?</strong></summary>

`httpx` (`>=0.27,<1.0`).
</details>

---

> [!cheatsheet] Python & Dependencies — Master Cheat Sheet
> ### 1. Pinned Stack (`requirements.txt`)
> - `neo4j>=6.0,<7.0` (Bolt) · `rdflib>=7.6.0,<8.0` (RDF) · `pyshacl>=0.40.2,<1.0` (SHACL)
> - `httpx>=0.27,<1.0` (HTTP) · `python-dotenv>=1.0,<2.0` (`.env`) · `networkx>=3.3,<4.0` (analytics fallback)
>
> ### 2. Hygiene & Health Check
> - **`.gitignore`:** `.venv/`, `.env`, `__pycache__/`, `*.pyc`, `data/*.jsonl`
> - **Health check:** `python src/health_check.py` (imports + Bolt + Fuseki `ASK`)
>
> ### 3. Setup Checklist
> - [ ] `.venv` active and `pip install -r requirements.txt` succeeded
> - [ ] `.gitignore` created before any `git add`
> - [ ] `python src/health_check.py` reports `OK` for all 5 core packages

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
