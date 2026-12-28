# Module 05: Pull Requests and Code Review

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 6 of 9** · Prerequisites: [Module 02 (Branching and Merging)](../02-branching-and-merging/README.md), [Module 04 (Remotes and Collaboration)](../04-remotes-and-collaboration/README.md)

> [!sixty]
> 1. **A Pull Request is a forging-layer quality gate, not a core Git primitive.** It wraps `git diff <base>...<head>` (three-dot diff from `merge-base`) with CI checks, `CODEOWNERS` sign-off, and branch protection.
> 2. **Keep PRs under 400 LOC.** Defect-detection drops sharply above 400 lines while review time and WIP queue depth ($L = \lambda \cdot W$) explode.
> 3. **Choose the right merge strategy.** Use **Squash & Merge** for noisy feature branches, **Rebase & Merge** for bisectable atomic commits, and **`--no-ff`** for long-lived release branches so `merge-base` advances.
> 4. **Stale CI is a silent trunk-breaker.** Always enable *"Require branches to be up to date before merging"* or a **Merge Queue** so PRs are tested against the latest `main`.
> 5. **Standardize review prefixes (`blocking:`, `nit:`, `question:`).** Clear intent eliminates review ping-pong and prevents blocking merges over style preferences.

## Roadmap

Dropping 1,400-line PRs, bypassing branch protection with admin overrides, or merging stale green CI checks after `main` has moved are the fastest ways to break production trunk. Treating PRs as small, verifiable engineering publications keeps review throughput high and regressions low.

After this lecture you will be able to:
- Explain how three-dot PR diffs (`main...feat/x`), `CODEOWNERS`, and branch protection rules enforce trunk integrity.
- Model review queue latency with Little's Law ($L = \lambda \cdot W$) and decompose large changes into stacked PRs.
- Compare **Squash & Merge**, **Rebase & Merge**, and **`--no-ff`** merge commits—including their rollback and long-lived branch trade-offs.
- Prevent stale-CI breaks and post-approval unreviewed pushes using Merge Queues and *"Dismiss stale approvals"*.

> [!key]
> A Pull Request is an **engineering publication and quality gate**: keep diffs under 400 LOC, enforce `CODEOWNERS` and up-to-date CI via branch protection, and never use admin overrides to bypass failing checks.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Pull Requests:** A Pull Request is not a code dumping ground; it is an **engineering publication**. Keep PRs small and focused ($< 400$ lines of code). Provide a clear problem statement, testing evidence, and architectural justification. Never bypass branch protection rules with administrative privileges; an automated test failure in CI is not an obstacle to be bypassed, but a production incident prevented.

---

## 1. What a Pull Request Is, and What It Isn't

A Pull Request (or GitLab Merge Request) is not a native Git core primitive—`git` itself only knows about commits, branches, refs, and `git request-pull`. Rather, a PR is a **forging-layer state machine** hosted by GitHub, GitLab, or Bitbucket that wraps a `git diff <base>...<head>` in a reviewable discussion thread, automated status checks, and branch protection policies.

Consider a backend payments team deploying 25 times per day. Without PR gates, any engineer pushing to `main` could ship an unindexed SQL query or a breaking API contract. With PRs, every change is isolated on a short-lived topic branch, validated by CI in an ephemeral environment, and peer-reviewed before entering `main`.

| Term | Precise Meaning | Example |
| :--- | :--- | :--- |
| **Pull Request (PR)** | A proposal to merge commits from a head branch into a base branch, gated by checks and reviews | Merging `feat/idempotency-key` into `main` after 2 approvals |
| **Three-Dot Diff (`A...B`)** | Diff between the merge-base of `A` and `B` and the tip of `B` (what PRs actually display) | `git diff main...feat/payments` |
| **`CODEOWNERS` File** | Path-based ownership manifest that auto-assigns mandatory reviewers for sensitive directories | `/db/migrations/ @company/dba-team` |
| **Merge Queue** | Serialized CI verification queue that tests PRs against the *combined* future state of `main` | GitHub Merge Queue testing PR #101 + PR #102 together |
| **Stacked PRs** | A chain of small, dependent PRs (`pr-1` -> `pr-2` -> `pr-3`) that break a 1,500-LOC feature into reviewable slices | Splitting schema, service logic, and API handler into 3 PRs |

### Why It Matters

1. **Defect Containment Before Trunk Pollution:** Catching a bug in PR review costs ~15 minutes of local context switching; catching it after merge to `main` triggers rollbacks, incident bridges, and blocked teammates.
2. **Knowledge Distribution & Bus Factor:** Structured code review spreads architectural context across the team so no single engineer owns a "black box" microservice.
3. **Auditability & Compliance (SOC 2 / ISO 27001):** Branch protection rules enforce separation of duties—no single engineer can author, approve, and deploy unreviewed code to production.

> [!model]
> Think of a Pull Request as a **pre-flight airworthiness gate**: `git diff main...feat` is the manifest, CI is the automated instrument check, `CODEOWNERS` are the domain inspectors, and a Merge Queue ensures two planes aren't cleared onto the same runway using stale weather data.

> [!pitfall]
> **Squash-merging long-lived branches (`develop` -> `main`).** Because Squash & Merge writes a brand-new single commit on `main` without `develop` as a second parent, Git's `merge-base` never advances—causing the exact same merge conflicts to reappear on every future release. Always use `--no-ff` for long-lived branches.

---

## 2. Anatomy: The Pull Request Quality Gateway & Merge Strategies

