# High-Level Design: The Basics
*the boxes are easy; the numbers choose them*

> [!oneline] high-level design decides which parts a system has, how a request and its data move between them, and where the data is kept, so that the system meets its numbers: how much traffic, how fast, how available, at what cost.

## Two zoom levels

Think of a city. The **city map** shows districts, roads and bridges: where things are and how you get between them. The **floor plan** shows the rooms inside one building. Software design has the same two zoom levels, and an interview tests each in its own round.

| | High-level design (this guide) | Low-level design (lecture 3) |
|---|---|---|
| Zoom | The whole system | The inside of one part |
| You draw | Servers, databases, caches, queues, arrows | Classes, interfaces, methods |
| You decide | Where data lives, how it is copied, what happens when a part dies | Who is responsible for what, how a new rule is added |
| Driven by | Scale, speed, availability, cost | Clarity, correctness, ease of change |
| Interview round | System design | Object-oriented design, machine coding |

Every high-level decision is a **trade-off**, and the reason is the answer. "Use Kafka" is a product name. "Put a queue between the redirect and the click counter, because the redirect must not wait for a write, and we accept counts that are a few seconds late" is a design.

## Eight building blocks, one question each

Most web systems are assembled from the same few parts. Learn the one question each part answers, and you can read almost any architecture diagram.

| Block | The question it answers | Add it when |
|---|---|---|
| Client | Who is asking? | Always: the browser or app that sends requests |
| DNS | Where is the service? (a name to an IP address) | Always: people type names, not addresses |
| Load balancer | Which server takes this request, and is that server alive? | One server is not enough, or must not be the only one |
| App server | What does this request mean, and what is the answer? | Always: it runs your code |
| Cache | Have we answered this recently? | Reads repeat, and the database is the slow part |
| Database | What is true, even after a restart? | You have data that must survive |
| Queue | What can wait? | Slow work must not hold up the response |
| CDN and object storage | How do big files reach people quickly? | You serve images, video or downloads |

```mermaid
flowchart LR
  U["Client|browser or app"]:::grey --> LB["Load balancer|spreads, health-checks"]:::blue
  U -. "where is it?" .-> DNS["DNS|name to address"]:::purple
  U -. "files" .-> CDN["CDN|files near the user"]:::orange
  LB --> APP["App servers|stateless, many"]:::blue
  APP --> C["Cache|hot data in memory"]:::green
  APP --> DB["Database|the truth, on disk"]:::pink
  APP --> Q["Queue|work for later"]:::orange
  Q --> W["Workers|do the slow jobs"]:::purple
```
Figure: A typical web system. Solid arrows carry the request; dotted ones are lookups the client makes on the side.

## One request, end to end

Follow a single click on a short link, `sho.rt/4c92`, through the system. Each step has a rough cost. The figures come from the widely shared latency table (see Further reading): use them for orders of magnitude, not exact times.

1. **DNS.** The browser asks where `sho.rt` lives and gets the load balancer's address. It remembers the answer for a while, so most clicks skip this step.
2. **Load balancer.** It picks a healthy app server. It sends no traffic to a server that has stopped answering its health checks.
3. **App server, cache first.** It asks the cache for `4c92`. A cache in the same data centre answers in about one network round trip (about 0.5 ms in the table).
4. **Database, only on a miss.** If the cache does not have it, the server reads the database, which may touch disk (milliseconds), then puts the answer in the cache for next time.
5. **The answer.** The server replies `302 Found` with the long URL in the `Location` header, and the browser goes there.
6. **The side job.** The server drops a small "clicked" event on a queue and does not wait for it to be stored.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as App server
  participant C as Cache
  participant D as Database
  participant Q as Queue
  B->>A: GET /4c92
  A->>C: get 4c92
  C-->>A: miss
  A->>D: find code 4c92
  D-->>A: the long URL
  A->>C: keep 4c92 for an hour
  A-)Q: clicked 4c92
  A-->>B: 302 Found, Location: long URL
  Note over A,C: the next click on 4c92<br>stops at the cache
```
Figure: The first click on a code reaches the database; every later click is answered from memory.

That single fact is why caches exist: in a system that reads far more than it writes, most of the work never reaches the slowest part. Here is the whole handler:

```pseudo
function handle_redirect(code):
    url = cache.get(code)
    if url is missing:
        // the slow path: taken once per code, then the cache answers
        record = database.find(code)
        if record is missing or record.has_expired(now()):
            return 404 Not Found
        url = record.long_url
        cache.set(code, url, ttl = shorter_of(1 hour, time until record.expires_at))
    queue.publish(click_event(code, now()))       // counted later, never waited for
    return 302 Found with Location = url
