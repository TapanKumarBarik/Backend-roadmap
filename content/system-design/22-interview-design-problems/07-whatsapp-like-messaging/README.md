# WhatsApp-like Messaging: Full System Design Mock Interview, All 9 Steps

<!-- hero: hld -->
**Track 22: Interview Design Problems · Lesson 7 of 37** · Prerequisites: [Previous lesson: Chat Application: Full System Design Mock Interview, All 9 Steps](../06-chat-application/README.md) and the [Interview Framework track](../../21-interview-framework/README.md)

> [!sixty]
> 1. **Turn the server into a blind store-and-forward relay.** Unlike Slack/Discord, WhatsApp never archives plaintext history on the server: it holds opaque ciphertexts per `device_id` only until the target device sends `ack` (or 30-day TTL expires).
> 2. **Encrypt per-device for 1:1, Sender Keys for groups.** 1:1 chats use X3DH + Double Ratchet per linked device; 1,024-member groups use **Sender Keys** so the sender uploads **1 ciphertext** instead of 2,048, rotating keys only on membership changes.
> 3. **Key everything by `device_id`, not `user_id`.** Multi-device means `bob_phone` and `bob_laptop` each have separate Double Ratchet sessions, separate offline queues, and separate delivery `ack`s—plus Alice encrypts a self-sync copy to her own other devices.
> 4. **Prevent LSM tombstone storms and reconnect floods.** Deleting immediately on `ack` creates tombstones in LSM-tree queues; mitigate with watermarked cursors/aggressive compaction, and drain 5,000-message offline queues in windowed batches of 50.
> 5. **Minimize routing metadata.** Pair E2EE with Sealed Sender (encrypted sender identity), fixed-bucket PKCS#7 padding, and Key Transparency to detect silent MITM key swaps.

> [!TIP]
> **The Golden Rule:** The server is a **blind store-and-forward router**. Encrypt per-device for 1:1 chats, use **Sender Keys** for groups, and delete server-side blobs immediately upon recipient `ack` (or 30-day TTL expiry).

## Roadmap

WhatsApp-style messaging builds on real-time chat by adding three Staff-level constraints: end-to-end encryption (zero server knowledge), ephemeral store-and-forward queues, and independent multi-device fan-out.

After this lecture you will be able to:
- Design a zero-knowledge store-and-forward relay that deletes ciphertexts immediately upon per-device `ack` (bounded by a 30-day TTL).
- Contrast Pairwise E2EE (X3DH + Double Ratchet) for 1:1 chats with Sender Keys for $O(1)$ upload cost in 1,024-member groups.
- Manage multi-device fan-out, self-device sync, and device revocation without a primary phone proxy.
- Handle One-Time Pre-Key (OPK) exhaustion, LSM-tree tombstone storms, and windowed offline-queue draining.
- Minimize metadata leakage using Sealed Sender, ciphertext padding, and zero-log routing.

> [!key]
> WhatsApp-like messaging is a zero-knowledge, store-and-forward relay of encrypted blobs: encrypt per-device for 1:1 chats, use Sender Keys for groups, key offline queues by `device_id`, and delete ciphertexts immediately upon recipient `ack`.

---

## 1. Clarifying Questions, Functional & Non-Functional Requirements

Open with questions, not boxes. Start from the standard chat architecture and immediately highlight the three constraints that make WhatsApp fundamentally different: **end-to-end encryption (E2EE)**, **ephemeral server storage**, and **multi-device fan-out**.

### Clarifying Questions & Assumed Scope

| Question | Assumed Answer | Architectural Impact |
| :--- | :--- | :--- |
| End-to-end encrypted? | Yes; server never sees plaintext | Server relays opaque ciphertext; clients manage keys |
| Multi-device support? | Up to 4 linked devices per user | Session & offline queues must be keyed by `device_id` |
| Group size limit? | Up to 1,024 members | Pairwise encryption explodes; requires Sender Keys |
| Server-side history? | No; deleted once delivered | Short-lived queue with 30-day TTL, not a PB-scale archive |
| Target scale? | 1B DAU, 100B messages/day | ~1.16M avg msgs/s, ~2.3M+ device deliveries/s |

> Say it aloud: *"Before I draw anything, let me confirm the E2EE boundary, multi-device model, and retention TTL."*

### Functional Requirements

- **E2EE 1:1 & Group Messaging:** Encrypt messages on the sender's device so only the intended recipient devices can decrypt them.
- **Multi-Device Delivery:** Deliver messages independently to a user's phone, laptop, and tablet, even when some devices are offline.
- **Sent / Delivered / Read Ticks:** Single grey tick (server accepted), double grey tick (delivered to all target devices), double blue tick (read).
- **Encrypted Media Sharing:** Upload encrypted media blobs to object storage and transmit the decryption key + SHA-256 hash inside the E2EE message.

### Non-Functional Requirements & Scope Boundaries

| Quality | Target | Why It Drives the Design |
| :--- | :--- | :--- |
| Privacy | Zero plaintext access on server | Public key directory + client-side Signal/Double Ratchet |
| Delivery | At-least-once relay, exactly-once display | Per-device `ack` + client-side deduplication |
| Latency | p99 < 500 ms globally | Lightweight binary framing over persistent TCP/WS |
| Availability | 99.99% | Multi-region gateways + replicated per-device queues |

**Explicitly Out of Scope:** Cryptographic proofs of X3DH/Double Ratchet math, WebRTC voice/video calling, and Status/Stories.

---

## 2. Back-of-the-Envelope Capacity Estimation

Let us quantify message QPS, per-device delivery amplification, transient queue storage, and media bandwidth.

