# Provisioning APIM & Importing a First API

<!-- hero: hld -->
**Track 19: API Management · Lesson 2 of 10** · Prerequisites: API Gateway Mental Model (`learn/19-api-management/00-api-gateway-concepts-and-where-apim-fits`), Container Apps External Ingress (`learn/06-azure-container-apps`), or AKS Ingress (`learn/07-aks`)

> [!sixty]
> 1. **Consumption is the learner's default SKU.** It provisions in minutes and bills per call (idling near zero), whereas Developer, Basic, Standard, and Premium bill continuously per hour and take 30–45+ minutes to create.
> 2. **Canceling a slow ARM create does not stop billing.** Aborting `az apim create` locally leaves the server-side deployment running; always use `--no-wait` and poll `provisioningState`.
> 3. **OpenAPI import auto-generates your API contract.** Importing an OpenAPI/Swagger spec creates the API facade, every method + URL-template operation, and the backend linkage in one step.
> 4. **`--path` and `--service-url` are unrelated strings.** APIM strips the gateway host and `--path` suffix, then appends the remaining operation path onto `--service-url`; extra subpaths on `serviceUrl` cause backend `404`s.
> 5. **Status codes separate gateway errors from backend errors.** A `401 Access Denied` means APIM rejected the missing/invalid subscription key; a `404` or `502` after key validation points to `serviceUrl` or backend routing.

> [!TIP]
> **The Golden Rule of Provisioning & Importing APIM:** Use the **Consumption** tier by default for learning and spiky workloads (delete any Developer/classic tier the same day), onboard routes via **OpenAPI** so operations match your backend contract, and keep **`--path` (consumer suffix)** strictly separate from **`--service-url` (backend origin)** so gateway `401`s and backend `404`s never get confused.

## Roadmap

In Lesson 00 you verified your subscription and mapped where APIM sits. Now you will provision a real APIM instance, import an API both from an OpenAPI specification and by hand, and learn to diagnose gateway `401`s versus backend `404`s immediately.

After this lecture you will be able to:
- Choose the right APIM tier (Consumption vs. Developer vs. Basic/Standard/Premium) based on billing shape, provisioning time, and required features.
- Provision a Consumption APIM instance and import an API using `az apim api import` or `az apim api create`.
- Predict the exact forwarded backend URL from `--path`, operation `url-template`, and `--service-url`.
- Diagnose `401 Access Denied` (gateway auth) separately from `404`/`502` (backend mapping or origin health).

> [!key]
> Default to `--sku-name Consumption` for fast, pay-per-call gateways, import contracts via OpenAPI, and keep `--path` (consumer suffix) separate from `--service-url` (backend origin).

<!-- play: token-bucket -->

---

## 1. Architectural Mental Model: Gateway Path Stripping, Tier Billing & OpenAPI Mapping

When a consumer calls your APIM gateway URL, APIM extracts the API's consumer-facing `--path` suffix, matches the operation template imported from OpenAPI (or defined manually), enforces the subscription key, and appends only the remaining operation path onto the backend `--service-url`:

**Step 1: Key Check & Route Matching**

```mermaid
flowchart TD
    Consumer["Consumer Request\nGET apim.azure-api.net/orders/42"]
    GateCheck{"Ocp-Apim-Subscription-Key\nvalid?"}
    Reject401["Gateway 401 Access Denied\n(Never reaches backend)"]
    RouteMatch["Match API (--path orders)\n& Operation (GET /42)"]

    Consumer --> GateCheck
    GateCheck -->|No| Reject401
    GateCheck -->|Yes| RouteMatch
```

**Step 2: Prefix Stripping & Origin Forwarding**

```mermaid
flowchart TD
    RouteMatch["Matched Operation\n(GET /42)"]
    StripJoin["Strip /orders prefix ->\nJoin with --service-url"]
    OriginOK["Correct serviceUrl:\nhttps://orders.aca.io/42 -> 200 OK"]
    Origin404["Wrong subpath in serviceUrl:\nhttps://orders.aca.io/bad/42 -> 404"]

    RouteMatch --> StripJoin
    StripJoin -->|Root origin| OriginOK
    StripJoin -->|Extra subpath| Origin404
```

### APIM tiers, and why Consumption is the learner's default

APIM comes in tiers ("SKUs") that differ in capacity model, features, and billing shape:

