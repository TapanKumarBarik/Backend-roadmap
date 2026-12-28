# Module 02: Branching and Merging

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 3 of 9** · Prerequisites: Module 00 (Git Object Model), Module 01 (Basic Local Workflow)

> [!sixty]
> 1. **Fast-forward vs. 3-way merge depends on DAG divergence.** If `main` has no new commits, Git slides the pointer forward; if diverged, Git computes a 3-way diff from `git merge-base`.
> 2. **Merge conflicts are 3-stage index states, not errors.** `.git/index` holds Stage 1 (common ancestor), Stage 2 (`ours`), and Stage 3 (`theirs`) until `git add <file>` resolves them.
> 3. **Enable `merge.conflictstyle zdiff3`.** Seeing the common ancestor (`|||||||`) between `ours` and `theirs` prevents blind conflict resolutions that erase security checks.
> 4. **Use `--no-ff` for feature boundaries and `-m 1` to revert them.** A 2-parent merge commit lets you undo an entire feature PR cleanly with `git revert -m 1 <sha>`.
> 5. **Backport hotfixes with `git cherry-pick -x`.** `-x` records the original commit SHA so release branches retain auditability.

## Roadmap

Rushing through a merge conflict with "Accept Incoming" or reverting a merge commit without understanding parent pointers is a classic cause of silent security regressions in production. Understanding `merge-base`, index stages, and merge strategies makes branch integration deterministic.

After this lecture you will be able to:
- Distinguish fast-forward merges, `--no-ff` merge commits, squash merges, and `cherry-pick -x`.
- Diagnose and resolve 3-way merge conflicts using `zdiff3` and index stages (`:1:`, `:2:`, `:3:`).
- Revert a merged feature PR safely using `git revert -m 1 <merge-sha>` and abort botched merges with `git merge --abort`.
- Enforce branch hygiene by auditing merged branches (`git branch --merged`) and unmerged conflict states (`UU`).

> [!key]
> A 3-way merge integrates two diverged branches by comparing **common ancestor (`merge-base`), `ours`, and `theirs`**—never resolve a conflict without understanding what changed relative to the base.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Branch Merging:** A merge conflict is not an error; it is Git politely notifying you that two human beings modified the exact same lines of code concurrently and refusing to guess which intention is correct. When resolving conflicts, never blindly accept "ours" or "theirs"; understand the architectural intent of **both** branches, run your automated test suite *before* finalizing the commit, and remember that `git merge --abort` is your emergency reset button.

---

## 1. Architectural Mental Model: Fast-Forward vs. 3-Way Merge

In Git's DAG, a branch is merely a movable pointer to a commit. How Git integrates two branches depends entirely on whether their history has diverged:

**Part 1: Fast-Forward Merge (No Divergence)**

```mermaid
flowchart LR
    FF_C1["Commit A"] --> FF_C2["Commit B<br/>(main)"] --> FF_C3["Commit C<br/>(feature)"]
```

**Part 2: Three-Way Merge (Diverged History)**

```mermaid
flowchart TD
    Base["Merge Base<br/>(Commit B)"] --> MainHead["Commit M (main)<br/>touched file1"]
    Base --> FeatHead["Commit F (feature)<br/>touched file2"]
    MainHead --> MergeCommit["Merge Commit<br/>(2 Parents: M + F)"]
    FeatHead --> MergeCommit

    classDef merge fill:#e3f2fd,stroke:#1565c0,stroke-width:2px;
    class MergeCommit merge;
```

### The Three-Way Merge Logic
When histories diverge, Git computes a diff using **three points in the DAG**:
1. **The Merge Base (Common Ancestor):** Found via `git merge-base main feature`—the latest commit shared by both branches.
2. **Ours (`HEAD` / Target Branch):** Your current active branch (`main`).
3. **Theirs (Source Branch):** The branch you are merging in (`feature`).

If `feature` modified a line that `main` left untouched relative to the Merge Base, Git applies the change cleanly with zero conflict. Git only pauses for conflict resolution if **both branches modified the exact same lines (or adjacent lines) differently**.

> [!model]
> Think of a 3-way merge as **two editors comparing notes against the original draft (`merge-base`)**: if only one editor changed a paragraph, Git accepts the change automatically; if both rewrote the same paragraph differently, Git pauses and asks you to combine them.

