# 06 - Storage: PersistentVolumes, PVCs, and StorageClasses

<!-- hero: hld -->
**Track 03: Kubernetes · Lesson 7 of 13** · Prerequisites: [02 - Pods & Workloads](../02-pods-and-workloads/README.md), [03 - Deployments & ReplicaSets](../03-deployments-and-replicasets/README.md)

> [!sixty]
> 1. **PVCs request storage; StorageClasses + CSI drivers provision it dynamically.** Apps declare abstract size and access mode in a `PersistentVolumeClaim`, decoupling code from EBS, PD, or Azure Disk specifics.
> 2. **Always use `volumeBindingMode: WaitForFirstConsumer` in multi-AZ clusters.** `Immediate` binding can provision a disk in `us-east-1a` before `kube-scheduler` places the Pod in `us-east-1b`, causing an unrecoverable mount deadlock.
> 3. **Know your access modes (`RWO` vs `RWX`).** Cloud block volumes (EBS, PD) are `ReadWriteOnce` (one node at a time); multi-node sharing requires network file storage (`ReadWriteMany` via EFS/NFS/Filestore).
> 4. **Use `StatefulSet`—never `Deployment`—for `RWO` databases.** A `Deployment` rolling update starts the new Pod before stopping the old one, triggering `Multi-Attach error for volume`.
> 5. **`reclaimPolicy: Retain` protects production data from accidental PVC deletion.** Deleting a `Retain` PVC moves the PV to `Released` with data intact; removing `spec.claimRef` lets a new PVC rebind to it.

> [!TIP]
> **The Golden Rule of Kubernetes Storage**: **Decouple storage requirements from storage mechanics.** Applications must only declare abstract storage requests via `PersistentVolumeClaims` (PVCs); infrastructure engines fulfill them dynamically via `StorageClasses` and Container Storage Interface (CSI) drivers. In multi-availability-zone clusters, **always set `volumeBindingMode: WaitForFirstConsumer`** to prevent catastrophic cross-AZ volume scheduling deadlocks.

## Roadmap

Stateful workloads like PostgreSQL, Kafka, and Redis need disk durability that survives Pod restarts and node replacements—without falling into cross-AZ scheduling deadlocks or `Multi-Attach` lockouts.

After this lecture you will be able to:
- Trace dynamic provisioning from `PersistentVolumeClaim` creation through `StorageClass`, CSI `CreateVolume`, node attachment, and Pod mount.
- Configure `reclaimPolicy` (`Retain` vs `Delete`), `volumeBindingMode` (`WaitForFirstConsumer` vs `Immediate`), and `allowVolumeExpansion`.
- Choose between `RWO`/`RWOP` block storage and `RWX` file storage, and pair `RWO` workloads with `StatefulSet`.
- Implement atomic disk writes (`temp file + fsync + rename`) and recover `Released` PVs after accidental PVC deletion.

> [!key]
> `WaitForFirstConsumer` delays cloud disk creation until `kube-scheduler` picks the Pod's node and availability zone, eliminating cross-AZ mount deadlocks.

<!-- play: learn-k8s-rollout-lab -->

---

## 1. Visual Mental Models: The Dynamic Provisioning Pipeline

Unlike stateless web tiers, stateful workloads (PostgreSQL, Kafka, Elasticsearch, Redis) require data on disk to persist across Pod restarts, node evictions, and cluster upgrades.

### The Dynamic Provisioning & Volume Attachment Lifecycle

**Step 1: Dynamic Provisioning (PVC to PV)**

```mermaid
sequenceDiagram
    autonumber
    participant API as API / Scheduler
    participant SC as StorageClass Ctrl
    participant CSI as Cloud CSI Driver

    API->>SC: PVC created (10Gi, RWO, fast-nvme)
    Note over SC: WaitForFirstConsumer waits for Pod
    API->>SC: Pod scheduled on Node 2 (us-east-1a)
    SC->>CSI: CreateVolume(10Gi, us-east-1a)
    CSI-->>SC: Volume vol-09f482a1 created
    SC->>API: Create & bind PV to PVC
```

