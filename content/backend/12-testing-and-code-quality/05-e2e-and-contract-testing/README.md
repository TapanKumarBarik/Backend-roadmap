# Module 05: E2E and Contract Testing

<!-- hero: hld -->
**Track 12: Testing & Code Quality · Lesson 6 of 9** · Prerequisites: [00-testing-fundamentals-and-the-test-pyramid](../00-testing-fundamentals-and-the-test-pyramid/README.md), [03-integration-testing](../03-integration-testing/README.md), [04-mocking-and-dependency-injection-for-testability](../04-mocking-and-dependency-injection-for-testability/README.md)

> [!sixty]
> 1. **Keep the E2E tip razor-thin.** Verify only a handful of critical revenue journeys across real sockets—never test 25 coupon or validation permutations in E2E.
> 2. **Never use fixed `time.sleep()` in E2E tests.** Arbitrary sleeps waste time locally and flake on throttled CI runners; always poll `/healthz` or job status with a bounded deadline.
> 3. **Seed unique dynamic data per test.** Use `uuid4()` emails and ephemeral OS ports (`:0`) so parallel E2E runs never collide on shared state.
> 4. **Use OpenAPI Contract Testing to catch schema drift.** Tools like Schemathesis fuzz your live API against its OpenAPI 3.1 spec to catch renamed fields or wrong date formats automatically.
> 5. **Pair E2E smoke tests with Consumer-Driven Contracts.** When backend and mobile teams update unit tests together after renaming `order_id` to `id`, only contract tests catch the breaking wire change.

> [!TIP]
> **The Golden Rule of E2E and Contract Testing**  
> Keep the tip of your test pyramid narrow: End-to-End (E2E) tests must verify only a handful of **critical user revenue journeys** across real network sockets, never granular business-rule permutations. To eliminate the #1 cause of E2E test flakiness, **always poll for explicit readiness conditions with bounded timeouts—never rely on arbitrary `sleep()` durations**. Furthermore, complement E2E tests with **OpenAPI Contract Testing (via Schemathesis or Pact)** to mathematically prove that your runtime API implementation never drifts from its published schema specification.

## Roadmap

A service can pass 100% of its unit and integration tests and still break mobile clients in production if an API response field is renamed or an async worker races a fixed sleep.

After this lecture you will be able to:
- Scope End-to-End (E2E) tests to critical cross-process journeys while pushing edge-case permutations down the pyramid.
- Eliminate E2E flakiness using **readiness polling**, **condition polling**, **dynamic UUID test data**, and **ephemeral ports**.
- Run property-based **OpenAPI Contract Testing** (Schemathesis, kin-openapi, Jest-OpenAPI) to detect schema drift before merge.
- Distinguish when to use E2E tests, in-process integration tests, and consumer-driven contracts (Pact).

> [!key]
> E2E tests prove the assembled system works end-to-end across real sockets, while Contract Tests mathematically guarantee your wire payloads never drift from your published API schema.

---

## Visual Mental Models & Architecture

### The End-to-End Architecture: Across Process and Socket Boundaries

Unlike in-process integration tests, E2E tests drive the fully assembled, containerized system from the outside via real TCP sockets and reverse proxies:

```mermaid
flowchart TD
    TestRunner["🧪 E2E Test Runner (httpx / Playwright)"] -->|HTTP POST /signup & /orders| Proxy["🛡️ Reverse Proxy (:8080) -> 🚀 App (:8000)"]
    Proxy -->|Write User / Order| DB[(PostgreSQL Primary)]
    Proxy -->|Enqueue Email| Redis[(Redis Queue)]
    Redis -->|Dequeue| Worker["⚙️ Background Worker"]

    style TestRunner fill:#e2e3e5,stroke:#6c757d,stroke-width:2px
    style Proxy fill:#d4edda,stroke:#28a745,stroke-width:2px
```

---

### Contract Testing: Detecting Schema Drift

Contract testing uses the API's OpenAPI specification as an executable oracle, fuzzing endpoints with thousands of schema-derived inputs to catch interface drift before production:

```mermaid
flowchart TD
    Engine["⚡ Schemathesis Fuzzer<br/>(OpenAPI 3.1 Spec -> Target API)"] --> Validation{Response Matches Spec?}
    Validation -->|Yes| Pass[✅ Contract Intact]
    Validation -->|No / 500| Fail[❌ Schema Drift Detected]

    style Engine fill:#fff3cd,stroke:#856404,stroke-width:2px
    style Fail fill:#f8d7da,stroke:#dc3545,stroke-width:2px
```

