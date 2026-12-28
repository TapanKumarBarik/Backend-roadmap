# Module 11: Production PaaS Deployment — Azure App Service for Containers, Zero-Downtime Slots, and Auto-TLS Ingress

<!-- hero: hld -->
**Track 02: Docker · Lesson 12 of 14** · Prerequisites: [Module 08 (Container Registries: ACR)](../08-container-registries-dockerhub-and-acr/README.md), [Module 10 (Deploy to ACI)](../10-deploy-to-azure-container-instances/README.md)

> [!sixty]
> 1. **Always set `WEBSITES_PORT` when your container does not listen on port 80.** Azure App Service's front-end proxy forwards to port 80 (or 8080) by default; omitting `WEBSITES_PORT` causes 503 Application Errors even when your app is healthy.
> 2. **Managed Layer 7 ingress gives you automatic HTTPS.** Unlike raw Layer 4 ACI, App Service terminates TLS at `*.azurewebsites.net` automatically.
> 3. **Disable slow `/home` SMB storage in stateless workloads.** Setting `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false` runs containers on fast local SSDs instead of networked CIFS shares.
> 4. **Use Deployment Slots for zero-downtime Blue/Green swaps.** Staging warms up and passes health probes before Azure atomically switches the production VIP with connection draining.
> 5. **Extend `WEBSITES_CONTAINER_START_TIME_LIMIT` for slow-booting images.** The default 230-second startup limit can kill heavy apps during cold pulls unless raised (up to 600s+).

## Roadmap

When you want managed HTTPS, automatic TLS certificates, and zero-downtime Blue/Green releases without managing NGINX or Kubernetes ingress yourself, Azure App Service for Containers handles the Layer 7 edge—provided you wire `WEBSITES_PORT`, storage, and slot swaps correctly.

After this lesson you will be able to:

- configure `WEBSITES_PORT`, `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false`, and `WEBSITES_CONTAINER_START_TIME_LIMIT` on a Linux Web App
- contrast App Service's managed Layer 7 auto-TLS ingress with raw Layer 4 ACI networking
- execute zero-downtime Blue/Green releases using Staging Deployment Slots and `az webapp deployment slot swap`
- stream container logs with `az webapp log tail` and clean up plans/apps to stop recurring charges

> [!key] Set `WEBSITES_PORT` to match your container's listening port, disable `/home` SMB storage (`WEBSITES_ENABLE_APP_SERVICE_STORAGE=false`) for stateless performance, and use Deployment Slots for zero-downtime swaps.

<!-- play: learn-docker-layer-lab -->

> [!TIP]
> **The Golden Rule of Web App for Containers Routing & Ingress**  
> Never deploy custom container images to Azure App Service without explicitly configuring the **`WEBSITES_PORT`** application setting. Azure App Service front doors route inbound TLS traffic strictly to port `80` (or `8080` if auto-detected). If your container listens on an alternative port (e.g., `3000`, `5000`, or `8000`) and `WEBSITES_PORT` is omitted, the container will start and run cleanly in the background, but the load balancer will time out and present users with a fatal **503 Service Unavailable ("Application Error")**. Always set `WEBSITES_PORT=<container-port>`, configure deployment slots for zero-downtime swaps, and enable filesystem container logging.

---

## 1. Visual Mental Models

### 1.1 App Service Compute Plan vs Web App Container Routing

> [!model] Think of **Azure App Service** as a managed hotel with a 24/7 concierge at the front door: the concierge handles HTTPS/TLS handshakes at `*.azurewebsites.net`, checks `WEBSITES_PORT` to know which room extension to ring, and uses a Staging suite to warm up new staff before swapping the front-desk phone line instantaneously.

An **App Service Plan** represents dedicated managed compute virtual machines. One or more **Web Apps** execute container instances on that compute, receiving traffic routed via Azure's front-end reverse proxy tier:

**Step 1: Edge TLS Termination & Port Forwarding**

