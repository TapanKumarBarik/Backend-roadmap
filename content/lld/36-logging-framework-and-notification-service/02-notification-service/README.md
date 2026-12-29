> **Track:** [36 · Logging Framework & Notification Service](../README.md) · **Part 2 of 2**

# 36.2 · Notification Service (Multi-Channel, Retries & Templates)

<!-- hero: lld -->
**Low-Level Design · Lecture 36.2 · 25 minutes** · Prerequisites: [36.1 · Logging Framework](../01-logging-framework/README.md).

> [!sixty]
> 1. A provider can fail briefly, so **retry** a few times with a growing wait (1, 2, 4 ...).
> 2. A client may also send the same request twice; an **idempotency key** makes the second one a no-op.
> 3. Record the key only **after** a successful send.
> 4. Give up after a limit and report it; never loop forever.
> 5. Channels (email, SMS, push) sit behind one `send` contract.

> [!TIP]
> **Study pack** · [Case 36.02 · Retry only the failing channel · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

A notification service looks like three `send` calls until a provider fails halfway and the client retries. The strong answer covers channels behind one contract, **retry with backoff**, an **idempotency key** so the user gets the OTP once, and a preference filter that never blocks a transactional message.

After this lecture you will be able to:

- put channels behind one `send` contract
- retry transient failures with growing waits and a limit
- make a duplicate request a no-op with an idempotency key
- record the key only after a successful send
- filter by user preference without blocking transactional messages

> [!key] **Retry the transient, dedupe by key, and record the key only after success.** Give up at a limit and report it.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** Read the puzzle at the top and predict its output before you open the answer.


## A puzzle: an OTP that must go out once

A provider fails twice, then works. The same OTP request arrives twice. A second provider always fails. What happens?

```python
class Provider:
    def __init__(self, fail_first):
        self.fail_first, self.delivered = fail_first, []

    def send(self, user, text):
        if self.fail_first > 0:
            self.fail_first -= 1
            raise ConnectionError("timeout")
        self.delivered.append((user, text))


class Notifier:
    def __init__(self, provider, retries=3):
        self.provider, self.retries = provider, retries
        self.seen = set()
        self.waits = []

    def send(self, key, user, text):
        if key in self.seen:
            return "duplicate ignored"
        for attempt in range(self.retries):
            try:
                self.provider.send(user, text)
                self.seen.add(key)
                return f"sent after {attempt + 1} tries"
            except ConnectionError:
                self.waits.append(2 ** attempt)           # backoff schedule (no real sleep)
        return "gave up"


n = Notifier(Provider(fail_first=2))
print(n.send("otp-42", "ann", "1234"))
print(n.send("otp-42", "ann", "1234"))                   # the client retried the same request
print(n.provider.delivered, n.waits)

m = Notifier(Provider(fail_first=5))
print(m.send("otp-7", "bob", "9999"), m.waits)
```

<details>
<summary>Answer</summary>

```text
sent after 3 tries
duplicate ignored
[('ann', '1234')] [1, 2]
gave up [1, 2, 4]
```

The first request succeeds on the third try (`sent after 3 tries`) after waiting `1` and `2` (`[1, 2]`). The repeated request has the same key, so it returns `duplicate ignored` and the provider received only one message (`[('ann', '1234')]`). The always-failing provider is tried three times with waits `[1, 2, 4]`, then the service gives up and says `gave up`.

</details>

---

---

## 1. Visual Mental Model: The Notification Dispatch Pipeline

**Step 1: Idempotency & Preference Gates**

```mermaid
flowchart TD
    REQ["NotificationRequest\n(idempotency_key, category)"] --> DEDUP(["Already Sent?"])
    DEDUP -- Yes --> SKIP["Return Cached Ack"]
    DEDUP -- No --> PREF(["Marketing Opt-Out?"])
    PREF -- "Yes (Marketing)" --> DROP["Suppress"]
    PREF -- "Allowed / Transactional" --> NEXT["Proceed to Step 2"]

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;

    class SKIP,DROP fast;
    class REQ,DEDUP,PREF,NEXT mid;
```

**Step 2: Template Rendering, Routing & DLQ**

```mermaid
flowchart TD
    TPL["TemplateRenderer"] --> ROUTER["ChannelRouter\n(Email / SMS / Push)"]
    ROUTER -- "Retry Exhausted" --> DLQ["Dead-Letter Queue"]

    classDef mid fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef warn fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;

    class TPL,ROUTER mid;
    class DLQ warn;
```

---

## 2. Production War Story: The Duplicate OTP Storm & Retry Stampede

### The Incident
An e-commerce platform's SMS gateway experienced a 3-second latency spike during a flash sale:
1. `NotificationService.dispatch()` retried immediately in a tight `for` loop (`max_retries=3`, zero backoff, zero idempotency key).
2. Because the SMS provider actually *accepted* the first request just after the 2-second client timeout, every retry sent **another** OTP SMS.
3. Users received 3–4 conflicting 6-digit codes within 5 seconds, locking out their accounts, while the tight retry loop tripled outbound SMS traffic and triggered a `$14,000` overage bill.
4. Worse, a recent "Unsubscribe All" migration blocked `TRANSACTIONAL` password resets alongside `MARKETING` promos.

**Step 1: Initial Dispatch & Provider Timeout**

```mermaid
sequenceDiagram
    autonumber
    participant Auth as AuthService
    participant Notif as NotificationService
    participant Dedup as IdempotencyStore
    Auth->>Notif: dispatch(key="otp:u42:991", TRANSACTIONAL)
    Notif->>Dedup: Check key "otp:u42:991" -> MISS
```

**Step 2: Idempotent Retry & Dedup Mark**

```mermaid
sequenceDiagram
    autonumber
    participant Notif as NotificationService
    participant SMS as Twilio / SMS
    participant Dedup as IdempotencyStore
    Notif->>SMS: POST /send (Attempt 1)
    SMS-->>Notif: 504 Timeout (Provider queued it!)
    Note over Notif: Exponential Backoff + Jitter (200ms + rand)
    Notif->>SMS: POST /send (Attempt 2, same Idempotency-Key)
    SMS-->>Notif: 200 OK (Provider deduplicates!)
    Notif->>Dedup: Mark "otp:u42:991" = SENT (TTL 24h)
```

### The Verified Fix
1. **Idempotency Keys:** Attach `idempotency_key` to every `Notification`, check a deduplication store before sending, and forward the key to the provider.
2. **Category-Aware Preferences:** Split `NotificationCategory.TRANSACTIONAL` (always bypasses marketing opt-out) from `NotificationCategory.MARKETING`.
3. **Exponential Backoff + Jitter + DLQ:** Sleep `(base * 2^attempt) + random_jitter` between retries and push permanently failed payloads to a Dead-Letter Queue for replay.

---

## 3. Production Implementation (Python & C#)

### Python: Multi-Channel Dispatcher with Idempotency, Preferences, Backoff & DLQ

```python
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum
import random
import time


class Channel(str, Enum):
    EMAIL = "email"
    SMS = "sms"
    PUSH = "push"


class NotificationCategory(str, Enum):
    TRANSACTIONAL = "transactional"
    MARKETING = "marketing"


@dataclass(frozen=True)
class Notification:
    idempotency_key: str
    user_id: str
    channel: Channel
    category: NotificationCategory
    subject: str
    body: str


class ChannelSender(ABC):
    @abstractmethod
    def send(self, n: Notification) -> bool: ...


class EmailSender(ChannelSender):
    def send(self, n: Notification) -> bool:
        print(f"[EMAIL -> {n.user_id}] {n.subject}: {n.body}")
        return True


class SmsSender(ChannelSender):
    def send(self, n: Notification) -> bool:
        print(f"[SMS -> {n.user_id}] {n.body}")
        return True


class NotificationService:
    def __init__(
        self,
        senders: dict[Channel, ChannelSender],
        opted_out_marketing: set[str] | None = None,
        max_retries: int = 3,
        base_backoff_sec: float = 0.05,
    ) -> None:
        self._senders = senders
        self._opted_out = opted_out_marketing or set()
        self._sent_keys: set[str] = set()
        self._dlq: list[Notification] = []
        self._max_retries = max_retries
        self._base_backoff = base_backoff_sec

    def dispatch(self, n: Notification) -> bool:
        if n.idempotency_key in self._sent_keys:
            return True
        if n.category == NotificationCategory.MARKETING and n.user_id in self._opted_out:
            return False

        sender = self._senders[n.channel]
        for attempt in range(self._max_retries):
            if sender.send(n):
                self._sent_keys.add(n.idempotency_key)
                return True
            delay = self._base_backoff * (2 ** attempt) + random.uniform(0, 0.02)
            time.sleep(delay)

        self._dlq.append(n)
        return False


if __name__ == "__main__":
    svc = NotificationService(
        {Channel.EMAIL: EmailSender(), Channel.SMS: SmsSender()},
        opted_out_marketing={"u42"},
    )
    # Transactional OTP bypasses marketing opt-out
    otp = Notification("otp-u42-1", "u42", Channel.SMS, NotificationCategory.TRANSACTIONAL, "", "Code: 482910")
    promo = Notification("promo-u42-1", "u42", Channel.EMAIL, NotificationCategory.MARKETING, "Sale", "50% off")
    print("OTP sent:", svc.dispatch(otp))
    print("Promo sent:", svc.dispatch(promo))
```

### C#: `NotificationDispatcher` with Category Filter, Idempotency & Backoff

```csharp
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading;

public enum NotificationChannel { Email, Sms, Push }
public enum NotificationCategory { Transactional, Marketing }

public sealed record NotificationPayload(
    string IdempotencyKey,
    string UserId,
    NotificationChannel Channel,
    NotificationCategory Category,
    string Subject,
    string Body);

public interface IChannelSender { bool Send(NotificationPayload payload); }

public sealed class EmailChannelSender : IChannelSender
{
    public bool Send(NotificationPayload p)
    {
        Console.WriteLine($"[EMAIL -> {p.UserId}] {p.Subject}");
        return true;
    }
}

public sealed class NotificationDispatcher
{
    private readonly IReadOnlyDictionary<NotificationChannel, IChannelSender> _senders;
    private readonly HashSet<string> _marketingOptOut;
    private readonly ConcurrentDictionary<string, byte> _sentKeys = new();
    private readonly ConcurrentQueue<NotificationPayload> _dlq = new();

    public NotificationDispatcher(
        IReadOnlyDictionary<NotificationChannel, IChannelSender> senders,
        HashSet<string>? marketingOptOut = null) =>
        (_senders, _marketingOptOut) = (senders, marketingOptOut ?? new HashSet<string>());

    public bool Dispatch(NotificationPayload payload, int maxRetries = 3)
    {
        if (_sentKeys.ContainsKey(payload.IdempotencyKey)) return true;
        if (payload.Category == NotificationCategory.Marketing && _marketingOptOut.Contains(payload.UserId))
            return false;

        var sender = _senders[payload.Channel];
        for (var attempt = 0; attempt < maxRetries; attempt++)
        {
            if (sender.Send(payload))
            {
                _sentKeys.TryAdd(payload.IdempotencyKey, 1);
                return true;
            }
            Thread.Sleep((int)(50 * Math.Pow(2, attempt)));
        }

        _dlq.Enqueue(payload);
        return false;
    }
}
```

---

## 4. Production Anti-Patterns

| Anti-Pattern | Symptom | Why It Hurts | Production Fix |
| :--- | :--- | :--- | :--- |
| **Retries without `idempotency_key`** | Users receive 3–4 duplicate OTPs or receipts | Network timeouts cause safe retries to double-deliver | Deduplicate on `idempotency_key` locally and at provider |
| **Tight-loop retries (zero backoff)** | Outage amplifies traffic 3–5× against provider | Causes retry storms and provider rate-limit bans (`429`) | Use exponential backoff with random jitter + DLQ |
| **Global opt-out without category** | Users stop receiving password resets & fraud alerts | Violates security expectations and breaks login flows | Separate `TRANSACTIONAL` from `MARKETING` preferences |
| **Synchronous HTTP send in API thread** | Checkout API stalls when SendGrid/Twilio is slow | Couples core revenue path to 3rd-party email latency | Enqueue to a broker/worker fleet and return `202 Accepted` |

---

## 5. Interview Exercises & Q&A

<details>
<summary><b>Exercise 1 (Easy): Preventing Duplicate OTPs on Network Retries</b></summary>

**Question:** How do you prevent sending duplicate OTP emails or SMS messages when a downstream provider times out and your worker retries?

**Answer:** Attach a deterministic `idempotency_key` (e.g., `otp:{user_id}:{request_id}`) to every `Notification`. Check a short-lived deduplication store (Redis `SETNX` with 24h TTL) before calling the provider, and pass the same key in the provider's `Idempotency-Key` header.
</details>

<details>
<summary><b>Exercise 2 (Medium): Marketing Opt-Outs vs. Security Alerts</b></summary>

**Question:** How do you design user preferences so a user who clicks "Unsubscribe" still receives 2FA codes and payment receipts?

**Answer:** Introduce a `NotificationCategory` enum (`TRANSACTIONAL` vs `MARKETING`). The `PreferenceFilter` only consults the user's opt-out settings when `category == MARKETING`, allowing `TRANSACTIONAL` messages to pass unconditionally (while still respecting channel-level bounce/invalid-number flags).
</details>

<details>
<summary><b>Exercise 3 (Hard): Handling Rate Limits & Priority Across Channels</b></summary>

**Question:** Suppose a bulk marketing campaign of 1,000,000 emails is queued, and a user requests an urgent password reset email. How do you ensure the OTP isn't stuck behind 1M marketing emails?

**Answer:** Use **priority-separated queues** (or separate Kafka topics / Celery queues): `notifications.high` (OTP, fraud alerts) and `notifications.bulk` (marketing digests). Dedicate isolated worker pools to `notifications.high` so bulk campaigns can never starve transactional SLAs.
</details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Notifications: Retry Only What Can Succeed Later](/practice/code/notify-retry-runner/):** transient errors retry, permanent ones stop.
- **[Notifications: The Second Request With the Same Key Sends Nothing](/practice/code/notify-idempotent-sender/):** record the key only after success.
- **[Notifications: Preferences, Opt-Outs and Quiet Hours](/practice/code/notify-preference-filter/):** transactional always goes; quiet hours can wrap midnight.

