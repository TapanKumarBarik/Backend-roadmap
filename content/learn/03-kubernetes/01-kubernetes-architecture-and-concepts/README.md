# Module 01: Kubernetes Architecture — Control Plane Mechanics, Etcd Consensus, and the Declarative Reconciliation Loop

<!-- hero: hld -->
**Track 03: Kubernetes · Lesson 2 of 13** · Prerequisites: Local Cluster Setup: Kind & Minikube (`learn/03-kubernetes/00-setup-local-cluster-kind-minikube`)

> [!sixty]
> 1. **Kubernetes is a declarative state machine, not an imperative runner.** You write Desired State to `etcd` via `kube-apiserver`, and autonomous controllers continuously reconcile Observed State toward it.
> 2. **Every component talks only to `kube-apiserver`.** The scheduler, controller-manager, and every node's `kubelet` watch the API server—never `etcd` directly.
> 3. **Etcd requires strict Raft quorum ($\lfloor N/2 \rfloor + 1$) and low-latency disk fsync.** Network partitions or slow disks cause leader election churn and freeze all cluster writes.
> 4. **Control plane failure freezes changes, not running workloads.** Existing Pods keep serving traffic via local `containerd` and `kube-proxy` `iptables`/IPVS rules, though autoscaling and rescheduling halt.
> 5. **Static Pods bootstrap the control plane itself.** Local `kubelet` daemons launch `kube-apiserver`, `etcd`, `kube-scheduler`, and `kube-controller-manager` from `/etc/kubernetes/manifests` before the API exists.

> [!TIP]
> **The Golden Rule of Kubernetes Declarative Reconciliation**  
> Never treat Kubernetes as an imperative execution engine. You never tell a node to "start a container"; you declare the **Desired State** of your system in etcd via the `kube-apiserver`, and autonomous, decoupled **Control Loops (Reconciliation Controllers)** continuously observe reality and execute mutating actions to converge **Observed State** toward Desired State. If an unexpected gap emerges (a crashed process, an evicting node, or a killed container), the cluster self-heals without external intervention.

## Roadmap

Understanding what each control-plane and worker-node binary actually owns is the difference between guessing during an outage and pinpointing whether `etcd`, `kube-scheduler`, or `kubelet` is stalled.

After this lecture you will be able to:
- Map the responsibilities and failure modes of `kube-apiserver`, `etcd`, `kube-scheduler`, `kube-controller-manager`, `kubelet`, and `kube-proxy`.
- Trace the asynchronous lifecycle of `kubectl apply` from API admission and Raft commit to Pod binding and `containerd` execution.
- Calculate etcd Raft quorum requirements and explain why disk `fsync` latency destabilizes a cluster.
- Distinguish Control Plane outages (frozen mutations) from Data Plane outages (broken traffic).

> [!key]
> `kube-apiserver` is the single hub of the control plane: if `etcd` loses quorum or `kube-apiserver` goes down, no new state can be written, yet already-scheduled Pods keep running on worker nodes.

<!-- play: learn-k8s-rollout-lab -->

---

## 1. Visual Mental Models

### 1.1 Cluster Topology: Control Plane vs Worker Data Plane

Every Kubernetes cluster strictly partitions authority between the **Control Plane** (the centralized decision engine) and **Worker Nodes** (the distributed compute executors):

**Part 1: Control Plane Tier**

```mermaid
flowchart TD
    Client["kubectl / CI"] -->|"mTLS"| API["kube-apiserver (:6443)<br/>AuthN, AuthZ, Admission"]
    subgraph CP["Control Plane"]
        API <-->|"Raft"| ETCD[("etcd v3.5 (:2379)")]
        API <-->|"Watch / Reconcile"| Ctrl["kube-scheduler &<br/>controller-manager"]
    end

    style CP fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc
    style ETCD fill:#1e293b,stroke:#f59e0b,stroke-width:2px,color:#f8fafc
```

**Part 2: Worker Data Plane**

