# Module 07: I/O Redirection and Pipes

<!-- hero: hld -->
**Track 01: Linux · Lesson 8 of 20** · Prerequisites: [01 · Shell Basics and Unix Philosophy](../01-shell-basics-and-philosophy/README.md), [06 · Process Management](../06-process-management/README.md)

> [!sixty]
> 1. **Every process starts with three standard file descriptors:** `0` (`stdin`), `1` (`stdout`), and `2` (`stderr`), which the shell rewires with `dup2()` before `execve()`.
> 2. **Redirections are evaluated strictly left to right.** Always write `cmd > app.log 2>&1` (or `&> app.log`); writing `2>&1 > app.log` duplicates `stderr` to the terminal before redirecting `stdout`.
> 3. **Anonymous pipes (`|`) use a 64 KB kernel ring buffer.** Producer and consumer run concurrently; if the consumer exits early, the producer's next write triggers `SIGPIPE` (exit code `141` = `128 + 13`).
> 4. **Pipelines spawn subshells, so variable mutations inside `cmd | while read` vanish.** Use input redirection (`while read ...; done < file.log`) to keep loop variables in the main shell.
> 5. **Guard pipelines with `set -euo pipefail` and non-zero size checks.** Otherwise an upstream `pg_dump` or `gpg` failure can silently upload a 0-byte backup to S3.

> [!TIP]
> **The Golden Rule of Linux I/O:** Every Linux process starts with three standard file descriptors: `0` (stdin), `1` (stdout), and `2` (stderr). The shell evaluates redirections **strictly from left to right**. To capture both normal logs and error traces into a file, always write `> output.log 2>&1` (or `&> output.log`). If you write `2>&1 > output.log`, stderr is duplicated to the terminal *before* stdout is redirected, resulting in uncaptured error logs!

## Roadmap

Silent 0-byte backups, missing error logs in cron jobs, and counters that mysteriously reset to `0` after a `while read` loop all come from misunderstanding file descriptor order, `SIGPIPE`, and pipeline subshells.

After this lecture you will be able to:
- Trace how `dup2()` and the 64 KB kernel anonymous pipe ring buffer connect `stdin` (`0`), `stdout` (`1`), and `stderr` (`2`) across concurrent processes.
- Explain why `> file.log 2>&1` captures both streams while `2>&1 > file.log` leaks `stderr` to the terminal.
- Use `tee`, `/dev/null`, and process substitution (`<(cmd)`) without temporary-file clutter, and fix subshell variable loss with `< file`.
- Build streaming, backpressure-safe process pipelines without `shell=True` in Go (`io.Pipe`), Node.js (`stream.pipeline`), and Python (`subprocess.Popen`).

> [!key]
> Redirect `stdout` first, then duplicate `stderr` onto it (`> out.log 2>&1`), and always enable `set -euo pipefail` so upstream `SIGPIPE` or crashes never look like success.

<!-- play: learn-chmod-lab -->

---

## 1. Architectural Mental Model: Standard Streams and Kernel Anonymous Pipes

In the Unix programming model, programs do not need to know where their inputs come from or where their outputs go. A program simply reads from File Descriptor (FD) `0` and writes to FD `1` and FD `2`. The shell manipulates these descriptors using the `dup2()` system call before invoking `execve()`.

**Step 1: Producer Process to Kernel Anonymous Pipe**

```mermaid
flowchart TD
    Proc1["Process 1: Producer\n(cat /var/log/nginx.log)\nFD 0: stdin | FD 1: stdout | FD 2: stderr"]
    RingBuf["Kernel Anonymous Pipe\nCircular Ring Buffer (64 KB RAM)"]
    DiskFile["Disk File (errors.log)"]

    Proc1 -->|"FD 1: write()"| RingBuf
    Proc1 -->|"FD 2: 2>"| DiskFile
```

**Step 2: Kernel Pipe to Consumer & Terminal Sinks**

