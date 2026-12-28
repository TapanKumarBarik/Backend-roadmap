# Module 04: Remotes and Collaboration

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 5 of 9** · Prerequisites: Module 01 (Basic Local Workflow), Module 02 (Branching and Merging)

> [!sixty]
> 1. **A remote is just another bare Git repository.** `origin` is a named URL alias pointing to a `--bare` repo with no working directory.
> 2. **Know the three branches in play.** Local `main` (`refs/heads/main`), your local read-only bookmark `origin/main` (`refs/remotes/origin/main`), and the actual `main` on the remote server.
> 3. **`git fetch` is 100% read-only on your working tree.** It downloads objects and updates `origin/*` bookmarks without touching your active branch or files.
> 4. **Set `pull.rebase true`, `rebase.autoStash true`, and `fetch.prune true`.** This eliminates `"Merge branch 'main'"` bubbles and cleans up deleted remote-tracking refs automatically.
> 5. **Watch out for shallow clones (`--depth 1`) in CI.** Default `fetch-depth: 1` breaks `git describe --tags` and `semantic-release` unless you pass `fetch-depth: 0`.

## Roadmap

Confusing `origin/main` with the live remote server—or running raw `git pull` after a rejected push—floods team repositories with `"Merge branch 'main'"` bubbles that break automated SemVer release taggers. Understanding refspecs, tracking refs, and `fetch`-first workflows keeps multi-engineer collaboration clean.

After this lecture you will be able to:
- Distinguish local branches (`refs/heads/`), remote-tracking bookmarks (`refs/remotes/origin/`), and `--bare` server repos.
- Resolve `non-fast-forward` push rejections cleanly using `git fetch` + `git rebase origin/<branch>`.
- Synchronize fork-and-upstream workflows (`origin` vs. `upstream`) and inspect divergence with `git rev-list --left-right --count`.
- Diagnose SSH vs. HTTPS auth trade-offs, refspec mappings, and shallow clone (`--depth 1`) CI failures.

> [!key]
> `git fetch` safely updates your local `origin/*` bookmarks without touching your working tree; always inspect divergence (`git log HEAD..origin/main`) and integrate with `pull.rebase true`.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Git Collaboration:** `git fetch` is safe and read-only; it downloads new objects and updates your **remote-tracking branches** (`origin/main`) without modifying your working files. `git pull` is a composite command: it runs `git fetch` followed immediately by a merge (or rebase). In production engineering, always configure **`git config --global pull.rebase true`** to eliminate recursive `"Merge branch 'main'"` merge bubbles when synchronizing your local branches with upstream changes.

---

## 1. Architectural Mental Model: The Distributed Remote Topography

Git is a decentralized version control system. A remote repository on GitHub, GitLab, or Azure DevOps is not an authoritative master controller; it is simply another clone of the repository's DAG hosted on a remote server (typically as a `--bare` repository with no working directory):

**Part 1: `git fetch` Flow (Read-Only Synchronization)**

```mermaid
flowchart TD
    RemoteRef["Remote Branch<br/>(refs/heads/main)"] -->|git fetch| RemoteTracking["Remote-Tracking Ref<br/>(refs/remotes/origin/main)"]
    RemoteDB["Remote Object Store<br/>(Bare Repo)"] -->|downloads objects| LocalDB["Local Object Store<br/>(.git/objects)"]
    RemoteTracking -.->|upstream tracking| LocalBranch["Local Branch<br/>(refs/heads/main)"]
```

**Part 2: `git push` Flow (Uploading Local Commits)**

```mermaid
flowchart LR
    LocalBranch["Local Branch<br/>(refs/heads/main)"] -->|git push| RemoteRef["Remote Branch<br/>(refs/heads/main)"]
    LocalDB["Local Object Store<br/>(.git/objects)"] -->|uploads commits| RemoteDB["Remote Object Store<br/>(Bare Repo)"]
```

### The Three Branches You Must Track
1. **Local Branch (`main`):** The pointer at `refs/heads/main`. This is where your new commits are recorded.
2. **Remote-Tracking Branch (`origin/main`):** A read-only bookmark at `refs/remotes/origin/main`. It represents where `main` was on the remote server the *last time* you ran `git fetch`.
3. **The Remote Branch (`main` on GitHub):** The real branch pointer living on the remote server's disk.

