# Module 03: Scheduling Recurring Jobs

<!-- hero: hld -->
**Track 06: Background Processing & Realtime · Lesson 4 of 16** · Prerequisites: [02-retries-prioritization-and-rate-limiting-in-queues](../02-retries-prioritization-and-rate-limiting-in-queues/README.md)

> [!sixty]
> 1. **Schedulers only enqueue; workers execute.** Keep the scheduler lightweight—its sole job is deciding *when* to push a task reference into the broker, never running heavy SQL or I/O inline.
> 2. **Never replicate a leaderless scheduler without locking.** Scaling `celery-beat` to 2+ replicas without leader election or a distributed window lock (`SET lock:job:{window} NX EX ttl`) causes every replica to fire duplicate jobs.
> 3. **Always run cron schedules in UTC.** Local timezones with Daylight Saving Time (DST) spring forward (skipping 02:30 jobs) or fall back (running 02:30 jobs twice); compute per-user local times dynamically from UTC.
> 4. **Prevent job overruns with coalesce locks.** If a `*/5` minute job starts taking 9 minutes, overlapping runs pile up and exhaust DB connections unless guarded by an active-execution mutex.
> 5. **Use watermarks instead of `NOW() - INTERVAL`.** Clock skew and uncommitted transactions cause time-window queries to silently miss rows; track `last_processed_id` in a watermark table instead.

## Roadmap

Not all background work starts from an HTTP request—backups, token pruning, and monthly billing run on a clock. Moving from a single-machine `crontab` to a highly available distributed scheduler introduces subtle concurrency bugs: duplicate ticks, DST jumps, overlapping overruns, and missed rows.

After this lecture you will be able to:
- Design a decoupled scheduler-plus-worker architecture that avoids single points of failure without triggering duplicate runs.
- Guard periodic jobs against split-brain execution using atomic Redis distributed window locks (`SET ... NX EX`) or leader election.
- Eliminate Daylight Saving Time (DST) skips/doubles and job overrun avalanches using UTC clocks and coalesce locks.
- Replace brittle `NOW() - INTERVAL` polling queries with monotonic watermark tracking (`last_processed_id`).

> [!key]
> A production scheduler is a stateless clock that enqueues idempotent jobs under **UTC**, protected by **distributed window locks**, **overrun coalesce guards**, and **watermark cursors**.

Background workloads are not always triggered by reactive user requests. Mission-critical operations must run on a calendar clock: backing up databases at 02:00 UTC, pruning expired JWT blacklists every 10 minutes, generating weekly invoice digests on Mondays, or refreshing cached third-party foreign exchange rates hourly. Relying on an operating system crontab on a single virtual machine introduces a fatal Single Point of Failure (SPOF). However, naively scaling a scheduler across multiple application instances for High Availability introduces an even more hazardous failure mode: **the duplicate run catastrophe**, where multiple scheduler replicas simultaneously enqueue the same batch task.

> [!TIP]
> **The Golden Rule:** Schedulers must only decide *when* to enqueue, never execute heavy work directly. When replicating schedulers for High Availability, guard execution with atomic distributed window locks (`SET lock:job:{window} token NX EX ttl`) or explicit leader election to guarantee that a periodic task executes strictly once per schedule window.

---

## 1. Visual Mental Models

### The Split-Brain Duplicate Run Hazard vs. Distributed Window Locking

Replicating schedulers across multiple pods without distributed mutual exclusion causes multiple instances to trigger the exact same recurring job:

```mermaid
sequenceDiagram
    participant S1
    participant S2
    participant Redis as Redis & Queue

    Note over S1,S2: Cron Tick 02:00 UTC
    S1->>Redis: SET lock:cron NX EX 3600
    Redis-->>S1: OK (Acquired)
    S1->>Redis: Enqueue backup_db -> Worker runs once
    S2->>Redis: SET lock:cron NX EX 3600
    Redis-->>S2: nil (Held by peer, skip)
```

### Decoupled Distributed Scheduler Architecture

