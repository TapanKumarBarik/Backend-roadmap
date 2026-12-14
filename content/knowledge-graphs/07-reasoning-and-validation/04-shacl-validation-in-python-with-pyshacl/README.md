# 7.4 · Production SHACL Validation in Python with `pyshacl`

<!-- hero: hld -->
**Track 07: Reasoning and Validation · Lesson 4 of 7** · Prerequisites: [Lesson 7.3](../03-shacl-fundamentals-shapes-and-constraints/README.md) · ~45 minutes · Intermediate

> [!sixty]
> 1. **Always pass `ont_graph` + `inference="rdfs"` to `pyshacl.validate()`.** Without it, `sh:targetClass :Work` silently skips `:JournalArticle` instances in incoming ETL batches.
> 2. **Avoid `inference="owlrl"` on hot API paths.** Use `"rdfs"` (~150 ms on 10k triples) for live validation, or materialize OWL 2 RL upstream during ETL and validate with `inference="none"`.
> 3. **Parse `results_graph` (`SH.ValidationResult`) instead of just `results_text`.** Separate `SH.Violation` (hard fail) from `SH.Warning` (curation log) and build structured JSON errors for CI or APIs.
> 4. **Quarantine bad `focusNode`s into `dead_letter.ttl`.** Use `split_valid_and_quarantine()` so 1 corrupt paper never blocks 499 valid papers from loading into Fuseki.
> 5. **Run `meta_shacl=True` in CI when shapes change.** Keep `abort_on_first=False` and `inplace=False` in ETL so all errors are collected without mutating raw input graphs.

## Roadmap

Printing `results_text` to stdout works for a toy script, not for a 500,000-triple ETL pipeline. You need subclass-aware validation, structured error extraction, and dead-letter quarantine.

After this lesson you will be able to:
- Pass `ont_graph` and choose the right `inference` mode (`"none"`, `"rdfs"`, `"owlrl"`) in `pyshacl 0.40.2`.
- Parse `SH.ValidationResult` nodes from `results_graph` into structured `violations` and `warnings` lists.
- Route failing `focusNode` triples into a dead-letter graph (`split_valid_and_quarantine()`) without dropping valid records.
- Guard SHACL shape PRs in CI using `meta_shacl=True` and `abort_on_first=False`.

> [!key]
> Production `pyshacl` validation passes `ont_graph` with `inference="rdfs"`, parses `SH.ValidationResult` into structured violations and warnings, and quarantines failing `focusNode`s to `dead_letter.ttl` so clean data keeps flowing.

---

## 1. The Silent Subclass Bug (Why Naive `pyshacl` Calls Fail in Production)

Printing `results_text` to a terminal works for a 10-line toy example. In production, two things immediately go wrong when teams call `pyshacl.validate(data_graph, shacl_graph=shapes_graph)` naively:

1. **The Silent Subclass Bypass:** Your shapes file targets `sh:targetClass :Work`, but your incoming ETL batch types papers as `:JournalArticle` (a subclass of `:Work` declared in `ontologies/openalex-ontology.ttl`, *not* repeated in the data batch). Without `ont_graph` + `inference="rdfs"`, **`pyshacl` silently skips every `:JournalArticle`** and returns `conforms = True` on corrupt data!
2. **All-or-Nothing Batch Failure:** If 1 out of 500 papers has a bad DOI and you only check `conforms == False`, you either drop all 499 valid papers or crash the nightly cron job. You need **structured error parsing** from `results_graph` to quarantine *only* the failing `focusNode`s into `dead_letter.ttl` and return clean JSON errors to your API or CI pipeline.

---

## 2. The Production Validation Architecture

```mermaid
flowchart TD
    RAW["Incoming RDF Batch (ABox)"] --> PY["pyshacl.validate(<br/>data_graph, shacl_graph,<br/>ont_graph, inference='rdfs')"]
    PY -->|"conforms == True"| LOAD["Load into Fuseki / Prod KG"]
    PY -->|"conforms == False"| PARSE["Parse results_graph<br/>(SH.ValidationResult)"]
    PARSE -->|"Clean nodes"| LOAD
    PARSE -->|"Bad focusNodes"| SPLIT["Quarantine Bad Nodes<br/>-> dead_letter.ttl"]
```