**Baseline Assumptions:**
- $\text{DAU} = 1 \times 10^9$ users
- Total messages sent per day = $100 \times 10^9$ messages/day
- Average linked devices per user = $2$
- Average encrypted message envelope = $1\text{ KB}$ (ciphertext + routing metadata)
- Peak-to-average multiplier = $2\times$
- Peak concurrent connected devices = $15\%$ of total devices ($2\text{B} \times 0.15 = 300\text{M}$ sockets)
- Average offline queue dwell time = $1\text{ hour}$ (most devices are online or reconnect quickly; worst-case 5% offline for 24h)

### Worked Equations

**1. Message Ingest & Device Delivery QPS:**

$$\text{Avg Ingest QPS} = \frac{100 \times 10^9}{86{,}400} \approx 1{,}157{,}407 \text{ msgs/s} \approx 1.16\text{M msgs/s}$$

$$\text{Peak Ingest QPS} = 1.16\text{M} \times 2 \approx 2.32\text{M msgs/s}$$

With an average of $2$ recipient devices per message:

$$\text{Peak Device Deliveries/s} = 2.32\text{M} \times 2 \approx 4.64\text{M deliveries/s}$$

**2. Daily Ciphertext Transit & Transient Queue Storage:**

$$\text{Daily Transit Volume} = 100 \times 10^9 \times 1\text{ KB} = 100\text{ TB/day}$$

If $5\%$ of messages wait in the offline queue for up to $24\text{ hours}$ before `ack` and deletion:

$$\text{Steady-State Queue Storage} = 100\text{ TB/day} \times 0.05 \times 2\text{ devices} = 10\text{ TB}$$

Compare $10\text{ TB}$ of transient queue storage against $36.5\text{ PB/year}$ if WhatsApp stored plaintext history forever! Delete-after-ack is the economic superpower of WhatsApp's architecture.

**3. Concurrent Gateway Connections:**

At $250{,}000$ lightweight binary TCP/TLS connections per tuned Erlang/BEAM or Go gateway node:

$$\text{Gateway Nodes} = \frac{300 \times 10^6}{250{,}000} = 1{,}200 \text{ gateway nodes globally}$$

### Capacity Summary Table

| Metric | Formula | Value | Design Implication |
| :--- | :--- | :--- | :--- |
| Avg / Peak Ingest QPS | $100\text{B} / 86{,}400 \times 2$ | $1.16\text{M} / 2.32\text{M msgs/s}$ | Binary protocol + sharded routers |
| Peak Device Deliveries | $\text{Peak QPS} \times 2\text{ devices}$ | $\sim 4.64\text{M/s}$ | Per-device queues & routing |
| Daily Transit Volume | $100\text{B} \times 1\text{ KB}$ | $100\text{ TB/day}$ | High network egress, low disk retention |
| Offline Queue Footprint | $5\% \times 100\text{ TB} \times 2$ | $\sim 10\text{ TB}$ | Fits in NVMe-backed Mnesia/Cassandra with TTL |
| Concurrent Sockets | $15\% \times 2\text{B devices}$ | $300\text{M sockets}$ | $\sim 1{,}200$ edge gateway servers |

---

## 3. Core API Contracts & Data Model

### Protocol & REST API Contracts

| Endpoint / Frame | Purpose | Payload / Notes |
| :--- | :--- | :--- |
| `TCP/WSS /connect` | Persistent binary device socket | Authenticated with `device_id` + Ed25519 device cert |
| `GET /v1/keys/{user_id}` | Fetch recipient's device pre-keys | Returns `identity_key`, `signed_prekey`, and 1 `one_time_prekey` per device |
| `POST /v1/keys/upload` | Replenish one-time pre-keys | Client uploads batch of 100 public pre-keys when low |
| `FRAME send` | Relay per-device ciphertexts | `{ msg_id, recipient_id, payloads: [{ device_id, ciphertext }] }` |
| `FRAME ack` | Confirm device receipt | `{ msg_id, device_id, ack_type: "delivered" \| "read" }` |
| `POST /v1/media/upload` | Upload encrypted media blob | Returns CDN URL; decryption key stays inside E2EE `send` frame |

### Data Model

| Store / Entity | Key Fields | Retention | Why This Store |
| :--- | :--- | :--- | :--- |
| **Key Directory** | `(user_id, device_id)`, `identity_key`, `signed_prekey`, `opk_pool[]` | Persistent | Atomic pop of one-time pre-key (SQL / Spanner / DynamoDB) |
| **Offline Queue** | `(recipient_device_id, msg_id)`, `ciphertext`, `expires_at` | **Delete on `ack`** (max 30d TTL) | Fast append, ordered drain on reconnect, tombstone-aware compaction |
| **Session Registry** | `device_id -> gateway_node_id` | Ephemeral (TTL 60s) | Redis Cluster / in-memory distributed registry |
| **Group Metadata** | `group_id`, `member_devices[]`, `epoch` | Persistent | Tracks membership for Sender Key rotation |
| **Media Blob Store** | `media_id` -> encrypted binary blob | 30-day TTL | S3 / Blob Storage + CDN edge cache |

> [!WARNING]
> **Watch out for Tombstone Storms:** Deleting millions of rows per second from an LSM-tree store (like Cassandra) creates **tombstones** that slow down range scans when a device reconnects. Use **Leveled Compaction** or **Time-Window Compaction** with short `gc_grace_seconds`, or partition per-device queues as ring-buffered logs where `ack` advances a `committed_offset` pointer rather than issuing per-message `DELETE`s.

---

## 4. Stage 1 (100 - 1K Users): Baseline Monolith & Single Database

At 100–1,000 users, focus on proving the **zero-knowledge relay** and **store-and-forward** contract:

