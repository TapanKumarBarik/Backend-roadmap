# Computer networks workbook
*CS Fundamentals · From one request to a working socket server*

> [!oneline] Trace each request through naming, transport and application behavior. Distinguish a packet, a byte stream and a complete command before reasoning about failures.

## How to use the cases

Each case starts with a decision. Predict the result before reading the table. After the worked answer, change one assumption and check the result again. The final design lab combines the decisions in a single system.

## Case 12 · One request crosses several layers

A browser knows the name of a catalog service. Which part identifies the host, and which part identifies the receiving application?

A name can resolve to several addresses. An IP address guides forwarding across networks. A transport protocol and port identify an endpoint on the host. In a typical HTTPS connection over TCP, HTTP supplies the request, TLS protects application bytes, TCP delivers an ordered stream and IP moves packets. The link layer handles the next local hop.

```mermaid
flowchart LR
  A["HTTP"]:::blue --> B["TCP"]:::green
  B --> C["IP"]:::blue
```
Figure: Record both endpoint addresses and ports.

| Layer | Example | Question |
| --- | --- | --- |
| Application | GET /books | What resource? |
| Transport | TCP 51000 to 443 | Which connection? |
| Network | Destination IP | Which next hop? |
| Link | Local frame | Which neighbor? |

Imagine a browser using local port 51000 to reach port 443. A router forwards based on the destination network. The receiving host separates connections using transport endpoints. Responses return toward the client’s port. The OSI model is a vocabulary for responsibilities. Protocol implementations need not put each responsibility in a different program.

> [!worked] Can two browsers use the same server port at the same time?
> Yes. Distinct client addresses or ports distinguish the connections. One listening socket can accept many connected sockets.

### Change one detail

A second connection uses local port 51001. Why is it distinct?

One element of the TCP endpoint pair has changed. The same server can distinguish the two flows.

> [!mistakes] Check the assumption
> A port alone is ambiguous. TCP and UDP have separate port spaces, and different local addresses can provide different endpoints.

### On paper

Trace a GET to a catalog. Write one observable result per layer. Repeat for a missing name and for an HTTP 404. Mark the last layer for which evidence exists.

## Case 13 · A sender has two limits

A file sender has data ready and a fast CPU, yet pauses after sending a small burst. Is the receiver slow or is the path congested?

TCP establishes state with SYN, SYN plus ACK, then ACK. It presents an ordered byte stream. UDP preserves datagram boundaries but leaves recovery and ordering to the application when needed. A TCP acknowledgment names the next expected byte in a contiguous prefix.

```mermaid
flowchart LR
  A["Handshake"]:::blue --> B["Window"]:::green
  B --> C["ACK"]:::blue
```
Figure: Subtract outstanding data from the smaller window.

| Receiver | Congestion | Outstanding | New bytes |
| --- | --- | --- | --- |
| 12000 | 8000 | 3000 | 5000 |
| 4000 | 8000 | 3000 | 1000 |
| 12000 | 2000 | 3000 | 0 |

Flow control protects the receiver through its advertised window. Congestion control limits outstanding data to protect the path. In a simplified byte budget with no other constraints, take the smaller window, subtract outstanding bytes and clamp at zero.

> [!worked] Why can the third row have more bytes outstanding than the new limit?
> The limit can shrink after those bytes were sent. Wait for progress before sending additional data under this model.

### Change one detail

If the first 500 bytes start at sequence 1000, what next byte is expected after all arrive in order?

1500. The data covers 1000 through 1499, assuming no intervening control flags.

> [!mistakes] Check the assumption
> A TCP acknowledgment describes transport receipt. It does not prove that a payment was recorded or even that application code read the bytes.

### On paper

Draw the three handshake messages. Then vary receiver and congestion windows independently while keeping 3000 bytes outstanding. Identify the active limit in each trial.

## Case 14 · Separate lookup, session and response

A browser reports an error when opening an invoice. One user gets a name lookup failure, another a certificate error and a third a 404. Are these the same outage?

A resolver can answer from cache or consult DNS servers for the address. For HTTPS over TCP, a connection is established before the TLS handshake. The client verifies the server’s identity for the requested name using the certificate chain. HTTP then carries the request and status over the protected channel.

