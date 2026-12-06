// The stress test of the system design whiteboard: a steady-state flow model of a design drawn as boxes (nodes) and arrows (edges).
// Pure code, no browser, so every number the board shows can be checked by a test and by hand.
//
// The model, in five rules:
//  1. Clients send `rps` requests a second, a share of them reads and the rest writes.
//  2. Each box has a capacity per instance (requests a second) and a typical time. Load above capacity is shed in proportion: a box at 240% of
//     its capacity serves 1/2.4 of what arrives, and what it sheds is gone. What it serves flows on along its arrows, split between live targets.
//  3. Arrows: an arrow marked "read" carries reads, "write" carries writes, "sync" both. A box with no arrow for a kind of request sends it
//     along any arrow that is not async. "async" arrows carry a background copy of the writes (a queue, a replica catching up): they load the box
//     at the other end, but the user never waits for them.
//  4. A cache or CDN answers a share of the reads itself (its hit ratio) and passes the misses on. Drawn beside the database (service to cache and
//     service to database), the cache is asked first and its misses go to the database. If a box is down, requests go to the other arrows,
//     the way a health check re-routes them.
//  5. Time through a box is its base time stretched by queueing, base / (1 - utilisation), capped at 20 times when it is full.
//
// It is a teaching model with round numbers, not a benchmark: it says which box gives out first and roughly how badly, not exact latencies.

/** What each kind of box can do, per instance. `r` and `w` are requests a second for reads and writes; `ms` the typical time; `cost` units per instance. */
export const SIM_KINDS = {
  client: { label: 'Client', ms: 0, cost: 0, r: Infinity, w: Infinity },
  cdn: { label: 'CDN', ms: 10, cost: 3, r: 100000, w: 100000, hit: 0.92 },
  lb: { label: 'Load balancer', ms: 1, cost: 2, r: 50000, w: 50000 },
  gateway: { label: 'API gateway', ms: 3, cost: 2, r: 8000, w: 8000 },
  service: { label: 'Service', ms: 15, cost: 2, r: 2500, w: 2500 },
  cache: { label: 'Cache', ms: 1, cost: 2, r: 40000, w: 40000, hit: 0.9 },
  db: { label: 'Database', ms: 8, wms: 15, cost: 6, r: 4000, w: 1000 },
  replica: { label: 'Read replica', ms: 8, cost: 4, r: 4000, w: 1500, noWrites: true },
  queue: { label: 'Message queue', ms: 2, cost: 2, r: 0, w: 20000, noReads: true },
  storage: { label: 'Object storage', ms: 40, cost: 2, r: 8000, w: 8000 }
};

export const MAX_INSTANCES = 20;
const HOT = 0.8;
const isCache = (kind) => kind === 'cache' || kind === 'cdn';
const specOf = (node) => SIM_KINDS[node.kind] || SIM_KINDS.service;
const instancesOf = (node) => {
  const n = Number(node.replicas);
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_INSTANCES, Math.round(n))) : 1;
};

/** The seven situations a design is put through. `needs`: the kind of box the situation is about (it does not apply to a design without one). */
export const SCENARIOS = [
  { id: 'normal', name: 'A normal peak', text: 'The busiest hour of an ordinary day.', weight: 3 },
  { id: 'spike', name: 'Launch day: 3× traffic', text: 'Three times the requests, all at once. There is no time to add servers.', weight: 2 },
  { id: 'coldcache', name: 'The cache goes cold', text: 'The cache restarts empty: nothing is a hit until it refills.', needs: 'cache', weight: 1 },
  { id: 'cachedown', name: 'The cache server dies', text: 'Every cache box is gone. Reads must find another way.', needs: 'cache', weight: 1 },
  { id: 'appdies', name: 'An app server dies', text: 'One instance of your busiest service stops.', needs: 'service', weight: 1 },
  { id: 'dbdies', name: 'The database fails', text: 'Your busiest database stops answering.', needs: 'db', weight: 1 },
  { id: 'lbdies', name: 'The load balancer fails', text: 'One instance of your busiest load balancer stops.', needs: 'lb', weight: 1 }
];

