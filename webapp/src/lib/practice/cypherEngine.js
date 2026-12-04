// Pure JavaScript Cypher subset interpreter for the OpenAlex sample graph and Cypher practice problems.
// Supports read-only MATCH, OPTIONAL MATCH, WHERE, WITH, UNWIND, RETURN [DISTINCT],
// aggregations (count, collect, sum, avg, min, max), ORDER BY, SKIP, and LIMIT.

const UNSUPPORTED_RE = /\b(CREATE|MERGE|SET|DELETE|DETACH|REMOVE|CALL|LOAD\s+CSV|FOREACH|UNION|PROFILE|EXPLAIN|SHOW|DROP|ALTER)\b/i;

function stripComments(src) {
  return String(src || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/^\s*--[^\n]*/gm, '')
    .trim();
}

/** True when a Cypher fence fits the supported read-only browser subset. */
export function isSupportedCypher(code) {
  const cleaned = stripComments(code).replace(/;\s*$/, '').trim();
  if (!cleaned) return false;
  if (UNSUPPORTED_RE.test(cleaned)) return false;
  if (/\$[A-Za-z_]\w*/.test(cleaned)) return false; // parameterized queries need bound params
  if (!/\bMATCH\b/i.test(cleaned) || !/\bRETURN\b/i.test(cleaned)) return false;
  if (/\bshortestPath\b/i.test(cleaned)) return false;
  try {
    const clauses = splitClauses(cleaned);
    return clauses.some((c) => c.type === 'RETURN');
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ tokenizer & clause splitter */

function splitTopLevel(str, delimChar = ',') {
  const parts = [];
  let cur = '';
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  let quote = null;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      cur += ch;
      if (ch === '\\' && i + 1 < str.length) { cur += str[++i]; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '\'' || ch === '"') { quote = ch; cur += ch; continue; }
    if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen -= 1;
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']') depthBracket -= 1;
    else if (ch === '{') depthBrace += 1;
    else if (ch === '}') depthBrace -= 1;
    if (ch === delimChar && depthParen === 0 && depthBracket === 0 && depthBrace === 0) {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

const CLAUSE_KEYWORDS = ['OPTIONAL MATCH', 'MATCH', 'WHERE', 'WITH', 'UNWIND', 'RETURN', 'ORDER BY', 'SKIP', 'LIMIT'];

function splitClauses(query) {
  const upper = query.toUpperCase();
  const hits = [];
  let depth = 0;
  let quote = null;
  for (let i = 0; i < query.length; i += 1) {
    const ch = query[i];
    if (quote) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '\'' || ch === '"') { quote = ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') { depth += 1; continue; }
    if (ch === ')' || ch === ']' || ch === '}') { depth -= 1; continue; }
    if (depth !== 0) continue;

    for (const kw of CLAUSE_KEYWORDS) {
      if (upper.startsWith(kw, i)) {
        const prevOk = i === 0 || /\s/.test(query[i - 1]);
        const nextOk = i + kw.length === query.length || /[\s(]/.test(query[i + kw.length]);
        if (prevOk && nextOk) {
          if (kw === 'WITH' && /\b(?:STARTS|ENDS)\s+$/i.test(upper.slice(0, i))) continue;
          hits.push({ type: kw, start: i, bodyStart: i + kw.length });
          i += kw.length - 1;
          break;
        }
      }
    }
  }
  if (!hits.length) throw new Error('Expected a MATCH ... RETURN query.');
  return hits.map((h, idx) => ({
    type: h.type,
    body: query.slice(h.bodyStart, idx + 1 < hits.length ? hits[idx + 1].start : query.length).trim()
  }));
}

/* ------------------------------------------------------------------ expression parser/evaluator */

function tokenizeExpr(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i += 1; continue; }
    const two = src.slice(i, i + 2);
    if (['<>', '!=', '<=', '>=', '=~'].includes(two)) { tokens.push({ t: 'op', v: two }); i += 2; continue; }
    if ('(),.[]:+-*/%<>='.includes(src[i])) { tokens.push({ t: src[i], v: src[i] }); i += 1; continue; }
    if (src[i] === '\'' || src[i] === '"') {
      const q = src[i++];
      let str = '';
      while (i < src.length && src[i] !== q) {
        if (src[i] === '\\' && i + 1 < src.length) { str += src[++i]; i += 1; }
        else str += src[i++];
      }
      if (src[i] !== q) throw new Error('Unterminated string literal');
      i += 1;
      tokens.push({ t: 'str', v: str });
      continue;
    }
    if (/\d/.test(src[i])) {
      let num = '';
      while (i < src.length && /[\d.]/.test(src[i])) num += src[i++];
      tokens.push({ t: 'num', v: Number(num) });
      continue;
    }
    if (/[A-Za-z_]/.test(src[i])) {
      let id = '';
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
      const up = id.toUpperCase();
      if (up === 'TRUE') tokens.push({ t: 'bool', v: true });
      else if (up === 'FALSE') tokens.push({ t: 'bool', v: false });
      else if (up === 'NULL') tokens.push({ t: 'null', v: null });
      else tokens.push({ t: 'id', v: id, up });
      continue;
    }
    throw new Error(`Unexpected character "${src[i]}" in expression`);
  }
  return tokens;
}

function parseExpr(src) {
  const tokens = tokenizeExpr(src);
  let pos = 0;
  const peek = (k = 0) => tokens[pos + k] || null;
  const next = () => tokens[pos++] || null;
  const matchId = (...ups) => {
    const tok = peek();
    if (tok && tok.t === 'id' && ups.includes(tok.up)) { pos += 1; return tok.up; }
    return null;
  };

  function parseOr() {
    let left = parseAnd();
    while (matchId('OR')) left = { k: 'or', l: left, r: parseAnd() };
    return left;
  }
  function parseAnd() {
    let left = parseNot();
    while (matchId('AND')) left = { k: 'and', l: left, r: parseNot() };
    return left;
  }
  function parseNot() {
    if (matchId('NOT')) return { k: 'not', x: parseNot() };
    return parseCmp();
  }
  function parseCmp() {
    const left = parseAdd();
    const tok = peek();
    if (!tok) return left;
    if (tok.t === 'op' || ['<', '>', '='].includes(tok.t) || (tok.t === 'id' && tok.up === '=')) {
      if (['<>', '!=', '<=', '>=', '=', '<', '>'].includes(tok.v)) {
        next();
        return { k: 'cmp', op: tok.v, l: left, r: parseAdd() };
      }
    }
    if (tok.t === 'id' && tok.up === 'IS') {
      next();
      const isNot = Boolean(matchId('NOT'));
      if (!matchId('NULL')) throw new Error('Expected NULL after IS');
      return { k: 'isnull', not: isNot, x: left };
    }
    if (tok.t === 'id' && tok.up === 'IN') {
      next();
      return { k: 'in', l: left, r: parseAdd() };
    }
    if (tok.t === 'id' && tok.up === 'CONTAINS') {
      next();
      return { k: 'strOp', op: 'CONTAINS', l: left, r: parseAdd() };
    }
    if (tok.t === 'id' && (tok.up === 'STARTS' || tok.up === 'ENDS')) {
      const dir = tok.up;
      next();
      if (!matchId('WITH')) throw new Error(`Expected WITH after ${dir}`);
      return { k: 'strOp', op: `${dir} WITH`, l: left, r: parseAdd() };
    }
    return left;
  }
  function parseAdd() {
    let left = parseMul();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().v;
      left = { k: 'bin', op, l: left, r: parseMul() };
    }
    return left;
  }
  function parseMul() {
    let left = parseUnary();
    while (peek() && (peek().t === '*' || peek().t === '/' || peek().t === '%')) {
      const op = next().v;
      left = { k: 'bin', op, l: left, r: parseUnary() };
    }
    return left;
  }
  function parseUnary() {
    if (peek() && peek().t === '-') { next(); return { k: 'neg', x: parseUnary() }; }
    return parsePostfix();
  }
  function parsePostfix() {
    let base = parsePrimary();
    while (peek() && (peek().t === '.' || peek().t === '[')) {
      if (peek().t === '.') {
        next();
        const prop = next();
        if (!prop || prop.t !== 'id') throw new Error('Expected property name after "."');
        base = { k: 'prop', obj: base, key: prop.v };
      } else {
        next();
        const idx = parseOr();
        if (!peek() || peek().t !== ']') throw new Error('Expected "]"');
        next();
        base = { k: 'index', obj: base, idx };
      }
    }
    return base;
  }
  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.t === 'str' || tok.t === 'num' || tok.t === 'bool' || tok.t === 'null') {
      next();
      return { k: 'lit', v: tok.v };
    }
    if (tok.t === '(') {
      next();
      const e = parseOr();
      if (!peek() || peek().t !== ')') throw new Error('Expected ")"');
      next();
      return e;
    }
    if (tok.t === '[') {
      next();
      const items = [];
      while (peek() && peek().t !== ']') {
        items.push(parseOr());
        if (peek() && peek().t === ',') next();
        else break;
      }
      if (!peek() || peek().t !== ']') throw new Error('Expected "]"');
      next();
      return { k: 'list', items };
    }
    if (tok.t === 'id') {
      next();
      if (peek() && peek().t === '(') {
        next();
        let distinct = false;
        if (matchId('DISTINCT')) distinct = true;
        const args = [];
        if (peek() && peek().t === '*') {
          next();
          args.push({ k: 'star' });
        } else if (peek() && peek().t !== ')') {
          while (true) {
            args.push(parseOr());
            if (peek() && peek().t === ',') next();
            else break;
          }
        }
        if (!peek() || peek().t !== ')') throw new Error(`Expected ")" after ${tok.v}(...)`);
        next();
        return { k: 'call', name: tok.up, distinct, args };
      }
      return { k: 'var', name: tok.v };
    }
    throw new Error(`Unexpected token "${tok.v}"`);
  }

  const ast = parseOr();
  if (pos < tokens.length) throw new Error(`Unexpected token "${tokens[pos].v}"`);
  return ast;
}

