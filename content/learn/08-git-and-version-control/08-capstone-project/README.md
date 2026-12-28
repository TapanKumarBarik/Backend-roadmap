# Module 08: Capstone Project — Realistic Collaboration History

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 9 of 9** · Prerequisites: Modules [00](../00-git-object-model-and-mental-model/README.md) through [07](../07-troubleshooting-and-recovery/README.md) (Object Model, Local Workflow, Branching, Rebasing, Remotes, PRs, Hooks, Recovery)

> [!sixty]
> 1. **Simulate real team collaboration with a `--bare` upstream remote.** Two isolated clones (`alice-repo` and `bob-repo`) pushing to `remote.git` reproduce real-world divergence and rebase triage.
> 2. **Integrate concurrent work linearly with `fetch` + `rebase`.** Resolve conflicts locally against `origin/main` and squash WIP commits with `rebase -i` before PR merge.
> 3. **Use annotated SemVer tags (`git tag -a v1.0.0 -m "..."`) for production releases.** Unlike lightweight tags, annotated tags create full cryptographic `tag` objects in `.git/objects/`.
> 4. **Push tags explicitly (`--follow-tags`), never rely on bare `git push`.** `git push origin main` skips tags by default; `--follow-tags` pushes only annotated tags reachable from your commits.
> 5. **Backport hotfixes trunk-first with `git cherry-pick -x`.** Fix `main` first, then cherry-pick onto `release/v1.4` and verify tag integrity in CI with `git cat-file -t`.

## Roadmap

Knowing individual Git commands in isolation is different from steering a multi-engineer release lifecycle under pressure. This capstone brings together bare remotes, concurrent feature branches, conflict triage, interactive squashing, annotated SemVer tags, trunk-first hotfix backports, and reflog recovery in one end-to-end simulation.

After this lecture you will be able to:
- Stand up a multi-engineer simulation with a `--bare` upstream remote and concurrent developer clones.
- Triage upstream divergence with `git fetch`, `git rebase origin/main`, `git rerere`, and `git rebase -i`.
- Cut and verify immutable annotated SemVer tags (`git tag -a`, `git cat-file -t`, `git push --follow-tags`) to minimize rollback MTTR.
- Backport production hotfixes from `main` to `release/*` via `git cherry-pick -x` and recover from simulated `reset --hard` disasters with `git reflog`.

> [!key]
> Treat `main` as an **always-deployable trunk**: integrate short-lived branches via `fetch` + `rebase`, seal every production release with an **annotated SemVer tag** (`git tag -a`), and backport hotfixes trunk-first with `git cherry-pick -x`.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Git Collaboration:** Real version control fluency is not about memorizing commands—it is about **navigating the Directed Acyclic Graph (DAG) with complete mental clarity**. Treat `main` as an immutable, always-deployable trunk, isolate work on short-lived branches, enforce quality via hooks and PR gates, and tag every production release with an annotated SemVer object.

---

## 1. What Enterprise Git Collaboration Is, and What It Isn't

Production Git collaboration is **not** two developers emailing patch files or force-pushing directly to `main`. It is a deterministic, auditable state machine where multiple engineers work concurrently on isolated clones, synchronize through a central bare repository, resolve semantic conflicts locally via rebase before opening PRs, and cut immutable, cryptographically verifiable release tags.

In this capstone, you will build and operate a self-contained distributed topology on your local Ubuntu/WSL2 machine simulating two backend engineers (**Alice** and **Bob**) shipping a Payment Gateway service through a shared bare upstream remote (`/tmp/capstone-sim/remote.git`).

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Bare Repository (`--bare`)** | Central `.git` database with zero working directory files; safe target for `git push` | `git init --bare /tmp/capstone-sim/remote.git` |
| **Annotated Tag (`-a`)** | Full cryptographic Tag Object in `.git/objects/` storing tagger, date, and release message | `git tag -a v1.0.0 -m "release: v1.0.0"` |
| **Lightweight Tag** | Simple mutable pointer file in `.git/refs/tags/` with no metadata | `git tag temp-bookmark` |
| **Release Backport (`cherry-pick`)** | Copying a single `main` hotfix commit onto a frozen `release/v1.0` branch | `git cherry-pick -x <hotfix_sha>` |
| **`git rerere`** | "Reuse Recorded Resolution"—caches conflict resolutions for repeated rebases | `git config --global rerere.enabled true` |

### Why It Matters

1. **End-to-End Muscle Memory:** Executing a full multi-week lifecycle (branch -> conflict -> rebase -> squash -> tag -> reset -> reflog rescue) cements how all 8 modules fit together.
2. **Instant Rollback Readiness:** Annotated SemVer tags (`v1.0.0`, `v1.0.1`) give Kubernetes/CD pipelines an exact, immutable commit target during a SEV-1 rollback.
3. **Zero-Fear Recovery:** Intentionally breaking `main` with `git reset --hard HEAD~2` and rescuing it via `git reflog` proves you can handle real production emergencies calmly.

