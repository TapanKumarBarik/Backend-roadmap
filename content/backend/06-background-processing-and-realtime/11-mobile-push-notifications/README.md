# Module 11: Mobile Push Notifications

<!-- hero: hld -->
**Track 06: Background Processing & Realtime · Lesson 12 of 16** · Prerequisites: Task queues (`00-task-queues-fundamentals`), Retries and backoff (`02-retries-prioritization-and-rate-limiting`)

> [!sixty]
> 1. **Never connect directly to mobile handsets.** Your backend dispatches push payloads to platform gateways—Apple Push Notification service (**APNs**) and Google Firebase Cloud Messaging (**FCM**)—which hold persistent, battery-optimized OS connections.
> 2. **Purge dead tokens immediately on `404` / `410`.** `404 UNREGISTERED` (FCM) and `410 Unregistered` (APNs) are permanent failures; retrying dead tokens wastes quota and can trigger APNs certificate revocation.
> 3. **Retry only transient gateway errors (`429` / `5xx`).** Apply exponential backoff with jitter when gateways throttle or return server errors, never on `400`/`404`/`410`.
> 4. **Keep payloads $\le 4\text{KB}$ and treat silent pushes as best-effort.** iOS and Android aggressively throttle background/silent pushes (`content-available: 1`) under battery budgets, so never rely on them for critical state sync.
> 5. **Deduplicate on the client using a unique `notification_id`.** Neither APNs nor FCM offers request-level idempotency keys, so mobile apps must check a local store before rendering banners.

## Roadmap

Reaching a user when your application is closed and their phone is locked requires mobile push notifications via Apple APNs and Google FCM. Unlike WebSockets or SMTP, push gateways enforce strict token hygiene, payload limits, and error-classification rules.

After this lecture you will be able to:
- Architect device token registration, multi-device user fan-out, and gateway hand-off to APNs and FCM.
- Classify gateway responses into permanent token deaths (`404 UNREGISTERED`, `410 Unregistered`, `400`) versus transient throttling (`429`, `500`/`503`).
- Design token lifecycle pruning and startup refresh hooks to prevent ghost-token storms and IP/certificate bans.
- Explain why silent background pushes are throttled by mobile OS energy budgets and how to implement client-side deduplication.

> [!key]
> Reliable mobile push delivery depends on treating device tokens as ephemeral state: prune `404`/`410` tokens on first failure, retry only `429`/`5xx` with backoff, and deduplicate retried deliveries on the client.

Reaching a user when your application is closed and their phone is locked requires mobile push notifications. Unlike WebSockets (where you maintain an active TCP socket) or transactional emails (where you connect directly to recipient mail servers), mobile push notifications require an intermediary architecture. You never connect directly to the user's handset; instead, your backend transmits payloads to Apple Push Notification service (**APNs**) or Google Firebase Cloud Messaging (**FCM**), which manage durable battery-optimized connections to the operating system. Successfully running push notifications at scale requires rigorous device token lifecycle management, handling gateway error classifications, and avoiding token ghosting disasters.

> [!TIP]
> **The Golden Rule:** Treat device tokens as ephemeral; immediately purge tokens returned with permanent unregistration errors (`404 UNREGISTERED` / `410 Unregistered`), retry exclusively on transient gateway throttling (`429` / `5xx`), and transmit minimalist pointer payloads ($\le 4\text{KB}$) with client-side deduplication keys.

---

## 1. Visual Mental Models

### Mobile Push Gateway Hand-Off & The Delivery Loop

> [!model]
> Think of APNs and FCM like **national postal carriers for locked apartment buildings**: your backend drops a postcard ($\le 4\text{KB}$) with an apartment number (device token) at the post office, and Apple or Google's carrier holds the master key to wake the device and deliver it—if the tenant moved out (`404`/`410`), the post office tells you to stop mailing that address immediately.

> [!pitfall]
> **Retrying `404 UNREGISTERED` or `410 Unregistered` in a generic Celery retry loop.** Treating permanent token errors as transient retries hammers APNs/FCM with millions of dead tokens, exhausting rate limits and risking certificate revocation or IP bans.

