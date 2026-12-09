// Diagrams for the browser tests of how a diagram is sized, stepped and shown full screen (diagram-fit, diagram-stepper). A test that borrowed a real lesson's
// diagram broke every time that lesson's diagram was edited (compacted to fit, or a step added); these are the tests' own, served as a lesson page by
// support.mjs openFixtureLesson, so they change only when a test needs them to.

/** A chain of nine boxes drawn top to bottom: tall and narrow, so the window's height (not its width) decides its size. */
export const TALL_FLOWCHART = `flowchart TD
  A["Request arrives at the edge"] --> B["Load balancer picks a node"]
  B --> C["App server checks the cache"]
  C --> D["Cache miss"]
  D --> E["Read from the replica"]
  E --> F["Fill the cache"]
  F --> G["Render the response"]
  G --> H["Compress the body"]
  H --> I["Send it to the client"]`;

/** Thirteen messages between three participants, each long enough to wrap, with notes between: too tall for one screen at a readable size. */
export const LONG_SEQUENCE = `sequenceDiagram
  autonumber
  participant C as Client
  participant G as Gateway
  participant S as Service
  C->>G: Ask for the first page of results, with the filters the person chose on the screen
  G->>S: Forward the request with the person's identity and the filters attached
  Note over G,S: The gateway has already checked the token and the rate limit for this person
  S-->>G: Answer with the first twenty rows and a cursor for the next page of results
  G-->>C: Return the page, and keep the cursor so the next request can continue from it
  C->>G: Ask for the second page using the cursor from the first answer
  G->>S: Forward the second request with the same identity and the same filters
  Note over G,S: The service reads the cursor and continues from the row where the last page ended
  S-->>G: Answer with the next twenty rows and a new cursor for the page after that
  G-->>C: Return the second page, and replace the stored cursor with the new one
  C->>G: Ask for the third page using the newest cursor from the second answer
  G->>S: Forward the third request, still with the same identity and the same filters
  Note over G,S: The cursor is signed, so a person cannot invent one to read rows they should not see
  S-->>G: Answer with the last rows, and no cursor because there is nothing left to read
  G-->>C: Return the final page and tell the client that the list has come to an end
  C->>C: Show the whole list and stop asking for more pages
  Note over C: Thirteen calls with notes between them are too tall for a single screen`;

/** Five messages between two participants: a short diagram that steps in five steps. */
export const FIVE_STEPS = `sequenceDiagram
  participant P as Producer
  participant B as Broker
  participant C as Consumer
  P->>B: Send a message
  B-->>P: Acknowledge it
  C->>B: Ask for the next message
  B-->>C: Hand it over
  C->>B: Commit the offset`;

/** Six participants side by side: wide on its own, whatever its height. */
export const WIDE_SEQUENCE = `sequenceDiagram
  participant Browser
  participant Edge as Edge network
  participant Gateway as API gateway
  participant Auth as Auth service
  participant Orders as Orders service
  participant Billing as Billing service
  Browser->>Edge: Open the checkout page and send the session cookie along
  Edge->>Gateway: Pass the request on to the nearest region
  Gateway->>Auth: Check the session and ask what this person may do
  Auth-->>Gateway: Say who they are and what they may do
  Gateway->>Orders: Create the order for this person
  Orders->>Billing: Ask the billing service to charge the card
  Billing-->>Orders: Report that the payment went through
  Orders-->>Gateway: Return the new order
  Gateway-->>Browser: Show the confirmation page`;

// ---- for the test of how a sequence diagram's figures and notes are drawn (site.e2e: "a stick figure whose name wraps ...")

/** A stick figure whose name is far too long for one line, among three boxes: it must be drawn as a box so its name has room. */
export const FIGURE_WITH_LONG_NAME = `sequenceDiagram
  actor Crawler as Google Web Accelerator / Browser Prefetcher
  participant Server
  participant Cache
  participant DB
  Crawler->>Server: GET /items
  Note over Crawler,Server: A prefetcher follows every link it finds
  Server->>Cache: Look the page up
  Cache-->>Server: Miss
  Server->>DB: Read the rows
  DB-->>Server: Twenty rows
  Server-->>Crawler: 200 OK`;

/** Stick figures whose names fit on one line: they keep their figure. */
export const FIGURES_WITH_SHORT_NAMES = `sequenceDiagram
  actor Client
  participant Router
  actor Admin
  Client->>Router: GET /users/42
  Router-->>Client: 200 OK
  Admin->>Router: DELETE /users/42
  Router-->>Admin: 204 No Content`;

/** Eight notes that hold a line break (mermaid does not wrap those), over every kind of actor, the leftmost included: each must hold its own lines. */
export const NOTES_WITH_LINE_BREAKS = `sequenceDiagram
  participant Browser
  participant Cache
  participant Origin
  Browser->>Cache: GET /logo.png
  Note over Browser: Served INSTANTLY<br/>from local disk
  Cache->>Origin: Is my copy still fresh?
  Note over Cache: Holds the copy for 300 seconds<br/>then asks the origin again
  Origin-->>Cache: 304 Not Modified
  Note over Origin: Answers with no body<br/>so the reply is tiny
  Cache-->>Browser: 200 OK
  Note over Browser: Stores the answer<br/>for the next visit
  Browser->>Cache: GET /app.css
  Note over Browser,Cache: Both sides agree the file<br/>has not changed since the last visit
  Cache-->>Browser: 200 OK
  Note over Cache: Counts the hit<br/>for the dashboard
  Note over Origin: Never saw this request<br/>because the cache answered
  Note over Browser: Page paints with no wait<br/>for the network at all`;

