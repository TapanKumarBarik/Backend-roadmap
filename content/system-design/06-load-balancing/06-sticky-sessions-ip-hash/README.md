# Lesson 06: Sticky Sessions & IP Hash — Why Session Affinity Bites

<!-- hero: hld -->
**Track 06: Load Balancing · Lesson 6 of 14** · Prerequisites: [Lesson 05: Consistent Hashing](../05-consistent-hashing-explained/README.md)

> [!sixty]
> 1. **Sticky sessions trade resilience for convenience.** Routing a client's requests to the same backend (by IP hash or cookie) rescues apps with in-memory state, but breaks even load, failover, and zero-downtime deploys.
> 2. **IP hash fails behind shared NATs.** Corporate offices, universities, and mobile carrier NATs put thousands of users behind one public IP—pinning all of them onto a single backend.
> 3. **Affinity stalls autoscaling.** When you scale out from $N$ to $N+k$, existing pinned users stay on the old overloaded nodes while new servers sit nearly idle.
> 4. **Externalize state to make backends stateless.** Store sessions and carts in Redis/PostgreSQL or signed JWTs so any healthy replica can serve any request.
> 5. **Use affinity for speed, never correctness.** Warm local L1 caches are a valid use of soft affinity; if a server restart loses user state, state lives in the wrong place.

> [!TIP]
> **Free PDF Notes:** [Download SD-G-006.pdf](/notes/system-design/SD-G-006.pdf)

## Roadmap

Session affinity is one of the most common shortcuts in web architectures—and one of the most frequent causes of uneven autoscaling and lost user state during deployments.

After this lecture you will be able to:
- Contrast IP-hash affinity and cookie-based stickiness (ALB/HAProxy) and identify when each breaks.
- Explain why corporate/carrier NATs create hotspots under `ip_hash` and why mobile IP changes break it.
- Quantify why long affinity TTLs prevent newly autoscaled servers from absorbing existing traffic.
- Migrate stateful in-memory sessions to Redis or signed JWTs so deployments and failovers are lossless.
- Handle inherently sticky WebSocket connections at scale using a shared pub/sub backplane.

> [!key]
> Sticky sessions pin a client to one backend via IP hash or cookies, which hurts load balance, autoscaling, and deploy safety—externalize session state to Redis, a database, or JWTs so affinity is at most a performance hint, never required for correctness.

> [!model]
> **Mental Model — Assigned Seating vs. Shared Locker Room:** Sticky sessions give every customer an assigned chair inside one specific restaurant kitchen; if that kitchen closes for cleaning (a deploy), your meal disappears. Stateless servers with Redis are a shared locker room: any chef can grab your order ticket from the shared board and finish serving you seamlessly.

---

## 1. Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Session affinity / stickiness** | Same client → same backend | ALB sticky sessions |
| **IP hash** | Backend from hashed client IP | NGINX `ip_hash` |
| **Cookie stickiness** | Cookie names the backend | HAProxy `cookie SRV insert` |
| **Session store** | Shared external state | Redis `sess:{id}` |
| **Stateless server** | No per-user state in process memory | JWT or Redis-backed sessions |

---

## 2. Component Breakdown, Anatomy & Observability Gap

**Why stickiness exists:** cart/session in process memory → next request on another server looks empty.

| Method | How | Strengths | Weaknesses |
| :--- | :--- | :--- | :--- |
| IP hash | Hash client IP | No cookie state; any protocol | NAT / mobile IP changes → hot servers |
| Cookie | LB or app cookie | Precise per user; survives IP change | L7 only; expiry / Secure flags |

```mermaid
flowchart TD
    U[Uneven load] --> F[Fragile failover] --> D[Hard deploys]
    S[Stateless app] --> R[Redis / DB / JWT]
```

> [!WARNING]
> **The Observability Gap:** Autoscaling “worked” (new nodes up) while **CPU stays skewed** — sticky users never leave old nodes. Watch **per-backend active sessions / RPS vs node age**, not only desired replica count.