```mermaid
flowchart LR
  A["DNS"]:::blue --> B["TLS"]:::green
  B --> C["HTTP"]:::blue
```
Figure: Identify the earliest failed stage before investigating later ones.

| Observation | What succeeded | Next evidence |
| --- | --- | --- |
| Lookup failed | No usable address yet | Resolver result |
| Certificate error | Peer responded | Name and validity |
| HTTP 404 | HTTP response arrived | Route and resource |

A fresh connection can involve several round trips before the application sees a request. DNS caching and connection reuse skip different work. An HTTP response identifies a responding HTTP endpoint, which might be a proxy or gateway. It does not prove that the intended application processed the request.

> [!worked] Does an unexpired DNS cache entry guarantee a reusable connection?
> No. A cached address says nothing about whether an existing connection remains open. A client can resolve from cache and still need a fresh connection.

### Change one detail

Is it useful to change a database query because the name cannot be resolved?

The client has no usable endpoint yet. Inspect the requested name and resolver evidence first.

> [!mistakes] Check the assumption
> HTTPS protects transport and authenticates the server under the client’s trust policy. Application authorization and resource existence remain separate decisions.

### On paper

Write separate timeline entries for lookup, connect, TLS, first response byte and final byte. Classify the three failures by the earliest step that did not finish as expected.

## Case 15 · A listener accepts a new connection

A local echo service accepts a connection. A second client arrives while the first is still sending. Which socket should the server read from?

A TCP server creates a socket, binds a local address and port, listens, then accepts. Accept returns a new connected socket. The listener remains available for future accepts. A client connects, writes a framed request and reads a framed reply. Both peers need a rule for when a message ends.

```mermaid
flowchart LR
  A["Listen"]:::blue --> B["Accept"]:::green
  B --> C["Read"]:::blue
```
Figure: Keep unfinished bytes per connection.

| Handle | Role | Next operation |
| --- | --- | --- |
| L | Listening endpoint | Accept another peer |
| A | First connection | Read request bytes |
| B | Second connection | Read independently |

A blocking read can wait for input. A non-blocking read may report that it would block. Readiness lets an event loop decide when to retry. A positive-length receive returning zero bytes on a TCP stream indicates end of input. Partial reads are normal. Track buffered bytes per client.

> [!worked] If the first read yields HE and the second yields LLO plus a newline, how many messages arrived?
> One newline-delimited message. The receiver must retain HE until the delimiter arrives. TCP does not preserve the sender’s write boundaries.

### Change one detail

A writes HE, B writes OK plus newline, then A writes LLO plus newline. Which response is ready first?

B has the first complete line. A still needs its suffix. Independent buffers produce OK and HELLO in that order.

> [!mistakes] Check the assumption
> Treating would-block as a disconnect drops healthy clients. Repeatedly retrying without waiting can waste a CPU core.

### On paper

Write a two-column client and server trace. Show connect, accept, one partial read, a complete line, a reply and end of input. In lecture 24 turn the trace into a bounded server.

## Case 17 · Which link failure matters?

A four-device studio loses one cable. In one layout a single workstation goes offline. In another layout the whole group loses its shared path. How does the wiring change the failure?

A bus uses a shared backbone. A star gives each endpoint a link to a central device. A ring joins each participant to two neighbors. A full mesh connects every pair. Physical wiring and the logical forwarding path can differ. A redundant link only helps when the forwarding design can use it.

| Layout | Four endpoints | Failure to reason about |
| --- | --- | --- |
| Bus | Shared medium | Broken backbone |
| Star | 4 access links | Central switch loss |
| Ring | 4 links | Break in the loop |
| Full mesh | 6 links | One direct link lost |

A switch forwards local frames within a LAN. A router forwards packets between IP networks. A WAN can link distant LANs. For a full undirected mesh of n devices each has n−1 neighbors. Dividing the endpoint count by two gives n(n−1)/2 links. A star needs n links when n counts the outer devices and the center is extra.

> [!worked] How many new direct links does a fifth mesh device need?
> Four, one to each existing peer. The total increases from six to ten. Adding a fifth endpoint to a star needs one more access link.

### Change one detail

How many links join six devices in a full mesh?

Each vertex contributes five endpoints. Divide 30 endpoints by two for 15 links.

> [!mistakes] Check the assumption
> A connected physical drawing does not guarantee that a protocol can reroute. State whether paths are directed and whether a backup path is usable.

