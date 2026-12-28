# 03 - Container Image Pipelines

<!-- hero: hld -->
**Track 10: CI/CD & GitOps · Lesson 4 of 9** · Prerequisites: [Docker Containerization](../../02-docker/00-setup-docker-desktop-wsl2/README.md), [01 - GitHub Actions Deep Dive](../01-github-actions-deep-dive/README.md)

> [!sixty]
> 1. **Tags are mutable pointers; digests (`sha256:...`) are cryptographic truth.** Tag images with commit SHAs and semver for humans, but pass the immutable OCI digest to deployments and signing steps.
> 2. **Multi-stage builds require `mode=max` in Buildx caching.** By default (`mode=min`), BuildKit only exports final-stage layers, discarding your cached dependency/builder stage on every commit.
> 3. **Order Dockerfile instructions from least-frequently to most-frequently changed.** Placing `COPY . .` before `RUN npm ci` invalidates the dependency cache on every code edit and bloats registry storage.
> 4. **Gate pushes with `trivy` and sign digests with `cosign`.** Fail the pipeline on `HIGH`/`CRITICAL` CVEs before shipping to production, then sign the pushed digest via OIDC.
> 5. **Cross-compile instead of emulating ARM64 under QEMU.** Using `FROM --platform=$BUILDPLATFORM` with `GOARCH=$TARGETARCH` avoids 30-minute QEMU CPU emulation timeouts on x86_64 runners.

> [!TIP]
> **The Golden Rule of Image Tagging**: **Tags are pointers; digests are cryptographic truth.** Never deploy mutable tags like `latest` in production. Always tag images with the short commit SHA (`${{ github.sha }}`) and semantic versions for traceability, but pass the immutable **OCI digest** (`@sha256:...`) to your deployment jobs. Use **Docker Buildx with `type=gha` layer caching** to cut CI build times from minutes to seconds.

## Roadmap

Shipping production containers requires more than `docker build && docker push`: you need deterministic multi-arch layers, fast BuildKit caching, automated CVE gates, and signed OCI digests.

After this lecture you will be able to:
- Distinguish mutable image tags (`latest`, `v1.4.2`) from immutable OCI manifests and `sha256:` digests.
- Configure Docker Buildx with `type=gha,mode=max` and `type=registry` cache backends without busting intermediate stage layers.
- Gate image promotion using Trivy vulnerability scans and sign digests with Sigstore Cosign over OIDC.
- Optimize multi-architecture (`linux/amd64`, `linux/arm64`) builds using native `$BUILDPLATFORM` cross-compilation.

> [!key]
> Order Dockerfile layers for cache stability, export intermediate stages with `cache-to: type=gha,mode=max`, gate on Trivy CVEs, and sign the immutable `sha256:` digest with Cosign.

<!-- play: learn-cicd-canary-lab -->

---

## 1. Visual Mental Models: The Container Build & Security Pipeline

A production image pipeline does not merely invoke `docker build`. It standardizes metadata extraction, multi-architecture compilation, BuildKit layer caching, vulnerability scanning, and cryptographic artifact signing:

**Part 1: Metadata Tagging & BuildKit Cache Restore**

```mermaid
sequenceDiagram
    autonumber
    participant Git as GitHub Event
    participant Buildx as Docker Buildx (BuildKit)
    participant Cache as GHA Cache (type=gha)

    Git->>Buildx: Pass commit SHA & semver tag
    Note over Buildx: Metadata tags: [sha-a1b2c3d, v1.4.2]
    Buildx->>Cache: Check for cached layers
    Cache-->>Buildx: Hit: Base OS & deps restored
    Note over Buildx: Compile app layer only (30s vs 5m)
```

**Part 2: Vulnerability Scanning Gate**

```mermaid
sequenceDiagram
    autonumber
    participant Buildx as Docker Buildx
    participant Scanner as Trivy Scanner
    participant Git as Pipeline Status

    Buildx->>Scanner: Scan image filesystem for CVEs
    alt Critical / High CVE Found
        Scanner-->>Git: Fail pipeline & block push
    else Zero High/Critical CVEs
        Scanner-->>Buildx: Security gate passed
    end
```

**Part 3: Multi-Arch Push & Cosign Digest Signing**

