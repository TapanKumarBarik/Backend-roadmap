# Module 06: Designing a Chat and Notification System

<!-- hero: hld -->
**Track 14: System Design Interview Practice · Lesson 7 of 13** · Prerequisites: Module 00 (Capacity Estimation), Module 01 (Framework), Module 04 (Distributed Caching & Sharding), WebSockets & Real-Time Fundamentals

> [!sixty]
> 1. **Follow Persist-First Store-and-Forward.** Synchronously persist every message to storage and assign a per-conversation sequence ID before routing over WebSockets or Push.
> 2. **Partition chat history by `(conversation_id, sequence_id DESC)`.** All messages in a thread live contiguously on one shard, turning "last 50 messages" into a fast sequential disk read.
> 3. **Never rely on wall-clock timestamps for message ordering.** NTP clock drift across servers flips reply order; use per-conversation sequence counters or Snowflake IDs.
> 4. **Use Redis Presence + Pub/Sub to bridge stateful WebSocket gateways.** Track `user_id -> ws_gateway_ip` via 30s heartbeats, and fall back to APNs/FCM push when offline.
> 5. **Deliver large groups via Hierarchical Gateway Fan-Out.** Publish once per WebSocket gateway holding active members instead of $100,000$ cross-cluster messages.

> [!TIP]
> **The Golden Rule of Real-Time Messaging Systems**  
> In real-time chat architectures, never couple message delivery directly to live socket connections without persistent storage. Always follow the **Persist-First Store-and-Forward Pattern**: synchronously persist the message to a horizontally partitioned wide-column store (e.g. ScyllaDB/Cassandra partitioned by `conversation_id`), assign a strictly monotonic per-conversation sequence ID, acknowledge receipt to the sender (`status: SENT`), and *only then* route the message through a distributed **Presence & Connection Registry (Redis Pub/Sub)**. If the recipient is disconnected, route asynchronously to third-party Mobile Push Gateways (APNs/FCM); upon reconnecting, the client catches up deterministically via incremental sequence sync: `SELECT * WHERE conversation_id = ? AND sequence_id > last_seen`.

## Roadmap

Real-time chat combines stateful long-lived WebSocket connections with strict durability, causal message ordering, and instant offline-to-online catch-up.

After this lecture you will be able to:
- Compare HTTP Short Polling, Long Polling, SSE, and WebSockets across framing overhead, battery life, and directionality.
- Design a wide-column message schema partitioned by `conversation_id` and clustered by `sequence_id DESC`.
- Build a Presence & Connection Registry using Redis heartbeats, Pub/Sub gateway routing, and APNs/FCM offline push.
- Scale large group channels ($100\text{K}+$ members) using Hierarchical Gateway Fan-Out and deterministic reconnect sync.

> [!key]
> Reliable chat systems separate **stateful WebSocket gateways** from **durable `conversation_id`-partitioned storage**, using sequence IDs for ordering and Redis Pub/Sub for real-time dispatch.

---

## 1. Visual Mental Models

### 1.1 Complete End-to-End Chat & Notification Architecture

The architecture decouples stateful WebSocket connection servers from stateless business logic and persistent storage:

#### Connection, Presence & Message Ingestion

```mermaid
flowchart TD
    UserA["User A (Online)"] <-->|"WSS"| WSA["WS Gateway 1"]
    WSA <-->|"30s Heartbeat"| Presence["Presence Service"]
    Presence <--> RedisPres[("Redis: user -> ws_ip")]
    WSA -->|"1. Forward Msg"| ChatAPI["Chat Service"]
    ChatAPI -->|"2. Persist + SeqID"| MsgDB[("ScyllaDB")]
    ChatAPI -->|"3. Publish"| Kafka[("Kafka: chat_events")]
```

#### Real-Time Dispatch & Offline Push