const AGG_FUNCS = new Set(['COUNT', 'COLLECT', 'SUM', 'AVG', 'MIN', 'MAX']);

function hasAggregate(ast) {
  if (!ast || typeof ast !== 'object') return false;
  if (ast.k === 'call' && AGG_FUNCS.has(ast.name)) return true;
  return Object.values(ast).some((v) => (Array.isArray(v) ? v.some(hasAggregate) : hasAggregate(v)));
}

function propOf(val, key) {
  if (val == null) return null;
  if (val.properties && key in val.properties) return val.properties[key];
  if (typeof val === 'object' && key in val) return val[key];
  return null;
}

function toDisplay(val) {
  if (val && typeof val === 'object' && !Array.isArray(val) && 'properties' in val) {
    return val.properties;
  }
  return val;
}

function evalScalar(ast, row) {
  switch (ast.k) {
    case 'lit': return ast.v;
    case 'var': return ast.name in row ? row[ast.name] : null;
    case 'list': return ast.items.map((x) => evalScalar(x, row));
    case 'prop': return propOf(evalScalar(ast.obj, row), ast.key);
    case 'index': {
      const obj = evalScalar(ast.obj, row);
      const idx = evalScalar(ast.idx, row);
      return obj != null && idx != null ? (obj[idx] ?? null) : null;
    }
    case 'neg': {
      const v = evalScalar(ast.x, row);
      return v == null ? null : -Number(v);
    }
    case 'not': {
      const v = evalScalar(ast.x, row);
      return v == null ? null : !v;
    }
    case 'and': {
      const l = evalScalar(ast.l, row);
      if (l === false) return false;
      const r = evalScalar(ast.r, row);
      if (r === false) return false;
      if (l == null || r == null) return null;
      return Boolean(l && r);
    }
    case 'or': {
      const l = evalScalar(ast.l, row);
      if (l === true) return true;
      const r = evalScalar(ast.r, row);
      if (r === true) return true;
      if (l == null || r == null) return null;
      return Boolean(l || r);
    }
    case 'isnull': {
      const v = evalScalar(ast.x, row);
      return ast.not ? v !== null && v !== undefined : v === null || v === undefined;
    }
    case 'in': {
      const l = evalScalar(ast.l, row);
      const r = evalScalar(ast.r, row);
      if (!Array.isArray(r)) return null;
      return r.some((x) => x === l);
    }
    case 'strOp': {
      const l = evalScalar(ast.l, row);
      const r = evalScalar(ast.r, row);
      if (typeof l !== 'string' || typeof r !== 'string') return false;
      if (ast.op === 'CONTAINS') return l.includes(r);
      if (ast.op === 'STARTS WITH') return l.startsWith(r);
      if (ast.op === 'ENDS WITH') return l.endsWith(r);
      return false;
    }
    case 'cmp': {
      const l = evalScalar(ast.l, row);
      const r = evalScalar(ast.r, row);
      if (l == null || r == null) return null;
      switch (ast.op) {
        case '=': return l === r;
        case '<>': case '!=': return l !== r;
        case '<': return l < r;
        case '<=': return l <= r;
        case '>': return l > r;
        case '>=': return l >= r;
        default: return false;
      }
    }
    case 'bin': {
      const l = evalScalar(ast.l, row);
      const r = evalScalar(ast.r, row);
      if (l == null || r == null) return null;
      if (ast.op === '+') return (typeof l === 'string' || typeof r === 'string') ? String(l) + String(r) : Number(l) + Number(r);
      if (ast.op === '-') return Number(l) - Number(r);
      if (ast.op === '*') return Number(l) * Number(r);
      if (ast.op === '/') return Number(r) === 0 ? null : Number(l) / Number(r);
      if (ast.op === '%') return Number(l) % Number(r);
      return null;
    }
    case 'call': {
      const args = ast.args.map((a) => (a.k === 'star' ? '*' : evalScalar(a, row)));
      switch (ast.name) {
        case 'TOLOWER': return typeof args[0] === 'string' ? args[0].toLowerCase() : null;
        case 'TOUPPER': return typeof args[0] === 'string' ? args[0].toUpperCase() : null;
        case 'SIZE': case 'LENGTH': return args[0] == null ? null : args[0].length ?? null;
        case 'COALESCE': return args.find((a) => a !== null && a !== undefined) ?? null;
        case 'LABELS': return args[0] && Array.isArray(args[0].labels) ? args[0].labels : [];
        case 'TYPE': return args[0] && args[0].type ? args[0].type : null;
        case 'ID': return args[0] && args[0].id != null ? args[0].id : null;
        case 'PROPERTIES': return args[0] && args[0].properties ? args[0].properties : {};
        case 'ROUND': return args[0] == null ? null : Math.round(Number(args[0]));
        case 'TOINTEGER': return args[0] == null ? null : parseInt(args[0], 10);
        case 'TOFLOAT': return args[0] == null ? null : parseFloat(args[0]);
        default: throw new Error(`Unsupported function ${ast.name}()`);
      }
    }
    default:
      return null;
  }
}

