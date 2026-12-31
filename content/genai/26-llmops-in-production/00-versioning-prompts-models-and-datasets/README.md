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

In regulated or high-trust domains (fintech, healthcare, legal, enterprise support), an inability to answer *"Which prompt, model weights, and knowledge-base snapshot generated this response on November 14?"* is also an audit failure. Treating the entire inference configuration as a single immutable release artifact solves both debugging and governance at once.

---

## How it works

An LLM response is a function of five artifacts plus the evaluation dataset used to qualify it, not just a prompt string:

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

### Artifact Lineage and Replay Flow

When a customer escalates a bad response, engineers rarely have the luxury of guessing what changed. The lineage graph below shows how a production `trace_id` resolves back to immutable artifacts for deterministic replay:

```mermaid
flowchart TD
    TR["Production Trace (trace_id, bundle_id, doc_ids, input_sha256)"] --> REG["Immutable Manifest Registry"]
    REG -->|"Lookup by bundle_id"| MAN["Resolved Manifest v1.5.0"]
    MAN --> GIT["Git Tag v1.5.0 (prompt + schema)"]
    MAN --> SNAP["Pinned Model Snapshot (gpt-4o-mini-2024-07-18)"]
    MAN --> VEC["Read-Only Vector Snapshot (kb-2026-12-15-sha4f8c)"]
    GIT --> REP["Local / Staging Replay Harness"]
    SNAP --> REP
    VEC --> REP
    TR -->|"Exact retrieved_doc_ids + seed"| REP
```

### Concrete numerical example: Why partial versioning fails

Suppose your support bot handles `100,000` requests/day across `4` independent configuration surfaces:
- Prompt templates: `12` releases/month
- Knowledge-base index snapshots: `30` daily builds/month
- Decoding/schema tweaks: `4` changes/month
- Provider model snapshot updates: `2` updates/month

If you only version the prompt in Git (`12` versions) and let the other three float, a `1%` regression could originate from any of $12 \times 30 \times 4 \times 2 = 2,880$ unrecorded combinations. By pinning all five into a single immutable manifest and logging its `12`-hex-character SHA-256 fingerprint (`48` bits of collision resistance, collision probability $\approx 1 / 2^{48} \approx 3.5 \times 10^{-15}$ for small release counts), every trace maps 1-to-1 to an exact, reproducible configuration.

### Why canonical JSON matters for content addressing

Two services serializing the same Python dictionary with different key orders (`{"a": 1, "b": 2}` vs. `{"b": 2, "a": 1}`) or different whitespace (`": "` vs. `":"`) will produce completely different SHA-256 hashes. Always serialize manifests with:
- `sort_keys=True`
- `separators=(",", ":")`
- `ensure_ascii=True`

That guarantees a Go gateway, a TypeScript worker, and a Python evaluation runner all compute the exact same 12-character fingerprint for the same logical bundle.

### Versioning Retrieval Indexes and Datasets Without Downtime

Prompts and model IDs are small JSON strings, so storing thousands of them in Git is trivial. Vector indexes and evaluation datasets are larger, so teams often fall into the trap of mutating them in place. Instead, apply two simple rules:
1. **Blue/green immutable vector collections:** Build each new embedding snapshot into a fresh collection named `kb-YYYY-MM-DD-shaXXXX` (with the embedding model ID and chunking parameters baked into the metadata). Once smoke checks pass, point the new `ReleaseManifest` to that snapshot ID. Keep at least the last `3–7` snapshots warm so rolling back a prompt or index takes milliseconds rather than hours of re-embedding.
2. **Append-only evaluation datasets with deprecation tags:** Never overwrite or delete a row in your golden evaluation set. If a test case becomes obsolete because a product policy changed, mark it `status: "deprecated"` with a `deprecated_in: "eval-v5"` field and publish a new dataset checksum. That preserves historical comparability across months of releases.

---

## Structured Comparison Matrix: Artifact Versioning & Storage Strategy

