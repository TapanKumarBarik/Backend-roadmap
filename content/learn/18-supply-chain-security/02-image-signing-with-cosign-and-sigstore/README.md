# Image Signing with cosign and Sigstore

<!-- hero: hld -->
**Track 18: Supply Chain Security · Lesson 3 of 9** · Prerequisites: Supply-chain threat model & digest pinning (Module 00), SBOMs (Module 01), OIDC secretless CI (`10-ci-cd/07`), and secret-liability hygiene (`11-container-security/02`)

> [!sixty]
> 1. **Signatures bind to immutable `@sha256:` digests, never mutable tags.** Any byte change invalidates the signature, stopping tag-swap and registry-tampering attacks.
> 2. **Keyless Sigstore removes standing private keys.** CI uses its OIDC token to get a 10-minute Fulcio certificate, signs the digest, logs to Rekor, and discards the ephemeral key.
> 3. **Rekor makes 10-minute certificates verifiable for years.** Its append-only transparency log issues a Signed Entry Timestamp proving the signature was created while the cert was valid.
> 4. **In keyless verification, identity is the policy.** Always pin *both* `--certificate-identity` (or `-regexp`) and `--certificate-oidc-issuer`; omitting either allows foreign identities to pass.
> 5. **Signing proves authenticity, not safety.** A validly signed image can still contain critical CVEs—you need both scanning and signing.

> [!TIP]
> **The Golden Rule of Image Signing:** Always sign the immutable **`@sha256:` digest** (never a mutable tag), standardize on **keyless Sigstore signing via CI OIDC** so no long-lived private key exists to leak or rotate, and pin **both `--certificate-identity` (or `-regexp`) and `--certificate-oidc-issuer`** at verification time — omitting either allows any valid Fulcio identity to sign your images.

## Roadmap

Long-lived signing keys stored in CI secrets create the exact catastrophic leak and rotation liability that secretless OIDC eliminated for cloud logins.

After this lecture you will be able to:
- Explain how Cosign, Fulcio, and Rekor work together to enable keyless OIDC signing without standing private keys.
- Sign and verify container image digests with `cosign` and inspect `.sig` OCI artifacts with `cosign tree`.
- Pin both `--certificate-identity` (or anchored `-regexp`) and `--certificate-oidc-issuer` to prevent cross-org or cross-issuer bypasses.
- Diagnose identity/issuer mismatch errors and registry garbage-collection pitfalls.

> [!key]
> Keyless signing replaces a leak-prone private key with a short-lived Fulcio certificate bound to your CI workflow's OIDC identity and timestamped in Rekor.

<!-- play: learn-supply-chain-slsa-lab -->

---

## Why This Matters

Module 00's second question was **is it authentic and unmodified?** — STRIDE's Tampering category, the exact gap track 11 module 01 previewed and said track 18 owns. A signature is the answer: after building, you cryptographically prove *this exact image came from us and hasn't been altered*, and later (module 05) admission control refuses to run anything that can't prove it. This is the control that stops the poisoned-base and tampered-image attacks from module 00 even when the image would scan clean, because a swapped image no longer carries a valid signature. This module makes signing real with **cosign**, and introduces the idea that changed the practice entirely — **keyless signing**, where you never manage a private key at all.

---

## 1. Architectural Mental Model: Keyless Sigstore Signing & Verification

Keyless signing replaces static, leak-prone signing keys with a short-lived ephemeral keypair bound to a verified OIDC workflow identity by **Fulcio**, stamped into **Rekor's** immutable transparency log so signatures stay verifiable years after the 10-minute certificate expires, and stored right alongside the image in your **OCI registry**:

**Step 1: Keyless OIDC Signing & Logging**

```mermaid
flowchart LR
    Job["CI Job\n(OIDC + Ephem Key)"]
    Fulcio["Fulcio CA\n(10-min OIDC Cert)"]
    Rekor["Rekor Log\n(Append-Only Audit)"]
    OCI["OCI Registry\n(app@sha256 + .sig)"]
    Zero["Ephemeral Key\nDiscarded"]

    Job -->|1. OIDC + pubkey| Fulcio
    Fulcio -->|2. Short cert| Job
    Job -->|3a. Log cert + sig| Rekor
    Job -->|3b. Push .sig| OCI
    Job -->|4. Discard key| Zero
```

**Step 2: Digest & Inclusion Verification**

```mermaid
flowchart TD
    OCI["OCI Registry\n(Image Digest + .sig)"]
    Rekor["Rekor Transparency Log\n(Inclusion Proof + Timestamp)"]
    Verify["cosign verify\n(Pins Identity + Issuer + Rekor)"]

    OCI -->|Reads digest + .sig| Verify
    Rekor -->|Cryptographic proof| Verify
```

### What signing an image actually does

Signing binds a cryptographic signature to an image's **digest** — the immutable `sha256:` content identifier from module 00, *not* its tag. The signer computes a signature over the digest with a private key; anyone with the corresponding public key (or, for keyless, the transparency-log record) can **verify** that:

- the image content is exactly what was signed (integrity — any byte change breaks it), and
- it was signed by a specific identity you trust (authenticity).

Crucially, signing says **nothing** about whether the image is *safe* — a validly signed image can be riddled with CVEs. This is the "scanning vs signing" split track 11 drew, now from the signing side: scan answers "is it safe," signature answers "is it authentic." You need both, and module 05 enforces both at admission time.

### cosign and the Sigstore project

**cosign** (from the **Sigstore** project, an OpenSSF effort) is the de-facto tool for signing container images and other OCI artifacts. It stores signatures **in the registry, alongside the image** — a signature is itself a small OCI object tagged by the image's digest — so your existing ACR/registry is also your signature store; there's no separate infrastructure. Sigstore has three pieces you'll meet:

- **cosign** — the CLI you run to sign and verify.
- **Fulcio** — a certificate authority that issues *short-lived* signing certificates tied to an identity (the heart of keyless, below).
- **Rekor** — a public, append-only **transparency log** that records every signature, so a signature can be verified later even though the certificate that made it has long expired.

