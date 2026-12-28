# Module 00: Git's Object Model and Internal Mental Model

<!-- hero: hld -->
**Track 08: Git & Version Control · Lesson 1 of 9** · Prerequisites: Linux Terminal navigation, basic text editing literacy

> [!sixty]
> 1. **Git is a content-addressed key-value database, not a file differ.** Every object in `.git/objects` is keyed by `sha1("<type> <size>\0<payload>")` and compressed with zlib.
> 2. **Four object types power the entire DAG.** **Blobs** store raw file bytes (no filename), **Trees** map filenames and POSIX modes to hashes, **Commits** link a root tree to parent commits, and **Annotated Tags** seal releases.
> 3. **Branches and `HEAD` are 41-byte text pointers.** Creating a branch is $O(1)$ because it only writes a 40-character SHA-1 + newline into `.git/refs/heads/`.
> 4. **The Three Trees separate editing from history.** The Working Directory holds disk files, `.git/index` stages the next snapshot, and `HEAD` points to the committed DAG.
> 5. **`git add` persists blobs immediately.** Even if you run `git reset --hard` before committing, staged blobs remain recoverable in `.git/objects` via `git fsck --lost-found` until `git gc` prunes them.

## Roadmap

Understanding Git only as memorized porcelain commands (`add`, `commit`, `push`) breaks down the moment a detached `HEAD`, a forced reset, or a leaked secret in `.git/objects` hits production. Once you see the underlying Merkle DAG, every Git command becomes predictable.

After this lecture you will be able to:
- Explain how Git hashes and stores Blobs, Trees, Commits, and Annotated Tags inside `.git/objects`.
- Trace how `HEAD`, branch refs (`.git/refs/heads/`), and `.git/index` coordinate across the Three Trees.
- Construct a valid commit using pure plumbing commands (`hash-object`, `update-index`, `write-tree`, `commit-tree`).
- Recover dangling staged blobs with `git fsck --lost-found` and audit packfile bloat with `git rev-list`.

> [!key]
> Git is a **content-addressed Directed Acyclic Graph (DAG) of immutable snapshots**, where branches and `HEAD` are lightweight 41-byte mutable pointers—meaning history is cryptographically sealed and branch creation is always $O(1)$.

<!-- play: learn-git-merge-lab -->

> [!TIP]
> **The Golden Rule of Git Internals:** Git is not a file differencing tool; it is a **content-addressed Directed Acyclic Graph (DAG) of immutable snapshots**. There are only four fundamental object types stored in `.git/objects`: **Blobs** (raw file payload data), **Trees** (directory nodes mapping names to hashes and POSIX modes), **Commits** (metadata, author, timestamp, parent pointer, root tree pointer), and **Annotated Tags**. Branches and `HEAD` are not containers; they are simply lightweight, 41-byte mutable text files storing a 40-character commit hash.

---

## 1. Architectural Mental Model: The Git Object Graph (DAG)

Underneath the high-level porcelain interface (`git add`, `git commit`), Git is a low-level key-value database keyed by SHA-1 (40 hex chars) or SHA-256 (64 hex chars) hashes:

**Part 1: Refs and Commit History (DAG)**

```mermaid
flowchart TD
    HEAD["HEAD<br/>ref: refs/heads/main"] --> MainRef["refs/heads/main<br/>(7a9f2)"]
    MainRef --> Commit2["Commit 7a9f2 (HEAD)<br/>Parent: 3c8b1<br/>Tree: e4d1a | feat: add auth"]
    Commit2 -->|parent| Commit1["Commit 3c8b1 (Initial)<br/>Parent: None<br/>Tree: f2a8c | init: scaffold"]

    classDef ref fill:#ffecb3,stroke:#ff8f00,stroke-width:2px;
    class HEAD,MainRef ref;
    classDef commit fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    class Commit1,Commit2 commit;
```

**Part 2: Trees and Blobs (Snapshot Contents)**

```mermaid
flowchart TD
    Commit2["Commit 7a9f2<br/>root tree: e4d1a"] -->|root tree| RootTree["Tree e4d1a<br/>100644 blob b8c2f README.md<br/>040000 tree c1a9e src/"]
    RootTree --> Blob1["Blob b8c2f<br/>'# Production Backend'"]
    RootTree --> SubTree["Tree c1a9e (src/)<br/>100644 blob d3e5a auth.go<br/>100644 blob a9f12 server.go"]
    SubTree --> Blob2["Blob d3e5a<br/>'package auth...'"]
    SubTree --> Blob3["Blob a9f12<br/>'package main...'"]

    classDef commit fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    class Commit2 commit;
```

