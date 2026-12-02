# Module 17: Cron, `systemd` Timers & `flock` Scheduling

> **Prerequisites:** [11 · `systemd` Services](../11-systemd-services/README.md), [14 · Logging & `journald`](../14-logging-and-journald/README.md)  
> **Estimated Reading Time:** ~35 minutes  
> **Target Audience:** Backend Engineers, Site Reliability Engineers, DevOps & Platform Developers

> [!TIP]
> **The Golden Rule of Linux Scheduling:** Never trust a bare `crontab` line in production without **two** guardrails: (1) an explicit **`flock -n` lock** so a slow run never overlaps with the next tick, and (2) **absolute paths + `2>&1` logging** (or better yet, a **`systemd` `.timer` + `.service`** unit with `Persistent=true` and automatic `journald` capture).

---

## 1. Architectural Mental Model: `cron` vs. `systemd` Timers

When `crond` wakes up every minute, it forks a minimal `/bin/sh` child process with an almost empty environment (`HOME`, `LOGNAME`, `SHELL=/bin/sh`, `PATH=/usr/bin:/bin`). It does **not** load `~/.bashrc`, does **not** track child processes in a Cgroup, and does **not** know if last night's job is still running.

By contrast, **`systemd` timers** separate *when* to run (`.timer`) from *how* to run (`.service`), placing every scheduled execution inside an isolated kernel Cgroup with resource limits, jitter control, and structured logging:

```mermaid
flowchart LR
    T["backup.timer\nOnCalendar=02:00\nRandomizedDelaySec=5m\nPersistent=true"] -->|"Triggers"| S["backup.service\nType=oneshot\nUser=backup\nMemoryMax=1G"]
    S -->|"Acquires exclusive FD lock"| FL["flock -n /run/lock/backup.lock"]
    FL -->|"Granted"| RUN["/usr/local/bin/pg_backup.sh"]
    FL -->|"Busy (exit 0 or 1)"| SKIP["Skip overlap safely"]
    RUN --> J["journald (journalctl -u backup.service)"]
```

### Key Internals: Why `systemd` Timers Beat Legacy `cron`

| Feature | Legacy `cron` (`crontab -e`) | `systemd` `.timer` + `.service` |
| :--- | :--- | :--- |
| **Environment & Shell** | Minimal `/bin/sh`, tiny `PATH` | Explicit `EnvironmentFile=`, `User=`, `WorkingDirectory=` |
| **Missed Runs (Reboot/Downtime)** | Silently skipped forever | **`Persistent=true`** catches up immediately on boot |
| **Thundering Herd Prevention** | All servers fire at `00` seconds past the minute | **`RandomizedDelaySec=5m`** spreads fleet load smoothly |
| **Logging & Alerting** | Local mail spool or silent unless `>> log 2>&1` | Automatic **`journald`** capture + `OnFailure=` alert hook |
| **Resource Isolation** | None—runaway job can OOM the entire host | **`MemoryMax=`**, **`CPUQuota=`**, **`TimeoutStartSec=`** |
| **Overlap Protection** | None—spawns concurrent duplicates | Single-instance unit state + `flock` |

---

## 2. Production War Story: The 02:00 AM Backup Overlap Stampede

```mermaid
sequenceDiagram
    actor Cron as crond (Every 15 min)
    participant Lock as No Lock Used!
    participant Script as sync_warehouse.py
    participant DB as Primary PostgreSQL

    Note over Script: Normal runtime: 4 minutes
    Cron->>Script: 02:00 Tick #1 starts (PID 101)
    Script->>DB: Heavy analytical query (table grows 10x -> takes 22 min)
    Cron->>Script: 02:15 Tick #2 starts (PID 205) — Overlap!
    Script->>DB: 2nd identical heavy query -> I/O wait jumps to 85%
    Cron->>Script: 02:30 Tick #3 starts (PID 312) — Stampede!
    DB-->>Script: Connection pool exhausted (100/100 connections)
    Note over DB: Live API traffic fails with 503 Service Unavailable!
```

### The Incident
A fintech analytics team scheduled `*/15 * * * * python3 /opt/etl/sync_warehouse.py` in `crontab`. For 6 months it finished in 4 minutes. After a major partner launch, the source table grew 10x and the query took **22 minutes**.

### The Post-Mortem Data
- **Severity:** SEV-1 (Production API Outage, 42 minutes)
- **Root Cause:** Every 15 minutes `crond` spawned another overlapping copy of `sync_warehouse.py`. By 03:00 AM, 5 copies were hammering the same PostgreSQL primary simultaneously, exhausting all DB connections and saturating disk IOPS (`%util = 100%`).
- **Fix:** Wrapped execution in `/usr/bin/flock -n /run/lock/sync_warehouse.lock`, migrated the job to a `systemd` `.timer` + `.service` with `TimeoutStartSec=12m` and `MemoryMax=2G`, and pointed `OnFailure=alert-slack@%n.service` to trigger an immediate alert on timeout.

---