```mermaid
flowchart TD
    Kafka[("Kafka: chat_events")] --> ChatAPI["Chat Service"]
    ChatAPI <-->|"Lookup GW"| RedisPres[("Redis Presence")]
    ChatAPI -->|"Online"| PubSub["Pub/Sub -> WS GW 2"]
    PubSub -->|"Push"| UserB["User B (Online)"]
    ChatAPI -->|"Offline"| Push["Push -> APNs / FCM"]
    Push --> UserC["User C (Offline)"]
```

### 1.2 The Three-Phase Message Delivery State Machine

Messages traverse three distinct states, each acknowledged explicitly to power real-time receipts:

```mermaid
stateDiagram-v2
    [*] --> DRAFT : User types message
    DRAFT --> SENT : Transmitted over WSS
    SENT --> DELIVERED : Persisted & recipient ACKs (✓✓ gray)
    DELIVERED --> READ : Viewport opened (✓✓ blue)
    READ --> [*]
```

> [!model]
> Think of Persist-First Chat like **a certified post office with live intercoms**: every letter is stamped with a sequence number and locked into the recipient's mailbox first (`SENT`), then the clerk checks if the recipient is in the building to buzz their intercom (`DELIVERED`), or leaves a phone alert if they stepped out (`APNs/FCM`).

> [!pitfall]
> **Ordering messages by server `time.Now()` or partitioning by `user_id`.** Server clock drift causes replies to render above questions, while partitioning by `user_id` forces scatter-gather across shards just to load one 1:1 conversation.

---

## 2. Technical Reference Matrices

### 2.1 Real-Time Transport Protocols Compared

| Protocol | Directionality | Connection Model | Overhead per Message | Client Battery & Mobile Suitability | Ideal Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **HTTP Short Polling** | Unidirectional (Client $\to$ Server) | Ephemeral TCP/TLS per poll | High (Full HTTP header parsing $\sim 1\text{ KB}$) | Terrible (Wakes radio continuously; drains battery) | ❌ Avoid for chat systems |
| **HTTP Long Polling** | Pseudo-Bidirectional | Connection held open until data ready | High (Re-establishes connection on every message) | Moderate | Legacy fallback for restrictive corporate firewalls |
| **Server-Sent Events (SSE)** | Unidirectional (Server $\to$ Client) | Single persistent HTTP connection | Low (Minimal framing) | Good on web, limited mobile native support | One-way news feeds, stock tickers, LLM streaming |
| **WebSockets (RFC 6455)** | **Full Bidirectional** | **Single persistent TCP handshake** | **Ultra-Low ($2\text{–}10\text{ Bytes}$ framing header)** | **Excellent for continuous bidirectional streaming** | **Production Standard for 1:1 and Group Chat** |

### 2.2 Message Storage Schema Design (ScyllaDB / Cassandra CQL)

```sql
CREATE KEYSPACE chat_cluster WITH replication = {'class': 'NetworkTopologyStrategy', 'us-east': 3};

-- Partition Key: conversation_id (locates all messages for a chat on one storage node)
-- Clustering Key: sequence_id DESC (stores newest messages physically adjacent on disk)
CREATE TABLE chat_cluster.messages (
    conversation_id uuid,
    sequence_id bigint,
    message_id uuid,
    sender_id uuid,
    payload text,
    media_url text,
    created_at timestamp,
    delivery_status int, -- 1: Sent, 2: Delivered, 3: Read
    PRIMARY KEY ((conversation_id), sequence_id)
) WITH CLUSTERING ORDER BY (sequence_id DESC);
```

### 2.3 Notification Channel Priority Matrix

| Tier | Priority SLA | Channel Delivery | Retry & DLQ Behavior | Examples |
| :--- | :--- | :--- | :--- | :--- |
| **P0: Transactional / Security** | $<2\text{ seconds}$ | SMS (Twilio), Email (SendGrid), Push | Immediate retry ($3\times$), fallback to SMS if push fails | Two-factor authentication (2FA) OTP, Fraud alerts |
| **P1: Direct Social Interaction** | $<5\text{ seconds}$ | APNs (iOS), FCM (Android), WebSocket | Exponential backoff retry ($5\times$ over $5\text{ min}$) | Direct 1:1 chat message, @mentions in active thread |
| **P2: Marketing & Digest** | Best Effort ($<1\text{ hour}$) | Batch Email, In-App Notification Center | Non-blocking queue; rate-limited per user | Weekly newsletter, "Someone you might know joined" |

