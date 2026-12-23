# CN: TCP, UDP, IP and DNS

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 106 of 182 · Day 117** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 23, “Choose transport after naming the data”.

> [!sixty]
> 1. **Datagram.** A UDP message has boundaries.
> 2. **Stream.** TCP delivers ordered bytes.
> 3. **Sequence.** A snapshot ID distinguishes late and duplicate arrivals.
> 4. **Watch for this.** Using UDP does not give an application a free pass on pacing or congestion. A sequence ID detects a gap but cannot reconstruct missing information.
> 5. **Try it.** Decide whether old data is replaceable.

## Roadmap

An app makes a directory lookup, then sends short live position updates and downloads a complete history. Do all three jobs need identical delivery behavior?

> [!key] A UDP message has boundaries. TCP delivers ordered bytes. A snapshot ID distinguishes late and duplicate arrivals.

## Full lessons and diagrams

- [UDP vs TCP — When Speed Beats Reliability](../../../system-design/02-networking-from-zero/12-udp-vs-tcp/README.md)
- [IP Addresses: The Street Address of Every Device](../../../system-design/02-networking-from-zero/03-ip-addresses/README.md)
- [DNS Part 1 — The Phone Book of the Internet, One Lookup Step by Step](../../../system-design/02-networking-from-zero/15-dns-lookup-step-by-step/README.md)
- [DNS Part 2, Records, TTL and Safe Migrations](../../../system-design/02-networking-from-zero/16-dns-records-ttl-and-migrations/README.md)

## Choose transport after naming the data

DNS maps names to records. IP forwards packets toward addresses. TCP and UDP supply transport endpoints and ports. TCP offers a reliable ordered byte stream while the connection works. UDP carries datagrams that can be lost, duplicated or reordered. A protocol above UDP can add its own recovery.

### By hand

| Arrival | Newest stored | Decision |
| --- | --- | --- |
| 1 | 1 | Initialize |
| 3 | 3 | Advance |
| 2 | 3 | Ignore stale snapshot |
| 3 | 3 | Ignore duplicate |

Does a successful DNS lookup guarantee the TCP port is open?

<details><summary>Check your reasoning</summary>

No. A record supplies addressing information. Transport connection establishment is a separate event. DNS itself can use multiple transports, including UDP and TCP.

</details>

### How it works

A client sends position samples 1, 2 and 3. The receiver gets 1, then 3, then a late 2. If these are independent snapshots, keeping the largest sequence number preserves the newest state. If they are deltas, discarding 2 can corrupt the result. A complete file needs missing bytes recovered.

### Run the example

Keep the most recent complete snapshot. Each accepted ID must exceed the last one.

````carousel

```python
latest = 0
for number in [1,3,2,3]:
    if number > latest:
        latest = number
        print('accept', number)
    else:
        print('skip',number)
```

```text
accept 1
accept 3
skip 2
skip 3
```

<!-- slide -->

```javascript
let latest = 0;
for (const number of [1,3,2,3]) {
  if (number>latest) {
    latest=number;
    console.log('accept',number);
  } else console.log('skip',number);
}
```

```text
accept 1
accept 3
skip 2
skip 3
```

````

> [!pitfall] Using UDP does not give an application a free pass on pacing or congestion. A sequence ID detects a gap but cannot reconstruct missing information.

## Practice

A client receives snapshots 7, 9 and 8. Which should be displayed last?

<details><summary>Reveal the answer</summary>

Nine if each snapshot fully replaces its predecessor. A gap in a delta stream needs a different recovery rule.

</details>

## Project

Write an acceptance rule for live snapshots and a separate rule for a complete log. Feed each the sequence 1, 3, 2, 3. Account for duplicates and late packets.

## Interview questions

> [!interview] What changes if the samples are movement deltas?
> Apply them in order with recovery or request a fresh full state. Keeping only the newest delta loses earlier movement.

## Quiz

Test yourself with [UDP vs TCP: When Speed Beats Reliability](/practice/quiz/networking-udp-vs-tcp/).

## Cheat sheet

- **Datagram** — A UDP message has boundaries.
- **Stream** — TCP delivers ordered bytes.
- **Sequence** — A snapshot ID distinguishes late and duplicate arrivals.
- **Review** — Decide whether old data is replaceable.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 106 on the problem map](/practice/problem-map/#lecture-106)

## Further reading & sources

For the full explanation and references, see [UDP vs TCP — When Speed Beats Reliability](../../../system-design/02-networking-from-zero/12-udp-vs-tcp/README.md).

## Next

Previous: [CN: HTTP and TCP](../22-cn-http-and-tcp/README.md) · Next: [CN: Sockets and Socket Programming](../24-cn-sockets-and-socket-programming/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
