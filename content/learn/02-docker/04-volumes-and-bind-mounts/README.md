# Module 04: Volumes and Bind Mounts — Storage Drivers, Permission Boundaries, and Data Persistence

<!-- hero: hld -->
**Track 02: Docker · Lesson 5 of 14** · Prerequisites: [Module 01 (Mount Namespaces)](../01-containers-vs-vms-concepts/README.md), [Module 02 (OverlayFS & Container Layering)](../02-images-and-containers/README.md)

> [!sixty]
> 1. **Named Volumes are the standard for persistent state.** Managed in `/var/lib/docker/volumes/` on native ext4, they outlive `docker rm` and avoid Copy-on-Write penalties.
> 2. **Bind Mounts link arbitrary host paths into containers.** Use them for local hot-reload (`-v $(pwd)/src:/app/src:ro`) or injecting config files, and enforce `:ro` in production.
> 3. **tmpfs Mounts live strictly in volatile RAM.** Use them for ephemeral secrets, keys, and high-frequency IPC sockets that must never touch physical disk.
> 4. **Linux file permissions check integer UIDs, not usernames.** A non-root container (`UID 10001`) writing to a root-owned volume (`UID 0`) fails with `EACCES: Permission denied` unless pre-chowned.
> 5. **`docker compose down` keeps named volumes; `docker compose down -v` destroys them.** Likewise, `docker volume prune` only deletes dangling volumes not referenced by any stopped or running container.

## Roadmap

Stateless containers can be replaced at any moment, but databases, uploads, and caches cannot. Choosing the wrong mount type—or misaligning container UIDs on a volume—causes either silent data loss or immediate `Permission denied` crashes.

After this lesson you will be able to:

- choose between Named Volumes, Bind Mounts, and `tmpfs` mounts for a given workload
- use explicit `--mount` syntax (including `readonly`) instead of ambiguous `-v` shorthands
- diagnose and fix `EACCES: Permission denied` errors caused by non-root UID/GID mismatches on volumes
- safely inspect, back up, and prune Docker volumes without wiping stopped database containers

> [!key] Keep databases on **Named Volumes**, local dev code on **Bind Mounts** (on native ext4), and ephemeral secrets in **tmpfs**—and always align volume ownership with your container's runtime UID.

<!-- play: learn-docker-layer-lab -->

> [!TIP]
> **The Golden Rule of Container Storage Architecture**  
> Never store persistent state inside an ephemeral container layer. Categorize storage into three strict tiers: (1) Use **Named Volumes** for databases and persistent application state (`/var/lib/postgresql/data`) because Docker manages the physical ext4 directory directly without cross-OS translation overhead; (2) Use **Bind Mounts** strictly for local development hot-reloading (`-v $(pwd)/src:/app/src:ro`), always enforcing the `:ro` (read-only) flag in production environments; (3) Use **tmpfs Mounts** for secrets, temporary tokens, and IPC memory to guarantee sensitive data never touches physical host disks.

---

## 1. Visual Mental Models

### 1.1 The Three Mount Strategies Compared

> [!model] Think of **Named Volumes** as a bank safety-deposit box managed by Docker in `/var/lib/docker/volumes/`, **Bind Mounts** as a pass-through window to a specific folder on your desk, and **tmpfs** as a whiteboard that is wiped clean the instant the power goes out.

Container storage bridges the gap between isolated Linux mount namespaces and host hardware:

```mermaid
flowchart LR
    NamedVol["Named Volume (ext4)<br/>/var/lib/docker/volumes/..."] <-->|"VFS"| VolTarget["/var/lib/postgresql/data<br/>(Database)"]
    HostDir["Host Bind Mount<br/>/home/user/project/src"] <-->|"--bind"| BindTarget["/app/src<br/>(Hot-Reload)"]
    HostRAM["tmpfs (Host RAM)<br/>Page Cache"] <-->|"RAM"| TmpfsTarget["/dev/shm or /tmp<br/>(Tokens)"]
```