This mirrors track 10/11's OIDC theme: just as secretless CI traded long-lived credentials for short-lived, identity-scoped tokens, keyless signing trades a long-lived signing key for a short-lived, identity-bound certificate.

### Traditional key-based signing (and why the key is the problem)

The classic model: `cosign generate-key-pair` produces a private key (`cosign.key`) and public key (`cosign.pub`). You sign with the private key and distribute the public key to verifiers.

- **Pro:** conceptually simple, no external services required, works air-gapped.
- **Con — and it's the big one:** you now own a **long-lived private key**. It must be stored somewhere (a KMS, a secret in CI), rotated, access-controlled, and *never leaked*. A leaked signing key is catastrophic: an attacker can sign malicious images that pass every verification. This is the same long-lived-credential liability track 10 module 07 and track 11 module 02 warned about, now applied to signing keys.

cosign supports key-based signing backed by a KMS (including Azure Key Vault), which mitigates but doesn't eliminate the "there is a standing key to protect" problem. Keyless removes the standing key entirely.

### Keyless signing via OIDC identity

**Keyless signing** eliminates the long-lived key. The flow, when your CI job signs:

1. cosign obtains an **OIDC identity token** — from GitHub Actions this is the same workflow OIDC token you used in track 10 for secretless Azure login; for a human it's an interactive "log in with Google/GitHub" flow.
2. cosign sends that token to **Fulcio**, which verifies the identity and issues a **short-lived certificate** (valid ~10 minutes) binding a freshly-generated ephemeral key to that identity (e.g. `repo:myorg/myrepo:ref:refs/heads/main` for a GitHub workflow).
3. cosign signs the image digest with the ephemeral key and records the signature + certificate in **Rekor**, the transparency log.
4. The ephemeral private key is **discarded**. There is no key to leak, store, or rotate.

Verification later checks: the signature is valid, the certificate was issued by Fulcio, the signing **identity matches what you expect**, and the entry is in Rekor. This is the model this track and the capstone standardize on, because it matches the OIDC-based, keyless CI you already built in track 10 — the CI job's *identity* is what signs, not a secret it holds.

### Verifying: identity is the policy

For keyless, verification isn't "do I have the right public key?" — there's no standing key. Instead you assert **which identity** was allowed to sign, via two required checks:

- `--certificate-identity` (or `--certificate-identity-regexp`) — *who* signed, e.g. the exact GitHub workflow URL/ref, or `you@example.com`.
- `--certificate-oidc-issuer` — *which issuer* vouched for that identity, e.g. `https://token.actions.githubusercontent.com` for GitHub Actions or `https://accounts.google.com` for a Google login.

Both must be pinned. A signature that's cryptographically valid but was made by the *wrong* identity (or vouched for by the wrong issuer) must be **rejected** — otherwise anyone who can get *any* Fulcio certificate could sign your images. This "identity-is-the-policy" idea is exactly what module 05's admission controller encodes: "only images signed by *this* workflow identity may run." You'll deliberately trigger an identity-mismatch failure in the exercises, because getting this wrong is the most common keyless-verification bug.

> [!model]
> Think of keyless Sigstore signing like **notarizing a document with a single-use stamp**: Fulcio checks your CI passport (OIDC token) and issues a 10-minute notary stamp, Rekor records the timestamp in a public ledger, and you shred the stamp immediately afterward—leaving zero private keys for an attacker to steal.

> [!pitfall]
> **Using an unanchored `--certificate-identity-regexp` like `.*ci\.yml.*` or omitting `--certificate-oidc-issuer`.** Any public GitHub repository with a `ci.yml` workflow can obtain a valid Fulcio certificate and pass verification unless you anchor the exact organization, repository, workflow path, and OIDC issuer.

---

## 2. Taxonomic Comparison & Command Reference

### Image Signing Modes Comparison

| Dimension | Keyless OIDC (Fulcio + Rekor) | Cloud KMS (`azurekms://` / AWS KMS) | Static Local Keypair (`cosign.key`) |
|---|---|---|---|
| **Private Key Lifespan** | ~10 minutes in RAM, then discarded | Long-lived key inside HSM/Vault | Long-lived encrypted file on disk / CI secret |
| **Secret Distribution / Rotation** | None (public TUF root + OIDC identity policy) | Distribute public key + manage KMS IAM & rotation | High operational toil; key leak requires fleet-wide re-key |
| **Air-Gapped Support** | Requires private Sigstore or bundle offline verify | Works if KMS endpoint reachable | Full offline / air-gapped signing & verification |
| **Verifier Policy Anchor** | `--certificate-identity` + `--certificate-oidc-issuer` | `--key azurekms://...` or exported `.pub` | `--key cosign.pub` |
| **Recommended Role** | **Production CI/CD standard (Capstone)** | Regulated / private enterprise environments | Local learning labs & air-gapped bootstrap |

### Sigstore Component Roles

| Component / Artifact | Responsibility | Trust Verification Mechanism |
|---|---|---|
| **cosign CLI** | Generates signatures/attestations and verifies policy | Resolves digest, validates Fulcio chain & Rekor SET via TUF |
| **Fulcio** | Short-lived OIDC code-signing Certificate Authority | Cert SAN holds OIDC subject; extension OIDs encode OIDC issuer |
| **Rekor** | Public append-only Merkle transparency log | Signed Entry Timestamp (SET) proves signature existed within cert's 10-min window |
| **`.sig` OCI Artifact** | Registry object named `sha256-<hex>.sig` | Travels inside ACR/Docker Registry alongside image manifest |

### Command reference