### Choosing the Right `inference` Mode in `pyshacl`

| `inference` Setting | What Runs Before Validation | Speed on 10k Triples | When to Use |
| :--- | :--- | :--- | :--- |
| **`"none"`** | No inference | Fastest (~50ms) | When inferences were already materialized upstream |
| **`"rdfs"`** | `rdfs:subClassOf`, `subPropertyOf`, `domain`, `range` | Fast (~150ms) | **Production default** when passing `ont_graph` |
| **`"owlrl"`** | Full OWL 2 RL rules (`inverseOf`, `Symmetric`, `sameAs`) | Slower (seconds) | Small/medium CI batches needing OWL rule expansion |

> [!WARNING]
> **Performance Trap:** Never run `inference="owlrl"` inside `pyshacl` on 100,000+ triples per API request. Use `inference="rdfs"` for fast subclass/domain checks, or materialize OWL 2 RL triples once during ETL and validate with `inference="none"`.

> [!model]
> Think of `split_valid_and_quarantine()` like an **airport baggage sorter**: `pyshacl` scans every bag (`focusNode`), sends clean bags down the main belt to Fuseki, and diverts any bag with a `SH.Violation` onto the `dead_letter.ttl` inspection spur without halting the whole flight.

> [!pitfall]
> **Dangling References After Quarantine:** If `oa:art_bad` is routed to `dead_letter.ttl` while `oa:authorship_1` (which points `:forWork oa:art_bad`) stays in `clean_g`, you create a dangling reference. Always cascade quarantine to nodes whose object `o in bad_nodes` or run a second-pass check.

---

## 3. Full Production Validator + Quarantine Splitter (`pyshacl 0.40.2`)

Here is a complete, production-ready Python module that:
1. Validates with `ont_graph` + `inference="rdfs"`,
2. Separates hard `SH.Violation` errors from `SH.Warning` items,
3. Returns structured dictionaries ready for JSON APIs or GitHub Actions CI, and
4. Splits clean triples from quarantined `focusNode`s so 1 bad paper never blocks 499 good ones!

```python
from rdflib import Graph, URIRef
from rdflib.namespace import SH
from pyshacl import validate


def validate_kg(
    data_graph: Graph,
    shacl_graph: Graph,
    ont_graph: Graph | None = None,
    inference: str = "rdfs",
) -> tuple[bool, list[dict[str, str]], list[dict[str, str]]]:
    """Return (conforms_strict, violations, warnings) with structured details."""
    _, results_graph, _ = validate(
        data_graph,
        shacl_graph=shacl_graph,
        ont_graph=ont_graph,
        inference=inference,
        abort_on_first=False,
        meta_shacl=False,
    )

    violations: list[dict[str, str]] = []
    warnings: list[dict[str, str]] = []

    for result in results_graph.subjects(None, SH.ValidationResult):
        entry = {
            "severity": str(results_graph.value(result, SH.resultSeverity) or ""),
            "focus_node": str(results_graph.value(result, SH.focusNode) or ""),
            "path": str(results_graph.value(result, SH.resultPath) or ""),
            "value": str(results_graph.value(result, SH.value) or ""),
            "message": str(results_graph.value(result, SH.resultMessage) or ""),
        }
        if entry["severity"] == str(SH.Warning):
            warnings.append(entry)
        else:
            violations.append(entry)

    return len(violations) == 0, violations, warnings


def split_valid_and_quarantine(
    data_graph: Graph,
    violations: list[dict[str, str]],
) -> tuple[Graph, Graph]:
    """Route triples belonging to failing focus_nodes into a dead-letter graph."""
    bad_nodes = {URIRef(v["focus_node"]) for v in violations if v["focus_node"]}
    clean_g = Graph()
    dead_g = Graph()
    for s, p, o in data_graph:
        if s in bad_nodes:
            dead_g.add((s, p, o))
        else:
            clean_g.add((s, p, o))
    return clean_g, dead_g


if __name__ == "__main__":
    ont_ttl = """
    @prefix :     <https://kg.example.org/openalex/ontology#> .
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    :JournalArticle rdfs:subClassOf :Work .
    """
    data_ttl = """
    @prefix :   <https://kg.example.org/openalex/ontology#> .
    @prefix oa: <https://kg.example.org/openalex/> .
    oa:art_good a :JournalArticle ; :title "Clean Graph Paper" .
    oa:art_bad  a :JournalArticle .   # Missing :title!
    """
    shapes_ttl = """
    @prefix :   <https://kg.example.org/openalex/ontology#> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    :WorkShape a sh:NodeShape ;
        sh:targetClass :Work ;
        sh:property [ sh:path :title ; sh:minCount 1 ; sh:message "Missing :title" ] .
    """

    data_g = Graph().parse(data=data_ttl, format="turtle")
    ok, errs, warns = validate_kg(
        data_g,
        Graph().parse(data=shapes_ttl, format="turtle"),
        ont_graph=Graph().parse(data=ont_ttl, format="turtle"),
        inference="rdfs",
    )
    clean_g, dead_g = split_valid_and_quarantine(data_g, errs)
    print(f"Conforms: {ok} | Violations: {len(errs)} | Clean triples: {len(clean_g)} | Quarantined: {len(dead_g)}")
```