```mermaid
flowchart TD
    Traffic["Public HTTPS<br/>api-prod.azurewebsites.net"] --> FrontDoor["Azure Front Door<br/>(TLS Termination)"]
    FrontDoor -->|"Encrypted Forward"| Proxy["Envoy / Kudu Proxy<br/>(:443 -> WEBSITES_PORT :8000)"]
    Proxy -->|"HTTP :8000"| App["payment-api (:8000)"]
```

**Step 2: Container Sandbox & ACR Image Pull**

```mermaid
flowchart TD
    ACR["Private ACR<br/>payment-api:v2.1.0"] -->|"AcrPull (Identity)"| Docker["Managed Docker Engine"]
    Docker --> App["Web App Container<br/>(payment-api)"]
    App --> Storage["/home (Optional CIFS)"]
```

---

### 1.2 Zero-Downtime Blue/Green Deployment Slots

Deployment slots eliminate cold-start downtime. New container images are warmed up in an isolated staging environment before traffic is swapped instantaneously via Azure DNS/VIP pointer switching:

**Step 1: Staging Warmup & Health Probe**

```mermaid
sequenceDiagram
    autonumber
    participant CI as CI/CD Pipeline
    participant Staging as Staging Slot
    participant ACR as Container Registry

    CI->>Staging: Deploy api:v2.0.0
    Staging->>ACR: Pull image layers
    Staging->>Staging: Probe localhost:8000/health -> 200 OK
    Note over Staging: Container warmed up, caches primed
```

**Step 2: Zero-Downtime VIP Slot Swap**

```mermaid
sequenceDiagram
    autonumber
    participant CI as CI/CD Pipeline
    participant LB as Azure Front End LB
    participant Slots as Prod & Staging Slots

    CI->>LB: az webapp deployment slot swap
    Note over LB: Instantaneous VIP pointer switch!
    LB->>Slots: Route Prod VIP -> v2.0.0, demote v1.0.0
    Note over CI,LB: Zero dropped packets, zero cold-start!
```

---

## 2. Configuration Taxonomy & Routing Matrix

### 2.1 Essential App Service Container Settings

> [!pitfall] Deploying a FastAPI/Express container listening on port `8000` or `3000` without setting `WEBSITES_PORT`: the container boots cleanly inside the sandbox, but Azure's health probe times out on port `80` after 230 seconds and serves `503 Service Unavailable` to every user.

| Setting Name | Configuration Type | Production Value | Architectural Consequence |
| :--- | :--- | :--- | :--- |
| `WEBSITES_PORT` | App Setting | `8000` (Matches application port) | **Mandatory.** Directs internal App Service proxy routing to the container port. |
| `WEBSITES_CONTAINER_START_TIME_LIMIT` | App Setting | `300` to `600` (Seconds) | Extends initialization timeout from default 230s for heavy container startup tasks. |
| `WEBSITES_ENABLE_APP_SERVICE_STORAGE` | App Setting | `false` | Disables slow SMB `/home` network shares; enhances IOPS performance by using local SSDs. |
| `DOCKER_ENABLE_CI` | App Setting | `true` | Activates automated deployment webhooks triggered upon new ACR image pushes. |
| `DOCKER_REGISTRY_SERVER_URL` | Container Config | `https://<acr-name>.azurecr.io` | Fully qualified URL of private enterprise registry. |
| `DOCKER_REGISTRY_SERVER_USERNAME` | Container Config | Managed Identity or ACR Admin | Credentials utilized by Kudu/App Service daemon to pull private images. |

---

### 2.2 App Service Plan Tiers Comparison

| Tier | Scale Out (Max Instances) | Deployment Slots? | Auto-Scaling? | Production Recommendation |
| :--- | :---: | :---: | :---: | :--- |
| **Basic (B1)** | Up to 3 | No | Manual only | Dev, testing, internal prototypes. |
| **Standard (S1)** | Up to 10 | Yes (5 slots) | Schedule & Metric-based | Production baseline with blue-green slot requirements. |
| **Premium v3 (P1v3)** | Up to 30 | Yes (20 slots) | Fast-scale, zone redundant | Mission-critical high-traffic microservices requiring NVMe SSDs. |

