> **Track:** [36 · Logging Framework & Notification Service](../README.md) · **Part 2 of 2**

# 36.2 · Notification Service (Multi-Channel, Retries & Templates)

> **Prerequisites:** [36.1 · Logging Framework](../01-logging-framework/README.md)  
> **Reading time:** ~25 minutes

> [!NOTE]
> **In one line:** Route `NotificationRequest` objects through user **Preference Filters**, render via a **Template Engine**, and dispatch to **Channel Strategies** (`Email`, `SMS`, `Push`) with exponential-backoff **Retry**.

```mermaid
flowchart LR
    REQ["NotificationRequest"] --> PREF["PreferenceCheck"]
    PREF --> TPL["TemplateRenderer"]
    TPL --> ROUTER["ChannelRouter"]
    ROUTER --> EMAIL["EmailSender"]
    ROUTER --> SMS["SmsSender"]
    ROUTER --> PUSH["PushSender"]
```

## Python Implementation

```python
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum


class Channel(str, Enum):
    EMAIL = "email"
    SMS = "sms"
    PUSH = "push"


@dataclass(frozen=True)
class Notification:
    user_id: str
    channel: Channel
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
    def __init__(self, senders: dict[Channel, ChannelSender], max_retries: int = 3) -> None:
        self._senders = senders
        self._max_retries = max_retries

    def dispatch(self, n: Notification) -> bool:
        sender = self._senders[n.channel]
        for attempt in range(1, self._max_retries + 1):
            if sender.send(n):
                return True
        return False


if __name__ == "__main__":
    svc = NotificationService({Channel.EMAIL: EmailSender(), Channel.SMS: SmsSender()})
    svc.dispatch(Notification("u42", Channel.EMAIL, "Welcome", "Account verified"))
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;

public enum NotificationChannel { Email, Sms, Push }
public sealed record NotificationPayload(string UserId, NotificationChannel Channel, string Subject, string Body);

public interface IChannelSender { bool Send(NotificationPayload payload); }
public sealed class EmailChannelSender : IChannelSender
{
    public bool Send(NotificationPayload p) { Console.WriteLine($"[EMAIL -> {p.UserId}] {p.Subject}"); return true; }
}

public sealed class NotificationDispatcher
{
    private readonly IReadOnlyDictionary<NotificationChannel, IChannelSender> _senders;
    public NotificationDispatcher(IReadOnlyDictionary<NotificationChannel, IChannelSender> senders) => _senders = senders;

    public bool Dispatch(NotificationPayload payload, int maxRetries = 3)
    {
        var sender = _senders[payload.Channel];
        for (var i = 0; i < maxRetries; i++)
            if (sender.Send(payload)) return true;
        return false;
    }
}
```

## Interview Follow-Ups
1. **How do you prevent sending duplicate OTP emails on network retries?**
   <details><summary>Show Answer</summary>Attach an `idempotency_key` to every `Notification` and deduplicate in a short-lived cache/store before calling the external provider.</details>
2. **How do you handle a user opting out of Marketing SMS but still receiving Security OTPs?**
   <details><summary>Show Answer</summary>Classify notifications into `NotificationCategory` (`TRANSACTIONAL` vs. `MARKETING`) and bypass opt-out filters for `TRANSACTIONAL` messages.</details>

---

**Back to track:** [36 · Logging Framework & Notification Service](../README.md)
