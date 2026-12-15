# Lesson 08: Serialization Formats

<!-- hero: hld -->
**Track 08: Performance & Traffic · Lesson 8 of 15** · Prerequisites: [Lesson 07: Compression](../07-compression/README.md) · [Lesson 04: Asynchronous Processing](../04-asynchronous-processing/README.md)

> [!sixty]
> 1. **Match the wire format to the boundary.** Use JSON for public APIs and human debugging, Protobuf for gRPC/service-to-service RPC, Avro with a Schema Registry for Kafka/data lakes, and MessagePack for compact schemaless caches.
> 2. **Schema-based binary formats slash both wire bytes and CPU.** At 100k events/s, switching from JSON (~220 B, ~22 MB/s) to Avro (~60 B, ~6 MB/s) or Protobuf (~70 B, ~7 MB/s) cuts bandwidth and parse CPU by more than half.
> 3. **Schemas prevent silent SEV-1 drift.** Without formal schema compatibility checks in CI, renaming or changing a JSON field silently breaks downstream consumers with nulls or type errors.
> 4. **Follow strict schema-evolution rules.** Never reuse Protobuf field numbers; add new fields as optional with defaults; use a dual-read window when renaming JSON fields.
> 5. **Never use Python `pickle` across service boundaries.** Unpickling untrusted bytes enables arbitrary code execution, and `pickle` locks you to Python versions and classes.

> [!TIP]
> **Free PDF Notes:** [Download SD-J-008.pdf](/notes/system-design/SD-J-008.pdf) · [Phase 3, Caching Scaling & Traffic (PDF)](/notes/system-design/Phase3_Caching_Scaling_Traffic_Notes.pdf)

## Roadmap

At high QPS, serialization CPU and repeated JSON field names become real infrastructure cost—and unversioned schema changes become silent data corruption.

After this lecture you will be able to:
- Compare JSON, MessagePack, Protobuf, and Avro across payload size, parse CPU, and schema governance.
- Quantify wire bandwidth ($\lambda \times S$) and serialization CPU savings at high event rates.
- Evolve Protobuf, Avro (with a Schema Registry in `BACKWARD` mode), and JSON schemas safely without breaking older producers or consumers.
- Enforce compatibility checks as automated CI gates rather than manual conventions.

> [!key]
> Choose JSON for public APIs, Protobuf for gRPC and service calls, Avro for event streams with a schema registry, and MessagePack for compact schemaless internal data—schema-based formats are smaller, faster, and keep evolution safe when you version schemas and test compatibility in CI.

> [!model]
> **Public Edge vs. Internal Backbone:** Keep human-readable JSON at the public edge where browsers and third-party developers consume it (backed by fast parsers like `orjson` and HTTP compression). Inside your own service mesh and Kafka backbone, switch to binary + schemas (Protobuf/Avro) so machines don't waste CPU re-parsing field name strings billions of times a day.

---

## 1. What Serialization Is, and What It Isn't

Your services exchange events as JSON—readable and easy. At $100{,}000$ events/s, JSON parsing burns CPU, every message repeats field names, and one team renames a field and breaks three consumers silently.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Serialization** | Turning in-memory data into bytes | Encode a `Click` event for Kafka |
| **Schema** | Formal description of fields/types | `.proto`, Avro schema, JSON Schema |
| **Schemaless** | Structure implied by producer/consumer convention | Raw JSON / MessagePack maps |
| **Schema registry** | Central store assigning IDs + compatibility | Confluent Registry for Avro |

### Why It Matters
Bytes and CPU at high QPS are real capacity. Silent field renames without schemas are SEV-1 data corruption.

---

## 2. Anatomy: Format Comparison

| Format | Schema | Size | Speed | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **JSON** | none/optional | verbose | slowest | Public APIs, browsers, humans |
| **MessagePack** | none | compact | fast | Caches, internal messages |
| **Protobuf** | `.proto`; fields by number | small | very fast | gRPC, service-to-service |
| **Avro** | separate schema (often registry) | smallest (no names) | fast | Kafka, data lakes |

```
Same event (illustrative bytes): JSON 220B | MessagePack 140B | Protobuf 70B | Avro 60B
```

