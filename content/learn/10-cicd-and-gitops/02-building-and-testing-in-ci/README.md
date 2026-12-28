# 02 - Building and Testing in CI

<!-- hero: hld -->
**Track 10: CI/CD & GitOps · Lesson 3 of 9** · Prerequisites: [00 - CI/CD Concepts](../00-cicd-concepts-and-pipeline-anatomy/README.md), [01 - GitHub Actions Deep Dive](../01-github-actions-deep-dive/README.md)

> [!sixty]
> 1. **Tier tests by speed and cost.** Run 10–30s lint/SAST checks first, fast in-memory unit tests second, and `services:`-backed integration tests third so broken PRs fail in seconds.
> 2. **Always attach healthchecks to `services:` containers.** Without `--health-cmd` (`pg_isready`, `redis-cli ping`), the test runner races ahead of database startup and fails with `ECONNREFUSED`.
> 3. **Enable `strict: true` in branch protection.** Requiring branches to be up to date with `main` prevents two independently green PRs from breaking `main` when merged together.
> 4. **Never let pipes mask test failures.** Run shell steps with `set -euo pipefail` so `pytest | tee test.log` exits non-zero when tests fail.
> 5. **Quarantine flaky tests instead of hitting re-run.** Re-running until green trains engineers to ignore failures and can let destructive migrations slip into `main`.

> [!TIP]
> **The Golden Rule of CI Testing Gates**: **A test suite that developers re-run until it passes is not a gate; it is an illusion.** Eliminate flaky tests aggressively. Always configure branch protection with **`strict: true`** (Require branches to be up to date before merging) so integration tests validate the final merged state against `main`. Spin up real ephemeral dependencies using GitHub Actions **`services:`** containers rather than mocking database drivers.

## Roadmap

Fast, trustworthy CI gates catch bugs and schema regressions before merge without slowing engineers down with flaky reruns or stale branch merges.

After this lecture you will be able to:
- Organize CI verification into fail-fast tiers from lint/SAST and unit tests to database-backed integration suites.
- Configure ephemeral PostgreSQL and Redis `services:` containers with Docker healthchecks so tests never race DB startup.
- Enforce branch protection with `strict: true` and required status checks via the GitHub CLI (`gh api`).
- Prevent silent exit-code masking in CI logs using `set -euo pipefail` and quarantine non-deterministic tests.

> [!key]
> Pair `services:` healthchecks, `set -euo pipefail`, and `strict: true` branch protection so every merge is tested deterministically against the latest `main`.

<!-- play: learn-cicd-canary-lab -->

---

## 1. Visual Mental Models: The CI Verification Pipeline

In production CI architectures, code verification operates across distinct tiers ordered by execution speed and resource cost:

**Part 1: Static Checks & Unit Tests on Runner**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant GH as GitHub PR
    participant Runner as Actions Runner VM

    Dev->>GH: Open PR (feature -> main)
    GH->>Runner: Trigger ci-verification.yml
    Note over Runner: Phase 1: Static Checks (30s)<br/>Linters, Formatters, Gitleaks
    Note over Runner: Phase 2: Unit Tests (60s)<br/>In-memory business logic
    Runner-->>GH: Static & Unit phases passed
```

**Part 2: Ephemeral Service Containers & Branch Gate**

```mermaid
sequenceDiagram
    autonumber
    participant Runner as Actions Runner VM
    participant Services as Services (Postgres & Redis)
    participant Gate as Branch Protection

    Runner->>Services: Start ephemeral Postgres & Redis
    Services-->>Runner: Healthchecks pass (5432 & 6379)
    Note over Runner: Phase 3: Integration Tests (120s)<br/>Real SQL migrations & txns
    Runner->>Gate: Post ci/test-suite: SUCCESS
    Gate-->>Runner: Up-to-date with main - merge unlocked
