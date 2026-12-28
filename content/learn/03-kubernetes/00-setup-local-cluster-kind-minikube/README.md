# Module 00: Kubernetes Setup — Local Clusters (Kind & Minikube), Docker-in-Docker Nodes, and Kubeconfig Context Isolation

<!-- hero: hld -->
**Track 03: Kubernetes · Lesson 1 of 13** · Prerequisites: Containers vs VMs (`learn/02-docker`), Docker Networking

> [!sixty]
> 1. **Kind runs Kubernetes nodes as sibling Docker containers.** Each node is a container running `containerd`, `kubelet`, and `kube-proxy`, giving near-bare-metal startup speed (15–30s) and multi-node parity without VM hypervisor overhead.
> 2. **Kubeconfig resolves Clusters → Users → Contexts.** Every `kubectl` command reads `current-context` to pair an API server endpoint with client TLS credentials before sending a single packet.
> 3. **Global `~/.kube/config` is a production hazard.** Mixing local `kind` and production EKS/GKE contexts in one file invites catastrophic cross-context `kubectl delete` accidents.
> 4. **Isolate local clusters with `KUBECONFIG` and prompt guards.** Export per-cluster kubeconfig files (`export KUBECONFIG=$(pwd)/kind-sandbox.kubeconfig`) and surface the active context in your shell prompt (`kube-ps1` / `starship`).
> 5. **`extraPortMappings` bridges host traffic to Kind.** Because Kind nodes live on a private Docker bridge (`172.18.0.0/16`), port mappings expose Ingress ports (`80`/`443`) to `127.0.0.1` on your laptop.

> [!TIP]
> **The Golden Rule of Kubernetes Context & Local Sandboxing**  
> Never execute write, delete, or mutating commands (`kubectl delete`, `kubectl apply`, `helm upgrade`) without explicitly verifying your active target context via **`kubectl config current-context`**. To eliminate the catastrophic risk of accidentally running local sandbox commands against remote staging or production clusters, isolate your local Kind/Minikube workflows using dedicated kubeconfig environments (`export KUBECONFIG=~/.kube/kind-learning.yaml`), integrate shell prompt guards (`kube-ps1` / `starship`), and verify that local cluster ports (`extraPortMappings`) do not conflict with host daemons.

## Roadmap

Every Kubernetes workflow begins with a safe, reproducible local cluster—and most early production scares happen when local and remote contexts collide.

After this lecture you will be able to:
- Compare Kind, Minikube, and K3d on virtualization model, multi-node support, startup speed, and production parity.
- Provision a multi-node Kind cluster with `extraPortMappings` for local Ingress testing.
- Trace how `kubectl` resolves Clusters, Users, and Contexts in kubeconfig to authenticate against `kube-apiserver`.
- Isolate local kubeconfig files and add programmatic/shell context guards to prevent accidental production mutations.

> [!key]
> Treat your kubeconfig like production credentials: isolate local Kind clusters into dedicated `KUBECONFIG` files and always verify `kubectl config current-context` before mutating state.

<!-- play: learn-k8s-rollout-lab -->

---

## 1. Visual Mental Models

### 1.1 Kind ("Kubernetes-in-Docker") Node Architecture

Unlike traditional virtual machine emulators, Kind leverages Docker's container runtime to simulate physical Kubernetes nodes as sibling Docker containers running on the host bridge network:

**Part 1: Host CLI & Control Plane Node**

```mermaid
flowchart TD
    CLI["kubectl CLI (~/.kube/config)"] -->|"TCP :45389"| API["kube-apiserver (:6443)"]

    subgraph CP["learning-control-plane (172.18.0.2)"]
        API --> ETCD[("etcd (:2379)")]
        API --> Ctrl["kube-scheduler & controller-manager<br/>+ kubelet & containerd"]
    end

    style CP fill:#1e293b,stroke:#f59e0b,stroke-width:1px,color:#f8fafc
```

**Part 2: Kind Docker Bridge & Worker Nodes**

