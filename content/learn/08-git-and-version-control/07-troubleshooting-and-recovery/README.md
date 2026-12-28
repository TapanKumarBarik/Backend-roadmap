# Module 07: Git Troubleshooting and Disaster Recovery

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 8 of 9** · Prerequisites: [Module 00 (Git Object Model)](../00-git-object-model-and-mental-model/README.md), [Module 02 (Branching and Merging)](../02-branching-and-merging/README.md), [Module 03 (Rebasing and History Rewriting)](../03-rebasing-and-history-rewriting/README.md)

> [!sixty]
> 1. **Committed work in Git is almost never lost for 30–90 days.** `git reset --hard` and bad rebases only move branch pointers; the commits remain in `.git/objects/` and `.git/logs/` (`git reflog`).
> 2. **Know the three `reset` modes.** `--soft` moves `HEAD` (keeps changes staged), `--mixed` (default) unstages changes, and `--hard` overwrites both `.git/index` and your working directory.
> 3. **Never run `git gc --prune=now` during an incident.** Aggressive garbage collection permanently deletes dangling blobs and orphaned commits before you can rescue them.
> 4. **`git bisect run` isolates regressions in $\lceil \log_2(N+1) \rceil$ steps.** Return exit code `0` for good, `1` for bad, and `125` to skip unbuildable commits.
> 5. **Uncommitted working-tree edits have no reflog.** Until you run `git add` or `git commit`, `git restore .` or `git reset --hard` overwrites disk bytes permanently.

## Roadmap

When a `git reset --hard` wipes a hotfix, a teammate force-pushes over a release branch, or a subtle regression hides inside 400 commits, panic leads to destructive commands like `git gc --prune=now`. Navigating reflogs, `fsck`, and automated bisection turns Git recovery into a calm, deterministic playbook.

After this lecture you will be able to:
- Distinguish `--soft`, `--mixed`, and `--hard` reset behavior across `HEAD`, `.git/index`, and the working directory.
- Recover orphaned commits, botched rebases, and staged-but-uncommitted blobs using `git reflog`, `ORIG_HEAD`, and `git fsck --lost-found`.
- Automate regression hunting in $O(\log_2 N)$ steps using `git bisect run` with exit code `125` for unbuildable commits.
- Restore force-pushed remote branches safely and re-introduce previously reverted feature branches without losing code.

> [!key]
> Because `.git/objects` is append-only and content-addressed, **stop and check `git reflog` or `git fsck --lost-found` first**—never run `git gc --prune=now` when recovering lost work.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Git Recovery:** **In Git, almost nothing that has been committed is ever truly lost.** When you make a catastrophic mistake (such as `git reset --hard` or a botched rebase), the commits are not deleted—only the branch pointer moved! Use **`git reflog`** to find the lost commit hash and restore your work with `git reset --hard HEAD@{n}` or `git switch -c rescue <sha>`.

---

## 1. What Git Disaster Recovery Is, and What It Isn't

Git disaster recovery is the discipline of navigating Git's **immutable object database** and **reference logs** when branch pointers (`refs/heads/*`) are accidentally moved, overwritten, or deleted.

It is **not** a magic undo button for uncommitted files on disk. If you edit a file for 3 hours without running `git add` or `git commit`, and then run `git restore .` or `git reset --hard`, Git never wrote those bytes into `.git/objects/`—the OS overwrites the working tree and Git cannot recover them. Conversely, the moment you run `git add` (creating a blob object) or `git commit` (creating tree + commit objects), those snapshots are persisted in `.git/objects/` until garbage collection (`git gc`) prunes unreachable objects after the grace period.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Reflog (`.git/logs/`)** | Local chronological log of every `HEAD` and branch pointer movement | `git reflog show release/v2.4` |
| **Dangling / Orphan Commit** | A commit object in `.git/objects/` no longer reachable from any branch or tag | Found via `git fsck --lost-found` |
| **`git bisect`** | Binary search across commit history ($O(\log_2 N)$) to pinpoint the exact regression commit | `git bisect run pytest tests/test_auth.py` |
| **`git reset --soft`** | Moves `HEAD` backward while keeping Staging Area (Index) and Working Tree intact | `git reset --soft HEAD~1` |
| **`git fsck`** | File-system consistency check that validates SHA-1/SHA-256 object integrity and finds unreachable objects | `git fsck --unreachable --no-reflogs` |

### Why It Matters

1. **Zero-Panic Incident Response:** Understanding reflogs turns a potential 4-hour rewrite during a SEV-1 outage into a 10-second `git reset --hard HEAD@{1}`.
2. **Sub-Minute Root Cause Isolation:** `git bisect run` narrows a regression across 512 commits in just **9 automated test runs** instead of hours of manual `git log` guessing.
3. **Safe Recovery of Force-Pushed Shared Branches:** Knowing how to inspect remote/local reflogs and recover with `--force-with-lease` prevents permanent history loss on release branches.

