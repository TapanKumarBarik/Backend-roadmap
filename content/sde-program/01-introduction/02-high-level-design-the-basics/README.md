# High-Level Design: The Basics

<!-- hero: hld -->
**Track 01: Introduction · Lecture 2 of 182 · Day 2** · Prerequisites: [lecture 1](../01-dare-to-dream-how-this-program-works/README.md); no design experience needed

> [!sixty]
> 1. **HLD chooses the boxes and the arrows.** Which components a system has, how data flows between them and where it is stored, so that it meets its requirements at its scale.
> 2. **Follow one request.** The browser asks DNS, reaches a load balancer that picks an app server, and the app server checks the cache, falls back to the database, and keeps the answer for next time.
> 3. **Ask before you draw.** Requirements, then estimates, then the API and data, then the diagram, then one deep dive, then bottlenecks and failures. Say each step out loud.
> 4. **Estimate with round numbers.** 100 million new links a day is about 1,157 writes a second; 10 billion redirects a day is about 115,741 reads a second. That is a 100:1 read-heavy service, and about 91 TB after five years.
> 5. **Give reasons, not product names.** A 302 redirect, not a 301, because this service counts clicks and a 301 would let browsers skip it. "Use Redis" is not a design; "a cache here, because reads outnumber writes 100 to 1" is.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/01-introduction/02-high-level-design-the-basics.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

High-level design (HLD) is the "draw the system" part of engineering, and the system design round of an interview. The full treatment comes much later, in [track 11](../../11-high-level-design/README.md) (lectures 129 to 146). This lecture is the first look: the parts most systems are built from, how one request moves through them, what an interviewer listens for, and one complete walkthrough of a classic question, the URL shortener, which is also this lecture's practice problem.

After this lecture you will be able to:

- name the building blocks of a web system and say what each one is for
- follow a request from a browser to the database and back
- make a back-of-the-envelope estimate of traffic and storage
- walk through a first design of a URL shortener in the order an interviewer expects

> [!key] High-level design is choosing the boxes and the arrows: which components a system has, how data flows between them and where it is stored, so that the system meets its requirements at its scale. What happens inside one box (its classes and methods) is low-level design, the subject of [lecture 3](../03-low-level-design-the-basics/README.md).

## What HLD is, and what it is not

| | High-level design | Low-level design |
|---|---|---|
| The question | Which parts, and how do they talk? | What is inside one part? |
| You draw | Services, databases, caches, queues, arrows | Classes, interfaces, methods |
| You decide | Where data lives, how it is copied, what happens when a part fails | Who is responsible for what, how new rules are added |
| Driven by | Scale, speed, availability, cost | Clarity, correctness, ease of change |
| Interview round | System design | Object-oriented design, machine coding |

Both are about trade-offs. An HLD answer is never "use Kafka": it is "put a queue here, because the redirect must not wait for the analytics write, and we accept that the click counts are a few seconds behind".

## The building blocks

Most web systems are built from a handful of parts. Learn what each is for, and you can read almost any architecture diagram.

| Block | What it does | You add it when |
|---|---|---|
| **Client** | The browser or app that sends requests | Always: it is where requests come from |
| **DNS** | Turns a name (`sho.rt`) into an IP address | Always: users type names, not addresses |
| **Load balancer** | Spreads requests across many servers, and stops sending to one that fails its health check | One server is not enough, or must not be the only one |
| **Application server** | Runs your code: checks the request, reads and writes data, builds the response | Always |
| **Database** | Keeps data safely, on disk, and answers queries | You have data that must outlive a restart |
| **Cache** | Keeps hot data in memory, so most reads skip the database | Reads are many and repeat, and the database is the slow part |
| **Message queue** | Holds work to be done later, by another process | Something slow must not hold up the response |
| **CDN and object storage** | Serve and store large files (images, video) close to users | You serve files, not just small records |

### Follow one request

Here is a redirect on a URL shortener: a user opens `https://sho.rt/4c92`, and the system sends them to the long address behind it. First the request finds a server:

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as DNS
  participant L as Load balancer
  participant A as App server
  B->>D: where is sho.rt?
  D-->>B: the load balancer's IP address
  B->>L: GET /4c92
  L->>A: forward to a healthy server