```mermaid
flowchart TD
    API["kube-apiserver (:6443)"] -.->|"gRPC Sync"| N1
    API -.->|"gRPC Sync"| N2

    N1["Worker node-01: kubelet + containerd + kube-proxy<br/>Pods: payment-api-7c4b (10.244.1.15), redis-cart-9f2e (10.244.1.16)"]
    N2["Worker node-02: kubelet + containerd + kube-proxy<br/>Pod: payment-api-88a1 (10.244.2.40)"]
```

---

### 1.2 End-to-End Declarative Lifecycle: From `kubectl apply` to Running Pod

The life of a Kubernetes resource transitions across five decoupled, asynchronous phases:

**Step 1: API Admission & Controller Reconciliation**

```mermaid
sequenceDiagram
    autonumber
    participant API as kube-apiserver
    participant ETCD as etcd Store
    participant KCM as Controller Mgr

    Note over API: kubectl apply -> AuthN, AuthZ, Webhooks
    API->>ETCD: Commit Deployment spec
    ETCD-->>API: ACK (Raft Quorum)
    KCM->>API: Watch discovers Deployment
    KCM->>API: Create ReplicaSet & Pod (nodeName="")
    API->>ETCD: Store unassigned Pod
```

**Step 2: Scheduling & Kubelet Execution**

```mermaid
sequenceDiagram
    autonumber
    participant Sched as kube-scheduler
    participant API as kube-apiserver
    participant Kubelet as Kubelet / CRI

    Sched->>API: Watch unbound Pod
    Note over Sched: Filter (Predicates) -> Score
    Sched->>API: Bind nodeName = "node-01"
    Kubelet->>API: Watch Pod on node-01
    Kubelet->>Kubelet: containerd starts Pod
    Kubelet->>API: Update Status = Running
```

> [!model]
> Think of the Kubernetes Control Plane like **an air traffic control tower and a flight logbook**: `etcd` is the durable flight logbook, `kube-apiserver` is the only radio frequency everyone uses to read and update the logbook, `kube-scheduler` assigns runways (`nodeName`), `kube-controller-manager` watches for missing planes, and each worker node's `kubelet` is the ground crew executing orders on its assigned tarmac.

> [!pitfall]
> **Co-locating `etcd` on shared, low-IOPS disks with noisy application logs.** Etcd's Raft consensus relies on sub-10 ms WAL `fsync` latency; disk I/O contention causes missed heartbeats, leader-election storms, and cluster-wide write outages.

---

## 2. Component Taxonomy & Failure Matrix

### 2.1 Core Subsystems Reference

| Subsystem | Location | Primary Protocol & Port | Architectural Role | Impact of Total Failure |
| :--- | :--- | :--- | :--- | :--- |
| **`kube-apiserver`** | Control Plane | HTTPS / TCP 6443 | Stateless gateway; terminates TLS, validates schemas, serializes state to etcd. | **Complete Cluster Blindness.** `kubectl` commands fail; controllers stall. Running pods continue serving existing traffic. |
| **`etcd`** | Control Plane | gRPC / TCP 2379, 2380 | Distributed Raft key-value database; single source of truth. | **Cluster Freeze.** All mutating and read operations halt. If disk corrupted without backup, entire cluster topology is lost. |
| **`kube-scheduler`** | Control Plane | HTTPS / TCP 10259 | Matches unscheduled Pods to optimal worker nodes based on resource filtering. | **Scheduling Halts.** Existing Pods run uninterrupted; newly created or scaled Pods remain stuck in `Pending`. |
| **`kube-controller-manager`** | Control Plane | HTTPS / TCP 10257 | Multiplexes ~30 controllers (ReplicaSet, Node lifecycle, EndpointSlice, Namespace). | **Reconciliation Fails.** Killed pods are not replaced; scale-out actions do not create pods; rolling updates freeze. |
| **`kubelet`** | Worker Nodes | HTTPS / TCP 10250 | Node supervisor; translates PodSpecs into OCI runtime calls (CRI), verifies health probes. | **Node Eviction.** Node marked `NotReady`. Control plane initiates 5-minute timeout before rescheduling pods elsewhere. |
| **`kube-proxy`** | Worker Nodes | Metrics / TCP 10249 | Manages Linux netfilter `iptables` or IPVS tables to route Service VIP traffic to Pod IPs. | **Service Mesh Failure.** Intra-cluster service discovery breaks; traffic to Service ClusterIPs times out. |

