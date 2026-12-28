# Module 03: Rebasing and History Rewriting

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 4 of 9** · Prerequisites: Module 00 (Git Object Model), Module 02 (Branching and Merging)

> [!sixty]
> 1. **Rebasing is a commit-replay engine, not a merge.** It lifts your branch's commits, resets the pointer to a new base, and writes brand-new SHA-1 commits in a linear sequence.
> 2. **Never rebase commits already pushed to a shared branch.** Changing parent pointers rewrites every descendant SHA-1, breaking teammates' local tracking branches.
> 3. **Use `git rebase -i` + `--autosquash` to polish PRs before review.** Combine `pick`, `reword`, `edit`, `squash`, `fixup`, and `drop` to turn messy WIP commits into atomic history.
> 4. **Use `git rebase --onto <newbase> <oldbase> <branch>` for stacked PRs.** When a parent PR is squash-merged into `main`, `--onto` moves only the child branch's unique commits cleanly.
> 5. **Always push rebased private branches with `--force-with-lease`.** It performs an atomic Compare-and-Swap so you never silently overwrite a teammate's new commits.

## Roadmap

Rewriting history without understanding parent-hash cascades or remote leases is how shared staging branches get corrupted during sprint freeze. Used on private branches, however, rebasing gives you crystal-clear `git bisect` debugging and effortless code reviews.

After this lecture you will be able to:
- Explain why `git rebase` generates new SHA-1 hashes and enforce the Golden Rule of Rebasing.
- Clean up local commit series with `git rebase -i` (`reword`, `edit`, `squash`, `fixup`, `--autosquash`).
- Extract stacked branches with `git rebase --onto` and push safely using `git push --force-with-lease`.
- Pinpoint regressions in $O(\log N)$ steps using `git bisect run` and recover from botched rebases via `ORIG_HEAD` and `git reflog`.

> [!key]
> Rebase **private** branches to create linear, `bisect`-friendly history, push with `--force-with-lease` for Compare-and-Swap safety, and **never** rewrite commits already shared on `main` or `staging`.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Rebasing:** **Never rebase commits that have already been pushed to a public or shared branch.** Rebasing changes the parent commit pointer, which fundamentally computes brand-new SHA-1 hashes for every replayed commit. If you rewrite shared history, you break your teammates' local DAG tracking branches. Use rebasing exclusively on **private local feature branches** to clean up commits before opening a Pull Request, and always use `git push --force-with-lease` rather than raw `--force`.

---

## 1. Architectural Mental Model: How Git Replays Commits

Rebasing is not a merge; it is a **replay engine**. Git lifts your branch's unique commits, resets your branch pointer to the target base, and re-applies each commit diff sequentially as brand-new commits:

**Step 1: Before Rebase (Diverged from Base Commit B)**

```mermaid
flowchart LR
    B["Commit B<br/>(Base)"] --> M1["Commit M1"] --> M2["Commit M2<br/>(main)"]
    B --> F1["Commit F1<br/>(a1b2)"] --> F2["Commit F2<br/>(c3d4, feature)"]
```

**Step 2: Replay Mechanism (`git rebase main`)**

```mermaid
flowchart TD
    Step1["1. Store diffs of F1 and F2 in temporary patch state"]
    Step2["2. Reset feature branch pointer to M2 (new base)"]
    Step3["3. Apply F1 onto M2 -> New SHA-1: F1' (e5f6)"]
    Step4["4. Apply F2 onto F1' -> New SHA-1: F2' (89ab)"]

    Step1 --> Step2 --> Step3 --> Step4
```

**Step 3: After Rebase (Strictly Linear History)**

```mermaid
flowchart TD
    B2["Commit B"] --> M1_2["M1"] --> M2_2["M2 (main)"] --> F1_Prime["F1' (e5f6)"] --> F2_Prime["F2' (89ab, feature)"]

    classDef newCommit fill:#fff3e0,stroke:#e65100,stroke-width:2px;
    class F1_Prime,F2_Prime newCommit;
```

### Why Commit Hashes Must Change
In Git's cryptographic model, a commit hash is computed from:
`sha1(tree_hash + parent_commit_hash + author + committer + timestamps + message)`
When you rebase `feature` onto `main`, the parent of `F1` changes from `Commit B` to `Commit M2`. Because the parent hash changed, `F1'` gets a brand-new SHA-1 (`e5f6`), which in turn forces `F2'` (`89ab`) and every subsequent descendant to get a new SHA-1.