/**
 * One run of the model. `model`: { nodes: [{ id, kind, replicas }], edges: [{ id, from, to, kind }] }; `load`: { rps, readRatio };
 * `cond`: { mult, hit: { cache: number }, down: Set of node ids, lose: { id: instancesLost } }.
 */
export function simulate(model, load, cond = {}) {
  const nodes = new Map(((model && model.nodes) || []).map((n) => [n.id, n]));
  const explicit = ((model && model.edges) || []).filter((e) => nodes.has(e.from) && nodes.has(e.to) && e.from !== e.to);
  const mult = cond.mult || 1;
  const offered = { r: load.rps * mult * load.readRatio, w: load.rps * mult * (1 - load.readRatio) };
  const warnings = [];

  const instances = (id) => {
    const n = nodes.get(id);
    if (!n) return 0;
    if (cond.down && cond.down.has(id)) return 0;
    return Math.max(0, instancesOf(n) - ((cond.lose && cond.lose[id]) || 0));
  };

  // A cache drawn beside the database (service -> cache, service -> db) is asked first; its misses go on to the same database. Make that arrow real.
  const edges = explicit.map((e) => ({ ...e }));
  const outsOf = (id) => explicit.filter((e) => e.from === id);
  for (const n of nodes.values()) {
    if (isCache(n.kind)) continue;
    const outs = outsOf(n.id).filter((e) => e.kind !== 'async');
    const caches = outs.map((e) => nodes.get(e.to)).filter((t) => isCache(t.kind));
    const stores = outs.map((e) => nodes.get(e.to)).filter((t) => !isCache(t.kind) && t.kind !== 'lb' && t.kind !== 'gateway');
    for (const c of caches) if (!outsOf(c.id).length) for (const s of stores) edges.push({ id: `${c.id}>${s.id}`, from: c.id, to: s.id, kind: 'read', virtual: true });
  }
  const outs = new Map();
  const indeg = new Map([...nodes.keys()].map((id) => [id, 0]));
  for (const e of edges) { if (!outs.has(e.from)) outs.set(e.from, []); outs.get(e.from).push(e); indeg.set(e.to, indeg.get(e.to) + 1); }

  const st = new Map([...nodes.keys()].map((id) => [id, { inR: 0, inW: 0, bgW: 0, latR: 0, latW: 0 }]));
  const flow = new Map(edges.map((e) => [e.id, { r: 0, w: 0, bg: 0, dropped: 0 }]));
  const result = new Map();
  const done = { r: 0, w: 0, lat: 0 };

  const clients = [...nodes.values()].filter((n) => n.kind === 'client');
  if (!clients.length) warnings.push('There is no Client box, so no requests are sent. Add one and draw an arrow from it.');
  for (const c of clients) { const s = st.get(c.id); s.inR = offered.r / clients.length; s.inW = offered.w / clients.length; }

  const live = (e) => instances(e.to) > 0;
  /** The arrows a kind of request (r or w) leaves a box by, after the rules in the header. */
  function targets(id, kind) {
    const all = outs.get(id) || [];
    const wants = kind === 'r' ? 'read' : 'write';
    let pick = all.filter((e) => (e.kind === wants || e.kind === 'sync') && live(e));
    if (!pick.length) pick = all.filter((e) => e.kind !== 'async' && live(e));
    if (kind === 'r') {
      const c = pick.filter((e) => isCache(nodes.get(e.to).kind));
      if (c.length && c.length !== pick.length) pick = c;
      const rp = pick.filter((e) => nodes.get(e.to).kind === 'replica'); // reads go to a replica rather than the primary, while one is up
      if (rp.length && rp.length !== pick.length) pick = rp;
    } else { const d = pick.filter((e) => !isCache(nodes.get(e.to).kind)); if (d.length) pick = d; }
    return pick;
  }

  const queue = [...nodes.keys()].filter((id) => indeg.get(id) === 0);
  const seen = new Set();
  while (queue.length) {
    const id = queue.shift();
    seen.add(id);
    const n = nodes.get(id); const sp = specOf(n); const s = st.get(id); const k = instances(id);
    const hit = isCache(n.kind) ? ((cond.hit && cond.hit[n.kind] != null) ? cond.hit[n.kind] : sp.hit) : 0;
    const userR = sp.noReads ? 0 : s.inR; const userW = sp.noWrites ? 0 : s.inW;
    const load1 = n.kind === 'client' ? 0 : ((userR ? userR / sp.r : 0) + ((userW + s.bgW) ? (userW + s.bgW) / sp.w : 0));
    const util = n.kind === 'client' ? 0 : (k > 0 ? load1 / k : (s.inR + s.inW + s.bgW > 0 ? Infinity : 0));
    const serve = n.kind === 'client' ? 1 : (k === 0 ? 0 : (util > 1 ? 1 / util : 1));
    const ms = (cls) => {
      const base = cls === 'w' && sp.wms ? sp.wms : sp.ms;
      return k === 0 ? base : base * (util >= 1 ? 20 : 1 / (1 - Math.min(util, 0.95)));
    };
    const arrR = s.inR ? s.latR / s.inR : 0; const arrW = s.inW ? s.latW / s.inW : 0;
    const sR = s.inR * serve; const sW = s.inW * serve;
    let lostHere = (s.inR + s.inW) * (1 - serve);
    let completeR = 0; let completeW = 0; let fwdR = sR; let fwdW = sW;

    if (n.kind === 'client') { /* sends only */ }
    else if (isCache(n.kind)) { completeR = sR * hit; fwdR = sR - completeR; }
    else if (n.kind === 'db' || n.kind === 'storage') { completeR = sR; completeW = sW; fwdR = 0; fwdW = 0; }
    else if (n.kind === 'replica') { completeR = sR; fwdR = 0; lostHere += s.inW; fwdW = 0; }
    else if (n.kind === 'queue') { completeW = sW; lostHere += s.inR; fwdR = 0; fwdW = 0; }

    const send = (kind, amount, arrive) => {
      if (amount <= 0) return 0;
      const t = targets(id, kind);
      if (!t.length) return amount; // dead end: handled by the caller
      const total = t.reduce((a, e) => a + Math.max(1, instances(e.to)), 0);
      for (const e of t) {
        const part = amount * (Math.max(1, instances(e.to)) / total);
        const f = flow.get(e.id); const ts = st.get(e.to);
        if (kind === 'r') { f.r += part; ts.inR += part; ts.latR += part * (arrive + ms('r')); }
        else { f.w += part; ts.inW += part; ts.latW += part * (arrive + ms('w')); }
      }
      return 0;
    };
    let strandedR = 0; let strandedW = 0;
    if (n.kind !== 'db' && n.kind !== 'storage' && n.kind !== 'replica' && n.kind !== 'queue') {
      strandedR = send('r', fwdR, arrR); strandedW = send('w', fwdW, arrW);
      // A service with no onward arrow answers on its own; any other box with nowhere to send a request has failed it.
      if (n.kind === 'service') { completeR += strandedR; completeW += strandedW; } else { lostHere += strandedR + strandedW; if (n.kind !== 'client' && strandedR + strandedW > 0.5) warnings.push(`${n.label || specOf(n).label} has no arrow onward for some requests, so they stop there.`); }
    }
    // The background copy of the writes: along async arrows, and from a queue to whatever consumes it.
    const bgOut = (s.inW + s.bgW) * serve;
    for (const e of outs.get(id) || []) {
      if ((e.kind === 'async' || n.kind === 'queue') && live(e) && bgOut > 0) { flow.get(e.id).bg += bgOut; st.get(e.to).bgW += bgOut; }
    }

    done.r += completeR; done.w += completeW;
    done.lat += completeR * (arrR + ms('r')) + completeW * (arrW + ms('w'));
    const shown = n.kind === 'client' ? 0 : util;
    result.set(id, {
      id, kind: n.kind, label: n.label, instances: k, up: k > 0,
      inR: s.inR, inW: s.inW, bgW: s.bgW, util: shown, serve, lost: lostHere,
      status: n.kind === 'client' ? 'client' : k === 0 ? 'down' : (s.inR + s.inW + s.bgW === 0 ? 'idle' : shown > 1 ? 'over' : shown > HOT ? 'hot' : 'ok')
    });
    for (const e of outs.get(id) || []) { indeg.set(e.to, indeg.get(e.to) - 1); if (indeg.get(e.to) === 0) queue.push(e.to); }
  }
  for (const id of nodes.keys()) {
    if (!seen.has(id)) { warnings.push('Some boxes sit in a loop of arrows, which this test cannot follow. Break the loop (a cache or database rarely needs an arrow back).'); break; }
  }

  const completed = done.r + done.w;
  const total = offered.r + offered.w;
  const rows = [...result.values()];
  const worst = rows.filter((x) => x.kind !== 'client' && (x.status === 'over' || x.status === 'hot' || x.status === 'down')).sort((a, b) => (b.util === Infinity ? 1e9 : b.util) - (a.util === Infinity ? 1e9 : a.util))[0] || null;
  return {
    offered, completed: { r: done.r, w: done.w },
    success: total > 0 ? Math.min(1, completed / total) : 0,
    readSuccess: offered.r > 0 ? Math.min(1, done.r / offered.r) : 1,
    writeSuccess: offered.w > 0 ? Math.min(1, done.w / offered.w) : 1,
    ms: completed > 0 ? done.lat / completed : null,
    nodes: result, edges: flow, edgeList: edges.map((e) => ({ ...e, ...flow.get(e.id) })), bottleneck: worst, warnings: [...new Set(warnings)]
  };
}

