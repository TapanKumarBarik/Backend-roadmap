# CN: Protocols (HTTP, TCP, IP, DNS)

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 101 of 182 · Day 112** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 18, “Budget a cold request”.

> [!sixty]
> 1. **Resolution.** A cache hit skips a lookup.
> 2. **Setup.** A usable connection can skip new handshakes.
> 3. **First byte.** Server work and transit both contribute.
> 4. **Watch for this.** One round trip per stage is a stated model. A reused connection, different protocol or parallel work changes the accounting.
> 5. **Try it.** Write each timing assumption before adding delays.

## Roadmap

A new HTTPS connection takes longer than a second request to the same host. Where did the extra time go?

> [!key] A cache hit skips a lookup. A usable connection can skip new handshakes. Server work and transit both contribute.

## Full lessons and diagrams

- [What Happens When You Type a URL](../../../system-design/02-networking-from-zero/07-what-happens-when-you-type-a-url/README.md)
- [DNS Part 1 — The Phone Book of the Internet, One Lookup Step by Step](../../../system-design/02-networking-from-zero/15-dns-lookup-step-by-step/README.md)
- [TCP Part 2, the Three-Way Handshake](../../../system-design/02-networking-from-zero/09-tcp-three-way-handshake/README.md)
- [HTTP Part 1 — Requests, Responses and Methods](../../../system-design/02-networking-from-zero/18-http-requests-responses-and-methods/README.md)

## Budget a cold request

Follow one simplified HTTP/1.1 request. DNS resolves the name. IP delivers packets for a TCP connection. TLS prepares a protected session. An HTTP request travels to the server and response headers come back. Each step can fail or be reused independently.

![Milliseconds spent on DNS, connection setup and the request, in that order.](images/case.svg)

*Milliseconds spent on DNS, connection setup and the request, in that order.*

### By hand

| Scenario | DNS | Setup | Request plus work |
| --- | --- | --- | --- |
| Cold | 20 | 80 | 55 |
| Cached address | 0 | 80 | 55 |
| Open connection | 0 | 0 | 55 |

What are the three first-byte totals?

<details><summary>Check your reasoning</summary>

155 ms, 135 ms and 55 ms respectively. The difference between the last two rows is connection setup, even though both avoid a new lookup.

</details>

### How it works

Assume DNS takes 20 ms, a round trip takes 40 ms, TCP takes one round trip, a fresh TLS handshake takes one more and HTTP needs one round trip plus 15 ms of server work. Count time to first byte. Ignore overlap, redirects and transfer time.

### Run the example

Compare cold, cached-name and open-connection budgets at two round-trip times.

````carousel

```python
for rtt in (40,80):
    exchange = rtt + 15
    setup = 2*rtt
    print(20+setup+exchange,setup+exchange,exchange)
```

```text
155 135 55
275 255 95
```

<!-- slide -->

```javascript
for (const rtt of [40,80]) {
  const exchange = rtt+15;
  const setup = 2*rtt;
  console.log(20+setup+exchange,setup+exchange,exchange);
}
```

```text
155 135 55
275 255 95
```

````

> [!pitfall] One round trip per stage is a stated model. A reused connection, different protocol or parallel work changes the accounting.

## Practice

At 80 ms per round trip, what are the cold and reused totals?

<details><summary>Reveal the answer</summary>

Cold takes 20 + 160 + 80 + 15 = 275 ms. Reuse takes 80 + 15 = 95 ms.

</details>

## Project

Calculate the same budget for an 80 ms round trip. Identify which optimization saves the most time for repeated requests in this model.

## Interview questions

> [!interview] What if the response body is large?
> Add the transfer and processing time separately. First byte and complete response measure different events.

## Quiz

Test yourself with [What Happens When You Type a URL](/practice/quiz/networking-what-happens-when-you-type-a-url/).

## Cheat sheet

- **Resolution** — A cache hit skips a lookup.
- **Setup** — A usable connection can skip new handshakes.
- **First byte** — Server work and transit both contribute.
- **Review** — Write each timing assumption before adding delays.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 101 on the problem map](/practice/problem-map/#lecture-101)

## Further reading & sources

For the full explanation and references, see [What Happens When You Type a URL](../../../system-design/02-networking-from-zero/07-what-happens-when-you-type-a-url/README.md).

## Next

Previous: [CN: Network Topologies](../17-cn-network-topologies/README.md) · Next: [OS: Memory Management 2](../19-os-memory-management-2/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