> [!model]
> Think of a distributed scheduler like **a ship's watch officer**: only one officer holds the brass key (leader lease / Redis window lock) for a given hour's bell. Standby officers stay ready in case the leader drops, and when the bell rings, the officer only posts the order to the crew board (broker)—never scrubbing the deck themselves.

> [!pitfall]
> **Scaling `celery-beat` replicas or using `NOW() - INTERVAL` in local timezones.** Replicating `celery-beat` without leader election fires duplicate billing runs on every pod. Meanwhile, local-timezone cron jobs skip or double during DST, and `NOW() - INTERVAL '1 hour'` misses rows whose transactions committed just after the tick.

The scheduler is a lightweight orchestrator that dispatches task references into the shared broker, where workers consume them with standard retry and observability semantics:

```mermaid
flowchart TD
    BEAT1["Scheduler 1 (Leader)"] -.->|"Holds"| LOCK[("Redis / Etcd Lease")]
    BEAT2["Scheduler 2 (Standby)"] -.->|"Watches"| LOCK
    BEAT1 -->|"Enqueue"| Q_CRON[("Broker: periodic_tasks")]
    Q_CRON --> W1["W1: DB Backup"] & W2["W2: Cleanup"] & W3["W3: Digest"]

    classDef sched fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef buff fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    classDef comp fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;

    class BEAT1,BEAT2,LOCK sched;
    class Q_CRON buff;
    class W1,W2,W3 comp;
```

---

## 2. Structured Reference Grids

### Cron Syntax & Field Specifications

Standard 5-field UNIX cron expression format:
```text
 ┌───────────── Minute (0 - 59)
 │ ┌─────────── Hour (0 - 23)
 │ │ ┌───────── Day of Month (1 - 31)
 │ │ │ ┌─────── Month (1 - 12 or JAN - DEC)
 │ │ │ │ ┌───── Day of Week (0 - 6 or SUN - SAT)
 * * * * *
```

| Expression | Interpretation | Real-World Use Case |
| :--- | :--- | :--- |
| `*/10 * * * *` | Every 10 minutes | Pruning revoked OAuth access tokens & expired sessions |
| `0 2 * * *` | Every day at 02:00:00 UTC | Nightly full database backup and storage snapshot |
| `0 9 * * 1` | Every Monday at 09:00:00 UTC | Weekly analytics executive summary dispatch |
| `0 0 1 * *` | First day of every month at midnight | Monthly recurring customer billing renewal cycle |
| `0 */4 * * *` | Every 4 hours | Recomputing heavy materialized reporting tables |

### Scheduler Frameworks Architecture Comparison

| Capability | Celery Beat | APScheduler | Kubernetes CronJob | Temporal / Cadence |
| :--- | :--- | :--- | :--- | :--- |
| **Model** | Centralized daemon process | In-process library (Thread/Async) | Ephemeral container dispatch | Durable event-driven workflows |
| **State Storage** | In-memory or Database (`django-celery-beat`) | SQLite / PostgreSQL / Redis / Memory | Kubernetes etcd | Persistent Cassandra / MySQL / PostgreSQL |
| **High Availability** | Active-Passive via leader election | Distributed via external lock | Handled natively by K8s control plane | Native distributed clustering |
| **Dynamic Editing** | Static config or DB-backed polling | Native runtime API | Kubernetes API manifests | Dynamic workflow schedules |
| **Execution Tier** | Decoupled Celery workers | Local thread pool or external queue | Pod ephemeral execution | Decoupled Temporal activity workers |

---

## 3. Production War Story

### The Dual-Scheduler High Availability Failover Disaster

#### The Incident
To ensure zero downtime during a Kubernetes cluster upgrade, a FinTech team updated their `celery-beat` deployment replicas from `1` to `2`. At `00:00:00 UTC` on the first of the month, the recurring subscription billing task was scheduled. At `00:00:02 UTC`, customers began flooding support channels: 15,000 corporate clients received two identical invoice receipts, and credit cards were charged twice in parallel.

