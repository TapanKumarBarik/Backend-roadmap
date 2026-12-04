let problemsPromise = null;

export function fetchWhiteboardProblems() {
  if (!problemsPromise) {
    problemsPromise = fetch('/runner/whiteboard-problems.json')
      .then((res) => (res.ok ? res.json() : { problems: [] }))
      .catch(() => ({ problems: [] }));
  }
  return problemsPromise;
}

export async function fetchMyWhiteboard(problemId) {
  const res = await fetch(`/api/whiteboard/${encodeURIComponent(problemId)}`);
  if (!res.ok) return { design: null };
  return res.json();
}

export async function saveMyWhiteboard(problemId, { title, model, shared }) {
  const res = await fetch(`/api/whiteboard/${encodeURIComponent(problemId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, model, shared })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Could not save design');
  }
  return res.json();
}

export async function fetchSharedWhiteboard(shareId) {
  const res = await fetch(`/api/whiteboard/share/${encodeURIComponent(shareId)}`);
  if (!res.ok) throw new Error('Shared design not found');
  return res.json();
}