### The Key Properties of the Object Model
1. **Content Addressing:** Every object's key is the cryptographic hash of its header plus its raw bytes:
   `sha1("<type> <byte_length>\0<payload>")`
   Before writing to `.git/objects/XX/YYYY...`, Git compresses the combined header + payload using **zlib** (`deflate`).
2. **Immutability:** You cannot change a single byte in a file without changing its blob hash. Changing the blob hash changes its parent tree hash, which in turn changes the commit hash. History is cryptographically sealed (a Merkle DAG).
3. **Automatic De-duplication:** If ten identical files exist across different directories, commits, or branches, Git stores only **one single blob** on disk; the tree entries merely reference the same 40-character hash.

> [!model]
> Think of `.git/objects` as an **immutable content-addressed warehouse** where every file and directory snapshot gets a permanent cryptographic barcode, while `.git/refs/heads/*` and `HEAD` are just **sticky notes** pointing at the latest barcode.

> [!pitfall]
> **Assuming deleting a secret in a new commit removes it from Git.** Because every commit is an immutable snapshot pointing to historical trees and blobs, a committed API key stays inside `.git/objects` and `.git/objects/pack/*.pack` forever until you rotate the secret and rewrite history.

---

## 2. Taxonomic Reference: The Four Core Git Object Types & `.git/` Anatomy

| Object Type | Header Prefix | What it Contains | Human Analogy | How to Inspect |
| :--- | :--- | :--- | :--- | :--- |
| **Blob** | `blob <size>\0` | Raw binary or text file payload data (no filename, no permissions) | The pure contents of a sheet of paper | `git cat-file -p <hash>` |
| **Tree** | `tree <size>\0` | List of entries: POSIX mode (`100644`, `100755`, `120000`, `040000`), type, hash, filename | A folder directory containing labeled files | `git cat-file -p <hash>` |
| **Commit** | `commit <size>\0` | Pointer to root tree hash, zero or more parent commit hashes, author/committer, message | A signed snapshot manifest | `git cat-file -p <hash>` |
| **Annotated Tag** | `tag <size>\0` | Pointer to target commit, tagger identity, timestamp, GPG/SSH signature, release message | A wax seal affixed to an immutable commit | `git cat-file -p <hash>` |

### Inside the `.git/` Directory

| Path | Role | What Lives Inside |
| :--- | :--- | :--- |
| `.git/HEAD` | Active checkout pointer | Usually `ref: refs/heads/main`, or a raw 40-char SHA-1 when in **detached HEAD** |
| `.git/index` | The Staging Area | Binary cache mapping working-tree paths to staged blob hashes and `stat()` metadata |
| `.git/objects/` | Object Database | Loose zlib-compressed objects (`ab/cdef...`) and delta-compressed `pack/*.pack` + `*.idx` |
| `.git/refs/heads/` | Local Branches | 41-byte text files (40-char SHA-1 + `\n`), one per local branch |
| `.git/refs/remotes/` | Remote-Tracking Refs | Read-only bookmarks of remote branches (e.g., `refs/remotes/origin/main`) |
| `.git/refs/tags/` | Tags | Lightweight tags (commit SHA-1) or annotated tags (tag object SHA-1) |
| `.git/logs/HEAD` | Reflog | Append-only local audit trail of every `HEAD` movement for the last 30–90 days |

---

## 3. Systematic Breakdown: The Three Trees of Git

A common source of confusion is failing to distinguish between Git's three operational stages:

```text
  WORKING DIRECTORY              STAGING AREA (INDEX)             COMMIT HISTORY (HEAD)
  +-----------------------+      +-------------------------+      +-------------------------+
  | Local files on disk   |      | .git/index (Binary Map) |      | .git/objects/ (Database)|
  | (Edited by your IDE)  |      | Cache of proposed tree  |      | Immutable committed DAG |
  +----------+------------+      +------------+------------+      +------------+------------+
             |                                |                                |
             |---- git add <file> ----------->|                                |
             |                                |---- git commit --------------->|
             |<--- git restore <file> --------|                                |
             |<--- git restore --staged <file>|                                |
             |<--- git reset --hard -------------------------------------------|
```