function evalAggExpr(ast, rows) {
  if (ast.k === 'call' && AGG_FUNCS.has(ast.name)) {
    const arg = ast.args[0];
    if (ast.name === 'COUNT') {
      if (arg && arg.k === 'star') return rows.length;
      const vals = rows.map((r) => evalScalar(arg, r)).filter((v) => v !== null && v !== undefined);
      if (!ast.distinct) return vals.length;
      return new Set(vals.map((v) => (v && v.id ? `id:${v.id}` : JSON.stringify(v)))).size;
    }
    const vals = rows.map((r) => evalScalar(arg, r)).filter((v) => v !== null && v !== undefined);
    if (ast.name === 'COLLECT') {
      const list = vals.map(toDisplay);
      if (!ast.distinct) return list;
      const seen = new Set();
      return list.filter((v) => {
        const k = JSON.stringify(v);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
    const nums = vals.map(Number).filter((n) => !Number.isNaN(n));
    if (ast.name === 'SUM') return nums.reduce((a, b) => a + b, 0);
    if (ast.name === 'AVG') return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    if (ast.name === 'MIN') return vals.length ? vals.reduce((a, b) => (a < b ? a : b)) : null;
    if (ast.name === 'MAX') return vals.length ? vals.reduce((a, b) => (a > b ? a : b)) : null;
  }
  if (ast.k === 'bin') {
    const l = evalAggExpr(ast.l, rows);
    const r = evalAggExpr(ast.r, rows);
    if (l == null || r == null) return null;
    if (ast.op === '+') return Number(l) + Number(r);
    if (ast.op === '-') return Number(l) - Number(r);
    if (ast.op === '*') return Number(l) * Number(r);
    if (ast.op === '/') return Number(r) === 0 ? null : Number(l) / Number(r);
  }
  return evalScalar(ast, rows[0] || {});
}

/* ------------------------------------------------------------------ pattern matching */

function parsePropsLiteral(raw) {
  if (!raw) return null;
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return {};
  const out = {};
  for (const pair of splitTopLevel(inner, ',')) {
    const idx = pair.indexOf(':');
    if (idx === -1) throw new Error(`Invalid property map "${raw}"`);
    const key = pair.slice(0, idx).trim();
    const valAst = parseExpr(pair.slice(idx + 1).trim());
    out[key] = evalScalar(valAst, {});
  }
  return out;
}

function parseNodeSpec(raw) {
  let s = raw.trim();
  if (!s.startsWith('(') || !s.endsWith(')')) throw new Error(`Invalid node pattern "${raw}"`);
  s = s.slice(1, -1).trim();
  let props = null;
  const braceIdx = s.indexOf('{');
  if (braceIdx !== -1) {
    props = parsePropsLiteral(s.slice(braceIdx));
    s = s.slice(0, braceIdx).trim();
  }
  const parts = s ? s.split(':').map((p) => p.trim()) : [''];
  const variable = parts[0] || null;
  const labels = parts.slice(1).filter(Boolean);
  return { variable, labels, props };
}

function parseRelSpec(raw) {
  const s = raw.trim();
  let dir = 'both';
  let inner = s;
  if (s.startsWith('<-') && s.endsWith('-')) { dir = 'in'; inner = s.slice(2, -1); }
  else if (s.startsWith('-') && s.endsWith('->')) { dir = 'out'; inner = s.slice(1, -2); }
  else if (s.startsWith('-') && s.endsWith('-')) { dir = 'both'; inner = s.slice(1, -1); }
  else throw new Error(`Invalid relationship pattern "${raw}"`);

  inner = inner.trim();
  let variable = null;
  let types = [];
  let minHops = 1;
  let maxHops = 1;
  let props = null;

  if (inner.startsWith('[') && inner.endsWith(']')) {
    let body = inner.slice(1, -1).trim();
    const braceIdx = body.indexOf('{');
    if (braceIdx !== -1) {
      props = parsePropsLiteral(body.slice(braceIdx));
      body = body.slice(0, braceIdx).trim();
    }
    const starMatch = body.match(/\*(\d+)?(?:\.\.(\d+))?$/);
    if (starMatch) {
      minHops = starMatch[1] ? Number(starMatch[1]) : 1;
      maxHops = starMatch[2] ? Number(starMatch[2]) : (starMatch[1] ? Number(starMatch[1]) : 5);
      body = body.slice(0, starMatch.index).trim();
    }
    if (body) {
      const colonIdx = body.indexOf(':');
      if (colonIdx === -1) {
        variable = body.trim() || null;
      } else {
        variable = body.slice(0, colonIdx).trim() || null;
        types = body.slice(colonIdx + 1).split('|').map((t) => t.trim().replace(/^:/, '')).filter(Boolean);
      }
    }
  }
  return { dir, variable, types, minHops, maxHops, props };
}

function parsePatternChain(raw) {
  const s = raw.trim();
  const nodes = [];
  const rels = [];
  let i = 0;

  function readParen() {
    let depth = 0;
    let quote = null;
    const start = i;
    while (i < s.length) {
      const ch = s[i++];
      if (quote) { if (ch === quote) quote = null; continue; }
      if (ch === '\'' || ch === '"') { quote = ch; continue; }
      if (ch === '(') depth += 1;
      else if (ch === ')') { depth -= 1; if (depth === 0) break; }
    }
    return s.slice(start, i);
  }

  nodes.push(parseNodeSpec(readParen()));
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (i >= s.length) break;
    const relStart = i;
    let depth = 0;
    let quote = null;
    while (i < s.length) {
      const ch = s[i];
      if (quote) { if (ch === quote) quote = null; i += 1; continue; }
      if (ch === '\'' || ch === '"') { quote = ch; i += 1; continue; }
      if (ch === '[') depth += 1;
      else if (ch === ']') depth -= 1;
      else if (ch === '(' && depth === 0) break;
      i += 1;
    }
    rels.push(parseRelSpec(s.slice(relStart, i)));
    if (i < s.length) nodes.push(parseNodeSpec(readParen()));
  }
  return { nodes, rels };
}

function nodeMatches(node, spec, bound) {
  if (spec.variable && spec.variable in bound) {
    if (!bound[spec.variable] || bound[spec.variable].id !== node.id) return false;
  }
  for (const lbl of spec.labels) {
    if (!node.labels.includes(lbl)) return false;
  }
  if (spec.props) {
    for (const [k, v] of Object.entries(spec.props)) {
      if (node.properties[k] !== v) return false;
    }
  }
  return true;
}

function relMatches(rel, spec) {
  if (spec.types.length && !spec.types.includes(rel.type)) return false;
  if (spec.props) {
    for (const [k, v] of Object.entries(spec.props)) {
      if (rel.properties[k] !== v) return false;
    }
  }
  return true;
}

function matchChain(graph, chain, initialBinding) {
  const { nodes: nodeSpecs, rels: relSpecs } = chain;
  let states = [{ binding: { ...initialBinding }, matchedNodes: [], matchedRels: [] }];

  // Match first node
  const firstSpec = nodeSpecs[0];
  states = states.flatMap((st) => {
    const candidates = firstSpec.variable && st.binding[firstSpec.variable]
      ? [st.binding[firstSpec.variable]]
      : graph.nodes;
    return candidates
      .filter((n) => nodeMatches(n, firstSpec, st.binding))
      .map((n) => ({
        binding: firstSpec.variable ? { ...st.binding, [firstSpec.variable]: n } : { ...st.binding },
        matchedNodes: [...st.matchedNodes, n],
        matchedRels: st.matchedRels,
        lastNode: n
      }));
  });

  for (let idx = 0; idx < relSpecs.length; idx += 1) {
    const relSpec = relSpecs[idx];
    const targetSpec = nodeSpecs[idx + 1];
    const nextStates = [];

    for (const st of states) {
      if (relSpec.minHops === 1 && relSpec.maxHops === 1) {
        const edges = graph.edgesFrom(st.lastNode.id, relSpec.dir);
        for (const { rel, nextNode } of edges) {
          if (!relMatches(rel, relSpec)) continue;
          if (relSpec.variable && relSpec.variable in st.binding && st.binding[relSpec.variable].id !== rel.id) continue;
          if (!nodeMatches(nextNode, targetSpec, st.binding)) continue;
          const nextBinding = { ...st.binding };
          if (relSpec.variable) nextBinding[relSpec.variable] = rel;
          if (targetSpec.variable) nextBinding[targetSpec.variable] = nextNode;
          nextStates.push({
            binding: nextBinding,
            matchedNodes: [...st.matchedNodes, nextNode],
            matchedRels: [...st.matchedRels, rel],
            lastNode: nextNode
          });
        }
      } else {
        // Variable-length path BFS
        const queue = [{ node: st.lastNode, depth: 0, usedRelIds: new Set(), pathRels: [], pathNodes: [] }];
        while (queue.length) {
          const cur = queue.shift();
          if (cur.depth >= relSpec.minHops && nodeMatches(cur.node, targetSpec, st.binding)) {
            const nextBinding = { ...st.binding };
            if (relSpec.variable) nextBinding[relSpec.variable] = cur.pathRels;
            if (targetSpec.variable) nextBinding[targetSpec.variable] = cur.node;
            nextStates.push({
              binding: nextBinding,
              matchedNodes: [...st.matchedNodes, ...cur.pathNodes],
              matchedRels: [...st.matchedRels, ...cur.pathRels],
              lastNode: cur.node
            });
          }
          if (cur.depth >= relSpec.maxHops) continue;
          for (const { rel, nextNode } of graph.edgesFrom(cur.node.id, relSpec.dir)) {
            if (cur.usedRelIds.has(rel.id) || !relMatches(rel, relSpec)) continue;
            const used = new Set(cur.usedRelIds);
            used.add(rel.id);
            queue.push({
              node: nextNode,
              depth: cur.depth + 1,
              usedRelIds: used,
              pathRels: [...cur.pathRels, rel],
              pathNodes: [...cur.pathNodes, nextNode]
            });
          }
        }
      }
    }
    states = nextStates;
  }

  return states;
}

function buildGraphIndex(raw) {
  const nodes = (raw && raw.nodes) || [];
  const relationships = (raw && raw.relationships) || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const outAdj = new Map();
  const inAdj = new Map();
  for (const rel of relationships) {
    const s = byId.get(rel.start);
    const e = byId.get(rel.end);
    if (!s || !e) continue;
    if (!outAdj.has(s.id)) outAdj.set(s.id, []);
    if (!inAdj.has(e.id)) inAdj.set(e.id, []);
    outAdj.get(s.id).push({ rel, nextNode: e });
    inAdj.get(e.id).push({ rel, nextNode: s });
  }
  return {
    nodes,
    relationships,
    edgesFrom(nodeId, dir) {
      if (dir === 'out') return outAdj.get(nodeId) || [];
      if (dir === 'in') return inAdj.get(nodeId) || [];
      return [...(outAdj.get(nodeId) || []), ...(inAdj.get(nodeId) || [])];
    }
  };
}

/* ------------------------------------------------------------------ projection, grouping & sorting */

function parseReturnItems(body) {
  let rest = body.trim();
  let distinct = false;
  if (/^DISTINCT\b/i.test(rest)) {
    distinct = true;
    rest = rest.slice(8).trim();
  }
  const items = splitTopLevel(rest, ',').map((part) => {
    const asMatch = part.match(/^([\s\S]+?)\s+AS\s+([A-Za-z_][A-Za-z0-9_]*)$/i);
    const exprStr = asMatch ? asMatch[1].trim() : part.trim();
    const alias = asMatch ? asMatch[2].trim() : exprStr;
    return { alias, expr: parseExpr(exprStr), isAgg: false };
  });
  for (const item of items) item.isAgg = hasAggregate(item.expr);
  return { distinct, items };
}

function projectRows(rows, spec) {
  const { distinct, items } = spec;
  const anyAgg = items.some((i) => i.isAgg);
  let outRows;

  if (anyAgg) {
    const groupKeys = items.filter((i) => !i.isAgg);
    const groups = new Map();
    for (const row of rows) {
      const keyVals = groupKeys.map((g) => evalScalar(g.expr, row));
      const key = JSON.stringify(keyVals.map(toDisplay));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    if (groups.size === 0 && groupKeys.length === 0) {
      groups.set('[]', []);
    }
    outRows = [];
    for (const groupRows of groups.values()) {
      const obj = {};
      for (const item of items) {
        obj[item.alias] = item.isAgg ? evalAggExpr(item.expr, groupRows) : evalScalar(item.expr, groupRows[0]);
      }
      outRows.push(obj);
    }
  } else {
    outRows = rows.map((row) => {
      const obj = {};
      for (const item of items) obj[item.alias] = evalScalar(item.expr, row);
      return obj;
    });
  }

  if (distinct) {
    const seen = new Set();
    outRows = outRows.filter((r) => {
      const k = JSON.stringify(items.map((i) => toDisplay(r[i.alias])));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  return outRows;
}

function applyOrderBy(rows, body) {
  const specs = splitTopLevel(body, ',').map((part) => {
    const m = part.match(/^([\s\S]+?)\s+(ASC|DESC)$/i);
    return {
      expr: parseExpr(m ? m[1].trim() : part.trim()),
      desc: Boolean(m && m[2].toUpperCase() === 'DESC')
    };
  });
  return [...rows].sort((a, b) => {
    for (const s of specs) {
      const av = evalScalar(s.expr, a);
      const bv = evalScalar(s.expr, b);
      if (av === bv) continue;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = av < bv ? -1 : 1;
      return s.desc ? -cmp : cmp;
    }
    return 0;
  });
}

/* ------------------------------------------------------------------ public runner */

/**
 * Execute a read-only Cypher query against `rawGraph` (`{ nodes, relationships }`).
 * Returns `{ columns, rows, graph: { nodes, edges }, truncated, ms }` or `{ error }`.
 */
export function runCypher(rawGraph, query, { maxRows = 200 } = {}) {
  const t0 = performance.now();
  try {
    const cleaned = stripComments(query).replace(/;\s*$/, '').trim();
    if (!cleaned) return { error: 'Enter a Cypher query.' };
    if (UNSUPPORTED_RE.test(cleaned)) {
      return { error: 'Only read-only queries (MATCH, OPTIONAL MATCH, WHERE, WITH, RETURN, ORDER BY, LIMIT) are supported in the browser.' };
    }
    if (/\$[A-Za-z_]\w*/.test(cleaned)) {
      return { error: 'Parameterized queries ($param) are not supported in the browser playground — replace $param with a literal value.' };
    }

    const clauses = splitClauses(cleaned);
    const graph = buildGraphIndex(rawGraph);
    let contexts = [{ binding: {}, matchedNodes: [], matchedRels: [] }];
    let projected = null;
    let columns = [];

    for (let idx = 0; idx < clauses.length; idx += 1) {
      const clause = clauses[idx];

      if (clause.type === 'MATCH' || clause.type === 'OPTIONAL MATCH') {
        const optional = clause.type === 'OPTIONAL MATCH';
        const patterns = splitTopLevel(clause.body, ',').map(parsePatternChain);
        const nextContexts = [];
        for (const ctx of contexts) {
          let sub = [ctx];
          for (const pat of patterns) {
            sub = sub.flatMap((s) => matchChain(graph, pat, s.binding).map((m) => ({
              binding: m.binding,
              matchedNodes: [...s.matchedNodes, ...m.matchedNodes],
              matchedRels: [...s.matchedRels, ...m.matchedRels]
            })));
          }
          if (sub.length > 0) {
            nextContexts.push(...sub);
          } else if (optional) {
            const nullBinding = { ...ctx.binding };
            for (const pat of patterns) {
              for (const n of pat.nodes) if (n.variable && !(n.variable in nullBinding)) nullBinding[n.variable] = null;
              for (const r of pat.rels) if (r.variable && !(r.variable in nullBinding)) nullBinding[r.variable] = null;
            }
            nextContexts.push({ ...ctx, binding: nullBinding });
          }
        }
        contexts = nextContexts;
      } else if (clause.type === 'WHERE') {
        const pred = parseExpr(clause.body);
        if (projected) {
          projected = projected.filter((r) => Boolean(evalScalar(pred, r)));
        } else {
          contexts = contexts.filter((ctx) => Boolean(evalScalar(pred, ctx.binding)));
        }
      } else if (clause.type === 'UNWIND') {
        const m = clause.body.match(/^([\s\S]+?)\s+AS\s+([A-Za-z_][A-Za-z0-9_]*)$/i);
        if (!m) throw new Error('UNWIND requires "UNWIND <expr> AS <var>"');
        const expr = parseExpr(m[1]);
        const varName = m[2];
        contexts = contexts.flatMap((ctx) => {
          const val = evalScalar(expr, ctx.binding);
          return Array.isArray(val)
            ? val.map((item) => ({ ...ctx, binding: { ...ctx.binding, [varName]: item } }))
            : [];
        });
      } else if (clause.type === 'WITH') {
        const spec = parseReturnItems(clause.body);
        const rows = contexts.map((c) => c.binding);
        let out = projectRows(rows, spec);
        // Carry over matched nodes/rels for graph view
        const allNodes = contexts.flatMap((c) => c.matchedNodes);
        const allRels = contexts.flatMap((c) => c.matchedRels);
        // Apply immediate ORDER BY / SKIP / LIMIT / WHERE after WITH if present
        while (idx + 1 < clauses.length && ['ORDER BY', 'SKIP', 'LIMIT', 'WHERE'].includes(clauses[idx + 1].type)) {
          const next = clauses[++idx];
          if (next.type === 'WHERE') {
            const pred = parseExpr(next.body);
            out = out.filter((r) => Boolean(evalScalar(pred, r)));
          } else if (next.type === 'ORDER BY') {
            out = applyOrderBy(out, next.body);
          } else if (next.type === 'SKIP') {
            out = out.slice(Math.max(0, Number(evalScalar(parseExpr(next.body), {})) || 0));
          } else if (next.type === 'LIMIT') {
            out = out.slice(0, Math.max(0, Number(evalScalar(parseExpr(next.body), {})) || 0));
          }
        }
        contexts = out.map((r) => ({ binding: r, matchedNodes: allNodes, matchedRels: allRels }));
      } else if (clause.type === 'RETURN') {
        const spec = parseReturnItems(clause.body);
        columns = spec.items.map((i) => i.alias);
        const rows = contexts.map((c) => c.binding);
        projected = projectRows(rows, spec);
      } else if (clause.type === 'ORDER BY') {
        if (!projected) throw new Error('ORDER BY must follow RETURN or WITH');
        projected = applyOrderBy(projected, clause.body);
      } else if (clause.type === 'SKIP') {
        if (!projected) throw new Error('SKIP must follow RETURN or WITH');
        const n = Math.max(0, Number(evalScalar(parseExpr(clause.body), {})) || 0);
        projected = projected.slice(n);
      } else if (clause.type === 'LIMIT') {
        if (!projected) throw new Error('LIMIT must follow RETURN or WITH');
        const n = Math.max(0, Number(evalScalar(parseExpr(clause.body), {})) || 0);
        projected = projected.slice(0, n);
      }
    }

    if (!projected) return { error: 'Query must end with a RETURN clause.' };

    const truncated = projected.length > maxRows;
    const sliced = truncated ? projected.slice(0, maxRows) : projected;
    const rows = sliced.map((r) => columns.map((c) => toDisplay(r[c])));

    // Collect unique matched nodes & edges for the visual graph view
    const nodeMap = new Map();
    const edgeMap = new Map();
    for (const ctx of contexts) {
      for (const n of ctx.matchedNodes) {
        if (nodeMap.size < 40 && !nodeMap.has(n.id)) nodeMap.set(n.id, n);
      }
      for (const e of ctx.matchedRels) {
        if (edgeMap.size < 80 && !edgeMap.has(e.id)) edgeMap.set(e.id, e);
      }
    }
    const edges = [...edgeMap.values()].filter((e) => nodeMap.has(e.start) && nodeMap.has(e.end));

    return {
      columns,
      rows,
      graph: { nodes: [...nodeMap.values()], edges },
      truncated,
      ms: Math.round(performance.now() - t0)
    };
  } catch (err) {
    return { error: err && err.message ? err.message : 'Could not run Cypher query.' };
  }
}

/** Summarize node labels and relationship types of a graph for the schema sidebar. */
export function cypherSchemaSummary(rawGraph) {
  const labels = new Map();
  for (const n of (rawGraph && rawGraph.nodes) || []) {
    for (const lbl of n.labels || []) {
      if (!labels.has(lbl)) labels.set(lbl, { label: lbl, count: 0, keys: new Set(), sample: [] });
      const entry = labels.get(lbl);
      entry.count += 1;
      for (const k of Object.keys(n.properties || {})) entry.keys.add(k);
      if (entry.sample.length < 3) entry.sample.push(n.properties);
    }
  }
  const rels = new Map();
  for (const r of (rawGraph && rawGraph.relationships) || []) {
    rels.set(r.type, (rels.get(r.type) || 0) + 1);
  }
  return {
    labels: [...labels.values()].map((l) => ({ label: l.label, count: l.count, keys: [...l.keys], sample: l.sample })),
    relationships: [...rels.entries()].map(([type, count]) => ({ type, count }))
  };
}