```

Then the server finds the long address and answers (back through the load balancer, left out here):

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as App server
  participant C as Cache
  participant DB as Database
  A->>C: get 4c92
  C-->>A: miss
  A->>DB: look up code 4c92
  DB-->>A: the long URL
  A->>C: keep 4c92 for next time
  A-->>B: 302 Found, Location: the long URL
```

The second time anyone opens `4c92`, the cache answers and the database is not touched. That one fact is why caches exist: for a read-heavy system, most of the work never reaches the slowest part.

### Two ways to grow

- **Vertical scaling**: a bigger machine. Simple, but there is a largest machine, and it is still one machine: when it fails, everything fails.
- **Horizontal scaling**: more machines behind a load balancer. It has no ceiling of that kind and survives a machine failing, but only if any server can answer any request. That is why application servers are kept **stateless**: nothing about a user lives in one server's memory; it lives in the database or the cache, where every server can reach it.

> [!model] A stateless server is a cashier at a supermarket. Any open till can serve you, because what you are buying is in your basket, not in the cashier's head. Open more tills when the queue grows; close one and nothing is lost.

## What the interviewer is listening for

A system design round is a conversation with a direction, not a drawing contest. A strong candidate moves through these steps, says each one out loud, and checks in with the interviewer at each turn. The minutes are a suggestion for a 45-minute round:

| Step | What you do | About |
|---|---|---|
| 1. Requirements | What must it do (functional)? How big, how fast, how available (non-functional)? What is out of scope? | 5 min |
| 2. Estimate | Requests per second, read/write ratio, storage over the years: the numbers that decide the design | 5 min |
| 3. API and data | The main endpoints, and what is stored | 5 min |
| 4. High-level diagram | The boxes and arrows that meet the requirements | 10 min |
| 5. Deep dive | The hardest part, in detail: the interviewer often picks it | 15 min |
| 6. Wrap up | Bottlenecks, failures, what you would do next | 5 min |

> [!pitfall] Drawing boxes in the first minute. Without requirements you cannot know whether you need a cache, a queue or three regions, and the interviewer learns nothing about how you think. Ask first, write the answers down, then design.

> [!pitfall] Naming products instead of reasons. "Redis, Kafka, Cassandra" is not a design. "An in-memory cache in front of the database, because reads outnumber writes 100 to 1 and the same links are opened again and again" is.

The site's [interview framework track](../../../system-design/21-interview-framework/README.md) takes each of these steps in its own lesson.

## Walkthrough: a URL shortener

The question: *design a service like bit.ly. Given a long URL it returns a short one; opening the short one redirects to the long one.* The numbers below are the ones the site's [system design stress test](/practice/whiteboard/) uses for this problem.

### 1. Requirements

Functional:

