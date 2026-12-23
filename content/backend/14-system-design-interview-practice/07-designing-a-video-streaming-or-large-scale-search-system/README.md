# Module 07: Designing a Video Streaming or Large-Scale Search System

<!-- hero: hld -->
**Track 14: System Design Interview Practice · Lesson 8 of 13** · Prerequisites: Module 00 (Capacity Estimation), Module 01 (System Design Interview Framework), Blob Storage & Inverted Index Fundamentals

> [!sixty]
> 1. **Never stream monolithic MP4s from origin databases.** Transcode uploads asynchronously into $2\text{–}6\text{ s}$ multi-bitrate chunks (HLS/DASH) and offload $>95\%$ of egress to Tier-1 Edge CDNs.
> 2. **Adaptive Bitrate (ABR) adapts mid-playback.** Short immutable segments let players switch between 1080p and 360p seamlessly on cellular drops while caching segments at the edge for 1 year.
> 3. **Partition search indexes by Document ID, not Dictionary Term.** Document partitioning lets writes hit one shard atomically, avoiding distributed 2PC transactions across term shards.
> 4. **Execute search via Two-Phase Scatter-Gather.** Phase 1 broadcasts BM25 queries and collects `[DocID, Score]` Top-$K$ per shard; Phase 2 `MGET`s full JSON only for the global Top-$K$ winners.
> 5. **Defend deep pagination with `search_after` cursors.** Deep `from=100000` forces every shard to rank $100,020$ docs in heap; `search_after` seeks directly in $O(1)$ per shard.

> [!TIP]
> **The Golden Rule of Media Streaming & Distributed Search**  
> Never stream high-bandwidth binary payloads or execute full-text scans from monolithic database origins. For video architectures, decouple ingestion from playback via **Asynchronous Transcoding Pipelines** that slice video into $2\text{–}6\text{ second}$ chunks across multiple bitrates (HLS/DASH) and offload $>95\%$ of egress directly to **Tier-1 Edge CDNs**. For search architectures, decouple write ingestion from query evaluation using an **Inverted Index partitioned by Document ID**, executing searches via a **Two-Phase Scatter-Gather Coordinator** with local **BM25 scoring** and bounded Top-$K$ min-heap aggregation. Always defend deep pagination against memory exhaustion using cursor-based `search_after` rather than offset skipping.

## Roadmap

Video streaming and distributed full-text search are the two classic heavy-payload, high-fan-out system design problems: one optimizes global binary egress, the other sub-50 ms multi-shard relevance ranking.

After this lecture you will be able to:
- Architect an asynchronous video transcoding DAG (S3/GCS $\to$ Queue $\to$ GPU FFmpeg workers) producing HLS/DASH adaptive bitrate chunks.
- Compare HLS, MPEG-DASH, LL-HLS, and WebRTC by latency, segment size, and transport.
- Explain why Document-Partitioned inverted indexes beat Term-Partitioned indexes and trace Two-Phase Scatter-Gather with BM25.
- Replace memory-exploding `from/size` deep pagination with `search_after` cursor seeking.

> [!key]
> High-scale media and search share one core principle: **decouple heavy ingestion/indexing pipelines from low-latency edge or scatter-gather read paths**.

---

## 1. Visual Mental Models

### 1.1 Video Streaming Pipeline: Ingestion to Edge CDN Playback

Video systems decouple heavy asynchronous encoding from high-bandwidth edge delivery:

#### Video Ingestion & Transcoding

```mermaid
flowchart TD
    Creator["Creator -> Upload Gateway"] --> RawBucket[("Raw Video (S3/GCS)")]
    Creator --> SQS["Transcode Queue"]
    SQS & RawBucket --> Workers["FFmpeg GPU Workers"]
    Workers -->|"4s ABR Chunks"| OutBucket[("Processed Bucket (.m3u8 + .ts)")]
```

#### Global CDN Edge Delivery