> [!model]
> Think of `origin/main` as a **cached photograph of the remote server** taken the last time you ran `git fetch`—it never updates on its own over the network until you fetch again.

> [!pitfall]
> **Resolving a `non-fast-forward` push rejection with raw `git pull` (merge mode) or `git push --force`.** Merge-mode `git pull` injects noisy `"Merge branch 'main'"` commits that break SemVer taggers, while `--force` erases teammates' commits—always `git fetch` + `git rebase origin/<branch>` instead.

---

## 2. Taxonomic Reference: Remote Synchronization Commands

| Command | Modifies Working Directory? | Network Call? | Architectural Operation |
| :--- | :--- | :--- | :--- |
| **`git remote -v`** | No | No | Lists configured remote names (`origin`, `upstream`) and fetch/push URLs. |
| **`git fetch origin`** | **NO (100% Safe)** | **Yes** | Downloads new objects from remote; updates `origin/*` bookmarks. |
| **`git pull origin main`** | **YES** | **Yes** | Executes `git fetch`, then runs `git merge origin/main` into local branch. |
| **`git pull --rebase`** | **YES** | **Yes** | Executes `git fetch`, then replays local commits on top of `origin/main`. |
| **`git push origin feature`** | No | **Yes** | Uploads local objects to remote and fast-forwards remote branch pointer. |
| **`git push -u origin <branch>`** | No | **Yes** | Pushes branch and sets up **upstream tracking configuration** in `.git/config`. |
| **`git fetch --prune origin`** | No | **Yes** | Deletes local `origin/*` references for branches deleted on the remote. |

---

## 3. Systematic Breakdown: SSH vs. HTTPS Protocol & Refspecs

| Feature | SSH (`git@github.com:...`) | HTTPS (`https://github.com/...`) |
| :--- | :--- | :--- |
| **Authentication** | Asymmetric Ed25519/RSA key pairs | Personal Access Tokens (PAT), OAuth, or GitHub App tokens |
| **Port** | TCP Port 22 (or 443 via `ssh.github.com`) | TCP Port 443 |
| **Firewall Traversability** | Sometimes blocked on strict corporate proxies | **Universally permitted** across corporate firewalls |
| **Interactive Prompts** | Zero password prompts (managed by `ssh-agent`) | Managed by Git Credential Manager (GCM) or CI token |
| **Recommended Verdict** | **Standard for developer workstations** | **Preferred for CI/CD runners and restricted networks** |

### Understanding Refspecs (`.git/config`)
When you clone a repo, Git writes a **refspec** that maps remote branches to local remote-tracking refs:
```ini
[remote "origin"]
    url = git@github.com:org/backend-api.git
    fetch = +refs/heads/*:refs/remotes/origin/*
```
The `+` allows non-fast-forward updates to your local `origin/*` cache during `fetch` (for example, when a teammate force-pushes a PR branch).

---

## 4. Real-World Production Examples

### Example 1: Resolving a `non-fast-forward` Push Rejection Cleanly
**Scenario:** You commit a Prometheus metrics fix locally on `feature-obs`, run `git push`, and GitHub rejects it (`! [rejected] non-fast-forward`) because a teammate pushed a commit to `feature-obs` 5 minutes ago.
**Clean Resolution (Zero Merge Bubbles):**
```bash
# 1. Safely download teammate's commits into origin/feature-obs
git fetch origin

# 2. Inspect what they pushed before integrating
git log HEAD..origin/feature-obs --oneline
git diff HEAD...origin/feature-obs

# 3. Replay your local commit on top of their work
git rebase origin/feature-obs

# 4. Push cleanly as a fast-forward
git push
```

### Example 2: Fork-and-Upstream Collaboration (`origin` vs. `upstream`)
**Scenario:** In open-source or strict enterprise repos, you push to your personal fork (`origin`), while the canonical team repo is `upstream`. Your fork's `main` falls 40 commits behind `upstream/main`.
```bash
# 1. Register the canonical repo once
git remote add upstream git@github.com:acme-corp/core-platform.git

# 2. Sync your local main with upstream and update your fork
git fetch upstream
git switch main
git rebase upstream/main
git push origin main
```

