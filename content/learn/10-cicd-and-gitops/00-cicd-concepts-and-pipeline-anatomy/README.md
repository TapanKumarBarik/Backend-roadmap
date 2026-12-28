# 00 - CI/CD Concepts & Pipeline Anatomy

<!-- hero: hld -->
**Track 10: CI/CD & GitOps · Lesson 1 of 9** · Prerequisites: [Linux Bash Scripting](../../01-linux/09-bash-scripting/README.md), [Docker Containerization](../../02-docker/00-setup-docker-desktop-wsl2/README.md)

> [!sixty]
> 1. **Build once, promote everywhere.** Compile and package an immutable artifact once in CI, then promote that exact cryptographic digest (`sha256:...`) through staging and production without rebuilding.
> 2. **CI, Continuous Delivery, and Continuous Deployment differ at the production gate.** CI stops at verified artifacts; Continuous Delivery adds a human approval gate before production; Continuous Deployment automates production rollout using telemetry gates.
> 3. **Push-based CI/CD vs. pull-based GitOps is an identity and firewall boundary.** Push pipelines store cluster credentials in external runners, whereas pull-based GitOps operators reconcile from inside the cluster with zero inbound firewall ports.
> 4. **Fail-fast stage ordering protects developer velocity.** Run 10-second lint/SAST checks before unit tests, unit tests before container builds, and container scans before staging integration tests.
> 5. **Mutable tags like `latest` break rollbacks.** Overwriting a tag destroys your ability to revert cleanly; pin deployments to immutable OCI digests and verify signatures with `cosign`.

> [!TIP]
> **The Golden Rule of Delivery Pipelines**: **Build the immutable artifact once, test it thoroughly, and promote that exact same binary through every environment.** Never rebuild an image or binary between staging and production. If an image is rebuilt, you are deploying untested bits. Discard mutable tags like `latest`; pin deployments strictly to immutable cryptographic image digests (`sha256:...`).

## Roadmap

Before writing your first GitHub Actions workflow or ArgoCD manifest, you need a sharp mental model of how code travels from a developer's laptop to production without rebuilding untested bits or exposing cluster credentials.

After this lecture you will be able to:
- Distinguish Continuous Integration, Continuous Delivery, and Continuous Deployment by their terminal boundaries and production gates.
- Compare push-based CI/CD pipelines against pull-based GitOps reconciliation loops across security and firewall boundaries.
- Structure a fail-fast five-stage pipeline from static analysis and unit testing to OCI packaging and progressive rollout.
- Verify immutable artifact digests (`sha256:...`), SBOMs (`syft`), and container signatures (`cosign`) across environments.

> [!key]
> Never rebuild between environments: build an immutable artifact once, sign and scan it, and promote its exact `sha256:` digest from staging to production.

<!-- play: learn-cicd-canary-lab -->

---

## 1. Visual Mental Models: The Modern Delivery Spectrum

The acronym "CI/CD" combines three distinct evolutionary stages in modern software engineering: **Continuous Integration (CI)**, **Continuous Delivery (CD)**, and **Continuous Deployment (CD)**.

### Continuous Integration vs Continuous Delivery vs Continuous Deployment

**Part 1: Continuous Integration (CI) — Verify & Package Immutable Artifact**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant Git as Git Version Control
    participant CI as CI Build & Test Runner

    Dev->>Git: git push feature-branch
    Git->>CI: Trigger Pull Request Pipeline
    Note over CI: Lint, SAST, Unit Tests<br/>Compile Binary & Digest
    CI-->>Git: All Checks Passed
    Dev->>Git: Merge to main branch
    Git->>CI: Trigger Build & Package
    Note over CI: Push Immutable Image<br/>sha256:7f9b84a to Registry