```mermaid
flowchart TD
    OutBucket[("Processed Bucket")] -.->|"Origin Fetch on Miss"| CDN["Global Edge CDN"]
    Viewer["Player"] -->|"1. GET master.m3u8"| CDN
    Viewer -->|"2. Fetch 4s ABR Segments"| CDN
```

### 1.2 Distributed Full-Text Search: Two-Phase Scatter-Gather

To search billions of documents in under $50\text{ ms}$, queries are broadcast across partitioned shards and merged centrally:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client
    participant Coord as Search Coordinator
    participant Shards as Shards 1..3

    Client->>Coord: GET /search?q="consensus"&size=10
    Coord->>Shards: Phase 1 Scatter: BM25 query all shards
    Shards-->>Coord: Local Top-10 [DocID, Score] per shard
    Note over Coord: Phase 2 Gather: Min-Heap Top-10
    Coord->>Shards: MGET full docs for winning IDs
    Shards-->>Coord: JSON documents
    Coord-->>Client: 200 OK [Global Top-10]
```

> [!model]
> Think of Video ABR like **buying a book chapter-by-chapter in paperback or hardcover depending on your current internet speed**, and Two-Phase Search like **asking 10 librarians to each hand you their top 10 index cards (Phase 1), then fetching only the 10 winning books from the shelves (Phase 2)**.

> [!pitfall]
> **Term-partitioning a search index or using `from=100000` offset pagination.** Term partitioning requires distributed 2PC on every document write, while `from=100000` forces every shard to allocate and sort $100,000+$ documents per query, triggering coordinator OOMs.

---

## 2. Technical Reference Matrices

### 2.1 Video Streaming Transport Protocols Compared

| Protocol | Transport | Latency | Segment Size | Adaptive Bitrate (ABR) Support | Ideal Application |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **HLS (HTTP Live Streaming)** | Standard HTTP (TCP) | $2\text{–}6\text{ seconds}$ | $2\text{–}6\text{ seconds}$ | Native (Master `.m3u8` playlist) | **Universal VoD & Live Broadcast (iOS/Web/Android)** |
| **MPEG-DASH** | Standard HTTP (TCP) | $2\text{–}6\text{ seconds}$ | $2\text{–}6\text{ seconds}$ | Native (`.mpd` XML manifest) | International Open Standard (YouTube, Netflix) |
| **LL-HLS / Low-Latency DASH** | HTTP/2 or HTTP/3 | $1\text{–}2\text{ seconds}$ | Byte-Range Partial Segments | Native | Interactive sports streaming, live auctions |
| **WebRTC** | UDP (SRTP / SCTP) | $<500\text{ ms}$ | Continuous media frames | Dynamic codec bit-rate adjustment | Video conferencing (Zoom, Google Meet), Cloud Gaming |

### 2.2 Search Index Partitioning: Document vs Term Sharding

| Strategy | Sharding Mechanism | Query Execution Path | Re-indexing & Ingestion Overhead | Production Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Term Partitioning (Global Index)** | Shards own specific dictionary terms (e.g., Shard A owns `a-c`, Shard B owns `d-f`) | Query routes to few shards, but multi-term query requires inter-shard joins | Extremely high; inserting 1 document requires writes across multiple shards | ❌ Complex distributed transactions; rarely used |
| **Document Partitioning (Local Index)** | Shards own a subset of complete documents (`doc_id % N`); maintains local inverted index | **Scatter-Gather:** Broadcast query to all shards; merge local Top-$K$ | Minimal; document inserted atomically onto a single shard | **Universal Standard (Elasticsearch, Lucene, Solr)** |

---

## 3. Production War Story: The Deep Scatter-Gather Coordinator Collapse

### The Incident
An enterprise e-commerce search cluster indexed 200 million products across 200 Elasticsearch shards. 

A rogue price-scraping bot submitted automated requests attempting to harvest the entire product catalog via deep pagination:
```http
GET /search?q=*&size=10000&from=500000
```
- The Search Coordinator broadcast the request to all 200 shards.
- To fulfill `from=500000` with `size=10000`, each of the 200 individual shards had to:
  1. Retrieve its local top $510,000$ documents from the inverted index.
  2. Score and sort all $510,000$ candidate records in memory.
  3. Transmit all $510,000$ `[DocID, Score]` pairs across the network back to the single coordinator node.
- **The Consequence:** The coordinator received $200 \times 510,000 = 102,000,000$ records over the datacenter network. The JVM heap garbage collector froze for 45 seconds trying to build a 100-million-element priority queue, triggering an unrecoverable `OutOfMemoryError: Java heap space`. The coordinator pod crashed, and the scrape script triggered cascading failovers that took down the entire customer-facing search cluster for 38 minutes.

```mermaid
sequenceDiagram
    autonumber
    participant Scraper as Scraping Bot
    participant Coord as Coordinator (16 GB)
    participant Shards as 200 Shards

    Scraper->>Coord: GET /search?from=500000&size=10000
    Coord->>Shards: Broadcast top 510,000 docs
    Shards-->>Coord: 200 × 510k [DocID, Score] = 102M objs
    Note over Coord: 24 GB used / 16 GB Heap -> OOM!
    Coord-->>Scraper: 503 Cluster Down
