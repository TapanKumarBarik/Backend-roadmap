# Module 16: Capstone Project — Production Log Watchdog Daemon

<!-- hero: hld -->
**Track 01: Linux · Lesson 17 of 20** · Prerequisites: [00 · Setup WSL2](../00-setup-wsl2/README.md) through [15 · Security Basics](../15-security-basics-sudo-firewall/README.md)

> [!sixty]
> 1. **Never supervise production daemons in `screen` or `tmux`.** Package background monitors as `systemd` units with `Restart=on-failure`, `RestartSec=5s`, and `TasksMax=50` so Cgroups bound forks and guarantee clean teardown.
> 2. **Run as a dedicated `nologin` service account (`watchdog`), while `root` owns the script.** `root:root` (`0755`) on `/opt/watchdog/bin/watchdog.sh` prevents a compromised daemon from altering its own executable code on disk.
> 3. **Enforce single-instance execution with `flock -n`.** Without an atomic kernel file lock on `/run/watchdog/watchdog.lock`, overlapping invocations can trigger recursive fork-bomb meltdowns that exhaust `pid_max`.
> 4. **Use `tail -F` (capital F), never `tail -f`.** `tail -F` tracks by filename and reopens rotated logs after `logrotate`, whereas `tail -f` stays stuck on the old renamed inode.
> 5. **Sandbox the unit at the kernel level.** Combine `ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`, `NoNewPrivileges=true`, and explicit `ReadWritePaths=` to restrict blast radius.

## Roadmap

Everything from permissions, users, `flock`, `grep`/`awk`, `journald`, and `systemd` sandboxing comes together when you build a real, fault-tolerant Linux daemon from scratch.

After this lecture you will be able to:
- Architect a least-privilege production daemon using a dedicated `/usr/sbin/nologin` service user and root-owned immutable scripts.
- Prevent duplicate-instance race conditions and fork bombs using `flock -n` and `TasksMax=50`.
- Harden `systemd` units with kernel mount/privilege sandboxes (`ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`, `NoNewPrivileges=true`).
- Deploy, verify, and clean up a live log-monitoring watchdog daemon in Bash, Go, Node.js, or Python.

> [!key]
> A production daemon is only as safe as its privilege and supervision model: immutable root-owned code, unprivileged runtime user, `flock` single-instance lock, and kernel-enforced `systemd` sandboxing.

<!-- play: learn-chmod-lab -->

> **Estimated Reading Time:** 35 minutes  
> **Target Audience:** Backend Engineers, Site Reliability Engineers, DevOps Practitioners.

> [!TIP]
> **The Golden Rule of Linux Production Daemons:** A production service is only as resilient as its supervision and privilege model. Never run background monitoring scripts in detached `screen` or `tmux` sessions. Always package the script under **systemd supervision**, execute under a **dedicated unprivileged system service user** (`/usr/sbin/nologin`), lock files against duplicate instances (`flock`), and enforce kernel-level sandbox isolation (`ProtectSystem=strict`, `NoNewPrivileges=true`).

---

## 1. Architectural Mental Model: The Production Watchdog Subsystem

In this capstone project, you combine everything you have learned across the 16 Linux modules into an automated, production-grade telemetry watchdog daemon:

**Step 1: Systemd Supervision & Runtime Identity**

```mermaid
flowchart TD
    Unit["log-watchdog.service (Restart=on-failure, TasksMax=50)"] --> Sandbox["Sandbox (ProtectSystem=strict, PrivateTmp=true)"]
    Sandbox --> Daemon["watchdog.sh (User: watchdog UID 996)"]
    Daemon --> Lock["flock (/run/watchdog/watchdog.lock)"]
```

**Step 2: Log Stream Processing & Alert Sinks**

```mermaid
flowchart TD
    Syslog["/var/log/syslog or journald"] --> Stream["tail -F stream"]
    Stream --> Filter["grep -E 'ERROR|FATAL' | awk"]
    Filter --> Counter["Sliding window (> 5 errors/min)"]
    Counter --> AlertLog["/var/log/watchdog/alerts.log (0640)"]
    Counter --> Journal["systemd-cat / journald (<3> alerts)"]
```

> [!model]
> Think of a **hardened `systemd` watchdog** like a **sealed cleanroom lab**: the technician (`watchdog` user) enters with no personal keys (`nologin`), works only inside the designated glass tray (`ReadWritePaths=`), cannot rewrite the lab manual (`root:root` `0755` script), and is gated by an airlock (`flock -n`) so two shifts never collide on the same bench.