```mermaid
flowchart TD
    RingBuf["Kernel Pipe Buffer (64 KB)"] -->|"FD 0: read()"| Proc2["Process 2: Consumer\n(grep ' 500 ')"]
    Proc2 -->|"FD 1 (stdout) & FD 2 (stderr)"| Terminal["Terminal Screen (/dev/pts/X)"]
```

### The Anonymous Pipe Buffer
When you run `cmd1 | cmd2`:
1. The kernel allocates a **64 KB in-memory circular ring buffer**.
2. Both commands execute **concurrently** in separate child subshell processes.
3. If `cmd1` generates data faster than `cmd2` consumes it, `cmd1` blocks on `write()` when the 64 KB buffer fills.
4. If `cmd2` exits early (e.g. `head -n 5`), any subsequent write by `cmd1` triggers a kernel `SIGPIPE` signal (exit code `141`), terminating the producer cleanly.

> [!model]
> Think of a Unix pipeline as a **64 KB hydraulic hose between two workers**: the shell uses `dup2()` to snap the producer's `FD 1` nozzle onto the hose and the consumer's `FD 0` intake onto the other end. If the consumer drops the hose early, backpressure triggers `SIGPIPE` (`141`) on the producer.

> [!pitfall]
> **Writing `cmd 2>&1 > out.log` or piping into `while read` to accumulate a counter.** Reversing `2>&1` leaves `stderr` pointing at the terminal, and `cat file | while read` runs the loop in a subshell whose variable updates disappear on exit.

---

## 2. Systematic Reference: Redirection Operators

| Operator | Syntax Example | Action Performed | Kernel Operation |
| :--- | :--- | :--- | :--- |
| **`>`** | `cmd > file.txt` | Overwrites `file.txt` with stdout (creates if missing) | `open(O_WRONLY\|O_CREAT\|O_TRUNC)`, `dup2(fd, 1)` |
| **`>>`** | `cmd >> file.txt` | Appends stdout to `file.txt` | `open(O_WRONLY\|O_CREAT\|O_APPEND)`, `dup2(fd, 1)` |
| **`<`** | `cmd < input.json` | Feeds `input.json` to stdin | `open(O_RDONLY)`, `dup2(fd, 0)` |
| **`2>`** | `cmd 2> err.log` | Redirects stderr only to `err.log` | `open(O_WRONLY)`, `dup2(fd, 2)` |
| **`2>&1`** | `cmd > all.log 2>&1` | Merges stderr into stdout stream | `dup2(1, 2)` |
| **`&>`** | `cmd &> all.log` | Bash shortcut for `> all.log 2>&1` | Redirects both stdout and stderr |
| **`\|`** | `cmd1 \| cmd2` | Pipes stdout of `cmd1` to stdin of `cmd2` | `pipe()`, `dup2(pipe_out, 1)`, `dup2(pipe_in, 0)` |
| **`\|&`** | `cmd1 \|& cmd2` | Pipes both stdout and stderr into `cmd2` | Merges FD 1 & 2 into pipe |
| **`tee`** | `cmd \| tee file.txt` | Splits stream: writes to file AND terminal | Userspace stream duplication |
| **`<(cmd)`** | `diff <(cmd1) <(cmd2)` | **Process Substitution:** Exposes command output as a FIFO file | Creates `/dev/fd/63` anonymous pipe descriptor |

---

## 3. Redirection Order: The Classic Trap

The difference between `> file 2>&1` and `2>&1 > file` is one of the most common Linux exam and production interview questions:

```
  CORRECT: cmd > file.log 2>&1
  Step 1: FD 1 (stdout) is redirected to file.log
  Step 2: FD 2 (stderr) is redirected to wherever FD 1 currently points (file.log)
  Result: BOTH stdout and stderr are saved in file.log.

  WRONG:   cmd 2>&1 > file.log
  Step 1: FD 2 (stderr) is redirected to wherever FD 1 currently points (the terminal!)
  Step 2: FD 1 (stdout) is redirected to file.log
  Result: Stderr prints to terminal screen; ONLY stdout is saved in file.log!
```