```

**Part 2: Continuous Delivery (CDel) — Staging Validation & Manual Gate**

```mermaid
sequenceDiagram
    autonumber
    participant CI as CI / CD Pipeline
    participant Staging as Staging Cluster
    actor Gate as Release Approver

    CI->>Staging: Deploy sha256:7f9b84a
    Staging->>Staging: Automated Smoke & Integration Tests
    Note over Staging: Image validated in staging
    CI->>Gate: Slack / PagerDuty: Ready for Prod
    Gate->>CI: Approved for Production
    Note over CI: Promote sha256:7f9b84a to Prod
```

**Part 3: Continuous Deployment (CDep) — Zero-Touch Automated Rollout**

```mermaid
sequenceDiagram
    autonumber
    participant CI as CI / CD Pipeline
    participant Staging as Staging Cluster
    participant Prod as Production Cluster

    CI->>Staging: Deploy sha256:7f9b84a
    Staging->>Staging: Smoke & Integration Tests
    Note over Staging,Prod: Canary & SLO error budgets pass
    CI->>Prod: Auto-rollout sha256:7f9b84a
    Prod-->>CI: Healthy rollout confirmed
```

---

### Push-Based Delivery vs Pull-Based GitOps Architecture

One of the most consequential architectural decisions in modern cloud-native systems is choosing between **Push-Based Pipelines** and **Pull-Based GitOps**:

**Part 1: Push-Based CI/CD (Jenkins / GitLab / GitHub Actions)**

```mermaid
flowchart TD
    GHA["CI Runner<br/>(GitHub Actions)"]
    KubeCreds["Long-Lived Admin Secrets<br/>(Stored in CI Runner)"]
    Firewall1["Cluster API Firewall<br/>(Inbound Port Open)"]
    ProdCluster1["Production K8s Cluster"]

    GHA -->|Reads| KubeCreds
    GHA -->|"Runs 'kubectl apply'<br/>through firewall"| Firewall1
    Firewall1 --> ProdCluster1
```

**Part 2: Pull-Based GitOps (ArgoCD / Flux)**

```mermaid
flowchart TD
    GitRepo["Git Repository<br/>(Declared Desired State)"]
    Operator["In-Cluster GitOps Operator<br/>(ArgoCD Agent)"]
    ProdCluster2["Production K8s Cluster"]
    OperatorNote["Zero inbound firewall holes<br/>No external cluster secrets"]

    GitRepo -->|"HTTPS Poll / Webhook"| Operator
    Operator -->|Reconciles Drift| ProdCluster2
    ProdCluster2 --- OperatorNote