More practice on the same ideas:

- **[Notification Channel Factory](/practice/code/lld-notification-factory/):** choose a channel by key.
- **[Notification Dispatcher](/practice/code/notification-dispatcher/):** send through several channels.
- **[Exponential Backoff with Full Jitter](/practice/code/backoff-schedule/):** the waits between retries.
- **[Retry and Logging Decorators](/practice/code/retry-logging-decorators/):** retry as a wrapper.

For more practice, take the full quiz set [Notification service: retries with backoff and idempotency keys](/practice/quiz/lld-notification-retry-idempotency/) (16 questions).

---

## What you'd say in two minutes

> "Each channel sits behind one send contract. A failed send is retried a few times with exponential backoff, and permanent errors are not retried. A client may send the same request twice, so an idempotency key makes the second one a no-op, and I record the key only after the send succeeds. Marketing respects opt-outs, transactional messages such as OTPs do not."

## One-page cheat sheet

```text
NOTIFY   request -> preferences -> template -> channel.send (retry)
Channel  Email / SMS / Push behind one send(user, text)
Retry    transient only, waits 1,2,4... with a cap; stop at a limit
Dedupe   idempotency key; record it AFTER a successful send
Prefs    marketing obeys opt-out, transactional (OTP) is never blocked
DLQ      give up -> dead-letter queue, never loop forever
```