| Command | What it does | Example |
|---|---|---|
| `cosign generate-key-pair` | Creates a `cosign.key`/`cosign.pub` pair (key-based mode) | `cosign generate-key-pair` |
| `cosign sign --key cosign.key <img@digest>` | Signs an image with a private key | `cosign sign --key cosign.key myreg.azurecr.io/app@sha256:...` |
| `cosign verify --key cosign.pub <img>` | Verifies a key-based signature | `cosign verify --key cosign.pub myreg.azurecr.io/app:1.0` |
| `cosign sign <img@digest>` | **Keyless** sign (prompts OIDC / uses CI token) | `COSIGN_EXPERIMENTAL=1 cosign sign myreg.azurecr.io/app@sha256:...` |
| `cosign verify --certificate-identity ... --certificate-oidc-issuer ... <img>` | Verifies a keyless signature against an expected identity | see breakdown below |
| `cosign tree <img>` | Shows all signatures/attestations attached to an image | `cosign tree myreg.azurecr.io/app:1.0` |
| `cosign triangulate <img>` | Prints the registry ref where the signature is stored | `cosign triangulate myreg.azurecr.io/app:1.0` |
| `cosign initialize` | Refreshes Sigstore trust roots (TUF) locally | `cosign initialize` |
| `crane digest <img>` | Resolves a tag to the digest you should sign | `crane digest myreg.azurecr.io/app:1.0` |

Flag breakdown for keyless verify:
`cosign verify --certificate-identity-regexp 'https://github.com/myorg/.+' --certificate-oidc-issuer https://token.actions.githubusercontent.com myreg.azurecr.io/app:1.0`

- `verify` — check signatures on an image and print the verified payload; exits non-zero if no signature satisfies the checks (this is the gate module 05 automates).
- `--certificate-identity-regexp 'https://github.com/myorg/.+'` — *who* is allowed to have signed. Use the exact identity with `--certificate-identity` when you can; the regexp form is for "any workflow in my org." Getting this wrong (too loose, or not matching) is the #1 keyless failure.
- `--certificate-oidc-issuer https://token.actions.githubusercontent.com` — *which* OIDC issuer must have vouched for that identity. Pins the trust to GitHub Actions' issuer specifically; a signature from the same identity string but a different issuer is rejected.
- `<image>` — the image to verify; cosign resolves its digest and looks up the signature stored alongside it in the registry.

Flag breakdown for `cosign sign --key azurekms://<vault>.vault.azure.net/<key> <img@digest>`:

- `--key azurekms://...` — sign using a key held in **Azure Key Vault** instead of a local file, so the private key never leaves the KMS (the track 07/11 Key Vault pattern applied to signing). Still a *standing* key — better protected than a file, but not keyless.
- `<img@digest>` — always sign the **digest**, not a tag, so the signature binds to immutable content (module 00).

---

## 3. Production War Story Post-Mortem

- **Incident:** `SEV-2` — Over-Permissive Regexp Identity Policy Permits External Fork Image Signature in Staging Cluster
- **Detection / Resolution Time:** 3 hours via Rekor log anomaly alert / 45 minutes to tighten identity policy and redeploy
- **Impact:** An unreviewed feature branch build signed from an external developer repository passed deployment verification in staging after an engineer relaxed identity matching with `--certificate-identity-regexp '.*ci\.yml.*'`.

### What Happened

To unblock a failing pipeline where a branch rename broke verification, an engineer modified the verification wrapper script to use `--certificate-identity-regexp '.*ci\.yml.*'` and omitted strict org/repository prefix anchoring. Days later, during a pen-test drill, an auditor pushed an image signed with a personal GitHub Actions workflow named `ci.yml` on an unrelated public repository (`attacker/sandbox/.github/workflows/ci.yml@refs/heads/main`). Because Fulcio validly signed the OIDC token from GitHub Actions and Rekor recorded it, the permissive verifier accepted the foreign image:

**Phase 1: Rogue OIDC Cert & Signature**

```mermaid
sequenceDiagram
    participant Rogue as External GitHub Repo
    participant Fulcio as Fulcio CA
    participant Rekor as Rekor Log

    Rogue->>Fulcio: Auth with personal OIDC (ci.yml)
    Fulcio-->>Rogue: Issue valid 10-min certificate
    Rogue->>Rekor: Publish signature for rogue digest
```

**Phase 2: Permissive Regex Bypass**

```mermaid
sequenceDiagram
    participant Rekor as Rekor Log
    participant Gate as Permissive Verifier
    participant Stage as Staging Cluster

    Gate->>Rekor: Fetch cert SAN & inclusion proof
    Gate->>Gate: Regex .*ci.yml.* matches SAN
    Gate-->>Stage: Admit rogue image (wrong org)
```

### Root Cause Analysis

1. **Unanchored identity regexp:** Using `.*ci\.yml.*` matched *any* repository path containing `ci.yml`, completely neutralizing organizational identity isolation.
2. **Confusion between cryptographic validity and policy trust:** A valid Fulcio signature only proves *who* signed; without strict org, repo, workflow, and ref pinning, *anyone* with a GitHub account has a valid Fulcio certificate.

### The Fix & Architectural Hardening

1. Replaced all loose regular expressions with exact workflow and branch pins (`--certificate-identity 'https://github.com/myorg/payments/.github/workflows/release.yml@refs/heads/main'`) or strictly anchored organization prefixes (`^https://github\.com/myorg/`).
2. Always paired identity pinning with `--certificate-oidc-issuer https://token.actions.githubusercontent.com` in both CI checks and admission policies (Module 05).

---

## 4. Multi-Language Production Implementation

Before admitting an image in production, verification logic enforces four sequential guarantees: **(1)** tag resolution/validation against an immutable `@sha256:` digest, **(2)** cryptographic signature check over the digest payload, **(3)** strict Fulcio SAN `--certificate-identity` + `--certificate-oidc-issuer` match, and **(4)** Rekor Signed Entry Timestamp (`integratedTime`) falling inside Fulcio's 10-minute `[NotBefore, NotAfter]` validity window.