```

### The Post-Mortem & Fix
1. **Hard Upper Bound on Offset (`max_result_window`):** Enforce a strict maximum limit on `from + size` (e.g. 10,000). Any request exceeding 10,000 is rejected with `400 Bad Request`.
2. **Mandate Cursor-Based Pagination (`search_after`):** Deep pagination must pass the sorting tiebreaker value of the last visible document from the previous page:
   ```json
   {
     "search_after": [1715000000000, "prod_981a"],
     "size": 20
   }
   ```
   Each shard uses binary search to jump directly to the target score threshold in the postings list, evaluating only 20 records instead of 500,000. Coordinator memory usage drops by $99.99\%$.

---

## 4. Multi-Language Production Implementation: Inverted Index Engine

Below is a complete, production-grade Inverted Index search engine implemented in Go, TypeScript, and Python. It tokenizes text, builds an inverted index, computes term frequency-inverse document frequency (**BM25 scoring**), and returns Top-$K$ ranked documents.

````carousel
```go
// search_engine.go
package main

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"unicode"
)

type Document struct {
	ID    int    `json:"id"`
	Title string `json:"title"`
	Body  string `json:"body"`
}

type SearchResult struct {
	DocID int
	Score float64
	Title string
}

type InvertedIndexEngine struct {
	docs        map[int]Document
	postings    map[string][]int   // term -> list of docIDs
	docLengths  map[int]int        // docID -> word count
	avgDocLen   float64
	k1          float64            // BM25 term frequency saturation (default 1.2)
	b           float64            // BM25 length normalization (default 0.75)
}

func NewInvertedIndexEngine() *InvertedIndexEngine {
	return &InvertedIndexEngine{
		docs:       make(map[int]Document),
		postings:   make(map[string][]int),
		docLengths: make(map[int]int),
		k1:         1.2,
		b:          0.75,
	}
}

func (idx *InvertedIndexEngine) tokenize(text string) []string {
	f := func(c rune) bool {
		return !unicode.IsLetter(c) && !unicode.IsNumber(c)
	}
	words := strings.FieldsFunc(strings.ToLower(text), f)
	return words
}

func (idx *InvertedIndexEngine) IndexDocument(doc Document) {
	idx.docs[doc.ID] = doc
	tokens := idx.tokenize(doc.Title + " " + doc.Body)
	idx.docLengths[doc.ID] = len(tokens)

	termFrequency := make(map[string]bool)
	for _, t := range tokens {
		if !termFrequency[t] {
			idx.postings[t] = append(idx.postings[t], doc.ID)
			termFrequency[t] = true
		}
	}

	// Update average document length
	totalWords := 0
	for _, l := range idx.docLengths {
		totalWords += l
	}
	idx.avgDocLen = float64(totalWords) / float64(len(idx.docs))
}