function busiest(base, kind) {
  let best = null;
  for (const r of base.nodes.values()) if (r.kind === kind && (!best || r.inR + r.inW > best.inR + best.inW)) best = r;
  return best;
}

/** Does `scenario` make sense for this design (does it have the box the scenario is about)? */
export function applies(model, scenario) {
  return !scenario.needs || ((model && model.nodes) || []).some((n) => n.kind === scenario.needs);
}

/** Runs one scenario by id. `base` is the result of the normal run (it says which box is the busiest). */
export function runScenario(model, load, id, base) {
  const normal = base || simulate(model, load, {});
  if (id === 'normal') return normal;
  if (id === 'spike') return simulate(model, load, { mult: 3 });
  if (id === 'coldcache') return simulate(model, load, { hit: { cache: 0, cdn: 0 } });
  if (id === 'cachedown') return simulate(model, load, { down: new Set(model.nodes.filter((n) => n.kind === 'cache').map((n) => n.id)) });
  const kind = { appdies: 'service', dbdies: 'db', lbdies: 'lb' }[id];
  const target = busiest(normal, kind);
  if (!target) return normal;
  if (id === 'dbdies') return simulate(model, load, { down: new Set([target.id]) });
  return simulate(model, load, { lose: { [target.id]: 1 } });
}