> [!pitfall]
> **Using `tail -f` or letting the service user own the executable script.** Lowercase `tail -f` silently stops reading after `logrotate` renames the log file, and `chown watchdog:watchdog watchdog.sh` lets an attacker with code execution as `watchdog` overwrite the script for persistence.

---

## 2. Taxonomic Reference: Production Daemon Architecture Components

| Component | Filesystem Location | Permissions | Ownership | Architectural Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| **System Service Account** | `/etc/passwd` entry | N/A | `UID < 1000` | Unprivileged identity; shell is `/usr/sbin/nologin`. |
| **Executable Script** | `/opt/watchdog/bin/watchdog.sh` | `0755` (`rwxr-xr-x`) | `root:root` | Immutable execution logic (script cannot be modified by daemon user!). |
| **Runtime PID Lock** | `/run/watchdog/watchdog.lock` | `0644` (`rw-r--r--`) | `watchdog:watchdog` | Enforces single-instance execution via `flock`. |
| **Alert Log Sink** | `/var/log/watchdog/alerts.log` | `0640` (`rw-r-----`) | `watchdog:adm` | Persistent event sink readable by operations team. |
| **Systemd Service Unit** | `/etc/systemd/system/log-watchdog.service` | `0644` (`rw-r--r--`) | `root:root` | Declares restart policies, cgroup caps, and sandbox constraints. |

---

## 3. Systematic Breakdown: Systemd Hardening Directives

Production unit files should leverage the Linux kernel's namespaces and seccomp filters to enforce strict least-privilege sandboxing:

```ini
[Service]
# File System Sandboxing
ProtectSystem=strict
# Mounts /, /usr, /boot, and /etc as read-only for the process!

ProtectHome=true
# Completely hides /home, /root, and /run/user from the daemon!

PrivateTmp=true
# Grants the process its own isolated /tmp filesystem namespace.

# Privilege Escalation Hardening
NoNewPrivileges=true
# Prevents process or its children from gaining new privileges (blocks SUID binaries).

ProtectKernelTunables=true
ProtectControlGroups=true
# Forbids modification of /proc/sys, /sys, and cgroup hierarchies.

LimitNOFILE=65536
TasksMax=50
# Prevents fork bombs by strictly limiting total processes in the Cgroup to 50.
```

---

## 4. Production War Story: The Unsupervised Watchdog Fork-Bomb Meltdown

**Step 1: Unclocked Cron Spawns Duplicate Loops**

```mermaid
sequenceDiagram
    actor Cron as Crontab (* * * * *)
    participant Script as watchdog.sh

    Note over Cron,Script: Cron runs every minute without flock
    Cron->>Script: Run 1 starts background loop
    Note over Script: Log stream hangs on pipe buffer
    Cron->>Script: 60s later: Run 2 starts duplicate loop
    Cron->>Script: 120s later: Run 3 starts duplicate loop
```

**Step 2: Recursive Subshell Exhausts `pid_max`**

```mermaid
sequenceDiagram
    participant Script as watchdog.sh
    participant Kernel as Kernel Scheduler
    participant Host as Production Host

    Note over Script: Read error inside unquoted subshell
    Script->>Script: Recursive bash -c "$0" on error
    Script->>Kernel: 15,000 child processes spawned in 12s
    Kernel-->>Host: EAGAIN (pid_max exhausted)
    Note over Host: System locks, SSH drops -> SEV-1 hard reboot
```

### The Incident
An operations team deployed an automated log monitoring shell script using cron (`* * * * * /opt/scripts/watchdog.sh`). When the monitored application rotated its log file, the script encountered an unhandled file reading error. 

A retry loop inside the script called itself recursively without checking for existing instances. Over a single weekend, thousands of concurrent background shell instances were spawned, exhausting the Linux kernel's process ID limit (`pid_max`). The host machine locked up completely, dropping all web APIs.

### The Post-Mortem Data
* **Severity:** SEV-1 (Production Server Freeze)
* **Mean Time to Detect (MTTD):** 10 minutes
* **Mean Time to Resolution (MTTR):** 25 minutes

### The Root Cause
1. **Missing Process Lock (`flock`):** The script failed to ensure that only one instance was executing simultaneously.
2. **Missing Systemd Supervision:** Delegating background loops to cron without lifecycle management.
3. **No Process Cgroup Limits (`TasksMax`):** The script was allowed to fork unlimited child processes without constraint.