---

### 2.2 Health Probe Endpoints

Modern Kubernetes control plane binaries expose granular health probes used by load balancers and orchestrator supervisors:

$$\text{Healthy Node} \iff \text{Kubelet Status: Ready} \land \text{API Probe } (\text{HTTP 200 on } \texttt{/readyz})$$

- **`/livez`:** Validates whether the process is alive. Failure triggers container restart.
- **`/readyz`:** Validates whether the process has established its dependencies (e.g., API server connected to etcd quorum). Failure pulls the node out of load balancer rotation.

---

## 3. Production War Story: The Split-Brain etcd Quorum Loss

### Incident Post-Mortem: Control Plane Freeze During Cloud Network Partition

- **Incident Date:** September 2024
- **Cluster Specs:** 3-Node Control Plane (AWS EKS Self-Managed, etcd running across 3 Availability Zones: `us-east-1a`, `us-east-1b`, `us-east-1c`).
- **The Failure Sequence:**
  1. An underlying AWS network fiber degradation severed connectivity between `us-east-1a` and the other two zones.
  2. Simultaneously, a runaway logging container on the `us-east-1b` control plane node saturated local EBS disk IOPS, increasing etcd fsync disk commit latency from $2\text{ms}$ to $950\text{ms}$.
  3. The etcd Raft leader in `1b` missed heartbeat intervals ($100\text{ms}$ threshold), triggering continuous, disruptive leader election churn.
  4. Quorum requires a strict majority:
     $$Q = \left\lfloor \frac{N}{2} \right\rfloor + 1 = \left\lfloor \frac{3}{2} \right\rfloor + 1 = 2 \text{ healthy voting members}$$
  5. With `1a` partitioned and `1b` dropping Raft heartbeats due to disk IO starvation, the cluster could not achieve consensus.
  6. **The Impact:** All `kube-apiserver` instances entered read-only degraded mode or timed out. Horizontal Pod Autoscalers could not scale workloads, GitHub Actions deployment pipelines failed with 500 Internal Errors, and dead application pods could not be rescheduled.

```mermaid
sequenceDiagram
    autonumber
    participant NodeA as etcd A (1a)
    participant NodeB as etcd B (1b IO)
    participant NodeC as etcd C (1c)

    Note over NodeA: Partitioned from 1b & 1c
    Note over NodeB: Disk IOPS saturated (fsync > 900ms)
    NodeB--xNodeC: Missed Raft heartbeat (100ms)
    NodeC->>NodeC: Starts leader election
    Note over NodeB,NodeC: Only 1 healthy voter (Need 2)
    NodeC-->>NodeC: API writes fail (leader lost / 500)
```

- **The Resolution:** 
  1. Relocated etcd data directories (`/var/lib/etcd`) to dedicated high-IOPS NVMe instance-store SSDs (`io2` volumes with guaranteed 3,000 IOPS).
  2. Added Prometheus alerting on `etcd_disk_wal_fsync_duration_seconds_bucket{le="0.01"} < 0.99`.
  3. Configured separate cgroup CPU/Memory reservations for control plane system daemons.

---

## 4. Multi-Language Reconciliation Loop Implementations

Writing custom controllers reinforces the core reconciliation loop mechanism: reading current state, comparing against desired state, and issuing compensating actions.