Your backend communicates exclusively with platform gateway APIs; Apple and Google manage the last-mile delivery to physical devices:

#### 1. Token Registration & Push Dispatch

```mermaid
sequenceDiagram
    autonumber
    actor User as Device
    participant Backend as API / Push Worker
    participant DB as Postgres DB
    participant Gateway as APNs / FCM

    User->>Backend: POST /api/v1/devices (device_token)
    Backend->>DB: UPSERT device_tokens
    Backend->>DB: SELECT token WHERE user_id = 42
    Backend->>Gateway: POST messages:send (fcm_tok_901)
    Gateway-->>Backend: 200 OK (Queued)
    Gateway->>User: Wake OS & render notification
```

#### 2. Gateway Error Handling (Permanent vs. Transient)

```mermaid
sequenceDiagram
    autonumber
    participant Worker as Push Worker
    participant Gateway as APNs / FCM
    participant DB as Postgres DB

    Note over Worker,DB: Case A: Permanent Token Death (404 / 410)
    Worker->>Gateway: POST messages:send (dead_token)
    Gateway-->>Worker: 404 UNREGISTERED / 410 Unregistered
    Worker->>DB: DELETE FROM device_tokens (Do NOT retry!)
    Note over Worker,DB: Case B: Transient Throttling (429 / 5xx)
    Worker->>Gateway: POST messages:send (valid_token)
    Gateway-->>Worker: 429 RESOURCE_EXHAUSTED
    Note over Worker: Retry with exponential backoff & jitter
```

### Multi-Device Fan-Out & Token Pruning Architecture

A single user may own multiple devices (an iPhone, an iPad, and an Android tablet). The push architecture must fan out per-device and react to individual token status independently:

```mermaid
flowchart LR
    subgraph DataTier ["1. Tokens"]
        DISPATCH["Dispatcher<br/>(user=1042)"]
        DISPATCH --> T1["Token A<br/>(iPhone)"]
        DISPATCH --> T2["Token B<br/>(Android)"]
        DISPATCH --> T3["Token C<br/>(iPad)"]
    end

    subgraph FanOutTier ["2. Gateways"]
        T1 --> G_APN["APNs<br/>HTTP/2"]
        T2 --> G_FCM["FCM<br/>HTTP v1"]
        T3 --> G_APN
    end

    subgraph Outcomes ["3. Outcomes"]
        G_APN -- "200 OK" --> S1["Delivered"]
        G_FCM -- "404" --> PURGE["Delete<br/>Token B"]
        G_APN -- "429" --> RETRY["Retry<br/>Backoff"]
    end

    classDef ev fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef dt fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    classDef gt fill:#ede7f6,stroke:#512da8,stroke-width:2px;
    classDef oc fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;
    classDef err fill:#ffebee,stroke:#c62828,stroke-width:2px;

    class DISPATCH ev;
    class T1,T2,T3 dt;
    class G_APN,G_FCM gt;
    class S1,RETRY oc;
    class PURGE err;
```

---

## 2. Structured Reference Grids

### Gateway Error Taxonomy & Action Matrix

| Platform | HTTP Status | Error Reason Code | Category | Correct Backend Action |
| :--- | :--- | :--- | :--- | :--- |
| **FCM** | `404 Not Found` | `UNREGISTERED` | **Permanent** | **Delete token from DB immediately**; do not retry |
| **APNs** | `410 Gone` | `Unregistered` | **Permanent** | **Delete token from DB immediately**; do not retry |
| **FCM** | `400 Bad Request`| `INVALID_ARGUMENT` | **Permanent** | Log schema error, remove invalid malformed token |
| **APNs** | `400 Bad Request`| `BadDeviceToken` | **Permanent** | Remove corrupted hex token; verify APNs certificate environment |
| **FCM** | `429 Too Many Req`| `RESOURCE_EXHAUSTED`| **Transient** | **Retry with exponential backoff & jitter** |
| **APNs** | `429 Too Many Req`| `TooManyRequests` | **Transient** | Back off immediately; respect server rate limit |
| **Both** | `500 / 503` | `InternalServerError` | **Transient** | Re-queue for retry with backoff |

