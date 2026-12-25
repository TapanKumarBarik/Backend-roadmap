export const CATS = {
  networking: 'Networking & traffic',
  distributed: 'Distributed systems',
  data: 'Databases & caching',
  architecture: 'Architecture & design',
  ops: 'Linux, Kubernetes & incidents'
};

// In the order the hub shows them. `try`: [what to do, what to look for], using the names of the lab's own controls.
export const LABS = [
  { id: 'page-load-latency', cat: 'networking', name: 'Page load latency calculator', blurb: 'Every round trip of a page load, drawn.', try: [
    ['Pick the "Across an ocean" preset, then switch the protocol between TLS 1.2, TLS 1.3 and HTTP/3.', 'Each newer protocol needs fewer round trips before the first byte, and a long distance multiplies that saving.'],
    ['Set Connection to a connection that is already open.', 'The handshakes drop out of the diagram: reuse is the cheapest speed-up there is.'],
    ['Cut the size of the page to a fraction.', 'On a high round-trip time the total barely moves: latency, not size, is the cost.']
  ] },
  { id: 'subnet', cat: 'networking', name: 'Subnet calculator and CIDR practice', blurb: 'Network, broadcast and hosts, with the working.', try: [
    ['Type 10.0.5.40/29 and press Calculate.', 'Read the network, broadcast and host range, then the working written out under it.'],
    ['Start a round at level 1 and answer a few.', 'Whole-octet prefixes first; the levels add small subnets and prefixes that cross octets.'],
    ['Play today’s puzzle.', 'Everyone gets the same one each day, so you can compare results.']
  ] },
  { id: 'tcp-congestion', cat: 'networking', name: 'TCP congestion and flow control simulator', blurb: 'The sawtooth, slow start and bufferbloat.', try: [
    ['Load the "Broadband / WAN" preset.', 'The window doubles in slow start, then climbs one step at a time and halves on loss: the sawtooth.'],
    ['Load "Severe Bufferbloat".', 'A big router buffer hides loss for longer, so the queue and the delay grow before TCP backs off.'],
    ['Raise Random packet loss, then switch the algorithm from Reno to Tahoe.', 'Tahoe falls back to one segment on every loss, so its throughput collapses harder.']
  ] },
  { id: 'rate-limiting', cat: 'networking', name: 'Rate limiting and traffic shaping simulator', blurb: 'Token bucket, leaky bucket and sliding window.', try: [
    ['Keep Token Bucket and choose Bursty Web Traffic.', 'Bursts up to the bucket size go straight through; only the excess is throttled with a 429.'],
    ['Switch the algorithm to Leaky Bucket.', 'Requests leave at one steady rate: smooth for the backend, but a burst waits in the queue or is dropped.'],
    ['Choose Sustained Overload and raise the refill rate.', 'No bucket can absorb a rate above the limit for long; only the refill rate changes the steady acceptance.']
  ] },
  { id: 'websocket-scaling', cat: 'networking', name: 'WebSocket scaling lab', blurb: 'Memory, file descriptors and reconnection storms.', try: [
    ['Load the "Massive Live Stream Event" preset.', 'Watch which limit gives out first: memory for socket buffers or the file-descriptor limit.'],
    ['Change the FD limit per server from 65,535 to 1,048,576.', 'One server can hold far more sockets once the limit is tuned, so fewer servers are needed.'],
    ['Double the socket buffer per connection.', 'Memory per server grows in step, so the same connections need more RAM or more nodes.']
  ] },
  { id: 'consistent-hashing', cat: 'distributed', name: 'Consistent hashing and partitioning lab', blurb: 'Vnodes, the ring and minimal key movement.', try: [
    ['Press "1 Vnode (Hotspots)", then "15 Vnodes (Balanced)".', 'Compare the load spread. More virtual nodes usually distribute the keys more evenly.'],
    ['Untick Node B in the active servers.', 'Only the keys that node owned move, not the whole key space: that is the point of the ring.'],
    ['Add a key such as user:sam.', 'It lands on the ring and is served by the next node clockwise from its hash.']
  ] },
  { id: 'vector-clocks', cat: 'distributed', name: 'Vector clocks and causality lab', blurb: 'Happens-before and concurrent writes.', try: [
    ['Load "Sequential Causality".', 'Every event is ordered by the messages between nodes: one clock is smaller than the other.'],
    ['Load "Concurrent Divergence".', 'Neither clock is smaller than the other, so the writes are concurrent and a system like Dynamo keeps both versions.'],
    ['Add your own events with "+ Event on A" and the message buttons such as "A → B".', 'A message makes the receiver’s clock catch up to the sender’s; see which pairs become ordered.']
  ] },
  { id: 'raft-consensus', cat: 'distributed', name: 'Raft consensus simulator', blurb: 'Election, quorum and log replication.', try: [
    ['Run "Normal Election".', 'One node wins a majority of votes and becomes leader for a new term.'],
    ['Press Crash Leader, then Trigger Election.', 'The term number goes up and a different node takes over, with the four left still a majority.'],
    ['Press "Split Network (3 / 2)", append a log entry, then Heal Network.', 'Only the side with three nodes can commit; the minority side catches up after the heal.']
  ] },
  { id: 'event-streaming', cat: 'distributed', name: 'Kafka and event streaming simulator', blurb: 'Partitions, consumer groups, lag and delivery.', try: [
    ['Publish a burst and poll once. Which partitions still have lag?', 'Events with the same key always go to the same partition, so their order is kept.'],
    ['Press "Stop Consumer & Spike Lag".', 'The remaining workers take over. A poll handles up to three messages per active worker.'],
    ['Try Crash replay with each delivery policy. Restart the worker and compare invoice counts.', 'At-least-once can deliver an event twice after a crash; idempotent delivery hides the repeat.']
  ] },
  { id: 'distributed-transactions', cat: 'distributed', name: 'Distributed transactions and sagas', blurb: '2PC against sagas, with failures.', try: [
    ['Choose Two-Phase Commit and the "Payment Declined" scenario.', 'The coordinator asks every service to vote; one no aborts all of them.'],
    ['Switch to Saga (Orchestrator-Based) with "Inventory Stockout".', 'Steps already done are undone by compensating actions, in reverse order.'],
    ['Try "Shipping Carrier Outage" in both models.', 'Compare how long each model holds resources while the dependency is down.']
  ] },
  { id: 'bloom-filter', cat: 'data', name: 'Bloom filter simulator', blurb: 'A bit array, collisions and sizing.', try: [
    ['Insert user:alice, then query user:alice and user:bob.', 'An inserted key is always found; a key never inserted is usually reported absent.'],
    ['Insert all the sample keys and query a new one.', 'As the array fills, a key you never added can come back "maybe present": a false positive.'],
    ['Change Expected items and the Target false positive rate.', 'The calculator’s bit-array size and hash count follow; a lower rate costs more memory.']
  ] },
  { id: 'sql-optimizer', cat: 'data', name: 'SQL query and index optimizer', blurb: 'Query plans with and without indexes.', try: [
    ['Pick "Status & Date Range (Full Prefix Match)" and turn the idx_orders_status_created index on and off.', 'With the index the plan seeks to the rows; without it the plan scans the whole table.'],
    ['Pick "Date Filter Only (Left-Prefix Skip)".', 'This model scans when the leading column is missing. Compare the rows examined.'],
    ['Pick "Covering Index (Index-Only Scan)".', 'When the index holds every column the query needs, the table is never touched.']
  ] },
  { id: 'db-isolation', cat: 'data', name: 'Database MVCC and locking visualizer', blurb: 'Isolation levels and the anomalies they allow.', try: [
    ['Choose Dirty Read, then step the level from READ UNCOMMITTED up to READ COMMITTED.', 'The anomaly is flagged at the low level and gone at the next.'],
    ['Choose Phantom Read and compare REPEATABLE READ with SERIALIZABLE.', 'Compare the model’s results for two reads of the same range. Actual behaviour depends on the database.'],
    ['Choose Deadlock Cycle.', 'Two transactions each hold what the other needs; the engine breaks the cycle by aborting one.']
  ] },
  { id: 'caching-strategies', cat: 'data', name: 'Caching and stampede protection', blurb: 'A hot key expires; step through what happens.', try: [
    ['Send reads to the warm cache. Follow the highlighted actions through Expire key and Stampede. Compare DB queries.', 'A warm cache absorbs the reads; when the key expires, every waiting request hits the database at once: the stampede.'],
    ['Run the burst in Mutex and then in XFetch. Which one makes callers wait?', 'A mutex makes other callers wait while one rebuilds the value. XFetch can refresh early, while the old value is still usable.'],
    ['Under Break the system, try “Kill Cache & Fire Herd” and “Enable Request Coalescing”. How many reads did you save?', 'Coalescing turns a herd of identical requests into one trip to the database.']
  ] },
  { id: 'system-design-estimator', cat: 'architecture', name: 'System design capacity estimator', blurb: 'QPS, bandwidth, storage and cache from a few inputs.', try: [
    ['Load the "URL Shortener" preset.', 'Read the peak QPS, bandwidth and storage, then check that you can reproduce one of them by hand.'],
    ['Change Replication Factor from 3x to 5x.', 'Storage scales with the copies you keep; QPS does not move.'],
    ['Raise the Peak Multiplier.', 'The peak read and write rates grow, but total storage over the retention does not.']
  ] },
  { id: 'lld-studio', cat: 'architecture', name: 'LLD and schema studio', blurb: 'UML and ER diagrams with code export.', try: [
    ['Open "Parking Lot System".', 'Read the classes and how they relate: what owns what.'],
    ['Switch the code tab between Python, TypeScript and Go.', 'The same model becomes code in each language.'],
    ['Try "Social Network Schema (ER)" and the SQL DDL tab.', 'The tables, keys and relations come out as CREATE TABLE statements.']
  ] },
  { id: 'auth-playground', cat: 'architecture', name: 'JWT, OAuth and RBAC playground', blurb: 'Inspect token expiry, follow sign-in and test access rules.', try: [
    ['In JWT Inspector, choose “Set Expired”. Can a signed token still be too old to use?', 'The expiry check limits how long the service accepts a token, even when its signature is valid.'],
    ['Follow the normal sign-in steps in OAuth 2.0 + PKCE. When does the client receive the access token?', 'The redirect gives the client a temporary code. The client gets a token when it exchanges the code with its verifier.'],
    ['On the RBAC tab change the Subject Tenant or Action.', 'A policy checks more than the role: tenant and action count too.']
  ] },
  { id: 'linux-shell', cat: 'ops', name: 'Linux shell and Git lab', blurb: 'Real commands on a simulated host.', try: [
    ['Run ss -tulpn and ps aux from the quick commands.', 'See which process listens on which port, and what is running.'],
    ['Open a mission and press Show Hint.', 'The hint tells you the command; "Run Hint" types it for you.'],
    ['Switch to Git Practice.', 'Same terminal, but the missions are about branches, rebase and the reflog.']
  ] },
  { id: 'k8s-debugger', cat: 'ops', name: 'Docker and Kubernetes pod debugger', blurb: 'Fix four broken pods with kubectl.', try: [
    ['Run kubectl get pods.', 'Four pods are unhealthy, each in a different way.'],
    ['Click Logs and then Describe on the OOMKilled pod.', 'The events and the exit code say why it died.'],
    ['Fix one pod with the command in its hint.', 'The incident turns from FAILING to fixed and the counter goes up.']
  ] },
  { id: 'incident-debugger', cat: 'ops', name: 'Production incident simulator', blurb: 'Diagnose the outage before you change anything.', try: [
    ['Start the P0 incident and run "Inspect Database Active Connections".', 'Look for the evidence before you touch the system.'],
    ['Read the application error logs too.', 'Two sources that agree are a better reason to act than one.'],
    ['Apply the fix the evidence points to.', 'Check what the system reports afterwards: a fix that fits the evidence ends the incident.']
  ] }
];