### Example 3: CI/CD Shallow Clones (`--depth 1`) & Release Versioning Pitfalls
**Scenario:** To speed up CI builds on a 2 GB monorepo, GitHub Actions uses `actions/checkout@v4` with default **`fetch-depth: 1`** (a shallow clone containing only the tip commit). Suddenly, `semantic-release` and `git describe --tags` fail with `fatal: No names found, cannot describe anything.`
**Root Cause:** A shallow clone only downloads 1 commit and omits historical tags and parent commits needed to compute SemVer bumps or SonarQube `new code` diffs.
**Fix:** Use `fetch-depth: 0` in release/lint CI jobs, or `git fetch --unshallow` when full history is required.

---

## 5. Production War Story (`INC-2024-1201`): The Default `git pull` Merge Bubble Outage

**Step 1: Divergent Pushes & Default `git pull` Merge**

```mermaid
sequenceDiagram
    actor DevA as Developer Alice
    actor DevB as Developer Bob
    participant Origin as GitHub (origin/main)

    Note over DevA,DevB: Both pull at 09:00 (Commit 100)
    DevA->>Origin: git push origin main (Commit 101)
    DevB->>Origin: git push (has Commit 102 locally)
    Origin-->>DevB: Rejected (non-fast-forward)
    Note over DevB: Runs raw "git pull" (defaults to 3-way merge)
    DevB->>Origin: Pushes "Merge branch main of github.com"
```

**Step 2: Merge Bubble Accumulation Breaks Release Tagger**

```mermaid
sequenceDiagram
    participant Origin as GitHub (origin/main)
    participant CI as Release Tagger

    Note over Origin: 20 developers repeat this 50 times in 2 days
    Origin->>CI: Trigger semantic-release tagger
    Note over CI: Parses linear commit history
    Note over CI: 120 merge bubbles break version tagger (SEV-1)
```

### The Incident
During an active sprint with 25 backend engineers pushing to a shared repository, the automated CI release engine (which parsed Conventional Commits to compute SemVer bumps) crashed. Over 120 spurious commits titled `"Merge branch 'main' of https://github.com/..."` flooded the DAG.

### The Post-Mortem Data
* **Incident ID:** `INC-2024-1201` (SEV-1 Automated Continuous Delivery Failure)
* **Mean Time to Detect (MTTD):** 25 minutes
* **Mean Time to Resolution (MTTR):** 40 minutes

### The Root Cause
By default on older Git configurations, running `git pull` after a rejected push executes `git fetch` + `git merge`, creating an extraneous merge commit every time local and remote commits diverge.

### The Fix & Hardening
1. **Configure Git to Rebase on Pull Globally:**
   ```bash
   git config --global pull.rebase true
   git config --global rebase.autoStash true
   git config --global fetch.prune true
   ```
2. **Enforce Pull Request Workflows:** Lock `main` against direct pushes so all changes enter through reviewed, CI-verified PRs.

---

## 6. Multi-Language Production Code: Inspecting Remote Divergence

Release scripts must check whether the local branch is behind `origin/<branch>` before building or tagging a production artifact.