1. **Client Devices** register their public `identity_key` and `prekeys` into a **Single PostgreSQL** instance.
2. **Single Relay Server** holds persistent WebSocket connections keyed by `device_id`.
3. When Alice sends to Bob (who has 2 devices), Alice encrypts 2 separate ciphertexts and sends them in one frame. The Relay inserts them into `offline_queue` in PostgreSQL, returns a **single grey tick** to Alice, pushes to any online Bob device, and deletes each row when that device sends `ack`.

```mermaid
flowchart TD
  A["Alice Phone"] -- "E2EE Ciphertexts" --> R["Single Relay Server"]
  R -- "Store + Delete on Ack" --> PG[("PostgreSQL<br/>(Keys + Offline Queue)")]
  R -- "Push if Online" --> B1["Bob Phone"]
  R -- "Push if Online" --> B2["Bob Laptop"]
```

**What breaks at 10K users:**
- **PostgreSQL `DELETE` churn:** High-frequency `INSERT` followed milliseconds later by `DELETE` bloats PostgreSQL tables and triggers aggressive `AUTOVACUUM` CPU spikes.
- **Single-node socket limit:** One relay process cannot survive deployments without disconnecting all active devices.

---

## 5. Stage 2 (10K - 100K Users): Caching, Read Replicas & Async Offload

At 10K–100K users, we split connection termination from routing and move transient queues off the relational primary:

1. **Stateless Edge Gateways** terminate persistent binary/WebSocket connections for each `device_id` and register `device_id -> gateway_id` in **Redis**.
2. **Key Directory** stays in **PostgreSQL** (with Read Replicas for `GET /keys`, though `one_time_prekey` consumption must still hit Primary/atomic pop so two senders never get the same OPK).
3. **Offline Queue** moves to **Redis Streams / RabbitMQ** (per-device queue or partitioned queue) so fast `enqueue` and `ack`-delete happen in memory/append-log without relational vacuum overhead.
4. **Encrypted Media** is offloaded to **S3 + CDN** via pre-signed upload URLs.

**Step 1: E2EE Key Fetch & Encrypted Media**

```mermaid
flowchart TD
  A["Sender Device"] -- "GET /keys" --> KDB[("Key Directory DB")]
  A -- "PUT Cipher Blob" --> S3[("S3 + CDN<br/>(Encrypted Media)")]
```

**Step 2: Store-and-Forward Relay Path**

```mermaid
flowchart TD
  A["Sender Device"] -- "Binary/WSS" --> GW1["Edge Gateway 1"]
  GW1 --> RT["Message Router"]
  RT --> SR[("Redis<br/>(Device Sessions)")]
  RT --> OQ[("Redis Streams<br/>(Offline Queue)")]
  RT --> GW2["Edge Gateway 2<br/>-> Recipient"]
```

**What breaks at 1M users:**
- **In-memory queue RAM limit:** Holding 30 days of offline messages for millions of devices purely in Redis RAM becomes prohibitively expensive.
- **Group pairwise explosion:** Encrypting 1,000-member group messages $1{,}000 \times 2 = 2{,}000$ times on the sender's phone drains battery and saturates upload bandwidth.

---

## 6. Stage 3 (1M - 10M+ Users): Sharding, Partitioning & Multi-Region Scale

At 1M–1B DAU, we introduce disk-backed partitioned queues, **Sender Keys** for groups, and multi-region edge routing:

1. **Partitioned Offline Queue (Mnesia / ScyllaDB / Kafka-backed Log):** Sharded by `hash(recipient_device_id)`. Messages are appended sequentially and cleaned up via offset advancement or TTL compaction.
2. **Group Fan-Out with Sender Keys:** Instead of $N \times D$ pairwise encryptions, the sender encrypts the message **once** using a group Sender Key, and the **Group Router** fans out that single ciphertext blob to all member devices.
3. **Multi-Region Edge Gateways:** GeoDNS connects devices to the nearest regional Gateway. A global **Device Session Mesh** routes ciphertexts across regions over persistent inter-DC links.
4. **Push Wakeup Bridge (APNs/FCM):** When a mobile OS suspends the background socket, the router sends a silent/encrypted push notification so the OS wakes the app to drain its offline queue.

**Step 1: Region Americas (Ingress & Storage)**

```mermaid
flowchart TD
  D1["Sender Device"] --> GW1["Edge Gateway"]
  GW1 --> RT1["Router Pool (Americas)"]
  RT1 --> KD[("Sharded Key Directory")]
  RT1 --> OQ1[("Partitioned Offline Queue")]
```

**Step 2: Region Europe (Cross-Region Mesh & Wakeup)**

```mermaid
flowchart TD
  RT1["Router Pool (Americas)"] -- "Cross-Region Mesh" --> RT2["Router Pool (Europe)"]
  RT2 --> GW2["Edge Gateway"]
  GW2 --> D2["Recipient Phone"]
  RT2 --> PN["APNs / FCM Wakeup"]
```

---

## 7. Final Full Production Architecture & End-to-End Flows

### Complete Production Architecture

**1. Key Fetch, Encrypted Media & Ingress**

```mermaid
flowchart TD
  S["Sender Device"] -- "1. Fetch PreKeys" --> KD[("Key Directory")]
  S -- "2. Upload Media" --> CDN[("Object Store + CDN")]
  S -- "3. Send Ciphertexts" --> GW1["Edge Gateway 1"]
  GW1 --> RT["Message Router"]
```

**2. Store-and-Forward & Multi-Device Delivery**

```mermaid
flowchart TD
  RT["Message Router"] --> SR[("Session<br/>Registry")]
  RT -- "Store" --> OQ[("Offline Queue<br/>(30d)")]
  RT -- "Online" --> GW2["Edge GW 2<br/>-> Devices"]
  RT -- "Wakeup" --> Push["APNs / FCM<br/>-> Phone"]
```

### End-to-End E2EE Store-and-Forward Sequence