### 4.1 Go: Custom Controller using `client-go` Informers
```go
// controller.go — Production Control Loop Pattern in Go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/informers"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/tools/cache"
	"k8s.io/client-go/tools/clientcmd"
)

type PodReconciler struct {
	clientset kubernetes.Interface
	informer  cache.SharedIndexInformer
}

func (c *PodReconciler) Reconcile(ctx context.Context, key string) error {
	namespace, name, err := cache.SplitMetaNamespaceKey(key)
	if err != nil {
		return err
	}

	pod, err := c.clientset.CoreV1().Pods(namespace).Get(ctx, name, metav1.GetOptions{})
	if err != nil {
		log.Printf("[RECONCILER] Pod %s deleted. Closing observed gap.", key)
		return nil
	}

	// Compare Desired vs Observed: Enforce mandatory label
	if _, ok := pod.Labels["reconciled-by"]; !ok {
		log.Printf("[RECONCILER] Drift detected on %s! Applying mandatory compliance label...", name)
		if pod.Labels == nil {
			pod.Labels = make(map[string]string)
		}
		pod.Labels["reconciled-by"] = "custom-platform-controller"
		_, err = c.clientset.CoreV1().Pods(namespace).Update(ctx, pod, metav1.UpdateOptions{})
		return err
	}

	log.Printf("[RECONCILER] Pod %s is in sync with desired state.", name)
	return nil
}

func main() {
	config, _ := clientcmd.BuildConfigFromFlags("", clientcmd.RecommendedHomeFile)
	clientset, _ := kubernetes.NewForConfig(config)

	factory := informers.NewSharedInformerFactory(clientset, 10*time.Minute)
	podInformer := factory.Core().V1().Pods().Informer()

	reconciler := &PodReconciler{clientset: clientset, informer: podInformer}

	podInformer.AddEventHandler(cache.ResourceEventHandlerFuncs{
		AddFunc: func(obj interface{}) {
			key, _ := cache.MetaNamespaceKeyFunc(obj)
			reconciler.Reconcile(context.Background(), key)
		},
		UpdateFunc: func(oldObj, newObj interface{}) {
			key, _ := cache.MetaNamespaceKeyFunc(newObj)
			reconciler.Reconcile(context.Background(), key)
		},
	})

	stopCh := make(chan struct{})
	defer close(stopCh)
	log.Println("[CONTROLLER] Starting custom control loop...")
	factory.Start(stopCh)
	<-stopCh
}
```

---

### 4.2 Node.js / TypeScript: Watch Loop Reconciliation
```typescript
// reconciler.ts — TypeScript Control Loop Pattern
import * as k8s from '@kubernetes/client-node';

const kc = new k8s.KubeConfig();
kc.loadFromDefault();

const k8sApi = kc.makeApiClient(k8s.CoreV1Api);
const watch = new k8s.Watch(kc);

console.log('[WATCHER] Listening to API Server pod events across all namespaces...');

watch.watch(
  '/api/v1/pods',
  {},
  async (type: string, apiObj: k8s.V1Pod) => {
    const podName = apiObj.metadata?.name;
    const namespace = apiObj.metadata?.namespace || 'default';
    const phase = apiObj.status?.phase;

    console.log(`[EVENT: ${type}] Pod: ${namespace}/${podName} | Phase: ${phase}`);

    // Reconcile: If Pod failed, log operational anomaly for incident alerting
    if (phase === 'Failed') {
      console.warn(`[RECONCILE GAP] Detected failed pod: ${podName}. Initiating telemetry alert!`);
    }
  },
  (err) => {
    if (err) console.error('[WATCH ERROR]', err);
  }
);
```

---

### 4.3 Python: Declarative State Polling & Disruption Detection
```python
# loop_auditor.py — Python Declarative State Reconciler
import time
from kubernetes import client, config, watch

config.load_kube_config()
v1 = client.CoreV1Api()
w = watch.Watch()

print("[RECONCILER] Monitoring Pod state stream from kube-apiserver...")

for event in w.stream(v1.list_pod_for_all_namespaces, timeout_seconds=60):
    event_type = event['type']
    pod = event['object']
    name = pod.metadata.name
    ns = pod.metadata.namespace
    node = pod.spec.node_name or "UNSCHEDULED"

    # Demonstrate reconciliation detection
    if event_type == "MODIFIED" and pod.status.phase == "Running":
        print(f"[CONVERGED] Pod {ns}/{name} is RUNNING on {node}")
    elif event_type == "DELETED":
        print(f"[GAP DETECTED] Pod {ns}/{name} deleted from cluster state.")
```

