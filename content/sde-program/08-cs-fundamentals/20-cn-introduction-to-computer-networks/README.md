# CN: Introduction to Computer Networks

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 103 of 182 · Day 114** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 20, “Separate bandwidth from latency”.

> [!sixty]
> 1. **Rate.** Convert bytes into bits before dividing by bits per second.
> 2. **Delay.** Fixed transit time survives a bandwidth upgrade.
> 3. **Bottleneck.** Sustained throughput is limited by the slowest stage.
> 4. **Watch for this.** Megabytes and megabits differ by eight. Protocol overhead and retransmission can also make delivered application throughput lower than the line rate.
> 5. **Try it.** Distinguish time to first byte from transfer completion.

## Roadmap

A remote office doubles its link speed. A small request barely gets faster, yet a large export finishes much sooner. How can both observations be true?

> [!key] Convert bytes into bits before dividing by bits per second. Fixed transit time survives a bandwidth upgrade.

## Full lessons and diagrams

- [What Is a Network? Clients, Servers and the Conversation Between Them](../../../system-design/02-networking-from-zero/01-what-is-a-network/README.md)
- [Packets: Why Data Travels in Small Pieces](../../../system-design/02-networking-from-zero/02-packets/README.md)
- [IP Addresses: The Street Address of Every Device](../../../system-design/02-networking-from-zero/03-ip-addresses/README.md)
- [Routing and NAT — How Packets Find Their Way, and Why Your Phone Shares One Public Address](../../../system-design/02-networking-from-zero/14-routing-and-nat/README.md)

## Separate bandwidth from latency

Bandwidth limits how quickly bits enter a link. Propagation takes time even for a tiny message. Queueing adds a variable delay. Switching, routing and endpoint work add more. The path’s slowest sustained link limits steady-state throughput in a simple pipeline.

### By hand

| Payload | Line rate | Serialization | Total |
| --- | --- | --- | --- |
| 1 MB | 20 Mb/s | 400 ms | 430 ms |
| 1 MB | 40 Mb/s | 200 ms | 230 ms |
| 1 KB | 20 Mb/s | 0.4 ms | 30.4 ms |
| 1 KB | 40 Mb/s | 0.2 ms | 30.2 ms |

Why does the small request save only 0.2 ms?

<details><summary>Check your reasoning</summary>

The fixed 30 ms remains, while serialization falls from 0.4 to 0.2 ms. The larger transfer spends far more of its original time serializing.

</details>

### How it works

Convert bytes to bits before dividing by the line rate. For decimal units, one million bytes is eight million bits. At 20 million bits per second it takes 400 ms to serialize. Add 30 ms of fixed delay once under this one-transfer model.

### Run the example

Convert decimal bytes to bits and report total milliseconds with a 30 ms fixed delay.

````carousel

```python
for size in (1000000,1000):
    for rate in (20,40):
        ms = 30 + size*8/(rate*1000)
        print(f'{ms:.1f}')
```

```text
430.0
230.0
30.4
30.2
```

<!-- slide -->

```javascript
for (const size of [1000000,1000]) {
  for (const rate of [20,40]) {
    const ms = 30+size*8/(rate*1000);
    console.log(ms.toFixed(1));
  }
}
```

```text
430.0
230.0
30.4
30.2
```

````

> [!pitfall] Megabytes and megabits differ by eight. Protocol overhead and retransmission can also make delivered application throughput lower than the line rate.

## Practice

How long to serialize four decimal MB at 10 Mb/s?

<details><summary>Reveal the answer</summary>

32 million bits divided by ten million bits per second is 3.2 seconds before other delays.

</details>

## Project

Compare a 4 MB export and a 500-byte lookup. Calculate their serialization times on 10 and 100 Mb/s links. State which measurements you would collect before approving an upgrade.

## Interview questions

> [!interview] Does a link upgrade help a 10 Mb/s bottleneck elsewhere?
> Increasing a faster link alone leaves the 10 Mb/s bottleneck in place.

## Quiz

Test yourself with [Packets: Why Data Travels in Small Pieces & MTU](/practice/quiz/networking-packets-and-mtu/).

## Cheat sheet

- **Rate** — Convert bytes into bits before dividing by bits per second.
- **Delay** — Fixed transit time survives a bandwidth upgrade.
- **Bottleneck** — Sustained throughput is limited by the slowest stage.
- **Review** — Distinguish time to first byte from transfer completion.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 103 on the problem map](/practice/problem-map/#lecture-103)

## Further reading & sources

For the full explanation and references, see [What Is a Network? Clients, Servers and the Conversation Between Them](../../../system-design/02-networking-from-zero/01-what-is-a-network/README.md).

## Next

Previous: [OS: Memory Management 2](../19-os-memory-management-2/README.md) · Next: [CN: Application Layer Architecture and HTTP](../21-cn-application-layer-architecture-and-http/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