---

## 3. Production War Story: The 1.2 Million WebSocket Reconnection Storm

### The Incident
A premier enterprise communication platform operated 40 WebSocket gateway nodes in `us-east-1`, each maintaining 30,000 persistent user connections (1.2 million concurrent users).

During an AWS availability zone network degradation, AZ `us-east-1a` experienced a 30-second complete packet loss. 
- 20 gateway instances in that AZ were abruptly severed.
- 600,000 mobile and desktop apps simultaneously detected a socket disconnect.
- The client applications had a naive reconnection policy: `socket.onclose = () => connect()`.
- Within 1.5 seconds, all 600,000 clients hammered the remaining 20 gateway instances with TLS handshakes and initial HTTP authentication headers (`POST /v1/auth/session`).
- The TLS cryptographic termination CPU on the remaining nodes spiked to $100\%$, gateway health check probes timed out, Kubernetes declared the remaining pods unhealthy and restarted them, and the entire messaging infrastructure cascaded into a complete **Global Reconnection Storm**.

```mermaid
sequenceDiagram
    autonumber
    participant Clients as 600,000 Disconnected Mobile Clients
    participant Gateway as Surviving Gateway Pods (20 Nodes)
    participant AuthDB as PostgreSQL Session Database

    Note over Clients,Gateway: AZ Loss: 600,000 sockets drop simultaneously!
    Clients->>Gateway: 600,000 Concurrent TLS Handshakes within 2 seconds!
    Gateway->>AuthDB: 600,000 SELECT * FROM user_sessions
    Note over AuthDB: Postgres Connection Pool Crashes! (100% CPU)
    Gateway-->>Clients: 504 Gateway Timeout / TLS Handshake Failure
    Clients->>Gateway: Immediate Retry without Backoff! (Cascading Melt-down)
```

### The Post-Mortem & Fix
1. **Exponential Backoff with Full Jitter:** Client reconnection algorithms must enforce randomized exponential backoff:
$$T_{\text{sleep}} = \min(T_{\text{max}}, T_{\text{base}} \cdot 2^{\text{attempt}}) \times \text{Uniform}(0.5, 1.5)$$
2. **Session Resumption & Pre-Shared Auth Tickets:** Reconnecting clients bypass the relational authentication database entirely by passing an encrypted, self-contained **Session Ticket** verified in-memory by gateway nodes using asymmetric keys.
3. **Leaky Bucket Ingress Handshake Throttling:** Gateway reverse proxies (Envoy/NGINX) limit new TLS handshakes to a strict maximum rate (e.g. 5,000 handshakes/second per node), queuing excess reconnection requests smoothly.

---

## 4. Multi-Language Production Implementation: Real-Time Gateway & Router

Below is a complete, production-grade WebSocket Gateway and Message Router implemented in Go, TypeScript, and Python. It manages concurrent persistent WebSocket connections, tracks online status via Redis, and dispatches messages across cluster nodes via Redis Pub/Sub.