- **Consumption** — serverless, **pay per call**, scales to effectively zero when idle. No fixed hourly charge. Fastest to provision (minutes). Missing some features (no built-in dev portal on older configs, no VNet injection, no built-in cache), but perfect for learning and for genuinely spiky/low-volume APIs. **This is what most of this track uses.**
- **Developer** — a full-featured *non-production* instance (has the developer portal, VNet integration, caching) but **no SLA** and **bills continuously**. Slow to provision (**30-45 min**). Use it only when you specifically need a feature Consumption lacks (module 05's VNet integration, module 06's portal), and **delete it the same day**.
- **Basic / Standard / Premium** — production tiers with SLAs, increasing scale ("units"), and — in Premium — multi-region and VNet *injection*. All bill continuously. You won't need these to learn; know they exist and that they're the expensive end.

The mental model: **Consumption is a function-app-shaped bill (per execution); the classic tiers are a VM-shaped bill (per hour the thing exists).** You met exactly this trade-off in track 06 (Container Apps scale-to-zero vs. an AKS node pool that bills while idle in track 07). Same instinct applies.

### Provisioning is slow — plan for it

Creating an APIM instance is one of the slower operations in Azure. A Consumption instance takes a few minutes; a Developer/classic instance commonly takes **30 to 45 minutes** because Azure provisions dedicated gateway infrastructure and a publisher/portal stack behind it. This is normal and not a hung command. Use `--no-wait` and poll `provisioningState`, or kick it off and go do something else. Deleting a classic instance is also slow. Build this into your expectations so you don't cancel a create that's working fine.

### API, operation, backend — the three objects you're creating

Importing gives you three related things. An **API** in APIM is a named facade with a **path** (the URL suffix consumers use, e.g. `/orders`) and a **backend** (where APIM forwards, e.g. your Container App FQDN). Each API has **operations** — individual method+URL-template entries (`GET /orders/{id}`, `POST /orders`) that map to backend routes and are the unit you attach per-operation policies to. When you import an **OpenAPI (Swagger) spec**, APIM reads the spec and creates the API plus one operation per documented path/method automatically — this is the fastest, most faithful way to onboard an API, and it's why teams keep an OpenAPI document as the contract. You can also create an API by hand or as a "pass-through" that forwards everything under a path.

### The API URL suffix and the backend URL are different things

A constant source of confusion: the URL a consumer calls and the URL APIM forwards to are unrelated strings. Consumers call `https://<instance>.azure-api.net/<api-path>/<operation>`; APIM strips the gateway host + API path and forwards the rest to the **backend URL** (a.k.a. "web service URL" / `serviceUrl`) you configured — your Container App FQDN or AKS Ingress. So `--path orders` + backend `https://orders.<env>.azurecontainerapps.io` means `GET .../orders/42` reaches `https://orders.<env>.azurecontainerapps.io/42`. Getting the path/backend split wrong is the number-one cause of a first import returning 404s from the backend, and you'll deliberately break and fix exactly that in the exercises.

### Fronting a track-06/07 backend

The backend can be any HTTP endpoint APIM can reach. For now, the simplest is a Container App with **external** ingress (track 06) — its public FQDN is directly reachable, so APIM forwards to it with no networking setup. An AKS Service behind an **Ingress controller** (track 07) works identically: point the backend at the Ingress's public address (and set the `Host` header if the Ingress routes by host). This module keeps the backend **public** for simplicity; making it **internal-only** and reaching it privately over VNet integration is module 05's job — the more secure end state, but one thing at a time.

> [!model]
> Think of `--path` as the **storefront sign** on your gateway (`apim.azure-api.net/orders`) and `--service-url` as the **warehouse street address** (`https://orders.aca.io`). APIM strips the storefront sign (`/orders`) and hands the remaining room number (`/42`) to the warehouse—if you accidentally write `/orders` onto the warehouse street address too, the courier walks into a nonexistent `/orders/42` room (`404`).

> [!pitfall]
> **Ctrl-C on `az apim create` does not cancel Azure provisioning.** A Developer or Standard APIM create runs for 30–45 minutes server-side; pressing Ctrl-C locally only detaches your terminal while the instance finishes creating and starts billing continuously. Always use `--no-wait` and poll `provisioningState`.

---

## 2. Taxonomic Comparison & Command Reference

### APIM Tiers (SKUs) Comparison

| Dimension | Consumption | Developer | Basic / Standard / Premium |
| :--- | :--- | :--- | :--- |
| **Billing Shape** | Pay-per-call (idles ~zero) | Continuous fixed hourly rate | Continuous fixed hourly rate (per unit) |
| **Provisioning Time** | Minutes | 30–45 minutes | 30–45+ minutes |
| **SLA** | 99.95% | None (non-production only) | 99.95%–99.99% (multi-region in Premium) |
| **VNet / Built-in Cache / Portal** | No internal cache; no VNet injection | Full feature set (VNet + Portal + Cache) | Full (VNet injection in Developer/Premium) |
| **Track Guidance** | **Default for learning & spiky APIs** | Only for Modules 05–06; **delete same day** | Production workloads only |