> [!pitfall]
> **Silent JSON Drift & Hidden Encode CPU:** Broker throughput (`messages/s`) can look completely healthy while JSON encode/decode burns host CPU or a renamed field causes consumer null-rates to spike silently. Measure **serialization CPU**, **bytes/event**, **schema-compat CI failures**, and **unknown/null field rates** after every deploy.

---

## 3. Mathematical Model: Bandwidth & CPU at Scale

$$\text{Bytes/s} = \lambda \times S \qquad \text{CPU} \approx \lambda \times C_{\text{ser}}$$

| Format | $S$ (bytes) | $\lambda=100\text{k}/s$ | Wire MB/s | Relative parse CPU |
| :--- | :---: | :---: | :---: | :--- |
| JSON | 220 | 100k | $\approx 22$ | $1.0\times$ (baseline high) |
| MessagePack | 140 | 100k | $\approx 14$ | $\sim 0.6\times$ |
| Protobuf | 70 | 100k | $\approx 7$ | $\sim 0.3\times$ |
| Avro | 60 | 100k | $\approx 6$ | $\sim 0.3\times$ |

Moving JSON→Avro halves bytes and often more than halves parse CPU at this QPS.

---

## 4. Metrics & Distributions

| Metric | Meaning |
| :--- | :--- |
| **Encode/decode $p_{99}$** | Serialization latency tax |
| **Avg bytes/event** | Bandwidth & storage |
| **Compat check fail rate** | Evolution safety |
| **Unknown/null field rate** | Silent breakages (JSON) |

### Worked Example
At $100\text{k}$ events/s, JSON at $220\text{ B}$ is $22\text{ MB/s}$ payload alone—before replication factor and batching overhead. Avro at $60\text{ B}$ is $\sim 6\text{ MB/s}$.

---

## 5. Compounding: Silent Schema Drift

Without a schema, a rename is a soft failure:

$$P(\text{bad row}) \approx 1 - (1-f)^{N_{\text{consumers}}}$$

If fraction $f$ of events use the new name while old consumers read the old field as null, corruption spreads to every consumer independently—often for hours before detection.

---

## 6. Numbers Every Engineer Must Know

| Fact | Implication |
| :--- | :--- |
| JSON repeats field names as text | Verbose at high QPS |
| Protobuf field numbers are identity | Never reuse/renumber |
| Avro writer schema needed at read | Registry + ID in message |
| MessagePack ≈ binary JSON | No evolution enforcement |
| `orjson` ≫ stdlib `json` (Python) | Still not a schema |
| `pickle` | Python-only + arbitrary code exec risk |

---

## 7. Protocol Deep Dive: Avro + Registry

```mermaid
sequenceDiagram
    participant P as Producer
    participant RK as Registry / Kafka
    participant C as Consumer

    P->>RK: Register / check schema (BACKWARD)
    RK-->>P: schema ID
    P->>RK: Produce (schema ID + binary)
    C->>RK: Consume + fetch schema by ID
    C->>C: Resolve writer vs reader schema
```

**Protobuf evolution rules:** add fields with **new** numbers; never reuse; `reserved` removed numbers.

**Compatibility:**
- **Backward:** new readers read old data (add fields with defaults).
- **Forward:** old readers read new data (ignore unknowns).

---

## 8. Hierarchical Budgets & Sizing

| Path | Format Budget | Controls |
| :--- | :--- | :--- |
| Public REST | JSON (+ optional gzip/br) | `orjson`; pagination |
| gRPC mesh | Protobuf | Generated stubs; CI compat |
| Kafka backbone | Avro/Protobuf + registry | BACKWARD mode |
| Hot cache values | MessagePack/Protobuf | Size + parse time |
| Cross-language | never pickle | Explicit schemas |

---

## 9. Top Mitigations

1. **JSON at the edge**; binary inside.
2. **Schema registry** for events.
3. **Compatibility tests in CI.**
4. **Dual-write / dual-read** during renames.
5. **Default values** for new fields—avoid required additions.
6. **Faster JSON libs** when you must stay on JSON.

