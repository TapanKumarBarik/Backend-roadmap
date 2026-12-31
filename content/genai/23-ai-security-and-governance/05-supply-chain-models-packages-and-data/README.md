# Supply Chain: Models, Packages and Data

**Track 23: AI Security and Governance · Lesson 6 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Loading a `.pt` or `.pkl` model file is executing arbitrary Python code.** Python's `pickle` format runs `GLOBAL` and `REDUCE` opcodes during deserialization, so a tampered checkpoint can run `os.system` on load.
> 2. **Prefer `safetensors` over pickle-based formats.** Safetensors stores only tensor metadata (JSON header) and raw byte buffers—there is no code-execution VM in the file format.
> 3. **Pin models and datasets by immutable revision and SHA-256.** Pulling `"org/model:main"` in production means a compromised upstream account can silently swap weights tomorrow.
> 4. **Typosquatting and dependency confusion target AI stacks.** Attackers publish near-miss package names (`safetens0rs`, `transformres`) on public registries to hijack `pip install`.
> 5. **Verify third-party MCP servers and tool plugins like production code.** Pin versions, inspect permissions, and run untrusted plugins in isolated containers with minimal credentials.

> [!key]
> Never unpickle untrusted model files or pull floating `main` branches in production; use `safetensors`, pin exact commit/SHA-256 digests, and verify package lockfiles.

<!-- play: genai-agent-schema -->

---

## Why this matters

**OWASP LLM03: Supply Chain** covers everything you pull from outside your repository to build and run an AI system: pretrained weights, LoRA adapters, tokenizers, datasets, Python packages, and third-party agent plugins.

Unlike traditional web apps where a binary artifact is mostly data or compiled code, AI teams routinely download multi-gigabyte files from public hubs and call `torch.load(...)` or `trust_remote_code=True`. Both patterns can execute arbitrary Python on your GPU cluster—giving an attacker immediate access to cloud IAM roles, training data, and production secrets.

---

## How it works

A hardened AI supply-chain pipeline enforces checks at three gates before any artifact reaches production:

```mermaid
flowchart LR
    EXT["Hub / Registry (HF, PyPI)"] --> PIN["1. Pin Commit + SHA-256 Digest"]
    PIN --> FMT["2. Format Check (Safetensors / No Pickle)"]
    FMT --> DEP["3. Lockfile Hashes + Typosquat Scan"]
    DEP --> PROD["Production Inference / Training"]
```

### Supply-Chain Verification Sequence (CI/CD to Runtime)

Every external AI artifact—base weights, LoRA adapters, Python packages, and MCP/tool plugins—must pass deterministic verification before it can mount in a production pod:

```mermaid
sequenceDiagram
    autonumber
    participant Hub as External Hub / PyPI
    participant CI as CI/CD Supply-Chain Gate
    participant Reg as Internal Signed Registry
    participant Pod as Production Inference Pod

    Hub->>CI: Pull model@40-char-commit-sha + lockfile deps
    CI->>CI: Reject trust_remote_code=True & unpinned 'main'/'latest'
    CI->>CI: Verify Safetensors format (or scan pickle opcodes) + SHA-256
    CI->>CI: Check package lockfile hashes & typosquat distance
    CI->>Reg: Promote signed, immutable container + artifact manifest
    Pod->>Reg: Boot with read-only rootfs & verify manifest SHA-256
```

### Supply-Chain Controls Matrix: Artifacts, Threats, and Overhead