> [!model]
> Think of `git rebase` as **transplanting a chapter onto a newer edition of a book**: the page numbers (parent hashes) change, so every cross-reference (commit SHA-1) has to be reprinted from the point of attachment forward.

> [!pitfall]
> **Running `git fetch` blindly right before `git push --force-with-lease` without inspecting `origin/<branch>`.** Updating your local `origin/feature` ref makes the lease check pass even if a teammate pushed commits you haven't rebased onto yet—always check `git log HEAD..origin/<branch>` first.

---

## 2. Systematic Breakdown: Interactive Rebase (`git rebase -i`)

Running `git rebase -i HEAD~4` opens an interactive todo list in your terminal editor:

```text
pick a1b2c3d feat(auth): add login endpoint
squash e4f5g6h fix: typo in auth route
fixup 7i8j9k0 wip: debugging prints
reword 1m2n3o4 feat(auth): add rate limiting
```

| Command | Short | Action Performed | Production Use Case |
| :--- | :--- | :--- | :--- |
| **`pick`** | `p` | Keep commit as-is | Default; leaves the commit unchanged. |
| **`reword`** | `r` | Keep commit contents, **prompt to edit commit message** | Fix typos or format according to Conventional Commits. |
| **`edit`** | `e` | Pause rebase at this commit to amend files or split commit | Add a forgotten migration or split a giant commit into two. |
| **`squash`** | `s` | **Meld commit into previous commit** and combine messages | Merge 5 "WIP" commits into one cohesive feature commit. |
| **`fixup`** | `f` | Meld commit into previous commit, **discarding this message** | Absorb minor lint/review fixes cleanly without noisy logs. |
| **`drop`** | `d` | **Delete the commit entirely** | Purge an accidental debug commit or temporary experiment. |

### Pro Workflow: `--autosquash`
Instead of manually reordering commits in `rebase -i`, tag review fixes as you write them:
```bash
git commit --fixup a1b2c3d
git rebase -i --autosquash main   # Automatically moves & marks fixup! commits
```

---

## 3. Merging vs. Rebasing: The Engineering Trade-off

| Dimension | Merge (`git merge main`) | Rebase (`git rebase main`) |
| :--- | :--- | :--- |
| **DAG Topology** | Non-linear with branching bubbles and merge commits | **Strictly linear single-line history** |
| **Commit Hash Stability** | **100% immutable**; original commit hashes never change | Rewrites all commit hashes on the rebased branch |
| **Safety on Public Branches** | Safe for shared collaborative branches | **DANGEROUS**; breaks teammates' upstream tracking |
| **Conflict Resolution** | Resolved **once** inside the single merge commit | Resolved **per-commit** as each patch is replayed |
| **`git bisect` Debugging** | Harder (bisect must traverse multi-parent branches) | **Trivial** (clean binary search over linear commits) |

---

## 4. Real-World Production Examples

### Example 1: `git rebase --onto` — Extracting a Stacked PR After `main` Moved
**Scenario:** You created `feature-api` from `main` (2 commits). While waiting for review, you branched `feature-ui` off `feature-api` (2 more commits). The team **squash-merged** `feature-api` into `main`, changing its commit hashes. Now if you run `git rebase main` on `feature-ui`, Git tries to replay the old `feature-api` commits and causes massive conflicts!

**The Surgical Fix (`--onto <newbase> <oldbase> <branch>`):**
```bash
# Syntax: git rebase --onto <target-base> <exclude-from-here> <branch-to-move>
git rebase --onto main feature-api feature-ui
```
Git skips everything reachable from `feature-api` and replays **only** the 2 unique commits of `feature-ui` directly onto the latest `main`.

### Example 2: `git push --force-with-lease` Saving a Teammate's Commits
**Scenario:** You and a teammate are pairing on `feature-payments`. You rebase locally to clean up 4 commits. Meanwhile, your teammate pushes a critical schema fix to `origin/feature-payments`.
* If you run **`git push --force`**, GitHub blindly overwrites `origin/feature-payments` and **silently erases** your teammate's commit.
* If you run **`git push --force-with-lease`**, Git sends an atomic Compare-and-Swap: *"Update `origin/feature-payments` ONLY if it still points to the exact commit I last fetched."* GitHub rejects your push with `(stale info)`, saving your teammate's work!
```bash
git fetch origin
git rebase origin/feature-payments
git push --force-with-lease origin feature-payments
```