- create a short link for a long URL, optionally with a custom alias and an expiry date
- redirect a short link to its long URL
- count clicks (for the link's owner)

Non-functional:

- 100 million new links a day, 10 billion redirects a day
- a redirect answers fast: 99% of them in under 50 ms
- no single point of failure: a dead server, cache or database does not take the service down
- a short link, once made, never points somewhere else

Out of scope for now: user accounts, link previews, spam filtering. Say so out loud; it keeps the hour for what matters.

### 2. Estimate

````carousel

```python
# Back-of-the-envelope numbers for a URL shortener: 100 million new links a day, 10 billion redirects a day.
SECONDS_PER_DAY = 24 * 60 * 60

new_links_per_day = 100_000_000
redirects_per_day = 10_000_000_000
peak_factor = 3          # assume the busiest hour runs at 3x the daily average
years = 5
bytes_per_link = 500     # the long URL (about 100 to 400 characters), the code, dates, the owner

writes_per_sec = new_links_per_day / SECONDS_PER_DAY
reads_per_sec = redirects_per_day / SECONDS_PER_DAY
links_total = new_links_per_day * 365 * years
storage_tb = links_total * bytes_per_link / 1e12

print(f"writes: {writes_per_sec:,.0f}/s on average, {writes_per_sec * peak_factor:,.0f}/s at peak")
print(f"reads:  {reads_per_sec:,.0f}/s on average, {reads_per_sec * peak_factor:,.0f}/s at peak")
print(f"read:write ratio {redirects_per_day // new_links_per_day}:1")
print(f"links after {years} years: {links_total:,}")
print(f"storage after {years} years: about {storage_tb:,.0f} TB")
```

```text
writes: 1,157/s on average, 3,472/s at peak
reads:  115,741/s on average, 347,222/s at peak
read:write ratio 100:1
links after 5 years: 182,500,000,000
storage after 5 years: about 91 TB
```

<!-- slide -->

```javascript
// Back-of-the-envelope numbers for a URL shortener: 100 million new links a day, 10 billion redirects a day.
const SECONDS_PER_DAY = 24 * 60 * 60;

const newLinksPerDay = 100_000_000;
const redirectsPerDay = 10_000_000_000;
const peakFactor = 3;     // assume the busiest hour runs at 3x the daily average
const years = 5;
const bytesPerLink = 500; // the long URL (about 100 to 400 characters), the code, dates, the owner

const writesPerSec = newLinksPerDay / SECONDS_PER_DAY;
const readsPerSec = redirectsPerDay / SECONDS_PER_DAY;
const linksTotal = newLinksPerDay * 365 * years;
const storageTb = (linksTotal * bytesPerLink) / 1e12;
const n = (x) => x.toLocaleString('en-US', { maximumFractionDigits: 0 }); // 1157.4 -> "1,157"

console.log(`writes: ${n(writesPerSec)}/s on average, ${n(writesPerSec * peakFactor)}/s at peak`);
console.log(`reads:  ${n(readsPerSec)}/s on average, ${n(readsPerSec * peakFactor)}/s at peak`);
console.log(`read:write ratio ${Math.floor(redirectsPerDay / newLinksPerDay)}:1`);
console.log(`links after ${years} years: ${n(linksTotal)}`);
console.log(`storage after ${years} years: about ${n(storageTb)} TB`);
```

```text
writes: 1,157/s on average, 3,472/s at peak
reads:  115,741/s on average, 347,222/s at peak
read:write ratio 100:1
links after 5 years: 182,500,000,000
storage after 5 years: about 91 TB
```

````

What the numbers tell you, which is the point of estimating:

- **Reads dominate, 100 to 1.** Optimise the redirect path; a cache will carry most of it.
- **Hundreds of thousands of reads a second at peak** is far more than one database server answers: the cache, and copies of the data, are not optional.
- **About 90 TB in five years** does not fit on one machine comfortably: plan to split the data across machines (sharding) by short code.
- **182 billion links** decides how long a code must be (next step).

The peak factor of 3 and the 500 bytes per link are assumptions. Say them out loud; the interviewer may give you better ones.

### 3. API and data

```text
POST /api/links        {"url": "https://example.com/...", "alias": "spring-sale", "expires": "2027-06-30"}
                       -> 201 Created  {"short": "https://sho.rt/spring-sale"}
GET  /{code}           -> 302 Found    Location: https://example.com/...
                       -> 404 Not Found when the code does not exist or has expired
```

One record per link, looked up by its code:

| Field | Example | Notes |
|---|---|---|
| `code` | `4c92` | The key: every redirect looks it up |
| `long_url` | `https://example.com/...` | |
| `created_at` | `2027-01-04T10:00:00Z` | |
| `expires_at` | `2027-06-30T00:00:00Z` or empty | |
| `owner_id` | `u_1842` | For click counts and deleting |

Every read is "find the record with this code": a key-value lookup, which almost any database does fast, and which splits cleanly across machines by `code`.

### 4. Short codes

How long must a code be? With the 62 characters `0-9`, `a-z` and `A-Z`, a code of length *n* has 62<sup>n</sup> possible values:

````carousel

```python
# Short codes: how many characters, and why random codes collide.
import math

ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"  # 62 digits
links_in_5_years = 100_000_000 * 365 * 5

for length in (6, 7, 8):
    space = 62 ** length
    years = space / (100_000_000 * 365)
    enough = "enough" if space > links_in_5_years else "runs out"
    print(f"{length} characters: {space:,} codes, {years:,.1f} years at 100M a day ({enough} for 5 years)")

# Random 7-character codes: after how many links is a repeat more likely than not? (the birthday problem)
space = 62 ** 7
half = math.sqrt(2 * space * math.log(2))
print(f"random 7-character codes: a repeat is more likely than not after {half:,.0f} links,")
print(f"which at 100M links a day is {half / (100_000_000 / 1440):.0f} minutes")
```

```text
6 characters: 56,800,235,584 codes, 1.6 years at 100M a day (runs out for 5 years)
7 characters: 3,521,614,606,208 codes, 96.5 years at 100M a day (enough for 5 years)
8 characters: 218,340,105,584,896 codes, 5,981.9 years at 100M a day (enough for 5 years)
random 7-character codes: a repeat is more likely than not after 2,209,524 links,
which at 100M links a day is 32 minutes
```

<!-- slide -->

```javascript
// Short codes: how many characters, and why random codes collide.
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; // 62 digits
const linksIn5Years = 100_000_000 * 365 * 5;
const fmt = (x, digits = 0) => x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

for (const length of [6, 7, 8]) {
  const space = ALPHABET.length ** length;
  const years = space / (100_000_000 * 365);
  const enough = space > linksIn5Years ? 'enough' : 'runs out';
  console.log(`${length} characters: ${fmt(space)} codes, ${fmt(years, 1)} years at 100M a day (${enough} for 5 years)`);
}

// Random 7-character codes: after how many links is a repeat more likely than not? (the birthday problem)
const space7 = ALPHABET.length ** 7;
const half = Math.sqrt(2 * space7 * Math.log(2));
console.log(`random 7-character codes: a repeat is more likely than not after ${fmt(half)} links,`);
console.log(`which at 100M links a day is ${Math.round(half / (100_000_000 / 1440))} minutes`);
```

```text
6 characters: 56,800,235,584 codes, 1.6 years at 100M a day (runs out for 5 years)
7 characters: 3,521,614,606,208 codes, 96.5 years at 100M a day (enough for 5 years)
8 characters: 218,340,105,584,896 codes, 5,981.9 years at 100M a day (enough for 5 years)
random 7-character codes: a repeat is more likely than not after 2,209,524 links,
which at 100M links a day is 32 minutes
```

````

Seven characters is enough for almost a century. But *how* you pick the code matters as much as its length:

- **Random code, or a hash of the URL cut to 7 characters.** Simple, but two links will get the same code much sooner than intuition says: by the birthday problem, a repeat is more likely than not after about 2.2 million links, which this service makes in about half an hour. Every new code must then be checked against the database and retried on a clash, and the checks get more frequent as the table fills.
- **A counter, written in base 62.** Give each new link the next number from a counter and write it with the 62 characters. Two links can never get the same code, and there is nothing to check. The catch: the counter must not be a single point of failure. The usual fix is to hand each application server a *range* of numbers (server 1 gets the next million, server 2 the million after) so that no request waits on the counter. A second catch: consecutive codes are guessable, which matters if links should be hard to enumerate.

````carousel

```python
# A counter gives every new link a unique number; base 62 writes that number with 0-9, a-z and A-Z.
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def encode(n):
    if n == 0:
        return ALPHABET[0]
    digits = []
    while n > 0:
        n, rest = divmod(n, 62)
        digits.append(ALPHABET[rest])
    return "".join(reversed(digits))


def decode(code):
    n = 0
    for ch in code:
        n = n * 62 + ALPHABET.index(ch)
    return n


for n in (0, 61, 62, 125, 1_000_000, 3_521_614_606_207):
    code = encode(n)
    assert decode(code) == n
    print(f"{n:>17,} -> {code}")
```

```text
                0 -> 0
               61 -> Z
               62 -> 10
              125 -> 21
        1,000,000 -> 4c92
3,521,614,606,207 -> ZZZZZZZ
```

<!-- slide -->

```javascript
// A counter gives every new link a unique number; base 62 writes that number with 0-9, a-z and A-Z.
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function encode(n) {
  if (n === 0) return ALPHABET[0];
  const digits = [];
  while (n > 0) {
    digits.push(ALPHABET[n % 62]);
    n = Math.floor(n / 62);
  }
  return digits.reverse().join('');
}

function decode(code) {
  let n = 0;
  for (const ch of code) n = n * 62 + ALPHABET.indexOf(ch);
  return n;
}

for (const n of [0, 61, 62, 125, 1_000_000, 3_521_614_606_207]) {
  const code = encode(n);
  if (decode(code) !== n) throw new Error(`${code} does not decode to ${n}`);
  console.log(`${n.toLocaleString('en-US').padStart(17)} -> ${code}`);
}
```

```text
                0 -> 0
               61 -> Z
               62 -> 10
              125 -> 21
        1,000,000 -> 4c92
3,521,614,606,207 -> ZZZZZZZ
```

````

The largest 7-character code, `ZZZZZZZ`, is the number 62<sup>7</sup> − 1: the same count the first program printed.

### 5. The redirect: 301 or 302?

Both send the browser to the `Location` address, but they mean different things ([RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#section-15.4.2)):

- **301 Moved Permanently** is "heuristically cacheable": a browser may remember it and go straight to the long URL next time, without asking you. Fewer requests reach your servers, but those clicks are invisible to you.
- **302 Found** says the target is temporary and the client "ought to continue to use the target URI for future requests". Every click comes back to you, so every click can be counted.

The requirements decide: this service counts clicks, so it answers **302** (or 307, its stricter sibling). A shortener that does not count clicks could use 301 and save the traffic. This is the kind of trade-off an interviewer wants to hear you weigh.

### 6. The high-level diagram

```mermaid
flowchart LR
  U["Users"] --> LB["Load balancer"]
  LB --> APP["App servers<br>stateless, many"]
  APP --> CACHE[("Cache<br>hot codes")]
  APP --> DB[("Database<br>sharded by code,<br>with replicas")]
  APP --> IDS["ID ranges<br>a block of numbers per server"]
  APP --> Q["Queue<br>click events"]
  Q --> AN["Analytics workers"]
  AN --> ADB[("Click counts")]
```

How it meets each requirement:

| Requirement | Where it is met |
|---|---|
| 115,741 reads a second | Most redirects are answered by the cache; the app servers scale out behind the load balancer |
| Under 50 ms | Cache in memory; the redirect never waits for the analytics write, which goes through the queue |
| No single point of failure | Many app servers, a replicated cache, a database with replicas, ID ranges instead of one shared counter |
| 90 TB over five years | The database is sharded by code, so each machine holds a slice |
| Unique, stable codes | A counter in base 62: two links never share a code, and a code is never reused |

### 7. The deep dive

An interviewer will usually push on one part. Be ready for these:

- **The cache.** What is cached (the code and its URL), how it fills (on a miss, from the database: "cache-aside"), when an entry leaves (a time limit, and least-recently-used eviction), and what happens when a link expires or is deleted (remove it from the cache too).
- **A hot link.** One link shared by a celebrity can take a large share of all traffic. The cache absorbs it; a copy of very hot keys on every cache node, or a short cache in the app servers themselves, takes the pressure off one cache node.
- **Click counting.** Writing a counter row on every redirect would put the slowest operation on the fastest path. Instead the app server drops a small event on a queue and answers at once; workers add the events up in batches. The counts are a few seconds behind, which is fine for this feature: say that you chose it.
- **Expiry.** Check `expires_at` on every redirect (cheap), and delete expired rows in a background job, not on the read path.

## Practice

### 1. A smaller service

Estimate for 1 million new links a day with a 100:1 read/write ratio and 500 bytes per link: writes and reads per second on average, and storage after five years.

<details>
<summary>Answer</summary>

Writes: 1,000,000 / 86,400 ≈ 12 a second. Reads: 100 times that, about 1,157 a second. Storage: 1,000,000 × 365 × 5 = 1.825 billion links, × 500 bytes ≈ 0.9 TB. One database server with a replica and a modest cache handles this: the design for 1 million a day and for 100 million a day is not the same design, which is why you estimate before you draw.

</details>

### 2. How long a code?

At 100 million links a day, which code length lasts ten years?

<details>
<summary>Answer</summary>

Ten years is 100,000,000 × 365 × 10 = 365 billion links. Six characters give 56.8 billion codes (not enough); seven give 3.52 trillion, which lasts about 96 years at this rate. Seven characters.

</details>

### 3. 301 or 302?

A marketing team wants a shortener for its campaigns and a dashboard of clicks per link. Which redirect do you answer with, and why?

<details>
<summary>Answer</summary>

302 (or 307). A 301 may be cached by the browser, and the clicks it answers from its cache never reach your servers, so the dashboard would undercount. With 302 every click comes back to you.

</details>

### 4. Find the single point of failure

A design has a load balancer, three app servers, one cache server and one database server. What fails if each part dies, and what do you change?

<details>
<summary>Answer</summary>

One app server dying is fine: the load balancer stops sending to it. The cache dying sends every read to the database at once, which may not survive it: run the cache as a replicated cluster. The database dying stops everything: add a replica that can take over. The load balancer itself is usually run as a redundant pair, so that it is not the single point either. And a shared counter for new codes would be one more: hand out ID ranges instead.

</details>

### 5. Your turn: Design tiny URL

This lecture's practice problem. Design it yourself before you read the rubric, then draw it in the [system design stress test](/practice/whiteboard/), which opens on this problem: it puts your drawing through seven situations, from a normal peak and a launch at three times the traffic to a dead cache, app server or database, and scores it out of 100.

<details>
<summary>What a strong answer covers</summary>

- Requirements asked and written down, with the numbers, before any box
- An estimate that leads to decisions: read-heavy, so a cache; too big for one machine, so sharding
- An API with a create and a redirect endpoint, and a record keyed by the code
- A way to make codes that cannot collide (a counter in base 62 with ID ranges), or a random one with a clear collision check
- 302 rather than 301, explained by the click counting
- A load balancer in front of stateless app servers, a cache before the database, a database with replicas
- Click counting through a queue, off the redirect path
- What happens when each part fails, said without being asked

</details>

> [!check]
> - I can name the building blocks and say when each one is needed
> - I can follow a request from DNS to the database and back
> - I can turn traffic numbers into requests per second and storage
> - I can explain why a counter beats a random code, and when 302 beats 301

## Project: a shortener in one file

Build the core of the service in Python or JavaScript, in memory, with no web framework:

1. A `Shortener` class with `shorten(url, alias=None, ttl=None)` and `resolve(code)`.
2. Codes from a counter, written in base 62 with the code above.
3. A custom alias must not clash with an existing code or alias.
4. An expired link resolves to nothing. Take the time from a function you pass in, so that tests can move the clock.
5. Count the clicks of each code in `resolve`.

Then compare yours with the practice problems below, which test exactly these behaviours.

## Interview questions

> [!interview] "Design a URL shortener."
> A strong answer moves through requirements, an estimate, the API, the data, a diagram and a deep dive, and says why at each step. The two choices interviewers listen for are how codes are made without collisions and which redirect status is returned, each tied back to a requirement.

> [!interview] "Why not just hash the long URL and keep the first seven characters?"
> Because codes from a hash collide far sooner than intuition suggests (the birthday problem: more likely than not after about 2.2 million links for seven characters), so every new link needs a check and a retry. A hash does make the same URL always get the same code, which can be a feature; say that, then choose.

> [!interview] "How do you count clicks without slowing down redirects?"
> Do not write on the redirect path. Put a small event on a queue and answer at once; workers aggregate the events in batches. The counts lag by seconds, which is acceptable for analytics, and the redirect stays fast.

## Quiz

1. A system is read-heavy, and the same few records are read again and again. Which block helps most?
   - A) A message queue
   - B) A cache
   - C) A second DNS provider
   - D) A bigger load balancer