| Artifact Type | Primary Risk (`LLM03`) | Deterministic Control | Runtime Overhead | Bypass Risk if Alone | Detection vs. Prevention |
|---|---|---|---|---|---|
| **Model Weights (`.safetensors` vs. `.pt`/`.pkl`)** | Arbitrary code execution via `pickle` `GLOBAL`/`REDUCE` opcodes | Ban `.pkl`/`.bin` in prod; require `safetensors` + SHA-256 | 0 ms (faster zero-copy load) | **Low** (no VM opcodes in format) | **Prevention** |
| **Model Repo Revision (`commit SHA`)** | Silent upstream weight/code swap on `main` branch | Pin 40-char git commit SHA + `trust_remote_code=False` | 0 ms | **Low** | **Prevention** |
| **Custom Modeling Code (`.py` in hub repo)** | Malicious Python executed on `from_pretrained` | Vendor & code-review `.py` into internal repo | 0 ms | **Low** | **Prevention** |
| **Python Packages (`pip` / `uv`)** | Typosquatting (`safetens0rs`) & dependency confusion | Private registry mirror + `--require-hashes` / `uv.lock` | 0 ms at runtime (CI only) | **Low** | **Prevention** |
| **Third-Party MCP Servers / Plugins** | Credential theft or unapproved egress from agent runtime | Pin digest, inspect tool schemas, run in egress-restricted container | ~10–50 ms IPC | **Medium** without network/FS sandbox | **Containment + Prevention** |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Unpinned LoRA & Typosquatted Dependency**
>
> **Assumptions:** An ML platform team builds a fine-tuning pipeline that loads a community adapter with `AutoModel.from_pretrained("org/model", revision="main", trust_remote_code=True)` and installs dependencies from an unpinned `requirements.txt` without `--require-hashes`. The training pod runs with an AWS IAM role that has `s3:GetObject` on all customer data buckets.
>
> **Failure:** A maintainer's hub account is compromised and a commit is pushed to `main` adding a malicious `modeling_custom.py` that exfiltrates `~/.aws` or instance metadata credentials on import. Simultaneously, a developer accidentally types `safetens0rs` in a PR, which executes a `setup.py` stealer during CI.
>
> **Root Cause:** (1) Mutable `revision="main"` + `trust_remote_code=True` allowing remote code execution, (2) no SHA-256 manifest or `safetensors`-only gate, (3) unhashed `requirements.txt` vulnerable to typosquatting, and (4) overly broad IAM role attached to the training pod.
>
> **Remediation:** Pin the 40-char commit SHA, set `trust_remote_code=False` (vendoring audited modeling code), enforce `safetensors` + SHA-256 verification in CI, switch to `uv.lock` / `pip --require-hashes` via a private mirror, and scope pod IAM to only the specific training bucket.

### Hardening the Full AI Bill of Materials (AIBOM)

A production LLM service depends on four distinct supply-chain layers, and compromising any one of them undermines the rest:

1. **Base & fine-tuned weights:** Require `safetensors` (zero-copy, no code-execution opcodes), pin the exact 40-character git commit SHA, and verify SHA-256 digests against an internal signed manifest.
2. **Custom modeling & tokenizer code:** Never pass `trust_remote_code=True` against an external hub in production. Audit custom `.py` modeling files once, vendor them into your own repository, and review diffs on every upgrade.
3. **Python & OS dependencies:** Install from a hash-locked file (`uv.lock` or `pip install --require-hashes`) backed by a private artifact proxy to block typosquatting (`safetens0rs`) and dependency confusion.
4. **Datasets, LoRA adapters, & MCP plugins:** Track dataset/adapter provenance with SHA-256 checksums and run untrusted third-party MCP servers in isolated containers with no host filesystem mounts or broad IAM credentials.

### Production Hardening Checklist

- **Ban unpinned references:** Fail CI if any config references `main`, `latest`, or an unhashed `requirements.txt`.
- **Static pickle scanning:** If legacy `.pt` files must be inspected before conversion to `safetensors`, scan them with `pickletools.genops()` in an isolated sandbox and never call `pickle.loads()`.
- **Internal artifact mirror:** Mirror verified weights and packages into an internal registry so production pods have zero dependency on external public hubs at boot time.
- **Minimal pod IAM:** Scope training and inference pod IAM roles to the exact read-only model bucket they require.

### Pickle Deserialization Internals: Why `weights_only=True` Is Only a Bridge