---

## 4. Common Mistakes & Production Anti-Patterns

1. **Validating `data_graph` without `ont_graph`:** Subclass targets (`sh:targetClass :Work`) silently miss `:JournalArticle` instances. Always pass `ont_graph`.
2. **Setting `abort_on_first=True` during ETL triage:** Stopping on the very first violation hides the other 49 bad records in the batch. Keep `abort_on_first=False` so you get the full violation report in one pass.
3. **Mutating `data_graph` with `inplace=True`:** Keep `inplace=False` (default) during validation so inferred triples don't leak back into raw input files unless intended.
4. **Ignoring `meta_shacl=True` in CI:** When someone edits `shapes/openalex-shapes.ttl` in a PR, run `validate(..., meta_shacl=True)` in CI to verify the SHACL shapes file itself is valid!

---

## 5. Practice Exercises

### Easy: CI Exit Gate
How do you make a GitHub Actions step fail if `validate_kg()` returns `ok == False`?

<details>
<summary>Show Solution</summary>

```python
import sys
if not ok:
    for e in errs:
        print(f"ERROR [{e['focus_node']}] {e['path']}: {e['message']}")
    sys.exit(1)
```

</details>

### Medium: Handle `sh:Warning` Without Blocking Loads
In `validate_kg()`, why did we separate `warnings` from `violations` instead of failing on `conforms`?

<details>
<summary>Show Solution</summary>

`sh:Warning` items are meant for human curation/monitoring (e.g., missing optional DOIs on preprints), whereas `sh:Violation` items are structural contract breaks that must be quarantined.

</details>

### Hard: Cascading Quarantine for `:Authorship`
If `oa:art_bad` is quarantined by `split_valid_and_quarantine()`, what happens to an `oa:authorship_1` node whose `:forWork` points to `oa:art_bad`? How would you handle that?

<details>
<summary>Show Solution</summary>

If `oa:art_bad` is removed from `clean_g` while `oa:authorship_1` stays, `oa:authorship_1` now points to a dangling `:forWork` IRI! Extend `split_valid_and_quarantine()` to also quarantine any node whose object `o in bad_nodes` (or validate in a second pass).

</details>

### Architecture: 2-Minute Interview Answer
*"How do you validate 500,000 incoming RDF records with SHACL without running out of RAM or blocking clean data?"*

<details>
<summary>Show Solution</summary>

Stream records in small batches (500–1,000 entities), pass the shared `ont_graph` with `inference="rdfs"` (or pre-materialized inferences with `inference="none"`), parse `SH.ValidationResult` focus nodes to quarantine failing subgraphs to a dead-letter store, and load clean batches atomically into Named Graphs.

</details>

---

