# 7.4 · Production SHACL Validation in Python with `pyshacl`

> **Time:** ~45 minutes | **Level:** Intermediate | **Prerequisites:** [Lesson 7.3](../03-shacl-fundamentals-shapes-and-constraints/README.md)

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

## Next Lesson
In [Lesson 7.5: Advanced SHACL (`sh:sparql`, Closed Shapes & Property Paths)](../05-shacl-sparql-constraints-and-advanced-rules/README.md), we tackle cross-field business rules (`endYear >= startYear`), closed shapes (`sh:closed true`), and logical combinations (`sh:or`, `sh:xone`).

## Further Reading
- [pySHACL Repository & Docs](https://github.com/RDFLib/pySHACL)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
