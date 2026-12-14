# 9.6 · Running Neo4j in Production: Docker, Security, Backup and Monitoring

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 6 of 8** · Prerequisites: [Lesson 9.1](../01-inside-neo4j-storage-transactions-and-memory/README.md), [Lesson 0.2](../../00-environment-setup/02-install-and-configure-neo4j/README.md) · Estimated Reading Time: 40 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Deploy declaratively with persistent volumes.** Never store `/data` inside a container's ephemeral filesystem; map `NEO4J_*` env vars (`.` → `_`, `_` → `__`) in `docker-compose.yml` with sized heap and page cache.
> 2. **Secure in layers.** Keep Browser (`7474`) off the public internet, restrict Bolt (`7687`) to private subnets with TLS (`neo4j+s://`), and create per-service least-privilege users instead of sharing `neo4j`.
> 3. **Know your edition's backup tool.** Community uses offline `neo4j-admin database dump` / `load` (database stopped); Enterprise supports online full/differential `backup`.
> 4. **A backup only counts after a restore drill.** Store backups off-host and restore the latest backup into a scratch volume monthly to verify counts and measure real recovery time.
> 5. **Monitor the signals that fail first.** Alert on page-cache hit ratio (<98%), GC pauses (>1 s), long-running transactions (`SHOW TRANSACTIONS`), and disk free space (<20%).

A laptop install and a production database are different jobs. Production means a repeatable deployment, locked-down access, backups you have *restored* at least once, and graphs of the things that fail first. This lesson builds that checklist.

---

## Roadmap

Taking Neo4j to production requires declarative container configuration, layered security, verified off-host backups, and proactive transaction and memory monitoring.

After this lecture you will be able to:
- Run Neo4j in **Docker Compose** with persistent volumes and sized memory.
- Secure it: authentication, **roles and privileges**, and TLS.
- Back up and restore with `neo4j-admin`, and know which commands need which edition.
- Watch the right signals: slow queries, page-cache hit ratio, transactions.

> [!key]
> Persist `/data` on named volumes, enforce layered network/TLS/RBAC security, store backups off-host with monthly scratch restore drills, and alert on page-cache hit ratio, GC pauses, slow transactions, and disk space.

---

## Prerequisites