// Prompt, choices, correct choice index and feedback.
export const CHECKS = {
  'page-load-latency': ["Why does connection reuse help on a long route?", ["It skips connection setup", "It compresses the page"], 0, "A reused connection avoids extra handshakes. Each saved round trip matters more as the distance grows."],
  'subnet': ["How many total IPv4 addresses are in a /29 block?", ["29", "8"], 1, "Three bits remain for addresses. Two to the third power gives eight, including network and broadcast addresses."],
  'tcp-congestion': ["Why can a larger queue increase delay?", ["It holds more packets waiting to leave", "It makes the link physically longer"], 0, "At a fixed drain rate, more queued bytes mean a longer wait even before any packet drops."],
  'rate-limiting': ["What lets a token bucket accept a short burst?", ["A permanent increase in the refill rate", "Tokens accumulated while idle"], 1, "A full bucket can spend previously saved tokens immediately. Sustained traffic is limited by the refill rate."],
  'websocket-scaling': ["What changes if every socket buffer doubles in size?", ["Buffer memory doubles for the same connections", "The number of file descriptors doubles"], 0, "The connection count stays fixed. The memory reserved for each buffer grows."],
  'consistent-hashing': ["With one owner per key, which keys move when a node leaves a stable ring?", ["Every key", "Keys owned by the departing node"], 1, "Only ranges that lose their owner need a successor. Other ranges keep their owner."],
  'vector-clocks': ["How are [2,1] and [1,2] related?", ["They are concurrent", "The first always happened later"], 0, "Each clock leads in one component. Neither clock dominates the other."],
  'raft-consensus': ["How many votes form a majority of five nodes?", ["Two", "Three"], 1, "A majority must exceed half the cluster. Two disjoint groups cannot both have three of five votes."],
  'event-streaming': ["What happens if messages arrive faster than a consumer processes them?", ["Consumer lag grows", "The topic immediately becomes empty"], 0, "The difference between produced and processed offsets grows until consumers can catch up."],
  'distributed-transactions': ["What can a saga do after a completed step needs reversing?", ["Erase every observer’s memory of it", "Run a compensating action"], 1, "An offsetting business operation can reverse the effect of an earlier step. Other services may already have observed it."],
  'bloom-filter': ["What does a positive result mean in a standard Bloom filter?", ["The key might be present", "The key is definitely present"], 0, "Different keys can set the same bits. Confirm positive results against the underlying store."],
  'sql-optimizer': ["Why can a covering index avoid a table lookup in this model?", ["It removes all matching rows", "It contains the columns the query needs"], 1, "The model can obtain the result from the index entries without fetching additional columns from the table."],
  'db-isolation': ["Which operation is a dirty read?", ["Reading a change before it commits", "Reading the same committed value twice"], 0, "A transaction that reads uncommitted data could observe a value that is later rolled back."],
  'caching-strategies': ["What lets one database read serve a whole burst?", ["Every caller retries immediately", "Callers share the same in-flight lookup"], 1, "For the same missing key, a single loader fetches the value while the other callers wait for that result."],
  'system-design-estimator': ["Which quantity increases when you keep more identical replicas?", ["Total stored bytes", "Incoming user requests"], 0, "Each additional full copy consumes space. Users do not issue more requests just because more copies exist."],
  'lld-studio': ["What describes one parking lot containing many spaces?", ["One-to-one", "One-to-many"], 1, "One lot can own several spaces. Multiplicity is separate from how a space is assigned to a vehicle."],
  'auth-playground': ["What should decide access to another tenant’s record?", ["A policy that checks the caller and the resource", "A matching role name alone"], 0, "Role and tenant scope answer different questions. A role in one tenant does not itself grant access in another."],
  'linux-shell': ["Which command lists running processes in this lab?", ["git status", "ps aux"], 1, "The process list shows the running programs. Git status describes the working tree."],
  'k8s-debugger': ["Which clue points to a container memory problem?", ["OOMKilled", "ImagePullBackOff"], 0, "An out-of-memory termination suggests checking usage and limits. An image pull failure occurs before the container starts."],
  'incident-debugger': ["How do you know a mitigation helped?", ["A command finished successfully", "The affected service metrics recover"], 1, "Check the symptoms that originally established the incident. A successful command alone says little about the user experience."]
};