---

## 3. Mathematical Model & Saturation

Under IP hash with a corporate NAT of size $U$ users sharing one public IP:

$$
\text{all } U \text{ users} \mapsto \text{one backend}
$$

Cookie stickiness with long TTL: after scale-out from $N$ to $N+k$, new capacity receives only **new** sessions until TTL expires:

$$
\text{traffic to new nodes} \approx \lambda_{\text{new sessions}} \ll \lambda_{\text{total}}
$$

| Affinity TTL | Scale-out effectiveness |
| :--- | :--- |
| None (stateless) | Immediate |
| Minutes | Gradual |
| Hours / indefinite | New nodes idle |

---

## 4. Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| Sessions per backend | Skew / NAT hotspot |
| New vs sticky request ratio | Scale-out lag |
| Logout / empty-cart rate on deploy | State-in-memory smell |
| Cookie size | Oversized JWT/cookie risk |

---

## 5. Compounding Effects at Scale

$N$ servers, sticky deploy without drain: fraction of users hit per rolling restart ≈ $1/N$ per step; over a full roll ≈ large share lose in-memory carts.

| Servers | Restart without drain | Typical user impact |
| :--- | :--- | :--- |
| 6 | One-by-one | ~30%+ lose carts during sale (incident) |
| Many + NAT IP hash | Steady state | Thousands pinned to one box |

---

## 6. Numbers Every Backend Engineer Must Know

| Fact | Value |
| :--- | :--- |
| Redis session TTL example | 30 min (`SETEX`) |
| ALB stickiness | Duration-based or app-cookie |
| Cookie flags | `Secure`, `HttpOnly`, sensible expiry |
| WebSockets | Inherently sticky for connection life |

---

## 7. Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant User
    participant LB
    participant B as Server B
    User->>LB: request
    LB-->>User: Set-Cookie SRV=s2
    User->>LB: Cookie SRV=s2
    LB->>B: always B
    Note over B: cart in memory
    Note over B: deploy/crash → cart gone
```

**When stickiness is fine:** warm local caches (losing affinity harmless); WebSockets; temporary legacy bridge. Rule: affinity for speed only.

---

## 8. Hierarchical Budgets & Capacity Sizing

| Instead of | Do |
| :--- | :--- |
| In-memory sessions | Redis/DB or signed JWT |
| IP hash | Avoid behind shared NAT; prefer cookie or no affinity |
| Stickiness for cache locality | Prefer consistent hashing on a key (lesson 5) |
| Legacy app | Cookie stickiness short-term + migrate state out |

---

## 9. Top Engineering Mitigation Techniques

1. Externalize sessions (Redis) or use tokens.
2. Prefer cookie over IP hash when affinity is temporary.
3. Drain sticky sessions on deploy.
4. Short affinity TTL if used as a hint.
5. Pub/sub backplane for WebSocket fan-out across nodes.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** E-commerce with sticky in-memory carts on six servers. Deploy restarted without draining → each restart dropped pinned sessions → **~30% of shoppers lost carts** during a sale; conversions fell.

```mermaid
sequenceDiagram
    participant Deploy
    participant Svc as Sticky server
    participant Shopper
    Deploy->>Svc: restart (no drain)
    Note over Svc: in-memory carts wiped
    Shopper-->>Shopper: empty cart / logout
```

**Fix:** Carts/sessions to Redis; stickiness off; connection draining; kill-test during peak.  
**Lesson:** If a restart can lose user state, state lives in the wrong place.

---

## 11. Multi-Language Production Code

````carousel
```go
package session

import (
	"crypto/rand"
	"crypto/sha1"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"sync"
	"time"
)

func IPHashBackend(ip string, backends []string) string {
	sum := sha1.Sum([]byte(ip))
	idx := binary.BigEndian.Uint32(sum[:4]) % uint32(len(backends))
	return backends[idx]
}

