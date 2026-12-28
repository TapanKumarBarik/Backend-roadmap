# Deploying Workloads to AKS

<!-- hero: hld -->
**Track 07: AKS · Lesson 3 of 10** · Prerequisites: Creating an AKS Cluster (`learn/07-aks/01-creating-an-aks-cluster`)

> [!sixty]
> 1. **Kubernetes YAML applies unchanged on AKS, but node ceilings are real.** `Standard_B2s` nodes have hard 2 vCPU / 4 GiB limits minus Azure OS, kubelet, and `kube-system` reservations (`Allocatable < Capacity`).
> 2. **Always declare `resources.requests` and `limits`.** Unrequested pods starve neighbors, while oversized requests stall in `Pending` (`Insufficient cpu` / `Insufficient memory`).
> 3. **AKS ships `metrics-server` and Azure CSI StorageClasses out of the box.** `kubectl top nodes` and default PVCs (`managed-csi` / `azurefile-csi`) work immediately without extra add-on installs.
> 4. **Know the failure signatures:** `Pending` = unscheduled (check `kubectl describe pod` `Events`); `CrashLoopBackOff` = scheduled and exiting; `ImagePullBackOff` = registry auth/tag error.
> 5. **ConfigMap updates don't restart pods using `env` / `envFrom`.** Trigger `kubectl rollout restart deployment/<name>` for env var changes to take effect.

> [!TIP]
> **The Golden Rule of AKS Workload Scheduling:** Always declare explicit `resources.requests` on every container before deploying to a fixed-size AKS node pool—unlike a local `kind` or `minikube` cluster backed by your entire laptop, Azure VM nodes reserve system and kubelet headroom first, causing unrequested or oversized pods to starve neighbors or stall in `Pending`.

## Roadmap

In this lesson you deploy Deployments, `ClusterIP` Services, ConfigMaps, and Secrets onto real multi-node AKS VMs, inspect built-in `metrics-server` and Azure CSI StorageClasses, and diagnose `Pending` pods caused by node `Allocatable` limits.

After this lecture you will be able to:
- Deploy multi-replica workloads across real Azure VM nodes and verify placement with `kubectl get pods -o wide`.
- Calculate available node headroom (`Allocatable` vs `Capacity`) accounting for `kube-system` reservations.
- Use AKS's preinstalled `metrics-server` (`kubectl top`) and default Azure Disk / Azure Files `StorageClass` provisioners.
- Diagnose `Pending`, `CrashLoopBackOff`, `ImagePullBackOff`, and `OOMKilled` states using `kubectl describe pod` and `kubectl get events`.

> [!key]
> Check `kubectl describe node` `Allocatable` headroom before sizing pods, set explicit `resources.requests`, and use `kubectl describe pod` `Events` to distinguish `Pending` from `CrashLoopBackOff`.

<!-- play: learn-container-scale-lab -->

---

## Why This Matters

You already know Deployments, Services, and ConfigMaps/Secrets from local Kubernetes. The API objects do not change on AKS — but the environment around them does: real DNS, real cloud load balancers, real resource limits tied to real VM sizes, and real cost if you oversize something. This module confirms your existing Kubernetes muscle memory transfers cleanly to Azure and teaches the handful of operational realities that are genuinely different on a managed cloud cluster.

---

## 1. Architectural Mental Model: Kubernetes API Continuity vs. Azure VM Node Ceilings

A Deployment manifest applied to AKS hits the exact same Kubernetes API server semantics you used locally, but the scheduler evaluates your pod requests against the **Allocatable** slice of each physical Azure VM after Azure system reservations and `kube-system` add-ons take their share:

**Part 1: Manifest Submission & Scheduler Evaluation**

```mermaid
flowchart TD
    Dev["Developer Workstation<br/>(YAML + kubectl apply)"]
    API["AKS API Server"]
    Sched["kube-scheduler<br/>(Requests vs Node Allocatable)"]
    Fit["Fits within Allocatable<br/>-> Scheduled to Node 1 & 2"]
    Big["Oversized Pod (4000m CPU)<br/>-> Pending: Insufficient cpu"]

    Dev -->|HTTPS| API
    API --> Sched
    Sched -->|250m CPU, 256Mi RAM| Fit
    Sched -->|0/2 nodes available| Big
```

**Part 2: Node Allocatable Headroom & Default Storage**

```mermaid
flowchart TD
    N1["Node 1: Standard_B2s<br/>(2000m / 4096Mi)"]
    Res1["System Reserve +<br/>CoreDNS, metrics-server"]
    Pod1["demo-app Replica 1<br/>(250m CPU, 256Mi RAM)"]

    N2["Node 2: Standard_B2s<br/>(2000m / 4096Mi)"]
    Res2["System Reserve +<br/>kube-proxy"]
    Pod2["demo-app Replica 2 (250m/256Mi)<br/>+ Azure Disk & Files CSI Default"]

    N1 --> Res1 --> Pod1
    N2 --> Res2 --> Pod2
```

> [!model]
> Think of an AKS `Standard_B2s` node like **a delivery truck whose cargo bay is partially reserved for the driver's gear (`kube-system` + OS)**: even though the truck's gross rating is `2 vCPU / 4 GiB`, only the remaining `Allocatable` space is available for your pods' `resources.requests`.