### On paper

Draw the four layouts. Remove an access cable, then remove a central device. Count which endpoints remain mutually reachable under explicit forwarding assumptions.

A ring with four participants has four links. A full mesh has six. Remove one link from an undirected ring and every participant is still connected by the remaining chain. Removing the central device in a simple star isolates all four endpoints. A redundant central device changes the failure model.

## Case 18 · Budget a cold request

A new HTTPS connection takes longer than a second request to the same host. Where did the extra time go?

Follow one simplified HTTP/1.1 request. DNS resolves the name. IP delivers packets for a TCP connection. TLS prepares a protected session. An HTTP request travels to the server and response headers come back. Each step can fail or be reused independently.

```mermaid
flowchart LR
  A["Lookup"]:::blue --> B["Connect"]:::green
  B --> C["Request"]:::blue
```
Figure: Write each timing assumption before adding delays.

| Scenario | DNS | Setup | Request plus work |
| --- | --- | --- | --- |
| Cold | 20 | 80 | 55 |
| Cached address | 0 | 80 | 55 |
| Open connection | 0 | 0 | 55 |

Assume DNS takes 20 ms, a round trip takes 40 ms, TCP takes one round trip, a fresh TLS handshake takes one more and HTTP needs one round trip plus 15 ms of server work. Count time to first byte. Ignore overlap, redirects and transfer time.

> [!worked] What are the three first-byte totals?
> 155 ms, 135 ms and 55 ms respectively. The difference between the last two rows is connection setup, even though both avoid a new lookup.

### Change one detail

At 80 ms per round trip, what are the cold and reused totals?

Cold takes 20 + 160 + 80 + 15 = 275 ms. Reuse takes 80 + 15 = 95 ms.

> [!mistakes] Check the assumption
> One round trip per stage is a stated model. A reused connection, different protocol or parallel work changes the accounting.

### On paper

Calculate the same budget for an 80 ms round trip. Identify which optimization saves the most time for repeated requests in this model.

## Case 20 · Separate bandwidth from latency

A remote office doubles its link speed. A small request barely gets faster, yet a large export finishes much sooner. How can both observations be true?

Bandwidth limits how quickly bits enter a link. Propagation takes time even for a tiny message. Queueing adds a variable delay. Switching, routing and endpoint work add more. The path’s slowest sustained link limits steady-state throughput in a simple pipeline.

| Payload | Line rate | Serialization | Total |
| --- | --- | --- | --- |
| 1 MB | 20 Mb/s | 400 ms | 430 ms |
| 1 MB | 40 Mb/s | 200 ms | 230 ms |
| 1 KB | 20 Mb/s | 0.4 ms | 30.4 ms |
| 1 KB | 40 Mb/s | 0.2 ms | 30.2 ms |

Convert bytes to bits before dividing by the line rate. For decimal units, one million bytes is eight million bits. At 20 million bits per second it takes 400 ms to serialize. Add 30 ms of fixed delay once under this one-transfer model.

> [!worked] Why does the small request save only 0.2 ms?
> The fixed 30 ms remains, while serialization falls from 0.4 to 0.2 ms. The larger transfer spends far more of its original time serializing.

### Change one detail

How long to serialize four decimal MB at 10 Mb/s?

32 million bits divided by ten million bits per second is 3.2 seconds before other delays.

> [!mistakes] Check the assumption
> Megabytes and megabits differ by eight. Protocol overhead and retransmission can also make delivered application throughput lower than the line rate.

### On paper

Compare a 4 MB export and a 500-byte lookup. Calculate their serialization times on 10 and 100 Mb/s links. State which measurements you would collect before approving an upgrade.

## Case 21 · Choose an application contract

A file-sharing product needs a catalog and a way to distribute large files. Should the server deliver every byte? What should its HTTP responses promise?

In client-server architecture a service answers requests from clients. In peer-to-peer distribution a participant can also provide data to other participants. A hybrid can keep metadata centralized and distribute chunks between peers. Discovery, availability and verification still need explicit designs.

```mermaid
flowchart LR
  A["Client"]:::blue --> B["Resource"]:::green
  B --> C["Response"]:::blue
```
Figure: Specify retries and final resource state independently.

