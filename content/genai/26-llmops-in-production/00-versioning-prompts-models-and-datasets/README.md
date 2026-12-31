# Versioning Prompts, Models and Datasets

**Track 26: LLMOps in Production · Lesson 1 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **A prompt alone does not define behavior.** Output depends on the tuple `(prompt_template, output_schema, model_snapshot_id, decoding_params, index_snapshot_id)`.
> 2. **Floating model aliases break reproducibility.** Pin immutable snapshot IDs (e.g., `gpt-4o-mini-2024-07-18`, not `gpt-4o-mini`) so silent upstream weight updates do not alter production answers.
> 3. **Content-addressed manifests make rollbacks deterministic.** Hashing the canonical JSON of the release tuple yields a 12-character fingerprint you can log on every trace.
> 4. **Reproducing a past answer requires inputs + bundle + seed.** Log the release fingerprint, input hash, retrieved chunk IDs, and decoding parameters with every request trace.
> 5. **Changelogs must be human-readable diffs.** Diffing manifest fields alongside example output changes turns opaque prompt tweaks into auditable engineering changes.

> [!key]
> Treat every LLM configuration as an immutable, content-addressed release bundle—versioning the prompt, schema, model snapshot, decoding parameters, and retrieval index together so any production answer can be reproduced or rolled back in seconds.

<!-- play: genai-valid-levels -->

## Why this matters

In traditional software, `git rev-parse HEAD` tells you the exact code that produced a bug. In an LLM application, the same application code can produce completely different answers on Tuesday than it did on Monday because someone edited a system prompt in a web UI, a model provider updated a floating alias like `latest`, or the RAG vector index was re-embedded with a new chunk size.

Without unified versioning across **what to version and where**, **reproducing a past answer** during a customer escalation or compliance audit becomes guesswork, and **change logs people can read** do not exist. You cannot safely gate, canary, or roll back a change if you cannot even name what is currently in production.

---

## How it works

An LLM response is a function of five artifacts, not one:

```mermaid
flowchart LR
    P["Prompt Template + Few-Shot Examples"] --> M["Release Manifest (Canonical JSON)"]
    S["Output JSON Schema"] --> M
    MD["Pinned Model Snapshot ID"] --> M
    DP["Decoding Params (temp, top_p, seed)"] --> M
    IDX["Retrieval Index Snapshot ID"] --> M
    M --> H["SHA-256 Bundle Fingerprint"]
    H --> T["Production Trace Log (trace_id, bundle_id, input_hash)"]
```

### Concrete numerical example: Why partial versioning fails

Suppose your support bot handles `100,000` requests/day across `4` independent configuration surfaces:
- Prompt templates: `12` releases/month
- Knowledge-base index snapshots: `30` daily builds/month
- Decoding/schema tweaks: `4` changes/month
- Provider model snapshot updates: `2` updates/month

If you only version the prompt in Git (`12` versions) and let the other three float, a `1%` regression could originate from any of $12 \times 30 \times 4 \times 2 = 2,880$ unrecorded combinations. By pinning all five into a single immutable manifest and logging its `12`-hex-character SHA-256 fingerprint (`48` bits of collision resistance, collision probability $\approx 1 / 2^{48} \approx 3.5 \times 10^{-15}$ for small release counts), every trace maps 1-to-1 to an exact, reproducible configuration.

### Where to store each artifact

| Artifact | Where to version | Immutability rule |
|---|---|---|
| Prompt templates & schemas | Git repository (`prompts/`), tagged `vX.Y.Z` | Never edit a tagged release in place |
| Model identifier | Manifest field (`model_id`) | Pin dated snapshot IDs, never `latest` |
| Decoding parameters | Manifest field (`temperature`, `seed`, `max_tokens`) | Explicit defaults; `temperature=0.0` for evals |
| Eval & golden datasets | Object storage / DVC with SHA-256 checksum | Append-only snapshots; never overwrite rows |
| Retrieval index | Vector store collection alias -> immutable snapshot ID | Blue/green index swap on new snapshot |

---

## Build it step by step

This pure-Python standard-library script builds an immutable `ReleaseManifest`, computes its deterministic SHA-256 fingerprint, generates a human-readable changelog between `v1.4.0` and `v1.5.0`, and emits a trace record that links a live request to its exact bundle.