2. Why are application servers kept stateless?
   - A) It makes them use less memory
   - B) Any server can then answer any request, so servers can be added or lost freely
   - C) Databases require it
   - D) It removes the need for a load balancer
3. 100 million new links a day is about how many writes a second on average?
   - A) 12
   - B) 116
   - C) 1,157
   - D) 115,741
4. With the characters 0-9, a-z and A-Z, how many 7-character codes are there?
   - A) 62 × 7
   - B) 7<sup>62</sup>
   - C) 62<sup>7</sup>, about 3.5 trillion
   - D) 36<sup>7</sup>
5. A shortener must count every click. Which redirect does it return?
   - A) 301, because it is permanent
   - B) 302, because the browser keeps coming back to it
   - C) 404
   - D) 200 with the page's HTML
6. Where should the click-count write go?
   - A) In the same database transaction as the redirect lookup
   - B) In the browser's local storage
   - C) On a queue, processed off the redirect path
   - D) Nowhere: click counts cannot be kept at this scale

<details>
<summary>Show Answer Key</summary>

1. **B**: a cache keeps the hot records in memory, so most reads never reach the database.
2. **B**: with no user state in a server, the load balancer can send any request anywhere, and a lost server loses nothing.
3. **C**: 100,000,000 / 86,400 ≈ 1,157.
4. **C**: 62 choices for each of 7 positions: 62<sup>7</sup> = 3,521,614,606,208.
5. **B**: a 301 may be cached by the browser, hiding later clicks; a 302 brings every click back.
6. **C**: a queue keeps the slow write off the fast path; the counts lag by seconds.