**Part 1: PR Creation & Quality Gates**

```mermaid
flowchart TD
    DevCommit["Atomic Commits<br/>(feat/payments)"] --> OpenPR["Open PR against main"]
    OpenPR --> Lint["Linter & Format"] --> Tests["Unit & Integration Tests"] --> Security["Secret & Dep Scan"]
    OpenPR --> PeerReview["Peer Reviewer Approval"] --> CodeOwners["CODEOWNERS Sign-off"]
```

**Part 2: Merge Gate & Production Deployment**

```mermaid
flowchart TD
    MergeGate{"All Checks Green &<br/>Approvals Met?"} -->|Changes Requested| Rework["Return to PR Author"]
    MergeGate -->|Approved| SquashMerge["Squash & Merge to main"]
    SquashMerge --> DeployWebhook["Deploy Webhook to K8s CD"]
```

### PR Merge Methods Compared

| Merge Method | Git Mechanics | Commit History on `main` | Rollback Ergonomics | Recommended Production Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Squash and Merge** | Combines all branch commits into **one single commit** on `main` | **Clean, linear history**; 1 commit per PR | **Trivial** (`git revert <hash>`) | **STANDARD FOR FEATURE WORK.** Collapses WIP commits cleanly. |
| **Rebase and Merge** | Replays individual commits on top of `main` without merge commit | Linear history; preserves individual commits | Complex (requires reverting multiple commits) | Long-lived projects requiring granular commit-by-commit bisecting. |
| **Create a Merge Commit** (`--no-ff`) | Creates a 3-way merge commit with two parents | Non-linear DAG with branching bubbles | Simple (`git revert -m 1 <hash>`) | Large multi-service monorepo releases and epic branch merges. |

### Code Review Comment Prefixes