**Step 2: Node Attachment & Pod Mount**

```mermaid
sequenceDiagram
    autonumber
    participant CSI as Cloud CSI Driver
    participant Kubelet as Node Kubelet
    participant Pod as App Pod

    CSI-->>Kubelet: Attach vol-09f482a1 as /dev/xvdf
    Kubelet->>Kubelet: Format ext4 & mount to host path
    Kubelet->>Pod: Bind mount into /var/lib/data
    Note over Pod: Ready for persistent DB writes
```

> [!model]
> Think of **PVCs, StorageClasses, and PVs** like **ordering a custom-sized shipping container at a port**: the **PVC** is your cargo order (`10Gi`, `RWO`), the **StorageClass** is the automated crane (`WaitForFirstConsumer` waits to see which dock your ship lands at), and the **PV** is the physical container assigned to your ship.

> [!pitfall]
> **Running a single-replica `RWO` database inside a `Deployment` with `RollingUpdate`.** Because `RollingUpdate` launches the new Pod before terminating the old Pod, the cloud block volume cannot attach to two nodes simultaneously and freezes in `Multi-Attach error`.

---

### PersistentVolume Lifecycle State Machine

A PersistentVolume transitions through four discrete phases managed by the volume controller:

```mermaid
stateDiagram-v2
    [*] --> Available: Provisioned
    Available --> Bound: PVC binds
    Bound --> Released: PVC deleted
    Released --> Retained: Policy = Retain
    Released --> [*]: Policy = Delete
    Bound --> Failed: Disk / reclaim error
    Failed --> [*]
```

---

### Storage Access Modes Architecture

**Block Storage Modes (Single-Node / Single-Pod)**

```mermaid
flowchart TD
    Block["Cloud Block (EBS / Azure Disk / PD)"] --> RWO["RWO (1 Node) / RWOP (1 Pod)"]
    RWO --> DB["RDBMS / Caches (PostgreSQL, Redis)"]
```

**Network File Modes (Multi-Node Shared)**

```mermaid
flowchart TD
    File["Network File (NFS / EFS / CephFS)"] --> RWX["RWX (Multi-Node RW) / ROX (Multi-Node RO)"]
    RWX --> Media["Shared Assets / ML (CMS, Datasets)"]
```

---

## 2. Technical Comparison: StorageClasses, Provisioners & Policies

### StorageClass Specification Matrix

| Feature | AWS EBS CSI (`ebs.csi.aws.com`) | Azure Disk CSI (`disk.csi.azure.com`) | GCP PD CSI (`pd.csi.storage.gke.io`) | Local Path (`rancher.io/local-path`) |
| :--- | :--- | :--- | :--- | :--- |
| **Backend Type** | Cloud Block Volume (gp3/io2) | Managed Disk (Premium_LRS) | Persistent Disk (pd-ssd) | Local Node Directory (`/opt/local-path`) |
| **Supported Access Modes** | `RWO`, `RWOP` | `RWO`, `RWOP` | `RWO`, `RWOP` | `RWO` only |
| **Multi-Node Sharing (RWX)** | ❌ No (Requires EFS CSI) | ❌ No (Requires Azure File CSI) | ❌ No (Requires Filestore CSI) | ❌ No |
| **Volume Expansion** | Supported (`AllowVolumeExpansion: true`) | Supported | Supported | Not supported |
| **Snapshot Support** | Supported via VolumeSnapshot | Supported | Supported | ❌ No |
| **Node Failure Survival** | Detaches and re-attaches to new node in same AZ | Detaches and re-attaches | Detaches and re-attaches | ❌ Bound permanently to node filesystem |

---

