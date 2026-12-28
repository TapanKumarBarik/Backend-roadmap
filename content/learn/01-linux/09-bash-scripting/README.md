# Module 09: Bash Scripting and Automation

<!-- hero: hld -->
**Track 01: Linux · Lesson 10 of 20** · Prerequisites: [07 · I/O Redirection and Pipes](../07-io-redirection-and-pipes/README.md), [08 · Text Processing](../08-text-processing-grep-sed-awk/README.md)

> [!sixty]
> 1. **Start every script with `set -euo pipefail` and `IFS=$'\n\t'`.** `-e` stops on non-zero exits, `-u` catches unset variables, `-o pipefail` catches upstream pipe failures, and `IFS` prevents space word-splitting.
> 2. **Double-quote every variable expansion (`"$VAR"`) and array (`"$@"`).** Unquoted `$TARGET_PATH` splits `"tenant alpha"` into two arguments, turning `rm -rf` into a multi-tenant data-wipe disaster.
> 3. **Use `trap cleanup EXIT INT TERM` with `mktemp -d`.** Under Bash, `EXIT` (signal `0`) is guaranteed to run on normal exit, `set -e` failure, or signal interruption—unlike trapping only `INT TERM`.
> 4. **Prefer `[[ ... ]]` over `[ ... ]` and `"$@"` over `"$*"`.** `[[ ... ]]` prevents word-splitting/glob bugs and supports `=~` regexes; `"$@"` preserves individual quoted arguments while `"$*"` flattens them into one string.
> 5. **Know the `set -e` condition exception.** Commands inside `if cmd; then`, `while cmd;`, or `cmd1 || cmd2` do not trigger `errexit` when they return non-zero, because the shell is testing their truthiness.

> [!TIP]
> **The Golden Rule of Defensive Bash Scripting:** Always begin mission-critical scripts with the defensive preamble: `set -euo pipefail` and `IFS=$'\n\t'`. Enforce double quotes around **every single variable expansion** (`"$VAR"`) to neutralize word-splitting and wildcard globbing attacks, and bind a cleanup function to the `EXIT` pseudo-signal (`trap cleanup EXIT`) to guarantee that temporary locks, sockets, and files are purged regardless of how the script terminates.

## Roadmap

One unquoted `$TARGET_PATH` with a space, one `if grep ...` misunderstanding, or one stale `/tmp/deploy.lock` left behind after a crash can turn a routine cron script into a SEV-1 outage.

After this lecture you will be able to:
- Harden scripts with `set -euo pipefail`, `IFS=$'\n\t'`, `${1:?msg}` parameter guards, and `shellcheck` validation.
- Distinguish `"$@"` vs. `"$*"`, `[[ ... ]]` vs. `[ ... ]`, and understand when `set -e` intentionally skips `if`/`while`/`||` conditions.
- Guarantee scratch-directory and lock-file cleanup on every exit path using `mktemp -d` and `trap cleanup EXIT INT TERM`.
- Execute and supervise shell scripts safely with timeouts and signal propagation from Go, Node.js, and Python.

> [!key]
> Quote every `"$VAR"` and `"$@"`, guard inputs with `${VAR:?}`, and register `trap cleanup EXIT` so no failure mode leaves leaked locks or half-deleted directories.

<!-- play: learn-chmod-lab -->

---

## 1. Architectural Mental Model: The Defensive Script Execution Engine

A production shell script is not a series of loosely typed commands; it is a compiled-on-the-fly program running inside an isolated child shell environment with explicit signal handling and error traps:

**Step 1: Bootstrap & Input Validation**

```mermaid
flowchart TD
    Shebang["1. #!/usr/bin/env bash + set -euo pipefail\ntrap cleanup EXIT INT TERM"] --> Checks{"2. Validate Args & Env\n[ $# -ge 2 ] && [ -n '$DATABASE_URL' ]"}
```

**Step 2: Idempotent Execution & Trap Teardown**

```mermaid
flowchart TD
    Task1["3. mktemp -d -> Stream DB migration"] --> Task3["Update app version state"]
    Task3 --> Cleanup["4. cleanup(): rm -rf '$SCRATCH_DIR'\nexit 0 (Success) / exit 1 (Failure)"]
    Task1 -.->|Error| Cleanup
```

> [!model]
> Think of `set -euo pipefail` + `trap cleanup EXIT` as an **airplane's flight-control interlock and automatic fire suppression**: `set -euo` aborts the takeoff the instant any sensor reads invalid, and `trap EXIT` deploys the cleanup checklist no matter whether the flight lands normally or aborts mid-runway.