```mermaid
flowchart TD
    API["kube-apiserver (172.18.0.2:6443)"]

    subgraph Bridge["Docker Bridge: kind (172.18.0.0/16)"]
        W1["learning-worker (172.18.0.3)<br/>kubelet, containerd, kube-proxy -> Pod: checkout"]
        W2["learning-worker2 (172.18.0.4)<br/>kubelet, containerd, kube-proxy -> Pod: inventory"]
    end

    API -.->|"gRPC Sync"| W1
    API -.->|"gRPC Sync"| W2

    style Bridge fill:#0f172a,stroke:#38bdf8,stroke-width:1px,color:#f8fafc
```

---

### 1.2 Kubeconfig Context Resolution & Authentication Lifecycle

When an engineer issues a `kubectl` command, the client resolves a three-tier configuration hierarchy (Clusters $\rightarrow$ Users $\rightarrow$ Contexts) before transmitting TLS packets:

```mermaid
sequenceDiagram
    autonumber
    participant CLI as kubectl CLI
    participant Config as ~/.kube/config
    participant API as kube-apiserver

    CLI->>Config: Read current-context (kind-learning)
    Note over Config: https://127.0.0.1:45389 + X.509 cert
    CLI->>API: mTLS Handshake + GET pods
    API->>API: AuthN (admin) & RBAC (pods/list)
    API-->>CLI: 200 OK (JSON PodList)
```

> [!model]
> Think of Kind like **running virtual apartment buildings inside shipping containers**: each Docker container acts as a physical Kubernetes node with its own `kubelet` and `containerd`, while `kubeconfig` is your keycard ring—each **Context** pairs a building address (**Cluster**) with your badge (**User**).

> [!pitfall]
> **Sharing one global `~/.kube/config` across Kind and production clusters.** Switching contexts in one terminal silently changes `current-context` for every other open shell, making a routine `kubectl delete namespace staging` capable of wiping a live production cluster.

---

## 2. Cluster Emulators & Command Taxonomy

### 2.1 Local Kubernetes Runtimes: Kind vs Minikube vs K3d

| Feature / Metric | Kind (Kubernetes in Docker) | Minikube | K3d (Lightweight K3s) |
| :--- | :--- | :--- | :--- |
| **Node Virtualization** | Multi-container on Docker host | Single VM or single large container | Containerized lightweight K3s |
| **Multi-Node Simulation** | **Native & Instant** (`kind-config.yaml`) | Requires complex multi-VM setup | Native via container flags |
| **Startup / Teardown Speed** | **Fastest (15–30 seconds)** | Slower (1–3 minutes) | Extremely fast (10–20 seconds) |
| **Resource Footprint** | Low (~1GB RAM per node) | High (~3–4GB RAM baseline) | Extremely low (~512MB RAM) |
| **Standard Addons** | Manual deployment via manifests | Built-in (`minikube addons enable`) | Traefik pre-installed |
| **CI/CD Suitability** | **De facto standard for GitHub Actions** | Rarely used in headless CI | High |
| **Production Parity** | Pure upstream Kubernetes binaries | Upstream Kubernetes binaries | Uses SQLite instead of etcd by default |

---

### 2.2 Core `kubectl config` & Cluster Management Reference

| Command | Action Performed | Production Safety Rule |
| :--- | :--- | :--- |
| `kind create cluster --name <name>` | Synthesizes a new single-node control-plane cluster | Automatically injects and switches the active kubeconfig context. |
| `kind create cluster --config <file>` | Provisions custom multi-node topologies and port forwards | Use to test node affinity, pod disruption budgets, and ingress. |
| `kind delete cluster --name <name>` | Deletes node containers and purges kubeconfig entries | Safely releases host RAM and Docker networking bridges. |
| `kubectl config current-context` | Prints the active cluster context name | **Execute prior to any mutating command.** |
| `kubectl config get-contexts` | Lists all registered clusters, users, and active pointers (`*`) | Audit regularly to verify staging vs production endpoints. |
| `kubectl config use-context <name>` | Switches active pointer to target cluster | Verify target immediately with `kubectl cluster-info`. |
| `kubectl cluster-info` | Displays control plane and CoreDNS socket addresses | Confirms network connectivity to API server. |
| `kubectl get nodes -o wide` | Displays node names, internal IPs, OS images, and kernel versions | Verifies node health status (`Ready` vs `NotReady`). |

---

## 3. Production War Story: The Cross-Context Staging Annihilation

### Incident Post-Mortem: Midnight Cluster Confusion