1. **Working Directory:** The sandbox where you edit files with your editor. These are real filesystem files and may contain unstaged modifications.
2. **The Staging Area (The Index):** Located in `.git/index`. A binary cache holding the exact tree structure proposed for the next commit. `git add` writes blobs into `.git/objects` and updates the index file immediately—even before you run `git commit`.
3. **The Commit History (`HEAD`):** The immutable DAG stored in `.git/objects/`. `HEAD` points to your current branch, which in turn points to the latest commit.

---

## 4. Real-World Production Examples

### Example 1: `.git/objects` Forensics — Recovering Lost Work After `git reset --hard`
**Scenario:** A backend engineer stages a 300-line Kubernetes Helm chart (`deploy/values-prod.yaml`) with `git add`, then accidentally runs `git reset --hard HEAD` before committing. `HEAD` never moved, so `git reflog` shows nothing. Is the file gone forever?

**Why it's recoverable:** Because `git add` already wrote the file's contents as a **loose blob object** into `.git/objects`! `git reset --hard` only overwrote `.git/index` and the working tree; it did not delete the blob.

```bash
# 1. Scan the object database for unreachable (dangling) blobs
git fsck --lost-found

# 2. List dangling blobs sorted by modification time in .git/objects
find .git/objects -type f -printf '%T@ %p\n' | sort -n | tail -n 10

# 3. Inspect candidate blob contents (replace XXYYYY... with the hash)
git cat-file -p <dangling-blob-hash>

# 4. Restore the exact file back to disk
git cat-file -p <dangling-blob-hash> > deploy/values-prod.yaml
```
*Takeaway:* Once you run `git add`, your file bytes are safely persisted in `.git/objects` until `git gc` prunes unreachable objects (default grace period: 14 days via `gc.pruneExpire`).

### Example 2: Monorepo Disk Bloat — Packfiles, Deltas, and Accidental Binaries
**Scenario:** A platform team notices their Go microservice repo takes 4 minutes to `git clone` in CI and consumes 1.8 GB on disk, even though the active source tree is only 18 MB.
**Investigation:** Someone committed a 450 MB Docker tarball (`artifacts/app.tar.gz`) six months ago and deleted it in the very next commit. Because Git's DAG is immutable, that 450 MB blob still lives inside `.git/objects/pack/*.pack`.

```bash
# Find the largest objects across ALL history in the packfile
git rev-list --objects --all \
  | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)' \
  | sed -n 's/^blob //p' \
  | sort --numeric-sort --key=2 \
  | tail -n 10
```
*Why delta compression didn't save them:* Git's `packfile` format (`git gc`) stores text files as compact **deltas** against similar blobs, achieving 10x–50x compression. Binary `.tar.gz` or `.mp4` files are already compressed and have high entropy, so delta compression yields ~0% savings.

### Example 3: Detached `HEAD` in CI/CD Runners
**Scenario:** A GitHub Actions release job checks out a specific commit SHA (`actions/checkout@v4`) and runs a script that executes `git rev-parse --abbrev-ref HEAD` to determine the branch name for tagging a Docker image.
**Result:** The script tags the image as `docker.io/api:HEAD` instead of `docker.io/api:main`!
**Root Cause:** Checking out a commit SHA or tag places the runner in **detached `HEAD`** state: `.git/HEAD` contains `7a9f2bc...` instead of `ref: refs/heads/main`. `git rev-parse --abbrev-ref HEAD` literally outputs `"HEAD"`.
**Fix:** In CI pipelines, read the branch ref from the CI environment (`$GITHUB_REF_NAME` or `$CI_COMMIT_BRANCH`), never by assuming `HEAD` is symbolic.

---

## 5. Production War Story (`INC-2024-0814`): The Public `.git` Directory Security Disaster

**Step 1: Exfiltrating the `.git` Object Graph**

```mermaid
sequenceDiagram
    actor Attacker as Malicious Actor
    participant Nginx as Web Server (/var/www/html/.git)

    Note over Nginx: Deploy script copied repo: cp -r . /var/www/html/
    Attacker->>Nginx: GET /.git/HEAD
    Nginx-->>Attacker: 200 OK: "ref: refs/heads/main"
    Attacker->>Nginx: GET /.git/refs/heads/main
    Nginx-->>Attacker: 200 OK: "4f8a19bc01..."
    Attacker->>Nginx: GET /.git/objects/* and /.git/logs/HEAD
```

**Step 2: Reconstructing Secrets & Cloud Breach**