// The three diagrams of the transformer lesson (genai/02-transformer-architecture/00-the-problem-transformers-solve) as they were when they showed the
// readability fault: a ten-participant sequence diagram in two near-black regions, a flowchart with nodes filled dark red and dark green, and a sequence
// diagram with a loop and notes. That lesson's diagrams were later split into smaller ones, so the readability test keeps its own copy.

/** Ten participants in two regions written near-black: wider than the column at a readable size. */
export const TEN_PARTICIPANTS_IN_DARK_REGIONS = `sequenceDiagram
    autonumber
    rect rgb(30, 20, 20)
    note right of RNN: Recurrent Bottleneck: O(N) Sequential Steps, Path Length = N-1
    participant T0 as Token 0 ("The")
    participant T1 as Token 1 ("clinical")
    participant T2 as Token 2 ("patient")
    participant TN as Token N ("allergic")
    participant RNN as Recurrent Hidden State Chain

    T0->>RNN: Forward Step 0 -> h_0
    RNN->>RNN: Wait for h_0...
    T1->>RNN: Forward Step 1 (h_0 + x_1) -> h_1
    RNN->>RNN: Wait for h_1...
    T2->>RNN: Forward Step 2 (h_1 + x_2) -> h_2
    RNN-->>TN: ... N intermediate hops ... -> h_N
    end

    rect rgb(20, 30, 20)
    note right of Attn: Transformer Self-Attention: O(1) Sequential Steps, Path Length = 1
    participant In as Full Sequence Matrix X [N x d]
    participant QKV as Parallel Projection (Q, K, V)
    participant Matmul as Tensor Cores (Q * K^T)
    participant Out as Contextual Embeddings [N x d]

    In->>QKV: Broadcast all N tokens simultaneously
    QKV->>Matmul: Compute N x N pairwise attention matrix in single GPU kernel
    Matmul->>Out: Emits all contextual states concurrently in O(1) sequential steps
    end`;

/** Two subgraphs whose end nodes are filled dark red and dark green by the author: ten labels to measure against their fills. */
export const NODES_ON_DARK_FILLS = `flowchart TD
    subgraph RNN_Graph["Recurrent Network: Path Length = N - 1"]
        R0["x_0"] --> R1["x_1"]
        R1 --> R2["x_2"]
        R2 --> R3["x_3"]
        R3 --> RN["x_N-1"]
        style R0 fill:#4a1515,stroke:#e74c3c
        style RN fill:#4a1515,stroke:#e74c3c
    end

    subgraph Attn_Graph["Transformer Self-Attention: Path Length = 1"]
        A0["x_0"] <--> A1["x_1"]
        A0 <--> A2["x_2"]
        A0 <--> A3["x_3"]
        A0 <--> AN["x_N-1"]
        A1 <--> A2
        A1 <--> A3
        A2 <--> AN
        style A0 fill:#154a15,stroke:#2ecc71
        style AN fill:#154a15,stroke:#2ecc71
    end`;

/** Five participants, a loop and notes with line breaks. */
export const SEQUENCE_WITH_LOOP_AND_NOTES = `sequenceDiagram
    autonumber
    actor EHR as Hospital EHR System
    participant Ingest as Document Ingestion
    participant LSTM as Legacy bi-LSTM Service
    participant Trans as Replacement Transformer (BioBERT)
    participant Pharm as Pharmacy Dispensing Core

    EHR->>Ingest: Ingests 15,000-token Longitudinal Note
    Note over Ingest: Token 0: "Severe Penicillin Allergy"<br/>Token 14,200: "Prescribe Amoxicillin"
    Ingest->>LSTM: Process via sequential recurrence
    loop 14,200 Sequential Steps
        LSTM->>LSTM: h_t = tanh(W * h_{t-1} + U * x_t)
        Note over LSTM: Gradient signal attenuates exponentially.<br/>Effective memory decays past token 150!
    end
    LSTM-->>Pharm: 0 Flags. "No contraindications detected." (FALSE NEGATIVE)

    Note over Pharm: RETROSPECTIVE FIX: Deploy Transformer
    Ingest->>Trans: Ingests note via FlashAttention
    Trans->>Trans: Direct dot-product: Token 14,200 attends directly to Token 0!
    Trans-->>Pharm: CRITICAL ALERT: Severe Penicillin Contraindication Detected!`;

/** The three diagrams above as a lesson, each under a heading (full screen names the dialog after the heading a diagram sits under). */
export const READABILITY_LESSON = [
  '# A page for the tests', '',
  '## 1. Visual Mental Models: Recurrence vs. Self-Attention', '',
  '```mermaid', TEN_PARTICIPANTS_IN_DARK_REGIONS, '```', '',
  '## 2. Graph Connectivity & Maximum Path Length', '',
  '```mermaid', NODES_ON_DARK_FILLS, '```', '',
  '## 3. The Failure Sequence Diagram', '',
  '```mermaid', SEQUENCE_WITH_LOOP_AND_NOTES, '```', ''
].join('\n');