- [Lesson 9.1: Inside Neo4j](../01-inside-neo4j-storage-transactions-and-memory/README.md) and [Lesson 0.2: Install and Configure Neo4j](../../00-environment-setup/02-install-and-configure-neo4j/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Backup Nobody Had Restored
A startup ran a nightly dump of its graph for a year. The day a bad migration deleted 200,000 relationships, they discovered three things: the dump job had been writing to the container's own disk (lost with the container), the file that did exist was a dump of the *wrong database name*, and nobody knew the restore command. Recovery took 31 hours from application logs. The new routine puts backups on a separate volume and bucket, names the database in the job, and runs a **restore drill into a scratch instance every month**, so the first restore is never during an emergency.

| Aspect | Old Way | New Way |
| :--- | :--- | :--- |
| **Deployment** | Hand-run `docker run` from memory | `docker-compose.yml` in Git, same everywhere |
| **Data** | Inside the container | Named volumes (or persistent disks) |
| **Passwords** | Default `neo4j/neo4j` or a shared admin | Secrets from the environment, per-service users and roles |
| **Backups** | "We have a cron" | Off-host backups plus a monthly restore drill |
| **Monitoring** | Look when users complain | Alerts on page-cache hit ratio, long-running queries, disk |

---

## Real-World Analogy & First-Principles Mental Model

A production database is a **bank vault with a delivery door**. The vault (data volume) must survive the building being rebuilt (container replaced). Every employee gets a **key card for the rooms they need** (roles), not the master key. The **tape backups are only worth anything if someone has proven they can rebuild the vault from them**.

> [!model]
> Think of **Docker env-var mapping** (`server.memory.heap.max_size` → `NEO4J_server_memory_heap_max__size`) as escaping punctuation for shell/YAML: dots become single underscores (`_`), and literal underscores become double underscores (`__`).

> [!pitfall]
> **Copying `/data` files while Neo4j is running or storing backups on the same disk.** Copying live store files produces a corrupt, inconsistent snapshot, and local-disk backups die with the server. Always use `neo4j-admin database dump` (offline) or Enterprise online `backup`, and ship artifacts off-host.

---

## Core Concepts

### 1. Docker Compose with Sized Memory and Volumes

```yaml
services:
  neo4j:
    image: neo4j:5
    restart: unless-stopped
    ports:
      - "7474:7474"   # Browser (HTTP): do not expose publicly
      - "7687:7687"   # Bolt: the driver port
    environment:
      NEO4J_AUTH: neo4j/${NEO4J_PASSWORD}          # from a secret, not committed
      NEO4J_ACCEPT_LICENSE_AGREEMENT: "no"         # only needed for enterprise images
      NEO4J_PLUGINS: '["graph-data-science", "apoc"]'
      NEO4J_server_memory_heap_initial__size: 4G
      NEO4J_server_memory_heap_max__size: 4G
      NEO4J_server_memory_pagecache_size: 12G
    volumes:
      - neo4j-data:/data
      - neo4j-logs:/logs
      - ./backups:/backups
volumes:
  neo4j-data:
  neo4j-logs:
```

In the Docker image, environment variables map to settings: `NEO4J_` plus the setting name, with `.` written as `_` and a literal `_` written as `__`. So `server.memory.heap.max_size` becomes `NEO4J_server_memory_heap_max__size`.

### 2. Security in Layers

| Layer | What | Notes |
| :--- | :--- | :--- |
| **Network** | Expose Bolt (7687) only to your app subnet, never the Browser port to the internet | Firewall or private network |
| **Authentication** | Strong password for `neo4j`, one user per service | `CREATE USER`, `ALTER USER` |
| **Authorisation** | Roles and privileges | **Custom roles and fine-grained privileges are Enterprise** |
| **Encryption** | TLS on Bolt and HTTPS | Use `bolt+s://` or `neo4j+s://` from clients |
| **Secrets** | Passwords from a secret store | Never in Git |

Role-based access control (Enterprise and Aura):

```cypher
CREATE ROLE analyst;
GRANT ACCESS ON DATABASE neo4j TO analyst;
GRANT MATCH {*} ON GRAPH neo4j NODES * TO analyst;
GRANT MATCH {*} ON GRAPH neo4j RELATIONSHIPS * TO analyst;
DENY READ {email} ON GRAPH neo4j NODES Author TO analyst;

CREATE USER ana SET PASSWORD $pw CHANGE NOT REQUIRED;
GRANT ROLE analyst TO ana;
SHOW USER ana PRIVILEGES AS COMMANDS;
```

This analyst can read the graph but never `Author.email`. In **Community Edition** you get users and the built-in roles only, so the application layer and the network must do more of the work.

### 3. Backup and Restore

| Command | Online? | Edition | Use |
| :--- | :--- | :--- | :--- |
| `neo4j-admin database dump <db>` | **No**, the database must be stopped | Community and Enterprise | Portable single-file snapshot |
| `neo4j-admin database load <db>` | No | Community and Enterprise | Restore a dump |
| `neo4j-admin database backup` | **Yes** | **Enterprise** | Online full and differential backups |
| `neo4j-admin database restore` | No | Enterprise | Restore an online backup |

Community example with Docker (stop the database, dump, start):

```bash
docker compose stop neo4j
docker run --rm -v neo4j-data:/data -v "$PWD/backups":/backups neo4j:5 \
  neo4j-admin database dump neo4j --to-path=/backups
docker compose start neo4j
```

Restore drill into a scratch volume:

```bash
docker run --rm -v scratch-data:/data -v "$PWD/backups":/backups neo4j:5 \
  neo4j-admin database load neo4j --from-path=/backups --overwrite-destination=true
```

### 4. Monitoring: What to Watch

| Signal | Where | Alert when |
| :--- | :--- | :--- |
| **Page-cache hit ratio** | Metrics, or JMX (Lesson 9.1) | Below about 98 percent |
| **Heap used and GC pauses** | JVM metrics | Pauses over 1 second, heap steadily near max |
| **Long-running queries** | `SHOW TRANSACTIONS` | Running longer than your SLA |
| **Disk free** | OS | Under 20 percent (logs and store grow) |
| **Query log** | `db.logs.query.enabled` (Enterprise) | Slow queries, for tuning |

```cypher
SHOW TRANSACTIONS YIELD transactionId, currentQuery, elapsedTime, status
WHERE elapsedTime > duration('PT30S')
RETURN transactionId, currentQuery, elapsedTime;
// A runaway query can be stopped:
TERMINATE TRANSACTIONS 'neo4j-transaction-123';
```

```mermaid
flowchart TD
  APP["Application"] -->|"bolt+s, per-service user"| NEO["Neo4j container"]
  NEO --> VOL["Data volume"]
  NEO -->|"dump / backup"| BK["Off-host backup"]
  BK -->|"monthly restore drill"| SCR["Scratch instance"]
  NEO -->|"metrics & logs"| MON["Monitoring & alerts"]
```

*Caption: A backup counts only after the restore drill proves it. Metrics tell you before users do.*

---

## Step-by-Step Walkthrough: Health Check Script

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m9_health_check.py`, which a scheduler or monitor can run every minute:

```python
import os
import sys
from neo4j import GraphDatabase

URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])
SLOW_SECONDS = 30