````carousel
```go
package main

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"strconv"
	"strings"
	"time"
)

// CheckRemoteDivergence returns commits ahead and behind origin/<branch>.
func CheckRemoteDivergence(ctx context.Context, branch string) (ahead, behind int, err error) {
	if err := exec.CommandContext(ctx, "git", "fetch", "origin", branch).Run(); err != nil {
		return 0, 0, fmt.Errorf("git fetch failed: %w", err)
	}

	revCmd := exec.CommandContext(ctx, "git", "rev-list", "--left-right", "--count",
		fmt.Sprintf("%s...origin/%s", branch, branch))
	var out bytes.Buffer
	revCmd.Stdout = &out
	if err := revCmd.Run(); err != nil {
		return 0, 0, fmt.Errorf("git rev-list failed: %w", err)
	}

	fields := strings.Fields(out.String())
	if len(fields) == 2 {
		ahead, _ = strconv.Atoi(fields[0])
		behind, _ = strconv.Atoi(fields[1])
	}
	return ahead, behind, nil
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	ahead, behind, err := CheckRemoteDivergence(ctx, "main")
	if err != nil {
		fmt.Printf("Notice: %v\n", err)
		return
	}
	fmt.Printf("[Sync Status] Ahead: %d | Behind: %d\n", ahead, behind)
}
```
<!-- slide -->
```typescript
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Validates that the local branch is not behind origin/<branch>.
 */
export async function assertUpToDate(branch = 'main'): Promise<void> {
  await execFileAsync('git', ['fetch', 'origin', branch]);
  const { stdout } = await execFileAsync('git', ['rev-list', '--count', `HEAD..origin/${branch}`]);
  const behindCount = parseInt(stdout.trim(), 10);

  if (behindCount > 0) {
    throw new Error(
      `Release Blocked: Behind origin/${branch} by ${behindCount} commits.\n` +
      `Run: git pull --rebase`
    );
  }
  console.log('OK: Zero pending upstream commits.');
}
```
<!-- slide -->
```python
import subprocess
import sys

def check_remote_sync(branch: str = "main") -> bool:
    """Checks if local repository is behind origin/<branch>."""
    subprocess.run(["git", "fetch", "origin", branch], check=True)
    res = subprocess.run(
        ["git", "rev-list", "--count", f"HEAD..origin/{branch}"],
        capture_output=True, text=True, check=True
    )
    behind = int(res.stdout.strip())
    if behind > 0:
        print(f"BLOCKED: Local branch is behind origin/{branch} by {behind} commits.")
        return False
    print(f"OK: Synchronized with origin/{branch}.")
    return True

if __name__ == "__main__":
    if not check_remote_sync():
        sys.exit(1)
```
<!-- slide -->
```csharp
using System;
using System.Diagnostics;

public static class RemoteSyncChecker
{
    public static int Main(string[] args)
    {
        string branch = args.Length > 0 ? args[0] : "main";
        Process.Start(new ProcessStartInfo("git", $"fetch origin {branch}") { UseShellExecute = false })!.WaitForExit();

        var psi = new ProcessStartInfo("git", $"rev-list --count HEAD..origin/{branch}")
        {
            RedirectStandardOutput = true,
            UseShellExecute = false
        };
        using var proc = Process.Start(psi)!;
        int behind = int.Parse(proc.StandardOutput.ReadToEnd().Trim());
        proc.WaitForExit();

        if (behind > 0)
        {
            Console.Error.WriteLine($"Blocked: Behind origin/{branch} by {behind} commit(s).");
            return 1;
        }
        Console.WriteLine($"OK: Up to date with origin/{branch}.");
        return 0;
    }
}
```
````

---

## 7. Practical Hands-On Verification CLI Workflows (WSL2 / Ubuntu)

Simulate a real remote server locally using a `--bare` repository—no GitHub account required!

### Workflow 1: Simulate a Remote Server & Upstream Tracking
```bash
# 1. Create a bare remote repository (acts like GitHub)
mkdir -p /tmp/git-remote-lab && cd /tmp/git-remote-lab
git init --bare -b main origin.git

# 2. Clone it as Developer Alice
git clone /tmp/git-remote-lab/origin.git alice-repo
cd alice-repo
echo "v1" > app.txt && git add app.txt && git commit -m "init: v1"
git push -u origin main

# 3. Inspect remote & tracking configuration
git remote -v
git branch -vv
# Output: * main <sha> [origin/main] init: v1
```

### Workflow 2: Safe Synchronization with `fetch` & `rev-list`
```bash
# 1. Clone as Developer Bob and push a new commit
cd /tmp/git-remote-lab
git clone /tmp/git-remote-lab/origin.git bob-repo
cd bob-repo && echo "v2" >> app.txt && git commit -am "feat: v2" && git push

# 2. Back in Alice's repo: fetch safely WITHOUT modifying working tree
cd /tmp/git-remote-lab/alice-repo
git fetch origin
git log HEAD..origin/main --oneline
git rev-list --left-right --count HEAD...origin/main   # Output: 0  1 (0 ahead, 1 behind)

# 3. Integrate cleanly via rebase
git rebase origin/main
```

### Workflow 3: Prune Stale Remote Refs & Clean Up
```bash
git fetch origin --prune
cd ~ && rm -rf /tmp/git-remote-lab
```