```mermaid
sequenceDiagram
    autonumber
    participant Buildx as Docker Buildx
    participant Registry as OCI Registry (ACR/GHCR)
    participant Cosign as Sigstore Cosign

    Buildx->>Registry: Push multi-platform manifest list
    Registry-->>Buildx: Return digest sha256:7f9b84a
    Buildx->>Cosign: Sign OCI digest via OIDC
    Cosign->>Registry: Attach signature to manifest
```

---

### Anatomy of an OCI Image: Tags vs Manifests vs Digests

```mermaid
flowchart TD
    subgraph Tags ["Mutable Human Pointers (Tags)"]
        Tag1["v1.4.2<br/>(Release)"]
        Tag2["sha-a1b2c3d<br/>(Commit)"]
        Tag3["latest<br/>(Mutable)"]
    end

    IndexDigest["OCI Image Index / Manifest List<br/>Immutable: sha256:88a91bf..."]

    subgraph Arch ["Architecture Manifests"]
        LinuxAMD["linux/amd64<br/>(OS, Deps, Binary)"]
        LinuxARM["linux/arm64<br/>(OS, Deps, Binary)"]
    end

    Tag1 --> IndexDigest
    Tag2 --> IndexDigest
    Tag3 --> IndexDigest
    IndexDigest --> LinuxAMD
    IndexDigest --> LinuxARM
```

---

## 2. Technical Comparison: Tagging Models & Buildx Cache Backends

### Container Tagging Strategies Matrix

| Strategy | Syntax Example | Immutability | Human Readability | Best Production Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Commit SHA** | `api:sha-a1b2c3d` | High (unless overwritten) | Poor (Requires Git lookup) | **Default internal CI/CD deploy target** |
| **Semantic Version** | `api:1.4.2` | High (Convention-based) | High (Communicates changes) | Public API releases, customer-facing artifacts |
| **Multi-Tagging** | `api:1.4.2` + `api:sha-a1b2c3d` | High | High | Dual tagging: release tags for humans, SHA for CI |
| **Immutable Digest** | `api@sha256:7f9b84...` | **Absolute (Cryptographic)** | None | **Zero-trust production deployments & security gates** |
| **`latest`** | `api:latest` | ❌ Zero (Mutates constantly) | Misleading | Local developer testing only; **NEVER in production** |

---

### Docker Buildx Cache Backends Specification

| Cache Backend | Syntax Configuration | Storage Location | Performance Characteristics |
| :--- | :--- | :--- | :--- |
| **GitHub Cache (`gha`)** | `cache-from: type=gha`<br/>`cache-to: type=gha,mode=max` | GitHub Actions Cache (10GB per repo) | Fastest for standard GitHub-hosted runners; zero registry bandwidth costs |
| **Registry Cache (`registry`)** | `cache-from: type=registry,ref=...:cache`<br/>`cache-to: type=registry,ref=...:cache,mode=max` | OCI Registry (ACR/GHCR) | Best for self-hosted runners or multi-repo shared builders; cross-cluster availability |
| **Local Cache (`local`)** | `cache-from: type=local,src=...`<br/>`cache-to: type=local,dest=...` | Host filesystem | Ideal for bare-metal CI servers with dedicated SSD storage |

> [!model]
> Think of an OCI tag like a **bookmark** and an OCI digest (`sha256:...`) like a **checksummed book edition**: someone can move the bookmark to a different page at any time, whereas the digest uniquely identifies the exact immutable bytes of the manifest list and its architecture layers.

---

## 3. Production War Story: The Silent Cache Invalidation & ACR Outage

### Incident Overview
A global healthcare platform operated an automated continuous deployment pipeline building a critical telehealth microservice. An engineer refactored the Dockerfile to "clean up" the syntax, inadvertently swapping the ordering of `COPY . .` and `RUN npm ci`. 

Because of the misordered layers, Docker BuildKit invalidated the entire layer cache on every single commit. Build durations surged from 45 seconds to 9 minutes. Simultaneously, thousands of untagged intermediary cache images filled the Azure Container Registry (ACR), exceeding the provisioned 100GB disk quota. When a critical Zero-Day security patch needed to be deployed, ACR rejected all pushes with `429 Disk Quota Exceeded`, leaving the platform vulnerable for over 4 hours.

> [!pitfall]
> **Omitting `mode=max` or placing `COPY . .` above dependency installation.** Without `mode=max`, multi-stage builder layers are never cached; and copying source code before installing dependencies busts the layer cache on every single commit, inflating CI times and registry storage.

