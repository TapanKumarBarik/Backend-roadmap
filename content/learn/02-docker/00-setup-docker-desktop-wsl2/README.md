# Module 00: Setup — Docker Desktop on Windows 11 with WSL2

<!-- hero: hld -->
**Track 02: Docker · Lesson 1 of 14** · Prerequisites: Windows 11 / 10 with virtualization enabled, basic shell navigation

> [!sixty]
> 1. **Docker Desktop on Windows runs a real Linux kernel inside a WSL2 utility VM.** Both `docker.exe` in PowerShell and `docker` in WSL2 Ubuntu route to the same centralized `dockerd` daemon inside `docker-desktop`.
> 2. **Never cross the 9P bridge for active workloads.** Mounting `/mnt/c/...` into a container incurs a 10x–50x I/O latency penalty on small-file operations like `npm install` or database WAL writes.
> 3. **Keep source code and volumes on native ext4.** Store repositories inside `/home/<user>/...` in WSL2 so container bind mounts run at near-native VFS speed (~0.2ms).
> 4. **Cap WSL2 memory in `.wslconfig`.** Without an explicit `memory=` ceiling in `%USERPROFILE%\.wslconfig`, the Linux page cache can consume up to 50% of host RAM and starve Windows.
> 5. **WSL Integration is opt-in per distro.** If `docker` fails to connect to `/var/run/docker.sock` in Ubuntu, enable the distro toggle in Docker Desktop Settings → Resources → WSL Integration.

## Roadmap

Before you build images or orchestrate containers, your local engine has to be fast, predictable, and wired into the right filesystem. On Windows 11, a single misconfigured bind-mount path or uncapped VM memory limit can turn a 40-second build into a 45-minute stall.

After this lesson you will be able to:

- explain how Docker Desktop multiplexes PowerShell and WSL2 CLI clients to a single `dockerd` daemon
- distinguish native ext4 VHDX storage from the Windows NTFS 9P translation bridge
- configure `%USERPROFILE%\.wslconfig` to bound WSL2 memory, CPU, and swap usage
- verify end-to-end daemon health, storage driver (`overlay2`), and disk usage from the CLI

> [!key] Docker on Windows 11 is not native Windows containers by default—it is a single shared Linux `dockerd` daemon running inside the `docker-desktop` WSL2 VM, which makes native ext4 (`/home/<user>/`) mandatory for fast I/O.

<!-- play: learn-docker-layer-lab -->

> [!TIP]
> **The Golden Rule of WSL2 Docker Architecture**  
> Never store Docker build contexts, persistent database volumes, or source code directories across the Windows NTFS 9P translation bridge (`/mnt/c/...`). The 9P file protocol incurs a $10\times\text{–}50\times$ I/O latency penalty when performing high-frequency small-file operations (`npm install`, `cargo build`, database WAL syncs). Always store active container projects inside the native Linux ext4 filesystem (`/home/<user>/...` or `\\wsl$\Ubuntu\...`) and verify that Docker Desktop routes through the shared `docker-desktop` WSL2 VM with memory ceilings explicitly capped in `.wslconfig`.

---

## 1. Visual Mental Models

### 1.1 Docker Desktop WSL2 Engine & Client Multiplexing

Windows does not contain a native Linux kernel. Docker Desktop runs a single, lightweight utility VM (`docker-desktop`) that exposes the Linux kernel and `dockerd` engine to multiple independent CLI clients over inter-process sockets:

**Step 1: Client-to-Daemon IPC Multiplexing**

```mermaid
flowchart LR
    UbuntuCLI["WSL2 Ubuntu CLI"] <-->|"Unix Socket"| DockerDaemon["dockerd Daemon<br/>(docker-desktop VM)"]
    PowerShellCLI["PowerShell / CMD"] <-->|"Named Pipe"| DockerDaemon
    DashboardGUI["Docker Desktop GUI"] <-->|"IPC"| DockerDaemon
```

**Step 2: WSL2 Utility VM & Shared Kernel**

```mermaid
flowchart LR
    DistroVM["User Distro VM<br/>(Ubuntu)"]
    subgraph DockerVM["Docker Utility VM"]
        Daemon["dockerd"] --> Kernel["Linux Kernel 5.15+"]
        Kernel --> C1["Container A<br/>(Node.js)"]
        Kernel --> C2["Container B<br/>(Postgres)"]
    end
```

### 1.2 The Filesystem Performance Boundary (ext4 vs NTFS 9P)