def main() -> int:
    problems: list[str] = []
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        driver.verify_connectivity()

        recs, _, _ = driver.execute_query(
            "SHOW DATABASES YIELD name, currentStatus WHERE name = 'neo4j' RETURN currentStatus AS s",
            database_="system",
        )
        if not recs or recs[0]["s"] != "online":
            problems.append("database neo4j is not online")

        slow, _, _ = driver.execute_query(
            """
            SHOW TRANSACTIONS YIELD transactionId, elapsedTime
            WHERE elapsedTime > duration({seconds: $s}) RETURN count(*) AS n
            """,
            s=SLOW_SECONDS, database_="neo4j",
        )
        if slow[0]["n"] > 0:
            problems.append(f"{slow[0]['n']} transactions running over {SLOW_SECONDS}s")

    for p in problems:
        print("PROBLEM:", p)
    print("OK" if not problems else "FAILED")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
```

**Expected Output:**
```text
OK
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Data inside the container** | All data lost on `docker rm` | Named volume or persistent disk |
| **Browser port open to the internet** | Anyone can try passwords | Private network or VPN only |
| **Single shared admin user** | No audit trail, one leak is total | One user per service, least-privilege roles |
| **Backups on the same disk** | Disk failure takes both | Off-host copy |
| **Never restoring a backup** | Backup turns out unusable | Monthly restore drill |
| **Copying store files while running** | Corrupt, inconsistent copy | Use `dump` (offline) or Enterprise online backup |
| **No disk alert** | Database stops when the disk fills | Alert at 80 percent |

---

## Practice Exercises

### Easy: Translate a Setting
What environment variable sets `server.memory.pagecache.size` in the Docker image?

<details>
<summary>Show Solution</summary>

`NEO4J_server_memory_pagecache_size`. Dots become single underscores. A literal underscore in a name, as in `max_size`, becomes a double underscore: `NEO4J_server_memory_heap_max__size`.

</details>

### Medium: Pick the Backup
You run Community Edition and can accept 5 minutes of downtime at 03:00. Which backup command, and what is the risk?

<details>
<summary>Show Solution</summary>

Stop the database, run `neo4j-admin database dump`, start it again, then copy the file off-host. The risk is that you can lose up to a day of writes, since there is no point-in-time or online backup in Community. Reduce it with a more frequent dump or by moving to Enterprise or Aura.

</details>

### Hard: Least Privilege
Design the access for a reporting service that must read everything except `Author.email` and must never write.

<details>
<summary>Show Solution</summary>

Create a role `reporting` with `GRANT ACCESS`, `GRANT MATCH {*}` on nodes and relationships, and `DENY READ {email}` on `Author`. Do not grant any `WRITE`. Create a dedicated user, grant it only that role, and connect with `neo4j+s://`. Verify with `SHOW USER ... PRIVILEGES AS COMMANDS` and a test that a write is rejected.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "How do you know your Neo4j backups are good?"

<details>
<summary>Show Solution</summary>