---

## 3. Production War Story: The Ingress Port Black Hole

### Incident Post-Mortem: 503 Service Unavailable During Black Friday Flash Sale

- **Incident Date:** November 2024
- **Root Cause:** A fintech startup containerized their core payment API (written in Go, listening on `:8080`). The Dockerfile included `EXPOSE 8080`, and the image was deployed to an Azure App Service `P1v3` Linux plan. However, the engineer failed to set the `WEBSITES_PORT` environment setting in the Azure portal.
- **The Failure Cascade:**
  1. The container started in 1.2 seconds, initialized its database connections, and printed: `[SERVER] Listening on 0.0.0.0:8080`.
  2. The Azure App Service frontend reverse proxy evaluated default routing rules, attempting to forward public requests to port `80`.
  3. Because nothing was listening on port `80` inside the container, TCP handshakes reset (`RST`).
  4. The frontend reverse proxy timed out after 230 seconds and returned standard Azure 503 "Application Error" pages to all inbound customers.
  5. The DevOps team spent 90 minutes debugging database connectivity and Dockerfile layers before discovering the missing routing key.

**Step 1: The Port :80 Black Hole (503 Error)**

```mermaid
sequenceDiagram
    autonumber
    participant User as Customer
    participant Proxy as Azure Edge (:443)
    participant App as Container (:8080)

    User->>Proxy: GET /pay
    Proxy->>App: TCP SYN -> Port :80 (Default)
    App--xProxy: TCP RST (Listening on :8080!)
    Proxy-->>User: 503 Service Unavailable
```

**Step 2: Diagnosis & `WEBSITES_PORT=8080` Fix**

```mermaid
sequenceDiagram
    autonumber
    participant Eng as DevOps Engineer
    participant Proxy as Azure Edge (:443)
    participant App as Container (:8080)

    Eng->>App: az webapp log tail ("Ready on :8080")
    Eng->>Proxy: Set WEBSITES_PORT=8080
    Proxy->>App: TCP SYN -> Port :8080
    App-->>Proxy: 200 OK (Payment Processed)
```

- **The Resolution:**
  1. Configured `az webapp config appsettings set --settings WEBSITES_PORT=8080`.
  2. Added deployment verification smoke-tests to CI/CD pipelines to validate that `WEBSITES_PORT` matches the container's exposed port.

---

## 4. Multi-Language Production Service Implementations

All containerized web services running in PaaS environments must dynamically bind to the injected `PORT` or `WEBSITES_PORT` environment variable and handle POSIX `SIGTERM` signals for graceful container shutdown.

### 4.1 Go Implementation
```go
// main.go — Resilient Cloud-Ready HTTP Service in Go
package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	// 1. Resolve port from environment (App Service injects WEBSITES_PORT or PORT)
	port := os.Getenv("WEBSITES_PORT")
	if port == "" {
		port = os.Getenv("PORT")
		if port == "" {
			port = "8080" // Local fallback
		}
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(fmt.Sprintf(`{"status":"ok","port":"%s","runtime":"azure-app-service"}`, port)))
	})

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"message":"Enterprise PaaS Container API online"}`))
	})

	server := &http.Server{
		Addr:         "0.0.0.0:" + port,
		Handler:      mux,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("[SERVER] Starting HTTP listener on 0.0.0.0:%s...", port)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("[FATAL] Server terminated: %v", err)
		}
	}()

	// 2. Handle Graceful Shutdown when App Service scales or swaps slots
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("[SHUTDOWN] Received termination signal. Draining active connections...")
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		log.Fatalf("[FATAL] Server forced to shutdown: %v", err)
	}
	log.Println("[SHUTDOWN] Container exited cleanly.")
}
```

---

### 4.2 Node.js / TypeScript Implementation
```typescript
// server.ts — Production TypeScript Web App for Azure Containers
import express, { Request, Response } from 'express';
import http from 'http';

const app = express();
const port = parseInt(process.env.WEBSITES_PORT || process.env.PORT || '8080', 10);