### The Catastrophic Failure Sequence

**Part 1: Layer Cache Bust & Registry Quota Exhaustion**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant Docker as Docker Buildx
    participant ACR as Azure Container Registry

    Dev->>Docker: Commit Dockerfile moving 'COPY . .' to top
    Note over Docker: Every commit busts cache at Step 2<br/>Re-downloads 450MB npm deps
    Docker->>ACR: Push un-deduplicated 1.2GB layers
    Note over ACR: Storage quota hits 100%<br/>Registry enters read-only lockdown
```

**Part 2: Emergency CVE Patch Blocked by Read-Only Registry**

```mermaid
sequenceDiagram
    autonumber
    actor Sec as Security Ops
    participant Docker as Docker Buildx
    participant ACR as Azure Container Registry

    Sec->>Docker: Urgent CVE auth-bypass hotfix
    Note over Docker: Builds emergency patch image
    Docker->>ACR: Push telehealth:sha-hotfix
    ACR-->>Docker: 429 Disk Quota Exceeded (Read-Only)
    Docker-->>Sec: Pipeline failed - deploy blocked
```

### Root Cause Analysis
1. **Dockerfile Layer Invalidation**: In Docker, when a layer cache busts, every subsequent layer must be recomputed. Placing `COPY . .` before `RUN npm ci` caused any change to a README or comment to trigger a complete dependency re-download.
2. **Missing Buildx Cache Scoping**: The pipeline did not use BuildKit multi-stage target caching or GitHub Actions cache isolation, creating bloat.
3. **No Automated Registry Retention Policy**: ACR had no automated cleanup tasks (e.g. `acr purge`), allowing abandoned untagged manifests to consume production storage indefinitely.

### The Remediation & Permanent Layer Optimization
1. **Optimize Dockerfile Ordering**:
   ```dockerfile
   # 1. Copy dependencies first
   COPY package.json package-lock.json ./
   RUN npm ci
   # 2. Copy source code last
   COPY . .
   RUN npm run build
   ```
2. **Adopt `type=gha` Layer Caching with `mode=max`**: Cache all stages (including intermediate build stages) in GitHub's ephemeral cache rather than cluttering registry storage.
3. **Automated ACR Purge Task**: Configured an Azure ACR retention rule deleting untagged manifests older than 7 days:
   ```bash
   az acr task create \
     --registry myacr \
     --name purgeUntagged \
     --cmd "acr purge --filter '.*:.*' --untagged --ago 7d" \
     --schedule "0 2 * * *"
   ```

---

## 4. Multi-Language Production Image Pipelines

Below are production-ready GitHub Actions workflows for **Go**, **Node.js/TypeScript**, and **Python**. Each pipeline integrates `docker/metadata-action` for semantic tagging, `docker/build-push-action` with Buildx layer caching, and Trivy CVE scanning.

### Go Container Pipeline (`.github/workflows/docker-go.yml`)

```yaml
name: Build & Publish Go Container

on:
  push:
    branches: [main]
    tags: ['v*.*.*']

permissions: {}

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build-and-push:
    name: Build & Scan OCI Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
      security-events: write
    outputs:
      image_digest: ${{ steps.build_push.outputs.digest }}
    steps:
      - name: Checkout Code
        uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - name: Set up QEMU (Multi-Architecture)
        uses: docker/setup-qemu-action@68827325e0b33c7199eb31dd4e31fbe9023e06e3 # v3.0.0

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@d70bba72b1f3ed2237583bb6c42978086055d046 # v3.1.0

      - name: Extract Docker Metadata
        id: meta
        uses: docker/metadata-action@8e5442c4ef9f78452d77bb8e2e604471b4028235 # v5.5.1
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=sha,format=short,prefix=sha-
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}

      - name: Log in to GitHub Container Registry
        uses: docker/login-action@e92390c5fb421da1463c202d546fed0ec5c39f20 # v3.0.0
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build and Push Docker Image
        id: build_push
        uses: docker/build-push-action@2cdde6103fc508318b64b186450689fc4feb4f46 # v5.1.0
        with:
          context: .
          platforms: linux/amd64,linux/arm64
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Run Trivy Vulnerability Scanner
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}@${{ steps.build_push.outputs.digest }}
          format: 'sarif'
          output: 'trivy-results.sarif'
          severity: 'CRITICAL,HIGH'
          exit-code: '1' # Fails build on critical CVEs!
