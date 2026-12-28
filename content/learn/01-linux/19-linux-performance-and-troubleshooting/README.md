# Module 19: Linux Performance & Incident Troubleshooting (`vmstat`, `iostat`, `lsof`, `strace`)

<!-- hero: hld -->
**Track 01: Linux · Lesson 20 of 20** · Prerequisites: [06 · Process Management](../06-process-management/README.md), [10 · Networking Basics](../10-networking-basics/README.md), [12 · Disk & Storage](../12-disk-storage-and-mounts/README.md)

> [!sixty]
> 1. **Linux Load Average counts both runnable (`R`) and disk/NFS-blocked (`D`) threads.** High load with 85% idle CPU means an I/O stall—confirm with `vmstat 1` (`b` and `wa`) and `iostat -xz 1`.
> 2. **Always skip line 1 of `vmstat` and `iostat`.** Line 1 is the cumulative average since boot; lines 2+ show live per-second telemetry.
> 3. **Monitor `available` memory (`MemAvailable`) and `si`/`so`, not `free`.** Linux uses idle RAM as reclaimable `buff/cache`; true memory pressure shows up as `si`/`so > 0`, high `/proc/pressure/memory`, or `dmesg -T | grep -i oom`.
> 4. **Use `lsof +L1` for `df` vs `du` ghost-disk outages.** Unlinked files still held open by a daemon keep disk blocks allocated until reloaded or truncated (`truncate -s 0`).
> 5. **Never run unfiltered `strace` on high-QPS production processes.** `ptrace` pauses the target twice per syscall (5x–20x slowdown)—filter with `-e trace=network` for 2–3 seconds or use `perf`/eBPF.

## Roadmap

At 03:00 AM during a SEV-1 outage, guessing wastes minutes while structured USE-method triage (Utilization, Saturation, Errors) pinpoints CPU, memory, disk, or socket bottlenecks in under 60 seconds.

After this lecture you will be able to:
- Explain why Linux Load Average spikes during Disk/NFS I/O stalls even when CPU idle is high.
- Run a 60-second USE-method triage sequence (`uptime`, `vmstat 1 5`, `free -h`, `iostat -xz 1`, `/proc/pressure/*`, `ss -s`, `lsof +L1`).
- Interpret kernel Pressure Stall Information (PSI) and tune `oom_score_adj` / `OOMScoreAdjust` to protect critical databases.
- Use `lsof +L1` and filtered `strace` safely to resolve ghost-disk exhaustion and hung network dependencies.

> [!key]
> Never reboot blindly: check CPU (`r` vs `nproc`), I/O (`b`, `wa`, `r_await`/`w_await`, `aqu-sz`), memory (`MemAvailable`, `si`/`so`, PSI, `dmesg` OOM), and open FDs (`lsof +L1`, `ss -s`) in order.

<!-- play: learn-chmod-lab -->

> **Estimated Reading Time:** ~45 minutes  
> **Target Audience:** Backend Engineers, SREs, and Production Support Engineers

> [!TIP]
> **The Golden Rule of Linux Triage (The USE Method):** Never guess or reboot blindly during an outage. For every resource (**CPU, Memory, Disk, Network, File Descriptors**), check **Utilization, Saturation, and Errors** in 60 seconds: `uptime` $\to$ `vmstat 1` $\to$ `free -h` $\to$ `iostat -xz 1` $\to$ `ss -s` / `lsof`.

---

## 1. Architectural Mental Model: Why Load Average Lies

At 03:00 AM, your monitoring fires: **Load Average = `16.4` on a 4-core VM**, yet `top` shows **CPU idle (`id`) = `85%`**!

Why does Linux report a 4x overload when the CPU is mostly idle? Because unlike Windows CPU%, **Linux Load Average counts TWO completely different queues**:
1. **`R` (Runnable):** Threads actively executing on or waiting for a CPU core.
2. **`D` (Uninterruptible Sleep):** Threads blocked waiting on **disk or NFS I/O**!