> [!pitfall]
> **Assuming a Deployment that ran in `kind` needs no `resources.requests` on AKS.** Without requests, pods can overcommit a small `Standard_B2s` node until `OOMKilled`, whereas requesting more than a single node's `Allocatable` slice leaves pods stuck in `Pending`.

### Core Concepts

#### Same API, Different Substrate
A Deployment YAML you wrote for `kind` or `minikube` will `kubectl apply` unchanged against AKS — the Kubernetes API is the Kubernetes API. What changes is what sits underneath: `kubectl get pods -o wide` on AKS shows pods scheduled onto real Azure VM nodes with real (limited) CPU and memory, not a laptop's whole resource pool shared across a simulated multi-node setup.

#### Resource Requests and Limits Matter More Here
On a local cluster, a Pod with no resource requests uses whatever your laptop has free. On a small 2-node AKS cluster of `Standard_B2s` VMs (2 vCPU, 4 GiB RAM per node), each node has a hard, small CPU/memory ceiling—and a noticeable slice is already reserved by AKS kubelet/OS overhead (`Node Allocatable < Node Capacity`) plus system add-ons in `kube-system` (`CoreDNS`, `metrics-server`, `konnectivity-agent`, `azure-cns`/`kube-proxy`). Pods without requests can starve each other or, worse, get stuck `Pending` because nothing fits. This is the most common new failure mode you will meet in this module.

#### Default StorageClass Out of the Box
AKS ships a default `StorageClass` backed by **Azure Disks** (`managed-csi` / `default`) and another backed by **Azure Files** (`azurefile-csi`) out of the box. Running `kubectl get storageclass` shows them immediately, unlike a bare-bones `kind` cluster where you often had to install a provisioner yourself. Any `PersistentVolumeClaim` (PVC) omitting `storageClassName` binds automatically to whichever class AKS marks `(default)`.

#### Namespaces Work Identically
`kubectl create namespace`, per-namespace ConfigMaps/Secrets, and `kubectl config set-context --current --namespace=...` behave identically to local Kubernetes.

#### What AKS Manages vs. What You Own Here
- **Azure Manages:** Node VM provisioning, the container runtime (`containerd`), kubelet health-reporting to the control plane, preinstalled `metrics-server`, and Azure CSI storage drivers.
- **You Own:** Declaring accurate `resources.requests` and `resources.limits` for your workloads, sizing replica counts relative to node `Allocatable` capacity, managing ConfigMap/Secret contents, and reading `kubectl describe` events when pods fail to schedule—none of that is automated away by AKS.

---

## 2. Taxonomic Comparison & Command Reference

### Local Kubernetes vs. 2-Node AKS (`Standard_B2s`) Substrate

| Dimension | Local Cluster (`kind` / `minikube`) | AKS (`2x Standard_B2s` Node Pool) | Operational Impact |
| :--- | :--- | :--- | :--- |
| **Compute Ceiling** | Shared host laptop CPU/RAM | Hard 2 vCPU / 4 GiB cap per VM minus reservations | Requests above ~1.8 vCPU or ~2.8 GiB fail to fit on one node |
| **System Reservations** | Minimal container overhead | Azure OS + kubelet + eviction thresholds + `kube-system` | Always inspect `kubectl describe node` `Allocatable` before sizing |
| **Storage Provisioning** | Usually manual or host-path local provisioner | Built-in Azure Disk CSI (`default`) & Azure Files CSI | PVCs bind automatically to managed Azure disks |
| **Metrics (`kubectl top`)** | Often requires installing `metrics-server` manually | `metrics-server` preinstalled and managed by AKS | `kubectl top nodes` and `kubectl top pods` work immediately |
| **Multi-Node Spread** | Typically single node or simulated containers | Two real VMs across fault/update domains | `kubectl get pods -o wide` shows real cross-node placement |
| **Wrong Context Risk** | Mutates disposable local container | Mutates real billable Azure infrastructure | Always verify `kubectl config current-context` first |

### Pod Failure State Diagnostic Matrix

| Observed Status | Scheduler Decision | Container Started? | Primary Cause | First Diagnostic Command |
| :--- | :--- | :--- | :--- | :--- |
| **`Pending`** | Not placed on any node | No | `Insufficient cpu`, `Insufficient memory`, taint/affinity mismatch | `kubectl describe pod <name>` (inspect `Events`) |
| **`CrashLoopBackOff`** | Scheduled to a node | Yes (exited repeatedly) | App bug, missing ConfigMap/Secret env var, failed startup probe | `kubectl logs <name> --previous` and `kubectl describe pod <name>` |
| **`ImagePullBackOff`** | Scheduled to a node | No (image pull failed) | Missing ACR `AcrPull` auth or typo in image/tag (Module 03) | `kubectl describe pod <name>` (look for `401` vs `not found`) |
| **`OOMKilled` (Exit 137)** | Scheduled to a node | Yes (killed by kernel) | Container memory usage exceeded `resources.limits.memory` or node RAM | `kubectl describe pod <name>` (check `Last State: Terminated`) |

### AKS Default StorageClass Options