---

## 5. Practical Hands-On Verification CLI

Execute the following commands inside your local terminal to dissect the active control plane, trace events, and simulate node failure:

```bash
# 1. Query live control-plane components in kube-system namespace
kubectl get pods -n kube-system -o wide

# Expected Output:
# NAME                                             READY   STATUS    RESTARTS   IP           NODE
# coredns-7db6d8ff4d-2k8v2                         1/1     Running   0          10.244.0.2   learning-control-plane
# etcd-learning-control-plane                      1/1     Running   0          172.18.0.2   learning-control-plane
# kube-apiserver-learning-control-plane            1/1     Running   0          172.18.0.2   learning-control-plane
# kube-controller-manager-learning-control-plane   1/1     Running   0          172.18.0.2   learning-control-plane
# kube-proxy-4r8q9                                 1/1     Running   0          172.18.0.2   learning-control-plane
# kube-scheduler-learning-control-plane            1/1     Running   0          172.18.0.2   learning-control-plane

# 2. Inspect kube-apiserver operational parameters and static pod flags
kubectl describe pod -n kube-system -l component=kube-apiserver | grep -E "Command:|--etcd-servers|--service-cluster-ip-range"

# Expected Output:
# Command:
#   kube-apiserver
#   --etcd-servers=https://127.0.0.1:2379
#   --service-cluster-ip-range=10.96.0.0/12

# 3. Stream real-time cluster reconciliation events in the background
kubectl get events -A --watch &
EVENT_PID=$!

# 4. Trigger a declarative state change (Deploy NGINX Pod)
kubectl run lifecycle-trace --image=nginx:alpine -n default

# Expected Event Output from Background Watch:
# default   0s    Normal   Scheduled   pod/lifecycle-trace   Successfully assigned default/lifecycle-trace to learning-control-plane
# default   0s    Normal   Pulling     pod/lifecycle-trace   Pulling image "nginx:alpine"
# default   2s    Normal   Pulled      pod/lifecycle-trace   Successfully pulled image "nginx:alpine"
# default   2s    Normal   Created     pod/lifecycle-trace   Created container lifecycle-trace
# default   2s    Normal   Started     pod/lifecycle-trace   Started container lifecycle-trace

# Kill event background watcher
kill $EVENT_PID

# 5. Prove Kubelet self-healing: Terminate process under Kubernetes' back
CONTAINER_ID=$(kubectl get pod lifecycle-trace -o jsonpath='{.status.containerStatuses[0].containerID}' | sed 's|containerd://||')
docker exec learning-control-plane crictl stop $CONTAINER_ID

# 6. Watch the kubelet detect observed drift and restart the container
kubectl get pod lifecycle-trace --watch

# Expected Output:
# NAME              READY   STATUS    RESTARTS      AGE
# lifecycle-trace   1/1     Running   1 (3s ago)    45s

# 7. Clean up resource
kubectl delete pod lifecycle-trace
```

---

## 6. Operational Validation Checkpoints

<details>
<summary>Checkpoint 1: Why does a Pod remain stuck in the `Pending` state indefinitely if the `kube-scheduler` component crashes?</summary>

**Detailed Engineering Analysis:**  
When a user submits a Pod manifest via `kubectl apply`, the `kube-apiserver` validates the request, records the object in `etcd`, and sets the field `spec.nodeName: ""` (empty). 

The `kubelet` agent on each worker node only evaluates and spawns containers for Pods where `spec.nodeName` matches its own node identity. The only component responsible for calculating resource feasibility (CPU/memory requests, node affinity, taints) and mutating `spec.nodeName` is the **`kube-scheduler`**. 

