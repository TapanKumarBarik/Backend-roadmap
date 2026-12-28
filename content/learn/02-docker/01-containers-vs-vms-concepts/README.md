# Module 01: Containers vs. VMs — Linux Kernel Primitives & Architectural Concepts

<!-- hero: hld -->
**Track 02: Docker · Lesson 2 of 14** · Prerequisites: [Module 00 (Docker WSL2 Setup)](../00-setup-docker-desktop-wsl2/README.md), Basic Linux Shell & Process Management

> [!sixty]
> 1. **A container is a constrained Linux process, not a mini-VM.** It runs directly on the host kernel with zero guest OS or hypervisor overhead, starting in milliseconds.
> 2. **Namespaces control what a process can see.** `CLONE_NEWPID`, `CLONE_NEWNET`, `CLONE_NEWNS`, `CLONE_NEWIPC`, `CLONE_NEWUTS`, `CLONE_NEWUSER`, and `CLONE_NEWCGROUP` isolate process trees, networks, mounts, and hostnames.
> 3. **cgroups v2 control what a process can use.** Memory ceilings (`memory.max`), CPU quotas, and I/O limits prevent noisy-neighbor resource exhaustion.
> 4. **Container lifecycle equals PID 1 lifecycle.** When PID 1 exits—or is killed by the OOM killer (exit code 137)—the entire container terminates immediately.
> 5. **PID 1 has special kernel responsibilities.** Unlike normal processes, PID 1 must reap orphaned zombie children (`waitpid`) and explicitly handle `SIGTERM` for graceful shutdowns.

## Roadmap

Understanding what a container actually is under the hood turns mysterious runtime failures—like exit code 137, zombie process accumulation, or 10-second shutdown hangs—into predictable Linux kernel behavior.

After this lesson you will be able to:

- contrast hypervisor virtual machines with kernel-level container isolation across startup time, memory overhead, and security boundaries
- name the seven Linux namespaces (`PID`, `NET`, `MNT`, `IPC`, `UTS`, `USER`, `CGROUP`) and explain what each isolates
- inspect cgroup v2 resource limits (`memory.max`, `cpu.max`) and explain OOM exit code 137
- explain why PID 1 must reap zombie processes and handle `SIGTERM` (or use `--init` / `tini`)

> [!key] Containers achieve isolation without hardware virtualization by combining **Linux Namespaces** (visibility boundaries) with **cgroups v2** (resource quotas) on a single shared host kernel.

<!-- play: learn-docker-layer-lab -->

> [!TIP]
> **The Golden Rule of Container Virtualization**  
> A container is NOT a lightweight virtual machine. It is an ordinary Linux process running directly on the host kernel, restricted by two foundational Linux kernel primitives: **Namespaces** (which dictate what a process can **SEE**: PID, Network, Mounts, Users) and **Control Groups / cgroups v2** (which enforce what a process can **USE**: CPU shares, Memory ceilings, I/O bandwidth). Because there is no guest kernel or hypervisor layer, container startup is instantaneous ($<50\text{ ms}$), memory overhead is near zero, and the termination of PID 1 terminates the entire container lifecycle immediately.

---

## 1. Visual Mental Models

### 1.1 Architectural Contrast: Containers vs. Hypervisor Virtual Machines

> [!model] A **Virtual Machine** is a detached single-family house with its own foundation, plumbing, and electrical panel (guest kernel + virtual hardware). A **Container** is an apartment in a shared building: every tenant shares the building's plumbing and foundation (the host Linux kernel), separated by locked doors and utility meters (namespaces and cgroups).

Virtual Machines emulate physical hardware to boot distinct guest operating systems, whereas containers virtualize the operating system kernel view:

**Virtual Machine Architecture (Type-2 Hypervisor)**

```mermaid
flowchart TD
    AppA["App A (Python)"] --> BinsA["Bins / Libs"] --> OS_A["Guest OS A (2GB+)"]
    AppB["App B (Go)"] --> BinsB["Bins / Libs"] --> OS_B["Guest OS B (2GB+)"]
    OS_A & OS_B --> Hyp["Hypervisor (KVM / Hyper-V)"]
    Hyp --> HostOS["Host OS & Kernel"] --> HW["Physical Hardware"]
```

