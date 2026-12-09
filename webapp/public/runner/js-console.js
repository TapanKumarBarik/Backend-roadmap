// What `console.log` prints, the way Node prints it (a port of the part of Node's util.inspect that a lesson's examples use), as the source of ONE function
// expression. The JavaScript runner (js-core.js) evaluates it inside the sandboxed engine and calls it with a `write` function and the global object: it
// installs `console` there and returns `format`, the function behind console.log. It is plain code with no imports and no globals of its own, so the same file
// is run by Node in the unit test (webapp/src/lib/practice/jsConsole.test.js), which compares its output with Node's own util.format on many values.
//
// Covered: strings (quoted inside a value, raw at the top), numbers (-0), bigint, symbols, arrays (holes, extra keys, more than 100 items, grouped into columns
// from 7 items), plain objects, class instances, null-prototype objects, Map, Set, typed arrays, functions and classes, Date, RegExp, Error, boxed primitives,
// circular references, the 80 column line breaking and the depth limit of 2, and the format specifiers %s %d %i %f %j %o %O %c %%.
// Not covered (printed in a plainer way): getters shown as values, Proxy, WeakMap contents, Promise state, class static members, colours.
(function install(write, global) {
  'use strict';
  const BREAK_LENGTH = 80;
  const COMPACT = 3;
  const DEFAULT_DEPTH = 2;
  const MAX_ARRAY = 100;
  const MAX_STRING = 10000;
  const OBJECT = 0;
  const ARRAY_EXTRAS = 2;

  const BUILT_IN = new Set(['Object', 'Array', 'Function', 'Date', 'RegExp', 'Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'EvalError', 'URIError', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'Symbol', 'Number', 'String', 'Boolean', 'BigInt', 'ArrayBuffer', 'DataView', 'Uint8Array', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array', 'BigInt64Array', 'BigUint64Array', 'Uint8ClampedArray']);
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const toStr = (o) => Object.prototype.toString.call(o);
  const isDate = (v) => toStr(v) === '[object Date]';
  const isRegExp = (v) => toStr(v) === '[object RegExp]';
  const isMap = (v) => toStr(v) === '[object Map]';
  const isSet = (v) => toStr(v) === '[object Set]';
  const isError = (v) => toStr(v) === '[object Error]' || v instanceof Error;
  const isTyped = (v) => ArrayBuffer.isView(v) && toStr(v) !== '[object DataView]';
  const isBoxed = (v) => ['[object Number]', '[object String]', '[object Boolean]', '[object Symbol]', '[object BigInt]'].includes(toStr(v)) && typeof v === 'object';

  // ---- strings ----
  const META = [];
  for (let i = 0; i < 32; i++) META.push('\\x' + (i < 16 ? '0' : '') + i.toString(16).toUpperCase());
  META[8] = '\\b'; META[9] = '\\t'; META[10] = '\\n'; META[12] = '\\f'; META[13] = '\\r';
  const metaOf = (code) => (code === 39 ? "\\'" : code === 92 ? '\\\\' : code < 32 ? META[code] : '\\x' + code.toString(16).toUpperCase());

  function quote(str) {
    let quoteCode = 39;
    if (str.includes("'")) {
      if (!str.includes('"')) quoteCode = -2;
      else if (!str.includes('`') && !str.includes('${')) quoteCode = -1;
    }
    let result = '';
    for (let i = 0; i < str.length; i++) {
      const point = str.charCodeAt(i);
      if (point === quoteCode || point === 92 || point < 32 || (point > 126 && point < 160)) result += metaOf(point);
      else if (point >= 0xd800 && point <= 0xdfff) {
        const next = str.charCodeAt(i + 1);
        if (point <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) { result += str[i] + str[i + 1]; i++; } else result += '\\u' + point.toString(16).toUpperCase();
      } else result += str[i];
    }
    const mark = quoteCode === -2 ? '"' : quoteCode === -1 ? '`' : "'";
    return mark + result + mark;
  }

  function formatNumber(n) { return Object.is(n, -0) ? '-0' : `${n}`; }

  function formatPrimitive(ctx, value) {
    if (typeof value === 'string') {
      let trailer = '';
      if (value.length > MAX_STRING) {
        const remaining = value.length - MAX_STRING;
        value = value.slice(0, MAX_STRING);
        trailer = `... ${remaining} more character${remaining > 1 ? 's' : ''}`;
      }
      if (value.length > 16 && value.length > BREAK_LENGTH - ctx.indentationLvl - 4) {
        return value.split(/(?<=\n)/).map((line) => quote(line)).join(` +\n${' '.repeat(ctx.indentationLvl + 2)}`) + trailer;
      }
      return quote(value) + trailer;
    }
    if (typeof value === 'number') return formatNumber(value);
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'boolean') return `${value}`;
    if (typeof value === 'undefined') return 'undefined';
    return Symbol.prototype.toString.call(value); // a symbol
  }

  // ---- names ----
  function constructorName(obj) {
    const tmp = obj;
    while (obj || typeof obj === 'function') {
      const desc = Object.getOwnPropertyDescriptor(obj, 'constructor');
      if (desc !== undefined && typeof desc.value === 'function' && desc.value.name !== '' && tmp instanceof desc.value) return String(desc.value.name);
      obj = Object.getPrototypeOf(obj);
    }
    return null;
  }

  function prefixOf(constructor, tag, fallback, size = '') {
    if (constructor === null) return tag !== '' && fallback !== tag ? `[${fallback}${size}: null prototype] [${tag}] ` : `[${fallback}${size}: null prototype] `;
    if (tag !== '' && constructor !== tag) return `${constructor}${size} [${tag}] `;
    return `${constructor}${size} `;
  }

  function classBase(value, constructor, tag) {
    const name = (hasOwn(value, 'name') && value.name) || '(anonymous)';
    let base = `class ${name}`;
    if (constructor !== 'Function' && constructor !== null) base += ` [${constructor}]`;
    if (tag !== '' && constructor !== tag) base += ` [${tag}]`;
    if (constructor !== null) {
      const superName = Object.getPrototypeOf(value).name;
      if (superName) base += ` extends ${superName}`;
    } else base += ' extends [null prototype]';
    return `[${base}]`;
  }

  function functionBase(value, constructor, tag) {
    const text = Function.prototype.toString.call(value);
    if (text.startsWith('class') && text.endsWith('}')) {
      const slice = text.slice(5, -1);
      const bracket = slice.indexOf('{');
      if (bracket !== -1 && (!slice.slice(0, bracket).includes('(') || /^(\s+[^(]*?)\s*{/.test(slice))) return classBase(value, constructor, tag);
    }
    let type = 'Function';
    const kind = toStr(value);
    if (kind === '[object GeneratorFunction]') type = `Generator${type}`;
    if (kind === '[object AsyncFunction]') type = `Async${type}`;
    if (kind === '[object AsyncGeneratorFunction]') type = `AsyncGenerator${type.slice(5)}`;
    let base = `[${type}`;
    if (constructor === null) base += ' (null prototype)';
    base += value.name === '' ? ' (anonymous)' : `: ${value.name}`;
    base += ']';
    if (constructor !== type && constructor !== null && constructor !== 'Function') base += ` ${constructor}`;
    if (tag !== '' && constructor !== tag) base += ` [${tag}]`;
    return base;
  }

  // ---- keys ----
  function ownKeys(value, skipIndexes) {
    const keys = Object.keys(value);
    const symbols = Object.getOwnPropertySymbols(value).filter((s) => Object.prototype.propertyIsEnumerable.call(value, s));
    const all = skipIndexes ? keys.filter((k) => !/^(0|[1-9]\d*)$/.test(k) || Number(k) >= 4294967295) : keys;
    return all.concat(symbols);
  }

  function formatProperty(ctx, value, recurseTimes, key, type) {
    const desc = Object.getOwnPropertyDescriptor(value, key) || { value: value[key], enumerable: true };
    let str;
    if (desc.value !== undefined) {
      ctx.indentationLvl += 2;
      str = formatValue(ctx, desc.value, recurseTimes);
      ctx.indentationLvl -= 2;
    } else if (desc.get !== undefined) str = desc.set !== undefined ? '[Getter/Setter]' : '[Getter]';
    else if (desc.set !== undefined) str = '[Setter]';
    else str = 'undefined';
    if (type === ARRAY_EXTRAS) return str;
    let name;
    if (typeof key === 'symbol') name = `[${Symbol.prototype.toString.call(key)}]`;
    else if (key === '__proto__') name = "['__proto__']";
    else if (desc.enumerable === false) name = `[${key}]`;
    else if (/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(key)) name = key;
    else name = quote(key);
    return `${name}: ${str}`;
  }

  // ---- the parts of a value ----
  function formatArray(ctx, value, recurseTimes) {
    const length = value.length;
    const len = Math.min(MAX_ARRAY, length);
    const output = [];
    let i = 0;
    for (; i < len; i++) {
      if (!hasOwn(value, i)) {
        // a hole, or a run of holes
        let j = i;
        while (j < length && !hasOwn(value, j)) j++;
        const holes = j - i;
        output.push(`<${holes} empty item${holes > 1 ? 's' : ''}>`);
        i = j - 1;
        if (output.length >= len) { i++; break; }
        continue;
      }
      output.push(formatProperty(ctx, value, recurseTimes, i, ARRAY_EXTRAS));
    }
    const remaining = length - Math.max(i, len);
    if (remaining > 0) output.push(`... ${remaining} more item${remaining > 1 ? 's' : ''}`);
    return output;
  }

  function formatTypedArray(ctx, value) {
    const length = value.length;
    const len = Math.min(MAX_ARRAY, length);
    const output = [];
    for (let i = 0; i < len; i++) output.push(formatPrimitive(ctx, value[i]));
    if (length > len) { const r = length - len; output.push(`... ${r} more item${r > 1 ? 's' : ''}`); }
    return output;
  }

  function formatSet(ctx, value, recurseTimes) {
    const output = [];
    ctx.indentationLvl += 2;
    for (const v of Set.prototype.values.call(value)) output.push(formatValue(ctx, v, recurseTimes));
    ctx.indentationLvl -= 2;
    return output;
  }

  function formatMap(ctx, value, recurseTimes) {
    const output = [];
    ctx.indentationLvl += 2;
    for (const [k, v] of Map.prototype.entries.call(value)) output.push(`${formatValue(ctx, k, recurseTimes)} => ${formatValue(ctx, v, recurseTimes)}`);
    ctx.indentationLvl -= 2;
    return output;
  }

  // ---- layout ----
  // How many columns a string takes on screen: combining marks take none, wide (East Asian, emoji) characters two (Node's getStringWidth).
  function stringWidth(str) {
    if (!/[^ -~]/.test(str)) return str.length;
    let width = 0;
    for (const ch of str.normalize('NFC')) {
      const c = ch.codePointAt(0);
      if (c <= 0x1f || (c >= 0x7f && c <= 0x9f) || (c >= 0x300 && c <= 0x36f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x20d0 && c <= 0x20ff) || (c >= 0xfe00 && c <= 0xfe0f) || (c >= 0xfe20 && c <= 0xfe2f) || (c >= 0xe0100 && c <= 0xe01ef)) continue;
      const wide = c >= 0x1100 && (c <= 0x115f || c === 0x2329 || c === 0x232a || (c >= 0x2e80 && c <= 0x3247 && c !== 0x303f) || (c >= 0x3250 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0xa4c6) || (c >= 0xa960 && c <= 0xa97c) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe10 && c <= 0xfe19) || (c >= 0xfe30 && c <= 0xfe6b) || (c >= 0xff01 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1b000 && c <= 0x1b001) || (c >= 0x1f200 && c <= 0x1f251) || (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x20000 && c <= 0x3fffd));
      width += wide ? 2 : 1;
    }
    return width;
  }

  function groupArrayElements(ctx, output, value) {
    let totalLength = 0;
    let maxLength = 0;
    let i = 0;
    let outputLength = output.length;
    if (MAX_ARRAY < output.length) outputLength--; // the "... n more items" entry is not part of the grid
    const separatorSpace = 2;
    const dataLen = new Array(outputLength);
    for (; i < outputLength; i++) {
      const len = stringWidth(output[i]);
      dataLen[i] = len;
      totalLength += len + separatorSpace;
      if (maxLength < len) maxLength = len;
    }
    const actualMax = maxLength + separatorSpace;
    if (actualMax * 3 + ctx.indentationLvl < BREAK_LENGTH && (totalLength / actualMax > 5 || maxLength <= 6)) {
      const approxCharHeights = 2.5;
      const averageBias = Math.sqrt(actualMax - totalLength / output.length);
      const biasedMax = Math.max(actualMax - 3 - averageBias, 1);
      const columns = Math.min(
        Math.round(Math.sqrt(approxCharHeights * biasedMax * outputLength) / biasedMax),
        Math.floor((BREAK_LENGTH - ctx.indentationLvl) / actualMax),
        COMPACT * 4,
        15
      );
      if (columns <= 1) return output;
      const tmp = [];
      const maxLineLength = [];
      for (let c = 0; c < columns; c++) {
        let lineLength = 0;
        for (let j = c; j < output.length; j += columns) if (dataLen[j] > lineLength) lineLength = dataLen[j];
        maxLineLength.push(lineLength + separatorSpace);
      }
      let padStart = true;
      if (value !== undefined) {
        for (let k = 0; k < output.length; k++) {
          if (typeof value[k] !== 'number' && typeof value[k] !== 'bigint') { padStart = false; break; }
        }
      }
      const pad = (s, width) => (padStart ? s.padStart(width, ' ') : s.padEnd(width, ' '));
      for (let r = 0; r < outputLength; r += columns) {
        const max = Math.min(r + columns, outputLength);
        let str = '';
        let j = r;
        for (; j < max - 1; j++) str += pad(`${output[j]}, `, maxLineLength[j - r] + output[j].length - dataLen[j]);
        if (padStart) str += output[j].padStart(maxLineLength[j - r] + output[j].length - dataLen[j] - separatorSpace, ' ');
        else str += output[j];
        tmp.push(str);
      }
      if (MAX_ARRAY < output.length) tmp.push(output[outputLength]);
      output = tmp;
    }
    return output;
  }

  function isBelowBreakLength(ctx, output, start, base) {
    let totalLength = output.length + start;
    if (totalLength + output.length > BREAK_LENGTH) return false;
    for (let i = 0; i < output.length; i++) {
      totalLength += output[i].length;
      if (totalLength > BREAK_LENGTH) return false;
    }
    return base === '' || !base.includes('\n');
  }

  function reduceToSingleString(ctx, output, base, braces, extrasType, recurseTimes, value) {
    const entries = output.length;
    if (extrasType === ARRAY_EXTRAS && entries > 6) output = groupArrayElements(ctx, output, value);
    if (ctx.currentDepth - recurseTimes < COMPACT && entries === output.length) {
      const start = output.length + ctx.indentationLvl + braces[0].length + base.length + 10;
      if (isBelowBreakLength(ctx, output, start, base)) {
        const joined = output.join(', ');
        if (!joined.includes('\n')) return `${base ? `${base} ` : ''}${braces[0]} ${joined} ${braces[1]}`;
      }
    }
    const indentation = `\n${' '.repeat(ctx.indentationLvl)}`;
    return `${base ? `${base} ` : ''}${braces[0]}${indentation}  ${output.join(`,${indentation}  `)}${indentation}${braces[1]}`;
  }

  // ---- values ----
  function formatValue(ctx, value, recurseTimes) {
    if (typeof value !== 'object' && typeof value !== 'function') return formatPrimitive(ctx, value);
    if (value === null) return 'null';
    if (ctx.seen.includes(value)) {
      let index = 1;
      if (ctx.circular === undefined) { ctx.circular = new Map(); ctx.circular.set(value, index); }
      else { index = ctx.circular.get(value); if (index === undefined) { index = ctx.circular.size + 1; ctx.circular.set(value, index); } }
      return `[Circular *${index}]`;
    }
    return formatRaw(ctx, value, recurseTimes);
  }

  function formatRaw(ctx, value, recurseTimes) {
    let keys;
    const constructor = constructorName(value);
    let tag = value[Symbol.toStringTag];
    if (typeof tag !== 'string' || (tag !== '' && hasOwn(value, Symbol.toStringTag))) tag = '';
    let base = '';
    let formatter = () => [];
    let braces;
    let noIterator = true;
    let extrasType = OBJECT;

    if (value[Symbol.iterator] || constructor === null) {
      noIterator = false;
      if (Array.isArray(value)) {
        const prefix = constructor !== 'Array' || tag !== '' ? prefixOf(constructor, tag, 'Array', `(${value.length})`) : '';
        keys = ownKeys(value, true);
        braces = [`${prefix}[`, ']'];
        if (value.length === 0 && keys.length === 0) return `${braces[0]}]`;
        extrasType = ARRAY_EXTRAS;
        formatter = formatArray;
      } else if (isSet(value)) {
        const size = value.size;
        const prefix = prefixOf(constructor, tag, 'Set', `(${size})`);
        keys = ownKeys(value);
        formatter = formatSet;
        if (size === 0 && keys.length === 0) return `${prefix}{}`;
        braces = [`${prefix}{`, '}'];
      } else if (isMap(value)) {
        const size = value.size;
        const prefix = prefixOf(constructor, tag, 'Map', `(${size})`);
        keys = ownKeys(value);
        formatter = formatMap;
        if (size === 0 && keys.length === 0) return `${prefix}{}`;
        braces = [`${prefix}{`, '}'];
      } else if (isTyped(value)) {
        keys = ownKeys(value, true);
        const fallback = constructor || value[Symbol.toStringTag] || 'TypedArray';
        const prefix = prefixOf(constructor, tag, fallback, `(${value.length})`);
        braces = [`${prefix}[`, ']'];
        if (value.length === 0 && keys.length === 0) return `${braces[0]}]`;
        formatter = formatTypedArray;
        extrasType = ARRAY_EXTRAS;
      } else noIterator = true;
    }
    if (noIterator) {
      keys = ownKeys(value);
      braces = ['{', '}'];
      if (constructor === 'Object') {
        if (tag !== '') braces[0] = `${prefixOf(constructor, tag, 'Object')}{`;
        if (keys.length === 0) return `${braces[0]}}`;
      } else if (typeof value === 'function') {
        base = functionBase(value, constructor, tag);
        if (keys.length === 0) return base;
      } else if (isRegExp(value)) {
        base = RegExp.prototype.toString.call(value);
        const prefix = prefixOf(constructor, tag, 'RegExp');
        if (prefix !== 'RegExp ') base = `${prefix}${base}`;
        if (keys.length === 0 || recurseTimes > ctx.depth) return base;
      } else if (isDate(value)) {
        base = Number.isNaN(Date.prototype.getTime.call(value)) ? Date.prototype.toString.call(value) : Date.prototype.toISOString.call(value);
        const prefix = prefixOf(constructor, tag, 'Date');
        if (prefix !== 'Date ') base = `${prefix}${base}`;
        if (keys.length === 0) return base;
      } else if (isError(value)) {
        const name = value.name != null ? String(value.name) : 'Error';
        const stack = typeof value.stack === 'string' && value.stack !== '' ? value.stack : `${name}: ${value.message}`;
        base = stack.includes('\n    at') || /^\w*Error/.test(stack) ? stack.replace(/\n+$/, '') : `[${stack}]`;
        keys = keys.filter((k) => k !== 'stack' && k !== 'message');
        if (keys.length === 0) return base;
      } else if (isBoxed(value)) {
        const type = toStr(value).slice(8, -1);
        if (type === 'String') keys = ownKeys(value, true);
        const primitive = value.valueOf();
        base = `[${type}${constructor !== type ? (constructor === null ? ' (null prototype)' : ` (${constructor})`) : ''}: ${formatPrimitive({ indentationLvl: 0 }, primitive)}]`;
        if (keys.length === 0) return base;
      } else {
        if (keys.length === 0) return `${prefixOf(constructor, tag, 'Object')}{}`;
        braces[0] = `${prefixOf(constructor, tag, 'Object')}{`;
      }
    }
    if (recurseTimes > ctx.depth) {
      const name = prefixOf(constructor, tag, 'Object').slice(0, -1);
      return constructor !== null ? `[${name}]` : name;
    }
    recurseTimes += 1;
    ctx.seen.push(value);
    ctx.currentDepth = recurseTimes;
    const output = formatter(ctx, value, recurseTimes);
    for (let i = 0; i < keys.length; i++) output.push(formatProperty(ctx, value, recurseTimes, keys[i], extrasType === ARRAY_EXTRAS ? OBJECT : extrasType));
    if (ctx.circular !== undefined) {
      const index = ctx.circular.get(value);
      if (index !== undefined) {
        const reference = `<ref *${index}>`;
        base = base === '' ? reference : `${reference} ${base}`;
      }
    }
    ctx.seen.pop();
    return reduceToSingleString(ctx, output, base, braces, extrasType, recurseTimes, value);
  }

  function inspect(value, depth = DEFAULT_DEPTH) {
    return formatValue({ seen: [], indentationLvl: 0, currentDepth: 0, circular: undefined, depth }, value, 0);
  }

  // ---- console.log's own formatting: format specifiers, then the rest joined by a space ----
  function stringifyJson(value) {
    try { return JSON.stringify(value); } catch (e) { return String(e && e.message).includes('circular') ? '[Circular]' : (() => { throw e; })(); }
  }

  // Whether `String(value)` would only print what inspect prints anyway: the toString that applies is the one of a built-in (Object, Date, Error...).
  function hasBuiltInToString(value) {
    if (typeof value[Symbol.toPrimitive] === 'function' && !isDate(value)) return false;
    if (typeof value.toString !== 'function') return true;
    if (hasOwn(value, 'toString')) return false;
    let pointer = value;
    do { pointer = Object.getPrototypeOf(pointer); } while (pointer !== null && !hasOwn(pointer, 'toString'));
    if (pointer === null) return true;
    const desc = Object.getOwnPropertyDescriptor(pointer, 'constructor');
    return desc !== undefined && typeof desc.value === 'function' && BUILT_IN.has(desc.value.name);
  }

  function format(args) {
    const first = args[0];
    let a = 0;
    let str = '';
    let join = '';
    if (typeof first === 'string') {
      if (args.length === 1) return first;
      let temp;
      let lastPos = 0;
      for (let i = 0; i < first.length - 1; i++) {
        if (first.charCodeAt(i) === 37) {
          const next = first.charCodeAt(++i);
          if (a + 1 !== args.length) {
            switch (next) {
              case 115: { // %s
                const arg = args[++a];
                if (typeof arg === 'number') temp = formatNumber(arg);
                else if (typeof arg === 'bigint') temp = `${arg}n`;
                else if (typeof arg !== 'object' || arg === null || !hasBuiltInToString(arg)) temp = String(arg);
                else temp = inspect(arg, 0);
                break;
              }
              case 106: temp = stringifyJson(args[++a]); break; // %j
              case 100: { // %d
                const n = args[++a];
                temp = typeof n === 'bigint' ? `${n}n` : typeof n === 'symbol' ? 'NaN' : formatNumber(Number(n));
                break;
              }
              case 79: temp = inspect(args[++a]); break; // %O
              case 111: temp = inspect(args[++a], 4); break; // %o
              case 105: { // %i
                const n = args[++a];
                temp = typeof n === 'bigint' ? `${n}n` : typeof n === 'symbol' ? 'NaN' : formatNumber(parseInt(n));
                break;
              }
              case 102: { // %f
                const n = args[++a];
                temp = typeof n === 'symbol' ? 'NaN' : formatNumber(parseFloat(n));
                break;
              }
              case 99: a += 1; temp = ''; break; // %c
              case 37: str += first.slice(lastPos, i); lastPos = i + 1; continue; // %%
              default: continue;
            }
            if (lastPos !== i - 1) str += first.slice(lastPos, i - 1);
            str += temp;
            lastPos = i + 1;
          } else if (next === 37) {
            str += first.slice(lastPos, i);
            lastPos = i + 1;
          }
        }
      }
      if (lastPos !== 0) {
        a++;
        join = ' ';
        if (lastPos < first.length) str += first.slice(lastPos);
      }
    }
    while (a < args.length) {
      const value = args[a];
      str += join;
      str += typeof value !== 'string' ? inspect(value) : value;
      join = ' ';
      a++;
    }
    return str;
  }

  // ---- console ----
  let indent = '';
  const emit = (args) => {
    const text = format(args);
    write((indent ? text.split('\n').map((line) => indent + line).join('\n') : text) + '\n');
  };
  const methods = {
    log: (...args) => emit(args),
    info: (...args) => emit(args),
    debug: (...args) => emit(args),
    warn: (...args) => emit(args),
    error: (...args) => emit(args),
    trace: (...args) => emit(['Trace:', ...args]),
    dir: (value) => emit([typeof value === 'string' ? quote(value) : value]),
    assert: (condition, ...args) => { if (!condition) emit(args.length && typeof args[0] === 'string' ? [`Assertion failed: ${args[0]}`, ...args.slice(1)] : ['Assertion failed', ...args]); },
    group: (...args) => { if (args.length) emit(args); indent += '  '; },
    groupEnd: () => { indent = indent.slice(2); }
  };
  const consoleObject = {};
  for (const name of Object.keys(methods)) Object.defineProperty(consoleObject, name, { value: methods[name], enumerable: true, writable: true, configurable: true });
  Object.defineProperty(global, 'console', { value: consoleObject, enumerable: false, writable: true, configurable: true });
  // ---- numbers with thousands separators ----
  // The engine has no Intl, so `(1234.5).toLocaleString('en-US')` would print 1234.5. This is the part of it that examples use: English digits and
  // grouping, minimumFractionDigits, maximumFractionDigits and useGrouping (rounding half away from zero on the shortest decimal form, as ICU does).
  function localeNumber(value, locales, options) {
    if (typeof value === 'bigint') return groupDigits(value < 0n ? `${-value}` : `${value}`, value < 0n, true, options);
    const n = Number(value);
    if (Number.isNaN(n)) return 'NaN';
    if (!Number.isFinite(n)) return n < 0 ? '-∞' : '∞';
    const opts = options || {};
    let minFrac = opts.minimumFractionDigits;
    let maxFrac = opts.maximumFractionDigits;
    if (minFrac === undefined && maxFrac === undefined) { minFrac = 0; maxFrac = 3; }
    else if (minFrac === undefined) minFrac = Math.min(0, maxFrac);
    else if (maxFrac === undefined) maxFrac = Math.max(minFrac, 3);
    if (minFrac > maxFrac) throw new RangeError('maximumFractionDigits value is out of range.');
    // the shortest digits that read back as n, as an integer part and a fraction part
    const [mantissa, exp] = Math.abs(n).toExponential().split('e');
    const digits = mantissa.replace('.', '');
    const point = Number(exp) + 1;
    let intDigits = point > 0 ? digits.padEnd(point, '0').slice(0, point) : '0';
    let fracDigits = point > 0 ? digits.slice(point) : '0'.repeat(-point) + digits;
    if (fracDigits.length > maxFrac) {
      const roundUp = fracDigits.charCodeAt(maxFrac) >= 53;
      fracDigits = fracDigits.slice(0, maxFrac);
      if (roundUp) {
        const all = (BigInt(intDigits + fracDigits) + 1n).toString().padStart(intDigits.length + fracDigits.length, '0');
        intDigits = all.slice(0, all.length - fracDigits.length) || '0';
        fracDigits = all.slice(all.length - fracDigits.length);
      }
    }
    fracDigits = fracDigits.replace(/0+$/, '').padEnd(minFrac, '0');
    const negative = n < 0 || Object.is(n, -0);
    return groupDigits(intDigits, negative, opts.useGrouping !== false, null) + (fracDigits ? `.${fracDigits}` : '');
  }

  function groupDigits(intDigits, negative, grouping, options) {
    let out = intDigits;
    if (grouping && !(options && options.useGrouping === false)) out = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (negative ? '-' : '') + out;
  }

  if (global.Number && typeof global.Intl === 'undefined') {
    const patch = (proto) => Object.defineProperty(proto, 'toLocaleString', { value: function toLocaleString(locales, options) { return localeNumber(this.valueOf(), locales, options); }, writable: true, configurable: true });
    patch(global.Number.prototype);
    if (global.BigInt) patch(global.BigInt.prototype);
  }
  return { format, inspect, localeNumber };
})