```

---

### Service Containers vs Host Process Execution

```mermaid
flowchart TD
    subgraph RunnerVM ["Actions Runner VM (ubuntu-latest)"]
        TestRunner["Language Test Runner<br/>(go test / npm test / pytest)"]
        subgraph DockerBridge ["Service Containers (tmpfs)"]
            Postgres["PostgreSQL 16<br/>127.0.0.1:5432"]
            Redis["Redis 7<br/>127.0.0.1:6379"]
        end
        TestRunner -->|"TCP :5432"| Postgres
        TestRunner -->|"TCP :6379"| Redis
    end
    NoteHost["Host runner = max CPU<br/>tmpfs DB = 10x faster I/O"]
    Postgres --- NoteHost
```

---

## 2. Technical Comparison: Testing Tiers & Service Containers

### CI Testing Tiers Specification Matrix

| Testing Tier | Typical Duration | External Dependencies | Mocking Strategy | CI Gating Priority |
| :--- | :--- | :--- | :--- | :--- |
| **Lint & SAST** | 10 – 30 seconds | None | Not applicable | **Phase 1**: Fail-fast first |
| **Unit Tests** | 30 – 90 seconds | In-memory only | Mock all external I/O & network | **Phase 2**: Fail-fast before database boot |
| **Integration Tests** | 2 – 5 minutes | Real DB / Cache | Ephemeral `services:` containers | **Phase 3**: Run on passing unit tests |
| **Contract / E2E** | 5 – 15 minutes | Staging cluster / wiremock | Pact / WireMock recording | **Phase 4**: Nightly or pre-merge gate |

---

### GitHub Actions `services:` Configuration Syntax

When using GitHub Actions service containers, always declare robust health checks so the test runner does not attempt to dial the database before the daemon finishes initializing:

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: test_user
          POSTGRES_PASSWORD: test_password
          POSTGRES_DB: test_db
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5
      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5
```

> [!model]
> Think of CI testing tiers like an **airport security funnel**: a quick boarding-pass check (lint/SAST) and carry-on scan (unit tests) reject obvious issues in seconds before passengers ever reach full secondary screening (ephemeral Postgres/Redis integration containers).

---

## 3. Production War Story: The Flaky Test Retry Stampede & Schema Annihilation

### Incident Overview
A tier-1 fintech processing platform maintained an automated continuous delivery pipeline requiring a passing test suite before staging promotion. An integration test verifying database transactions suffered from intermittent test race conditions, failing approximately 15% of the time.

Engineers routinely hit "Re-run all jobs" until the run randomly turned green. During a high-stress emergency deployment, a pull request containing a destructive SQL migration (`DROP COLUMN legacy_user_id`) had a broken fallback handler masked by a flaky test pass on retry attempt 6. The PR merged into `main`, and the migration permanently destroyed the legacy foreign key table across production, severing legacy merchant API integrations for 52 minutes.

> [!pitfall]
> **Disabling `strict: true` or tolerating flaky tests with manual retries.** Without `strict: true`, two PRs can pass CI against an old `main` and break production when merged together; with flaky retries, engineers lose signal and merge real defects on a lucky green run.

### The Catastrophic Failure Sequence

**Part 1: Flaky Test Retried Until False Green**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant GH as GitHub PR
    participant CI as Actions Runner

    Dev->>GH: Open PR with flawed migration
    GH->>CI: Run integration tests
    Note over CI: Test 84 fails on FK error (RED)
    Dev->>GH: Re-run failed jobs (Attempts 2 & 3 fail)
    Dev->>GH: Re-run (Attempt 4 PASSES via race timing)
    CI-->>GH: Status check reports GREEN
```

**Part 2: Stale Merge & Schema Annihilation**

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant GH as GitHub PR
    participant DB as Production Database

    Note over GH: Branch protection satisfied
    Dev->>GH: Merge PR to main
    GH->>DB: CD executes migration
    Note over DB: Drops legacy foreign key<br/>2,400 merchant POS offline
```

