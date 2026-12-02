# 17 · Cron, `systemd` Timers & `flock` Scheduling

> **Prerequisites:** [11 · `systemd` Services](../11-systemd-services/README.md), [14 · Logging & `journald`](../14-logging-and-journald/README.md)  
> **Reading time:** ~35 minutes  
> **Audience:** Backend & SRE engineers automating backups, cleanup jobs, and health checks on Linux

---

## Why This Matters

A script you run manually works once. In production, you need jobs that run at **02:00 every night**, **every 5 minutes**, or **after a server reboot**—and fail loudly if something breaks.

Two classic production failures happen when teams schedule Linux jobs naively:
1. **The Overlap Stampede:** A nightly backup takes 12 minutes, but `cron` starts a second copy at minute 10—both fight over the same disk/database and corrupt the backup!
2. **The Silent Cron Failure:** A script works when you run `./backup.sh` in your terminal, **but fails silently in `cron`** because `cron` runs with a minimal `PATH=/usr/bin:/bin` and doesn't load `.bashrc`.

In this module, you will master **`crontab`**, **modern `systemd` `.timer` units**, and **`flock` overlap locks** so scheduled jobs are reliable, observable, and safe.

---

## Concepts

### 1. `cron` vs. `systemd` Timers (Why `systemd` Timers Are Better for Production)

| Feature | Classic `cron` (`crontab -e`) | `systemd` `.timer` + `.service` |
| :--- | :--- | :--- |
| **Syntax** | 5-field `MIN HOUR DOM MON DOW` | Human-readable `OnCalendar=daily`, `OnBootSec=5min` |
| **Logging** | Emails root or silent unless redirected (`>> file 2>&1`) | Automatic **`journald`** logs (`journalctl -u myjob.service`) |
| **Missed Runs (Downtime)** | Skipped if server was off at 02:00 | **`Persistent=true`** catches up immediately on boot |
| **Resource Limits** | None by default | Built-in `MemoryMax=`, `CPUQuota=`, `User=` |
| **Overlap Protection** | Needs external `flock` | Built-in single-instance `Type=oneshot` + `flock` |

```mermaid
flowchart LR
    T["mybackup.timer (OnCalendar=02:00, Persistent=true)"] -->|"Triggers"| S["mybackup.service (Type=oneshot)"]
    S -->|"Acquires lock"| FL["flock -n /var/lock/backup.lock"]
    FL -->|"Lock acquired"| RUN["/usr/local/bin/backup.sh"]
    FL -->|"Already running!"| SKIP["Exit cleanly (No stampede)"]
    RUN --> J["journald (journalctl -u mybackup)"]
```

### 2. Anatomy of a `crontab` Line

```text
┌───────────── minute (0 - 59)
│ ┌───────────── hour (0 - 23)
│ │ ┌───────────── day of month (1 - 31)
│ │ │ ┌───────────── month (1 - 12)
│ │ │ │ ┌───────────── day of week (0 - 6, Sunday=0)
│ │ │ │ │
30 2 * * 1-5 /usr/local/bin/backup.sh >> /var/log/backup.log 2>&1
```

### 3. Preventing Overlap with `flock`

```mermaid
sequenceDiagram
    participant Cron as Cron / Timer
    participant Lock as /tmp/job.lock
    participant Script as job.sh
    Cron->>Lock: 02:00 Run #1 flock -n
    Lock-->>Script: Lock granted (runs 12 min)
    Cron->>Lock: 02:10 Run #2 flock -n
    Lock-->>Cron: Busy! Exit immediately (no overlap)
```

> [!WARNING]
> **Cron `PATH` Trap:** `cron` does **not** run `~/.bashrc`. Always use **absolute paths** (`/usr/bin/python3`, `/usr/local/bin/backup.sh`) or set `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin` at the top of your crontab!

---

## Command Reference

| Command / File | Purpose |
| :--- | :--- |
| `crontab -l` / `crontab -e` | List or edit your user's cron jobs |
| `flock -n /tmp/job.lock cmd` | Run `cmd` only if non-blocking lock succeeds |
| `systemctl list-timers --all` | Show all active `systemd` timers and next/last run |
| `systemd-analyze calendar "Mon..Fri 02:30"` | Validate and preview `OnCalendar=` expressions |
| `journalctl -u myjob.service -n 50` | Inspect logs of a `systemd` timer's service |

---

## Hands-On Exercises

### Exercise 1: Build a `flock`-Protected Cron Entry
Write a `crontab` line that runs `/usr/local/bin/cleanup.sh` every 15 minutes, skips if a previous run is still active, and logs stdout+stderr to `/var/log/cleanup.log`.

<details>
<summary>Show Solution</summary>

```cron
*/15 * * * * /usr/bin/flock -n /tmp/cleanup.lock /usr/local/bin/cleanup.sh >> /var/log/cleanup.log 2>&1
```

</details>

### Exercise 2: Convert a Cron Job to a `systemd` Timer
Create `backup.service` and `backup.timer` that run `/usr/local/bin/backup.sh` daily at 03:00 and catch up if the machine was off (`Persistent=true`).

<details>
<summary>Show Solution</summary>

`/etc/systemd/system/backup.service`:
```ini
[Unit]
Description=Nightly Backup Job

[Service]
Type=oneshot
ExecStart=/usr/local/bin/backup.sh
```

`/etc/systemd/system/backup.timer`:
```ini
[Unit]
Description=Run Nightly Backup at 03:00

[Timer]
OnCalendar=*-*-* 03:00:00
Persistent=true

[Install]
WantedBy=timers.target
```
Enable with `sudo systemctl enable --now backup.timer`.

</details>

### Exercise 3: Debug a Silent Cron Failure
A developer's script runs `python3 report.py` in `crontab`, works in bash, and fails in cron. List 3 checks to diagnose it.

<details>
<summary>Show Solution</summary>

1. Check `/var/log/syslog` or `journalctl -u cron` for execution errors.
2. Replace relative paths (`python3`, `report.py`) with full paths (`/usr/bin/python3 /opt/app/report.py`).
3. Redirect stderr (`>> /tmp/report.log 2>&1`) so Python tracebacks aren't silently discarded.

</details>

---

## Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Using relative paths in `cron`** | `command not found` in syslog | Always use `/usr/bin/...` and full script paths |
| **Missing `2>&1` on log redirect** | Errors vanish while stdout logs stay empty | Append `>> /var/log/job.log 2>&1` |
| **Forgetting `%` escaping in `cron`** | `date +%Y-%m-%d` truncates the command! | Escape `%` as `\%` in crontabs (`date +\%F`) |
| **Enabling `.service` instead of `.timer`** | Job runs once at boot instead of on schedule | Only enable the `.timer` unit (`systemctl enable --now job.timer`) |

---

## Checkpoint Quiz

1. What does `Persistent=true` do in a `systemd` `.timer` file?
   - A) Runs missed executions immediately after the system boots back up
   - B) Keeps the script in memory forever
   - C) Disables `journald` logging
   - D) Replaces `flock`
2. Why does `flock -n /tmp/job.lock /opt/job.sh` prevent duplicate runs?
   - A) `-n` (non-blocking) exits immediately if another process already holds `/tmp/job.lock`
   - B) It deletes `/opt/job.sh`
   - C) It restarts `systemd`
   - D) It slows down CPU frequency

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A**

</details>

**Next:** [18 · Environment Variables, Shell Startup Files & `tmux`](../18-env-startup-files-and-tmux/README.md)