> [!model] Think of `/mnt/c/` as a toll bridge across two different cities (NTFS and ext4): every `stat()`, `open()`, and `fsync()` has to clear customs over the 9P network protocol. Keeping your code in `/home/<user>/` puts your workshop on the same side of the river as the Linux kernel.

Crossing the host OS translation bridge creates extreme I/O degradation during container mounts:

**Native Linux Filesystem (Fast)**

```mermaid
flowchart LR
    NativeDir["/home/dev/project<br/>(ext4 VHDX)"] <-->|"Direct VFS (~0.2ms)"| ContainerA["Container Mount<br/>(-v /home/dev/project:/app)"]
```

**Cross-OS Translation Bridge (Slow)**

```mermaid
flowchart TD
    WinDir["C:\Users\dev\project (NTFS)"] <-->|"~10-25ms"| Bridge["9P Bridge (/mnt/c/...)"] <--> ContainerB["Container (-v /mnt/c/...:/app)"]
```

---

## 2. Technical Reference Matrices

### 2.1 WSL2 Diagnostic & Verification Command Grid

| Command | Operational Purpose | Expected Healthy Output | Troubleshooting Action on Failure |
| :--- | :--- | :--- | :--- |
| `wsl --list --verbose` | Lists installed distros and WSL execution version | `Ubuntu  Running  2` | If version is `1`, upgrade via `wsl --set-version Ubuntu 2` |
| `wsl --status` | Shows default distro, kernel version, and update status | `Default Version: 2` | If virtualization is disabled, enable Intel VT-x/AMD-V in BIOS |
| `docker version` | Verifies end-to-end client-to-engine socket connectivity | Displays both `Client:` and `Server: Engine` blocks | If `Server` fails: toggle Docker Settings $\to$ WSL Integration |
| `docker info` | Inspects daemon storage driver, CPU cores, and RAM limits | `Storage Driver: overlay2`<br/>`Operating System: Docker Desktop` | If memory is default 50% host RAM, configure `.wslconfig` |
| `docker system df` | Analyzes disk space across images, containers, and build cache | Breakdown of active vs reclaimable disk space | Run `docker system prune -a --volumes` to free disk |

### 2.2 Global Resource Optimization: `%USERPROFILE%\.wslconfig`

To prevent WSL2 and Docker Desktop from consuming $100\%$ of host machine memory, create or update `C:\Users\<YourUsername>\.wslconfig`:

```ini
[wsl2]
# Limits memory allocated to the WSL2 virtual machine to 8GB (or 50% total RAM)
memory=8GB

# Limits virtual machine processors to 4 vCPUs
processors=4

# Sets swap storage space to 4GB
swap=4GB

# Disables GUI memory allocation if running headless
guiApplications=false
```

---

## 3. Production War Story: The 45-Minute `npm install` Build Disaster

### The Incident
A software engineering team migrated their developer workflow to Docker on Windows 11. 

> [!pitfall] Never bind-mount `/mnt/c/...` (Windows NTFS) for `node_modules`, `target/`, or database data directories. Every small-file metadata syscall crosses the 9P bridge, turning seconds into tens of minutes and breaking Linux `inotify` file watchers.

A newly hired developer cloned a frontend monolithic repository containing 18,000 files into their standard Windows directory:
`C:\Users\sarah\source\ecommerce-web`

They launched their development container via Docker Compose using a bind mount:
```yaml
services:
  web:
    image: node:20
    volumes:
      - /mnt/c/Users/sarah/source/ecommerce-web:/app
    command: npm install
```

When Sarah executed `docker compose up`, `npm install` stalled. The build ran for **45 minutes** and consumed $100\%$ of the host machine CPU before failing with an `ETIMEDOUT` error. Her colleagues running macOS and native Ubuntu completed the exact same install in 42 seconds.

```mermaid
sequenceDiagram
    autonumber
    participant Node as Container Node.js
    participant Bridge as WSL2 VFS / 9P Bridge
    participant NTFS as Windows NTFS (C:\)

    Node->>Bridge: stat() 18,000 node_modules files
    loop 18,000 File Ops
        Bridge->>NTFS: Query NTFS file attributes
        NTFS-->>Bridge: Metadata (10ms latency/file)
        Bridge-->>Node: Convert to Linux stat struct
    end
    Note over Node,NTFS: 18,000 x 10ms = 180s per sweep
    Node-->>Node: ETIMEDOUT / CPU Throttled (45 min crash)
```