### Example 3: Pinpointing a Production Latency Regression with `git bisect`
**Scenario:** Checkout p99 latency jumped from 45ms to 900ms sometime in the last 128 commits on `main`. Because the team maintains a linear rebased history, `git bisect` finds the exact offending commit in $\log_2(128) = 7$ steps:
```bash
git bisect start
git bisect bad HEAD              # Current commit is slow
git bisect good v2.14.0          # Last known fast release tag

# Automate the binary search with a benchmark/test script!
git bisect run ./scripts/check_p99_latency.sh
# Git automatically outputs: "<sha> is the first bad commit"

git bisect reset                 # Always return HEAD to normal when done
```

---

## 5. Production War Story (`INC-2024-1108`): The Shared Branch Force-Push Havoc

**Step 1: Alice Rewrites & Force-Pushes Shared History**

```mermaid
sequenceDiagram
    actor Alice as Senior Developer
    participant Origin as GitHub Remote (origin/staging)

    Alice->>Origin: git push origin staging (Shared branch)
    Note over Alice: Runs git rebase -i, squashes 6 commits
    Note over Alice: All 6 commit SHA-1 hashes change locally
    Alice->>Origin: git push --force origin staging
    Note over Origin: Remote history overwritten, old hashes deleted
```

**Step 2: Bob Pulls & Triggers Merge Conflict Storm**

```mermaid
sequenceDiagram
    actor Bob as Teammate
    participant Origin as GitHub Remote (origin/staging)

    Bob->>Origin: git pull origin staging
    Note over Bob: Local & remote commits have DIFFERENT hashes
    Note over Bob: Default git pull merges both divergent histories
    Note over Bob: 12 duplicate commits and 85 merge conflicts erupt
    Note over Bob,Origin: Emergency SEV-1: Staging locked 3 hours to untangle
```

### The Incident
During sprint freeze, an engineer tidied commits on a shared integration branch (`staging`) with `git rebase -i` and ran `git push --force origin staging`. Ten teammates running `git pull` merged the old deleted commits back into the rewritten branch, spawning duplicate commits and 85 merge conflicts that halted CI deployments for 3 hours.

### The Post-Mortem Data
* **Incident ID:** `INC-2024-1108` (SEV-1 Engineering Velocity Freeze)
* **Mean Time to Detect (MTTD):** 15 minutes
* **Mean Time to Resolution (MTTR):** 60 minutes (Reset `staging` via server reflog + team-wide `git reset --hard origin/staging`)

### The Root Cause
Violating the **Golden Rule of Rebasing** on a shared branch, combined with raw `--force` bypassing remote-lease checks.

### The Fix & Hardening
1. **Enable Branch Protection:** Block force-pushes (`Do not allow force pushes`) on `main`, `staging`, and `release/*`.
2. **Enforce `--force-with-lease`:** Alias `git config --global alias.pushf "push --force-with-lease"` for private feature branches.
3. **Recovery via Reflog:** When a local rebase goes wrong, `git reflog` records every prior `HEAD` position for 30+ days.

---

## 6. Multi-Language Production Code: Enforcing Linear History & Commit Standards

CI/CD pipelines frequently validate that PRs are cleanly rebased (no merge commits) and follow Conventional Commits before allowing merge.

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

// AssertLinearHistory verifies a branch contains zero merge commits (>1 parent).
func AssertLinearHistory(ctx context.Context, baseBranch, featureBranch string) error {
	cmd := exec.CommandContext(ctx, "git", "rev-list", "--parents", fmt.Sprintf("%s..%s", baseBranch, featureBranch))
	var stdout bytes.Buffer
	cmd.Stdout = &stdout
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("git rev-list failed: %w", err)
	}

	for _, line := range strings.Split(strings.TrimSpace(stdout.String()), "\n") {
		if line == "" {
			continue
		}
		parts := strings.Fields(line)
		// Format: <commit> <parent1> [<parent2> ...]
		if len(parts) > 2 {
			return fmt.Errorf("non-linear history: commit %s has parents %v", parts[0], parts[1:])
		}
	}
	fmt.Println("OK: Feature branch history is strictly linear.")
	return nil
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := AssertLinearHistory(ctx, "main", "HEAD"); err != nil {
		fmt.Printf("CI Quality Gate Failed: %v\n", err)
	}
}
```
<!-- slide -->
```typescript
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Validates that commits since baseBranch follow Conventional Commits.
 */