## Check yourself

> [!cheatsheet] Notification Service — Master Cheat Sheet
> ### 1. Channels, Idempotency & Retries
> - **Channel Contract:** `EmailSender`, `SmsSender`, and `PushSender` implement one `ChannelSender.send(notification)` interface behind a router.
> - **Idempotency Key:** Check `idempotency_key` before sending; record the key **only after** a successful send so transient failures can still be retried.
> - **Bounded Backoff + DLQ:** Retry transient errors with exponential backoff plus jitter (`base * 2^attempt + jitter`) up to `max_retries`, then route exhausted payloads to a Dead-Letter Queue (DLQ).
> - **Category Preferences:** Separate `TRANSACTIONAL` (OTPs, receipts—bypass marketing opt-out) from `MARKETING` (respect opt-outs and quiet hours).
>
> ### 2. Design & Interview Checklist
> - [ ] Forward `Idempotency-Key` to external providers so timeout retries don't double-send
> - [ ] Never retry permanent errors (4xx invalid email/number) on the retry loop
> - [ ] Isolate high-priority transactional queues from bulk marketing campaigns
> - [ ] Return `202 Accepted` from API threads and dispatch asynchronously via workers

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Notification Service Quiz](/practice/quiz/lld-sys-36-02-notification-service/).

<details>
<summary><strong>1. Why must the <code>idempotency_key</code> be recorded only <em>after</em> a successful send?</strong></summary>