> [!pitfall]
> **Blindly clicking "Accept Incoming" or "Accept Current" in an IDE.** Resolving a conflict without checking the common ancestor (`zdiff3`) frequently deletes security checks or bugfixes introduced on the other branch, and skipping tests before `git merge --continue` ships broken code straight to `main`.

---

## 2. Taxonomic Reference: Merge Strategies Compared

| Strategy | Command | Preserves Commit History? | Creates New Commit? | Production Engineering Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Fast-Forward** | `git merge feature` | Yes | **No** (Advances pointer) | Local branches that are direct descendants of `main`. |
| **No-Fast-Forward** | `git merge --no-ff feature` | Yes | **Yes** (Explicit 2-parent commit) | Feature releases on `main`; documents feature boundary and enables single-command `git revert -m 1`. |
| **Squash Merge** | `git merge --squash feature` | Compresses commits into 1 | No (Leaves staged) | Merging messy PRs (15 "wip" commits compressed into 1 clean commit). |
| **Rebase Merge** | `git rebase main` | Rewrites commit hashes | Re-creates commits on top | Keeping a feature branch fresh with `main` without merge bubbles. |
| **Cherry-Pick** | `git cherry-pick -x <sha>` | Copies single commit diff | **Yes** (New SHA-1) | Backporting a production hotfix from `main` to `release/v2.4`. |

---

## 3. Anatomy of a Merge Conflict & Index Stages

When a conflict occurs, Git writes conflict demarcation markers into the working directory file. Enabling `zdiff3` (or `diff3`) is a massive productivity upgrade because it **also shows the Common Ancestor (`|||||||`)**:

```bash
git config --global merge.conflictstyle zdiff3
```

```text
<<<<<<< HEAD (Ours: main)
func VerifyToken(token string) bool {
    return jwt.ValidateWithSignature(token, secretKey)
}
||||||| merged common ancestors
func VerifyToken(token string) bool {
    return jwt.Parse(token) != nil
}
======= (Theirs: feature-auth)
func VerifyToken(token string) bool {
    return jwt.ValidateWithExpiration(token, 3600)
}
>>>>>>> feature-auth
```

### Under the Hood: The 4 Index Stages
During a conflict, `.git/index` temporarily holds up to three versions of the conflicted file:
* **Stage 1 (`:1:<file>`):** Common Ancestor (`merge-base`)
* **Stage 2 (`:2:<file>`):** Ours (`HEAD`)
* **Stage 3 (`:3:<file>`):** Theirs (`MERGE_HEAD`)

You can inspect any stage directly without scrolling through markers: `git show :1:auth.go`. Running `git add <file>` collapses stages 1–3 into Stage 0 (resolved).

---

## 4. Real-World Production Examples

### Example 1: Untangling a 3-Way Conflict Between Payment & Auth Teams
**Scenario:** The Auth team refactored `MiddlewareConfig` in `config.go` to add `JWKSUrl string`. Simultaneously, the Payment team added `StripeWebhookSecret string` to the exact same struct on their branch. When Payment merges `main`, `config.go` conflicts.
**Resolution Workflow:**
```bash
# 1. See exactly which files are in conflict
git status -s                    # UU config.go

# 2. Inspect what the common ancestor had vs. Auth (theirs) vs. Payment (ours)
git diff --ours config.go
git diff --theirs config.go

# 3. Edit config.go to keep BOTH fields, remove all <<<<<<< / ======= / >>>>>>> markers
# 4. Stage, run tests, and complete the merge
git add config.go
go test ./...
git merge --continue             # Or: git commit
```

### Example 2: Production Hotfix & Backporting to CI/CD Release Branches
**Scenario:** Production runs on `release/v2.4`, while active development happens on `main`. A critical memory leak fix (`a94f1c2`) is merged to `main` and must be shipped to `release/v2.4` immediately without pulling in unfinished `v2.5` features.
```bash
git switch release/v2.4
git pull --rebase origin release/v2.4

# Backport ONLY the specific hotfix commit; -x appends "(cherry picked from commit a94f1c2)"
git cherry-pick -x a94f1c2

# Run smoke tests and push release branch to trigger hotfix CD pipeline
pytest tests/smoke/
git push origin release/v2.4
```