### Root Cause Analysis
1. **Flaky Test Normalization**: The engineering organization tolerated non-deterministic tests. Because "Re-run" was accepted practice, the failure of Test 84 was dismissed as "just the flaky test" rather than investigated as an actual code defect.
2. **Missing Strict Branch Protection**: Branch protection did not mandate `strict: true`. The branch was tested against a stale commit of `main` from 4 days earlier; when merged, it conflicted with another engineer's schema update.
3. **Piping Exit Code Masking**: The test execution step was written as `npm test | tee test.log`. In standard Bash, the exit status of a pipeline is the exit code of the *last* command (`tee`, which always returns 0). Unless `set -o pipefail` is active, failing tests report successful green status!

### The Remediation & Permanent Quality Policies
1. **Zero-Tolerance Test Quarantine**: Any test that fails once without code changes is quarantined into a non-blocking diagnostic suite until resolved.
2. **Mandatory Shell Safety in Workflows**: Enforce `set -euo pipefail` across all runner commands:
   ```yaml
   defaults:
     run:
       shell: bash
   ```
3. **Strict Branch Protection Configuration**:
   ```bash
   gh api -X PUT repos/:owner/:repo/branches/main/protection/required_status_checks \
     -f strict=true \
     -f 'contexts[]=test-suite'
   ```

---

## 4. Multi-Language Production Test Pipelines with Real Services

Below are production-ready GitHub Actions pipelines for **Go**, **Node.js/TypeScript**, and **Python**. Each workflow mounts real PostgreSQL and Redis service containers, runs database migrations, caches dependencies, and enforces an 85% code coverage threshold.

### Go Production Pipeline (`.github/workflows/go-ci.yml`)

```yaml
name: Go CI Test Suite

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions: {}

jobs:
  test:
    name: Unit & Integration Tests
    runs-on: ubuntu-latest
    permissions:
      contents: read
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: testuser
          POSTGRES_PASSWORD: testpassword
          POSTGRES_DB: testdb
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5
      redis:
        image: redis:7-alpine
        ports:
          - 6379:6379
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5

    env:
      DB_DSN: "postgres://testuser:testpassword@127.0.0.1:5432/testdb?sslmode=disable"
      REDIS_ADDR: "127.0.0.1:6379"

    steps:
      - name: Checkout Code
        uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - name: Setup Go with Cache
        uses: actions/setup-go@0c52d547c9bc32b1aa3301fd7a9cb496313a4491
        with:
          go-version: '1.23'
          cache: true

      - name: Verify Module Dependencies
        run: go mod verify

      - name: Run Database Migrations
        run: |
          go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
          migrate -path migrations -database "$DB_DSN" up

      - name: Run Tests with Race Detector & Coverage Gate
        run: |
          set -euo pipefail
          go test -v -race -covermode=atomic -coverprofile=coverage.out ./...
          
          # Enforce minimum 80% coverage threshold
          TOTAL_COV=$(go tool cover -func=coverage.out | grep total | awk '{print $3}' | sed 's/%//')
          echo "Total Test Coverage: ${TOTAL_COV}%"
          if (( $(echo "$TOTAL_COV < 80.0" | bc -l) )); then
            echo "Quality Gate FAILED: Coverage ${TOTAL_COV}% is below 80.0% threshold!"
            exit 1
          fi
```

---

### Node.js / TypeScript Pipeline (`.github/workflows/node-ci.yml`)

```yaml
name: Node.js CI Test Suite

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions: {}

jobs:
  test:
    name: TypeScript Build & Integration Tests
    runs-on: ubuntu-latest
    permissions:
      contents: read
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: nodeuser
          POSTGRES_PASSWORD: nodepassword
          POSTGRES_DB: nodedb
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5

    env:
      DATABASE_URL: "postgresql://nodeuser:nodepassword@127.0.0.1:5432/nodedb"

    steps:
      - uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - name: Setup Node.js with Cache
        uses: actions/setup-node@60edb5dd545a775178f525247059d6428237b63f
        with:
          node-version: 20.x
          cache: 'npm'

      - name: Deterministic Install
        run: npm ci

      - name: Type Check & Lint
        run: |
          npx tsc --noEmit
          npm run lint

      - name: Run Prisma / DB Migrations
        run: npx prisma migrate deploy

      - name: Run Jest Test Suite with Coverage
        run: |
          set -euo pipefail
          npm test -- --ci --coverage --coverageThreshold='{"global":{"branches":80,"functions":80,"lines":80}}'
```