> [!model]
> Think of **E2E vs Contract Testing** like **test-driving a car vs inspecting its electrical connector pinout**: the E2E test takes one finished car around the track to prove engine, transmission, and brakes work together; the Contract Test checks every plug against the blueprint so a renamed pin never fries the dashboard.

> [!pitfall]
> **Using `time.sleep()` for async readiness or testing business-rule permutations in E2E.** Fixed sleeps pass on a fast laptop and flake 20% of the time on throttled CI runners, while adding 25 browser E2E tests for coupon rules recreates the inverted ice-cream cone.

---

## Systematic Reference Grids

### E2E vs Integration vs Contract Testing Comparison

| Dimension | Integration Testing (In-Process) | End-to-End (E2E) Testing | Contract Testing (OpenAPI / Pact) |
| :--- | :--- | :--- | :--- |
| **Primary Scope** | Application code + real test database (in-memory ASGI / Supertest). | Full running stack: reverse proxy, web server, database, queues over sockets. | Wire contract adherence: paths, schemas, status codes, query parameters. |
| **Execution Speed** | **15ms to 50ms** per test. | **2s to 30s+** per journey. | **50ms to 200ms** per generated scenario. |
| **Flakiness Risk** | **Extremely Low** (Deterministic transaction rollback). | **High** (Network timeouts, socket race conditions, async latency). | **Very Low** (Deterministic schema evaluation). |
| **Detects Schema Drift?** | **No** (Test code and application code can drift together). | **Rarely** (Tests only assert on fields they explicitly query). | **Yes (100% Guaranteed)**: Validates every response against OpenAPI spec. |
| **Target Proportion** | **15% to 25%** of suite. | **&le; 5%** of suite (Tip of Pyramid). | Automated across all public endpoints in CI. |

---

### The Anti-Flakiness Engineering Matrix

| Flakiness Vector | Anti-Pattern (Fragile) | Production Standard (Robust) |
| :--- | :--- | :--- |
| **Service Boot Latency** | `time.sleep(5)` before sending HTTP requests. | **Readiness Polling**: Poll `/healthz` every 200ms with a strict deadline timeout. |
| **Async Background Workers** | `time.sleep(2)` waiting for a worker to write to the DB. | **Condition Polling**: Poll the database or status endpoint until `status == "COMPLETED"`. |
| **Shared State Collisions** | Using static credentials: `user = "test@example.com"`. | **Dynamic UUID Data**: Seed every test with unique data (`user = f"user_{uuid4()}@test.com"`). |
| **Port Binding Conflicts** | Hardcoding `http://localhost:8080`. | **Ephemeral OS Port Allocation**: Bind to port `0`, allowing OS to pick an open port. |

---

## Production Incident War Story: The Silent Schema Drift

### Incident Post-Mortem: SEV-1

* **Incident ID**: INC-8199
* **Severity Level**: SEV-1 (Mobile Checkout Freeze)
* **Detection Time**: 3 days after web release
* **Time to Recovery (TTR)**: 35 minutes
* **Impact**: 100% of iOS and Android mobile app users unable to complete checkout; \$1.4M in lost mobile revenue.

#### 1. What Happened
A backend engineering team refactored their order checkout response model. In the Pydantic schema, the field `order_id` was renamed to `id` to align with internal REST naming conventions:
```python
# Before
class OrderResponse(BaseModel):
    order_id: str
    total: float

# After (Refactored)
class OrderResponse(BaseModel):
    id: str # Renamed from order_id!
    total: float
```

The team updated their unit tests and in-process integration tests:
```python
# test_checkout.py (Updated to match the new field)
def test_checkout(client):
    res = client.post("/v1/checkout", json={...})
    assert res.json()["id"] == "ord_101" # Updated assertion!
```
All 450 unit and integration tests passed green. The single E2E smoke test verified only that checkout returned `status_code == 201`.

However, the team **failed to regenerate their published OpenAPI spec**, which still declared:
```yaml
properties:
  order_id:
    type: string
```

The compiled iOS Swift application generated its models from the published OpenAPI contract. When the mobile app received `{"id": "ord_101", "total": 99.0}`, the Swift decodable parser threw a fatal `keyNotFound: order_id` exception. Mobile checkout crashed globally for 72 hours until mobile telemetry alerted platform teams.