---

## 8. Common Mistakes to Avoid

1. **Running `git pull` with dirty uncommitted files and without `rebase.autoStash`:** Causes mid-pull merge/rebase failures.
2. **Confusing `origin/main` with `main`:** `origin/main` is a local cached bookmark; it only updates when you run `git fetch` or `git pull`.
3. **Resolving `non-fast-forward` push rejections with `git push --force`:** Overwrites teammates' commits; always `git fetch` + `git rebase origin/<branch>` first.
4. **Forgetting `git fetch --prune`:** Leaves dozens of ghost `origin/feature-*` branches cluttering `git branch -r` long after PRs are merged.
5. **Using shallow clones (`--depth 1`) in release/versioning CI jobs:** Breaks `git describe`, `semantic-release`, and coverage diff tools.
6. **Hardcoding HTTPS Personal Access Tokens inside `.git/config` URLs:** Stores plaintext credentials on disk; use `ssh-agent` or a credential helper (`gh auth setup-git`).
7. **Pushing directly to `main` in team repositories:** Bypasses CI checks and peer review; protect `main` and collaborate via feature branches + PRs.

---

## 9. Operational Validation Checkpoint

### Basic Conceptual Questions

<details>
<summary><strong>Q1 [BASIC]: The "Push Rejected (non-fast-forward)" Error</strong></summary>

**Scenario:** `git push origin main` fails with `! [rejected] main -> main (non-fast-forward)`. What is the cleanest way to resolve this without force-pushing or creating merge bubbles?

**Answer:**
```bash
git fetch origin
git rebase origin/main
git push origin main
```
`fetch` updates `origin/main`, `rebase` replays your local commits on top of `origin/main`, and `push` succeeds as a clean fast-forward.
</details>

<details>
<summary><strong>Q2 [BASIC]: What Does `git push -u` Actually Do?</strong></summary>

**Answer:** `-u` (`--set-upstream`) records the tracking relationship in `.git/config` (`remote = origin` and `merge = refs/heads/<branch>`), allowing future bare `git push` and `git pull` commands on that branch without specifying remote/branch names.
</details>

<details>
<summary><strong>Q3 [BASIC]: Pruning Stale Remote-Tracking Branches</strong></summary>

**Answer:** `git fetch` does not delete `refs/remotes/origin/*` when branches are deleted on GitHub. Run `git fetch --prune origin` (or set `git config --global fetch.prune true`) to purge stale remote-tracking refs.
</details>

<details>
<summary><strong>Q4 [BASIC]: `git fetch` vs. `git pull`</strong></summary>

**Answer:** `git fetch` is 100% read-only on your working tree and local branches—it only downloads objects and updates `refs/remotes/origin/*`. `git pull` runs `git fetch` followed immediately by `git merge` (or `git rebase` if `pull.rebase` is true).
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5 [SCENARIO]: Checking How Many Commits Local Is Ahead/Behind Without Merging</strong></summary>

**Answer:** Run `git fetch origin && git rev-list --left-right --count HEAD...origin/main`. It prints `<ahead> <behind>` (e.g., `2 5`) cleanly for scripts and prompts.
</details>

<details>
<summary><strong>Q6 [SCENARIO]: Syncing a Fork (`origin`) with an Upstream Repo (`upstream`)</strong></summary>

**Answer:** Add `git remote add upstream <url>`, then run `git fetch upstream && git switch main && git rebase upstream/main && git push origin main`.
</details>

<details>
<summary><strong>Q7 [SCENARIO]: Why `git diff origin/main` Showed Nothing Even Though a Teammate Just Pushed</strong></summary>

**Answer:** `origin/main` is a local bookmark that does not auto-refresh over the network. You must run `git fetch origin` first to update `refs/remotes/origin/main` before diffing.
</details>

<details>
<summary><strong>Q8 [SCENARIO]: Fixing Broken `git describe` / SemVer Tagging in GitHub Actions</strong></summary>

**Answer:** `actions/checkout` defaults to `fetch-depth: 1` (shallow clone), which omits tags and commit history. Set `fetch-depth: 0` in the checkout step.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9 [TRICKY]: Deleting a Remote Branch (`git push origin --delete feature`)</strong></summary>