````carousel
```go
package sigstoregate

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
)

var digestRefRe = regexp.MustCompile(`^.+@sha256:[0-9a-f]{64}$`)

type KeylessBundle struct {
	ImageRef            string
	SignedDigest        string
	CertIdentitySAN     string
	CertOidcIssuer      string
	CertNotBefore       time.Time
	CertNotAfter        time.Time
	RekorIntegratedTime time.Time
	SignatureValid      bool
	RekorProofValid     bool
}

type VerifyPolicy struct {
	AllowedIdentityPrefix string
	RequiredOidcIssuer    string
}

func VerifyKeylessBundle(bundle KeylessBundle, policy VerifyPolicy) error {
	if !digestRefRe.MatchString(bundle.ImageRef) {
		return fmt.Errorf("image ref %q must be pinned by @sha256:<64-hex> digest", bundle.ImageRef)
	}
	actualDigest := strings.SplitN(bundle.ImageRef, "@", 2)[1]
	if actualDigest != bundle.SignedDigest {
		return fmt.Errorf("digest mismatch: requested %s, signature covers %s", actualDigest, bundle.SignedDigest)
	}
	if !bundle.SignatureValid || !bundle.RekorProofValid {
		return errors.New("cryptographic signature or Rekor inclusion proof invalid")
	}
	if bundle.CertOidcIssuer != policy.RequiredOidcIssuer {
		return fmt.Errorf("OIDC issuer mismatch: got %q, want %q", bundle.CertOidcIssuer, policy.RequiredOidcIssuer)
	}
	if !strings.HasPrefix(bundle.CertIdentitySAN, policy.AllowedIdentityPrefix) {
		return fmt.Errorf("identity mismatch: %q rejected by policy prefix %q", bundle.CertIdentitySAN, policy.AllowedIdentityPrefix)
	}
	if bundle.RekorIntegratedTime.Before(bundle.CertNotBefore) || bundle.RekorIntegratedTime.After(bundle.CertNotAfter) {
		return errors.New("Rekor integratedTime lies outside Fulcio ephemeral certificate validity window")
	}
	return nil
}
```
<!-- slide -->
```typescript
const DIGEST_REF_RE = /^.+@sha256:[0-9a-f]{64}$/;

export interface KeylessBundle {
  imageRef: string;
  signedDigest: string;
  certIdentitySan: string;
  certOidcIssuer: string;
  certNotBefore: Date;
  certNotAfter: Date;
  rekorIntegratedTime: Date;
  signatureValid: boolean;
  rekorProofValid: boolean;
}

export interface VerifyPolicy {
  exactIdentity?: string;
  identityRegex?: RegExp;
  requiredOidcIssuer: string;
}

export function verifyKeylessBundle(bundle: KeylessBundle, policy: VerifyPolicy): void {
  if (!DIGEST_REF_RE.test(bundle.imageRef)) {
    throw new Error(`Image ref '${bundle.imageRef}' must be pinned to @sha256:<64-hex>`);
  }
  const digest = bundle.imageRef.split("@", 2)[1];
  if (digest !== bundle.signedDigest) {
    throw new Error(`Digest mismatch: expected ${digest}, signature covers ${bundle.signedDigest}`);
  }
  if (!bundle.signatureValid || !bundle.rekorProofValid) {
    throw new Error("Cryptographic signature or Rekor SET proof verification failed");
  }
  if (bundle.certOidcIssuer !== policy.requiredOidcIssuer) {
    throw new Error(`Issuer mismatch: got '${bundle.certOidcIssuer}', expected '${policy.requiredOidcIssuer}'`);
  }
  const idMatches = policy.exactIdentity
    ? bundle.certIdentitySan === policy.exactIdentity
    : Boolean(policy.identityRegex?.test(bundle.certIdentitySan));
  if (!idMatches) {
    throw new Error(`Certificate identity '${bundle.certIdentitySan}' rejected by policy`);
  }
  if (
    bundle.rekorIntegratedTime < bundle.certNotBefore ||
    bundle.rekorIntegratedTime > bundle.certNotAfter
  ) {
    throw new Error("Rekor log timestamp lies outside ephemeral Fulcio certificate window");
  }
}
```
<!-- slide -->
```python
from dataclasses import dataclass
from datetime import datetime
import re

DIGEST_REF_RE = re.compile(r"^.+@sha256:[0-9a-f]{64}$")


@dataclass(frozen=True)
class KeylessBundle:
    image_ref: str
    signed_digest: str
    cert_identity_san: str
    cert_oidc_issuer: str
    cert_not_before: datetime
    cert_not_after: datetime
    rekor_integrated_time: datetime
    signature_valid: bool
    rekor_proof_valid: bool


@dataclass(frozen=True)
class VerifyPolicy:
    identity_pattern: re.Pattern[str]
    required_oidc_issuer: str


def verify_keyless_bundle(bundle: KeylessBundle, policy: VerifyPolicy) -> None:
    if not DIGEST_REF_RE.match(bundle.image_ref):
        raise ValueError(f"Mutable ref rejected ({bundle.image_ref}): @sha256 digest required")
    digest = bundle.image_ref.split("@", 1)[1]
    if digest != bundle.signed_digest:
        raise PermissionError(f"Digest mismatch: target {digest} != signed {bundle.signed_digest}")
    if not (bundle.signature_valid and bundle.rekor_proof_valid):
        raise PermissionError("Invalid signature or missing Rekor transparency proof")
    if bundle.cert_oidc_issuer != policy.required_oidc_issuer:
        raise PermissionError(
            f"OIDC issuer mismatch: got {bundle.cert_oidc_issuer!r}, want {policy.required_oidc_issuer!r}"
        )
    if not policy.identity_pattern.fullmatch(bundle.cert_identity_san):
        raise PermissionError(f"Certificate identity {bundle.cert_identity_san!r} denied by policy")
    if not (bundle.cert_not_before <= bundle.rekor_integrated_time <= bundle.cert_not_after):
        raise PermissionError("Rekor integratedTime falls outside Fulcio 10-minute certificate window")
```
<!-- slide -->
```csharp
using System.Text.RegularExpressions;

namespace SupplyChain.Signing;

public sealed record KeylessBundle(
    string ImageRef,
    string SignedDigest,
    string CertIdentitySan,
    string CertOidcIssuer,
    DateTimeOffset CertNotBefore,
    DateTimeOffset CertNotAfter,
    DateTimeOffset RekorIntegratedTime,
    bool SignatureValid,
    bool RekorProofValid);

public sealed record VerifyPolicy(Regex IdentityRegex, string RequiredOidcIssuer);

public static partial class KeylessVerificationGate
{
    [GeneratedRegex("^.+@sha256:[0-9a-f]{64}$", RegexOptions.Compiled)]
    private static partial Regex DigestRefRegex();

    public static void Verify(KeylessBundle bundle, VerifyPolicy policy)
    {
        if (!DigestRefRegex().IsMatch(bundle.ImageRef))
            throw new ArgumentException($"Image ref '{bundle.ImageRef}' must use an immutable @sha256 digest.");

        var targetDigest = bundle.ImageRef.Split('@', 2)[1];
        if (!string.Equals(targetDigest, bundle.SignedDigest, StringComparison.Ordinal))
            throw new UnauthorizedAccessException($"Digest mismatch: target {targetDigest}, signed {bundle.SignedDigest}.");

        if (!bundle.SignatureValid || !bundle.RekorProofValid)
            throw new UnauthorizedAccessException("Cryptographic signature or Rekor inclusion proof invalid.");

        if (!string.Equals(bundle.CertOidcIssuer, policy.RequiredOidcIssuer, StringComparison.Ordinal))
            throw new UnauthorizedAccessException(
                $"OIDC issuer mismatch: got '{bundle.CertOidcIssuer}', expected '{policy.RequiredOidcIssuer}'.");

        if (!policy.IdentityRegex.IsMatch(bundle.CertIdentitySan))
            throw new UnauthorizedAccessException($"Identity '{bundle.CertIdentitySan}' does not satisfy policy.");

        if (bundle.RekorIntegratedTime < bundle.CertNotBefore || bundle.RekorIntegratedTime > bundle.CertNotAfter)
            throw new UnauthorizedAccessException("Rekor log timestamp lies outside Fulcio certificate validity window.");
    }
}
```
````