```

---

## 2. Technical Comparison: The Delivery Triad & Pipeline Stages

### Delivery Paradigms Specification Matrix

| Metric / Dimension | Continuous Integration (CI) | Continuous Delivery (CDel) | Continuous Deployment (CDep) |
| :--- | :--- | :--- | :--- |
| **Terminal Boundary** | Artifact compilation & automated test verification | Staging deployment & release artifact ready in registry | Automated, zero-touch rollout to production users |
| **Production Gate** | Not applicable | **Manual Approval Gate** (One-click human sign-off) | **Automated Quality Gate** (Canary metrics & SLO error budgets) |
| **Deployment Cadence** | Multiple times per day per developer | Multiple times per week / on-demand | Dozens of automated production deploys per day |
| **Prerequisites** | Fast test suite (<10m), strict branch hygiene | Staging parity, rollback runbooks, blue/green capability | 99%+ test coverage, automated canary analysis, instant rollback |
| **Blast Radius Risk** | None (Code not yet running in production) | Low (Gated by human operational review) | High if tests lack depth; Low if automated rollbacks are mature |

---

### Standard Pipeline Stage Hierarchy

A production-grade delivery pipeline consists of an ordered sequence of stages operating on a strict **fail-fast** principle:

```
┌────────────────┐     ┌────────────────┐     ┌────────────────┐     ┌────────────────┐     ┌────────────────┐
│ 1. Lint & SAST │ ──► │ 2. Build & Test│ ──► │ 3. OCI Package │ ──► │ 4. Staging Integ│ ──► │ 5. Prod Deploy │
│ (10 - 30 sec)  │     │ (1 - 3 min)    │     │ (1 - 2 min)    │     │ (3 - 5 min)    │     │ (Canary / Ring)│
└────────────────┘     └────────────────┘     └────────────────┘     └────────────────┘     └────────────────┘
```

1. **Stage 1: Static Analysis & Security Scanning (SAST)**
   - Format verification (`gofmt`, `prettier`, `black`), linters (`golangci-lint`, `eslint`).
   - Secret scanning (`gitleaks`, `trufflehog`) to ensure credentials never land in Git history.
   - Static Application Security Testing (`semgrep`, `SonarQube`).
2. **Stage 2: Deterministic Compilation & Unit Testing**
   - Headless unit tests executed with `-race` detection and code coverage thresholds.
   - Fast mocking of external boundaries (databases, cloud queues).
3. **Stage 3: Containerization & Supply Chain Signing**
   - Multi-stage Docker builds generating minimal, distroless images.
   - Container vulnerability scanning (`trivy`, `grype`).
   - Cryptographic signing (`cosign`) and Software Bill of Materials generation (`syft` SBOM).
4. **Stage 4: Ephemeral / Staging Deployment & Integration Testing**
   - Deploying immutable image to preview environment or staging namespace.
   - Synthetic end-to-end integration suites and contract testing (`Pact`).
5. **Stage 5: Production Deployment & Observability Verification**
   - Progressive rollout (Canary, Blue/Green).
   - Automated health verification checking error rates and latency percentiles.

> [!model]
> Think of an immutable OCI digest (`sha256:...`) like a **tamper-evident glass ampoule** rather than a sticky note (`latest`): staging tests the exact sealed ampoule, and production opens that same verified ampoule instead of cooking a fresh batch from unpinned ingredients.

---

## 3. Production War Story: The Tag Mutation Production Rollback Disaster

### Incident Overview
A global logistics provider suffered a complete nationwide shipping dispatch outage during peak Monday morning operations. A hotfix was deployed to staging, thoroughly tested, and approved for production. 

However, during the production deployment step, the pipeline re-executed `docker build` instead of reusing the staging image. The new build pulled a newly released, broken minor version of an unpinned upstream NPM library. When the team attempted an emergency rollback to the previous release tag, the unpinned tag was also overwritten, leaving the engineering team with no functional production artifact. Total outage duration: 3 hours and 14 minutes.

> [!pitfall]
> **Rebuilding per environment or deploying mutable tags (`latest`, `v1`, `prod`).** Even if your Dockerfile is unchanged, an unpinned base image or dependency lockfile drift will produce different bits in production than what passed in staging—and overwriting a mutable tag destroys your rollback target.

### The Catastrophic Failure Sequence

**Part 1: Unpinned Rebuild Overwrites Production Tag**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Release Engineer
    participant CI as CI Pipeline Runner
    participant Registry as Docker Registry

    Dev->>CI: Trigger Prod Release (v2.4.1)
    Note over CI: Re-runs docker build -t app:v2.4.1<br/>(Violates Build Once, Deploy Many)
    Note over CI: npm install resolves logger@1.3.0<br/>(Contains fatal memory leak)
    CI->>Registry: Overwrites app:v2.4.1 with broken code
```

**Part 2: Broken Rollback Overwrites Previous Tag**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Release Engineer
    participant CI as CI Pipeline Runner
    participant Prod as Production Cluster

    CI->>Prod: Deploy broken app:v2.4.1
    Note over Prod: CrashLoopBackOff<br/>100% dispatch APIs fail
    Dev->>CI: PANIC: Roll back to v2.4.0
    Note over CI: Re-builds v2.4.0 from source<br/>Pulls logger@1.3.0 again & overwrites tag
    Prod-->>Dev: Rollback failed - zero working versions