| Artifact | Storage & Source of Truth | Versioning Scheme | Immutability & Rollback Rule | Blast Radius if Unversioned |
|---|---|---|---|---|
| **Prompt template & few-shot examples** | Git repository (`prompts/`), tagged `vX.Y.Z` | Semantic version + Git commit SHA | Never edit a tagged release in place; roll back by pointing manifest to prior tag | Silent tone/policy drift; impossible to bisect regressions |
| **Output JSON schema / tool definitions** | Git repository (`schemas/`) | SemVer (`major.minor.patch`) | Additive optional fields only for minor bumps; breaking changes require new major | Downstream JSON parser `500`s and broken tool-call execution |
| **Model identifier** | Release manifest (`model_id`) | Provider dated snapshot ID (e.g., `gpt-4o-mini-2024-07-18`) | Reject floating aliases (`latest`, unpinned names) in CI lint | Upstream weight updates silently invalidate offline evals |
| **Decoding parameters** | Release manifest (`decoding`) | Explicit JSON object (`temperature`, `top_p`, `max_tokens`, `seed`) | No implicit provider defaults; `temperature=0.0` for deterministic tasks | Token truncation or stochastic variance spikes across regions |
| **Retrieval index** | Vector store collection / object snapshot | Content-addressed snapshot ID (`kb-YYYY-MM-DD-shaXXXX`) | Blue/green alias swap; keep `N-2` prior snapshots warm for instant rollback | Prompt rollback fails to restore yesterday's RAG citations |
| **Golden & eval datasets** | Object storage / DVC / Git-LFS | Append-only snapshot + SHA-256 checksum | Never mutate or delete rows in place; deprecate via filter tags | Historical pass-rate trends become incomparable |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Incident: The Ghost Regression on Billing Refunds**
>
> **Context:** A B2B SaaS support assistant handles `120,000` queries/day (`~83` req/min) using a RAG pipeline. The team versions only `system_prompt.txt` in Git and configures the model as `gpt-4o-mini` (floating alias) with a mutable vector collection `prod_kb` updated nightly.
>
> **What went wrong:** On Tuesday at 09:00 UTC, support escalations for incorrect refund eligibility jump from a `0.8%` baseline to `4.8%` (`6x` normal). Over `4` hours (`20,000` requests), `960` customers receive wrong refund guidance instead of the normal `160`—an excess of `800` bad responses. At `$4.50` average support-ticket handling cost if `25%` escalate to human agents, the 4-hour incident incurs `200 * $4.50 = $900` in direct support overhead plus SLA credit exposure.
>
> **Investigation & Root Cause:** The on-call engineer checks `git log prompts/` and sees **zero commits since Friday**. Because `prod_kb` was overwritten in place at 02:00 UTC with a new `512 -> 256` token chunker and the provider silently rotated `gpt-4o-mini` weights the same week, the team cannot tell which change caused the drop—and cannot roll back `prod_kb` because the old embeddings were overwritten.
>
> **Remediation:**
> 1. Package `(prompt_template, output_schema, model_id, decoding, index_snapshot_id, dataset_checksum)` into an immutable `ReleaseManifest` validated in CI.
> 2. Enforce a constructor check rejecting floating aliases (`-latest` or unpinned names).
> 3. Switch `prod_kb` to blue/green immutable snapshots (`kb-YYYY-MM-DD-shaXXXX`) retaining the last `7` snapshots, reducing future rollback time from hours of re-indexing to a `2`-second pointer flip.

---

## Build it step by step

This pure-Python standard-library implementation builds four cooperating components:
1. `canonical_json` and `sha256_short` for cross-language deterministic hashing.
2. `ReleaseManifest` with `__post_init__` validation that rejects floating model aliases.
3. `ManifestRegistry` that enforces tag immutability (idempotent re-registration is allowed, overwriting an existing version with a different fingerprint raises `ValueError`).
4. `diff_manifests` and `replay_lookup` to generate human-readable changelogs and resolve any `TraceRecord` back to its exact bundle.