**Container Architecture (Kernel Primitives)**

```mermaid
flowchart TD
    AppA["App A (Python)"] --> DepsA["App Deps"] --> NSA["Namespaces & cgroups A"]
    AppB["App B (Go)"] --> DepsB["App Deps"] --> NSB["Namespaces & cgroups B"]
    NSA & NSB --> Kernel["Shared Host Linux Kernel<br/>(clone, unshare, pivot_root)"]
    Kernel --> HW["Physical Hardware"]
```

### 1.2 Linux Kernel Namespace Mapping: Host Reality vs. Container Lens

Namespaces remap system identifiers, creating the illusion of a dedicated operating system:

**Process & Network Isolation (PID & NET)**

```mermaid
flowchart LR
    HostPID["Host PID: 49,201<br/>(node server.js)"] -->|"PID Namespace"| ContPID["Container PID: 1<br/>(Initiator Process)"]
    HostVeth["Host veth_7b9a1<br/>(172.17.0.1)"] -->|"veth Pair"| ContNet["Container eth0<br/>(172.17.0.2)"]
```

**Filesystem & Resource Isolation (MNT & cgroups)**

```mermaid
flowchart LR
    HostFS["Host overlay2<br/>(.../merged)"] -->|"pivot_root"| ContMnt["Container Root /<br/>(Isolated FS)"]
    HostRAM["Host RAM<br/>(32 GB)"] -->|"cgroup v2"| ContCgroup["memory.max = 512MB<br/>(OOM at 512MB)"]
```

---

## 2. Technical Reference Matrices

### 2.1 The 7 Linux Namespaces Powering Container Isolation

| Namespace | Linux Kernel Flag | What It Isolates | Container Practical Effect |
| :--- | :--- | :--- | :--- |
| **PID (Process ID)** | `CLONE_NEWPID` | Process IDs and process tree hierarchy | The main application process sees itself as **PID 1**; cannot see host processes. |
| **NET (Network)** | `CLONE_NEWNET` | Network interfaces, IP routing tables, firewall rules, ports | Container receives private `eth0` and IP; binding port 80 does not conflict with host port 80. |
| **MNT (Mount)** | `CLONE_NEWNS` | Filesystem mount points and root directory | Container sees its own isolated root `/` via `pivot_root`; cannot access host disks unless bind-mounted. |
| **IPC (Inter-Process)** | `CLONE_NEWIPC` | System V IPC, POSIX message queues, shared memory | Prevents shared-memory attacks (`shmget`) between independent containers. |
| **UTS (UNIX Time-Sharing)** | `CLONE_NEWUTS` | System hostname and NIS domain name | Allows each container to assign its own independent `hostname` (defaulting to container ID). |
| **USER (User ID)** | `CLONE_NEWUSER` | UID/GID privilege mappings | Allows a process to run as `root` (UID 0) inside the container while mapped to an unprivileged UID on the host. |
| **CGROUP (Control Group)** | `CLONE_NEWCGROUP`| Virtualized view of `/sys/fs/cgroup` | Masks host resource controllers so container metrics only show allocated container limits. |

### 2.2 Containers vs. Virtual Machines Detailed Comparison

> [!pitfall] Running a bare application binary directly as PID 1 without an init wrapper (`--init` or `tini`) if it spawns child processes: the Linux kernel does not apply default `SIGTERM` termination handlers to PID 1, and orphaned grandchildren will pile up as `<defunct>` zombies until the PID limit is exhausted.

| Feature Metric | Linux Container (Docker / OCI) | Virtual Machine (Type-1 / Type-2 Hypervisor) |
| :--- | :--- | :--- |
| **Virtualization Layer** | Operating System / Kernel Level (`syscalls`) | Hardware / Hypervisor Level (`x86 VT-x / AMD-V`) |
| **Startup Latency** | **$10\text{–}100\text{ ms}$** (Fork/exec of Linux process) | **$15\text{–}90\text{ seconds}$** (Firmware, BIOS, kernel boot) |
| **Image Size Footprint** | **$5\text{ MB} - 250\text{ MB}$** (Alpine, Distroless) | **$2\text{ GB} - 20\text{ GB}$** (Full OS, kernels, drivers) |
| **Memory Overhead** | **$\approx 0\text{ MB}$** (Uses existing host page tables) | **$200\text{ MB} - 1\text{ GB}$** reserved per VM for guest OS |
| **Security Isolation** | Moderate (Shared kernel; secured via seccomp/apparmor) | High (Strict hardware boundary; hardware virtualization) |
| **Lifecycle Binding** | Tied directly to **PID 1** process lifecycle | Decoupled (Guest OS continues running if app dies) |

