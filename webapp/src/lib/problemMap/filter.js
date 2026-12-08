// The filters of the practice problem map page (webapp/practice/problem-map/): which rows a reader's choices leave, and how the choices live in the address, so a filtered
// view can be shared. Pure functions, no DOM: lib/problemMap/filter.test.js tests them and src/tools/problemMap.js applies them.

/** The filters and the address parameter each one is kept in. */
export const FILTER_PARAMS = { search: 'q', topic: 'topic', status: 'status', difficulty: 'difficulty', kind: 'kind' };

export const noFilters = () => ({ search: '', topic: '', status: '', difficulty: '', kind: '' });

/** Does a row (`text` is its lower-case title, description and companies) pass the filters? Every word of the search must be in the text. */
export function matchesFilters(row, filters) {
  if (filters.topic && row.topic !== filters.topic) return false;
  if (filters.status && row.status !== filters.status) return false;
  if (filters.difficulty && row.difficulty !== filters.difficulty) return false;
  if (filters.kind && row.kind !== filters.kind) return false;
  const words = String(filters.search || '').toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => row.text.includes(w));
}

/** The filters in an address's query string ("?topic=graphs-and-backtracking&status=exists"); a value the page has no option for is ignored by the caller. */
export function filtersFromQuery(query) {
  const params = new URLSearchParams(String(query || '').replace(/^\?/, ''));
  const filters = noFilters();
  for (const [key, param] of Object.entries(FILTER_PARAMS)) filters[key] = params.get(param) || '';
  return filters;
}

/** The query string for the filters ('' when none is set), so the address holds only what the reader chose. */
export function queryFromFilters(filters) {
  const params = new URLSearchParams();
  for (const [key, param] of Object.entries(FILTER_PARAMS)) if (filters[key]) params.set(param, filters[key]);
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const anyFilter = (filters) => Object.values(filters).some(Boolean);