---

## 5. Practical Hands-On Verification CLI Workflows

cosign runs locally. You'll sign against a **local registry** so there's no Azure cost; the keyless-in-CI flow is demonstrated and explained (a real GitHub Actions run is the capstone).

1. **(WSL2) Install cosign and start a local registry.**

   ```bash
   curl -sSfL https://github.com/sigstore/cosign/releases/latest/download/cosign-linux-amd64 -o /tmp/cosign
   sudo install /tmp/cosign /usr/local/bin/cosign
   cosign version
   docker run -d -p 5000:5000 --name registry registry:2
   ```

   **Expected Output:**

   ```text
   GitVersion:    v2.x.x
   ```

   Expect a cosign version and a running local registry on `localhost:5000`.

2. **(WSL2) Push an image and resolve its digest.**

   ```bash
   docker pull alpine:3.20
   docker tag alpine:3.20 localhost:5000/alpine:3.20
   docker push localhost:5000/alpine:3.20
   DIGEST=$(crane digest localhost:5000/alpine:3.20 2>/dev/null || docker inspect --format '{{index .RepoDigests 0}}' localhost:5000/alpine:3.20)
   echo "$DIGEST"
   ```

   **Expected Output:**

   ```text
   sha256:beefdbd8a1da6d2915566fde36db9db0b524eb737fc57cd1367effd16dc0d06d
   ```

   Expect a `sha256:...` digest. This is what you sign — never the tag.

3. **(WSL2) Key-based signing: generate a key pair and sign.**

   ```bash
   COSIGN_PASSWORD="" cosign generate-key-pair
   cosign sign --key cosign.key --yes localhost:5000/alpine@${DIGEST#*@} 2>/dev/null || \
   cosign sign --key cosign.key --yes localhost:5000/alpine:3.20
   ```

   Expect the signature to be pushed to the local registry next to the image. You now hold `cosign.key` — a long-lived private key you must protect. Feel the liability.

4. **(WSL2) Verify the key-based signature — and watch it fail with the wrong key.**

   ```bash
   cosign verify --key cosign.pub localhost:5000/alpine:3.20
   # Now generate a DIFFERENT key and verify with it:
   COSIGN_PASSWORD="" cosign generate-key-pair --output-key-prefix other
   cosign verify --key other.pub localhost:5000/alpine:3.20; echo "exit: $?"
   ```

   **Expected Output:**

   ```text
   Verification for localhost:5000/alpine:3.20 --
   The following checks were performed on each of these signatures:
     - The cosign claims were validated
     - The signatures were verified against the specified public key
   ...
   Error: no matching signatures: invalid signature when validating ASN.1 encoded signature
   exit: 1
   ```

   Expect the first verify to **succeed** and the second to **fail** (non-zero exit) — the signature was made by a different key. That pass/fail *is* the integrity/authenticity check module 05 will automate.

5. **(WSL2) Inspect where the signature lives.**

   ```bash
   cosign tree localhost:5000/alpine:3.20
   cosign triangulate localhost:5000/alpine:3.20
   ```

   **Expected Output:**

   ```text
   📦 Supply Chain Security Related artifacts for an image: localhost:5000/alpine:3.20
   └── 🔐 Signatures for an image tag: localhost:5000/alpine:sha256-...sig
       └── 🍒 sha256:...
   localhost:5000/alpine:sha256-....sig
   ```

   Expect `tree` to show a `Signatures` entry and `triangulate` to print a `...sha256-<digest>.sig` ref. Signatures are ordinary OCI objects in your registry — no separate signature server, exactly as Concepts said.

