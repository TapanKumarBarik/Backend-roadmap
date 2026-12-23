# Computer Networks 3

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 97 of 182 · Day 100** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 14, “Separate lookup, session and response”.

> [!sixty]
> 1. **Resolution.** DNS can return a cached address.
> 2. **Session.** TLS establishes a protected channel.
> 3. **Response.** An HTTP status reports an application-level result.
> 4. **Watch for this.** HTTPS protects transport and authenticates the server under the client’s trust policy. Application authorization and resource existence remain separate decisions.
> 5. **Try it.** Identify the earliest failed stage before investigating later ones.

## Roadmap

A browser reports an error when opening an invoice. One user gets a name lookup failure, another a certificate error and a third a 404. Are these the same outage?

> [!key] DNS can return a cached address. TLS establishes a protected channel. An HTTP status reports an application-level result.

## Full lessons and diagrams

- [DNS Part 1 — The Phone Book of the Internet, One Lookup Step by Step](../../../system-design/02-networking-from-zero/15-dns-lookup-step-by-step/README.md)
- [The TLS 1.3 Handshake Step by Step](../../../system-design/02-networking-from-zero/21-tls-1-3-handshake/README.md)
- [HTTP Part 1 — Requests, Responses and Methods](../../../system-design/02-networking-from-zero/18-http-requests-responses-and-methods/README.md)
- [HTTP Part 2, Status Codes, 401 vs 403, Caching and ETags](../../../system-design/02-networking-from-zero/19-http-status-codes-and-caching/README.md)

## Separate lookup, session and response

A resolver can answer from cache or consult DNS servers for the address. For HTTPS over TCP, a connection is established before the TLS handshake. The client verifies the server’s identity for the requested name using the certificate chain. HTTP then carries the request and status over the protected channel.

### By hand

| Observation | What succeeded | Next evidence |
| --- | --- | --- |
| Lookup failed | No usable address yet | Resolver result |
| Certificate error | Peer responded | Name and validity |
| HTTP 404 | HTTP response arrived | Route and resource |

Does an unexpired DNS cache entry guarantee a reusable connection?

<details><summary>Check your reasoning</summary>

No. A cached address says nothing about whether an existing connection remains open. A client can resolve from cache and still need a fresh connection.

</details>

### How it works

A fresh connection can involve several round trips before the application sees a request. DNS caching and connection reuse skip different work. An HTTP response identifies a responding HTTP endpoint, which might be a proxy or gateway. It does not prove that the intended application processed the request.

### Run the example

Find the first failed stage from recorded observations of three fresh requests.

````carousel

```python
stages = ['DNS','TCP','TLS','HTTP']
for results in [[0],[1,1,0],[1,1,1,0]]:
    print(stages[results.index(0)])
```

```text
DNS
TLS
HTTP
```

<!-- slide -->

```javascript
const stages = ['DNS','TCP','TLS','HTTP'];
for (const results of [[0],[1,1,0],[1,1,1,0]]) {
  console.log(stages[results.indexOf(0)]);
}
```

```text
DNS
TLS
HTTP
```

````

> [!pitfall] HTTPS protects transport and authenticates the server under the client’s trust policy. Application authorization and resource existence remain separate decisions.

## Practice

Is it useful to change a database query because the name cannot be resolved?

<details><summary>Reveal the answer</summary>

The client has no usable endpoint yet. Inspect the requested name and resolver evidence first.

</details>

## Project

Write separate timeline entries for lookup, connect, TLS, first response byte and final byte. Classify the three failures by the earliest step that did not finish as expected.

## Interview questions

> [!interview] A DNS record changes while an HTTP connection stays open. Must the next request use the new address?
> No. An existing usable connection may be reused. A future lookup and connection can use the new destination.

## Quiz

Test yourself with [What Happens When You Type a URL](/practice/quiz/networking-what-happens-when-you-type-a-url/).

## Cheat sheet

- **Resolution** — DNS can return a cached address.
- **Session** — TLS establishes a protected channel.
- **Response** — An HTTP status reports an application-level result.
- **Review** — Identify the earliest failed stage before investigating later ones.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 97 on the problem map](/practice/problem-map/#lecture-97)

## Further reading & sources

For the full explanation and references, see [DNS Part 1 — The Phone Book of the Internet, One Lookup Step by Step](../../../system-design/02-networking-from-zero/15-dns-lookup-step-by-step/README.md).

## Next

Previous: [Computer Networks 2](../13-computer-networks-2/README.md) · Next: [Computer Networks 4: Socket Programming](../15-computer-networks-4-socket-programming/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