func (idx *InvertedIndexEngine) Search(query string, topK int) []SearchResult {
	queryTokens := idx.tokenize(query)
	scores := make(map[int]float64)
	totalDocs := float64(len(idx.docs))

	for _, token := range queryTokens {
		postingsList, exists := idx.postings[token]
		if !exists {
			continue
		}

		// Compute Inverse Document Frequency (IDF)
		df := float64(len(postingsList))
		idf := math.Log((totalDocs-df+0.5)/(df+0.5) + 1.0)

		for _, docID := range postingsList {
			docTokens := idx.tokenize(idx.docs[docID].Title + " " + idx.docs[docID].Body)
			tf := 0
			for _, dt := range docTokens {
				if dt == token {
					tf++
				}
			}

			// BM25 Scoring Formula
			docLen := float64(idx.docLengths[docID])
			numerator := float64(tf) * (idx.k1 + 1.0)
			denominator := float64(tf) + idx.k1*(1.0-idx.b+idx.b*(docLen/idx.avgDocLen))
			scores[docID] += idf * (numerator / denominator)
		}
	}

	results := make([]SearchResult, 0, len(scores))
	for docID, score := range scores {
		results = append(results, SearchResult{
			DocID: docID,
			Score: score,
			Title: idx.docs[docID].Title,
		})
	}

	// Sort descending by score
	sort.Slice(results, func(i, j int) bool {
		return results[i].Score > results[j].Score
	})

	if len(results) > topK {
		return results[:topK]
	}
	return results
}

func main() {
	engine := NewInvertedIndexEngine()

	engine.IndexDocument(Document{
		ID:    1,
		Title: "Distributed Systems Architecture",
		Body:  "Designing scalable distributed systems with consensus, replication, and sharding.",
	})
	engine.IndexDocument(Document{
		ID:    2,
		Title: "Video Streaming at Scale",
		Body:  "Adaptive bitrate streaming with HLS, master playlist manifests, and global CDN caching.",
	})
	engine.IndexDocument(Document{
		ID:    3,
		Title: "Search Engine Fundamentals",
		Body:  "Inverted indexes, postings lists, and BM25 relevance scoring algorithms.",
	})

	query := "distributed streaming"
	results := engine.Search(query, 5)

	fmt.Printf("Top Results for Query: '%s'\n", query)
	for i, res := range results {
		fmt.Printf("%d. [Doc %d] Score: %.4f | Title: %s\n", i+1, res.DocID, res.Score, res.Title)
	}
}
```
<!-- slide -->
```typescript
// search_engine.ts
interface Document {
  id: number;
  title: string;
  body: string;
}

interface SearchResult {
  docId: number;
  score: number;
  title: string;
}

export class SearchEngine {
  private docs = new Map<number, Document>();
  private postings = new Map<string, number[]>();
  private docLengths = new Map<number, number>();
  private avgDocLen = 0;
  private readonly k1 = 1.2;
  private readonly b = 0.75;

  private tokenize(text: string): string[] {
    return text.toLowerCase().match(/\b[a-z0-9]+\b/g) || [];
  }

  public indexDocument(doc: Document): void {
    this.docs.set(doc.id, doc);
    const tokens = this.tokenize(`${doc.title} ${doc.body}`);
    this.docLengths.set(doc.id, tokens.length);

    const uniqueTokens = new Set(tokens);
    for (const token of uniqueTokens) {
      if (!this.postings.has(token)) {
        this.postings.set(token, []);
      }
      this.postings.get(token)!.push(doc.id);
    }

    let totalWords = 0;
    this.docLengths.forEach((len) => (totalWords += len));
    this.avgDocLen = totalWords / this.docs.size;
  }