---

## 10. Production War Story (SEV-1): The Renamed Field

- **Impact:** `userId` → `user_id` in JSON events; three consumers silently read null and wrote bad rows for six hours; cleanup took two days.
- **Fix:** Avro + registry `BACKWARD`; consumer-driven contracts; introduce new fields beside old, then deprecate.

```mermaid
sequenceDiagram
    participant Prod as Producer
    participant Bus as Event Bus
    participant C as Consumers (A & B)

    Prod->>Bus: {user_id: 42} (renamed)
    Bus->>C: Deliver to Consumer A & B
    C->>C: Both read userId -> null
    Note over C: Bad rows for 6h — no schema to fail loud
```

**Lesson:** Without a schema, a rename is a silent outage.

---

## 11. Multi-Language Production Code Tabs

````carousel
```go
// Go: prefer protobuf structs; JSON only at HTTP edge
package main

import (
	"encoding/json"

	"google.golang.org/protobuf/proto"
)

type ClickJSON struct {
	UserID int64  `json:"user_id"`
	Action string `json:"action"`
	Ts     int64  `json:"ts"`
}

func EncodeJSON(c ClickJSON) ([]byte, error) { return json.Marshal(c) }

func EncodeProto(m proto.Message) ([]byte, error) { return proto.Marshal(m) }
```
<!-- slide -->
```typescript
// TypeScript: JSON public API + protobuf for RPC payloads
import protobuf from "protobufjs";

const Click = protobuf.parse(`
  syntax = "proto3";
  message Click {
    int64 user_id = 1;
    string action = 2;
    int64 ts = 3;
    // add new fields with NEW numbers; reserved 4;
  }
`).root.lookupType("Click");

export function encodeClick(obj: object) {
  const err = Click.verify(obj);
  if (err) throw new Error(err);
  return Click.encode(Click.create(obj)).finish();
}

export function publicJson(obj: object) {
  return JSON.stringify(obj); // browsers / external clients
}
```
<!-- slide -->
```python
# Python: MessagePack / orjson / Avro-oriented event
import msgpack, orjson

event = {"user": 42, "action": "click", "ts": 1700000000}
b = msgpack.packb(event)          # compact schemaless binary
back = msgpack.unpackb(b)
j = orjson.dumps(event)           # fast JSON bytes for public APIs

# Avro (conceptual): register schema → write schema_id + binary
# Never use pickle across services:
# pickle.loads(untrusted)  # arbitrary code execution risk
```
<!-- slide -->
```csharp
// C#: System.Text.Json at edge; protobuf-net / Google.Protobuf internally
using System.Text.Json;
using Google.Protobuf;

public sealed record ClickDto(long UserId, string Action, long Ts);

static byte[] ToPublicJson(ClickDto c) =>
    JsonSerializer.SerializeToUtf8Bytes(c);

static byte[] ToProto(IMessage msg) => msg.ToByteArray();

// Evolution: add optional fields; never reuse field numbers in .proto
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
# Bytes/s at 100k events/s
python3 -c "
for name,s in [('json',220),('msgpack',140),('proto',70),('avro',60)]:
    print(name, round(100_000*s/1e6,2), 'MB/s')
"

# JSON rename breakage demo
python3 -c "
old={'userId':42}
new={'user_id':42}
print('old consumer sees', old.get('userId'), 'vs', new.get('userId'))
"
```

---

## 13. Common Mistakes to Avoid

1. **Renaming/retyping fields** without compatibility checks.
2. **Using pickle across services.**
3. **JSON everywhere at very high volume.**
4. **Reusing Protobuf field numbers.**
5. **Schemas not versioned or stored centrally.**
6. **Adding required fields** without defaults.
7. **No dual-read window** during renames.
8. **Assuming binary is always faster** without measuring (`orjson` can be “enough”).

---

## 14. Key Terms Glossary

