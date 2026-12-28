# Module 06: Git Hooks and Automation

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 7 of 9** · Prerequisites: [Module 01 (Basic Local Workflow)](../01-basic-local-workflow/README.md), Module 09 in Linux track (Bash Scripting)

> [!sixty]
> 1. **Client hooks are for speed (< 2 s); server hooks are for security.** Any developer can bypass local hooks with `git commit --no-verify`, so mandatory gates must live in `pre-receive` or CI.
> 2. **Share team hooks via `core.hooksPath .githooks`.** `.git/hooks/` is never committed to Git to prevent RCE on `git clone`; teams opt in explicitly via `core.hooksPath`.
> 3. **Inspect only staged content (`git diff --cached`) in `pre-commit`.** Scanning files on disk causes false failures from unstaged working-directory edits.
> 4. **Respect the latency budget.** Once `pre-commit` exceeds ~5 seconds, `--no-verify` bypass rates spike toward 100%; move heavy linters and tests to `pre-push` or CI.
> 5. **`pre-receive` is atomic across all pushed refs.** Running in an object quarantine directory, a non-zero exit rejects every ref in the push before any pointer updates.

## Roadmap

Relying on local `pre-commit` hooks as a security boundary or stuffing 20-second linters into `pre-commit` leads to the exact same failure mode: developers alias `git commit --no-verify` and leaked credentials slip into `.git/objects`. Designing a fast local feedback loop paired with unbypassable server-side gates solves both.

After this lecture you will be able to:
- Map the client-side (`pre-commit`, `prepare-commit-msg`, `commit-msg`, `pre-push`) and server-side (`pre-receive`, `update`, `post-receive`) hook lifecycles.
- Distribute version-controlled hooks safely using `.githooks/` and `git config core.hooksPath .githooks`.
- Write `pre-commit` secret/format guards that inspect **only** staged changes (`git diff --cached`) within a $< 2\text{ s}$ latency budget.
- Design unbypassable `pre-receive` quarantine checks and CI commit-range scans (`origin/main..HEAD`).

> [!key]
> Use **client-side hooks** for sub-2-second developer feedback on staged diffs, and **server-side `pre-receive` / CI gates** as your unbypassable security and quality boundary.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Git Hooks:** **Client-side hooks are for developer convenience; server-side hooks (and CI/CD gates) are for security and quality enforcement.** Because any developer can bypass client-side hooks with `git commit --no-verify`, never rely on local `pre-commit` hooks as your sole security boundary. Use local hooks to give fast developer feedback ($< 2$ seconds), but enforce mandatory `pre-receive` checks and push protection on the central Git server.

---

## 1. What Git Hooks Are, and What They Aren't

Git hooks are executable scripts (Bash, Python, Go binaries, Node.js) stored in `.git/hooks/` or a custom `core.hooksPath` directory that Git invokes at deterministic points during `commit`, `rebase`, `push`, and `receive`.

They are **not** a replacement for CI/CD or server-side branch protection. Because client-side hooks execute on an untrusted workstation, a developer can disable them with `--no-verify` or `chmod -x`. Conversely, **server-side hooks** (`pre-receive`, `update`, `post-receive`) execute on the remote Git server before any ref pointer updates—meaning they cannot be bypassed by any client flag.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Client-Side Hook** | Script executed on the developer's machine during local Git commands | `.githooks/pre-commit` running `gitleaks protect --staged` |
| **Server-Side Hook** | Script executed on the Git server when receiving a `git push` | `pre-receive` rejecting pushes containing `AKIA...` AWS keys |
| **`core.hooksPath`** | Git config key redirecting hook lookup from `.git/hooks` to a tracked repo folder | `git config core.hooksPath .githooks` |
| **`--no-verify` (`-n`)** | Flag that skips `pre-commit`, `commit-msg`, and `pre-push` client hooks | `git commit -m "wip" --no-verify` |
| **Exit Code Contract** | Non-zero exit (`exit 1`) aborts the Git operation; `exit 0` allows it to proceed | `commit-msg` exits `1` if Conventional Commit regex fails |

### Why It Matters

1. **Shift-Left Feedback Loop:** Catching a formatting error or hardcoded `.env` secret in 300 ms locally avoids waiting 10 minutes for a CI runner to fail.
2. **Zero-Friction Commit Standards:** Enforcing Conventional Commits (`feat:`, `fix:`, `BREAKING CHANGE:`) in `commit-msg` powers automated SemVer releases and changelog generation.
3. **Immutable History Hygiene:** Once a secret enters a pushed commit, simply deleting it in the next commit leaves it in `.git/objects` forever—hooks prevent the secret from ever entering the DAG.

> [!model]
> Think of client hooks as **editor spellcheck** (fast, helpful, easy to override) and server-side `pre-receive` hooks as **airport security** (runs in an isolated quarantine before anything enters the terminal, and cannot be skipped with `--no-verify`).

> [!pitfall]
> **Scanning working-tree files on disk in `pre-commit` instead of `git diff --cached`.** If a developer uses `git add -p` and leaves syntax errors in unstaged lines, disk-based linters fail on code that isn't even being committed—and if `pre-commit` takes $> 5\text{ s}$, everyone turns on `--no-verify`.

---

## 2. Anatomy: The Hook Execution Lifecycle

**Part 1: Local Commit Hooks & `--no-verify` Bypass**