**Answer:** Deleting a local branch (`git branch -d`) does not delete the remote branch. To delete it on GitHub/GitLab, run `git push origin --delete feature` (or the legacy refspec syntax `git push origin :feature`).
</details>

<details>
<summary><strong>Q10 [TRICKY]: What Is a `--bare` Repository on a Git Server?</strong></summary>

**Answer:** A bare repository (`git init --bare`) contains *only* the contents of `.git/` (`objects/`, `refs/`, `HEAD`, `config`) and **no working directory**. Remote servers use bare repos so `git push` never collides with checked-out files on disk.
</details>

<details>
<summary><strong>Q11 [TRICKY]: Pushing to a Remote Branch with a Different Name</strong></summary>

**Answer:** Use refspec syntax `git push origin local-branch:remote-branch` (e.g., `git push origin hotfix-v2:main`).
</details>

<details>
<summary><strong>Q12 [TRICKY]: Why `git pull --rebase` Can Still Cause Conflicts—and How `rerere` Helps</strong></summary>

**Answer:** `git pull --rebase` replays each local commit one by one onto `origin/main`. If 3 local commits touch the same lines as incoming commits, you resolve per commit. Enabling `git config --global rerere.enabled true` caches conflict resolutions so repeated patterns resolve automatically.
</details>

---

> [!cheatsheet] Remotes & Collaboration — Master Cheat Sheet
> ### 1. Recommended Global Git Config
> - `git config --global pull.rebase true` — Rebase local commits instead of creating merge bubbles on `git pull`
> - `git config --global rebase.autoStash true` — Automatically stash/pop dirty edits during rebase
> - `git config --global fetch.prune true` — Remove stale `origin/*` refs when remote branches are deleted
>
> ### 2. Safe Sync & Divergence Inspection
> - `git remote -v` / `git branch -vv` — Inspect configured remote URLs and upstream tracking branches
> - `git fetch origin --prune` — Read-only download of objects and remote-tracking refs
> - `git log HEAD..origin/main --oneline` — Preview incoming commits before integrating
> - `git rev-list --left-right --count HEAD...origin/main` — Print `<ahead> <behind>` counts
>
> ### 3. Pushing, Forks & Hygiene Checklist
> - [ ] Push new branches with `git push -u origin <branch>` to save upstream tracking
> - [ ] Delete remote branches with `git push origin --delete <branch>` after PR merge
> - [ ] Sync forks with `git fetch upstream && git rebase upstream/main && git push origin main`
> - [ ] Set `fetch-depth: 0` in CI release/SemVer jobs (avoid `--depth 1` shallow clone tag errors)

---

## Interview questions

> [!interview]
> **What is the difference between `git fetch` and `git pull`, and why is `git fetch` considered 100% safe?**  
> `git fetch` only downloads new objects from the remote and updates your local read-only `refs/remotes/origin/*` bookmarks—it never touches your working directory, staging index, or `HEAD`. `git pull` runs `git fetch` followed immediately by `git merge` (or `git rebase`), which mutates your active branch and can trigger conflicts.

> [!interview]
> **Why does `actions/checkout` with default `fetch-depth: 1` break `git describe --tags` or `semantic-release` in CI?**  
> `fetch-depth: 1` performs a shallow clone containing only the single tip commit, omitting historical commits and release tags. Tools that compute SemVer bumps or coverage diffs need full DAG history (`fetch-depth: 0` or `git fetch --unshallow`).

> [!interview]
> **Why do Git servers (GitHub, GitLab) store repositories using `git init --bare`?**  
> A bare repository contains only `.git/` metadata (`objects/`, `refs/`, `HEAD`, `config`) and has no checked-out working tree. If a server had a working directory, incoming `git push` updates to the active branch would collide with files on disk.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Remotes & Collaboration Quiz](/practice/quiz/learn-git-04-remotes-and-collaboration/).

<details>
<summary><strong>1. Where does Git store your local read-only bookmark of <code>origin</code>'s <code>main</code> branch?</strong></summary>

`refs/remotes/origin/main` (updated only when you run `git fetch` or `git pull`).
</details>