> [!pitfall]
> **Leaving `$TARGET_PATH` unquoted or trapping only `INT TERM` without `EXIT`.** An unquoted path containing a space splits into two arguments under `rm -rf`, and trapping only `INT TERM` leaves lock files behind whenever `set -e` or a syntax error aborts the script.

---

## 2. Taxonomic Reference: The Defensive Bash Preamble

Never write a production automation script without understanding the four essential safety flags:

| Flag | Name | Failure Prevented Without It | Production Impact |
| :--- | :--- | :--- | :--- |
| **`set -e`** | `errexit` | Scripts continue executing subsequent commands after a fatal crash. | Halts execution immediately if any command returns a non-zero exit code. |
| **`set -u`** | `nounset` | Unset variables silently expand to empty strings (`""`). | Catastrophic typos like `rm -rf "$MNT_DIR/*"` become fatal errors before deletion. |
| **`set -o pipefail`** | `pipefail` | Pipelines return the exit status of the *last* command only. | If `pg_dump` fails before `gzip`, the pipeline correctly fails with a non-zero status. |
| **`set -x`** | `xtrace` | Silent debugging during CI/CD failures. | Prints each command and its expanded arguments to stderr before executing. |

---

## 3. Systematic Reference: Parameters and Conditional Operators

### 1. Special Shell Parameters
* **`$0`**: Path/name of the executing script.
* **`$1, $2, ... $9`**: Positional arguments passed to the script.
* **`$#`**: Total number of positional arguments.
* **`"$@"`**: Expands to all positional arguments as **separate quoted strings** (`"$1" "$2" "$3"`). Always use this for looping!
* **`"$*"`**: Expands to all arguments joined into a single string (`"$1 $2 $3"`).
* **`$?`**: Exit status of the most recently executed foreground pipeline (`0` = success).
* **`$$`**: Process ID (PID) of the current script instance.

### 2. Modern Conditional Tests (`[[ ... ]]`)
Always prefer double brackets `[[ ... ]]` over legacy POSIX single brackets `[ ... ]`:

| Expression | Meaning | Example |
| :--- | :--- | :--- |
| **`-f "$FILE"`** | True if path exists and is a regular file | `[[ -f "/etc/app.yaml" ]]` |
| **`-d "$DIR"`** | True if path exists and is a directory | `[[ -d "/var/log/nginx" ]]` |
| **`-z "$STR"`** | True if string length is **zero** (empty) | `[[ -z "$AUTH_TOKEN" ]]` |
| **`-n "$STR"`** | True if string length is **non-zero** (not empty) | `[[ -n "$CLUSTER_NAME" ]]` |
| **`"$A" == "$B"`** | String equality | `[[ "$ENV" == "production" ]]` |
| **`"$A" =~ $REGEX`** | Regular expression match | `[[ "$VERSION" =~ ^v[0-9]+\.[0-9]+ ]]` |
| **`"$N" -eq "$M"`** | Numeric equality (`-ne`, `-lt`, `-le`, `-gt`, `-ge`) | `[[ "$RETRY_COUNT" -gt 5 ]]` |

---

## 4. Production War Story: The Unquoted Word-Splitting Data Deletion

```mermaid
sequenceDiagram
    participant Script as Cron & cleanup-backups.sh
    participant Kernel as Linux Kernel (VFS)
    participant Disk as Shared Storage (/var/backups)

    Note over Script: Arg: "/var/backups/tenant alpha/2024"
    Script->>Script: Unquoted rm -rf $TARGET_DIR splits on space!
    Script->>Kernel: unlinkat("/var/backups/tenant", AT_REMOVEDIR)
    Kernel->>Disk: Recursively unlink /var/backups/tenant
    Note over Disk: 400 customer DB dumps destroyed - tape restore!
```

### The Incident
An enterprise cloud multi-tenant backup system ran a nightly script to purge customer snapshots older than 30 days. One customer configured their organization display name with a space: `"tenant alpha"`.

### The Post-Mortem Data
* **Severity:** SEV-1 (Critical Data Loss)
* **Mean Time to Detect (MTTD):** 10 minutes
* **Mean Time to Resolution (MTTR):** 90 minutes

### The Root Cause
The maintenance script contained:
```bash
TARGET_PATH="/var/backups/$CUSTOMER_NAME/$DATE"
rm -rf $TARGET_PATH
```
Because `$TARGET_PATH` was **unquoted**, Bash evaluated whitespace as parameter delimiters during the word-splitting expansion phase. The single argument expanded into:
```bash
rm -rf /var/backups/tenant alpha/2024
```
The command deleted `/var/backups/tenant`, completely obliterating every single snapshot belonging to every tenant on the system.