### The Fix & Hardening
1. **Flock Invariant:** Wrap daemon logic inside an atomic kernel file lock:
```bash
exec 200>"/run/watchdog/watchdog.lock"
flock -n 200 || { echo "Daemon already executing. Exiting." >&2; exit 0; }
```
2. **Supervised Service:** Move daemon to a managed `systemd` service with `TasksMax=50` and `Restart=on-failure`.

---

## 5. Multi-Language Production Code: Production Watchdog Implementations

Below are the complete production implementations of the watchdog daemon in Go, Node.js/TypeScript, and Python.

### Go
```go
package main

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"os/signal"
	"regexp"
	"syscall"
	"time"
)

// LogWatchdog monitors log streams for critical error patterns
type LogWatchdog struct {
	errorThreshold int
	windowDuration time.Duration
	alertFile      string
}

func (w *LogWatchdog) Start(ctx context.Context, inputScanner *bufio.Scanner) {
	errorRegex := regexp.MustCompile(`(?i)(FATAL|CRITICAL|PANIC|500 Internal)`)
	alertSink, err := os.OpenFile(w.alertFile, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0640)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Failed to open alert sink: %v\n", err)
		return
	}
	defer alertSink.Close()

	errorTimestamps := []time.Time{}

	for inputScanner.Scan() {
		select {
		case <-ctx.Done():
			fmt.Println("🛑 Watchdog shutting down cleanly...")
			return
		default:
			line := inputScanner.Text()
			if errorRegex.MatchString(line) {
				now := time.Now()
				errorTimestamps = append(errorTimestamps, now)

				// Prune timestamps older than windowDuration
				cutoff := now.Add(-w.windowDuration)
				validIdx := 0
				for i, ts := range errorTimestamps {
					if ts.After(cutoff) {
						validIdx = i
						break
					}
				}
				errorTimestamps = errorTimestamps[validIdx:]

				if len(errorTimestamps) >= w.errorThreshold {
					alertMsg := fmt.Sprintf("[%s] ALERT: Error threshold exceeded! %d errors detected in %v: %s\n",
						now.Format(time.RFC3339), len(errorTimestamps), w.windowDuration, line)
					alertSink.WriteString(alertMsg)
					fmt.Print(alertMsg)
					// Reset window to avoid flapping
					errorTimestamps = nil
				}
			}
		}
	}
}

func main() {
	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	dog := &LogWatchdog{
		errorThreshold: 5,
		windowDuration: 60 * time.Second,
		alertFile:      "/tmp/watchdog_alerts.log",
	}

	fmt.Println("🚀 Go Log Watchdog started. Streaming stdin...")
	scanner := bufio.NewScanner(os.Stdin)
	dog.Start(ctx, scanner)
}
```

### Node.js / TypeScript
````carousel
```typescript
import * as fs from 'fs';
import * as readline from 'readline';

interface WatchdogOptions {
  threshold: number;
  windowMs: number;
  alertFilePath: string;
}

export class WatchdogDaemon {
  private timestamps: number[] = [];
  private readonly regex = /(FATAL|CRITICAL|PANIC|500 Internal)/i;

  constructor(private readonly options: WatchdogOptions) {}

  public async monitorStream(stream: NodeJS.ReadableStream): Promise<void> {
    const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

    for await (const line of rl) {
      if (this.regex.test(line)) {
        const now = Date.now();
        this.timestamps.push(now);

        // Filter timestamps within window
        const cutoff = now - this.options.windowMs;
        this.timestamps = this.timestamps.filter((ts) => ts >= cutoff);

        if (this.timestamps.length >= this.options.threshold) {
          const alert = `[${new Date().toISOString()}] THRESHOLD EXCEEDED: ${this.timestamps.length} errors in ${this.options.windowMs / 1000}s\n`;
          fs.appendFileSync(this.options.alertFilePath, alert);
          process.stdout.write(`🚨 ${alert}`);
          this.timestamps = []; // Reset window
        }
      }
    }
  }
}
```

<!-- slide -->