---

## 3. Production War Story: The PID 1 Zombie Reaping & Graceful Shutdown Disaster

### The Incident
A SaaS company running a Node.js image-processing service in Kubernetes deployed their container using a standard Dockerfile:
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY . .
CMD ["node", "server.js"]
```

The Node.js server used `child_process.spawn("ffmpeg", ...)` to resize uploaded profile avatars. 

During an automated rolling deployment:
1. Kubernetes sent a `SIGTERM` to the container pod to initiate a 30-second graceful shutdown.
2. The Node.js application failed to stop. It ignored the `SIGTERM` completely, continuing to accept web traffic.
3. After 30 seconds, Kubernetes issued a hard `SIGKILL` (`kill -9`), terminating the container mid-flight while 400 active customer uploads were being written to disk, corrupting customer avatar images.
4. Concurrently, before the rollout, containers that ran for $>7$ days accumulated over 45,000 `<defunct>` zombie processes, exhausting the host's PID table and freezing other workloads on the node.

**Step 1: Zombie Process Accumulation**

```mermaid
sequenceDiagram
    autonumber
    participant Node as PID 1 (node server.js)
    participant FFmpeg as Child (ffmpeg)
    participant Kernel as Linux Kernel

    Node->>FFmpeg: child_process.spawn("ffmpeg")
    FFmpeg-->>Kernel: exit(0)
    Kernel-->>Node: SIGCHLD (awaiting waitpid)
    Note over Node: No init daemon: never calls waitpid()<br/>45,000+ zombie processes accumulate!
```

**Step 2: Rolling Deployment & SIGKILL**

```mermaid
sequenceDiagram
    autonumber
    participant K8s as Kubelet
    participant Node as PID 1 (node server.js)
    participant Kernel as Linux Kernel

    K8s->>Node: SIGTERM (graceful shutdown)
    Note over Node: PID 1 ignores default SIGTERM!
    Node-->>K8s: Silence (keeps accepting traffic)
    K8s->>Kernel: 30s expired -> SIGKILL
    Kernel-->>Node: Killed mid-write (400 avatars corrupted)
```

### The Post-Mortem & Fix
1. **The Kernel PID 1 Invariant:** In the Linux kernel, processes assigned **PID 1** (traditionally `systemd` or `sysvinit`) receive special treatment: the kernel automatically protects them from accidental termination. If a process running as PID 1 does not install an explicit signal handler for `SIGTERM`, the kernel discards the signal!
2. **Zombie Reaping Failure:** In Linux, when a child process terminates, it becomes a "zombie" until its parent calls `waitpid()`. If the parent dies, orphans are adopted by PID 1, which must reap them. Node.js, Python, and Java are application runtimes, not init systems—they do not reap orphaned child processes by default.
3. **The Solution:** Use an explicit init process such as **`tini`** or Docker's native `--init` flag (`docker run --init` or `ENTRYPOINT ["/sbin/tini", "--", "node", "server.js"]`). Tini adopts PID 1, handles `SIGTERM` forwarding to child processes, and reaps all zombie processes cleanly.

---

## 4. Multi-Language Kernel Primitives & Namespace Inspection

Below is multi-language production code in Go, TypeScript, and Python that inspects its runtime environment from inside a container, reading its actual PID namespace view (`/proc/self/status`) and querying cgroup v2 resource ceilings (`/sys/fs/cgroup/`).

````carousel
```go
// inspect_runtime.go
package main

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