### Reclaim Policies & Binding Modes

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: production-sc
provisioner: ebs.csi.aws.com
reclaimPolicy: Retain              # 'Delete' (default) destroys disk; 'Retain' keeps it for safety
volumeBindingMode: WaitForFirstConsumer # DELAYS volume creation until Pod is scheduled!
allowVolumeExpansion: true         # Allows resizing PVC online without data loss
parameters:
  type: gp3
  iops: "3000"
  throughput: "125"
```

1. **`reclaimPolicy: Delete`**: As soon as the developer deletes the PVC, the underlying cloud disk is permanently destroyed. Recommended for ephemeral preview environments.
2. **`reclaimPolicy: Retain`**: When the PVC is deleted, the PV transitions to `Released`. The underlying cloud disk remains untouched in AWS/Azure/GCP, allowing platform engineers to salvage raw database files.
3. **`volumeBindingMode: Immediate`**: The storage backend provisions the disk the moment the PVC is created. If your cluster is multi-AZ, the disk may be provisioned in `us-east-1a`, while your Pod is later scheduled in `us-east-1b`, resulting in a fatal mounting deadlock!
4. **`volumeBindingMode: WaitForFirstConsumer`**: Kubernetes delays disk provisioning until the Pod is placed onto a specific node by `kube-scheduler`, guaranteeing zone alignment.

---

## 3. Production War Story: The Cross-AZ Multi-Attach Deadlock

### Incident Overview
An e-commerce order processing database running on PostgreSQL was scheduled for a rolling upgrade during Black Friday preparations. Within 60 seconds of triggering `kubectl rollout restart deployment/order-db`, the database went completely dark. Upstream checkout services cascaded into 500 errors. Total downtime: 38 minutes.

### The Catastrophic Failure Sequence

```mermaid
sequenceDiagram
    autonumber
    participant Sched as API / Scheduler
    participant CSI as AWS EBS CSI
    participant Nodes as Node 1 (1a) / Node 2 (1b)

    Sched->>Nodes: Schedule order-db-v2 on Node 2 (1b)
    Sched->>CSI: AttachVolume(vol-0849 -> Node 2)
    CSI-->>Sched: ERROR: Vol in 1a, Node in 1b!
    Note over Nodes: Old v1 Pod still holds volume on Node 1
    CSI-->>Sched: ERROR: Multi-Attach conflict
    Note over Sched,Nodes: Pod stuck ContainerCreating -> 38m outage
```

### Root Cause Analysis
1. The original StorageClass was configured with `volumeBindingMode: Immediate`. The EBS volume had been pre-allocated in Availability Zone `us-east-1a`.
2. When the Deployment rollout triggered, `kube-scheduler` scheduled the replacement Pod on a worker node in `us-east-1b` because `us-east-1a` had higher CPU pressure.
3. Cloud block storage (AWS EBS, Azure Disk) cannot cross physical availability zone boundaries. The volume could physically never attach to Node 2.
4. Furthermore, because a `Deployment` was used instead of a `StatefulSet`, the new Pod attempted to attach the `ReadWriteOnce` volume before the old Pod had unmounted and detached it, causing the Linux kernel and cloud hypervisor to throw `Multi-Attach error for volume`.

### The Remediation & Permanent Prevention
1. The platform team rebuilt the StorageClass with `volumeBindingMode: WaitForFirstConsumer`.
2. Stateful workloads were migrated from `Deployment` to `StatefulSet` with `volumeClaimTemplates` to ensure strict single-replica termination before re-attachment (`OrderedReady`).
3. Node affinity and zone constraints were explicitly injected to lock stateful workloads to their persistent volume's topology zone:

```yaml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
          - matchExpressions:
              - key: topology.kubernetes.io/zone
                operator: In
                values:
                  - us-east-1a
```

---

## 4. Multi-Language Resilient Disk I/O Implementations

When writing data to network-attached or cloud-managed persistent volumes, backend applications must guarantee that buffers are committed to non-volatile storage (`fsync`) and use atomic file swapping (`write-to-temp + rename`) to prevent partial writes during unexpected Pod evictions.

### Go Implementation

```go
// internal/storage/persistent_writer.go
package storage