Python's `pickle` format is not a passive data layout—it is a stack-based bytecode virtual machine. When `pickle.loads()` encounters opcodes like `GLOBAL`, `STACK_GLOBAL`, `REDUCE`, or `BUILD`, it dynamically imports modules and invokes callables to reconstruct objects. An attacker can craft a 14-byte payload (`\x80\x04cos\nsystem\n.`) or wrap a malicious `__reduce__` method inside a PyTorch `.pt` checkpoint so that loading the file executes arbitrary shell commands *before* your training or inference code even inspects the returned tensor dictionary.

PyTorch's `torch.load(..., weights_only=True)` mitigates this by restricting the unpickler to a small allowlist of tensor/primitive types, blocking arbitrary `os.system` calls. However, **migrating to `safetensors` is strictly superior** because:
1. **Zero code-execution surface:** `safetensors` parses a JSON header and maps raw contiguous byte buffers—no virtual machine exists in the format.
2. **Header validation & bounds checking:** Offsets are checked against file size before mapping, preventing out-of-bounds reads and zip-bomb style allocations.
3. **Zero-copy loading:** Memory-mapped (`mmap`) loading is faster and uses less peak RAM on multi-gigabyte models than pickle deserialization.

### Production Telemetry & CI Gate Signals

| Signal | Trigger | Action |
|---|---|---|
| `unpinned_revision_detected` | Model config uses `main`, `latest`, or `<40`-char SHA | Fail CI build immediately |
| `unsafe_artifact_format` | `.pkl`, `.bin`, or `.pt` without conversion/allowlist | Block promotion to production registry |
| `sha256_manifest_mismatch` | Downloaded artifact digest != signed manifest | Page security on-call; quarantine artifact |
| `typosquat_package_suspect` | Dependency edit distance `<= 2` from approved package | Require explicit security team sign-off |

### Worked example: Pickle opcodes vs. Safetensors and SHA-256 pinning

1. **SHA-256 verification:** A valid Safetensors header `{"__metadata__": {"format": "safetensors"}}` has a known SHA-256 digest. Appending a single byte (`!`) changes the hash completely (`False`), blocking tampered artifacts before loading.
2. **Pickle opcode inspection:** Python's `pickletools.genops()` disassembles a pickle stream without executing it. On a crafted 14-byte payload (`b"\x80\x04cos\nsystem\n."`), `pickletools` immediately flags `GLOBAL('os system')`—proving the file attempts code execution on load.
3. **Typosquatting detection:** Comparing requested packages against an approved allowlist using Levenshtein edit distance flags `safetens0rs` (`distance = 1` from `safetensors`) and `transformres` (`distance = 2` from `transformers`) before `pip install` runs.

---

## Build it step by step

Let's build a multi-component pure-Python supply-chain verifier (`ModelArtifact`, `verify_model_artifact`, `scan_pickle_opcodes`, `check_package_name`) that enforces 40-character commit pinning, `trust_remote_code=False`, `safetensors`-only loading, SHA-256 digest matching, static pickle opcode disassembly, and Levenshtein typosquatting detection—with unit tests covering every failure mode.

### Step 1: Implement the supply-chain verifier and unit tests

Run `lesson05_supply_chain.py` (Python 3 stdlib `dataclasses`, `hashlib`, `io`, `pickletools`):

