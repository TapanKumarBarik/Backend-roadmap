# CN: Network Topologies

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 100 of 182 · Day 111** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 17, “Which link failure matters?”.

> [!sixty]
> 1. **Topology.** Wiring determines which physical paths exist.
> 2. **Star.** A central failure can affect every edge device.
> 3. **Mesh.** Each new peer connects to all existing peers.
> 4. **Watch for this.** A connected physical drawing does not guarantee that a protocol can reroute. State whether paths are directed and whether a backup path is usable.
> 5. **Try it.** Test node failures separately from link failures.

## Roadmap

A four-device studio loses one cable. In one layout a single workstation goes offline. In another layout the whole group loses its shared path. How does the wiring change the failure?

> [!key] Wiring determines which physical paths exist. A central failure can affect every edge device.

## Full lessons and diagrams

- [What Is a Network? Clients, Servers and the Conversation Between Them](../../../system-design/02-networking-from-zero/01-what-is-a-network/README.md)
- [Routing and NAT — How Packets Find Their Way, and Why Your Phone Shares One Public Address](../../../system-design/02-networking-from-zero/14-routing-and-nat/README.md)
- [Packets: Why Data Travels in Small Pieces](../../../system-design/02-networking-from-zero/02-packets/README.md)

## Which link failure matters?

A bus uses a shared backbone. A star gives each endpoint a link to a central device. A ring joins each participant to two neighbors. A full mesh connects every pair. Physical wiring and the logical forwarding path can differ. A redundant link only helps when the forwarding design can use it.

![Four endpoints in each layout. The star has an additional central switch.](images/case.svg)

*Four endpoints in each layout. The star has an additional central switch.*

### By hand

| Layout | Four endpoints | Failure to reason about |
| --- | --- | --- |
| Bus | Shared medium | Broken backbone |
| Star | 4 access links | Central switch loss |
| Ring | 4 links | Break in the loop |
| Full mesh | 6 links | One direct link lost |

How many new direct links does a fifth mesh device need?

<details><summary>Check your reasoning</summary>

Four, one to each existing peer. The total increases from six to ten. Adding a fifth endpoint to a star needs one more access link.

</details>

### How it works

A switch forwards local frames within a LAN. A router forwards packets between IP networks. A WAN can link distant LANs. For a full undirected mesh of n devices each has n−1 neighbors. Dividing the endpoint count by two gives n(n−1)/2 links. A star needs n links when n counts the outer devices and the center is extra.

### Run the example

Enumerate all distinct pairs. A mesh has one cable for each pair.

````carousel

```python
from itertools import combinations
for size in (4,5):
    links = list(combinations(range(size),2))
    print(size, len(links))
```

```text
4 6
5 10
```

<!-- slide -->

```javascript
for (const size of [4,5]) {
  const links = [];
  for (let a=0; a<size; a++) {
    for (let b=a+1; b<size; b++) links.push([a,b]);
  }
  console.log(size,links.length);
}
```

```text
4 6
5 10
```

````

> [!pitfall] A connected physical drawing does not guarantee that a protocol can reroute. State whether paths are directed and whether a backup path is usable.

## Practice

How many links join six devices in a full mesh?

<details><summary>Reveal the answer</summary>

Each vertex contributes five endpoints. Divide 30 endpoints by two for 15 links.

</details>

## Project

Draw the four layouts. Remove an access cable, then remove a central device. Count which endpoints remain mutually reachable under explicit forwarding assumptions.

## Interview questions

> [!interview] Can two machines on one switch still need a router to communicate?
> Yes. They may belong to separate IP networks or VLANs. Physical co-location alone does not put them in one broadcast domain.

## Quiz

Test yourself with [What Is a Network? Clients, Servers & Conversations](/practice/quiz/networking-what-is-a-network/).

## Cheat sheet

- **Topology** — Wiring determines which physical paths exist.
- **Star** — A central failure can affect every edge device.
- **Mesh** — Each new peer connects to all existing peers.
- **Review** — Test node failures separately from link failures.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 100 on the problem map](/practice/problem-map/#lecture-100)

## Further reading & sources

For the full explanation and references, see [What Is a Network? Clients, Servers and the Conversation Between Them](../../../system-design/02-networking-from-zero/01-what-is-a-network/README.md).

## Next

Previous: [OS: Memory and Disk Management](../16-os-memory-and-disk-management/README.md) · Next: [CN: Protocols (HTTP, TCP, IP, DNS)](../18-cn-protocols/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