import (
	"fmt"
	"os"
	"path/filepath"
	"syscall"
)

type AtomicPersistentWriter struct {
	baseDir string
}

func NewAtomicPersistentWriter(mountPath string) (*AtomicPersistentWriter, error) {
	if err := os.MkdirAll(mountPath, 0755); err != nil {
		return nil, fmt.Errorf("failed to initialize mount dir: %w", err)
	}
	return &AtomicPersistentWriter{baseDir: mountPath}, nil
}

// WriteAtomic writes data to a temporary file, flushes to disk (fsync), and renames atomically.
func (w *AtomicPersistentWriter) WriteAtomic(filename string, data []byte) error {
	finalPath := filepath.Join(w.baseDir, filename)
	tmpPath := filepath.Join(w.baseDir, fmt.Sprintf(".%s.tmp", filename))

	// 1. Open temporary file with exclusive write lock
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0644)
	if err != nil {
		return fmt.Errorf("cannot create tmp file: %w", err)
	}
	defer os.Remove(tmpPath) // Cleanup if error occurs before rename

	// Lock file to avoid concurrent writes from multiple goroutines
	if err := syscall.Flock(int(f.Fd()), syscall.LOCK_EX); err != nil {
		f.Close()
		return fmt.Errorf("file lock failed: %w", err)
	}
	defer syscall.Flock(int(f.Fd()), syscall.LOCK_UN)

	// 2. Write payload
	if _, err := f.Write(data); err != nil {
		f.Close()
		return fmt.Errorf("write payload failed: %w", err)
	}

	// 3. Force kernel dirty pages to flush to physical cloud storage (fsync)
	if err := f.Sync(); err != nil {
		f.Close()
		return fmt.Errorf("fsync failed: %w", err)
	}
	f.Close()

	// 4. POSIX atomic rename replaces destination without race conditions
	if err := os.Rename(tmpPath, finalPath); err != nil {
		return fmt.Errorf("atomic rename failed: %w", err)
	}

	return nil
}
```

---

### Node.js / TypeScript Implementation

```typescript
// src/storage/resilientStorage.ts
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export class ResilientStorageManager {
  private readonly mountPath: string;

  constructor(mountPath: string) {
    this.mountPath = path.resolve(mountPath);
  }

  async saveRecordAtomic(recordId: string, payload: Record<string, unknown>): Promise<void> {
    const finalFile = path.join(this.mountPath, `${recordId}.json`);
    const tempFile = path.join(this.mountPath, `.${recordId}.${crypto.randomUUID()}.tmp`);

    const serialized = JSON.stringify(payload, null, 2);

    let fileHandle;
    try {
      // 1. Open temp file
      fileHandle = await fs.open(tempFile, 'w');

      // 2. Write buffer
      await fileHandle.writeFile(serialized, 'utf8');

      // 3. Issue OS sync syscall to guarantee cloud disk persistence
      await fileHandle.sync();
      await fileHandle.close();
      fileHandle = undefined;

      // 4. Atomic directory entry swap
      await fs.rename(tempFile, finalFile);
    } catch (error) {
      if (fileHandle) {
        await fileHandle.close();
      }
      // Clean up orphaned temp file
      await fs.unlink(tempFile).catch(() => {});
      throw new Error(`Atomic write to PVC at [${finalFile}] failed: ${(error as Error).message}`);
    }
  }
}
```

---

### Python Implementation

```python
# storage/resilient_storage.py
import json
import os
import tempfile
from typing import Any, Dict


