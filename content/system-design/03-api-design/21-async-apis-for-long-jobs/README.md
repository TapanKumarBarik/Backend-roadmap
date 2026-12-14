# Lesson 21: Async APIs for Long Jobs — 202 Accepted, Job Status, Polling vs Callbacks

<!-- hero: hld -->
**Track 03: API Design · Lesson 21 of 23** · Prerequisites: [Lesson 19: API Timeouts & Deadline Propagation](../19-api-timeouts-deadline-propagation/README.md), [Lesson 20: Webhooks](../20-webhooks/README.md), [Lesson 09: Idempotency Keys](../09-idempotency-keys/README.md), and [API Design Overview](../README.md)

> [!sixty]
> 1. **Return `202 Accepted` + `Location: /jobs/{id}` in milliseconds.** Never hold an HTTP request open for 10 minutes—load balancers time out around 60 s and mobile networks drop.
> 2. **Make job submission idempotent.** Require an `Idempotency-Key` so flaky mobile retries return the existing job instead of launching duplicate 10-minute pipelines.
> 3. **Keep `GET /jobs/{id}` reads ultra-cheap and pace polling with `Retry-After`.** Serve status from a small indexed row or Redis cache—never recompute progress by querying the heavy worker pipeline.
> 4. **Combine callbacks/SSE with a polling fallback.** Webhooks or SSE eliminate poll storms (`lambda = J / I`), while polling guarantees clients can still recover state after restarts or dropped webhooks.
> 5. **Checkpoint workers and enforce job timeouts/heartbeats.** Checkpoints let crashed workers resume mid-pipeline, and a heartbeat sweeper ensures stuck jobs transition to `failed` instead of staying `running` forever.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-021.pdf](/notes/system-design/SD-C-021.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of Long-Running APIs:** Never hold an HTTP request open for ten minutes. Validate → store → create job → enqueue → **`202` + `Location`**. Make submit **idempotent**, status reads **cheap**, workers **checkpointed**, and every job subject to a **timeout/heartbeat** so nothing stays `running` forever.

## Roadmap

When work takes minutes—PDF ingestion, video transcoding, ML batch inference—synchronous HTTP breaks proxies, mobile clients, and backend capacity.

After this lecture you will be able to:
- Design a `202 Accepted` + `Location` long-running operation (LRO) API with clean terminal states.
- Prevent duplicate job launches on client retries using idempotency keys.
- Size status-polling load (`lambda_status = J / I`) and protect status endpoints with `Retry-After` and cached state.
- Choose between polling, webhooks, and SSE/WebSockets—and pair callbacks with polling fallback.
- Implement worker checkpoints, safe cancellation, job retention, and heartbeat/timeout sweepers.

> [!key]
> Turn long-running work into an explicit job resource: validate and enqueue fast (`202 Accepted` + `Location`), deduplicate submits with idempotency keys, serve cheap status with `Retry-After`, and bound workers with checkpoints and heartbeats.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **202 Accepted** | Request taken; work not finished yet. | Honest status for async start—not `200`/`201`. |
| **Location** | Header pointing at the status URL. | `/jobs/j81` for polling. |
| **Operation / job** | Resource representing long work. | Status, progress, result or error. |
| **Polling** | Client repeatedly GETs status. | Guided by `Retry-After`; works everywhere. |
| **Callback / webhook** | Server notifies client when done. | Efficient; keep polling as fallback. |
| **Idempotency key** | Makes retried submit return the same job. | Stops duplicate 10-minute pipelines. |
| **Checkpoint** | Saved progress a worker can resume from. | Crash mid-embed restarts after chunking. |
| **Retention** | How long job records are kept. | Often 7–30 days, then expire. |

---

## Visual Mental Models & Architecture

### Why You Can't Do It Inside the Request

A user uploads a 300-page PDF. Parsing, chunking, embedding, and indexing take ~10 minutes. Holding HTTP open fails because:

- Load balancers/proxies time out idle requests (often ~60 s).
- Mobile connections drop on network change/sleep.
- A retry restarts the whole job—doubling cost and maybe data.

```mermaid
sequenceDiagram
    participant Client
    participant API
    participant Back as Job Store / Worker

    Client->>API: POST /documents (PDF)
    API->>Back: save file + job j81 + enqueue
    API-->>Client: 202 Accepted + Location /jobs/j81
    loop poll
        Client->>API: GET /jobs/j81
        API-->>Client: running 40%, Retry-After: 5
    end
    Client->>API: GET /jobs/j81 (worker done)
    API-->>Client: succeeded → /documents/d42
```

### Everyday Picture: Dry Cleaning Ticket

You drop off a suit (upload), get a ticket with a number (`job_id`), and either come back to check the board (poll) or get a text when ready (webhook). The clerk does not make you stand at the counter for three hours.

> [!model]
> Think of an async job API as a **coat-check ticket**: `POST` hands you the ticket (`202` + `Location`) in milliseconds, and `GET /jobs/{id}` checks a lightweight status board rather than walking into the back room to inspect the dry-cleaning machine.

> [!pitfall]
> **Computing job progress on the fly during `GET /jobs/{id}` polling.** With 50,000 active jobs polled every 1 s, status traffic hits 50,000 QPS; if the status handler queries Elasticsearch or the heavy pipeline, polling becomes a self-inflicted DoS.

### Job Lifecycle

```text
queued → running (0–100%) → succeeded | failed | cancelled
         cancel while queued              error/timeout
terminal states are final — the job never leaves them
```

**Observability gap:** Worker CPU can be fine while clients stampede a status endpoint that recomputes progress from the pipeline. Emit job-state transitions as metrics; serve status from a **cache/small row**, never from the heavy pipeline. Track `jobs_running`, `jobs_stuck_past_timeout`, poll QPS, and callback success.

---

## Systematic Reference & Comparison Grid

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Synchronous API** | Result in the response. | `POST /login` → `200` + token |
| **Async job API** | Accept now; result later. | `POST /documents` → `202` + job |
| **LRO** | Long-running operation pattern. | Google AIP-151; Azure `Operation-Location` |
| **Queue worker** | Executes the job offline. | Parses PDF stages with checkpoints |

| Signal | Polling | Callback |
| :--- | :--- | :--- |
| Client needs | Nothing special | Reachable HTTPS endpoint + HMAC |
| Cost | Repeated GETs | One POST when done |
| Reliability | Always available | Can be lost—keep polling fallback |
| Live progress | Easy | Often SSE/WebSocket for browsers |

---

## Mathematical Model: Polling Cost

For $J$ in-flight jobs polled every $I$ seconds:

$$\lambda_{\text{status}} = \frac{J}{I}$$

| Jobs $J$ | Interval $I$ | Status QPS |
| :--- | :--- | :--- |
| 10,000 | 1 s | 10,000 |
| 10,000 | 5 s | **2,000** |
| 50,000 | 1 s | 50,000 |
| 50,000 | 5 s | 10,000 |

A 10-minute job polled every 5 s ≈ **120** status calls; with a webhook ≈ **1** completion call (+ optional progress channel).

---

## Metrics, Percentiles & Distributions

| Metric | Why |
| :--- | :--- |
| Submit p99 | Must stay milliseconds—not minutes |
| Status p99 | Must stay cheap under poll storms |
| Job duration p50/p99 | SLO for workers; set job timeout above p99 |
| Stuck `running` count | Missing heartbeat/timeout design |

Mean job time hides a stuck worker; alert on **heartbeat age**.

---

## Compounding Effects

Without idempotency, each client retry under flaky mobile creates another job:

$$\text{duplicate work} \propto \text{submit retries}$$

With checkpoints, restart cost is remaining stages only—not full $T_{\text{job}}$.

---

## Numbers Every Backend Engineer Must Know

| Item | Typical |
| :--- | :--- |
| Submit latency | &lt; 100–200 ms |
| Proxy idle timeout | ~60 s (why sync fails) |
| `Retry-After` | 5–15 s common |
| Job timeout | &gt; p99 duration (e.g. 30–60 min for 10 min jobs) |
| Heartbeat stale | e.g. 30 min → mark failed/requeue |
| Retention | 7–30 days |

---

## Protocol & Network Deep Dive

```http
HTTP/1.1 202 Accepted
Location: /jobs/j81

{"job_id": "j81", "status": "queued"}
```

```http
GET /jobs/j81 → 200 OK
Retry-After: 5

{"id":"j81","status":"running","progress":40,
 "created_at":"…","updated_at":"…","result":null,"error":null}
```

Cancel: `POST /jobs/j81:cancel` or `DELETE /jobs/j81`; workers check a flag between stages.

---

## Hierarchical Budgets

| Concern | Budget |
| :--- | :--- |
| HTTP submit | milliseconds |
| Per-stage worker SLA | minutes |
| Whole job deadline | &gt; expected p99 |
| Status read | sub-ms–few ms from store |
| Callback delivery | webhook retry policy (lesson 20) |

---

## Top Engineering Mitigation Techniques

1. `202` + job resource + `Location`.  
2. Idempotent submit (idempotency key → same job).  
3. Cheap status + `Retry-After`; offer webhooks/SSE.  
4. Checkpoints + cancellation + retention.  
5. Per-job timeout/heartbeat sweeper.  

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** Document ingestion cluster meltdown; 50k jobs; clients polling every 1 s; status endpoint queried Elasticsearch pipeline; workers starved.

**What Happened:** Sync-style code path still existed for “small PDFs” with raised LB timeout to 15 min; mobile retries without idempotency created duplicate jobs; status handler ran aggregation queries.

```mermaid
sequenceDiagram
    participant Mobile
    participant API
    participant Back as Pipeline / Worker

    Mobile->>API: upload (retry×3, no key)
    API->>Back: 3 duplicate jobs
    loop every 1s × 50k jobs
        Mobile->>API: GET status
        API->>Back: recompute progress
    end
    Note over Back: starved of CPU/IO
```

**Fix:** Always async; idempotency keys; status from Redis/row only; `Retry-After: 5`; webhooks; checkpoints; job timeout sweeper.

---

## Multi-Language Production Patterns

````carousel
```go
package jobs

import (
	"net/http"
	"time"
)

type Job struct {
	ID       string    `json:"id"`
	Status   string    `json:"status"`
	Progress int       `json:"progress"`
	Result   *string   `json:"result"`
	Error    *string   `json:"error"`
	Updated  time.Time `json:"updated_at"`
}

func WriteAccepted(w http.ResponseWriter, jobID string) {
	w.Header().Set("Location", "/jobs/"+jobID)
	w.WriteHeader(http.StatusAccepted)
	_, _ = w.Write([]byte(`{"job_id":"` + jobID + `","status":"queued"}`))
}
```
<!-- slide -->
```typescript
import type { ServerResponse } from "node:http";

export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export function sendAccepted(res: ServerResponse, jobId: string): void {
  res.statusCode = 202;
  res.setHeader("Location", `/jobs/${jobId}`);
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ job_id: jobId, status: "queued" }));
}

export function sendStatus(res: ServerResponse, body: object, retryAfterSec = 5): void {
  res.statusCode = 200;
  res.setHeader("Retry-After", String(retryAfterSec));
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}
```
<!-- slide -->
```python
from fastapi import FastAPI, Header, Response
from pydantic import BaseModel

app = FastAPI()


class Job(BaseModel):
    id: str
    status: str
    progress: int = 0
    result: str | None = None
    error: str | None = None


@app.post("/documents", status_code=202)
async def submit(response: Response, idempotency_key: str | None = Header(default=None)):
    job = await create_or_get_job(idempotency_key)
    response.headers["Location"] = f"/jobs/{job.id}"
    return {"job_id": job.id, "status": job.status}


@app.get("/jobs/{job_id}")
async def status(job_id: str, response: Response):
    job = await load_job(job_id)  # cheap store
    response.headers["Retry-After"] = "5"
    return job
```
<!-- slide -->
```csharp
using Microsoft.AspNetCore.Mvc;

[ApiController]
public class JobsController : ControllerBase
{
    [HttpPost("/documents")]
    public async Task<IActionResult> Submit([FromHeader(Name = "Idempotency-Key")] string? key)
    {
        var job = await _jobs.CreateOrGetAsync(key);
        Response.Headers.Location = $"/jobs/{job.Id}";
        return Accepted(new { job_id = job.Id, status = "queued" });
    }

    [HttpGet("/jobs/{id}")]
    public async Task<IActionResult> Status(string id)
    {
        var job = await _jobs.GetAsync(id);
        Response.Headers["Retry-After"] = "5";
        return Ok(job);
    }
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Polling QPS math

```bash
python -c "J=10000; I=5; print(J/I)"
```

### 2. Simulate 202 + Location with httpbin-style thinking

```bash
curl -sS -D - -o NUL -X POST https://httpbin.org/status/202
```

### 3. Count polls for a 10-minute job

```bash
python -c "print(int(10*60/5))"
```

---

## Common Mistakes & Troubleshooting

- Doing ten minutes of work inside the request / raising every timeout.  
- Returning `200`/`201` on submit.  
- No idempotency key → duplicate jobs.  
- Status endpoint that queries the heavy pipeline.  
- No timeout → `running` forever.  
- Webhooks only, no polling fallback.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **202 Accepted** | Accepted for processing; not done yet. |
| **Operation** | Resource that represents a long job. |
| **Checkpoint** | Saved progress a worker can resume from. |
| **Retention** | How long job records are kept. |

---

## Interview questions

> [!interview]
> **Why should a long-running job submit endpoint return `202 Accepted` instead of `200 OK` or `201 Created`?**  
> `200` and `201` imply the work is already complete or the final product exists. `202 Accepted` honestly communicates that the request was validated and queued for asynchronous processing, while the `Location` header points the client to `/jobs/{id}` to track completion.

> [!interview]
> **50,000 jobs are running simultaneously and clients poll `GET /jobs/{id}` every second. What breaks and how do you fix it?**  
> That generates 50,000 QPS of status reads, which will overwhelm a heavy pipeline or primary DB if progress is recomputed on read. Serve status from a denormalized row or Redis cache, emit `Retry-After: 5` (cutting load 5× to 10,000 QPS), and offer webhooks or SSE so clients don't need to poll continuously.

> [!interview]
> **If you already send a completion webhook, why should you still keep a `GET /jobs/{id}` polling endpoint?**  
> Webhooks can be lost if the client's endpoint is temporarily down, behind a firewall/NAT, or exhausts retries. A polling endpoint acts as a reliable fallback and lets clients recover job state after a restart.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Async APIs for Long Jobs Quiz](/practice/quizzes/api-design-async-apis-for-long-jobs/).

<details>
<summary><strong>1. Why do synchronous HTTP requests fail for 10-minute document or video processing jobs?</strong></summary>

Load balancers and proxies enforce idle timeouts (often ~60 s), mobile connections drop on network switches, and client retries restart the entire expensive pipeline.
</details>

<details>
<summary><strong>2. What HTTP header should accompany `202 Accepted` on job submission?</strong></summary>

`Location: /jobs/{job_id}` (or `Operation-Location`), giving the client the exact URL to poll for status.
</details>

<details>
<summary><strong>3. With 10,000 in-flight jobs polled every 5 seconds, what is the status endpoint QPS?</strong></summary>

$\lambda_{\text{status}} = J / I = 10{,}000 / 5 = 2{,}000\text{ QPS}$.
</details>

<details>
<summary><strong>4. How do you stop flaky mobile retries from creating duplicate 10-minute jobs?</strong></summary>

Require an `Idempotency-Key` header on `POST`, store `key → job_id`, and return the existing `202` + `Location` when the same key is retried.
</details>

<details>
<summary><strong>5. A worker crashes 8 minutes into a 10-minute job. What prevents losing all 8 minutes of work?</strong></summary>

Stage **checkpoints**: when the queue redelivers the job after its visibility timeout, the new worker resumes from the last saved stage (e.g., after chunking) rather than restarting from scratch.
</details>

<details>
<summary><strong>6. How do you prevent a crashed worker from leaving a job in `running` state forever?</strong></summary>

Use worker heartbeats and a per-job timeout sweeper that marks jobs with stale heartbeats as `failed` (or re-queues them within retry limits).
</details>

---

## Interview Practice Questions

<details>
<summary><strong>1. How do you design an API for a task that takes ten minutes? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Validate, store the input, create a job record, enqueue the work, and return `202 Accepted` with a job ID and a `Location` header for the status URL. Expose the job as an operation with status, progress, and a result or error. Clients poll (guided by `Retry-After`) or get a webhook.

</details>

<details>
<summary><strong>2. Why 202 and not 200 or 201? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
`200`/`201` claim the work is done or the resource exists. `202` says “accepted for processing, not finished.” The status endpoint later returns `200` with the job's state and links to the created result.

</details>

<details>
<summary><strong>3. What fields does a job status resource need? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
ID, status (`queued`, `running`, `succeeded`, `failed`, `cancelled`), progress percentage, created/updated timestamps, and when finished either a result link or an error with code and message.

</details>

<details>
<summary><strong>4. Polling vs callbacks—when each? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Polling is simple and universal; callbacks/webhooks are efficient when the client has a reachable endpoint. Offer both: callbacks for efficiency, polling as reliable fallback (and for browsers, SSE/WebSocket for live progress).

</details>

<details>
<summary><strong>5. Mobile clients retry the upload when the network drops and you see duplicate jobs. Fix it. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Make submit idempotent: the client sends an idempotency key; the server stores key → job ID (e.g. for 24 h) and returns the existing job on retry instead of enqueuing a second one.

</details>

<details>
<summary><strong>6. 50,000 jobs run at once and clients poll every second. What happens and what do you change? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
That is 50,000 status reads/s. Send `Retry-After: 5` to cut to 10,000/s, serve status from a cache or small indexed table, and offer webhooks or SSE so most clients don't poll at all.

</details>

<details>
<summary><strong>7. A worker crashes 8 minutes into a 10-minute job. What should happen? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
The queue redelivers after the visibility timeout, and the new worker resumes from the last checkpoint (e.g. after chunking) instead of re-parsing all 300 pages. A job timeout marks it failed if retries run out.

</details>

<details>
<summary><strong>8. How do you implement cancellation safely? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Expose `POST …:cancel` / `DELETE`; set a cancel flag the worker checks between stages; don't leave half-written results without a clear failed/cancelled terminal state.

</details>

<details>
<summary><strong>9. If you offer webhooks, why keep polling? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Webhooks can be lost: client endpoint down, firewall, retries exhausted. Polling is the reliable fallback and lets a client recover state after restart.

</details>

<details>
<summary><strong>10. A job has shown “running” for 3 hours; normal jobs take 10 minutes. What design is missing? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
A per-job timeout or heartbeat. Workers update a heartbeat; a sweeper marks jobs with no update for e.g. 30 minutes as failed (or re-queues them) so clients get a final answer.

</details>

<details>
<summary><strong>11. Why must the status endpoint never touch the heavy pipeline? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Poll traffic scales with jobs×frequency and can exceed worker work. If status competes for the same heavy resources, polling becomes a self-DoS. Status must be a cheap read of denormalized state.

</details>

<details>
<summary><strong>12. Is returning 201 with a job body on submit acceptable? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Some APIs create the *job* resource and use `201` for “job created.” Prefer `202` when the *primary work product* (document, video) is not ready—interviewers expect you to justify honesty about completion. Many style guides use `202` + `Location` for LROs.

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Async APIs for Long Jobs — Master Cheat Sheet
> ### 1. Core Principle
> Never hold an HTTP request open for minutes of work: validate, persist input, create a job record, enqueue, and return `202 Accepted` + `Location: /jobs/{id}` in milliseconds.
>
> ### 2. Lifecycle, Headers & Polling Math
> - **States:** `queued → running (0–100%) → succeeded | failed | cancelled` (terminal states are final).
> - **Submit response:** `202 Accepted` + `Location: /jobs/{id}` + `{"job_id": "...", "status": "queued"}`.
> - **Status response:** `200 OK` + `Retry-After: 5` + progress and `result` XOR `error`.
> - **Polling QPS:** $\lambda_{\text{status}} = J / I$ (10,000 jobs at 5 s = 2,000 QPS; 10-min job ≈ 120 polls vs. 1 webhook).
>
> ### 3. Reliability & Resilience Patterns
> - **Idempotent submit:** Map `Idempotency-Key → job_id` so retries return the existing job.
> - **Cheap status reads:** Serve from Redis or a small indexed `jobs` row—never query the heavy pipeline.
> - **Checkpoints & cancel:** Save stage progress for crash recovery; check cancel flag between stages.
> - **Sweeper & retention:** Heartbeat/job-timeout sweeper clears stuck `running` jobs; expire old job records after 7–30 days.
>
> ### 4. Production Checklist
> - [ ] Submit endpoint returns `202 Accepted` + `Location` in `< 100–200 ms`
> - [ ] `Idempotency-Key` enforced on job creation to prevent duplicate pipelines
> - [ ] `GET /jobs/{id}` reads from cache/lightweight row and sets `Retry-After`
> - [ ] Webhooks/SSE offered for efficiency with polling kept as fallback
> - [ ] Workers emit heartbeats, save stage checkpoints, and respect job timeouts

---

## Free PDF notes

[SD-C-021.pdf](/notes/system-design/SD-C-021.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [Google AIP-151: Long-running operations](https://google.aip.dev/151)
- [RFC 9110 — 202 Accepted](https://www.rfc-editor.org/rfc/rfc9110#name-202-accepted)

---

## Next

Next comes [Lesson 22: API Contracts & OpenAPI](../22-api-contracts-openapi/README.md): contract-first design, typed clients, oasdiff, and Pact. See [the track overview](../README.md).
