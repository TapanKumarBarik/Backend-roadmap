# Lesson 07: Bandwidth Estimation: Ingress, Egress, Gbps & CDN Offload

<!-- hero: hld -->
**Track 05: Estimation & Numbers · Lesson 7 of 14** · Prerequisites: [Lesson 06: Storage Estimation](../06-storage-estimation/README.md)

> [!sixty]
> 1. **Always multiply bytes by 8 to get bits.** Payloads are measured in KB/MB, while NICs and network links are rated in Mbps/Gbps (`Gbps = RPS × bytes × 8 / 10^9`).
> 2. **Egress almost always dwarfs ingress.** Consumer APIs and media platforms send far more bytes out than in, and cloud providers bill egress heavily.
> 3. **Size streaming by concurrent viewers × bitrate.** $10{,}000$ concurrent streams at $5\text{ Mbps}$ equals $50\text{ Gbps}$ of egress (`N × Mbps / 1,000`).
> 4. **Use a CDN to slash origin bandwidth.** A `95%` CDN offload turns $50\text{ Gbps}$ total egress into just $2.5\text{ Gbps}$ at your origin servers.
> 5. **Watch prime-time peaks and cross-AZ traffic.** Size links for peak concurrency with headroom, and remember cross-AZ replication and backups are billed too.

> [!TIP]
> **Free PDF Notes:** [Download SD-D-007.pdf](/notes/system-design/SD-D-007.pdf)

## Roadmap

Bandwidth math determines how many network interfaces, load balancers, and CDN edge capacity you need—and whether network egress will dominate your cloud bill.

After this lecture you will be able to:
- Convert request-based traffic (`RPS × bytes × 8`) and streaming traffic (`viewers × bitrate`) into Gbps.
- Distinguish ingress from egress and explain why egress dominates cost and NIC sizing.
- Calculate origin bandwidth savings from CDN offload (`origin = total × (1 - offload)`).
- Size 10G/25G NICs for prime-time peaks with utilization headroom.
- Apply practical bandwidth-reduction levers: ABR, modern codecs, compression (for text/JSON), pagination, and field filtering.

> [!key]
> Bandwidth estimation converts peak RPS or concurrent streams into bits per second (`× 8`), separates ingress from egress, and uses CDN offload, compression, and ABR to keep origin links and cloud bills bounded.

---

## Words You'll Meet Today

| Word | Meaning | Role |
| :--- | :--- | :--- |
| **Ingress** | Data in. | Uploads/API requests. |
| **Egress** | Data out. | Usually billed & larger. |
| **Gbps** | Gigabits/sec. | Link/NIC unit. |
| **CDN offload** | Fraction served at edge. | 95% → origin 5%. |
| **ABR** | Adaptive bitrate. | Match stream to device/network. |

---

## Core Definition & Taxonomic Comparison

| Term | Meaning | Example |
| :--- | :--- | :--- |
| **Request bandwidth** | RPS × bytes × 8. | 5k × 50 KB → 2 Gbps. |
| **Streaming bandwidth** | viewers × bitrate. | 10k × 5 Mbps → 50 Gbps. |
| **Origin** vs **CDN** | Miss path vs edge. | 50 → 2.5 Gbps at 95% offload. |

> [!model]
> **Pipe Diameter vs. Water Volume:** Payloads and storage are measured in buckets (bytes), while network pipes are rated in flow rate (bits/sec). Multiplying by 8 converts buckets into pipe flow, and a CDN puts local water towers near users so only 5% of flow leaves your central plant.

> [!pitfall]
> **Forgetting ×8, Compressing Video, and Cross-AZ Surprises:** Forgetting `× 8` underestimates link saturation by $8\times$. Running `gzip` on already-compressed video/JPEG wastes CPU for ~0% gain (use ABR and AV1/H.265 instead). Finally, cross-AZ database replication and backups generate internal egress charges that often surprise teams.

---

## Component Anatomy & The Observability Gap

```mermaid
flowchart TD
    Origin["Ingress (Uploads/API) -> Origin"] --> Calc["Payload Bytes x 8 = Bits/sec (Gbps)"]
    Calc --> CDN["CDN Edge Offload (95% Edge Hit)"]
    CDN -- "5% Miss (Origin Egress)" --> OriginLink["Origin NIC / Egress Link"]
    CDN -- "95% Hit (Edge Egress)" --> Users["End Users (Peak p99 Concurrency)"]

    classDef inNode fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef math fill:#fef3c7,stroke:#d97706,color:#78350f
    classDef edge fill:#dcfce7,stroke:#16a34a,color:#14532d

    class Origin inNode
    class Calc,OriginLink math
    class CDN,Users edge
```

```text
 Users ──ingress──► Origin/API/Storage ──egress──► Users
              CDN edges serve most egress bytes near viewers
```

### Observability Gap

| Vantage | Captures | Hides |
| :--- | :--- | :--- |
| **Cloud egress bill** | Bytes out | Peak vs average |
| **NIC util** | Per host | Asymmetric fan-in |
| **CDN hit ratio** | Offload | Origin storm on miss |
| **Avg Mbps** | Daily mean | Prime-time 3× |