**Step 1: Fetch PreKeys, Encrypt & Server Ack**

```mermaid
sequenceDiagram
  participant S as Sender Device
  participant KD as Key Directory
  participant RT as Gateway 1 / Router

  S->>KD: GET /v1/keys/bob (Phone + Laptop keys)
  KD-->>S: Public keys + one-time prekeys
  S->>S: Encrypt C1 (Phone), C2 (Laptop)
  S->>RT: send(msg_id, [C1, C2])
  RT-->>S: server_ack (Single Grey Tick)
```

**Step 2: Persist Offline Queue & Deliver to Online Phone**

```mermaid
sequenceDiagram
  participant RT as Router
  participant OQ as Offline Queue
  participant R1 as Recipient Phone

  RT->>OQ: Persist C1 (Phone), C2 (Laptop)
  OQ-->>RT: Persisted
  RT->>R1: push(msg_id, C1) via Gateway 2
  R1-->>RT: ack(msg_id, delivered)
  RT->>OQ: Delete C1 & send Double Grey Tick to Sender
```

**Step 3: Offline Laptop Reconnect & Queue Drain**

```mermaid
sequenceDiagram
  participant R2 as Recipient Laptop
  participant GW2 as Gateway 2
  participant OQ as Offline Queue

  Note over R2,OQ: Laptop reconnects 2 hours later
  R2->>GW2: Connect + Drain Queue
  OQ->>R2: push(msg_id, C2)
  R2-->>OQ: ack(msg_id, delivered) -> Delete C2
```

---

## 8. Deep-Dive Bottlenecks & Algorithmic Trade-Offs

### 1. Pairwise Encryption vs. Sender Keys (Group Scaling)

| Approach | Sender Upload Cost (1,024-member group, 2 devices each) | Key Rotation Trigger | Best For |
| :--- | :--- | :--- | :--- |
| **Pairwise E2EE** | $2{,}048$ ciphertexts encrypted & uploaded | Per message (Double Ratchet) | 1:1 chats |
| **Sender Keys** | **1 ciphertext** uploaded; server fans out | Only when a member joins or leaves | Group chats (up to 1,024+) |

**How Sender Keys work:** When Alice joins a group, she generates a random 32-byte `ChainKey`, encrypts it *pairwise* once to each member device, and distributes it. For every subsequent message, Alice steps her symmetric `ChainKey` forward (`HMAC-SHA256`), encrypts the message **once**, and sends a single ciphertext to the server. When any member leaves, all members rotate their Sender Keys so the removed member cannot decrypt future messages.

### 2. Multi-Device Fan-Out & History Sync

- **Independent Device Queues:** The server never merges devices; `bob_phone` and `bob_laptop` are distinct endpoints with separate `device_id`s, separate Double Ratchet sessions, and separate offline queues.
- **Self-Device Sync:** Alice also encrypts a copy of her *own* sent message for her *other* linked devices (`alice_laptop`) so her Sent items stay in sync across devices.
- **Linked Device Removal:** If `bob_laptop` is revoked, the server invalidates its device cert and stops routing to it; clients drop its public key on next key refresh.

### 3. Metadata Minimization

Even with E2EE, the server must see `(sender, recipient, timestamp, packet_size)` to route. Mitigations:
- **Sealed Sender:** Encrypt the sender's identity inside the envelope using a short-lived delivery certificate so the server only sees the recipient.
- **PKCS#7 / Random Padding:** Pad ciphertexts to fixed bucket sizes (e.g., multiples of 256 bytes) so an eavesdropper cannot guess message length ("yes" vs. a paragraph).
- **Zero-Log Routing:** Never log message IDs alongside IP addresses in persistent analytics.

> [!model]
> **Mental Model — Sealed Envelopes in Mailboxes:** The server operates a bank of per-device PO boxes (`offline_queue:{device_id}`). It cannot open any envelope (E2EE), hands envelopes out as soon as a device connects, and shreds each envelope the moment that device signs the `ack` receipt.

---

## 9. Failure Modes, Reliability & Backpressure Mitigations

| Failure Mode | User Impact | Root Cause | Mitigation |
| :--- | :--- | :--- | :--- |
| **One-Time Pre-Key Exhaustion** | New sessions fall back to signed pre-key | Burst of new contacts messaging a celebrity | Replenish OPK pool proactively; fall back gracefully to `signed_prekey` (still E2EE, slightly weaker initial forward secrecy) |
| **Device Offline > 30 Days** | Undelivered messages expire | Unbounded storage risk if kept forever | Enforce 30-day TTL on `offline_queue`; notify sender or expire silently |
| **Safety Number / Key Change** | Potential MITM or device reinstall | User reinstalled app or swapped phone | Server notifies active chat partners of `identity_key` change; client displays "Security code changed" warning |
| **Media Upload Succeeds, Send Fails** | Orphaned encrypted blob in S3 | Client crashed before `send` frame | Apply 30-day S3 lifecycle expiration rule on all media objects |
| **Slow Draining Queue on Reconnect** | Gateway memory spike | User returns after 2 weeks with 5,000 queued messages | Stream offline queue in paginated batches of 50 messages, waiting for client `ack` before pushing the next batch (windowed flow control) |

> [!pitfall]
> **Common Pitfall — Pairwise Group E2EE or Unbounded Offline Dumps:** Encrypting pairwise for a 1,024-member group forces the sender to upload 2,048 ciphertexts per message, while dumping 5,000 queued offline messages at once on reconnect spikes gateway RAM and drops slow mobile sockets. Always use Sender Keys for groups and windowed 50-message batching on reconnect.

---

## 10. Production War Story & Real-World Reference