### The Fix & Hardening
1. **Always Quote All Variable Expansions:**
```bash
rm -rf "$TARGET_PATH"
```
2. **Implement Guardrails Against Dangerous Deletions:**
```bash
if [[ -z "$TARGET_PATH" || "$TARGET_PATH" == "/" || "$TARGET_PATH" == "/var/backups" ]]; then
    echo "FATAL: Dangerous target path blocked: '$TARGET_PATH'" >&2
    exit 1
fi
```
3. **Mandatory CI/CD Static Analysis:** Enforce `shellcheck` across all repositories to automatically fail builds that contain unquoted variables or unsafe expansion patterns.

---

## 5. Multi-Language Production Code: Scripting & Automation Wrappers

When building production backend tools, engineers often wrap system automation in typed, testable languages.

### Go
```go
package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"syscall"
	"time"
)

// RunAutomationTask executes a system script with strict context timeouts and signal propagation.
func RunAutomationTask(ctx context.Context, scriptPath string, args ...string) error {
	cmd := exec.CommandContext(ctx, scriptPath, args...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr

	fmt.Printf("🚀 Executing automation: %s %v\n", scriptPath, args)
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("automation failed: %w", err)
	}

	fmt.Println("✅ Task completed successfully.")
	return nil
}

func main() {
	// Root context with graceful cancellation
	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	// 30-second execution deadline
	timeoutCtx, timeoutCancel := context.WithTimeout(ctx, 30*time.Second)
	defer timeoutCancel()

	if err := RunAutomationTask(timeoutCtx, "/bin/echo", "Automated deployment task active"); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}
```

### Node.js / TypeScript
````carousel
```typescript
import { spawn } from 'child_process';

interface ScriptOptions {
  timeoutMs?: number;
  env?: NodeJS.ProcessEnv;
}

/**
 * Spawns an automation script with robust error and exit code handling.
 */
export function runScript(command: string, args: string[], options: ScriptOptions = {}): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      timeout: options.timeoutMs || 30000,
      env: { ...process.env, ...options.env },
    });

    child.on('error', (err) => reject(new Error(`Failed to start process: ${err.message}`)));

    child.on('close', (code) => {
      if (code === 0) {
        resolve(code);
      } else {
        reject(new Error(`Script ${command} exited with non-zero status code: ${code}`));
      }
    });
  });
}

async function execute() {
  try {
    await runScript('bash', ['-c', 'echo "Deploying version $APP_VER"'], {
      env: { APP_VER: 'v2.4.1' },
    });
    console.log('✅ Deployment script passed.');
  } catch (err: any) {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  }
}

execute();
```

<!-- slide -->

### Python
```python
import subprocess
import sys
import tempfile
from pathlib import Path

def run_isolated_task(script_content: str, timeout_sec: int = 15) -> int:
    """
    Writes script to a safe temporary file, sets execution bits, and runs it safely.
    """
    with tempfile.NamedTemporaryFile("w", suffix=".sh", delete=False) as temp_script:
        temp_script.write("#!/usr/bin/env bash\nset -euo pipefail\n")
        temp_script.write(script_content)
        temp_path = Path(temp_script.name)

    try:
        temp_path.chmod(0o700)
        proc = subprocess.run(
            [str(temp_path)],
            check=True,
            timeout=timeout_sec,
            text=True
        )
        return proc.returncode
    except subprocess.CalledProcessError as e:
        print(f"❌ Script failed with code {e.returncode}", file=sys.stderr)
        return e.returncode
    finally:
        if temp_path.exists():
            temp_path.unlink()

if __name__ == "__main__":
    task = """
    echo "Running data migration..."
    uname -a
    """
    sys.exit(run_isolated_task(task))
```
````

---

## 6. Practical Hands-On Verification CLI Workflows

Follow these workflows in your Ubuntu terminal:

### Workflow 1: Author a Production-Grade Defensive Script
Create an automated backup script with strict parameter guards and cleanup traps:
```bash
cat << 'EOF' > ~/projects/safe-backup.sh
#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'

# 1. Require target argument
BACKUP_DIR="${1:?FATAL: You must provide a backup directory argument}"

# 2. Setup atomic scratchpad with guaranteed cleanup trap
TMP_DIR=$(mktemp -d "/tmp/backup_scratch.XXXXXX")
cleanup() {
    echo "🧹 Cleaning temporary scratchpad: $TMP_DIR"
    rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

# 3. Perform work
mkdir -p "$BACKUP_DIR"
echo "Backup Manifest Created: $(date)" > "$TMP_DIR/manifest.txt"
cp "$TMP_DIR/manifest.txt" "$BACKUP_DIR/"
echo "✅ Backup successfully archived to $BACKUP_DIR"
EOF

chmod 755 ~/projects/safe-backup.sh
```