| Prefix | Semantic Meaning | Must Author Address Before Merge? | Example |
| :--- | :--- | :--- | :--- |
| **`blocking:`** | Critical architectural flaw, security hole, or bug | **YES (Mandatory)** | `blocking: This endpoint lacks rate limiting; vulnerable to DDoS.` |
| **`nit:`** | Minor cosmetic, naming, or style suggestion | No (Author's discretion) | `nit: Consider renaming 'userData' to 'user' for consistency.` |
| **`question:`** | Seeking clarification or context | Yes (Requires reply) | `question: Why did we choose Redis over in-memory sync.Map here?` |
| **`suggestion:`** | Proposed optimization or cleaner alternative | No | `suggestion: You can use strings.Cut here instead of Split.` |
| **`praise:`** | Positive feedback acknowledging good engineering | No | `praise: Clean implementation of the circuit breaker pattern!` |

> [!WARNING]
> **The #1 PR Trap: Semantic Drift Between Stale CI and Advancing `main`.**  
> If PR #101 passes CI at 09:00 against `main` commit `A`, and PR #102 merges at 09:30 creating `main` commit `B`, PR #101's green checkmark is **logically stale**. Without **"Require branches to be up to date before merging"** or a **Merge Queue**, merging PR #101 at 10:00 can break `main` even though both PRs individually had green CI!

---

## 3. Mathematical Model: Review Latency, Batch Size & Queueing Theory

Code review is a human queueing system. We can model PR review throughput using **Little's Law** and **defect-detection decay**:

$$L = \lambda \cdot W$$

Where:
- $L$ = Average number of open PRs waiting in the review queue (WIP).
- $\lambda$ = Arrival rate of new PRs (PRs/day).
- $W$ = Average review cycle time (time from PR opened to merged, in days).

Empirically (SmartBear / Cisco study of 2,500+ reviews), reviewer defect-detection effectiveness drops sharply once a PR exceeds **400 lines of code (LOC)**:

$$\text{Defect Density Detected}(S) \approx D_0 \cdot e^{-k \cdot \max(0, S - 200)}$$

And review time scales super-linearly with PR size $S$ due to cognitive context-switching:

$$T_{\text{review}}(S) \approx T_{\text{base}} + \alpha \cdot S^{1.3}$$

### Worked Numerical Example

Suppose a team of 6 backend engineers opens $\lambda = 12$ PRs/day:
- **Scenario A (Large PRs, $S = 900$ LOC):** Each review takes 2.5 hours of reviewer focus, plus 1.5 days of calendar ping-pong ($W = 2.0$ days). By Little's Law, $L = 12 \times 2.0 = 24$ open PRs sitting in review at any time—4 stale PRs per engineer, constant merge conflicts.
- **Scenario B (Small Stacked PRs, $S = 180$ LOC):** Each review takes 15 minutes, reviewed within 2 hours ($W = 0.25$ days). Now $L = 12 \times 0.25 = 3$ open PRs across the entire team, cutting merge conflicts by $87.5\%$.

---

## 4. Metrics & Percentiles

| Metric | Meaning | Alert When |
| :--- | :--- | :--- |
| **PR Size (LOC changed)** | Sum of insertions + deletions (excluding lockfiles/generated code) | `p90 > 400 LOC` |
| **Time to First Review (TTFR)** | Time from `Ready for Review` to first substantive human comment | `p50 > 4 hours` or `p95 > 24 hours` |
| **PR Cycle Time** | Time from PR creation to merge | `p95 > 48 hours` |
| **Review Ping-Pong Rounds** | Number of `Changes Requested` -> re-review cycles | `p90 > 2 rounds` |
| **CI Flake / Re-run Rate** | Percentage of PRs requiring manual CI re-runs on green code | `> 5%` of runs |
| **Stale PR Count** | Open non-draft PRs with zero activity for $> 7$ days | `> 3 per team` |

### Worked Example: Calculating Team Review Capacity

Your team merges 30 PRs/week, requiring 2 approvals per PR = **60 review slots/week**. With 5 engineers, each engineer must complete **12 reviews/week** (~2.4/day). If PRs average 180 LOC (~15 min/review), review load is **36 min/day/engineer** (7.5% of an 8-hour day). If PRs bloat to 800 LOC (~75 min/review), review load explodes to **3 hours/day/engineer**, causing reviewers to rubber-stamp `"LGTM"` without reading.

---

## 5. Real-World Production Examples

### Real-World Example 1: Enforcing Domain Boundaries with `.github/CODEOWNERS`

In a multi-service monorepo, database migrations, Terraform IAM policies, and auth middleware require specialist sign-off even if a product engineer opens the PR.

```text
# .github/CODEOWNERS
# Default owner for everything
*                           @company/platform-core

# Database schema migrations require DBA sign-off
/db/migrations/             @company/dba-team
*.sql                       @company/dba-team

# Security-critical authentication and cryptographic paths
/services/auth/             @company/security-eng
/pkg/crypto/                @company/security-eng

# CI/CD pipelines and branch-protection workflows
/.github/workflows/         @company/devsecops
```

Combine this with GitHub's **"Require review from Code Owners"** so no migration can merge without `@company/dba-team` approval.

### Real-World Example 2: Splitting a 1,200-LOC Feature into Stacked PRs

Instead of opening one 1,200-LOC PR that sits unreviewed for 5 days, stack 3 dependent PRs:

```bash
# PR 1: Database schema + migration (120 LOC) -> base: main
git switch -c feat/invoices-schema main
# ... add migration 0042_create_invoices.sql ...
git commit -am "feat(db): add invoices table migration"
gh pr create --base main --title "feat(db): add invoices table (1/3)"

# PR 2: Domain repository + unit tests (280 LOC) -> base: feat/invoices-schema
git switch -c feat/invoices-repo feat/invoices-schema
# ... add InvoiceRepository + tests ...
git commit -am "feat(invoices): implement repository layer"
gh pr create --base feat/invoices-schema --title "feat(invoices): repository layer (2/3)"

# PR 3: HTTP handler + OpenAPI spec (210 LOC) -> base: feat/invoices-repo
git switch -c feat/invoices-api feat/invoices-repo
# ... add POST /v1/invoices handler ...
git commit -am "feat(api): expose POST /v1/invoices endpoint"
gh pr create --base feat/invoices-repo --title "feat(api): POST /v1/invoices (3/3)"
```

Once PR 1 merges into `main`, rebase PR 2 onto `main` (`git rebase --onto main feat/invoices-schema feat/invoices-repo`) and change PR 2's base branch on GitHub to `main`.

### Real-World Example 3: Automated PR Size & Lockfile Labeling in CI

Use GitHub Actions to auto-label PRs and warn when a PR exceeds 400 non-generated lines:

```yaml
# .github/workflows/pr-size-gate.yml
name: PR Size Gate
on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  check-size:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Measure non-generated diff size
        run: |
          CHANGED=$(git diff --numstat origin/${{ github.base_ref }}...HEAD -- \
            ':!package-lock.json' ':!go.sum' ':!*.pb.go' | \
            awk '{add+=$1; del+=$2} END {print add+del}')
          echo "Non-generated LOC changed: ${CHANGED:-0}"
          if [ "${CHANGED:-0}" -gt 500 ]; then
            echo "::warning::PR changes $CHANGED LOC (>500). Consider splitting into stacked PRs."
          fi
```

---

## 6. Numbers Every Engineer Must Know

| Item | Typical | Implication |
| :--- | :--- | :--- |
| **Optimal PR Size** | `150–300 LOC` | Maximizes defect detection and keeps reviews under 20 minutes |
| **Defect Detection Cliff** | `> 400 LOC` | Reviewer attention drops sharply; `"LGTM"` rubber-stamping spikes |
| **Target Time to First Review** | `< 4 business hours` | Prevents context switching and branch divergence |
| **Max Review Session Duration** | `60 minutes` | Cognitive fatigue degrades bug detection after 1 hour |
| **CI Feedback Budget (PR)** | `< 8 minutes` | Longer CI suites incentivize batching huge PRs and admin overrides |
| **PR Template Sections** | `3–4` (Why, What, How Tested, Rollback) | Eliminates back-and-forth `question:` comments |

---

## 7. Protocol / Mechanism Deep Dive: Three-Dot Diff & Merge Queue Mechanics

When you open a PR from `feature` into `main`, GitHub does **not** compute `git diff main feature` (two-dot diff). If `main` has moved forward since you branched, a two-dot diff would falsely show other people's commits as deletions in your PR! Instead, GitHub computes a **three-dot diff**:

**Step 1: Three-Dot Diff Computation**

```mermaid
sequenceDiagram
    participant Dev as Developer (feature)
    participant GH as GitHub PR Engine
    participant Main as Protected main

    Dev->>GH: Push feature (tip F2, branched from M1)
    Note over Main: main has advanced to M2
    GH->>GH: Compute merge-base(M2, F2) = M1
    GH->>GH: Render 3-dot diff: git diff M1...F2
```

**Step 2: Merge Queue Verification & Fast-Forward**

```mermaid
sequenceDiagram
    participant Dev as Developer (feature)
    participant GH as GitHub PR Engine
    participant MQ as Merge Queue

    Dev->>GH: Click "Merge when ready"
    GH->>MQ: Enqueue PR behind PR-A
    MQ->>MQ: Create ephemeral merge (M2 + PR-A + F2)
    MQ->>MQ: Run full CI suite on combined tree
    MQ-->>GH: Fast-forward main to verified state
```

### Deep-Dive Q&A Table

| Question | Precise Technical Answer |
| :--- | :--- |
| Why does `git diff main...feature` differ from `git diff main feature`? | `main...feature` diffs from `git merge-base main feature` to `feature`, isolating only the PR's changes. `main feature` diffs the two branch tips directly. |
| What is a `refs/pull/<id>/merge` ref on GitHub? | A read-only server-side ref created by GitHub representing a trial merge between `HEAD` of the PR and `HEAD` of the target branch. |
| When should you **NOT** use Squash and Merge? | When merging a long-lived `release/*` branch back into `main` or `develop`—squashing destroys shared commit ancestry and causes repeated merge conflicts on future merges. |

---

## 8. Hierarchical Budgets & Design Rules

| Slice | Rule | Control |
| :--- | :--- | :--- |
| **Branch Protection (`main`)** | Zero direct pushes; zero admin bypasses | `Enforce for administrators = ON` |
| **Approvals** | Minimum 1–2 approvals; dismiss stale approvals on new push | `Dismiss stale pull request approvals = ON` |
| **Domain Ownership** | Sensitive paths require specialist team sign-off | `.github/CODEOWNERS` + `Require review from Code Owners` |
| **Commit Hygiene** | Linear trunk with Conventional Commit titles | `Squash and Merge` + PR title linter |
| **Diff Scope** | Keep PRs $\le 400$ LOC; exclude unrelated refactoring | Stacked PRs + CI diff-size warning |
| **Merge Safety** | Never merge with stale CI results | `Require branches to be up to date` or `Merge Queue` |

---

## 9. Top Mitigations for PR Bottlenecks & Merge Failures

1. **Enable Merge Queues on High-Velocity Trunks:** Automatically test PRs against queued predecessors so `main` never breaks from semantic conflicts.
2. **Enforce `CODEOWNERS` Granularly:** Keep ownership lists tied to GitHub Teams (not individuals) so vacations never block merges.
3. **Separate Formatting from Logic Reviews:** Automate formatting (`gofmt`, `prettier`, `ruff`) in CI or pre-commit so humans never waste review cycles on whitespace.
4. **Use Draft PRs for Early Architecture Feedback:** Run fast unit tests on drafts (`gh pr create --draft`) while skipping expensive E2E environments until marked ready.
5. **Require PR Templates with Rollback Plans:** Force authors to state *how* a migration or feature flag will be rolled back before merging.
6. **Auto-Dismiss Stale Approvals:** If an author pushes new commits after receiving an approval, invalidate the old approval so unreviewed code cannot sneak in.
7. **Rotate a Daily "PR Sheriff":** Assign one engineer per sprint day to clear PRs waiting $> 4$ hours, keeping Little's Law WIP ($L$) low.

---

## 10. Production War Story: `INC-2025-041` — The Admin Override Schema Disaster

**Step 1: Admin Override Bypasses Queued CI**

```mermaid
sequenceDiagram
    actor Admin as Engineering Lead
    participant PR as PR #142 (Rename user_id)
    participant CI as GitHub Actions CI

    Note over Admin,PR: Launch in 10 min; CI queued (12 min)
    Admin->>PR: Enable Admin Override & merge
    PR->>CI: Merge proceeds without waiting for CI
    CI-->>PR: 8 min later: TEST FAILED (too late)
```

**Step 2: Incompatible Schema Migration Crashes API Fleet**

```mermaid
sequenceDiagram
    participant Main as Branch main
    participant DB as Prod PostgreSQL
    participant API as Prod API Fleet

    Main->>DB: ALTER TABLE users RENAME user_id TO account_id
    Note over DB: Column renamed immediately
    API->>DB: SELECT user_id FROM users ...
    DB-->>API: ERROR: column user_id does not exist
    Note over API: 30 API pods enter CrashLoopBackOff (SEV-1)
```

### The Incident
Fifteen minutes before a scheduled product launch, an engineering lead approved PR #142, which renamed `users.user_id` to `users.account_id`. Because integration tests were queued behind another build, the lead used **Admin Override** ("Merge without waiting for requirements to be met"). Within 3 minutes of deployment, the migration executed while 30 API pods running the previous image were still querying `user_id`, causing 100% login failures.

### The Post-Mortem Data
- **Incident ID:** `INC-2025-041`
- **Severity:** SEV-1 (Complete Global Authentication Outage)
- **Mean Time to Detect (MTTD):** 5 minutes
- **Mean Time to Resolution (MTTR):** 60 minutes (emergency reverse migration + pod rollout)

### The Root Cause
1. The schema change violated **expand-and-contract** backwards compatibility.
2. Branch protection allowed repository administrators to bypass required CI checks.

### The Fix & Hardening
1. **Disable Admin Overrides:** Enable **"Do not allow bypassing the above settings"** in GitHub branch protection so rules apply equally to admins.
2. **Enforce Expand-and-Contract Migrations:**
   - Phase 1: Add `account_id`, dual-write both columns.
   - Phase 2: Backfill historical rows.
   - Phase 3: Switch readers to `account_id`.
   - Phase 4: Drop `user_id` in a separate PR after old pods drain.

---

## 11. Multi-Language Production Code Tabs: PR Quality & Policy Gatekeepers

````carousel
```go
package main

import (
	"fmt"
	"strings"
)

type PRMetadata struct {
	Number          int
	Title           string
	Draft           bool
	ChecksPassed    bool
	Approvals       int
	ChangedLOC      int
	CodeOwnerSigned bool
}

// ValidateMergeGate enforces production branch-protection invariants.
func ValidateMergeGate(pr PRMetadata, minApprovals, maxLOC int) error {
	if pr.Draft {
		return fmt.Errorf("PR #%d is still a draft", pr.Number)
	}
	if !strings.Contains(pr.Title, ":") {
		return fmt.Errorf("PR #%d title %q must follow Conventional Commits", pr.Number, pr.Title)
	}
	if !pr.ChecksPassed {
		return fmt.Errorf("PR #%d has failing or pending CI status checks", pr.Number)
	}
	if pr.Approvals < minApprovals {
		return fmt.Errorf("PR #%d has %d/%d required approvals", pr.Number, pr.Approvals, minApprovals)
	}
	if !pr.CodeOwnerSigned {
		return fmt.Errorf("PR #%d is missing mandatory CODEOWNERS sign-off", pr.Number)
	}
	if pr.ChangedLOC > maxLOC {
		return fmt.Errorf("PR #%d changes %d LOC (limit %d); split into stacked PRs", pr.Number, pr.ChangedLOC, maxLOC)
	}
	return nil
}

func main() {
	pr := PRMetadata{
		Number: 142, Title: "feat(auth): add jwt rotation",
		ChecksPassed: true, Approvals: 2, ChangedLOC: 240, CodeOwnerSigned: true,
	}
	if err := ValidateMergeGate(pr, 2, 400); err != nil {
		fmt.Println("BLOCKED:", err)
		return
	}
	fmt.Printf("APPROVED: PR #%d ready for Squash & Merge.\n", pr.Number)
}
```
<!-- slide -->
```typescript
export interface PullRequestCheck {
  number: number;
  title: string;
  isDraft: boolean;
  ciState: "success" | "pending" | "failure";
  approvals: number;
  changedLoc: number;
  codeOwnersApproved: boolean;
}

export function evaluatePrGate(
  pr: PullRequestCheck,
  requiredApprovals = 2,
  maxLoc = 400
): { allowed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const conventional = /^(feat|fix|docs|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+/;

  if (pr.isDraft) reasons.push("PR is marked as Draft.");
  if (!conventional.test(pr.title)) reasons.push("Title must follow Conventional Commits.");
  if (pr.ciState !== "success") reasons.push(`CI state is '${pr.ciState}', expected 'success'.`);
  if (pr.approvals < requiredApprovals) {
    reasons.push(`Approvals ${pr.approvals}/${requiredApprovals} insufficient.`);
  }
  if (!pr.codeOwnersApproved) reasons.push("Missing CODEOWNERS approval.");
  if (pr.changedLoc > maxLoc) {
    reasons.push(`Diff size ${pr.changedLoc} LOC exceeds ${maxLoc} LOC budget.`);
  }

  return { allowed: reasons.length === 0, reasons };
}

const result = evaluatePrGate({
  number: 142,
  title: "feat(payments): add idempotency key",
  isDraft: false,
  ciState: "success",
  approvals: 2,
  changedLoc: 215,
  codeOwnersApproved: true,
});
console.log(result);
```
<!-- slide -->
```python
from dataclasses import dataclass
import re

CONVENTIONAL_RE = re.compile(r"^(feat|fix|docs|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+")


@dataclass
class PullRequest:
    number: int
    title: str
    draft: bool
    ci_passed: bool
    approvals: int
    changed_loc: int
    codeowners_approved: bool


def evaluate_pr_gate(pr: PullRequest, min_approvals: int = 2, max_loc: int = 400) -> list[str]:
    errors: list[str] = []
    if pr.draft:
        errors.append(f"PR #{pr.number} is a Draft PR.")
    if not CONVENTIONAL_RE.match(pr.title):
        errors.append(f"PR #{pr.number} title '{pr.title}' violates Conventional Commits.")
    if not pr.ci_passed:
        errors.append(f"PR #{pr.number} CI checks have not passed.")
    if pr.approvals < min_approvals:
        errors.append(f"PR #{pr.number} has {pr.approvals}/{min_approvals} approvals.")
    if not pr.codeowners_approved:
        errors.append(f"PR #{pr.number} missing CODEOWNERS sign-off.")
    if pr.changed_loc > max_loc:
        errors.append(f"PR #{pr.number} is {pr.changed_loc} LOC (max {max_loc}).")
    return errors


if __name__ == "__main__":
    sample = PullRequest(142, "fix(db): prevent pool exhaustion", False, True, 2, 180, True)
    failures = evaluate_pr_gate(sample)
    print("PASS" if not failures else f"BLOCKED: {failures}")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

public record PullRequestDto(
    int Number,
    string Title,
    bool IsDraft,
    bool CiPassed,
    int Approvals,
    int ChangedLoc,
    bool CodeOwnersApproved);

public static class PrGatekeeper
{
    private static readonly Regex ConventionalRegex =
        new(@"^(feat|fix|docs|refactor|perf|test|chore|ci)(\([a-z0-9-]+\))?: .+", RegexOptions.Compiled);

    public static IReadOnlyList<string> Validate(PullRequestDto pr, int minApprovals = 2, int maxLoc = 400)
    {
        var errors = new List<string>();
        if (pr.IsDraft) errors.Add($"PR #{pr.Number} is in draft state.");
        if (!ConventionalRegex.IsMatch(pr.Title)) errors.Add($"PR #{pr.Number} title must follow Conventional Commits.");
        if (!pr.CiPassed) errors.Add($"PR #{pr.Number} CI checks have not passed.");
        if (pr.Approvals < minApprovals) errors.Add($"PR #{pr.Number} has {pr.Approvals}/{minApprovals} approvals.");
        if (!pr.CodeOwnersApproved) errors.Add($"PR #{pr.Number} missing CODEOWNERS sign-off.");
        if (pr.ChangedLoc > maxLoc) errors.Add($"PR #{pr.Number} changes {pr.ChangedLoc} LOC (limit {maxLoc}).");
        return errors;
    }

    public static void Main()
    {
        var pr = new PullRequestDto(142, "feat(api): add rate limiter", false, true, 2, 260, true);
        var errors = Validate(pr);
        Console.WriteLine(errors.Count == 0 ? $"PR #{pr.Number} APPROVED" : string.Join("; ", errors));
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows (WSL2 / Ubuntu)

### Workflow 1: Inspect Exact PR Diffs Using Three-Dot Syntax
```bash
# 1. Create a local sandbox repository
mkdir -p /tmp/pr-lab && cd /tmp/pr-lab
git init -b main
echo "v1" > app.py && git add app.py && git commit -m "chore: init"

# 2. Branch off main and simulate concurrent main progress
git switch -c feat/jwt-auth
echo "jwt=true" >> app.py && git commit -am "feat(auth): add jwt flag"

git switch main
echo "logging=json" > logger.py && git add logger.py && git commit -m "feat(obs): add logger"

# 3. Compare two-dot vs three-dot diff on the PR branch
git diff main feat/jwt-auth          # Shows logger.py as deleted (misleading!)
git diff main...feat/jwt-auth       # Shows ONLY feat/jwt-auth changes (what GitHub PR shows!)
```

### Workflow 2: Open, Review, and Squash-Merge via GitHub CLI (`gh`)
```bash
# Create a structured PR from CLI
gh pr create --title "feat(auth): enable jwt validation" \
             --body "## Summary
- Introduces JWT signature verification
- Resolves issue #42
## Testing Evidence
- Passed unit tests locally via pytest"

# Check PR status and CI checks
gh pr status
gh pr checks 142 --watch

# Check out a teammate's PR locally for testing
gh pr checkout 142

# Squash and merge once checks pass, deleting remote branch
gh pr merge 142 --squash --delete-branch
```

### Workflow 3: Clean Up Local Sandbox
```bash
cd ~ && rm -rf /tmp/pr-lab
```

---

## 13. Common Mistakes to Avoid

1. **Opening 1,500-LOC "Mega-PRs":** Reviewers glaze over and miss subtle race conditions; split work into stacked PRs under 400 LOC.
2. **Mixing Refactoring with Feature Logic:** Renaming 40 files in the same PR as a 20-line bugfix hides the real change; put mechanical refactors in their own PR.
3. **Allowing Admin Overrides on Protected Branches:** Emergency hotfixes still need CI—create a fast-lane CI profile rather than disabling protection.
4. **Using `Rebase and Merge` on Messy WIP Commits:** Appending `wip`, `fix typo`, and `oops` to `main` breaks `git bisect`; squash messy branches.
5. **Forgetting `Dismiss stale approvals`:** Pushing new code after receiving an LGTM allows unreviewed changes to enter `main`.
6. **Reviewing Without Pulling/Running Edge Cases:** Reading diffs in a browser misses integration behavior; use `gh pr checkout <num>` for complex PRs.
7. **Weaponizing `nit:` Comments as Blockers:** Blocking a PR over personal variable-naming preferences kills team velocity; mark style notes clearly as `nit:`.

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Pull Request (PR)** | A forging-layer review and CI gate proposing to merge a head branch into a base branch. |
| **Three-Dot Diff (`A...B`)** | Diff from `merge-base(A, B)` to `B`, isolating changes introduced by `B` alone. |
| **Squash and Merge** | Collapses all commits on a PR branch into a single commit on the target branch. |
| **Rebase and Merge** | Replays each PR commit linearly onto the target branch without creating a merge commit. |
| **Merge Commit (`--no-ff`)** | Creates a two-parent commit preserving the exact branch topology in the DAG. |
| **`CODEOWNERS`** | Repository file mapping directory/file globs to mandatory team reviewers. |
| **Draft PR** | A non-mergeable PR signaling work-in-progress for early architectural feedback. |
| **Merge Queue** | Automated queue that validates multiple approved PRs together before advancing `main`. |
| **Stacked PRs** | A sequence of small, dependent PRs decomposing a large feature into reviewable increments. |
| **Admin Override** | Privileged action bypassing branch protection rules; strictly discouraged in production. |

---

## 15. System Design & Git Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Squash and Merge vs. Rebase and Merge [BASIC]</strong></summary>

**Scenario:** A developer submits a PR with 12 commits (`wip`, `fix typo`, `oops`, `working now`). Which merge method should you enforce, and why?

**Answer:** Enforce **Squash and Merge**. It collapses all 12 noisy intermediate commits into one atomic commit on `main` (`feat(auth): add MFA (#142)`), keeping trunk history clean and making `git revert <hash>` and `git bisect` reliable.
</details>

<details>
<summary><strong>Q2: Purpose of Draft Pull Requests [BASIC]</strong></summary>

**Scenario:** An engineer wants early architectural feedback on a half-finished feature without triggering expensive 45-minute E2E suites or accidental merges.

**Answer:** Open a **Draft PR** (`gh pr create --draft`). Draft PRs disable the merge button, signal WIP status to reviewers, and can be filtered out of heavy CI workflows (`if: github.event.pull_request.draft == false`).
</details>

<details>
<summary><strong>Q3: Two-Dot vs. Three-Dot Diff in PRs [BASIC]</strong></summary>

**Answer:** `git diff main feature` (two-dot) compares the two branch tips directly, showing unrelated commits on `main` as reverse changes. `git diff main...feature` (three-dot) compares `merge-base(main, feature)` to `feature`, showing only what the PR authored.
</details>

<details>
<summary><strong>Q4: Why Use Standardized Review Prefixes (`blocking:`, `nit:`)? [BASIC]</strong></summary>

**Answer:** Standardized prefixes eliminate ambiguity about whether a comment must be resolved before merge. Authors immediately know `blocking:` requires a fix, `question:` requires an explanation, and `nit:` is optional.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Why "Require Branches to be Up-to-Date" is Mandatory [SCENARIO]</strong></summary>

**Scenario:** PR #1 passes CI on Monday morning. PR #2 merges Monday afternoon and changes a shared DB helper. On Tuesday, PR #1 merges without re-testing and breaks production.

**Answer:** Enable **"Require branches to be up to date before merging"** (or a **Merge Queue**). Whenever `main` advances, GitHub invalidates stale CI checks on open PRs and requires a rebase/update-branch + fresh CI run against the combined state.
</details>

<details>
<summary><strong>Q6: Designing `CODEOWNERS` Without Creating Bottlenecks [SCENARIO]</strong></summary>

**Scenario:** Adding a single principal engineer as `CODEOWNER` for `*` causes 3-day review delays. How do you fix this?

**Answer:** Assign ownership to **GitHub Teams** (e.g., `@company/payments-eng` with round-robin load balancing) rather than individuals, and restrict mandatory specialist owners (DBA, Security) strictly to sensitive paths (`/db/migrations/`, `/pkg/crypto/`).
</details>

<details>
<summary><strong>Q7: Reviewing a 1,400-LOC PR Dropped on Friday Afternoon [SCENARIO]</strong></summary>

**Answer:** Do not rubber-stamp it. Request that the author split it into **stacked PRs** (e.g., schema, core logic, API wiring) or separate mechanical formatting/renames from behavioral changes so each slice stays under 400 LOC.
</details>

<details>
<summary><strong>Q8: Preventing Unreviewed Code After Approval [SCENARIO]</strong></summary>

**Scenario:** An author receives 2 approvals, then pushes a last-minute commit disabling a rate limiter before clicking Merge.

**Answer:** Enable **"Dismiss stale pull request approvals when new commits are pushed"** in branch protection. Any new push invalidates prior approvals and forces re-review.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why Squash-Merging Long-Lived Branches Causes Repeated Conflicts [TRICKY]</strong></summary>

**Scenario:** A team uses `Squash and Merge` to merge `develop` into `main` for releases, keeping `develop` alive. Every subsequent release hits the exact same merge conflicts. Why?

**Answer:** Squashing creates a brand-new commit on `main` whose parent is `main`, **not** `develop`. Git's merge-base calculation does not know `develop`'s commits were already integrated, so the next 3-way merge replays old diffs against `main` again. Long-lived branches must be merged with `--no-ff` merge commits to advance the shared merge-base.
</details>

<details>
<summary><strong>Q10: Merge Queue Starvation & Speculative Checks [TRICKY]</strong></summary>

**Scenario:** 40 PRs enter a Merge Queue, and each CI run takes 15 minutes. Serializing them one-by-one would take 10 hours! How do modern merge queues solve this?

**Answer:** **Speculative (pipelined) execution:** The merge queue tests PR #1, (PR #1 + PR #2), and (PR #1 + PR #2 + PR #3) in parallel. If PR #2 fails, only PR #3 is re-tested against PR #1, cutting total wait time from $O(N \cdot T)$ to $O(T)$.
</details>

<details>
<summary><strong>Q11: `git revert` on a Merge Commit vs. a Squashed Commit [TRICKY]</strong></summary>

**Answer:** A squashed commit has one parent, so `git revert <sha>` works directly. A `--no-ff` merge commit has two parents, so `git revert <sha>` fails unless you specify the mainline parent with `git revert -m 1 <sha>` (usually `1` is `main`).
</details>

<details>
<summary><strong>Q12: How GitHub Computes Mergeability Before You Click Merge [TRICKY]</strong></summary>

**Answer:** GitHub asynchronously runs a background trial merge into `refs/pull/<id>/merge` whenever the PR or base branch updates. If that trial merge succeeds cleanly, `mergeable` becomes `true`; if `main` just changed, `mergeable` temporarily returns `null` while GitHub recomputes it.
</details>

---

> [!cheatsheet] Pull Requests & Code Review — Master Cheat Sheet
> ### 1. Merge Strategy Matrix
> - **Squash & Merge** — Feature PRs (collapses WIP into 1 clean commit on `main`; easy `git revert <sha>`)
> - **Rebase & Merge** — Granular bisectable PRs (requires clean atomic commits on the branch)
> - **Create a Merge Commit (`--no-ff`)** — Long-lived release/epic branches (advances `merge-base`; revert via `git revert -m 1`)
>
> ### 2. Essential CLI Commands
> - `gh pr create --draft --title "feat(x): ..."` — Open a Draft PR for early feedback
> - `git diff main...feat/x` — Inspect the exact three-dot PR diff from `merge-base`
> - `gh pr checkout 142` — Check out a teammate's PR locally to test edge cases
> - `gh pr merge 142 --squash --delete-branch` — Squash-merge and delete the remote branch
>
> ### 3. Branch Protection Checklist
> - [ ] Require Pull Request before merging (zero direct pushes to `main`)
> - [ ] Require 1–2 approvals and **Dismiss stale pull request approvals when new commits are pushed**
> - [ ] Require `CODEOWNERS` review for `/db/migrations/`, `/services/auth/`, and `/.github/workflows/`
> - [ ] Require status checks + **Require branches to be up to date** (or Merge Queue)
> - [ ] Do not allow admin overrides (`Include administrators`)

---

## Interview questions

> [!interview]
> **Why does squash-merging a long-lived `develop` branch into `main` cause recurring merge conflicts on every release?**  
> Squash & Merge creates a brand-new commit on `main` whose only parent is `main`, not `develop`. Because `develop`'s commits are not ancestors of `main`, Git's `merge-base` stays pinned in the past and replays old diffs on the next merge. Long-lived branches must be integrated with `--no-ff` merge commits to advance the shared `merge-base`.

> [!interview]
> **How can two PRs both have green CI checks individually, yet break `main` when merged?**  
> Semantic drift from stale CI: PR #1 passed CI against an older `main`, then PR #2 merged and changed a shared helper or interface. Without **"Require branches to be up to date before merging"** or a **Merge Queue** (which speculatively tests PR #1 + PR #2 together), PR #1 merges with a stale green status.

> [!interview]
> **How do you design `CODEOWNERS` for a growing backend org without turning a principal engineer into a 3-day bottleneck?**  
> Assign ownership to **GitHub Teams** (with round-robin review assignment) instead of individuals, and scope mandatory specialist teams (DBA, Security, DevSecOps) strictly to sensitive paths like `/db/migrations/`, `/pkg/crypto/`, and `/.github/workflows/`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Pull Requests & Code Review Quiz](/practice/quiz/learn-git-05-pull-requests-code-review/).

<details>
<summary><strong>1. What is the difference between <code>git diff main feat/x</code> (two-dot) and <code>git diff main...feat/x</code> (three-dot)?</strong></summary>

Two-dot compares the two branch tips directly (showing unrelated changes on `main`), whereas three-dot compares `merge-base(main, feat/x)` to `feat/x`—showing only what the PR introduced.
</details>

<details>
<summary><strong>2. Above roughly how many lines of code (LOC) does reviewer defect-detection effectiveness drop sharply?</strong></summary>

Around **400 LOC** (per the SmartBear/Cisco code review study).
</details>

<details>
<summary><strong>3. Which branch protection setting prevents an author from pushing unreviewed code after receiving PR approvals?</strong></summary>

**"Dismiss stale pull request approvals when new commits are pushed."**
</details>

<details>
<summary><strong>4. Which PR merge strategy is best when a feature branch has 12 noisy <code>wip</code> and <code>fix typo</code> commits?</strong></summary>

**Squash and Merge**, which collapses all 12 commits into a single clean commit on `main`.
</details>

<details>
<summary><strong>5. How do modern Merge Queues avoid O(N · T) starvation when 40 PRs are queued?</strong></summary>

Using **speculative (pipelined) checks**: testing PR #1, PR #1+#2, and PR #1+#2+#3 in parallel so total wait time scales closer to $O(T)$.
</details>

<details>
<summary><strong>6. Which review comment prefix signals a mandatory fix required before merge?</strong></summary>

`blocking:` (as opposed to optional `nit:` or `suggestion:` comments).
</details>

---

## Summary

- **Forging-layer quality gate:** PRs wrap three-dot diffs (`main...feat`) with CI checks, `CODEOWNERS` reviews, and branch protection.
- **Small batch sizes win:** Keeping PRs under 400 LOC (using stacked PRs if needed) reduces WIP queue depth ($L = \lambda \cdot W$) and improves defect detection.
- **Right merge strategy:** Use Squash & Merge for feature branches, Rebase & Merge for clean atomic histories, and `--no-ff` for long-lived release branches.
- **Prevent stale merges:** Enforce *"Require branches to be up to date"* (or Merge Queues) and *"Dismiss stale approvals"* with zero admin overrides.
- **Next:** Move to [06 · Git Hooks and Automation](../06-git-hooks-and-automation/README.md) to master client-side `pre-commit` / `commit-msg` hooks and unbypassable server-side `pre-receive` gates.

---

## Further Reading & Sources

- **GitHub Docs — About Protected Branches & Merge Queues:** [docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository)
- **Google Engineering Practices — Code Review Developer Guide:** [google.github.io/eng-practices/review](https://google.github.io/eng-practices/review/)
- **SmartBear / Cisco Code Review Study (400-LOC Threshold):** *Best Kept Secrets of Peer Code Review*
- **Pro Git (2nd Edition) — Scott Chacon & Ben Straub:** Chapter 5 (Distributed Git & Contributing to a Project)

---

## Next Step

Now that you understand Pull Requests, code review workflows, and branch protection quality gates, proceed to **[06 · Git Hooks and Automation](../06-git-hooks-and-automation/README.md)** to master client-side pre-commit hooks, server-side pre-receive quality enforcement, and automated secret prevention.