```mermaid
sequenceDiagram
    actor Attacker as Malicious Actor
    participant Cloud as Corporate AWS Account

    Note over Attacker: Unpacks commit & root tree objects
    Note over Attacker: Reconstructs deleted commit from 4 months ago
    Note over Attacker: Finds AWS_SECRET_ACCESS_KEY in configs/aws_root_keys.json
    Attacker->>Cloud: Authenticate as AWS root administrator
    Note over Cloud: Spins up 500 GPU miners ($80k bill in 6 hours)
```

### The Incident
A fast-growing fintech startup deployed its marketing frontend using `git pull` directly inside the Nginx web root `/var/www/html/`. An external attacker probed `https://example.com/.git/HEAD` and received `200 OK`. Within 40 minutes, automated tooling reconstructed the entire commit DAG—including deleted commits from 6 months prior—and extracted hardcoded AWS IAM credentials.

### The Post-Mortem Data
* **Incident ID:** `INC-2024-0814` (SEV-1 Critical Security Breach)
* **Mean Time to Detect (MTTD):** 15 minutes (AWS GuardDuty anomaly alert on `p4d.24xlarge` launches)
* **Mean Time to Resolution (MTTR):** 45 minutes (IAM key revocation + CloudFront WAF block)
* **Blast Radius:** $80,000 unauthorized EC2 spend; full source code exfiltration.

### The Root Cause
Engineers assumed disabling Nginx directory listing (`autoindex off;`) prevented file browsing. However, **Git's object model is a deterministically traversable graph** with predictable paths:
1. Fetch `/.git/HEAD` -> reveals `refs/heads/main`.
2. Fetch `/.git/refs/heads/main` -> reveals tip commit SHA-1.
3. Fetch `/.git/objects/XX/YYYY...` -> decompress with zlib, read `tree` hash, recursively fetch every historical blob—even files deleted months ago!

### The Fix & Hardening
1. **Block `.git` at the Edge / Reverse Proxy:**
   ```nginx
   location ~ /\.git {
       deny all;
       return 404;
   }
   ```
2. **Never deploy `.git` to production:** Use multi-stage Docker builds (`COPY --from=builder /app/dist ./dist`) or `git archive --format=tar HEAD | tar -x -C /var/www/html`.
3. **Automated Secret Scanning:** Enforce `gitleaks` in pre-commit hooks and CI so secrets never enter `.git/objects`.

---

## 6. Multi-Language Production Code: Computing Git Blob Hashes

To prove Git's content-addressed hashing is 100% deterministic, here is the exact `blob <size>\0<content>` SHA-1 computation in four production languages.

````carousel
```go
package main

import (
	"crypto/sha1"
	"encoding/hex"
	"fmt"
)

// ComputeGitBlobHash calculates the exact 40-char SHA-1 Git object hash.
// Formula: sha1("blob <size>\x00<content>")
func ComputeGitBlobHash(content []byte) string {
	header := fmt.Sprintf("blob %d\x00", len(content))
	hasher := sha1.New()
	hasher.Write([]byte(header))
	hasher.Write(content)
	return hex.EncodeToString(hasher.Sum(nil))
}

func main() {
	payload := []byte("hello world\n")
	fmt.Printf("Calculated Git Hash: %s\n", ComputeGitBlobHash(payload))
	// Matches: echo "hello world" | git hash-object --stdin
	// Output:  3b18e512dba79e4c8300dd08aeb37f8e728b8dad
}
```
<!-- slide -->
```typescript
import * as crypto from 'crypto';

/**
 * Computes the Git content-addressed blob hash: sha1("blob <size>\0<bytes>").
 */
export function calculateGitBlobHash(content: string): string {
  const buffer = Buffer.from(content, 'utf-8');
  const header = Buffer.from(`blob ${buffer.length}\0`, 'utf-8');
  const store = Buffer.concat([header, buffer]);
  return crypto.createHash('sha1').update(store).digest('hex');
}

const gitHash = calculateGitBlobHash('hello world\n');
console.log(`Git Object Hash: ${gitHash}`);
// Output: 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
```
<!-- slide -->
```python
import hashlib

def compute_git_blob_sha1(data: bytes) -> str:
    """Computes standard Git SHA-1 hash for an arbitrary byte payload."""
    header = f"blob {len(data)}\0".encode("utf-8")
    return hashlib.sha1(header + data).hexdigest()

if __name__ == "__main__":
    payload = b"hello world\n"
    print(f"Git Hash: {compute_git_blob_sha1(payload)}")
    # Output: 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
```
<!-- slide -->
```csharp
using System;
using System.Security.Cryptography;
using System.Text;

public static class GitObjectHasher
{
    public static string ComputeBlobSha1(byte[] content)
    {
        byte[] header = Encoding.UTF8.GetBytes($"blob {content.Length}\0");
        byte[] store = new byte[header.Length + content.Length];
        Buffer.BlockCopy(header, 0, store, 0, header.Length);
        Buffer.BlockCopy(content, 0, store, header.Length, content.Length);

        byte[] hash = SHA1.HashData(store);
        return Convert.ToHexString(hash).ToLowerInvariant();
    }

    public static void Main()
    {
        byte[] payload = Encoding.UTF8.GetBytes("hello world\n");
        Console.WriteLine($"Git Hash: {ComputeBlobSha1(payload)}");
        // Output: 3b18e512dba79e4c8300dd08aeb37f8e728b8dad
    }
}
```
````

