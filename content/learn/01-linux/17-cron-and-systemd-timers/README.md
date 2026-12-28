# Module 17: Cron, `systemd` Timers & `flock` Scheduling

<!-- hero: hld -->
**Track 01: Linux · Lesson 18 of 20** · Prerequisites: [11 · `systemd` Services](../11-systemd-services/README.md), [14 · Logging & `journald`](../14-logging-and-journald/README.md)

> [!sixty]
> 1. **Always wrap scheduled jobs in `flock -n` (or `flock -E 0 -n`).** Without a non-blocking lock file, a slow run overlaps with the next tick and can stampede your database.
> 2. **Prefer `systemd` `.timer` + `.service` over bare `crontab`.** Timers run inside Cgroups with `MemoryMax=`, `TimeoutStartSec=`, automatic `journald` logging, and `OnFailure=` hooks.
> 3. **Use `Persistent=true` and `RandomizedDelaySec=` on wall-clock timers.** `Persistent=true` catches up on missed runs after downtime, while `RandomizedDelaySec=` prevents midnight thundering herds across a fleet.
> 4. **Choose `OnUnitInactiveSec=` for cooldowns after completion.** Unlike `OnCalendar=`, monotonic `OnUnitInactiveSec=` waits until the previous run *finishes* before starting the cooldown timer.
> 5. **Validate `cron` paths and `%` escaping.** `crond` runs `/bin/sh` with a minimal `PATH=/usr/bin:/bin` and treats unescaped `%` as a newline—always use full paths, `>> log 2>&1`, and `\%`.

## Roadmap

Scheduled background jobs are silent until the night a slow query overlaps itself five times or a midnight fleet stampede takes down your primary database.

After this lecture you will be able to:
- Compare legacy `cron` against `systemd` `.timer` + `.service` units across environment, logging, Cgroup bounds, and catch-up behavior.
- Choose between wall-clock (`OnCalendar=`) and monotonic (`OnBootSec=`, `OnUnitActiveSec=`, `OnUnitInactiveSec=`) timer schedules.
- Prevent overlapping job stampedes using `flock -n` and `flock -E 0 -n`.
- Preview schedules with `systemd-analyze calendar` and debug armed timers with `systemctl list-timers --all`.

> [!key]
> Reliable scheduling separates *when* a job fires (`.timer` with jitter and persistence) from *how* it runs (`.service` with Cgroup limits and `flock` overlap protection).

<!-- play: learn-chmod-lab -->

> **Estimated Reading Time:** ~40 minutes  
> **Target Audience:** Backend Engineers, Site Reliability Engineers, DevOps & Platform Developers

> [!TIP]
> **The Golden Rule of Linux Scheduling:** Never trust a bare `crontab` line in production without **two** guardrails: (1) an explicit **`flock -n` lock** so a slow run never overlaps with the next tick, and (2) **absolute paths + `2>&1` logging** (or better yet, a **`systemd` `.timer` + `.service`** unit with `Persistent=true` and automatic `journald` capture).

---

## 1. Architectural Mental Model: `cron` vs. `systemd` Timers

When `crond` wakes up every minute, it forks a minimal `/bin/sh` child process with an almost empty environment (`HOME`, `LOGNAME`, `SHELL=/bin/sh`, `PATH=/usr/bin:/bin`). It does **not** load `~/.bashrc`, does **not** track child processes in a Cgroup, and does **not** know if last night's job is still running.

By contrast, **`systemd` timers** separate *when* to run (`.timer`) from *how* to run (`.service`), placing every scheduled execution inside an isolated kernel Cgroup with resource limits, jitter control, and structured logging:

**Step 1: Timer Trigger & Service Cgroup**

```mermaid
flowchart TD
    T["backup.timer\nOnCalendar=02:00\nRandomizedDelaySec=5m\nPersistent=true"] -->|Triggers| S["backup.service\nType=oneshot, User=backup\nMemoryMax=1G"]
    S -->|Acquires lock| FL["flock -n /run/lock/backup.lock"]
```

**Step 2: Overlap Lock & `journald` Capture**

