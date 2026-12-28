// Lesson 04 of the AI Agents track: Program 1's validator for the part of JSON Schema that tool definitions use, written out in JavaScript with Python's wording ("got str ('30')"),
// so a piece can validate arguments the reader types and show the lesson's own messages. JSON text goes through a small parser that keeps what Python's json module keeps: 30 is an
// integer, 30.0 and 3e1 are floats, true is a boolean, objects keep the order of their keys.

/** A JSON number written with a point or an exponent: a float in Python, even when it is whole. */
export class PyFloat {
  constructor(value) { this.value = value; }
}

/** Parses JSON text; throws an Error whose message says what went wrong and where. Objects become Maps (insertion order), floats become PyFloat. */
export function parseJson(text) {
  let i = 0;
  const fail = (what) => { throw new Error(`${what} at character ${i + 1}`); };
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i += 1; };
  const expect = (word) => { if (text.startsWith(word, i)) { i += word.length; return true; } return false; };
  function value() {
    ws();
    const c = text[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"') return string();
    if (expect('true')) return true;
    if (expect('false')) return false;
    if (expect('null')) return null;
    if (c === '-' || (c >= '0' && c <= '9')) return number();
    return fail(c === undefined ? 'Unexpected end of text' : `Unexpected character '${c}'`);
  }
  function number() {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
    if (!m) return fail('Not a number');
    i += m[0].length;
    return m[2] || m[3] ? new PyFloat(Number(m[0])) : Number(m[0]);
  }
  function string() {
    i += 1;
    let out = '';
    for (;;) {
      const c = text[i];
      if (c === undefined) return fail('Unterminated string');
      if (c === '"') { i += 1; return out; }
      if (c === '\\') {
        const e = text[i + 1];
        const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e in simple) { out += simple[e]; i += 2; continue; }
        if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) { out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16)); i += 6; continue; }
        return fail('Bad escape');
      }
      if (c < ' ') return fail('Control character in string');
      out += c; i += 1;
    }
  }
  function array() {
    i += 1; ws();
    const out = [];
    if (text[i] === ']') { i += 1; return out; }
    for (;;) {
      out.push(value()); ws();
      if (text[i] === ',') { i += 1; continue; }
      if (text[i] === ']') { i += 1; return out; }
      return fail("Expected ',' or ']'");
    }
  }
  function object() {
    i += 1; ws();
    const out = new Map();
    if (text[i] === '}') { i += 1; return out; }
    for (;;) {
      ws();
      if (text[i] !== '"') return fail('Expected a double-quoted name');
      const key = string(); ws();
      if (text[i] !== ':') return fail("Expected ':'");
      i += 1;
      out.set(key, value()); ws();
      if (text[i] === ',') { i += 1; continue; }
      if (text[i] === '}') { i += 1; return out; }
      return fail("Expected ',' or '}'");
    }
  }
  const result = value();
  ws();
  if (i < text.length) fail('Extra text after the value');
  return result;
}

/** Python's type name for a parsed value: str, int, float, bool, list, dict, NoneType. */
export function pyType(v) {
  if (v === null) return 'NoneType';
  if (typeof v === 'string') return 'str';
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'number') return 'int';
  if (v instanceof PyFloat) return 'float';
  if (Array.isArray(v)) return 'list';
  return 'dict';
}

function floatRepr(x) {
  if (Number.isInteger(x) && Math.abs(x) < 1e16) return `${x}.0`;
  if (Math.abs(x) >= 1e16 || (x !== 0 && Math.abs(x) < 1e-4)) return x.toExponential().replace(/e([+-])(\d)$/, 'e$10$2');
  return String(x);
}

/** Python's repr() of a parsed value. */
export function pyRepr(v) {
  switch (pyType(v)) {
    case 'NoneType': return 'None';
    case 'bool': return v ? 'True' : 'False';
    case 'int': return String(v);
    case 'float': return floatRepr(v.value);
    case 'str': {
      const q = v.includes("'") && !v.includes('"') ? '"' : "'";
      return q + v.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), `\\${q}`).replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + q;
    }
    case 'list': return `[${v.map(pyRepr).join(', ')}]`;
    default: return `{${[...v].map(([k, x]) => `${pyRepr(k)}: ${pyRepr(x)}`).join(', ')}}`;
  }
}