---

## 7. Practical Hands-On Verification & Plumbing CLI Workflows (WSL2 / Ubuntu)

Work in your Ubuntu / WSL2 terminal to build a commit from scratch **without** `git add` or `git commit`:

### Workflow 1: Write Raw Blobs & Inspect `.git/objects`
```bash
# 1. Initialize an empty disposable repository
mkdir -p /tmp/git-internals && cd /tmp/git-internals
git init -b main

# 2. Hash and write a blob directly into .git/objects
BLOB_HASH=$(echo "hello world" | git hash-object -w --stdin)
echo "Generated Blob Hash: $BLOB_HASH"
# Expected: 3b18e512dba79e4c8300dd08aeb37f8e728b8dad

# 3. Inspect the compressed file on disk and verify type/content
ls -l .git/objects/${BLOB_HASH:0:2}/${BLOB_HASH:2}
git cat-file -t "$BLOB_HASH"   # Output: blob
git cat-file -p "$BLOB_HASH"   # Output: hello world
```

### Workflow 2: Construct a Tree and Commit Using Pure Plumbing
```bash
# 1. Add the blob to the Staging Area (Index)
git update-index --add --cacheinfo 100644 "$BLOB_HASH" hello.txt

# 2. Write the Index as a Tree object
TREE_HASH=$(git write-tree)
echo "Tree Hash: $TREE_HASH"
git cat-file -p "$TREE_HASH"

# 3. Create a Commit object pointing to that Tree
COMMIT_HASH=$(echo "init: raw plumbing commit" | git commit-tree "$TREE_HASH")
git cat-file -p "$COMMIT_HASH"

# 4. Point refs/heads/main to our new Commit
git update-ref refs/heads/main "$COMMIT_HASH"
git log --oneline   # Shows our commit!
```

### Workflow 3: Inspect Packfiles & Clean Up
```bash
# Trigger garbage collection to pack loose objects into .git/objects/pack/
git gc
ls -lh .git/objects/pack/
git verify-pack -v .git/objects/pack/*.idx

# Clean up
cd ~ && rm -rf /tmp/git-internals
```

---

## 8. Common Mistakes to Avoid

1. **Treating Git as a diff-based VCS:** Git stores **full snapshots** (trees + blobs) per commit, then delta-compresses them later inside packfiles for storage efficiency.
2. **Deploying `.git/` to web servers or Docker images:** Always exclude `.git` via `.dockerignore` or multi-stage builds.
3. **Thinking deleting a file in a new commit removes a secret:** The secret blob remains in `.git/objects` across all prior commits until history is rewritten and rotated.
4. **Confusing `HEAD` with `main`:** `HEAD` is a pointer to your *current* branch (or a raw commit in detached state); `main` is just one branch pointer in `.git/refs/heads/main`.
5. **Running `git gc --prune=now` during recovery:** Never run aggressive GC when trying to rescue lost commits or dangling blobs—it permanently deletes unreachable objects!
6. **Ignoring file mode changes (`100644` vs `100755`):** Trees store executable bit metadata; `chmod +x` creates a new tree hash even if file contents didn't change.
7. **Assuming `git branch` copies files:** Creating a branch writes a 41-byte file in `.git/refs/heads/`—it is $O(1)$ regardless of repo size.

---

## 9. Operational Validation Checkpoint

### Basic Conceptual Questions

<details>
<summary><strong>Q1 [BASIC]: Deduplication Across Renames and Duplicates</strong></summary>