```

Notice the time limit on the cache entry: it is never longer than the link has left to live, so an expired link cannot keep working from the cache.

## Growing: up or out

When one server is not enough, there are two ways to grow.

- **Vertical scaling (up):** a bigger machine. Nothing in the design changes, which is why it is the first thing teams do. But there is a largest machine, and it is still one machine: when it fails, everything fails.
- **Horizontal scaling (out):** more machines behind a load balancer. There is no ceiling of that kind, and losing one machine loses a fraction of capacity, not the service. It has one condition: **any server must be able to answer any request.**

That condition is what **stateless** means. A stateless server keeps nothing about a user between requests: the cart, the login session, the half-filled form all live in a shared store (a database or a cache) that every server can reach. The alternative, **sticky sessions** (the load balancer sends a user back to the same server every time), works until that server dies and takes everyone's sessions with it, and it spreads load unevenly.

> [!model] A stateless server is like an agent at a call centre. Your history is on the shared screen, not in one agent's memory, so any free agent can take your call. Hire more agents when the queue grows; when one goes home, nothing about you is lost.

## Estimating: four numbers that choose the design

An estimate is not maths for its own sake. Each number decides something, so you estimate before you draw. Four numbers do most of the work:

| Number | How to get it | What it decides |
|---|---|---|
| Requests per second, average and peak | per day ÷ 86,400, then × a peak factor | How many servers; whether one database can keep up |
| Read : write ratio | reads per day ÷ writes per day | Whether a cache pays off, and what to optimise |
| Storage over the years | items per day × days × bytes per item | Whether the data fits on one machine, or must be split (sharded) |
| Size of the hot set | the items read often × bytes per item | Whether the cache fits in memory |

A day has 86,400 seconds. Rounding it to 100,000 makes mental maths easy and lands about 14% low, which is fine for an estimate. Learn the ladder:

| Per day | Per second (exact) | Quick answer |
|---|---|---|
| 1 million | 11.6 | about 12 |
| 10 million | 116 | about 120 |
| 100 million | 1,157 | about 1,200 |
| 1 billion | 11,574 | about 12,000 |
| 10 billion | 115,741 | about 120,000 |

```pseudo
function estimate(new_per_day, reads_per_day, bytes_per_item, years, peak_factor = 3):
    writes_per_second = new_per_day / 86,400
    reads_per_second  = reads_per_day / 86,400
    return {
        writes: writes_per_second,  writes_at_peak: writes_per_second × peak_factor,
        reads:  reads_per_second,   reads_at_peak:  reads_per_second × peak_factor,
        read_write_ratio: reads_per_day / new_per_day,
        storage: new_per_day × 365 × years × bytes_per_item
    }