### Gateway vs. Backend Failure Isolation

| Observation | Likely Plane | Root Cause | Verification Step |
| :--- | :--- | :--- | :--- |
| **`401 Access Denied`** | **APIM Gateway** | Missing or invalid `Ocp-Apim-Subscription-Key` | Check header name and key via `az apim subscription show` |
| **`404 Not Found` (key passed)** | **Backend / Path Mapping** | Mismatch between `--path`, operation `url-template`, and `--service-url` | Compare `serviceUrl` + operation suffix against backend routes |
| **`502 Bad Gateway`** | **Transport / Origin** | Backend unreachable, TLS mismatch, or bad `serviceUrl` hostname | `curl "$backend"` directly to verify backend health |

### Command Reference

| Command | What it does | Example |
|---|---|---|
| `az apim create` | Provision an APIM instance | see below |
| `az apim show` | Read instance state / URLs / SKU | `az apim show --name <inst> --resource-group rg-apim-m01 --query "{state:provisioningState, gw:gatewayUrl, sku:sku.name}" -o jsonc` |
| `az apim api import` | Create an API from an OpenAPI spec | see below |
| `az apim api create` | Create an API by hand (no spec) | `az apim api create --resource-group rg-apim-m01 --service-name <inst> --api-id orders --path orders --display-name "Orders" --service-url https://orders...azurecontainerapps.io` |
| `az apim api list` | List APIs on an instance | `az apim api list --resource-group rg-apim-m01 --service-name <inst> -o table` |
| `az apim api operation list` | List operations of an API | `az apim api operation list --resource-group rg-apim-m01 --service-name <inst> --api-id orders -o table` |
| `az apim api update` | Change an API's path/backend | `az apim api update --resource-group rg-apim-m01 --service-name <inst> --api-id orders --service-url https://correct-backend...` |

Flag-by-flag breakdowns:

`az apim create --name apim-m01-<unique> --resource-group rg-apim-m01 --location eastus --publisher-name "You" --publisher-email you@example.com --sku-name Consumption`
- `--name apim-m01-<unique>` — becomes the gateway host `<name>.azure-api.net`, so it must be **globally unique**. Append random digits.
- `--publisher-name` / `--publisher-email` — the API publisher shown in the developer portal and used for notification emails. Required even on Consumption.
- `--sku-name Consumption` — the tier. **Consumption = pay-per-call, provisions in minutes, idles free.** Swap to `Developer` only when you need a feature it lacks (and expect a 30-45 min create + a continuous bill).

`az apim api import --resource-group rg-apim-m01 --service-name apim-m01-<unique> --api-id petstore --path petstore --specification-format OpenApi --specification-url https://raw.githubusercontent.com/OAI/OpenAPI-Specification/main/examples/v3.0/petstore.yaml`
- `--api-id petstore` — the internal identifier for the API resource (used in later CLI calls and policy scoping).
- `--path petstore` — the **URL suffix** consumers use: `<gateway>/petstore/...`.
- `--specification-format OpenApi` — the spec dialect (also `Swagger` for 2.0, `Wadl`, etc.).
- `--specification-url` — where to fetch the spec; use `--specification-path` for a local file. APIM creates one operation per path/method in the spec.

`az apim api create --resource-group rg-apim-m01 --service-name <inst> --api-id orders --path orders --display-name "Orders API" --service-url https://orders.<env>.azurecontainerapps.io --protocols https`
- `--service-url` — the **backend URL** APIM forwards to (your Container App / AKS Ingress). Distinct from `--path`, which is the consumer-facing suffix.
- `--protocols https` — which schemes the gateway accepts for this API.

---

## 3. Production War Story Post-Mortem: Double-Suffix `serviceUrl` `404` & Runaway Classic Instance

| Field | Incident Details |
| :--- | :--- |
| **Severity** | **SEV-2** (Cutover Outage + \$1,400/mo Orphaned Classic Billing) |
| **Detection / Resolution Time** | Routing fixed in 14 minutes / Orphaned Developer instance discovered after 18 days |
| **Impact** | 100% of `/orders/*` traffic failed with backend `404` during cutover; an abandoned Developer instance billed continuously |

### What Happened

During onboarding of an `orders` microservice, an engineer launched `az apim create` on the `Developer` tier without `--no-wait`. Thinking the terminal froze after 20 minutes, they aborted with Ctrl-C and ran a second `az apim create` with a different name—leaving the first Developer instance provisioning in the background and billing around the clock. When the second instance finished, they configured `--path orders` AND set `--service-url` to `https://orders.env.azurecontainerapps.io/orders`, even though the Container App served routes from `/`. Every request through APIM passed key validation and hit the backend at `/orders/42` instead of `/42`, triggering backend `404`s.