- **Incident Date:** October 2024
- **Root Cause:** A backend platform engineer was debugging an ingress controller locally on a Kind cluster named `staging`. Simultaneously, the engineer maintained access to the company's AWS EKS production cluster inside their default `~/.kube/config` file.
- **The Catastrophe:**
  1. The engineer opened a new terminal window to clean up their local test environment:
     ```bash
     kubectl delete namespace staging
     ```
  2. Because the engineer had switched contexts in another terminal 30 minutes earlier, the active `current-context` in their global config was `arn:aws:eks:us-east-1:123456789012:cluster/prod-core`.
  3. The `kubectl delete` command executed against the live **AWS EKS Production Cluster**, terminating 45 production microservices, deleting production ConfigMaps, and unbinding persistent volume claims.
  4. Global production checkout functionality failed for 38 minutes while SREs restored etcd snapshots.

```mermaid
sequenceDiagram
    autonumber
    participant Shell as Engineer / Shell
    participant EKS as AWS EKS Prod
    participant Users as Prod Shoppers

    Shell->>EKS: kubectl delete ns staging
    Note over Shell: Context was EKS prod-core, not Kind!
    EKS->>EKS: Terminates 45 prod pods & volumes
    Users->>EKS: POST /api/v1/checkout
    EKS-->>Users: 502 Bad Gateway
    Note over EKS,Users: 38-min outage ($420k impact)
```

- **The Resolution:** 
  1. **Strict Kubeconfig Isolation:** Prohibited shared global `~/.kube/config`. Local clusters must output dedicated temporary files: `export KUBECONFIG=$(pwd)/.kube/kind.yaml`.
  2. **Shell Prompt Guards:** Mandated `kube-ps1` shell prompt hooks displaying active context and color-coding production clusters in flashing red.
  3. **Read-Only Developer Roles:** Stripped destructive namespace deletion permissions from developer AWS IAM roles.

---

## 4. Multi-Language Cluster Health Probing

Programmatic validation of cluster connectivity is a foundational pattern for health monitors, CI runners, and automated deployment agents.

### 4.1 Go: Inspecting Nodes via `client-go`
```go
// main.go — Programmatic Kubernetes Node Inspector in Go
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/client-go/kubernetes"
	"k8s.io/client-go/tools/clientcmd"
)

func main() {
	// 1. Resolve kubeconfig path (Prefer local isolated config, fallback to default)
	kubeconfig := os.Getenv("KUBECONFIG")
	if kubeconfig == "" {
		home, _ := os.UserHomeDir()
		kubeconfig = filepath.Join(home, ".kube", "config")
	}

	log.Printf("[K8S] Loading configuration from: %s", kubeconfig)

	// 2. Build REST configuration from active context
	config, err := clientcmd.BuildConfigFromFlags("", kubeconfig)
	if err != nil {
		log.Fatalf("[FATAL] Failed to parse kubeconfig: %v", err)
	}

	// 3. Initialize typed Kubernetes Clientset
	clientset, err := kubernetes.NewForConfig(config)
	if err != nil {
		log.Fatalf("[FATAL] Failed to create clientset: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// 4. Retrieve cluster nodes
	nodes, err := clientset.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
	if err != nil {
		log.Fatalf("[FATAL] Failed to query cluster nodes: %v", err)
	}

	fmt.Printf("\n=== CLUSTER NODE INVENTORY (%d Nodes Found) ===\n", len(nodes.Items))
	for _, node := range nodes.Items {
		var status string = "NotReady"
		for _, condition := range node.Status.Conditions {
			if condition.Type == "Ready" && condition.Status == "True" {
				status = "Ready"
				break
			}
		}
		fmt.Printf("• Node: %-25s | Status: %-10s | Kubelet: %s | Arch: %s\n",
			node.Name, status, node.Status.NodeInfo.KubeletVersion, node.Status.NodeInfo.Architecture)
	}
}
```

---

