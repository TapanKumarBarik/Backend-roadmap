# 19 · Linux Performance & Incident Troubleshooting (`vmstat`, `iostat`, `lsof`, `strace`)

> **Prerequisites:** [06 · Process Management](../06-process-management/README.md), [10 · Networking Basics](../10-networking-basics/README.md), [12 · Disk & Storage](../12-disk-storage-and-mounts/README.md)  
> **Reading time:** ~40 minutes  
> **Audience:** Backend & SRE engineers triaging slow servers, 100% CPU, disk I/O stalls, and OOM kills

---

## Why This Matters

It is 03:00 AM. An API server is timing out. You SSH in and run `top`—**load average is `14.2`, yet CPU usage is only `12%`!**

Why is a server "overloaded" when the CPU is mostly idle? Because **Linux load average counts both runnable (CPU) AND uninterruptible-sleep (`D` state: disk/NFS I/O) processes!** Without knowing how to separate **CPU saturation**, **Memory/OOM pressure**, **Disk I/O wait**, and **File Descriptor exhaustion**, engineers reboot blindly and lose the root cause.

---

## Concepts: The USE Method (Utilization, Saturation, Errors)

When triaging any slow Linux host, check the 4 core subsystems in order:

```mermaid
flowchart TD
    SLOW["Server Slow / Timing Out"] --> UPT["1. uptime / vmstat 1 (CPU vs. I/O Wait?)"]
    UPT -->|"wa > 20% or D-state"| IO["2. iostat -xz 1 (Disk Latency / Queue)"]
    UPT -->|"si/so > 0 or OOM"| MEM["3. free -h & dmesg -T | grep -i oom"]
    UPT -->|"r > nproc"| CPU["4. top -H / pidstat (Runaway Thread)"]
    SLOW -->|"Too many open files / Port busy"| FD["5. lsof / ss -tulpn / ulimit -n"]
```

### 1. Reading `vmstat 1` in 10 Seconds
- **`r` (runnable processes):** If `r > $(nproc)` consistently, your CPUs are saturated.
- **`b` (blocked in uninterruptible sleep `D`):** Waiting on disk or NFS I/O.
- **`si` / `so` (swap in / swap out):** Any sustained non-zero `si`/`so` means the machine is **thrashing** (out of RAM!).
- **`wa` (CPU I/O wait %):** CPU sitting idle waiting for slow disk reads/writes.

### 2. Essential Live Triage Tools

| Tool | What It Answers | Classic Example |
| :--- | :--- | :--- |
| **`lsof -i :8080`** | *"Which process is holding port 8080?"* | Fixing `Address already in use` |
| **`lsof +L1`** | *"Why is `df -h` 100% full when `du` says only 40% is used?"* | Finding **deleted-but-still-open** log files! |
| **`dmesg -T \| grep -i oom`** | *"Did the Linux kernel kill my Python/Java worker?"* | Confirming **OOM Killer** (`Out of memory: Killed process`) |
| **`strace -p <PID>`** | *"What syscall is this hung process stuck on?"* | Seeing an app blocked on `connect()` or `futex()` |
| **`ulimit -n`** | *"Why did the server crash with `Too many open files`?"* | Default `1024` FD limit exhausted by sockets/files |

> [!TIP]
> **The Classic "Full Disk with No Big Files" Mystery (`lsof +L1`):** If you `rm /var/log/huge.log` while Nginx still holds the file open, the directory entry disappears (`du` shrinks), **but the disk blocks stay allocated (`df` stays 100%)** until Nginx closes the file descriptor (`reload`) or restarts! `lsof +L1` reveals unlinked open files immediately.

```mermaid
flowchart LR
    RM["rm huge.log while app holds FD open"] --> DU["du -sh: looks empty!"]
    RM --> DF["df -h: still 100% full!"]
    DF --> FIX["lsof +L1 -> reload/restart PID to free blocks"]
```

---

## Command Reference

| Command | Purpose |
| :--- | :--- |
| `nproc` & `uptime` | Compare CPU core count against 1/5/15-min load averages |
| `vmstat 1 5` | Sample CPU queue (`r`), swap (`si`/`so`), and I/O wait (`wa`) every 1s |
| `iostat -xz 1` | Per-disk IOPS, throughput, `%util`, and `await` latency |
| `free -h` | Human-readable RAM, buffers/cache, and swap usage |
| `dmesg -T \| grep -iE "oom\|killed"` | Check kernel ring buffer for OOM-killer events |
| `lsof -i :8000` / `ss -tulpn` | Find which PID owns a listening TCP/UDP port |
| `lsof +L1` | List deleted files still held open by running processes |
| `strace -f -e trace=network -p <PID>` | Trace live network syscalls of a running process |

---

## Hands-On Exercises

### Exercise 1: Separate RAM Cache from Real Free Memory
Run `free -h`. Why is **`available`** (not `free`) the real number to watch before panicking about RAM?

<details>
<summary>Show Solution</summary>

Linux uses unused RAM as **page cache** (`buff/cache`) to speed up disk reads, and immediately reclaims it when apps need memory. **`available`** shows how much RAM apps can actually allocate without swapping.

</details>

### Exercise 2: Solve the Ghost-Disk Mystery
`df -h` shows `/` at 99%, yet `du -sh /*` only adds up to 40%. What command finds the culprit, and how do you reclaim the space without rebooting?

<details>
<summary>Show Solution</summary>

Run `sudo lsof +L1` to find deleted-but-still-open files (unlinked with link count `0`), then **reload or restart** the owning process (or truncate via `/proc/<PID>/fd/<FD>`) to release the blocks.

</details>

### Exercise 3: Diagnose High Load with Low CPU
`nproc` is `4`, `uptime` shows load average `12.5`, and `vmstat 1` shows `r=1`, `b=11`, `wa=78%`. Is this a CPU bottleneck or a Disk/I/O bottleneck?

<details>
<summary>Show Solution</summary>

**Disk/I/O bottleneck!** `r=1` means only 1 process wants CPU, while `b=11` and `wa=78%` show 11 processes stuck in uninterruptible sleep (`D`) waiting on slow storage/NFS.

</details>

---

## Common Mistakes & Troubleshooting

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Panicking when `free` RAM is low** | `buff/cache` is high, `available` is healthy | Always check the **`available`** column in `free -h` |
| **Running `strace` on a latency-critical prod PID blindly** | `strace` pauses the process on every syscall (10x slowdown!) | Use `strace` briefly, filter with `-e trace=...`, or use eBPF/`perf` in prod |
| **Using `rm` on an active 50GB log file** | Disk stays 100% full | Use `truncate -s 0 app.log` (or `logrotate` `copytruncate`) instead of `rm` |
| **Ignoring `ulimit -n` (`1024`) on high-concurrency servers** | Random `EMFILE: Too many open files` under load | Raise `LimitNOFILE=65536` in the `systemd` unit file |

---

## Checkpoint Quiz

1. Which `vmstat` columns indicate the server is actively thrashing (swapping to disk)?
   - A) Non-zero `si` and `so`
   - B) High `id` (idle)
   - C) `r = 0`
   - D) `b = 0`
2. You deleted a 20GB log file, but `df -h` still shows the disk is full. Which command finds the process still holding it open?
   - A) `lsof +L1`
   - B) `cat /etc/passwd`
   - C) `ping localhost`
   - D) `uname -a`

<details>
<summary>Show Answers</summary>

1. **A** · 2. **A**

</details>

**Back to track:** [Linux Track Index](../README.md)