---

## Mathematical Model & Worked Estimates

$$\mathrm{Gbps}=\frac{\mathrm{RPS}\times \mathrm{bytes}\times 8}{10^9},\quad \mathrm{Gbps}_{\mathrm{stream}}=N\times \mathrm{Mbps}/10^3$$

5,000 × 50 KB = 250 MB/s × 8 = **2 Gbps**.

10,000 × 5 Mbps = **50 Gbps**; monthly ≈ 6.25 GB/s × 2.6e6 s ≈ **16 PB**/month.

Origin after 95% offload: **2.5 Gbps**.

---

## Metrics, Percentiles & Distributions

Size links for prime-time / event $p_{99}$ concurrency, not daily-average bitrate × viewers.

---

## Compounding Effects at Scale

Cross-region replication multiplies transfer: upload once × regions copied. Live events stack peak factors on already-large egress.

---

## Numbers Every Backend Engineer Must Know

| Item | Typical |
| :--- | :--- |
| Server NIC | 10 or 25 Gbps |
| ×8 trap | bytes→bits |
| CDN offload | 90–99% video |
| Prime time | ~3× avg |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant V as Viewer
    participant CDN
    participant O as Origin
    V->>CDN: GET segment
    alt hit
      CDN-->>V: bytes (edge)
    else miss
      CDN->>O: fetch
      O-->>CDN: bytes
      CDN-->>V: bytes
    end