class ResilientPvcStorage:
    """Production-grade persistent file storage for K8s PVC mounts."""

    def __init__(self, mount_path: str):
        self.mount_path = os.path.abspath(mount_path)
        os.makedirs(self.mount_path, exist_ok=True)

    def write_atomic(self, filename: str, data: Dict[str, Any]) -> str:
        final_path = os.path.join(self.mount_path, filename)
        dir_name = os.path.dirname(final_path)

        # 1. Create secure temp file in the same filesystem (same PVC mount)
        with tempfile.NamedTemporaryFile("w", dir=dir_name, delete=False, encoding="utf-8") as tf:
            temp_name = tf.name
            json.dump(data, tf, indent=2)
            tf.flush()
            # 2. Force hardware/CSI sync
            os.fsync(tf.fileno())

        # 3. Atomic rename guarantees no readers see half-written files
        try:
            os.replace(temp_name, final_path)
            return final_path
        except Exception as ex:
            if os.path.exists(temp_name):
                os.remove(temp_name)
            raise IOError(f"Failed atomic swap to {final_path}: {ex}") from ex
```

---

## 5. Practical Hands-On Verification Laboratory

In this lab, you will inspect your cluster's default `StorageClass`, dynamically allocate a 1Gi `PersistentVolumeClaim`, run a Pod that writes persistent state, destroy the Pod, and verify that a newly provisioned Pod mounts the same volume with 100% data integrity.

### Step 1: Inspect Cluster StorageClasses

Check what dynamic provisioners exist in your cluster:

```bash
kubectl get storageclass
```

*Expected Terminal Output (e.g. on kind / AKS):*
```text
NAME                 PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE      ALLOWVOLUMEEXPANSION   AGE
standard (default)   rancher.io/local-path   Delete          WaitForFirstConsumer   false                  14d
```

---

### Step 2: Create PersistentVolumeClaim (PVC)

Save the manifest as `06-storage-claim.yaml`:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: app-data-pvc
  namespace: default
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
```

Apply and inspect:

```bash
kubectl apply -f 06-storage-claim.yaml
kubectl get pvc app-data-pvc
```

*Expected Terminal Output:*
```text
NAME           STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
app-data-pvc   Pending                                      standard       5s
```

> [!NOTE]
> The status is `Pending` because `volumeBindingMode` is set to `WaitForFirstConsumer`! It is waiting for a Pod to be scheduled before creating the PV.

---

### Step 3: Run Pod to Write Persistent State

Create `06-writer-pod.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: data-writer
  namespace: default
spec:
  containers:
    - name: writer
      image: alpine:latest
      command:
        - "/bin/sh"
        - "-c"
        - |
          echo "Persisted Transaction: TX-90021-SUCCESS" >> /data/transactions.log
          echo "Pod $(hostname) wrote entry at $(date)" >> /data/transactions.log
          sleep 3600
      volumeMounts:
        - name: storage
          mountPath: /data
  volumes:
    - name: storage
      persistentVolumeClaim:
        claimName: app-data-pvc
```

Apply and watch binding:

```bash
kubectl apply -f 06-writer-pod.yaml
kubectl wait --for=condition=Ready pod/data-writer --timeout=60s
kubectl get pvc app-data-pvc
kubectl get pv
```

*Expected Terminal Output:*
```text
pod/data-writer condition met

NAME           STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   AGE
app-data-pvc   Bound    pvc-89b5c328-98e1-456c-bc4a-912a784d14e1   1Gi        RWO            standard       45s

NAME                                       CAPACITY   ACCESS MODES   RECLAIMPOLICY   STATUS   CLAIM                  STORAGECLASS
pvc-89b5c328-98e1-456c-bc4a-912a784d14e1   1Gi        RWO            Delete          Bound    default/app-data-pvc   standard
```

---

### Step 4: Destroy the Pod and Validate Data Survival

Delete the writer Pod:

```bash
kubectl delete pod data-writer
```

Now, create a second reader Pod (`06-reader-pod.yaml`) referencing the identical PVC:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: data-reader
  namespace: default