```python
import hashlib
import json
from dataclasses import dataclass, asdict


def canonical_json(obj: dict) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def sha256_short(data: str, length: int = 12) -> str:
    return hashlib.sha256(data.encode("utf-8")).hexdigest()[:length]


@dataclass(frozen=True)
class DecodingParams:
    temperature: float = 0.0
    top_p: float = 1.0
    max_tokens: int = 512
    seed: int = 42


@dataclass(frozen=True)
class ReleaseManifest:
    version: str
    prompt_template: str
    output_schema: dict
    model_id: str
    decoding: DecodingParams
    index_snapshot_id: str
    dataset_checksum: str

    def __post_init__(self) -> None:
        if self.model_id.endswith("-latest") or self.model_id in {"gpt-4o", "gpt-4o-mini", "claude-3-5-sonnet"}:
            raise ValueError(f"Floating model alias forbidden in production manifest: {self.model_id!r}")

    def fingerprint(self) -> str:
        return sha256_short(canonical_json(asdict(self)))


class ManifestRegistry:
    def __init__(self) -> None:
        self._by_version: dict[str, ReleaseManifest] = {}
        self._by_fp: dict[str, ReleaseManifest] = {}

    def register(self, manifest: ReleaseManifest) -> str:
        fp = manifest.fingerprint()
        if manifest.version in self._by_version:
            existing = self._by_version[manifest.version]
            if existing.fingerprint() != fp:
                raise ValueError(
                    f"Immutability violation: version {manifest.version} already exists "
                    f"with fingerprint {existing.fingerprint()}, cannot overwrite with {fp}"
                )
            return fp
        self._by_version[manifest.version] = manifest
        self._by_fp[fp] = manifest
        return fp

    def get_by_fingerprint(self, fp: str) -> ReleaseManifest:
        if fp not in self._by_fp:
            raise KeyError(f"Unknown release fingerprint: {fp}")
        return self._by_fp[fp]


@dataclass(frozen=True)
class TraceRecord:
    trace_id: str
    release_version: str
    release_fingerprint: str
    input_sha256: str
    retrieved_doc_ids: tuple[str, ...]
    raw_output: str
    latency_ms: int


def diff_manifests(old: ReleaseManifest, new: ReleaseManifest) -> list[str]:
    old_d, new_d = asdict(old), asdict(new)
    changes: list[str] = []
    for k in old_d:
        if isinstance(old_d[k], dict) and isinstance(new_d[k], dict):
            for sub_k in sorted(set(old_d[k]) | set(new_d[k])):
                ov, nv = old_d[k].get(sub_k), new_d[k].get(sub_k)
                if ov != nv:
                    changes.append(f"  - {k}.{sub_k}: {ov!r} -> {nv!r}")
        elif old_d[k] != new_d[k]:
            changes.append(f"  - {k}: {old_d[k]!r} -> {new_d[k]!r}")
    return changes


def replay_lookup(registry: ManifestRegistry, trace: TraceRecord) -> dict:
    manifest = registry.get_by_fingerprint(trace.release_fingerprint)
    return {
        "trace_id": trace.trace_id,
        "resolved_version": manifest.version,
        "model_id": manifest.model_id,
        "index_snapshot_id": manifest.index_snapshot_id,
        "retrieved_doc_ids": list(trace.retrieved_doc_ids),
        "seed": manifest.decoding.seed,
    }


def run_tests() -> None:
    # 1. Floating alias rejection
    try:
        ReleaseManifest(
            version="0.0.1",
            prompt_template="Hi",
            output_schema={},
            model_id="gpt-4o-mini",
            decoding=DecodingParams(),
            index_snapshot_id="kb-1",
            dataset_checksum="ds-1",
        )
        raise AssertionError("Expected ValueError for floating alias")
    except ValueError:
        pass

    # 2. Canonical key ordering invariance
    s1 = canonical_json({"b": 2, "a": 1})
    s2 = canonical_json({"a": 1, "b": 2})
    assert sha256_short(s1) == sha256_short(s2)

    # 3. Registry immutability
    reg = ManifestRegistry()
    m1 = ReleaseManifest(
        version="1.4.0",
        prompt_template="Answer using ONLY context.\nQuestion: {q}\nContext: {ctx}",
        output_schema={"type": "object", "required": ["answer", "citations"]},
        model_id="gpt-4o-mini-2024-07-18",
        decoding=DecodingParams(temperature=0.0, max_tokens=512, seed=42),
        index_snapshot_id="kb-2026-12-01-sha9a1b",
        dataset_checksum="eval-v4-c31a90",
    )
    fp1 = reg.register(m1)
    assert reg.register(m1) == fp1  # Idempotent re-registration succeeds

    m1_mutated = ReleaseManifest(
        version="1.4.0",
        prompt_template="Tampered prompt",
        output_schema={"type": "object", "required": ["answer", "citations"]},
        model_id="gpt-4o-mini-2024-07-18",
        decoding=DecodingParams(temperature=0.0, max_tokens=512, seed=42),
        index_snapshot_id="kb-2026-12-01-sha9a1b",
        dataset_checksum="eval-v4-c31a90",
    )
    try:
        reg.register(m1_mutated)
        raise AssertionError("Expected ValueError on tag overwrite")
    except ValueError:
        pass

    m2 = ReleaseManifest(
        version="1.5.0",
        prompt_template="Answer using ONLY context. Cite doc IDs.\nQuestion: {q}\nContext: {ctx}",
        output_schema={"type": "object", "required": ["answer", "citations"]},
        model_id="gpt-4o-mini-2024-07-18",
        decoding=DecodingParams(temperature=0.0, max_tokens=512, seed=42),
        index_snapshot_id="kb-2026-12-15-sha4f8c",
        dataset_checksum="eval-v4-c31a90",
    )
    fp2 = reg.register(m2)
    assert fp1 != fp2

    trace = TraceRecord(
        trace_id="tr_01J9X8K2",
        release_version=m2.version,
        release_fingerprint=fp2,
        input_sha256=sha256_short("How do I reset my API key?"),
        retrieved_doc_ids=("doc-auth-04", "doc-keys-12"),
        raw_output='{"answer":"Open Settings > API Keys.","citations":["doc-auth-04"]}',
        latency_ms=412,
    )
    replayed = replay_lookup(reg, trace)
    assert replayed["resolved_version"] == "1.5.0"
    assert replayed["index_snapshot_id"] == "kb-2026-12-15-sha4f8c"

    print(f"v1.4.0 fingerprint: {fp1}")
    print(f"v1.5.0 fingerprint: {fp2}")
    print("Changelog v1.4.0 -> v1.5.0:")
    for line in diff_manifests(m1, m2):
        print(line)
    print("Trace replay resolution:", json.dumps(replayed))
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
v1.4.0 fingerprint: db687cb5771a
v1.5.0 fingerprint: caa9df2d038d
Changelog v1.4.0 -> v1.5.0:
  - version: '1.4.0' -> '1.5.0'
  - prompt_template: 'Answer using ONLY context.\nQuestion: {q}\nContext: {ctx}' -> 'Answer using ONLY context. Cite doc IDs.\nQuestion: {q}\nContext: {ctx}'
  - index_snapshot_id: 'kb-2026-12-01-sha9a1b' -> 'kb-2026-12-15-sha4f8c'
Trace replay resolution: {"trace_id": "tr_01J9X8K2", "resolved_version": "1.5.0", "model_id": "gpt-4o-mini-2024-07-18", "index_snapshot_id": "kb-2026-12-15-sha4f8c", "retrieved_doc_ids": ["doc-auth-04", "doc-keys-12"], "seed": 42}
All assertions passed!
```