app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    port,
    platform: 'Azure App Service for Containers',
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    message: 'Production API Gateway Active',
    version: process.env.APP_VERSION || 'v1.0.0',
  });
});

const server = http.createServer(app);

server.listen(port, '0.0.0.0', () => {
  console.log(`[BOOT] Application container online and listening on 0.0.0.0:${port}`);
});

// Graceful termination handling
process.on('SIGTERM', () => {
  console.log('[SIGTERM] App Service requested shutdown. Closing server...');
  server.close(() => {
    console.log('[SHUTDOWN] HTTP connections drained. Process exiting.');
    process.exit(0);
  });
});
```

---

### 4.3 Python Implementation
```python
# app.py — FastAPI Production Service for Azure Web App for Containers
import os
import signal
import sys
import logging
from fastapi import FastAPI
import uvicorn

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("azure-app")

port = int(os.getenv("WEBSITES_PORT", os.getenv("PORT", "8000")))

app = FastAPI(title="Azure Container PaaS API")

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "port": port,
        "worker_pid": os.getpid(),
        "cloud": "azure-app-service"
    }

@app.get("/")
def read_root():
    return {"message": "Azure App Service Container Microservice Ready"}

def sigterm_handler(_signum, _frame):
    logger.info("[SIGTERM] Gracefully terminating Uvicorn worker...")
    sys.exit(0)

signal.signal(signal.SIGTERM, sigterm_handler)

if __name__ == "__main__":
    logger.info(f"[BOOT] Starting ASGI server on 0.0.0.0:{port}")
    uvicorn.run("app:app", host="0.0.0.0", port=port, log_level="info")
```

---

## 5. Practical Hands-On Verification CLI

Execute the following end-to-end commands to provision an App Service Plan, deploy a containerized application, set port routing, and stream live diagnostic logs:

```bash
# 1. Create dedicated App Service Plan on Linux compute
az appservice plan create \
  --resource-group learn-docker-rg \
  --name webapp-prod-plan \
  --is-linux \
  --sku B1 \
  --location eastus

# 2. Deploy Web App referencing private ACR container image
az webapp create \
  --resource-group learn-docker-rg \
  --plan webapp-prod-plan \
  --name "payment-gateway-$RANDOM" \
  --deploy-container-image-name "myacr.azurecr.io/payment/api:v1.0.0"

# 3. Configure ACR private credentials and explicit WEBSITES_PORT routing
ACR_PASS=$(az acr credential show --name myacr --query "passwords[0].value" -o tsv)

az webapp config container set \
  --resource-group learn-docker-rg \
  --name "payment-gateway-$RANDOM" \
  --container-image-name "myacr.azurecr.io/payment/api:v1.0.0" \
  --container-registry-url "https://myacr.azurecr.io" \
  --container-registry-user "myacr" \
  --container-registry-password "$ACR_PASS"

az webapp config appsettings set \
  --resource-group learn-docker-rg \
  --name "payment-gateway-$RANDOM" \
  --settings WEBSITES_PORT=8000 WEBSITES_ENABLE_APP_SERVICE_STORAGE=false

# 4. Enable container filesystem logging
az webapp log config \
  --resource-group learn-docker-rg \
  --name "payment-gateway-$RANDOM" \
  --docker-container-logging filesystem

# 5. Restart application to enforce new container topology
az webapp restart \
  --resource-group learn-docker-rg \
  --name "payment-gateway-$RANDOM"

# 6. Stream live container logs in real time
az webapp log tail \
  --resource-group learn-docker-rg \
  --name "payment-gateway-$RANDOM"

# Expected Log Stream:
# 2026-11-10T12:00:00.123Z INFO  - Pulling image: myacr.azurecr.io/payment/api:v1.0.0
# 2026-11-10T12:00:04.456Z INFO  - Image pull complete.
# 2026-11-10T12:00:05.789Z INFO  - Starting container for site
# 2026-11-10T12:00:07.012Z INFO  - Container started successfully.
# 2026-11-10T12:00:07.123Z INFO  - Initiating warmup request to container on port 8000...
# 2026-11-10T12:00:07.456Z INFO  - Container responded with HTTP 200 OK. Ready to receive traffic!