---

## 4. Production War Story: The Silent Corrupted Backup (SIGPIPE & Missing pipefail)

**Step 1: Pipe Failure & `SIGPIPE` Abort**

```mermaid
sequenceDiagram
    participant Script as backup.sh
    participant Dump as pg_dump (Producer)
    participant Enc as gpg (Consumer)

    Note over Script: pg_dump prod_db | gpg --encrypt > db.enc
    Dump->>Enc: Stream 500GB SQL over pipe
    Note over Enc: Key expired! gpg exits with code 2
    Enc->>Dump: Closed pipe triggers SIGPIPE
    Dump-->>Script: pg_dump aborts (exit 141)
```

**Step 2: Silent 0-Byte Upload**

```mermaid
sequenceDiagram
    participant Cron as Backup Cron
    participant Script as backup.sh
    participant S3 as S3 Storage

    Note over Script: Missing pipefail & set -e - $? ignored!
    Script->>S3: aws s3 cp /backup/db.enc s3://backups/
    Note over S3: Uploads 0-byte file - logs "Succeeded!"
    Note over Cron: 90 days later: ransomware hits, all backups empty!
```

### The Incident
An enterprise fintech platform suffered ransomware encryption. When SREs attempted to restore the primary database from nightly backups, they discovered that every single backup archive generated over the preceding 90 days was **0 bytes in size**.

### The Post-Mortem Data
* **Severity:** SEV-1 (Catastrophic Business Impact)
* **Mean Time to Detect (MTTD):** 90 days (Discovered during emergency disaster recovery)
* **Mean Time to Resolution (MTTR):** 4 days (Manual forensic reconstruction from WAL logs)

### The Root Cause
The production backup script executed:
```bash
pg_dump -U postgres production_db | gzip | aws s3 cp - s3://my-backups/db.sql.gz
```
An expired IAM credential caused `aws s3 cp` to fail immediately. Because standard Bash pipelines report only the exit status of the **final command**, and subsequent lines were poorly guarded without `set -o pipefail`, the script assumed success. `pg_dump` received `SIGPIPE` (Signal 13 / Exit 141) from the kernel as soon as the pipe closed, leaving zero usable data.

### The Fix & Hardening
1. **Enable Strict Pipeline Failure:**
```bash
set -euo pipefail
```
With `pipefail`, if `pg_dump` or `gzip` fails, the pipeline returns that failure code instead of hiding behind the last process.
2. **Validate Archive Non-Zero Byte Sizes:**
```bash
# Verify output file exists and is larger than 100MB before reporting success
FILE_SIZE=$(stat -c%s "/var/backups/db.sql.gz" 2>/dev/null || echo 0)
if [ "$FILE_SIZE" -lt 104857600 ]; then
    echo "FATAL: Backup file suspiciously small ($FILE_SIZE bytes)!" >&2
    exit 1
fi
```

---

## 5. Multi-Language Production Code: Managing Pipes & Standard Streams

Backend applications frequently need to pipe data between external child processes without buffering entire gigabytes in memory.

### Go (`io.Pipe` & `exec.Cmd`)
```go
package main

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"os/exec"
	"time"
)

// StreamPipeline pipes the stdout of cmd1 directly into the stdin of cmd2 in streaming memory.
func StreamPipeline(ctx context.Context) (string, error) {
	cmd1 := exec.CommandContext(ctx, "echo", "apple\nbanana\ncherry\napple\ndate")
	cmd2 := exec.CommandContext(ctx, "sort")
	cmd3 := exec.CommandContext(ctx, "uniq", "-c")

	// Create pipe cmd1 -> cmd2
	pipe1, err := cmd1.StdoutPipe()
	if err != nil {
		return "", err
	}
	cmd2.Stdin = pipe1

	// Create pipe cmd2 -> cmd3
	pipe2, err := cmd2.StdoutPipe()
	if err != nil {
		return "", err
	}
	cmd3.Stdin = pipe2

	var out bytes.Buffer
	cmd3.Stdout = &out

	// Start pipeline
	if err := cmd1.Start(); err != nil {
		return "", err
	}
	if err := cmd2.Start(); err != nil {
		return "", err
	}
	if err := cmd3.Start(); err != nil {
		return "", err
	}

	// Wait in reverse order
	_ = cmd1.Wait()
	_ = cmd2.Wait()
	if err := cmd3.Wait(); err != nil {
		return "", err
	}

	return out.String(), nil
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	result, err := StreamPipeline(ctx)
	if err != nil {
		fmt.Printf("Pipeline failed: %v\n", err)
		return
	}
	fmt.Printf("Pipeline Output:\n%s", result)
}
```