| StorageClass Name | CSI Provisioner | Access Modes | Backing Azure Resource | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| `default` / `managed-csi` | `disk.csi.azure.com` | `ReadWriteOnce` (`RWO`) | Azure Standard SSD Managed Disk | Single-pod databases, state stores |
| `managed-csi-premium` | `disk.csi.azure.com` | `ReadWriteOnce` (`RWO`) | Azure Premium SSD Managed Disk | Latency-sensitive stateful workloads |
| `azurefile-csi` | `file.csi.azure.com` | `ReadWriteMany` (`RWX`) | Azure Files SMB Share | Shared media/config across multiple pods |

### Command Reference & Flag Breakdown

| Command | What it does | Example |
| :--- | :--- | :--- |
| `kubectl create namespace` | Creates a namespace | `kubectl create namespace demo` |
| `kubectl config set-context --current --namespace` | Sets the default namespace for your current context | `kubectl config set-context --current --namespace=demo` |
| `kubectl apply -f` | Creates/updates objects from a manifest | `kubectl apply -f deployment.yaml` |
| `kubectl get pods -o wide` | Lists pods with node/IP columns | `kubectl get pods -o wide` |
| `kubectl describe pod` | Shows detailed status/events for a pod | `kubectl describe pod <name>` |
| `kubectl get events --sort-by=.lastTimestamp` | Shows recent cluster events, oldest first | `kubectl get events --sort-by=.lastTimestamp` |
| `kubectl top nodes` | Shows current CPU/memory usage per node (requires metrics-server, included by default in AKS) | `kubectl top nodes` |
| `kubectl top pods` | Shows current CPU/memory usage per pod | `kubectl top pods` |
| `kubectl get storageclass` | Lists available storage classes | `kubectl get storageclass` |
| `kubectl create configmap` | Creates a ConfigMap from literals or files | `kubectl create configmap app-config --from-literal=ENV=demo` |
| `kubectl create secret generic` | Creates a Secret | `kubectl create secret generic app-secret --from-literal=API_KEY=xyz` |
| `kubectl rollout status` | Watches a Deployment rollout to completion | `kubectl rollout status deployment/demo-app` |
| `kubectl logs` | Shows container logs | `kubectl logs <pod-name>` |

#### Key Diagnostic Flags
- **`-o wide`**: Reveals the `NODE` and pod `IP` columns so you can prove multi-node spread across `Standard_B2s` VMs.
- **`--sort-by=.lastTimestamp`**: Orders cluster events chronologically so scheduling failures surface immediately at the bottom.
- **`--minify`**: In `kubectl config view --minify`, prints only the currently active context and namespace, preventing silent context/namespace confusion.
- **`--rm -it --restart=Never`**: Spins up an ephemeral debugging pod (such as `curlimages/curl`), attaches your terminal, and cleans up the pod automatically on exit.

---

## 3. Production War Story Post-Mortem: Unbounded Worker Pods Starving CoreDNS on a Small Pool

- **Severity:** SEV-2 (Partial Service Degradation & DNS Lookup Timeouts)
- **Detection Time:** 11 minutes after deployment rollout
- **Resolution Time:** 24 minutes
- **Impact:** 35% of internal service-to-service HTTP calls timed out with `i/o timeout` / DNS errors; newly scaled API replicas remained stuck `Pending`.

### What Happened

An engineering team ported a Go API and a background PDF-rendering worker from local `kind` testing onto a staging AKS cluster running two `Standard_B2s` nodes. Because their local manifests worked fine without `resources.requests` or `resources.limits`, the team deployed both workloads with empty `resources` blocks. The scheduler saw `0m` requested CPU/memory on every pod and packed 4 worker pods plus `CoreDNS` onto Node 1. When a batch spike hit, the worker containers consumed all available RAM on Node 1, triggering Linux cgroup OOM kills and CPU throttling that disrupted `CoreDNS`. Kubernetes attempted to reschedule evicted pods onto Node 2, but existing pods already claimed Node 2's memory—stalling replacements in `Pending`.

**Step 1: Zero Resource Requests & Node 1 OOM**

```mermaid
sequenceDiagram
    participant Dev as CI Pipeline
    participant API as AKS API & Sched
    participant N1 as Node 1 (B2s)

    Dev->>API: Apply Deployment (no requests)
    API->>N1: Bin-pack 4 workers (0m/0Mi assumed)
    Note over N1: Batch job spikes RAM > 3 GiB
    N1->>N1: OOM killer evicts CoreDNS & workers
    N1-->>API: Report Evicted + MemoryPressure
```

**Step 2: Failed Rescheduling on Node 2**

```mermaid
sequenceDiagram
    participant API as AKS API & Sched
    participant N1 as Node 1 (B2s)
    participant N2 as Node 2 (B2s)

    N1-->>API: Evicted pods need rescheduling
    API->>N2: Check Node 2 Allocatable headroom
    Note over N2: Existing pods claim remaining RAM
    N2-->>API: Reject: Insufficient memory (Pending)
```