```mermaid
flowchart TD
    PreCommit["1. pre-commit (Lint & secret scan)"] --> PrepMsg["2. prepare-commit-msg (Inject ticket)"]
    PrepMsg --> CommitMsg["3. commit-msg (Conventional Commit)"]
    CommitMsg --> PostCommit["4. post-commit (Local telemetry)"]
    PreCommit -.->|Bypassed| NoVerify["git commit --no-verify (Skips local hooks)"]
```

**Part 2: Pre-Push & Server-Side Quality Gates (Unbypassable)**

```mermaid
flowchart TD
    PrePush["5. pre-push (Fast unit tests)"] -->|git push| PreReceive["6. pre-receive<br/>(Unbypassable secret & GPG gate)"]
    PreReceive -->|All checks green| UpdateHook["7. update<br/>(Per-branch policy check)"]
    UpdateHook --> PostReceive["8. post-receive<br/>(Trigger CD webhook)"]
    PreReceive -->|Secret or policy violation| RejectPush["Push Rejected (Exit 1)"]
```

### Essential Git Hooks Compared

| Hook Name | Lifecycle Trigger | Can Abort Operation? | Execution Environment | Primary Production Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **`pre-commit`** | Before commit message prompt opens | **YES** (Exit $\neq 0$) | Local Client | Fast formatting (`gofmt`, `ruff`), staged secret scanning (`gitleaks`). |
| **`prepare-commit-msg`** | After default message created, before editor opens | **YES** (Exit $\neq 0$) | Local Client | Auto-prefixing Jira ticket IDs parsed from branch name (`feat/PAY-123`). |
| **`commit-msg`** | After commit message is saved | **YES** (Exit $\neq 0$) | Local Client | Enforcing Conventional Commits (`feat:`, `fix:`) and ticket references. |
| **`post-commit`** | Immediately after commit is created | No (Read-only) | Local Client | Local notifications, metrics, re-indexing tags. |
| **`pre-push`** | Before objects are uploaded over wire | **YES** (Exit $\neq 0$) | Local Client | Running fast unit test suites (`go test -short ./...`). |
| **`pre-receive`** | On remote server prior to updating any refs | **YES (Unbypassable)** | Remote Server / CI | Rejecting pushed secrets, verifying GPG signatures, blocking force-pushes. |
| **`post-receive`** | On remote server after refs updated | No (Read-only) | Remote Server | Dispatching webhooks to Kubernetes CD, Slack release alerts. |

> [!WARNING]
> **The #1 Hook Trap: Scanning the Working Tree Instead of the Staging Area (Index).**  
> If your `pre-commit` hook runs `grep` or `eslint` on files on disk rather than `git diff --cached` (or `git show :file`), it will **pass or fail based on unstaged edits**! Always inspect **only staged content** in `pre-commit`, or stash unstaged changes cleanly.

---

## 3. Mathematical Model: Hook Latency Budget vs. Developer Bypass Rate

Developers tolerate local hooks only when feedback is nearly instantaneous. We can model the **bypass probability** $P_{\text{bypass}}$ as a logistic function of hook execution time $t_{\text{hook}}$ (in seconds):

$$P_{\text{bypass}}(t_{\text{hook}}) = \frac{1}{1 + e^{-k(t_{\text{hook}} - t_0)}}$$

Where $t_0 \approx 5\text{ s}$ is the impatience inflection point and $k \approx 0.8\text{ s}^{-1}$.

And the **expected CI cost saved per day** across a team of $N$ engineers making $c$ commits/day is:

$$\text{CI Savings/Day} = N \cdot c \cdot p_{\text{catch}} \cdot (1 - P_{\text{bypass}}) \cdot C_{\text{CI}}$$

### Worked Numerical Example

Suppose $N = 25$ engineers each commit $c = 6$ times/day ($150$ commits/day). Assume $p_{\text{catch}} = 12\%$ of commits have a lint/format/secret issue, and each failed CI run wastes $C_{\text{CI}} = 8\text{ minutes}$ of runner + engineer wait time:
- **Fast `pre-commit` ($t_{\text{hook}} = 1.2\text{ s}$):** $P_{\text{bypass}} \approx \frac{1}{1 + e^{-0.8(1.2 - 5)}} = 4.5\%$. Caught locally: $150 \times 0.12 \times 0.955 = 17.2\text{ failures/day}$, saving **$137.5\text{ minutes/day}$** (11.5 hours/week) of wasted CI cycles.
- **Bloated `pre-commit` ($t_{\text{hook}} = 18\text{ s}$, running full integration tests):** $P_{\text{bypass}} \approx 99.9\%$. Nearly every developer adopts `alias gc="git commit --no-verify"`, reducing local catch value to **zero** while training engineers to bypass security checks!

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert When |
| :--- | :--- | :--- |
| **`pre-commit` Duration (`p95`)** | 95th percentile execution time of local pre-commit hook | `> 2.5 seconds` |
| **`pre-push` Duration (`p95`)** | 95th percentile execution time of local pre-push test hook | `> 15 seconds` |
| **`--no-verify` Bypass Rate** | Percentage of PR commits that bypassed local lint/commit-msg checks | `> 5%` (indicates slow/flaky hooks) |
| **Server-Side Push Rejections** | Count of pushes blocked by `pre-receive` / GitHub Push Protection | `> 0` for secrets (triggers rotation audit) |
| **Hook Adoption Coverage** | Percentage of active developer clones with `core.hooksPath` configured | `< 95%` |