## Summary
- **`pyshacl.validate()`** returns `(conforms, results_graph, results_text)`.
- Always pass **`ont_graph`** + **`inference="rdfs"`** so subclass hierarchies (`:JournalArticle -> :Work`) are respected.
- Query `SH.ValidationResult` on `results_graph` to power structured JSON errors, CI gates, and per-node dead-letter quarantine.

## Glossary
- **`pyshacl`:** Python SHACL validator library built on `rdflib` (`0.40.2` in this course).
- **`ont_graph`:** An optional ontology graph passed to `pyshacl` so subclass/property inferences can be applied before validation.
- **`results_graph`:** The RDF graph returned by `pyshacl` containing structured `sh:ValidationResult` nodes.

---

## Interview questions

> [!interview]
> **Why does `pyshacl.validate(data_graph, shacl_graph=shapes_graph)` silently miss `:JournalArticle` instances when `:WorkShape` targets `:Work`?**  
> Incoming ETL batches usually only contain ABox instance triples (`oa:art_1 a :JournalArticle`), not the TBox axiom `:JournalArticle rdfs:subClassOf :Work` from `ontologies/openalex-ontology.ttl`. Without passing `ont_graph=onto_graph` and `inference="rdfs"`, `pyshacl` never infers `oa:art_1 a :Work` and skips `:WorkShape`.

> [!interview]
> **How do you prevent one corrupt record from blocking an entire 500-record ETL batch?**  
> Keep `abort_on_first=False` in `pyshacl.validate()`, iterate over `results_graph.subjects(None, SH.ValidationResult)` to separate `SH.Violation`s from `SH.Warning`s, and route triples belonging to failing `SH.focusNode`s into `dead_letter.ttl` (including cascading links pointing to those nodes) while loading the clean subgraph.

> [!interview]
> **When should you use `inference="none"`, `"rdfs"`, or `"owlrl"` in `pyshacl`?**  
> Use `"rdfs"` (~150 ms on 10k triples) as the production default when passing `ont_graph` so subclass/domain/range hierarchies are respected. Use `"none"` (~50 ms) when inferences were already materialized upstream in ETL. Reserve `"owlrl"` for small/medium CI batches, never hot API endpoints on 100k+ triples.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Production `pyshacl` Quiz](/practice/quizzes/kg-shacl-pyshacl/).

<details>
<summary><strong>1. What three values does `pyshacl.validate()` return?</strong></summary>

A tuple `(conforms, results_graph, results_text)`: a boolean, an `rdflib.Graph` of `sh:ValidationResult`s, and a human-readable report string.
</details>

<details>
<summary><strong>2. Why should `abort_on_first` stay `False` in ETL validation?</strong></summary>

Setting `abort_on_first=True` stops on the very first violation, hiding all remaining broken records in the batch and preventing complete quarantine in one pass.
</details>

<details>
<summary><strong>3. What does `meta_shacl=True` check when validating in CI?</strong></summary>

It validates the SHACL shapes graph itself against the W3C meta-SHACL specification so malformed shapes are caught on PRs.
</details>

<details>
<summary><strong>4. Why should `inplace` stay `False` during validation?</strong></summary>

`inplace=False` prevents RDFS/OWL inferred triples created during validation from mutating your raw input `data_graph`.
</details>

<details>
<summary><strong>5. How does `validate_kg()` distinguish hard failures from curation alerts?</strong></summary>

It inspects `SH.resultSeverity` on each `SH.ValidationResult`: `SH.Warning` entries go to `warnings`, while `SH.Violation` entries go to `violations` and determine `len(violations) == 0`.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Production SHACL with `pyshacl` — Master Cheat Sheet
> ### 1. `pyshacl.validate()` Production Flags
> - **`ont_graph=onto` + `inference="rdfs"`:** Enforces subclass targets (`:JournalArticle` → `:Work`).
> - **`abort_on_first=False`:** Collects all violations in one pass for full quarantine.
> - **`inplace=False`:** Keeps raw `data_graph` unmutated.
> - **`meta_shacl=True` (CI):** Validates `shapes/openalex-shapes.ttl` itself on PRs.
>
> ### 2. Inference Speed Trade-offs (10k Triples)
> - **`"none"` (~50 ms):** Pre-materialized upstream.
> - **`"rdfs"` (~150 ms):** Production default with `ont_graph`.
> - **`"owlrl"` (seconds):** Small/medium CI batches only.
>
> ### 3. ETL Quarantine Checklist
> - [ ] Pass `ont_graph` + `inference="rdfs"` whenever shapes target superclasses
> - [ ] Parse `SH.ValidationResult` to separate `SH.Violation` from `SH.Warning`
> - [ ] Quarantine failing `focusNode`s (and dangling references) to `dead_letter.ttl`

