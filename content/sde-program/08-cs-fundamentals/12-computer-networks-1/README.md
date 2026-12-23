# Computer Networks 1

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 95 of 182 · Day 98** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) (14 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Layer.** Each protocol answers a different delivery question.
> 2. **Port.** The transport endpoint includes a port number.
> 3. **Routing.** An IP destination guides the next hop.
> 4. **Watch for this.** A port alone is ambiguous. TCP and UDP have separate port spaces, and different local addresses can provide different endpoints.
> 5. **Try it.** Record both endpoint addresses and ports.

## Roadmap

A browser knows the name of a catalog service. Which part identifies the host, and which part identifies the receiving application?

> [!key] Each protocol answers a different delivery question. The transport endpoint includes a port number.

## Full lessons and diagrams

- [Protocols and Layers: Agreed Languages, and Why We Stack Them](../../../system-design/02-networking-from-zero/05-protocols-and-layers/README.md)
- [The OSI Model, Made Simple](../../../system-design/02-networking-from-zero/06-osi-model/README.md)
- [IP Addresses: The Street Address of Every Device](../../../system-design/02-networking-from-zero/03-ip-addresses/README.md)
- [Ports and Sockets: Which App Gets the Packet](../../../system-design/02-networking-from-zero/04-ports-and-sockets/README.md)
- [What Happens When You Type a URL](../../../system-design/02-networking-from-zero/07-what-happens-when-you-type-a-url/README.md)

## One request crosses several layers

A name can resolve to several addresses. An IP address guides forwarding across networks. A transport protocol and port identify an endpoint on the host. In a typical HTTPS connection over TCP, HTTP supplies the request, TLS protects application bytes, TCP delivers an ordered stream and IP moves packets. The link layer handles the next local hop.

### By hand

| Layer | Example | Question |
| --- | --- | --- |
| Application | GET /books | What resource? |
| Transport | TCP 51000 to 443 | Which connection? |
| Network | Destination IP | Which next hop? |
| Link | Local frame | Which neighbor? |

Can two browsers use the same server port at the same time?

<details><summary>Check your reasoning</summary>

Yes. Distinct client addresses or ports distinguish the connections. One listening socket can accept many connected sockets.

</details>

### How it works

Imagine a browser using local port 51000 to reach port 443. A router forwards based on the destination network. The receiving host separates connections using transport endpoints. Responses return toward the client’s port. The OSI model is a vocabulary for responsibilities. Protocol implementations need not put each responsibility in a different program.

### Run the example

Count distinct TCP flows ending at the same listener. Repeated packets from one flow do not add connections.

````carousel

```python
flows = [('A',51000,'S',443),('A',51001,'S',443),('A',51000,'S',443)]
print(len(set(flows)), 'flows')
print(len({(s,p) for _,_,s,p in flows}), 'listener')
```

```text
2 flows
1 listener
```

<!-- slide -->

```javascript
const flows = [['A',51000,'S',443],['A',51001,'S',443],['A',51000,'S',443]];
console.log(new Set(flows.map(f=>JSON.stringify(f))).size,'flows');
console.log(new Set(flows.map(f=>JSON.stringify(f.slice(2)))).size,'listener');
```

```text
2 flows
1 listener
```

````

> [!pitfall] A port alone is ambiguous. TCP and UDP have separate port spaces, and different local addresses can provide different endpoints.

## Practice

A second connection uses local port 51001. Why is it distinct?

<details><summary>Reveal the answer</summary>

One element of the TCP endpoint pair has changed. The same server can distinguish the two flows.

</details>

## Project

Trace a GET to a catalog. Write one observable result per layer. Repeat for a missing name and for an HTTP 404. Mark the last layer for which evidence exists.

## Interview questions

> [!interview] Why can a request still fail after name resolution succeeds?
> Resolution supplies an address. Routing, a listening endpoint, the connection, TLS and the application still have separate work to do.

## Quiz

Test yourself with [Protocols and Layers: Encapsulation & the TCP/IP Stack](/practice/quiz/networking-protocols-and-layers/).

## Cheat sheet

- **Layer** — Each protocol answers a different delivery question.
- **Port** — The transport endpoint includes a port number.
- **Routing** — An IP destination guides the next hop.
- **Review** — Record both endpoint addresses and ports.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 95 on the problem map](/practice/problem-map/#lecture-95)

## Further reading & sources

For the full explanation and references, see [Protocols and Layers: Agreed Languages, and Why We Stack Them](../../../system-design/02-networking-from-zero/05-protocols-and-layers/README.md).

## Next

Previous: [Operating Systems 4: Synchronization and Memory Management](../11-operating-systems-4-synchronization-and-memory-management/README.md) · Next: [Computer Networks 2](../13-computer-networks-2/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
