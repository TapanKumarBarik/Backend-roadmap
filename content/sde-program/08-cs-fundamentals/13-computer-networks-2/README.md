# Computer Networks 2

<!-- hero: networking -->
**Track 08: CS Fundamentals · Lecture 96 of 182 · Day 99** · Prerequisites: [Networking from zero](../../../system-design/02-networking-from-zero/README.md).

> **Shared workbook** [Computer networks · PDF](/notes/sde-program/08-cs-fundamentals/12-computer-networks-1.pdf) · See case 13, “A sender has two limits”.

> [!sixty]
> 1. **Handshake.** Both ends establish TCP connection state.
> 2. **Flow control.** The receiver advertises available capacity.
> 3. **Congestion control.** The sender accounts for path conditions.
> 4. **Watch for this.** A TCP acknowledgment describes transport receipt. It does not prove that a payment was recorded or even that application code read the bytes.
> 5. **Try it.** Subtract outstanding data from the smaller window.

## Roadmap

A file sender has data ready and a fast CPU, yet pauses after sending a small burst. Is the receiver slow or is the path congested?

> [!key] Both ends establish TCP connection state. The receiver advertises available capacity.

## Full lessons and diagrams

- [UDP vs TCP — When Speed Beats Reliability](../../../system-design/02-networking-from-zero/12-udp-vs-tcp/README.md)
- [TCP Part 2, the Three-Way Handshake](../../../system-design/02-networking-from-zero/09-tcp-three-way-handshake/README.md)
- [TCP Part 3, Flow Control and Congestion Control](../../../system-design/02-networking-from-zero/10-tcp-flow-and-congestion-control/README.md)
- [TCP Part 1, Sequence Numbers and ACKs](../../../system-design/02-networking-from-zero/08-tcp-sequence-numbers-and-acks/README.md)

## A sender has two limits

TCP establishes state with SYN, SYN plus ACK, then ACK. It presents an ordered byte stream. UDP preserves datagram boundaries but leaves recovery and ordering to the application when needed. A TCP acknowledgment names the next expected byte in a contiguous prefix.

### By hand

| Receiver | Congestion | Outstanding | New bytes |
| --- | --- | --- | --- |
| 12000 | 8000 | 3000 | 5000 |
| 4000 | 8000 | 3000 | 1000 |
| 12000 | 2000 | 3000 | 0 |

Why can the third row have more bytes outstanding than the new limit?

<details><summary>Check your reasoning</summary>

The limit can shrink after those bytes were sent. Wait for progress before sending additional data under this model.

</details>

### How it works

Flow control protects the receiver through its advertised window. Congestion control limits outstanding data to protect the path. In a simplified byte budget with no other constraints, take the smaller window, subtract outstanding bytes and clamp at zero.

### Run the example

Compute the remaining window in bytes for the three snapshots.

````carousel

```python
for receive,congestion,outstanding in [(12000,8000,3000),(4000,8000,3000),(12000,2000,3000)]:
    print(max(0,min(receive,congestion)-outstanding))
```

```text
5000
1000
0
```

<!-- slide -->

```javascript
const states = [[12000,8000,3000],[4000,8000,3000],[12000,2000,3000]];
for (const [receive,congestion,outstanding] of states) {
  console.log(Math.max(0, Math.min(receive,congestion)-outstanding));
}
```

```text
5000
1000
0
```

````

> [!pitfall] A TCP acknowledgment describes transport receipt. It does not prove that a payment was recorded or even that application code read the bytes.

## Practice

If the first 500 bytes start at sequence 1000, what next byte is expected after all arrive in order?

<details><summary>Reveal the answer</summary>

1500. The data covers 1000 through 1499, assuming no intervening control flags.

</details>

## Project

Draw the three handshake messages. Then vary receiver and congestion windows independently while keeping 3000 bytes outstanding. Identify the active limit in each trial.

## Interview questions

> [!interview] Would UDP remove the need to control the sending rate?
> No. Applications still need to avoid overwhelming the network. UDP also leaves any required loss handling to a higher layer.

## Quiz

Test yourself with [TCP Part 3: Flow Control and Congestion Control](/practice/quiz/networking-tcp-flow-and-congestion-control/).

## Cheat sheet

- **Handshake** — Both ends establish TCP connection state.
- **Flow control** — The receiver advertises available capacity.
- **Congestion control** — The sender accounts for path conditions.
- **Review** — Subtract outstanding data from the smaller window.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 96 on the problem map](/practice/problem-map/#lecture-96)

## Further reading & sources

For the full explanation and references, see [UDP vs TCP — When Speed Beats Reliability](../../../system-design/02-networking-from-zero/12-udp-vs-tcp/README.md).

## Next

Previous: [Computer Networks 1](../12-computer-networks-1/README.md) · Next: [Computer Networks 3](../14-computer-networks-3/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