export async function auditCommitMessages(baseBranch = 'main'): Promise<void> {
  const { stdout } = await execFileAsync('git', ['log', `${baseBranch}..HEAD`, '--oneline']);
  const commits = stdout.trim().split('\n').filter(Boolean);
  const pattern = /^[a-f0-9]+ (feat|fix|docs|style|refactor|perf|test|chore|ci)(\(.*\))?: .+/;

  for (const commit of commits) {
    if (!pattern.test(commit)) {
      throw new Error(
        `Non-conforming commit: "${commit}"\nRun: git rebase -i ${baseBranch} and 'reword'.`
      );
    }
  }
  console.log(`OK: All ${commits.length} commits follow Conventional Commits.`);
}
```
<!-- slide -->
```python
import subprocess
import sys

def verify_single_commit_per_pr(base_branch: str = "main") -> bool:
    """Checks if a feature branch has been squashed to 1 commit."""
    res = subprocess.run(
        ["git", "rev-list", "--count", f"{base_branch}..HEAD"],
        capture_output=True, text=True, check=True
    )
    count = int(res.stdout.strip())
    if count > 1:
        print(f"BLOCKED: PR has {count} commits; squash to 1 with git rebase -i {base_branch}.")
        return False
    print("OK: Exactly 1 squashed commit present.")
    return True

if __name__ == "__main__":
    if not verify_single_commit_per_pr():
        sys.exit(1)
```
<!-- slide -->
```csharp
using System;
using System.Diagnostics;

public static class LinearHistoryGate
{
    public static int Main(string[] args)
    {
        string range = args.Length > 0 ? args[0] : "main..HEAD";
        var psi = new ProcessStartInfo("git", $"rev-list --merges --count {range}")
        {
            RedirectStandardOutput = true,
            UseShellExecute = false
        };
        using var proc = Process.Start(psi)!;
        int mergeCount = int.Parse(proc.StandardOutput.ReadToEnd().Trim());
        proc.WaitForExit();

        if (mergeCount > 0)
        {
            Console.Error.WriteLine($"CI Gate Failed: Found {mergeCount} merge commit(s). Rebase onto main.");
            return 1;
        }
        Console.WriteLine("OK: Zero merge commits detected.");
        return 0;
    }
}
```
````

---

## 7. Practical Hands-On Verification CLI Workflows (WSL2 / Ubuntu)

### Workflow 1: Linear Rebase onto `main`
```bash
mkdir -p /tmp/git-rebase-lab && cd /tmp/git-rebase-lab
git init -b main
echo "Service v1" > app.txt && git add app.txt && git commit -m "init: v1"

# Create feature branch and commit
git switch -c feature-db
echo "DB_URL=postgres" > db.env && git add db.env && git commit -m "feat: add db"

# Advance main concurrently
git switch main
echo "Service v2" > app.txt && git commit -am "feat: update to v2"

# Rebase feature-db onto main
git switch feature-db
git rebase main
git log --oneline --graph
```

### Workflow 2: `rebase --onto` Stacked Branch Extraction
```bash
# Stack feature-ui on top of feature-db
git switch -c feature-ui
echo "UI=react" > ui.txt && git add ui.txt && git commit -m "feat: add ui"

# Simulate feature-db being squash-merged into main
git switch main
echo "DB_URL=postgres_prod" > db.env && git add db.env && git commit -m "feat: squash-merge db"

# Extract ONLY feature-ui commits onto main, skipping old feature-db!
git rebase --onto main feature-db feature-ui
git log --oneline --graph
```

### Workflow 3: Amend, Reflog Recovery, and Clean Up
```bash
# Amend last commit in place
echo "UI_THEME=dark" >> ui.txt && git add ui.txt
git commit --amend --no-edit

# Inspect reflog (your 30-day safety net)
git reflog -n 5