If the scheduler process is dead or partitioned, no component assigns nodes. The Pod remains permanently in `Pending` with no scheduling events generated.
</details>

<details>
<summary>Checkpoint 2: What is the architectural difference between a Static Pod and a standard Controller-managed Pod?</summary>

**Detailed Engineering Analysis:**  
- **Standard Controller-Managed Pods:** Defined via API manifests (`kubectl apply`), stored in `etcd`, assigned by `kube-scheduler`, and supervised by the `kubelet` through API server watch streams.
- **Static Pods:** Managed directly by the **`kubelet` daemon** on a specific physical node by reading local manifest files from a designated directory (typically `/etc/kubernetes/manifests`). The kubelet supervises them without scheduler intervention.
  
**Why this matters:**  
This is how Kubernetes bootstraps itself: the control plane components (`kube-apiserver`, `etcd`, `kube-scheduler`, `kube-controller-manager`) run as Static Pods initialized directly by the local node kubelet before the API server even exists! The kubelet then creates a read-only **Mirror Pod** in the API server so the control plane can observe itself.
</details>

<details>
<summary>Checkpoint 3: If all control plane nodes crash simultaneously in a production cluster, what happens to client traffic currently hitting existing running application pods?</summary>

**Detailed Engineering Analysis:**  
**Client traffic continues to flow uninterrupted.** 

Kubernetes strictly separates the **Control Plane** from the **Data Plane (Worker Nodes)**:
1. Active application containers execute inside Linux network namespaces managed by the local node `containerd` runtime.
2. Ingress traffic routing and Service load balancing are executed locally by `kube-proxy` via pre-compiled Linux kernel `iptables` or IPVS rules resident in memory.
3. As long as worker nodes experience no physical hardware failure, existing workloads continue serving TCP sockets.

**The Limitation:**  
The cluster becomes completely **static and frozen**:
- No autoscaling (HPA is dead).
- No self-healing across nodes (if a worker node dies, its pods cannot be rescheduled).
- Zero deployment rollouts or configuration updates can execute until control plane consensus is restored.
</details>

---

> [!cheatsheet] Kubernetes Architecture — Master Cheat Sheet
> ### 1. Control Plane vs Worker Node Roles
> - **`kube-apiserver` (:6443):** Stateless AuthN/AuthZ/Admission gateway; sole component talking to `etcd`.
> - **`etcd` (:2379/:2380):** Raft key-value store; requires $\lfloor N/2 \rfloor + 1$ quorum and fast NVMe `fsync`.
> - **`kube-scheduler`:** Watches unbound Pods (`nodeName == ""`), filters/scores nodes, and binds `nodeName`.
> - **`kube-controller-manager`:** Runs reconciliation loops (ReplicaSet, Node, EndpointSlice, Namespace).
> - **`kubelet` & `kube-proxy`:** Worker agents that run CRI containers and program `iptables`/IPVS Service routes.
>
> ### 2. Health & Static Pod Diagnostics
> - `/livez` = process alive; `/readyz` = dependencies (e.g., `etcd` quorum) ready for traffic.
> - Control-plane components run as **Static Pods** from `/etc/kubernetes/manifests`.
>
> ### 3. Architecture Audit Checklist
> - [ ] `etcd` WAL resides on dedicated high-IOPS SSD/NVMe storage (`fsync` < 10 ms)
> - [ ] Odd number of `etcd` voting members (3 or 5) spread across failure domains
> - [ ] `kubectl get pods -n kube-system` shows all control-plane Static Pods `Running`
> - [ ] Custom controllers use Informers/Watch streams rather than tight polling loops

---

## Interview questions