export const KEYWORDS = {
  'page-load-latency': "ttfb dns waterfall page speed handshake https rtt",
  'subnet': "cidr address binary ipv4 mask broadcast",
  'tcp-congestion': "aimd slow start bufferbloat packet loss flow control",
  'rate-limiting': "429 throttle quota traffic shaping gateway",
  'websocket-scaling': "real time sockets fd ram reconnect",
  'consistent-hashing': "sharding vnode partitioning rebalancing",
  'vector-clocks': "causal consistency concurrency conflict",
  'raft-consensus': "quorum replication failure log leader election",
  'event-streaming': "partition consumer groups lag queue messages",
  'distributed-transactions': "2pc saga rollback compensation",
  'bloom-filter': "hash bit array sizing probability",
  'sql-optimizer': "database query optimization optimiser explain btree postgres",
  'db-isolation': "sql locks mvcc acid repeatable read concurrency",
  'caching-strategies': "redis hot key mutex xfetch thundering herd cache aside",
  'system-design-estimator': "qps throughput bandwidth storage sizing back of envelope",
  'lld-studio': "lld oop uml class diagram er schema design patterns",
  'auth-playground': "jwt oauth rbac authorization policy identity",
  'linux-shell': "bash commands ssh terminal git reflog",
  'k8s-debugger': "k8s docker kubectl containers oomkilled crashloop",
  'incident-debugger': "rca incident response outage debugging sre troubleshooting"
};