### Python
```python
import sys
import re
import time
from collections import deque
from pathlib import Path

class LogWatchdog:
    def __init__(self, threshold: int = 5, window_sec: int = 60, alert_log: str = "/tmp/alerts.log"):
        self.threshold = threshold
        self.window_sec = window_sec
        self.alert_path = Path(alert_log)
        self.timestamps = deque()
        self.pattern = re.compile(r"(FATAL|CRITICAL|PANIC|500 Internal)", re.IGNORECASE)

    def process_line(self, line: str) -> None:
        if self.pattern.search(line):
            now = time.time()
            self.timestamps.append(now)

            # Evict timestamps older than window
            while self.timestamps and self.timestamps[0] < now - self.window_sec:
                self.timestamps.popleft()

            if len(self.timestamps) >= self.threshold:
                alert_text = f"[{time.strftime('%Y-%m-%dT%H:%M:%SZ')}] ALERT: {len(self.timestamps)} errors in {self.window_sec}s | Offending line: {line.strip()}\n"
                with open(self.alert_path, "a", encoding="utf-8") as f:
                    f.write(alert_text)
                sys.stdout.write(f"🚨 {alert_text}")
                sys.stdout.flush()
                self.timestamps.clear()

if __name__ == "__main__":
    dog = LogWatchdog()
    for raw_line in sys.stdin:
        dog.process_line(raw_line)
```
````

---

## 6. Practical Hands-On Capstone Deployment Workflow

Deploy the entire production watchdog subsystem in your Ubuntu environment:

### Step 1: Provision the Service Identity and Directories
```bash
# 1. Provision dedicated system user with no login shell
sudo useradd --system \
             --no-create-home \
             --shell /usr/sbin/nologin \
             --comment "Watchdog Monitoring Service Account" \
             watchdog

# 2. Create directory hierarchy
sudo mkdir -p /opt/watchdog/bin
sudo mkdir -p /var/log/watchdog
sudo mkdir -p /run/watchdog

# 3. Set strict least-privilege ownership
sudo chown -R root:root /opt/watchdog
sudo chown -R watchdog:watchdog /var/log/watchdog /run/watchdog
sudo chmod 755 /opt/watchdog/bin
sudo chmod 750 /var/log/watchdog /run/watchdog
```

### Step 2: Deploy the Defensive Watchdog Shell Script
```bash
sudo tee /opt/watchdog/bin/watchdog.sh << 'EOF'
#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'

# 1. Enforce single-instance execution via kernel file lock
LOCKFILE="/run/watchdog/watchdog.lock"
exec 200>"$LOCKFILE"
flock -n 200 || { echo "Watchdog daemon is already running." >&2; exit 0; }

ALERT_LOG="/var/log/watchdog/alerts.log"
INPUT_LOG="/var/log/watchdog/input.log"
touch "$INPUT_LOG" "$ALERT_LOG"

echo "🚀 [$(date -u +%FT%TZ)] Watchdog daemon initialized (PID: $$)" >> "$ALERT_LOG"

# 2. Clean exit trap
cleanup() {
    echo "🛑 [$(date -u +%FT%TZ)] Watchdog daemon terminating cleanly." >> "$ALERT_LOG"
}
trap cleanup EXIT INT TERM

# 3. Stream input log and parse with grep & awk
tail -n 0 -F "$INPUT_LOG" 2>/dev/null | while read -r line; do
    if echo "$line" | grep -Eqi "(FATAL|CRITICAL|PANIC|500 Internal)"; then
        TIMESTAMP=$(date -u +%FT%TZ)
        echo "🚨 [$TIMESTAMP] ALERT TRIGGERED: $line" | tee -a "$ALERT_LOG"
    fi
done
EOF

# Make script executable
sudo chmod 755 /opt/watchdog/bin/watchdog.sh
```

### Step 3: Install and Hardened the Systemd Unit
```bash
sudo tee /etc/systemd/system/log-watchdog.service << 'EOF'
[Unit]
Description=Production Enterprise Log Watchdog Daemon
After=network.target
Documentation=https://docs.example.com/watchdog

[Service]
Type=simple
User=watchdog
Group=watchdog
WorkingDirectory=/var/log/watchdog
ExecStart=/opt/watchdog/bin/watchdog.sh
Restart=on-failure
RestartSec=5s
TasksMax=50
TimeoutStopSec=15s

# Linux Kernel Security Sandboxing
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
NoNewPrivileges=true
ReadWritePaths=/var/log/watchdog /run/watchdog

[Install]
WantedBy=multi-user.target
EOF

# Reload and start service
sudo systemctl daemon-reload
sudo systemctl enable --now log-watchdog.service
```