**Scenario:** A developer commits a 500 MB video file `assets/promo.mp4`. Later, a teammate copies it to `marketing/video.mp4` and renames the original to `docs/demo.mp4`. How much additional disk space does Git allocate in `.git/objects` for the three identical copies?

**Answer:** **Zero additional payload disk space** (only negligible bytes for updated tree entries). Because Git is content-addressed, all three paths hash to the exact same SHA-1 blob. Git stores **one** 500 MB blob object in `.git/objects` and references that hash from three tree entries.
</details>

<details>
<summary><strong>Q2 [BASIC]: Why Creating a Git Branch is O(1) Instantaneous</strong></summary>

**Scenario:** In SVN, branching copies directories on the server. In Git, `git branch feature` in a 200 GB repo takes < 2 ms. Why?

**Answer:** A Git branch is not a copy of files; it is a **41-byte text file** (40-character commit SHA-1 + `\n`) inside `.git/refs/heads/<branch-name>`. Creating a branch simply writes that 41-byte pointer file.
</details>

<details>
<summary><strong>Q3 [BASIC]: What Are the Three Trees of Git?</strong></summary>

**Answer:**
1. **Working Directory:** Files checked out on disk for editing.
2. **Staging Area (`.git/index`):** Binary cache of the proposed next commit tree.
3. **Commit History (`HEAD`):** Immutable DAG of committed snapshots in `.git/objects`.
</details>

<details>
<summary><strong>Q4 [BASIC]: What Does a Commit Object Actually Store?</strong></summary>

**Answer:** A commit object stores: (1) the root `tree` hash, (2) zero or more `parent` commit hashes, (3) `author` name/email/timestamp, (4) `committer` name/email/timestamp, and (5) the commit message. It does **not** store file diffs.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5 [SCENARIO]: Demystifying the "Detached HEAD" State</strong></summary>

**Scenario:** A developer runs `git checkout 3c8b1a` and sees `You are in 'detached HEAD' state`. They make 2 commits, then run `git switch main`. Where did those 2 commits go?

**Answer:** Normally `HEAD` contains `ref: refs/heads/main`. In detached `HEAD`, `HEAD` contains the raw commit hash `3c8b1a...`. New commits are created normally in `.git/objects`, but no branch pointer references them. After switching back to `main`, they are unreachable orphans—still recoverable via `git reflog` for 30 days (`git branch rescued <hash>`), after which `git gc` prunes them.
</details>

<details>
<summary><strong>Q6 [SCENARIO]: Rescuing a Staged-But-Never-Committed File After `git reset --hard`</strong></summary>

**Scenario:** You ran `git add payment_fix.go`, then accidentally ran `git reset --hard HEAD`. How do you recover `payment_fix.go`?

**Answer:** `git add` wrote the blob to `.git/objects` before `reset --hard` cleared the index. Run `git fsck --lost-found` (or check `.git/lost-found/other/`), inspect dangling blobs with `git cat-file -p <hash>`, and redirect the matching blob back to `payment_fix.go`.
</details>

<details>
<summary><strong>Q7 [SCENARIO]: Why Two Identical Repos Produce Different Commit Hashes</strong></summary>

**Scenario:** Two engineers initialize separate repos with the exact same `README.md` and commit message `"init"`, yet get different commit hashes. Why?

**Answer:** While their **blob** and **tree** hashes are 100% identical, the **commit** object includes `author`, `committer`, and Unix timestamps. Different timestamps or author emails produce different commit SHA-1 hashes.
</details>

<details>
<summary><strong>Q8 [SCENARIO]: Auditing a Repo for Hidden Large Blobs</strong></summary>

**Scenario:** A clone takes 10 minutes even though `du -sh .` (excluding `.git`) is 12 MB. How do you pinpoint the culprit?

**Answer:** Run `git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)' | grep '^blob' | sort -k3 -n | tail -n 10` to list the largest historical blobs inside `.git/objects/pack/`.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9 [TRICKY]: Why `git cat-file -p` Fails When You Pass a File Path Instead of a Hash</strong></summary>

**Answer:** `git cat-file` operates on **object hashes** (or revision specs like `HEAD:src/auth.go`), not raw filesystem paths. Blobs do not store filenames; filenames only exist inside **Tree** objects.
</details>

<details>
<summary><strong>Q10 [TRICKY]: Lightweight Tag vs. Annotated Tag in `.git/objects`</strong></summary>