### Example 3: Reverting a Merged Feature PR on `main`
**Scenario:** A 6-commit feature branch was merged into `main` using `git merge --no-ff` (producing merge commit `9d3e4a1`). Twenty minutes later, latency spikes on checkout.
**Why plain `git revert 9d3e4a1` fails:** A merge commit has **two** parents! Git doesn't know whether you want to revert back to `main` (`parent 1`) or back to the feature branch (`parent 2`).
```bash
# -m 1 tells Git: keep parent 1 (main) as the mainline, undo parent 2 (the feature)
git revert -m 1 9d3e4a1
git push origin main
```

---

## 5. Production War Story (`INC-2024-1012`): The Blind Conflict Resolution Auth Bypass

**Step 1: Concurrent Edits & Blind Conflict Resolution**

```mermaid
sequenceDiagram
    actor Dev as Feature Developer
    participant Main as Branch: main
    participant Feat as Branch: feature

    Note over Main: Security adds: if (!verifySignature(jwt)) return 401
    Note over Feat: Dev adds: cacheTokenInMemory(jwt)
    Dev->>Main: git merge feature
    Note over Dev: Conflict in auth_middleware.go
    Dev->>Feat: Clicks "Accept Incoming (Theirs)" to rush deploy
    Note over Dev: Incoming change erases verifySignature()
```

**Step 2: Commit & Production Auth Bypass**

```mermaid
sequenceDiagram
    actor Dev as Feature Developer
    participant Main as Branch: main
    participant Prod as Production API Gateway

    Dev->>Main: git commit -m "Merge branch feature"
    Dev->>Prod: Deploy to Production
    Note over Prod: All endpoints unauthenticated (any string -> 200)
    Note over Dev: Emergency SEV-1: Complete session breach
```

### The Incident
During a Friday release, two teams modified `auth_middleware.go` concurrently. Branch A added mandatory JWT signature verification; Branch B added in-memory token caching. When merging Branch B into `main`, a conflict occurred. Rushing to hit the deploy window, the engineer clicked **"Accept Incoming Changes"** in their IDE, silently deleting `verifySignature()`.

### The Post-Mortem Data
* **Incident ID:** `INC-2024-1012` (SEV-1 Critical Authentication Bypass)
* **Mean Time to Detect (MTTD):** 20 minutes (automated security canary failed)
* **Mean Time to Resolution (MTTR):** 45 minutes (`git revert -m 1` + emergency redeploy)

### The Root Cause
The engineer treated conflict resolution as a mechanical click rather than a code change, and skipped running security integration tests locally after resolving the conflict.

### The Fix & Hardening
1. **Require `zdiff3` + Peer Review on Conflict Commits:** Never resolve conflicts in auth/payment files solo without inspecting the diff (`git diff --staged`).
2. **Mandatory Test Gate Before `git merge --continue`:**
   ```bash
   git add auth_middleware.go
   go test ./... && git merge --continue
   ```
3. **Emergency Abort:** When unsure during a merge, run `git merge --abort` to return to the exact pre-merge state.

---

## 6. Multi-Language Production Code: Branch Hygiene & Conflict Auditing

Enterprise teams accumulate hundreds of stale merged branches and need CI/tooling checks to detect unresolved conflict markers (`UU`).