spec:
  containers:
    - name: reader
      image: alpine:latest
      command:
        - "/bin/sh"
        - "-c"
        - "cat /data/transactions.log && sleep 3600"
      volumeMounts:
        - name: storage
          mountPath: /data
  volumes:
    - name: storage
      persistentVolumeClaim:
        claimName: app-data-pvc
```

Apply and inspect logs:

```bash
kubectl apply -f 06-reader-pod.yaml
kubectl wait --for=condition=Ready pod/data-reader --timeout=30s
kubectl logs data-reader
```

*Expected Output:*
```text
Persisted Transaction: TX-90021-SUCCESS
Pod data-writer wrote entry at Tue Nov 10 06:50:14 UTC 2026
```

The data written by `data-writer` survived the complete destruction of the Pod and was seamlessly read by `data-reader`.

---

## 6. Command Quick-Reference Cheat Sheet

| Command | Action / Objective | Example Scenario |
| :--- | :--- | :--- |
| `kubectl get sc` | List all StorageClasses & identify default | Check cluster storage provisioners |
| `kubectl get pv,pvc` | List physical storage volumes & claims | Debug volume binding issues |
| `kubectl describe pvc <name>` | View dynamic provisioning events | Diagnose `FailedBinding` errors |
| `kubectl describe pv <name>` | Inspect underlying cloud volume ID | Map PV to AWS EBS / Azure Disk ID |
| `kubectl patch pv <name> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'` | Change reclaim policy on live PV | Prevent accidental data loss before deleting claim |
| `kubectl patch pvc <name> -p '{"spec":{"resources":{"requests":{"storage":"20Gi"}}}}'` | Trigger online volume expansion | Resize disk without downtime (if supported) |

---

## 7. Operational Validation Checkpoints

### Scenario 1: `Multi-Attach error for volume` During Rolling Deployment
**Context:** You deploy a rolling update to a stateful database running with `replicas: 1` as a `Deployment`. The new Pod stays in `ContainerCreating` for over 10 minutes. Running `kubectl describe pod` reveals:
`Multi-Attach error for volume "pvc-xyz". Volume is already exclusively attached to one node and can't be attached to another.`

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
`Deployment` controllers use a rolling update strategy (`maxSurge: 25%`), which spins up the replacement Pod *before* terminating the existing Pod. Because the volume access mode is `ReadWriteOnce` (RWO), the cloud hypervisor refuses to attach the disk to the second node while the first node holds the block lock.

**Diagnostic Commands:**
```bash
# Check VolumeAttachment objects:
kubectl get volumeattachments
# Identify node holding lock:
kubectl describe volumeattachment <attachment-id>
```

**Resolution Steps:**
1. Stateful databases must **never** be managed by standard `Deployment` objects with rolling updates. Migrate to a `StatefulSet`.
2. If forced to use a `Deployment`, change the strategy to `type: Recreate`:
   ```yaml
   spec:
     strategy:
       type: Recreate
   ```
   This guarantees Kubernetes terminates the old Pod and detaches the disk before attempting to start the new Pod.
</details>

---

### Scenario 2: Volume Stuck in `Pending` Due to StorageClass Mismatch
**Context:** A developer submits a PVC manifest requesting `storageClassName: fast-nvme`. The PVC remains in `Pending` indefinitely. No error events appear on the PVC.

```
$ kubectl get pvc
NAME           STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
cache-claim    Pending                                      fast-nvme      15m
```

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
The requested `StorageClass` does not exist in the cluster, or its provisioner plugin is not installed. When a non-existent StorageClass is specified, the PVC controller waits indefinitely without throwing a hard validation error.

**Diagnostic Commands:**
```bash
# Check if StorageClass exists:
kubectl get storageclass fast-nvme
# Output: Error from server (NotFound): storageclasses.storage.k8s.io "fast-nvme" not found

# View PVC events:
kubectl describe pvc cache-claim | grep -A 5 Events:
# Output: Warning  ProvisioningFailed  storageclass.storage.k8s.io "fast-nvme" not found
```

