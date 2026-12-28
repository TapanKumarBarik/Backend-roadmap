# Module 03: Dockerfile Deep Dive — BuildKit Layer Caching, Instruction Hygiene, and Context Trimming

<!-- hero: hld -->
**Track 02: Docker · Lesson 4 of 14** · Prerequisites: [Module 01 (Kernel Namespaces & cgroups)](../01-containers-vs-vms-concepts/README.md), [Module 02 (OverlayFS & Images)](../02-images-and-containers/README.md)

> [!sixty]
> 1. **Order Dockerfile instructions from least-frequently changed to most-frequently changed.** A cache miss on any line invalidates every instruction below it in the build.
> 2. **Copy dependency manifests before application source code.** Copy `package.json` or `requirements.txt` and install dependencies before `COPY . .` so code edits don't trigger full dependency reinstalls.
> 3. **Always use JSON Exec Form for `ENTRYPOINT` and `CMD`.** `CMD ["node", "server.js"]` runs your app as PID 1 so it receives `SIGTERM`, whereas shell form `CMD node server.js` wraps it in `/bin/sh -c` and swallows shutdown signals.
> 4. **Keep a strict `.dockerignore` file.** Without it, `docker build .` tars and uploads `.git`, `node_modules`, and `.env` files to the daemon on every build.
> 5. **Never pass secrets with `ARG` or `ENV`.** Both leak into `docker history` and image metadata; use BuildKit `--mount=type=secret` for build-time credentials.

## Roadmap

A sloppy Dockerfile turns a 5-second incremental build into a 10-minute dependency reinstall, ships `.env` secrets in the build context, and prevents graceful shutdowns in production. BuildKit caching and instruction hygiene fix all three.

After this lesson you will be able to:

- structure `COPY` and `RUN` instructions to maximize BuildKit layer cache hits
- explain the difference between `COPY` vs `ADD`, `ENV` vs `ARG`, and `ENTRYPOINT` vs `CMD`
- choose JSON Exec Form over Shell Form so PID 1 receives `SIGTERM` directly
- trim build contexts with `.dockerignore` and pass build-time secrets safely with `--mount=type=secret`

> [!key] BuildKit evaluates cache top-to-bottom: put stable base setup and dependency installs first, copy fast-changing source code last, and always launch PID 1 in JSON Exec Form.

<!-- play: learn-docker-layer-lab -->

> [!TIP]
> **The Golden Rule of Production Dockerfile Authoring**  
> Order instructions strictly from lowest frequency of mutation to highest frequency of mutation to maximize **BuildKit Layer Cache** retention. Never execute `COPY . .` before copying dependency manifests (`package.json`, `go.mod`, `requirements.txt`) and running package installations. Always declare executable commands using the **JSON Exec Form (`CMD ["node", "server.js"]`)** rather than the Shell Form (`CMD node server.js`) to ensure the application runs directly as **PID 1** rather than a subshell that swallows `SIGTERM` signals. Finally, maintain a strict `.dockerignore` to avoid transmitting `.git`, local secrets, or virtual environments to the daemon context.

---

## 1. Visual Mental Models

### 1.1 BuildKit Layer Invalidation Cascade

> [!model] Think of a Dockerfile build like a row of dominoes: if domino #3 (`COPY requirements.txt`) stays unchanged, BuildKit reuses dominoes #1–#4 straight from cache. The moment you tip domino #5 (`COPY app.py`), every domino after it falls and must be rebuilt.

Docker evaluates layer caches sequentially from top to bottom. The instant a single layer's inputs change, all downstream layers are invalidated:

**Step 1: Cached Prefix Layers (Cache Hits)**

```mermaid
flowchart TD
    L1["FROM python:3.12-slim<br/>(CACHE HIT)"] --> L2["WORKDIR /code<br/>(CACHE HIT)"]
    L2 --> L3["COPY requirements.txt .<br/>(CACHE HIT: Checksum match)"]
    L3 --> L4["RUN pip install -r requirements.txt<br/>(CACHE HIT: Saves 45s)"]
```

**Step 2: Invalidated Suffix Layers (Cache Miss)**

```mermaid
flowchart TD
    L5["COPY app.py .<br/>(Developer edited file)"] -->|"Hash changed"| M1["CACHE MISS (Rebuilds)"]
    M1 --> L6["EXPOSE 8000<br/>(Downstream invalidated)"]
    L6 --> L7["CMD ['python', 'app.py']<br/>(Metadata rebuilt)"]
```