````carousel
```go
package main

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"strings"
	"time"
)

// ListMergedBranches returns local branches safely merged into baseBranch.
func ListMergedBranches(ctx context.Context, baseBranch string) ([]string, error) {
	cmd := exec.CommandContext(ctx, "git", "branch", "--merged", baseBranch)
	var stdout bytes.Buffer
	cmd.Stdout = &stdout
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("failed to query merged branches: %w", err)
	}

	var merged []string
	for _, line := range strings.Split(stdout.String(), "\n") {
		branch := strings.TrimSpace(line)
		if branch == "" || strings.HasPrefix(branch, "*") || branch == "main" || branch == "master" {
			continue
		}
		merged = append(merged, branch)
	}
	return merged, nil
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	branches, err := ListMergedBranches(ctx, "main")
	if err != nil {
		fmt.Printf("Error: %v\n", err)
		return
	}
	fmt.Printf("Found %d merged branches eligible for deletion:\n", len(branches))
	for _, b := range branches {
		fmt.Printf("  git branch -d %s\n", b)
	}
}
```
<!-- slide -->
```typescript
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Checks if the repository has active unresolved merge conflicts (UU).
 */
export async function isMergeInProgress(): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync('git', ['status', '--porcelain']);
    return stdout.split('\n').some((line) => line.startsWith('UU '));
  } catch {
    return false;
  }
}

isMergeInProgress().then((inConflict) => {
  if (inConflict) {
    console.warn('WARNING: Active merge conflicts detected. Run git merge --abort or resolve.');
    process.exit(1);
  }
  console.log('OK: Zero unmerged conflict states found.');
});
```
<!-- slide -->
```python
import subprocess
import sys

def audit_git_conflicts() -> bool:
    """Scans working tree for unresolved merge conflict files."""
    res = subprocess.run(
        ["git", "diff", "--name-only", "--diff-filter=U"],
        capture_output=True, text=True, check=True
    )
    conflicted = res.stdout.strip().splitlines()
    if conflicted:
        print("Merge conflicts detected in:")
        for f in conflicted:
            print(f"  - {f}")
        return False
    print("OK: Zero unresolved merge conflicts.")
    return True

if __name__ == "__main__":
    if not audit_git_conflicts():
        sys.exit(1)
```
<!-- slide -->
```csharp
using System;
using System.Diagnostics;

public static class ConflictAuditor
{
    public static int Main()
    {
        var psi = new ProcessStartInfo("git", "diff --name-only --diff-filter=U")
        {
            RedirectStandardOutput = true,
            UseShellExecute = false
        };
        using var proc = Process.Start(psi)!;
        string conflicted = proc.StandardOutput.ReadToEnd().Trim();
        proc.WaitForExit();

        if (!string.IsNullOrEmpty(conflicted))
        {
            Console.Error.WriteLine($"Unresolved merge conflicts:\n{conflicted}");
            return 1;
        }
        Console.WriteLine("OK: Zero unresolved merge conflicts.");
        return 0;
    }
}
```
````

---

## 7. Practical Hands-On Verification CLI Workflows (WSL2 / Ubuntu)

### Workflow 1: Fast-Forward Merge Simulation
```bash
mkdir -p /tmp/git-branch-lab && cd /tmp/git-branch-lab
git init -b main
echo "API v1.0" > api.txt && git add api.txt && git commit -m "init: base api"

# Create feature branch and add commit
git switch -c feature-metrics
echo "METRICS=enabled" >> api.txt
git commit -am "feat: add metrics"

# Fast-forward main
git switch main
git merge feature-metrics
git log --oneline
```

### Workflow 2: Manufacture, Inspect, and Abort a 3-Way Conflict
```bash
# Diverge main
echo "PORT=8080" >> api.txt
git commit -am "fix: set port 8080 on main"

# Diverge feature-metrics on the same line
git switch feature-metrics
echo "PORT=9090" >> api.txt
git commit -am "fix: set port 9090 on feature"

# Trigger conflict
git switch main
git merge feature-metrics || echo "Conflict triggered as expected!"
git status -s                    # Shows: UU api.txt

# Safely abort and return to pristine state
git merge --abort
git status -s                    # Clean!
```

### Workflow 3: `--no-ff` Merge + Revert & Clean Up
```bash
# Merge with --no-ff after resolving, or test --no-ff on a clean branch
git switch -c feature-health
echo "HEALTH=/healthz" > health.txt && git add health.txt && git commit -m "feat: healthz"
git switch main
git merge --no-ff feature-health -m "merge: feature-health"
git log --oneline --graph -n 4

# Revert the entire merge commit cleanly using -m 1
git revert -m 1 --no-edit HEAD

# Clean up
cd ~ && rm -rf /tmp/git-branch-lab
```

---

## 8. Common Mistakes to Avoid

1. **Blindly clicking "Accept Current" or "Accept Incoming" in an IDE:** Always inspect both sides (and the common ancestor via `zdiff3`) before deciding.
2. **Deleting conflict markers without running `git add <file>`:** Git keeps the file in unmerged state (`UU`) until you explicitly stage the resolution.
3. **Using `git branch -D` before verifying merge status:** Use lowercase `git branch -d` first so Git protects you from deleting unmerged commits.
4. **Running `git revert <merge-sha>` without `-m 1`:** Git will fail because a merge commit has two parents.
5. **Cherry-picking without `-x`:** Without `-x`, you lose traceability back to the original commit SHA on `main`.
6. **Leaving long-lived feature branches un-synced for weeks:** Merge or rebase from `main` daily to keep conflicts small and local.
7. **Forgetting `git merge --abort` exists:** Never try to manually undo a botched conflict resolution with `rm`—abort cleanly and restart.