```

> [!worked] The URL shortener
> Assume 100 million new links and 10 billion redirects a day, a peak of 3× the average, 500 bytes a link (the long URL, the code, two dates, the owner), kept 5 years.
>
> - **Writes:** 100,000,000 ÷ 86,400 = **1,157 a second**, about 3,472 at peak.
> - **Reads:** 10,000,000,000 ÷ 86,400 = **115,741 a second**, about 347,222 at peak.
> - **Ratio:** 100 reads for every write. Optimise the redirect.
> - **Storage:** 100 million × 365 × 5 = 182.5 billion links; × 500 bytes = **about 91 TB**. Too big for one machine to hold comfortably: shard by code.
>
> Say the assumptions (the peak factor, the 500 bytes) out loud. The interviewer may hand you better ones, and that is a good sign.

## The 45-minute conversation

A system design round is a conversation that goes somewhere. Strong candidates move through the same six steps, say each one out loud, and check in before moving on. The minutes are a guide for a 45-minute round.

| Step | Minutes | What you say out loud |
|---|---|---|
| 1. Requirements | 5 | "What must it do? How many users, how fast, how available? What is out of scope?" |
| 2. Estimate | 5 | "About 1,200 writes and 116,000 reads a second, 100 to 1, about 91 TB in five years. So: a cache, and sharding." |
| 3. API and data | 5 | "Two endpoints, create and redirect. One record per link, looked up by its code." |
| 4. High-level diagram | 10 | "Load balancer, stateless app servers, a cache in front of a sharded database." |
| 5. Deep dive | 15 | "The hard part is making codes that never collide. Here are two ways, and why I pick this one." |
| 6. Wrap up | 5 | "If the cache dies, the database takes the full load; here is how I would protect it." |

The order matters more than the minutes. Requirements before boxes, because without them you cannot know whether you need a cache, a queue or three regions. And it is a conversation: when the interviewer pushes on a part, that part is now the deep dive.

## Case study: a URL shortener

*Design a service like bit.ly: given a long URL it returns a short one, and opening the short one redirects to the long one.* This is the practice problem of this lecture, and the classic first system design question.

### Requirements, and what each one causes

| Requirement | What it causes in the design |
|---|---|
| Create a short link, optionally with a custom alias and an expiry date | A create endpoint; an alias must not clash with any code |
| Redirect a short link to its long URL | A redirect endpoint on the fast path |
| Count clicks for the link's owner | 302, not 301; a queue for click events |
| 100 million new links, 10 billion redirects a day | Cache, sharding, many app servers |
| 99% of redirects in under 50 ms | The redirect reads memory, never waits for a write |
| No single point of failure | Two of everything, and no single shared counter |
| A link never changes its target | Codes are never reused |

### How long must a code be?

With the 62 characters `0-9`, `a-z` and `A-Z`, a code of length *n* can take 62<sup>n</sup> values. At 100 million new links a day:

| Length | Possible codes | Lasts at 100 million a day |
|---|---|---|
| 6 | 56.8 billion | 568 days, about 1.6 years |
| 7 | 3.52 trillion | about 96 years |
| 8 | 218 trillion | about 6,000 years |

Seven characters is the answer: six run out in under two years, eight add a character to every link for no gain.

### Making codes that never collide

There are two common ways, and the interviewer wants to hear you weigh them.

**A random code (or a hash of the URL, cut to 7 characters).** Simple, but repeats arrive far sooner than intuition says. By the birthday problem, with N possible codes a repeat becomes more likely than not after about 1.18 × √N codes. For N = 62<sup>7</sup> that is about **2.2 million links, which this service makes in about 32 minutes**. From then on every new code must be checked against the database and retried on a clash, and the checks grow as the table fills.

**A counter, written in base 62.** Give each new link the next number and write that number with the 62 characters. Two links can never share a code, so there is nothing to check. Base 62 works exactly like base 10, with 62 digits instead of 10:

```pseudo
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"  // 62

function to_base62(n):
    if n == 0: return "0"
    digits = empty list
    while n > 0:
        digits.add_to_front(ALPHABET[n mod 62])      // the last digit first
        n = n div 62                                 // whole-number division
    return join(digits)

function from_base62(code):
    n = 0
    for each character ch in code:
        n = n × 62 + position of ch in ALPHABET
    return n
```

> [!worked] One million is "4c92"
> 1,000,000 = 4 × 62<sup>3</sup> + 12 × 62<sup>2</sup> + 9 × 62 + 2, because 4 × 238,328 = 953,312; then 12 × 3,844 = 46,128; then 9 × 62 = 558; and 953,312 + 46,128 + 558 + 2 = 1,000,000. The digits 4, 12, 9 and 2 are the characters `4`, `c` (the letters start at 10, so `c` is 12), `9` and `2`.

The counter has a catch: one shared counter is a **single point of failure**, and every new link would wait on it. The usual fix is to hand out **ranges**. Each app server reserves a block of numbers and counts through it on its own:

```pseudo
class CodeMaker                                        // one per app server
    block = empty

    function next_code():
        if block is empty or block.next > block.last:
            block = id_service.reserve(size = 1,000,000)   // the only shared call
        n = block.next
        block.next = block.next + 1
        return to_base62(n)