### The Post-Mortem & Fix
1. **Root Cause:** The container attempted to read and write thousands of small dependency files across the `/mnt/c/` 9P network translation bridge. The overhead of context-switching between the Linux VFS and Windows NTFS on every single file read collapsed I/O performance.
2. **The Remediation:** The developer cloned the repository directly into the native WSL2 Linux filesystem:
   ```bash
   cd /home/sarah/projects/ecommerce-web
   ```
   When mounted from native ext4, file operations avoided the 9P bridge entirely. `npm install` finished in **38 seconds** ($71\times\text{ faster}$).

---

## 4. Multi-Language Container Health Check & Socket Inspection

Docker clients communicate with the Docker daemon via standard REST APIs over the local `/var/run/docker.sock` UNIX domain socket (or `//./pipe/docker_engine` named pipe on Windows). Below is multi-language code demonstrating how services inspect daemon health and active containers directly:

````carousel
```go
// docker_health.go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"time"
)

type DockerVersionResponse struct {
	Version   string `json:"Version"`
	Os        string `json:"Os"`
	Kernel    string `json:"KernelVersion"`
	Arch      string `json:"Arch"`
}

func main() {
	// Connect directly to Docker daemon UNIX domain socket
	socketPath := "/var/run/docker.sock"
	client := &http.Client{
		Transport: &http.Transport{
			DialContext: func(_ context.Context, _, _ string) (net.Conn, error) {
				return net.Dial("unix", socketPath)
			},
		},
		Timeout: 5 * time.Second,
	}

	resp, err := client.Get("http://localhost/v1.45/version")
	if err != nil {
		log.Fatalf("Failed to connect to Docker daemon: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		log.Fatalf("Unexpected status: %d", resp.StatusCode)
	}

	var versionInfo DockerVersionResponse
	if err := json.NewDecoder(resp.Body).Decode(&versionInfo); err != nil {
		log.Fatal(err)
	}

	fmt.Println("=== Docker Daemon Health Check (Go) ===")
	fmt.Printf("Docker Version : %s\n", versionInfo.Version)
	fmt.Printf("Engine OS      : %s (%s)\n", versionInfo.Os, versionInfo.Arch)
	fmt.Printf("Linux Kernel   : %s\n", versionInfo.Kernel)
}
```
<!-- slide -->
```typescript
// docker_health.ts
import http from 'http';

interface DockerPingResponse {
  Version: string;
  ApiVersion: string;
  Os: string;
  Arch: string;
}

function verifyDockerDaemon(): Promise<void> {
  return new Promise((resolve, reject) => {
    const options: http.RequestOptions = {
      socketPath: '/var/run/docker.sock',
      path: '/v1.45/version',
      method: 'GET',
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        if (res.statusCode === 200) {
          const info: DockerPingResponse = JSON.parse(data);
          console.log('=== Docker Daemon Health Check (TypeScript) ===');
          console.log(`Docker Version : ${info.Version}`);
          console.log(`API Version    : ${info.ApiVersion}`);
          console.log(`OS / Arch      : ${info.Os} (${info.Arch})`);
          resolve();
        } else {
          reject(new Error(`Daemon returned status: ${res.statusCode}`));
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Cannot connect to /var/run/docker.sock: ${err.message}`));
    });

    req.end();
  });
}

verifyDockerDaemon().catch(console.error);
```
<!-- slide -->
```python
# docker_health.py
import socket
import json
import http.client

class DockerSocketClient:
    def __init__(self, socket_path: str = "/var/run/docker.sock"):
        self.socket_path = socket_path

    def get_version(self) -> dict:
        class UnixHTTPConnection(http.client.HTTPConnection):
            def __init__(conn_self, path):
                super().__init__("localhost")
                conn_self.path = path

            def connect(conn_self):
                conn_self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
                conn_self.sock.connect(conn_self.path)

        conn = UnixHTTPConnection(self.socket_path)
        conn.request("GET", "/v1.45/version")
        resp = conn.getresponse()
        
        if resp.status != 200:
            raise ConnectionError(f"Docker API error: {resp.status}")
            
        data = resp.read().decode("utf-8")
        conn.close()
        return json.loads(data)

if __name__ == "__main__":
    client = DockerSocketClient()
    try:
        ver = client.get_version()
        print("=== Docker Daemon Health Check (Python) ===")
        print(f"Docker Version : {ver.get('Version')}")
        print(f"Engine OS      : {ver.get('Os')}")
        print(f"Kernel Version : {ver.get('KernelVersion')}")
    except Exception as ex:
        print(f"Error communicating with Docker socket: {ex}")