**Phase 1: Misconfigured `serviceUrl` Subpath**

```mermaid
sequenceDiagram
    participant Client as API Consumer
    participant APIM as APIM (path=/orders)
    participant Backend as Orders App

    Client->>APIM: GET /orders/42 (Valid Key)
    APIM->>APIM: Strip /orders prefix
    APIM->>Backend: GET https://orders.aca.io/orders/42
    Backend-->>Client: 404 Not Found (serves GET /42)
```

**Phase 2: Root `serviceUrl` Fix**

```mermaid
sequenceDiagram
    participant Client as API Consumer
    participant APIM as APIM (path=/orders)
    participant Backend as Orders App

    Note over APIM,Backend: Fix via az apim api update --service-url root
    Client->>APIM: GET /orders/42 (Valid Key)
    APIM->>Backend: GET https://orders.aca.io/42
    Backend-->>Client: 200 OK
```

### Root Cause Analysis

1. **Conflating `--path` and `--service-url`**: Appending the API suffix onto `serviceUrl` doubled or shifted the backend path segment after APIM stripped `--path`.
2. **Aborting a synchronous ARM create**: Canceling `az apim create` locally does not cancel the server-side ARM deployment, creating a silent billing ghost.
3. **Wrong SKU for validation**: Using `Developer` instead of `Consumption` for an initial routing check incurred continuous hourly charges without need.

### The Fix & Architectural Hardening

- Corrected `serviceUrl` via `az apim api update` to the bare Container App origin, verified OpenAPI import alignment, and deleted the ghost Developer instance.
- Adopted `--sku-name Consumption` for non-portal/non-VNet dev instances and standardized `--no-wait` + `az apim show` polling loops in deployment scripts.

---

## 4. Multi-Language Production Implementation: Path-Mapping Simulator & Gateway Smoke Tester

Before cutting traffic over to a newly imported API, platform smoke tests must compute the effective forwarded URL (`serviceUrl` + operation path after stripping `--path`) and verify both unauthenticated rejection (`401`) and authenticated backend reachability (`200` vs `404`/`502`).