---

## 9. Operational Validation Checkpoint

### Basic Conceptual Questions

<details>
<summary><strong>Q1 [BASIC]: Fast-Forward vs. `--no-ff` Merge Commits</strong></summary>

**Scenario:** A team enforces `--no-ff` for all PRs merged into `main`, even when fast-forward is possible. Why?

**Answer:** Fast-forwarding blends all feature commits into a flat line, losing the boundary of which commits belonged to the PR. `--no-ff` creates an explicit 2-parent merge commit so `git log --first-parent` shows one entry per feature and the entire PR can be reverted in one command: `git revert -m 1 <merge_hash>`.
</details>

<details>
<summary><strong>Q2 [BASIC]: Safe Branch Deletion (`-d` vs `-D`)</strong></summary>

**Answer:** Lowercase `-d` checks whether the branch tip is already an ancestor of `HEAD` (fully merged) and refuses if unmerged work would be orphaned. Uppercase `-D` (`--delete --force`) deletes the 41-byte ref file unconditionally.
</details>

<details>
<summary><strong>Q3 [BASIC]: Why `git add` Marks Conflicts as Resolved</strong></summary>

**Answer:** During a conflict, `.git/index` stores Stage 1 (ancestor), Stage 2 (ours), and Stage 3 (theirs). Editing the file on disk does not clear those stages. Running `git add <file>` hashes the resolved file and collapses stages 1–3 into a single resolved Stage 0 entry.
</details>

<details>
<summary><strong>Q4 [BASIC]: What Is `git merge-base`?</strong></summary>

**Answer:** `git merge-base A B` finds the best (most recent) common ancestor commit shared by branches `A` and `B`. Git uses this commit as the base for every 3-way merge.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5 [SCENARIO]: Reverting a Merged Feature PR Without Breaking `main`</strong></summary>

**Scenario:** PR #412 was merged into `main` via `--no-ff` (`f8a12c3`) and broke production. How do you revert it?

**Answer:** Run `git revert -m 1 f8a12c3` (`-m 1` selects `main` as the kept mainline parent and reverses all changes introduced by the feature branch parent).
</details>

<details>
<summary><strong>Q6 [SCENARIO]: Backporting a Security Fix to a Production Release Branch</strong></summary>

**Scenario:** A fix was committed on `main` (`c4d9e12`), which also has 40 unreleased feature commits. You need *only* `c4d9e12` on `release/v3.1`. What do you run?

**Answer:** `git switch release/v3.1 && git cherry-pick -x c4d9e12`. This applies only the diff of `c4d9e12` onto `release/v3.1` and records the source SHA in the commit message.
</details>

<details>
<summary><strong>Q7 [SCENARIO]: Diagnosing a Complex Conflict Using `zdiff3` and Index Stages</strong></summary>

**Scenario:** A 60-line function conflicted and you can't tell whether a line was *deleted* by `main` or *added* by `feature`. How do you check?

**Answer:** Enable `git config --global merge.conflictstyle zdiff3` (or run `git show :1:<file>` to view the common ancestor, `:2:<file>` for ours, and `:3:<file>` for theirs).
</details>

<details>
<summary><strong>Q8 [SCENARIO]: Choosing Between Squash Merge and `--no-ff` Merge</strong></summary>

**Answer:** Use **Squash Merge** when a PR has noisy WIP commits (`"fix lint"`, `"typo"`) and you want 1 clean commit on `main`. Use **`--no-ff`** when individual commits in the PR are already atomic, well-tested, and valuable to preserve for `git bisect`.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9 [TRICKY]: Why Re-Merging a Previously Reverted Feature Branch Appears to "Lose" Code</strong></summary>

**Scenario:** You merged `feature` into `main`, reverted the merge commit (`git revert -m 1`), fixed a bug on `feature`, and merged `feature` into `main` again—only to find all original `feature` changes are missing! Why?

**Answer:** Git's 3-way merge looks at the **merge-base** (which is still the original tip of `feature`), not at the revert commit. Because `main` already contains the revert commit undoing those changes, `main` wins in the 3-way merge! **Fix:** Revert the revert commit first (`git revert <revert_sha>`), or rebase `feature` onto `main` so its commits get new hashes.
</details>

<details>
<summary><strong>Q10 [TRICKY]: What Does `git checkout --ours` vs `--theirs` Mean During a Rebase vs. a Merge?</strong></summary>