```

### Root Cause Analysis
1. **Re-building Across Environments**: The pipeline violated the fundamental invariant of continuous delivery: **Build Once, Deploy Many**. Instead of taking the exact byte-for-byte container image tested in staging and pushing it to production, the pipeline re-ran the build step in the production job.
2. **Floating Dependency Versions**: The application specified caret dependencies (`^1.2.0`) without a locked `package-lock.json` in Docker cache. In the 45 minutes between the staging build and the production build, an upstream package maintainer pushed a broken minor release.
3. **Mutable Docker Tags**: Because the pipeline tagged images with human-readable semantic versions (`v2.4.1`) without pinning by cryptographic content digests (`sha256:...`), the failed rollback build permanently overwritten and corrupted the historical rollback artifact in the registry.

### The Remediation & Permanent Hardening Rules
1. **Cryptographic Digest Pinning**: All deployments must reference immutable SHA-256 digests:
   ```yaml
   image: myregistry.azurecr.io/shipping-api@sha256:7f9b84a921d034b7f5819e9f648347
   ```
2. **Promote Existing Artifacts Only**: Staging tests the image. The production job receives the verified image digest as an input parameter and performs an environment manifest update only.
3. **Strict Lockfile Enforcements**: Enforced `npm ci` (or `go mod download --readonly`, `poetry install --sync`) to guarantee deterministic dependency resolution.

---

## 4. Multi-Language Deterministic Release Artifact Checkers

To enforce the "Build Once, Deploy Many" invariant programmatically, delivery pipelines use pre-promotion verification scripts to ensure that the artifact about to be deployed to production matches the exact cryptographic hash certified in staging.

### Go Implementation (OCI Image Digest Verifier)

```go
// cmd/verify-artifact/main.go
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"log"
	"os"
)

type ArtifactValidator struct {
	expectedHash string
}

func NewArtifactValidator(expectedSHA256 string) *ArtifactValidator {
	return &ArtifactValidator{expectedHash: expectedSHA256}
}

// VerifyFileHash verifies that a binary or packaged tarball matches certified hash
func (v *ArtifactValidator) VerifyFileHash(filePath string) error {
	file, err := os.Open(filePath)
	if err != nil {
		return fmt.Errorf("unable to open artifact file: %w", err)
	}
	defer file.Close()

	hasher := sha256.New()
	if _, err := io.Copy(hasher, file); err != nil {
		return fmt.Errorf("hash computation failed: %w", err)
	}

	computedHash := hex.EncodeToString(hasher.Sum(nil))
	if computedHash != v.expectedHash {
		return fmt.Errorf("INTEGRITY ERROR: Expected %s, but computed %s. Rejecting promotion!",
			v.expectedHash, computedHash)
	}

	log.Printf("Artifact %s certified! SHA256 [%s] matches staging audit record.",
		filePath, computedHash)
	return nil
}

func main() {
	if len(os.Args) < 3 {
		log.Fatalf("Usage: %s <file_path> <expected_sha256>", os.Args[0])
	}
	validator := NewArtifactValidator(os.Args[2])
	if err := validator.VerifyFileHash(os.Args[1]); err != nil {
		log.Fatal(err)
	}
}
```

---

### Node.js / TypeScript Implementation (Pipeline Quality Gate)

```typescript
// scripts/pipelineGate.ts
import fs from 'node:fs';
import crypto from 'node:crypto';

export interface PromotionMetadata {
  buildId: string;
  imageDigest: string;
  gitCommit: string;
  stagingTestsPassed: boolean;
  stagingSignedBy: string;
}