### 1.2 `ENTRYPOINT` vs. `CMD` Interaction and Exec Form

The syntax used to define container processes determines signal propagation and argument injection:

**JSON Exec Form (Preferred)**

```mermaid
flowchart TD
    EF["ENTRYPOINT ['python']<br/>CMD ['app.py']"] -->|"docker run myapp --port 8080"| EF_Res["execve: python app.py --port 8080<br/>(Runs as PID 1)"]
```

**Shell Form (Anti-Pattern)**

```mermaid
flowchart LR
    SF["CMD python app.py"] -->|"docker run myapp"| SF_Res["execve: /bin/sh -c 'python app.py'<br/>(Shell=PID 1; SIGTERM swallowed)"]
```

---

## 2. Technical Reference Matrices

### 2.1 Complete Dockerfile Instruction Reference Grid

| Instruction | Execution Phase | Creates Filesystem Layer? | Primary Purpose | Common Pitfall |
| :--- | :--- | :---: | :--- | :--- |
| `FROM` | Build Init | Yes (Base) | Defines the parent base image (e.g. `python:3.12-slim`) | Using unpinned mutable tags like `latest` |
| `WORKDIR` | Build / Runtime | Yes (Dir Metadata) | Sets the execution context directory; creates directory if missing | Using `RUN cd /app` (directory change does not persist across layers) |
| `COPY` | Build | Yes | Copies files/directories from build context to image | Copying entire workspace before dependency install |
| `ADD` | Build | Yes | Copies files, auto-extracts local `.tar` files, fetches URLs | Unintended archive extraction; prefer `COPY` |
| `RUN` | Build | Yes | Executes commands in a temporary container and commits the layer | Leaving package manager cache files (`/var/cache/apt`) |
| `ENV` | Build / Runtime | Yes (Metadata) | Sets persistent environment variables | Exposing secret API keys or database passwords |
| `ARG` | Build Only | No (Ephemeral) | Passes build-time parameters (`--build-arg`) | Assuming `ARG` is accessible at runtime |
| `EXPOSE` | Runtime Metadata | No | Documents container port listening intentions | Assuming `EXPOSE` binds the port to host interfaces |
| `USER` | Build / Runtime | Yes (Metadata) | Sets non-root user UID/GID for subsequent commands | Running containers as root (`UID 0`) in production |
| `HEALTHCHECK` | Runtime | No (Metadata) | Configures automated liveness probing by Docker daemon | Aggressive timeouts causing false-positive pod restarts |
| `ENTRYPOINT` | Runtime | No (Metadata) | Sets the immutable primary executable | Shell form wrapping in `/bin/sh -c` |
| `CMD` | Runtime | No (Metadata) | Sets default arguments or fallback command | Accidental override during `docker run` |

### 2.2 Shell Form vs. Exec Form Signal Handling

> [!pitfall] Using `RUN apt-get update` in one `RUN` instruction and `RUN apt-get install -y curl` in a second `RUN` instruction caches the stale package index in the first layer, causing future builds to fail with `404 Not Found` when package versions rotate upstream. Always combine `apt-get update && apt-get install` in a single `RUN` layer and clean `/var/lib/apt/lists/*`.

| Property | Shell Form (`CMD node app.js`) | JSON Exec Form (`CMD ["node", "app.js"]`) |
| :--- | :--- | :--- |
| **System Call** | `execve("/bin/sh", ["-c", "node app.js"])` | `execve("/usr/local/bin/node", ["node", "app.js"])` |
| **PID 1 Identity** | `/bin/sh` | `node` |
| **`SIGTERM` Forwarding** | ❌ **No.** `/bin/sh` does not forward signals to child processes | **Yes.** Application receives `SIGTERM` directly |
| **Shutdown Behavior** | Stalls until 10s timeout expires; terminated with `SIGKILL` | Graceful connection draining and socket cleanup |

---

## 3. Production War Story: The CI/CD Stale Cache Security Breach

### The Incident
A financial payments service built its Docker images in a GitLab CI/CD pipeline using a common pattern:
```dockerfile
FROM ubuntu:latest
RUN apt-get update && apt-get install -y openssl curl
COPY . /app
WORKDIR /app
CMD ["./start.sh"]
```

The CI runner had Docker layer caching enabled to accelerate builds. 