func main() {
	fmt.Println("=== Container Runtime & Namespace Inspection (Go) ===")

	// 1. Inspect PID from container lens
	pid := os.Getpid()
	ppid := os.Getppid()
	fmt.Printf("Container PID View  : PID %d (Parent PID %d)\n", pid, ppid)

	// 2. Read cgroup v2 Memory Limit
	memMaxPath := "/sys/fs/cgroup/memory.max"
	data, err := os.ReadFile(memMaxPath)
	if err == nil {
		raw := strings.TrimSpace(string(data))
		if raw == "max" {
			fmt.Println("cgroups v2 Memory   : Unlimited (Max Host RAM)")
		} else {
			bytesVal, _ := strconv.ParseInt(raw, 10, 64)
			fmt.Printf("cgroups v2 Memory   : %d MB (%d bytes)\n", bytesVal/(1024*1024), bytesVal)
		}
	} else {
		// Fallback for cgroups v1
		fmt.Println("cgroups v2 not detected; checking cgroups v1...")
	}

	// 3. Inspect Hostname (UTS Namespace)
	hostname, _ := os.Hostname()
	fmt.Printf("UTS Hostname        : %s\n", hostname)

	// 4. Verify if running as PID 1
	if pid == 1 {
		fmt.Println("CRITICAL: Application is running as PID 1! Ensure signal forwarding & zombie reaping.")
	} else {
		fmt.Println("Application is running as a child process under an init daemon.")
	}
}
```
<!-- slide -->
```typescript
// inspect_runtime.ts
import fs from 'fs';
import os from 'os';

function inspectContainerPrimacy() {
  console.log('=== Container Runtime & Namespace Inspection (TypeScript) ===');

  const pid = process.pid;
  const ppid = process.ppid;
  console.log(`Container PID View  : PID ${pid} (Parent PID ${ppid})`);
  console.log(`UTS Hostname        : ${os.hostname()}`);

  try {
    // Read cgroups v2 Memory Limit
    const memMax = fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8').trim();
    if (memMax === 'max') {
      console.log('cgroups v2 Memory   : Unlimited (Host Max)');
    } else {
      const mb = Math.round(parseInt(memMax, 10) / (1024 * 1024));
      console.log(`cgroups v2 Memory   : ${mb} MB`);
    }
  } catch {
    console.log('cgroup v2 path not found; host running cgroup v1 or non-Linux OS');
  }

  if (pid === 1) {
    console.warn('WARNING: Running as PID 1. Installing SIGTERM listener...');
    process.on('SIGTERM', () => {
      console.log('Received SIGTERM in PID 1. Gracefully closing sockets and exiting...');
      process.exit(0);
    });
  }
}

inspectContainerPrimacy();
```
<!-- slide -->
```python
# inspect_runtime.py
import os
import sys

def inspect_kernel_isolation():
    print("=== Container Runtime & Namespace Inspection (Python) ===")
    
    # 1. Process identity
    pid = os.getpid()
    ppid = os.getppid()
    print(f"Container PID View  : PID {pid} (Parent PID: {ppid})")
    
    # 2. Hostname isolation
    print(f"UTS Hostname        : {os.uname().nodename}")
    
    # 3. cgroups v2 resource ceiling
    cgroup_path = "/sys/fs/cgroup/memory.max"
    if os.path.exists(cgroup_path):
        with open(cgroup_path, "r") as f:
            val = f.read().strip()
            if val == "max":
                print("cgroups v2 Memory   : Unlimited")
            else:
                mb = int(val) // (1024 * 1024)
                print(f"cgroups v2 Memory   : {mb} MB ({val} bytes)")
    else:
        print("cgroups v2 memory controller not present")

    # 4. Check for PID 1 execution
    if pid == 1:
        print("ALERT: Process is PID 1. Default signals (SIGTERM/SIGINT) will be ignored unless trapped.")

if __name__ == "__main__":
    inspect_kernel_isolation()
```
````

---

## 5. Practical Hands-On Verification CLI

Run these commands inside your WSL2 environment to observe kernel sharing, PID remapping, and cgroup enforcement:

```bash
# 1. Prove the container shares the host kernel (Compare kernel strings)
uname -r
docker run --rm alpine uname -r
# Expected output: Exact identical kernel string (e.g. 5.15.x-microsoft-standard-WSL2)