| Request | Example status | Meaning |
| --- | --- | --- |
| GET existing file | 200 | Representation returned |
| POST new file | 201 | Resource created |
| DELETE file | 204 | Success without content |
| GET missing file | 404 | Resource unavailable here |

For a catalog, GET reads a resource. POST can ask the collection to create a new member. PUT supplies the desired representation at a known target. DELETE asks to remove its association. Idempotence concerns the intended effect of repeating the same request. The second response code can differ.

> [!worked] A DELETE first returns 204 and then 404. Can it still be idempotent?
> Yes. After one or several identical requests the resource association is absent. Response equality is a different requirement.

### Change one detail

Would a success response with status 204 include a JSON document?

No. A 204 has no response content. Choose a response with content if the caller needs a representation.

> [!mistakes] Check the assumption
> Blindly retrying a create request after a lost reply can create two records. Define a deduplication key and retention rule for safely retried operations.

### On paper

Design routes for upload, lookup and deletion. Include one retry after a lost response. Give a status and a final resource state for each step.

## Case 22 · Pay setup once

A client fetches three small resources from the same server. Opening three fresh connections costs extra time even when the server responds immediately. Where is the saving?

HTTP/1.1 permits persistent connections. A client must delimit and consume the prior response correctly before using that connection for the next exchange. TCP supplies ordered bytes. HTTP supplies message framing. A peer can close an idle connection, so reuse is conditional.

```mermaid
flowchart LR
  A["Connect"]:::blue --> B["Request 1"]:::green
  B --> C["Reuse"]:::blue
```
Figure: Allow the peer to close an idle connection.

| Request | Fresh connection | Reused connection |
| --- | --- | --- |
| First | 100 ms | 100 ms |
| Second | 100 ms | 50 ms |
| Third | 100 ms | 50 ms |

Assume sequential HTTP requests over plain TCP, an already resolved address, one round trip for each fresh connection and one per response. At 50 ms per round trip three separate exchanges cost six round trips. One shared connection costs four. Ignore server time, parallelism and transfer size.

> [!worked] What is the total saving?
> 300 ms falls to 200 ms. Two setup round trips disappear. The three request-response round trips remain.

### Change one detail

Ten requests with at most three per connection require how many setups?

Four, for batches of three, three, three and one. The modeled total is 14 × 50 = 700 ms.

> [!mistakes] Check the assumption
> HTTP/2 multiplexes streams on a connection, while TCP still delivers ordered bytes. HTTP/3 runs over QUIC. The plain sequential model only fits the assumptions above.

### On paper

Extend the budget to ten requests. Compare fresh connections, one persistent connection and a server that closes after every third response.

## Case 23 · Choose transport after naming the data

An app makes a directory lookup, then sends short live position updates and downloads a complete history. Do all three jobs need identical delivery behavior?

DNS maps names to records. IP forwards packets toward addresses. TCP and UDP supply transport endpoints and ports. TCP offers a reliable ordered byte stream while the connection works. UDP carries datagrams that can be lost, duplicated or reordered. A protocol above UDP can add its own recovery.

```mermaid
flowchart LR
  A["Name"]:::blue --> B["Address"]:::green
  B --> C["Transport"]:::blue
```
Figure: Decide whether old data is replaceable.

| Arrival | Newest stored | Decision |
| --- | --- | --- |
| 1 | 1 | Initialize |
| 3 | 3 | Advance |
| 2 | 3 | Ignore stale snapshot |
| 3 | 3 | Ignore duplicate |

A client sends position samples 1, 2 and 3. The receiver gets 1, then 3, then a late 2. If these are independent snapshots, keeping the largest sequence number preserves the newest state. If they are deltas, discarding 2 can corrupt the result. A complete file needs missing bytes recovered.

> [!worked] Does a successful DNS lookup guarantee the TCP port is open?
> No. A record supplies addressing information. Transport connection establishment is a separate event. DNS itself can use multiple transports, including UDP and TCP.

### Change one detail

A client receives snapshots 7, 9 and 8. Which should be displayed last?

Nine if each snapshot fully replaces its predecessor. A gap in a delta stream needs a different recovery rule.

> [!mistakes] Check the assumption
> Using UDP does not give an application a free pass on pacing or congestion. A sequence ID detects a gap but cannot reconstruct missing information.

### On paper

Write an acceptance rule for live snapshots and a separate rule for a complete log. Feed each the sequence 1, 3, 2, 3. Account for duplicates and late packets.