During an emergency zero-day patch cycle for an OpenSSL remote code execution vulnerability (CVE-2024-xxxx):
- The security team pushed a commit updating documentation, expecting CI to build a patched image.
- Because `FROM ubuntu:latest` was already cached on the runner and the text `RUN apt-get update ...` was unchanged, BuildKit returned `CACHED` for the dependency layer.
- The build finished in 4 seconds. The production team deployed the new image to production, assuming the latest OpenSSL packages were installed.
- **The Disaster:** A penetration testing audit discovered that production was still executing a 14-month-old OpenSSL binary with active vulnerabilities. The `apt-get update` command had not actually executed in over a year because the instruction text had never changed.

```mermaid
sequenceDiagram
    autonumber
    participant Git as Git Commit
    participant CI as CI Runner (BuildKit)
    participant Prod as Prod Cluster

    Git->>CI: Push code (expect OpenSSL patch)
    CI->>CI: FROM ubuntu:latest -> CACHE HIT
    CI->>CI: RUN apt-get update ... -> CACHE HIT
    Note over CI: Never queries Apt mirrors!<br/>Reuses 14-month-old cached layer
    CI->>Prod: Deploy image tagged 'v2.4.1'
    Note over Prod: Vulnerable OpenSSL in production!<br/>Failed SOC2 audit
```

### The Post-Mortem & Fix
1. **Never use mutable base tags:** Pin base images by exact cryptographic SHA256 digest:
   ```dockerfile
   FROM ubuntu:24.04@sha256:72297848456d5d37d1262630108ab308d3e9ec7ed1c3286a32fe09856619a782
   ```
2. **Combine Package Updates with Cache Busting:** Use BuildKit's dedicated cache mounts to ensure package lists stay fresh without cache pollution:
   ```dockerfile
   RUN --mount=type=cache,target=/var/cache/apt \
       apt-get update && apt-get install -y --no-install-recommends openssl
   ```
3. **Automate Container Scanning:** Integrate tools like Trivy or Grype in CI to scan the final compiled image layers before deployment.

---

## 4. Multi-Language Production Dockerfile Blueprints

Below are complete, production-hardened Dockerfile templates for Go, Node.js/TypeScript, and Python. Each implements strict layer ordering, context isolation, non-root execution, and explicit `HEALTHCHECK` definitions.

````carousel
```dockerfile
# Dockerfile.go
# syntax=docker/dockerfile:1.7
# Stage 1: Build binary using official Go compiler
FROM golang:1.23-alpine AS builder
WORKDIR /src

# Cache dependencies independently from source code
COPY go.mod go.sum ./
RUN go mod download

# Copy application source and compile statically
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-w -s" -o /bin/server .

# Stage 2: Minimal Distroless runtime
FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=builder /bin/server /app/server

# Expose documentation port
EXPOSE 8080

# Run as built-in non-root user (UID 65532)
USER nonroot:nonroot

# Exec form guarantees server is PID 1
ENTRYPOINT ["/app/server"]
```
<!-- slide -->
```dockerfile
# Dockerfile.node
# syntax=docker/dockerfile:1.7
FROM node:20-alpine AS base
WORKDIR /app

# Step 1: Install system security updates & dumb-init
RUN apk add --no-cache dumb-init

# Step 2: Cache package dependencies
COPY package.json package-lock.json ./
RUN npm ci --only=production && npm cache clean --force

# Step 3: Copy application source code
COPY . .

# Step 4: Configure non-root permissions
USER node

EXPOSE 3000
ENV NODE_ENV=production

# Healthcheck probing via native node script
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "http.get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# dumb-init adopts PID 1 and forwards signals
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "src/server.js"]
```
<!-- slide -->
```dockerfile
# Dockerfile.python
# syntax=docker/dockerfile:1.7
FROM python:3.12-slim AS runtime
WORKDIR /app

# Ensure standard output is delivered directly to terminal without buffering
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Create unprivileged system user
RUN groupadd -g 10001 appgroup && \
    useradd -u 10001 -g appgroup -s /sbin/nologin appuser

# Step 1: Install dependencies first to optimize caching
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Step 2: Copy application files and set ownership
COPY --chown=appuser:appgroup . .

# Switch to non-root user
USER appuser:appgroup
EXPOSE 8000

HEALTHCHECK --interval=20s --timeout=4s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1

# JSON exec form
ENTRYPOINT ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```
````

---

## 5. Practical Hands-On Verification CLI

Execute these steps in your terminal to verify BuildKit layer caching and context isolation:

```bash
# 1. Create a clean lab directory
mkdir -p ~/dockerfile-verification && cd ~/dockerfile-verification

# 2. Write an optimal .dockerignore
cat > .dockerignore <<'EOF'
.git
.env*
node_modules
__pycache__
*.log
EOF

# 3. Create sample app files
cat > requirements.txt <<'EOF'
fastapi==0.111.0
uvicorn==0.30.0
EOF

cat > main.py <<'EOF'
from fastapi import FastAPI
app = FastAPI()

@app.get("/health")
def health():
    return {"status": "healthy"}
EOF

# 4. Build image and record initial build duration
time docker build -f - -t api-service:v1 . <<'EOF'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py .
EXPOSE 8000
HEALTHCHECK --interval=5s --timeout=2s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
EOF

# 5. Modify application code ONLY and rebuild
echo "# Minor code edit" >> main.py
time docker build -f - -t api-service:v2 . <<'EOF'
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py .
EXPOSE 8000
HEALTHCHECK --interval=5s --timeout=2s CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
EOF

# Expected observation: "RUN pip install..." is marked CACHED; rebuild completes in <1 second!

# 6. Verify HEALTHCHECK functionality
docker run -d --name test-api -p 8000:8000 api-service:v2
sleep 10
docker ps --filter name=test-api --format '{{.Names}} : {{.Status}}'
# Expected output: test-api : Up 10 seconds (healthy)

# 7. Clean up
docker rm -f test-api
```

---

## 6. Operational Validation Checkpoints

> [!cheatsheet] Dockerfile & BuildKit — Master Cheat Sheet
> ### Layer Caching & Context
> - [ ] `.dockerignore` — exclude `.git`, `node_modules`, `.venv`, `.env`, `dist`
> - [ ] Copy manifests (`package.json`, `requirements.txt`, `go.mod`) before `COPY . .`
> - [ ] Combine `apt-get update && apt-get install -y --no-install-recommends ... && rm -rf /var/lib/apt/lists/*`
> ### Process & Secret Hygiene
> - [ ] `CMD ["python", "app.py"]` — always use JSON Exec Form for PID 1 signal delivery
> - [ ] `WORKDIR /app` — use `WORKDIR`, never `RUN cd /app`
> - [ ] `RUN --mount=type=secret,id=token ...` — never bake secrets into `ARG` or `ENV`
> - [ ] `HEALTHCHECK` — verify app readiness inside the container

<details>
<summary><strong>Checkpoint 1: Why does declaring `CMD ["node", "app.js"]` allow graceful shutdown, while `CMD node app.js` causes 10-second delays during deployment?</strong></summary>

> **Root Cause Analysis:**  
> - **Shell Form (`CMD node app.js`):** The Docker daemon wraps the command in `/bin/sh -c "node app.js"`. The shell process (`/bin/sh`) becomes PID 1, and Node.js runs as an unattached child process (PID 2). By default, the POSIX shell does not forward `SIGTERM` signals to child processes. When orchestrators stop the container, Node.js never receives `SIGTERM`. The container hangs for the entire 10-second grace period until the orchestrator issues a forced `SIGKILL`.  
> - **JSON Exec Form (`CMD ["node", "app.js"]`):** Docker invokes `execve` directly without a shell wrapper. Node.js executes directly as PID 1, receives `SIGTERM` immediately, closes active HTTP sockets, and shuts down cleanly in milliseconds.
</details>

<details>
<summary><strong>Checkpoint 2: What is the security danger of passing secrets via `ARG` (e.g. `--build-arg NPM_TOKEN=...`)?</strong></summary>

> **Root Cause Analysis:**  
> Values passed via `ARG` are permanently recorded in the image's metadata and layer history.  
> Any user with read access to the compiled image can extract the secret by running:
> ```bash
> docker history --no-trunc <image-name>
> docker inspect <image-name>
> ```
> **Production Fix:** Never use `ARG` or `ENV` for credentials. Use BuildKit secret mounts:
> ```dockerfile
> RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm install
> ```
> Secret mounts expose the credential only in memory during that specific `RUN` step and never bake it into the resulting image layers.
</details>

<details>
<summary><strong>Checkpoint 3: How does a missing `.dockerignore` file degrade build performance even if the Dockerfile only copies one file?</strong></summary>