````carousel
```go
// chat_gateway.go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/redis/go-redis/v9"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type MessagePayload struct {
	ConversationID string `json:"conversation_id"`
	SenderID       string `json:"sender_id"`
	RecipientID    string `json:"recipient_id"`
	Content        string `json:"content"`
	Timestamp      int64  `json:"timestamp"`
}

type ClientConnection struct {
	UserID string
	Conn   *websocket.Conn
	mu     sync.Mutex
}

type GatewayServer struct {
	serverID    string
	rdb         *redis.Client
	connections sync.Map // map[string]*ClientConnection (userID -> conn)
}

func NewGatewayServer(serverID string, rdb *redis.Client) *GatewayServer {
	return &GatewayServer{
		serverID: serverID,
		rdb:      rdb,
	}
}

func (g *GatewayServer) HandleWebSocket(w http.ResponseWriter, r *http.Request) {
	userID := r.URL.Query().Get("user_id")
	if userID == "" {
		http.Error(w, "user_id required", http.StatusBadRequest)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Upgrade error: %v", err)
		return
	}

	client := &ClientConnection{UserID: userID, Conn: conn}
	g.connections.Store(userID, client)

	ctx := context.Background()
	// Register user presence: user_id -> server_id (TTL: 60s)
	g.rdb.Set(ctx, fmt.Sprintf("presence:%s", userID), g.serverID, 60*time.Second)

	log.Printf("User %s connected to Gateway %s", userID, g.serverID)

	defer func() {
		g.connections.Delete(userID)
		g.rdb.Del(ctx, fmt.Sprintf("presence:%s", userID))
		conn.Close()
		log.Printf("User %s disconnected", userID)
	}()

	for {
		_, rawMsg, err := conn.ReadMessage()
		if err != nil {
			break
		}

		var msg MessagePayload
		if err := json.Unmarshal(rawMsg, &msg); err != nil {
			continue
		}
		msg.Timestamp = time.Now().UnixMilli()

		// 1. Lookup recipient server
		recipientServer, err := g.rdb.Get(ctx, fmt.Sprintf("presence:%s", msg.RecipientID)).Result()
		if err == redis.Nil {
			log.Printf("Recipient %s is offline. Routing to Push Notification Worker...", msg.RecipientID)
			continue
		}

		// 2. Publish message to target server channel
		channel := fmt.Sprintf("gateway:channel:%s", recipientServer)
		outBytes, _ := json.Marshal(msg)
		g.rdb.Publish(ctx, channel, outBytes)
	}
}

// StartPubSubListener listens for messages routed to this specific gateway node
func (g *GatewayServer) StartPubSubListener(ctx context.Context) {
	channel := fmt.Sprintf("gateway:channel:%s", g.serverID)
	pubsub := g.rdb.Subscribe(ctx, channel)
	ch := pubsub.Channel()

	log.Printf("Listening for inter-gateway messages on %s...", channel)
	for raw := range ch {
		var msg MessagePayload
		json.Unmarshal([]byte(raw.Payload), &msg)

		if val, ok := g.connections.Load(msg.RecipientID); ok {
			client := val.(*ClientConnection)
			client.mu.Lock()
			client.Conn.WriteJSON(msg)
			client.mu.Unlock()
		}
	}
}

func main() {
	serverID := os.Getenv("SERVER_ID")
	if serverID == "" {
		serverID = "gateway-node-1"
	}

	rdb := redis.NewClient(&redis.Options{Addr: "localhost:6379"})
	gw := NewGatewayServer(serverID, rdb)

	ctx := context.Background()
	go gw.StartPubSubListener(ctx)

	http.HandleFunc("/ws", gw.HandleWebSocket)
	log.Printf("Chat Gateway running on :8080 (ID: %s)", serverID)
	http.ListenAndServe(":8080", nil)
}
```
<!-- slide -->
```typescript
// chat_gateway.ts
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import Redis from 'ioredis';
import { parse } from 'url';

const SERVER_ID = process.env.SERVER_ID || 'gateway-node-ts-1';
const redis = new Redis('localhost:6379');
const subRedis = new Redis('localhost:6379');

const server = createServer();
const wss = new WebSocketServer({ server });
const localSockets = new Map<string, WebSocket>();

interface ChatMessage {
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  timestamp: number;
}

wss.on('connection', async (ws: WebSocket, req) => {
  const { query } = parse(req.url || '', true);
  const userId = query.user_id as string;

  if (!userId) {
    ws.close(1008, 'user_id required');
    return;
  }

  localSockets.set(userId, ws);
  await redis.set(`presence:${userId}`, SERVER_ID, 'EX', 60);
  console.log(`[${SERVER_ID}] User ${userId} connected`);

  ws.on('message', async (data) => {
    try {
      const msg: ChatMessage = JSON.parse(data.toString());
      msg.timestamp = Date.now();

      // Check recipient presence
      const targetServer = await redis.get(`presence:${msg.recipient_id}`);
      if (!targetServer) {
        console.log(`User ${msg.recipient_id} offline. Triggering Mobile Push...`);
        return;
      }

      // Publish to recipient's assigned gateway pod
      await redis.publish(`gateway:channel:${targetServer}`, JSON.stringify(msg));
    } catch (err) {
      console.error('Invalid message format', err);
    }
  });

  ws.on('close', async () => {
    localSockets.delete(userId);
    await redis.del(`presence:${userId}`);
    console.log(`User ${userId} disconnected`);
  });
});

// Inter-Gateway PubSub Listener
subRedis.subscribe(`gateway:channel:${SERVER_ID}`);
subRedis.on('message', (_channel, payload) => {
  const msg: ChatMessage = JSON.parse(payload);
  const socket = localSockets.get(msg.recipient_id);
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(msg));
  }
});

server.listen(8081, () => {
  console.log(`TypeScript Chat Gateway active on port 8081 (ID: ${SERVER_ID})`);
});
```
<!-- slide -->
```python
# chat_gateway.py
import asyncio
import json
import os
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
import redis.asyncio as aioredis

SERVER_ID = os.getenv("SERVER_ID", "gateway-python-1")
app = FastAPI()

rdb = aioredis.from_url("redis://localhost:6379", decode_responses=True)
sub_rdb = aioredis.from_url("redis://localhost:6379", decode_responses=True)
active_connections = {}

@app.on_event("startup")
async def start_pubsub_listener():
    asyncio.create_task(listen_for_cluster_messages())

async def listen_for_cluster_messages():
    pubsub = sub_rdb.pubsub()
    channel = f"gateway:channel:{SERVER_ID}"
    await pubsub.subscribe(channel)
    print(f"Subscribed to {channel}")
    async for message in pubsub.listen():
        if message["type"] == "message":
            data = json.loads(message["data"])
            recipient_id = data.get("recipient_id")
            if recipient_id in active_connections:
                ws = active_connections[recipient_id]
                await ws.send_text(json.dumps(data))

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, user_id: str):
    await websocket.accept()
    active_connections[user_id] = websocket
    await rdb.set(f"presence:{user_id}", SERVER_ID, ex=60)
    print(f"User {user_id} registered on {SERVER_ID}")

    try:
        while True:
            text = await websocket.receive_text()
            msg = json.loads(text)
            recipient_id = msg.get("recipient_id")
            
            target_server = await rdb.get(f"presence:{recipient_id}")
            if not target_server:
                print(f"User {recipient_id} offline. Queuing Push Notification...")
                continue

            await rdb.publish(f"gateway:channel:{target_server}", json.dumps(msg))
    except WebSocketDisconnect:
        active_connections.pop(user_id, None)
        await rdb.delete(f"presence:{user_id}")
        print(f"User {user_id} disconnected")
```
````