If you record the key before calling the provider and the send fails transiently, subsequent retries will see the key as "already sent" and silently drop the notification.
</details>

<details>
<summary><strong>2. Why add random jitter to exponential backoff between retries?</strong></summary>

Pure exponential backoff causes all failed workers from an outage spike to wake up and retry at the exact same instant (a thundering herd). Jitter spreads retries out over time.
</details>

<details>
<summary><strong>3. What happens when a user opts out of marketing notifications and requests a password-reset OTP?</strong></summary>

Because the OTP has category <code>TRANSACTIONAL</code>, the preference filter bypasses marketing opt-outs and delivers the security code, while still suppressing <code>MARKETING</code> promos.
</details>

<details>
<summary><strong>4. What should the service do after exhausting <code>max_retries</code> on a transient provider outage?</strong></summary>

Stop retrying, report the failure, and push the payload to a <strong>Dead-Letter Queue (DLQ)</strong> for inspection or later replay—never loop forever.
</details>

<details>
<summary><strong>5. How do you prevent a 1-million-email marketing blast from delaying urgent OTPs?</strong></summary>

Separate traffic into priority queues (e.g., <code>notifications.high</code> for transactional OTPs and <code>notifications.bulk</code> for marketing) with dedicated worker pools so bulk jobs cannot starve high-priority SLAs.
</details>