### Display Notifications vs. Silent Background Pushes

| Dimension | Display / Alert Push | Silent / Background Push (`content-available: 1`) |
| :--- | :--- | :--- |
| **User Experience** | Visual banner, lock screen alert, sound, badge count | Invisible to user; wakes app code in background |
| **Payload Size** | Up to 4KB (FCM) / 4KB (APNs) | Up to 4KB (FCM) / 4KB (APNs) |
| **Delivery Guarantee** | High priority; delivered promptly by OS | **Best-effort; aggressively throttled by iOS/Android battery policy** |
| **App State Requirement**| None; rendered by mobile OS even if app killed | Requires app to be installed; won't wake if user force-quit |
| **Primary Use Cases** | Breaking news, chat messages, shipment updates | Pre-fetching email, syncing local SQLite cache |

---

## 3. Production War Story

### The 800,000 Ghost Token Storm That Triggered an APNs IP Ban

#### The Incident
A fast-growing fitness application operated for 3 years without implementing token cleanup. Every time a user logged in, their device token was inserted into PostgreSQL. When users uninstalled the app or bought new phones, the old tokens remained in the database. During a New Year's campaign, the backend dispatched 2.4 million push notifications. Over 800,000 requests to Apple APNs returned `410 Unregistered`. Because the Celery worker caught all exceptions as retryable, it retried every dead token 5 times. Within 30 minutes, Apple's automated intrusion systems flagged the sender IP and revoked the company's APNs TLS certificates for protocol abuse, halting all push delivery globally for 48 hours.

```mermaid
sequenceDiagram
    autonumber
    participant Worker as Push Worker
    participant DB as Postgres (2.4M Tokens)
    participant APNs as Apple APNs

    Worker->>DB: Fetch pending tokens (800k uninstalled)
    Worker->>APNs: POST /3/device/{dead_token}
    APNs-->>Worker: HTTP 410 Unregistered
    Note over Worker: Flaw: Retries 410 instead of deleting token!
    Worker->>APNs: RETRY POST /3/device/{dead_token} (x5)
    APNs-->>Worker: HTTP 403 / Reset (Cert Blacklisted!)
```

#### The Root Cause
1. **No Token Deactivation Logic:** The backend treated token storage as append-only.
2. **Conflating Transient and Permanent Errors:** The retry policy did not inspect HTTP status codes; permanent `410 Unregistered` errors were retried aggressively.
3. **Breach of Apple Delivery Policy:** Apple requires senders to cease transmitting to invalid tokens immediately upon receiving `410 Gone`.

#### The Verified Production Fix
1. Modified the worker to inspect gateway response codes. Any `404 UNREGISTERED` or `410 Unregistered` immediately marks the token record `is_active = FALSE` in PostgreSQL.
2. Implemented a nightly cleanup cron that hard-deletes tokens inactive for $> 90$ days.
3. Added a mobile app startup hook that re-registers the current token upon every launch, keeping the database updated.

---

## 4. Multi-Language Production Implementations

### Go (Concurrent FCM Worker with Token Pruning)

```go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/messaging"
	"google.golang.org/api/option"
)

type PushService struct {
	client *messaging.Client
}

func NewPushService(ctx context.Context, credentialsFile string) (*PushService, error) {
	app, err := firebase.NewApp(ctx, nil, option.WithCredentialsFile(credentialsFile))
	if err != nil {
		return nil, fmt.Errorf("error initializing firebase app: %w", err)
	}

	client, err := app.Messaging(ctx)
	if err != nil {
		return nil, fmt.Errorf("error getting messaging client: %w", err)
	}

	return &PushService{client: client}, nil
}

func (s *PushService) SendNotification(ctx context.Context, deviceToken, title, body string) error {
	message := &messaging.Message{
		Token: deviceToken,
		Notification: &messaging.Notification{
			Title: title,
			Body:  body,
		},
		Data: map[string]string{
			"timestamp": fmt.Sprintf("%d", time.Now().Unix()),
			"click_action": "FLUTTER_NOTIFICATION_CLICK",
		},
	}

	_, err := s.client.Send(ctx, message)
	if err != nil {
		// 1. Check if token is permanently unregistered
		if messaging.IsUnregistered(err) {
			log.Printf("[FCM] Token %s is dead (UNREGISTERED). Deleting from DB.", deviceToken)
			deleteTokenFromDatabase(deviceToken)
			return nil // Terminal: do not retry
		}

		// 2. Transient error: retry with backoff
		log.Printf("[FCM Transient Error] %v. Retrying...", err)
		return err
	}

	log.Printf("[FCM] Push successfully sent to %s", deviceToken)
	return nil
}

func deleteTokenFromDatabase(token string) {
	// Execute SQL: DELETE FROM device_tokens WHERE token = $1
}
```