````carousel
```go
package apimsmoke

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"
)

type RouteSpec struct {
	GatewayBase string
	APIPath     string
	ServiceURL  string
	Operation   string
	SubKey      string
}

// EffectiveBackendURL mirrors APIM's strip-prefix-and-join behavior.
func EffectiveBackendURL(serviceURL, operationPath string) string {
	return strings.TrimRight(serviceURL, "/") + "/" + strings.TrimLeft(operationPath, "/")
}

func VerifyGatewayImport(ctx context.Context, spec RouteSpec) error {
	client := &http.Client{Timeout: 8 * time.Second}
	gatewayTarget := fmt.Sprintf("%s/%s/%s",
		strings.TrimRight(spec.GatewayBase, "/"),
		strings.Trim(spec.APIPath, "/"),
		strings.TrimLeft(spec.Operation, "/"),
	)

	// 1. Probe without subscription key: gateway must reject with 401
	noKeyReq, err := http.NewRequestWithContext(ctx, http.MethodGet, gatewayTarget, nil)
	if err != nil {
		return err
	}
	noKeyResp, err := client.Do(noKeyReq)
	if err != nil {
		return fmt.Errorf("gateway unreachable: %w", err)
	}
	noKeyResp.Body.Close()
	if noKeyResp.StatusCode != http.StatusUnauthorized {
		return fmt.Errorf("expected 401 without key, got %d", noKeyResp.StatusCode)
	}

	// 2. Probe with subscription key: distinguish gateway auth from backend 404/502
	authReq, err := http.NewRequestWithContext(ctx, http.MethodGet, gatewayTarget, nil)
	if err != nil {
		return err
	}
	authReq.Header.Set("Ocp-Apim-Subscription-Key", spec.SubKey)
	authResp, err := client.Do(authReq)
	if err != nil {
		return fmt.Errorf("authenticated gateway call failed: %w", err)
	}
	authResp.Body.Close()

	if authResp.StatusCode == http.StatusNotFound || authResp.StatusCode == http.StatusBadGateway {
		return fmt.Errorf("key passed but backend returned %d for forwarded URL %s",
			authResp.StatusCode, EffectiveBackendURL(spec.ServiceURL, spec.Operation))
	}
	if authResp.StatusCode != http.StatusOK {
		return fmt.Errorf("unexpected HTTP %d on authenticated route", authResp.StatusCode)
	}
	return nil
}
```
<!-- slide -->
```typescript
export interface ApimRouteConfig {
  gatewayUrl: string;
  apiPath: string;
  serviceUrl: string;
  operationPath: string;
  subscriptionKey: string;
}

export function computeForwardedBackendUrl(serviceUrl: string, operationPath: string): string {
  const base = serviceUrl.replace(/\/+$/, "");
  const suffix = operationPath.replace(/^\/+/, "");
  return `${base}/${suffix}`;
}

export async function verifyApiOnboarding(cfg: ApimRouteConfig): Promise<void> {
  const target = `${cfg.gatewayUrl.replace(/\/+$/, "")}/${cfg.apiPath.replace(/^\/+|\/+$/g, "")}/${cfg.operationPath.replace(/^\/+/, "")}`;

  // 1. Ensure gateway enforces subscription key
  const unauthResp = await fetch(target, { signal: AbortSignal.timeout(8000) });
  if (unauthResp.status !== 401) {
    throw new Error(`Expected gateway 401 without subscription key, got ${unauthResp.status}`);
  }

  // 2. Verify end-to-end forwarding with subscription key
  const authResp = await fetch(target, {
    headers: { "Ocp-Apim-Subscription-Key": cfg.subscriptionKey },
    signal: AbortSignal.timeout(8000),
  });

  if (authResp.status === 404 || authResp.status === 502) {
    const forwarded = computeForwardedBackendUrl(cfg.serviceUrl, cfg.operationPath);
    throw new Error(`Key accepted, but backend mapping failed (${authResp.status}) at ${forwarded}`);
  }
  if (!authResp.ok) {
    throw new Error(`Unexpected status ${authResp.status} for ${target}`);
  }
}
```
<!-- slide -->
```python
import urllib.error
import urllib.request


def effective_backend_url(service_url: str, operation_path: str) -> str:
    return f"{service_url.rstrip('/')}/{operation_path.lstrip('/')}"


def verify_api_import(
    gateway_url: str,
    api_path: str,
    service_url: str,
    operation_path: str,
    subscription_key: str,
) -> None:
    target = f"{gateway_url.rstrip('/')}/{api_path.strip('/')}/{operation_path.lstrip('/')}"

    # 1. Confirm unauthenticated request fails at gateway with 401
    try:
        with urllib.request.urlopen(target, timeout=8) as resp:
            raise AssertionError(f"Expected 401 without key, got {resp.status}")
    except urllib.error.HTTPError as err:
        if err.code != 401:
            raise AssertionError(f"Expected 401 without key, got {err.code}") from err

    # 2. Confirm valid key passes gateway and resolves on backend
    req = urllib.request.Request(target, headers={"Ocp-Apim-Subscription-Key": subscription_key})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            if resp.status != 200:
                raise RuntimeError(f"Unexpected status {resp.status}")
    except urllib.error.HTTPError as err:
        if err.code in (404, 502):
            forwarded = effective_backend_url(service_url, operation_path)
            raise RuntimeError(
                f"Gateway key passed, backend returned {err.code} for forwarded URL {forwarded}"
            ) from err
        raise
```
<!-- slide -->
```csharp
using System.Net;

public static class ApimImportSmokeTester
{
    public static string ComputeForwardedUrl(string serviceUrl, string operationPath) =>
        $"{serviceUrl.TrimEnd('/')}/{operationPath.TrimStart('/')}";

    public static async Task VerifyRouteAsync(
        HttpClient client,
        string gatewayUrl,
        string apiPath,
        string serviceUrl,
        string operationPath,
        string subscriptionKey,
        CancellationToken ct = default)
    {
        var target = $"{gatewayUrl.TrimEnd('/')}/{apiPath.Trim('/')}/{operationPath.TrimStart('/')}";

        using var unauthResp = await client.GetAsync(target, ct);
        if (unauthResp.StatusCode != HttpStatusCode.Unauthorized)
        {
            throw new InvalidOperationException($"Expected 401 without key, got {(int)unauthResp.StatusCode}.");
        }

        using var authReq = new HttpRequestMessage(HttpMethod.Get, target);
        authReq.Headers.Add("Ocp-Apim-Subscription-Key", subscriptionKey);
        using var authResp = await client.SendAsync(authReq, ct);

        if (authResp.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadGateway)
        {
            var forwarded = ComputeForwardedUrl(serviceUrl, operationPath);
            throw new InvalidOperationException(
                $"Subscription key passed, but backend returned {(int)authResp.StatusCode} for {forwarded}.");
        }

        authResp.EnsureSuccessStatusCode();
    }
}
```
````

---

## 5. Practical Hands-On Verification CLI Workflows

> **Heads-up on time:** exercise 1 with `--sku-name Consumption` completes in a few minutes. If you (optionally) try a Developer-tier instance, expect **30-45 minutes** — that's normal, not a hang. Poll `provisioningState`.