> [!model]
> Think of annotated SemVer tags (`v1.4.0`) as **wax-sealed milestones along a railway trunk**: `main` keeps moving forward, while every production deployment points to an immutable, signed `tag` object so rollbacks take seconds instead of 50 minutes of SHA hunting.

> [!pitfall]
> **Pushing `main` without `--follow-tags` (or moving an already-pushed tag).** Bare `git push origin main` never uploads tags, leaving tag-triggered CD pipelines idle—and deleting/re-pushing an existing tag (`v1.0.0`) won't update teammates' local caches unless they pass `--tags --force`. Always cut `v1.0.1` instead.

---

## 2. Anatomy: The Multi-Engineer Simulation Topology & Tag Objects

```mermaid
flowchart TD
    BareDAG["Upstream Bare Remote (remote.git)<br/>refs/heads/main, refs/tags/v1.0.0"]
    AliceLocal["Alice Workstation (alice-repo)<br/>main & feat/alice-config"]
    BobLocal["Bob Workstation (bob-repo)<br/>main & feat/bob-timeout"]

    AliceLocal <-->|"git push / fetch"| BareDAG
    BobLocal <-->|"git push / fetch"| BareDAG
```

### Capstone Project Phase Matrix

| Phase | Core Objective | Key Git Commands Exercised | Production Skill Demonstrated |
| :--- | :--- | :--- | :--- |
| **Phase 1: Bare Remote & Baseline** | Create bare upstream server and baseline project | `git init --bare`, `git clone`, `git commit` | Setting up central repositories and origin remotes. |
| **Phase 2: Concurrent Feature Branches** | Alice and Bob develop concurrent features simultaneously | `git switch -c`, `git commit` | Branch isolation and parallel team velocity. |
| **Phase 3: Conflict Triage & Rebase** | Resolve upstream divergence cleanly | `git fetch`, `git rebase origin/main`, `git add` | Clean linear integration without merge bubbles. |
| **Phase 4: History Squashing & Release Tag** | Compress WIP commits and cut annotated SemVer tag | `git rebase -i`, `git tag -a -m`, `git push --tags` | Preparing reviewable PRs and immutable SemVer releases. |
| **Phase 5: Reflog Disaster Recovery** | Intentionally break branch with `--hard` and rescue | `git reset --hard`, `git reflog` | Incident recovery and data loss prevention. |

### Lightweight vs. Annotated Git Tags

```text
  LIGHTWEIGHT TAG: A simple pointer to a commit
  "v1.0.0" --> Commit 7a9f2bc... (Hash only, no author metadata)

  ANNOTATED TAG: A full cryptographic Git object in .git/objects/
  "v1.0.0" --> Tag Object 4d8e1a...
                 ├── Tagger:  Asha <asha@example.com>
                 ├── Date:    Tue Nov 10 17:30:00 2026 UTC
                 ├── Message: "release: v1.0.0 enterprise launch"
                 └── Target:  Commit 7a9f2bc...
```