### Node.js / TypeScript (`stream.pipeline`)
```typescript
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

/**
 * Pipes output of a producer command into a consumer and writes to disk.
 */
export async function executeStreamingPipeline(destinationPath: string): Promise<void> {
  // Spawn commands without shell intermediary
  const producer = spawn('echo', ['alpha\nbeta\ngamma\nalpha']);
  const transformer = spawn('sort');

  // Pipe stdout of producer into stdin of transformer
  producer.stdout.pipe(transformer.stdin);

  const fileSink = createWriteStream(destinationPath);

  // Safely manage backpressure and teardowns
  await pipeline(transformer.stdout, fileSink);
  console.log(`✅ Pipeline successfully written to ${destinationPath}`);
}

executeStreamingPipeline('/tmp/sorted_output.txt').catch(console.error);
```

### Python (`subprocess.PIPE`)
```python
import subprocess
import sys

def run_piped_command():
    """
    Simulates: ps aux | grep python | awk '{print $2}' without using shell=True.
    """
    p1 = subprocess.Popen(["ps", "aux"], stdout=subprocess.PIPE)
    p2 = subprocess.Popen(["grep", "python"], stdin=p1.stdout, stdout=subprocess.PIPE)
    
    # Allow p1 to receive a SIGPIPE if p2 exits
    if p1.stdout:
        p1.stdout.close()

    output, err = p2.communicate()
    print("Filtered Process Table:")
    print(output.decode("utf-8"))

if __name__ == "__main__":
    run_piped_command()
```

---

## 6. Practical Hands-On Verification CLI Workflows

Follow these workflows in your Ubuntu terminal:

### Workflow 1: Strict Separation of Output and Errors
```bash
# 1. Run a command producing both stdout and stderr
ls -d /etc /nonexistent_folder_abc > /tmp/stdout.log 2> /tmp/stderr.log

# 2. Inspect separated files
cat /tmp/stdout.log
cat /tmp/stderr.log
```
**Expected Output:**
```text
/etc
ls: cannot access '/nonexistent_folder_abc': No such file or directory
```

### Workflow 2: Process Substitution (`diff <(cmd1) <(cmd2)`)
Compare the outputs of two commands on the fly without creating temporary files:
```bash
# Compare environment variables between two commands
diff -u <(echo -e "A\nB\nC") <(echo -e "A\nB\nMODIFIED")
```
**Expected Output:**
```text
--- /dev/fd/63  2026-11-10 15:20:00
+++ /dev/fd/62  2026-11-10 15:20:00
@@ -1,3 +1,3 @@
 A
 B
-C
+MODIFIED
```

### Workflow 3: Multi-Stream Splitting with `tee`
```bash
# Write to screen AND file simultaneously
echo "CRITICAL EVENT: Database connected" | tee -a /tmp/event.log
cat /tmp/event.log
rm -f /tmp/stdout.log /tmp/stderr.log /tmp/event.log
```

---

## 7. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: The Pipeline Subshell Variable Loss Bug</strong></summary>

**Scenario:** A developer writes a Bash script to count errors in a log file:
```bash
TOTAL_ERRORS=0
cat /var/log/app.log | while read -r line; do
    if [[ "$line" == *"ERROR"* ]]; then
        TOTAL_ERRORS=$((TOTAL_ERRORS + 1))
    fi
done
echo "Final Count: $TOTAL_ERRORS"
```
Even when the file contains 50 error lines, the script prints: `Final Count: 0`.