```python
import hashlib
import json
from dataclasses import dataclass, asdict


@dataclass(frozen=True)
class ReleaseManifest:
    version: str
    prompt_template: str
    output_schema: dict
    model_id: str
    temperature: float
    max_tokens: int
    seed: int
    index_snapshot_id: str

    def fingerprint(self) -> str:
        canonical = json.dumps(asdict(self), sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:12]


def diff_manifests(old: ReleaseManifest, new: ReleaseManifest) -> list[str]:
    old_d, new_d = asdict(old), asdict(new)
    changes = []
    for k in old_d:
        if old_d[k] != new_d[k]:
            changes.append(f"  - {k}: {old_d[k]!r} -> {new_d[k]!r}")
    return changes


v1 = ReleaseManifest(
    version="1.4.0",
    prompt_template="Answer using ONLY context.\nQuestion: {q}\nContext: {ctx}",
    output_schema={"type": "object", "required": ["answer", "citations"]},
    model_id="gpt-4o-mini-2024-07-18",
    temperature=0.0,
    max_tokens=512,
    seed=42,
    index_snapshot_id="kb-2026-12-01-sha9a1b",
)

v2 = ReleaseManifest(
    version="1.5.0",
    prompt_template="Answer using ONLY context. Cite doc IDs.\nQuestion: {q}\nContext: {ctx}",
    output_schema={"type": "object", "required": ["answer", "citations"]},
    model_id="gpt-4o-mini-2024-07-18",
    temperature=0.0,
    max_tokens=512,
    seed=42,
    index_snapshot_id="kb-2026-12-15-sha4f8c",
)

print(f"v1.4.0 fingerprint: {v1.fingerprint()}")
print(f"v1.5.0 fingerprint: {v2.fingerprint()}")
print("Changelog v1.4.0 -> v1.5.0:")
for line in diff_manifests(v1, v2):
    print(line)

trace = {
    "trace_id": "tr_01J9X8K2",
    "release_version": v2.version,
    "release_fingerprint": v2.fingerprint(),
    "input_sha256": hashlib.sha256(b"How do I reset my API key?").hexdigest()[:12],
}
print("Trace record:", json.dumps(trace))
```

**Observed output:**

```text
v1.4.0 fingerprint: 0e0456c452d4
v1.5.0 fingerprint: 2b3ecefc74b5
Changelog v1.4.0 -> v1.5.0:
  - version: '1.4.0' -> '1.5.0'
  - prompt_template: 'Answer using ONLY context.\nQuestion: {q}\nContext: {ctx}' -> 'Answer using ONLY context. Cite doc IDs.\nQuestion: {q}\nContext: {ctx}'
  - index_snapshot_id: 'kb-2026-12-01-sha9a1b' -> 'kb-2026-12-15-sha4f8c'
Trace record: {"trace_id": "tr_01J9X8K2", "release_version": "1.5.0", "release_fingerprint": "2b3ecefc74b5", "input_sha256": "da869f4e70cd"}
```

Notice how `json.dumps(..., sort_keys=True, separators=(",", ":"))` guarantees that key ordering or whitespace differences in serialization never cause spurious fingerprint mismatches across services.

---

## Common mistakes and debugging

- **Editing prompts in a database or CMS without Git history:** Hot-editing prompts in production bypasses code review and leaves no diff when quality drops. Fix: store prompts in Git (or export signed, immutable bundles from a prompt registry via CI).
- **Using floating model names (`gpt-4o`, `claude-3-5-sonnet-latest`):** Providers deprecate or silently update weights behind aliases. Fix: pin dated snapshots and test upgrades explicitly.
- **Forgetting retrieval index and schema versions:** A prompt rollback does not restore yesterday's behavior if the vector index was re-chunked in place. Fix: version index snapshots and reference `index_snapshot_id` in the manifest.
- **Assuming `seed` + `temperature=0` guarantees 100% bitwise determinism:** Hardware floating-point non-associativity and MoE batching can still cause minor token variations. Log the full raw response alongside the manifest fingerprint for auditability.

---