**Answer:** A **lightweight tag** (`git tag v1.0`) creates **no object** in `.git/objects`—it only writes a 41-byte commit hash file in `.git/refs/tags/v1.0`. An **annotated tag** (`git tag -a v1.0 -m "Release"`) creates a full immutable **tag object** in `.git/objects` (with tagger, date, message, optional GPG signature), and `.git/refs/tags/v1.0` points to that tag object.
</details>

<details>
<summary><strong>Q11 [TRICKY]: What Happens Inside `.git/objects` When You Run `git commit --amend`?</strong></summary>

**Answer:** Git does **not** mutate the existing commit object (objects are immutable). Instead, it creates a **brand-new commit object** with the updated tree/message pointing to the *same parent* as the old commit, and updates the branch pointer in `.git/refs/heads/<branch>` to the new hash. The old commit remains in `.git/objects` (accessible via `git reflog`) until GC.
</details>

<details>
<summary><strong>Q12 [TRICKY]: SHA-1 Collision Resistance & Git's SHA-256 Transition</strong></summary>

**Answer:** After the 2017 SHAttered SHA-1 collision attack, Git added hardened SHA-1 collision detection (`sha1dc`) by default and introduced experimental SHA-256 repositories (`git init --object-format=sha256`), which expand object hashes from 40 hex chars to 64 hex chars without changing the 4-object DAG model.
</details>

---

> [!cheatsheet] Git Object Model — Master Cheat Sheet
> ### 1. Object Hash & Storage
> - `sha1("<type> <byte_size>\0<raw_bytes>")` — Deterministic content-addressed key compressed with zlib in `.git/objects/XX/YYYY...`
> - `blob` — Raw file bytes (no filename, no permissions)
> - `tree` — Directory list (POSIX mode + type + hash + filename)
> - `commit` — Root tree hash + parent hash(es) + author + committer + message
> - `tag` — Annotated tag pointing to target commit + tagger + date + message + optional GPG signature
>
> ### 2. Pointers & Forensic Plumbing Commands
> - `HEAD` — `"ref: refs/heads/main"` (or raw 40-char SHA-1 in detached `HEAD` state)
> - `git hash-object -w --stdin` — Write a raw blob directly to `.git/objects`
> - `git cat-file -t <hash>` / `git cat-file -p <hash>` — Inspect object type and pretty-print contents
> - `git fsck --lost-found` — Recover dangling blobs after an accidental `git reset --hard`
> - `git rev-list --objects --all` — Audit packfile bloat across all historical commits
>
> ### 3. Production Hygiene Checklist
> - [ ] Exclude `.git/` from web roots, Docker build contexts (`.dockerignore`), and production artifacts
> - [ ] Never run `git gc --prune=now` while attempting to recover dangling blobs or orphaned commits
> - [ ] Read CI branch names from runner env vars (`$GITHUB_REF_NAME`), never `git rev-parse --abbrev-ref HEAD` in detached `HEAD`
> - [ ] Rotate any leaked secret immediately—deleting it in a subsequent commit does not purge `.git/objects`

---

## Interview questions

> [!interview]
> **If you commit a 500 MB file and copy it to two other paths in the same repo, how much extra object storage does Git use?**  
> Virtually zero extra payload storage. Because Git is content-addressed, all three paths hash to the exact same SHA-1 blob in `.git/objects`. Git stores one 500 MB blob and references that hash from three tree entries.

> [!interview]
> **What happens inside `.git/objects` when you run `git commit --amend`?**  
> Git objects are immutable, so the existing commit is never edited. Instead, Git writes a brand-new commit object with the updated tree/message pointing to the same parent commit, and updates `.git/refs/heads/<branch>` to the new hash. The old commit stays in `.git/objects` and remains reachable via `git reflog` until garbage collection.

> [!interview]
> **Why does `git add` followed by `git reset --hard HEAD` still allow you to recover the file?**  
> `git add` hashes and writes the file's blob into `.git/objects` immediately. `git reset --hard` only resets `.git/index` and the working directory; it does not delete loose blobs. You can locate the dangling blob with `git fsck --lost-found` and restore it with `git cat-file -p <hash>`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Git Object Model Quiz](/practice/quiz/learn-git-00-object-model/).

<details>
<summary><strong>1. Which four object types are stored inside <code>.git/objects</code>?</strong></summary>

`blob`, `tree`, `commit`, and `tag` (annotated tag). Lightweight tags and branches are just ref files in `.git/refs/`, not objects.
</details>

<details>
<summary><strong>2. Where does Git store a file's name and POSIX executable permissions (<code>100755</code>)?</strong></summary>