# 7. Probe public HTTPS endpoint (Verify automated TLS termination)
curl -i "https://payment-gateway-$RANDOM.azurewebsites.net/health"

# Expected Output:
# HTTP/1.1 200 OK
# Content-Type: application/json
# Date: Tue, 10 Nov 2026 12:00:08 GMT
#
# {"status":"ok","port":"8000","runtime":"azure-app-service"}

# 8. Clean up compute resources to prevent recurring charges
az webapp delete --resource-group learn-docker-rg --name "payment-gateway-$RANDOM"
az appservice plan delete --resource-group learn-docker-rg --name webapp-prod-plan --yes
```

---

## 6. Operational Validation Checkpoints

> [!cheatsheet] Azure App Service for Containers — Master Cheat Sheet
> ### Mandatory App Settings
> - [ ] `WEBSITES_PORT=8000` — tell App Service proxy which container port receives HTTP traffic
> - [ ] `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false` — disable slow `/home` SMB mount for stateless apps
> - [ ] `WEBSITES_CONTAINER_START_TIME_LIMIT=600` — raise startup probe timeout from 230s default
> ### Zero-Downtime Slots & Logs
> - [ ] `az webapp deployment slot swap --slot staging --target-slot production` — atomic VIP cutover
> - [ ] `az webapp log config --docker-container-logging filesystem` + `az webapp log tail`
> - [ ] `az webapp delete` + `az appservice plan delete` — stop App Service Plan billing

<details>
<summary>Checkpoint 1: Why does Azure App Service for Containers provide built-in HTTPS termination at `*.azurewebsites.net`, whereas raw ACI does not?</summary>

**Detailed Engineering Analysis:**  
- **Azure Container Instances (ACI):** Operates at Layer 4 (Transport Layer). ACI provisions a raw virtual network interface (vNIC) and directly forwards incoming TCP/UDP packets on published ports to the container process. It does not provide reverse proxying, TLS handshake offloading, or certificate management. Securing ACI with TLS requires running an internal sidecar (e.g., NGINX with certbot) or placing an Azure Application Gateway in front.
- **Azure App Service:** Operates as a fully managed Layer 7 (Application Layer) PaaS platform. Traffic routes through Microsoft's global front-end reverse proxy tier. Microsoft owns the root domain `azurewebsites.net` and issues wildcard TLS certificates automatically. The front-end proxy handles TLS handshakes, offloads encryption, and forwards decapsulated HTTP requests internally over an encrypted backbone to the container's designated `WEBSITES_PORT`.
</details>

<details>
<summary>Checkpoint 2: What is the purpose of setting `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false` in production container workloads?</summary>

**Detailed Engineering Analysis:**  
By default, Azure App Service mounts an Azure Files (SMB/CIFS) network share into the container's `/home` directory. This allows historical file-upload state to persist across container restarts. However, in modern cloud-native 12-factor architectures:
1. **Performance Degradation:** Networked SMB filesystem IO exhibits high latency ($>15\text{ms}$) and low IOPS, severely bottlenecking applications that perform local disk writes, logging, or SQLite operations.
2. **Container Immutability:** Cloud-native microservices must remain strictly stateless, persisting data to managed databases (PostgreSQL/CosmosDB) or Object Storage (Azure Blob Storage).

Disabling this setting (`WEBSITES_ENABLE_APP_SERVICE_STORAGE=false`) switches the container's writable layer to high-speed local host ephemeral SSD storage, decreasing container boot times and dramatically improving disk throughput.
</details>

<details>
<summary>Checkpoint 3: How does a Blue/Green deployment slot swap in Azure App Service guarantee zero dropped client connections?</summary>

**Detailed Engineering Analysis:**  
During an App Service deployment slot swap:
1. **Pre-Swap Warmup:** The platform boots the new container in the staging slot, checks `WEBSITES_PORT`, and issues HTTP warmup requests against configured health check paths until the application responds with `200 OK`.
2. **VIP Switching:** Rather than moving code or stopping containers, Azure's internal routing fabric updates its Software Defined Network (SDN) routing tables, atomically swapping the external Virtual IP (VIP) and host header mapping between Production and Staging.
3. **Connection Draining:** Existing in-flight TCP connections connected to the previous (old) production container are allowed to complete gracefully within a configured timeout window. Only newly initiated TLS handshakes are directed to the new container, resulting in true zero-downtime cutovers.
</details>

---

## Interview questions

> [!interview] "Your container works locally on port 8000 and starts in Azure App Service, yet every browser request returns `503 Service Unavailable`. What is the most common cause?"
> `WEBSITES_PORT` is missing or mismatched. App Service's front-end proxy probes port 80 (or 8080) by default; if the container listens on 8000 without `WEBSITES_PORT=8000`, the warmup probe fails and App Service returns 503.

> [!interview] "Why should you set `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false` for stateless containerized microservices?"
> By default, App Service mounts a networked Azure Files (SMB/CIFS) share to `/home`, which adds >15ms disk latency and degrades IOPS. Disabling it uses fast local ephemeral SSDs and enforces 12-factor statelessness.

> [!interview] "How does an App Service Deployment Slot swap achieve zero-downtime cutovers?"
> The new image boots and passes warmup health probes in the isolated `staging` slot first. When `slot swap` runs, Azure's SDN fabric atomically switches the external VIP mapping between `staging` and `production` while draining existing in-flight connections on the old instance.

## Quiz

1. Which App Service setting tells Azure's front-end proxy which port your container listens on?
   <details>
   <summary>Show answer</summary>

   **Answer:** `WEBSITES_PORT` (e.g., `WEBSITES_PORT=8000`).
   </details>

2. What is the default container startup probe timeout in Azure App Service before `WEBSITES_CONTAINER_START_TIME_LIMIT` is adjusted?
   <details>
   <summary>Show answer</summary>

   **Answer:** 230 seconds.
   </details>

3. True or false: Setting `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false` improves disk performance for stateless containers by avoiding the networked `/home` SMB share.
   <details>
   <summary>Show answer</summary>

   **Answer:** **True.**
   </details>

4. Which OSI layer does Azure App Service's `*.azurewebsites.net` ingress operate at to provide automatic HTTPS/TLS termination?
   <details>
   <summary>Show answer</summary>

   **Answer:** Layer 7 (Application Layer), unlike ACI which operates at Layer 4.
   </details>

5. Which App Service feature lets you warm up a new container version and cut over production traffic atomically with zero dropped connections?
   <details>
   <summary>Show answer</summary>

   **Answer:** Deployment Slots (`az webapp deployment slot swap`).
   </details>

6. Which command streams live container stdout/stderr logs from Azure App Service?
   <details>
   <summary>Show answer</summary>

   **Answer:** `az webapp log tail --resource-group <rg> --name <app>`.
   </details>

[Take the full 16-question interactive quiz](/practice/quiz/learn-docker-11-deploy-azure-app-service/)

## Summary

- Azure App Service for Containers provides managed Layer 7 ingress with automatic HTTPS termination at `*.azurewebsites.net`.
- Always configure `WEBSITES_PORT` to match your container's listening port to avoid `503` warmup failures.
- Set `WEBSITES_ENABLE_APP_SERVICE_STORAGE=false` for stateless containers to avoid slow SMB `/home` mounts.
- Use Deployment Slots for zero-downtime Blue/Green swaps, and delete both the Web App and App Service Plan when done testing.

## Curriculum Navigation

- [← Back to Module 10: Serverless Container Deployment (ACI)](../10-deploy-to-azure-container-instances/README.md)
- [Back to Docker & Containers Overview](../README.md)
- [Proceed to Module 12: NGINX Reverse Proxy & Load Balancing](../12-nginx-reverse-proxy-and-load-balancing/README.md)
