/**
 * Python-first Master Appendices & Cheat Sheets for LLD Machine Coding Case Studies
 * and Concurrency / Interview Playbook PDFs.
 */

export const LLD_ADVANCED_EXTRAS = {
  caseStudiesMaster: `
# Machine Coding 60-Minute Execution Playbook (Python)

## Time-Boxed Interview Strategy

| Minute | Phase | What to Deliver |
| :--- | :--- | :--- |
| **0–5** | **Clarify & Scope** | List 4–5 core requirements, concurrency constraints, and explicit non-goals. |
| **5–15** | **Entities & Contracts** | Define \`@dataclass\` models, \`Enum\` states, and \`Protocol\` interfaces. |
| **15–40** | **Core Service Logic** | Implement happy path + invariants + thread-safety (\`threading.RLock\` / \`asyncio.Lock\`). |
| **40–52** | **Patterns & Edge Cases** | Plug in Strategy/State/Observer hooks cleanly; guard double-booking, negative balances, capacity overflow. |
| **52–60** | **Driver & Tests** | Run an end-to-end \`main()\` demo + 3–4 \`assert\` tests proving concurrency & edge cases. |

## Concurrency & Data Structure Cheat Sheet for Case Studies

| Case Study | Key Pattern(s) | Critical Invariant / Lock |
| :--- | :--- | :--- |
| **Parking Lot & Elevator** | Strategy (spot/elevator selection) + State | Atomic spot/request assignment under \`RLock\` |
| **Library & Vending Machine** | State (vending states) + Observer (holds) | Guard inventory decrement + coin balance state |
| **Tic-Tac-Toe & Chess** | Strategy (rules) + Command (move history/undo) | $O(1)$ win check (row/col/diag counters) |
| **Splitwise** | Strategy (Equal/Exact/Percent split) | Integer cents + penny-remainder allocation; debt simplification |
| **Movie Ticket Booking** | Optimistic/TTL Seat Hold + State | \`LOCKED -> BOOKED\` with TTL expiry under per-show lock |
| **Ride Sharing** | Strategy (matching & surge pricing) + State | Atomic driver-to-ride assignment avoiding double dispatch |
| **LRU/LFU Cache & Rate Limiter** | Doubly-Linked List + HashMap / Token Bucket | $O(1)$ \`get/put\` + monotonic clock (\`time.monotonic()\`) |
`,

  concurrencyInterviewMaster: `
# Python Concurrency & LLD Interview Rubric — Master Cheat Sheet

## 1. Choosing the Right Python Concurrency Primitive

| Workload | Best Tool | Why |
| :--- | :--- | :--- |
| **Shared in-memory state (single process)** | \`threading.RLock\` / \`threading.Lock\` | Protects critical sections across threads; avoid deadlocks via consistent lock ordering |
| **Bounded producer-consumer work** | \`queue.Queue(maxsize=N)\` | Built-in thread-safe backpressure & blocking \`get/put\` |
| **High-concurrency I/O (HTTP/DB)** | \`asyncio\` + \`asyncio.Semaphore\` | Cooperative multitasking without OS thread overhead |
| **CPU-bound parallelism** | \`concurrent.futures.ProcessPoolExecutor\` | Bypasses the GIL across multiple cores |

## 2. Top 5 LLD Interview Red Flags to Avoid

1. **Primitive obsession:** Passing \`str\` for money/currency or raw \`dict\` everywhere instead of \`@dataclass(frozen=True)\` value objects.
2. **Float arithmetic for money:** Always use integer \`cents\` (or \`Decimal\`) for Splitwise, Vending Machine, and Booking systems.
3. **Wall-clock time for TTLs:** Use \`time.monotonic()\` for rate limiters and seat locks—never \`time.time()\` (which jumps on NTP/DST).
4. **Silent \`None\` / \`False\` on invariant breach:** Raise explicit domain exceptions (\`InsufficientFundsError\`, \`SeatAlreadyBookedError\`).
5. **Untestable singletons:** Inject clocks, ID generators, and repositories via \`Protocol\` parameters in \`__init__\`.
`
};