"By restoring them. Backups go off-host on a schedule. Once a month a job restores the newest backup into a scratch instance, runs a verification query set (node and relationship counts per label, a few known paths) and compares them to expected ranges. The drill also times the restore, so we know our real recovery time. Alerts fire if a backup is missing or the drill fails."

</details>

---

## Practice Labs & Active Recall

### Lab 1: Docker Env-Var Mapping & Persistent Volume Audit
> [!exercise]
> **Goal:** Translate Neo4j memory/TLS settings into `docker-compose.yml` `NEO4J_*` environment variables (`.` -> `_`, `_` -> `__`) and verify `/data` and `/backups` survive `docker compose down && docker compose up -d`.
>
> **Concrete Input:**
> - Settings: `server.memory.heap.max_size=8g`, `server.memory.pagecache.size=24g`, `server.bolt.tls_level=REQUIRED`
>
> **Expected Output:**
> ```yaml
> environment:
>   NEO4J_server_memory_heap_max__size: "8g"
>   NEO4J_server_memory_pagecache_size: "24g"
>   NEO4J_server_bolt_tls__level: "REQUIRED"
> volumes:
>   - neo4j_data:/data
>   - ./backups:/backups
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```bash
> docker compose down
> docker compose up -d
> # Verify data persisted on named volume and config applied:
> docker compose exec neo4j cypher-shell -u neo4j -p "$NEO4J_PASS" "SHOW SETTINGS YIELD name, value WHERE name CONTAINS 'pagecache' RETURN name, value;"
> ```
> **Why it works:** Neo4j's Docker entrypoint decodes `__` back to `_` and `_` back to `.`; omitting the double underscore silently ignores the setting and falls back to defaults! Named volumes decouple `/data` from container lifecycles.
>
> </details>

### Lab 2: Offline Dump & Monthly Scratch Restore Drill
> [!exercise]
> **Goal:** Perform a Community-edition offline dump of the `neo4j` database into `/backups`, then restore it into a separate scratch container and assert node/relationship counts match.
>
> **Concrete Input:**
> - Live DB: `neo4j` (`125,000` `:Work` nodes, `840,000` `:CITES` edges).
>
> **Expected Output:**
> - `neo4j-admin database dump neo4j --to-path=/backups` creates `neo4j.dump` off-host.
> - Scratch restore (`neo4j-admin database load neo4j --from-path=/backups --overwrite-destination=true`) passes `MATCH (w:Work) RETURN count(w)` = `125,000`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```bash
> # 1. Stop live Community container (or use Enterprise online backup)
> docker compose stop neo4j
> docker compose run --rm neo4j neo4j-admin database dump neo4j --to-path=/backups
> docker compose start neo4j
>
> # 2. Restore into scratch volume to prove recoverability:
> docker run --rm -v scratch_data:/data -v ./backups:/backups neo4j:5 \
>   neo4j-admin database load neo4j --from-path=/backups --overwrite-destination=true
> ```
> **Why it works:** A backup stored inside the container's ephemeral disk dies with the container, and an untested dump often fails on database-name mismatch or permissions during an outage. Monthly scratch drills verify RTO and data integrity.
>
> </details>

### Spot the Bug: Ephemeral `/data` & Misnamed Env Var
> [!exercise]
> **Find the 2 production bugs** in this `docker-compose.yml` snippet:
> ```yaml
> services:
>   neo4j:
>     image: neo4j:5
>     ports: ["7474:7474", "7687:7687"]
>     environment:
>       NEO4J_AUTH: "neo4j/neo4j"
>       NEO4J_server_memory_pagecache_size: "32g"
>       NEO4J_server_memory_heap_max_size: "8g"
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (No `/data` volume + public `7474` + default `neo4j/neo4j`):** Recreating the container wipes the entire database! Exposing `7474` on `0.0.0.0` exposes Neo4j Browser to the internet, and `neo4j/neo4j` is rejected/insecure. **Fix:** Mount `/data` to a named/persistent volume, bind `7474` to `127.0.0.1` (or disable HTTP), use secrets for `NEO4J_AUTH`, and create least-privilege RBAC users.
> 2. **Bug 2 (`NEO4J_server_memory_heap_max_size` single underscore):** Missing double underscore `__` for `max_size`! Neo4j ignores it and uses default heap. **Fix:** `NEO4J_server_memory_heap_max__size: "8g"`.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (200 GB Neo4j store):
- **Community offline `dump` downtime:** Stopping the database to dump 200 GB to disk takes `~25–40 minutes` of full outage every night!
- **Unmonitored disk & long transactions:** Transaction logs (`neostore.transaction.db.*`) grow rapidly under heavy writes; hitting `<5%` free disk corrupts/halts Neo4j, while one runaway `MATCH (n) DETACH DELETE n` holds locks and blocks all traffic.
- **Production trace:** Switch to **Enterprise online `backup`** (incremental/differential with zero downtime), set `db.transaction.timeout=30s`, configure log retention (`server.tx_log.rotation.retention_policy=2 days`), and alert on `pagecache hit ratio < 98%`, `GC pause > 1s`, and `disk free < 20%`.