## Interview practice

1. **A customer reports that your RAG assistant gave a wrong refund policy answer yesterday, but when you run the same question today it answers correctly. How do you investigate?**
   <details>
   <summary>Model Answer</summary>

   Pull the request's `trace_id` to inspect its logged `release_fingerprint`, `model_id`, `index_snapshot_id`, and exact retrieved chunk IDs. Compare that bundle against today's production manifest using `diff_manifests`. Common causes are an overnight knowledge-base re-index, a floating model alias update, or non-deterministic decoding (`temperature > 0`).
   </details>

2. **Why is versioning only the prompt string insufficient for LLMOps?**
   <details>
   <summary>Model Answer</summary>

   Prompt behavior depends on the surrounding output schema, model snapshot weights, decoding parameters (`temperature`, `max_tokens`), and retrieval index snapshot. Changing any one of those alters the output distribution, so all five must be bundled into a single immutable manifest.
   </details>

---

> [!cheatsheet] Versioning Prompts, Models & Datasets — Cheat Sheet
> - **Release Tuple:** `(version, prompt_template, output_schema, model_id, decoding_params, index_snapshot_id)`
> - **Fingerprint:** `sha256(canonical_json(manifest))[:12]` logged on every trace
> - **Traceability:** Log `trace_id`, `release_fingerprint`, `input_sha256`, `retrieved_doc_ids`, and raw output
> - **Immutability:** Never overwrite a released prompt tag, eval dataset snapshot, or index snapshot

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Versioning Prompts, Models and Datasets Quiz](/practice/quiz/genai-26-00-versioning-prompts-models-and-datasets/).

<details>
<summary><strong>1. Which five components belong in an immutable LLM release manifest?</strong></summary>

Prompt template, output schema, pinned model snapshot ID, decoding parameters (`temperature`, `max_tokens`, `seed`), and retrieval index snapshot ID.
</details>

<details>
<summary><strong>2. Why should production manifests avoid floating model aliases like <code>latest</code>?</strong></summary>

Providers can update weights or system behavior behind floating aliases without notice, breaking reproducibility and invalidating prior offline evaluations.
</details>

<details>
<summary><strong>3. What does canonical JSON serialization (<code>sort_keys=True</code>, fixed separators) guarantee when hashing a manifest?</strong></summary>

It guarantees that identical logical manifests always produce the exact same SHA-256 fingerprint regardless of dictionary insertion order or whitespace.
</details>

<details>
<summary><strong>4. If you set <code>temperature=0.0</code> and a fixed <code>seed</code>, is hosted LLM output guaranteed to be 100% bitwise identical forever?</strong></summary>

No. GPU floating-point non-associativity and dynamic batching (especially in MoE models) can still cause occasional token differences, which is why traces must also log the actual output.
</details>

<details>
<summary><strong>5. Why should evaluation datasets be append-only snapshots rather than mutable tables?</strong></summary>

Overwriting rows in place makes historical pass-rate comparisons meaningless because you can no longer tell whether the model improved or the test set got easier.
</details>

<details>
<summary><strong>6. What makes a prompt changelog actually useful to an on-call engineer?</strong></summary>

Structured field-by-field diffs (`prompt_template`, `model_id`, `index_snapshot_id`) paired with the manifest fingerprint and summary eval deltas.
</details>

---

## References

- [OpenTelemetry Semantic Conventions for Generative AI](https://opentelemetry.io/docs/specs/semconv/gen-ai/) — standard span and attribute names for tracing model IDs, parameters, and token usage.
- [Google SRE Book: Release Engineering](https://sre.google/sre-book/release-engineering/) — principles of hermetic builds, immutable artifacts, and reproducible releases.
- [Anthropic: Building Effective Agents](https://www.anthropic.com/research/building-effective-agents) — practical guidance on keeping prompts, tools, and evaluations simple and testable.

---

## Summary

You now know how to package prompts, schemas, pinned model snapshots, decoding parameters, and retrieval index snapshots into an immutable, content-addressed release manifest, log its fingerprint on every trace to reproduce past answers, and generate human-readable changelogs.

---

Next: [Release Gates for LLM Changes](../01-release-gates-for-llm-changes/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