```

---

### Node.js / TypeScript Container Pipeline (`.github/workflows/docker-node.yml`)

```yaml
name: Build Node.js Container

on:
  push:
    branches: [main]

permissions: {}

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build:
    name: Build & Push Node Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    outputs:
      digest: ${{ steps.build_push.outputs.digest }}
    steps:
      - uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - uses: docker/setup-buildx-action@d70bba72b1f3ed2237583bb6c42978086055d046

      - name: Docker Metadata
        id: meta
        uses: docker/metadata-action@8e5442c4ef9f78452d77bb8e2e604471b4028235
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=sha,prefix=sha-

      - uses: docker/login-action@e92390c5fb421da1463c202d546fed0ec5c39f20
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Build & Push with Layer Cache
        id: build_push
        uses: docker/build-push-action@2cdde6103fc508318b64b186450689fc4feb4f46
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

---

### Python Container Pipeline (`.github/workflows/docker-python.yml`)

```yaml
name: Build Python Container

on:
  push:
    branches: [main]

permissions: {}

env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  build:
    name: Build Python Distroless Image
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    outputs:
      digest: ${{ steps.build_push.outputs.digest }}
    steps:
      - uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - uses: docker/setup-buildx-action@d70bba72b1f3ed2237583bb6c42978086055d046

      - id: meta
        uses: docker/metadata-action@8e5442c4ef9f78452d77bb8e2e604471b4028235
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: type=sha,prefix=sha-

      - uses: docker/login-action@e92390c5fb421da1463c202d546fed0ec5c39f20
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - id: build_push
        uses: docker/build-push-action@2cdde6103fc508318b64b186450689fc4feb4f46
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

---

## 5. Practical Hands-On Verification Laboratory

In this hands-on laboratory, you will configure a local Docker Buildx instance, compile a multi-stage Dockerfile, extract the immutable content digest, and verify layer cache efficiency.

### Step 1: Create Optimized Multi-Stage Dockerfile

Create a test workspace and Dockerfile:

```dockerfile
# /tmp/buildx-lab/Dockerfile
FROM golang:1.23-alpine AS builder
WORKDIR /src

# Layer 1: Cached dependencies
COPY go.mod ./
RUN echo "module testapp" > go.mod

# Layer 2: Cached application build
COPY main.go ./
RUN CGO_ENABLED=0 go build -ldflags="-w -s" -o /bin/app main.go

# Minimal Distroless Runtime
FROM gcr.io/distroless/static:nonroot
COPY --from=builder /bin/app /bin/app
USER 65532:65532
ENTRYPOINT ["/bin/app"]
```

Create `/tmp/buildx-lab/main.go`:

```go
package main
import "fmt"
func main() {
    fmt.Println("Production Distroless App Online")
}
```

---

### Step 2: Initialize Docker Buildx Multi-Architecture Builder

Initialize a dedicated Buildx builder with BuildKit features:

```bash
docker buildx create --name enterprise-builder --use --bootstrap
docker buildx inspect enterprise-builder
```

*Expected Terminal Output:*
```text
Name:          enterprise-builder
Driver:        docker-container
Status:        running
Platforms:     linux/amd64, linux/arm64, linux/riscv64, linux/ppc64le, linux/s390x, linux/386, linux/arm/v7, linux/arm/v6
```

---

### Step 3: Execute Cached Build & Extract Immutable Digest

Execute a local build using BuildKit:

```bash
docker buildx build \
  --file /tmp/buildx-lab/Dockerfile \
  --tag local-test:sha-1049 \
  --output type=docker \
  /tmp/buildx-lab