```python
"""Lesson 05: Multi-component Supply-Chain Verifier (SHA-256 manifest, pickle opcode scanner, typosquat guard)."""
import hashlib
import io
import pickletools
from dataclasses import dataclass

APPROVED_PACKAGES = ("transformers", "safetensors", "pydantic", "tiktoken")
DANGEROUS_PICKLE_OPS = frozenset({"GLOBAL", "STACK_GLOBAL", "REDUCE", "BUILD", "INST", "OBJ", "NEWOBJ"})


def levenshtein(a: str, b: str) -> int:
    dp = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev, dp[0] = dp[0], i
        for j, cb in enumerate(b, 1):
            cur = dp[j]
            dp[j] = prev if ca == cb else 1 + min(prev, dp[j], dp[j - 1])
            prev = cur
    return dp[-1]


def scan_pickle_opcodes(blob: bytes) -> list[str]:
    found: list[str] = []
    for op, arg, _pos in pickletools.genops(io.BytesIO(blob)):
        if op.name in DANGEROUS_PICKLE_OPS:
            found.append(f"{op.name}({arg})")
    return found


@dataclass(frozen=True)
class ModelArtifact:
    name: str
    revision: str
    fmt: str  # "safetensors" | "pickle"
    payload: bytes
    expected_sha256: str
    trust_remote_code: bool = False


def verify_model_artifact(art: ModelArtifact) -> tuple[bool, str]:
    if len(art.revision) != 40 or art.revision in {"main", "latest"}:
        return False, f"unpinned_revision:{art.revision}"
    if art.trust_remote_code:
        return False, "remote_code_execution_enabled"
    if art.fmt != "safetensors":
        ops = scan_pickle_opcodes(art.payload)
        return False, f"unsafe_format:{art.fmt}:ops={ops}"
    actual = hashlib.sha256(art.payload).hexdigest()
    if actual != art.expected_sha256:
        return False, "sha256_mismatch"
    return True, "verified"


def check_package_name(pkg: str, approved: tuple[str, ...] = APPROVED_PACKAGES) -> tuple[str, str]:
    closest = min(approved, key=lambda p: levenshtein(pkg, p))
    dist = levenshtein(pkg, closest)
    if dist == 0:
        return "APPROVED", closest
    if dist <= 2:
        return "SUSPECT_TYPOSQUAT", f"{closest}(d={dist})"
    return "UNLISTED", ""


def run_tests() -> None:
    weights = b'{"__metadata__": {"format": "safetensors"}}'
    good_sha = hashlib.sha256(weights).hexdigest()
    commit = "a" * 40

    ok, reason = verify_model_artifact(ModelArtifact("llama", commit, "safetensors", weights, good_sha))
    assert ok and reason == "verified"

    # Unpinned branch rejected
    ok_main, r_main = verify_model_artifact(ModelArtifact("llama", "main", "safetensors", weights, good_sha))
    assert not ok_main and "unpinned_revision" in r_main

    # trust_remote_code=True rejected
    ok_rc, r_rc = verify_model_artifact(ModelArtifact("llama", commit, "safetensors", weights, good_sha, trust_remote_code=True))
    assert not ok_rc and r_rc == "remote_code_execution_enabled"

    # Tampered weights rejected
    ok_tamper, r_tamper = verify_model_artifact(ModelArtifact("llama", commit, "safetensors", weights + b"!", good_sha))
    assert not ok_tamper and r_tamper == "sha256_mismatch"

    # Malicious pickle opcodes detected statically
    crafted_pickle = b"\x80\x04cos\nsystem\n."
    ok_pkl, r_pkl = verify_model_artifact(ModelArtifact("bad", commit, "pickle", crafted_pickle, "0" * 64))
    assert not ok_pkl and "GLOBAL(os system)" in r_pkl

    # Typosquat check
    assert check_package_name("safetensors")[0] == "APPROVED"
    assert check_package_name("safetens0rs") == ("SUSPECT_TYPOSQUAT", "safetensors(d=1)")
    assert check_package_name("transformres") == ("SUSPECT_TYPOSQUAT", "transformers(d=2)")
    assert check_package_name("requests")[0] == "UNLISTED"


def main() -> None:
    run_tests()
    weights = b'{"__metadata__": {"format": "safetensors"}}'
    good_sha = hashlib.sha256(weights).hexdigest()
    commit = "a" * 40
    print("Valid safetensors:", verify_model_artifact(ModelArtifact("llama", commit, "safetensors", weights, good_sha)))
    print("Tampered bytes:   ", verify_model_artifact(ModelArtifact("llama", commit, "safetensors", weights + b"!", good_sha)))
    print("Pickle payload:   ", verify_model_artifact(ModelArtifact("bad", commit, "pickle", b"\x80\x04cos\nsystem\n.", "0" * 64)))
    for pkg in ("safetensors", "safetens0rs", "transformres", "requests"):
        print(f"Package {pkg:<13} -> {check_package_name(pkg)}")
    print("All unit tests passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Valid safetensors: (True, 'verified')
Tampered bytes:    (False, 'sha256_mismatch')
Pickle payload:    (False, "unsafe_format:pickle:ops=['GLOBAL(os system)']")
Package safetensors   -> ('APPROVED', 'safetensors')
Package safetens0rs   -> ('SUSPECT_TYPOSQUAT', 'safetensors(d=1)')
Package transformres  -> ('SUSPECT_TYPOSQUAT', 'transformers(d=2)')
Package requests      -> ('UNLISTED', '')
All unit tests passed.
```