> [!model]
> Think of `git reflog` as a **black-box flight recorder for your local `.git/HEAD` and branch pointers**: even if you crash a branch with `reset --hard` or a botched rebase, the recorder keeps every coordinate for 30–90 days so you can jump straight back to `HEAD@{n}`.

> [!pitfall]
> **Running `git gc --prune=now` or assuming `git reflog` is synced with `origin`.** `gc --prune=now` permanently erases dangling objects before recovery, while `git reflog` is strictly local to `.git/logs/`—unpushed commits on a wiped laptop cannot be recovered from a teammate's reflog.

---

## 2. Anatomy: The Reflog Safety Net & Reset Modes

**Part 1: Visible Git DAG vs. Orphaned Commit**

```mermaid
flowchart LR
    CommitC["Commit C<br/>(Current HEAD)"] --> CommitB["Commit B"] --> CommitA["Commit A"]
    OrphanCommit["Orphan Commit X<br/>(9e4f2a1 - 4h hotfix)"]
```

**Part 2: Reflog Safety Net & Recovery**

```mermaid
flowchart TD
    R0["HEAD@{0}: reset: moving to HEAD~1"] --> R1["HEAD@{1}: commit: feat: hotfix (9e4f2a1)"]
    R1 --> R2["HEAD@{2}: checkout: main to hotfix"]
    OrphanCommit["Orphan Commit 9e4f2a1<br/>in .git/objects"]
    Rescue["git reset --hard HEAD@{1}"]

    R1 -.->|Preserved 90 days| OrphanCommit
    Rescue -->|Restores| OrphanCommit
```

### Reset Modes Compared

| Reset Flag | Moves `HEAD` Pointer? | Modifies Staging Area (Index)? | Modifies Working Directory (Disk Files)? | Risk of Data Loss | Production Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`git reset --soft HEAD~1`** | **YES** | **NO** (Changes stay staged) | **NO** (Files untouched on disk) | Zero risk | Undoing a commit to fix the message or combine/split commits. |
| **`git reset --mixed HEAD~1`** *(default)* | **YES** | **YES** (Changes un-staged) | **NO** (Files untouched on disk) | Zero risk | Unstaging files and undoing commit while keeping edits on disk. |
| **`git reset --hard HEAD~1`** | **YES** | **YES** (Index reset) | **YES (Overwrites files on disk!)** | **HIGH** | Completely discarding unwanted commits and all uncommitted edits. |

> [!WARNING]
> **The #1 Recovery Trap: Never Run `git gc --prune=now` When Trying to Recover Lost Work.**  
> Running aggressive garbage collection (`git gc --prune=now`) immediately deletes all unreachable/dangling objects from `.git/objects/`. If you lost a commit, **stop**, do not run `gc`, and inspect `git reflog` or `git fsck --lost-found` first!

---

## 3. Mathematical Model: Binary Search Bisection & Reflog Retention

### 1. `git bisect` Complexity

Given a linear commit range of $N$ commits between `good` and `bad`, `git bisect` performs binary search, requiring at most:

$$k_{\max} = \lceil \log_2(N + 1) \rceil$$

steps to isolate the exact First Bad Commit. If each automated test run takes $T_{\text{test}}$ seconds, total automated hunt time is:

$$T_{\text{bisect}} \approx \lceil \log_2(N + 1) \rceil \cdot T_{\text{test}}$$

### 2. Reflog & GC Retention Window

By default, Git retains reflog entries according to two configuration timers:
- `gc.reflogExpire` = **90 days** for reachable reflog entries.
- `gc.reflogExpireUnreachable` = **30 days** for unreachable (orphaned) reflog entries.
- `gc.pruneExpire` = **2 weeks** for dangling blobs/commits with no reflog entry.

### Worked Numerical Example