Why did `TOTAL_ERRORS` remain 0, and how should this script be rewritten?

**Answer:**
In standard Bash, each command in a pipeline (`cmd1 | cmd2`) executes inside its own **forked subshell process**. 

The `while` loop executed in a child subshell, incremented a copy of `TOTAL_ERRORS` in its own private memory, and terminated. When the loop finished, the subshell was destroyed. The parent shell's `TOTAL_ERRORS` was never modified.

**The Fix:** Avoid piping into the loop. Use **Input Redirection** so the loop executes in the main shell:
```bash
TOTAL_ERRORS=0
while read -r line; do
    if [[ "$line" == *"ERROR"* ]]; then
        TOTAL_ERRORS=$((TOTAL_ERRORS + 1))
    fi
done < /var/log/app.log
echo "Final Count: $TOTAL_ERRORS"
```
*(Now `TOTAL_ERRORS` correctly reports 50).*
</details>

<details>
<summary><strong>Question 2: What is Exit Code 141?</strong></summary>

**Scenario:** A deployment health check runs:
`curl -s https://api.internal/metrics | grep "health_ok"`
In your CI log, the pipeline fails with exit status `141`. 

What caused exit code 141, and what signal was dispatched by the kernel?

**Answer:**
Exit code `141` corresponds to **Signal 13 (`SIGPIPE`)**. In Unix conventions, fatal termination by signal results in an exit code of `128 + Signal_Number` (128 + 13 = 141).

`SIGPIPE` occurs when a process attempts to `write()` to a pipe or socket whose reading end has already been closed. For example, if `grep` matched its pattern or terminated early before `curl` finished downloading the full HTTP payload, the kernel closed the pipe. When `curl` attempted its next write, the kernel dispatched `SIGPIPE`, immediately killing `curl`.
</details>

<details>
<summary><strong>Question 3: Discarding Output Efficiently (`/dev/null`)</strong></summary>

**Scenario:** You have a cron job that runs a noisy database health check every minute: `check_db.sh`. You want to silence all regular output, but if an error occurs, you want stderr delivered to the cron mailer.

What is the exact redirection syntax?

**Answer:**
```bash
check_db.sh > /dev/null
```
By redirecting only file descriptor 1 (`stdout`) to the bit-bucket sink `/dev/null`, standard output is discarded. File descriptor 2 (`stderr`) remains connected to the default standard error stream (the terminal or cron daemon mailer), ensuring alerts trigger only when real errors occur.
</details>

---

---

> [!cheatsheet] I/O Redirection & Pipes — Master Cheat Sheet
> ### 1. File Descriptors & Redirection Order
> - `0` = `stdin` (`<`) | `1` = `stdout` (`>`, `>>`) | `2` = `stderr` (`2>`)
> - `cmd > out.log 2>&1` or `cmd &> out.log` — Capture both `stdout` and `stderr`
> - `cmd > /dev/null` — Discard `stdout` while keeping `stderr` visible for alerts
>
> ### 2. Pipes, Splitting & Process Substitution
> - `cmd1 | cmd2` / `cmd1 |& cmd2` — Pipe `stdout` (or `stdout`+`stderr`) via 64 KB kernel buffer
> - `cmd | tee -a file.log` — Write to `stdout` and append to file simultaneously
> - `diff -u <(cmd1) <(cmd2)` — Compare command outputs via `/dev/fd/*` without temp files
> - `while read -r line; do ...; done < file.log` — Avoid pipeline subshell variable loss
>
> ### 3. Production Pipeline Safety Checklist
> - [ ] Enable `set -euo pipefail` in all backup and streaming scripts
> - [ ] Verify output artifact size (`stat -c%s`) after piped backup jobs
> - [ ] Treat exit code `141` (`128 + 13`) as `SIGPIPE` from early reader termination