### 4.2 Node.js / TypeScript: Health Verification via `@kubernetes/client-node`
```typescript
// clusterHealth.ts — TypeScript Cluster Health Validator
import * as k8s from '@kubernetes/client-node';

async function checkClusterHealth(): Promise<void> {
  const kc = new k8s.KubeConfig();
  
  // Load default or KUBECONFIG environment file
  kc.loadFromDefault();

  const currentContext = kc.getCurrentContext();
  console.log(`[K8S-CLIENT] Active Context: ${currentContext}`);

  const k8sApi = kc.makeApiClient(k8s.CoreV1Api);

  try {
    const res = await k8sApi.listNode();
    console.log(`[K8S-CLIENT] Successfully connected to cluster! Found ${res.body.items.length} nodes:`);
    
    for (const node of res.body.items) {
      const isReady = node.status?.conditions?.some(
        (c) => c.type === 'Ready' && c.status === 'True'
      );
      console.log(`  - Node: ${node.metadata?.name} | Ready: ${isReady} | OS: ${node.status?.nodeInfo?.osImage}`);
    }
  } catch (err: any) {
    console.error(`[CRITICAL] Cluster communication failure: ${err.message}`);
    process.exit(1);
  }
}

checkClusterHealth();
```

---

### 4.3 Python: Cluster Context Auditing via `kubernetes`
```python
# cluster_auditor.py — Python Cluster Health and Safety Inspector
import os
import sys
from kubernetes import client, config

def audit_active_cluster():
    # Enforce safe context checking
    try:
        contexts, active_context = config.list_kube_config_contexts()
    except Exception as e:
        print(f"[ERROR] Could not load kubeconfig: {e}")
        sys.exit(1)

    active_name = active_context['name']
    print(f"[SECURITY CHECK] Active Kubeconfig Context: '{active_name}'")

    # Safety guard: Prevent script from executing against production
    if "prod" in active_name.lower():
        print("[BLOCKED] Execution halted: Target context matches production pattern!")
        sys.exit(1)

    config.load_kube_config(context=active_name)
    v1 = client.CoreV1Api()

    print("[K8S] Fetching cluster nodes...")
    nodes = v1.list_node().items
    for node in nodes:
        ready_condition = next(
            (c.status for c in node.status.conditions if c.type == "Ready"), "False"
        )
        print(f"  • Node: {node.metadata.name} | Status: {'Ready' if ready_condition == 'True' else 'NotReady'} | InternalIP: {node.status.addresses[0].address}")

if __name__ == "__main__":
    audit_active_cluster()
```

---

## 5. Practical Hands-On Verification CLI

Execute the following end-to-end exercises inside your local terminal (WSL2 Ubuntu or Linux) to stand up a multi-node cluster, configure port mappings, and isolate contexts:

```bash
# 1. Verify Docker daemon connectivity from host/WSL2
docker ps

# Expected Output:
# CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES

# 2. Define a multi-node Kind cluster topology with port forwarding for Ingress
cat > kind-cluster.yaml <<'EOF'
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
name: sandbox
nodes:
  - role: control-plane
    extraPortMappings:
      - containerPort: 80
        hostPort: 8080
        protocol: TCP
      - containerPort: 443
        hostPort: 8443
        protocol: TCP
  - role: worker
  - role: worker
EOF

# 3. Create cluster using an isolated Kubeconfig file
export KUBECONFIG=$(pwd)/kind-sandbox.kubeconfig
kind create cluster --config kind-cluster.yaml

# Expected Output:
# Creating cluster "sandbox" ...
#  • Ensuring node image (kindest/node:v1.30.0) 🖼
#  • Preparing nodes 📦 📦 📦
#  • Writing configuration 📜
#  • Starting control-plane 🕹️
#  • Installing CNI 🔌
#  • Installing StorageClass 💾
#  • Joining worker nodes 🚜
# Set kubectl context to "kind-sandbox"
# You can now use your cluster with:
# kubectl cluster-info

# 4. Verify cluster connectivity and node readiness
kubectl get nodes -o wide

# Expected Output:
# NAME                    STATUS   ROLES           AGE   VERSION   INTERNAL-IP   OS-IMAGE                         KERNEL-VERSION
# sandbox-control-plane   Ready    control-plane   65s   v1.30.0   172.18.0.4    Ubuntu 22.04.4 LTS (nested)      ...
# sandbox-worker          Ready    <none>          42s   v1.30.0   172.18.0.3    Ubuntu 22.04.4 LTS (nested)      ...
# sandbox-worker2         Ready    <none>          42s   v1.30.0   172.18.0.2    Ubuntu 22.04.4 LTS (nested)      ...

# 5. Inspect the physical Docker containers backing these Kubernetes nodes
docker ps --filter "label=io.x-k8s.kind.cluster=sandbox"

# Expected Output:
# Shows 3 Docker containers (sandbox-control-plane, sandbox-worker, sandbox-worker2)

# 6. Verify Context Isolation
kubectl config current-context
# Expected Output: kind-sandbox

# 7. Clean up cluster and release resources
kind delete cluster --name sandbox
rm -f kind-cluster.yaml kind-sandbox.kubeconfig
```

