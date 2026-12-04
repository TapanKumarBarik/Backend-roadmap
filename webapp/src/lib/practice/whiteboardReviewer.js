// Pure rule-based system design whiteboard reviewer (no AI, zero cost).
// Evaluates a component-and-edge graph ({ nodes: [{ id, kind, label }], edges: [{ id, from, to, kind }] })
// against a problem's rubric and classifies findings as 'pass' (present), 'missing', or 'risky'.

export const COMPONENT_TYPES = [
  { kind: 'client', label: 'Client', short: 'Client' },
  { kind: 'cdn', label: 'CDN', short: 'CDN' },
  { kind: 'lb', label: 'Load Balancer', short: 'LB' },
  { kind: 'gateway', label: 'API Gateway', short: 'Gateway' },
  { kind: 'service', label: 'Service', short: 'Service' },
  { kind: 'cache', label: 'Cache', short: 'Cache' },
  { kind: 'db', label: 'Database', short: 'DB' },
  { kind: 'replica', label: 'Read Replica', short: 'Replica' },
  { kind: 'queue', label: 'Message Queue', short: 'Queue' },
  { kind: 'storage', label: 'Object Storage', short: 'Storage' }
];

export const EDGE_KINDS = [
  { kind: 'read', label: 'read' },
  { kind: 'write', label: 'write' },
  { kind: 'async', label: 'async' },
  { kind: 'sync', label: 'sync' }
];

function checkRule(model, rule) {
  const nodes = (model && model.nodes) || [];
  const edges = (model && model.edges) || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const countOf = (kind) => nodes.filter((n) => n.kind === kind).length;
  const hasEdge = (fromKind, toKind, edgeKind = null) => edges.some((e) => {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) return false;
    if (a.kind !== fromKind || b.kind !== toKind) return false;
    return edgeKind ? e.kind === edgeKind : true;
  });

  switch (rule.type) {
    case 'has_component': {
      const min = rule.min || 1;
      const n = countOf(rule.component);
      const ok = n >= min;
      return {
        id: rule.id,
        label: rule.label,
        status: ok ? 'pass' : (rule.severity || 'missing'),
        detail: ok ? rule.passText || `${rule.component} present.` : rule.failText,
        lesson: rule.lesson || null
      };
    }
    case 'edge_between': {
      const ok = hasEdge(rule.from, rule.to, rule.edgeKind || null);
      return {
        id: rule.id,
        label: rule.label,
        status: ok ? 'pass' : (rule.severity || 'missing'),
        detail: ok ? rule.passText || `Connected ${rule.from} -> ${rule.to}.` : rule.failText,
        lesson: rule.lesson || null
      };
    }
    case 'cache_before_db': {
      const hasCache = countOf('cache') >= 1;
      const connected = hasEdge('service', 'cache') || hasEdge('cache', 'db') || (hasEdge('service', 'cache') && hasEdge('service', 'db'));
      const ok = hasCache && connected;
      return {
        id: rule.id,
        label: rule.label,
        status: ok ? 'pass' : 'missing',
        detail: ok ? rule.passText || 'Cache is wired on the read/data path.' : rule.failText,
        lesson: rule.lesson || null
      };
    }
    case 'no_single_db': {
      const dbs = countOf('db');
      const replicas = countOf('replica');
      if (dbs === 0) {
        return { id: rule.id, label: rule.label, status: 'missing', detail: 'Add a Database for persistent storage.', lesson: rule.lesson || null };
      }
      const ok = dbs >= 2 || replicas >= 1;
      return {
        id: rule.id,
        label: rule.label,
        status: ok ? 'pass' : 'risky',
        detail: ok ? rule.passText || 'Database has redundancy / read replica.' : rule.failText,
        lesson: rule.lesson || null
      };
    }
    case 'writes_via_queue': {
      const ok = countOf('queue') >= 1 && (hasEdge('service', 'queue', 'async') || hasEdge('service', 'queue', 'write') || hasEdge('service', 'queue'));
      return {
        id: rule.id,
        label: rule.label,
        status: ok ? 'pass' : (rule.severity || 'risky'),
        detail: ok ? rule.passText || 'Writes/tasks flow asynchronously through a queue.' : rule.failText,
        lesson: rule.lesson || null
      };
    }
    default:
      return { id: rule.id, label: rule.label, status: 'missing', detail: rule.failText || 'Check not met.', lesson: rule.lesson || null };
  }
}

export function evaluateRubric(model, rubric = []) {
  const findings = rubric.map((r) => checkRule(model, r));
  return {
    findings,
    present: findings.filter((f) => f.status === 'pass'),
    missing: findings.filter((f) => f.status === 'missing'),
    risky: findings.filter((f) => f.status === 'risky')
  };
}