A regression was introduced somewhere in the last $N = 400$ commits (2 weeks of monorepo trunk activity), and your unit test `TestOrderIdempotency` takes $T_{\text{test}} = 4\text{ seconds}$:
- **Linear scan (`git checkout` one-by-one):** Worst case $400 \times 4\text{ s} = 1,600\text{ s}$ (~27 minutes, plus hours of manual checkout).
- **Automated `git bisect run`:** $k_{\max} = \lceil \log_2(401) \rceil = 9\text{ steps}$. Total runtime: $9 \times 4\text{ s} = \mathbf{36\text{ seconds}}$ to pinpoint the exact offending commit SHA, author, and diff!

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert When |
| :--- | :--- | :--- |
| **Bisect Step Count** | Number of commits tested to isolate a regression ($\lceil \log_2 N \rceil$) | `> 14 steps` ($N > 16,384$ commits; narrow `good` bound) |
| **Bisect Skip Rate** | Percentage of commits returning exit `125` (unbuildable) | `> 15%` (indicates broken commits merged to trunk) |
| **Unreachable Object Age** | Age of dangling commits before `gc.pruneExpire` deletes them | `> 14 days` (recover immediately) |
| **MTTD -> Bisect Isolation** | Time from regression alert to identifying exact offending commit | `> 10 minutes` (automate `git bisect run` in CI) |
| **Repo `.git` Pack Size** | Disk footprint of `.git/objects/pack` | `> 2 GB` (run `git count-objects -vH` to inspect bloat) |

### Worked Example: Checking Object Store Health with `git count-objects`

```bash
git count-objects -vH
# count: 142
# size: 640.00 KiB
# in-pack: 48210
# packs: 3
# size-pack: 112.40 MiB
# prune-packable: 0
# garbage: 0
```
If `count` (loose objects) spikes above `5,000` or `size-pack` balloons unexpectedly, someone likely committed large binary artifacts or unreferenced objects are accumulating.

---

## 5. Real-World Production Examples

### Real-World Example 1: Automating a Regression Hunt Across 400 Commits with `git bisect run`

When a bug appears in production between `v2.3.0` (good) and `HEAD` (bad), write a deterministic test script. Exit `0` for good, `1` for bad, and **`125`** if the commit fails to compile (telling Git to skip that commit):

```bash
#!/usr/bin/env bash
# bisect_check.sh
set -u

# If code does not compile at this commit, tell bisect to skip (exit 125)
if ! go build ./... >/dev/null 2>&1; then
    exit 125
fi

# Run the failing regression test
go test -run TestPaymentIdempotency ./services/payments/...
# Returns 0 if test passes (good commit), 1 if test fails (bad commit)
```

Execute the automated binary search:
```bash
chmod +x bisect_check.sh
git bisect start HEAD v2.3.0
git bisect run ./bisect_check.sh
# Git prints: "<sha> is the first bad commit" in ~9 steps!
git bisect reset
```

### Real-World Example 2: Recovering a Force-Pushed `release/v2.4` Branch via `reflog`

An engineer accidentally ran `git push --force origin release/v2.4` from an outdated local branch, wiping 6 hotfix commits from the remote `release/v2.4` branch:

```bash
# 1. On the machine that had the latest release/v2.4 (or CI runner cache), inspect branch reflog
git reflog show release/v2.4
# Output:
# 1a2b3c4 release/v2.4@{0}: reset: moving to HEAD~6
# 9f8e7d6 release/v2.4@{1}: commit: fix(billing): handle zero-cent invoice

# 2. Reset local branch back to the pre-disaster SHA
git switch release/v2.4
git reset --hard 9f8e7d6

# 3. Restore remote safely using --force-with-lease (prevents overwriting newer pushes)
git push --force-with-lease origin release/v2.4
```

### Real-World Example 3: Rescuing Dangling Commits with `git fsck --lost-found`

Suppose someone deleted a local branch (`git branch -D feat/analytics`) weeks ago or detached `HEAD` and lost track of the reflog entry. Use `git fsck` to scan `.git/objects/` for unreachable commits:

```bash
# 1. Scan object database for unreachable commits
git fsck --unreachable --no-reflogs | grep "unreachable commit"
# Output: unreachable commit 7c4d91a0e2b3...

# 2. Inspect candidate commits to find your lost work
git show --stat 7c4d91a0e2b3

# 3. Re-attach a branch to the rescued commit
git switch -c rescue/analytics 7c4d91a0e2b3
```

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **Bisect Steps for 400 Commits** | `9 steps` ($\lceil \log_2 401 \rceil$) | Isolates a bug in seconds with `git bisect run` |
| **Bisect Steps for 10,000 Commits** | `14 steps` ($\lceil \log_2 10001 \rceil$) | Binary search scales effortlessly even on huge monorepos |
| **Bisect Skip Exit Code** | `125` | Tells `git bisect run` to skip unbuildable commits without aborting |
| **Reachable Reflog Retention** | `90 days` (`gc.reflogExpire`) | Normal branch/HEAD history remains in reflog for 3 months |
| **Unreachable Reflog Retention** | `30 days` (`gc.reflogExpireUnreachable`) | Orphaned commits from `reset --hard` survive at least 30 days |
| **Dangling Blob Prune Grace** | `14 days` (`gc.pruneExpire`) | Even `git add`-only staged blobs survive 2 weeks before GC |

---