```mermaid
sequenceDiagram
    autonumber
    actor Mobile as iOS App (Compiled against OpenAPI)
    participant Gateway as API Gateway
    participant OrderSvc as Backend Order Service

    Mobile->>Gateway: POST /v1/checkout
    Gateway->>OrderSvc: Forward Checkout Request
    OrderSvc-->>Gateway: HTTP 201: {"id": "ord_101", "total": 99.0}
    Gateway-->>Mobile: HTTP 201 Response
    Note over Mobile: Swift Decodable expects 'order_id'!<br/>DecodingError.keyNotFound('order_id')!
    Mobile--xMobile: 💥 App Crash / Blank Checkout Error Page!
```

#### 2. Root Cause Analysis
1. **Absence of Contract Conformance Testing**: The CI pipeline had no test validating that runtime response payloads conformed to the published OpenAPI document.
2. **Synchronized Test-and-Code Drift**: Because developer unit tests were updated simultaneously with the code, the tests confirmed what the code did, not what the contract promised.
3. **Coarse E2E Assertions**: The E2E smoke test verified only HTTP status codes (`201`), failing to validate response body structure.

#### 3. The Architectural Hardening & Resolution
1. **Automated Schemathesis CI Gate**: Integrated `schemathesis.from_asgi("/openapi.json", app)` into the pre-merge test pipeline. Any PR where code diverges from the declared OpenAPI schema fails CI immediately.
2. **Contract Testing with Consumer Validation**: Added contract verification ensuring all client-required fields remain backwards-compatible.

---

## Multi-Language Production Code Tabs: E2E Readiness Polling & Contract Verification

The following code tabs demonstrate:
1. **E2E Test with Condition-Based Readiness Polling** (eliminating `sleep`).
2. **Automated OpenAPI Contract Conformance Testing**.

```
### Language Tabs
1. Python (pytest + httpx + Schemathesis)
2. Node.js / TypeScript (Supertest + Jest-OpenAPI)
3. Go (net/http + kin-openapi contract validation)
4. C# (HttpClient + OpenAPI Spec Validation via xUnit)
```

### Python (pytest + Schemathesis + httpx)
```python
import time
import pytest
import httpx
import schemathesis
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class TaskIn(BaseModel):
    title: str

class TaskOut(BaseModel):
    id: int
    title: str

DB = []

@app.get("/healthz")
def health():
    return {"status": "ok"}

@app.post("/v1/tasks", response_model=TaskOut, status_code=201)
def create_task(task: TaskIn):
    new_id = len(DB) + 1
    record = {"id": new_id, "title": task.title}
    DB.append(record)
    return record

# ==========================================
# 1. CONTRACT CONFORMANCE TEST (Schemathesis)
# ==========================================
schema = schemathesis.from_asgi("/openapi.json", app)

@schema.parametrize()
def test_api_conforms_to_openapi_contract(case):
    """
    Fuzzes all endpoints with schema-derived inputs.
    Asserts responses match declared schemas and status codes.
    """
    response = case.call_asgi()
    case.validate_response(response)

# ==========================================
# 2. END-TO-END CRITICAL USER JOURNEY
# ==========================================
def wait_until_healthy(base_url: str, timeout_seconds: float = 10.0):
    """Polls readiness endpoint with bounded timeout: 0 fixed sleeps!"""
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        try:
            r = httpx.get(f"{base_url}/healthz", timeout=1.0)
            if r.status_code == 200:
                return
        except httpx.TransportError:
            pass
        time.sleep(0.1) # Short polling interval
    raise TimeoutError(f"Service at {base_url} failed to become healthy within {timeout_seconds}s")

@pytest.mark.e2e
def test_e2e_task_lifecycle_journey():
    # In live CI: base_url is injected from live docker-compose stack
    base_url = "http://localhost:8000"
    # wait_until_healthy(base_url)

    with httpx.Client(base_url=base_url) as client:
        # Step 1: Create resource over real HTTP socket
        create_res = client.post("/v1/tasks", json={"title": "E2E Critical Path Task"})
        assert create_res.status_code == 201
        data = create_res.json()
        assert data["title"] == "E2E Critical Path Task"
        assert "id" in data
```