---

---

## Practice Labs & Active Recall

### Guided Lab 1: Catch Subclass Violations with `ont_graph` + `inference="rdfs"`
> [!exercise]
> **Goal:** Reproduce the silent subclass bypass when `ont_graph` is omitted, then fix it by passing `ont_graph` and `inference="rdfs"` to `validate_kg()`.
>
> **Input (Turtle):**
> ```turtle
> # ont_ttl:  :JournalArticle rdfs:subClassOf :Work .
> # data_ttl: oa:art_99 a :JournalArticle .   # missing :title!
> # shapes:   :WorkShape sh:targetClass :Work ; sh:property [ sh:path :title ; sh:minCount 1 ] .
> ```
>
> **Expected Output:**
> - Without `ont_graph`: `Conforms: True` (silent bypass!).
> - With `ont_graph` + `inference="rdfs"`: `Conforms: False`, `Violations: 1`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> ok_naive, _, _ = validate(data_g, shacl_graph=shapes_g)
> print("Naive:", ok_naive)  # True (BUG!)
>
> ok_fixed, errs, _ = validate_kg(data_g, shapes_g, ont_graph=ont_g, inference="rdfs")
> print("With ont_graph:", ok_fixed, len(errs))  # False, 1
> ```
>
> **Why it works:** Passing `ont_graph` with `inference="rdfs"` expands `oa:art_99 a :JournalArticle` to `oa:art_99 a :Work` before SHACL evaluates `sh:targetClass :Work`.
>
> </details>

### Guided Lab 2: Cascade Quarantine to Prevent Dangling `:Authorship` Links
> [!exercise]
> **Goal:** Extend `split_valid_and_quarantine()` so that if `oa:art_bad` is quarantined, any `oa:authorship_1` triple pointing `:forWork oa:art_bad` is *also* quarantined instead of leaving a dangling reference in `clean_g`.
>
> **Input:** `data_g` with `oa:art_bad` (quarantined) and `oa:authorship_1 :forWork oa:art_bad`.
>
> **Expected Output:**
> - `clean_g` has 0 triples referencing `oa:art_bad`.
> - `dead_g` contains both `oa:art_bad` and `oa:authorship_1`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> from rdflib import Graph, URIRef
>
> def split_cascading(data_graph: Graph, violations: list[dict[str, str]]) -> tuple[Graph, Graph]:
>     bad_nodes = {URIRef(v["focus_node"]) for v in violations if v["focus_node"]}
>     # Cascade to subjects that point to a bad_node
>     cascaded = {s for s, _, o in data_graph if o in bad_nodes}
>     all_bad = bad_nodes | cascaded
>     clean_g, dead_g = Graph(), Graph()
>     for s, p, o in data_graph:
>         (dead_g if s in all_bad or o in all_bad else clean_g).add((s, p, o))
>     return clean_g, dead_g
> ```
>
> **Why it works:** Collecting `cascaded` subjects whose object `o in bad_nodes` and routing `s in all_bad or o in all_bad` to `dead_g` guarantees zero dangling `:forWork` or `:contributor` links in `clean_g`.
>
> </details>