export function validatePromotionGate(metadataPath: string, targetDigest: string): boolean {
  if (!fs.existsSync(metadataPath)) {
    throw new Error(`Quality Gate Failure: Staging certification file [${metadataPath}] not found!`);
  }

  const raw = fs.readFileSync(metadataPath, 'utf8');
  const metadata: PromotionMetadata = JSON.parse(raw);

  // 1. Verify staging test status
  if (!metadata.stagingTestsPassed) {
    throw new Error(`Quality Gate Failure: Staging tests failed for build ${metadata.buildId}`);
  }

  // 2. Verify immutable image digest matches target deployment
  if (metadata.imageDigest !== targetDigest) {
    throw new Error(
      `CRITICAL TAMPER WARNING: Staging certified digest [${metadata.imageDigest}], but pipeline attempted to deploy [${targetDigest}]!`
    );
  }

  console.log(`✅ Quality Gate Passed: Build ${metadata.buildId} cleared for Production.`);
  return true;
}

// Execution entry point
const metadataFile = process.argv[2] || 'staging-audit.json';
const targetDigest = process.argv[3];
if (!targetDigest) {
  console.error('Usage: ts-node pipelineGate.ts <metadata.json> <target_digest>');
  process.exit(1);
}

try {
  validatePromotionGate(metadataFile, targetDigest);
} catch (err: any) {
  console.error(err.message);
  process.exit(1);
}
```

---

### Python Implementation (GitOps Manifest Updater)

```python
# scripts/promote_to_prod.py
import re
import sys
import ruamel.yaml

def promote_artifact(k8s_manifest_path: str, certified_digest: str) -> None:
    """
    Safely updates image digest in a GitOps deployment manifest
    preserving YAML comments and formatting.
    """
    yaml = ruamel.yaml.YAML()
    yaml.preserve_quotes = True

    with open(k8s_manifest_path, "r", encoding="utf-8") as f:
        doc = yaml.load(f)

    # Validate digest format (sha256:<64 hex chars>)
    digest_regex = r"^sha256:[a-f0-9]{64}$"
    if not re.match(digest_regex, certified_digest):
        raise ValueError(f"Invalid OCI digest format: {certified_digest}")

    # Update container image in deployment spec
    containers = doc["spec"]["template"]["spec"]["containers"]
    app_container = next(c for c in containers if c["name"] == "app")
    base_image = app_container["image"].split("@")[0].split(":")[0]
    
    # Form immutable digest reference
    app_container["image"] = f"{base_image}@{certified_digest}"

    with open(k8s_manifest_path, "w", encoding="utf-8") as f:
        yaml.dump(doc, f)

    print(f"Successfully promoted {base_image} to {certified_digest} in {k8s_manifest_path}")

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python promote_to_prod.py <manifest.yaml> <sha256:digest>")
        sys.exit(1)
    promote_artifact(sys.argv[1], sys.argv[2])
```

---

## 5. Practical Hands-On Verification Laboratory

In this hands-on laboratory, you will construct a simulated pipeline directory tree, establish a deterministic build process that generates cryptographic artifact fingerprints, execute an automated staging gate, and promote an immutable digest into production manifests.

### Step 1: Scaffold Pipeline Architecture

Create the testing workspace:

```bash
mkdir -p /tmp/pipeline-lab/app
mkdir -p /tmp/pipeline-lab/gitops/staging
mkdir -p /tmp/pipeline-lab/gitops/prod
```

Create a sample application file (`/tmp/pipeline-lab/app/server.js`):

```javascript
console.log("Production App Version 1.0.0 Online");
```

---

### Step 2: Simulate Deterministic Build & Compute SHA-256 Digest

Generate an immutable cryptographic fingerprint of the application source:

```bash
# Calculate SHA-256 fingerprint
ARTIFACT_HASH=$(sha256sum /tmp/pipeline-lab/app/server.js | awk '{print $1}')
IMAGE_DIGEST="sha256:${ARTIFACT_HASH}"
echo "Built immutable artifact digest: ${IMAGE_DIGEST}"
```

Create the staging certification record (`/tmp/pipeline-lab/staging-audit.json`):

```json
{
  "buildId": "job-10492",
  "imageDigest": "sha256:PLACEHOLDER",
  "gitCommit": "a1b2c3d4",
  "stagingTestsPassed": true,
  "stagingSignedBy": "automated-ci-runner"
}
```

Update the placeholder with the computed hash:

```bash
sed -i "s/sha256:PLACEHOLDER/${IMAGE_DIGEST}/g" /tmp/pipeline-lab/staging-audit.json
cat /tmp/pipeline-lab/staging-audit.json
```

---

### Step 3: Define Staging & Production GitOps Manifests

Create `/tmp/pipeline-lab/gitops/staging/deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
  namespace: staging