---

### Node.js / TypeScript (`firebase-admin` Multicast with Pruning)

```typescript
import * as admin from 'firebase-admin';

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
  });
}

export interface PushPayload {
  tokens: string[];
  title: string;
  body: string;
  metadata?: Record<string, string>;
}

export async function sendMulticastPush(payload: PushPayload): Promise<void> {
  const message: admin.messaging.MulticastMessage = {
    tokens: payload.tokens,
    notification: {
      title: payload.title,
      body: payload.body,
    },
    data: payload.metadata || {},
    android: { priority: 'high' },
    apns: {
      payload: {
        aps: { sound: 'default', badge: 1 },
      },
    },
  };

  const response = await admin.messaging().sendEachForMulticast(message);
  console.log(`[Push] Successfully sent ${response.successCount} of ${payload.tokens.length}`);

  if (response.failureCount > 0) {
    const deadTokens: string[] = [];

    response.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const error = resp.error;
        const failedToken = payload.tokens[idx];

        // Identify permanently invalid/unregistered tokens
        if (
          error?.code === 'messaging/registration-token-not-registered' ||
          error?.code === 'messaging/invalid-registration-token'
        ) {
          deadTokens.push(failedToken);
        } else {
          console.warn(`[Push Transient] Token ${failedToken} failed with code: ${error?.code}`);
        }
      }
    });

    if (deadTokens.length > 0) {
      console.log(`[Token Cleanup] Pruning ${deadTokens.length} dead tokens from database`);
      await purgeTokensFromDatabase(deadTokens);
    }
  }
}

async function purgeTokensFromDatabase(tokens: string[]) {
  // DB query: DELETE FROM device_tokens WHERE token = ANY($1)
}
```

---

### Python (`firebase-admin` + Token Cleanup Task)

```python
import firebase_admin
from firebase_admin import credentials, messaging
from celery import Celery

app = Celery('push_service', broker='redis://127.0.0.1:6379/0')

# Initialize Firebase app once at module load
if not firebase_admin._apps:
    cred = credentials.Certificate('/path/to/serviceAccountKey.json')
    firebase_admin.initialize_app(cred)

@app.task(
    bind=True,
    name='tasks.send_mobile_push',
    max_retries=3,
    retry_backoff=True,
    retry_jitter=True,
)
def send_mobile_push(self, device_token: str, title: str, body: str, event_id: str):
    message = messaging.Message(
        notification=messaging.Notification(title=title, body=body),
        data={"event_id": event_id},
        token=device_token,
    )

    try:
        response = messaging.send(message)
        print(f"[Push] Successfully delivered message {response} to {device_token}")
        return {"status": "DELIVERED", "id": response}
    except messaging.UnregisteredError:
        # Permanent failure: Delete token from database immediately
        print(f"[Push Cleanup] Token {device_token} is UNREGISTERED. Deleting.")
        # db.execute("DELETE FROM device_tokens WHERE token = :t", {"t": device_token})
        return {"status": "DEAD_TOKEN_PRUNED"}
    except messaging.SenderIdMismatchError:
        print(f"[Push Error] Token belongs to another project. Deleting.")
        return {"status": "INVALID_TOKEN_PRUNED"}
    except Exception as exc:
        print(f"[Push Transient Error] {exc}. Retrying...")
        raise self.retry(exc=exc)
```

---

## 5. Practical Hands-On Verification

### 1. Test FCM HTTP v1 API Send via Terminal