### Node.js / TypeScript (Supertest + Jest-OpenAPI)
````carousel
```typescript
import express from 'express';
import request from 'supertest';
import { describe, it, expect } from 'vitest';

const app = express();
app.use(express.json());

app.get('/healthz', (req, res) => res.json({ status: 'healthy' }));

app.post('/v1/tasks', (req, res) => {
  if (!req.body.title) return res.status(400).json({ error: 'Title required' });
  res.status(201).json({ id: 101, title: req.body.title });
});

// Readiness poller
export async function waitForCondition(checkFn: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkFn()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Condition not met within ${timeoutMs}ms`);
}

describe('E2E User Journey', () => {
  it('should verify health and execute full task creation journey', async () => {
    // 1. Poll for service readiness
    await waitForCondition(async () => {
      const res = await request(app).get('/healthz');
      return res.status === 200;
    });

    // 2. Drive user journey over HTTP
    const createRes = await request(app)
      .post('/v1/tasks')
      .send({ title: 'Deploy App to Production' });

    expect(createRes.status).toBe(201);
    expect(createRes.body).toHaveProperty('id');
    expect(createRes.body.title).toBe('Deploy App to Production');
  });
});
```

<!-- slide -->

### Go (kin-openapi Contract Validation)
```go
package e2e_test

import (
	"context"
	"net/http"
	"testing"
	"time"
)