### Worked Example: Budgeting a Multi-Step `pre-commit` Pipeline

You have 3 checks: secret scan (`gitleaks`), formatter (`gofmt`), and full linter (`golangci-lint`).
- `gitleaks protect --staged`: **120 ms** (keep in `pre-commit`).
- `gofmt -l` on staged `.go` files only: **80 ms** (keep in `pre-commit`).
- `golangci-lint run ./...` across 200k LOC: **14,000 ms** (move to `pre-push` or CI—never put a 14-second check in `pre-commit`!).
Total `pre-commit` `p95`: **200 ms**—fast enough that developers never reach for `--no-verify`.

---

## 5. Real-World Production Examples

### Real-World Example 1: Sharing Version-Controlled Hooks via `core.hooksPath`

Because `.git/hooks/` is never committed to Git, production teams store hooks in `.githooks/` and automate activation in `Makefile` or `package.json`:

```bash
# 1. Create tracked hooks directory
mkdir -p .githooks

# 2. Configure Git locally (run automatically via make setup / npm prepare)
git config core.hooksPath .githooks
chmod +x .githooks/*
```

In `package.json` or `Makefile`:
```makefile
setup:
	git config core.hooksPath .githooks
	chmod +x .githooks/*
	@echo "Git hooks activated from .githooks/"
```

### Real-World Example 2: Blocking AWS, Stripe & Private Keys in `.githooks/pre-commit`

Inspect **only staged diff lines added** (`git diff --cached --diff-filter=ACM -U0`) so existing files or deletions never cause false positives:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Match high-confidence secret patterns in newly added staged lines (+)
FORBIDDEN_REGEX='(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{24}|ghp_[0-9a-zA-Z]{36}|-----BEGIN (RSA|EC|OPENSSH) PRIVATE KEY-----)'

# Inspect only added lines in staged changes
if git diff --cached --diff-filter=ACM -U0 | grep -E '^\+' | grep -Eq "$FORBIDDEN_REGEX"; then
    echo "ERROR: Potential secret or private key detected in staged changes!" >&2
    echo "Remove the secret, rotate it if exposed, and use environment variables." >&2
    exit 1
fi

exit 0
```

### Real-World Example 3: Auto-Injecting Jira Ticket IDs in `prepare-commit-msg` + Validating in `commit-msg`

If a developer is on branch `feat/PAY-418-retry-webhook`, `prepare-commit-msg` automatically prepends `[PAY-418]` if not already present, and `commit-msg` enforces Conventional Commits:

```bash
#!/usr/bin/env bash
# .githooks/prepare-commit-msg
COMMIT_MSG_FILE="$1"
COMMIT_SOURCE="${2:-}"

# Only auto-prefix normal commits (skip merge, squash, amend)
if [ -z "$COMMIT_SOURCE" ]; then
    BRANCH_NAME=$(git symbolic-ref --short HEAD 2>/dev/null || true)
    if [[ "$BRANCH_NAME" =~ ([A-Z]+-[0-9]+) ]]; then
        TICKET="${BASH_REMATCH[1]}"
        if ! grep -q "$TICKET" "$COMMIT_MSG_FILE"; then
            sed -i.bak "1s/^/[$TICKET] /" "$COMMIT_MSG_FILE"
            rm -f "${COMMIT_MSG_FILE}.bak"
        fi
    fi
fi
```

### Real-World Example 4: Server-Side `pre-receive` Hook (Unbypassable Gate)

On a self-hosted GitLab/Gitea/bare Git server, `hooks/pre-receive` receives `<old-oid> <new-oid> <ref-name>` on `stdin` for every pushed ref:

```bash
#!/usr/bin/env bash
set -euo pipefail

while read -r old_oid new_oid ref_name; do
    # Block force-pushes to main (new_oid is not a descendant of old_oid)
    if [ "$ref_name" = "refs/heads/main" ] && [ "$old_oid" != "0000000000000000000000000000000000000000" ]; then
        if ! git merge-base --is-ancestor "$old_oid" "$new_oid"; then
            echo "REJECTED: Force-push to main is forbidden by server policy." >&2
            exit 1
        fi
    fi
done
```

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **`pre-commit` Latency Target** | `< 2 seconds` | Above 5s, developers begin bypassing with `--no-verify` |
| **GitHub Secret Scanning Speed** | `< 5 seconds` | Publicly pushed secrets are scraped by bots within 30–60 seconds |
| **Null OID (Deleted/New Ref)** | `0000...0000` (40 zeros) | `pre-receive` receives all-zeros for `old_oid` on new branch or `new_oid` on delete |
| **Default Hook Directory** | `.git/hooks/` | Untracked by Git for security; override with `core.hooksPath` |
| **Bypassable Hooks** | `100%` of client hooks | `pre-commit`, `commit-msg`, `pre-push` are all skipped by `--no-verify` |
| **Server-Side Enforcement** | `0%` bypassable | `pre-receive` and GitHub Push Protection run on remote before ref update |

---

## 7. Protocol / Mechanism Deep Dive: How `pre-receive` Validates Pushed Objects

When a client runs `git push origin feat/auth`, Git transfers packfiles into a temporary **quarantine directory** on the server before updating `refs/heads/feat/auth`. The `pre-receive` hook inspects those quarantined objects; if it exits non-zero, the quarantine is discarded and the repository's refs remain untouched.

**Step 1: Receiving Packfile & Quarantine Inspection**

```mermaid
sequenceDiagram
    participant Client as Developer git push
    participant ReceivePack as Server git-receive-pack
    participant PreReceive as pre-receive Hook

    Client->>ReceivePack: Send packfile + ref update (old -> new)
    Note over ReceivePack: Unpacks objects into temp quarantine dir
    ReceivePack->>PreReceive: Pipe old_oid new_oid ref_name to stdin
    Note over PreReceive: Inspects quarantined commits & blobs for secrets
