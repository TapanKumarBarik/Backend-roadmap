// Which examples in a lesson can be run on the spot: a block of Python that imports only what the browser's Python has, or a block of JavaScript that needs
// nothing but the language (site.config.json -> runner). An example that needs a package from outside the standard library, or Node's or the browser's own
// parts, gets no Run button rather than one that fails when it is pressed. Pure.
import { LESSON_RUN } from '../../config/index.js';

const MODULES = new Set(LESSON_RUN.modules.split(/\s+/).filter(Boolean));
const JS_LANGUAGES = new Set(['javascript', 'js']);
// What a JavaScript example may not use because the engine that runs it has none of it: modules (require, import, export), Node's process, files and Buffer,
// the page (window, document, localStorage), the network (fetch, XMLHttpRequest, WebSocket), timers, performance.now, the console methods that print tables
// and times, and await (a top level one is a syntax error, and the examples that need one wait for something this engine does not have). Such an example is
// read, not run. A word is only a problem where it is used as the thing it names, so a function called `process` is fine.
const JS_UNSUPPORTED = new RegExp([
  /\brequire\s*\(/,
  /^\s*(?:import|export)\b/,
  /\bimport\s*\(/,
  /\bprocess\.\w/,
  /\b(?:module\.exports|exports\.\w|__dirname|__filename)\b/,
  /\b(?:window|document|navigator|localStorage|sessionStorage|globalThis\.(?:fs|process))\b\s*[.[]/,
  /\bfetch\s*\(/,
  /\bnew\s+(?:XMLHttpRequest|WebSocket|Worker)\b/,
  /\b(?:setTimeout|setInterval|setImmediate|queueMicrotask|requestAnimationFrame)\s*\(/,
  /\bperformance\.\w/,
  /\bconsole\.(?:table|time|timeEnd|timeLog|count|countReset|clear|profile|group[A-Z]\w*Collapsed)\b/,
  /\b(?:readline|Buffer|structuredClone)\b/,
  /\bIntl\b|\.toLocale(?:Date|Time)String\b/,
  /\bawait\b/,
  /^\s*> /
].map((pattern) => pattern.source).join('|'), 'm');
const CYPHER_UNSUPPORTED = /\b(CREATE|MERGE|SET|DELETE|DETACH|REMOVE|CALL|LOAD\s+CSV|FOREACH|UNION|PROFILE|EXPLAIN|SHOW|DROP|ALTER|shortestPath)\b/i;

function isRunnableCypher(code) {
  const cleaned = String(code || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/^\s*--[^\n]*/gm, '')
    .trim();
  if (!cleaned || CYPHER_UNSUPPORTED.test(cleaned)) return false;
  if (/\$[A-Za-z_]\w*/.test(cleaned)) return false;
  return /\bMATCH\b/i.test(cleaned) && /\bRETURN\b/i.test(cleaned);
}

/** The top-level names a piece of Python imports: `import a.b, c as d` and `from e.f import g` give a, c and e. */
export function importedModules(code) {
  const found = new Set();
  for (const [, from, list] of code.matchAll(/^[ \t]*(?:from[ \t]+([A-Za-z_]\w*)|import[ \t]+([^\n#;]+))/gm)) {
    if (from) found.add(from);
    else for (const part of list.split(',')) { const name = part.trim().split(/\s+/)[0].split('.')[0]; if (name) found.add(name); }
  }
  return found;
}

function isRunnableJavaScript(code) {
  // The words inside a string or a comment do not count: blank them out first (a string is replaced by an empty one, a comment by nothing).
  const cleaned = String(code || '')
    .replace(/(['"`])(?:\\.|(?!\1)[^\\\n])*\1|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (found) => (/^['"`]/.test(found) ? '""' : ''));
  if (!/[^\s]/.test(cleaned)) return false; // only comments
  return !JS_UNSUPPORTED.test(cleaned);
}

/** True when a block in `language` with this `code` is a program that can be run here. */
export function isRunnable(language, code) {
  if (language === 'cypher') return isRunnableCypher(code);
  if (!LESSON_RUN.languages.includes(language)) return false;
  if (/^\s*(>>>|\$ )/m.test(code)) return false; // a console session, not a program
  if (JS_LANGUAGES.has(language)) return isRunnableJavaScript(code);
  if (!/[^\s]/.test(code.replace(/#.*$/gm, ''))) return false; // only comments
  return [...importedModules(code)].every((name) => MODULES.has(name));
}