```

---

## Hierarchical Budgets & Capacity Sizing

| Path | Budget |
| :--- | :--- |
| Peak egress | streams × bitrate × peak factor |
| Origin | peak × (1−offload) + headroom |
| NIC count | origin Gbps / (NIC × util target) |

---

## Top Engineering Mitigation Techniques

1. CDN. 2. Compress (gzip/brotli, modern codecs). 3. ABR. 4. Cache aggressively. 5. Paginate/trim API payloads. 6. Avoid needless cross-region copies.

---

## Production War Story (SEV-1 Post-Mortem)

**SEV-1:** Live launch without CDN capacity commitment — origin NICs saturated at ~40 Gbps offered; viewers stalled.

**Fix:** CDN pre-warm + committed bandwidth + ABR caps + origin shield.

---

## Multi-Language Production Code Tabs

````carousel
```go
package bw
func GbpsFromRPS(rps, bytesPerResp float64) float64 {
	return rps * bytesPerResp * 8 / 1e9
}
func StreamGbps(viewers, mbps float64) float64 { return viewers * mbps / 1e3 }
func OriginAfterCDN(total, offload float64) float64 { return total * (1 - offload) }
```

<!-- slide -->

```typescript
export const gbpsFromRps = (rps: number, bytes: number) => (rps * bytes * 8) / 1e9;
export const streamGbps = (viewers: number, mbps: number) => (viewers * mbps) / 1e3;
export const originAfterCdn = (total: number, offload: number) => total * (1 - offload);
console.log(gbpsFromRps(5000, 50_000), streamGbps(10_000, 5), originAfterCdn(50, 0.95));
```

<!-- slide -->

```python
def gbps(rps, nbytes): return rps * nbytes * 8 / 1e9
print(gbps(5000, 50_000))  # 2.0
print(10_000 * 5 / 1e3)    # 50 Gbps
print(50 * 0.05)           # 2.5 origin
```

<!-- slide -->

```csharp
public static class Bandwidth {
  public static double Gbps(double rps, double bytes) => rps * bytes * 8 / 1e9;
  public static double Streams(double n, double mbps) => n * mbps / 1e3;
}
```
````

---

## Hands-On CLI Verification

```bash
python -c "print(5000*50000*8/1e9); print(10000*5/1e3); print(50*0.05)"
```

---

## Common Mistakes to Avoid

- Forgetting ×8.
- Sizing average not peak.
- No CDN for video.
- Ignoring cross-region transfer cost.
- Sending fat JSON.
- Assuming one 10G NIC handles 50 Gbps.
- Confusing MB/s with Mbps.
- No ABR.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Egress** | Outbound traffic, usually billed. |
| **Offload** | Fraction of bytes served by CDN. |
| **ABR** | Adaptive bitrate streaming. |

---

## Interview Practice Questions

<details>
<summary><strong>Q1. How do you estimate API bandwidth? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
RPS × payload bytes, then ×8 for bits/Gbps; size for peak.

</details>

<details>
<summary><strong>Q2. Ingress vs egress? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
In vs out; consumer apps usually egress-dominated and billed on egress.

</details>

<details>
<summary><strong>Q3. 10k streams at 5 Mbps? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
50 Gbps egress.

</details>

<details>
<summary><strong>Q4. Why ×8? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Payloads in bytes; links in bits.

</details>

<details>
<summary><strong>Q5. With 95% CDN offload, origin load for 50 Gbps? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
2.5 Gbps.

</details>

<details>
<summary><strong>Q6. Monthly volume at 50 Gbps steady? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
~16 PB/month order of magnitude.

</details>

<details>
<summary><strong>Q7. How many 25G NICs for 50 Gbps with headroom? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
More than 2 at line rate—several servers after util target.

</details>

<details>
<summary><strong>Q8. Ways to cut bandwidth? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
CDN, compression, modern codecs, ABR, pagination, field filtering.

</details>

<details>
<summary><strong>Q9. Why is prime-time sizing mandatory? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Concurrency spikes several×; links fail at peak.

</details>

<details>
<summary><strong>Q10. Does compressing already-compressed video help? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Little—use better codecs/ABR; gzip helps JSON/HTML.

</details>

<details>
<summary><strong>Q11. Cross-AZ transfer surprise? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Replication/backups billed; multi-region multiplies.

</details>

<details>
<summary><strong>Q12. API 20k RPS × 5 KB at peak — Gbps? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
20k×5e3×8/1e9 = 0.8 Gbps — modest vs video.

</details>

---

## Interview questions

> [!interview]
> **An API serves 20,000 peak RPS with an average 5 KB JSON response. How many Gbps of egress is that?**  
> $20{,}000 \times 5{,}000\text{ B} \times 8 = 8 \times 10^8\text{ bits/s} = 0.8\text{ Gbps}$—modest compared to video, and easily cut further with gzip/Brotli and pagination.

> [!interview]
> **Why does 10,000 concurrent 5 Mbps video streams require more than two 25G NICs?**  
> $10{,}000 \times 5\text{ Mbps} = 50\text{ Gbps}$ hits $100\%$ line rate on two 25G NICs with zero headroom for bursts, TCP overhead, or node failure. You need several servers (or a CDN offloading 95% to $2.5\text{ Gbps}$ at origin).

> [!interview]
> **Besides adding a CDN, what are the most effective ways to cut API and media bandwidth?**  
> For JSON/HTML APIs: gzip/Brotli compression, cursor pagination, and field filtering (GraphQL/sparse fieldsets). For media: modern codecs (AV1/HEVC/WebP) and Adaptive Bitrate (ABR) streaming.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Bandwidth Estimation Quiz](/practice/quizzes/est-bandwidth-estimation/).

<details>
<summary><strong>1. Why must you multiply payload bytes per second by 8 when sizing network links?</strong></summary>

Payloads and storage are measured in bytes, whereas network interfaces and links (Mbps, Gbps) are measured in bits per second (`1 byte = 8 bits`).
</details>

<details>
<summary><strong>2. 5,000 RPS returning 50 KB responses equals how many Gbps of egress?</strong></summary>

`5,000 × 50,000 B × 8 / 10^9 = 2.0 Gbps`.
</details>

<details>
<summary><strong>3. With 50 Gbps total user egress and 95% CDN offload, how much bandwidth leaves your origin?</strong></summary>

`50 Gbps × (1 - 0.95) = 2.5 Gbps`.
</details>

<details>
<summary><strong>4. Roughly how much monthly data transfer does a steady 50 Gbps stream produce?</strong></summary>

`50 Gbps ÷ 8 = 6.25 GB/s` → `× ~2.5×10^6 s/month ≈ 15.6–16 PB/month`.
</details>

<details>
<summary><strong>5. Does enabling gzip compression on MP4 video or JPEG streams significantly reduce bandwidth?</strong></summary>

No—video and images are already compressed; gzip burns CPU for negligible savings. Use modern codecs (AV1/WebP) and Adaptive Bitrate (ABR) instead.
</details>

<details>
<summary><strong>6. What hidden internal bandwidth cost often surprises cloud teams?</strong></summary>

Cross-Availability-Zone (cross-AZ) database replication, cache sync, and backup transfers, which cloud providers bill per GB.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Bandwidth Estimation — Master Cheat Sheet
> ### 1. Core Formulas
> - **Request Egress:** `Gbps = RPS × bytes × 8 / 10^9`
> - **Streaming Egress:** `Gbps = concurrent_viewers × Mbps / 1,000`
> - **Origin After CDN:** `Origin_Gbps = Total_Gbps × (1 - CDN_offload)`
>
> ### 2. Bandwidth Reduction Levers
> - **Edge:** CDN offload (`90–98%` for static/media)
> - **Text/JSON:** gzip/Brotli, pagination, sparse fieldsets
> - **Media:** Adaptive Bitrate (ABR), AV1/HEVC/WebP
>
> ### 3. Sizing Checklist
> - [ ] Never forget `× 8` (bytes → bits)
> - [ ] Size for prime-time peak concurrency with NIC headroom
> - [ ] Account for cross-AZ replication and backup egress

---

## Free PDF notes

Download these notes as a printable PDF: [SD-D-007.pdf](/notes/system-design/SD-D-007.pdf).

---

## Sources

- [SD-D-007.pdf](/notes/system-design/SD-D-007.pdf).

---

## Next

Next comes [Lesson 08: Cache Sizing](../08-cache-sizing/README.md). See [the track overview](../README.md) for the whole series.