Authenticate with Google OAuth2 and submit a push request with `curl.exe`:

```bash
# Obtain Google OAuth2 access token
ACCESS_TOKEN=$(gcloud auth print-access-token)

# Send Push Message
curl.exe -i -X POST \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "message": {
      "token": "fake_test_device_token_9012a",
      "notification": {
        "title": "Order Update",
        "body": "Your order #1042 has shipped!"
      },
      "data": {"order_id": "1042"}
    }
  }' \
  https://fcm.googleapis.com/v1/projects/my-firebase-project/messages:send
```

**Output:**
```http
HTTP/2 404 
content-type: application/json; charset=UTF-8

{
  "error": {
    "code": 404,
    "message": "Requested entity was not found.",
    "status": "NOT_FOUND",
    "details": [
      {
        "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError",
        "errorCode": "UNREGISTERED"
      }
    ]
  }
}
```
*(The `UNREGISTERED` error code instructs your backend to immediately delete this token from PostgreSQL).*

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: The Stale Token Storage Bloat Anti-Pattern</strong></summary>

**Scenario:** A mobile application records device tokens upon user login. However, when users switch devices or log out, the old token remains associated with the user account. Over time, sending a single notification to User Alice results in dispatching 12 push requests to 12 different historical device tokens. What problems arise?

*Explanation:*
1. **Wasted Network Bandwidth & Compute:** The backend makes 12 outbound API requests instead of 1 or 2, increasing cloud latency and worker pool load.
2. **Gateway Rate Limiting:** Gateway providers (APNs/FCM) enforce per-project quota limits; transmitting to thousands of dead tokens triggers `429 Too Many Requests`.
3. **Security Hazard:** If another user is subsequently assigned that recycled mobile IP/carrier device, they may receive private notification previews intended for the previous owner.
**The Fix:** Enforce a single active token per device UUID or track `last_seen_at` timestamps, automatically deactivating tokens not refreshed within 30 days.
</details>

<details>
<summary><strong>Checkpoint 2: The Silent Push iOS Execution Budget Trap</strong></summary>

**Scenario:** An iOS developer uses silent pushes (`"content-available": 1` with no visual alert) to wake up the app every 10 minutes to download fresh data. In real-world user testing, the app rarely wakes up, and data remains stale until the user manually launches the app. Why?

*Explanation:*
Apple's iOS operating system treats silent notifications as **best-effort background tasks**. iOS enforces strict energy budgets: if the device is on low battery, if the user rarely opens the app, or if silent pushes arrive too frequently (e.g., more than 2–3 per hour), the iOS kernel throttles or drops the push packets entirely without notifying the server.
**The Rule:** Never rely on silent background pushes for critical application workflows. Use background pushes strictly for opportunistic pre-caching, and design the mobile client to always fetch fresh state from your API upon foreground launch.
</details>

<details>
<summary><strong>Checkpoint 3: Client-Side Deduplication Strategy</strong></summary>

**Scenario:** Neither APNs nor FCM provide distributed idempotency keys for send requests. If your backend worker times out while waiting for FCM's response and retries the delivery, the user may receive two identical "Your driver has arrived" notifications on their lock screen. How is this prevented?

*Explanation:*
Because push gateways lack request-level idempotency guarantees, the responsibility for deduplication shifts to the **client-side mobile application code**:
1. Always include a stable, unique identifier in the notification data payload: `{"data": {"notification_id": "notif_msg_89012"}}`.
2. On Android/iOS, the app's notification handling delegate checks local storage (SQLite/CoreData/SharedPreferences) before displaying the notification banner.
3. If `notification_id` was already rendered within the past 10 minutes, the OS silently suppresses the duplicate banner.
</details>

---