**Answer:** During a **`git merge`**, `--ours` is your current branch (`main`) and `--theirs` is the incoming branch (`feature`). During a **`git rebase`**, Git resets `HEAD` to the target base (`main`) and replays *your* commits—so `--ours` is actually `main` and `--theirs` is *your* feature commit!
</details>

<details>
<summary><strong>Q11 [TRICKY]: What Is `git rerere` (Reuse Recorded Resolution)?</strong></summary>

**Answer:** When enabled (`git config --global rerere.enabled true`), Git caches how you resolved a conflict hunk. If you encounter the exact same conflict again (e.g., during a long-lived feature rebase or repeated integration merges), Git automatically applies your previous resolution.
</details>

<details>
<summary><strong>Q12 [TRICKY]: Why `git switch` Replaced `git checkout` in Modern Git</strong></summary>

**Answer:** `git checkout` was overloaded to both switch branches *and* overwrite files on disk (a dangerous ambiguity). Git 2.23+ split it into `git switch` (strictly branches) and `git restore` (strictly working tree/index files).
</details>

---

> [!cheatsheet] Branching & Merging — Master Cheat Sheet
> ### 1. Branch Lifecycle
> - `git switch -c <name>` — Create and switch to a new branch ($O(1)$ pointer write)
> - `git branch -d <name>` / `git branch -D <name>` — Safe delete (checks merge status) vs. force delete
> - `git branch --merged main` — List local branches already integrated into `main`
>
> ### 2. Merge Strategies & Backports
> - `git merge <branch>` — Fast-forward if linear, otherwise 3-way merge
> - `git merge --no-ff <branch>` — Force an explicit 2-parent merge commit to preserve PR boundaries
> - `git merge --squash <branch>` — Combine branch changes into the Index as one commit
> - `git cherry-pick -x <sha>` — Backport a single commit to a release branch with source SHA attribution
> - `git revert -m 1 <merge-sha>` — Safely undo a 2-parent merge commit on `main`
>
> ### 3. Conflict Toolkit & Checklist
> - [ ] Enable `git config --global merge.conflictstyle zdiff3` to view the common ancestor (`|||||||`)
> - [ ] Inspect conflicted stages directly with `git show :1:<file>` (base), `:2:<file>` (ours), `:3:<file>` (theirs)
> - [ ] Stage resolved files (`git add <file>`) and run the test suite before `git merge --continue`
> - [ ] Use `git merge --abort` immediately if a conflict resolution goes wrong

---

## Interview questions

> [!interview]
> **Why does `git revert <merge-sha>` fail without `-m 1`, and what does `-m 1` mean?**  
> A merge commit has two parents (the target mainline and the merged feature branch), so Git cannot guess which parent represents the "before" state to keep. Passing `-m 1` designates parent 1 (`main`) as the mainline and creates a new commit that reverses the diff introduced by parent 2 (`feature`).

> [!interview]
> **Why can re-merging a previously reverted feature branch appear to "lose" its original code?**  
> A 3-way merge compares against the `merge-base`, which is still the tip of the original `feature` branch. Because `main` already contains the revert commit undoing those commits, `main` wins in the 3-way diff. To re-introduce the feature, revert the revert commit (`git revert <revert-sha>`) or rebase `feature` onto `main` so its commits get new hashes.

> [!interview]
> **What is the difference between `--ours` and `--theirs` during a `git merge` versus a `git rebase`?**  
> During `git merge`, `--ours` is your current branch (`main`) and `--theirs` is the incoming branch (`feature`). During `git rebase`, Git checks out the target base (`main`) first and replays your commits on top, so `--ours` is `main` and `--theirs` is your feature commit.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Branching and Merging Quiz](/practice/quiz/learn-git-02-branching-and-merging/).

<details>
<summary><strong>1. Which three commits does Git compare during a 3-way merge?</strong></summary>

The common ancestor (`git merge-base`), `ours` (`HEAD`), and `theirs` (`MERGE_HEAD`).
</details>

<details>
<summary><strong>2. What does <code>git config --global merge.conflictstyle zdiff3</code> add to conflict markers?</strong></summary>

It adds the `|||||||` section showing the original common ancestor (`merge-base`) between `<<<<<<<` (ours) and `>>>>>>>` (theirs).
</details>

