# Case Study: Design Hotstar

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 144 of 182 · Day 164** · Prerequisites: [Popular Interview Questions](../15-popular-interview-questions/README.md).

> **Shared workbook** [Location, delivery and reservations · PDF](/notes/sde-program/11-high-level-design/13-s3-and-quadtrees.pdf) · See case 16, “A million viewers join at kickoff”.

> [!sixty]
> 1. **Ingest.** Accept the live feed and encode several bitrates.
> 2. **Segment.** Publish short playable chunks and a changing manifest.
> 3. **Edge.** Reuse shared segments near viewers.
> 4. **Watch for this.** A request hit ratio cannot tell you the byte hit ratio when segment sizes vary across renditions.
> 5. **Try it.** Estimate average segment requests per second and origin requests for several edge hit rates. Ignore manifests and retries.

## Roadmap

In a live sports interview scenario, a million viewers watch the same match. Clients request one segment every two seconds. The edge hit ratio drops by one percentage point. How much extra work reaches the origin?

After this lecture you will be able to do four things.

- Draw live delivery.
- Calculate origin load.
- Compare segment durations.
- Prepare for a cold edge.

> [!key] Live video delivery depends on both edge reuse and release timing. A small hit-rate drop can double the traffic reaching the origin.

## Full lessons and diagrams

- [Video Streaming Platform: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/10-video-streaming-platform/README.md)
- [Video Streaming: Transcoding, HLS, DASH & Adaptive Bitrate](../../../system-design/15-storage/10-video-streaming/README.md)
- [Lesson 17: HTTP Caching & CDNs — Cache-Control, private vs public, ETags, 304](../../../system-design/07-caching/17-http-caching-cdns/README.md)

## A million viewers join at kickoff

Sketch capture, redundant ingest, transcoding, packaging, origin storage and CDN edges. A player follows a manifest and picks a rendition using its bandwidth and buffer. Assume a steady audience, one media request per viewer per segment and no extra origin shield. These are design assumptions for a Hotstar-style interview.

![At a fixed edge request rate, twice the misses mean twice the origin load.](images/case.svg)

*At a fixed edge request rate, twice the misses mean twice the origin load.*

### By hand

| Hit rate | Edge req/s | Origin req/s |
| --- | --- | --- |
| 99% | 500000 | 5000 |
| 98% | 500000 | 10000 |
| 90% | 500000 | 50000 |

Why does the first percentage point double the origin rate?

<details><summary>Check your reasoning</summary>

The miss fraction grows from one percent to two percent. The viewer population did not change. Multiplying 500,000 by 0.02 gives 10,000.

</details>

### How it works

Use unique segment names so published media can be cached for a long time. Give the changing live manifest a shorter freshness policy. Separate user authorization from the cache identity of genuinely shared bytes. Coalesce simultaneous misses at an origin shield. Model synchronized release bursts as well as the average.

### Run the example

Estimate average segment requests per second and origin requests for several edge hit rates. Ignore manifests and retries.

````carousel

```python
requests = 1000000 // 2
for hit in [99, 98, 90]:
    print(hit, requests * (100 - hit) // 100)
```

```text
99 5000
98 10000
90 50000
```

<!-- slide -->

```javascript
const requests = 1000000 / 2;
for (const hit of [99, 98, 90]) {
  console.log(hit, requests * (100 - hit) / 100);
}
```

```text
99 5000
98 10000
90 50000
```

````

> [!pitfall] A request hit ratio cannot tell you the byte hit ratio when segment sizes vary across renditions.

## Practice

At an average 3 megabits per second per viewer, what aggregate delivery rate is required?

<details><summary>Reveal the answer</summary>

Three trillion bits per second, or 3 Tb/s in decimal units, excluding overhead. Most of those bytes should travel from distributed edges.

</details>

## Project

Model two regions and a cold cache after a failover. Compare one-second and four-second segments. Record request volume, live delay and rebuffering as separate metrics.

## Interview questions

> [!interview] What fails if the latest manifest references a missing segment?
> Players can stall even with healthy network throughput. Publish media before advertising it, track manifest age and segment errors, and test switching to a healthy feed.

## Quiz

- [Video Streaming Platform (VOD)](/practice/quiz/sdp-video-streaming-platform/)
- [Video Streaming: Transcoding, HLS, DASH & Adaptive Bitrate](/practice/quiz/stor-video-streaming/)

## Glossary and cheat sheet

- **Ingest** — Accept the live feed and encode several bitrates.
- **Segment** — Publish short playable chunks and a changing manifest.
- **Edge** — Reuse shared segments near viewers.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Batches | Intermediate | [Solve it now](/practice/code/batches/) |
| Leaky Bucket Traffic Shaper | Intermediate | [Solve it now](/practice/code/leaky-bucket-traffic-shaper/) |
| Bounded Queue | Intermediate | [Solve it now](/practice/code/bounded-queue/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Video Streaming Platform: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/10-video-streaming-platform/README.md).

## Next

Previous: [Popular Interview Questions](../15-popular-interview-questions/README.md) · Next: [Microservices](../17-microservices/README.md) · Track overview: [Track: High-Level Design](../README.md)