| Dimension | Lightweight Tag (`git tag v1.0.0`) | Annotated Tag (`git tag -a v1.0.0 -m "msg"`) |
| :--- | :--- | :--- |
| **Object Type** | Simple text reference file in `.git/refs/tags/` | Full **Tag Object** in `.git/objects/` |
| **Metadata** | None (inherits commit's date and author) | Dedicated tagger identity, timestamp, and message |
| **GPG / SSH Signing** | No | **Yes** (`git tag -s`) |
| **Production Standard** | Private temporary local bookmarks | **MANDATORY FOR PRODUCTION RELEASES** |

> [!WARNING]
> **The #1 Release Trap: Pushing `main` Without `--tags` or `--follow-tags`.**  
> By default, `git push origin main` **never pushes tags**. If your CD pipeline triggers deployments on `v*.*.*` tag pushes, forgetting `git push origin v1.0.0` (or `git push --follow-tags`) leaves production stuck on the previous version while engineers assume the release shipped!

---

## 3. Mathematical Model: Release Lead Time & Rollback MTTR

In DORA metrics, **Lead Time for Changes** ($L_{\text{change}}$) is the sum of coding time, PR review queue wait, CI verification, and release-tagging/CD rollout:

$$L_{\text{change}} = T_{\text{code}} + T_{\text{review}} + T_{\text{CI}} + T_{\text{deploy}}$$

During a production rollback, **Mean Time to Resolution (MTTR)** depends directly on **Release Identification Time** ($T_{\text{identify}}$):

$$\text{MTTR}_{\text{rollback}} = T_{\text{detect}} + T_{\text{identify}} + T_{\text{redeploy}}$$

- With **annotated SemVer tags** (`v1.4.2` -> `v1.4.1`), $T_{\text{identify}} \approx 10\text{ seconds}$ (`git describe --tags --abbrev=0 HEAD~1`).
- Without tags (deploying raw commit SHAs off `main`), engineers must correlate container digests against 40+ unannotated commits, inflating $T_{\text{identify}}$ from 10 seconds to **45–60 minutes**.

### Worked Numerical Example

Suppose a team merges 15 PRs/day to `main` and deploys every 2 hours. A memory leak ships at 14:00:
- **Without SemVer tags:** $T_{\text{detect}} = 5\text{ min}$, $T_{\text{identify}} = 50\text{ min}$ (scanning logs/SHAs), $T_{\text{redeploy}} = 10\text{ min}$ -> **MTTR = 65 minutes**.
- **With annotated SemVer tags:** $T_{\text{detect}} = 5\text{ min}$, $T_{\text{identify}} = 0.2\text{ min}$ (`git checkout v2.4.0`), $T_{\text{redeploy}} = 10\text{ min}$ -> **MTTR = 15.2 minutes** (a **$4.3\times$ faster** recovery).

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert When |
| :--- | :--- | :--- |
| **Deployment Frequency** | Rate of production releases tagged with `vX.Y.Z` | `< 1 per week` (batch sizes too large) |
| **Lead Time for Changes (`p90`)** | Time from first commit to tagged production deployment | `> 24 hours` |
| **Change Failure Rate** | Percentage of `vX.Y.Z` releases requiring hotfix or rollback | `> 15%` |
| **MTTR (Rollback)** | Time from alert to stable previous tag running in production | `> 15 minutes` |
| **Untagged Production Deploys** | Count of CD runs triggered from untagged branch commits | `> 0` (enforce tag-only CD triggers) |

### Worked Example: Weekly Release Cadence Audit

Over 4 weeks, a payments team cuts 16 annotated tags (`v1.0.0` through `v1.3.3`). Two releases required hotfixes (`v1.1.1`, `v1.3.1`), giving a Change Failure Rate of $2/16 = 12.5\%$ (within the elite $<15\%$ DORA tier) and average rollback MTTR of 11 minutes.

---

## 5. Real-World Production Examples

### Real-World Example 1: Multi-Week Feature -> Squash -> Annotated Tag Workflow

During Week 1–2, an engineer accumulates 5 WIP commits on `feat/stripe-webhooks`, squashes them into 1 clean Conventional Commit before PR merge, and cuts an annotated release tag:

```bash
# 1. Squash last 5 WIP commits into 1 atomic commit before pushing PR
git rebase -i HEAD~5
# Mark 1st as 'pick', remaining 4 as 'squash', write: "feat(billing): add stripe webhook verifier"

# 2. Push feature branch safely
git push --force-with-lease origin feat/stripe-webhooks

# 3. After PR merges to main, pull main and cut an annotated SemVer tag
git switch main && git pull --ff-only origin main
git tag -a v1.4.0 -m "release: v1.4.0 stripe webhook verification"
git push origin v1.4.0
```

### Real-World Example 2: Hotfix Backporting Across `main` and `release/v1.4`

A critical bug is fixed on `main` (trunk-first!), and then backported to the active `release/v1.4` branch using `git cherry-pick -x` (which records the source SHA for auditability):

```bash
# 1. Fix bug on main first (never fix only on release branch!)
git switch main
# ... fix committed as 8c3f1a9: "fix(auth): prevent nil pointer on expired token" ...
git push origin main

# 2. Cherry-pick the exact fix onto release/v1.4 and tag v1.4.1
git switch release/v1.4
git cherry-pick -x 8c3f1a9
git tag -a v1.4.1 -m "release: v1.4.1 hotfix for expired token crash"
git push origin release/v1.4 v1.4.1
```

### Real-World Example 3: Verifying Tag Integrity (`annotated` vs `lightweight`) in CI

Before Kubernetes CD builds a production container, verify the tag is a true **annotated tag object** (not a lightweight tag) matching SemVer:

```bash
TAG=$(git describe --tags --exact-match HEAD)
OBJ_TYPE=$(git cat-file -t "$TAG")
if [ "$OBJ_TYPE" != "tag" ]; then
    echo "ERROR: $TAG is a lightweight tag ($OBJ_TYPE). Annotated tag required!" >&2
    exit 1
fi
```

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **Annotated Tag Object Type** | `tag` (`git cat-file -t`) | Lightweight tags return `commit` instead of `tag` |
| **SemVer Format** | `vMAJOR.MINOR.PATCH` | Signals breaking (`MAJOR`), feature (`MINOR`), or hotfix (`PATCH`) |
| **Bare Repo Working Tree** | `0 files` (`core.bare = true`) | Prevents checked-out branch desynchronization on `git push` |
| **Default `git push` Tag Behavior** | `0 tags pushed` | Must pass `git push origin <tag>` or `--follow-tags` |
| **Target Rollback MTTR** | `< 15 minutes` | Enabled by immutable annotated tags + one-command CD rollback |

---

## 7. Protocol / Mechanism Deep Dive: Bare Repositories & Tag Object Internals

Why can't you push to a normal checked-out `main` branch on a remote server? Because updating `.git/refs/heads/main` without updating the remote's working directory would leave `git status` on the server showing every incoming file change as a staged/unstaged deletion. A **bare repository** (`git init --bare`) has `core.bare = true` and **no working directory**, making it safe for concurrent pushes.

```mermaid
sequenceDiagram
    participant Alice as Alice (alice-repo)
    participant Bare as Bare Remote (remote.git)
    participant Bob as Bob (bob-repo)

    Alice->>Bare: git push origin feat/alice-config
    Alice->>Bare: Merge to main and git push origin main
    Bob->>Bare: git fetch origin (downloads Alice commits)
    Bob->>Bob: git rebase origin/main (resolves conflict locally)
    Bob->>Bob: git tag -a v1.0.0 -m "release: v1.0.0"
    Bob->>Bare: git push origin main --tags
```

### Deep-Dive Q&A Table

| Question | Precise Technical Answer |
| :--- | :--- |
| What is the difference between `--tags` and `--follow-tags`? | `git push --tags` pushes **all** local tags (including private lightweight tags). `git push --follow-tags` pushes **only annotated tags** reachable from the pushed commits. |
| How does `git cherry-pick -x` help in release engineering? | The `-x` flag appends `(cherry picked from commit <sha>)` to the commit message, creating an auditable link back to `main`. |
| When should you **NOT** rebase a branch? | Never rebase a branch that other engineers have already pulled and based work on (unless the team explicitly coordinates a `force-with-lease` sync). |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Central Remote** | Always `git init --bare` for shared remotes | `git config --bool core.bare` == `true` |
| **Production Releases** | Mandatory annotated SemVer tags (`vX.Y.Z`) | CI checks `git cat-file -t "$TAG" == "tag"` |
| **Trunk Protection** | `main` must always build and pass tests | PRs + Squash/Rebase + CI required checks |
| **Hotfix Flow** | Fix on `main` first, then backport | `git cherry-pick -x <sha>` onto `release/*` |
| **History Hygiene** | Squash noisy WIP commits before PR review | `git rebase -i` or GitHub Squash & Merge |
| **Disaster Readiness** | Never panic on `reset --hard` | Inspect `git reflog` before running any cleanup |

---

## 9. Top Mitigations for Multi-Engineer Release Failures

1. **Enforce Tag-Only Production Deployments:** Configure CD to deploy only on `v*.*.*` annotated tag pushes, never raw `main` commits.
2. **Use `git push --follow-tags`:** Prevents accidentally leaking temporary local lightweight tags to the shared remote.
3. **Enable `git config --global rerere.enabled true`:** Git remembers how you resolved a recurring conflict and auto-applies it during subsequent rebases.
4. **Always Fix Bugs on `main` First:** Cherry-picking from `main` to `release/*` guarantees the bug never regresses in the next release.
5. **Use `git push --force-with-lease` After Rebase:** Protects teammates' concurrent pushes from being silently overwritten.
6. **Verify Release Tags Cryptographically (`git tag -s`):** Sign production tags with GPG or SSH keys so CD can verify `git tag -v v1.0.0`.

---

## 10. Production War Story: `INC-2025-112` — The Untagged Microservice Rollback Disaster

**Step 1: Untagged Deploy & Outage Detection**

```mermaid
sequenceDiagram
    actor SRE as On-Call SRE
    participant CD as K8s CD Runner
    participant Prod as Payment Service

    CD->>Prod: Deploy latest main commit (untagged)
    Note over Prod: Memory leak crashes pods every 90s
    SRE->>CD: Rollback to last stable release tag!
```

**Step 2: Missing Tags Force Manual Forensic Archaeology**

```mermaid
sequenceDiagram
    actor SRE as On-Call SRE
    participant Repo as Production Git Repo
    participant CD as K8s CD Runner

    CD->>Repo: Query git tag -l
    Repo-->>CD: Empty (zero tags exist in repo!)
    Note over SRE: 45 commits pushed to main in last 48h
    Note over SRE: Spends 50 min correlating logs & image SHAs
    Note over SRE: Outage lasts 65 min; SLAs breached
```

### The Incident
A newly deployed payment service developed a memory leak crashing pods every 90 seconds. The incident commander ordered an immediate rollback to the previous stable version. When the SRE ran `git tag -l`, the output was empty—the team had been deploying raw commits directly off `main` without release tags. Engineers spent 50 minutes manually correlating container SHAs and PR merge timestamps to identify the last good commit.

### The Post-Mortem Data
- **Incident ID:** `INC-2025-112`
- **Severity:** SEV-1 (Extended Payment Service Outage)
- **Mean Time to Detect (MTTD):** 5 minutes
- **Mean Time to Resolution (MTTR):** 65 minutes

### The Root Cause
Absence of immutable annotated SemVer tags forced manual forensic archaeology during an active outage.

### The Fix & Hardening
1. Mandated annotated SemVer tags for every production release (`git tag -a v2.4.1 -m "release: v2.4.1"`).
2. Configured CD pipelines to reject any deployment trigger lacking a valid annotated `v*.*.*` tag.

---

## 11. Multi-Language Production Code Tabs: Release Tag & SemVer Verification Gatekeeper

````carousel
```go
package main

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"regexp"
	"strings"
	"time"
)

var semverTagRe = regexp.MustCompile(`^v\d+\.\d+\.\d+$`)

// VerifyAnnotatedReleaseTag ensures HEAD points to an annotated SemVer tag.
func VerifyAnnotatedReleaseTag(ctx context.Context) (string, error) {
	cmd := exec.CommandContext(ctx, "git", "describe", "--exact-match", "--tags")
	var out bytes.Buffer
	cmd.Stdout = &out
	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("HEAD is not at an exact Git tag")
	}

	tag := strings.TrimSpace(out.String())
	if !semverTagRe.MatchString(tag) {
		return "", fmt.Errorf("tag %q does not match SemVer vX.Y.Z", tag)
	}

	typeCmd := exec.CommandContext(ctx, "git", "cat-file", "-t", tag)
	var typeOut bytes.Buffer
	typeCmd.Stdout = &typeOut
	if err := typeCmd.Run(); err != nil || strings.TrimSpace(typeOut.String()) != "tag" {
		return "", fmt.Errorf("tag %q is lightweight; annotated tag required", tag)
	}

	return tag, nil
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	tag, err := VerifyAnnotatedReleaseTag(ctx)
	if err != nil {
		fmt.Printf("RELEASE BLOCKED: %v\n", err)
		return
	}
	fmt.Printf("RELEASE VERIFIED: Deploying annotated tag %s\n", tag)
}
```
<!-- slide -->
```typescript
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
const SEMVER_RE = /^v\d+\.\d+\.\d+$/;

export async function verifyAnnotatedReleaseTag(): Promise<string> {
  const { stdout: tagOut } = await execFileAsync("git", ["describe", "--tags", "--exact-match"]);
  const tag = tagOut.trim();

  if (!SEMVER_RE.test(tag)) {
    throw new Error(`Invalid release tag '${tag}': expected SemVer vX.Y.Z.`);
  }

  const { stdout: objType } = await execFileAsync("git", ["cat-file", "-t", tag]);
  if (objType.trim() !== "tag") {
    throw new Error(`Tag '${tag}' is lightweight; production requires an annotated tag.`);
  }

  console.log(`RELEASE VERIFIED: ${tag}`);
  return tag;
}
```
<!-- slide -->
```python
#!/usr/bin/env python3
import re
import subprocess
import sys

SEMVER_RE = re.compile(r"^v\d+\.\d+\.\d+$")


def check_annotated_tag() -> bool:
    try:
        tag = subprocess.check_output(
            ["git", "describe", "--tags", "--exact-match"], text=True
        ).strip()
        if not SEMVER_RE.match(tag):
            print(f"REJECTED: Tag '{tag}' does not match vX.Y.Z.", file=sys.stderr)
            return False

        obj_type = subprocess.check_output(["git", "cat-file", "-t", tag], text=True).strip()
        if obj_type != "tag":
            print(f"REJECTED: Tag '{tag}' is lightweight ({obj_type}); annotated required.", file=sys.stderr)
            return False

        print(f"VERIFIED: Annotated SemVer release tag {tag}")
        return True
    except subprocess.CalledProcessError:
        print("REJECTED: HEAD does not point to an exact Git tag.", file=sys.stderr)
        return False


if __name__ == "__main__":
    sys.exit(0 if check_annotated_tag() else 1)
```
<!-- slide -->
```csharp
using System;
using System.Diagnostics;
using System.Text.RegularExpressions;

public static class ReleaseTagVerifier
{
    private static readonly Regex SemVerRegex = new(@"^v\d+\.\d+\.\d+$", RegexOptions.Compiled);

    private static string RunGit(string args)
    {
        using var proc = Process.Start(new ProcessStartInfo("git", args)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true
        })!;
        string output = proc.StandardOutput.ReadToEnd().Trim();
        proc.WaitForExit();
        if (proc.ExitCode != 0) throw new InvalidOperationException($"git {args} failed");
        return output;
    }

    public static int Main()
    {
        try
        {
            string tag = RunGit("describe --tags --exact-match");
            if (!SemVerRegex.IsMatch(tag))
            {
                Console.Error.WriteLine($"REJECTED: '{tag}' is not SemVer vX.Y.Z.");
                return 1;
            }
            if (RunGit($"cat-file -t {tag}") != "tag")
            {
                Console.Error.WriteLine($"REJECTED: '{tag}' is lightweight; annotated tag required.");
                return 1;
            }
            Console.WriteLine($"VERIFIED: Annotated release tag {tag}");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"RELEASE BLOCKED: {ex.Message}");
            return 1;
        }
    }
}
```
````

---

## 12. Hands-On CLI Verification: Full Multi-Engineer Capstone Simulation (WSL2 / Ubuntu)

Execute this end-to-end multi-engineer collaboration simulation in your Ubuntu/WSL2 terminal:

### Step 1: Initialize the Central Bare Remote
```bash
mkdir -p /tmp/capstone-sim && cd /tmp/capstone-sim
git init --bare /tmp/capstone-sim/remote.git

# Clone for Alice and Bob
git clone /tmp/capstone-sim/remote.git /tmp/capstone-sim/alice-repo
git clone /tmp/capstone-sim/remote.git /tmp/capstone-sim/bob-repo
```

### Step 2: Alice Initializes Baseline Project on `main`
```bash
cd /tmp/capstone-sim/alice-repo
git checkout -b main
echo "# Payment Gateway Service" > README.md
echo "PORT=8080" > config.env
git add . && git commit -m "chore: initial project scaffold"
git push -u origin main
```

### Step 3: Alice and Bob Develop Concurrent Conflicting Features
```bash
# Alice updates config on her branch
cd /tmp/capstone-sim/alice-repo
git switch -c feat/alice-config
echo "DB_POOL=20" >> config.env
git commit -am "feat(config): increase db pool size"
git push -u origin feat/alice-config

# Bob concurrently updates the same file on his clone
cd /tmp/capstone-sim/bob-repo
git pull origin main
git switch -c feat/bob-timeout
echo "DB_TIMEOUT=10s" >> config.env
git commit -am "feat(config): set connection timeout"
```

### Step 4: Alice Merges to `main` First
```bash
cd /tmp/capstone-sim/alice-repo
git switch main
git merge feat/alice-config
git push origin main
```

### Step 5: Bob Pulls with Rebase & Resolves Conflict
```bash
cd /tmp/capstone-sim/bob-repo
git fetch origin
git switch feat/bob-timeout
git rebase origin/main || echo "Conflict encountered as expected!"

# Resolve conflict cleanly in config.env
cat << 'EOF' > config.env
PORT=8080
DB_POOL=20
DB_TIMEOUT=10s
EOF

git add config.env
git rebase --continue
```

### Step 6: Bob Creates Annotated Tag, Verifies Object Type & Pushes Release
```bash
git switch main
git merge feat/bob-timeout
git tag -a v1.0.0 -m "release: v1.0.0 production deployment"
git cat-file -t v1.0.0    # Verifies output is 'tag' (annotated object!)
git push origin main --follow-tags
```

### Step 7: Simulate Catastrophic Reset & Rescue via Reflog
```bash
git reset --hard HEAD~2
git log --oneline         # Commits appear gone!

git reflog
git reset --hard HEAD@{1}
git log --oneline         # Commits and release state restored!

# Clean up simulation workspace
cd ~ && rm -rf /tmp/capstone-sim
```

---

## 13. Common Mistakes to Avoid

1. **Using Non-Bare Repositories as Shared Remotes:** Pushing to a checked-out branch causes working tree desynchronization and is rejected by Git.
2. **Creating Lightweight Tags for Production Releases:** Always use `git tag -a` (or `-s`) so tagger identity, timestamp, and release notes are preserved.
3. **Forgetting `--tags` or `--follow-tags` on Push:** `git push origin main` alone leaves release tags stranded locally.
4. **Fixing Hotfix Bugs Only on `release/*` Branches:** Always fix on `main` first and `git cherry-pick -x` to `release/*` so the next release doesn't reintroduce the bug.
5. **Rebasing Shared Branches Without Team Coordination:** Rewriting commits others already pulled creates duplicate commits and merge chaos.
6. **Assuming `git reflog` is Shared via `git push`:** Reflogs are strictly local to each workstation.
7. **Skipping `git fetch` Before `git rebase origin/main`:** Rebasing against a stale local `origin/main` misses upstream conflicts.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Bare Repository** | A `.git` repository with `core.bare = true` and no working directory, used as a central remote. |
| **Annotated Tag** | A full Git object (`tag`) containing tagger, timestamp, message, and optional GPG/SSH signature. |
| **Lightweight Tag** | A plain ref pointer to a commit SHA without tagger metadata. |
| **Semantic Versioning (SemVer)** | `MAJOR.MINOR.PATCH` versioning signaling breaking changes, features, and bugfixes. |
| **`git cherry-pick -x`** | Copies a commit from one branch to another while appending its original SHA for traceability. |
| **`git push --follow-tags`** | Pushes commits along with any annotated tags pointing to those commits. |
| **`git rerere`** | Caches conflict resolutions so repeated rebases auto-resolve identical conflicts. |
| **Trunk-Based Development** | Workflow where engineers integrate short-lived branches into `main` frequently. |
| **Backporting** | Applying a bugfix commit from `main` to an older maintained `release/*` branch. |
| **DORA Lead Time** | Time elapsed from code commit to running in production. |

---

## 15. System Design & Git Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Why Bare Repositories (`git init --bare`) Are Used for Remotes [BASIC]</strong></summary>

**Answer:** A standard repo has a working directory on disk. If a remote push advanced a checked-out branch pointer, the commit history would change while disk files remained stale, corrupting `git status`. A bare repo contains only the `.git` database with zero working directory files, eliminating desynchronization.
</details>

<details>
<summary><strong>Q2: Pushing Tags to Remote Servers [BASIC]</strong></summary>

**Answer:** `git push origin main` pushes branch commits only—never tags. Push a specific tag with `git push origin v2.0.0`, or push reachable annotated tags with `git push origin --follow-tags`.
</details>

<details>
<summary><strong>Q3: Reflog Limitations Across Clones [BASIC]</strong></summary>

**Answer:** Reflogs are strictly local to `.git/logs/` on each workstation and are never transmitted over `git push` or `git fetch`. A teammate's reflog cannot recover commits you never pushed.
</details>

<details>
<summary><strong>Q4: Lightweight vs. Annotated Tags [BASIC]</strong></summary>

**Answer:** A lightweight tag (`git tag v1.0`) is just a pointer file to a commit. An annotated tag (`git tag -a v1.0 -m "..."`) creates a full cryptographic `tag` object with tagger metadata, timestamp, message, and optional GPG signature—mandatory for production releases.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Hotfix Strategy When `main` Has Unreleased Breaking Features [SCENARIO]</strong></summary>

**Scenario:** Production runs `v1.4.0`, while `main` already has 20 unreleased commits for `v2.0.0`. A critical bug is found in production. How do you ship `v1.4.1` safely?

**Answer:**
1. Fix the bug on `main` first (via PR) so `v2.0.0` isn't broken.
2. Create or check out `release/v1.4` from tag `v1.4.0`.
3. Run `git cherry-pick -x <fix_sha>` onto `release/v1.4`.
4. Tag `git tag -a v1.4.1 -m "release: v1.4.1"` and deploy `v1.4.1`.
</details>

<details>
<summary><strong>Q6: Enforcing Annotated-Only Tags in CI/CD [SCENARIO]</strong></summary>

**Answer:** In the release pipeline, run `git cat-file -t "$TAG"`. Annotated tags return `tag`; lightweight tags return `commit`. Fail the pipeline if the output is not `tag`.
</details>

<details>
<summary><strong>Q7: Two Engineers Edit the Same Config File Simultaneously [SCENARIO]</strong></summary>

**Answer:** Alice merges first to `main`. Bob runs `git fetch origin && git rebase origin/main` on his feature branch, resolves the conflict cleanly in his local working tree, runs `git add <file> && git rebase --continue`, and pushes a conflict-free branch for PR review.
</details>

<details>
<summary><strong>Q8: Preventing Accidental Tag Deletion or Overwriting [SCENARIO]</strong></summary>

**Answer:** Enable GitHub/GitLab **Tag Protection Rules** matching `v*` so no developer can force-push or delete published release tags.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: `git push --tags` vs `git push --follow-tags` [TRICKY]</strong></summary>

**Answer:** `--tags` pushes *every* local tag (including lightweight bookmarks you created for local debugging). `--follow-tags` pushes *only annotated tags* that are ancestors of the commits being pushed, keeping the remote tag namespace clean.
</details>

<details>
<summary><strong>Q10: Why `git describe` Ignores Lightweight Tags by Default [TRICKY]</strong></summary>

**Answer:** `git describe` only considers **annotated tags** by default (you must pass `--tags` to include lightweight tags). This is by design so temporary local lightweight bookmarks don't pollute build version strings.
</details>

<details>
<summary><strong>Q11: Moving a Tag That Was Already Pushed (and Why You Shouldn't) [TRICKY]</strong></summary>

**Answer:** If you delete and re-push a tag (`git push --delete origin v1.0.0 && git push origin v1.0.0`), teammates who already fetched `v1.0.0` will **not** automatically overwrite their local tag on `git pull` unless they run `git fetch --tags --force`. Production tags must be immutable—cut `v1.0.1` instead!
</details>

<details>
<summary><strong>Q12: How `git rerere` Eliminates Repeated Conflict Resolution [TRICKY]</strong></summary>

**Answer:** When `rerere.enabled = true`, Git hashes the conflict hunk before and after you resolve it and stores the pair in `.git/rr-cache/`. If you encounter the exact same conflict again during a rebase or future merge, Git automatically applies your recorded resolution.
</details>

---

> [!cheatsheet] Capstone & Release Engineering — Master Cheat Sheet
> ### 1. Multi-Engineer Release Workflow
> - `git init --bare remote.git` — Initialize central bare upstream repository
> - `git switch -c feat/payments origin/main` — Start short-lived feature branch from latest trunk
> - `git fetch origin && git rebase origin/main` — Sync and resolve conflicts linearly before PR
> - `git rebase -i HEAD~N` — Squash noisy WIP commits into clean Conventional Commits
> - `git tag -a v1.0.0 -m "release: v1.0.0"` — Create immutable annotated SemVer release tag
> - `git push origin main --follow-tags` — Push commits and reachable annotated tags together
>
> ### 2. Hotfix Backport & Recovery
> - `git cherry-pick -x <main_fix_sha>` — Backport trunk fix onto `release/*` with source SHA attribution
> - `git cat-file -t v1.0.0` — Verify tag is annotated (`tag`, not `commit`) in CI
> - `git reflog` + `git reset --hard HEAD@{n}` — Rescue lost commits after accidental `--hard` reset
>
> ### 3. Production Release Checklist
> - [ ] Commit hotfixes to `main` first before cherry-picking onto `release/*`
> - [ ] Enforce annotated-only tags (`git cat-file -t` == `tag`) and Tag Protection Rules (`v*`)
> - [ ] Use `--follow-tags` instead of `--tags` so temporary lightweight tags stay local
> - [ ] Never mutate a published tag; cut the next patch version (`v1.0.1`) instead

---

## Interview questions

> [!interview]
> **What is the difference between `git push --tags` and `git push --follow-tags`, and which should you use in release automation?**  
> `--tags` pushes *every* local tag in `.git/refs/tags/`, including temporary lightweight bookmarks you created for local debugging. `--follow-tags` pushes *only annotated tags* that are reachable from the commits being pushed, keeping the remote tag namespace clean.

> [!interview]
> **How can a CI/CD pipeline verify that a release tag is an annotated tag object rather than a lightweight tag?**  
> Run `git cat-file -t "$TAG"`. An annotated tag returns `tag` (an immutable tag object in `.git/objects/`), whereas a lightweight tag returns `commit` (a plain ref pointing straight to a commit).

> [!interview]
> **Production is running `v1.4.0` while `main` has 20 unreleased `v2.0.0` commits. How do you ship a critical `v1.4.1` hotfix without regressing `main`?**  
> Fix the bug on `main` first (trunk-first) so `v2.0.0` also gets the fix, then check out `release/v1.4` from `v1.4.0`, run `git cherry-pick -x <main_fix_sha>`, tag `git tag -a v1.4.1 -m "release: v1.4.1"`, and push `release/v1.4` with `--follow-tags`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Git Capstone & Release Engineering Quiz](/practice/quiz/learn-git-08-capstone-project/).

<details>
<summary><strong>1. Why do central Git remotes use <code>git init --bare</code> instead of a standard repository with a working tree?</strong></summary>

A bare repo stores only `.git/` metadata with no checked-out working directory, preventing incoming `git push` updates from colliding with files on disk.
</details>

<details>
<summary><strong>2. What does <code>git cat-file -t v1.0.0</code> output for an annotated tag versus a lightweight tag?</strong></summary>

`tag` for an annotated tag, and `commit` for a lightweight tag.
</details>

<details>
<summary><strong>3. Why should you never delete and re-push an already-published release tag like <code>v1.0.0</code>?</strong></summary>

Teammates and CI caches that already fetched `v1.0.0` will not overwrite their local tag on `git pull` unless they pass `--tags --force`; always increment to `v1.0.1`.
</details>

<details>
<summary><strong>4. Why does <code>git describe</code> ignore lightweight tags unless you pass <code>--tags</code>?</strong></summary>

By design, `git describe` only considers annotated tags so temporary local lightweight bookmarks don't pollute release version strings.
</details>

<details>
<summary><strong>5. What is the advantage of <code>git cherry-pick -x &lt;sha&gt;</code> when backporting a hotfix to <code>release/v1.4</code>?</strong></summary>

`-x` appends `(cherry picked from commit <sha>)` to the commit message, preserving an explicit audit trail back to `main`.
</details>

<details>
<summary><strong>6. How does <code>git rerere</code> speed up multi-week rebase workflows?</strong></summary>

When `rerere.enabled = true`, Git hashes conflict hunks before and after resolution in `.git/rr-cache/` and auto-applies your resolution if the same conflict recurs.
</details>

---

## Summary

- **End-to-end DAG mastery:** Simulate real team workflows with a `--bare` upstream remote, isolated clones, `fetch` + `rebase`, and `rebase -i` squashing.
- **Annotated SemVer releases:** Use `git tag -a` + `git push --follow-tags` (and verify with `git cat-file -t`) so rollbacks take seconds instead of SHA hunting.
- **Trunk-first hotfixes:** Commit fixes to `main` first, then backport to `release/*` with `git cherry-pick -x`.
- **Resilient recovery:** Combine `git rerere` for recurring conflicts with `git reflog` for calm recovery from accidental `reset --hard` events.
- **Next:** Congratulations on completing Track 08! Test your mastery with the [Capstone Quiz](/practice/quiz/learn-git-08-capstone-project/) or explore the rest of the [Learn Curriculum](/learn/).

---

## Further Reading & Sources

- **Pro Git (2nd Edition) — Scott Chacon & Ben Straub:** Chapters 4 (Git on the Server) & 5 (Distributed Git)
- **Semantic Versioning 2.0.0 Specification:** [semver.org](https://semver.org/)
- **DORA State of DevOps / Accelerate Metrics:** [dora.dev](https://dora.dev/)
- **Git Reference — `git-tag(1)`, `git-cherry-pick(1)`, `git-rerere(1)`:** [git-scm.com/docs](https://git-scm.com/docs)

---

## Path 8 Complete!

Congratulations! You have completed the entire **Linux and Git (`linux-and-git`)** curriculum path:
* **Step 1: Linux System Fundamentals** (17 Modules: 00 through 16) — Completed & Standardized
* **Step 2: Git and Version Control** (9 Modules: 00 through 08) — Completed & Standardized

Your command of the Linux kernel, processes, pipelines, storage, network wire diagnostics, systemd services, Git object internals, branching models, rebase engines, PR gates, hooks, and disaster recovery playbooks is fully operational and standardized to gold-standard production excellence.