## Case 24 · Build a bounded line server

A client sends two commands over one TCP connection. The first read ends halfway through a command. The next read contains its remainder and another complete line. How many replies should the server produce?

Maintain a separate byte buffer for each connection. Append each chunk and extract complete newline-delimited frames. Keep the unfinished suffix. Decode complete frames so a split multibyte character does not cause a premature decoding failure. Validate frame length before accepting it.

```mermaid
flowchart LR
  A["Read chunks"]:::blue --> B["Frame lines"]:::green
  B --> C["Write reply"]:::blue
```
Figure: Advance the write offset only by accepted bytes.

| Incoming chunk | Complete commands | Carry |
| --- | --- | --- |
| PI | None | PI |
| NG then LF then E | PING | E |
| CHO then LF | ECHO | Empty |

A server also needs bounded output queues. A slow peer can accept only part of a reply. Retain unsent bytes, stop reading when pending output is too large and resume on progress. Set limits on frame size, idle time and queued work. At EOF apply the protocol’s rule for an incomplete frame.

> [!worked] What should a single read containing PING, newline, ECHO, newline produce?
> Two commands. Keep extracting complete lines until no delimiter remains. Return exactly one reply for each accepted command.

### Change one detail

Eight bytes arrive and the next byte is a delimiter. Is the line valid with a limit of eight payload bytes?

Yes. The delimiter terminates the line without extending the payload. A ninth payload byte must fail.

> [!mistakes] Check the assumption
> One global buffer can splice two clients’ requests together. Give each accepted connection independent parser and output state.

### On paper

Implement a local line echo service. Test one command split three ways, two commands together, an overlong unterminated line and a peer that closes early. Verify the healthy client still receives complete replies.

## Design lab · A protocol that survives arbitrary read boundaries

Two clients share a server, but each has a separate TCP stream. A command consists of at most eight printable ASCII payload bytes followed by one line feed. Empty lines are valid. A partial line at end of input is an error. Each valid command receives an echo followed by a line feed. The limit excludes the delimiter.

### Write the rule before the loop

A parser consumes a sequence of bytes, independently of how the operating system grouped them. Keep an input buffer and output offset per connection. When the delimiter arrives emit a complete frame and reset only that input buffer. On a ninth payload byte stop accepting that frame.

```pseudo
for each received byte
    if byte is line feed
        queue the buffered payload followed by line feed
        clear the input buffer
    otherwise if byte is outside the printable ASCII range
        reject this connection
    otherwise if input size is already eight
        reject this connection
    otherwise
        append byte to this connection's buffer
on end of input
    report a protocol error if a partial line remains
    flush already accepted output within the deadline
```

### Test every split position

PING followed by a line feed has five bytes. There are four gaps where a read boundary could occur. Each gap may or may not be a boundary, giving 16 possible nonempty chunkings. All sixteen must emit the same single line. With two such commands there are nine gaps and 512 chunkings.

| Received bytes | Completed payloads | Buffered suffix |
|---|---|---|
| PI | None | PI |
| NG followed by LF and EC | PING | EC |
| HO followed by LF | ECHO | Empty |
| LF | Empty payload | Empty |
| Partial text then EOF | Protocol error | Incomplete |

### Trace a short write

Suppose a reply contains ten bytes. The first send accepts three. The next attempt would block. When writable, the next accepts four, then the final call accepts three. The offset progression is 0, 3, 3, 7, 10. Reusing the original buffer from offset zero would duplicate bytes already accepted.

```mermaid
flowchart TD
  A["Queued reply|10 bytes"]:::blue --> B["Send 3|7 remaining"]:::blue
  B --> C["Would block|wait"]:::grey
  C --> D["Send 4|3 remaining"]:::blue
  D --> E["Send 3|done"]:::green
```
Figure: A readiness notification allows another attempt. Only the reported byte count advances the offset.

### Account for slow readers

A limit of eight payload bytes does not limit how many replies can wait. If 200 clients each have 64 KiB pending, queued payloads alone occupy 12.5 MiB. This excludes socket buffers and application overhead. Pause further reads from a client at the high-water mark and resume only after its queue falls below a lower threshold. Time out a peer that never drains.

### Separate the failure from the symptom