### Step 4: Verify Live Operation and Trigger Alerts
```bash
# 1. Confirm service is running cleanly under watchdog user
systemctl status log-watchdog.service --no-pager

# 2. Inject simulated error payloads into the input log
echo "INFO: User authentication successful" | sudo -u watchdog tee -a /var/log/watchdog/input.log
echo "FATAL: Database primary replica connection timeout!" | sudo -u watchdog tee -a /var/log/watchdog/input.log

# 3. Inspect generated alert log
cat /var/log/watchdog/alerts.log
```
**Expected Output:**
```text
🚀 [2026-11-10T16:45:00Z] Watchdog daemon initialized (PID: 12450)
🚨 [2026-11-10T16:45:02Z] ALERT TRIGGERED: FATAL: Database primary replica connection timeout!
```

### Step 5: Clean Up
```bash
sudo systemctl stop log-watchdog.service
sudo systemctl disable log-watchdog.service
sudo rm -f /etc/systemd/system/log-watchdog.service
sudo rm -rf /opt/watchdog /var/log/watchdog /run/watchdog
sudo userdel watchdog 2>/dev/null || true
sudo systemctl daemon-reload
```

---

## 7. Operational Validation Checkpoint

<details>
<summary><strong>Question 1: Why `tail -F` (Capital F) is Mandatory for Log Tailing</strong></summary>

**Scenario:** A developer writes a log monitor using `tail -f /var/log/nginx/access.log`. The monitor runs smoothly for 24 hours. At 00:00 midnight, logrotate renames `access.log` to `access.log.1` and creates a new empty `access.log`. The monitor stops receiving new events completely, even though Nginx is actively logging.

Why did `tail -f` fail, and why does `tail -F` solve it?

**Answer:**
Lowercase `tail -f` tracks the **underlying open file descriptor / inode**. 

When `logrotate` executes, it renames the file (which keeps the same inode number). `tail -f` remains attached to the renamed file `access.log.1` and receives no new writes. 

**Capital `tail -F`** tracks by **filename**. If the underlying inode is rotated or replaced, `tail -F` automatically re-opens the new file with the same name, continuing uninterrupted log streaming.
</details>

<details>
<summary><strong>Question 2: Systemd Security Sandboxing: `ProtectSystem=strict`</strong></summary>

**Scenario:** In the watchdog unit file, `ProtectSystem=strict` is set. An attacker finds a command injection vulnerability in `watchdog.sh` and executes:
`echo "hacked" > /etc/issue`.
The exploit command immediately crashes with `Read-only file system`.

How did systemd enforce this protection at the kernel level?

**Answer:**
When `ProtectSystem=strict` is specified, systemd launches the process inside an isolated **Linux Mount Namespace (`CLONE_NEWNS`)** where `/`, `/usr`, `/etc`, and `/boot` are mounted with the **read-only (`MS_RDONLY`)** kernel mount flag. 

Even if the process is compromised or executes with elevated rights, the Linux Virtual File System (VFS) rejects all write system calls (`open(O_WRONLY)`) with `EROFS: Read-only file system`. Only paths explicitly whitelisted via `ReadWritePaths=` remain writable.
</details>

<details>
<summary><strong>Question 3: Why Daemon Scripts Must Be Owned by Root</strong></summary>

**Scenario:** In Step 1 of the capstone deployment, the script `/opt/watchdog/bin/watchdog.sh` was owned by `root:root` with permissions `0755`, while the service was executed by the unprivileged user `watchdog`.

Why would it be a severe security flaw to set `chown watchdog:watchdog /opt/watchdog/bin/watchdog.sh`?

**Answer:**
If the unprivileged `watchdog` user owned the executable script, any vulnerability that allowed code execution as `watchdog` would allow an attacker to **modify or overwrite `watchdog.sh`**. 

While `watchdog.sh` executes as `watchdog`, maintaining ownership by `root` guarantees **code immutability**: the unprivileged daemon process cannot alter its own source code on disk, preventing attackers from persisting malware or modifying monitoring logic.
</details>

---

> [!cheatsheet] Production Log Watchdog — Master Cheat Sheet
> ### 1. Least-Privilege File Layout
> - `sudo useradd --system --no-create-home --shell /usr/sbin/nologin watchdog`
> - `/opt/watchdog/bin/watchdog.sh` — `root:root`, `0755` (immutable to `watchdog`)
> - `/var/log/watchdog/` & `/run/watchdog/` — `watchdog:watchdog`, `0750`
>
> ### 2. Defensive Script & Sandbox Invariants
> - `set -euo pipefail` + `IFS=$'\n\t'` + `trap cleanup EXIT INT TERM`
> - `exec 200>"/run/watchdog/watchdog.lock" && flock -n 200 || exit 0`
> - `tail -n 0 -F "$INPUT_LOG"` (capital `-F` survives `logrotate`)
> - `ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`, `NoNewPrivileges=true`, `TasksMax=50`, `ReadWritePaths=/var/log/watchdog /run/watchdog`
>
> ### 3. Capstone Deployment Checklist
> - [ ] Script owned by `root:root` (`0755`), runtime dirs owned by `watchdog`
> - [ ] Single-instance lock enforced with `flock -n`
> - [ ] `systemd` unit sandboxed and bounded with `TasksMax=50`
> - [ ] Log tailing uses `tail -F` so log rotation never drops events