| Key Term | Definition |
| :--- | :--- |
| **Serialization** | Turning data into bytes for storage or transport. |
| **Schema** | Formal description of fields and types. |
| **Protobuf** | Schema-based binary format with numbered fields. |
| **Avro** | Schema-resolved binary format; schema often external. |
| **MessagePack** | Binary JSON-like, schemaless. |
| **orjson** | High-performance Python JSON library. |
| **Schema registry** | Central store of schemas and IDs. |
| **Backward compatible** | New code can read old data. |
| **Forward compatible** | Old code can read new data. |
| **Pickle** | Python-only serializer; unsafe with untrusted input. |

---

## 15. System Design Interview Questions & Answers

### Basic Conceptual Questions

<details>
<summary><strong>Q1: Which serialization format would you use for events and why? [BASIC]</strong></summary>

**Answer:**
Avro or Protobuf with a schema registry—compact, fast, and enforce compatible schema evolution between producers and consumers.
</details>

<details>
<summary><strong>Q2: Why not JSON everywhere? [BASIC]</strong></summary>

**Answer:**
It is verbose and slower to parse, and without a schema a renamed field can silently break consumers.
</details>

<details>
<summary><strong>Q3: What is Protobuf's evolution rule? [BASIC]</strong></summary>

**Answer:**
Add fields with new numbers; never reuse or renumber; reserve removed numbers so old and new code interoperate.
</details>

<details>
<summary><strong>Q4: What does a schema registry do? [BASIC]</strong></summary>

**Answer:**
Stores schemas, assigns IDs, and rejects incompatible changes before they reach production.
</details>

### Scenario-Based Architecture Questions

<details>
<summary><strong>Q5: Public REST API. [SCENARIO]</strong></summary>

**Answer:**
JSON—every client can read it; use a fast library (`orjson`) and HTTP compression as needed.
</details>

<details>
<summary><strong>Q6: Microservices over gRPC. [SCENARIO]</strong></summary>

**Answer:**
Protobuf with generated clients and compatibility checks in CI.
</details>

<details>
<summary><strong>Q7: Kafka event backbone. [SCENARIO]</strong></summary>

**Answer:**
Avro (or Protobuf) with a registry in BACKWARD compatibility mode; message carries schema ID + binary.
</details>

<details>
<summary><strong>Q8: Cache values are large and hot. [SCENARIO]</strong></summary>

**Answer:**
MessagePack or Protobuf to save space and parse time versus JSON strings.
</details>

### Advanced & Tricky Interview Questions

<details>
<summary><strong>Q9: Why is pickle dangerous? [TRICKY]</strong></summary>

**Answer:**
Unpickling untrusted data can execute arbitrary code, and it is Python-only—unsuitable as a cross-service contract.
</details>

<details>
<summary><strong>Q10: Avro versus Protobuf? [TRICKY]</strong></summary>

**Answer:**
Avro needs the writer schema at read time and has strong resolution rules—great with a registry for pipelines. Protobuf embeds field numbers and dominates RPC/gRPC.
</details>

<details>
<summary><strong>Q11: Can you add a required field safely? [TRICKY]</strong></summary>

**Answer:**
Not without breaking old data. Add an optional field with a default instead.
</details>

<details>
<summary><strong>Q12: Is binary always faster? [TRICKY]</strong></summary>

**Answer:**
Usually in parse time and size, but measure—JSON with `orjson` (plus compression) can be fast enough at moderate QPS.
</details>

---

## Interview questions

> [!interview]
> **Your microservices exchange 100,000 Kafka events/sec as JSON, burning CPU on parsing and saturating network bandwidth. How do you migrate safely?**  
> Adopt Avro (or Protobuf) paired with a Schema Registry in `BACKWARD` compatibility mode. Each message carries only a compact schema ID header + binary payload (cutting ~220 B JSON down to ~60 B Avro and slashing parse CPU ~70%). Enforce schema compatibility checks in CI and roll out dual-format consumers before switching producers.

> [!interview]
> **How do Avro and Protobuf differ, and when do you pick each?**  
> Protobuf embeds numeric field tags in the wire format and generates typed RPC stubs, making it ideal for gRPC and service-to-service calls. Avro omits field tags completely and relies on the writer's schema (stored in a Schema Registry) at read time, producing the smallest payloads and strong schema-resolution rules for Kafka event streams and data lakes.