```mermaid
flowchart TD
    FL["flock -n /run/lock/backup.lock"] -->|Granted| RUN["/usr/local/bin/pg_backup.sh"]
    FL -->|Busy| SKIP["Skip overlap safely"]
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

### Production Internals: `OnCalendar=` vs. Monotonic Timers (`OnUnitActiveSec=`)

`systemd` supports two fundamentally different clocks for scheduling:

1. **Realtime / Wall-Clock Timers (`OnCalendar=`):**
   - Anchored to calendar time (e.g., `OnCalendar=Mon..Fri 02:30:00` or `OnCalendar=daily`).
   - Affected by NTP clock jumps and Daylight Saving Time (DST) transitions.
   - Ideal for business-aligned schedules (nightly billing, 03:00 AM backups, weekly reports).
   - **Gotcha:** `OnCalendar=daily` means `*-*-* 00:00:00` UTC on every server—always pair with `RandomizedDelaySec=` so your entire fleet does not stampede the database at midnight.
2. **Monotonic Timers (`OnBootSec=`, `OnUnitActiveSec=`, `OnUnitInactiveSec=`):**
   - Driven by the kernel's monotonic clock (uptime), immune to NTP or DST jumps.
   - **`OnBootSec=2m`**: Fires 2 minutes after the machine boots.
   - **`OnUnitActiveSec=10m`**: Fires 10 minutes after the service was *last started*.
   - **`OnUnitInactiveSec=10m`**: Fires 10 minutes after the service *finished*—guaranteeing a strict 10-minute cooldown between runs even if a job takes 25 minutes to complete!
3. **Ephemeral One-Off Scheduling (`systemd-run`):**
   - Need to run a heavy backfill at `03:00` once without writing permanent unit files?
   - `sudo systemd-run --on-calendar="03:00" --unit=backfill-once /opt/scripts/backfill.sh` creates a transient `.timer` + `.service` in memory, logs to `journald`, and cleans up automatically.

> [!model]
> Think of **`systemd` `.timer` + `flock`** like a **railway dispatch tower with a single-track tunnel**: `OnCalendar=` is the timetable, `RandomizedDelaySec=` staggers departures by a few minutes so trains don't all hit the station at `:00`, `Persistent=true` dispatches missed trains after a power outage, and `flock -n` is the red signal at the tunnel entrance ensuring a slow train never collides with the next one.

> [!pitfall]
> **Enabling `backup.service` instead of `backup.timer`, or using `OnCalendar=daily` without `RandomizedDelaySec=`.** Enabling the `.service` runs the job once at boot instead of on schedule, and `OnCalendar=daily` without jitter makes every server in your fleet hit shared APIs at `00:00:00` UTC simultaneously.

---

## 2. Production War Story: The 02:00 AM Backup Overlap Stampede

```mermaid
sequenceDiagram
    actor Cron as crond (Every 15m)
    participant Script as sync_warehouse.py (No Lock)
    participant DB as Primary PostgreSQL

    Cron->>Script: 02:00 Tick #1 starts (PID 101)
    Script->>DB: Heavy query (table 10x -> takes 22 min)
    Cron->>Script: 02:15 Tick #2 starts (PID 205) — Overlap
    Script->>DB: 2nd identical query -> I/O wait jumps to 85%
    Cron->>Script: 02:30 Tick #3 starts (PID 312) — Stampede
    DB-->>Script: Pool exhausted (100/100) -> API 503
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
| **`OnUnitInactiveSec=10m`** | Monotonic cooldown after job *finishes* | Guarantee rest period between variable-duration ETL runs |
| **`AccuracySec=1s` / `RandomizedDelaySec=2m`** | Control timer wakeup precision vs. fleet jitter | Prevent 500 VMs hitting an API at the exact same millisecond |

---

## 4. Step-by-Step Live Lab: Terminal Verification

Run these four checks on a Linux/WSL2 host with `systemd` enabled to verify schedule math, active timers, and `flock` behavior.

### Step 1: Validate `OnCalendar=` Syntax Before Deploying
Never guess `OnCalendar=` expressions. Use `systemd-analyze calendar --iterations=3` to preview exact trigger times:

```bash
$ systemd-analyze calendar --iterations=3 "Mon..Fri 02:30:00"
  Original form: Mon..Fri 02:30:00
Normalized form: Mon..Fri *-*-* 02:30:00
    Next elapse: Tue 2026-12-08 02:30:00 UTC
       (in UTC): Tue 2026-12-08 02:30:00 UTC
       From now: 18h left
       Iter. #2: Wed 2026-12-09 02:30:00 UTC
       Iter. #3: Thu 2026-12-10 02:30:00 UTC
```

### Step 2: Inspect Armed Timers with `systemctl list-timers`
Confirm your timer is actually armed (`NEXT` is populated) and check when it `LAST` ran:

```bash
$ systemctl list-timers --all
NEXT                        LEFT          LAST                        PASSED       UNIT                         ACTIVATES
Tue 2026-12-08 06:15:00 UTC 3h 42min left Mon 2026-12-07 06:15:02 UTC 20h ago      apt-daily-upgrade.timer      apt-daily-upgrade.service
Tue 2026-12-08 09:00:00 UTC 6h 27min left Tue 2026-12-08 03:00:01 UTC 27min ago    logrotate.timer              logrotate.service
n/a                         n/a           n/a                         n/a          backup.timer                 backup.service
```
*Interpretation:* Notice `backup.timer` shows `n/a` across all columns—that means the unit file exists, but nobody ran `systemctl enable --now backup.timer` (or it is masked/inactive)!