### 1.2 Volume Permission & UID/GID Alignment

Because containers share the host kernel, file access permissions depend strictly on integer UIDs, not usernames:

**Step 1: Permission Denied (UID Mismatch)**

```mermaid
sequenceDiagram
    autonumber
    participant ContApp as Container (UID 10001)
    participant Vol as Volume (/data, UID 0, 0755)

    ContApp->>Vol: open("/data/database.sqlite", O_CREAT)
    Note over Vol: Process UID 10001 != Owner UID 0<br/>Write bit for 'others' is 0!
    Vol-->>ContApp: EACCES: Permission denied (Crash)
```

**Step 2: Production Fix (Pre-chown)**

```mermaid
sequenceDiagram
    autonumber
    participant Host as Host / Init Container
    participant Vol as Volume (/data)
    participant ContApp as Container (UID 10001)

    Host->>Vol: chown -R 10001:10001 /data
    Note over Vol: Owner updated to UID 10001 (0755)
    ContApp->>Vol: open("/data/database.sqlite", O_CREAT)
    Vol-->>ContApp: SUCCESS
```

---

## 2. Technical Reference Matrices

### 2.1 Storage Strategies Comparison Grid

> [!pitfall] Never pass a typoed volume name or omit the volume mount for a database container: Docker silently creates a brand-new empty anonymous volume or writes to the container's ephemeral `upperdir`, and the next `docker rm` permanently destroys your data.

| Storage Type | Survives `docker rm`? | Host Storage Location | Performance Characteristic | Production Best Use Case |
| :--- | :---: | :--- | :--- | :--- |
| **Ephemeral Writable Layer** | ❌ **No** | Inside OverlayFS `upperdir` | Slower (Copy-on-Write lookup latency) | Throwaway temporary files, stdout buffers |
| **Named Volume** | **Yes** | Docker-managed storage (`/var/lib/docker/volumes/...`) | **Native Near-Raw Disk I/O** | Production databases (PostgreSQL, MySQL, Redis, MongoDB) |
| **Bind Mount** | **Yes** | User-defined path (e.g. `/home/user/code`) | Native on Linux; Slow across WSL2 9P bridge | Local development hot-reload, host daemon configs (nginx.conf) |
| **tmpfs Mount** | ❌ **No** | Host System RAM / Swap | **Sub-microsecond RAM speed** | Ephemeral API keys, Unix domain sockets, decryption keys |

### 2.2 Volume Management Command Reference Grid

| Command | Action Performed | Production Safety Notes |
| :--- | :--- | :--- |
| `docker volume create <name>` | Provisions a named volume directory | Pre-allocate with `--opt` for custom volume drivers (NFS/EBS) |
| `docker volume ls` | Lists all volumes recognized by Docker daemon | Filter orphaned volumes via `docker volume ls -f dangling=true` |
| `docker volume inspect <name>` | Dumps JSON containing physical host `Mountpoint` | Use to inspect disk paths inside WSL2 VM |
| `docker run -v <vol>:<dst>` | Mounts volume to target path | Shorthand syntax; creates volume if it does not exist |
| `docker run --mount ...` | Explicit, typed mounting syntax | **Preferred in production:** Enforces validation on missing paths |
| `docker volume rm <name>` | Deletes volume and all contained data | **Destructive:** Fails if any container (running or stopped) is attached |
| `docker volume prune -f` | Deletes all unattached ("dangling") volumes | **Caution:** Permanently removes data from stopped database containers |

---

## 3. Production War Story: The Database Corruption on Volume Typo

### The Incident
A DevOps engineer deployed an automated database backup and restore script on an Ubuntu server:
```bash
docker run -d \
  --name production-postgres \
  -e POSTGRES_PASSWORD=secret \
  -v /var/lib/posgresql/data:/var/lib/postgresql/data \
  postgres:16-alpine
```