> [!interview]
> **Walk me through what happens under the hood when you run `kubectl apply -f deployment.yaml`.**  
> `kubectl` authenticates via mTLS to `kube-apiserver`, which runs AuthN, RBAC AuthZ, and admission webhooks before persisting the Deployment spec to `etcd`. `kube-controller-manager` (via its watch stream) creates a ReplicaSet, which creates Pods with `spec.nodeName` empty. `kube-scheduler` watches for unbound Pods, filters and scores nodes, and writes `spec.nodeName`. Finally, the target node's `kubelet` sees the assigned Pod, calls `containerd` via CRI to start the containers, and reports `Running` status back to the API server.

> [!interview]
> **If `etcd` loses quorum or all control-plane nodes go down, what happens to live customer traffic?**  
> Existing Pods continue serving traffic uninterrupted because application containers run under `containerd` and Service VIP routing is already programmed in worker-node `iptables`/IPVS rules by `kube-proxy`. However, the cluster is frozen: no new Pods can be scheduled, HPA cannot scale, and dead Pods on failed nodes will not be replaced until quorum returns.

> [!interview]
> **Why do we run 3 or 5 `etcd` members instead of 2 or 4, and what is the most common cause of `etcd` instability?**  
> Raft requires a strict majority $\lfloor N/2 \rfloor + 1$: a 2-node cluster has quorum 2 (worse availability than 1 node), and 4 nodes have quorum 3 (same fault tolerance of 1 failure as 3 nodes). The most common production cause of `etcd` instability is high disk `fsync` latency from noisy-neighbor I/O, which breaks Raft's 100 ms heartbeat window and triggers continuous leader elections.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Kubernetes Architecture Quiz](/practice/quiz/learn-k8s-01-architecture-concepts/).

<details>
<summary><strong>1. Which control-plane component is the only one that communicates directly with <code>etcd</code>?</strong></summary>

`kube-apiserver`. Every other component (`kube-scheduler`, `kube-controller-manager`, `kubelet`, `kubectl`) reads and writes state exclusively through the API server.
</details>

<details>
<summary><strong>2. A newly created Pod is stuck in <code>Pending</code> with no node assigned. Which component is most likely unhealthy or blocked?</strong></summary>

`kube-scheduler` (or no worker node satisfies the Pod's resource requests, taints, or affinity rules).
</details>

<details>
<summary><strong>3. What is the minimum number of healthy voting members required for quorum in a 5-node <code>etcd</code> cluster?</strong></summary>

3 members ($\lfloor 5/2 \rfloor + 1 = 3$).
</details>

<details>
<summary><strong>4. How do control-plane components like <code>kube-apiserver</code> and <code>etcd</code> start before the API server is running?</strong></summary>

They run as **Static Pods** managed directly by the control-plane node's `kubelet` reading manifests from `/etc/kubernetes/manifests`.
</details>

<details>
<summary><strong>5. What is the difference between <code>/livez</code> and <code>/readyz</code> on Kubernetes control-plane binaries?</strong></summary>

`/livez` checks whether the process itself is alive (failure triggers a restart); `/readyz` checks whether dependencies like `etcd` are connected (failure removes the instance from load-balancer rotation).
</details>

<details>
<summary><strong>6. True or False: When <code>kube-controller-manager</code> crashes, <code>kube-proxy</code> immediately drops all Service ClusterIP routes on worker nodes.</strong></summary>

False. `kube-proxy` maintains `iptables`/IPVS rules locally on worker nodes; existing Service routes keep forwarding traffic to currently running Pods.
</details>

---

## Summary

- **Declarative control loops** continuously reconcile Observed State toward Desired State stored in `etcd` via `kube-apiserver`.
- **Clean separation of duties:** `kube-scheduler` binds `nodeName`, `kube-controller-manager` reconciles controllers, `kubelet` drives `containerd` via CRI, and `kube-proxy` programs `iptables`/IPVS.
- **Etcd quorum ($\lfloor N/2 \rfloor + 1$)** depends on low-latency disk `fsync` and network stability; losing quorum freezes cluster mutations.
- **Control Plane vs Data Plane isolation** ensures live Pod traffic keeps flowing during control-plane maintenance or outages.