Inside the `tree` object—never inside the `blob` object, which stores only raw file bytes.
</details>

<details>
<summary><strong>3. Why is creating a new Git branch an $O(1)$ operation regardless of repository size?</strong></summary>

Because `git branch <name>` only writes a 41-byte text file (a 40-character SHA-1 hash plus newline) into `.git/refs/heads/<name>`.
</details>

<details>
<summary><strong>4. What does <code>.git/HEAD</code> contain when a repository is in detached <code>HEAD</code> state?</strong></summary>

It contains a raw 40-character commit SHA-1 hash instead of a symbolic reference like `ref: refs/heads/main`.
</details>

<details>
<summary><strong>5. Which plumbing command inspects the type or pretty-printed contents of any Git object hash?</strong></summary>

`git cat-file -t <hash>` prints the object type, and `git cat-file -p <hash>` pretty-prints its contents.
</details>

<details>
<summary><strong>6. Why does deleting a 450 MB binary file in a new commit fail to shrink the repository's clone size?</strong></summary>

Because commits are immutable snapshots in a Merkle DAG; the 450 MB blob remains referenced by earlier commits inside `.git/objects/pack/*.pack` until history is rewritten.
</details>

---

## Summary

- **Content-addressed Merkle DAG:** Every object in `.git/objects` is keyed by `sha1("<type> <size>\0<payload>")` and compressed with zlib.
- **Four core objects:** Blobs hold raw bytes, Trees map names and modes, Commits link snapshots to parents, and Annotated Tags sign releases.
- **Lightweight pointers:** Branches and `HEAD` are 41-byte mutable text files, making branching $O(1)$ and detached `HEAD` simply a raw SHA-1 in `.git/HEAD`.
- **Three Trees & recovery:** `git add` writes blobs to `.git/objects` and updates `.git/index` immediately, making staged-then-reset files recoverable via `git fsck --lost-found`.
- **Next:** Move to [01 · Basic Local Workflow](../01-basic-local-workflow/README.md) to master atomic staging with `git add -p`, `.gitignore` precedence, and safe undo commands.

---

## 11. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Content-Addressed Store** | A key-value database where the lookup key is derived cryptographically from the stored payload (`SHA-1`/`SHA-256`). |
| **DAG (Directed Acyclic Graph)** | Graph structure of commits where edges point backward to parent commits and cycles cannot exist. |
| **Blob** | Git object storing raw file bytes with header `blob <size>\0`, containing no filename or permissions. |
| **Tree** | Git object mapping filenames, POSIX file modes (`100644`, `100755`, `040000`), and types to blob/tree hashes. |
| **Commit** | Immutable snapshot object referencing a root tree, zero or more parent commits, author/committer, and message. |
| **Annotated Tag** | Immutable object (`tag <size>\0`) storing tagger metadata, release message, and optional GPG/SSH signature. |
| **Staging Area (Index)** | Binary cache at `.git/index` holding the proposed root tree for the next commit. |
| **Detached HEAD** | State where `.git/HEAD` contains a raw commit SHA-1 rather than a symbolic branch ref (`ref: refs/heads/...`). |
| **Packfile** | Compressed archive (`.git/objects/pack/*.pack` + `.idx`) storing loose objects using binary delta compression. |
| **Reflog** | Local append-only audit log (`.git/logs/HEAD`) recording every `HEAD` and branch pointer update for 30–90 days. |
| **Plumbing vs. Porcelain** | Low-level Git primitives (`cat-file`, `hash-object`, `update-ref`) vs. high-level user commands (`add`, `commit`, `switch`). |

---

## Further Reading & Sources

* **Pro Git (2nd Edition) — Chapter 10: Git Internals** — Scott Chacon & Ben Straub ([git-scm.com/book/en/v2/Git-Internals-Plumbing-and-Porcelain](https://git-scm.com/book/en/v2/Git-Internals-Plumbing-and-Porcelain))
* **Git Reference Manual — `git-cat-file` & `git-hash-object`** ([git-scm.com/docs](https://git-scm.com/docs))
* **Git SHA-256 Object Format Transition Design** ([git-scm.com/docs/hash-function-transition](https://git-scm.com/docs/hash-function-transition))

---

## Next Step

Now that you understand Git's content-addressed object model, DAG nodes, and pointers, proceed to **[01 · Basic Local Workflow](../01-basic-local-workflow/README.md)** to master staging discipline, `.gitignore` architecture, and atomic commits.