```mermaid
flowchart TD
    LOAD["High Load Average (uptime)"] --> VM["Run vmstat 1 5"]
    VM -->|"r > nproc"| CPU["CPU Saturation\ntop -H / perf"]
    VM -->|"b high, wa > 25%"| IO["Disk / NFS I/O\niostat -xz 1"]
    VM -->|"si / so > 0"| MEM["RAM & Swap Thrash\nfree -h & dmesg -T"]
```

### Production Internals: PSI (`/proc/pressure/*`) & OOM Killer (`oom_score_adj`)

Modern Linux kernels (4.20+) expose two critical mechanisms that replace guesswork during resource contention:

1. **Pressure Stall Information (PSI — `/proc/pressure/{cpu,memory,io}`):**
   - Load average blurs CPU and I/O together and only samples every 5 seconds. **PSI** measures the *exact percentage of wall-clock time* that tasks were stalled waiting for CPU, Memory, or I/O over `10s`, `60s`, and `300s` windows:
     - **`some`**: At least *one* runnable task was stalled (early warning of latency degradation).
     - **`full`**: *All* non-idle tasks were stalled simultaneously (throughput collapse / severe thrashing).
   - Note: `cpu` only reports `some` (if all tasks are stalled on CPU, the CPU is 100% busy doing useful work, not idle-stalled).
2. **OOM Killer Scoring (`oom_score` & `oom_score_adj`):**
   - When `MemAvailable` hits zero and swap is exhausted, the kernel's **OOM Killer** scores every process in `/proc/<PID>/oom_score` (roughly `0`–`1000+` proportional to RAM+swap usage) and sends `SIGKILL` to the highest scorer.
   - You can bias this via **`/proc/<PID>/oom_score_adj`** (`-1000` = never kill, `0` = default, `+1000` = kill first).
   - In `systemd`, protect critical infrastructure like PostgreSQL or `sshd` with **`OOMScoreAdjust=-900`** (avoid `-1000` on apps that might leak memory, or the kernel could panic instead of recovering!).

> [!model]
> Think of **Linux performance triage** like an **ER doctor checking vitals in order**: `vmstat 1` is the pulse oximeter separating CPU (`r`) from I/O stalls (`b`/`wa`) and swap (`si`/`so`), `/proc/pressure/*` measures how long patients are actually waiting in the hallway, and `iostat`/`lsof`/`ss` isolate the exact blocked organ.

> [!pitfall]
> **Reading line 1 of `vmstat`/`iostat`, alerting on `free` instead of `available` RAM, or attaching unfiltered `strace` to hot prod PIDs.** Line 1 is a boot-time average, low `free` RAM is normal page caching, and unfiltered `strace` slows high-QPS services by 5x–20x.

---

## 2. Production War Story: The Ghost-Disk Outage (`df` 100% vs. `du` 38%)

**Step 1: `rm` Unlinks File While Nginx Holds FD #7**

```mermaid
sequenceDiagram
    actor Ops as On-Call Engineer
    participant Dir as /var/log/nginx
    participant App as Nginx (PID 901)

    Note over Dir,App: access.log reaches 45 GB (Disk 99% full)
    Ops->>Dir: sudo rm /var/log/nginx/access.log
    Dir-->>Ops: Unlinked -> du -sh shows 200 MB
    Note over App: Nginx still holds open FD #7 to inode
```

**Step 2: `lsof +L1` & Reload Frees 45 GB**

```mermaid
sequenceDiagram
    actor Ops as On-Call Engineer
    participant Inode as Inode & Disk (45 GB)
    participant App as Nginx (PID 901)

    Ops->>Inode: df -h -> STILL 99% full (ENOSPC)
    Ops->>Inode: sudo lsof +L1 -> Finds deleted 45 GB FD
    Ops->>App: sudo systemctl reload nginx
    App-->>Inode: FD #7 closed -> 45 GB freed instantly
```

### The Incident
An API gateway disk hit 99% full (`ENOSPC: No space left on device`). An engineer ran `rm /var/log/nginx/access.log` to free 45 GB—yet `df -h` stayed at **99%** while `du -sh /var/log` dropped to 200 MB!