**Reference Architecture: WhatsApp's Erlang/BEAM & Multi-Device Evolution**
Historically, WhatsApp scaled to **2+ million concurrent TCP connections per single server** using a heavily tuned FreeBSD kernel and the Erlang/OTP (BEAM) runtime, where each connected device is a lightweight ~2 KB Erlang process. Originally, WhatsApp's desktop client proxied through the user's phone (the phone was the sole cryptographic endpoint). When WhatsApp introduced **true Multi-Device** in 2021, the core challenge was **avoiding server-side state explosion**:

1. Every user's phone no longer needed to be online for the laptop to receive messages.
2. The server had to maintain **per-device** message queues and **Automatic Key Verification** (using auditable key-transparency logs so the server cannot silently inject a rogue device key into a user's `device_list`).

**Lesson for Interviews:** Always state that **client-side key transparency / identity verification** is required in multi-device E2EE; otherwise, a compromised server could secretly add a 5th "ghost device" to a victim's account and receive copies of all future messages.

---

## 11. Core Component Implementation (4 Languages)

Below is a **Multi-Device E2EE Store-and-Forward Relay** in Go, TypeScript, Python, and C#. It models per-device ciphertext routing, store-before-ack, `ack`-driven deletion, and Sender Key vs. pairwise fan-out cost.

````carousel
```go
package main

import (
	"fmt"
	"sync"
	"time"
)

type Envelope struct {
	MsgID     string
	DeviceID  string
	Cipher    []byte
	ExpiresAt time.Time
}

type StoreAndForwardRelay struct {
	mu           sync.Mutex
	userDevices  map[string][]string          // user_id -> []device_id
	onlineGw     map[string]string            // device_id -> gateway_id
	offlineQueue map[string][]Envelope        // device_id -> pending envelopes
}

func NewRelay() *StoreAndForwardRelay {
	return &StoreAndForwardRelay{
		userDevices: map[string][]string{
			"bob": {"bob-phone", "bob-laptop"},
		},
		onlineGw: map[string]string{
			"bob-phone": "gw-eu-01", // bob-laptop is offline
		},
		offlineQueue: make(map[string][]Envelope),
	}
}

// Relay accepts one ciphertext per recipient device, persists it, and delivers or queues.
func (r *StoreAndForwardRelay) Relay(msgID string, perDeviceCipher map[string][]byte) map[string]string {
	r.mu.Lock()
	defer r.mu.Unlock()

	results := make(map[string]string)
	ttl := time.Now().Add(30 * 24 * time.Hour)

	for deviceID, cipher := range perDeviceCipher {
		env := Envelope{MsgID: msgID, DeviceID: deviceID, Cipher: cipher, ExpiresAt: ttl}
		r.offlineQueue[deviceID] = append(r.offlineQueue[deviceID], env)

		if gw, ok := r.onlineGw[deviceID]; ok {
			results[deviceID] = "pushed_via:" + gw
		} else {
			results[deviceID] = "queued_offline"
		}
	}
	return results
}

// Ack deletes the persisted ciphertext once the target device confirms receipt.
func (r *StoreAndForwardRelay) Ack(deviceID, msgID string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	q := r.offlineQueue[deviceID]
	for i, env := range q {
		if env.MsgID == msgID {
			r.offlineQueue[deviceID] = append(q[:i], q[i+1:]...)
			return true
		}
	}
	return false
}

func main() {
	relay := NewRelay()
	status := relay.Relay("msg-901", map[string][]byte{
		"bob-phone":  []byte("0xA1B2_ENC_PHONE"),
		"bob-laptop": []byte("0xC3D4_ENC_LAPTOP"),
	})
	fmt.Println("Relay status:", status)
	fmt.Println("Phone ack deleted:", relay.Ack("bob-phone", "msg-901"))
	fmt.Println("Laptop pending count:", len(relay.offlineQueue["bob-laptop"]))
}
```
<!-- slide -->
```typescript
interface Envelope {
  msgId: string;
  deviceId: string;
  ciphertext: string;
  expiresAtMs: number;
}

class StoreAndForwardRelay {
  private readonly onlineGw = new Map<string, string>([["bob-phone", "gw-eu-01"]]);
  private readonly offlineQueue = new Map<string, Envelope[]>();

  relay(msgId: string, perDeviceCipher: Record<string, string>): Record<string, string> {
    const results: Record<string, string> = {};
    const expiresAtMs = Date.now() + 30 * 24 * 3600 * 1000;

    for (const [deviceId, ciphertext] of Object.entries(perDeviceCipher)) {
      const queue = this.offlineQueue.get(deviceId) ?? [];
      queue.push({ msgId, deviceId, ciphertext, expiresAtMs });
      this.offlineQueue.set(deviceId, queue);

      const gw = this.onlineGw.get(deviceId);
      results[deviceId] = gw ? `pushed_via:${gw}` : "queued_offline";
    }
    return results;
  }

  ack(deviceId: string, msgId: string): boolean {
    const queue = this.offlineQueue.get(deviceId);
    if (!queue) return false;
    const idx = queue.findIndex((e) => e.msgId === msgId);
    if (idx === -1) return false;
    queue.splice(idx, 1);
    return true;
  }

  pendingCount(deviceId: string): number {
    return (this.offlineQueue.get(deviceId) ?? []).length;
  }
}

const relay = new StoreAndForwardRelay();
console.log("Relay:", relay.relay("msg-901", {
  "bob-phone": "0xA1B2_ENC_PHONE",
  "bob-laptop": "0xC3D4_ENC_LAPTOP",
}));
console.log("Phone ack:", relay.ack("bob-phone", "msg-901"));
console.log("Laptop pending:", relay.pendingCount("bob-laptop"));
```
<!-- slide -->
```python
import time
from dataclasses import dataclass
from typing import Dict, List


@dataclass
class Envelope:
    msg_id: str
    device_id: str
    ciphertext: bytes
    expires_at: float


class StoreAndForwardRelay:
    def __init__(self) -> None:
        self.online_gw: Dict[str, str] = {"bob-phone": "gw-eu-01"}
        self.offline_queue: Dict[str, List[Envelope]] = {}

    def relay(self, msg_id: str, per_device_cipher: Dict[str, bytes]) -> Dict[str, str]:
        results: Dict[str, str] = {}
        expires_at = time.time() + 30 * 86400

        for device_id, ciphertext in per_device_cipher.items():
            env = Envelope(msg_id, device_id, ciphertext, expires_at)
            self.offline_queue.setdefault(device_id, []).append(env)

            gw = self.online_gw.get(device_id)
            results[device_id] = f"pushed_via:{gw}" if gw else "queued_offline"
        return results

    def ack(self, device_id: str, msg_id: str) -> bool:
        queue = self.offline_queue.get(device_id, [])
        for i, env in enumerate(queue):
            if env.msg_id == msg_id:
                queue.pop(i)
                return True
        return False


if __name__ == "__main__":
    relay = StoreAndForwardRelay()
    print("Relay:", relay.relay("msg-901", {
        "bob-phone": b"0xA1B2_ENC_PHONE",
        "bob-laptop": b"0xC3D4_ENC_LAPTOP",
    }))
    print("Phone ack deleted:", relay.ack("bob-phone", "msg-901"))
    print("Laptop pending:", len(relay.offline_queue.get("bob-laptop", [])))
```
<!-- slide -->
```csharp
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;

public record Envelope(string MsgId, string DeviceId, byte[] Ciphertext, DateTimeOffset ExpiresAt);

public sealed class StoreAndForwardRelay
{
    private readonly Dictionary<string, string> _onlineGw = new() { ["bob-phone"] = "gw-eu-01" };
    private readonly ConcurrentDictionary<string, List<Envelope>> _offlineQueue = new();

    public Dictionary<string, string> Relay(string msgId, Dictionary<string, byte[]> perDeviceCipher)
    {
        var results = new Dictionary<string, string>();
        var ttl = DateTimeOffset.UtcNow.AddDays(30);

        foreach (var (deviceId, cipher) in perDeviceCipher)
        {
            var queue = _offlineQueue.GetOrAdd(deviceId, _ => new List<Envelope>());
            lock (queue) queue.Add(new Envelope(msgId, deviceId, cipher, ttl));

            results[deviceId] = _onlineGw.TryGetValue(deviceId, out var gw)
                ? $"pushed_via:{gw}"
                : "queued_offline";
        }
        return results;
    }

    public bool Ack(string deviceId, string msgId)
    {
        if (!_offlineQueue.TryGetValue(deviceId, out var queue)) return false;
        lock (queue)
        {
            int idx = queue.FindIndex(e => e.MsgId == msgId);
            if (idx < 0) return false;
            queue.RemoveAt(idx);
            return true;
        }
    }

    public int PendingCount(string deviceId) =>
        _offlineQueue.TryGetValue(deviceId, out var q) ? q.Count : 0;
}

public static class Program
{
    public static void Main()
    {
        var relay = new StoreAndForwardRelay();
        var res = relay.Relay("msg-901", new Dictionary<string, byte[]>
        {
            ["bob-phone"] = new byte[] { 0xA1, 0xB2 },
            ["bob-laptop"] = new byte[] { 0xC3, 0xD4 }
        });
        foreach (var kv in res) Console.WriteLine($"{kv.Key}: {kv.Value}");
        Console.WriteLine($"Phone ack deleted: {relay.Ack("bob-phone", "msg-901")}");
        Console.WriteLine($"Laptop pending: {relay.PendingCount("bob-laptop")}");
    }
}
```
````

---

## 12. Verification, Load Testing & CLI Diagnostics

```bash
# 1. Inspect public pre-key bundle for a recipient's devices
curl -s https://keys.example.com/v1/keys/bob | jq '.devices[] | {device_id, signed_prekey}'

# 2. Verify S3 lifecycle expiration rule on encrypted media bucket (30-day TTL)
aws s3api get-bucket-lifecycle-configuration --bucket whatsapp-encrypted-media

# 3. Check per-device offline queue depth & tombstone ratio in ScyllaDB
nodetool cfstats relay.offline_queue | grep -E "Tombstone|Pending|Space used"

# 4. Monitor Erlang/Go gateway socket count & memory per connection
ss -tan | awk '{print $1}' | sort | uniq -c

# 5. Simulate Sender Key vs Pairwise ciphertext amplification in Python
python3 -c '
for m in (2, 50, 1024):
    print(f"members={m}: pairwise={m*2} ciphertexts vs sender_key=1 ciphertext")
'
```

---

## 13. Common Interview Mistakes & Red Flags

- **Storing plaintext or permanent chat history on the server:** Violates the core E2EE privacy & zero-knowledge guarantee.
- **Encrypting once per `user_id` instead of per `device_id`:** Breaks multi-device because each linked device holds its own private key.
- **Using pairwise encryption for 1,000-member groups:** Forces the sender's phone to encrypt and upload 2,000+ ciphertexts per message.
- **Deleting rows carelessly in an LSM-tree DB without compaction tuning:** Triggers tombstone storms that degrade offline queue drain latency.
- **Allowing the server to silently add a new device key:** Without Key Transparency / safety number alerts, a compromised server could MITM users.
- **Uploading unencrypted media to S3:** Even if text is E2EE, plaintext photos in S3 leak user content; encrypt media client-side with a random AES key and send the key inside the E2EE message.

---

## 14. Key Terminology & Glossary

| Key Term | Definition |
| :--- | :--- |
| **End-to-End Encryption (E2EE)** | Encryption where only communicating endpoints hold keys; the relay server sees only ciphertext |
| **Store-and-Forward** | Messaging model where the server persists blobs temporarily until acknowledged, then deletes them |
| **One-Time Pre-Key (OPK)** | Single-use public key popped from the Key Directory to establish an asynchronous X3DH session |
| **Double Ratchet** | Cryptographic protocol advancing symmetric keys per message for forward secrecy and break-in recovery |
| **Sender Key** | Shared symmetric chain key distributed once to group members so group messages are encrypted once |
| **Tombstone** | Deletion marker in LSM-tree databases that accumulates if rows are rapidly inserted and deleted |
| **Sealed Sender** | Technique hiding the sender's identity from the relay server inside the encrypted envelope |
| **Key Transparency** | Auditable append-only log preventing a server from silently substituting a user's public identity key |
| **Windowed Drain** | Streaming queued offline messages in bounded batches (`N=50`) gated by client `ack`s |
| **Silent Push Wakeup** | OS-level APNs/FCM notification waking a suspended mobile app to open its socket and drain its queue |

---

## 15. Interview Follow-Up Questions (12 Q&As)

### Basic Conceptual Questions

<details>
<summary><strong>Q1: How can the server route messages it cannot decrypt? [BASIC]</strong></summary>

The server routes using unencrypted envelope metadata (`recipient_id`, `device_id`, `msg_id`) while the message body remains opaque ciphertext. It looks up the `device_id` in the Session Registry and forwards the blob.

</details>

<details>
<summary><strong>Q2: When does the server delete a message from its storage? [BASIC]</strong></summary>

Immediately after the specific target `device_id` sends a delivery `ack`, or when the 30-day TTL expires for a device that never came back online.

</details>

<details>
<summary><strong>Q3: How does a user's chat history survive if they lose their phone? [BASIC]</strong></summary>

Because the server deletes messages after delivery, history lives locally on the user's devices. Users can opt into **end-to-end encrypted cloud backups** (e.g., iCloud/Google Drive encrypted with a user-held passphrase or 64-digit recovery key).

</details>

<details>
<summary><strong>Q4: How do "single tick", "double grey tick", and "double blue tick" work? [BASIC]</strong></summary>

- **Single grey tick:** Server persisted the ciphertext in the recipient's per-device queue (`server_ack`).
- **Double grey tick:** Recipient device(s) received the ciphertext and sent a delivery `ack` back to the sender.
- **Double blue tick:** Recipient opened the chat and sent a read receipt (if read receipts are enabled).

</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: How do you support up to 4 linked devices without sharing private keys across them? [SCENARIO]</strong></summary>

Each linked device generates its own keypair and registers a unique `device_id` in the Key Directory. The sender fetches the recipient's device list, encrypts a separate ciphertext for each `device_id`, and the server maintains an independent offline queue per `device_id`.

</details>

<details>
<summary><strong>Q6: How do you scale E2EE to a 1,024-member group chat? [SCENARIO]</strong></summary>

Use **Sender Keys**. Each sender generates a group `ChainKey`, distributes it once via pairwise E2EE to all member devices, and then encrypts each group message **once** with that key. The server fans out the single ciphertext blob to all member devices. Keys rotate whenever a member joins or leaves.

</details>

<details>
<summary><strong>Q7: How are images and videos shared securely in an E2EE messenger? [SCENARIO]</strong></summary>

The sender generates a random 256-bit AES key, encrypts the media file locally, uploads the encrypted blob to S3/CDN, and sends the CDN URL + AES key + SHA-256 hash inside the E2EE text message. The recipient downloads the blob from the CDN and decrypts it locally.

</details>

<details>
<summary><strong>Q8: What happens if two senders try to start an E2EE session with Bob at the exact same time? [SCENARIO]</strong></summary>

The Key Directory pops a `one_time_prekey` atomically (e.g., `DELETE ... RETURNING` or Redis `SPOP`), ensuring Alice and Charlie never receive the same OPK. If Bob's OPK pool is temporarily empty, the server falls back to Bob's `signed_prekey`.

</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: How do you prevent tombstone storms in the offline queue database? [TRICKY]</strong></summary>

Instead of issuing individual `DELETE` statements for every `ack` in Cassandra/ScyllaDB, model each device's offline queue as an append-only ring/log segment with a `last_acked_msg_id` watermark, and drop entire expired/drained segments via TTL or compaction—or use a queue engine designed for fast delete (e.g., Mnesia/RocksDB with short `gc_grace_seconds`).

</details>

<details>
<summary><strong>Q10: A user's laptop was offline for 3 weeks and now has 20,000 queued messages. How do you drain them safely? [TRICKY]</strong></summary>

Use **windowed flow control**: on reconnect, the gateway streams batches of 50 envelopes at a time and waits for the client's batch `ack` before fetching the next 50 from the offline queue, preventing gateway OOM and mobile/desktop UI freeze.

</details>

<details>
<summary><strong>Q11: How do you stop a compromised server from adding a secret 5th device to a user's account? [TRICKY]</strong></summary>

Pair the Key Directory with **Key Transparency** (an auditable Merkle-tree log of device identity changes) and **primary-device-signed device lists**: only the user's primary phone can cryptographically sign a new `device_list` certificate, which other senders verify before encrypting.

</details>

<details>
<summary><strong>Q12: What metadata does the server still learn, and how can you minimize it? [TRICKY]</strong></summary>

The server learns who talks to whom, timestamps, and message sizes. Minimize it via **Sealed Sender** (hiding the sender inside the ciphertext), **message padding** (bucketing sizes to hide text length), and **ephemeral routing logs** that scrub IP/user mappings immediately after delivery.

</details>

---

## Interview questions

> [!interview]
> **How does WhatsApp's server architecture differ fundamentally from Slack or Discord?**  
> Slack and Discord archive plaintext/searchable history forever on the server. WhatsApp is a zero-knowledge store-and-forward relay: it stores only opaque E2EE ciphertexts in per-`device_id` offline queues and deletes each blob immediately upon recipient `ack` (with a 30-day max TTL).

> [!interview]
> **Why doesn't WhatsApp use pairwise Double Ratchet encryption for a 1,024-member group, and how do Sender Keys solve it?**  
> With 1,024 members and ~2 devices each, pairwise encryption would force the sender to encrypt and upload 2,048 ciphertexts per message. With **Sender Keys**, each member distributes a 32-byte `ChainKey` pairwise once, then steps it forward via `HMAC-SHA256` to upload **1 ciphertext** per message while the server fans it out. Keys rotate only when a member joins or leaves.

> [!interview]
> **What happens if a user's One-Time Pre-Keys (OPKs) are exhausted when dozens of new contacts message them simultaneously?**  
> The Key Directory atomically pops OPKs until the pool is empty, then gracefully falls back to the recipient's `signed_prekey` so X3DH session setup still succeeds with E2EE (only slightly weaker initial forward secrecy until the client replenishes OPKs).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question WhatsApp-like Messaging Practice Quiz](/practice/quizzes/sdp-whatsapp-like-messaging/).

<details>
<summary><strong>1. Why must offline queues and sessions be keyed by `device_id` rather than `user_id`?</strong></summary>

With up to 4 linked devices per user (`bob_phone`, `bob_laptop`), each device has its own Double Ratchet state, online/offline schedule, and delivery `ack`—so the server cannot delete a message for `bob_laptop` just because `bob_phone` acknowledged it.
</details>

<details>
<summary><strong>2. When must Sender Keys be rotated in a group chat?</strong></summary>

Whenever a member joins or leaves/is removed from the group, ensuring a removed member cannot decrypt future messages.
</details>

<details>
<summary><strong>3. How does a sender's own linked laptop receive messages the sender sent from their phone without server-side plaintext history?</strong></summary>

The sender's phone encrypts a self-sync copy of the outgoing message using the Double Ratchet session for each of her own other linked `device_id`s (`alice_laptop`).
</details>

<details>
<summary><strong>4. Why does deleting every delivered message immediately in an LSM-tree store risk read amplification, and how do you mitigate it?</strong></summary>

High-rate deletes create millions of LSM tombstones that slow down range scans. Mitigate by advancing a per-device `acked_seq` watermark cursor and deleting/compacting expired ranges in batches.
</details>

<details>
<summary><strong>5. How do you prevent a user returning after 2 weeks offline with 5,000 queued messages from crashing the gateway?</strong></summary>

Stream the offline queue using windowed flow control: push paginated batches of 50 messages and wait for client `ack` before streaming the next batch.
</details>

<details>
<summary><strong>6. What do Sealed Sender and fixed-bucket PKCS#7 padding protect against?</strong></summary>

Sealed Sender hides the sender's identity from the routing server using a delivery certificate, while fixed-bucket padding (e.g., 256-byte multiples) prevents traffic-analysis length guessing.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] WhatsApp-like Messaging — Master Cheat Sheet
> ### 1. Scale & Golden Rule
> - **Scale:** 1B DAU | 100B msgs/day | 2.3M peak QPS | ~10 TB transient offline queue (vs 36.5 PB/yr archive)
> - **Golden Rule:** Server is a **blind store-and-forward relay**; encrypt per-device (1:1) or with **Sender Keys** (groups), and delete immediately on `ack` (30d TTL cap)
>
> ### 2. Evolution & Hot Path
> - **Stage 1 (1K):** Single Relay $\rightarrow$ Postgres (Keys + Offline Queue)
> - **Stage 2 (100K):** Edge Gateways + Redis Sessions/Streams + S3 Encrypted Media
> - **Stage 3 (1B):** Multi-Region Gateways + Partitioned Disk Queues + Mesh
> - **Hot Path:** Fetch PreKeys $\rightarrow$ Client Encrypt $\rightarrow$ Gateway $\rightarrow$ Persist Queue $\rightarrow$ Single Tick $\rightarrow$ Push Online Device $\rightarrow$ `ack` $\rightarrow$ Delete Blob
>
> ### 3. Bottlenecks & Interview Checklist
> - [ ] Use **Sender Keys** for groups (1 upload instead of $2{,}048$), rotating on member join/leave
> - [ ] Key sessions & offline queues by `device_id`, including self-device sync copies
> - [ ] Mitigate LSM tombstone storms via watermark cursors + aggressive compaction
> - [ ] Drain large offline queues in windowed 50-message batches; fall back to `signed_prekey` if OPKs exhaust

| Step | Key Decision |
| :--- | :--- |
| **Clarify** | E2EE, $\le 4$ devices, groups $\le 1{,}024$, no server history, 1B DAU |
| **Estimate** | 1.16M avg / 2.32M peak QPS, ~10 TB offline queue (vs 36.5 PB/yr archive) |
| **API / Data** | Key Directory (atomic OPK pop), per-device Offline Queue (30d TTL) |
| **Deep Dives** | Sender Keys, multi-device sync, metadata minimization, Key Transparency |
| **Failures** | Tombstone storms, OPK exhaustion fallback, windowed reconnect drain |

---

## Further Reading

- Signal Documentation: *The X3DH Key Agreement Protocol* & *The Double Ratchet Algorithm*.
- WhatsApp Engineering Whitepaper: *WhatsApp Encryption Overview* (Sender Keys & Multi-Device architecture).
- Meta Engineering Blog: *How WhatsApp Scales Multi-Device End-to-End Encryption*.

---

## Next

Continue with [News Feed: Full System Design Mock Interview, All 9 Steps](../08-news-feed/README.md).