<details>
<summary><strong>3. What do index stages <code>:1:</code>, <code>:2:</code>, and <code>:3:</code> represent during a merge conflict?</strong></summary>

Stage 1 is the common ancestor, Stage 2 is `ours` (`HEAD`), and Stage 3 is `theirs` (`MERGE_HEAD`).
</details>

<details>
<summary><strong>4. Why do teams use <code>git merge --no-ff</code> even when a fast-forward merge is possible?</strong></summary>

To create an explicit 2-parent merge commit that documents the PR boundary in `git log --first-parent` and enables single-command `git revert -m 1`.
</details>

<details>
<summary><strong>5. How do you safely abort an in-progress merge that has gone wrong?</strong></summary>

Run `git merge --abort` to restore the working tree and index to their exact pre-merge state.
</details>

<details>
<summary><strong>6. Why did Git 2.23 introduce <code>git switch</code> and <code>git restore</code> to replace <code>git checkout</code>?</strong></summary>

`git checkout` was overloaded to both switch branches and overwrite working-tree files; splitting it into `git switch` (branches) and `git restore` (files) eliminates accidental data loss.
</details>

---

## Summary

- **Fast-forward vs. 3-way merge:** Linear branches advance via fast-forward; diverged branches merge via `merge-base`, `ours`, and `theirs`.
- **Conflict resolution:** Enable `zdiff3`, inspect `:1:`/`:2:`/`:3:` if needed, resolve intent carefully, run tests, and stage with `git add` before `git merge --continue`.
- **Strategic merges & reverts:** Use `--no-ff` to preserve PR boundaries, `cherry-pick -x` for release hotfixes, and `git revert -m 1` to undo merge commits.
- **Safe branch hygiene:** Prefer `git branch -d` over `-D`, audit merged branches with `git branch --merged`, and use `git merge --abort` as your reset button.
- **Next:** Move to [03 · Rebasing and History Rewriting](../03-rebasing-and-history-rewriting/README.md) to master linear history, interactive squashing, `rebase --onto`, and the Golden Rule of Rebasing.

---

## 11. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Fast-Forward Merge** | Advancing a branch pointer forward to a direct descendant commit without creating a merge commit. |
| **Three-Way Merge** | Integrating diverged branches by comparing `merge-base`, `ours`, and `theirs` into a two-parent merge commit. |
| **Merge Base** | The most recent common ancestor commit shared by two diverged branches (`git merge-base A B`). |
| **`--no-ff` Merge** | Forces creation of an explicit two-parent merge commit even when fast-forward is possible, preserving feature boundaries. |
| **Squash Merge** | Combines all diffs from a feature branch into the staging area of `main` as a single commit without a second parent. |
| **Conflict Style `zdiff3`** | Displays the common ancestor (`|||||||`) between `ours` (`<<<<<<<`) and `theirs` (`>>>>>>>`) during conflicts. |
| **Index Stages (`:1:`, `:2:`, `:3:`)** | Temporary unmerged slots in `.git/index` holding Base (1), Ours (2), and Theirs (3) during a conflict. |
| **Cherry-Pick (`-x`)** | Applies the diff of a single commit from another branch as a new commit, appending its source SHA. |
| **Mainline Parent (`-m 1`)** | Specifies which parent of a merge commit represents the target branch (`main`) when running `git revert`. |
| **`git rerere`** | "Reuse Recorded Resolution"—caches conflict resolutions and auto-applies them if the same conflict recurs. |

---

## Further Reading & Sources

* **Pro Git (2nd Edition) — Chapter 3: Git Branching** — Scott Chacon & Ben Straub ([git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell](https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell))
* **Git Reference Manual — `git-merge`, `git-cherry-pick`, `git-revert`, `git-rerere`** ([git-scm.com/docs](https://git-scm.com/docs))
* **Git How-To: Reverting a Faulty Merge** — Junio C Hamano ([github.com/git/git/blob/master/Documentation/howto/revert-a-faulty-merge.adoc](https://github.com/git/git/blob/master/Documentation/howto/revert-a-faulty-merge.adoc))

---

## Next Step

Now that you understand branching, fast-forwards, 3-way merges, and conflict mechanics, proceed to **[03 · Rebasing and History Rewriting](../03-rebasing-and-history-rewriting/README.md)** to master linear history, interactive squashing, `rebase -i`, `rebase --onto`, and the Golden Rule of Rebasing.