### The Post-Mortem Data
- **Severity:** SEV-1 (500 errors across all write endpoints for 25 minutes)
- **Root Cause:** In Linux, `rm` only removes the *directory link* (`unlink()`). The kernel **cannot free disk blocks** while any running process still holds an open file descriptor (`FD`) to that inode.
- **Fix:** Found the unlinked open file with **`sudo lsof +L1`**, reloaded Nginx (`systemctl reload nginx` or `kill -USR1` to rotate logs cleanly), and configured `logrotate` with `postrotate` reload so `rm` is never run on active logs again.

---

## 3. Systematic Reference: Live Incident Triage Toolkit

### A. Reading `vmstat 1 5` Columns

| Column | Meaning | Red-Flag Threshold |
| :--- | :--- | :--- |
| **`r`** | Runnable threads waiting for CPU | `r > $(nproc)` sustained |
| **`b`** | Threads blocked in uninterruptible sleep (`D`) | `b > 2` with high `wa` |
| **`si` / `so`** | Memory swapped **in** / **out** per second (KB/s) | Any sustained `> 0` (RAM thrashing!) |
| **`wa`** | % of CPU time waiting on disk/network I/O | `wa > 20%` |

### B. Essential Triage Commands

| Command | Question It Answers |
| :--- | :--- |
| **`free -h`** | How much RAM is truly **`available`** (reclaimable page cache + free)? |
| **`cat /proc/pressure/{cpu,memory,io}`** | Are tasks actually stalling on CPU, RAM reclaim, or Disk I/O (PSI)? |
| **`dmesg -T \| grep -iE "oom\|killed"`** | Did the kernel **OOM Killer** terminate my app? |
| **`iostat -xz 1`** | Which disk has high `await` latency (ms) or `%util` near `100%`? |
| **`lsof +L1`** | Which process is holding **deleted** files open on a full disk? |
| **`lsof -i :8080` / `ss -tulpn`** | Which PID owns port `8080` (`Address already in use`)? |
| **`ls -l /proc/<PID>/fd \| wc -l`** | How many file descriptors is PID holding vs. `cat /proc/<PID>/limits`? |
| **`strace -f -e trace=network -p <PID>`** | What live network syscall (`connect`, `poll`) is a hung process stuck on? |

> [!WARNING]
> **Never Run Unfiltered `strace` on High-QPS Prod Processes:** `strace` uses `ptrace` to pause the target process twice per syscall—slowing throughput by **5x–20x**. Always filter (`-e trace=network` or `-e trace=file`), attach for only 2–3 seconds, or use `perf` / eBPF in production!

---

## 4. Step-by-Step Live Lab: Terminal Verification

Practice reading real diagnostic output from `vmstat`, `iostat`, and `/proc/pressure/*`.

### Step 1: Interpret `vmstat 1 5` (Ignore Line 1!)
```bash
$ vmstat 1 5
procs -----------memory---------- ---swap-- -----io---- -system-- ------cpu-----
 r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st
 1  0  12040 420100 184200 6120400   0    0    12    45  310  620  4  2 93  1  0
 2  8  12040 310200 184200 6118000   0    0  8420 19200 4120 8900 12  5 18 65  0
 1  9  12040 309800 184200 6117500   0    0  9100 21400 4310 9240 10  4 15 71  0
 1  7  12040 310500 184200 6119200   0    0  7900 18500 3980 8610 11  5 21 63  0
 2  8  12040 310100 184200 6118800   0    0  8650 20100 4200 9010 11  4 17 68  0
```
*Interpretation:*
- **Rule #1:** Always **ignore the first data line** (`id=93, wa=1`)—it is the cumulative average since boot, not current state!
- **Lines 2–5:** `b=7..9` blocked threads, `bi/bo` jumping to `8,000–21,000` blocks/sec, and `wa=63–71%` while `si/so=0`. Verdict: **Disk/NFS I/O saturation**, not CPU or swap thrashing.

### Step 2: Pinpoint the Bottleneck Device with `iostat -xz 1`
```bash
$ iostat -xz 1
Device            r/s     rkB/s   r_await     w/s     wkB/s   w_await   aqu-sz  %util
nvme0n1         12.00    144.00      0.42   18.00    320.00      0.65     0.02   1.10
sdb            410.00   8200.00     38.50  920.00  21400.00     84.20   112.40  99.80
```
*Interpretation:* `nvme0n1` is healthy (`await < 1ms`, `%util = 1.1%`). Meanwhile, `sdb` has a **112-deep I/O queue (`aqu-sz=112.40`)**, `w_await = 84.20ms` (slow writes), and `%util = 99.80%`—that volume is completely saturated. (Note: on multi-queue NVMe SSDs, `%util` can read `100%` even before saturation; always trust **`r_await` / `w_await`** and **`aqu-sz`** first.)