/** The verdict on one result: `pass` (nothing noticeable), `degraded` (some requests fail), `down`. */
export function verdict(success) {
  return success >= 0.99 ? 'pass' : success >= 0.9 ? 'degraded' : 'down';
}

/** Total cost units of the design, one number so a cheaper design that still passes can be told from an expensive one. */
export function designCost(model) {
  return ((model && model.nodes) || []).reduce((n, node) => n + specOf(node).cost * instancesOf(node), 0);
}

/** Every applicable scenario run, with a score out of 100: the weighted average success, so the normal peak counts most. */
export function stressTest(model, load) {
  const base = simulate(model, load, {});
  const runs = SCENARIOS.map((s) => {
    if (!applies(model, s)) return { scenario: s, skipped: true };
    const sim = s.id === 'normal' ? base : runScenario(model, load, s.id, base);
    return { scenario: s, sim, verdict: verdict(sim.success), skipped: false };
  });
  const used = runs.filter((r) => !r.skipped);
  const weight = used.reduce((n, r) => n + r.scenario.weight, 0);
  const score = weight ? Math.round((100 * used.reduce((n, r) => n + r.scenario.weight * r.sim.success, 0)) / weight) : 0;
  return { runs, score, passed: used.filter((r) => r.verdict === 'pass').length, total: used.length, cost: designCost(model), base };
}