> **Root Cause Analysis:**  
> When you execute `docker build .`, the Docker CLI tar-archives the **entire current directory** (the build context) and uploads it across the daemon socket before parsing the first line of the Dockerfile.  
> 
> If the directory contains a `.git` folder ($500\text{ MB}$) or a `node_modules` directory ($800\text{ MB}$):
> 1. The CLI archives and transfers $1.3\text{ GB}$ of data to the Docker daemon on every single build.
> 2. Build initiation stalls for $15\text{–}30\text{ seconds}$ on "Transferring context."  
> Maintaining `.dockerignore` filters out irrelevant directories at the client level, reducing context uploads to a few kilobytes.
</details>

---

---

## Interview questions

> [!interview] "Why should you copy `package.json` and run `npm ci` before `COPY . .` in a Dockerfile?"
> Docker caches each instruction layer based on its command and the checksum of copied files. If `COPY . .` runs first, editing a single line of application code invalidates the cache and forces `npm ci` to re-run from scratch. Separating manifest copy + install keeps the dependency layer cached across code-only changes.

> [!interview] "What is the difference between `CMD ["app"]` and `CMD app`?"
> `CMD ["app"]` (JSON Exec Form) executes `app` directly via `execve` as PID 1, so it receives `SIGTERM` on `docker stop`. `CMD app` (Shell Form) wraps it in `/bin/sh -c "app"`, making `/bin/sh` PID 1, which does not forward `SIGTERM` and causes 10-second shutdown timeouts.

> [!interview] "Why is `--build-arg API_KEY=...` unsafe for passing private tokens during `docker build`?"
> `ARG` values are embedded in the image's build history and config metadata, readable by anyone with `docker history --no-trunc`. Instead, use BuildKit secret mounts (`RUN --mount=type=secret,id=...`) which mount the secret in memory only for that single `RUN` step.

## Quiz

1. Which instruction changes the working directory persistently for subsequent Dockerfile instructions and runtime?
   <details>
   <summary>Show answer</summary>

   **Answer:** `WORKDIR` (whereas `RUN cd /dir` only affects that single subshell and resets on the next line).
   </details>

2. Why should you prefer `COPY` over `ADD` for standard local files?
   <details>
   <summary>Show answer</summary>

   **Answer:** `COPY` only copies local files transparently, whereas `ADD` also auto-extracts `.tar` archives and fetches remote URLs, which can introduce unexpected behavior.
   </details>

3. Which file prevents `docker build .` from sending `.git` and `.env` to the Docker daemon?
   <details>
   <summary>Show answer</summary>

   **Answer:** `.dockerignore` in the build context root.
   </details>

4. True or false: `EXPOSE 8080` in a Dockerfile automatically publishes port 8080 on the host machine.
   <details>
   <summary>Show answer</summary>

   **Answer:** **False.** `EXPOSE` is runtime metadata/documentation; you still need `-p 8080:8080` (or Compose `ports:`) to bind a host port.
   </details>

5. How do `ENTRYPOINT` and `CMD` interact when both are written in JSON Exec Form?
   <details>
   <summary>Show answer</summary>

   **Answer:** `ENTRYPOINT` defines the fixed executable and `CMD` supplies its default arguments, which can be overridden by trailing arguments to `docker run`.
   </details>

6. Which BuildKit feature lets a `RUN` step read an NPM or PyPI token without storing it in any image layer?
   <details>
   <summary>Show answer</summary>

   **Answer:** `RUN --mount=type=secret,id=...` paired with `docker build --secret id=...,src=...`.
   </details>

[Take the full 16-question interactive quiz](/practice/quiz/learn-docker-03-dockerfile-deep-dive/)

## Summary

- Structure Dockerfiles from least-changed to most-changed instructions (`FROM` → `WORKDIR` → manifest `COPY` → dependency `RUN` → source `COPY`) to maximize BuildKit cache reuse.
- Use `.dockerignore` to shrink build context uploads and keep `.git` or local secrets out of the daemon.
- Prefer JSON Exec Form (`["exec", "arg"]`) for `ENTRYPOINT` and `CMD` so your application runs as PID 1 and handles `SIGTERM`.
- Use BuildKit `--mount=type=secret` instead of `ARG` or `ENV` for build-time credentials.

## 7. Curriculum Navigation

- [← Back to Module 02: Images and Containers Deep Dive](../02-images-and-containers/README.md)
- [Back to Docker & Containers Overview](../README.md)
- [Proceed to Module 04: Volumes and Bind Mounts](../04-volumes-and-bind-mounts/README.md)