### Workflow 2: Test Parameter Enforcement and Trapping
```bash
# 1. Test missing argument rejection
~/projects/safe-backup.sh || echo "Expected: Aborted due to missing argument"

# 2. Test successful execution and observe automatic cleanup
~/projects/safe-backup.sh ~/projects/backup-archive
ls -l ~/projects/backup-archive/manifest.txt

# 3. Clean up
rm -rf ~/projects/safe-backup.sh ~/projects/backup-archive
```

---

## 7. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: `"$@"` vs `"$*"` in Array Looping</strong></summary>

**Scenario:** A script accepts multiple file names as arguments:
`./process-files.sh "report 1.pdf" "summary 2.pdf"`
Inside the script, the developer writes:
```bash
for file in "$*"; do
    echo "Processing: $file"
done
```
The script runs only once, printing: `Processing: report 1.pdf summary 2.pdf`.

Why did the loop not iterate through the two individual files, and what is the fix?

**Answer:**
`"$*"` joins all positional arguments into a **single string**, separated by the first character of `$IFS` (space by default). Therefore, the `for` loop received exactly one combined string and iterated once.

**The Fix:** Use `"$@"`:
```bash
for file in "$@"; do
    echo "Processing: $file"
done
```
`"$@"` expands to each parameter as an **individual quoted string** (`"report 1.pdf"` `"summary 2.pdf"`), preserving argument boundaries and spaces correctly.
</details>

<details>
<summary><strong>Question 2: The `set -e` Condition Evaluation Bypass</strong></summary>

**Scenario:** A developer relies on `set -e` to stop the script on errors. They write:
```bash
set -e
if grep "database_error" /var/log/app.log; then
    echo "Errors detected!"
fi
echo "Script finished successfully!"
```
When `grep` finds no errors, it exits with return code `1`. The developer expects `set -e` to terminate the script, but the script prints `Script finished successfully!`.

Why did `set -e` not abort the script?

**Answer:**
Under the POSIX specification for `errexit` (`set -e`), the shell will **NOT exit if the failing command is part of a conditional test**, such as the condition of an `if`, `while`, or `until` statement, or on the left-hand side of a `&&` or `||` list. 

The `if` statement's purpose is specifically to inspect and branch on the command's exit status. Therefore, a non-zero exit from `grep` is treated as a boolean `false`, allowing the script to jump over the `then` branch and proceed.
</details>

<details>
<summary><strong>Question 3: The `trap cleanup EXIT` Invariant</strong></summary>

**Scenario:** A deployment script creates a temporary database lock file `/tmp/deploy.lock`. The developer installs:
```bash
trap "rm -f /tmp/deploy.lock" INT TERM
```
During deployment, the script crashes due to a syntax error on line 45. The lock file remains on disk, blocking all subsequent automated deployments until manual intervention.

Why did the trap not fire, and what is the proper pseudo-signal?

**Answer:**
The developer trapped only `INT` (`Ctrl+C`) and `TERM` (`kill -15`). A syntax error or command failure that causes a script to exit naturally (or via `set -e` / `exit 1`) does not generate an `INT` or `TERM` signal. 

**The Fix:** Trap the **`EXIT` pseudo-signal**:
```bash
trap "rm -f /tmp/deploy.lock" EXIT
```
In Bash, `EXIT` (signal 0) is guaranteed to execute whenever the shell process exits for **any reason whatsoever**—including normal completion, `set -e` failures, syntax errors, or received signals.
</details>

---

---