<details>
<summary><strong>2. What is the cleanest way to resolve a <code>non-fast-forward</code> push rejection without merge bubbles or force-pushing?</strong></summary>

Run `git fetch origin`, `git rebase origin/<branch>`, and then `git push`.
</details>

<details>
<summary><strong>3. What does <code>git push -u origin feature</code> do?</strong></summary>

It pushes `feature` and writes the upstream tracking configuration (`remote` and `merge` entries) into `.git/config` so future bare `git push` / `git pull` commands work without arguments.
</details>

<details>
<summary><strong>4. Which command cleans up stale local <code>origin/*</code> refs for branches already deleted on GitHub?</strong></summary>

`git fetch --prune origin` (or setting `git config --global fetch.prune true`).
</details>

<details>
<summary><strong>5. How do you delete a branch on the remote server after deleting it locally?</strong></summary>

`git push origin --delete <branch>`.
</details>

<details>
<summary><strong>6. What does <code>git rev-list --left-right --count HEAD...origin/main</code> output?</strong></summary>

Two tab-separated numbers: how many commits `HEAD` is ahead of `origin/main`, followed by how many commits `HEAD` is behind `origin/main`.
</details>

---

## Summary

- **Distributed bare repos:** Remotes are `--bare` Git repositories; `origin/*` refs are local read-only bookmarks updated only on `fetch`.
- **`fetch` before `rebase`:** Use `git fetch` to inspect incoming commits safely, and configure `pull.rebase true` + `fetch.prune true` to prevent merge bubbles.
- **Push & fork hygiene:** Set upstream tracking with `git push -u`, sync forks via `upstream`, and clean up remote branches with `git push origin --delete`.
- **CI/CD awareness:** Prefer HTTPS/tokens in restricted runners and pass `fetch-depth: 0` when release tools need full tag history.
- **Next:** Move to [05 · Pull Requests and Code Review](../05-pull-requests-and-code-review/README.md) to master PR lifecycles, review etiquette, draft PRs, and branch protection policies.

---

## 11. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Remote (`origin`)** | A named URL alias pointing to a hosted bare repository (e.g., GitHub, GitLab, Azure DevOps). |
| **Bare Repository** | A Git repository initialized with `--bare` containing only `.git/` metadata and no working directory. |
| **Remote-Tracking Ref** | Read-only local bookmark (`refs/remotes/origin/main`) recording where the remote branch was at last `fetch`. |
| **`git fetch`** | Safe, read-only network sync that downloads new objects and updates `origin/*` bookmarks without touching `HEAD`. |
| **`git pull --rebase`** | Composite command executing `git fetch` followed by `git rebase origin/<branch>`, avoiding merge bubbles. |
| **Upstream Tracking (`-u`)** | `.git/config` association linking a local branch to a remote branch so bare `git push`/`pull` work automatically. |
| **Refspec** | Mapping rule (`+refs/heads/*:refs/remotes/origin/*`) controlling how remote refs map to local refs during fetch/push. |
| **Non-Fast-Forward Rejection** | Server refusal when your push would overwrite remote commits you haven't integrated locally yet. |
| **Prune (`--prune`)** | Deleting stale local `refs/remotes/origin/*` bookmarks for branches already deleted on the remote server. |
| **Shallow Clone (`--depth N`)** | Partial clone downloading only the latest `N` commits; fast for CI builds, but omits full tag/blame history. |

---

## Further Reading & Sources

* **Pro Git (2nd Edition) — Chapter 2.5: Working with Remotes & Chapter 5: Distributed Git** ([git-scm.com/book/en/v2/Git-Basics-Working-with-Remotes](https://git-scm.com/book/en/v2/Git-Basics-Working-with-Remotes))
* **Git Reference Manual — `git-fetch`, `git-pull`, `git-push`, `git-remote`** ([git-scm.com/docs](https://git-scm.com/docs))
* **GitHub Docs — About `actions/checkout` Shallow Clones** ([docs.github.com/en/actions](https://docs.github.com/en/actions))

---

## Next Step

Now that you understand remotes, tracking branches, and collaborative workflows, proceed to **[05 · Pull Requests and Code Review](../05-pull-requests-and-code-review/README.md)** to master PR lifecycles, review etiquette, draft PRs, and branch protection policies.