// In-memory stand-in for Redis SETEX — swap for a real store in production.
type Store struct {
	mu   sync.Mutex
	data map[string][]byte
	exp  map[string]time.Time
}

func NewStore() *Store {
	return &Store{data: map[string][]byte{}, exp: map[string]time.Time{}}
}

func (s *Store) Create(userID string) string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	sid := hex.EncodeToString(b)
	body, _ := json.Marshal(map[string]string{"user": userID})
	s.mu.Lock()
	s.data[sid] = body
	s.exp[sid] = time.Now().Add(30 * time.Minute)
	s.mu.Unlock()
	return sid
}
```
<!-- slide -->
```typescript
import { createHash, randomBytes } from "crypto";

export function ipHashBackend(ip: string, backends: string[]): string {
  const h = createHash("sha1").update(ip).digest();
  const idx = h.readUInt32BE(0) % backends.length;
  return backends[idx];
}

export async function createSession(
  redis: { set: (k: string, v: string, opts: object) => Promise<unknown> },
  userId: string,
) {
  const sid = randomBytes(16).toString("hex");
  await redis.set(`sess:${sid}`, JSON.stringify({ user: userId }), { EX: 1800 });
  return sid;
}
```
<!-- slide -->
```python
import hashlib, json, uuid
import redis

r = redis.Redis()

def ip_hash_backend(ip: str, backends: list[str]) -> str:
    h = int(hashlib.sha1(ip.encode()).hexdigest()[:8], 16)
    return backends[h % len(backends)]

def create_session(user_id: str) -> str:
    sid = uuid.uuid4().hex
    r.setex(f"sess:{sid}", 1800, json.dumps({"user": user_id}))
    return sid

def load_session(sid: str):
    raw = r.get(f"sess:{sid}")
    return json.loads(raw) if raw else None
```
<!-- slide -->
```csharp
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

public static class Affinity
{
    public static string IpHashBackend(string ip, string[] backends)
    {
        var hash = SHA1.HashData(Encoding.UTF8.GetBytes(ip));
        var idx = BitConverter.ToUInt32(hash, 0) % (uint)backends.Length;
        return backends[idx];
    }
}

public sealed class RedisSessionStore
{
    private readonly IDatabase _db;
    public RedisSessionStore(IDatabase db) => _db = db;