```mermaid
sequenceDiagram
    participant Pods as beat-pod-1 & 2
    participant Worker as Redis -> Workers (A & B)
    participant Stripe

    Pods->>Worker: Enqueue monthly_billing x2 (00:00 UTC)
    par Duplicate Charges
        Worker->>Stripe: Charge INV_901 ($500)
        Worker->>Stripe: Charge INV_901 ($500)
    end
    Note over Stripe: No lock or idempotency key -> double charge!
```

#### The Root Cause
1. `celery-beat` has no built-in leader election. Running multiple replicas results in every replica ticking independently and queueing identical tasks.
2. The periodic task did not acquire a distributed window lock to verify whether the `2026-11` billing cycle had already commenced.
3. The payment task lacked deterministic billing-cycle idempotency keys.

#### The Verified Production Fix
1. Reduced `celery-beat` back to a strict single-replica `StatefulSet` with `ReadWriteOnce` volume locking.
2. Wrapped all recurring jobs in an atomic Redis distributed window lock:
   ```python
   lock_key = f"lock:cron:billing:{datetime.utcnow().strftime('%Y-%m')}"
   if not redis_client.set(lock_key, "locked", nx=True, ex=86400):
       logger.warning("Billing cycle already initiated by another worker; skipping.")
       return
   ```
3. Configured deterministic idempotency keys for downstream Stripe charges: `idem_sub_{id}_{billing_cycle}`.

---

## 4. Multi-Language Production Implementations

### Go (`robfig/cron/v3` with Distributed Redis Mutex)

```go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/go-redsync/redsync/v4"
	"github.com/go-redsync/redsync/v4/redis/goredis/v9"
	"github.com/redis/go-redis/v9"
	"github.com/robfig/cron/v3"
)

type ScheduledOrchestrator struct {
	cronEngine *cron.Cron
	rs         *redsync.Redsync
}

func NewOrchestrator(redisAddr string) *ScheduledOrchestrator {
	client := redis.NewClient(&redis.Options{Addr: redisAddr})
	pool := goredis.NewPool(client)
	rs := redsync.New(pool)

	return &ScheduledOrchestrator{
		cronEngine: cron.New(cron.WithSeconds()), // Standard cron with seconds support
		rs:         rs,
	}
}

// RegisterGuardedJob wraps recurring execution in a distributed lock
func (s *ScheduledOrchestrator) RegisterGuardedJob(spec, jobName string, action func(ctx context.Context) error) {
	s.cronEngine.AddFunc(spec, func() {
		// Scoped to minute window to prevent dual runs
		windowKey := fmt.Sprintf("lock:cron:%s:%s", jobName, time.Now().UTC().Format("200601021504"))
		mutex := s.rs.NewMutex(windowKey, redsync.WithExpiry(50*time.Second), redsync.WithTries(1))

		if err := mutex.Lock(); err != nil {
			log.Printf("[Scheduler] Job %s already claimed by another replica; skipping.", jobName)
			return
		}
		defer mutex.Unlock()

		log.Printf("[Scheduler] Executing periodic job: %s", jobName)
		ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()

		if err := action(ctx); err != nil {
			log.Printf("[Scheduler Alert] Job %s failed: %v", jobName, err)
		}
	})
}

func main() {
	sched := NewOrchestrator("127.0.0.1:6379")
	
	// Run every day at 02:00:00 UTC
	sched.RegisterGuardedJob("0 0 2 * * *", "database_backup", func(ctx context.Context) error {
		log.Println("[Backup] Snapshotting PostgreSQL database...")
		time.Sleep(2 * time.Second)
		return nil
	})

	sched.cronEngine.Start()
	select {} // Block main thread
}
```

---

### Node.js / TypeScript (`BullMQ` Repeatable Jobs with Mutex)