### 1. Provision a Consumption instance
```powershell
az group create --name rg-apim-m01 --location eastus
$apim = "apimm01$((Get-Random -Max 99999))"
az apim create --name $apim --resource-group rg-apim-m01 --location eastus `
  --publisher-name "You" --publisher-email you@example.com --sku-name Consumption
az apim show --name $apim --resource-group rg-apim-m01 --query "{state:provisioningState, gw:gatewayUrl, sku:sku.name}" -o jsonc
```

**Expected Output:**
```json
{
  "gw": "https://apimm0112345.azure-api.net",
  "sku": "Consumption",
  "state": "Succeeded"
}
```
> Verify: wait for `provisioningState` to read `Succeeded`. Record the `gatewayUrl`.

### 2. Deploy the backend (reuse track 06)
```powershell
az containerapp env create --name env-m01 --resource-group rg-apim-m01 --location eastus
az containerapp create --name orders --resource-group rg-apim-m01 --environment env-m01 `
  --image mcr.microsoft.com/k8se/quickstart:latest --target-port 80 --ingress external
$backend = "https://" + (az containerapp show --name orders --resource-group rg-apim-m01 --query properties.configuration.ingress.fqdn -o tsv)
curl -i "$backend"
```

**Expected Output:**
```text
HTTP/1.1 200 OK
...
```
> Verify: confirm a `200` directly from the backend before putting APIM in front of it.

### 3. Import a public OpenAPI spec (fast win)
```powershell
az apim api import --resource-group rg-apim-m01 --service-name $apim --api-id petstore --path petstore `
  --specification-format OpenApi `
  --specification-url https://raw.githubusercontent.com/OAI/OpenAPI-Specification/main/examples/v3.0/petstore.yaml
az apim api operation list --resource-group rg-apim-m01 --service-name $apim --api-id petstore -o table
```

**Expected Output:**
```text
Method    Name           UrlTemplate
--------  -------------  ---------------
GET       listPets       /pets
POST      createPets     /pets
GET       showPetById    /pets/{petId}
```
> Verify: multiple operations were created automatically from the spec's paths.

### 4. Create an API that fronts your own backend
```powershell
az apim api create --resource-group rg-apim-m01 --service-name $apim --api-id orders --path orders `
  --display-name "Orders API" --service-url $backend --protocols https
az apim api operation create --resource-group rg-apim-m01 --service-name $apim --api-id orders `
  --url-template "/" --method GET --display-name "Get root" --operation-id get-root
```

### 5. Call through the gateway
Consumption APIs still require a subscription key by default. Get the built-in "all-access" subscription key, then call:
```powershell
$key = az apim subscription show --resource-group rg-apim-m01 --service-name $apim --sid master --query primaryKey -o tsv
$gw = az apim show --name $apim --resource-group rg-apim-m01 --query gatewayUrl -o tsv
curl -i -H "Ocp-Apim-Subscription-Key: $key" "$gw/orders/"
```

**Expected Output:**
```text
HTTP/1.1 200 OK
...
```
> Verify: a `200` that matches the backend's response proves the full path: consumer → gateway → backend → back.

### 6. Prove the key is enforced
Repeat the call **without** the header:
```powershell
curl -i "$gw/orders/"
```

**Expected Output:**
```text
HTTP/1.1 401 Access Denied
{"statusCode":401,"message":"Access denied due to missing subscription key. Make sure to include subscription key when making requests to an API."}
```
> Verify: expect `401 Access Denied` with a message about a missing subscription key. This is the first thing APIM added that the raw FQDN never had.

### 7. Diagnose and fix: wrong path/backend split → 404 from backend
Break it deliberately by pointing the backend at a wrong sub-path:
```powershell
az apim api update --resource-group rg-apim-m01 --service-name $apim --api-id orders `
  --service-url "$backend/does-not-exist"
