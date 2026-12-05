// What every interactive lab gets on top of its own page: where it sits (Labs > category), a short "Try this" list to work through, and the labs to
// open next. The lab's own script and markup are untouched; this only adds around them and reads nothing from them.
import '../styles/lab-modern.css';

const CATS = {
  networking: 'Networking & traffic',
  distributed: 'Distributed systems',
  data: 'Databases & caching',
  architecture: 'Architecture & design',
  ops: 'Linux, Kubernetes & incidents'
};

// In the order the hub shows them. `try`: [what to do, what to look for], using the names of the lab's own controls.
const LABS = [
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
    ['Press "1 Vnode (Hotspots)", then "15 Vnodes (Balanced)".', 'The standard deviation of the load falls: more virtual nodes spread the keys more evenly.'],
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
    ['Press "Publish Burst (5x)" and then "Poll & Consume Batch".', 'Events with the same key always go to the same partition, so their order is kept.'],
    ['Press "Stop Consumer & Spike Lag".', 'The lag for that consumer’s partitions climbs until you restart and drain it.'],
    ['Pick a delivery semantics, crash a consumer, and poll again.', 'At-least-once can deliver an event twice after a crash; idempotent delivery hides the repeat.']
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
    ['Pick "Date Filter Only (Left-Prefix Skip)".', 'A composite index cannot help a filter that skips its first column.'],
    ['Pick "Covering Index (Index-Only Scan)".', 'When the index holds every column the query needs, the table is never touched.']
  ] },
  { id: 'db-isolation', cat: 'data', name: 'Database MVCC and locking visualizer', blurb: 'Isolation levels and the anomalies they allow.', try: [
    ['Choose Dirty Read, then step the level from READ UNCOMMITTED up to READ COMMITTED.', 'The anomaly is flagged at the low level and gone at the next.'],
    ['Choose Phantom Read and compare REPEATABLE READ with SERIALIZABLE.', 'See which levels still let a new row appear between two reads of the same query.'],
    ['Choose Deadlock Cycle.', 'Two transactions each hold what the other needs; the engine breaks the cycle by aborting one.']
  ] },
  { id: 'caching-strategies', cat: 'data', name: 'Caching and stampede protection', blurb: 'A hot key expires; step through what happens.', try: [
    ['Step through 1 to 3 with Next.', 'A warm cache absorbs the reads; when the key expires, every waiting request hits the database at once: the stampede.'],
    ['Go to step 4 (Mutex) and 5 (XFetch).', 'A lock lets one request rebuild the value; XFetch refreshes it early so there is no cliff.'],
    ['Use "Kill Cache & Fire Herd", then "Enable Request Coalescing".', 'Coalescing turns a herd of identical requests into one trip to the database.']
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
  { id: 'auth-playground', cat: 'architecture', name: 'JWT, OAuth and RBAC playground', blurb: 'Tamper with a token and test a policy.', try: [
    ['On the JWT tab press "Tamper role → admin".', 'The payload changes but the signature no longer matches, so the token is rejected.'],
    ['Press "Re-sign with Secret", then "Test alg=none Attack".', 'A correct server refuses a token that says it needs no signature.'],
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

const here = location.pathname.replace(/\/+$/, '').split('/').pop();
const index = LABS.findIndex((l) => l.id === here);
const lab = LABS[index];
const main = document.querySelector('main.tool-main--lab');

function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const kid of kids) node.append(kid);
  return node;
}

function stored(key) {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
}

function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is blocked: the ticks last until the page closes */ }
}

if (lab && main) {
  main.dataset.cat = lab.cat;
  const h1 = main.querySelector('h1');
  const lead = main.querySelector('.tool-lead');

  if (h1) {
    const hub = el('a', { href: '/tools/' }, 'Labs');
    h1.before(el('nav', { class: 'lab-crumbs', 'aria-label': 'You are here' },
      hub, el('span', { class: 'lab-crumbs__sep', 'aria-hidden': 'true' }, '/'),
      el('span', { class: 'lab-chip lab-chip--cat' }, CATS[lab.cat]),
      el('span', { class: 'lab-chip' }, 'Runs in your browser')));
  }

  // The list of things to do: ticks are the reader's own and stay on this device.
  const key = `lab-tries:${lab.id}`;
  const done = new Set(stored(key));
  const panel = el('details', { class: 'lab-try' });
  const count = el('span', { class: 'lab-try__count' });
  const bar = el('i');
  panel.append(el('summary', null, 'Try this (' + lab.try.length + ' experiments)', count, el('span', { class: 'lab-try__bar', 'aria-hidden': 'true' }, bar)));
  const list = el('ol');
  const paint = () => {
    count.textContent = `${done.size} of ${lab.try.length} done`;
    bar.style.width = `${(done.size / lab.try.length) * 100}%`;
  };
  lab.try.forEach(([doThis, notice], i) => {
    const box = el('input', { type: 'checkbox' });
    box.checked = done.has(i);
    const row = el('li');
    row.classList.toggle('is-done', box.checked);
    box.addEventListener('change', () => {
      if (box.checked) done.add(i); else done.delete(i);
      row.classList.toggle('is-done', box.checked);
      store(key, [...done]);
      paint();
    });
    row.append(el('label', null, box, el('span', { class: 'lab-try__do' }, doThis), el('span', { class: 'lab-try__see' }, notice)));
    list.append(row);
  });
  panel.append(list);
  paint();
  (lead || h1).after(panel);

  // The next labs: the two after this one in its group, then one from another group.
  const sameGroup = LABS.filter((l) => l.cat === lab.cat && l.id !== lab.id);
  const after = sameGroup.filter((l) => LABS.indexOf(l) > index).concat(sameGroup.filter((l) => LABS.indexOf(l) < index)).slice(0, 2);
  const other = LABS[(index + 5) % LABS.length];
  const picks = [...after, ...(other.cat !== lab.cat && !after.includes(other) ? [other] : [])];
  const next = el('section', { class: 'lab-next', 'aria-labelledby': 'lab-next-h' }, el('h2', { id: 'lab-next-h' }, 'Keep going'));
  const grid = el('div', { class: 'lab-next__grid' });
  for (const l of picks) {
    const card = el('a', { class: 'lab-next__card', href: `/tools/${l.id}/`, 'data-cat': l.cat });
    card.append(el('small', null, CATS[l.cat]), el('strong', null, l.name), el('span', null, l.blurb));
    grid.append(card);
  }
  next.append(grid);
  main.append(next);
}
