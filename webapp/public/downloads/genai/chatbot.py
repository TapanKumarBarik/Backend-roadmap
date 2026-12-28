"""A deterministic help desk simulation. Run with Python 3.10+."""
from dataclasses import dataclass, field
from math import ceil


@dataclass(frozen=True)
class Policy:
    tenant: str
    edition: int
    days: int


@dataclass
class HelpDesk:
    policies: list[Policy]
    receipts: dict = field(default_factory=dict)
    calls: int = 0

    def ask(self, tenant, turn_id, edition, day, budget=96):
        """Tenant comes from the authenticated session. The caller supplies a stable turn ID."""
        key = (tenant, turn_id)
        payload = (edition, day, budget)
        if key in self.receipts:
            saved, reply = self.receipts[key]
            if saved != payload:
                raise ValueError("Turn ID reused for a different request")
            return reply
        evidence = [p for p in self.policies if (p.tenant, p.edition) == (tenant, edition)]
        # Reserve generation space before admitting evidence. Counts are illustrative.
        if len(evidence) != 1 or budget < 32 + 24 + 16:
            reply = "Review required"
        else:
            policy = evidence[0]
            self.calls += 1
            decision = "Inside" if day <= policy.days else "Outside"
            reply = f"{decision} the {policy.days}-day window [edition {edition}]"
        self.receipts[key] = payload, reply
        return reply


def plan(rps, output, speed, slots, capacity, attempts=1):
    """Steady demand and one minute of deterministic overload, starting empty."""
    demand = rps * attempts
    duration = output / speed
    return dict(active=ceil(demand * duration), replicas=ceil(demand * duration / slots),
                waiting=ceil(max(0, demand - capacity) * 60))


if __name__ == "__main__":
    desk = HelpDesk([Policy("book", 1, 14), Policy("book", 2, 21), Policy("toy", 1, 30)])
    reply = desk.ask("book", "a", 1, 17)
    print(reply)
    assert reply == "Outside the 14-day window [edition 1]"
    assert desk.ask("book", "a", 1, 17) == reply and desk.calls == 1
    assert desk.ask("toy", "a", 1, 17).startswith("Inside")
    assert desk.ask("toy", "b", 2, 17) == "Review required"
    assert desk.ask("book", "b", 2, 17, 71) == "Review required"
    try:
        desk.ask("book", "a", 1, 10)
    except ValueError:
        pass
    else:
        raise AssertionError("A changed payload must conflict")
    assert desk.calls == 2
    assert plan(30, 120, 40, 16, 25) == dict(active=90, replicas=6, waiting=300)
    print(plan(30, 120, 40, 16, 25))
    print("All checks passed. The demo assumes sequential calls in one process.")