> [!cheatsheet] Mobile Push Notifications — Master Cheat Sheet
> ### 1. Gateway Error Classification
> - **Permanent (`404 UNREGISTERED` FCM, `410 Unregistered` APNs, `400 BadDeviceToken`):** Delete or mark `is_active = FALSE` immediately; **never retry**.
> - **Transient (`429 Too Many Requests`, `500`, `503`):** Retry with exponential backoff + jitter.
>
> ### 2. Payload & Delivery Modes
> - **Display / Alert Push:** High priority, up to 4KB, rendered by OS even when app is killed.
> - **Silent / Background Push (`content-available: 1`):** Best-effort only; throttled by iOS/Android battery budgets and blocked if user force-quit the app.
> - **Client Deduplication:** Include `notification_id` in `data` so the mobile app suppresses duplicate banners on backend retries.
>
> ### 3. Production Readiness Checklist
> - [ ] Inspect gateway error codes explicitly before calling `self.retry()`
> - [ ] Upsert tokens by device UUID and refresh on every app launch; purge stale tokens (> 90 days)
> - [ ] Keep payloads $\le 4\text{KB}$ (send IDs, fetch rich content on tap)
> - [ ] Include a unique `notification_id` for client-side deduplication

---

## Interview questions

> [!interview]
> **Your push worker retries all failed HTTP calls to APNs and FCM up to 5 times. Why is this dangerous at scale?**  
> When users uninstall an app or switch phones, APNs returns `410 Unregistered` and FCM returns `404 UNREGISTERED`. Those are permanent failures—retrying them wastes worker capacity, burns gateway quotas, and violates Apple's delivery policy, which can result in IP throttling or revocation of your APNs TLS certificate. Only `429` and `5xx` responses should be retried.

> [!interview]
> **Neither APNs nor FCM supports an `Idempotency-Key` header. How do you prevent duplicate lock-screen alerts when a worker times out and retries?**  
> Shift deduplication to the mobile client: attach a stable `notification_id` inside the `data` payload, and have the iOS/Android notification service extension check local storage (SQLite/SharedPreferences/CoreData) before displaying the alert, suppressing any `notification_id` already shown.

> [!interview]
> **Why shouldn't an app rely on silent background pushes (`content-available: 1`) to sync critical data every 10 minutes?**  
> Mobile operating systems treat silent pushes as best-effort background work governed by strict battery and user-engagement budgets. iOS throttles or drops silent pushes if they arrive too frequently or the battery is low, and neither OS wakes an app that the user force-quit—so clients must always fetch fresh state when foregrounded.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Mobile Push Notifications Quiz](/practice/quiz/backend-bg-mobile-push-notifications/).

<details>
<summary><strong>1. What should your backend do immediately upon receiving `410 Unregistered` from APNs or `404 UNREGISTERED` from FCM?</strong></summary>

Delete or deactivate (`is_active = FALSE`) that device token in your database immediately and **do not** retry the request.
</details>

<details>
<summary><strong>2. Which push gateway HTTP status codes are transient and safe to retry with exponential backoff and jitter?</strong></summary>

`429 Too Many Requests` (`RESOURCE_EXHAUSTED` / `TooManyRequests`) and `500` / `503` server errors.
</details>

<details>
<summary><strong>3. What is the maximum payload size for standard APNs and FCM push messages?</strong></summary>

**4 KB** (4,096 bytes)—send compact identifiers and have the app fetch heavy media when opened.
</details>

<details>
<summary><strong>4. Why did the war story's fitness app lose all global push delivery for 48 hours?</strong></summary>

It retried 800,000 permanent `410 Unregistered` responses 5 times each instead of pruning dead tokens, triggering Apple's abuse detection to revoke its APNs certificates.
</details>

<details>
<summary><strong>5. What happens to silent background pushes (`content-available: 1`) if a user force-quits the app or has low battery?</strong></summary>

The mobile OS aggressively throttles or drops silent pushes and will not wake a force-quit app in the background.
</details>

<details>
<summary><strong>6. How can a mobile app prevent showing two identical banners if the backend retries after a gateway timeout?</strong></summary>

Include a unique `notification_id` in the payload's `data` map and deduplicate against local device storage before rendering the notification.
</details>

---

## Next

[12-payment-processing-in-practice](../12-payment-processing-in-practice/README.md)
— module 06's webhook fundamentals meet a real, unforgiving external
system: a payment provider's webhook stream, where idempotency keys and
signature verification aren't optional hardening but the only thing
standing between you and double-charging a real customer's real card.