  public search(query: string, topK = 10): SearchResult[] {
    const queryTokens = this.tokenize(query);
    const scores = new Map<number, number>();
    const totalDocs = this.docs.size;

    for (const token of queryTokens) {
      const postingsList = this.postings.get(token);
      if (!postingsList) continue;

      const df = postingsList.length;
      const idf = Math.log((totalDocs - df + 0.5) / (df + 0.5) + 1.0);

      for (const docId of postingsList) {
        const doc = this.docs.get(docId)!;
        const docTokens = this.tokenize(`${doc.title} ${doc.body}`);
        const tf = docTokens.filter((t) => t === token).length;

        const docLen = this.docLengths.get(docId)!;
        const num = tf * (this.k1 + 1.0);
        const denom = tf + this.k1 * (1.0 - this.b + this.b * (docLen / this.avgDocLen));
        const bm25Score = idf * (num / denom);

        scores.set(docId, (scores.get(docId) || 0) + bm25Score);
      }
    }

    const results: SearchResult[] = [];
    scores.forEach((score, docId) => {
      results.push({ docId, score, title: this.docs.get(docId)!.title });
    });

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  }
}

const engine = new SearchEngine();
engine.indexDocument({ id: 1, title: 'Kafka Streaming', body: 'Kafka event streaming and outbox pattern' });
engine.indexDocument({ id: 2, title: 'Video HLS Transcoding', body: 'Adaptive bitrate chunked video delivery' });
console.log(engine.search('streaming video'));
```
<!-- slide -->
```python
# search_engine.py
import math
import re
from typing import List, Dict, Set