**Resolution Steps:**
1. List available StorageClasses (`kubectl get sc`).
2. Update the PVC manifest with a valid StorageClass name or omit the field to use the cluster's default StorageClass.
</details>

---

### Scenario 3: Accidental PVC Deletion with `ReclaimPolicy: Retain`
**Context:** An engineer accidentally runs `kubectl delete pvc prod-db-claim`. The application crashes. The engineer realizes the PV had `persistentVolumeReclaimPolicy: Retain`. The underlying data still exists, but the PV is stuck in status `Released`. How do you re-bind it to a new PVC?

<details>
<summary>View Diagnostic Workflow & Resolution</summary>

**Root Cause:**  
When a PVC bound to a `Retain` PV is deleted, the PV transitions to `Released`, not `Available`. It retains a claim reference pointer (`spec.claimRef`) to the deleted PVC, preventing any new PVC from claiming it.

**Diagnostic Commands:**
```bash
kubectl get pv
# STATUS: Released
```

**Resolution Steps:**
1. Strip the old `claimRef` from the PV spec so Kubernetes marks it `Available` again:
   ```bash
   kubectl patch pv <pv-name> --type json -p '[{"op": "remove", "path": "/spec/claimRef"}]'
   ```
2. Verify the PV status changes from `Released` to `Available`:
   ```bash
   kubectl get pv <pv-name>
   ```
3. Re-create the PVC with the exact same name, capacity, and access mode. It will instantly re-bind to the existing PV with all data intact.
</details>

---

> [!cheatsheet] Kubernetes Storage (PV, PVC, StorageClass) — Master Cheat Sheet
> ### 1. Core Storage Primitives & Policies
> - **`StorageClass`:** Dynamic CSI template; set `volumeBindingMode: WaitForFirstConsumer` for multi-AZ safety.
> - **`reclaimPolicy`:** `Retain` (preserves disk as `Released` on PVC delete) vs `Delete` (destroys underlying disk).
> - **Access Modes:** `RWO` (1 node RW), `RWOP` (1 Pod RW), `RWX` (multi-node RW via EFS/NFS/Filestore), `ROX` (multi-node RO).
>
> ### 2. Troubleshooting & Recovery Commands
> - `kubectl get sc,pv,pvc`: Inspect default StorageClass and binding status.
> - `kubectl get volumeattachments`: Identify which node currently holds an `RWO` block lock.
> - `kubectl patch pv <pv> --type json -p '[{"op":"remove","path":"/spec/claimRef"}]'`: Reclaim a `Released` `Retain` PV.
>
> ### 3. Production Storage Checklist
> - [ ] `WaitForFirstConsumer` enabled on all zone-bound cloud block `StorageClass`es
> - [ ] `reclaimPolicy: Retain` and `allowVolumeExpansion: true` set on production database `StorageClass`es
> - [ ] `RWO` stateful workloads deployed as `StatefulSet` (or `Recreate` if single-Pod `Deployment`)
> - [ ] File writers flush with `fsync()` and atomically swap via `rename()`

---

## Interview questions

> [!interview]
> **Why does `volumeBindingMode: Immediate` cause Pod scheduling failures in multi-AZ clusters, and how does `WaitForFirstConsumer` solve it?**  
> With `Immediate`, the CSI driver provisions a zonal block volume (like AWS EBS) as soon as the PVC is created—potentially in `us-east-1a` while `kube-scheduler` later places the Pod on a node with spare CPU in `us-east-1b`. `WaitForFirstConsumer` delays volume provisioning until the Pod is scheduled, ensuring the disk is created in the exact AZ of the chosen node.