6. **(WSL2) Break the signature by tampering, prove verify catches it.** Push a *different* image to the same tag and re-verify against the old signature:

   ```bash
   docker pull alpine:3.19
   docker tag alpine:3.19 localhost:5000/alpine:3.20
   docker push localhost:5000/alpine:3.20
   cosign verify --key cosign.pub localhost:5000/alpine:3.20; echo "exit: $?"
   ```

   **Expected Output:**

   ```text
   Error: no matching signatures: ...
   exit: 1
   ```

   Expect verification to **fail** — the tag now points at content the signature doesn't cover. This is the tampered/poisoned-image attack from module 00 being *caught by the signature*, precisely the thing scanning could not do.

7. **(WSL2) Read the keyless flow you'll run in CI.** You won't run Fulcio/Rekor against a local registry, so study the exact commands the capstone's GitHub Actions job uses. In CI, with `id-token: write` permission (the track-10 OIDC setup), signing is just:

   ```bash
   # In GitHub Actions — no key, no secret:
   cosign sign --yes myreg.azurecr.io/app@${DIGEST}
   ```

   and verification anywhere is:

   ```bash
   cosign verify \
     --certificate-identity-regexp 'https://github.com/YOURORG/YOURREPO/.+' \
     --certificate-oidc-issuer https://token.actions.githubusercontent.com \
     myreg.azurecr.io/app:1.0
   ```

   Write down *why* there's no `--key` on either side: the CI job's OIDC identity is what signs (Fulcio issues a 10-minute cert), and verification trusts an *identity*, not a stored key.

8. **Diagnose and fix: a keyless verification failing on identity mismatch.** This is the #1 keyless bug. A teammate's verify fails even though the image *is* validly signed by the CI workflow:

   ```bash
   # Their (failing) command — wrong identity assumptions:
   cosign verify \
     --certificate-identity 'https://github.com/YOURORG/YOURREPO/.github/workflows/ci.yml@refs/heads/master' \
     --certificate-oidc-issuer https://accounts.google.com \
     myreg.azurecr.io/app:1.0
   ```

   Two things are wrong; diagnose both: (a) the branch is `main`, not `master`, so the exact `--certificate-identity` string doesn't match the signer; and (b) the issuer is Google, but the image was signed by a **GitHub Actions** workflow, so `--certificate-oidc-issuer` must be `https://token.actions.githubusercontent.com`. The correct command:

   ```bash
   cosign verify \
     --certificate-identity 'https://github.com/YOURORG/YOURREPO/.github/workflows/ci.yml@refs/heads/main' \
     --certificate-oidc-issuer https://token.actions.githubusercontent.com \
     myreg.azurecr.io/app:1.0
   ```

   **Expected Output:**

   ```text
   Verification for myreg.azurecr.io/app:1.0 --
   The following checks were performed on each of these signatures:
     - The cosign claims were validated
     - Existence of the claims in the transparency log was verified offline
     - The code-signing certificate was verified using trusted certificate authority certificates
   ```

   The lesson: keyless verification failing is *usually not* a bad signature — it's an identity/issuer expectation that doesn't match who actually signed. When it fails, inspect the real signer with `cosign verify` output (or the Rekor entry) and align your `--certificate-identity`/`--certificate-oidc-issuer` to it, rather than assuming the signature is broken.

9. **(WSL2) Clean up.**

   ```bash
   docker rm -f registry 2>/dev/null; true
   rm -f cosign.key cosign.pub other.key other.pub
   docker rmi localhost:5000/alpine:3.20 alpine:3.19 alpine:3.20 2>/dev/null; true
   ```

### Independent challenge

No commands given — build it using this module plus track 10's OIDC-based secretless CI and module 00's digest reasoning. In prose or as a real workflow snippet, design the *signing step* of a pipeline: state exactly where signing belongs in the build → SBOM → scan → **sign** → push order (and why it signs a digest, not a tag), choose **keyless over key-based** and justify it in terms of the long-lived-credential liability from track 10/11, and write the precise `cosign verify` command a *consumer* would run — with the exact `--certificate-identity` and `--certificate-oidc-issuer` values for your repo. Then explain, in two sentences, what an attacker who compromised your registry (but not your CI identity) could and could not do — and why the signature is what limits them.

<details>
<summary>Stuck? One hint</summary>

Signing goes *after* build/SBOM/scan and against the just-built `@sha256:` digest, so the thing you push is already signed. Keyless wins because there is no standing private key to leak, store, or rotate — the CI job's OIDC identity (track 10) is the signer, and Fulcio issues a 10-minute cert per run. The consumer's verify pins `--certificate-identity` to your exact workflow file+ref and `--certificate-oidc-issuer` to `https://token.actions.githubusercontent.com`. A registry-only attacker can swap or delete images, but can't produce a *valid signature for the new image* without your CI identity — so verification (and module 05's admission gate) rejects the swap.

</details>

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Verifying Six-Month-Old Images Signed with 10-Minute Fulcio Certs</strong></summary>

**Scenario:** An engineer asks: "If Fulcio certificates expire after 10 minutes, why doesn't `cosign verify` fail on production images we built six months ago?"

**Validation Answer:** Because **Rekor** issues a cryptographically signed timestamp (`integratedTime` / Signed Entry Timestamp) when the signature is recorded in the append-only transparency log. During verification, `cosign` checks that the Rekor log entry was created *within* the 10-minute `[NotBefore, NotAfter]` window of the Fulcio certificate — proving the ephemeral key was valid at the exact moment of signing without needing the cert to stay valid forever.

</details>

<details>
<summary><strong>Checkpoint 2: Registry Retention Policy Breaks Signature Verification</strong></summary>

**Scenario:** Every Sunday night, a container registry cleanup rule runs to "delete all untagged manifests older than 7 days." On Monday morning, Kubernetes admission control rejects previously working pods with `no matching signatures`. What happened?