```

At the peak of 3,472 new links a second, the whole fleet uses up a block of a million numbers about every 288 seconds, so the ID service is asked about a dozen times an hour. If a server crashes halfway through its block, those numbers are simply never used: gaps in the codes are harmless. One more trade-off to mention: consecutive codes are guessable. If links must be hard to enumerate, shuffle the numbers before encoding, or use a random code with the collision check.

### 301 or 302?

Both send the browser to the `Location` address. They differ in what the browser may remember (RFC 9110, section 15.4):

| | 301 Moved Permanently | 302 Found |
|---|---|---|
| Meaning | The target moved for good | The target is temporary |
| May the browser cache it? | Yes, it is "heuristically cacheable" | Only if the response says so; the client "ought to continue to use" the short URL |
| Later clicks reach you? | Not if the browser remembered | Every time |
| Use it when | You do not need to see clicks, and want less traffic | You count clicks, or the target may change |

This service counts clicks, so it answers **302** (or 307, the same with a guarantee that the request method does not change).

### The design

```mermaid
flowchart TD
  U["Users"]:::grey --> LB["Load balancer|a redundant pair"]:::blue
  LB --> APP["App servers|stateless, scale out"]:::blue
  APP -- "1: look up" --> C["Cache|hot codes, replicated"]:::green
  APP -- "2: on a miss" --> DB["Database|sharded by code, with replicas"]:::pink
  APP -- "new link" --> IDS["ID service|hands out number ranges"]:::purple
  APP -- "click event" --> Q["Queue"]:::orange
  Q --> AN["Analytics workers|add clicks up in batches"]:::orange
  AN --> CC["Click counts"]:::pink
```
Figure: The URL shortener. The redirect path is the left side: load balancer, app server, cache, database on a miss.

## The deep dive: the cache

Interviewers often push on the cache, because it carries most of the load. Four questions to have answers for.

**How big?** Suppose most clicks go to recent, popular links, and you keep the 20 million hottest codes. At 500 bytes each that is 20,000,000 × 500 = **10 GB**: it fits in the memory of one machine, and you run a few copies so that losing one does not matter. The 20 million is an assumption; say it, then say you would measure the real hit rate.

**What does the hit rate buy?** At the peak of 347,222 redirects a second, a 90% hit rate leaves 34,722 a second for the database; 99% leaves about 3,472. Every point of hit rate is load the database never sees, which is why the deep dive cares about it.

**When does an entry leave?** Two rules together: a time limit on each entry (and never past the link's own expiry), and when memory is full, the entry used least recently goes first (LRU). When a link is deleted, delete its cache entry too.

**What about one very hot link?** A link shared by a celebrity can take a large share of all traffic, and all of it lands on the one cache server that holds that code. Copy the hottest codes to every cache server, or keep a small cache inside each app server, so no single machine takes the whole burst.

```mermaid
flowchart LR
  R["Request"]:::grey --> H["Cache"]:::blue
  H -- "hit" --> A["Answer"]:::green
  H -- "miss" --> D["Database"]:::pink
  D -- "fill, with a time limit" --> H