| Symptom | Reproduce with | Inspect |
|---|---|---|
| Two commands become one | Send both in one write | Delimiter loop |
| A command loses its prefix | Split after one byte | Buffer lifetime |
| One client receives another’s bytes | Interleave two senders | Per-connection ownership |
| Duplicate reply prefix | Force short writes | Output offset |
| Memory grows with a slow client | Stop reading responses | Queue cap and read interest |

### Acceptance test for a complete client and server

Use loopback and an ephemeral port. Start the listening endpoint first, obtain its assigned port, then connect the client. Send PI, then NG followed by a line feed. Verify the returned bytes rather than the number of receive calls. Send two more commands at once. Finish the writing side and check that the client can still read replies before both sides close.

> [!mistakes] A transport acknowledgment is not an application receipt
> The sender can know that a peer’s transport received bytes without knowing that a command was processed. If a request changes state and the reply is lost, retry policy needs an application-level request identity.

## Key terms

- **Layer** — Each protocol answers a different delivery question.
- **Port** — The transport endpoint includes a port number.
- **Handshake** — Both ends establish TCP connection state.
- **Flow control** — The receiver advertises available capacity.
- **Resolution** — DNS can return a cached address.
- **Session** — TLS establishes a protected channel.
- **Listener** — Accept returns a separate connected socket.
- **Framing** — Define where one message ends.
- **Topology** — Wiring determines which physical paths exist.
- **Star** — A central failure can affect every edge device.
- **Resolution** — A cache hit skips a lookup.
- **Setup** — A usable connection can skip new handshakes.
- **Rate** — Convert bytes into bits before dividing by bits per second.
- **Delay** — Fixed transit time survives a bandwidth upgrade.
- **Architecture** — A peer can both request and supply data.
- **Method** — Choose the intended resource operation.
- **Persistence** — Reuse an eligible connection across requests.
- **Framing** — Consume the response before reuse in a sequential exchange.
- **Datagram** — A UDP message has boundaries.
- **Stream** — TCP delivers ordered bytes.
- **Buffer** — Keep incomplete frames between reads.
- **Limit** — Reject a frame before it grows beyond the cap.

## Interview questions

### Why can a request still fail after name resolution succeeds? {basic}

Resolution supplies an address. Routing, a listening endpoint, the connection, TLS and the application still have separate work to do.

### Would UDP remove the need to control the sending rate? {scenario}

No. Applications still need to avoid overwhelming the network. UDP also leaves any required loss handling to a higher layer.

### A DNS record changes while an HTTP connection stays open. Must the next request use the new address? {tricky}

No. An existing usable connection may be reused. A future lookup and connection can use the new destination.

### What changes for UDP? {basic}

A datagram receiver can receive individual messages with sender addresses without accepting a separate TCP stream per peer.

### Can two machines on one switch still need a router to communicate? {tricky}

Yes. They may belong to separate IP networks or VLANs. Physical co-location alone does not put them in one broadcast domain.

### What if the response body is large? {basic}

Add the transfer and processing time separately. First byte and complete response measure different events.

### Does a link upgrade help a 10 Mb/s bottleneck elsewhere? {tricky}

Increasing a faster link alone leaves the 10 Mb/s bottleneck in place.

### Why might a hybrid design keep the catalog centralized? {basic}

One authoritative service can manage names and access decisions even when multiple peers distribute the bytes.

### What happens if the peer closes after the second response? {scenario}

A third request needs another connection. In this model that adds 50 ms. Decide whether a partially sent request is safe to retry.

### What changes if the samples are movement deltas? {tricky}

Apply them in order with recovery or request a fresh full state. Keeping only the newest delta loses earlier movement.

### If a write accepts 3 bytes of a 10-byte reply, what remains? {basic}

Seven bytes. Resume at offset three when writable. Resending the first three bytes duplicates a prefix.

> [!cheat]
> - Record both endpoint addresses and ports.
> - Subtract outstanding data from the smaller window.
> - Identify the earliest failed stage before investigating later ones.
> - Keep unfinished bytes per connection.
> - Test node failures separately from link failures.
> - Write each timing assumption before adding delays.
> - Distinguish time to first byte from transfer completion.
> - Specify retries and final resource state independently.
> - Allow the peer to close an idle connection.
> - Decide whether old data is replaceable.
> - Advance the write offset only by accepted bytes.