curl -i -H "Ocp-Apim-Subscription-Key: $key" "$gw/orders/"
```

**Expected Output:**
```text
HTTP/1.1 404 Not Found
...
```
You now get a **404 or 502 that originates from the backend**, not from APIM — the tell is that the key check passed (no 401) but the path doesn't exist on the backend. **Diagnose** by comparing the effective forwarded URL (`serviceUrl` + remainder after the API path) to what the backend actually serves. **Fix** by restoring the correct backend:
```powershell
az apim api update --resource-group rg-apim-m01 --service-name $apim --api-id orders --service-url $backend
curl -i -H "Ocp-Apim-Subscription-Key: $key" "$gw/orders/"
```
> Verify: confirm the `200` returns. Lesson: `401` = gateway auth; `404`/`5xx` after a passing key = look at the path/backend mapping, not the key.

### 8. Inspect the API as data
Dump the API definition and locate the fields you set:
```powershell
az apim api show --resource-group rg-apim-m01 --service-name $apim --api-id orders -o jsonc
```

**Expected Output:**
```json
{
  "name": "orders",
  "path": "orders",
  "serviceUrl": "https://orders.<env>.azurecontainerapps.io",
  "subscriptionRequired": true
}
```
> Verify: locate `path`, `serviceUrl`, and `subscriptionRequired`. These three fields are the skeleton of every API you'll build.

### 9. Cleanup
```powershell
az group delete --name rg-apim-m01 --yes --no-wait
```
> Verify: the Consumption instance idles cheap, but delete it anyway. **If you created a Developer-tier instance to experiment, deleting it is essential** — that one bills continuously.

### Independent Challenge

Provision a fresh Consumption APIM instance and, without using the CLI's `import` shortcut this time, hand-build an API that fronts a **new** Container App you deploy (external ingress, track 06) — create the API, add at least two operations with proper `url-template` and methods, wire the backend URL, and prove an authenticated call reaches the backend while an unauthenticated one is rejected. Then export/inspect the resulting API definition and compare its shape to the auto-generated Petstore API from the exercises: note what importing an OpenAPI spec gave you "for free" that you had to specify by hand. This draws on **module 00** (the request-path model) and **track 06** (deploying the backend). Delete the resource group — and, critically, the APIM instance — when finished.

<details><summary>Stuck? One hint</summary>

The two failure modes to distinguish are (a) a **401 from APIM** (missing/invalid subscription key — a gateway-side auth problem) and (b) a **404/5xx from the backend** (the request got past the gateway but the forwarded path doesn't exist on the backend — a `path`/`serviceUrl` mapping problem). Reproduce each on purpose so you can tell them apart instantly; that single skill saves you the most time in every later module.

</details>

---

## 6. Common Mistakes & Troubleshooting

- **Cancelling a slow create.** A Developer/classic `az apim create` legitimately takes 30-45 minutes. Poll `provisioningState`; don't assume it hung and retry (you'll just start a second slow create).
- **Non-unique instance name.** `--name` becomes the global `azure-api.net` hostname; a name collision fails the create. Append random digits.
- **Path vs. backend-URL confusion.** `--path` is the consumer-facing suffix; `--service-url` is where APIM forwards. Mixing them up yields 404s from the backend even though the gateway/key are fine.
- **Forgetting the subscription key.** By default APIs require a key; calling without `Ocp-Apim-Subscription-Key` returns 401. That's not a bug — it's the gateway doing its job (you can disable it per-API with `subscriptionRequired`, but usually you don't want to).
- **Cost pitfall — spinning up Developer/Standard "just to try it."** Those bill continuously and are slow to both create and delete. Use **Consumption** for every exercise that doesn't specifically require a classic-only feature, and when you must use Developer, **delete it the same day**. A forgotten classic instance is the most common surprise APIM bill.
- **Region availability.** Consumption isn't offered in every region. If `--sku-name Consumption` errors, pick a supported region (e.g. `eastus`, `westeurope`) rather than switching tiers.

---

## 7. Operational Validation Checkpoints

<details><summary><strong>Checkpoint 1: Handling Long-Running Classic APIM Provisioning</strong></summary>

A Developer, Basic, Standard, or Premium APIM deployment legitimately runs for 30–45 minutes while Azure allocates dedicated gateway infrastructure. Rather than canceling or re-running `az apim create`, check `az apim show --query provisioningState -o tsv` (`Creating` vs `Succeeded`)—canceling locally leaves the server-side ARM deployment running and billing.

</details>

<details><summary><strong>Checkpoint 2: Isolating Gateway `401` vs. Backend `404` After API Import</strong></summary>

If a request returns `401 Access Denied`, the gateway rejected the missing or invalid `Ocp-Apim-Subscription-Key` header before forwarding anything. If a request passes with a valid key and returns `404`, inspect `path` + operation `url-template` vs. `serviceUrl` via `az apim api show`—an extraneous subpath on `serviceUrl` is the most common cause.

</details>

<details><summary><strong>Checkpoint 3: Enforcing Consumption SKU Discipline</strong></summary>

Only provision Developer or Standard/Premium tiers when explicitly validating VNet integration (Module 05), the Developer Portal (Module 06), or built-in response caching. Default every other environment to `--sku-name Consumption` so idle gateways cost zero fixed hourly compute, and schedule same-day deletion for any temporary Developer instance.

</details>

---

> [!cheatsheet] Provisioning APIM & Importing a First API — Master Cheat Sheet
> ### 1. SKU Selection & Provisioning
> - **Consumption:** Pay-per-call, provisions in minutes, idles near zero (default for learning).
> - **Developer:** No SLA, continuous hourly billing, 30–45 min create (use only for VNet/Portal labs, delete same day).
> - `az apim create --sku-name Consumption --no-wait`: Start provisioning without blocking.
>
> ### 2. API Onboarding & Path Mapping
> - `az apim api import --specification-format OpenApi`: Auto-create API + all operations from spec.
> - **Forwarded URL rule:** `serviceUrl` + (`requestPath` minus `--path`).
> - `401 Access Denied` = missing/invalid `Ocp-Apim-Subscription-Key` at gateway.
> - `404` / `502` after key passes = check `serviceUrl` and backend route mapping.
>
> ### 3. Provisioning & Verification Checklist
> - [ ] Instance `name` is globally unique (`<name>.azure-api.net`)
> - [ ] `provisioningState` confirmed `Succeeded` before importing APIs
> - [ ] Unauthenticated request verified to return `401` at gateway
> - [ ] Authenticated request verified to return `200` with clean `serviceUrl`

---

## Interview questions

> [!interview]
> **When should you choose APIM Consumption tier versus Developer or Standard/Premium tiers?**  
> Choose **Consumption** for spiky, low-volume, or serverless APIs where pay-per-call billing and fast provisioning matter and you don't need VNet injection or the built-in developer portal. Choose **Developer** for non-production validation of VNet integration, caching, or the developer portal (remembering it bills continuously), and **Standard/Premium** for production SLAs, dedicated capacity units, or multi-region/VNet injection.

> [!interview]
> **An API consumer calls `GET https://my-apim.azure-api.net/orders/42` and receives `404 Not Found` even though their subscription key is valid. Where is the bug?**  
> Because the subscription key passed, APIM did not reject the call with `401`; the `404` came from the backend or path mapping. The most common cause is putting `/orders` on both `--path` and `--service-url` (so APIM strips `/orders` and forwards `/42` to `https://backend/orders/42`), or an operation `url-template` that doesn't match the backend's actual route.