```
````

---

## 5. Practical Hands-On Verification CLI

Execute these commands in your WSL2 terminal to verify installation, engine configuration, and daemon status:

```bash
# 1. Verify Client and Server Daemon connectivity
docker version

# Expected output shows both Client and Server sections with API v1.45+
# Client: Docker Engine - Community
#  Version:           27.x.x
# Server: Docker Desktop
#  Engine:
#   Version:          27.x.x

# 2. Inspect engine storage driver and WSL2 resources
docker info --format 'Storage Driver: {{.Driver}} | CPUS: {{.NCPU}} | Memory: {{.MemTotal}}'

# Expected output:
# Storage Driver: overlay2 | CPUS: 4 | Memory: 8388608000 (matches .wslconfig)

# 3. Pull and run isolated test container
docker run --rm hello-world

# 4. Confirm disk space status
docker system df
```

---

## 6. Operational Validation Checkpoints

> [!cheatsheet] Docker Desktop + WSL2 — Master Cheat Sheet
> ### WSL2 & Daemon Diagnostics
> - [ ] `wsl --list --verbose` — confirm distro runs on **VERSION 2**
> - [ ] `wsl --status` — verify default version is 2 and virtualization is active
> - [ ] `docker version` — confirm both `Client` and `Server: Engine` respond
> - [ ] `docker info` — check `Storage Driver: overlay2` and `.wslconfig` CPU/RAM limits
> ### Filesystem & Resource Hygiene
> - [ ] Clone all active repos under `/home/<user>/projects/` (native ext4), never `/mnt/c/`
> - [ ] Create `%USERPROFILE%\.wslconfig` with `memory=8GB`, `processors=4`, `swap=4GB`
> - [ ] Run `wsl --shutdown` in PowerShell after editing `.wslconfig` to apply limits
> - [ ] Reclaim unused images/cache periodically with `docker system df` and `docker system prune`

<details>
<summary><strong>Checkpoint 1: Why does running Docker containers from Windows PowerShell share the exact same state as running them from WSL2 Ubuntu?</strong></summary>

> **Root Cause Analysis:**  
> On Windows 11 with WSL2, Docker Desktop runs a single centralized daemon (`dockerd`) inside an isolated utility virtual machine named `docker-desktop`.  
> 
> Both the Windows PowerShell `docker.exe` client (which connects via the Windows Named Pipe `//./pipe/docker_engine`) and the WSL2 Ubuntu `docker` client (which connects via `/var/run/docker.sock`) are lightweight CLI frontends routing to the **same underlying daemon**. Containers, images, networks, and volumes are managed globally by this single daemon, making state instantly synchronized across all host environments.
</details>

<details>
<summary><strong>Checkpoint 2: What causes "Cannot connect to the Docker daemon at unix:///var/run/docker.sock" in WSL2 even when Docker Desktop is running?</strong></summary>

> **Root Cause Analysis:**  
> This error occurs when **WSL Integration** is disabled for your specific Linux distro.  
> Docker Desktop manages distro integration on an opt-in basis. If the integration toggle is turned off:
> 1. Docker Desktop does not inject the `docker` CLI symlinks or bind-mount the daemon socket `/var/run/docker.sock` into your distro's filesystem.
> 2. The client binary in Ubuntu cannot locate the daemon socket.  
> **Resolution:** Open Docker Desktop $\to$ **Settings** $\to$ **Resources** $\to$ **WSL Integration**, enable the checkbox for your distro (e.g. `Ubuntu`), and click **Apply & Restart**.
</details>

<details>
<summary><strong>Checkpoint 3: Why does Docker Desktop sometimes consume all available host RAM until Windows freezes, and how is this bounded?</strong></summary>

> **Root Cause Analysis:**  
> By default, WSL2 dynamically allocates up to $50\%$ of physical system RAM (or up to $100\%$ on older versions) to the virtual machine. Furthermore, the Linux kernel aggressively uses free RAM for disk Page Cache buffers (`buff/cache`).  
> 
> Because Windows treats WSL2's VHDX virtual hard drive memory allocation as active usage, the virtual machine will not automatically release cached memory back to Windows unless memory pressure forces it.  
> **Permanent Fix:** Bound the memory ceiling by creating `%USERPROFILE%\.wslconfig` with `memory=8GB` (or your chosen threshold) and running `wsl --shutdown` in PowerShell to apply the limit.
</details>

---

---

## Interview questions