---

### Python Pipeline (`.github/workflows/python-ci.yml`)

```yaml
name: Python CI Test Suite

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions: {}

jobs:
  test:
    name: Pytest & PostgreSQL Integration
    runs-on: ubuntu-latest
    permissions:
      contents: read
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: pyuser
          POSTGRES_PASSWORD: pypassword
          POSTGRES_DB: pydb
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5

    env:
      DATABASE_URL: "postgresql+asyncpg://pyuser:pypassword@127.0.0.1:5432/pydb"

    steps:
      - uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - name: Setup Python
        uses: actions/setup-python@0a5c61591373683505ea898e09a3ea4f39ef2b9c
        with:
          python-version: '3.11'
          cache: 'pip'

      - name: Install Dependencies
        run: |
          python -m pip install --upgrade pip
          pip install ruff pytest pytest-asyncio pytest-cov alembic asyncpg

      - name: Run Database Migrations
        run: alembic upgrade head

      - name: Run Tests with Coverage Gate
        run: |
          set -euo pipefail
          pytest --cov=app --cov-report=term-missing --cov-fail-under=85
```

---

## 5. Practical Hands-On Verification Laboratory

In this hands-on laboratory, you will configure a GitHub Actions workflow with an active PostgreSQL service container, verify that pipe failures are not swallowed, and configure branch protection using the GitHub CLI.

### Step 1: Scaffold Workflow with Ephemeral Database

Create `.github/workflows/ci-integration.yml`:

```yaml
name: CI Verification

on:
  pull_request:
    branches: [main]

permissions: {}

jobs:
  validate:
    name: Database Smoke Test
    runs-on: ubuntu-latest
    permissions:
      contents: read
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: testadmin
          POSTGRES_PASSWORD: secretpassword
          POSTGRES_DB: validation_db
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 5s
          --health-timeout 2s
          --health-retries 5

    steps:
      - uses: actions/checkout@b4ffde65f46336ab88eb53be808477a3936bae11

      - name: Validate Database Connectivity
        run: |
          sudo apt-get update && sudo apt-get install -y postgresql-client
          export PGPASSWORD=secretpassword
          psql -h 127.0.0.1 -U testadmin -d validation_db -c "SELECT version();"

      - name: Seed Ephemeral Table & Verify Isolation
        run: |
          export PGPASSWORD=secretpassword
          psql -h 127.0.0.1 -U testadmin -d validation_db -c "CREATE TABLE accounts (id INT PRIMARY KEY, balance NUMERIC); INSERT INTO accounts VALUES (1, 1500.00);"
          RESULT=$(psql -h 127.0.0.1 -U testadmin -d validation_db -t -c "SELECT balance FROM accounts WHERE id = 1;")
          echo "Verified Account Balance: $RESULT"
```

---

### Step 2: Configure Strict Branch Protection via GitHub CLI

To make `validate` a non-negotiable blocking gate before any PR can be merged into `main`, execute via `gh` CLI:

```bash
# 1. Inspect current branch protection
gh api repos/:owner/:repo/branches/main/protection

# 2. Enforce required status check with strict branch up-to-date policy
gh api -X PUT repos/:owner/:repo/branches/main/protection/required_status_checks \
  -H "Accept: application/vnd.github+json" \
  -F strict=true \
  -F "contexts[]=Database Smoke Test"

# 3. Require at least one pull request review approval
gh api -X PUT repos/:owner/:repo/branches/main/protection/required_pull_request_reviews \
  -H "Accept: application/vnd.github+json" \
  -F required_approving_review_count=1 \
  -F dismiss_stale_reviews=true
```

---