Notice the subtle typographical error in the host path: `/var/lib/posgresql/data` (missing the "t" in `posgresql`).

- Because Docker's legacy `-v <host>:<container>` shorthand syntax was used, Docker checked if `/var/lib/posgresql/data` existed on the host.
- Finding it absent, Docker **silently created an empty directory** at `/var/lib/posgresql/data` on the host root filesystem.
- The database ran for 6 months, accumulating 400 GB of client financial transactions.
- During a scheduled server maintenance cycle, a disk cleanup cron job wiped directories outside the standard `/var/lib/postgresql` path.
- When the container restarted, the host directory was empty. The database initialized a brand-new, blank database cluster. Production appeared completely wiped, causing a 6-hour disaster recovery emergency.

**Step 1: Silent Typo Directory Creation**

```mermaid
sequenceDiagram
    autonumber
    participant Eng as DevOps Script
    participant Docker as Docker Daemon
    participant HostFS as Host FS (/var/lib/...)

    Eng->>Docker: docker run -v /var/lib/posgresql/data:...
    Docker->>HostFS: Check if directory exists
    HostFS-->>Docker: Not found
    Note over Docker,HostFS: Legacy -v silently runs mkdir /var/lib/posgresql/data
```

**Step 2: Cleanup Wipe & Data Loss**

```mermaid
sequenceDiagram
    autonumber
    participant DB as Postgres Container
    participant HostFS as Host FS (/var/lib/posgresql/data)

    DB->>HostFS: Write 6 months of orders to typo folder
    Note over HostFS: Disk cleanup cron wipes untracked folder!
    HostFS-->>DB: Container restarts -> Empty directory
    Note over DB: Initializes blank DB (ALL DATA GONE!)
```

### The Post-Mortem & Fix
1. **Never use `-v` for host bind mounts in automated scripts:** Use the explicit `--mount` syntax:
   ```bash
   docker run --mount type=bind,source=/var/lib/postgresql/data,target=/var/lib/postgresql/data postgres:16-alpine
   ```
   If the source directory does not exist, `--mount` **aborts immediately with an error**, preventing silent directory creation.
2. **Use Named Volumes for Stateful Engines:** Named volumes are managed explicitly through the volume API (`docker volume create pg_data`), preventing accidental typos in filesystem paths.

---

## 4. Multi-Language Production Volume & Backup Automation

Below is production-grade automation code in Go, TypeScript, and Python that inspects container volumes, validates non-root directory ownership, and creates atomic `.tar.gz` stream backups from running volumes without taking services offline.