/** Program 1's type_ok: a boolean is not an integer or a number here, although in Python True is an int. */
export function typeOk(v, t) {
  const kind = pyType(v);
  if (t === 'string') return kind === 'str';
  if (t === 'boolean') return kind === 'bool';
  if (t === 'null') return kind === 'NoneType';
  if (t === 'integer') return kind === 'int';
  if (t === 'number') return kind === 'int' || kind === 'float';
  if (t === 'array') return kind === 'list';
  if (t === 'object') return kind === 'dict';
  throw new Error(`unknown type ${pyRepr(t)}`);
}

const numeric = (v) => (v instanceof PyFloat ? v.value : v);
const same = (a, b) => (typeof a === 'string' || typeof b === 'string' ? a === b : pyRepr(a) === pyRepr(b));

/** Program 1's validate: a list of messages written for the model that reads them, every one beginning with the path. */
export function validate(value, schema, path = 'arguments') {
  const errors = [];
  const types = typeof schema.type === 'string' ? [schema.type] : schema.type;
  if (types && !types.some((t) => typeOk(value, t))) return [`${path}: expected ${types.join(' or ')}, got ${pyType(value)} (${pyRepr(value)})`];
  if (schema.enum && !schema.enum.some((e) => same(e, value))) errors.push(`${path}: ${pyRepr(value)} is not one of ${pyRepr(schema.enum)}`);
  const kind = pyType(value);
  if (kind === 'int' || kind === 'float') {
    const n = numeric(value);
    if ('minimum' in schema && n < schema.minimum) errors.push(`${path}: ${pyRepr(value)} is less than the minimum of ${schema.minimum}`);
    if ('maximum' in schema && n > schema.maximum) errors.push(`${path}: ${pyRepr(value)} is greater than the maximum of ${schema.maximum}`);
  }
  if (kind === 'str' && 'minLength' in schema && [...value].length < schema.minLength) errors.push(`${path}: text is shorter than ${schema.minLength} characters`);
  if (kind === 'list' && schema.items) value.forEach((item, i) => errors.push(...validate(item, schema.items, `${path}[${i}]`)));
  if (kind === 'dict') {
    const props = schema.properties || {};
    for (const name of schema.required || []) if (!value.has(name)) errors.push(`${path}: missing required argument '${name}'`);
    for (const [name, v] of value) {
      if (Object.hasOwn(props, name)) errors.push(...validate(v, props[name], `${path}.${name}`));
      else if (schema.additionalProperties === false) errors.push(`${path}: unexpected argument '${name}' (allowed: ${pyRepr(Object.keys(props).sort())})`);
    }
  }
  return errors;
}

/** The lesson's tool schema (a meeting booking). */
export const BOOK = {
  type: 'object', additionalProperties: false, required: ['title', 'attendees', 'duration_minutes'],
  properties: {
    title: { type: 'string', minLength: 3 },
    attendees: { type: 'array', items: { type: 'string' } },
    duration_minutes: { type: 'integer', minimum: 15, maximum: 120 },
    priority: { type: 'string', enum: ['low', 'normal', 'high'] }
  }
};

/** The lesson's eleven cases as JSON text (what a model's `arguments` string would hold), in the lesson's order. */
export const CASES = [
  ['valid', '{"title": "Design review", "attendees": ["ana", "ben"], "duration_minutes": 30, "priority": "high"}'],
  ['valid, optional omitted', '{"title": "Design review", "attendees": [], "duration_minutes": 45}'],
  ['missing required', '{"title": "Design review", "attendees": ["ana"]}'],
  ['wrong type: number as text', '{"title": "Design review", "attendees": ["ana"], "duration_minutes": "30"}'],
  ['float for integer', '{"title": "Design review", "attendees": ["ana"], "duration_minutes": 30.5}'],
  ['boolean for integer', '{"title": "Design review", "attendees": ["ana"], "duration_minutes": true}'],
  ['out of range', '{"title": "Design review", "attendees": ["ana"], "duration_minutes": 500}'],
  ['enum miss', '{"title": "Design review", "attendees": ["ana"], "duration_minutes": 30, "priority": "urgent"}'],
  ['item of wrong type', '{"title": "Design review", "attendees": ["ana", 7], "duration_minutes": 30}'],
  ['extra argument', '{"title": "Design review", "attendees": ["ana"], "duration_minutes": 30, "room": "B2"}'],
  ['several at once', '{"title": "x", "attendees": "ana", "duration_minutes": 5}']
];

/** Parse the text and validate it against the lesson's schema: { ok, parseError } when the text is not JSON, otherwise { ok, errors }. */
export function check(text, schema = BOOK) {
  let value;
  try { value = parseJson(text); } catch (e) { return { ok: false, parseError: e.message, errors: [] }; }
  const errors = validate(value, schema);
  return { ok: errors.length === 0, errors, parseError: null };
}