### Step 3: Verify Pipefail Behavior

Verify that shell scripts fail if an upstream piped command fails:

```bash
# ❌ VULNERABLE: Exits with 0 because grep succeeded!
(exit 1) | grep "something" || true

# ✅ SECURE: Fails with code 1 because pipefail is set!
bash -c "set -euo pipefail; (exit 1) | grep 'something'"
```

*Expected Terminal Output:*
```text
(Exit Code 1)
```

---

## 6. Command Quick-Reference Cheat Sheet

| Command / Flag | Action / Objective | Example Scenario |
| :--- | :--- | :--- |
| `set -euo pipefail` | Force script failure if any pipeline command errors | Prevent masked test failures |
| `gh pr checks <pr-number>` | Inspect live status check outputs on a pull request | CLI diagnostics of CI failures |
| `actions/setup-*` with `cache: true` | Automatic lockfile-based package caching | Reduce CI run times by 70% |
| `options: --health-cmd` | Verify container readiness before running tests | Prevent `ECONNREFUSED` on database boot |
| `gh api .../protection/required_status_checks` | Enforce required merge checks programmatically | Automate repository governance |

> [!cheatsheet] Building & Testing in CI — Master Cheat Sheet
> ### 1. Ephemeral Service Containers
> - `--health-cmd pg_isready --health-interval 5s --health-retries 5`: Block test steps until Postgres is ready.
> - `--health-cmd "redis-cli ping"`: Verify Redis readiness before integration tests connect.
>
> ### 2. Shell & Branch Protection Hygiene
> - `set -euo pipefail`: Ensure piped test commands (`pytest | tee test.log`) propagate non-zero exit codes.
> - `strict: true`: Require PR branches to be up to date with `main` before merging.
> - `gh pr checks <pr-number>`: Inspect live status checks from the terminal.
>
> ### 3. CI Gate Verification Checklist
> - [ ] Lint/SAST and unit tests run before booting database service containers
> - [ ] Every `services:` container defines an explicit `--health-cmd`
> - [ ] `set -euo pipefail` is active in shell steps using pipes
> - [ ] Branch protection enforces `strict: true` and required status checks on `main`

---

## 7. Operational Validation Checkpoints

### Scenario 1: Integration Tests Fail with `ECONNREFUSED 127.0.0.1:5432`
**Context:** The integration test job begins executing and immediately crashes with connection refused on port 5432. Re-running the job occasionally allows it to succeed.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The service container configuration omitted the `options: --health-cmd` check. The host runner executed the test command while the PostgreSQL container was still spinning up and formatting its initial database catalog.

**Resolution Steps:**
Always attach the container healthcheck options:
```yaml
options: >-
  --health-cmd pg_isready
  --health-interval 5s
  --health-timeout 2s
  --health-retries 5
```
GitHub Actions will pause job step execution until the healthcheck command returns code 0.
</details>

---

### Scenario 2: Two Green PRs Merge, Breaking the `main` Branch
**Context:** Developer A opens PR 1 (modifies API return type). Developer B opens PR 2 (adds a new consumer of the old API return type). Both PRs show green checks and merge. Immediately, the build on `main` breaks.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
Branch protection lacked `strict: true`. Both PRs were tested in isolation against the old base commit. Neither PR was tested against the combined changes.

**Resolution Steps:**
In GitHub repository branch settings, enable **"Require branches to be up to date before merging"** (`strict: true`). Developer B will be required to rebase or merge `main` into their branch and re-run CI before GitHub unlocks the merge button.
</details>

---

### Scenario 3: Test Runner Exits 0 Despite Assertions Failing
**Context:** A developer introduces a breaking bug that causes 5 unit tests to fail. The GitHub Actions job outputs test error messages but reports a green checkmark, allowing the broken code to merge.

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The test script ran with shell output redirection (e.g. `pytest | tee test.log`) without `set -o pipefail`, or the test command was wrapped in an `npm run` script that caught and suppressed the exit code.

