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

### Worked example: Pickle opcodes vs. Safetensors and SHA-256 pinning

1. **SHA-256 verification:** A valid Safetensors header `{"__metadata__": {"format": "safetensors"}}` has a known SHA-256 digest. Appending a single byte (`!`) changes the hash completely (`False`), blocking tampered artifacts before loading.
2. **Pickle opcode inspection:** Python's `pickletools.genops()` disassembles a pickle stream without executing it. On a crafted 14-byte payload (`b"\x80\x04cos\nsystem\n."`), `pickletools` immediately flags `GLOBAL('os system')`—proving the file attempts code execution on load.
3. **Typosquatting detection:** Comparing requested packages against an approved allowlist using Levenshtein edit distance flags `safetens0rs` (`distance = 1` from `safetensors`) and `transformres` (`distance = 2` from `transformers`) before `pip install` runs.

---

## Build it step by step

Let's write a pure-Python supply-chain verifier that checks SHA-256 artifact manifests, disassembles pickle opcodes safely with `pickletools`, and detects typosquatted package names.

### Step 1: Verify hashes, scan pickle opcodes, and check package names

Run `lesson05_supply_chain.py` (Python 3 stdlib `hashlib`, `io`, `pickletools`):

```python
"""Lesson 05: Model SHA-256 pinning, pickle opcode inspection, and typosquat check."""
import hashlib
import io
import pickletools

APPROVED_PACKAGES = ["transformers", "safetensors", "pydantic", "tiktoken"]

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
    dangerous = {"GLOBAL", "STACK_GLOBAL", "REDUCE", "BUILD", "INST", "OBJ", "NEWOBJ"}
    found = []
    for op, arg, _pos in pickletools.genops(io.BytesIO(blob)):
        if op.name in dangerous:
            found.append(f"{op.name}({arg})")
    return found

def verify_artifact(data: bytes, expected_sha256: str) -> bool:
    return hashlib.sha256(data).hexdigest() == expected_sha256

def main() -> None:
    safe_weights = b'{"__metadata__": {"format": "safetensors"}}'
    pinned_hash = hashlib.sha256(safe_weights).hexdigest()
    print(f"Artifact verify (valid):    {verify_artifact(safe_weights, pinned_hash)}")
    print(f"Artifact verify (tampered): {verify_artifact(safe_weights + b'!', pinned_hash)}")

    crafted_pickle = b"\x80\x04cos\nsystem\n."
    ops = scan_pickle_opcodes(crafted_pickle)
    print(f"Pickle dangerous opcodes:   {ops}")

    candidates = ["safetensors", "safetens0rs", "transformres", "requests"]
    print("\nPackage typosquatting check:")
    for pkg in candidates:
        closest = min(APPROVED_PACKAGES, key=lambda p: levenshtein(pkg, p))
        dist = levenshtein(pkg, closest)
        status = "APPROVED" if dist == 0 else (f"SUSPECT_TYPOSQUAT(of={closest}, d={dist})" if dist <= 2 else "UNLISTED")
        print(f"  {pkg:<14} -> {status}")

if __name__ == "__main__":
    main()
```

Observed output:

```text
Artifact verify (valid):    True
Artifact verify (tampered): False
Pickle dangerous opcodes:   ['GLOBAL(os system)']

Package typosquatting check:
  safetensors    -> APPROVED
  safetens0rs    -> SUSPECT_TYPOSQUAT(of=safetensors, d=1)
  transformres   -> SUSPECT_TYPOSQUAT(of=transformers, d=2)
  requests       -> UNLISTED
```

---

## Common mistakes and debugging

- **Using `trust_remote_code=True` in production:** Even if weights are in `safetensors`, `trust_remote_code=True` downloads and executes arbitrary `.py` modeling files from the hub repo. Pin the exact commit hash and vendor/review the modeling code in your own repo.
- **Forgetting `weights_only=True` when legacy `.pt` files are unavoidable:** PyTorch's `torch.load(..., weights_only=True)` restricts unpickling to tensor types, though migrating to `safetensors` is still safer.
- **Pulling `latest` tags or `main` branches:** Always pin Docker base images by `@sha256:...`, Hugging Face repos by full 40-char git commit SHA, and Python dependencies via `uv.lock` / `pip --require-hashes`.
- **Ignoring dataset and adapter provenance:** A malicious LoRA adapter or fine-tuning dataset can implant backdoor triggers even when the base model is clean.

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