# Clean up
cd ~ && rm -rf /tmp/git-rebase-lab
```

---

## 8. Common Mistakes to Avoid

1. **Rebasing a branch that teammates already pulled (`main`, `staging`, shared feature branches):** Always violates the Golden Rule and causes duplicate-commit explosions.
2. **Using `git push --force` instead of `--force-with-lease`:** Blindly destroys teammates' or CI bots' newly pushed commits.
3. **Resolving the same conflict 10 times during a multi-commit rebase:** If your branch has 15 messy WIP commits, squash them (`rebase -i`) *before* rebasing onto `main`, or enable `git config --global rerere.enabled true`.
4. **Panicking after a bad rebase:** Run `git rebase --abort` if in progress, or `git reset --hard ORIG_HEAD` / `git reset --hard HEAD@{N}` via `git reflog` if already finished.
5. **Forgetting `git bisect reset` after debugging:** Leaves your repo in detached `HEAD` state on an old commit.
6. **Using `squash` when you meant `fixup`:** `squash` opens an editor to merge commit messages; `fixup` silently discards the noisy WIP message.
7. **Running `git rebase main` on a stacked branch after the parent branch was squash-merged:** Always use `git rebase --onto main <old-parent> <child>`.

---

## 9. Operational Validation Checkpoint

### Basic Conceptual Questions

<details>
<summary><strong>Q1 [BASIC]: `git push --force` vs. `git push --force-with-lease`</strong></summary>

**Answer:** `git push --force` blindly overwrites the remote branch pointer, erasing any commits teammates pushed since your last fetch. `git push --force-with-lease` performs an atomic Compare-and-Swap: it only updates the remote branch if its tip still matches your local `origin/<branch>` ref, aborting safely if someone else pushed new work.
</details>

<details>
<summary><strong>Q2 [BASIC]: Recovering from a Rebase Gone Wrong</strong></summary>

**Answer:** While a rebase is still paused, run `git rebase --abort`. If the rebase already completed, run `git reflog` to find the pre-rebase `HEAD@{N}` hash (or `ORIG_HEAD`) and run `git reset --hard HEAD@{N}`.
</details>

<details>
<summary><strong>Q3 [BASIC]: Squashing with `fixup` vs. `squash`</strong></summary>

**Answer:** `squash` (`s`) melds the commit into its parent and opens an editor to combine both commit messages. `fixup` (`f`) melds the commit into its parent and automatically **discards** the fixup commit's message.
</details>

<details>
<summary><strong>Q4 [BASIC]: Why Do All Commit Hashes Change During a Rebase?</strong></summary>

**Answer:** A commit's SHA-1 includes its `parent` commit hash. Changing the base commit changes the parent hash of the first replayed commit, which cascades a new SHA-1 to every subsequent child commit.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5 [SCENARIO]: Extracting a Stacked PR After the Parent PR Was Squash-Merged</strong></summary>

**Scenario:** `feature-b` was branched off `feature-a`. `feature-a` was squash-merged into `main`. How do you rebase only `feature-b`'s commits onto `main`?

**Answer:** Run `git rebase --onto main feature-a feature-b`. This tells Git to replay only commits in `feature-a..feature-b` onto `main`, skipping `feature-a`'s old un-squashed commits.
</details>

<details>
<summary><strong>Q6 [SCENARIO]: Automating Regression Hunting with `git bisect`</strong></summary>

**Scenario:** Unit tests pass on `v1.0` (200 commits ago) and fail on `HEAD`. How do you find the exact breaking commit automatically?

**Answer:**
```bash
git bisect start HEAD v1.0
git bisect run pytest tests/test_checkout.py
git bisect reset
```
Git binary-searches the 200 commits in ~8 automated runs and prints the exact first bad commit.
</details>

<details>
<summary><strong>Q7 [SCENARIO]: Splitting an Existing Commit in `git rebase -i`</strong></summary>

**Scenario:** Two commits back, you accidentally bundled a DB migration and an API handler in one commit. How do you split it?

**Answer:** Run `git rebase -i HEAD~3`, mark that commit as `edit`, then when paused: run `git reset HEAD~1` (keeps changes in working tree), stage and commit them separately in two atomic commits, and run `git rebase --continue`.
</details>

<details>
<summary><strong>Q8 [SCENARIO]: Why `git push --force-with-lease` Can Still Fail You If You Ran `git fetch` Blindly</strong></summary>

**Answer:** If you run `git fetch` right before `git push --force-with-lease` *without* inspecting or rebasing onto the newly fetched `origin/feature`, your local `origin/feature` bookmark updates to match the remote—making the lease check pass and overwriting your teammate's commit! Always inspect `git log HEAD..origin/feature` after fetching.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9 [TRICKY]: What Happens to `ORIG_HEAD` During a Rebase?</strong></summary>

**Answer:** Before starting a destructive history-rewriting operation (`rebase`, `reset`, `merge`), Git writes the previous tip commit SHA to `.git/ORIG_HEAD`. Immediately after a bad rebase finishes, `git reset --hard ORIG_HEAD` undoes the entire rebase in one command.
</details>

<details>
<summary><strong>Q10 [TRICKY]: Rebase Conflict Direction (`--ours` vs. `--theirs`)</strong></summary>

**Answer:** Because `git rebase main` checks out `main` first and then replays your feature commits one by one, **`HEAD` (`--ours`) is `main`**, and **`--theirs` is your feature commit**—the exact opposite of `git merge`!
</details>

<details>
<summary><strong>Q11 [TRICKY]: Preserving Merge Commits During a Rebase (`--rebase-merges`)</strong></summary>

**Answer:** By default, `git rebase` flattens and drops merge commits. Passing `git rebase --rebase-merges main` preserves internal branch/merge topology while replaying the DAG onto the new base.
</details>

<details>
<summary><strong>Q12 [TRICKY]: Why `git filter-repo` Replaced `git filter-branch` for Purging Leaked Secrets</strong></summary>

**Answer:** `git filter-branch` is orders of magnitude slower (spawning shell processes per commit) and error-prone on large repos. `git filter-repo` operates via `fast-export`/`fast-import` streams in seconds and automatically cleans up backup refs so purged secrets aren't left behind.
</details>

---

> [!cheatsheet] Rebasing & History Rewriting — Master Cheat Sheet
> ### 1. Rebase & Interactive Cleanup
> - `git rebase main` — Replay private branch commits linearly onto latest `main`
> - `git rebase -i HEAD~4` — Interactive todo list (`pick`, `reword`, `edit`, `squash`, `fixup`, `drop`)
> - `git commit --fixup <sha>` + `git rebase -i --autosquash main` — Auto-group fixups into target commits
> - `git rebase --onto main A B` — Move only `B`'s commits (after `A`) onto `main`
> - `git rebase --continue` / `git rebase --abort` — Advance or cancel an in-progress rebase
>
> ### 2. Safe Force-Push, Recovery & Regression Hunting
> - `git push --force-with-lease` — Atomic Compare-and-Swap push (never use raw `--force` on shared/paired branches)
> - `git reset --hard ORIG_HEAD` — Undo a just-completed rebase immediately
> - `git reflog` — 30-day local audit trail of every `HEAD` position
> - `git bisect start HEAD <good_sha>` + `git bisect run <script>` — Find breaking commit in $O(\log N)$ steps
>
> ### 3. Production Hygiene Checklist
> - [ ] Never rebase commits already pushed to `main`, `staging`, or shared release branches
> - [ ] Enable branch protection blocking force-pushes on all shared branches
> - [ ] Run `git bisect reset` after debugging so `HEAD` does not remain detached
> - [ ] Use `git filter-repo` (never legacy `git filter-branch`) if purging secrets from history

---

## Interview questions

> [!interview]
> **Why is `git push --force-with-lease` safer than `git push --force`, and what is the subtle trap with `git fetch`?**  
> `--force-with-lease` performs a Compare-and-Swap: the remote rejects the push if `origin/<branch>` moved since your last fetch. The trap is running `git fetch` immediately before `--force-with-lease` without rebasing onto or inspecting `HEAD..origin/<branch>`, which updates your local lease and defeats the protection.

> [!interview]
> **You branched `feature-ui` off `feature-api`, and `feature-api` was squash-merged into `main`. Why does `git rebase main` cause conflicts, and how do you fix it?**  
> Squash-merging gave `feature-api` a new single commit hash on `main`, so `git rebase main` tries to replay the old `feature-api` commits on top of the squashed version. Use `git rebase --onto main feature-api feature-ui` to replay only `feature-ui`'s unique commits onto `main`.

> [!interview]
> **How do you recover if a `git rebase -i` goes horribly wrong after it has already finished?**  
> Because Git objects are immutable, the pre-rebase commits still exist in `.git/objects`. Run `git reset --hard ORIG_HEAD` immediately after the rebase, or inspect `git reflog` to find the pre-rebase `HEAD@{N}` hash and reset to it.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Rebasing & History Rewriting Quiz](/practice/quiz/learn-git-03-rebasing-history-rewriting/).

<details>
<summary><strong>1. Why does rebasing a branch change the SHA-1 hash of every replayed commit?</strong></summary>

A commit's SHA-1 hash includes its `parent` commit hash; changing the base commit changes the first replayed commit's parent hash, cascading new hashes to all descendants.
</details>

<details>
<summary><strong>2. What is the difference between <code>squash</code> and <code>fixup</code> in <code>git rebase -i</code>?</strong></summary>

Both meld the commit into the previous commit, but `squash` lets you combine commit messages whereas `fixup` discards the child commit's message automatically.
</details>

<details>
<summary><strong>3. Which command automatically groups <code>fixup!</code> commits into their target commits during interactive rebase?</strong></summary>

`git rebase -i --autosquash <base>` (paired with `git commit --fixup <sha>`).
</details>

<details>
<summary><strong>4. Which pointer does Git save right before a rebase so you can undo it in one command if it finishes badly?</strong></summary>

`ORIG_HEAD` (`git reset --hard ORIG_HEAD`).
</details>

<details>
<summary><strong>5. How many steps does <code>git bisect</code> need at most to find a regression across 128 linear commits?</strong></summary>

$\log_2(128) = 7$ steps.
</details>

<details>
<summary><strong>6. Why should <code>git filter-repo</code> be used instead of <code>git filter-branch</code> when purging a leaked secret?</strong></summary>

`git filter-repo` uses fast streaming (`fast-export`/`fast-import`) instead of spawning per-commit shells and automatically cleans up backup refs so purged secrets aren't retained.
</details>

---

## Summary

- **Replay engine, not merge:** `git rebase` lifts private commits and replays them onto a new base, generating new SHA-1 hashes and linear history.
- **Golden Rule:** Never rebase commits pushed to shared branches (`main`, `staging`); use `--force-with-lease` on private branches.
- **Surgical history tools:** Use `rebase -i` (`fixup`, `squash`, `reword`, `edit`), `--autosquash`, and `rebase --onto` for clean PRs and stacked branches.
- **Fast debugging & recovery:** `git bisect run` finds regressions in $O(\log N)$ steps, while `ORIG_HEAD` and `git reflog` protect against bad rebases.
- **Next:** Move to [04 · Remotes and Collaboration](../04-remotes-and-collaboration/README.md) to master remote-tracking refs, `fetch` vs. `pull --rebase`, and push rejection recovery.

---

## 11. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Rebase** | Replaying a sequence of commits onto a new base commit, generating brand-new SHA-1 hashes. |
| **Golden Rule of Rebasing** | Never rewrite or rebase commits that have already been pushed to a public/shared branch. |
| **Interactive Rebase (`-i`)** | Todo-list editor allowing `pick`, `reword`, `edit`, `squash`, `fixup`, and `drop` on commits. |
| **`squash` vs. `fixup`** | Both meld a commit into its parent; `squash` combines messages while `fixup` discards the child message. |
| **`--autosquash`** | Automatically reorders and applies `fixup!` / `squash!` commits created via `git commit --fixup <sha>`. |
| **`rebase --onto`** | Surgical rebase `git rebase --onto <newbase> <oldbase> <branch>` for moving stacked branches cleanly. |
| **`--force-with-lease`** | Atomic Compare-and-Swap force push that aborts if the remote branch moved since your last fetch. |
| **`ORIG_HEAD`** | Pointer saved by Git before destructive operations (`rebase`, `reset`, `merge`) enabling `git reset --hard ORIG_HEAD`. |
| **`git bisect`** | Binary search across commit history ($O(\log N)$) to pinpoint the exact commit that introduced a regression. |
| **`git filter-repo`** | Modern, high-speed history rewriting tool replacing `git filter-branch` for purging secrets or large blobs. |

---

## Further Reading & Sources

* **Pro Git (2nd Edition) — Chapter 3.6: Rebasing & Chapter 7.6: Rewriting History** ([git-scm.com/book/en/v2/Git-Branching-Rebasing](https://git-scm.com/book/en/v2/Git-Branching-Rebasing))
* **Git Reference Manual — `git-rebase`, `git-bisect`, `git-push`** ([git-scm.com/docs](https://git-scm.com/docs))
* **`git-filter-repo` Official Repository & Manual** ([github.com/newren/git-filter-repo](https://github.com/newren/git-filter-repo))

---

## Next Step

Now that you understand rebasing, squashing, and commit replay mechanics, proceed to **[04 · Remotes and Collaboration](../04-remotes-and-collaboration/README.md)** to master remote-tracking branches, upstream synchronization, `fetch` vs `pull`, and push rejection recovery.