## 3. Systematic Reference: `cron`, `flock`, & `systemd` Timers

```text
┌───────────── minute (0 - 59)
│ ┌───────────── hour (0 - 23)
│ │ ┌───────────── day of month (1 - 31)
│ │ │ ┌───────────── month (1 - 12)
│ │ │ │ ┌───────────── day of week (0 - 6, Sunday=0)
│ │ │ │ │
30 2 * * 1-5 /usr/bin/flock -n /run/lock/backup.lock /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1
```

| Command / Directive | Purpose | Production Use Case |
| :--- | :--- | :--- |
| **`flock -n /run/lock/x.lock cmd`** | Non-blocking exclusive file lock | Exit immediately if previous run still holds the lock |
| **`flock -E 0 -n ...`** | Exit `0` instead of `1` when skipped | Prevents monitoring from paging on intentional overlap skips |
| **`systemctl list-timers --all`** | Inspect all timers, `NEXT`, `LAST`, and `PASSED` | Verify a new `.timer` is armed and firing on schedule |
| **`systemd-analyze calendar "Mon..Fri 02:30"`** | Parse and preview next 5 trigger timestamps | Validate complex `OnCalendar=` syntax before deploying |
| **`AccuracySec=1s` / `RandomizedDelaySec=2m`** | Control timer wakeup precision vs. fleet jitter | Prevent 500 VMs hitting an API at the exact same millisecond |

---

## 4. Hands-On Exercises

### Exercise 1: Build a `flock`-Protected Cron Entry
Write a `crontab` line that runs `/usr/local/bin/cleanup.sh` every 15 minutes, skips cleanly with exit code `0` if already running, and logs stdout+stderr to `/var/log/cleanup.log`.

<details>
<summary>Show Solution</summary>

```cron
*/15 * * * * /usr/bin/flock -E 0 -n /run/lock/cleanup.lock /usr/local/bin/cleanup.sh >> /var/log/cleanup.log 2>&1
```

</details>

### Exercise 2: Production `systemd` Timer + Service with Resource Bounds
Create `backup.service` and `backup.timer` that run `/usr/local/bin/backup.sh` daily at `03:00`, catch up after downtime (`Persistent=true`), add 5 minutes of jitter, and cap memory at `512M`.

<details>
<summary>Show Solution</summary>

`/etc/systemd/system/backup.service`:
```ini
[Unit]
Description=Nightly Backup Job

[Service]
Type=oneshot
User=backup
MemoryMax=512M
TimeoutStartSec=20m
ExecStart=/usr/local/bin/backup.sh
```

`/etc/systemd/system/backup.timer`:
```ini
[Unit]
Description=Run Nightly Backup at 03:00

[Timer]
OnCalendar=*-*-* 03:00:00
RandomizedDelaySec=5m
Persistent=true

[Install]
WantedBy=timers.target
```
Enable with `sudo systemctl daemon-reload && sudo systemctl enable --now backup.timer`.

</details>

### Exercise 3: Debug a Silent Cron Failure
A script `python3 report.py` works in your interactive shell, yet fails silently in `crontab`. List 4 root causes to check.

<details>
<summary>Show Solution</summary>

1. **`PATH` mismatch:** `crond` uses `/usr/bin:/bin`, missing `~/.local/bin` or `.venv/bin/python3`.
2. **Relative file paths:** `crond` runs with `PWD=$HOME`, not the script's directory—use absolute paths.
3. **Discarded `stderr`:** Missing `>> /var/log/report.log 2>&1` hides Python tracebacks.
4. **Unescaped `%` in `cron`:** `date +%F` in a crontab is treated as a newline unless escaped as `date +\%F`.

</details>

---

## 5. Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Using relative paths in `cron`** | `command not found` in syslog | Always use full paths (`/opt/venv/bin/python3`) |
| **Forgetting `%` escaping in `cron`** | `date +%Y-%m-%d` truncates command at `%` | Escape `%` as `\%` in crontabs (`date +\%F`) |
| **Enabling `.service` instead of `.timer`** | Job runs once at boot instead of on schedule | Only enable the `.timer` unit (`systemctl enable --now job.timer`) |
| **No `flock` on long-running jobs** | CPU/DB spike during slow runs | Always guard with `flock -n` or `systemd` `Type=oneshot` |

---

## 6. Checkpoint Quiz

1. What does `Persistent=true` do in a `systemd` `.timer` file?
   - A) Runs missed executions immediately after the system boots back up
   - B) Keeps the script in memory forever
   - C) Disables `journald` logging
   - D) Replaces `flock`
2. Why does `RandomizedDelaySec=5m` matter when scheduling timers across a cluster?
   - A) It spreads timer wakeups across a 5-minute window to avoid a thundering-herd spike on shared APIs/databases
   - B) It slows down CPU clock speed
   - C) It skips every 5th run
   - D) It disables `OnCalendar`

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A**

</details>

**Next:** [18 · Environment Variables, Shell Startup Files & `tmux`](../18-env-startup-files-and-tmux/README.md)