### Spot the Bug Challenge
> [!exercise]
> **Scenario:** A CI job runs `pyshacl` on a batch with 50 broken `:Work` nodes, but the Slack alert only ever reports **1** error, and the raw `data_graph` unexpectedly gains `rdfs:subClassOf` inferred triples afterward:
> ```python
> conforms, results_g, _ = validate(
>     data_g,
>     shacl_graph=shapes_g,
>     ont_graph=ont_g,
>     inference="rdfs",
>     abort_on_first=True,
>     inplace=True,
> )
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **`abort_on_first=True` -> `False`:** Stopping on the first violation hides the other 49 broken nodes, preventing full dead-letter quarantine in one pass.
> 2. **`inplace=True` -> `False`:** `inplace=True` mutates `data_g` with RDFS inferred triples, polluting raw input files.
>
> </details>

### What Breaks at 10x Scale? & Trace
- **At 1x (10,000 triples):** `inference="none"` takes ~50 ms; `inference="rdfs"` takes ~150 ms.
- **At 10x–100x (100,000+ triples in `data_graph`):**
  - **`inference="owlrl"`:** Expands full OWL 2 RL rules in Python, taking **tens of seconds** and spiking RAM.
  - **Single-pass 100k-triple `pyshacl`:** Even with `inference="rdfs"`, validating 100k triples in one `rdflib.Graph` takes ~15–30 s; in a synchronous API handler, that causes request timeouts.
- **Trace:** `100k triples + inference="owlrl"` -> `Python rule expansion` -> `Multi-second latency & RAM spike` -> `API/CI timeout`.
- **Fix:** Materialize OWL 2 RL upstream during ETL, validate in micro-batches (500–2,000 entities) with `inference="rdfs"` (or `"none"` if pre-materialized), and run `meta_shacl=True` only when `shapes/*.ttl` changes in CI.

```mermaid
flowchart LR
    B100["100k Triples"] -->|"inference='owlrl' in API"| TMO["Multi-Second Timeout"]
    B100 -->|"2k Micro-Batches + inference='rdfs'"| OK["Bounded ~150ms/batch + Dead-Letter Split"]
```

### When to Use vs. When NOT to Use

| Scenario | Recommended `pyshacl` Config | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| Production ETL batch with subclassed types (`:JournalArticle`) | `ont_graph=onto, inference="rdfs", abort_on_first=False, inplace=False` | Calling `validate(data_g, shacl_graph=shapes_g)` without `ont_graph` |
| Hot API endpoint on already-materialized triples | `inference="none"` on small entity payload | Running `inference="owlrl"` on 100k triples per request |
| CI PR check when `shapes/openalex-shapes.ttl` is edited | `meta_shacl=True` | Merging malformed SHACL shapes without meta-SHACL validation |
| Batch with 1 corrupt record out of 500 | `split_valid_and_quarantine()` -> `dead_letter.ttl` | Failing all 499 valid records on `conforms == False` |

### Explain Out Loud in 60s (Active Recall)
1. **Why does omitting `ont_graph` cause `:JournalArticle` instances to bypass `:WorkShape`?**
   <details>
   <summary>Model Answer</summary>
   Incoming ABox batches usually only state `oa:art_1 a :JournalArticle`, while `:JournalArticle rdfs:subClassOf :Work` lives in the TBox ontology. Without `ont_graph` and `inference="rdfs"`, `pyshacl` never infers `oa:art_1 a :Work` and skips `:WorkShape`.
   </details>
2. **How do you quarantine 1 bad paper without dropping 499 valid papers in an ETL batch?**
   <details>
   <summary>Model Answer</summary>
   Set `abort_on_first=False`, parse `SH.ValidationResult` nodes from `results_graph` to collect failing `SH.focusNode` IRIs (plus cascading references), route their triples to `dead_letter.ttl`, and load the clean subgraph into Fuseki.
   </details>
3. **When should you choose `inference="none"`, `"rdfs"`, or `"owlrl"` in `pyshacl`?**
   <details>
   <summary>Model Answer</summary>
   Use `"rdfs"` (~150 ms on 10k triples) as the production default with `ont_graph`, `"none"` (~50 ms) when inferences were already materialized upstream, and reserve `"owlrl"` for small/medium CI batches rather than hot paths.
   </details>

---

## Next Lesson
In [Lesson 7.5: Advanced SHACL (`sh:sparql`, Closed Shapes & Property Paths)](../05-shacl-sparql-constraints-and-advanced-rules/README.md), we tackle cross-field business rules (`endYear >= startYear`), closed shapes (`sh:closed true`), and logical combinations (`sh:or`, `sh:xone`).

## Further Reading
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