### Step 3: Check PSI & OOM Scores
```bash
$ cat /proc/pressure/memory
some avg10=14.25 avg60=9.80 avg300=3.10 total=48219044
full avg10=4.12 avg60=2.30 avg300=0.75 total=12094112

$ cat /proc/$$/oom_score /proc/$$/oom_score_adj
18
0
```
*Interpretation:* `some avg10=14.25` means tasks spent 14.25% of the last 10 seconds stalled waiting on memory reclaim, and `full avg10=4.12` means the entire system froze for 4.12% of that window—an OOM kill is imminent unless memory pressure drops.

### Step 4: Catch Ghost Disk Space & Socket Exhaustion
```bash
$ sudo lsof +L1
COMMAND   PID     USER   FD   TYPE DEVICE    SIZE/OFF NLINK   NODE NAME
nginx     901 www-data    7w   REG  259,1 48318382080     0 131074 /var/log/nginx/access.log (deleted)

$ ss -s
Total: 1420
TCP:   1385 (estab 1210, closed 42, orphaned 3, timewait 98)
```
*Interpretation:* `NLINK=0` and `(deleted)` in `lsof +L1` proves PID `901` (`nginx`) is pinning 45 GB of unlinked disk blocks—reload `nginx` instead of rebooting. `ss -s` gives an instant socket summary without dumping thousands of lines.

---

## 5. Hands-On Exercises

### Exercise 1: Read `free -h` Without Panicking
On a 16 GB server, `free -h` shows `free: 300Mi`, `buff/cache: 10Gi`, `available: 10.1Gi`. Is this server about to OOM? Why?

<details>
<summary>Show Solution</summary>

**No!** Linux uses unused RAM as disk **page cache** (`buff/cache`) and instantly reclaims it when applications allocate memory. Always monitor **`available`** (`10.1Gi` free), not `free`.

</details>

### Exercise 2: Solve the Ghost-Disk Mystery Safely
If a process is actively writing to `/var/log/huge.log` and you cannot restart the process immediately, how can you free the disk space *without* `rm`?

<details>
<summary>Show Solution</summary>

Truncate the file in place: `sudo truncate -s 0 /var/log/huge.log` (or `: > /var/log/huge.log`). The inode stays intact for the running process while its disk blocks are freed immediately!

</details>

### Exercise 3: Diagnose High Load with Low CPU
`nproc` is `4`, `uptime` shows load average `12.5`, and `vmstat 1` shows `r=1`, `b=11`, `wa=78%`, `si=0`, `so=0`. What is the exact bottleneck?

<details>
<summary>Show Solution</summary>

**Disk or NFS I/O bottleneck!** Only `1` thread wants CPU (`r=1`), while `11` threads are blocked in `D` state (`b=11`) waiting on slow storage (`wa=78%`). Inspect `iostat -xz 1` next.

</details>

### Exercise 4: Protect Critical Daemons from the OOM Killer
Check the top 5 processes by `oom_score` on your machine, and write a `systemd` drop-in override for `postgresql.service` so the kernel protects it (`OOMScoreAdjust=-900`) while sacrificing stateless worker processes first.

<details>
<summary>Show Solution</summary>

Find top OOM candidates:
```bash
for pid in /proc/[0-9]*/oom_score; do
  p=$(basename "$(dirname "$pid")")
  printf "%-6s %-6s %s\n" "$(cat "$pid" 2>/dev/null)" "$p" "$(cat /proc/$p/comm 2>/dev/null)"
done | sort -nr | head -n 5
```
Create `/etc/systemd/system/postgresql.service.d/oom.conf` (via `sudo systemctl edit postgresql.service`):
```ini
[Service]
OOMScoreAdjust=-900
```
Reload with `sudo systemctl daemon-reload && sudo systemctl restart postgresql.service`, and verify via `cat /proc/$(pgrep -n postgres)/oom_score_adj` returning `-900`.