> [!interview]
> **You deploy a PostgreSQL `Deployment` backed by an `RWO` PVC and trigger a rollout. The new Pod hangs in `ContainerCreating` with `Multi-Attach error for volume`. Why?**  
> `Deployment` defaults to `RollingUpdate`, which creates the replacement Pod before terminating the old Pod. Because `ReadWriteOnce` block storage can only attach to one node at a time, the cloud hypervisor blocks the second attachment. Stateful `RWO` workloads should use a `StatefulSet` (or `strategy.type: Recreate`).

> [!interview]
> **Someone accidentally deleted a production PVC whose PV has `reclaimPolicy: Retain`. The PV is now `Released` and a recreated PVC stays `Pending`. How do you recover?**  
> A `Released` PV still holds `spec.claimRef` pointing to the deleted PVC's UID, blocking new claims. Patch the PV to remove `/spec/claimRef` so its status returns to `Available`, then recreate the PVC with matching storage size and access mode to rebind with all data intact.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Storage (PV, PVC & StorageClass) Quiz](/practice/quiz/learn-k8s-06-storage-pv-and-pvc/).

<details>
<summary><strong>1. Why is a PVC stuck in <code>Pending</code> right after creation often completely normal when <code>WaitForFirstConsumer</code> is set?</strong></summary>

Because Kubernetes intentionally waits until a Pod referencing the PVC is scheduled onto a node before provisioning the PV in that node's availability zone.
</details>

<details>
<summary><strong>2. Which access mode allows multiple Pods across different worker nodes to mount and write to the same volume simultaneously?</strong></summary>

`ReadWriteMany` (`RWX`), backed by shared network file systems like EFS, Azure Files, Filestore, or CephFS.
</details>

<details>
<summary><strong>3. What happens to the underlying cloud disk when you delete a PVC bound to a PV with <code>reclaimPolicy: Retain</code>?</strong></summary>

The PV moves to `Released` and the underlying cloud disk and data remain untouched rather than being deleted.
</details>

<details>
<summary><strong>4. Which workload controller should manage stateful databases using <code>RWO</code> storage and <code>volumeClaimTemplates</code>?</strong></summary>

`StatefulSet`.
</details>

<details>
<summary><strong>5. Why should application code issue <code>fsync()</code> and an atomic <code>rename()</code> when writing critical files to a PVC?</strong></summary>

To ensure dirty kernel buffers are flushed to the underlying cloud disk and readers never observe half-written files if the Pod is evicted mid-write.
</details>

<details>
<summary><strong>6. True or False: AWS EBS CSI volumes natively support <code>ReadWriteMany</code> (RWX) across multiple EC2 worker nodes.</strong></summary>

False. EBS is block storage supporting `RWO` and `RWOP`; `RWX` on AWS requires EFS CSI.
</details>

---

## Summary

- **PVCs, StorageClasses, and CSI drivers** abstract cloud block and file storage behind declarative claims.
- **`WaitForFirstConsumer`** aligns zonal disk provisioning with `kube-scheduler` placement to prevent cross-AZ deadlocks.
- **`StatefulSet` + `reclaimPolicy: Retain`** protect `RWO` databases against `Multi-Attach` conflicts and accidental PVC deletion.
- **Resilient disk I/O** pairs `fsync()` with atomic `rename()` so Pod evictions never corrupt persisted files.

---

## 8. Further Reading & Official Documentation

- [Kubernetes Persistent Volumes Official Reference](https://kubernetes.io/docs/concepts/storage/persistent-volumes/)
- [Kubernetes Storage Classes Guide](https://kubernetes.io/docs/concepts/storage/storage-classes/)
- [Container Storage Interface (CSI) Specification](https://kubernetes.io/docs/concepts/storage/volumes/#csi)
- [Managing Stateful Applications with StatefulSets](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/)
- [Kubernetes Volume Snapshots and Restores](https://kubernetes.io/docs/concepts/storage/volume-snapshots/)

---

## Next

Continue to [07 - Helm: The Kubernetes Package Manager](../07-helm-package-manager/README.md) to package, template, parameterize, and version entire stacks of Kubernetes manifests into reusable charts.