## 7. Protocol / Mechanism Deep Dive: How `git bisect` & `git fsck` Traverse the DAG

**Part 1: Bisect Initialization & Test Execution**

```mermaid
flowchart TD
    Start["git bisect start BAD GOOD"] --> Mid["Checkout midpoint commit in DAG"]
    Mid --> Run["Execute test script"]
    Run -->|Exit 0| Good["GOOD<br/>(Upper half)"]
    Run -->|Exit 1| Bad["BAD<br/>(Lower half)"]
    Run -->|Exit 125| Skip["Skip<br/>(Adjacent)"]
```

**Part 2: Convergence & Reset**

```mermaid
flowchart TD
    Check{"Remaining range<br/>== 1 commit?"} -->|No, > 1| Loop["Loop: Pick next midpoint"]
    Check -->|Yes, == 1| Found["First Bad Commit Found"] --> Reset["git bisect reset"]
```

### Deep-Dive Q&A Table

| Question | Precise Technical Answer |
| :--- | :--- |
| Why does `git bisect` sometimes test *more* than $\log_2 N$ commits on non-linear histories? | In DAGs with many merge commits, Git picks the commit that best halves the *reachable* ancestor set, which can vary slightly from a pure linear midpoint. |
| Can `git fsck --lost-found` recover files that were `git add`-ed but never committed? | **Yes!** `git add` writes a **blob object** into `.git/objects/`. `git fsck --lost-found` writes unreachable blobs into `.git/lost-found/other/` so you can grep for your code! |
| When should you **NOT** use `git reset --hard`? | Never use `reset --hard` on a branch shared with teammates (use `git revert` instead), and never run it when you have uncommitted edits you haven't stashed or committed. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Shared History** | Never rewrite pushed `main` or `release/*` | Use `git revert <sha>` instead of `git reset` + force-push |
| **Force-Pushes (Feature Only)** | Never use bare `--force` | Always use `git push --force-with-lease` |
| **Pre-Rebase Safety** | Bookmark branch before complex rebases | `git branch backup/feat-x` before `git rebase -i` |
| **Regression Hunting** | Automate bisection for $> 10$ candidate commits | `git bisect run <script>` with exit `125` for build failures |
| **GC Discipline** | Never run `git gc --prune=now` during recovery | Preserve `.git/objects` until lost work is verified restored |
| **Secret Leaks** | Deleting in a later commit is not enough | Rotate secret immediately + purge with `git filter-repo` |

---

## 9. Top Mitigations for Data Loss & Recovery Failures

1. **Always Commit or `git stash -u` Before Destructive Commands:** Once bytes are in `.git/objects/` (even as a stash commit), they are protected by the reflog.
2. **Use `git push --force-with-lease` Instead of `--force`:** Refuses to overwrite the remote branch if a teammate pushed commits you haven't fetched yet.
3. **Create a Backup Tag/Branch Before Interactive Rebase:** `git branch backup/my-work` takes 1 millisecond and gives you an instant `git reset --hard backup/my-work` escape hatch.
4. **Never Share `.git/objects` Cleanup Commands Blindly:** Avoid running `git clean -fdx` without first running `git clean -nd` (dry run) to see what untracked files will be permanently deleted.
5. **Keep Commits Buildable on `main`:** Enforcing CI on every PR ensures `git bisect run` rarely hits exit `125` (unbuildable commits).
6. **Enable Server-Side Reflog / Audit Logs:** Platforms like GitHub retain push-event SHAs in the Activity / Audit API even if a local reflog is unavailable.

---

## 10. Production War Story: `INC-2025-089` — The `git reset --hard` Panic Recovery

**Step 1: Accidental `git reset --hard` Under Pressure**

```mermaid
sequenceDiagram
    actor SRE as On-Call SRE
    participant Repo as Local Git Repo

    Note over SRE: SEV-1 DB connection pool deadlock in prod
    SRE->>Repo: Commit 350-line hotfix locally (4f1a9e2)
    SRE->>Repo: Run git pull (hits merge conflict)
    SRE->>Repo: Panics & runs git reset --hard origin/main
    Note over Repo: Working tree wiped; 4f1a9e2 gone from git log
```

**Step 2: Reflog Recovery & Production Deploy**

```mermaid
sequenceDiagram
    actor SRE as On-Call SRE
    participant Repo as Local Repo & Reflog
    participant Prod as Production Cluster

    SRE->>Repo: git reflog (.git/logs/HEAD)
    Repo-->>SRE: HEAD@{1}: commit: fix(db) (4f1a9e2)
    SRE->>Repo: git reset --hard HEAD@{1}
    Note over Repo: All 350 lines restored in 1 second
    SRE->>Prod: Push & deploy hotfix -> SEV-1 resolved
```