</details>

## Glossary

- **High-level design (HLD):** the components of a system, how data flows between them and where it is stored.
- **Load balancer:** spreads requests across servers and stops sending to one that fails its health check.
- **Stateless server:** a server that keeps nothing about a user between requests, so any server can answer any request.
- **Vertical scaling:** a bigger machine. **Horizontal scaling:** more machines.
- **Cache-aside:** the application reads the cache first, and on a miss reads the database and fills the cache.
- **Sharding:** splitting data across machines by a key, so that each holds a slice.
- **Replica:** a copy of a database that can serve reads and take over if the primary fails.
- **Base 62:** writing numbers with 62 digits (0-9, a-z, A-Z), the usual alphabet of short codes.
- **Birthday problem:** the surprise that random values repeat far sooner than the size of their space suggests: after about 1.18 × √N values for a space of N.
- **301 / 302:** the permanent redirect (may be cached by the browser) and the temporary one (the browser keeps asking you).
- **Single point of failure:** one part whose failure stops the whole system.

## Practice problems for this lecture

| Problem | Kind | Level | |
|---|---|---|---|
| Design tiny URL | Design | Medium | [Draw it in the stress test](/practice/whiteboard/) |

And three coding problems on the site that build pieces of it:

| Problem | Level | |
|---|---|---|
| Base62 URL Shortener: encode and decode the codes | Beginner | [Solve it now](/practice/code/base62-url-shortener/) |
| URL Shortener: a `Shortener` class with aliases, expiry and a clock | Intermediate | [Solve it now](/practice/code/lld-url-shortener/) |
| Snowflake ID Generator: unique IDs with no shared counter | Intermediate | [Solve it now](/practice/code/snowflake-id-generator/) |