    public async Task<string> CreateAsync(string userId)
    {
        var sid = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        var json = JsonSerializer.Serialize(new { user = userId });
        await _db.StringSetAsync($"sess:{sid}", json, TimeSpan.FromMinutes(30));
        return sid;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
# NAT hotspot: 5000 users, 50 public IPs (100 users/IP), 6 backends via IP hash
python -c "
import hashlib
from collections import Counter
backends=[f's{i}' for i in range(6)]
def pick(ip):
  h=int(hashlib.sha1(ip.encode()).hexdigest()[:8],16)
  return backends[h%6]
c=Counter()
for pub in range(50):
  ip=f'203.0.113.{pub}'
  for _ in range(100): c[pick(ip)]+=1
print(dict(c))
"
```

```text
# NGINX IP hash
upstream app { ip_hash; server 10.0.1.11:8000; server 10.0.1.12:8000; }

# HAProxy cookie stickiness
cookie SRV insert indirect nocache httponly secure
server app1 10.0.1.11:8000 check cookie s1
```

---

> [!pitfall]
> **Common Pitfall — Autoscaling While Pinned:** Engineers often watch an autoscaler launch 6 new containers during a traffic spike, yet CPU on the original 4 containers stays at 95%. Because existing users are pinned by long-lived sticky cookies, only brand-new sessions reach the new nodes.

## 13. Common Mistakes to Avoid

- Relying on stickiness for correctness.
- IP hash behind shared NAT.
- Sticky cookies without expiry / `Secure` / `HttpOnly`.
- Deploying without draining sticky sessions.
- Autoscaling that adds idle servers because users stay pinned.
- Huge objects in cookies or JWTs.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Session affinity** | Same client to same backend |
| **Sticky session** | Stickiness by cookie or IP |
| **IP hash** | Backend from hashed client IP |
| **Cookie stickiness** | Cookie names the backend |
| **NAT** | Many clients behind one public IP |
| **Session store** | External shared state |
| **JWT** | Signed token carried by the client |
| **Draining** | Finish sessions before removal |
| **Stateless server** | Keeps no per-user state locally |

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. What are sticky sessions? [BASIC]</strong></summary>

The LB sends all requests from a client to the same backend, using source IP or a cookie.

</details>

<details>
<summary><strong>Q2. How does IP hash work? [BASIC]</strong></summary>

Hash the client IP to pick a backend; same IP gives the same server without extra cookie state.

</details>

<details>
<summary><strong>Q3. Why are sticky sessions problematic? [BASIC]</strong></summary>

Uneven load, lost sessions on failure, harder deploys/autoscaling; IP hash also breaks with shared or changing IPs.

</details>

<details>
<summary><strong>Q4. What is the better approach? [BASIC]</strong></summary>

Store session state in Redis, a database, or a signed token so any server can handle any request.

</details>

<details>
<summary><strong>Q5. Users lose carts after every deploy. Why and fix? [SCENARIO]</strong></summary>

Sessions are in server memory. Externalize to Redis and drain connections on deploy.

</details>

<details>
<summary><strong>Q6. Many users from one company hit one server. [SCENARIO]</strong></summary>

IP hash behind a shared NAT. Switch to cookie stickiness or remove the need for affinity.

</details>

<details>
<summary><strong>Q7. Add servers but they stay idle. [SCENARIO]</strong></summary>

Existing users are pinned; only new users reach new nodes. Shorten affinity or externalize state.

</details>

<details>
<summary><strong>Q8. Keep WebSockets working across scaling. [SCENARIO]</strong></summary>

Connections are inherently sticky; use a shared pub/sub backplane so any node can reach any client.

</details>

<details>
<summary><strong>Q9. Is stickiness ever good? [TRICKY]</strong></summary>

As an optimization (warm local caches) if losing it is harmless.

</details>

<details>
<summary><strong>Q10. JWT sessions versus server sessions? [TRICKY]</strong></summary>

JWTs avoid a store but are hard to revoke and grow with claims; server sessions revoke easily but need a store.

</details>

<details>
<summary><strong>Q11. Can consistent hashing give stickiness? [TRICKY]</strong></summary>

Yes — hash a session ID on a ring so affinity survives most scaling events.

</details>

<details>
<summary><strong>Q12. Does a cookie work for non-HTTP traffic? [TRICKY]</strong></summary>

No — use source IP or a connection-level key at layer 4.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Sticky Sessions & IP Hash — Master Cheat Sheet
> ### 1. Affinity Mechanisms
> - **IP Hash (`ip_hash`):** Hashes client source IP; works at L4/L7 without cookies, but breaks behind shared NATs and changing mobile IPs.
> - **Cookie Stickiness (`SRV=s2`):** L7 LB or app sets a cookie; survives IP changes, but still pins load and breaks on node death.
>
> ### 2. Hidden Costs
> - **NAT Hotspots:** All $U$ users behind one corporate NAT IP land on 1 backend.
> - **Scale-Out Lag:** New nodes only receive $\lambda_{\text{new sessions}}$ until old sticky TTLs expire.
> - **Deploy Losses:** Rolling restarts without draining wipe in-memory carts/sessions.
>
> ### 3. The Stateless Fix
> - **Shared Store:** Redis (`SETEX sess:{id} 1800 ...`) or PostgreSQL for revocable sessions.
> - **Signed Tokens:** JWTs for stateless auth (keep claims small; hard to revoke before expiry).
> - **WebSockets:** Inherently sticky per socket; use Redis Pub/Sub or Kafka backplane for cross-node fan-out.
>
> ### 4. Production Checklist
> - [ ] Externalize carts/sessions to Redis or DB; never rely on stickiness for correctness
> - [ ] Avoid `ip_hash` when clients sit behind corporate or mobile carrier NATs
> - [ ] Set `Secure`, `HttpOnly`, and short TTLs on any temporary affinity cookies
> - [ ] Always drain sticky connections before restarting or terminating instances

---

## Interview questions

> [!interview]
> **Why does `ip_hash` often cause severe load imbalance even when total user traffic is high?**  
> Corporate offices, universities, and mobile carrier NATs map thousands of users behind a single public IP address. `ip_hash` hashes that one IP to a single backend, overloading it while other servers sit idle. Conversely, mobile users switching between Wi-Fi and cellular change IPs and lose affinity.

> [!interview]
> **You autoscale from 4 to 10 servers during a sale, but the original 4 servers stay overloaded while the 6 new servers sit idle. Why?**  
> Long-lived sticky sessions keep all existing active users pinned to the original 4 servers. Only brand-new sessions route to the 6 new servers until sticky TTLs expire. Externalize state to Redis and turn off stickiness so traffic spreads immediately.

> [!interview]
> **How do you scale WebSockets if every WebSocket connection is inherently sticky to one server?**  
> Accept that individual TCP sockets stay pinned to one server for their lifetime, but keep user state external (Redis/DB) and connect all WebSocket servers via a shared pub/sub backplane (e.g., Redis Pub/Sub or NATS) so any server can push messages to a user connected to any other server.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Sticky Sessions & IP Hash Quiz](/practice/quizzes/lb-sticky-sessions-ip-hash/).

<details>
<summary><strong>1. What is the difference between IP hash and cookie-based stickiness?</strong></summary>

IP hash routes by hashing the client's source IP (works at L4/L7, breaks behind NAT or IP changes); cookie stickiness uses an L7 HTTP cookie to identify the target backend (survives IP changes, L7 only).
</details>

<details>
<summary><strong>2. When is session affinity acceptable in a modern architecture?</strong></summary>

Only as a performance optimization (e.g., keeping a warm local L1 cache) where losing affinity on a deploy or failover is completely harmless to correctness, or as a short-term bridge for legacy apps.
</details>

<details>
<summary><strong>3. What happens during a rolling deploy if an app stores shopping carts in server RAM with sticky sessions and no draining?</strong></summary>

Each server restart wipes the in-memory carts of all users pinned to that server, causing empty carts and forced logouts.
</details>

<details>
<summary><strong>4. Why can't you use HTTP cookie stickiness for a raw TCP game server?</strong></summary>

Non-HTTP TCP protocols do not carry HTTP cookies; you must use L4 source-IP hashing or a protocol-level connection ID.
</details>

<details>
<summary><strong>5. What is a key trade-off of JWTs compared to Redis-backed server sessions?</strong></summary>

JWTs avoid a central session store lookup, but they are difficult to revoke before expiration and bloat request headers if stuffed with large claims.
</details>

<details>
<summary><strong>6. How can consistent hashing improve soft affinity compared to `hash(ip) % N`?</strong></summary>

Hashing a session ID onto a consistent hash ring keeps most existing sessions mapped to the same cache-warm node when servers are added or removed.
</details>

---

## Free PDF notes

[SD-G-006.pdf](/notes/system-design/SD-G-006.pdf)

---

## Sources

- [AWS: Sticky sessions for your ALB](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/sticky-sessions.html)
- [NGINX: ip_hash](https://nginx.org/en/docs/http/ngx_http_upstream_module.html#ip_hash)
- [The Twelve-Factor App: Processes](https://12factor.net/processes)

---

## Next

Next: [Lesson 07: Health Checks](../07-health-checks/README.md). Track: [Load Balancing overview](../README.md).