### The Incident
During an active SEV-1 outage affecting order processing, an on-call SRE wrote and committed a 350-line deadlock fix locally (`4f1a9e2`). When syncing with `origin/main` before pushing, a merge conflict occurred. Under high stress, the SRE ran `git reset --hard origin/main`. `git log` showed the hotfix commit was gone, and the SRE feared 4 hours of work was permanently destroyed.

### The Post-Mortem Data
- **Incident ID:** `INC-2025-089`
- **Severity:** SEV-1 (Extended Order Processing Outage)
- **Mean Time to Detect (MTTD):** 2 minutes
- **Mean Time to Resolution (MTTR):** 15 minutes (4 minutes after reflog recovery)

### The Root Cause
Misconception that `git reset --hard` deletes committed objects from disk. In reality, commit `4f1a9e2` remained intact in `.git/objects/` and recorded in `.git/logs/HEAD`.

### The Fix & Hardening
1. Ran `git reflog` to locate `4f1a9e2 HEAD@{1}: commit: fix(db): resolve pool deadlock`.
2. Executed `git reset --hard HEAD@{1}` to restore all 350 lines in 1 second.
3. Added a team runbook rule: **never run `git reset --hard` during an incident without first creating `git branch backup/hotfix`**.

---

## 11. Multi-Language Production Code Tabs: Automated `git bisect run` Test Runners

````carousel
```go
package main

import (
	"fmt"
	"os"
	"os/exec"
)

// BisectRunner exits 0 (good), 1 (bad), or 125 (skip unbuildable commit).
func main() {
	build := exec.Command("go", "build", "./...")
	if err := build.Run(); err != nil {
		fmt.Println("Commit failed to build; skipping (exit 125)")
		os.Exit(125)
	}

	test := exec.Command("go", "test", "-run", "TestAuthenticationPipeline", "./...")
	test.Stdout = os.Stdout
	test.Stderr = os.Stderr
	if err := test.Run(); err != nil {
		fmt.Println("Regression detected at this commit (exit 1)")
		os.Exit(1)
	}

	fmt.Println("Commit passed regression check (exit 0)")
	os.Exit(0)
}
```
<!-- slide -->
```typescript
import { execSync } from "child_process";

function runBisectCheck(): number {
  try {
    execSync("npm run build", { stdio: "ignore" });
  } catch {
    console.error("Build failed at this commit; instructing git bisect to skip (125).");
    return 125;
  }

  try {
    execSync("npx jest tests/auth.regression.test.ts", { stdio: "inherit" });
    return 0; // Good commit
  } catch {
    return 1; // Bad commit
  }
}

process.exit(runBisectCheck());
```
<!-- slide -->
```python
#!/usr/bin/env python3
import subprocess
import sys


def bisect_check() -> int:
    """
    Exit codes for `git bisect run`:
      0   -> good commit
      1   -> bad commit
      125 -> skip (cannot build/test this commit)
    """
    build = subprocess.run(["python3", "-m", "compileall", "-q", "."], capture_output=True)
    if build.returncode != 0:
        return 125

    test = subprocess.run(["pytest", "-q", "tests/test_auth_regression.py"])
    return 0 if test.returncode == 0 else 1


if __name__ == "__main__":
    sys.exit(bisect_check())
```
<!-- slide -->
```csharp
using System;
using System.Diagnostics;

public static class BisectRunner
{
    private static int RunProcess(string file, string args)
    {
        using var proc = Process.Start(new ProcessStartInfo(file, args)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true
        })!;
        proc.WaitForExit();
        return proc.ExitCode;
    }

    public static int Main()
    {
        if (RunProcess("dotnet", "build --no-restore") != 0)
        {
            Console.WriteLine("Build failed; skipping commit (125).");
            return 125;
        }

        var testCode = RunProcess("dotnet", "test --no-build --filter AuthRegression");
        return testCode == 0 ? 0 : 1;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows (WSL2 / Ubuntu)

### Workflow 1: Accidentally Lose and Rescue a Commit via `reflog`
```bash
# 1. Initialize temporary scratch repo
mkdir -p /tmp/git-recovery-lab && cd /tmp/git-recovery-lab
git init -b main

# 2. Base commit
echo "Initial baseline" > app.txt && git add app.txt && git commit -m "init: base"

# 3. Create important commit
echo "CRITICAL PRODUCTION HOTFIX" > hotfix.txt
git add hotfix.txt && git commit -m "fix(prod): emergency patch"
git log --oneline

# 4. Simulate catastrophic disaster: reset --hard backward!
git reset --hard HEAD~1
git log --oneline    # hotfix.txt and commit are GONE from log!