### Root Cause Analysis
1. **Zero Resource Requests Blinded `kube-scheduler`:** Without `resources.requests`, the scheduler bin-packed pods onto Node 1 without accounting for actual memory footprint.
2. **No Memory Limits Allowed Unbounded Growth:** A single worker burst consumed host memory needed by `kube-system` critical pods (`CoreDNS`), causing cluster-wide DNS resolution jitter.
3. **No `LimitRange` Guardrail in the Namespace:** Nothing prevented unannotated manifests from bypassing capacity accounting.

### The Fix & Architectural Hardening
1. Added explicit `requests` (`cpu: "250m"`, `memory: "256Mi"`) and `limits` (`cpu: "500m"`, `memory: "512Mi"`) to every container spec.
2. Applied a namespace `LimitRange` so any container deployed without explicit `resources` automatically inherits safe defaults (`100m`/`128Mi` request, `500m`/`512Mi` limit).
3. Verified post-rollout node headroom with `kubectl top nodes` and `kubectl describe nodes` to maintain at least 25% unallocated buffer on small VM pools.

---

## 4. Multi-Language Production Implementation

Production platform tools verify node `Allocatable` headroom and diagnose `Pending` vs. `CrashLoopBackOff` states programmatically before or during rollouts.

````carousel
### Go (`k8s.io/client-go`): Pre-Flight Capacity & Pending Pod Auditor

```go
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/tools/clientcmd"
)

type CapacityReport struct {
	NodeName       string
	AllocCPUm      int64
	RequestedCPUm  int64
	AllocMemMi     int64
	RequestedMemMi int64
	FitReplicas    int64
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	kubeconfig := filepath.Join(os.Getenv("HOME"), ".kube", "config")
	if kc := os.Getenv("KUBECONFIG"); kc != "" {
		kubeconfig = kc
	}
	cfg, err := clientcmd.BuildConfigFromFlags("", kubeconfig)
	if err != nil {
		log.Fatalf("load kubeconfig: %v", err)
	}
	clientset, err := kubernetes.NewForConfig(cfg)
	if err != nil {
		log.Fatalf("create clientset: %v", err)
	}

	const podReqCPUm = int64(250)
	const podReqMemMi = int64(256)

	nodes, err := clientset.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
	if err != nil {
		log.Fatalf("list nodes: %v", err)
	}
	pods, err := clientset.CoreV1().Pods("").List(ctx, metav1.ListOptions{})
	if err != nil {
		log.Fatalf("list pods: %v", err)
	}

	reqCPUByNode := make(map[string]int64)
	reqMemByNode := make(map[string]int64)
	for _, p := range pods.Items {
		if p.Spec.NodeName == "" || p.Status.Phase == corev1.PodSucceeded || p.Status.Phase == corev1.PodFailed {
			continue
		}
		for _, c := range p.Spec.Containers {
			reqCPUByNode[p.Spec.NodeName] += c.Resources.Requests.Cpu().MilliValue()
			reqMemByNode[p.Spec.NodeName] += c.Resources.Requests.Memory().Value() / (1024 * 1024)
		}
	}

	var totalSlots int64
	for _, n := range nodes.Items {
		allocCPU := n.Status.Allocatable.Cpu().MilliValue()
		allocMem := n.Status.Allocatable.Memory().Value() / (1024 * 1024)
		freeCPU := allocCPU - reqCPUByNode[n.Name]
		freeMem := allocMem - reqMemByNode[n.Name]

		slotsCPU := max(0, freeCPU/podReqCPUm)
		slotsMem := max(0, freeMem/podReqMemMi)
		slots := min(slotsCPU, slotsMem)
		totalSlots += slots

		fmt.Printf("Node=%s Alloc=%dm/%dMi Free=%dm/%dMi FitReplicas(250m/256Mi)=%d\n",
			n.Name, allocCPU, allocMem, freeCPU, freeMem, slots)
	}
	fmt.Printf("Cluster total schedulable replicas (250m/256Mi): %d\n", totalSlots)

	for _, p := range pods.Items {
		if p.Status.Phase == corev1.PodPending {
			for _, cond := range p.Status.Conditions {
				if cond.Type == corev1.PodScheduled && cond.Status == corev1.ConditionFalse {
					fmt.Printf("PENDING ns=%s pod=%s reason=%s msg=%s\n",
						p.Namespace, p.Name, cond.Reason, cond.Message)
				}
			}
		}
	}
}
```
<!-- slide -->
### TypeScript (`@kubernetes/client-node`): Rollout Spread & Request Enforcer