# 2. Observe PID namespace remapping
# Start a detached container running sleep
docker run -d --name pid_demo alpine sleep 600

# Inspect PID from container perspective:
docker exec pid_demo ps
# Expected inside container:
# PID   USER     TIME  COMMAND
#   1   root     0:00  sleep 600

# Inspect the real PID from host kernel perspective:
docker inspect --format '{{.State.Pid}}' pid_demo
# Expected output: A high integer (e.g. 48192), proving PID 1 is a namespace lens!

# 3. Test cgroup memory constraint enforcement
# Launch container with 50MB memory ceiling
docker run --rm -m 50m alpine sh -c "cat /sys/fs/cgroup/memory.max"
# Expected output: 52428800 (50 * 1024 * 1024 bytes)

# 4. Clean up
docker rm -f pid_demo
```

---

## 6. Operational Validation Checkpoints

> [!cheatsheet] Containers vs. VMs & Kernel Primitives — Master Cheat Sheet
> ### Kernel Isolation Primitives
> - [ ] `CLONE_NEWPID` — isolates process IDs; container entrypoint sees itself as PID 1
> - [ ] `CLONE_NEWNET` — isolates network stack (`eth0`, routing, `iptables`) via `veth` pairs
> - [ ] `CLONE_NEWNS` — isolates mount points and root `/` via `pivot_root`
> - [ ] `cgroups v2` — enforces `memory.max` and `cpu.max` in `/sys/fs/cgroup/`
> ### Runtime & PID 1 Hygiene
> - [ ] `docker inspect --format '{{.State.Pid}}' <name>` — view real host PID of container PID 1
> - [ ] `docker run --init ...` — inject `tini` as PID 1 to reap zombies and forward `SIGTERM`
> - [ ] Exit code `137` (`128 + 9`) — indicates `SIGKILL`, commonly triggered by cgroup OOM killer

<details>
<summary><strong>Checkpoint 1: Why does a Linux container start in 50 milliseconds while an equivalent Virtual Machine takes 45 seconds?</strong></summary>

> **Root Cause Analysis:**  
> - **Virtual Machine:** The hypervisor must emulate hardware (virtual CPU, RAM, disk controllers, network cards), execute virtual BIOS/UEFI firmware, load the Linux bootloader (GRUB), initialize the Linux kernel, mount initial ramdisks (`initrd`), and boot system daemons (`systemd`). This hardware initialization cycle requires tens of seconds.  
> - **Container:** There is no hardware emulation or kernel boot. Starting a container is simply an ordinary `clone()` Linux system call made by the Docker runtime (`runc`) passing namespace flags (`CLONE_NEWPID`, `CLONE_NEWNET`, etc.) and assigning cgroup limits. The kernel executes the process instantly because the host kernel is already running.
</details>

<details>
<summary><strong>Checkpoint 2: What happens if a process running as PID 1 inside a container allocates memory until it exceeds its cgroup memory limit?</strong></summary>

> **Root Cause Analysis:**  
> When total memory consumption within the container reaches the cgroup boundary defined in `/sys/fs/cgroup/memory.max`:
> 1. The Linux kernel's Out-Of-Memory (OOM) killer engages specifically for that cgroup.
> 2. The kernel selects the process consuming the most memory and transmits an uncatchable `SIGKILL` (signal 9).
> 3. If that process is **PID 1**, the container's primary process dies.
> 4. Because a container's lifecycle is bound to the survival of PID 1, the entire container terminates immediately with exit code **137** ($128 + 9$).
</details>

<details>
<summary><strong>Checkpoint 3: If two containers run on the same physical host, can one container read or alter another container's network packets?</strong></summary>

> **Root Cause Analysis:**  
> By default, **No**. Each container is allocated its own distinct **Network Namespace (`CLONE_NEWNET`)** containing an independent loopback interface (`lo`), virtual interface (`eth0`), routing table, and iptables rules.  
> 
> The containers connect to the host via separate virtual ethernet (`veth`) pairs attached to a bridge network (`docker0`). Packets between them are isolated by Layer 2/Layer 3 routing rules. The only exceptions are if containers explicitly share a network namespace via `--net=container:<target>` or use host networking via `--net=host`.
</details>

---

---

## Interview questions

> [!interview] "What is the fundamental difference between a Virtual Machine and a Linux container?"
> A VM virtualizes hardware via a hypervisor and boots a complete guest OS and kernel, taking tens of seconds and hundreds of megabytes of RAM overhead. A container is a standard Linux process running directly on the host kernel, isolated by namespaces (visibility) and cgroups (resource limits), starting in milliseconds with near-zero memory overhead.

> [!interview] "Why does a container sometimes hang for 10 seconds on `docker stop` before dying?"
> By default, the Linux kernel shields PID 1 from unhandled `SIGTERM` signals. If the container's PID 1 is a shell (`/bin/sh -c ...`) or an app that didn't register a `SIGTERM` handler, it ignores `docker stop`, forcing Docker to wait 10 seconds and send `SIGKILL` (exit 137). Running with `--init` (`tini`) or handling `SIGTERM` in exec-form PID 1 fixes this.

> [!interview] "What happens when a container hits its `-m` memory limit?"
> The Linux kernel cgroup OOM killer targets the highest-memory process inside that specific cgroup and sends `SIGKILL` (signal 9). If that process is PID 1, the entire container exits immediately with code 137 (`128 + 9`), without affecting other containers or the host.

## Quiz

1. Which Linux kernel primitive restricts what a container process can **see** (e.g., its own PID tree and network interfaces)?
   <details>
   <summary>Show answer</summary>

   **Answer:** Linux **Namespaces** (`CLONE_NEWPID`, `CLONE_NEWNET`, `CLONE_NEWNS`, etc.).
   </details>

2. Which Linux kernel primitive restricts how much CPU and RAM a container can **use**?
   <details>
   <summary>Show answer</summary>

   **Answer:** **Control Groups (`cgroups v2`)**, configured via files like `/sys/fs/cgroup/memory.max`.
   </details>

3. What does container exit code `137` mean?
   <details>
   <summary>Show answer</summary>

   **Answer:** `128 + 9`: the process was terminated by `SIGKILL` (signal 9), most commonly from `docker kill` or the cgroup OOM killer.
   </details>

4. True or false: A container running `sleep 600` as PID 1 inside the container also has PID 1 on the host OS.
   <details>
   <summary>Show answer</summary>

   **Answer:** **False.** Inside the PID namespace it appears as PID 1, while on the host kernel it has a normal high PID (visible via `docker inspect --format '{{.State.Pid}}'`).
   </details>

5. What problem does `docker run --init` solve?
   <details>
   <summary>Show answer</summary>

   **Answer:** It runs `tini` as PID 1, which properly reaps orphaned zombie child processes and forwards signals like `SIGTERM` to the application process.
   </details>

6. Which namespace allows a container to have its own `eth0` interface and bind port 80 without conflicting with the host's port 80?
   <details>
   <summary>Show answer</summary>

   **Answer:** The **Network namespace (`CLONE_NEWNET`)**.
   </details>

[Take the full 16-question interactive quiz](/practice/quiz/learn-docker-01-containers-vs-vms/)

## Summary

- Containers are isolated Linux processes sharing the host kernel—never guest VMs—which is why they boot in milliseconds with minimal RAM overhead.
- Seven Linux namespaces (`PID`, `NET`, `MNT`, `IPC`, `UTS`, `USER`, `CGROUP`) isolate process visibility, while `cgroups v2` enforce hard CPU and memory ceilings.
- The container lifecycle is bound to PID 1: if PID 1 exits or is OOM-killed (exit code 137), the container stops immediately.
- Use `--init` (`tini`) or proper signal handling in PID 1 to prevent zombie process leaks and 10-second `SIGTERM` shutdown timeouts.

## 7. Curriculum Navigation

- [← Back to Module 00: Setup — Docker Desktop on Windows 11 with WSL2](../00-setup-docker-desktop-wsl2/README.md)
- [Back to Docker & Containers Overview](../README.md)
- [Proceed to Module 02: Images and Containers Deep Dive](../02-images-and-containers/README.md)