```

**Step 2: Atomic Ref Update or Quarantine Discard**

```mermaid
sequenceDiagram
    participant Client as Developer git push
    participant ReceivePack as Server git-receive-pack
    participant PreReceive as pre-receive Hook

    alt Secret Detected or Policy Violated
        PreReceive-->>ReceivePack: Exit 1 (Reject & delete quarantine)
        ReceivePack-->>Client: remote: error: hook declined to update refs
    else All Checks Passed
        PreReceive-->>ReceivePack: Exit 0 (Approve & update refs/heads/*)
        ReceivePack-->>Client: Push succeeded
    end
```

### Deep-Dive Q&A Table

| Question | Precise Technical Answer |
| :--- | :--- |
| Why doesn't Git track `.git/hooks/` in version control? | Automatically executing scripts inside `.git/hooks/` upon `git clone` would be an immediate **Remote Code Execution (RCE)** vulnerability on untrusted repos. |
| What is the difference between `pre-receive` and `update`? | `pre-receive` runs **once** per push and receives all updated refs on `stdin` (all-or-nothing). `update` runs **once per ref**, allowing partial acceptance of some branches while rejecting others. |
| When should you **NOT** use a Git hook? | Never put slow (>15s) integration tests, database migrations, or network-dependent API calls in `pre-commit`—they belong in CI/CD pipelines. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Local `pre-commit`** | Must finish in $< 2\text{ s}$; inspect staged files only | `git diff --cached --name-only --diff-filter=ACM` |
| **Local `commit-msg`** | Enforce Conventional Commits + ticket ID | Regex validator exiting `1` on mismatch |
| **Local `pre-push`** | Fast unit tests only ($< 15\text{ s}$); no Docker E2E | `go test -short ./...` or `pytest -m unit` |
| **Shared Hook Distribution** | Never copy-paste into `.git/hooks/` manually | Commit `.githooks/` + `core.hooksPath` in `Makefile`/`package.json` |
| **Security Boundary** | Never trust client hooks alone for secrets | Enable GitHub Push Protection / server `pre-receive` + CI `gitleaks` |
| **Emergency Bypass** | Document when `--no-verify` is permitted | Allowed for WIP local saves only; CI still blocks merge |

---

## 9. Top Mitigations for Hook & Automation Failures

1. **Enable Server-Side Push Protection:** Block AWS, Stripe, GCP, and GitHub tokens at the server `pre-receive` layer before objects ever enter the remote repository.
2. **Scope `pre-commit` to Staged Files Only:** Running linters across the entire monorepo on every commit guarantees developers will use `--no-verify`.
3. **Use `pre-commit` Framework or `lefthook` for Polyglot Teams:** Tools like `lefthook` (Go binary) run staged checks in parallel in milliseconds without Python/Node version conflicts.
4. **Automate `core.hooksPath` on Project Setup:** Wire `git config core.hooksPath .githooks` into `make setup`, `npm prepare`, or devcontainer `postCreateCommand`.
5. **Handle Deleted Branches Gracefully in `pre-push`:** When deleting a remote branch (`git push origin --delete feat/x`), `local_sha` is 40 zeros—check for `0000...` so your hook doesn't crash trying to diff a null commit.
6. **Mirror Every Local Hook Check in CI:** Any rule enforced by `commit-msg` or `pre-commit` must also run as a required GitHub Actions check so `--no-verify` commits cannot merge.

---

## 10. Production War Story: `INC-2025-064` — The `--no-verify` Secret Leak Outage

**Step 1: Bypassing Local Hook & Pushing Secret**

```mermaid
sequenceDiagram
    actor Dev as Feature Developer
    participant Git as Local pre-commit Hook
    participant GitHub as Remote GitHub Repo

    Note over Dev: Stages .env with STRIPE_SECRET_KEY
    Dev->>Git: git commit -m "fix: patch login bug"
    Git-->>Dev: FAIL: ESLint warning in README.md
    Dev->>Git: git commit --no-verify (skips secret scan!)
    Dev->>GitHub: git push origin main (Push Protection off)
```

**Step 2: Automated Scraping & Financial Fraud**

```mermaid
sequenceDiagram
    participant GitHub as Remote GitHub Repo
    participant Bot as Secret Scraper Bot
    participant Stripe as Stripe Live API

    Bot->>GitHub: Scrapes STRIPE_SECRET_KEY in 45s
    Bot->>Stripe: Executes 15,000 fraudulent card charges
    Note over Stripe: Account flagged & $45,000 penalty incurred
```

### The Incident
During a late-night hotfix, a developer ran `git add .`, accidentally staging a `.env` file containing a live Stripe key (`sk_live_...`). The local `pre-commit` hook failed on an unrelated Markdown linting warning. Frustrated, the developer ran `git commit -m "hotfix: resolve customer issue" --no-verify` and pushed directly to `main`. Within 45 seconds of the push, an automated scraper harvested the key and executed 15,000 card-testing transactions.

### The Post-Mortem Data
- **Incident ID:** `INC-2025-064`
- **Severity:** SEV-1 (Credential Exposure & Financial Fraud)
- **Mean Time to Detect (MTTD):** 8 minutes (Stripe fraud alert)
- **Mean Time to Resolution (MTTR):** 35 minutes (key revocation, history purge, dispute filing)

### The Root Cause
1. The team relied solely on a **client-side `pre-commit` hook** for secret scanning.
2. An unrelated slow/noisy linter in `pre-commit` incentivized the developer to pass `--no-verify`, bypassing the secret scanner too.
3. Server-side Push Protection and `.gitignore` protections for `.env` were missing.

### The Fix & Hardening
1. **Enable GitHub Push Protection (`pre-receive`):** Server rejects any push containing Stripe, AWS, or private key patterns before refs update.
2. **Purge History & Rotate Keys:** Immediately rotated the Stripe key in the dashboard and purged `.env` from all historical commits via `git filter-repo --path .env --invert-paths`.
3. **Add `.env` to `.gitignore` + Remove Noisy Formatters from `pre-commit`:** Keep `pre-commit` strictly focused on fast, zero-false-positive checks.

---

## 11. Multi-Language Production Code Tabs: Commit-Message & Secret Hook Validator

````carousel
```go
package main

import (
	"fmt"
	"os"
	"regexp"
	"strings"
)

var (
	conventionalRe = regexp.MustCompile(`^(feat|fix|docs|style|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+`)
	secretRe       = regexp.MustCompile(`(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{24}|-----BEGIN (RSA|EC|OPENSSH) PRIVATE KEY-----)`)
)

func ValidateCommitAndDiff(commitMsg, stagedDiff string) error {
	msg := strings.TrimSpace(commitMsg)
	if !conventionalRe.MatchString(msg) {
		return fmt.Errorf("invalid commit message %q: expected <type>(<scope>): <subject>", msg)
	}
	if match := secretRe.FindString(stagedDiff); match != "" {
		return fmt.Errorf("security violation: staged diff contains secret pattern (%s...)", match[:8])
	}
	return nil
}

func main() {
	if len(os.Args) < 2 {
		fmt.Println("Usage: hook-validator <commit-msg-file>")
		os.Exit(1)
	}
	raw, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to read commit msg: %v\n", err)
		os.Exit(1)
	}
	if err := ValidateCommitAndDiff(string(raw), ""); err != nil {
		fmt.Fprintf(os.Stderr, "HOOK REJECTED: %v\n", err)
		os.Exit(1)
	}
	fmt.Println("Hook validation passed.")
}
```
<!-- slide -->
```typescript
import * as fs from "fs";

const CONVENTIONAL_RE = /^(feat|fix|docs|style|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+/;
const SECRET_RE = /(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{24}|-----BEGIN (RSA|EC|OPENSSH) PRIVATE KEY-----)/;

export function validateHook(commitMsg: string, stagedDiff = ""): string[] {
  const errors: string[] = [];
  const trimmed = commitMsg.trim();

  if (!CONVENTIONAL_RE.test(trimmed)) {
    errors.push(`Invalid commit message "${trimmed}". Expected: feat(scope): description`);
  }
  if (SECRET_RE.test(stagedDiff)) {
    errors.push("Security error: staged diff contains a hardcoded secret or private key.");
  }
  return errors;
}

if (require.main === module) {
  const msgFile = process.argv[2];
  if (!msgFile) {
    console.error("Usage: commit-msg <path-to-msg-file>");
    process.exit(1);
  }
  const msg = fs.readFileSync(msgFile, "utf8");
  const errors = validateHook(msg);
  if (errors.length > 0) {
    errors.forEach((e) => console.error(`HOOK REJECTED: ${e}`));
    process.exit(1);
  }
}
```
<!-- slide -->
```python
#!/usr/bin/env python3
import re
import subprocess
import sys
from pathlib import Path

CONVENTIONAL_RE = re.compile(r"^(feat|fix|docs|style|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+")
SECRET_RE = re.compile(r"(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{24}|-----BEGIN (RSA|EC|OPENSSH) PRIVATE KEY-----)")


def validate_commit_msg(msg_path: Path) -> bool:
    message = msg_path.read_text(encoding="utf-8").splitlines()[0].strip()
    if not CONVENTIONAL_RE.match(message):
        print(f"REJECTED: '{message}' does not match Conventional Commits.", file=sys.stderr)
        return False
    return True


def scan_staged_diff() -> bool:
    diff = subprocess.check_output(["git", "diff", "--cached", "--diff-filter=ACM", "-U0"], text=True)
    for line in diff.splitlines():
        if line.startswith("+") and SECRET_RE.search(line):
            print("REJECTED: Potential secret detected in staged diff!", file=sys.stderr)
            return False
    return True


if __name__ == "__main__":
    if len(sys.argv) < 2 or not validate_commit_msg(Path(sys.argv[1])) or not scan_staged_diff():
        sys.exit(1)
```
<!-- slide -->
```csharp
using System;
using System.IO;
using System.Text.RegularExpressions;

public static class GitHookValidator
{
    private static readonly Regex ConventionalRegex =
        new(@"^(feat|fix|docs|style|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+", RegexOptions.Compiled);

    private static readonly Regex SecretRegex =
        new(@"(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{24}|-----BEGIN (RSA|EC|OPENSSH) PRIVATE KEY-----)", RegexOptions.Compiled);

    public static int Main(string[] args)
    {
        if (args.Length < 1 || !File.Exists(args[0]))
        {
            Console.Error.WriteLine("Usage: hook-validator <commit-msg-file>");
            return 1;
        }

        var message = File.ReadAllText(args[0]).Trim();
        if (!ConventionalRegex.IsMatch(message))
        {
            Console.Error.WriteLine($"HOOK REJECTED: '{message}' violates Conventional Commits.");
            return 1;
        }

        if (SecretRegex.IsMatch(message))
        {
            Console.Error.WriteLine("HOOK REJECTED: Secret pattern detected.");
            return 1;
        }

        return 0;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows (WSL2 / Ubuntu)

### Workflow 1: Author and Test a Local Pre-Commit Hook
```bash
# 1. Initialize temporary repo
mkdir -p /tmp/git-hooks-lab && cd /tmp/git-hooks-lab
git init -b main

# 2. Author a pre-commit hook that blocks commits containing 'TODO_BLOCK' or AWS keys
cat << 'EOF' > .git/hooks/pre-commit
#!/usr/bin/env bash
if git diff --cached -U0 | grep -E '^\+' | grep -Eq "(TODO_BLOCK|AKIA[0-9A-Z]{16})"; then
    echo "Commit rejected: forbidden token detected in staged files!" >&2
    exit 1
fi
exit 0
EOF

# 3. Make hook executable
chmod +x .git/hooks/pre-commit

# 4. Test hook rejection
echo "This is broken TODO_BLOCK" > test.txt
git add test.txt
git commit -m "feat: test hook" || echo "Commit cleanly rejected by hook!"
```

### Workflow 2: Test the `--no-verify` Bypass & Verify `core.hooksPath`
```bash
# Bypass the hook with --no-verify (demonstrates why client hooks aren't security!)
git commit -m "feat: bypass hook" --no-verify
git log -n 1 --oneline

# Switch to tracked .githooks directory
mkdir -p .githooks
mv .git/hooks/pre-commit .githooks/pre-commit
git config core.hooksPath .githooks
git config --get core.hooksPath   # Outputs: .githooks
```

### Workflow 3: Clean Up
```bash
cd ~ && rm -rf /tmp/git-hooks-lab
```

---

## 13. Common Mistakes to Avoid

1. **Relying on `pre-commit` as a Security Boundary:** Any developer can pass `--no-verify`; always enforce secret scanning in server-side `pre-receive` / Push Protection and CI.
2. **Scanning Unstaged Working Tree Files in `pre-commit`:** Always use `git diff --cached` so unstaged WIP edits do not cause false positives or false negatives.
3. **Putting Slow Integration Suites in `pre-commit`:** A 20-second `pre-commit` hook guarantees widespread `--no-verify` abuse; keep `pre-commit` under 2 seconds.
4. **Forgetting `chmod +x` on Hook Scripts:** Non-executable hook files are silently ignored by Git without raising an error!
5. **Hardcoding `#!/bin/bash` on Cross-Platform Teams:** Use `#!/usr/bin/env bash` for portability across macOS, Ubuntu, and WSL2.
6. **Crashing `pre-push` on Branch Deletion:** When deleting a remote branch, `local_sha` is 40 zeros (`0000...`); skip diffing when `local_sha` is all zeros.
7. **Editing `.git/hooks/` Without Sharing:** Unversioned hooks inside `.git/hooks/` vanish on fresh clones; use `.githooks/` + `core.hooksPath`.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **`pre-commit`** | Client-side hook executed before the commit message editor opens; ideal for fast lint/secret checks. |
| **`prepare-commit-msg`** | Client-side hook that pre-populates or modifies the commit message template (e.g., ticket IDs). |
| **`commit-msg`** | Client-side hook validating the final commit message against regex/Conventional Commit rules. |
| **`pre-push`** | Client-side hook running before objects are sent to the remote; used for fast unit tests. |
| **`pre-receive`** | Unbypassable server-side hook executed on `git push` before any remote refs are updated. |
| **`post-receive`** | Read-only server-side hook triggered after refs update; dispatches CI/CD webhooks. |
| **`core.hooksPath`** | Git configuration setting pointing to a version-controlled hooks directory such as `.githooks/`. |
| **`--no-verify` (`-n`)** | Git CLI flag that bypasses client-side `pre-commit`, `commit-msg`, and `pre-push` hooks. |
| **Object Quarantine** | Temporary server-side staging directory where `pre-receive` inspects pushed objects before commit. |
| **Push Protection** | Managed server-side `pre-receive` secret scanner (e.g., GitHub/GitLab) that blocks leaked credentials. |

---

## 15. System Design & Git Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Why Client-Side Hooks Cannot Guarantee Security [BASIC]</strong></summary>

**Answer:** Client-side hooks run on untrusted developer workstations. Any developer can bypass them with `git commit --no-verify`, remove the executable bit (`chmod -x`), or clone without configuring `core.hooksPath`. Mandatory security gates must live **server-side** (`pre-receive`, Push Protection, and required CI checks).
</details>

<details>
<summary><strong>Q2: Why `.git/hooks/` is Not Tracked by Git [BASIC]</strong></summary>

**Answer:** Tracking executable scripts in `.git/hooks/` that run automatically on `git clone` or `git commit` would create an immediate **Remote Code Execution (RCE)** vulnerability when cloning untrusted repositories. Instead, teams commit hooks to `.githooks/` and explicitly opt in via `git config core.hooksPath .githooks`.
</details>

<details>
<summary><strong>Q3: `pre-commit` vs `commit-msg` Hook Responsibilities [BASIC]</strong></summary>

**Answer:** `pre-commit` executes **before** the commit message exists, so it can only inspect staged code (`git diff --cached`). `commit-msg` executes **after** the user saves the commit message, receiving the temp file path as `$1` to validate Conventional Commits or Jira ticket IDs.
</details>

<details>
<summary><strong>Q4: What Exit Code Contract Do Git Hooks Follow? [BASIC]</strong></summary>

**Answer:** An exit code of `0` signals success and allows Git to continue. Any non-zero exit code (e.g., `exit 1`) aborts the Git command (`commit`, `push`, or server `receive`) before refs are updated.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Designing a Hook Pipeline for a 100-Engineer Monorepo [SCENARIO]</strong></summary>

**Scenario:** Running `eslint` and `pytest` on the entire monorepo takes 45 seconds, causing engineers to bypass `pre-commit`. How do you redesign it?

**Answer:** Split by latency budget:
1. `pre-commit` (< 1.5s): Run `gitleaks protect --staged` + formatters **only on staged files** (`git diff --cached --name-only --diff-filter=ACM`).
2. `pre-push` (< 12s): Run affected unit tests only.
3. CI/CD: Run the full 45-second lint + integration suite as a mandatory PR merge gate.
</details>

<details>
<summary><strong>Q6: Catching Secrets That Already Bypassed Local Hooks [SCENARIO]</strong></summary>

**Scenario:** A developer used `--no-verify` and pushed an AWS key to a feature branch, then deleted it in a second commit before opening the PR. How do you prevent this from reaching `main`?

**Answer:** Enable server-side **Push Protection** (`pre-receive`) so the first push is rejected immediately. Additionally, configure CI `gitleaks` to scan the **entire commit range** (`origin/main..HEAD`), not just the final `HEAD` snapshot, so deleted-in-next-commit secrets still fail CI and trigger key rotation.
</details>

<details>
<summary><strong>Q7: Auto-Populating Ticket Numbers Without Annoying Developers [SCENARIO]</strong></summary>

**Answer:** Use `prepare-commit-msg` to parse the ticket ID from the branch name (e.g., `feat/ENG-402-cache` -> `[ENG-402] `) and prepend it automatically, while `commit-msg` validates the final format.
</details>

<details>
<summary><strong>Q8: Preventing Force-Pushes on Self-Hosted Bare Git Servers [SCENARIO]</strong></summary>

**Answer:** Implement a server-side `pre-receive` hook that checks `git merge-base --is-ancestor "$old_oid" "$new_oid"` for protected branches like `refs/heads/main` and `refs/heads/release/*`, exiting `1` if the update is non-fast-forward.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: The Unstaged-Changes Bug in Naive `pre-commit` Hooks [TRICKY]</strong></summary>

**Scenario:** A developer edits `app.py`, stages half of it with `git add -p`, and leaves syntax errors in the unstaged working tree. Running `git commit` fails in `pre-commit` even though the staged version is valid! Why?

**Answer:** A naive `pre-commit` hook runs `ruff check app.py` against the working directory file on disk instead of the **index (staging area)**. Fix this by stashing unstaged changes (`git stash push --keep-index --include-untracked`) or using tools/frameworks like `pre-commit` / `lefthook` that automatically stash unstaged hunks before running checks.
</details>

<details>
<summary><strong>Q10: Why `pre-receive` Uses a Quarantine Directory [TRICKY]</strong></summary>

**Answer:** During `git push`, `git-receive-pack` unpacks incoming objects into a temporary quarantine directory (`objects/incoming-*`). If `pre-receive` exits non-zero, Git deletes the quarantine directory without polluting `.git/objects/` with unreferenced blobs (which would otherwise require `git gc` to clean up).
</details>

<details>
<summary><strong>Q11: `pre-receive` vs `update` Hook Atomicity [TRICKY]</strong></summary>

**Answer:** `pre-receive` is **atomic across all pushed refs**—if a developer runs `git push origin main feat/a` and `main` violates policy, *both* `main` and `feat/a` are rejected. `update` runs per-ref, so `feat/a` could succeed while `main` is rejected.
</details>

<details>
<summary><strong>Q12: Why `core.hooksPath` Disables `.git/hooks/` Completely [TRICKY]</strong></summary>

**Answer:** Setting `git config core.hooksPath .githooks` **replaces** `.git/hooks/` rather than merging with it. Any personal scripts left in `.git/hooks/` stop executing unless explicitly chained or migrated into `.githooks/`.
</details>

---

> [!cheatsheet] Git Hooks & Automation — Master Cheat Sheet
> ### 1. Client Hooks (Fast Feedback, Bypassable via `--no-verify`)
> - `pre-commit` — Lint, format, and secret-scan **staged** diff (`git diff --cached`) in $< 2\text{ s}$
> - `prepare-commit-msg` — Auto-inject Jira/Linear ticket ID parsed from branch name
> - `commit-msg` — Validate Conventional Commits regex on the `$1` message file
> - `pre-push` — Run fast unit tests ($< 15\text{ s}$) before objects leave the workstation
>
> ### 2. Server Hooks (Unbypassable Security Boundary)
> - `pre-receive` — Inspect stdin (`old_oid new_oid ref`) in object quarantine; reject secrets/force-pushes atomically
> - `update` — Per-branch authorization and fast-forward policy enforcement
> - `post-receive` — Trigger Kubernetes CD, Slack, or release webhooks after refs update
>
> ### 3. Team Distribution & Hygiene Checklist
> - [ ] Store shared hooks in `.githooks/` and activate via `git config core.hooksPath .githooks` + `chmod +x .githooks/*`
> - [ ] Scan `git diff --cached` (or stash unstaged hunks) in `pre-commit`, never raw working-tree files
> - [ ] Keep `pre-commit` p95 under 2 seconds; move heavy suites to `pre-push` or CI
> - [ ] Enable server-side Push Protection and scan full PR commit ranges (`origin/main..HEAD`) in CI

---

## Interview questions

> [!interview]
> **Why does Git intentionally refuse to track `.git/hooks/` inside repositories, and how do teams share hooks safely?**  
> If `git clone` automatically activated executable scripts from a repository's `.git/hooks/`, cloning any untrusted repo would immediately enable Remote Code Execution (RCE). Teams safely share hooks by committing them to a regular directory like `.githooks/` and having developers opt in via `git config core.hooksPath .githooks` (e.g., in `make setup`).

> [!interview]
> **What is the difference between `pre-receive` and `update` hooks on a Git server?**  
> `pre-receive` runs once per `git push` and receives all updated refs on stdin inside a temporary object quarantine directory—if it exits non-zero, **all** refs in the push are rejected atomically. `update` runs once per pushed ref, so one branch can succeed while another is rejected.

> [!interview]
> **Why can a naive `pre-commit` hook fail even when all staged changes are valid, and how do you fix it?**  
> If `pre-commit` runs a linter against files on disk, unstaged edits left behind after `git add -p` can trigger failures. Fix it by inspecting only staged content (`git diff --cached`) or stashing unstaged changes (`git stash push --keep-index --include-untracked`) before running checks.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Git Hooks & Automation Quiz](/practice/quiz/learn-git-06-git-hooks-automation/).

<details>
<summary><strong>1. Why can client-side <code>pre-commit</code> hooks never serve as your sole security boundary?</strong></summary>

Developers can bypass client hooks with `git commit --no-verify` (`-n`), `chmod -x`, or by not setting `core.hooksPath`. Mandatory security checks must run server-side (`pre-receive` / Push Protection / CI).
</details>

<details>
<summary><strong>2. Which Git config key redirects hook lookup from <code>.git/hooks</code> to a committed <code>.githooks/</code> folder?</strong></summary>

`git config core.hooksPath .githooks` (note: this replaces `.git/hooks/` rather than merging with it).
</details>

<details>
<summary><strong>3. Which client-side hook receives the temporary commit message file path as <code>$1</code> after the user saves their message?</strong></summary>

`commit-msg` (ideal for validating Conventional Commits or ticket references).
</details>

<details>
<summary><strong>4. What happens to incoming objects in the server's quarantine directory if <code>pre-receive</code> exits with code <code>1</code>?</strong></summary>

The push is atomically rejected before any refs update, and Git deletes the temporary quarantine directory without polluting `.git/objects/`.
</details>

<details>
<summary><strong>5. Why should <code>pre-commit</code> stay under ~2 seconds?</strong></summary>

Bypass rates (`--no-verify`) rise sharply once hook latency crosses ~5 seconds; keeping `pre-commit` fast preserves developer adoption.
</details>

<details>
<summary><strong>6. If a developer bypasses local hooks with <code>--no-verify</code>, commits a key, and deletes it in a second commit, how does CI catch it?</strong></summary>

By scanning the full PR commit range (`origin/main..HEAD`) with `gitleaks` rather than scanning only the final `HEAD` snapshot.
</details>

---

## Summary

- **Defense in depth:** Client hooks (`pre-commit`, `commit-msg`, `pre-push`) give sub-2-second developer feedback; server hooks (`pre-receive`) and CI gates enforce unbypassable policy.
- **Safe team distribution:** Commit hooks in `.githooks/` and activate them explicitly with `git config core.hooksPath .githooks`.
- **Staged-only & fast:** Inspect `git diff --cached` in `pre-commit` and keep `p95 < 2s` so engineers never alias `--no-verify`.
- **Atomic server quarantine:** `pre-receive` validates all pushed refs together before objects or branch pointers are committed on the server.
- **Next:** Move to [07 · Troubleshooting and Recovery](../07-troubleshooting-and-recovery/README.md) to master `git reflog`, `git reset`, `git fsck`, recovering force-pushed branches, and bisecting regressions.

---

## Further Reading & Sources

- **Git Reference — `githooks(5)` Manual Page:** [git-scm.com/docs/githooks](https://git-scm.com/docs/githooks)
- **GitHub Docs — Secret Scanning & Push Protection:** [docs.github.com/en/code-security/secret-scanning](https://docs.github.com/en/code-security/secret-scanning)
- **Conventional Commits Specification v1.0.0:** [conventionalcommits.org](https://www.conventionalcommits.org/)
- **Pro Git (2nd Edition) — Scott Chacon & Ben Straub:** Chapter 8.3 (Customizing Git — Git Hooks)

---

## Next Step

Now that you understand Git hooks, client vs. server enforcement, and automation workflows, proceed to **[07 · Troubleshooting and Recovery](../07-troubleshooting-and-recovery/README.md)** to master `git reflog`, `git reset`, `git fsck`, recovering force-pushed branches, and bisecting production regressions.