<details>
<summary><strong>6. Why pass an <code>Idempotency-Key</code> header to the third-party SMS/email provider as well as checking locally?</strong></summary>

If the provider actually accepted the request just before your client timed out, your retry will hit the provider again; a provider-side idempotency key ensures the end user still receives only one message.
</details>

---

## Summary

- **Uniform channel contract:** Put Email, SMS, and Push behind a single `ChannelSender` interface routed by `Channel`.
- **Safe retries:** Retry only transient failures using exponential backoff with jitter and a strict `max_retries` cap, sending exhausted messages to a DLQ.
- **End-to-end idempotency:** Deduplicate on `idempotency_key` (recorded only after success) and forward it to providers to prevent duplicate OTPs.
- **Category-aware preferences:** Enforce opt-outs for `MARKETING` notifications without ever blocking `TRANSACTIONAL` alerts.

> [!check]
> - I can put channels behind one `send` contract
> - I can retry transient failures with growing waits and a limit
> - I can make a duplicate request a no-op with an idempotency key
> - I can record the key only after a successful send
> - I can filter by user preference without blocking transactional messages

## Go deeper on the site

- [36.1 · Logging Framework (Levels, Appenders & Formatters)](../01-logging-framework/README.md): the previous lecture
- [Quiz: notification service](/practice/quiz/lld-notification-retry-idempotency/)
- [Track 36 overview](../README.md)

## Further reading

- [Microsoft Azure Architecture Center: Retry pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/retry)
- [Amazon Builders' Library: Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [Stripe API documentation: Idempotent requests](https://stripe.com/docs/api/idempotent_requests)

## Next

**[Back to the track overview](../README.md)**: pick the next track.