# 5. Inspect Reflog to locate lost commit
git reflog

# 6. Rescue the lost commit!
git reset --hard HEAD@{1}
cat hotfix.txt       # Outputs: CRITICAL PRODUCTION HOTFIX
```

### Workflow 2: Find an Unreferenced Commit with `git fsck --lost-found`
```bash
# Create an orphaned commit on a temporary branch and delete the branch
git switch -c temp-experiment
echo "secret experiment" > exp.txt && git add exp.txt && git commit -m "feat: experiment"
git switch main
git branch -D temp-experiment

# Locate the dangling commit in .git/objects
git fsck --unreachable --no-reflogs | grep "unreachable commit"
```

### Workflow 3: Clean Up
```bash
cd ~ && rm -rf /tmp/git-recovery-lab
```

---

## 13. Common Mistakes to Avoid

1. **Running `git gc --prune=now` During a Recovery:** Immediately destroys dangling commits and blobs before you can rescue them.
2. **Thinking Deleting a Secret in a Follow-Up Commit Removes It:** The secret stays in `.git/objects/` history forever; rotate the credential and purge history with `git filter-repo`.
3. **Using `git reset --hard` on Shared Branches:** Rewrites published history and breaks teammates; use `git revert` for pushed commits.
4. **Confusing `git checkout -- .` / `git restore .` with `reset`:** Uncommitted working tree changes discarded by `git restore .` are **not** in reflog and cannot be recovered by Git.
5. **Forgetting `git bisect reset` After Finding the Bug:** Leaves your repo in a detached `HEAD` bisect state.
6. **Using Bare `git push --force` Instead of `--force-with-lease`:** Risks silently overwriting a teammate's newly pushed commits.
7. **Not Exiting `125` on Broken Builds in `git bisect run`:** Causes `git bisect` to misclassify an unbuildable commit as the functional regression.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **`git reflog`** | Local log recording every change to `HEAD` and branch tips over the last 30–90 days. |
| **Dangling Commit** | A commit object in `.git/objects/` with no branch, tag, or reflog pointing to it. |
| **`git fsck`** | Verifies object database integrity and surfaces unreachable/corrupted objects. |
| **`git bisect`** | Binary search tool isolating the exact commit that introduced a bug in $O(\log_2 N)$ steps. |
| **Exit Code `125`** | Special `git bisect run` return code instructing Git to skip an untestable commit. |
| **`git reset --soft`** | Moves `HEAD` backward while keeping changes staged in the index. |
| **`git reset --mixed`** | Default reset; moves `HEAD` backward and unstages changes, keeping disk files intact. |
| **`git reset --hard`** | Moves `HEAD` backward and overwrites both index and working directory files. |
| **`--force-with-lease`** | Safe force-push that aborts if the remote branch advanced unexpectedly. |
| **`git-filter-repo`** | Modern, fast tool for permanently purging sensitive files or blobs from Git history. |

---

## 15. System Design & Git Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: The Leaked Secret Illusion [BASIC]</strong></summary>

**Scenario:** A developer commits an AWS secret key, realizes the mistake, and creates a second commit deleting the key, then pushes to `main`. Why is the repo still compromised?

**Answer:** Git stores an immutable DAG of every historical snapshot. Even though `HEAD` no longer contains the key, anyone who clones the repo can run `git log -p` to read the plaintext key from the earlier commit. You must **immediately rotate the AWS key** and purge the blob using `git filter-repo`.
</details>

<details>
<summary><strong>Q2: What Can the Reflog NOT Recover? [BASIC]</strong></summary>

**Scenario:** An engineer edits 500 lines without running `git add` or `git commit`, then runs `git restore .`. Can `git reflog` recover the work?

**Answer:** **No.** Reflog only tracks commits and reference movements. Uncommitted working directory modifications discarded with `git restore .` were never written to `.git/objects/` and are permanently lost (unless your IDE's local history saved a copy).
</details>

<details>
<summary><strong>Q3: Safely Undoing a Local Commit Without Losing Edits [BASIC]</strong></summary>

**Answer:** Run `git reset --soft HEAD~1`. It moves `HEAD` back one commit while keeping all changes staged in the index and untouched on disk.
</details>

<details>
<summary><strong>Q4: Why Does `git bisect` Scale So Well? [BASIC]</strong></summary>

**Answer:** It uses binary search ($O(\log_2 N)$). Searching 1,000 commits takes at most 10 steps; searching 1,000,000 commits takes at most 20 steps.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Recovering a Force-Pushed Release Branch [SCENARIO]</strong></summary>

**Scenario:** A teammate force-pushed an old branch over `origin/release/v2.4`, wiping 8 commits. How do you recover it?

**Answer:** Locate the pre-overwrite commit SHA from a machine that fetched `release/v2.4` earlier (`git reflog show origin/release/v2.4`), or from GitHub's Push Events API. Check out that SHA (`git switch -c release/v2.4 <sha>`) and restore the remote with `git push --force-with-lease origin release/v2.4`.
</details>

<details>
<summary><strong>Q6: Automated Bisection Hits Unbuildable Commits [SCENARIO]</strong></summary>

**Scenario:** Your `git bisect run` script fails because a few historical commits don't compile, causing `bisect` to blame the wrong commit. How do you fix it?

**Answer:** Update your script to run the build step first and **exit with code `125`** if compilation fails. Git treats `125` as "skip this commit" and tests an adjacent commit instead.
</details>

<details>
<summary><strong>Q7: Moving an Accidental Commit from `main` to a Feature Branch [SCENARIO]</strong></summary>

**Answer:**
1. `git branch feat/my-fix` (bookmarks the commit on a new branch)
2. `git reset --hard HEAD~1` (rewinds `main` back to clean state)
3. `git switch feat/my-fix` (continues work safely on the feature branch)
</details>

<details>
<summary><strong>Q8: Recovering a `git add`-ed File After `git reset --hard` [SCENARIO]</strong></summary>

**Scenario:** You ran `git add new_module.py`, never ran `git commit`, and then accidentally ran `git reset --hard`. Is `new_module.py` recoverable?

**Answer:** **Yes!** `git add` wrote the file contents as a blob into `.git/objects/`. Run `git fsck --lost-found` and inspect `.git/lost-found/other/` to recover the exact file contents.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why `git revert` on a Merged Branch Prevents Future Re-Merging [TRICKY]</strong></summary>

**Scenario:** You merge `feat/payments` into `main`, discover a bug, and run `git revert -m 1 <merge_sha>`. Later you fix the bug on `feat/payments` and merge it into `main` again—only to find all original `feat/payments` files are missing! Why?

**Answer:** Git's 3-way merge sees that `feat/payments`'s original commits are already ancestors of `main`, while the `revert` commit on `main` explicitly deleted them after the merge-base. To re-introduce the feature, you must **revert the revert commit** (`git revert <revert_sha>`) before merging new fixes.
</details>

<details>
<summary><strong>Q10: Reflog Locality Across Clones [TRICKY]</strong></summary>

**Answer:** Reflogs are strictly local to `.git/logs/` on each machine and are **never** transferred during `git push` or `git fetch`. If a commit was never pushed and the laptop disk fails, no teammate's reflog can recover it.
</details>

<details>
<summary><strong>Q11: Time-Based Reflog Syntax (`HEAD@{2.hours.ago}`) [TRICKY]</strong></summary>

**Answer:** Git reflog supports human-readable timestamps such as `git show main@{yesterday}` or `git reset --hard HEAD@{"2 hours ago"}`, which is invaluable when you don't know the exact `HEAD@{n}` index.
</details>

<details>
<summary><strong>Q12: Recovering from a Botched Interactive Rebase [TRICKY]</strong></summary>

**Answer:** Every `git rebase` records `ORIG_HEAD` and a reflog entry (`rebase (start): checkout ...`) right before rewriting commits. Running `git reset --hard ORIG_HEAD` (immediately) or `git reset --hard HEAD@{n}` (to the entry before `rebase (start)`) instantaneously restores the pre-rebase branch.
</details>

---

> [!cheatsheet] Git Troubleshooting & Recovery — Master Cheat Sheet
> ### 1. Reset Modes (`HEAD~1`)
> - `git reset --soft HEAD~1` — Move `HEAD` back; keep changes **staged** in `.git/index`
> - `git reset --mixed HEAD~1` — Default; move `HEAD` back and **unstage** changes (disk untouched)
> - `git reset --hard HEAD~1` — Move `HEAD` back and **wipe** staging + working directory (destructive to uncommitted edits)
>
> ### 2. Recovery & Automated Bisect Playbooks
> - `git reflog` / `git reset --hard HEAD@{n}` — Recover lost commits after `reset --hard` or botched rebase
> - `git branch feat && git reset --hard HEAD~1` — Move an accidental commit off `main` onto a new branch
> - `git fsck --lost-found` — Recover dangling blobs staged with `git add` before `reset --hard`
> - `git revert <sha>` (or `git revert -m 1 <merge_sha>`) — Safely undo pushed commits on shared branches
> - `git bisect start HEAD <good_sha>` + `git bisect run <script>` — Automated binary search (`0`=good, `1`=bad, `125`=skip)
>
> ### 3. Incident Safety Checklist
> - [ ] Never run `git gc --prune=now` while recovering lost commits or dangling blobs
> - [ ] Exit `git bisect` with `git bisect reset` when finished so `HEAD` does not remain detached
> - [ ] Rotate leaked credentials immediately before running `git filter-repo`
> - [ ] Revert the revert commit (`git revert <revert_sha>`) before re-merging a previously reverted feature branch

---

## Interview questions

> [!interview]
> **What can `git reflog` recover, and what is permanently outside its reach?**  
> `git reflog` records every local `HEAD` and branch pointer movement in `.git/logs/` for 30–90 days, allowing recovery from `git reset --hard`, deleted branches, and botched rebases. However, it cannot recover **uncommitted** working-directory edits discarded before `git add`/`git commit`, nor can it recover unpushed commits from another developer's machine (reflogs are strictly local).

> [!interview]
> **During `git bisect run`, several historical commits fail to compile and threaten to misidentify the culprit. How do you handle them?**  
> Make the bisect script run the build step first and **exit with code `125`** if compilation fails. Git treats exit code `125` as "skip this commit" and tests an adjacent commit instead.

> [!interview]
> **You staged a brand-new file with `git add`, never committed it, and then ran `git reset --hard HEAD`. How do you get it back?**  
> `git add` immediately wrote the file's contents as a blob object into `.git/objects/`. Run `git fsck --lost-found`, inspect the dangling blobs in `.git/lost-found/other/` (or with `git cat-file -p <hash>`), and redirect the matching blob back to the file path.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Git Troubleshooting & Recovery Quiz](/practice/quiz/learn-git-07-troubleshooting-recovery/).

<details>
<summary><strong>1. Which <code>git reset</code> mode rewinds <code>HEAD</code> by one commit while keeping all changes staged in <code>.git/index</code>?</strong></summary>

`git reset --soft HEAD~1`.
</details>

<details>
<summary><strong>2. Why must you NEVER run <code>git gc --prune=now</code> while trying to rescue a lost commit?</strong></summary>

It immediately deletes unreachable/dangling objects from `.git/objects/`, permanently destroying orphaned commits and staged blobs before `reflog` or `fsck` can rescue them.
</details>

<details>
<summary><strong>3. What special exit code should a <code>git bisect run</code> script return when a historical commit fails to compile?</strong></summary>

Exit code **`125`**, which tells `git bisect` to skip that commit without marking it good or bad.
</details>

<details>
<summary><strong>4. How many steps does <code>git bisect</code> need at most to isolate a regression across 512 commits?</strong></summary>

$\lceil \log_2(513) \rceil = 10$ steps (or 9 splits for 512 intervals).
</details>

<details>
<summary><strong>5. Are <code>git reflog</code> entries shared with teammates when you run <code>git push</code>?</strong></summary>

No—reflogs are strictly local to `.git/logs/` on each machine and are never transferred over `git push` or `git fetch`.
</details>

<details>
<summary><strong>6. How do you move an accidental commit off <code>main</code> onto a new feature branch locally?</strong></summary>

Run `git branch feat/my-fix` to bookmark the commit, `git reset --hard HEAD~1` to rewind `main`, and `git switch feat/my-fix`.
</details>

---

## Summary

- **Immutable safety net:** Committed work (and `git add`-ed blobs) stays in `.git/objects/` for 30–90 days; rescue via `git reflog`, `ORIG_HEAD`, and `git fsck --lost-found`.
- **Reset precision:** Use `--soft` to re-craft commits, `--mixed` to unstage while keeping disk edits, and `--hard` only when discarding edits intentionally.
- **Automated bisection:** `git bisect run` finds regressions in $O(\log_2 N)$ steps using `0` (good), `1` (bad), and `125` (skip unbuildable).
- **Safe trunk undo:** Never force-push `main`; use `git revert` (and remember to revert the revert before re-merging a previously reverted branch).
- **Next:** Move to [08 · Capstone Project: Realistic Collaboration History](../08-capstone-project/README.md) to synthesize the entire Git curriculum in a multi-engineer simulation.

---

## Further Reading & Sources

- **Git Reference — `git-reflog(1)`, `git-bisect(1)`, `git-fsck(1)`:** [git-scm.com/docs](https://git-scm.com/docs)
- **GitHub Docs — Removing Sensitive Data from a Repository (`git-filter-repo`):** [docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- **Pro Git (2nd Edition) — Scott Chacon & Ben Straub:** Chapter 10.7 (Git Internals — Maintenance and Data Recovery)

---

## Next Step

Now that you have mastered Git troubleshooting, reflogs, and disaster recovery, proceed to **[08 · Capstone Project: Realistic Collaboration History](../08-capstone-project/README.md)** to synthesize the entire Git curriculum in a multi-week simulation.