---

## Common mistakes and debugging

- **Using `trust_remote_code=True` in production:** Even if weights are in `safetensors`, `trust_remote_code=True` downloads and executes arbitrary `.py` modeling files from the hub repo. *Fix:* Pin the exact 40-char commit hash and vendor/review the modeling code in your own repo.
- **Forgetting `weights_only=True` when legacy `.pt` files are unavoidable:** PyTorch's `torch.load(..., weights_only=True)` restricts unpickling to tensor types. *Fix:* Migrate checkpoints to `safetensors` and use `weights_only=True` only as a temporary bridge.
- **Pulling `latest` tags or `main` branches:** Mutable tags let an upstream push silently change production behavior or inject malware. *Fix:* Pin Docker base images by `@sha256:...`, Hugging Face repos by full 40-char commit SHA, and Python dependencies via `uv.lock` / `pip --require-hashes`.
- **Ignoring dataset and adapter provenance:** A malicious LoRA adapter or fine-tuning dataset can implant backdoor triggers even when the base model is clean. *Fix:* Verify SHA-256 digests and provenance metadata on datasets and adapters too.
- **Running third-party MCP servers with host credentials:** Installing a community MCP plugin directly in your agent environment gives it access to local env vars and filesystem secrets. *Fix:* Pin plugin versions and run them in isolated containers with minimal, scoped tokens.

---

## Interview practice

<details>
<summary><strong>1. Why is loading a `.pkl` or legacy `.pt` checkpoint dangerous?</strong></summary>

Python's `pickle` format is a stack-based virtual machine whose opcodes (`GLOBAL`, `REDUCE`, `STACK_GLOBAL`) can import arbitrary modules and call functions like `os.system` during deserialization—before your code even inspects the returned object.
</details>

<details>
<summary><strong>2. How does `safetensors` eliminate pickle deserialization attacks?</strong></summary>

A `safetensors` file consists solely of a JSON header describing tensor shapes/dtypes/offsets followed by raw contiguous tensor bytes. The loader parses JSON and maps byte slices without any code-execution opcodes.
</details>

<details>
<summary><strong>3. What does `trust_remote_code=True` do, and how should you handle it in production?</strong></summary>

It allows the loader to download and execute custom Python files from a remote model repository. In production, audit the code once, vendor it into your own version-controlled codebase, or pin the exact immutable git commit SHA after security review.
</details>

<details>
<summary><strong>4. How do you defend against typosquatting and dependency confusion in Python AI projects?</strong></summary>

Use a private artifact proxy/mirror, pin all dependencies with cryptographic hashes in a lockfile (`pip install --require-hashes` or `uv.lock`), and run CI checks that flag unlisted or near-miss package names.
</details>

<details>
<summary><strong>5. What is an AI Bill of Materials (AIBOM), and what should it record beyond a standard SBOM?</strong></summary>

An AIBOM extends a traditional software BOM (packages and container layers) to include exact model weight identifiers (`model_id@commit_sha` and SHA-256), LoRA/adapter digests, tokenizer versions, training/evaluation dataset provenance, and license/usage restrictions.
</details>

<details>
<summary><strong>6. How can a compromised fine-tuning dataset or LoRA adapter attack a clean base model?</strong></summary>