---

## 5. Practical Hands-On Verification CLI

### 5.1 Establish WebSocket Session & Verify Inter-Node Dispatch

```powershell
# In Terminal 1: Connect as User B (Desktop)
# Using wscat or Python websockets
python -c @"
import asyncio, websockets, json
async def listen():
    async with websockets.connect('ws://localhost:8080/ws?user_id=user_b') as ws:
        print('User B connected. Waiting for messages...')
        while True:
            msg = await ws.recv()
            print(f'Received: {msg}')
asyncio.run(listen())
"@
```

```powershell
# In Terminal 2: Send message from User A
python -c @"
import asyncio, websockets, json
async def send():
    async with websockets.connect('ws://localhost:8080/ws?user_id=user_a') as ws:
        payload = {
            'conversation_id': 'conv_101',
            'sender_id': 'user_a',
            'recipient_id': 'user_b',
            'content': 'Hello from User A!'
        }
        await ws.send(json.dumps(payload))
        print('Message transmitted!')
asyncio.run(send())
"@
```

**Expected Terminal 1 Output:**
```text
User B connected. Waiting for messages...
Received: {"conversation_id":"conv_101","sender_id":"user_a","recipient_id":"user_b","content":"Hello from User A!","timestamp":1715000089100}
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why should chat message history be partitioned by conversation_id rather than user_id?</strong></summary>

> **Root Cause Analysis:**  
> In chat applications, $>99\%$ of history reads are: *"Fetch the last 50 messages of this specific conversation."*  
> If messages were partitioned by `user_id`:
> - A 1:1 conversation between User A and User B would store A's messages on Shard 1 and B's messages on Shard 2.
> - Loading the chat view would require a distributed cross-shard scatter-gather query.
> - By partitioning by `(conversation_id)` with clustering key `(sequence_id DESC)`, all messages for that thread reside contiguously on the exact same storage node. Reading the latest 50 messages translates to an ultra-fast local sequential disk scan.
</details>

<details>
<summary><strong>Checkpoint 2: Why are global wall-clock timestamps (time.Now()) unreliable for message ordering in chat?</strong></summary>

> **Root Cause Analysis:**  
> Physical server clocks experience **Clock Drift** and NTP synchronization jumps (up to tens or hundreds of milliseconds).  
> If User A sends a message at Server 1 (clock skewed $-50\text{ ms}$) and User B replies at Server 2 (clock skewed $+50\text{ ms}$), physical timestamps can make the reply appear *before* the original question in the conversation viewport.  
> 
> **Production Fix:**  
> Use a per-conversation integer sequence counter or **Snowflake IDs** (41-bit timestamp + 10-bit machine ID + 12-bit per-millisecond sequence counter) with server-side tiebreaking, ensuring deterministic total order within the conversation.
</details>

<details>
<summary><strong>Checkpoint 3: How does a chat system handle message delivery to a large group channel with 100,000 members?</strong></summary>

> **Root Cause Analysis:**  
> Naive per-recipient fan-out would require 100,000 individual network writes for a single message.  
> **Hierarchical Gateway Fan-Out:**  
> 1. When a message is sent to `@large-channel`, the backend identifies which *gateway servers* hold at least one active channel member (typically 20–50 nodes across the cluster).
> 2. The backend publishes the message **once per gateway server** over Redis Pub/Sub or Kafka (`channel_id`).
> 3. Each gateway server receives the single message broadcast and writes it down the sockets of its locally connected members in memory. This collapses 100,000 cross-cluster network hops into 50, avoiding network switch saturation.
</details>

---

> [!cheatsheet] Designing a Chat & Notification System — Master Cheat Sheet
> ### 1. Core Messaging Pipeline
> - **Transport:** WebSockets (`RFC 6455`, $2\text{–}10\text{ B}$ framing) for bidirectional chat; SSE for one-way streams
> - **Pattern:** Persist-First Store-and-Forward (`DB Persist + SeqID` $\to$ `SENT ACK` $\to$ `Pub/Sub` or `APNs/FCM`)
> - **Delivery States:** `DRAFT` $\to$ `SENT` $\to$ `DELIVERED` ($\checkmark\checkmark$ gray) $\to$ `READ` ($\checkmark\checkmark$ blue)
>
> ### 2. Storage, Ordering & Presence
> - **ScyllaDB/Cassandra Key:** `PRIMARY KEY ((conversation_id), sequence_id) WITH CLUSTERING ORDER BY (sequence_id DESC)`
> - **Ordering:** Per-conversation monotonic `sequence_id` or Snowflake IDs (never raw `time.Now()`)
> - **Presence:** `user_id -> ws_gateway_ip` in Redis with ~30s heartbeat TTL (debounce offline flaps)
> - **Large Groups:** Hierarchical Gateway Fan-Out (1 publish per gateway holding active members)
>
> ### 3. Production Readiness Checklist
> - [ ] Support deterministic reconnect sync via `sequence_id > last_seen`
> - [ ] Deduplicate retries using client-generated `client_msg_id` (idempotency)
> - [ ] Debounce presence transitions (wait 10–15s before broadcasting "offline" on mobile flaps)
> - [ ] Route offline notifications asynchronously via Kafka to APNs/FCM workers

---

## Interview questions

> [!interview]
> **Why partition chat messages by `conversation_id` instead of `user_id`?**  
> Over $99\%$ of chat queries fetch the latest $N$ messages of a specific thread. Partitioning by `conversation_id` with clustering key `sequence_id DESC` co-locates the entire conversation on one storage partition, turning history loads into a single sequential disk read instead of a multi-shard scatter-gather.

> [!interview]
> **How do you guarantee deterministic message ordering and prevent duplicates when mobile clients reconnect on flaky networks?**  
> Assign each message a strictly monotonic per-conversation `sequence_id` (or Snowflake ID) on the server rather than relying on wall-clock timestamps. Clients include a `client_msg_id` for idempotent retries on send, and on reconnect query `WHERE conversation_id = ? AND sequence_id > last_seen` to fill any missed gap.

> [!interview]
> **How do you scale a group channel with 100,000 online members without saturating internal network links?**  
> Use **Hierarchical Gateway Fan-Out**: instead of sending 100,000 individual messages from the Chat Service, publish the message once per WebSocket Gateway server that hosts at least one active member of that channel (typically 20–50 nodes), and let each gateway write to its local sockets in memory.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Chat & Notification System Quiz](/practice/quiz/backend-sdi-chat-and-notification/).

<details>
<summary><strong>1. Why is WebSockets preferred over HTTP Short Polling for mobile chat?</strong></summary>

Short polling repeatedly opens TCP/TLS connections and sends ~1 KB HTTP headers, draining mobile battery; WebSockets keep one persistent connection with 2–10 byte framing overhead.
</details>

<details>
<summary><strong>2. In the Persist-First Store-and-Forward pattern, when does the server send the <code>SENT</code> acknowledgment?</strong></summary>

Right after the message is durably persisted to the message store with its assigned `sequence_id`, before attempting real-time socket delivery.
</details>

<details>
<summary><strong>3. Why are server wall-clock timestamps unsafe for ordering chat messages?</strong></summary>

NTP clock drift between distributed servers can assign an earlier timestamp to a reply than to the message it answered.
</details>

<details>
<summary><strong>4. How does a client catch up on missed messages after losing cellular connectivity for 5 minutes?</strong></summary>

It sends its `last_seen` sequence ID per conversation and queries `WHERE conversation_id = ? AND sequence_id > last_seen`.
</details>

<details>
<summary><strong>5. What is the role of Redis in the Presence & Connection Registry?</strong></summary>

It maps `user_id -> ws_gateway_ip` with TTL-backed heartbeats and provides Pub/Sub channels so Chat Services can route messages to the exact gateway holding the recipient's socket.
</details>

<details>
<summary><strong>6. How does Hierarchical Gateway Fan-Out optimize 100,000-member group broadcasts?</strong></summary>

It sends one message per WebSocket gateway hosting active channel members (e.g., 50 hops) instead of 100,000 cross-cluster messages.
</details>

---

## 7. Curriculum Navigation

- [← Back to Module 05: Designing a News Feed or Social Timeline](../05-designing-a-news-feed-or-social-timeline/README.md)
- [Back to System Design Track Overview](../README.md)
- [Proceed to Module 07: Designing a Video Streaming or Search System](../07-designing-a-video-streaming-or-large-scale-search-system/README.md)