</details>

### Exercise 5 (Architecture): 2-Minute Interview Answer — SEV-1 Latency Triage
An interviewer asks: *"API p99 latency just jumped from 40ms to 4,500ms. You SSH into the 8-core app server and `uptime` shows Load Average `24.0`. Walk me through your exact 60-second triage."*

<details>
<summary>Show Solution</summary>

1. **Check CPU vs. I/O vs. Swap (`vmstat 1 5`):** Ignore line 1. Look at `r` vs `nproc` (8), `b`, `wa`, and `si/so`.
   - If `r > 8` and `us+sy > 85%`: **CPU saturation** $\to$ run `top -H` or `perf top` to find the hot thread/function.
   - If `b > 2` and `wa > 20%`: **Disk/NFS I/O stall** $\to$ run `iostat -xz 1` to check `r_await`/`w_await` and `aqu-sz`.
   - If `si/so > 0` or `cat /proc/pressure/memory` shows high `full`: **RAM exhaustion** $\to$ check `free -h` (`available`) and `dmesg -T | grep -i oom`.
2. **Check Network & File Descriptors (`ss -s`, `dmesg -T`):** Look for socket exhaustion (`TIME-WAIT` / `SYN-RECV` floods) or `EMFILE` (`ls /proc/<PID>/fd | wc -l` vs `/proc/<PID>/limits`).
3. **Inspect Hung Dependencies (`strace -f -e trace=network -p <PID>` for 2s):** Confirm whether worker threads are blocked in `connect()`/`poll()` waiting on a downstream DB or Redis timeout.

</details>

---

## 6. Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Deleting active logs with `rm`** | `df -h` stays at 100% | Use `truncate -s 0` or `logrotate` + `reload`, or find via `lsof +L1` |
| **Ignoring `ulimit -n` (`1024`) on servers** | Random `EMFILE: Too many open files` under load | Set `LimitNOFILE=65536` in `systemd` unit |
| **Mistaking `buff/cache` for a memory leak** | Alerts fire when `free` drops below 500 MB | Alert on `available` memory (`MemAvailable`) and `si`/`so` swap |
| **Blindly running `strace -p <PID>` on prod** | Latency spikes 10x while `strace` is attached | Filter syscalls (`-e trace=...`), keep brief, or use `perf` |
| **Reading line 1 of `vmstat` or `iostat`** | Misdiagnosing an active incident as "healthy" | Always skip line 1 (boot-time average) and read lines 2+ |
| **Setting `OOMScoreAdjust=-1000` on leaky apps** | Kernel cannot kill runaway app and panics host | Use `-900` for critical DBs; never `-1000` for app workers |

---

## 7. Cheat Sheet, Interview Questions & Quiz

> [!cheatsheet] Linux Performance & Incident Triage — Master Cheat Sheet
> ### 1. 60-Second USE Triage Sequence
> - `uptime` -> `vmstat 1 5` (skip line 1! Check `r > nproc`, `b`/`wa`, `si`/`so`)
> - `free -h` (`available`, not `free`) & `cat /proc/pressure/{cpu,memory,io}`
> - `dmesg -T | grep -iE "oom|killed"` — confirm kernel OOM kills
> - `iostat -xz 1` — check `r_await`/`w_await` and `aqu-sz` (queue depth)
> - `ss -s` & `sudo lsof +L1` — socket summary & deleted-but-open ghost files
> - `sudo strace -f -e trace=network -p <PID>` — brief (2–3s) filtered syscall check
>
> ### 2. OOM Protection
> - `OOMScoreAdjust=-900` in `systemd` for PostgreSQL/`sshd` (never `-1000` on leaky apps)
>
> ### 3. Incident Triage Checklist
> - [ ] Skip line 1 of `vmstat` and `iostat` (boot-time average)
> - [ ] Distinguish CPU saturation (`r > nproc`) from I/O stalls (`b > 2`, `wa > 20%`)
> - [ ] Alert on `MemAvailable` and `si`/`so > 0`, not `free` RAM
> - [ ] Run `sudo lsof +L1` before rebooting on `df` vs `du` mismatches