**Validation Answer:** `cosign` stores signatures as OCI artifacts referenced via digest-derived tags (`sha256-<hex>.sig`) or OCI referrers, which naive garbage-collection rules often treat as untagged/orphaned manifests and delete. Use an OCI-artifact-aware registry retention policy that protects `.sig` and `.att` referrers tied to active tags.

</details>

<details>
<summary><strong>Checkpoint 3: Keyless Verification with Only `--certificate-identity`</strong></summary>

**Scenario:** A CI helper script calls `cosign verify --certificate-identity 'https://github.com/myorg/app/.github/workflows/ci.yml@refs/heads/main'` without specifying `--certificate-oidc-issuer`. Why is this dangerous?

**Validation Answer:** `cosign` requires *both* the identity and the OIDC issuer (`--certificate-oidc-issuer`) to anchor trust cleanly (modern cosign CLI flags actually enforce passing `--certificate-oidc-issuer` or `-regexp`). If an unpinned verifier only checked the subject string without verifying which identity provider signed the token, a spoofed or alternate OIDC issuer presenting the same subject claim could subvert trust.

</details>

---

## Common Mistakes & Troubleshooting

- **Signing a tag instead of a digest.** Signatures bind to immutable content; sign `app@sha256:...`. Signing `app:1.0` is ambiguous the moment the tag moves.
- **Verifying keyless without pinning identity *and* issuer.** A cryptographically valid signature from the *wrong* identity must be rejected. Both `--certificate-identity`/`-regexp` and `--certificate-oidc-issuer` are required — omitting either is a hole an attacker walks through.
- **Assuming a verify failure means a bad signature.** For keyless it's usually an identity/issuer mismatch (exercise 8): wrong branch in the ref, or the wrong issuer URL. Check who *actually* signed before assuming tampering.
- **Treating a valid signature as "safe."** Signing proves authenticity, not absence of CVEs. A signed image can be fully vulnerable — you still need the scan gate (track 11). Different axes.
- **Keeping a long-lived signing key in a CI secret.** That reintroduces exactly the leak-prone credential keyless was designed to remove (track 10/11). Prefer keyless; if you must use a key, put it in a KMS (Azure Key Vault), never a plaintext secret.
- **Forgetting signatures are OCI objects your registry GC can delete.** A registry cleanup that prunes "untagged" manifests can delete signatures. Use signature-aware retention so you don't orphan images from their proofs.

---

> [!cheatsheet] Cosign & Sigstore Signing — Master Cheat Sheet
> ### 1. Keyless Signing & Verification (CI / Prod)
> - `cosign sign --yes <repo>@sha256:<digest>` — Sign digest keyless using CI `id-token: write` OIDC
> - `cosign verify --certificate-identity <url> --certificate-oidc-issuer https://token.actions.githubusercontent.com <img@digest>` — Verify exact workflow identity & issuer
> - `cosign tree <image>` — Inspect attached `.sig` and `.att` OCI artifacts
> - `cosign triangulate <image>` — Print the OCI reference storing the image's signature
>
> ### 2. Key-Based / KMS Signing (Air-Gapped or Regulated)
> - `cosign generate-key-pair` — Generate local `cosign.key` / `cosign.pub`
> - `cosign sign --key azurekms://<vault>.vault.azure.net/<key> <img@digest>` — Sign via Cloud KMS without exporting private key
> - `cosign verify --key cosign.pub <image>` — Verify using static public key
>
> ### 3. Signing Hygiene Checklist
> - [ ] Always resolve and sign the immutable `@sha256:` digest, never a mutable tag
> - [ ] Grant `id-token: write` on the CI signing job instead of storing long-lived private keys
> - [ ] Pin both `--certificate-identity` (or anchored `-regexp`) and `--certificate-oidc-issuer`
> - [ ] Configure registry retention rules to preserve `.sig` and `.att` referrers

---

## Interview questions

> [!interview]
> **If Fulcio certificates expire after 10 minutes, why can `cosign verify` still validate an image signed six months ago?**  
> When `cosign` signs an image, it records the signature and short-lived Fulcio certificate in **Rekor**, an append-only transparency log, which issues a cryptographically signed timestamp (`integratedTime` / SET). During verification, `cosign` verifies that the Rekor timestamp falls inside the Fulcio certificate's `[NotBefore, NotAfter]` validity window, proving the certificate was valid at the exact moment of signing.

> [!interview]
> **Why is keyless OIDC signing preferred over storing a `cosign.key` in GitHub Actions secrets?**  
> A long-lived private key in CI secrets creates high operational risk: if leaked, an attacker can forge valid signatures on malicious images until every verifier rotates keys and every image is re-signed. Keyless signing uses an ephemeral keypair bound to a 10-minute Fulcio certificate for the CI workflow's OIDC identity, then discards the private key immediately.

> [!interview]
> **An attacker compromises your container registry credentials (but not your GitHub OIDC identity) and overwrites `:1.0` with a malicious image. What stops them?**  
> Without access to your CI workflow's OIDC identity, the attacker cannot produce a valid Fulcio signature matching your pinned `--certificate-identity` and `--certificate-oidc-issuer`. Any `cosign verify` check or cluster admission policy (Module 05) immediately rejects the swapped image.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Image Signing with cosign & Sigstore Quiz](/practice/quiz/learn-sc-02-cosign-and-sigstore/).

<details>
<summary><strong>1. What are the roles of cosign, Fulcio, and Rekor in keyless signing?</strong></summary>

`cosign` is the CLI that signs/verifies and stores `.sig` OCI artifacts; **Fulcio** is the CA that issues 10-minute certificates bound to an OIDC identity; **Rekor** is the append-only transparency log that timestamps signatures so they remain verifiable after the cert expires.
</details>

<details>
<summary><strong>2. What happens to the ephemeral private key at the end of a keyless `cosign sign` run?</strong></summary>

It is discarded from memory immediately after signing and logging to Rekor—no standing private key is stored or rotated.
</details>