### Step 3: Prove `flock` Overlap Protection in Two Shells
In Terminal 1, hold the lock for 15 seconds. In Terminal 2, attempt a second run immediately:

```bash
# Terminal 1 (holds lock)
$ flock -E 0 -n /tmp/demo.lock bash -c 'echo "Job started"; sleep 15; echo "Job done"'
Job started

# Terminal 2 (while Terminal 1 is sleeping)
$ flock -E 0 -n /tmp/demo.lock bash -c 'echo "Overlap ran!"'
$ echo "Exit code: $?"
Exit code: 0
```
*Interpretation:* Terminal 2 did **not** print `"Overlap ran!"` because the kernel rejected the non-blocking lock request (`EWOULDBLOCK`), and `-E 0` ensured it exited cleanly with `0` so alerting won't false-page.

### Step 4: Inspect Timer Execution Logs
```bash
$ sudo journalctl -u backup.service -n 10 --no-pager
```

---

## 5. Hands-On Exercises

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

### Exercise 4: Monotonic Cooldown Timer (`OnUnitInactiveSec=`)
Write a `cache-warmer.timer` unit that starts `cache-warmer.service` 90 seconds after boot, and then waits **10 full minutes after the previous run finishes** before starting the next run (so a slow 12-minute run never causes back-to-back thrashing).

<details>
<summary>Show Solution</summary>

`/etc/systemd/system/cache-warmer.timer`:
```ini
[Unit]
Description=Cache Warmer with 10m Post-Completion Cooldown

[Timer]
OnBootSec=90s
OnUnitInactiveSec=10m
AccuracySec=5s

[Install]
WantedBy=timers.target
```
Using `OnUnitInactiveSec=10m` (instead of `OnUnitActiveSec=10m`) measures the 10-minute interval from when `cache-warmer.service` **exits**, guaranteeing a 10-minute rest period regardless of job duration.

</details>

### Exercise 5 (Architecture): 2-Minute Interview Answer — Fleet-Wide Cron Migration
An interviewer asks: *"We have 40 legacy `cron` jobs running across 12 application servers, and every midnight our primary database CPU spikes to 100%. How do you redesign this?"*

<details>
<summary>Show Solution</summary>

1. **Migrate from `cron` to `systemd` `.timer` + `.service` units** managed via Ansible/Terraform so every job gets Cgroup bounds (`MemoryMax=`, `CPUQuota=`, `TimeoutStartSec=`) and `journald` logging.
2. **Eliminate the midnight thundering herd:** Add `RandomizedDelaySec=10m` (or `FixedRandomDelay=true` per host) to every `.timer` so the 12 hosts spread their queries over a window instead of firing at `:00.000`.
3. **Prevent overlap & add distributed coordination:** Keep local `flock -n` for single-host jobs, and for cluster-wide singletons (like billing), run the job on one designated leader or acquire a distributed lock (PostgreSQL advisory lock / Redis lease) so all 12 hosts don't run the same job.
4. **Observability:** Attach `OnFailure=alert-slack@%n.service` and `Persistent=true` so missed or failed runs page immediately.

</details>

---

## 6. Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Using relative paths in `cron`** | `command not found` in syslog | Always use full paths (`/opt/venv/bin/python3`) |
| **Forgetting `%` escaping in `cron`** | `date +%Y-%m-%d` truncates command at `%` | Escape `%` as `\%` in crontabs (`date +\%F`) |
| **Enabling `.service` instead of `.timer`** | Job runs once at boot instead of on schedule | Only enable the `.timer` unit (`systemctl enable --now job.timer`) |
| **No `flock` on long-running jobs** | CPU/DB spike during slow runs | Always guard with `flock -n` or `systemd` `Type=oneshot` |
| **`OnCalendar=daily` without jitter** | All cluster nodes hit DB at `00:00:00` UTC | Add `RandomizedDelaySec=5m` to spread load |

---

## 7. Cheat Sheet, Interview Questions & Quiz