Notice how `ManifestRegistry` permits idempotent re-registration of the exact same `v1.4.0` manifest, but immediately raises `ValueError` if anyone attempts to mutate `v1.4.0` in place—and `ReleaseManifest` rejects floating model aliases at construction time before a PR can even pass unit tests.

---

## Common mistakes and debugging

- **Editing prompts in a database or CMS without Git history:** Hot-editing prompts in production bypasses code review and leaves no diff when quality drops. Fix: store prompts in Git (or export signed, immutable bundles from a prompt registry via CI).
- **Using floating model names (`gpt-4o`, `claude-3-5-sonnet-latest`):** Providers deprecate or silently update weights behind aliases. Fix: pin dated snapshots and enforce a CI lint check that fails on unpinned names.
- **Forgetting retrieval index and schema versions:** A prompt rollback does not restore yesterday's behavior if the vector index was re-chunked in place. Fix: version index snapshots and reference `index_snapshot_id` in the manifest.
- **Assuming `seed` + `temperature=0` guarantees 100% bitwise determinism:** Hardware floating-point non-associativity and MoE batching can still cause minor token variations. Log the full raw response alongside the manifest fingerprint for auditability.
- **Non-canonical JSON hashing across services:** If Python serializes with spaces (`": "`) and Go serializes without spaces (`":"`), the same manifest gets two different fingerprints. Always enforce `sort_keys=True, separators=(",", ":")`.