---

## Interview questions

> [!interview]
> **API p99 latency jumped to 4.5s on an 8-core server, `uptime` shows Load Average `24.0`, yet `top` shows 85% idle CPU. How do you triage in 60 seconds?**  
> Linux Load Average includes `D`-state (uninterruptible I/O sleep) threads as well as runnable threads. Run `vmstat 1 5` (ignoring line 1): if `r` is low while `b` is high and `wa > 20%`, it is a Disk/NFS I/O bottleneck—confirm with `iostat -xz 1` (`r_await`/`w_await`, `aqu-sz`). Also check `ss -s` for socket exhaustion and `/proc/pressure/memory` + `dmesg -T | grep -i oom` for memory stalls.

> [!interview]
> **`free -h` on a 16 GB server shows `free: 300Mi`, `buff/cache: 10Gi`, `available: 10.1Gi`. Is the server about to OOM?**  
> No. Linux uses spare RAM as reclaimable disk page cache (`buff/cache`) and releases it immediately when applications allocate memory. Always watch `available` (`MemAvailable` = 10.1 GiB) and `vmstat` `si`/`so` (swap activity) rather than `free`.

> [!interview]
> **Why is running `strace -p <PID>` dangerous on a high-QPS production API, and what is the safer alternative?**  
> `strace` uses `ptrace` to halt the target process on every syscall entry and exit, cutting throughput by 5x–20x. If you must use `strace`, filter strictly (`strace -f -e trace=network -p <PID>`) for only 2–3 seconds, or use low-overhead `perf` / eBPF tools.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Linux Performance & Troubleshooting Quiz](/practice/quiz/learn-linux-19-perf-troubleshooting/).

<details>
<summary><strong>1. Why can Linux Load Average be `15.0` on a 4-core server while CPU idle is `82%`?</strong></summary>

Linux Load Average counts both runnable (`R`) threads and uninterruptible sleep (`D`) threads blocked on disk or NFS I/O (`vmstat` `b` and `wa`).
</details>

<details>
<summary><strong>2. Why must you ignore the first line of `vmstat 1 5` and `iostat -xz 1`?</strong></summary>

The first output line is the cumulative average since system boot, not current per-second activity.
</details>

<details>
<summary><strong>3. Which command confirms whether the Linux kernel OOM Killer terminated a process?</strong></summary>

`dmesg -T | grep -iE "oom|killed"` (or checking `journalctl -k`).
</details>

<details>
<summary><strong>4. In `/proc/pressure/memory`, what is the difference between `some` and `full`?</strong></summary>

`some` is the percentage of time at least one task was stalled on memory; `full` is the percentage of time *all* non-idle tasks were stalled simultaneously.
</details>

<details>
<summary><strong>5. Why is `OOMScoreAdjust=-900` preferred over `-1000` for critical databases in `systemd`?</strong></summary>

`-900` strongly protects the database while still allowing the kernel to recover if it ever leaks all memory, whereas `-1000` makes it completely unkillable and can cause a kernel panic.
</details>

<details>
<summary><strong>6. In `iostat -xz 1`, which metrics are more reliable than `%util` on modern multi-queue NVMe SSDs?</strong></summary>

`r_await` / `w_await` (average I/O latency in ms) and `aqu-sz` (average queue depth).
</details>

---

## Summary

- **Follow the USE Method:** Check CPU (`vmstat` `r` vs `nproc`), I/O (`b`, `wa`, `iostat` `await`/`aqu-sz`), Memory (`MemAvailable`, `si`/`so`, PSI, `dmesg` OOM), and Sockets/FDs (`ss -s`, `lsof +L1`) in 60 seconds.
- **Read telemetry accurately:** Skip line 1 of `vmstat`/`iostat`, watch `available` rather than `free`, and remember Load Average includes `D`-state I/O waits.
- **Protect critical infrastructure:** Use `OOMScoreAdjust=-900` for PostgreSQL/`sshd`, and filter `strace` strictly if ever attached in production.
- **Fix root causes cleanly:** Use `lsof +L1` + reload/truncate for ghost disks rather than blind reboots.

---

**Back to track:** [Linux Track Index](../README.md)