/**
 * What to try first, from the worst scenario: { text, lesson }. The advice follows from the box that gave out and what it was asked to do.
 */
export function advise(model, test) {
  const hasKind = (kind) => ((model && model.nodes) || []).some((n) => n.kind === kind);
  // The first scenario that fails, in the order a design should be fixed: the normal day, then the spike, then the failures.
  const worst = test.runs.find((r) => !r.skipped && r.verdict !== 'pass');
  if (!worst) return { text: 'Every scenario passes. Now try making it cheaper: take an instance away and see which scenario breaks first.', lesson: null };
  const b = worst.sim.bottleneck;
  const name = worst.scenario.name.toLowerCase();
  if (worst.sim.warnings.length && worst.sim.success === 0) return { text: worst.sim.warnings[0], lesson: null };
  if (!b) return { text: `In “${name}” requests are being lost without a box giving out. Check that every arrow leads somewhere that can answer.`, lesson: null };
  const label = b.label || SIM_KINDS[b.kind].label;
  const LESSON = {
    cache: 'backend/05-caching-and-performance/00-caching-fundamentals/README.md',
    replica: 'system-design/04-databases/20-read-replicas-replication-lag/README.md',
    lb: 'system-design/06-load-balancing/01-load-balancer-fundamentals/README.md',
    queue: 'system-design/10-messaging/02-message-queues-vs-event-streams/README.md'
  };
  if (b.status === 'down' || b.instances === 0) return { text: `In “${name}” the ${label} is a single point of failure: when its one instance stops, everything behind it is unreachable. Give it a second instance.`, lesson: LESSON.lb };
  if (b.kind === 'db' || b.kind === 'replica') {
    const writes = b.inW + b.bgW > b.inR / 4;
    if (writes) return { text: `In “${name}” the ${label} gives out under writes (it needs ${b.util.toFixed(1)}× its capacity). Send writes through a queue so they arrive evenly, or add instances to spread them.`, lesson: LESSON.queue };
    if (!hasKind('cache')) return { text: `In “${name}” the ${label} gives out under reads (it needs ${b.util.toFixed(1)}× its capacity). Put a Cache between the service and the database: most reads never reach it.`, lesson: LESSON.cache };
    if (!hasKind('replica')) return { text: `In “${name}” the ${label} gives out under reads even with a cache. Add a Read Replica and draw a “read” arrow from the service to it.`, lesson: LESSON.replica };
    return { text: `In “${name}” the ${label} still gives out (${b.util.toFixed(1)}× its capacity). Add instances to it, or another replica.`, lesson: LESSON.replica };
  }
  if (b.kind === 'cache') return { text: `In “${name}” the cache cannot keep up. Add instances to it.`, lesson: LESSON.cache };
  return { text: `In “${name}” the ${label} gives out (${b.util === Infinity ? 'it is down' : `needs ${b.util.toFixed(1)}× its capacity`}). Add instances${hasKind('lb') ? '' : ' and put a Load Balancer in front so traffic is shared'}.`, lesson: LESSON.lb };
}