```mermaid
flowchart LR
    MON["Metrics: HitRatio <98%<br/>GC >1s, Disk <20%"] -->|"Alert"| OPS["On-Call / Triage<br/>(SHOW TRANSACTIONS)"]
    DB["Live Neo4j (/data Volume)"] -->|"Online/Scheduled"| BKP["Off-Host Bucket<br/>(/backups)"]
    BKP -->|"Monthly Drill"| SCR["Scratch Container<br/>(Verify Count + RTO)"]
```

### When to Use vs. When NOT to Use Production Hardening Patterns
| Scenario | Action | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Any persistent Neo4j deployment** | **Mount `/data` on named volume + off-host backups** | Never store `/data` or backups inside the container's ephemeral layer. |
| **Multi-service access** | **Per-service least-privilege RBAC roles + TLS (`neo4j+s://`)** | Never share the `neo4j` superuser password across apps. |
| **Exposing Neo4j Browser (`7474`) on public `0.0.0.0`** | **No (anti-pattern)** | Keep `7474` private/SSH-tunneled and restrict `7687` to private subnets. |

### Explain Out Loud in 60s (Active Recall)
1. **What is the Neo4j Docker environment variable escaping rule?**
   <details><summary>Model Answer</summary>Prefix with `NEO4J_`, convert every dot `.` to a single underscore `_`, and convert every literal underscore `_` to a double underscore `__` (e.g., `server.memory.heap.max_size` becomes `NEO4J_server_memory_heap_max__size`).</details>
2. **What is the difference between Community and Enterprise backups, and why is a monthly restore drill mandatory?**
   <details><summary>Model Answer</summary>Community uses offline `neo4j-admin database dump` (requires stopping the DB), while Enterprise supports online full/differential `backup`. A monthly restore drill into a scratch volume proves the backup is readable, names the right DB, and establishes real recovery time.</details>
3. **Which four production signals fail first before a Neo4j outage?**
   <details><summary>Model Answer</summary>Page-cache hit ratio dropping below 98%, JVM GC pauses exceeding 1 second, long-running/blocked transactions in `SHOW TRANSACTIONS`, and disk free space dropping below 20%.</details>

---

## Quiz

1. How do you set `server.memory.heap.max_size` in the Docker image?
   - A) `NEO4J_server_memory_heap_max__size`
   - B) `HEAP=4G`
   - C) `NEO4J_HEAP.MAX`
   - D) It cannot be set
2. Which command needs the database to be stopped?
   - A) `neo4j-admin database dump`
   - B) `SHOW TRANSACTIONS`
   - C) `SHOW DATABASES`
   - D) `EXPLAIN`
3. Where do fine-grained custom roles and privileges live?
   - A) Enterprise and Aura
   - B) Only in Python
   - C) Community only
   - D) Nowhere
4. Which port should *not* be reachable from the public internet?
   - A) 7474 (Browser) and 7687 (Bolt)
   - B) 443 behind a load balancer for your app
   - C) None
   - D) Only 22
5. What makes a backup trustworthy?
   - A) A successful restore drill
   - B) A file that exists
   - C) A nightly cron entry
   - D) A large file size

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-neo4j-production-ops/)

---

## Interview questions

> [!interview]
> How do you prove that your Neo4j backup strategy actually works before an outage hits?

<details><summary>What a strong answer covers</summary>

