# CN: Application Layer Architecture and HTTP

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 104 of 182 · Day 115** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 21, “Choose an application contract”.

> [!sixty]
> 1. **Architecture.** A peer can both request and supply data.
> 2. **Method.** Choose the intended resource operation.
> 3. **Idempotence.** Repeat the intended effect safely.
> 4. **Watch for this.** Blindly retrying a create request after a lost reply can create two records. Define a deduplication key and retention rule for safely retried operations.
> 5. **Try it.** Specify retries and final resource state independently.

## Roadmap

A file-sharing product needs a catalog and a way to distribute large files. Should the server deliver every byte? What should its HTTP responses promise?

> [!key] A peer can both request and supply data. Choose the intended resource operation.

## Full lessons and diagrams

- [HTTP Part 1 — Requests, Responses and Methods](../../../system-design/02-networking-from-zero/18-http-requests-responses-and-methods/README.md)
- [HTTP Part 2, Status Codes, 401 vs 403, Caching and ETags](../../../system-design/02-networking-from-zero/19-http-status-codes-and-caching/README.md)
- [Forward and Reverse Proxies](../../../system-design/02-networking-from-zero/27-forward-and-reverse-proxies/README.md)

## Choose an application contract

In client-server architecture a service answers requests from clients. In peer-to-peer distribution a participant can also provide data to other participants. A hybrid can keep metadata centralized and distribute chunks between peers. Discovery, availability and verification still need explicit designs.

### By hand

| Request | Example status | Meaning |
| --- | --- | --- |
| GET existing file | 200 | Representation returned |
| POST new file | 201 | Resource created |
| DELETE file | 204 | Success without content |
| GET missing file | 404 | Resource unavailable here |

A DELETE first returns 204 and then 404. Can it still be idempotent?

<details><summary>Check your reasoning</summary>

Yes. After one or several identical requests the resource association is absent. Response equality is a different requirement.

</details>

### How it works

For a catalog, GET reads a resource. POST can ask the collection to create a new member. PUT supplies the desired representation at a known target. DELETE asks to remove its association. Idempotence concerns the intended effect of repeating the same request. The second response code can differ.

### Run the example

Model the resource state after a repeated deletion. These statuses are a design choice.

````carousel

```python
files = {'f1'}
for key in ['f1','f1']:
    status = 204 if key in files else 404
    files.discard(key)
    print(status, len(files))
```

```text
204 0
404 0
```

<!-- slide -->

```javascript
const files = new Set(['f1']);
for (const key of ['f1','f1']) {
  const status = files.delete(key) ? 204 : 404;
  console.log(status,files.size);
}
```

```text
204 0
404 0
```

````

> [!pitfall] Blindly retrying a create request after a lost reply can create two records. Define a deduplication key and retention rule for safely retried operations.

## Practice

Would a success response with status 204 include a JSON document?

<details><summary>Reveal the answer</summary>

No. A 204 has no response content. Choose a response with content if the caller needs a representation.

</details>

## Project

Design routes for upload, lookup and deletion. Include one retry after a lost response. Give a status and a final resource state for each step.

## Interview questions

> [!interview] Why might a hybrid design keep the catalog centralized?
> One authoritative service can manage names and access decisions even when multiple peers distribute the bytes.

## Quiz

Test yourself with [HTTP requests, responses, and methods](/practice/quiz/networking-http-requests-responses-and-methods/).

## Cheat sheet

- **Architecture** — A peer can both request and supply data.
- **Method** — Choose the intended resource operation.
- **Idempotence** — Repeat the intended effect safely.
- **Review** — Specify retries and final resource state independently.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 104 on the problem map](/practice/problem-map/#lecture-104)

## Further reading & sources

For the full explanation and references, see [HTTP Part 1 — Requests, Responses and Methods](../../../system-design/02-networking-from-zero/18-http-requests-responses-and-methods/README.md).

## Next

Previous: [CN: Introduction to Computer Networks](../20-cn-introduction-to-computer-networks/README.md) · Next: [CN: HTTP and TCP](../22-cn-http-and-tcp/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