**Resolution Steps:**
1. Explicitly configure `shell: bash` with pipefail enabled.
2. In `package.json`, verify test scripts do not append `|| true` or swallow nonzero return codes.
</details>

---

## 8. Further Reading & Official Documentation

- [GitHub Actions Documentation: About Service Containers](https://docs.github.com/en/actions/using-containerized-services/about-service-containers)
- [GitHub Documentation: Managing Protected Branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
- [Testcontainers: Multi-Language Integration Testing](https://testcontainers.com/)
- [Pragmatic Guide to Flaky Test Identification & Quarantine](https://martinfowler.com/articles/non-determinism.html)
- [Go Test Coverage and Profiling](https://go.dev/blog/cover)

---

## Interview questions

> [!interview]
> **Why do `services:`-backed integration tests intermittently fail with `ECONNREFUSED 127.0.0.1:5432` if `options:` is omitted?**  
> GitHub Actions starts the service container in parallel and begins executing job steps as soon as the container process starts, not when PostgreSQL finishes initializing. Adding `--health-cmd pg_isready` forces the runner to wait until the database accepts connections.

> [!interview]
> **How can two pull requests both have green CI checks yet break `main` immediately after merging?**  
> If branch protection does not enable `strict: true` (require branches to be up to date before merging), both PRs are tested against an older base commit of `main` and never validated against each other's combined changes.

> [!interview]
> **Why can `pytest | tee test.log` report a green build even when unit tests fail?**  
> In Bash without `set -o pipefail`, a pipeline's exit status is the exit status of the last command (`tee`, which succeeds with `0`), masking the non-zero exit code from `pytest`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Building & Testing in CI Quiz](/practice/quiz/learn-cicd-02-building-testing-ci/).

<details>
<summary><strong>1. In what order should Lint/SAST, Unit Tests, and Integration Tests run in a fail-fast CI pipeline?</strong></summary>

Lint/SAST first (10–30s), followed by in-memory Unit Tests (30–90s), and finally database-backed Integration Tests (2–5m).
</details>

<details>
<summary><strong>2. What does `--health-cmd pg_isready` do in a GitHub Actions `services:` block?</strong></summary>

It pauses job step execution until PostgreSQL passes readiness checks, preventing `ECONNREFUSED` race conditions on port 5432.
</details>

<details>
<summary><strong>3. What does `strict: true` in GitHub branch protection enforce?</strong></summary>

It requires a pull request branch to be up to date with `main` (rebased or merged and re-tested) before the merge button unlocks.
</details>

<details>
<summary><strong>4. Why should CI test scripts enable `set -euo pipefail`?</strong></summary>

It ensures any non-zero exit code inside a piped command (such as `pytest | tee test.log`) fails the step instead of being masked by `tee` returning 0.
</details>

<details>
<summary><strong>5. Why is hitting "Re-run all jobs" on a flaky test dangerous in production pipelines?</strong></summary>

It turns the CI gate into noise, allowing real regressions or destructive database migrations to merge on a lucky retry pass.
</details>

<details>
<summary><strong>6. What is the advantage of using `services:` containers with `tmpfs` over mocking database drivers for integration tests?</strong></summary>

Real ephemeral containers validate actual SQL migrations, transactions, and queries at near-memory speed, catching dialect and schema bugs that mocks hide.
</details>

---

## Summary

- **Structure CI in fail-fast tiers:** Run lint/SAST and unit tests before booting heavier integration dependencies.
- **Healthcheck every service container:** Use `--health-cmd` on Postgres and Redis `services:` to eliminate startup race conditions.
- **Enforce `strict: true` branch protection:** Ensure PRs are tested against the latest `main` before merge.
- **Protect signal integrity:** Use `set -euo pipefail` so failures are never swallowed, and quarantine flaky tests instead of retrying blindly.

---

## Next

Continue to [03 - Container Image Pipelines](../03-container-image-pipelines/README.md) to transform passing builds into production OCI container images with multi-stage optimization, semantic version tagging, and automated vulnerability scanning.