spec:
  replicas: 1
  template:
    spec:
      containers:
        - name: app
          image: myregistry.io/order-service:staging
```

Create `/tmp/pipeline-lab/gitops/prod/deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: order-service
  namespace: production
spec:
  replicas: 5
  template:
    spec:
      containers:
        - name: app
          image: myregistry.io/order-service@sha256:0000000000000000000000000000000000000000000000000000000000000000
```

---

### Step 4: Execute Safe Promotion with Quality Gate

Run a promotion script that validates the staging certification before updating the production manifest:

```bash
# Verify promotion gate
CERTIFIED_DIGEST=$(grep -o '"imageDigest": "[^"]*' /tmp/pipeline-lab/staging-audit.json | grep -o '[^"]*$')
STAGING_STATUS=$(grep -o '"stagingTestsPassed": [^,]*' /tmp/pipeline-lab/staging-audit.json | awk '{print $2}')

if [ "$STAGING_STATUS" = "true" ]; then
  echo "Staging checks verified! Promoting ${CERTIFIED_DIGEST} to production..."
  sed -i "s|@sha256:[a-f0-9]*|@${CERTIFIED_DIGEST}|g" /tmp/pipeline-lab/gitops/prod/deployment.yaml
  echo "Production manifest successfully updated!"
else
  echo "Quality Gate FAILED: Staging tests did not pass. Halting deployment!"
  exit 1
fi
```

Verify the production manifest now references the verified digest:

```bash
grep "image:" /tmp/pipeline-lab/gitops/prod/deployment.yaml
```

*Expected Terminal Output:*
```text
          image: myregistry.io/order-service@sha256:...