```typescript
import { Queue, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis('redis://127.0.0.1:6379', { maxRetriesPerRequest: null });

// 1. Queue configuration for recurring jobs
export const cronQueue = new Queue('recurring-maintenance', { connection });

export async function registerPeriodicSchedules() {
  // BullMQ natively handles HA repeatable jobs using Redis keys
  await cronQueue.add(
    'prune-expired-sessions',
    {},
    {
      repeat: {
        pattern: '*/10 * * * *', // Every 10 minutes
      },
      jobId: 'session-pruning-cron', // Deduplication key
    }
  );

  console.log('[Scheduler] Repeatable schedule registered in Redis.');
}

// 2. Worker executing the scheduled tasks
export const cronWorker = new Worker(
  'recurring-maintenance',
  async (job: Job) => {
    console.log(`[Worker] Running scheduled maintenance: ${job.name} at ${new Date().toISOString()}`);

    if (job.name === 'prune-expired-sessions') {
      // Execute cleanup
      console.log('[Worker] Deleted 432 expired session rows.');
    }

    return { processedAt: new Date().toISOString() };
  },
  { connection }
);
```

---

### Python (`Celery Beat` + Redis Distributed Window Lock Decorator)

```python
import functools
from datetime import datetime, timezone
import redis
from celery import Celery
from celery.schedules import crontab

app = Celery(
    'scheduled_tasks',
    broker='redis://127.0.0.1:6379/0',
    backend='redis://127.0.0.1:6379/1',
)

redis_client = redis.Redis(host='127.0.0.1', port=6379, db=2)

def distributed_window_lock(window_format="%Y-%m-%d-%H-%M", ttl_seconds=300):
    """
    Decorator guaranteeing that a scheduled task executes strictly once
    per time window, even if multiple Beat schedulers fire it.
    """
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            now_str = datetime.now(timezone.utc).strftime(window_format)
            lock_key = f"lock:cron:{func.__name__}:{now_str}"
            
            # Atomic SETNX with expiration
            acquired = redis_client.set(lock_key, "locked", nx=True, ex=ttl_seconds)
            if not acquired:
                print(f"[Lock Guard] Task {func.__name__} for window {now_str} already running; skipping.")
                return {"skipped": True, "reason": "window_lock_held"}

            return func(*args, **kwargs)
        return wrapper
    return decorator

# Configure Celery Beat Schedule
app.conf.beat_schedule = {
    'nightly-database-backup': {
        'task': 'tasks.backup_database',
        'schedule': crontab(hour=2, minute=0), # 02:00 UTC
        'options': {'queue': 'periodic_tasks'},
    },
    'prune-stale-tokens': {
        'task': 'tasks.prune_tokens',
        'schedule': crontab(minute='*/10'),   # Every 10 minutes
        'options': {'queue': 'periodic_tasks'},
    },
}

@app.task(name='tasks.backup_database')
@distributed_window_lock(window_format="%Y-%m-%d", ttl_seconds=86400)
def backup_database():
    print("[Cron Worker] Starting full database snapshot...")
    return {"status": "SUCCESS", "backup_file": "pg_dump_20261109.sql.gz"}
```

---

## 5. Practical Hands-On Verification

### 1. Test Atomic Redis Distributed Window Lock

Verify lock behavior directly against the Redis CLI to inspect mutual exclusion:

```bash
# Instance 1 acquires lock for current hour
redis-cli SET lock:cron:backup:2026-11-09-02 "worker-pod-1" NX EX 3600
```

**Output:**
```text
OK
```

```bash
# Instance 2 attempts to acquire same lock
redis-cli SET lock:cron:backup:2026-11-09-02 "worker-pod-2" NX EX 3600
```

**Output:**
```text
(nil)
```
*(Instance 2 receives `(nil)` and cleanly terminates without executing the duplicate backup).*

### 2. Verify Celery Beat Schedule Inspection

```bash
celery -A scheduled_tasks beat --loglevel=INFO
```