## Go deeper on the site

- [What is system design](../../../system-design/01-core-fundamentals/01-what-is-system-design/README.md) and [client-server and multi-tier architecture](../../../system-design/01-core-fundamentals/02-client-server-and-multi-tier-architecture/README.md)
- [Back-of-the-envelope estimation](../../../system-design/05-estimation-and-numbers/01-back-of-the-envelope-estimation/README.md)
- [Load balancer fundamentals](../../../system-design/06-load-balancing/01-load-balancer-fundamentals/README.md) and [cache-aside](../../../system-design/07-caching/02-cache-aside/README.md)
- [The system design interview framework](../../../system-design/21-interview-framework/01-system-design-interview-framework/README.md)
- [URL shortener, the full design](../../../system-design/22-interview-design-problems/01-url-shortener/README.md)

## Further reading & sources

- [RFC 9110: HTTP Semantics, section 15.4](https://www.rfc-editor.org/rfc/rfc9110#section-15.4.2) - the standard's definitions of 301 (heuristically cacheable) and 302 (the client keeps using the original address).
- [301 Moved Permanently](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/301) and [302 Found](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/302) - MDN's reference pages for the two redirects, with how browsers treat them.
- [Load Balancing at the Frontend](https://sre.google/sre-book/load-balancing-frontend/) - Google's SRE book on how DNS and load balancers spread traffic across a fleet.
- [Database Caching Strategies Using Redis: caching patterns](https://docs.aws.amazon.com/whitepapers/latest/database-caching-strategies-using-redis/caching-patterns.html) - AWS's description of cache-aside and write-through.
- [Latency numbers every programmer should know](https://gist.github.com/jboner/2841832) - the widely shared table of memory, disk and network latencies behind "memory is fast, the network is slow".
- [Birthday problem](https://en.wikipedia.org/wiki/Birthday_problem) - the probability behind random codes colliding early.

## Next

Previous: [Dare to Dream: How This Program Works](../01-dare-to-dream-how-this-program-works/README.md) · Next: [Low-Level Design: The Basics](../03-low-level-design-the-basics/README.md) · Track overview: [Track: Introduction](../README.md)
