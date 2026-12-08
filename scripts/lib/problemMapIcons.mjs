// The icon of each lecture's block on the practice problem map (/practice/problem-map/): what the lecture is about, drawn small. Plain 24x24 outline shapes (the paths of the site's other
// inline icons are drawn the same way), chosen by a word in the lecture's title: the first rule that matches wins, so the more specific words come first ("binary search trees" is a tree, not a
// search). Every lecture of the program has one (problemMap.test.mjs holds the real blueprint to it).

const P = {
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  pipeline: '<rect x="3" y="9" width="5" height="6"/><rect x="16" y="9" width="5" height="6"/><path d="M8 12h8M13 9l3 3-3 3"/>',
  cpu: '<rect x="6" y="6" width="12" height="12"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  network: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  server: '<rect x="3" y="4" width="18" height="6"/><rect x="3" y="14" width="18" height="6"/><path d="M7 7h.01M7 17h.01"/>',
  puzzle: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M11 7h6v6M7 11v6h6"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  blueprint: '<rect x="3" y="4" width="7" height="6"/><rect x="14" y="14" width="7" height="6"/><path d="M10 7h4v10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bits: '<circle cx="7" cy="8" r="3"/><path d="M17 5v6M15 7l2-2M5 16h4v4H5zM15 16h4v4h-4z"/>',
  grid: '<rect x="3" y="3" width="18" height="18"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  array: '<rect x="3" y="8" width="18" height="8"/><path d="M9 8v8M15 8v8"/>',
  sigma: '<path d="M18 5H6l7 7-7 7h12"/>',
  sort: '<path d="M5 20V12M10 20V6M15 20V10M20 20V4"/>',
  tree: '<circle cx="12" cy="5" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M11 7.3L7 15.7M13 7.3l4 8.4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>',
  pointers: '<path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',
  text: '<path d="M3 18l5-12 5 12M5 14h6M15 11a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM18 11v6"/>',
  recursion: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v4h-4"/>',
  chain: '<path d="M9 15l6-6M10 6l1-1a4 4 0 0 1 6 6l-1 1M14 18l-1 1a4 4 0 0 1-6-6l1-1"/>',
  stack: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5"/>',
  queue: '<rect x="3" y="8" width="5" height="8"/><rect x="10" y="8" width="5" height="8"/><path d="M17 12h4M19 10l2 2-2 2"/>',
  pyramid: '<path d="M12 4l9 16H3z"/><path d="M12 10l4 10M12 10l-4 10"/>',
  graph: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="8" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8 7l8 1M7 8.5l1 7M10 18h5.5M18 10.5v5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
  dice: '<rect x="4" y="4" width="16" height="16"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.4 1 2.5h6c0-1.1.4-1.9 1-2.5A6 6 0 0 0 12 3z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H4v2a3 3 0 0 0 4 2.8M16 6h4v2a3 3 0 0 1-4 2.8M12 13v4M8 20h8M10 17h4"/>',
  book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h10"/>',
  more: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>'
};

/** @type {[RegExp, string][]} The rules, in order: [pattern on the lecture's title, icon]. */
const RULES = [
  [/product management/i, 'compass'],
  [/dare to dream/i, 'flag'],
  [/window functions|\bsql\b|dbms|data modell?ing|warehous|\bhive\b|redshift|data lakes?|optimi[sz]ed queries/i, 'database'],
  [/apache (spark|kafka|airflow)|spark streaming|hadoop|\byarn\b|mapreduce|time-series|introduction to data engineering/i, 'pipeline'],
  [/operating systems|^os:/i, 'cpu'],
  [/computer networks|^cn:|socket|\bhttp\b|\btcp\b/i, 'network'],
  [/high-level design|^hld|caching|cap theorem|replication|nosql|case study|microservices|zookeeper|s3 and|popular interview/i, 'server'],
  [/solid|design patterns|singleton|builder|prototype|factory/i, 'puzzle'],
  [/\boop\b|inheritance|interfaces|access modifiers|method overloading|low-level design/i, 'cube'],
  [/design a |design bookmyshow|design splitwise|design tic|code a |code tic|code bookmyshow|code splitwise|how to approach design/i, 'blueprint'],
  [/time complexity/i, 'clock'],
  [/\bbits?\b|bit manipulation|number systems/i, 'bits'],
  [/2d matri|dynamic programming|digit dp|\bdp on\b/i, 'grid'],
  [/subarray|prefix sums|\barrays?\b/i, 'array'],
  [/maths?\b|combinatorics|\bgcd\b|prime numbers|modular/i, 'sigma'],
  [/sorting/i, 'sort'],
  [/trees?\b|\blca\b|\btries\b|segment trees/i, 'tree'],
  [/binary search/i, 'search'],
  [/two pointers/i, 'pointers'],
  [/hashing/i, 'hash'],
  [/string/i, 'text'],
  [/recursion|subsets|subsequences|backtracking/i, 'recursion'],
  [/linked list/i, 'chain'],
  [/stacks?\b/i, 'stack'],
  [/queues?\b|deques?\b/i, 'queue'],
  [/heaps?\b/i, 'pyramid'],
  [/graph|bridges|articulation/i, 'graph'],
  [/greedy/i, 'target'],
  [/game theory/i, 'dice'],
  [/problem solving/i, 'bulb'],
  [/competitive/i, 'trophy'],
  [/introduction to|overview|basics/i, 'book']
];

export const ICON_KEYS = Object.keys(P);

/** The icon for a lecture: the first rule its title matches, 'book' when none does. */
export function iconKeyFor(title) {
  for (const [pattern, key] of RULES) if (pattern.test(String(title))) return key;
  return 'book';
}

/** The inline SVG of an icon, whole (it takes the colour of the text around it). */
export function iconSvg(key) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[key] || P.book}</svg>`;
}

/**
 * The page draws each icon twice for 182 lectures, so it defines them once, in a sprite at the top of the list (iconSprite), and each place only points at one (iconUse). The look
 * (no fill, a 2px round stroke in the text colour) is the page's stylesheet's: `.pm-ico` in problem-map.css.
 */
export const iconUse = (key) => `<svg class="pm-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#pmi-${P[key] ? key : 'book'}"/></svg>`;
export const iconSprite = () => `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>${ICON_KEYS.map((key) => `<symbol id="pmi-${key}" viewBox="0 0 24 24">${P[key]}</symbol>`).join('')}</defs></svg>`;