```

The production manifest is now locked to the byte-for-byte artifact tested in staging.

---

## 6. Command Quick-Reference Cheat Sheet

| Command | Action / Objective | Example Scenario |
| :--- | :--- | :--- |
| `sha256sum <file>` | Generate cryptographic SHA-256 checksum | Verify artifact integrity across pipeline stages |
| `docker inspect --format='{{index .RepoDigests 0}}' <image>` | Retrieve immutable OCI registry digest | Pin deployment manifests to exact image digests |
| `cosign verify --key cosign.pub <image>` | Cryptographically verify container signature | Software supply chain security validation |
| `syft <image> -o spdx-json > sbom.json` | Generate Software Bill of Materials (SBOM) | Audit open-source licensing and vulnerabilities |
| `trivy image --severity HIGH,CRITICAL <image>` | Scan container for known CVE vulnerabilities | Gate pipeline failure prior to registry push |

> [!cheatsheet] CI/CD Concepts & Pipeline Anatomy — Master Cheat Sheet
> ### 1. Artifact Immutability & Verification
> - `sha256sum <file>`: Generate deterministic checksum for binary release verification.
> - `docker inspect --format='{{index .RepoDigests 0}}' <image>`: Extract immutable `sha256:...` digest after push.
> - `cosign verify --key cosign.pub <image>@sha256:...`: Verify cryptographic provenance before production rollout.
>
> ### 2. Security & Compliance Gates
> - `trivy image --severity HIGH,CRITICAL <image>`: Block images with critical CVEs before promotion.
> - `syft <image> -o spdx-json > sbom.json`: Attach a Software Bill of Materials to every release artifact.
>
> ### 3. Pipeline Promotion Checklist
> - [ ] Build and package the artifact once in CI; never rebuild between staging and production
> - [ ] Pin deployment manifests to `@sha256:...` digests instead of `:latest`
> - [ ] Order pipeline stages fail-fast (Lint/SAST -> Unit -> OCI Package -> Staging -> Prod)
> - [ ] Isolate flaky integration tests from blocking PRs while preserving deterministic unit gates

---

## 7. Operational Validation Checkpoints

### Scenario 1: Flaky Integration Tests Paralysing Team Velocity
**Context:** A team has a test suite of 400 integration tests running on every pull request. One test fails intermittently (1 out of every 15 runs) due to an asynchronous timing condition. Because of the fail-fast rule, 25 developers have PRs blocked every week, leading to developers bypassing CI with `--no-verify`.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Treating non-deterministic integration tests with the same gating priority as deterministic unit tests. Flaky tests erode team trust in CI, leading engineers to disable safety checks.

**Resolution Steps:**
1. **Quarantine Pattern**: Move flaky integration tests into a designated quarantine suite that runs asynchronously and alerts the test owner without blocking PR merges.
2. **Deterministic Test Isolation**: Refactor tests to replace arbitrary `time.Sleep()` calls with condition-polling mechanisms (e.g. `eventually()` with timeout).
3. **Flaky Test Retries**: As a temporary measure, configure the test runner to re-execute failed integration tests up to 2 times before failing the stage.
</details>

---

### Scenario 2: Pipeline Runner Credential Leakage via Build Scripts
**Context:** During an automated CI build, an npm dependency or build script prints environment variables to stdout for debugging (`env` or `print(os.environ)`). The job output exposes `AWS_SECRET_ACCESS_KEY` and `DOCKER_PASSWORD` in public or team-wide build logs.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Secrets were injected globally as environment variables into all build stages, including untrusted third-party compilation scripts.

**Resolution Steps:**
1. **OIDC Identity Federation**: Eliminate static long-lived credentials. Use OpenID Connect (OIDC) between GitHub Actions and AWS/Azure/GCP so runners obtain short-lived (15-minute) tokens dynamically.
2. **Scoped Secret Injection**: Only inject sensitive credentials into the specific step that requires them (e.g. `docker login`), never at the global workflow or job level.
3. **Log Masking**: Ensure the CI engine's secret masking is active and configure automated scanning (e.g. GitHub Secret Scanning) to revoke exposed tokens immediately.
</details>

---

### Scenario 3: Secret Configuration Drift Between Staging and Production
**Context:** A microservice deploys cleanly to staging. In production, it crashes immediately on boot with `KeyError: REDIS_TLS_ENABLED`. The staging ConfigMap had this variable set, but the production ConfigMap was not updated.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Configuration schemas were maintained manually and independently per environment rather than driven by a single parameterized schema (Helm `values.yaml` or Kustomize).

**Resolution Steps:**
1. Maintain a single base manifest with environment overlays in GitOps (Kustomize or Helm).
2. Use schema validation tools (e.g. `kube-linter`, `helm lint`, JSON Schema validation) in CI to verify that all required environment variables are defined across all environment overlays prior to merge.
3. The application must supply sensible defaults or fail early during bootstrap with descriptive validation messages.
</details>

---

## 8. Further Reading & Official Documentation

- [Google SRE Book: Release Engineering](https://sre.google/sre-book/release-engineering/)
- [Continuous Delivery: Reliable Software Releases (Jez Humble & David Farley)](https://continuousdelivery.com/)
- [Open Container Initiative (OCI) Image Specification](https://github.com/opencontainers/image-spec)
- [GitOps Principles (OpenGitOps Standard)](https://opengitops.net/)
- [Sigstore Cosign: Container Signing and Verification](https://docs.sigstore.dev/cosign/overview/)

---

## Interview questions

> [!interview]
> **What is the difference between Continuous Delivery and Continuous Deployment, and what prerequisites are required for Continuous Deployment?**  
> Both automate building, testing, and staging validation, but Continuous Delivery stops at a manual human approval gate before production, whereas Continuous Deployment automatically promotes every passing change to production. Continuous Deployment requires high test confidence, automated canary/SLO telemetry gates, and instant automated rollback.

> [!interview]
> **Why should production deployments reference `image@sha256:...` instead of `image:v1.2.3` or `image:latest`?**  
> Tags are mutable pointers that can be overwritten by a subsequent push or rebuild, causing different nodes to pull different bits and breaking emergency rollbacks. An OCI digest (`sha256:...`) is a cryptographic hash of the manifest content, guaranteeing that production runs the exact byte-for-byte artifact verified in staging.

> [!interview]
> **How does pull-based GitOps improve security over traditional push-based CI/CD?**  
> In push-based CI/CD, external runners must hold long-lived cluster credentials and reach an exposed Kubernetes API server port. In pull-based GitOps, an in-cluster operator (such as ArgoCD or Flux) pulls desired state from Git over outbound HTTPS, eliminating inbound API firewall holes and external cluster-admin secrets.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question CI/CD Concepts & Pipeline Anatomy Quiz](/practice/quiz/learn-cicd-00-concepts-pipeline-anatomy/).

<details>
<summary><strong>1. Why is rebuilding a container image for production after testing it in staging an anti-pattern?</strong></summary>

Rebuilding can pull newly published base image layers or unpinned dependencies, meaning production receives untested bits that differ from the artifact verified in staging.
</details>

<details>
<summary><strong>2. In a fail-fast pipeline, why do Lint and SAST run before integration tests?</strong></summary>

Lint and SAST complete in 10–30 seconds with zero external dependencies, catching syntax errors, leaked secrets, and style violations immediately before expensive container builds or database-backed tests spin up.
</details>

<details>
<summary><strong>3. What is the key security difference between push-based CI/CD and pull-based GitOps?</strong></summary>

Push-based CI/CD requires external runners to store cluster credentials and push into the cluster API, while pull-based GitOps keeps credentials inside the cluster and polls Git over outbound HTTPS.
</details>

<details>
<summary><strong>4. Which tool generates a Software Bill of Materials (SBOM) and which tool cryptographically signs the OCI digest?</strong></summary>

`syft` generates the SBOM (e.g., SPDX JSON), and `cosign` cryptographically signs and verifies the OCI image digest.
</details>

<details>
<summary><strong>5. How should a team handle an intermittent flaky integration test without losing CI trust?</strong></summary>

Move the flaky test to an asynchronous quarantine suite that alerts owners without blocking PRs, then fix the root cause by replacing fixed `time.Sleep()` calls with deterministic condition polling.
</details>

<details>
<summary><strong>6. What distinguishes Continuous Delivery from Continuous Integration?</strong></summary>

Continuous Integration validates code changes and produces a tested, immutable artifact; Continuous Delivery extends that pipeline to deploy to staging and keep a release-ready artifact gated by a one-click production approval.
</details>

---

## Summary

- **Build once, promote everywhere:** Generate one immutable artifact in CI and promote its `sha256:` digest across every environment.
- **Know the delivery triad:** CI verifies and packages artifacts, Continuous Delivery adds a human production gate, and Continuous Deployment automates production rollout via telemetry.
- **Order stages fail-fast:** Run fast, dependency-free checks (lint, SAST, secret scanning) before unit tests, OCI builds, and integration suites.
- **Prefer pull-based GitOps for cluster security:** In-cluster operators eliminate inbound API exposure and external long-lived cluster credentials.

---

## Next

Continue to [01 - GitHub Actions Deep Dive](../01-github-actions-deep-dive/README.md) to translate delivery pipeline concepts into production GitHub Actions workflows, jobs, matrix builds, and reusable actions.