```

Inspect the immutable digest of the compiled image:

```bash
docker inspect --format='{{index .Id}}' local-test:sha-1049
```

*Expected Terminal Output:*
```text
sha256:4d8a1bf728...
```

Notice that running the build a second time takes **under 0.5 seconds** because all intermediate layers report `CACHED`!

---

## 6. Command Quick-Reference Cheat Sheet

| Command / Flag | Action / Objective | Example Scenario |
| :--- | :--- | :--- |
| `docker buildx build --push` | Build and push directly to registry without local Docker daemon bloat | Standard CI runner workflow |
| `cache-to: type=gha,mode=max` | Store all intermediate build stage layers in GitHub cache | Maximize layer reuse across builds |
| `trivy image --exit-code 1` | Halt pipeline if high/critical CVEs are detected | Automated supply chain security gate |
| `cosign sign --yes <digest>` | Cryptographically sign OCI digest using GitHub OIDC token | Verify provenance of production image |
| `docker/metadata-action` | Automatically generate semver, branch, and commit SHA tags | Standardize container tagging syntax |

> [!cheatsheet] Container Image Pipelines — Master Cheat Sheet
> ### 1. Buildx & Layer Caching
> - `cache-from: type=gha` / `cache-to: type=gha,mode=max`: Export all intermediate multi-stage layers to GitHub Actions cache.
> - `FROM --platform=$BUILDPLATFORM`: Run compilers natively on x86_64 while cross-compiling for `TARGETARCH` (e.g., `arm64`).
> - `docker/metadata-action`: Generate deterministic commit-SHA and semver tags automatically.
>
> ### 2. Security Scanning & Signing
> - `trivy image --exit-code 1 --severity HIGH,CRITICAL <image>`: Fail builds when critical CVEs are present.
> - `cosign sign --yes <image>@sha256:...`: Sign immutable digests keyless using GitHub OIDC.
>
> ### 3. Container Pipeline Checklist
> - [ ] `COPY package*.json` / `go.mod` precedes `COPY . .` in the Dockerfile
> - [ ] `cache-to` includes `mode=max` for multi-stage builds
> - [ ] Registry push grants `packages: write` (GHCR) or `AcrPush` RBAC (ACR)
> - [ ] Downstream deploy jobs receive the `@sha256:...` digest, never `:latest`

---

## 7. Operational Validation Checkpoints

### Scenario 1: `denied: requested access to the resource is denied` During Push
**Context:** The `docker/build-push-action` finishes compiling the image but fails during the push stage with:
`ERROR: failed to solve: push access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed`

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
1. When pushing to GitHub Packages (`ghcr.io`), the workflow lacks `packages: write` in the `permissions:` block.
2. When pushing to Azure Container Registry (ACR), the managed identity / service principal lacks the Azure RBAC role `AcrPush`.

**Resolution Steps:**
1. For GHCR, declare permissions explicitly:
   ```yaml
   permissions:
     packages: write
     contents: read
   ```
2. For ACR, grant the push role to your OIDC Service Principal:
   ```bash
   az role assignment create \
     --assignee <client-id> \
     --role AcrPush \
     --scope /subscriptions/<sub-id>/resourceGroups/<rg>/providers/Microsoft.ContainerRegistry/registries/<acr-name>
   ```
</details>

---

### Scenario 2: Multi-Architecture Build Times Out During ARM64 Emulation
**Context:** You configure `platforms: linux/amd64,linux/arm64`. The `amd64` compilation finishes in 40 seconds, but the `arm64` step runs for 35 minutes before hitting the GitHub Actions timeout limit.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
GitHub-hosted `ubuntu-latest` runners are x86_64 machines. Compiling ARM64 binaries via QEMU CPU instruction translation involves heavy emulation overhead, especially for CPU-intensive language compilers (Go, Rust, C++).

**Resolution Steps:**
1. Use native cross-compilation within the Dockerfile rather than full OS emulation:
   ```dockerfile
   FROM --platform=$BUILDPLATFORM golang:1.23 AS builder
   ARG TARGETARCH
   RUN GOARCH=$TARGETARCH go build -o /bin/app main.go
   ```
   `$BUILDPLATFORM` ensures the Go compiler runs natively at full speed on x86_64 while producing an ARM64 binary!
2. Or utilize GitHub-hosted native ARM64 runners (`runs-on: ubuntu-24.04-arm`).
</details>

---

### Scenario 3: Buildx Cache Misses on Every Commit Despite Zero Dependency Changes
**Context:** `actions/cache` is configured, but Docker BuildKit outputs zero `CACHED` steps on subsequent runs, re-running `npm install` on every single PR.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The `cache-to` configuration omitted `mode=max`. By default, BuildKit only caches the *final* stage layers (`mode=min`). In multi-stage builds, intermediate stages (like the compilation stage where dependencies are installed) are discarded from the cache!

**Resolution Steps:**
Explicitly set `mode=max` in the build-push action:
```yaml
cache-to: type=gha,mode=max
```
This forces BuildKit to export layers for all intermediate multi-stage builds into the cache.
</details>

---

## 8. Further Reading & Official Documentation

- [Docker Buildx Official Documentation](https://docs.docker.com/build/architecture/)
- [GitHub Actions: docker/build-push-action](https://github.com/docker/build-push-action)
- [Aqua Security: Trivy Container Vulnerability Scanner](https://aquasecurity.github.io/trivy/)
- [Sigstore Cosign: Container Signing Documentation](https://docs.sigstore.dev/cosign/overview/)
- [Open Container Initiative (OCI) Image Format Specification](https://github.com/opencontainers/image-spec)

---

## Interview questions

> [!interview]
> **Why does a multi-stage Dockerfile miss the Buildx cache on every CI run even when `actions/cache` or `type=gha` is enabled?**  
> By default, BuildKit exports cache layers with `mode=min`, which only saves the final runtime stage. Intermediate builder stages (where `npm ci` or `go mod download` run) are discarded unless you explicitly set `cache-to: type=gha,mode=max`.

> [!interview]
> **How do you speed up a `linux/amd64,linux/arm64` Go build that times out under QEMU emulation on x86_64 runners?**  
> Use native cross-compilation with `FROM --platform=$BUILDPLATFORM golang:1.23 AS builder` and pass `ARG TARGETARCH` into `GOARCH=$TARGETARCH go build`, or run the ARM64 leg on native ARM64 runners (`ubuntu-24.04-arm`).

> [!interview]
> **What is the difference between tagging an image with `sha-a1b2c3d` versus referencing `image@sha256:7f9b84a...`?**  
> A tag like `sha-a1b2c3d` is still a human-readable pointer in the registry that could theoretically be overwritten, whereas `@sha256:7f9b84a...` is the cryptographic content digest of the OCI manifest list—making it mathematically immutable and verifiable by `cosign`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Container Image Pipelines Quiz](/practice/quiz/learn-cicd-03-container-image-pipelines/).

<details>
<summary><strong>1. Why must `COPY package*.json` and `RUN npm ci` come before `COPY . .` in a Dockerfile?</strong></summary>

So that application source edits only invalidate the final copy/build layers, preserving the cached dependency layer across commits.
</details>

<details>
<summary><strong>2. What does `mode=max` change in `cache-to: type=gha,mode=max`?</strong></summary>

It exports layers from all intermediate stages of a multi-stage build rather than only the final stage (`mode=min`).
</details>

<details>
<summary><strong>3. Which two permissions or roles are commonly missing when `docker/build-push-action` fails with `denied: requested access to the resource is denied`?</strong></summary>

`packages: write` in the workflow `permissions:` block for GHCR, or the `AcrPush` RBAC role on the OIDC Service Principal for Azure Container Registry.
</details>

<details>
<summary><strong>4. Why does `trivy image --exit-code 1` run before or alongside registry promotion?</strong></summary>

It turns vulnerability scanning into a hard CI gate that blocks images containing `HIGH` or `CRITICAL` CVEs from reaching production.
</details>

<details>
<summary><strong>5. What does `FROM --platform=$BUILDPLATFORM` solve in multi-architecture builds?</strong></summary>

It runs the compiler natively on the runner's host CPU architecture instead of slow QEMU emulation, cross-compiling for `$TARGETARCH`.
</details>

<details>
<summary><strong>6. What does `cosign sign --yes <digest>` use in GitHub Actions to sign an image without static private keys?</strong></summary>

It uses GitHub's OIDC identity token (`id-token: write`) for keyless Sigstore signing tied to the repository and workflow identity.
</details>

---

## Summary

- **Pin deployments to OCI digests:** Use commit SHA and semver tags for humans, but promote `@sha256:...` digests across environments.
- **Keep BuildKit caches hot:** Order Dockerfile layers stably and set `cache-to: type=gha,mode=max` for multi-stage builds.
- **Gate and sign artifacts:** Block critical CVEs with `trivy` and sign pushed digests keyless with `cosign`.
- **Avoid QEMU bottlenecks:** Cross-compile via `$BUILDPLATFORM` and `$TARGETARCH` or use native ARM64 runners.

---

## Next

Continue to [04 - Continuous Deployment Strategies](../04-continuous-deployment-strategies/README.md) to safely deploy immutable container images to Kubernetes using Rolling Updates, Blue/Green switches, and Automated Rollbacks.