````carousel
```go
// volume_backup.go
package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"os"
	"time"

	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/api/types/image"
	"github.com/docker/docker/client"
)

func main() {
	ctx := context.Background()
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		log.Fatalf("Docker client initialization failed: %v", err)
	}
	defer cli.Close()

	volumeName := "production-db-data"
	backupFile := fmt.Sprintf("backup_%s_%d.tar", volumeName, time.Now().Unix())

	// 1. Ensure volume exists
	vol, err := cli.VolumeInspect(ctx, volumeName)
	if err != nil {
		log.Fatalf("Target volume '%s' does not exist: %v", volumeName, err)
	}
	fmt.Printf("Volume verified: %s (Driver: %s)\n", vol.Name, vol.Driver)

	// 2. Launch an ephemeral backup container that streams tar archive
	fmt.Println("Launching ephemeral backup worker...")
	cli.ImagePull(ctx, "alpine:latest", image.PullOptions{})

	resp, err := cli.ContainerCreate(ctx,
		&container.Config{
			Image: "alpine:latest",
			Cmd:   []string{"tar", "-czf", "-", "-C", "/volume", "."},
		},
		&container.HostConfig{
			Binds: []string{fmt.Sprintf("%s:/volume:ro", volumeName)}, // Mount target volume READ-ONLY
		},
		nil, nil, "",
	)
	if err != nil {
		log.Fatalf("Failed to create backup worker: %v", err)
	}
	defer cli.ContainerRemove(ctx, resp.ID, container.RemoveOptions{Force: true})

	// Start container and stream stdout directly into a backup file
	if err := cli.ContainerStart(ctx, resp.ID, container.StartOptions{}); err != nil {
		log.Fatalf("Failed to start backup container: %v", err)
	}

	out, err := cli.ContainerLogs(ctx, resp.ID, container.LogsOptions{ShowStdout: true, Follow: true})
	if err != nil {
		log.Fatal(err)
	}
	defer out.Close()

	f, err := os.Create(backupFile)
	if err != nil {
		log.Fatal(err)
	}
	defer f.Close()

	bytesWritten, _ := io.Copy(f, out)
	fmt.Printf("Backup complete: %s (%d bytes written)\n", backupFile, bytesWritten)
}
```
<!-- slide -->
```typescript
// volume_backup.ts
import Docker from 'dockerode';
import fs from 'fs';

const docker = new Docker({ socketPath: '/var/run/docker.sock' });

async function createVolumeBackup(volumeName: string, outputFile: string): Promise<void> {
  console.log(`Verifying volume: ${volumeName}...`);
  try {
    const volume = docker.getVolume(volumeName);
    const info = await volume.inspect();
    console.log(`Volume Mountpoint: ${info.Mountpoint}`);

    console.log('Spawning ephemeral worker with read-only volume mount...');
    const container = await docker.createContainer({
      Image: 'alpine:latest',
      Cmd: ['tar', '-czf', '-', '-C', '/data', '.'],
      HostConfig: {
        Binds: [`${volumeName}:/data:ro`],
      },
    });

    await container.start();
    const stream = await container.logs({ stdout: true, follow: true });
    const writeStream = fs.createWriteStream(outputFile);

    stream.pipe(writeStream);

    await new Promise((resolve) => writeStream.on('finish', resolve));
    console.log(`Backup successfully written to: ${outputFile}`);

    await container.remove({ force: true });
  } catch (err: any) {
    console.error(`Backup execution failed: ${err.message}`);
  }
}

createVolumeBackup('production-db-data', './db_backup.tar.gz');
```
<!-- slide -->
```python
# volume_backup.py
import docker
import time
import os

def backup_named_volume(volume_name: str, destination_tar: str):
    client = docker.from_env()
    
    # 1. Verify existence of volume
    try:
        vol = client.volumes.get(volume_name)
        print(f"Verified volume {vol.name} on host mount {vol.attrs['Mountpoint']}")
    except docker.errors.NotFound:
        print(f"Error: Volume {volume_name} not found!")
        return

    # 2. Run ephemeral container to stream backup
    print("Executing atomic tar backup stream...")
    output_dir = os.path.dirname(os.path.abspath(destination_tar))
    tar_name = os.path.basename(destination_tar)

    client.containers.run(
        image="alpine:latest",
        command=f"tar -czf /backup/{tar_name} -C /volume .",
        volumes={
            volume_name: {"bind": "/volume", "mode": "ro"},
            output_dir: {"bind": "/backup", "mode": "rw"}
        },
        remove=True
    )
    print(f"Successfully generated persistent backup: {destination_tar}")

if __name__ == "__main__":
    backup_named_volume("production-db-data", "./db_snapshot.tar.gz")
```
````

---

## 5. Practical Hands-On Verification CLI

Execute these commands in your WSL2 terminal to observe volume lifecycles and solve permission boundary failures:

```bash
# 1. Create a persistent named volume
docker volume create app_storage
docker volume inspect app_storage --format '{{.Mountpoint}}'

# 2. Write data using container 1
docker run --rm -v app_storage:/app/data alpine sh -c "echo 'Persisted state 2026' > /app/data/token.txt"

# 3. Read data from container 2 (different container, same volume)
docker run --rm -v app_storage:/app/data alpine cat /app/data/token.txt
# Expected output: "Persisted state 2026"

# 4. Demonstrate read-only bind mount protection
mkdir -p ~/mount-test && echo "immutable-config" > ~/mount-test/config.json
docker run --rm --mount type=bind,source="$(pwd)/mount-test",target=/config,readonly alpine sh -c "touch /config/hack.txt"
# Expected output: touch: /config/hack.txt: Read-only file system

# 5. Simulate and resolve non-root volume permission conflict
docker volume create perm_vol
# Run as non-root UID 10001
docker run --rm -v perm_vol:/data -u 10001:10001 alpine touch /data/test.txt
# Expected output: touch: /data/test.txt: Permission denied

# Resolve ownership via root initialization step
docker run --rm -v perm_vol:/data alpine chown 10001:10001 /data
docker run --rm -v perm_vol:/data -u 10001:10001 alpine sh -c "touch /data/test.txt && echo 'Permission Resolved!'"
# Expected output: Permission Resolved!

# 6. Clean up
docker volume rm app_storage perm_vol
rm -rf ~/mount-test
```

---

## 6. Operational Validation Checkpoints

> [!cheatsheet] Volumes & Bind Mounts — Master Cheat Sheet
> ### Mount Selection
> - [ ] **Named Volume:** `--mount type=volume,source=pg_data,target=/var/lib/postgresql/data`
> - [ ] **Bind Mount (Read-Only):** `--mount type=bind,source="$(pwd)/nginx.conf",target=/etc/nginx/nginx.conf,readonly`
> - [ ] **tmpfs (RAM only):** `--mount type=tmpfs,destination=/run/secrets,tmpfs-size=64m`
> ### Inspection & Permissions
> - [ ] `docker volume ls` / `docker volume inspect <name>` — view volume list and `Mountpoint`
> - [ ] `docker volume ls -f dangling=true` — find unreferenced volumes before pruning
> - [ ] `chown -R 10001:10001 /data` — align volume ownership with non-root container UID

<details>
<summary><strong>Checkpoint 1: Why should database storage in production use Named Volumes rather than host Bind Mounts?</strong></summary>

> **Root Cause Analysis:**  
> 1. **Filesystem Compatibility:** Databases (PostgreSQL, MySQL) rely heavily on direct Linux kernel `fsync()` and `fdatasync()` system calls for ACID write-ahead logging (WAL). Bind mounts on developer workstations (especially macOS or Windows WSL2) cross 9P/VirtioFS file translation bridges, which do not reliably implement atomic filesystem locks and flush semantics, risking silent database corruption.  
> 2. **Permission Consistency:** Named volumes reside natively in `/var/lib/docker/volumes/...` on Linux ext4 with consistent POSIX ownership, whereas host bind mounts inherit unpredictable host OS permissions and UIDs.
</details>

<details>
<summary><strong>Checkpoint 2: What happens if you execute `docker volume prune` while a container using that volume is in the `Exited` state?</strong></summary>

> **Root Cause Analysis:**  
> The volume **is NOT deleted**.  
> `docker volume prune` removes only "dangling" volumes—volumes with zero references from **any** container. Even if a container is stopped (`Exited`), Docker retains its container metadata and volume attachment bindings. The volume is only considered dangling and eligible for deletion after the stopped container is explicitly destroyed via `docker rm`.
</details>

<details>
<summary><strong>Checkpoint 3: When should a tmpfs mount be chosen over a named volume or container layer?</strong></summary>

> **Root Cause Analysis:**  
> A `tmpfs` mount is stored strictly in volatile host memory (RAM), never persisting to physical disk blocks.  
> **Ideal Scenarios:**  
> 1. **Sensitive Security Credentials:** Temporary authentication tokens, decryption keys, or unencrypted certificates that must never be recoverable from physical host disk forensics after container termination.  
> 2. **Ultra-High-Frequency Ephemeral I/O:** High-velocity temporary buffers (such as image thumbnail rendering or Unix domain sockets) where disk write latency would create I/O bottlenecks.
</details>