```typescript
import * as k8s from "@kubernetes/client-node";

interface WorkloadAudit {
  podName: string;
  nodeName: string;
  phase: string;
  hasRequests: boolean;
}

async function auditDeploymentWorkload(namespace: string, appLabel: string): Promise<void> {
  const kc = new k8s.KubeConfig();
  kc.loadFromDefault();

  const currentContext = kc.getCurrentContext();
  console.log(`Active kubeconfig context: ${currentContext}`);

  const coreApi = kc.makeApiClient(k8s.CoreV1Api);
  const res = await coreApi.listNamespacedPod({
    namespace,
    labelSelector: `app=${appLabel}`,
  });

  const nodesUsed = new Set<string>();
  const findings: WorkloadAudit[] = [];

  for (const pod of res.items) {
    const containers = pod.spec?.containers ?? [];
    const hasRequests = containers.every(
      (c) => Boolean(c.resources?.requests?.cpu) && Boolean(c.resources?.requests?.memory)
    );
    const nodeName = pod.spec?.nodeName ?? "<unscheduled>";
    if (pod.spec?.nodeName) {
      nodesUsed.add(pod.spec.nodeName);
    }

    findings.push({
      podName: pod.metadata?.name ?? "unknown",
      nodeName,
      phase: pod.status?.phase ?? "Unknown",
      hasRequests,
    });
  }

  console.table(findings);

  const missingReqs = findings.filter((f) => !f.hasRequests);
  if (missingReqs.length > 0) {
    throw new Error(
      `Found ${missingReqs.length} pod(s) missing explicit CPU/memory requests—unsafe for AKS node pools.`
    );
  }

  console.log(`Workload spread across ${nodesUsed.size} distinct AKS node(s): ${[...nodesUsed].join(", ")}`);
}

auditDeploymentWorkload("demo", "demo-app").catch((err) => {
  console.error("Audit failed:", err.message);
  process.exit(1);
});
```
<!-- slide -->
### Python (`kubernetes`): Pending vs. CrashLoopBackOff Failure Classifier

```python
from kubernetes import client, config
from kubernetes.client.exceptions import ApiException
import sys


def classify_namespace_pods(namespace: str) -> int:
    config.load_kube_config()
    _, active_ctx = config.list_kube_config_contexts()
    print(f"Context: {active_ctx['name']} | Namespace: {namespace}")

    v1 = client.CoreV1Api()
    try:
        pods = v1.list_namespaced_pod(namespace=namespace).items
        events = v1.list_namespaced_event(namespace=namespace).items
    except ApiException as exc:
        print(f"Kubernetes API error: {exc.status} {exc.reason}", file=sys.stderr)
        return 2

    issues = 0
    for pod in pods:
        name = pod.metadata.name
        phase = pod.status.phase

        if phase == "Pending":
            issues += 1
            sched_msgs = [
                e.message for e in events
                if e.involved_object.name == name and e.reason == "FailedScheduling"
            ]
            detail = sched_msgs[-1] if sched_msgs else "Awaiting scheduler placement"
            print(f"[PENDING] {name}: {detail}")
            continue

        for cs in (pod.status.container_statuses or []):
            waiting = cs.state.waiting if cs.state else None
            if waiting and waiting.reason in ("CrashLoopBackOff", "ImagePullBackOff", "ErrImagePull"):
                issues += 1
                print(f"[{waiting.reason}] {name}/{cs.name}: {waiting.message}")

    if issues == 0:
        print(f"All {len(pods)} pod(s) healthy and scheduled.")
    return 1 if issues > 0 else 0


if __name__ == "__main__":
    sys.exit(classify_namespace_pods("demo"))
```
<!-- slide -->
### C# (`KubernetesClient`): Default StorageClass & Allocatable Slot Checker

```csharp
using System;
using System.Linq;
using System.Threading.Tasks;
using k8s;

public static class AksWorkloadPreflight
{
    public static async Task Main(string[] args)
    {
        var kubeConfig = KubernetesClientConfiguration.BuildDefaultConfig();
        using var client = new Kubernetes(kubeConfig);

        var storageClasses = await client.StorageV1.ListStorageClassAsync();
        var defaultSc = storageClasses.Items.FirstOrDefault(sc =>
            sc.Metadata.Annotations != null &&
            sc.Metadata.Annotations.TryGetValue("storageclass.kubernetes.io/is-default-class", out var val) &&
            val == "true");

        Console.WriteLine(defaultSc is null
            ? "WARNING: No default StorageClass detected."
            : $"Default StorageClass: {defaultSc.Metadata.Name} (Provisioner: {defaultSc.Provisioner})");

        var nodes = await client.CoreV1.ListNodeAsync();
        foreach (var node in nodes.Items)
        {
            var allocCpu = node.Status.Allocatable["cpu"].ToDecimal();
            var allocMemGi = node.Status.Allocatable["memory"].ToDouble() / (1024.0 * 1024.0 * 1024.0);
            var ready = node.Status.Conditions.FirstOrDefault(c => c.Type == "Ready")?.Status;
            Console.WriteLine($"Node {node.Metadata.Name} | Ready={ready} | Allocatable={allocCpu:F2} vCPU, {allocMemGi:F2} GiB");
        }
    }
}
```
````

---

## 5. Practical Hands-On Verification CLI Workflows

All eight guided steps below verify your workload mechanics on real AKS nodes, followed by the independent capacity challenge.

### Step 1: Confirm Your Cluster Context and Create a Working Namespace

```bash
kubectl config current-context
kubectl create namespace demo
kubectl config set-context --current --namespace=demo
kubectl config view --minify | grep namespace
```

**Expected Output:**
```text
aks-learn
namespace/demo created
Context "aks-learn" modified.
    namespace: demo
```

### Step 2: Deploy a 2-Replica Workload and Verify Multi-Node Placement