---

## Interview questions

> [!interview]
> **Why does `cmd > file.log 2>&1` capture both `stdout` and `stderr`, whereas `cmd 2>&1 > file.log` does not?**  
> Bash evaluates redirections strictly left to right. In `> file.log 2>&1`, `FD 1` is pointed to `file.log` first, and then `FD 2` is duplicated to `FD 1`'s target (`file.log`). In `2>&1 > file.log`, `FD 2` is duplicated to `FD 1`'s *original* target (the terminal) before `FD 1` is redirected to `file.log`.

> [!interview]
> **Why does `TOTAL=0; cat app.log | while read -r line; do ((TOTAL++)); done; echo $TOTAL` print `0`?**  
> Each stage of a pipeline (`|`) runs in its own forked child subshell. The `while` loop increments `TOTAL` inside the child subshell's memory, which is discarded when the loop finishes. Redirecting the file directly (`done < app.log`) keeps the loop in the current shell.

> [!interview]
> **What does exit code `141` mean in a pipeline like `curl -s url | grep -q ok`, and why did it happen?**  
> Exit code `141` is `128 + 13` (`SIGPIPE`). Once `grep -q` finds a match, it exits immediately and closes its read end of the pipe; when `curl` tries to write the next chunk into the closed pipe, the kernel terminates `curl` with `SIGPIPE`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question I/O Redirection & Pipes Quiz](/practice/quiz/learn-linux-07-io-redirection-pipes/).

<details>
<summary><strong>1. What are the numeric file descriptors for `stdin`, `stdout`, and `stderr`?</strong></summary>

`0` (`stdin`), `1` (`stdout`), and `2` (`stderr`).
</details>

<details>
<summary><strong>2. What is the difference between `cmd > out.log` and `cmd >> out.log`?</strong></summary>

`>` truncates and overwrites `out.log` (`O_TRUNC`), whereas `>>` appends to the end of `out.log` (`O_APPEND`).
</details>

<details>
<summary><strong>3. Which redirection sends `stdout` to `/dev/null` while still letting `stderr` reach cron mail/logs?</strong></summary>

`cmd > /dev/null`
</details>

<details>
<summary><strong>4. What kernel mechanism backs `cmd1 | cmd2`, and what is its typical buffer size?</strong></summary>

An anonymous in-memory circular ring buffer (64 KB) wired via `pipe()` and `dup2()`.
</details>

<details>
<summary><strong>5. How does `diff <(cmd1) <(cmd2)` avoid creating temporary files on disk?</strong></summary>

Process substitution (`<(...)`) exposes each command's output as a `/dev/fd/<n>` anonymous pipe file descriptor.
</details>

<details>
<summary><strong>6. What does `tee -a app.log` do in a pipeline?</strong></summary>

It reads `stdin` and writes simultaneously to `stdout` and appends (`-a`) to `app.log`.
</details>

---

## Summary

- **Standard streams & `dup2()`:** Processes read FD `0` (`stdin`) and write FD `1` (`stdout`) and FD `2` (`stderr`); redirections evaluate left to right (`> file 2>&1`).
- **64 KB kernel pipes:** `cmd1 | cmd2` runs both commands concurrently and triggers `SIGPIPE` (`141`) if the reader exits early.
- **Avoid subshell traps:** Use `while read ...; done < file` instead of `cat file | while read` when mutating shell variables.
- **Harden piped jobs:** Always pair `set -euo pipefail` with artifact size checks so silent `SIGPIPE` aborts never look like valid backups.
- **Next:** Move to [08 · Text Processing: grep, sed, and awk](../08-text-processing-grep-sed-awk/README.md) to master regex filtering, stream editing, and log aggregation.

---

## Next Step

Now that you understand standard streams, redirection mechanics, and pipeline buffering, proceed to **[08 · Text Processing with Grep, Sed, and Awk](../08-text-processing-grep-sed-awk/README.md)** to master regex filtering, stream editing, and columnar log parsing.