---

## 6. Operational Validation Checkpoints

<details>
<summary>Checkpoint 1: How does Kind run full Kubernetes worker nodes as single Docker containers without running an underlying hypervisor?</summary>

**Detailed Engineering Analysis:**  
Kind ("Kubernetes in Docker") relies on **nested containerization (Docker-in-Docker / containerd-in-Docker)**. 

When Kind launches a node container:
1. It mounts cgroups, `/sys`, and necessary host kernel subsystems into the container namespace.
2. Inside that node container, an internal system manager launches standard system services: `containerd` (the node container runtime), `kubelet` (the node agent), and `kube-proxy`.
3. When the `kubelet` receives instructions to schedule user pods, it communicates via CRI (Container Runtime Interface) with its *internal* `containerd` daemon, spawning sibling container namespaces inside the node container boundary.
4. Because all processes share the host Linux kernel, execution performance matches bare-metal speeds without the overhead of hardware virtualization.
</details>

<details>
<summary>Checkpoint 2: What is the architectural role of `extraPortMappings` in a Kind cluster configuration, and why is it necessary for local Ingress testing?</summary>

**Detailed Engineering Analysis:**  
In a standard Kind cluster, all node containers are attached to a private Docker bridge network (`kind` subnet, typically `172.18.0.0/16`). On macOS and Windows (WSL2), this subnet is encapsulated within a virtual network boundary and is not directly routeable from the host browser.

`extraPortMappings` instructs Kind to publish ports from the control-plane container directly to the host loopback interface (`127.0.0.1`). For example, mapping `containerPort: 80` to `hostPort: 8080` allows an Ingress Controller (like NGINX) listening on node port 80 to receive HTTP traffic sent to `http://localhost:8080` on the developer's laptop. Without this mapping, local browsers cannot route traffic to Ingress-managed microservices.
</details>

<details>
<summary>Checkpoint 3: An engineer opens a terminal, runs `kubectl get pods`, and receives: `The connection to the server 127.0.0.1:6443 was refused - did you specify the right host or port?`. What are the root causes?</summary>

**Detailed Engineering Analysis:**  
This error indicates that the `kubectl` client failed to establish a TCP three-way handshake with the address configured under `clusters.cluster.server` in the active kubeconfig context.

**Root Causes & Diagnostic Hierarchy:**
1. **Docker Daemon Halted:** Kind nodes are Docker containers. If Docker Desktop or `dockerd` stopped or crashed, the node containers are halted. Verify with `docker ps`.
2. **Cluster Suspended / Re-created:** Kind randomizes the forwarded host port for `kube-apiserver` upon each cluster recreation unless explicitly pinned. If a cluster was recreated, the old kubeconfig context points to a stale, dead port. Verify with `kind get clusters` and refresh credentials using `kind export kubeconfig --name <cluster>`.
3. **Control Plane Crash:** If `kube-apiserver` or `etcd` inside the control-plane container failed, port 6443 drops. Inspect container logs via `docker logs <cluster>-control-plane`.
</details>

---

> [!cheatsheet] Local Kubernetes Cluster Setup — Master Cheat Sheet
> ### 1. Kind Cluster Lifecycle
> - `kind create cluster --config kind-cluster.yaml`: Spin up a multi-node cluster with `extraPortMappings`.
> - `kind export kubeconfig --name <name>`: Refresh kubeconfig if the forwarded API port changed.
> - `kind delete cluster --name <name>`: Tear down node containers and clean up context entries.
>
> ### 2. Kubeconfig Context Hygiene
> - `export KUBECONFIG=$(pwd)/kind-sandbox.kubeconfig`: Isolate local cluster state from `~/.kube/config`.
> - `kubectl config current-context`: Print the active target cluster before any mutating command.
> - `kubectl config get-contexts`: Audit all registered clusters, users, and active pointers.
>
> ### 3. Pre-Flight Safety Checklist
> - [ ] Dedicated `KUBECONFIG` exported for local sandbox work
> - [ ] Shell prompt guard (`kube-ps1` / `starship`) enabled to highlight production contexts
> - [ ] `extraPortMappings` (`80`/`443` -> `8080`/`8443`) free of host port conflicts
> - [ ] `kubectl get nodes -o wide` confirms all nodes are `Ready`