- Ship backups off-host (e.g., object storage) with explicit database names (`neo4j-admin database dump neo4j` or Enterprise online `backup`).
- Run an automated **monthly restore drill** into a scratch volume/instance (`neo4j-admin database load ... --overwrite-destination=true`).
- Run verification queries (node/relationship counts per label, known paths), record the restore duration (RTO), and alert if any drill fails or a backup is missing.

</details>

> [!interview]
> How do you configure least-privilege access for a read-only analytics service that must not read `Author.email`?

<details><summary>What a strong answer covers</summary>

- Create a dedicated role (`CREATE ROLE reporting`) with `GRANT ACCESS ON DATABASE neo4j`, `GRANT MATCH {*}` on nodes/relationships, and `DENY READ {email} ON GRAPH neo4j NODES Author`.
- Create a per-service user with no write privileges, assign only that role, verify with `SHOW USER ... PRIVILEGES AS COMMANDS`, and require `neo4j+s://` TLS on a private subnet.

</details>

> [!interview]
> What are the first four production metrics or signals you alert on for a Neo4j instance?

<details><summary>What a strong answer covers</summary>

1. **Page-cache hit ratio** (<98% indicates working set no longer fits in RAM).
2. **JVM heap & GC pauses** (pauses >1 s or heap pinned near max).
3. **Long-running transactions** (`SHOW TRANSACTIONS WHERE elapsedTime > SLA`, with `TERMINATE TRANSACTIONS` for runaways).
4. **Disk free space** (<20%, since store files and transaction logs halt writes if disk fills).

</details>

---

> [!cheatsheet] Running Neo4j in Production — Master Cheat Sheet
> ### 1. Docker & Security
> - **Env Mapping:** `.` → `_`, literal `_` → `__` (e.g., `NEO4J_server_memory_heap_max__size`).
> - **Volumes:** Always mount `/data` and `/logs` on persistent named volumes.
> - **Access:** Keep `7474` off public internet; `7687` behind private subnet + `neo4j+s://` TLS; per-service RBAC users.
>
> ### 2. Backup & Monitoring
> - **Community:** `docker compose stop` → `neo4j-admin database dump neo4j` → `start` (offline).
> - **Enterprise:** `neo4j-admin database backup` (online full/differential).
> - **Alerts:** Page-cache hit ratio <98%, GC >1 s, slow tx (`SHOW TRANSACTIONS`), disk <20%.
>
> ### 3. Production Checklist
> - [ ] `/data` and `/logs` stored on persistent volumes outside the container
> - [ ] Per-service users and least-privilege roles configured (`neo4j+s://` TLS enabled)
> - [ ] Off-host backups verified by a monthly scratch restore drill
> - [ ] Health check (`SHOW DATABASES`, slow tx) and disk/memory alerts active

---

## Guided Project Update
- **Added:** `docker-compose.yml` for the OpenAlex graph with sized memory and volumes, a dump and restore script, and `src/m9_health_check.py`.

---

## Summary
1. Deploy from a Compose file with named volumes and sized memory.
2. Secure in layers: network, per-service users, roles, TLS, secrets.
3. Know which backup commands are online and which edition they need, and drill the restore.
4. Alert on page cache, GC, long transactions and disk.

---

## Glossary
- **Dump:** An offline single-file snapshot made by `neo4j-admin database dump`.
- **RBAC:** Role-based access control: users get roles, roles hold privileges.
- **TLS:** Encryption of the connection between driver and server.
- **Restore drill:** A scheduled test that restores a backup into a scratch environment.

---

## Next Lesson
In [Lesson 9.7: Clustering, High Availability and Read Scaling](../07-clustering-high-availability-and-read-scaling/README.md), you will see how Neo4j stays up when a server fails.

---

## Further Reading
- [Neo4j Operations Manual: Docker](https://neo4j.com/docs/operations-manual/current/docker/) — Neo4j Official Documentation
- [Neo4j Operations Manual: Backup and restore](https://neo4j.com/docs/operations-manual/current/backup-restore/) — Neo4j Official Documentation
- [Neo4j Operations Manual: Authentication and authorization](https://neo4j.com/docs/operations-manual/current/authentication-authorization/) — Neo4j Official Documentation