Save the following manifest as `deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-app
spec:
  replicas: 2
  selector:
    matchLabels:
      app: demo-app
  template:
    metadata:
      labels:
        app: demo-app
    spec:
      containers:
        - name: web
          image: nginx:1.27-alpine
          ports:
            - containerPort: 80
          resources:
            requests:
              cpu: "250m"
              memory: "128Mi"
            limits:
              cpu: "500m"
              memory: "256Mi"
```

Apply and inspect node spread:

```bash
kubectl apply -f deployment.yaml
kubectl rollout status deployment/demo-app
kubectl get deployment
kubectl get pods -o wide
```

**Expected Output:**
```text
deployment.apps/demo-app created
deployment "demo-app" successfully rolled out
NAME       READY   UP-TO-DATE   AVAILABLE   AGE
demo-app   2/2     2            2           18s
NAME                        READY   STATUS    RESTARTS   AGE   IP           NODE                                NOMINATED NODE   READINESS GATES
demo-app-7c9d6f4b8c-2xk9p   1/1     Running   0          18s   10.244.0.14  aks-nodepool1-12345678-vmss000000   <none>           <none>
demo-app-7c9d6f4b8c-9mz4q   1/1     Running   0          18s   10.244.1.19  aks-nodepool1-12345678-vmss000001   <none>           <none>
```

> Confirm that the `NODE` column shows pods can land on different VMs (`vmss000000` and `vmss000001`), unlike a single-node local setup.

### Step 3: Expose with a `ClusterIP` Service (Not `LoadBalancer` Yet)

Save `service.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: demo-svc
spec:
  type: ClusterIP
  selector:
    app: demo-app
  ports:
    - port: 80
      targetPort: 80
```

Apply and test internal cluster DNS from a disposable `curl` pod:

```bash
kubectl apply -f service.yaml
kubectl run tmp-curl --rm -it --image=curlimages/curl --restart=Never -- \
  curl -s http://demo-svc.demo.svc.cluster.local | head -n 6
```

**Expected Output:**
```text
service/demo-svc created
<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
...
pod "tmp-curl" deleted
```

### Step 4: Wire a ConfigMap and Secret into the Deployment

```bash
kubectl create configmap app-config --from-literal=ENV=demo
kubectl create secret generic app-secret --from-literal=API_KEY=xyz
```

Add `envFrom` (or `env` references) to `deployment.yaml` under `containers[0]`:

```yaml
          env:
            - name: APP_ENV
              valueFrom:
                configMapKeyRef:
                  name: app-config
                  key: ENV
            - name: API_KEY
              valueFrom:
                secretKeyRef:
                  name: app-secret
                  key: API_KEY
```

Re-apply and confirm environment injection inside a running pod:

```bash
kubectl apply -f deployment.yaml
kubectl rollout status deployment/demo-app
POD_NAME=$(kubectl get pods -l app=demo-app -o jsonpath="{.items[0].metadata.name}")
kubectl exec -it "$POD_NAME" -- env | grep -E "APP_ENV|API_KEY"
```

**Expected Output:**
```text
APP_ENV=demo
API_KEY=xyz
```

### Step 5: Verify AKS Built-in Default StorageClass

```bash
kubectl get storageclass
```

**Expected Output:**
```text
NAME                PROVISIONER             RECLAIMPOLICY   VOLUMEBINDINGMODE      ALLOWVOLUMEEXPANSION   AGE
azurefile-csi       file.csi.azure.com      Delete          Immediate              true                   42m
default (default)   disk.csi.azure.com      Delete          WaitForFirstConsumer   true                   42m
managed-csi         disk.csi.azure.com      Delete          WaitForFirstConsumer   true                   42m
```

> Confirm `(default)` appears next to `default` / `managed-csi` with `disk.csi.azure.com`—no manual CSI installation needed.

### Step 6: Inspect Real Node/Pod Resource Usage & `kube-system` Overhead

```bash
kubectl top nodes
kubectl top pods
kubectl get pods -n kube-system
```

**Expected Output:**
```text
NAME                                CPU(cores)   CPU%   MEMORY(bytes)   MEMORY%
aks-nodepool1-12345678-vmss000000   118m         6%     1142Mi          39%
aks-nodepool1-12345678-vmss000001   104m         5%     1098Mi          38%
```

Notice how `kube-system` pods (`coredns`, `metrics-server`, `konnectivity-agent`, `kube-proxy`) already claim roughly 1 GiB of RAM per `Standard_B2s` node before your application runs.

### Step 7: Diagnose and Fix Pods Stuck `Pending` from Insufficient Resources

Edit `deployment.yaml` to deliberately request `cpu: "4"` per replica (double the capacity of an entire `Standard_B2s` VM):

```bash
kubectl patch deployment demo-app --type='json' \
  -p='[{"op":"replace","path":"/spec/template/spec/containers/0/resources/requests/cpu","value":"4"},{"op":"replace","path":"/spec/template/spec/containers/0/resources/limits/cpu","value":"4"}]'
kubectl get pods
```

Inspect the new `Pending` pod and cluster events:

```bash
PENDING_POD=$(kubectl get pods --field-selector=status.phase=Pending -o jsonpath="{.items[0].metadata.name}")
kubectl describe pod "$PENDING_POD"
kubectl get events --sort-by=.lastTimestamp | tail -n 5
```