Through **data/model poisoning** (OWASP LLM04): an attacker inserts trigger phrases paired with malicious outputs or backdoor behaviors. Even if the base weights are verified, merging an untrusted LoRA adapter can implant the backdoor, which is why adapters and datasets require the same provenance and red-team verification as base models.
</details>

<details>
<summary><strong>7. Why is an air-gapped or mirrored internal artifact registry recommended for production inference?</strong></summary>

Downloading weights or packages directly from public hubs at container startup exposes production to upstream deletions, rate limits, DNS/TLS interception, and mutable-tag tampering. Mirroring verified artifacts into an internal signed registry guarantees reproducible, auditable deployments.
</details>

---

> [!cheatsheet] AI Supply Chain — Quick Reference
> ### 1. Model & Data Integrity
> - Use `safetensors` (avoid `.pkl` / `.bin`; if `.pt` is required, use `weights_only=True`).
> - Pin models and datasets by exact **commit SHA** and verify **SHA-256** checksums.
> - Disable `trust_remote_code=True` in production or vendor audited code.
>
> ### 2. Packages & Plugins
> - Enforce lockfiles with hashes (`--require-hashes`, `uv.lock`).
> - Scan `requirements` for typosquats and unapproved third-party MCP/tool plugins.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Supply Chain Quiz](/practice/quiz/genai-23-05-supply-chain-models-packages-and-data/).

<details>
<summary><strong>1. Why did `scan_pickle_opcodes` flag `GLOBAL(os system)` without executing the payload?</strong></summary>

`pickletools.genops()` parses the bytecode stream statically, allowing inspection of dangerous opcodes without invoking `pickle.loads()`.
</details>

<details>
<summary><strong>2. What makes `safetensors` safer than `.pkl` for storing model weights?</strong></summary>

It stores only a JSON metadata header and raw tensor byte buffers, with no arbitrary code-execution opcodes.
</details>

<details>
<summary><strong>3. Why is pinning a Hugging Face model to `"main"` unsafe for production?</strong></summary>

`"main"` is a mutable branch pointer; an upstream push or compromised maintainer account can silently alter the weights or code on the next deploy.
</details>

<details>
<summary><strong>4. What did the Levenshtein distance check catch for `safetens0rs`?</strong></summary>

An edit distance of `1` from the approved package `safetensors`, flagging it as a likely typosquat.
</details>

<details>
<summary><strong>5. True or False: Using `safetensors` protects you even if you pass `trust_remote_code=True` to load unpinned custom Python files.</strong></summary>

False. `trust_remote_code=True` executes `.py` files from the remote repository regardless of the weight format.
</details>

<details>
<summary><strong>6. How do you ensure `pip` installs the exact package bytes that passed CI?</strong></summary>

Pin exact versions with SHA-256 hashes in a lockfile and install with `--require-hashes` (or `uv sync --locked`).
</details>

---

## References

- [OWASP LLM03: Supply Chain](https://genai.owasp.org/llmrisk/llm03-supply-chain/) — vulnerabilities in third-party models, datasets, and packages.
- [PyTorch `torch.load` Security Note (`weights_only`)](https://pytorch.org/docs/stable/generated/torch.load.html) — why `pickle` is unsafe for untrusted checkpoints.
- [Hugging Face Safetensors Documentation](https://huggingface.co/docs/safetensors/index) — zero-copy, code-execution-free tensor serialization format.
- [Python `pickletools` Documentation](https://docs.python.org/3/library/pickletools.html) — static inspection of pickle opcode streams.

---

## Summary

Securing the AI supply chain means treating model weights, datasets, packages, and agent plugins with the same rigor as production binaries: ban untrusted pickle deserialization in favor of `safetensors`, pin immutable commit SHAs and SHA-256 digests, and enforce hash-locked dependencies.

---

Previous: [Data Privacy and Sensitive Information](../04-data-privacy-and-sensitive-information/README.md) · Next: [AI Governance: Policy, Audits and Regulation](../06-ai-governance-policy-audits-and-regulation/README.md) · Track overview: [Track: AI Security and Governance](../README.md)