> [!cheatsheet] Cron, `systemd` Timers & `flock` — Master Cheat Sheet
> ### 1. Overlap Protection (`flock`)
> - `flock -n /run/lock/job.lock /usr/local/bin/job.sh` — exit `1` immediately if lock is held
> - `flock -E 0 -n /run/lock/job.lock ...` — exit `0` on skip so monitoring doesn't false-page
>
> ### 2. `systemd` Timer Commands & Directives
> - `systemd-analyze calendar --iterations=3 "Mon..Fri 02:30:00"` — preview next trigger times
> - `systemctl list-timers --all` — verify `NEXT` and `LAST` run timestamps
> - `sudo systemctl enable --now backup.timer` — arm the `.timer` (not the `.service`!)
> - `Persistent=true` (catch up missed runs) | `RandomizedDelaySec=5m` (fleet jitter) | `OnUnitInactiveSec=10m` (cooldown after finish)
>
> ### 3. Scheduling Operations Checklist
> - [ ] Wrap every recurring script in `flock -n` to prevent overlap stampedes
> - [ ] Use absolute paths and escape `%` as `\%` in legacy `crontab` entries
> - [ ] Enable the `.timer` unit, never the `Type=oneshot` `.service` unit
> - [ ] Add `RandomizedDelaySec=` to `OnCalendar=` timers across multi-node fleets

---

## Interview questions

> [!interview]
> **A `*/15 * * * *` cron job normally takes 4 minutes, but after table growth it takes 22 minutes and takes down PostgreSQL at 03:00 AM. Why, and how do you fix it?**  
> `crond` has no built-in overlap protection, so every 15 minutes it spawns another concurrent copy until 5+ heavy queries saturate connections and disk IOPS. Fix it by wrapping the command in `flock -n /run/lock/job.lock`, migrating to a `systemd` `.timer` + `.service` with `TimeoutStartSec=` and `MemoryMax=`, and attaching `OnFailure=` alerting.

> [!interview]
> **When should you use `OnUnitInactiveSec=10m` instead of `OnCalendar=*:0/10`?**  
> `OnCalendar=*:0/10` fires on fixed wall-clock 10-minute marks regardless of whether the previous run took 1 minute or 15 minutes (and is affected by NTP/DST). `OnUnitInactiveSec=10m` is a monotonic timer that starts counting 10 minutes *after* the service exits, guaranteeing a strict cooldown between runs.

> [!interview]
> **Why does a Python script work interactively in your terminal yet fail silently in `crontab`?**  
> `crond` runs `/bin/sh` with a minimal environment (`PATH=/usr/bin:/bin`, no `~/.bashrc` or virtualenv), sets `PWD=$HOME` instead of the script directory, discards `stderr` unless `>> log 2>&1` is added, and treats unescaped `%` characters (like `date +%F`) as newlines.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Cron & Systemd Timers Quiz](/practice/quiz/learn-linux-17-cron-systemd-timers/).

<details>
<summary><strong>1. What does `Persistent=true` do in a `systemd` `.timer` unit?</strong></summary>

If the host was powered off when a scheduled trigger elapsed, `systemd` runs the missed execution immediately on the next boot.
</details>

<details>
<summary><strong>2. Why is `RandomizedDelaySec=5m` important on `OnCalendar=daily` timers?</strong></summary>

It spreads timer wakeups across a 5-minute window so all servers in a fleet do not hit shared databases or APIs at `00:00:00` UTC simultaneously.
</details>

<details>
<summary><strong>3. Which directive schedules the next run 10 minutes after the previous execution *finished*?</strong></summary>

`OnUnitInactiveSec=10m`.
</details>

<details>
<summary><strong>4. What does `flock -E 0 -n /run/lock/job.lock` do when the lock is already held?</strong></summary>

It skips execution without blocking (`-n`) and exits with code `0` (`-E 0`) so monitoring does not treat an intentional skip as a failure.
</details>

<details>
<summary><strong>5. Which command previews the next 3 trigger timestamps of an `OnCalendar=` expression?</strong></summary>

`systemd-analyze calendar --iterations=3 "<expr>"`.
</details>

<details>
<summary><strong>6. In a `crontab` entry, why must `date +%F` be written as `date +\%F`?</strong></summary>

`cron` interprets unescaped `%` characters as newlines (sending everything after `%` to the command's stdin).
</details>

---

## Summary

- **Never run unguarded `cron` loops:** Always protect recurring jobs with `flock -n` and `>> /var/log/... 2>&1`.
- **Prefer `systemd` timers in production:** Gain Cgroup memory/CPU bounds, `journald` capture, `Persistent=true` catch-up, and `RandomizedDelaySec=` jitter.
- **Pick the right clock:** Use `OnCalendar=` for wall-clock schedules and `OnUnitInactiveSec=` for post-completion cooldowns.
- **Verify before deploying:** Test expressions with `systemd-analyze calendar` and confirm armed timers with `systemctl list-timers --all`.

---

**Next:** [18 · Environment Variables, Shell Startup Files & `tmux`](../18-env-startup-files-and-tmux/README.md)