class SearchEngine:
    def __init__(self, k1: float = 1.2, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self.docs: Dict[int, Dict[str, str]] = {}
        self.postings: Dict[str, List[int]] = {}
        self.doc_lengths: Dict[int, int] = {}
        self.avg_doc_len: float = 0.0

    def tokenize(self, text: str) -> List[str]:
        return re.findall(r"\b[a-z0-9]+\b", text.lower())

    def index_document(self, doc_id: int, title: str, body: str) -> None:
        self.docs[doc_id] = {"title": title, "body": body}
        tokens = self.tokenize(f"{title} {body}")
        self.doc_lengths[doc_id] = len(tokens)

        unique_tokens: Set[str] = set(tokens)
        for t in unique_tokens:
            self.postings.setdefault(t, []).append(doc_id)

        self.avg_doc_len = sum(self.doc_lengths.values()) / len(self.docs)

    def search(self, query: str, top_k: int = 5) -> List[Dict]:
        query_tokens = self.tokenize(query)
        scores: Dict[int, float] = {}
        total_docs = len(self.docs)

        for token in query_tokens:
            if token not in self.postings:
                continue

            postings_list = self.postings[token]
            df = len(postings_list)
            # Standard Lucene/BM25 IDF calculation
            idf = math.log((total_docs - df + 0.5) / (df + 0.5) + 1.0)

            for doc_id in postings_list:
                doc = self.docs[doc_id]
                doc_tokens = self.tokenize(f"{doc['title']} {doc['body']}")
                tf = doc_tokens.count(token)

                doc_len = self.doc_lengths[doc_id]
                numerator = tf * (self.k1 + 1.0)
                denominator = tf + self.k1 * (1.0 - self.b + self.b * (doc_len / self.avg_doc_len))
                bm25 = idf * (numerator / denominator)

                scores[doc_id] = scores.get(doc_id, 0.0) + bm25

        ranked = [
            {"doc_id": doc_id, "score": round(score, 4), "title": self.docs[doc_id]["title"]}
            for doc_id, score in scores.items()
        ]
        ranked.sort(key=lambda x: x["score"], reverse=True)
        return ranked[:top_k]

if __name__ == "__main__":
    engine = SearchEngine()
    engine.index_document(1, "Postgres Indexes", "B-Tree indexes speed up equality and range queries.")
    engine.index_document(2, "Elasticsearch Shards", "Inverted indexes allow fast full-text searching across shards.")
    engine.index_document(3, "Kafka Streaming", "Real-time streaming pipeline using Kafka partition logs.")

    results = engine.search("elasticsearch indexes")
    for r in results:
        print(f"Doc {r['doc_id']} (Score: {r['score']}): {r['title']}")
```
````

---

## 5. Practical Hands-On Verification CLI

### 5.1 Inspect HLS Adaptive Bitrate Manifest (`master.m3u8`)

Verify that the transcoding pipeline produces valid multi-bitrate streams:

```powershell
# Fetch HLS Master Playlist Manifest from edge CDN
curl.exe -s http://localhost:8000/videos/vid_981/master.m3u8
```

**Expected Manifest Structure:**
```text
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720
720p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p/index.m3u8
```

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: Why does Adaptive Bitrate (ABR) slice videos into small 2s–6s chunks rather than serving one large mp4 file?</strong></summary>

> **Root Cause Analysis:**  
> 1. **Dynamic Network Adaptation:** Client cellular bandwidth fluctuates continuously (e.g. entering a tunnel). With 4-second chunks, the player downloads segment 1 at 1080p, senses a bandwidth drop, and seamlessly requests segment 2 at 480p without rebuffering.  
> 2. **Fast Startup Latency:** The client only needs to download the first 2-second chunk to begin playback immediately ($<500\text{ ms}$ startup).  
> 3. **CDN Cache Efficiency:** Segment files (`segment_001.ts`) are static, immutable binary blobs cached aggressively across edge CDN proxies with `max-age=31536000` (1 year).
</details>

<details>
<summary><strong>Checkpoint 2: Why do production search clusters partition by Document ID rather than by Dictionary Term?</strong></summary>

> **Root Cause Analysis:**  
> - **Term Partitioning:** Shards own terms (`a-f`, `g-m`). When a document is indexed, its terms must be split across 50 shards via distributed 2-Phase Commit (2PC) transactions, causing write locks and operational brittleness.  
> - **Document Partitioning:** Each shard is a self-contained search engine (Lucene index) that owns a subset of complete documents. Writing a document touches exactly **one shard** with zero network coordination. Although queries must be broadcast to all shards (Scatter-Gather), reads are trivially parallelizable across CPU cores, and shards can be added or removed independently.
</details>

<details>
<summary><strong>Checkpoint 3: How does cursor-based search_after prevent OutOfMemory errors in deep search pagination?</strong></summary>

> **Root Cause Analysis:**  
> Using traditional `from=100000&size=20`, each shard must find and rank $100,020$ records, serializing millions of results across the network to the coordinator.  
> With `search_after: [last_score, last_doc_id]`:
> Shards utilize their internal sorted DocValues or B-Tree indexes to seek directly to the offset matching `(score < last_score)`. Each shard computes and returns **only the exact 20 records immediately following the cursor**. Coordinator memory stays constant at $O(\text{Size} \times \text{Shards})$ rather than $O(\text{From} \times \text{Shards})$, eliminating coordinator heap spikes.
</details>

---

> [!cheatsheet] Video Streaming & Distributed Search — Master Cheat Sheet
> ### 1. Video Streaming (YouTube / Netflix)
> - **Ingestion:** Multipart upload to S3/GCS $\to$ Queue $\to$ GPU FFmpeg DAG transcodes $2\text{–}6\text{ s}$ chunks
> - **Playback:** HLS (`.m3u8` + `.ts`) / MPEG-DASH (`.mpd`) for VoD; WebRTC (UDP) for $<500\text{ ms}$ live calls
> - **CDN Offload:** Immutable chunks cached at edge (`Cache-Control: max-age=31536000`), absorbing $>95\%$ egress
>
> ### 2. Distributed Search (Elasticsearch / Lucene)
> - **Sharding:** Document-Partitioned (`doc_id % N`) — single-shard atomic writes, parallel scatter-gather reads
> - **Querying:** Phase 1 Scatter (`[DocID, BM25 Score]` Top-$K$) $\to$ Min-Heap Merge $\to$ Phase 2 `MGET` Fetch
> - **Pagination:** `search_after: [last_score, last_doc_id]` ($O(\text{Size} \times \text{Shards})$ memory)
>
> ### 3. Production Readiness Checklist
> - [ ] Use pre-signed S3/GCS URLs for direct client uploads (never proxy multi-GB video through API servers)
> - [ ] Deduplicate identical chunk uploads and parallelize GOP-split transcoding across workers
> - [ ] Enforce global IDF/BM25 awareness or uniform document distribution across shards
> - [ ] Reject or cap deep `from + size` offsets in favor of `search_after`

---

## Interview questions

> [!interview]
> **Why does HLS/DASH slice video into 2–6 second segments instead of serving one progressive MP4?**  
> Small segments enable Adaptive Bitrate (ABR) switching mid-stream when cellular bandwidth fluctuates, deliver sub-second startup latency by fetching only the first chunk, and turn every segment into an immutable static blob that CDNs cache for up to a year.

> [!interview]
> **Why do Elasticsearch and Solr partition by Document ID rather than by Dictionary Term?**  
> With Term Partitioning, indexing one document requires updating dozens of shards via fragile distributed transactions. With Document Partitioning, each shard owns a complete subset of documents in a local inverted index, making writes single-shard atomic while reads scatter-gather in parallel across cores.

> [!interview]
> **Explain the Two-Phase Scatter-Gather search flow and how `search_after` prevents OOMs.**  
> In Phase 1, the coordinator broadcasts the query and each shard returns only its local Top-$K$ `(doc_id, bm25_score)` pairs; the coordinator merges them with a min-heap and in Phase 2 fetches full JSON documents only for the global Top-$K$ winners. For deep pages, `search_after: [last_score, last_doc_id]` seeks directly past the cursor on each shard instead of sorting `from + size` results in memory.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Video Streaming & Distributed Search Quiz](/practice/quiz/backend-sdi-video-streaming-search/).

<details>
<summary><strong>1. Why should clients upload raw multi-GB video files using pre-signed S3/GCS URLs?</strong></summary>

Direct-to-object-store uploads bypass API server memory, bandwidth, and timeout limits while enabling resumable multipart transfers.
</details>

<details>
<summary><strong>2. Which streaming protocol is best suited for sub-500 ms two-way video conferencing?</strong></summary>

**WebRTC** (over UDP/SRTP), whereas HLS and MPEG-DASH target 2–6 second buffered VoD/broadcast playback over HTTP.
</details>

<details>
<summary><strong>3. What does the <code>master.m3u8</code> HLS playlist contain?</strong></summary>

A list of available bitrate/resolution variants (e.g., 1080p, 720p, 360p) and pointers to their respective segment playlists (`index.m3u8`).
</details>

<details>
<summary><strong>4. Why does Two-Phase Scatter-Gather return only <code>[DocID, Score]</code> in Phase 1?</strong></summary>

Returning full JSON documents for $K$ candidates from every shard wastes network bandwidth and coordinator memory; only the global Top-$K$ winners are hydrated in Phase 2.
</details>

<details>
<summary><strong>5. Why does <code>from=100000&size=20</code> degrade search cluster memory?</strong></summary>

Every shard must score, sort, and return $100,020$ hits to the coordinator so it can discard the first $100,000$ globally.
</details>

<details>
<summary><strong>6. What two metrics does BM25 combine to rank document relevance?</strong></summary>

Term Frequency (TF, with saturation) and Inverse Document Frequency (IDF), normalized by document length.
</details>

---

## 7. Curriculum Navigation

- [← Back to Module 06: Designing a Chat and Notification System](../06-designing-a-chat-and-notification-system/README.md)
- [Back to System Design Track Overview](../README.md)
- [Proceed to Module 08: Capstone Project — Distributed Sliding Window Rate Limiter](../08-capstone-project/README.md)