**Expected Output:**
```text
Events:
  Type     Reason            Age   From               Message
  ----     ------            ----  ----               -------
  Warning  FailedScheduling  22s   default-scheduler  0/2 nodes are available: 2 Insufficient cpu. preemption: 0/2 nodes are available: 2 No preemption victims found for incoming pod.
```

Restore a realistic request (`"250m"`) by re-applying `deployment.yaml` and confirm recovery:

```bash
kubectl apply -f deployment.yaml
kubectl rollout status deployment/demo-app
kubectl get pods
```

### Step 8: Clean Up Resources (and Optionally Stop/Delete the Cluster)

```bash
kubectl delete namespace demo
```

This deletes every resource inside `demo` without touching the AKS cluster nodes (which keep billing while running). If you are finished for the day, stop or delete the cluster as covered in Module 01:

```bash
az aks stop --resource-group rg-aks-learn --name aks-learn
# Or tear down permanently:
# az group delete --name rg-aks-learn --yes --no-wait
```

---

### Independent Challenge

No commands given here — figure it out yourself using what you know from this module and earlier ones.

**Task:** Given a fixed two-node `Standard_B2s` cluster (from Module 01 — conceptually building on that module's node sizing), figure out empirically how many replicas of a modest workload it can actually run before the scheduler runs out of room, and prove the failure is a resource problem rather than anything else. Pick any simple image, give each replica a deliberate, realistic CPU/memory request, and scale the replica count up until new pods stop being placed. Confirm from the pods' own status why the last ones won't schedule, then bring the workload back down to a count that fully fits. Do all of this in a throwaway namespace and delete that namespace when you're done, and decide whether the cluster itself should keep running afterward — the nodes bill whether or not anything is scheduled on them.

<details>
<summary>Stuck? One hint</summary>

The scheduler compares each pod's `resources.requests` against each node's allocatable capacity; when a pod can't fit, `kubectl describe pod` on the stuck pod spells out the reason in its Events, using a phrase like "Insufficient cpu."

</details>

---

## 6. Common Mistakes & Troubleshooting

- **No resource requests/limits on a small cluster.** Locally this was often harmless; on a 2-node `Standard_B2s` AKS cluster it is the single most common cause of surprising scheduling behavior. Set requests deliberately.
- **Assuming `kubectl top` "just works" like on a local cluster without checking.** It does on AKS (`metrics-server` ships by default), but if you ever see it fail, that is a real signal something about the cluster add-ons is broken, not just "expected on this platform."
- **Forgetting which namespace you are in.** `kubectl config set-context --current --namespace=demo` persists in your kubeconfig — if objects seem to have vanished, run `kubectl config view --minify | grep namespace` or add `--all-namespaces` to your `get` command before assuming something is broken.
- **Confusing `Pending` (cannot schedule) with `CrashLoopBackOff` (scheduled but the container keeps failing) or `ImagePullBackOff` (scheduled but the image cannot be pulled — covered in Module 03).** `kubectl describe pod` always tells you which one you are looking at in the `Events` section; read it before guessing.
- **Cost pitfall: leaving a Deployment scaled up "to test scheduling."** Deployment replica count does not add nodes and is not separately billed beyond the node VMs you already have running, but combined with the next module's `LoadBalancer` Services, forgotten test Services can quietly rack up their own IP/LB charges — clean up namespaces you are done with instead of leaving them "for later."

---

## 7. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: A 4-replica API Deployment shows 2 Running and 2 Pending on your 2-node Standard_B2s cluster—how do you determine whether CPU or Memory blocked placement?</strong></summary>

Run `kubectl describe pod <pending-pod-name>` and read the `Events` table at the bottom. Look for `FailedScheduling` messages such as `0/2 nodes are available: 1 Insufficient cpu, 1 Insufficient memory`. Cross-reference with `kubectl describe nodes` (`Allocated resources` vs `Allocatable`) to see which specific dimension hit zero remaining headroom.

</details>

<details>
<summary><strong>Checkpoint 2: After updating a ConfigMap key, why didn't an existing running pod see the new environment variable, and what verifies it once fixed?</strong></summary>

Environment variables injected via `env` (`configMapKeyRef`) or `envFrom` are only read at container startup—updating a ConfigMap does not restart pods automatically. Trigger a rolling restart via `kubectl rollout restart deployment/<name>` (or change a pod template annotation), wait for `kubectl rollout status`, and confirm with `kubectl exec <new-pod> -- env | grep <KEY>`.

</details>

<details>
<summary><strong>Checkpoint 3: A teammate deleted their Deployment and checked <code>kubectl get pods</code> in <code>default</code>, seeing nothing—yet <code>kubectl top nodes</code> still shows 70% memory consumption. Where should they look?</strong></summary>

Check all namespaces with `kubectl get pods --all-namespaces` and verify their active kubeconfig namespace using `kubectl config view --minify | grep namespace`. Workloads running in a previously switched namespace (e.g. `demo`) remain active even when your context points elsewhere.

</details>

---

> [!cheatsheet] Deploying Workloads to AKS — Master Cheat Sheet
> ### 1. Namespaces, Workloads & Built-ins
> - `kubectl create namespace demo && kubectl config set-context --current --namespace=demo`: Scope work to a clean namespace.
> - `kubectl get pods -o wide`: Verify cross-node VM placement.
> - `kubectl top nodes && kubectl top pods`: Read live CPU/RAM via preinstalled `metrics-server`.
> - `kubectl get storageclass`: Inspect built-in `managed-csi` (Disk) and `azurefile-csi` (Files).
>
> ### 2. Troubleshooting Commands
> - `kubectl describe pod <name>`: Inspect `Events` (`FailedScheduling`, `OOMKilled`, `BackOff`).
> - `kubectl get events --sort-by=.lastTimestamp`: View chronological cluster events.
> - `kubectl rollout restart deployment/<name>`: Reload ConfigMap/Secret env vars into running pods.
>
> ### 3. Workload Deployment Checklist
> - [ ] Active context and namespace verified (`kubectl config view --minify`)
> - [ ] Explicit `resources.requests` and `limits` set within node `Allocatable` headroom
> - [ ] `ClusterIP` used for internal services (save `LoadBalancer` for Module 04)
> - [ ] Throwaway namespaces deleted (`kubectl delete ns demo`) when finished

---

## Interview questions

> [!interview]
> **Why can a Deployment YAML that ran fine on `kind` get stuck in `Pending` on a 2-node `Standard_B2s` AKS cluster?**  
> On AKS, each `Standard_B2s` node has a hard 2 vCPU / 4 GiB ceiling minus OS, kubelet, and `kube-system` reservations (`CoreDNS`, `metrics-server`, `konnectivity-agent`). If a pod's `resources.requests` exceeds any node's remaining `Allocatable` capacity, `kube-scheduler` leaves it `Pending` with `FailedScheduling: Insufficient cpu` or `Insufficient memory`.

> [!interview]
> **How do you distinguish `Pending`, `CrashLoopBackOff`, and `ImagePullBackOff` during an AKS incident?**  
> `Pending` means the pod was never scheduled to a node (resource or constraint issue). `ImagePullBackOff` means it was scheduled, but `containerd` couldn't pull the image (missing ACR permissions or bad tag). `CrashLoopBackOff` means it was scheduled and started, but the container process keeps exiting. `kubectl describe pod` `Events` pinpoints which one occurred.

> [!interview]
> **You update a key in a `ConfigMap` mounted as environment variables, but running pods still see the old value. Why?**  
> Kubernetes only injects `env` (`configMapKeyRef`) and `envFrom` variables at container startup. You must trigger a rolling restart (`kubectl rollout restart deployment/<name>`) so new pods read the updated ConfigMap.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Deploying Workloads to AKS Quiz](/practice/quiz/learn-aks-02-deploying-workloads/).