---

## Interview questions

> [!interview]
> **How does Kind run a multi-node Kubernetes cluster on a laptop without spinning up virtual machines?**  
> Kind runs each Kubernetes node as a sibling Docker container on a shared Docker bridge network (`172.18.0.0/16`). Inside each node container, an init process starts `containerd`, `kubelet`, and `kube-proxy`, and the kubelet spawns Pod containers inside that node's nested `containerd` runtime while sharing the host Linux kernel.

> [!interview]
> **Why would a developer's browser fail to reach an Ingress on a local Kind cluster even when all Pods are `Running`?**  
> Kind nodes sit on an isolated Docker bridge network that is not directly routable from macOS or Windows hosts. Unless the Kind config defines `extraPortMappings` on the control-plane node (mapping container ports `80`/`443` to host ports like `8080`/`8443`), traffic from `localhost` never reaches the Ingress controller.

> [!interview]
> **What controls which cluster `kubectl` talks to, and how do you prevent engineers from running destructive commands in production by mistake?**  
> `kubectl` resolves `current-context` in the active kubeconfig, which binds a Cluster endpoint to a User credential. To prevent cross-context accidents, isolate local clusters into separate `KUBECONFIG` files, display the active context in the shell prompt, and enforce least-privilege RBAC/IAM roles that deny namespace deletion in production.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Local Cluster Setup Quiz](/practice/quiz/learn-k8s-00-setup-kind-minikube/).

<details>
<summary><strong>1. Which three top-level sections does a kubeconfig file bind together to form a runnable target?</strong></summary>

`clusters` (API server URL + CA), `users` (client certificates/tokens), and `contexts` (which pair a cluster with a user and optional default namespace).
</details>

<details>
<summary><strong>2. Why is Kind generally preferred over Minikube in CI/CD pipelines like GitHub Actions?</strong></summary>

Kind boots in 15–30 seconds using lightweight Docker containers with native multi-node support and ~1 GB RAM per node, whereas Minikube typically requires a heavier VM or larger baseline footprint.
</details>

<details>
<summary><strong>3. What does <code>export KUBECONFIG=$(pwd)/kind-sandbox.kubeconfig</code> accomplish?</strong></summary>

It isolates the local Kind cluster's credentials and `current-context` into a project-local file so your global `~/.kube/config` (and any staging/production contexts in it) remains untouched.
</details>

<details>
<summary><strong>4. You recreate a Kind cluster and suddenly <code>kubectl get nodes</code> fails with <code>connection refused</code> on <code>127.0.0.1:45389</code>. Why?</strong></summary>

Kind assigns a new random host port for `kube-apiserver` when a cluster is recreated unless pinned. Refresh the stale kubeconfig entry with `kind export kubeconfig --name <cluster>`.
</details>

<details>
<summary><strong>5. Which command should you run before executing any mutating <code>kubectl apply</code> or <code>kubectl delete</code>?</strong></summary>

`kubectl config current-context` to verify you are targeting the intended cluster.
</details>

<details>
<summary><strong>6. True or False: K3d uses upstream etcd by default for its control-plane state store.</strong></summary>

False. K3d runs K3s, which defaults to SQLite rather than etcd (though etcd can be enabled for HA setups).
</details>

---

## Summary

- **Kind simulates multi-node clusters** using sibling Docker containers running `containerd`, `kubelet`, and `kube-proxy` on a shared Docker bridge.
- **Kubeconfig resolves `current-context`** to match a Cluster API endpoint with User TLS credentials before sending requests to `kube-apiserver`.
- **Context isolation prevents outages:** keep local clusters in separate `KUBECONFIG` files and use shell/programmatic context guards before mutating resources.
- **`extraPortMappings` bridges host ports** (`8080`/`8443`) to node ports (`80`/`443`) so local browsers can reach cluster Ingresses.
