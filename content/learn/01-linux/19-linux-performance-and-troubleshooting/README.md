# Module 19: Linux Performance & Incident Troubleshooting (`vmstat`, `iostat`, `lsof`, `strace`)

> **Prerequisites:** [06 · Process Management](../06-process-management/README.md), [10 · Networking Basics](../10-networking-basics/README.md), [12 · Disk & Storage](../12-disk-storage-and-mounts/README.md)  
> **Estimated Reading Time:** ~40 minutes  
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
    VM -->|"r > nproc & us/sy high"| CPU["CPU Saturation -> top -H / perf"]
    VM -->|"b high & wa > 25%"| IO["Disk / NFS I/O Bottleneck -> iostat -xz 1"]
    VM -->|"si / so > 0"| MEM["RAM Exhaustion & Swap Thrashing -> free -h & dmesg -T | grep -i oom"]
```

---

## 2. Production War Story: The Ghost-Disk Outage (`df` 100% vs. `du` 38%)

```mermaid
sequenceDiagram
    participant App as Nginx (PID 901)
    participant Dir as Directory (/var/log/nginx)
    participant Inode as Inode & Disk Blocks (45 GB)
    actor Ops as On-Call Engineer

    Note over App,Inode: access.log grows to 45 GB (Disk 99% full!)
    Ops->>Dir: Runs: sudo rm /var/log/nginx/access.log
    Dir-->>Ops: Filename unlinked! du -sh /var/log shows 200 MB!
    Note over App,Inode: Nginx STILL holds File Descriptor #7 open to that Inode!
    Ops->>Inode: Runs: df -h -> STILL 99% FULL! New writes fail with ENOSPC!
    Ops->>Inode: Runs: sudo lsof +L1 -> Sees nginx (PID 901) holding deleted 45GB FD!
    Ops->>App: Runs: sudo systemctl reload nginx -> FD closed, 45GB freed instantly!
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
| **`dmesg -T \| grep -iE "oom\|killed"`** | Did the kernel **OOM Killer** terminate my app? |
| **`iostat -xz 1`** | Which disk has high `await` latency (ms) or `%util` near `100%`? |
| **`lsof +L1`** | Which process is holding **deleted** files open on a full disk? |
| **`lsof -i :8080` / `ss -tulpn`** | Which PID owns port `8080` (`Address already in use`)? |
| **`ls -l /proc/<PID>/fd \| wc -l`** | How many file descriptors is PID holding vs. `cat /proc/<PID>/limits`? |
| **`strace -f -e trace=network -p <PID>`** | What live network syscall (`connect`, `poll`) is a hung process stuck on? |

> [!WARNING]
> **Never Run Unfiltered `strace` on High-QPS Prod Processes:** `strace` uses `ptrace` to pause the target process twice per syscall—slowing throughput by **5x–20x**. Always filter (`-e trace=network` or `-e trace=file`), attach for only 2–3 seconds, or use `perf` / eBPF in production!

---

## 4. Hands-On Exercises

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

---

## 5. Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Deleting active logs with `rm`** | `df -h` stays at 100% | Use `truncate -s 0` or `logrotate` + `reload`, or find via `lsof +L1` |
| **Ignoring `ulimit -n` (`1024`) on servers** | Random `EMFILE: Too many open files` under load | Set `LimitNOFILE=65536` in `systemd` unit |
| **Mistaking `buff/cache` for a memory leak** | Alerts fire when `free` drops below 500 MB | Alert on `available` memory (`MemAvailable`) and `si`/`so` swap |
| **Blindly running `strace -p <PID>` on prod** | Latency spikes 10x while `strace` is attached | Filter syscalls (`-e trace=...`), keep brief, or use `perf` |

---

## 6. Checkpoint Quiz

1. A 4-core server has Load Average `15.0`, `vmstat` shows `r=1`, `b=13`, `wa=82%`. What is happening?
   - A) Heavy Disk/NFS I/O wait (`D`-state processes inflating load average)
   - B) CPU is 100% busy computing math
   - C) DNS is misconfigured
   - D) `cron` is disabled
2. Which command confirms whether the Linux kernel killed a worker process due to running out of RAM?
   - A) `dmesg -T | grep -i oom`
   - B) `df -h`
   - C) `chmod 755`
   - D) `tmux ls`

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A**

</details>

**Back to track:** [Linux Track Index](../README.md)