---

## Interview questions

> [!interview]
> **Why did `tail -f /var/log/nginx/access.log` stop emitting events at midnight after `logrotate` ran?**  
> Lowercase `tail -f` follows the open inode/file descriptor, so when `logrotate` renames `access.log` to `access.log.1`, `tail -f` keeps watching the old renamed file. Capital `tail -F` tracks by filename and automatically reopens the newly created `access.log`.

> [!interview]
> **How does `ProtectSystem=strict` in a `systemd` unit stop a compromised daemon from modifying `/etc/issue`?**  
> Systemd runs the unit in a dedicated Linux mount namespace (`CLONE_NEWNS`) with `/`, `/usr`, `/etc`, and `/boot` mounted read-only (`MS_RDONLY`). Any write call fails in the VFS with `EROFS: Read-only file system`, except on paths explicitly listed in `ReadWritePaths=`.

> [!interview]
> **Why should `/opt/watchdog/bin/watchdog.sh` be owned by `root:root` (`0755`) even though `User=watchdog` executes it?**  
> Separating code ownership (`root`) from execution identity (`watchdog`) guarantees code immutability: even if the `watchdog` process is exploited, it lacks write permission to modify its own script on disk.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Log Watchdog Quiz](/practice/quiz/learn-linux-16-capstone-project/).

<details>
<summary><strong>1. Why should a service account like `watchdog` be created with `--shell /usr/sbin/nologin`?</strong></summary>

To prevent interactive login shells for the service account while still allowing `systemd` to execute the unit under that UID.
</details>

<details>
<summary><strong>2. What does `flock -n 200` do in `watchdog.sh`?</strong></summary>

It attempts a non-blocking exclusive kernel file lock on file descriptor 200; if another instance already holds the lock, it exits immediately instead of spawning duplicate daemons.
</details>

<details>
<summary><strong>3. Which `systemd` directive prevents a runaway script from spawning thousands of child processes and exhausting `pid_max`?</strong></summary>

`TasksMax=50` (caps total processes/threads inside the service's Cgroup).
</details>

<details>
<summary><strong>4. Why must `ReadWritePaths=/var/log/watchdog /run/watchdog` be paired with `ProtectSystem=strict`?</strong></summary>

`ProtectSystem=strict` mounts the entire filesystem hierarchy read-only, so `ReadWritePaths=` explicitly carves out only the directories the daemon must write to.
</details>

<details>
<summary><strong>5. What is the difference between `tail -f` and `tail -F` during log rotation?</strong></summary>

`tail -f` follows the original inode and stalls after rotation; `tail -F` follows the filename and reopens the new file automatically.
</details>

<details>
<summary><strong>6. What does `NoNewPrivileges=true` block at the kernel level?</strong></summary>

It prevents the service and its children from gaining elevated privileges via `setuid`/`setgid` binaries or filesystem capabilities.
</details>

---

## Summary

- **Unprivileged execution + immutable code:** Run as a `--system` `nologin` user (`watchdog`) while keeping scripts owned by `root:root` (`0755`).
- **Prevent overlap and fork bombs:** Combine `flock -n` with `systemd` `TasksMax=50` and `Restart=on-failure`.
- **Kernel sandboxing is free defense-in-depth:** Use `ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`, `NoNewPrivileges=true`, and `ReadWritePaths=`.
- **Survive log rotation:** Always use `tail -F` when streaming rotating log files.

---

## Track Complete!

Congratulations! You have completed the entire **Linux System Fundamentals** track (Modules 00 through 16). You have mastered the kernel, shell parsing, filesystems, permissions, identity, package management, process supervision, pipelines, text processing, network wire diagnostics, systemd daemons, storage mounts, SSH security, and logging architectures.

Continue to **[Path 8 · Step 2: Git and Version Control](../../08-git-and-version-control/00-git-object-model-and-mental-model/README.md)** to master version control, distributed workflows, rebase internals, and collaboration pipelines!