> [!interview]
> **A teammate proposes adding a new required field to an existing Protobuf/Avro event or renaming a JSON field in place. Why is that dangerous, and what do you do instead?**  
> Old producers or historical replay data won't have the new required field, breaking consumers; renaming a JSON field breaks consumers expecting the old name. Instead, add new fields as optional with defaults, never reuse deleted Protobuf field numbers (mark them `reserved`), and use a dual-write/dual-read transition window for JSON renames.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Serialization Formats Quiz](/practice/quizzes/perf-serialization-formats/).

<details>
<summary><strong>1. Which serialization format is the best default for public REST APIs?</strong></summary>

JSON, because every browser, CLI, and third-party client can read it; optimize with fast parsers like `orjson` and HTTP compression.
</details>

<details>
<summary><strong>2. At 100,000 events/sec, roughly how much wire bandwidth does 220 B JSON use compared to 60 B Avro?</strong></summary>

JSON uses $\approx 22\text{ MB/s}$ before replication/batching overhead, whereas Avro uses $\approx 6\text{ MB/s}$ (and roughly a third of the parse CPU).
</details>

<details>
<summary><strong>3. Why must you NEVER reuse a deleted Protobuf field number?</strong></summary>

Protobuf identifies fields on the wire by their integer tag, not their name; reusing an old number causes old messages to be decoded as the wrong field or type.
</details>

<details>
<summary><strong>4. Why is Python's `pickle` unsuitable for cross-service communication?</strong></summary>

Unpickling untrusted data allows arbitrary code execution (security risk), and `pickle` is tightly coupled to Python internals and specific class paths.
</details>

<details>
<summary><strong>5. How does Avro achieve smaller payloads than Protobuf for the same event?</strong></summary>

Avro does not embed field names or field numbers in every message; it relies on the writer schema ID (resolved via a Schema Registry) at decode time.
</details>

<details>
<summary><strong>6. How do you safely add a field to an existing event schema in `BACKWARD` compatibility mode?</strong></summary>

Add it as an optional field with a default value so new consumers can still read older messages that lack the field.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Serialization Formats — Master Cheat Sheet
> ### 1. Format Selection
> - **JSON:** Public APIs, browsers, human readability (`orjson` + HTTP compression)
> - **MessagePack:** Compact schemaless binary for caches and internal messages
> - **Protobuf:** gRPC and service-to-service RPC (`.proto`, field numbers)
> - **Avro + Registry:** Kafka event streams & data lakes (smallest wire size, strong evolution)
>
> ### 2. Bandwidth & CPU Math
> - $\text{Bytes/s} = \lambda \times S$ · $\text{CPU} \approx \lambda \times C_{\text{ser}}$
> - At $100\text{k}/s$: JSON ($220\text{ B} \approx 22\text{ MB/s}$) vs. Protobuf ($70\text{ B} \approx 7\text{ MB/s}$) vs. Avro ($60\text{ B} \approx 6\text{ MB/s}$)
>
> ### 3. Schema Evolution Rules
> - **Protobuf:** Never reuse field numbers (`reserved`); add optional fields only
> - **Avro:** Provide defaults for added fields; run Registry in `BACKWARD` (or `FULL`) mode
> - **JSON:** Never rename fields in place—use a dual-read/dual-write transition window
> - **Never:** Use `pickle` across service boundaries
>
> ### 4. Serialization Checklist
> - [ ] Gate schema changes with automated compatibility checks in CI
> - [ ] Monitor serialization CPU, bytes/event, and consumer unknown/null field rates
> - [ ] Keep JSON at the public edge; use schema-enforced binary internally
> - [ ] Reserve deleted Protobuf tag numbers so they are never accidentally reused

---

## Further Reading & Sources

- Protobuf docs — Updating a message type.
- Confluent — Schema Registry and compatibility.
- Kleppmann, DDIA, ch. 4.

---

## Free PDF Notes

[SD-J-008.pdf](/notes/system-design/SD-J-008.pdf)

---

## Next

Continue with [Lesson 09: The USE Method](../09-the-use-method/README.md) when that lecture ships—or return to the [track overview](../README.md).
