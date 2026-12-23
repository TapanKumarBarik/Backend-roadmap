# CN: Sockets and Socket Programming

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 107 of 182 · Day 118** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 24, “Build a bounded line server”.

> [!sixty]
> 1. **Buffer.** Keep incomplete frames between reads.
> 2. **Limit.** Reject a frame before it grows beyond the cap.
> 3. **Backpressure.** Slow readers can cause pending output to grow.
> 4. **Watch for this.** One global buffer can splice two clients’ requests together. Give each accepted connection independent parser and output state.
> 5. **Try it.** Advance the write offset only by accepted bytes.

## Roadmap

A client sends two commands over one TCP connection. The first read ends halfway through a command. The next read contains its remainder and another complete line. How many replies should the server produce?

> [!key] Keep incomplete frames between reads. Reject a frame before it grows beyond the cap.

## Full lessons and diagrams

- [Ports and Sockets: Which App Gets the Packet](../../../system-design/02-networking-from-zero/04-ports-and-sockets/README.md)
- [HTTP Streaming, Chunked Transfer and Backpressure](../../../system-design/02-networking-from-zero/26-http-streaming-and-backpressure/README.md)
- [I/O Models: Blocking, Nonblocking and Async](../../../cs-core/05-files-disks-and-io/04-i-o-models-blocking-non-blocking-and-async/README.md)
- [Computer Networks 4: Socket Programming](../../../sde-program/08-cs-fundamentals/15-computer-networks-4-socket-programming/README.md)

## Build a bounded line server

Maintain a separate byte buffer for each connection. Append each chunk and extract complete newline-delimited frames. Keep the unfinished suffix. Decode complete frames so a split multibyte character does not cause a premature decoding failure. Validate frame length before accepting it.

![Three reads deliver two lines. Each return symbol represents one newline.](images/case.svg)

*Three reads deliver two lines. Each return symbol represents one newline.*

### By hand

| Incoming chunk | Complete commands | Carry |
| --- | --- | --- |
| PI | None | PI |
| NG then LF then E | PING | E |
| CHO then LF | ECHO | Empty |

What should a single read containing PING, newline, ECHO, newline produce?

<details><summary>Check your reasoning</summary>

Two commands. Keep extracting complete lines until no delimiter remains. Return exactly one reply for each accepted command.

</details>

### How it works

A server also needs bounded output queues. A slow peer can accept only part of a reply. Retain unsent bytes, stop reading when pending output is too large and resume on progress. Set limits on frame size, idle time and queued work. At EOF apply the protocol’s rule for an incomplete frame.

[Download the Python socket lab](/downloads/cs-fundamentals/echo_lab.py). Run `python echo_lab.py` locally. It starts a temporary loopback server, sends split commands from a client, checks both replies and closes the sockets. The in-page example uses chunks in memory.

### Run the example

Feed an ASCII line parser one character at a time. A ninth byte before the delimiter raises an error.

````carousel

```python
def lines(chunks, limit=8):
    buf = ''
    for chunk in chunks:
        for ch in chunk:
            if ch == '\n':
                yield buf
                buf = ''
            elif len(buf) == limit:
                raise ValueError('line too long')
            else:
                buf += ch
    if buf:
        raise ValueError('unfinished line')

for line in lines(['PI','NG\nE','CHO\n']):
    print(line)
```

```text
PING
ECHO
```

<!-- slide -->

```javascript
function* lines(chunks, limit=8) {
  let buf='';
  for (const chunk of chunks) {
    for (const ch of chunk) {
      if (ch==='\n') {
        yield buf;
        buf='';
      } else if (buf.length===limit) throw Error('line too long');
      else buf+=ch;
    }
  }
  if (buf) throw Error('unfinished line');
}
for (const line of lines(['PI','NG\nE','CHO\n'])) console.log(line);
```

```text
PING
ECHO
```

````

> [!pitfall] One global buffer can splice two clients’ requests together. Give each accepted connection independent parser and output state.

## Practice

Eight bytes arrive and the next byte is a delimiter. Is the line valid with a limit of eight payload bytes?

<details><summary>Reveal the answer</summary>

Yes. The delimiter terminates the line without extending the payload. A ninth payload byte must fail.

</details>

## Project

Implement a local line echo service. Test one command split three ways, two commands together, an overlong unterminated line and a peer that closes early. Verify the healthy client still receives complete replies.

## Interview questions

> [!interview] If a write accepts 3 bytes of a 10-byte reply, what remains?
> Seven bytes. Resume at offset three when writable. Resending the first three bytes duplicates a prefix.

## Quiz

Test yourself with [Ports and Sockets: 4-Tuples, Ephemeral Ports & Exhaustion](/practice/quiz/networking-ports-and-sockets/).

## Cheat sheet

- **Buffer** — Keep incomplete frames between reads.
- **Limit** — Reject a frame before it grows beyond the cap.
- **Backpressure** — Slow readers can cause pending output to grow.
- **Review** — Advance the write offset only by accepted bytes.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 107 on the problem map](/practice/problem-map/#lecture-107)

## Further reading & sources

For the full explanation and references, see [Ports and Sockets: Which App Gets the Packet](../../../system-design/02-networking-from-zero/04-ports-and-sockets/README.md).

## Next

Previous: [CN: TCP, UDP, IP and DNS](../23-cn-tcp-udp-ip-and-dns/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