<details>
<summary><strong>1. Why can a Deployment manifest that worked on <code>kind</code> fail to schedule on a small AKS cluster without YAML changes?</strong></summary>

Because pods now compete for hard Azure VM node ceilings (`Standard_B2s`) minus `kube-system` and kubelet reservations (`Allocatable < Capacity`).
</details>

<details>
<summary><strong>2. Which command shows live CPU and memory usage per node, and what component powers it on AKS?</strong></summary>

`kubectl top nodes` (and `kubectl top pods`), powered by `metrics-server` which ships preinstalled on AKS.
</details>

<details>
<summary><strong>3. What storage capability does AKS ship out of the box that bare <code>kind</code> typically lacks?</strong></summary>

Default Azure CSI `StorageClass`es (`managed-csi` / `default` for Azure Disk `RWO` and `azurefile-csi` for Azure Files `RWX`) ready to satisfy PVCs automatically.
</details>

<details>
<summary><strong>4. A pod is <code>Pending</code>. What is the first command you run and which section do you read?</strong></summary>

`kubectl describe pod <name>`, reading the `Events` section at the bottom for `FailedScheduling` details.
</details>

<details>
<summary><strong>5. What is the difference between <code>Pending</code> and <code>CrashLoopBackOff</code>?</strong></summary>

`Pending` means the scheduler could not place the pod on any node; `CrashLoopBackOff` means the pod was scheduled and started, but the container keeps exiting.
</details>

<details>
<summary><strong>6. Why doesn't scaling a Deployment's replica count from 2 to 4 directly change your Azure bill?</strong></summary>

Azure bills for the running worker node VMs, not per pod—as long as replicas fit on existing nodes without adding VMs or Load Balancers, compute cost stays the same.
</details>

---

## Summary

- **AKS uses the exact same Kubernetes API**, but schedules pods against fixed Azure VM `Allocatable` slices after `kube-system` reservations.
- **`metrics-server` (`kubectl top`) and Azure CSI `StorageClass`es** (`managed-csi`, `azurefile-csi`) come preinstalled on AKS.
- **Declare `resources.requests` and `limits`** deliberately, and inspect `kubectl describe pod` `Events` to diagnose `Pending` vs `CrashLoopBackOff`.
- **Clean up throwaway namespaces** and stop/delete clusters when done so test Services don't linger.

---

## Next

[03-acr-integration-with-aks](../03-acr-integration-with-aks/README.md) — pull your own images from Azure Container Registry into AKS securely.
