# Computer Networks 4: Socket Programming

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 98 of 182 · Day 101** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 15, “A listener accepts a new connection”.

> [!sixty]
> 1. **Listener.** Accept returns a separate connected socket.
> 2. **Framing.** Define where one message ends.
> 3. **Readiness.** A socket may need more time before it can progress.
> 4. **Watch for this.** Treating would-block as a disconnect drops healthy clients. Repeatedly retrying without waiting can waste a CPU core.
> 5. **Try it.** Keep unfinished bytes per connection.

## Roadmap

A local echo service accepts a connection. A second client arrives while the first is still sending. Which socket should the server read from?

> [!key] Accept returns a separate connected socket. Define where one message ends. A socket may need more time before it can progress.

## Full lessons and diagrams

- [Ports and Sockets: Which App Gets the Packet](../../../system-design/02-networking-from-zero/04-ports-and-sockets/README.md)
- [I/O Models: Blocking, Nonblocking and Async](../../../cs-core/05-files-disks-and-io/04-i-o-models-blocking-non-blocking-and-async/README.md)
- [TCP Part 4, Closing, RST, TIME_WAIT and Running Out of Ports](../../../system-design/02-networking-from-zero/11-tcp-closing-time-wait-and-ports/README.md)
- [CN: Sockets and Socket Programming](../../../sde-program/08-cs-fundamentals/24-cn-sockets-and-socket-programming/README.md)

## A listener accepts a new connection

A TCP server creates a socket, binds a local address and port, listens, then accepts. Accept returns a new connected socket. The listener remains available for future accepts. A client connects, writes a framed request and reads a framed reply. Both peers need a rule for when a message ends.

### By hand

| Handle | Role | Next operation |
| --- | --- | --- |
| L | Listening endpoint | Accept another peer |
| A | First connection | Read request bytes |
| B | Second connection | Read independently |

If the first read yields HE and the second yields LLO plus a newline, how many messages arrived?

<details><summary>Check your reasoning</summary>

One newline-delimited message. The receiver must retain HE until the delimiter arrives. TCP does not preserve the sender’s write boundaries.

</details>

### How it works

A blocking read can wait for input. A non-blocking read may report that it would block. Readiness lets an event loop decide when to retry. A positive-length receive returning zero bytes on a TCP stream indicates end of input. Partial reads are normal. Track buffered bytes per client.

[Download the Python socket lab](/downloads/cs-fundamentals/echo_lab.py). Run `python echo_lab.py` locally. It starts a temporary loopback server, sends split commands from a client, checks both replies and closes the sockets. The in-page example uses chunks in memory.

### Run the example

Emulate a listener handing two streams to separate parsers. The chunks contain ASCII only.

````carousel

```python
buffers = {}
for peer,chunk in [('A','HE'),('B','OK\n'),('A','LLO\n')]:
    parts = (buffers.get(peer,'')+chunk).split('\n')
    buffers[peer] = parts.pop()
    for line in parts:
        print(peer,line)
```

```text
B OK
A HELLO
```

<!-- slide -->

```javascript
const buffers = new Map();
for (const [peer,chunk] of [['A','HE'],['B','OK\n'],['A','LLO\n']]) {
  const parts = ((buffers.get(peer) || '')+chunk).split('\n');
  buffers.set(peer,parts.pop());
  for (const line of parts) console.log(peer,line);
}
```

```text
B OK
A HELLO
```

````

> [!pitfall] Treating would-block as a disconnect drops healthy clients. Repeatedly retrying without waiting can waste a CPU core.

## Practice

A writes HE, B writes OK plus newline, then A writes LLO plus newline. Which response is ready first?

<details><summary>Reveal the answer</summary>

B has the first complete line. A still needs its suffix. Independent buffers produce OK and HELLO in that order.

</details>

## Project

Write a two-column client and server trace. Show connect, accept, one partial read, a complete line, a reply and end of input. In lecture 24 turn the trace into a bounded server.

## Interview questions

> [!interview] What changes for UDP?
> A datagram receiver can receive individual messages with sender addresses without accepting a separate TCP stream per peer.

## Quiz

Test yourself with [Ports and Sockets: 4-Tuples, Ephemeral Ports & Exhaustion](/practice/quiz/networking-ports-and-sockets/).

## Cheat sheet

- **Listener** — Accept returns a separate connected socket.
- **Framing** — Define where one message ends.
- **Readiness** — A socket may need more time before it can progress.
- **Review** — Keep unfinished bytes per connection.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 98 on the problem map](/practice/problem-map/#lecture-98)

## Further reading & sources

For the full explanation and references, see [Ports and Sockets: Which App Gets the Packet](../../../system-design/02-networking-from-zero/04-ports-and-sockets/README.md).

## Next

Previous: [Computer Networks 3](../14-computer-networks-3/README.md) · Next: [OS: Memory and Disk Management](../16-os-memory-and-disk-management/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