**Output:**
```text
[2026-11-09 02:00:00,005: INFO/MainProcess] Scheduler: Sending due task nightly-database-backup (tasks.backup_database)
[2026-11-09 02:10:00,001: INFO/MainProcess] Scheduler: Sending due task prune-stale-tokens (tasks.prune_tokens)
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: The Daylight Saving Time (DST) Skipping & Doubling Trap</strong></summary>

**Scenario:** A financial reporting task is configured with `crontab(hour=2, minute=30)` on a server set to local US Eastern Time (`America/New_York`). In November, when the clock falls back one hour, the job executes twice. In March, when clocks spring forward from 02:00 to 03:00, the job skips completely and never runs. How do you permanently eliminate this failure mode?

*Explanation:*
Local wall-clock times are discontinuous during Daylight Saving Time transitions (02:00–03:00 either occurs twice or does not exist).
**The Rule:** Configure schedulers and servers strictly in **UTC (`timezone='UTC'`)**. UTC never experiences leaps or duplicate hours. If a customer demands localized delivery (e.g., 9:00 AM in Tokyo, Paris, or New York), calculate localized UTC offsets dynamically per user rather than setting the scheduler's base clock to a regional timezone.
</details>

<details>
<summary><strong>Checkpoint 2: The Job Overrun Avalanche</strong></summary>

**Scenario:** An intensive indexing job is scheduled to run every 5 minutes (`*/5 * * * *`). Due to a sudden increase in data volume, the job begins taking 9 minutes to complete. What occurs over the next 30 minutes if the scheduler does not enforce execution gating?

*Explanation:*
Every 5 minutes, the scheduler blindly injects another indexing task into the broker. While Job 1 is still processing, Job 2 begins, then Job 3, and Job 4. These concurrent heavy jobs compete for database CPU and memory, slowing down execution further until database connections exhaust and the entire database crashes.
**The Fix:** Enforce a **Coalesce / Overrun Guard**. In Celery/Go, check a running mutex (`SET lock:indexing "active" NX EX 900`). If a previous run is still in-flight, immediately skip the new tick and emit an alert that job execution duration exceeds schedule frequency.
</details>

<details>
<summary><strong>Checkpoint 3: Scheduler Clock Drift vs. Database Timestamps</strong></summary>

**Scenario:** A cron job runs every hour to query rows: `SELECT * FROM events WHERE created_at >= NOW() - INTERVAL '1 hour'`. Over time, random events are permanently missed and skipped by the query. What causes this subtle bug?

*Explanation:*
Two major causes:
1. **Clock Skew:** The scheduler's host clock and the database server's clock differ by several seconds.
2. **Transaction Commit Invisibility:** A row created at 01:59:59 might not be committed until 02:00:02 due to a long transaction. When the job fires at 02:00:00, that row is invisible. In the next run at 03:00:00, the row is older than 1 hour and skipped forever.
**The Fix:** Use a **Watermark / High-Water Tracking Table**. Rather than using floating time windows (`NOW() - INTERVAL`), store the exact primary key or timestamp of the last processed record (`last_processed_id`). Each batch queries from `WHERE id > last_processed_id ORDER BY id ASC LIMIT 1000`.
</details>

---

> [!cheatsheet] Scheduling Recurring Jobs — Master Cheat Sheet
> ### 1. High-Availability Scheduling
> - **Decouple Clock from Work:** Scheduler enqueues task IDs; workers execute with standard retries/DLQ.
> - **Prevent Duplicate Ticks:** Use single-leader election (`StatefulSet` / etcd lease) or atomic Redis window locks (`SET lock:cron:{job}:{window} val NX EX ttl`).
>
> ### 2. Reliability & Data Integrity Guards
> - **Always UTC:** Avoid DST spring-forward skips and fall-back double runs.
> - **Overrun Coalesce Guard:** Acquire an `active` mutex so a slow 9-minute job on a 5-minute cron skips instead of piling up.
> - **Watermark Cursor:** Query `WHERE id > last_processed_id` instead of `created_at >= NOW() - INTERVAL '1 hour'`.
>
> ### 3. Production Checklist
> - [ ] Configure all scheduler clocks and cron expressions in `UTC`
> - [ ] Wrap periodic jobs in an atomic Redis window lock + downstream idempotency key
> - [ ] Add an overrun guard and alert if execution time approaches the cron interval
> - [ ] Replace floating `NOW()` time-window queries with a persisted watermark table

---

## Interview questions

> [!interview]
> **You scale `celery-beat` from 1 pod to 2 pods for high availability, and customers immediately get billed twice at midnight. Why, and how do you fix it?**  
> `celery-beat` has no built-in leader election, so both pods tick at `00:00 UTC` and enqueue identical tasks. Fix it by either running a single active scheduler with leader election (or BullMQ's Redis-deduplicated repeatable jobs), wrapping every periodic job in an atomic Redis window lock (`SET lock:cron:billing:2026-11 val NX EX 86400`), and attaching deterministic billing-cycle idempotency keys downstream.

> [!interview]
> **A cron job runs every 5 minutes (`*/5 * * * *`) to reindex records. When data grows and each run takes 9 minutes, the database crashes. What happened?**  
> Without an overrun/coalesce guard, the scheduler enqueues a new heavy job every 5 minutes while the previous run is still executing. Concurrent runs pile up, contend on the same rows and CPU, slow down further, and exhaust the database connection pool. Fix it with a running-execution lock (`SET lock:indexing "active" NX EX 900`) that skips overlapping ticks and fires an alert.

> [!interview]
> **Why does `SELECT * FROM events WHERE created_at >= NOW() - INTERVAL '1 hour'` silently miss records in an hourly cron job?**  
> Two reasons: (1) clock skew between the scheduler host and database server, and (2) transaction commit invisibility—a row with `created_at = 01:59:59` from a slow transaction that commits at `02:00:02` is invisible to the `02:00:00` query, and by `03:00:00` it is older than 1 hour and skipped forever. Use a persisted **watermark** (`last_processed_id`) instead.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Scheduling Recurring Jobs Quiz](/practice/quiz/backend-bg-scheduling-recurring-jobs/).

<details>
<summary><strong>1. What does `SET lock:cron:backup:2026-11-09-02 "pod-1" NX EX 3600` return to a second scheduler pod?</strong></summary>

`(nil)` — `NX` means "set only if not exists," so the second pod sees the lock is already held and skips enqueuing a duplicate job.
</details>

<details>
<summary><strong>2. Why should a scheduler never execute heavy database queries or backups directly in its own process?</strong></summary>

If the scheduler blocks on heavy work, subsequent cron ticks are delayed or missed; keeping the scheduler as a thin enqueuer lets worker pools scale and retry independently.
</details>

<details>
<summary><strong>3. What happens to a `02:30` daily cron job configured in `America/New_York` during Daylight Saving Time transitions?</strong></summary>

In March (spring forward from 02:00 to 03:00), `02:30` never occurs and the job is skipped; in November (fall back), `02:30` occurs twice and the job runs twice.
</details>

<details>
<summary><strong>4. In a 5-field cron expression `0 2 * * *`, when does the job run?</strong></summary>

Every day at `02:00` (minute `0`, hour `2`, every day of month, every month, every day of week).
</details>

<details>
<summary><strong>5. How do you prevent a slow periodic job from piling up concurrent executions when its runtime exceeds its schedule interval?</strong></summary>

Use an overrun/coalesce guard (an active-run mutex with TTL) so a new tick skips if the previous run is still in progress and emits an alert.
</details>

<details>
<summary><strong>6. Why is a watermark (`WHERE id > last_processed_id`) safer than `NOW() - INTERVAL '1 hour'` for batch sync jobs?</strong></summary>

A watermark cursor cannot miss rows due to clock skew or long-running transactions that commit after the cron tick's timestamp.
</details>

---

## Next

[04-transactional-emails](../04-transactional-emails/README.md) — you've been
"sending emails" as a stand-in for slow work all track. Now you'll actually
build them: the anatomy of a transactional email, personalizing with dynamic
data, sending from a background task (tying straight back to module 00), and
the deliverability basics (SPF/DKIM) that decide whether your mail lands in
the inbox or the spam folder.