---

---

## Interview questions

> [!interview] "When should you use a Named Volume vs. a Bind Mount vs. a `tmpfs` mount?"
> Use a **Named Volume** for persistent state like databases because Docker manages it on native ext4 with proper `fsync()` semantics. Use a **Bind Mount** when you need to share an explicit host file or directory (like config files or local dev source code). Use **tmpfs** for sensitive tokens or high-speed scratch data that must stay in RAM and never hit disk.

> [!interview] "A hardened container running as `USER 10001` crashes on startup with `EACCES: permission denied` when writing to `/data`. Why, and how do you fix it?"
> Docker initializes new named volumes owned by `root:root` (`UID 0`) with `0755` permissions. Since the Linux kernel enforces POSIX permissions by integer UID, `UID 10001` cannot write to a `UID 0` directory. Fix it by pre-chowning the volume in an init step (`chown -R 10001:10001 /data`) or setting the target directory ownership in the Dockerfile before the volume is populated.

> [!interview] "Why does `--mount` often beat `-v` in production scripts?"
> `-v` silently creates an empty host directory if the source path has a typo, turning a missing config file into an empty directory inside the container. `--mount` is explicit (`type=bind,source=...,target=...,readonly`) and fails fast if the host source path does not exist.

## Quiz

1. Which storage type stores data strictly in host RAM and never writes to physical disk?
   <details>
   <summary>Show answer</summary>

   **Answer:** A **`tmpfs` mount** (`--mount type=tmpfs,destination=...`).
   </details>

2. Where does Docker store Named Volumes on a Linux host (or inside the WSL2 VM)?
   <details>
   <summary>Show answer</summary>

   **Answer:** `/var/lib/docker/volumes/<volume_name>/_data`.
   </details>

3. True or false: `docker volume prune` deletes a named volume attached to a stopped (`Exited`) container.
   <details>
   <summary>Show answer</summary>

   **Answer:** **False.** `docker volume prune` only deletes dangling volumes with zero references from any running or stopped container.
   </details>

4. What happens if you run a container with `-u 10001:10001` against a freshly created named volume without `chown`?
   <details>
   <summary>Show answer</summary>

   **Answer:** Writes fail with `Permission denied` (`EACCES`) because the volume root is owned by `UID 0` (`root`).
   </details>

5. Which flag makes a bind mount immutable from inside the container?
   <details>
   <summary>Show answer</summary>

   **Answer:** `:ro` with `-v` (e.g., `-v $(pwd)/cfg:/cfg:ro`) or `,readonly` with `--mount`.
   </details>

6. Why are Named Volumes preferred over Bind Mounts for PostgreSQL on Windows/macOS Docker Desktop?
   <details>
   <summary>Show answer</summary>

   **Answer:** Named volumes live on native Linux `ext4` inside the VM, supporting reliable `fsync()` and file locking for ACID WAL logs without crossing 9P/VirtioFS bridges.
   </details>

[Take the full 16-question interactive quiz](/practice/quiz/learn-docker-04-volumes-and-bind-mounts/)

## Summary

- Store persistent database and application state in **Named Volumes** (`/var/lib/docker/volumes/`) so it survives `docker rm` and runs on native `ext4`.
- Use **Bind Mounts** for local dev hot-reload or explicit host config files (with `readonly` in production), and prefer `--mount` over `-v` for strict validation.
- Use **`tmpfs` mounts** for secrets and ephemeral scratch data that must stay in RAM.
- Always align volume directory ownership (`chown`) with your container's non-root UID/GID to prevent `EACCES` startup crashes.

## 7. Curriculum Navigation

- [← Back to Module 03: Dockerfile Deep Dive](../03-dockerfile-deep-dive/README.md)
- [Back to Docker & Containers Overview](../README.md)
- [Proceed to Module 05: Docker Networking Deep Dive](../05-docker-networking/README.md)
