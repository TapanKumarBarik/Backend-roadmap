// Shared by the directory and individual simulators. Keep the existing per-lab
// experiment keys so readers keep their progress across upgrades.
export function labProgress(id, count) {
  const values = readList('lab-tries:' + id);
  return new Set(values.filter((n) => Number.isInteger(n) && n >= 0 && n < count));
}

export function readList(key) {
  try {
    const result = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(result) ? result : [];
  } catch { return []; }
}

export function saveList(key, values) {
  try {
    localStorage.setItem(key, JSON.stringify([...values]));
    return true;
  } catch { return false; }
}

export function matchesLab({ text, completed, total, saved, solved }, filters) {
  if (filters.status === 'solved' && !solved) return false;
  if (filters.status === 'unsolved' && solved) return false;
  if (filters.savedOnly && !saved) return false;
  if (filters.status === 'new' && completed !== 0) return false;
  if (filters.status === 'active' && (!completed || completed === total)) return false;
  if (filters.status === 'done' && completed !== total) return false;
  return filters.query.toLowerCase().trim().split(/\s+/).every((word) => text.includes(word));
}

export function resumeLab(labs, recent) {
  const unfinished = labs.filter((l) => l.completed && l.completed < l.total);
  return unfinished.find((l) => l.id === recent) || unfinished[0];
}

export const BOOKMARKS = 'labs:saved';
export const RECENT = 'labs:recent';