> [!interview]
> **Why is importing an OpenAPI specification preferred over manually creating APIM operations?**  
> `az apim api import` parses the OpenAPI contract and atomically generates the API facade and every method + URL-template operation, keeping the gateway contract synchronized with backend code and preventing manual typos in path parameters or HTTP verbs.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Provisioning APIM & Importing a First API Quiz](/practice/quiz/learn-apim-01-provisioning-importing/).

<details>
<summary><strong>1. Contrast the billing shape of the Consumption tier vs. Developer/classic tiers.</strong></summary>

Consumption is **pay-per-call** and idles near zero (function-app-shaped billing), whereas Developer, Basic, Standard, and Premium **bill continuously** per hour for provisioned capacity (VM-shaped billing).
</details>

<details>
<summary><strong>2. Roughly how long does a Developer or classic APIM instance take to provision, and what happens if you press Ctrl-C?</strong></summary>

30–45 minutes. Pressing Ctrl-C only detaches your local CLI; the server-side ARM deployment continues running and will start billing once complete.
</details>

<details>
<summary><strong>3. What three objects does importing an OpenAPI spec create in APIM?</strong></summary>

An **API** facade (with `--path`), its **operations** (one per method + URL template), and the **backend** linkage (`serviceUrl`).
</details>

<details>
<summary><strong>4. If <code>--path</code> is <code>orders</code> and <code>--service-url</code> is <code>https://orders.aca.io</code>, what URL does the backend receive for <code>GET /orders/42</code>?</strong></summary>

`https://orders.aca.io/42` — APIM strips the gateway host and `/orders` prefix, then appends `/42` onto `serviceUrl`.
</details>

<details>
<summary><strong>5. You call through the gateway and receive <code>401 Access Denied</code>. Is that a gateway or backend issue?</strong></summary>

A **gateway** issue — the request was missing a valid `Ocp-Apim-Subscription-Key` header and never reached the backend.
</details>

<details>
<summary><strong>6. Why should you test a Developer-tier APIM instance only when needed and delete it the same day?</strong></summary>

Because Developer tier bills continuously at a fixed hourly rate regardless of whether any traffic flows through it.
</details>

---

## Summary

- **SKU choice controls cost and speed:** Consumption provisions in minutes and bills per call; Developer/classic tiers take 30–45 minutes and bill continuously.
- **OpenAPI import is the fastest onboarding path:** it creates the API and all operations directly from your contract.
- **Path stripping is predictable:** APIM removes `--path` and appends the remaining operation path to `--service-url`.
- **Error codes isolate planes:** `401` indicates gateway subscription-key rejection, while `404`/`502` after key validation points to backend mapping or origin reachability.

---

## 8. Next

[02-api-versioning-and-revisions](../02-api-versioning-and-revisions/README.md) — now that an API exists, learn to evolve it safely: version sets and versioning schemes for breaking changes, revisions for non-breaking iteration, and a deprecation strategy.
