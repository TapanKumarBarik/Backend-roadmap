# CN: HTTP and TCP

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 105 of 182 · Day 116** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 22, “Pay setup once”.

> [!sixty]
> 1. **Persistence.** Reuse an eligible connection across requests.
> 2. **Framing.** Consume the response before reuse in a sequential exchange.
> 3. **Setup.** Each new connection adds work.
> 4. **Watch for this.** HTTP/2 multiplexes streams on a connection, while TCP still delivers ordered bytes. HTTP/3 runs over QUIC. The plain sequential model only fits the assumptions above.
> 5. **Try it.** Allow the peer to close an idle connection.

## Roadmap

A client fetches three small resources from the same server. Opening three fresh connections costs extra time even when the server responds immediately. Where is the saving?

> [!key] Reuse an eligible connection across requests. Consume the response before reuse in a sequential exchange.

## Full lessons and diagrams

- [Connection Pooling and Keep-Alive](../../../system-design/02-networking-from-zero/29-connection-pooling-and-keep-alive/README.md)
- [HTTP/1.1 vs HTTP/2 vs HTTP/3 and Head-of-Line Blocking](../../../system-design/02-networking-from-zero/23-http-1-1-vs-http-2-vs-http-3/README.md)
- [TCP Part 4, Closing, RST, TIME_WAIT and Running Out of Ports](../../../system-design/02-networking-from-zero/11-tcp-closing-time-wait-and-ports/README.md)

## Pay setup once

HTTP/1.1 permits persistent connections. A client must delimit and consume the prior response correctly before using that connection for the next exchange. TCP supplies ordered bytes. HTTP supplies message framing. A peer can close an idle connection, so reuse is conditional.

### By hand

| Request | Fresh connection | Reused connection |
| --- | --- | --- |
| First | 100 ms | 100 ms |
| Second | 100 ms | 50 ms |
| Third | 100 ms | 50 ms |

What is the total saving?

<details><summary>Check your reasoning</summary>

300 ms falls to 200 ms. Two setup round trips disappear. The three request-response round trips remain.

</details>

### How it works

Assume sequential HTTP requests over plain TCP, an already resolved address, one round trip for each fresh connection and one per response. At 50 ms per round trip three separate exchanges cost six round trips. One shared connection costs four. Ignore server time, parallelism and transfer size.

### Run the example

Count setup round trips for ten requests with one, three or ten requests per connection.

````carousel

```python
from math import ceil
for limit in [1,3,10]:
    connections = ceil(10/limit)
    print(connections, (10+connections)*50)
```

```text
10 1000
4 700
1 550
```

<!-- slide -->

```javascript
for (const limit of [1,3,10]) {
  const connections = Math.ceil(10/limit);
  console.log(connections,(10+connections)*50);
}
```

```text
10 1000
4 700
1 550
```

````

> [!pitfall] HTTP/2 multiplexes streams on a connection, while TCP still delivers ordered bytes. HTTP/3 runs over QUIC. The plain sequential model only fits the assumptions above.

## Practice

Ten requests with at most three per connection require how many setups?

<details><summary>Reveal the answer</summary>

Four, for batches of three, three, three and one. The modeled total is 14 × 50 = 700 ms.

</details>

## Project

Extend the budget to ten requests. Compare fresh connections, one persistent connection and a server that closes after every third response.

## Interview questions

> [!interview] What happens if the peer closes after the second response?
> A third request needs another connection. In this model that adds 50 ms. Decide whether a partially sent request is safe to retry.

## Quiz

Test yourself with [Connection Pooling and Keep-Alive](/practice/quiz/networking-connection-pooling-and-keep-alive/).

## Cheat sheet

- **Persistence** — Reuse an eligible connection across requests.
- **Framing** — Consume the response before reuse in a sequential exchange.
- **Setup** — Each new connection adds work.
- **Review** — Allow the peer to close an idle connection.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 105 on the problem map](/practice/problem-map/#lecture-105)

## Further reading & sources

For the full explanation and references, see [Connection Pooling and Keep-Alive](../../../system-design/02-networking-from-zero/29-connection-pooling-and-keep-alive/README.md).

## Next

Previous: [CN: Application Layer Architecture and HTTP](../21-cn-application-layer-architecture-and-http/README.md) · Next: [CN: TCP, UDP, IP and DNS](../23-cn-tcp-udp-ip-and-dns/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