<details>
<summary><strong>3. Why must both `--certificate-identity` and `--certificate-oidc-issuer` be pinned during verification?</strong></summary>

To ensure only a specific workflow identity vouched for by the expected OIDC provider (e.g., GitHub Actions) is trusted; otherwise any valid Fulcio user could sign images that pass verification.
</details>

<details>
<summary><strong>4. Why should you always sign `app@sha256:...` rather than `app:1.0`?</strong></summary>

Tags are mutable and can be repointed after signing; digests are content-addressed so the signature binds to exact immutable bytes.
</details>

<details>
<summary><strong>5. Does a valid `cosign verify` result mean an image has no CVEs?</strong></summary>

No. Signing proves **authenticity and integrity**, not absence of vulnerabilities; you still need CVE scanning (Track 11 / Module 04).
</details>

<details>
<summary><strong>6. How can an overly aggressive registry cleanup policy break `cosign verify`?</strong></summary>

Rules that delete "untagged" manifests can purge `sha256-<hex>.sig` OCI artifacts, orphaning images from their signatures.
</details>

---

## Summary

- **Authenticity & integrity:** Signing binds a cryptographic proof to an immutable `@sha256:` digest, stopping tag-swap and registry-tampering attacks.
- **Keyless via OIDC:** Fulcio issues a 10-minute cert to your CI OIDC identity, Rekor timestamps it, and the ephemeral key is discarded—zero standing keys to leak.
- **Identity is the policy:** Always pin both `--certificate-identity` (or anchored `-regexp`) and `--certificate-oidc-issuer`.
- **Separate axes:** Signatures prove authenticity, not safety; pair them with SBOMs and CVE scanning.
- **Next:** Move to [03 · Provenance and Build Attestations](../03-provenance-and-build-attestations/README.md) to prove *how* and *from what commit* an image was built.

---

## Cumulative Review

Closed-book. Don't reopen modules 00–02 while attempting these — the point is to find out what actually stuck. These mix this track's first three modules with the baseline from track 11 (scanning, admission control) and track 10 (OIDC CI).

<details>
<summary>Show questions</summary>

1. Name the three shapes of a supply-chain attack (module 00) and, for each, whether an SBOM (01), a signature (02), or provenance (03) is the *primary* defense.
2. Track 11 said "scanning = is it safe, signing = is it authentic." Give a concrete image that would *pass* one check and *fail* the other, in both directions.
3. State the three questions an image should answer for itself and the exact artifact that answers each. Which have you built so far in this track?
4. Explain why an SBOM generated by hand after the build, against a tag, can be *stale*, and how binding to a digest and generating in CI fixes it.
5. Contrast key-based and keyless signing on the single axis that matters most — the standing private key — and connect keyless to the OIDC pattern you used in track 10.
6. A `cosign verify` keyless command fails. Give the two *most common* causes from module 02 that are **not** "the signature is invalid," and how you'd confirm each.
7. Map each SLSA level (0–3, module 00) to what you'd have to *add* to your pipeline to reach it, using the tools from modules 01–03.
8. You're handed an image with a valid cosign signature and a clean Trivy scan. Name two distinct supply-chain risks this *still* doesn't rule out, and which later module (03/04/06/07) addresses each.

</details>

<details>
<summary>Show answers</summary>

1. **Compromised dependency** → primarily the **SBOM** (know it's present) plus continuous scanning (04); **poisoned base image** → primarily the **signature** + digest-pinning (reject unsigned/altered) and base hygiene (06); **tampered build** → primarily **provenance** (03), which reveals a subverted build a signature alone doesn't.
2. Passes-scan-fails-signature: a freshly-built, CVE-free but *unsigned or tampered* image (authentic? no). Passes-signature-fails-scan: an image your CI validly signed months ago that now has newly-disclosed CRITICAL CVEs (authentic yes, safe no). The two axes are independent.
3. **What's in it?** → SBOM (built in 01). **Is it authentic/unmodified?** → signature (built in 02). **How was it built?** → provenance attestation (03, next). First two done, third pending.
4. It's stale because the tag may point at a different image than the one the SBOM was generated against, or the image changed after generation, so the SBOM under/over-reports contents. Generating in the same CI step that builds the final image and binding to its immutable `sha256:` digest guarantees the SBOM describes exactly what shipped.
5. Key-based leaves a **long-lived private key** you must store, rotate, and protect — a leak lets an attacker forge signatures. Keyless has *no standing key*: a per-run ephemeral key is bound to a short-lived Fulcio cert issued against the CI job's OIDC identity, then discarded — the same "short-lived, identity-scoped credential instead of a stored secret" idea as track 10's OIDC login to Azure.
6. (a) **Wrong `--certificate-identity`** — e.g. `master` vs `main`, or wrong workflow path; (b) **wrong `--certificate-oidc-issuer`** — e.g. Google's issuer when the signer was GitHub Actions. Confirm by inspecting the actual Rekor/verify output to see the real signer identity and issuer, then align your flags to it.
7. **L0:** nothing (no provenance). **L1:** generate a provenance document at build (module 03) — e.g. `--provenance` / a provenance attestation. **L2:** have a *hosted* builder sign that provenance (GitHub's generator / keyless), so it's unforgeable. **L3:** run the build in an isolated, hardened environment so scripts can't falsify provenance. SBOM (01) and signature (02) support these but the *level* is about provenance integrity.
8. Among others: it could be built from a **compromised dependency** whose payload isn't a published CVE (04 continuous scanning / 06 hygiene / 07 response), and its **provenance** could be absent so you can't prove *which* build produced it (03). A valid signature + clean scan covers authenticity and known-CVEs only.

</details>

---

## Next

Continue to [03-provenance-and-build-attestations](../03-provenance-and-build-attestations/README.md) — answer the third question, *how was it built?*, by generating SLSA provenance and attaching signed attestations (including your module-01 SBOM) to the image.
