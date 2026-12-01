# Lesson 7.4: Production SHACL Validation in Python with `pyshacl`

> **Time:** ~40 minutes | **Level:** Intermediate | **Prerequisites:** Lesson 7.3

Printing `results_text` to the terminal is great during development—but in a real backend or data pipeline, you need **structured error handling**:
- Reject or **quarantine** invalid records into a `dead_letter.ttl` file instead of poisoning your production triple store.
- Include your **OWL ontology** (`ont_graph`) and **inference** (`inference="rdfs"` or `"owlrl"`) so subclass targets (`:JournalArticle -> :Work`) and inverse properties are validated accurately.
- Parse `results_graph` programmatically to return clean JSON errors or fail a GitHub Actions CI check!

---

## 1. The Production Validation Pipeline

```mermaid
flowchart LR
    RAW["Incoming RDF Batch (ABox)"] --> PY["pyshacl.validate(data_graph, shacl_graph, ont_graph, inference='owlrl')"]
    PY -->|"conforms == True"| LOAD["Load into Fuseki / Prod KG"]
    PY -->|"conforms == False"| PARSE["Parse results_graph (Focus Node, Path, Message)"]
    PARSE --> QUAR["Quarantine Bad Nodes / Fail CI"]
```

### Why `ont_graph` + `inference` Matter (A Real-World Production Incident)
- **Old Way (Validating `data_graph` alone):** A team writes `:WorkShape` (`sh:targetClass :Work`) and runs `validate(data_graph, shacl_graph=shapes_graph)`. When an ETL job inserts `oa:art_1 a :JournalArticle` with a missing `:title`, `pyshacl` returns **`conforms = True`**! Why? Because `data_graph` (the ABox) doesn't contain `:JournalArticle rdfs:subClassOf :Work`—that rule lives in `ontologies/openalex-ontology.ttl` (the TBox)!
- **New Way (`ont_graph` + `inference="rdfs"`):** Passing `ont_graph=ontology_graph` and `inference="rdfs"` (or `"owlrl"`) tells `pyshacl 0.40.2` to **expand subclass and OWL 2 RL inferences in memory** before running every SHACL shape—catching every `:JournalArticle`, `:FundedWork`, and `:authoredBy` violation automatically!

> [!WARNING]
> **Performance Tip on `inference="owlrl"`:** Running `owlrl` on 100,000+ triples inside `pyshacl` can be slow. Use `inference="rdfs"` for fast subclass/domain/range checks, or materialize OWL inferences once upstream before calling `pyshacl` with `inference="none"`.

---

## 2. Full Python Validator Script (`pyshacl 0.40.2`)

Here is a reusable production validator that parses `results_graph` into structured Python dictionaries:

```python
from rdflib import Graph, Namespace
from rdflib.namespace import SH
from pyshacl import validate

def validate_kg(
    data_graph: Graph,
    shacl_graph: Graph,
    ont_graph: Graph | None = None,
    inference: str = "rdfs",
) -> tuple[bool, list[dict[str, str]]]:
    conforms, results_graph, _ = validate(
        data_graph,
        shacl_graph=shacl_graph,
        ont_graph=ont_graph,
        inference=inference,
        abort_on_first=False,
        meta_shacl=False,
    )

    violations: list[dict[str, str]] = []
    for result in results_graph.subjects(None, SH.ValidationResult):
        violations.append({
            "severity": str(results_graph.value(result, SH.resultSeverity) or ""),
            "focus_node": str(results_graph.value(result, SH.focusNode) or ""),
            "path": str(results_graph.value(result, SH.resultPath) or ""),
            "value": str(results_graph.value(result, SH.value) or ""),
            "message": str(results_graph.value(result, SH.resultMessage) or ""),
        })
    return conforms, violations

if __name__ == "__main__":
    ont_ttl = """
    @prefix :     <https://kg.example.org/openalex/ontology#> .
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    :JournalArticle rdfs:subClassOf :Work .
    """
    data_ttl = """
    @prefix :   <https://kg.example.org/openalex/ontology#> .
    @prefix oa: <https://kg.example.org/openalex/> .
    oa:art_1 a :JournalArticle .
    """
    shapes_ttl = """
    @prefix :   <https://kg.example.org/openalex/ontology#> .
    @prefix sh: <http://www.w3.org/ns/shacl#> .
    :WorkShape a sh:NodeShape ;
        sh:targetClass :Work ;
        sh:property [ sh:path :title ; sh:minCount 1 ; sh:message "Missing :title" ] .
    """

    ok, errs = validate_kg(
        Graph().parse(data=data_ttl, format="turtle"),
        Graph().parse(data=shapes_ttl, format="turtle"),
        ont_graph=Graph().parse(data=ont_ttl, format="turtle"),
        inference="rdfs",
    )
    print("Conforms:", ok)
    for err in errs:
        print(err)
```

**Output:**
```text
Conforms: False
{'severity': 'http://www.w3.org/ns/shacl#Violation', 'focus_node': 'https://kg.example.org/openalex/art_1', 'path': 'https://kg.example.org/openalex/ontology#title', 'value': '', 'message': 'Missing :title'}
```

Notice how `oa:art_1` (typed only as `:JournalArticle`) was **caught by `:WorkShape`** thanks to `ont_graph` + `inference="rdfs"`!

---

## 3. Common Mistakes & How to Avoid Them

1. **Validating `data_graph` without `ont_graph`:** Subclass targets (`sh:targetClass :Work`) silently miss `:JournalArticle` instances. Always pass `ont_graph`.
2. **Setting `abort_on_first=True` during ETL triage:** Stopping on the very first violation hides the other 49 bad records in the batch. Keep `abort_on_first=False` so you get the full violation report in one pass.
3. **Modifying the original `data_graph` in place with `inplace=True`:** Keep `inplace=False` (default) during validation so inferred triples don't accidentally get serialized back into raw input files unless intended.

---

## 4. Exercises

### Exercise 1: Filter Only Hard Violations
Modify the loop in `validate_kg()` so `conforms_strict` ignores `sh:Warning` and `sh:Info` and only counts `SH.Violation`.

<details>
<summary>Show Solution</summary>

```python
hard_errors = [v for v in violations if v["severity"] == str(SH.Violation)]
```

</details>

### Exercise 2: Quarantine Bad Focus Nodes
Given `violations` from `validate_kg()`, write 3 lines of Python to collect the unique set of failing `focus_node` IRIs so they can be routed to a dead-letter file.

<details>
<summary>Show Solution</summary>

```python
bad_nodes = {v["focus_node"] for v in violations if v["focus_node"]}
print("Quarantine nodes:", bad_nodes)
```

</details>

### Exercise 3: CI Exit Code Gate
How do you make `validate_kg()` fail a GitHub Actions workflow step if `ok` is `False`?

<details>
<summary>Show Solution</summary>

```python
import sys
if not ok:
    sys.exit(1)
```

</details>

---

## Summary
- **`pyshacl.validate()`** returns `(conforms, results_graph, results_text)`.
- Passing **`ont_graph`** + **`inference="rdfs"`** ensures subclass hierarchies are respected during SHACL validation.
- Querying `SH.ValidationResult` on `results_graph` gives structured JSON-ready error records for ETL quarantine or CI gates.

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