> [!cheatsheet] Bash Scripting & Automation — Master Cheat Sheet
> ### 1. Defensive Preamble & Traps
> - `#!/usr/bin/env bash` + `set -euo pipefail` + `IFS=$'\n\t'`
> - `TMP_DIR=$(mktemp -d)` + `trap 'rm -rf "$TMP_DIR"' EXIT INT TERM`
> - `ARG="${1:?FATAL: missing argument}"` — Fail immediately on missing/empty parameter
>
> ### 2. Parameters & Modern Tests (`[[ ... ]]`)
> - `"$@"` — All positional args as separate quoted strings (never `"$*"` for loops)
> - `$#` / `$?` / `$$` — Arg count / last exit code / current script PID
> - `[[ -f "$FILE" ]]` / `[[ -d "$DIR" ]]` — Regular file / directory exists
> - `[[ -z "$S" ]]` / `[[ -n "$S" ]]` — Empty string / non-empty string
> - `[[ "$V" =~ ^v[0-9]+ ]]` — Extended regex match (right side unquoted)
>
> ### 3. Production Automation Checklist
> - [ ] Run `shellcheck` in CI on every `.sh` file
> - [ ] Quote every variable expansion (`"$VAR"`) and validate paths before `rm -rf`
> - [ ] Trap `EXIT` (not only `INT TERM`) so locks and temp dirs always clean up

---

## Interview questions

> [!interview]
> **What is the difference between `"$@"` and `"$*"` when iterating over script arguments?**  
> `"$@"` expands to each positional parameter as its own separate quoted word (`"$1" "$2"`), preserving spaces inside filenames like `"report 1.pdf"`. `"$*"` joins all positional parameters into a single string separated by the first character of `$IFS`, causing a `for` loop to iterate only once.

> [!interview]
> **Why doesn't `set -e` abort a script when `grep "err" app.log` returns exit code `1` inside `if grep "err" app.log; then`?**  
> By POSIX `errexit` rules, `set -e` is intentionally suppressed for commands whose exit status is being tested—inside `if`, `while`, `until` conditions, or on the left side of `&&` / `||` lists—so conditional branching works as expected.

> [!interview]
> **Why should a cleanup handler trap `EXIT` in addition to `INT` and `TERM`?**  
> `INT` and `TERM` only fire on external signals (`Ctrl+C` or `kill -15`). Normal completion, `exit 1`, syntax errors, or `set -e` aborts do not send `INT`/`TERM`, whereas the `EXIT` pseudo-signal (signal `0`) is guaranteed to run on *every* exit path.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Bash Scripting & Automation Quiz](/practice/quiz/learn-linux-09-bash-scripting/).

<details>
<summary><strong>1. What does each letter in `set -euo pipefail` enforce?</strong></summary>

`-e` exits on non-zero status, `-u` treats unset variables as errors, and `-o pipefail` propagates any failing stage's exit code through a pipeline.
</details>

<details>
<summary><strong>2. Why is `[[ ... ]]` preferred over `[ ... ]` in Bash scripts?</strong></summary>

`[[ ... ]]` is a shell keyword that avoids word splitting and pathname globbing on variables, and supports `==` pattern matching and `=~` regexes.
</details>

<details>
<summary><strong>3. What happens if `TARGET_PATH="/var/backups/tenant alpha/2024"` is passed unquoted to `rm -rf $TARGET_PATH`?</strong></summary>

Bash splits on whitespace, passing `/var/backups/tenant` and `alpha/2024` as two separate arguments and wiping `/var/backups/tenant`.
</details>

<details>
<summary><strong>4. Which parameter syntax aborts a script with a custom error message if `$1` is missing or empty?</strong></summary>

`BACKUP_DIR="${1:?FATAL: You must provide a backup directory argument}"`
</details>

<details>
<summary><strong>5. Which pseudo-signal guarantees `cleanup()` runs even when `set -e` aborts the script?</strong></summary>

`EXIT` (`trap cleanup EXIT`).
</details>

<details>
<summary><strong>6. Which static analysis tool catches unquoted variables and unsafe Bash expansions in CI?</strong></summary>

`shellcheck`
</details>

---

## Summary

- **Defensive preamble:** Always start Bash scripts with `set -euo pipefail` and `IFS=$'\n\t'`.
- **Quote everything:** Use `"$VAR"` and `"$@"` to prevent word-splitting data loss, and verify with `shellcheck`.
- **Modern tests & guards:** Prefer `[[ ... ]]` and `${1:?msg}` over legacy `[ ... ]` and silent empty defaults.
- **Guaranteed teardown:** Create scratch spaces with `mktemp -d` and clean them via `trap cleanup EXIT INT TERM`.
- **Next:** Move to [10 · Networking Basics](../10-networking-basics/README.md) to master IP/ports, `ss`, `curl`, `dig`, and WSL2 networking diagnostics.

---

## Next Step

Now that you have mastered shell scripting and automated workflows, proceed to **[10 · Networking Basics](../10-networking-basics/README.md)** to explore TCP/UDP sockets, DNS resolution, IP routing, `ss`, and `curl` wire diagnostics.