> [!interview] "Why does Docker Desktop on Windows require WSL2 or a Linux VM?"
> Linux containers rely on Linux kernel primitives—specifically namespaces (`CLONE_NEWPID`, `CLONE_NEWNET`, `CLONE_NEWNS`) and cgroups—which do not exist in the Windows NT kernel. Docker Desktop runs a lightweight `docker-desktop` WSL2 utility VM hosting a real Linux kernel and `dockerd`, and exposes it to both PowerShell (via named pipe) and WSL2 distros (via Unix socket).

> [!interview] "A teammate's `npm install` inside a Docker container takes 40 minutes on Windows 11 while yours takes 40 seconds. What is the first thing you check?"
> Where the project directory lives. If they cloned the repository to `C:\Users\...` and bind-mounted `/mnt/c/...:/app`, every file creation and `stat()` call crosses the WSL2 9P filesystem bridge. Moving the repo into the WSL2 distro's native ext4 filesystem (`/home/<user>/...`) eliminates the 9P overhead.

> [!interview] "How do you prevent WSL2 and Docker Desktop from consuming all host RAM on a developer workstation?"
> Create `%USERPROFILE%\.wslconfig` with explicit `[wsl2]` ceilings such as `memory=8GB`, `processors=4`, and `swap=4GB`, then run `wsl --shutdown` so the utility VM restarts with those hard cgroup/hypervisor bounds.

## Quiz

1. Which IPC mechanism does the WSL2 Ubuntu `docker` CLI use to talk to `dockerd`?
   <details>
   <summary>Show answer</summary>

   **Answer:** The Unix domain socket `/var/run/docker.sock`, bind-mounted into the distro when WSL Integration is enabled. (Windows PowerShell `docker.exe` uses the Windows Named Pipe `//./pipe/docker_engine`.)
   </details>

2. Why is storing source code in `/home/<user>/app` dramatically faster than `/mnt/c/Users/<user>/app` for Docker bind mounts?
   <details>
   <summary>Show answer</summary>

   **Answer:** `/home/<user>/app` lives on the native Linux `ext4` virtual disk (`ext4.vhdx`) inside WSL2, whereas `/mnt/c/...` crosses the 9P network filesystem translation bridge to Windows NTFS, adding 10x–50x latency per file operation.
   </details>

3. What command applies changes made to `%USERPROFILE%\.wslconfig`?
   <details>
   <summary>Show answer</summary>

   **Answer:** `wsl --shutdown` in Windows PowerShell (followed by restarting Docker Desktop / WSL2).
   </details>

4. What does `Storage Driver: overlay2` in `docker info` indicate?
   <details>
   <summary>Show answer</summary>

   **Answer:** The Docker engine is using the standard Linux OverlayFS union filesystem to stack read-only image layers (`lowerdir`) beneath each container's writable layer (`upperdir`).
   </details>

5. If `docker ps` works in PowerShell but returns `Cannot connect to the Docker daemon at unix:///var/run/docker.sock` in Ubuntu, what is the fix?
   <details>
   <summary>Show answer</summary>

   **Answer:** Enable WSL Integration for the Ubuntu distro under Docker Desktop Settings → Resources → WSL Integration, then click Apply & Restart.
   </details>

6. Why do containers started from PowerShell appear in `docker ps` inside WSL2 Ubuntu?
   <details>
   <summary>Show answer</summary>

   **Answer:** Both CLIs are thin frontends that communicate with the exact same centralized `dockerd` daemon running inside the `docker-desktop` utility VM.
   </details>

[Take the full 16-question interactive quiz](/practice/quiz/learn-docker-00-setup-docker-wsl2/)

## Summary

- Docker Desktop on Windows 11 runs a single centralized Linux `dockerd` daemon inside the `docker-desktop` WSL2 utility VM, shared by both PowerShell and WSL2 Ubuntu CLIs.
- Always store repositories and bind-mounted code on native Linux `ext4` (`/home/<user>/...`) rather than `/mnt/c/...` to avoid the 9P translation bottleneck.
- Bound WSL2 memory and CPU consumption via `%USERPROFILE%\.wslconfig` and apply changes with `wsl --shutdown`.
- Use `docker version`, `docker info`, and `docker system df` to verify engine connectivity, `overlay2` storage, and disk usage.

## 7. Curriculum Navigation

- [Back to Docker & Containers Overview](../README.md)
- [Proceed to Module 01: Containers vs. VMs Concepts](../01-containers-vs-vms-concepts/README.md)