```
Figure: Cache-aside: the app server checks the cache, and fills it from the database only on a miss.

## When parts fail

"No single point of failure" means you can say, for every box, what happens when it dies. Practise the table until you can say it without looking.

| What dies | What happens | What saves you |
|---|---|---|
| One app server | Its requests fail until the health check notices | The load balancer stops sending to it; the others carry on |
| The load balancer | Nothing reaches the servers | Run it as a redundant pair that takes over automatically |
| A cache server | Its codes become misses; the database gets their load all at once | Replicated cache servers; a database sized to survive a cold cache for a while |
| The database primary | New links cannot be written | A replica is promoted; redirects keep working from the cache and the replicas |
| The ID service | Servers cannot get new blocks | Each server still has its current block: there is time to recover |
| The queue | Click events have nowhere to go | Redirects carry on regardless; events wait in a small buffer or are dropped, and you say which you chose |

> [!mistakes]
> - Drawing boxes in the first minute, before any requirement or number.
> - Naming products instead of reasons: "Redis, Kafka, Cassandra" is a shopping list, not a design.
> - Keeping user state in one server's memory, then adding a load balancer.
> - Writing the click count inside the redirect, putting the slowest step on the fastest path.
> - Random codes with no plan for collisions, or one shared counter that every new link waits on.
> - Answering 301 for a service whose owners want click counts.

> [!say] "I would start with the requirements and the numbers: about 1,200 new links and 116,000 redirects a second, 100 reads to every write, about 91 TB in five years. So the redirect path is load balancer, stateless app servers, a cache in front of a database sharded by code. Codes come from a counter in base 62, handed out in ranges so nothing waits on one counter. I answer 302 so every click comes back, and clicks go through a queue so the redirect never waits."

## Key terms

- **High-level design (HLD):** the parts of a system, how data moves between them, and where it is stored.
- **Load balancer:** spreads requests across servers and stops sending to one that fails its health check.
- **Stateless server:** keeps nothing about a user between requests, so any server can answer any request.
- **Sticky session:** the load balancer sends a user back to the same server; simple, but fragile.
- **Vertical / horizontal scaling:** a bigger machine / more machines.
- **Cache-aside:** read the cache first; on a miss, read the database and fill the cache.
- **Hit rate:** the share of reads the cache answers.
- **LRU eviction:** when the cache is full, the entry used least recently leaves first.
- **Sharding:** splitting data across machines by a key, each holding a slice.
- **Replica:** a copy of a database that serves reads and can take over.
- **Base 62:** writing numbers with the 62 digits 0-9, a-z and A-Z.
- **Birthday problem:** random values repeat after about 1.18 × √N of N possible values.
- **301 / 302:** the permanent redirect (may be cached) and the temporary one.
- **Single point of failure:** one part whose failure stops the whole system.

## Interview questions

### What is the difference between high-level and low-level design? {basic}
High-level design chooses the parts of a system and how data flows between them (servers, databases, caches, queues). Low-level design is the inside of one part: its classes, their jobs and how they depend on each other.

### Why are application servers kept stateless? {basic}
So that any server can answer any request. Then the load balancer can send traffic anywhere, servers can be added when load grows, and losing one loses nothing but capacity.

### What does a load balancer do besides spreading requests? {basic}
It runs health checks and stops sending traffic to a server that fails them. That is what turns "many servers" into "no single point of failure" for the app tier.

### 100 million new links a day: how many writes a second? {basic}
100,000,000 ÷ 86,400 ≈ 1,157 a second on average. With a peak factor of 3, about 3,500 a second at the busiest hour.

### How long should a short code be? {scenario}
Work it out from the volume. At 100 million links a day for ten years, you need 365 billion codes. 62<sup>6</sup> is 56.8 billion, too few; 62<sup>7</sup> is 3.52 trillion, enough for about 96 years. Seven characters.

### Why not hash the long URL and keep the first seven characters? {tricky}
Because collisions come early: by the birthday problem, a repeat is likely after about 2.2 million links for seven characters. Every new link then needs a check and a retry. A hash does give the same URL the same code, which can be a feature; say so, then choose.

### Should the redirect be a 301 or a 302? {tricky}
It depends on the requirements. A 301 may be cached by the browser, so later clicks never reach you. If the owners want click counts, answer 302 (or 307) so every click comes back.

### How do you count clicks without slowing the redirect? {scenario}
Do not write on the redirect path. Publish a small event to a queue and answer at once; workers add the events up in batches. The counts are seconds behind, which is fine for analytics.

### The cache cluster goes down. What happens? {scenario}
Every redirect becomes a database read at once, which the database may not survive. Run the cache replicated, size the database for a cold cache for a while, and add the cache back gradually.

### One link suddenly gets a third of all traffic. What breaks? {scenario}
The one cache server that holds that code. Copy very hot codes to every cache server, or cache them inside each app server for a few seconds, so the load spreads.

### Where is the single point of failure in a counter-based design? {tricky}
The counter itself, if every new link asks it for the next number. Hand each app server a range of numbers instead: the shared service is called once per range, and a server can keep working through its block while the service recovers.

### How do you start a system design round? {basic}
With questions, not boxes: what it must do, how many users and requests, how fast, how available, and what is out of scope. Then estimate, because the numbers decide what to draw.

> [!cheat]
> - Ask first, estimate second, draw third.
> - 1 million a day ≈ 12 a second; 100 million a day ≈ 1,157 a second.
> - Read-heavy: cache. Too big for one machine: shard. Must survive: replicas.
> - Stateless app servers scale out behind a load balancer.
> - Slow work goes on a queue, off the fast path.
> - Click counts: answer 302. Codes: a counter in base 62, handed out in ranges.
> - For every box, say what happens when it dies.

**Further reading:** RFC 9110, *HTTP Semantics*, section 15.4 (the redirect codes) · Google, *Site Reliability Engineering*, chapter "Load Balancing at the Frontend" · AWS, *Database Caching Strategies Using Redis* (cache-aside) · Jeff Dean and Peter Norvig, the "latency numbers every programmer should know" table · Wikipedia, "Birthday problem".