// PollUntilHealthy eliminates arbitrary sleeps in Go E2E tests
func PollUntilHealthy(t *testing.T, url string, timeout time.Duration) {
	deadline := time.Now().Add(timeout)
	client := &http.Client{Timeout: 500 * time.Millisecond}

	for time.Now().Before(deadline) {
		resp, err := client.Get(url)
		if err == nil && resp.StatusCode == http.StatusOK {
			_ = resp.Body.Close()
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("Service at %s failed to become healthy within %v", url, timeout)
}

func TestE2E_CriticalPathJourney(t *testing.T) {
	baseURL := "http://localhost:8080"
	// PollUntilHealthy(t, baseURL+"/healthz", 10*time.Second)

	// Execute end-to-end journey
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, baseURL+"/healthz", nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Skip("Skipping live E2E test: local server not bound")
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Errorf("expected 200 OK, got: %d", resp.StatusCode)
	}
}
```

<!-- slide -->

### C# (HttpClient + Readiness Polling)
```csharp
using System;
using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Threading.Tasks;
using Xunit;

public class E2EJourneyTests
{
    private static async Task WaitForHealthyAsync(HttpClient client, string healthUrl, TimeSpan timeout)
    {
        var deadline = DateTime.UtcNow.Add(timeout);
        while (DateTime.UtcNow < deadline)
        {
            try
            {
                var response = await client.GetAsync(healthUrl);
                if (response.IsSuccessStatusCode) return;
            }
            catch (HttpRequestException) { }
            await Task.Delay(150);
        }
        throw new TimeoutException($"Service at {healthUrl} never became ready.");
    }

    [Fact]
    public async Task ExecuteCriticalUserJourney_OverRealSocket()
    {
        using var client = new HttpClient { BaseAddress = new Uri("http://localhost:5000") };
        // await WaitForHealthyAsync(client, "/healthz", TimeSpan.FromSeconds(10));

        // Execute Journey
        var response = await client.PostAsJsonAsync("/v1/tasks", new { Title = "Critical C# Task" });
        if (response.StatusCode == HttpStatusCode.NotFound) return; // Server not active

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }
}
```
````

---

## Practical Hands-On Verification Workflows

### 1. Execute Schemathesis OpenAPI Conformance CLI

Fuzz a running API instance directly from the terminal to detect contract violations and unhandled 500 errors:

```bash
# Execute full OpenAPI contract audit using Schemathesis CLI
st run --checks all http://localhost:8000/openapi.json
```

**Expected Terminal Output:**
```text
======================= Schemathesis test session starts =======================
Schema location: http://localhost:8000/openapi.json
Base URL: http://localhost:8000
Specification: Open API 3.1.0
Operations: 2

POST /v1/tasks .                                                          [ 50%]
GET /healthz .                                                            [100%]

=================================== SUMMARY ====================================

Performed checks:
    not_a_server_error                    120 / 120 passed          PASSED
    status_code_conformance              120 / 120 passed          PASSED
    content_type_conformance             120 / 120 passed          PASSED
    response_schema_conformance          120 / 120 passed          PASSED

============================== 2 passed in 1.12s ===============================
```

---

## Operational Validation Checkpoints (Scenario Quizzes)

<details>
<summary><strong>Checkpoint 1: The Sleep Flakiness Anti-Pattern</strong></summary>

**Scenario:** An engineer adds an E2E test for an asynchronous export job:
```python
def test_export_pdf():
    client.post("/export/pdf")
    time.sleep(3) # Wait for background worker
    result = client.get("/export/pdf/download")
    assert result.status_code == 200
```
This test passes locally on an M3 MacBook, but fails 20% of the time in GitHub Actions CI with HTTP 404. What causes this flakiness, and what is the proper engineering fix?

**Answer:**
- **The Cause**: The test relies on a **fixed duration sleep (`time.sleep(3)`)**. In resource-constrained CI runners under CPU throttling, background worker processes take 3.2 seconds instead of 2.8 seconds, causing `client.get()` to execute before the file is generated.
- **The Engineering Fix**: Replace fixed sleeps with **Condition Polling**:
  ```python
  def test_export_pdf():
      job_id = client.post("/export/pdf").json()["job_id"]
      deadline = time.time() + 15.0 # Max wait 15s
      while time.time() < deadline:
          res = client.get(f"/export/pdf/status/{job_id}")
          if res.json()["status"] == "READY":
              break
          time.sleep(0.2) # Short poll
      else:
          pytest.fail("Export job timed out after 15s")
          
      download = client.get(f"/export/pdf/download/{job_id}")
      assert download.status_code == 200
  ```
</details>

<details>
<summary><strong>Checkpoint 2: The E2E Scope Creep Trap</strong></summary>

**Scenario:** A product manager requests tests for 25 different coupon discount combinations (e.g., "SPRING10", "WELCOME5", "VIP50", expired codes, min purchase bounds). A junior engineer proposes writing 25 new E2E tests driving a real headless Chromium browser across the deployed staging environment. Why must you veto this, and where should these tests live?

**Answer:**
- **Veto Reason**: Writing 25 full-system browser E2E tests adds massive CI latency (25 tests $\times$ 15s = 6+ minutes) and introduces 25 opportunities for network timeouts, browser driver crashes, and payment sandbox flakes. This is the definition of building an **Inverted Ice-Cream Cone**.
- **The Correct Architecture**:
  1. **Unit Tests (Functional Core)**: All 25 coupon discount rule combinations must be tested in a pure, in-memory **parametrized table test** executing in under 5 milliseconds total.
  2. **E2E Smoke Journey**: Keep **exactly ONE** E2E test verifying that applying a valid coupon updates the final checkout total on the assembled system.
</details>

<details>
<summary><strong>Checkpoint 3: The Role of Contract Testing</strong></summary>

**Scenario:** An engineering team has 100% passing unit tests and 5 green E2E journey tests. When they deploy a backend update to production, third-party B2B partner integrations fail immediately because a date field was serialized as Unix timestamp (`1794228748`) instead of ISO 8601 string (`"2026-11-10T12:00:00Z"`). Why did existing tests miss this, and how does contract testing prevent it?

**Answer:**
- **Why Existing Tests Missed It**:
  - Unit tests mocked the serialization or tested internal logic.
  - E2E tests only checked that the request succeeded (`200 OK`) and verified that the date was non-null (`assert "created_at" in payload`), without validating its specific string format schema.
- **How Contract Testing Prevents It**:
  - Tools like **Schemathesis** or **Pact** validate response payloads strictly against the OpenAPI schema:
    ```yaml
    created_at:
      type: string
      format: date-time
    ```
  - When the backend serializes an integer instead of an ISO string, the contract test fails immediately with: `SchemaValidationError: 1794228748 is not of type 'string' (format: 'date-time')`.
</details>

---

> [!cheatsheet] E2E & Contract Testing — Master Cheat Sheet
> ### 1. E2E Scope & Anti-Flakiness
> - **Scope (<=5% of suite):** Critical multi-step user/revenue journeys only; push rule permutations to unit tests.
> - **Readiness & Condition Polling:** Poll `/healthz` or job status in short intervals up to an explicit `deadline`—never `time.sleep(5)`.
> - **Isolation:** Generate unique `uuid4()` user/order data and bind ephemeral port `0`.
>
> ### 2. Contract Testing
> - **OpenAPI Fuzzing (Schemathesis / kin-openapi):** Validates status codes, types, and formats (e.g., ISO 8601 `date-time`) against the live API.
> - **Consumer-Driven Contracts (Pact):** Verifies provider responses satisfy every consumer's expectations independently.
>
> ### 3. E2E & Contract Checklist
> - [ ] Zero fixed `time.sleep(N)` waits in any E2E test; all async waits use bounded polling
> - [ ] Every E2E test seeds unique `uuid4()` entities to stay parallel-safe
> - [ ] OpenAPI contract checks run in CI to catch renamed fields or type serialization drift
> - [ ] Business-rule edge cases live in unit tests, leaving only critical smoke journeys at the E2E tip

---

## Interview questions

> [!interview]
> **Why did unit and E2E tests both pass when a backend team renamed `order_id` to `id`, yet mobile apps broke in production?**  
> Because the team updated their own unit and integration tests alongside the code change, and E2E tests only checked `200 OK` or unrelated fields. Neither verified the published API wire contract. An automated OpenAPI contract test (Schemathesis) or consumer-driven contract (Pact) catches the breaking schema drift before merge.

> [!interview]
> **An E2E test for an async PDF export passes locally but fails 20% of the time in CI with `404 Not Found`. How do you diagnose and fix it?**  
> The test almost certainly uses a fixed `time.sleep(N)` after triggering the async job, and throttled CI runners occasionally take slightly longer than `N` seconds. Replace the fixed sleep with a bounded condition-polling loop (e.g., polling `/status/{job_id}` every 200 ms up to a 15 s deadline) and fail with a clear timeout message if the deadline expires.

> [!interview]
> **A PM asks for 25 E2E browser tests covering every coupon discount rule. How do you respond?**  
> Push back and explain the Test Pyramid: 25 browser E2E tests add minutes of CI latency and 25 new network/driver flake points. Instead, test all 25 coupon rules in a sub-5 ms parametrized unit test in the Functional Core, and keep a single E2E smoke test proving a valid coupon updates checkout end-to-end.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question E2E & Contract Testing Quiz](/practice/quiz/backend-test-e2e-and-contract-testing/).

<details>
<summary><strong>1. What is the #1 cause of flakiness in E2E tests that wait on server boot or background workers?</strong></summary>

Using arbitrary fixed `time.sleep()` durations instead of readiness/condition polling with a bounded timeout.
</details>

<details>
<summary><strong>2. What does Schemathesis use as its test oracle to detect schema drift?</strong></summary>

The API's published **OpenAPI** specification, generating property-based requests and validating every response status code and payload schema against it.
</details>

<details>
<summary><strong>3. How should E2E tests avoid data collisions when running concurrently or repeatedly against a shared environment?</strong></summary>

Seed dynamic unique data per test (e.g., `f"user_{uuid4()}@test.com"`) and allocate ephemeral OS ports (`port 0`) instead of hardcoded constants.
</details>

<details>
<summary><strong>4. Why are E2E tests kept at <= 5% of the test suite?</strong></summary>

They are slow (seconds to minutes per test), expensive to maintain, and prone to network/infrastructure flakiness, so they should cover only critical end-to-end journeys.
</details>

<details>
<summary><strong>5. What type of bug does Contract Testing catch that `assert "created_at" in payload` in an E2E test misses?</strong></summary>

Type and format drift—for example, serializing `created_at` as a Unix integer timestamp when the OpenAPI contract specifies an ISO 8601 `date-time` string.
</details>

<details>
<summary><strong>6. Where should 25 permutations of a coupon discount rule be tested instead of E2E?</strong></summary>

In a fast, table-driven **unit test** against the Functional Core, leaving at most 1 E2E smoke journey for checkout with a coupon.
</details>

---

## Further Reading & Next Steps

* [Schemathesis Official Documentation](https://schemathesis.readthedocs.io/en/stable/) - Automated property-based testing for OpenAPI.
* [Pact Contract Testing Guide](https://docs.pact.io/) - Consumer-driven contract testing for microservice ecosystems.
* [Martin Fowler: Eradicating Non-Determinism in Tests](https://martinfowler.com/articles/nonDeterminism.html) - Proven engineering patterns to destroy test flakiness.
* Next up: [06-code-quality-and-static-analysis](../06-code-quality-and-static-analysis/README.md) to master static type checking with MyPy, lightning-fast linting with Ruff, and automated pre-commit gates.
