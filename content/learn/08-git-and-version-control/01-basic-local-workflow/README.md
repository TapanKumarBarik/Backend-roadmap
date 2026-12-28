# Module 01: The Basic Local Git Workflow

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 2 of 9** · Prerequisites: Module 00 (Git's Object Model and Internal Mental Model)

> [!sixty]
> 1. **The Staging Area (`.git/index`) is a transactional buffer.** It lets you curate an exact, atomic snapshot before `git commit` seals it into `.git/objects`.
> 2. **Use `git add -p` instead of `git add .`.** Patch mode lets you stage individual hunks—separating a production hotfix from an unfinished refactor in the same file.
> 3. **`git status -s` shows two columns: Staged (`X`) and Unstaged (`Y`).** Seeing `MM` or `AM` warns you that the file was edited again on disk after staging.
> 4. **Always inspect `git diff --staged` before committing.** `git diff` alone only compares Working Directory vs. Index; `--staged` shows what actually enters the commit.
> 5. **`git restore --staged` is safe; `git restore` is destructive.** Unstaging only resets `.git/index`, whereas `git restore <file>` overwrites your disk edits permanently.

## Roadmap

Blindly running `git add .` and `git commit -am "WIP"` is how `.env` secrets enter history and 4,000-line mega-commits make `git revert` impossible during an outage. Mastering the local workflow turns every commit into a clean, independently revertible unit.

After this lecture you will be able to:
- Interpret `git status -s` two-letter state codes (`??`, `A `, ` M`, `MM`, `AM`, `UU`) across the Three Trees.
- Stage surgical hunks with `git add -p` and verify exact commit payloads with `git diff --staged`.
- Untrack already-committed files with `git rm --cached` and debug `.gitignore` precedence with `git check-ignore -v`.
- Safely unstage, discard, or shelve dirty work using `git restore --staged`, `git restore`, and `git stash push -u`.

> [!key]
> Treat `git add` + `git diff --staged` + `git commit` as a **two-phase database transaction**: curate and verify the exact snapshot in `.git/index` before sealing an atomic commit into `.git/objects`.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Local Git Discipline:** Never use `git add .` or `git commit -am` blindly. Commit **atomically**: each commit should represent a single logical, testable unit of work that passes all test suites. Use `git add -p` (patch mode) to stage specific hunks of code, use `git diff --staged` to review your exact proposed snapshot before recording it, and write imperative commit messages (`fix: resolve race condition in auth cache`).

---

## 1. Architectural Mental Model: The Staging Pipeline

The Git local workflow is a deliberate, two-phase transaction process between three distinct filesystem states:

```mermaid
flowchart TD
    WorkTree["1. Working Directory<br/>Source Code & Assets (Disk)"]
    IndexTree["2. Staging Area (.git/index)<br/>Proposed Tree for Next Commit"]
    ObjectDB["3. Object Database (.git/objects)<br/>HEAD Snapshot (Committed State)"]

    WorkTree -->|"git add (Creates Blob)"| IndexTree
    IndexTree -->|"git commit (Creates Tree + Commit)"| ObjectDB
    IndexTree -->|"git restore --staged (Unstage)"| WorkTree
    ObjectDB -->|"git restore --source=HEAD (Discard)"| WorkTree

    classDef stage fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    class IndexTree stage;
```

### Why the Staging Area Exists
Many version control systems couple "saving changes" directly with "recording a revision." Git's **Staging Area (the Index)** acts as a transactional buffer:
* It lets you craft clean, atomic commits even when your working directory contains experimental edits, temporary debug `println`s, or unrelated fixes across 10 files.
* You can stage half of a single file using patch mode (`git add -p`) to commit a production hotfix immediately while keeping in-progress refactoring unstaged on disk.

> [!model]
> Think of the Staging Area (`.git/index`) as a **checkout cart**: you can place specific hunks into the cart (`git add -p`), inspect every item (`git diff --staged`), or put an item back (`git restore --staged`) before paying at the register (`git commit`).

> [!pitfall]
> **Running `git restore <file>` when you meant `git restore --staged <file>`.** Omitting `--staged` overwrites your working directory file from the Index, permanently destroying unstaged local edits that have never been written to `.git/objects`.

---

## 2. Taxonomic Reference: Status Codes and State Transitions

Running `git status -s` (porcelain short status) outputs concise two-letter state codes (`X` = Staging Area vs. `HEAD`, `Y` = Working Directory vs. Staging Area):

| Code (`X Y`) | Staged Status (`X`) | Unstaged Status (`Y`) | Real-World Translation |
| :--- | :--- | :--- | :--- |
| **`??`** | Untracked | Untracked | Brand new file on disk; Git does not track it yet. |
| **`A `** | **Added (Staged)** | Unmodified | New file staged; will be recorded in the next commit. |
| **` M`** | Clean | **Modified (Unstaged)** | File changed on disk since last commit, but **not yet staged**. |
| **`M `** | **Modified (Staged)** | Clean | Changes staged in index; ready to commit. |
| **`MM`** | **Modified (Staged)** | **Modified (Unstaged)** | Changes staged, then *modified again* on disk! |
| **`AM`** | **Added (Staged)** | **Modified (Unstaged)** | New file staged, then edited again before committing. |
| **` D`** | Clean | **Deleted (Unstaged)** | File deleted on disk using `rm`, but deletion not staged. |
| **`D `** | **Deleted (Staged)** | Clean | Deletion staged; file will be removed from next commit snapshot. |
| **`UU`** | Unmerged | Unmerged | Both sides modified the same lines (merge/rebase conflict). |

---

## 3. Systematic Breakdown: Comparing Diff, Stash & Restore Tools

| Operation | Command | What it Compares / Modifies | Production Engineering Use Case |
| :--- | :--- | :--- | :--- |
| **Review Unstaged Work** | `git diff` | Working Directory vs. Index | Inspect what you edited in your IDE before running `git add`. |
| **Review Staged Snapshot** | `git diff --staged` | Index vs. Current `HEAD` Commit | **Mandatory pre-commit review:** The exact diff that will be recorded. |
| **Interactive Hunk Staging** | `git add -p <file>` | Prompts per code hunk (`y, n, s, e`) | Split a bugfix from a refactor inside the same file into two commits. |
| **Unstage a File** | `git restore --staged <file>` | Copies `HEAD` version to Index; disk untouched | Fix an accidental `git add .env.staging`. |
| **Discard Unstaged Edits** | `git restore <file>` | Overwrites disk file from Index | Revert local experimental edits (destructive—cannot be undone!). |
| **Shelve Dirty Work** | `git stash push -u -m "wip"` | Saves tracked + untracked edits to stash stack | Context-switch urgently to a hotfix branch without committing WIP. |
| **Restore Shelved Work** | `git stash pop` | Re-applies top stash and drops it from stack | Resume feature work after finishing the hotfix. |

---

## 4. Real-World Production Examples

### Example 1: Leaking `.env` Secrets in Staging & Untracking Already-Committed Files
**Scenario:** During a staging deployment crunch, an engineer runs `git add .` and accidentally stages `.env.staging` containing `STRIPE_SECRET_KEY=sk_live_...`.

* **Case A — Caught BEFORE `git commit`:**
  ```bash
  git status -s                    # Shows: A  .env.staging
  git restore --staged .env.staging
  echo ".env*" >> .gitignore
  git add .gitignore && git commit -m "chore: ignore env files"
  ```
* **Case B — Caught AFTER `git commit` (but before `git push`):**
  Adding `.env.staging` to `.gitignore` **does nothing** once a file is already tracked! You must remove it from the Index while keeping it on disk:
  ```bash
  git rm --cached .env.staging
  echo ".env*" >> .gitignore
  git commit --amend --no-edit     # Rewrites the unpushed commit without .env.staging
  ```
* **Case C — Already pushed to remote:** Rotate the leaked Stripe key **immediately** (treat it as compromised) and purge it from history using `git filter-repo` (covered in Module 03 & 07).

### Example 2: Splitting a Tangled Hotfix from Feature Work with `git add -p`
**Scenario:** While refactoring `payment_service.go`, you spot a null-pointer bug on line 42 that is currently throwing 500s in production. You fix line 42 in the same file where you already have 80 lines of unfinished refactor.
**Solution:** Never commit both together. Use patch mode:
```bash
git add -p payment_service.go
# Git presents each hunk:
#   Hunk 1 (line 42 nil check): press 'y' (stage this hunk)
#   Hunk 2 (unfinished refactor): press 'n' (leave unstaged)
#   If a single hunk mixes both: press 's' (split) or 'e' (edit manually)

git diff --staged                  # Verify ONLY the nil-check fix is staged
git commit -m "fix(payment): guard nil customer pointer on refund"
```
Now your hotfix is clean, cherry-pickable, and independently deployable while your refactor remains safely in your working directory.

### Example 3: `.gitignore` Precedence & Personal Excludes
In enterprise repositories, ignore rules exist at three layers:
1. **Committed `.gitignore` (Shared Team Rules):** Build artifacts (`dist/`, `target/`, `__pycache__/`), OS junk (`.DS_Store`), secret patterns (`.env*`).
2. **`.git/info/exclude` (Local Repo-Only):** Your personal scratch scripts or IDE notes (`.vscode/scratch.http`) that shouldn't pollute the shared `.gitignore`.
3. **Global `core.excludesFile` (`~/.config/git/ignore`):** Machine-wide ignores across every repo you clone.

```bash
# Verify WHY a specific file is being ignored (or not ignored)
git check-ignore -v build/output.log
# Output: .gitignore:14:*.log    build/output.log
```

---

## 5. Production War Story (`INC-2024-0903`): The Mega-Commit Rollback Catastrophe

**Step 1: Bundling & Deploying the Mega-Commit**

```mermaid
sequenceDiagram
    actor Dev as Feature Developer
    participant Git as Git History
    participant CI as Production CD

    Note over Dev: 3 weeks local work (4 features + auth fix + DB migration)
    Dev->>Git: git commit -am "WIP" (4,800 lines in 1 commit)
    Dev->>Git: git push origin main
    Git->>CI: Trigger production deployment
```

**Step 2: Outage & Blind Revert Security Regression**

```mermaid
sequenceDiagram
    actor Dev as Feature Developer
    participant Git as Git History
    participant Prod as Production K8s Cluster

    Note over Prod: DB migration locks transactions table (SEV-1)
    Dev->>Git: git revert HEAD
    Note over Git: Entire 4,800-line mega-commit is reverted
    Git->>Prod: Deploy reverted release
    Note over Prod: DB recovers, BUT zero-day auth fix is erased<br/>Bot exploits unpatched auth endpoint 2h later
```

### The Incident
During a major platform release, an engineering team deployed a single 4,800-line commit containing three payment integrations, a blocking database schema migration, and a critical zero-day patch for an authentication bypass. Ten minutes after rollout, the migration locked the `transactions` table, triggering a SEV-1 outage. The incident commander ordered an immediate `git revert HEAD`.

### The Post-Mortem Data
* **Incident ID:** `INC-2024-0903` (SEV-1 Database Lockout & Security Regression)
* **Mean Time to Detect (MTTD):** 10 minutes
* **Mean Time to Resolution (MTTR):** 120 minutes
* **Blast Radius:** 22 minutes of checkout downtime followed by 2 hours of exposed authentication bypass.

### The Root Cause
Because 3 weeks of unrelated work was crammed into a single **"mega-commit"**, `git revert HEAD` could not undo the broken database migration without simultaneously erasing the critical authentication security patch.

### The Fix & Hardening
1. **Enforce Atomic Commits:** Each logical change must be an isolated, independently revertible commit:
   * Commit 1: `fix(auth): patch timing attack on token validator`
   * Commit 2: `feat(db): add concurrent index on orders table`
   * Commit 3: `feat(payment): integrate stripe webhook processor`
2. **Interactive Staging (`git add -p`):** Break multi-concern edits into granular commits before pushing.
3. **CI Diff-Size Gate:** Flag PRs/commits exceeding 500 lines across unrelated directories unless explicitly labeled `refactor`.

---

## 6. Multi-Language Production Code: Pre-Commit Tree & Secret Guard

Deployment scripts and pre-commit hooks must verify that the working tree is clean and no sensitive files (`.env`, `.pem`, private keys) are staged in `.git/index`.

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

// AssertCleanWorkingTree ensures no uncommitted or untracked changes exist before a release.
func AssertCleanWorkingTree(ctx context.Context) error {
	cmd := exec.CommandContext(ctx, "git", "status", "--porcelain")
	var stdout bytes.Buffer
	cmd.Stdout = &stdout

	if err := cmd.Run(); err != nil {
		return fmt.Errorf("failed to execute git status: %w", err)
	}

	if output := strings.TrimSpace(stdout.String()); output != "" {
		return fmt.Errorf("working directory is dirty:\n%s", output)
	}
	fmt.Println("OK: Git working tree is clean and ready for release.")
	return nil
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := AssertCleanWorkingTree(ctx); err != nil {
		fmt.Printf("Release blocked: %v\n", err)
	}
}
```
<!-- slide -->
```typescript
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Asserts that no sensitive files (.env, .pem, keys) are staged in the Git index.
 */
export async function assertNoStagedSecrets(): Promise<void> {
  const { stdout } = await execFileAsync('git', ['diff', '--cached', '--name-only']);
  const stagedFiles = stdout.trim().split('\n').filter(Boolean);

  const forbidden = ['.env', 'id_rsa', 'id_ed25519', '.pem', 'secret'];
  const violations = stagedFiles.filter((file) =>
    forbidden.some((pattern) => file.toLowerCase().includes(pattern))
  );

  if (violations.length > 0) {
    throw new Error(
      `SECURITY VIOLATION: Staged sensitive files:\n${violations.join('\n')}\n` +
      `Run: git restore --staged <file> immediately.`
    );
  }
  console.log('OK: Zero sensitive files detected in staging index.');
}

assertNoStagedSecrets().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
```
<!-- slide -->
```python
import subprocess
import sys

def verify_git_cleanliness() -> bool:
    """Validates that the repository has zero uncommitted changes."""
    res = subprocess.run(["git", "status", "--porcelain"], capture_output=True, text=True)
    if res.returncode != 0:
        sys.stderr.write("Error: Not a git repository or git missing.\n")
        return False

    dirty_files = res.stdout.strip()
    if dirty_files:
        print("BLOCKED: Working tree contains uncommitted edits:")
        print(dirty_files)
        return False

    print("OK: Repository clean. All commits synced.")
    return True

if __name__ == "__main__":
    if not verify_git_cleanliness():
        sys.exit(1)
```
<!-- slide -->
```csharp
using System;
using System.Diagnostics;

public static class GitTreeGuard
{
    public static int Main()
    {
        var psi = new ProcessStartInfo("git", "status --porcelain")
        {
            RedirectStandardOutput = true,
            UseShellExecute = false
        };
        using var proc = Process.Start(psi)!;
        string output = proc.StandardOutput.ReadToEnd().Trim();
        proc.WaitForExit();

        if (proc.ExitCode != 0 || !string.IsNullOrEmpty(output))
        {
            Console.Error.WriteLine($"Release blocked. Dirty tree:\n{output}");
            return 1;
        }
        Console.WriteLine("OK: Working tree is clean.");
        return 0;
    }
}
```
````

---

## 7. Practical Hands-On Verification CLI Workflows (WSL2 / Ubuntu)

### Workflow 1: Observe the `AM` Dual-State Transition
```bash
# 1. Initialize a temporary scratch repo
mkdir -p /tmp/git-workflow-lab && cd /tmp/git-workflow-lab
git init -b main

# 2. Create and stage a new file
echo "PORT=8080" > config.env
git status -s    # ?? config.env (Untracked)
git add config.env
git status -s    # A  config.env (Staged)

# 3. Modify the file AGAIN while staged
echo "DEBUG=true" >> config.env
git status -s    # AM config.env (Staged + Unstaged edits!)
```

### Workflow 2: Compare `git diff` vs. `git diff --staged`
```bash
# Compare unstaged edits against the Staging Index
git diff

# Compare Staging Index against HEAD
git diff --staged
```
**Expected Output (`git diff`):**
```text
diff --git a/config.env b/config.env
@@ -1 +1,2 @@
 PORT=8080
+DEBUG=true
```

### Workflow 3: Stash, Unstage Safely, and Clean Up
```bash
# Stash everything (including untracked files with -u)
git stash push -u -m "wip: temporary config"
git status -s    # Completely clean!

# Pop it back
git stash pop

# Unstage config.env without losing disk edits
git restore --staged config.env
git status -s    # ?? config.env (Disk edits preserved!)

# Clean up
cd ~ && rm -rf /tmp/git-workflow-lab
```

---

## 8. Common Mistakes to Avoid

1. **Running `git add .` before checking `git status`:** Regularly sweeps in `.env` files, debug dumps, and unintended IDE configs.
2. **Using `git commit -am` on new features:** `-a` only stages *already tracked* files—brand-new source files (`??`) are silently omitted, breaking CI builds.
3. **Editing `.gitignore` and expecting already-tracked files to disappear:** You must run `git rm --cached <file>` first.
4. **Running `git restore <file>` when you meant `git restore --staged <file>`:** Omitting `--staged` **permanently destroys** your unstaged working-directory edits.
5. **Committing formatted whitespace + logic fixes in one commit:** Makes `git blame` and code review unreadable; always isolate formatting commits.
6. **Leaving `git stash` entries piled up for months:** Stashes aren't synced to remotes and have no branch context; prefer temporary WIP branches for multi-day work.
7. **Skipping `git diff --staged` before `git commit`:** Always inspect the exact snapshot entering `.git/objects`.

---

## 9. Operational Validation Checkpoint

### Basic Conceptual Questions

<details>
<summary><strong>Q1 [BASIC]: Why `.gitignore` Ignores Files That Are Already Tracked</strong></summary>

**Scenario:** A developer adds `app.log` to `.gitignore`, but `git status` keeps showing `modified: app.log`. Why, and how do you fix it?

**Answer:** `.gitignore` only governs **untracked** files. Once a file is in `.git/index`, Git continues tracking it. Fix it by removing it from the index while keeping it on disk:
```bash
git rm --cached app.log
git commit -m "chore: stop tracking app.log"
```
</details>

<details>
<summary><strong>Q2 [BASIC]: The Danger of `git commit -am`</strong></summary>

**Scenario:** A developer runs `git commit -am "feat: add auth"` and pushes, breaking CI because `auth_service.go` is missing. Why?

**Answer:** `git commit -a` automatically stages modifications and deletions of **already tracked** files, but **never stages newly created untracked files (`??`)**. Always run `git status` and `git add` explicitly.
</details>

<details>
<summary><strong>Q3 [BASIC]: Difference Between `git restore` and `git restore --staged`</strong></summary>

**Answer:**
* `git restore --staged <file>` resets the **Staging Index** from `HEAD` while leaving your **working directory file untouched** (safe unstage).
* `git restore <file>` overwrites your **working directory file** from the Staging Index, **permanently destroying** unstaged local edits.
</details>

<details>
<summary><strong>Q4 [BASIC]: What Does `MM` Mean in `git status -s`?</strong></summary>

**Answer:** Column 1 (`M`) means the file has staged changes relative to `HEAD`. Column 2 (`M`) means you edited the file *again* on disk after running `git add`. Running `git commit` right now will only commit the older staged snapshot, not your newest disk edits.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5 [SCENARIO]: Splitting a Bugfix and Unfinished Refactor in the Same File</strong></summary>

**Scenario:** `billing.py` has a 3-line production bugfix on line 18 and 50 lines of unfinished refactor on lines 120–170. How do you commit *only* the bugfix?

**Answer:** Run `git add -p billing.py`, answer `y` to the line 18 hunk and `n` to the refactor hunks, verify with `git diff --staged`, and commit.
</details>

<details>
<summary><strong>Q6 [SCENARIO]: Emergency Context Switch with Untracked Files</strong></summary>

**Scenario:** You have 3 modified files and 2 brand-new untracked files when a SEV-1 hotfix arrives. A plain `git stash` leaves the untracked files behind. What command shelves everything?

**Answer:** `git stash push -u -m "wip: feature-x"` (the `-u` / `--include-untracked` flag includes untracked files; `-a` also includes ignored files).
</details>

<details>
<summary><strong>Q7 [SCENARIO]: Debugging Why `.gitignore` Isn't Matching a Path</strong></summary>

**Scenario:** You added `*.env` to `.gitignore`, yet `config/.env.local` still appears as untracked. How do you audit which rule is matching or failing?

**Answer:** Run `git check-ignore -v config/.env.local`. Notice `*.env` only matches filenames *ending* in `.env`, not `.env.local`—you need `.env*` or `*.env*`.
</details>

<details>
<summary><strong>Q8 [SCENARIO]: Enforcing Clean Working Trees in a Release Script</strong></summary>

**Scenario:** Your Go/Python release CLI must abort if any tracked or untracked file is dirty. What is the single most reliable Git command to parse?

**Answer:** `git status --porcelain` (or `--porcelain=v2`). It produces stable, machine-parseable output regardless of user locale or Git color/UI settings; an empty stdout means a 100% clean tree.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9 [TRICKY]: Why `git diff` Shows Nothing Even Though `git status` Shows `M  file.go`</strong></summary>

**Answer:** `git diff` with no flags compares **Working Directory vs. Index**. If all changes were already staged (`M `), the working tree matches the index, so `git diff` is empty. Use `git diff --staged` (Index vs. `HEAD`) or `git diff HEAD` (Working Directory vs. `HEAD`).
</details>

<details>
<summary><strong>Q10 [TRICKY]: Recovering a File Deleted Locally with `rm` vs. `git rm`</strong></summary>

**Answer:** If you ran `rm app.go`, the file is still in `.git/index` (` D app.go`); restore it with `git restore app.go`. If you ran `git rm app.go` (`D  app.go`), the deletion is staged—run `git restore --staged --worktree app.go` (or `git reset HEAD app.go && git checkout -- app.go`).
</details>

<details>
<summary><strong>Q11 [TRICKY]: What Happens If You Run `git commit --amend` When the Index Is Empty?</strong></summary>

**Answer:** `git commit --amend` creates a new commit with the **exact same root tree** as `HEAD`, allowing you to edit only the commit message (or pass `--no-edit` to update the committer timestamp).
</details>

<details>
<summary><strong>Q12 [TRICKY]: Can `git add -p` Stage a Brand-New Untracked File?</strong></summary>

**Answer:** No—`git add -p` only patches already-tracked files. To use patch mode on a new file, first register its path with an empty entry in the index using `git add -N <file>` (`--intent-to-add`), then run `git add -p <file>`.
</details>

---

> [!cheatsheet] Basic Local Git Workflow — Master Cheat Sheet
> ### 1. Status Codes (`git status -s`)
> - `??` — Untracked file on disk
> - `A ` / `M ` — Staged new or modified file in `.git/index`
> - ` M` — Modified on disk, not yet staged
> - `MM` / `AM` — Staged, then modified again on disk before committing
> - `UU` — Unmerged conflict requiring resolution
>
> ### 2. Diff Triangle & Surgical Staging
> - `git diff` — Working Tree vs. Staging Index
> - `git diff --staged` — Staging Index vs. `HEAD` (review before every commit)
> - `git diff HEAD` — Working Tree vs. `HEAD`
> - `git add -p <file>` — Stage individual hunks (`y`, `n`, `s`, `e`)
> - `git add -N <file>` — Intent-to-add an untracked file so `git add -p` can inspect it
>
> ### 3. Safe Undo & Production Hygiene Checklist
> - [ ] Unstage accidental additions safely with `git restore --staged <file>` (never `git restore <file>`)
> - [ ] Untrack already-committed files with `git rm --cached <file>` before updating `.gitignore`
> - [ ] Shelve tracked + untracked WIP with `git stash push -u -m "msg"`
> - [ ] Verify ignore rules with `git check-ignore -v <path>`
> - [ ] Keep commits atomic—one logical, revertible change per commit

---

## Interview questions

> [!interview]
> **Why does adding a file to `.gitignore` fail to stop Git from tracking changes to it?**  
> `.gitignore` only applies to **untracked** files. Once a path is recorded in `.git/index`, Git continues tracking modifications to it. You must remove it from the index without deleting it from disk using `git rm --cached <file>` and commit that removal.

> [!interview]
> **What is the difference between `git diff` and `git diff --staged`, and when does `git diff` print nothing even though you edited a file?**  
> `git diff` compares the Working Directory against the Staging Index, whereas `git diff --staged` compares the Staging Index against `HEAD`. If you staged all your edits (`M `), the Working Directory and Index match, so `git diff` returns empty output.

> [!interview]
> **Why is `git commit -am` risky for feature development?**  
> The `-a` flag automatically stages modifications and deletions of **already tracked** files, but silently skips brand-new untracked files (`??`). Pushing a commit created with `-am` frequently breaks CI because new source files were left behind locally.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Basic Local Workflow Quiz](/practice/quiz/learn-git-01-basic-local-workflow/).

<details>
<summary><strong>1. What does the status code <code>MM</code> mean in <code>git status -s</code>?</strong></summary>

The file has staged changes in `.git/index` relative to `HEAD` (first `M`), and was modified again on disk after staging (second `M`).
</details>

<details>
<summary><strong>2. Which command unstages <code>.env.staging</code> without deleting or modifying the file on disk?</strong></summary>

`git restore --staged .env.staging`.
</details>

<details>
<summary><strong>3. How do you stage only a bugfix hunk while leaving an unfinished refactor in the same file unstaged?</strong></summary>

Run `git add -p <file>`, answer `y` to the bugfix hunk and `n` to the refactor hunk(s), then verify with `git diff --staged`.
</details>

<details>
<summary><strong>4. Which command shelves both modified tracked files and brand-new untracked files?</strong></summary>

`git stash push -u -m "wip: message"` (`-u` / `--include-untracked`).
</details>

<details>
<summary><strong>5. How do you check which <code>.gitignore</code> file and line number is ignoring a specific path?</strong></summary>

Run `git check-ignore -v <path>`.
</details>

<details>
<summary><strong>6. Why can't you run <code>git add -p</code> directly on a brand-new untracked file?</strong></summary>

`git add -p` only diffs tracked paths already in `.git/index`. Run `git add -N <file>` (`--intent-to-add`) first, then `git add -p <file>`.
</details>

---

## Summary

- **Two-phase commit transaction:** Curate changes in `.git/index` with `git add -p` and verify them with `git diff --staged` before running `git commit`.
- **Read `git status -s` accurately:** Distinguish staged (`X`) from unstaged (`Y`) states, especially dual-state `MM` and `AM` files.
- **Safe vs. destructive restore:** `git restore --staged` safely updates the Index; `git restore` overwrites working-tree files on disk.
- **Ignore discipline:** `.gitignore` ignores only untracked paths; use `git rm --cached` for already-tracked files and `git check-ignore -v` to debug rules.
- **Next:** Move to [02 · Branching and Merging](../02-branching-and-merging/README.md) to master fast-forward merges, 3-way merge commits, conflict resolution, and branch lifecycles.

---

## 11. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Atomic Commit** | A single, self-contained commit representing one logical change that builds and passes all tests independently. |
| **Working Directory** | Checked-out filesystem files on disk where you edit code in your IDE. |
| **Staging Area (Index)** | Binary map in `.git/index` representing the exact tree snapshot queued for the next `git commit`. |
| **Porcelain Status (`-s`)** | Compact machine/human status showing staged (`X`) and unstaged (`Y`) states per path. |
| **Dual-State (`MM` / `AM`)** | A file that was staged with `git add` and subsequently modified again on disk before committing. |
| **Patch Mode (`git add -p`)** | Interactive hunk-by-hunk staging allowing you to split unrelated changes within the same file. |
| **Intent-to-Add (`git add -N`)** | Registers a brand-new untracked path in the index with empty content so `git add -p` or `git diff` can inspect it. |
| **Unstage (`git restore --staged`)** | Resets the index entry back to `HEAD` without modifying the file on disk. |
| **Stash (`git stash push -u`)** | Temporarily shelves tracked and untracked working-tree modifications onto a local stack. |
| **Untrack (`git rm --cached`)** | Removes a file from `.git/index` while preserving the physical file on disk so `.gitignore` can take effect. |
| **Conventional Commits** | Structured commit message convention (`feat:`, `fix:`, `chore:`) enabling automated changelogs and SemVer. |

---

## Further Reading & Sources

* **Pro Git (2nd Edition) — Chapter 2: Git Basics** — Scott Chacon & Ben Straub ([git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository))
* **Git Reference Manual — `git-restore`, `git-add`, `git-stash`, `gitignore`** ([git-scm.com/docs](https://git-scm.com/docs))
* **Conventional Commits v1.0.0 Specification** ([conventionalcommits.org](https://www.conventionalcommits.org/))

---

## Next Step

Now that you have mastered atomic local commits and staging discipline, proceed to **[02 · Branching and Merging](../02-branching-and-merging/README.md)** to master fast-forward merges, 3-way merge commits, conflict resolution, and the branch lifecycle.