---

## Interview practice

1. **A customer reports that your RAG assistant gave a wrong refund policy answer yesterday, but when you run the same question today it answers correctly. How do you investigate?**
   <details>
   <summary>Model Answer</summary>

   Pull the request's `trace_id` to inspect its logged `release_fingerprint`, `model_id`, `index_snapshot_id`, and exact `retrieved_doc_ids`. Compare that bundle against today's production manifest using `diff_manifests`. Common causes are an overnight knowledge-base re-index, a floating model alias update, or non-deterministic decoding (`temperature > 0`).
   </details>

2. **Why is versioning only the prompt string insufficient for LLMOps?**
   <details>
   <summary>Model Answer</summary>

   Prompt behavior depends on the surrounding output schema, model snapshot weights, decoding parameters (`temperature`, `max_tokens`), and retrieval index snapshot. Changing any one of those alters the output distribution, so all five must be bundled into a single immutable manifest.
   </details>

3. **How do you handle a non-technical product manager who wants to tweak prompt wording without waiting for a full backend code deploy?**
   <details>
   <summary>Model Answer</summary>

   Give them a PR-based prompt editor or CMS that commits to a `prompts/` repository, automatically builds a new `ReleaseManifest` version, runs the CI release gate (Lesson 2), and promotes the signed bundle via a runtime config flag—preserving Git history, immutability, and automated regression checks without requiring an application binary rebuild.
   </details>

4. **Your provider announces they are retiring `gpt-4o-mini-2024-07-18` in 60 days. How do you manage the migration?**
   <details>
   <summary>Model Answer</summary>

   Create a new `ReleaseManifest` pinning the replacement dated snapshot, run the full offline regression suite (comparing overall and per-slice pass rates, schema validity, latency, and token cost against the retiring snapshot), then roll out via staged canary (`1% -> 5% -> 25% -> 100%`) before the deprecation deadline.
   </details>

5. **What is the difference between reproducing an exact historical response vs. re-running a query against the historical configuration?**
   <details>
   <summary>Model Answer</summary>

   Reproducing an exact response requires reading the logged `raw_output` from the trace store, because even with `temperature=0` and a fixed `seed`, GPU floating-point non-associativity and MoE routing can introduce minor token variance. Re-running against the historical manifest + `retrieved_doc_ids` verifies whether the configuration still behaves acceptably today.
   </details>

6. **Why should evaluation datasets be content-addressed and append-only instead of a mutable SQL table?**
   <details>
   <summary>Model Answer</summary>

   If rows are edited or deleted in place, a `92%` pass rate this month cannot be compared to a `90%` pass rate last month because the denominator and difficulty changed. Recording `dataset_checksum` in the manifest ensures every eval score is tied to an exact, immutable test suite snapshot.
   </details>

---

> [!cheatsheet] Versioning Prompts, Models & Datasets — Cheat Sheet
> - **Release Tuple:** `(version, prompt_template, output_schema, model_id, decoding_params, index_snapshot_id, dataset_checksum)`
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
